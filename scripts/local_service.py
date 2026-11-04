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
def listener():
 command="[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); $p=Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue; if($p){Get-CimInstance Win32_Process -Filter ('ProcessId='+$p.OwningProcess) | Select-Object ProcessId,ExecutablePath,CommandLine | ConvertTo-Json -Compress}"
 r=subprocess.run(['powershell','-NoProfile','-Command',command],capture_output=True,text=True,encoding="utf-8",check=False)
 return json.loads(r.stdout) if r.stdout.strip() else None
def stop():
 p=listener()
 if not p:return {'stopped':True,'alreadyStopped':True}
 if not RUNTIME.exists():raise RuntimeError('Unmanaged listener: inspect identity before stopping')
 state=json.loads(RUNTIME.read_text(encoding='utf8'))
 if p['ProcessId']!=state['pid'] or str(ROOT) not in p['CommandLine'] or '--local' not in p['CommandLine']:raise RuntimeError('Process identity mismatch; refused to stop')
 backup()
 subprocess.run(['powershell','-NoProfile','-Command',f"Stop-Process -Id {int(p['ProcessId'])} -ErrorAction Stop"],check=True)
 for _ in range(50):
  if not listener():return {'stopped':True,'pid':p['ProcessId']}
  time.sleep(.1)
 raise RuntimeError('Stop timeout')
def start():
 p=listener()
 if p:return {'alreadyRunning':True,'ready':get('ready'),'url':'http://127.0.0.1:3000/#system'}
 assert DB.exists(),'Formal database missing; refusing to create a new account database'
 latest=max(map(int,re.findall(r'version:\s*(\d+)',(ROOT/'server/db/migrations.ts').read_text(encoding='utf8'))))
 assert snapshot(DB)['schema']==latest,'Pending migration: use the separately verified migration procedure first'
 assert (ROOT/'dist/index.html').exists(),'Run npm run build first'
 saved=backup()
 environment=os.environ.copy();environment.update({'HOST':'127.0.0.1','PORT':'3000','DATABASE_PATH':str(DB)})
 with (DATA/'local-service.log').open('a',encoding='utf8') as log:
  child=subprocess.Popen(['node','--import','tsx',str(ROOT/'server/index.ts'),'--local'],cwd=ROOT,env=environment,stdout=log,stderr=subprocess.STDOUT,creationflags=subprocess.CREATE_NO_WINDOW)
 for _ in range(120):
  if child.poll() is not None:raise RuntimeError('Startup failed; see .data/local-service.log')
  try:
   if get('ready')['schemaVersion']==latest:break
  except OSError:pass
  time.sleep(.1)
 else:raise RuntimeError('Startup timeout; inspect process before retrying')
 result={'pid':child.pid,'url':'http://127.0.0.1:3000/#system','schema':latest,'local':True,'startupBackup':saved['backup']}
 RUNTIME.write_text(json.dumps(result,indent=2),encoding='utf8');return result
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
