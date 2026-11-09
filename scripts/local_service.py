"""Loopback-only local operations. Never deletes, replaces existing files, or resets credentials."""
import argparse, hashlib, json, os, re, socket, sqlite3, subprocess, time, urllib.request
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'.data'; DB=DATA/'earth-online.sqlite'; RUNTIME=DATA/'local-runtime.json'
def quote(v):return '"'+v.replace('"','""')+'"'
def inspect(db):
 if db.execute('PRAGMA integrity_check').fetchall()!=[('ok',)]:raise RuntimeError('Integrity check failed')
 if db.execute('PRAGMA foreign_key_check').fetchall():raise RuntimeError('Foreign key check failed')
 names=[r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
 tables={}
 for n in names:
  rows=sorted(json.dumps(r,ensure_ascii=True,default=lambda x:x.hex(),separators=(',',':')) for r in db.execute('SELECT * FROM '+quote(n)))
  tables[n]={'count':len(rows),'sha256':hashlib.sha256('\n'.join(rows).encode()).hexdigest()}
 return {'schema':db.execute('SELECT MAX(version) FROM schema_versions').fetchone()[0], 'tables':tables,'integrity':'ok','foreignKeys':0}
def snapshot(path):
 with sqlite3.connect(Path(path).resolve().as_uri()+'?mode=ro',uri=True) as db:
  db.execute('BEGIN');return inspect(db)
def backup(source=DB):
 source=Path(source).resolve(strict=True);folder=DATA/'backups';folder.mkdir(parents=True,exist_ok=True)
 target=folder/('earth-online-'+str(time.time_ns())+'.sqlite')
 # One pinned source read snapshot, including committed WAL. Verify before returning.
 with sqlite3.connect(source.as_uri()+'?mode=ro',uri=True) as src:
  src.execute('BEGIN');before=inspect(src)
  with sqlite3.connect(target) as dest:src.backup(dest)
 assert snapshot(target)==before,'Backup row digest mismatch'
 report={'createdAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'source':str(source),'backup':str(target),'verified':True,'summary':before}
 target.with_suffix('.verified.json').write_text(json.dumps(report,indent=2),encoding='utf8')
 return report
def get(path):
 with urllib.request.urlopen('http://127.0.0.1:3000/api/'+path,timeout=3) as r:return json.load(r)
def listener_pids_from_netstat(output):
 pids=set()
 for line in output.splitlines():
  fields=line.split()
  if len(fields)<5 or fields[0].casefold()!='tcp' or fields[3].casefold()!='listening':continue
  port=fields[1].rsplit(':',1)[-1]
  if port.isdecimal() and int(port)==3000 and fields[-1].isdecimal():pids.add(int(fields[-1]))
 return sorted(pids)
def listener_pids():
 r=subprocess.run(['netstat','-ano','-p','tcp'],capture_output=True,text=True,encoding='utf-8',errors='replace',check=False)
 if r.returncode!=0:raise RuntimeError('Unable to inspect listener on port 3000: '+(r.stderr.strip() or 'netstat failed'))
 return listener_pids_from_netstat(r.stdout)
def listener():
 pids=listener_pids()
 if not pids:return None
 if len(pids)!=1:raise RuntimeError('Multiple processes listen on port 3000: '+','.join(map(str,pids)))
 pid=pids[0]
 command=f"[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); $p=Get-CimInstance Win32_Process -Filter ('ProcessId={pid}') -ErrorAction SilentlyContinue; if($p){{$p | Select-Object ProcessId,ExecutablePath,CommandLine | ConvertTo-Json -Compress}}"
 r=subprocess.run(['powershell','-NoProfile','-Command',command],capture_output=True,text=True,encoding="utf-8",check=False)
 if r.returncode!=0 or not r.stdout.strip():
  if pid not in listener_pids():return None
  raise RuntimeError('Unable to inspect owner of listener on port 3000: '+(r.stderr.strip() or 'process metadata unavailable'))
 try:process=json.loads(r.stdout)
 except json.JSONDecodeError as exc:raise RuntimeError('Listener inspection returned invalid process data') from exc
 if not listener_pid_matches(process,pid):raise RuntimeError('Listener PID changed during inspection')
 return process
def is_managed_local_listener(p):
 if not isinstance(p,dict):return False
 executable=Path(str(p.get('ExecutablePath') or '')).name.casefold()
 command=str(p.get('CommandLine') or '').replace('/','\\').casefold()
 entry=str(ROOT/'server/index.ts').replace('/','\\').casefold()
 return executable=='node.exe' and entry in command and re.search(r'(?<!\S)--local(?!\S)',command) is not None
def listener_pid_matches(p,pid):return isinstance(p,dict) and p.get('ProcessId')==int(pid)
def record_runtime(pid,schema,startup_backup=None):
 if startup_backup is None and RUNTIME.exists():
  try:startup_backup=json.loads(RUNTIME.read_text(encoding='utf8')).get('startupBackup')
  except (OSError,json.JSONDecodeError):pass
 result={'pid':int(pid),'url':'http://127.0.0.1:3000/#system','schema':int(schema),'local':True}
 if startup_backup:result['startupBackup']=str(startup_backup)
 RUNTIME.write_text(json.dumps(result,indent=2),encoding='utf8')
def stop():
 p=listener()
 if not p:return {'stopped':True,'alreadyStopped':True}
 if not RUNTIME.exists():raise RuntimeError('Unmanaged listener: inspect identity before stopping')
 state=json.loads(RUNTIME.read_text(encoding='utf8'))
 if not is_managed_local_listener(p):raise RuntimeError('Process identity mismatch; refused to stop')
 latest=max(map(int,re.findall(r'version:\s*(\d+)',(ROOT/'server/db/migrations.ts').read_text(encoding='utf8'))))
 try:ready=get('ready')
 except OSError as exc:raise RuntimeError('Local service readiness check failed; refused to stop') from exc
 if ready.get('schemaVersion')!=latest:raise RuntimeError('Service schema mismatch; refused to stop')
 if not listener_pid_matches(listener(),p['ProcessId']):raise RuntimeError('Listener changed during stop; refused to stop')
 if state.get('pid')!=p['ProcessId']:
  state['pid']=p['ProcessId'];RUNTIME.write_text(json.dumps(state,indent=2),encoding='utf8')
 backup()
 current=listener()
 if not listener_pid_matches(current,p['ProcessId']) or not is_managed_local_listener(current):raise RuntimeError('Listener changed during backup; refused to stop')
 subprocess.run(['powershell','-NoProfile','-Command',f"Stop-Process -Id {int(p['ProcessId'])} -ErrorAction Stop"],check=True)
 for _ in range(50):
  if not listener():return {'stopped':True,'pid':p['ProcessId']}
  time.sleep(.1)
 raise RuntimeError('Stop timeout')
def start():
 latest=max(map(int,re.findall(r'version:\s*(\d+)',(ROOT/'server/db/migrations.ts').read_text(encoding='utf8'))))
 p=listener()
 if p:
  if not is_managed_local_listener(p):raise RuntimeError('Unmanaged listener on port 3000; refusing to adopt it')
  ready=get('ready')
  if ready.get('schemaVersion')!=latest:raise RuntimeError('Running service schema mismatch; inspect before restart')
  record_runtime(p['ProcessId'],latest)
  return {'alreadyRunning':True,'pid':p['ProcessId'],'ready':ready,'url':'http://127.0.0.1:3000/#system'}
 assert DB.exists(),'Formal database missing; refusing to create a new account database'
 assert snapshot(DB)['schema']==latest,'Pending migration: use the separately verified migration procedure first'
 assert (ROOT/'dist/index.html').exists(),'Run npm run build first'
 saved=backup()
 environment=os.environ.copy();environment.update({'HOST':'127.0.0.1','PORT':'3000','DATABASE_PATH':str(DB)})
 with (DATA/'local-service.log').open('a',encoding='utf8') as log:
  child=subprocess.Popen(['node','--import','tsx',str(ROOT/'server/index.ts'),'--local'],cwd=ROOT,env=environment,stdout=log,stderr=subprocess.STDOUT,creationflags=subprocess.CREATE_NO_WINDOW)
 for _ in range(120):
  if child.poll() is not None:
   other=listener()
   if is_managed_local_listener(other):
    try:ready=get('ready')
    except OSError:ready={}
    if ready.get('schemaVersion')==latest:
     record_runtime(other['ProcessId'],latest,saved['backup'])
     return {'alreadyRunning':True,'pid':other['ProcessId'],'ready':ready,'url':'http://127.0.0.1:3000/#system'}
   raise RuntimeError('Startup failed; see .data/local-service.log')
  current=listener()
  if listener_pid_matches(current,child.pid) and is_managed_local_listener(current):
   try:
    if get('ready')['schemaVersion']==latest:break
   except OSError:pass
  time.sleep(.1)
 else:raise RuntimeError('Startup timeout; inspect process before retrying')
 record_runtime(child.pid,latest,saved['backup'])
 return {'pid':child.pid,'url':'http://127.0.0.1:3000/#system','schema':latest,'local':True,'startupBackup':saved['backup']}
def restore(source,target):
 source=Path(source).resolve(strict=True);target=Path(target).resolve()
 before=snapshot(source)
 target.mkdir(parents=True,exist_ok=False)
 dest=target/'earth-online.sqlite'
 with sqlite3.connect(source.as_uri()+'?mode=ro',uri=True) as src, sqlite3.connect(dest) as db:src.backup(db)
 assert snapshot(dest)==before,'Restore mismatch'
 return {'database':str(dest),'verified':True,'switchedFormalDatabase':False,'schema':before['schema']}
def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('action',choices=['start','stop','status','backup','restore']);parser.add_argument('paths',nargs='*');args=parser.parse_args()
 if args.action=='start':result=start()
 elif args.action=='stop':result=stop()
 elif args.action=='status':
  p=listener();result={'running':bool(p),'pid':p['ProcessId'] if p else None,'database':snapshot(DB),'ready':get('ready') if p else None,'health':get('health') if p else None}
 elif args.action=='backup':result=backup(Path(args.paths[0]) if args.paths else DB)
 else:
  if len(args.paths)!=2:parser.error('restore requires source.sqlite and a NEW directory')
  result=restore(*args.paths)
 print(json.dumps(result,ensure_ascii=True,indent=2))
if __name__=='__main__':main()
