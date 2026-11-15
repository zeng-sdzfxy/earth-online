"""Verified local-only v26 -> v27 integration, preserving files and old rows."""
import json, os, shutil, sqlite3, subprocess, time
from pathlib import Path
import local_service as local

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'artifacts'/'p009';OUT.mkdir(parents=True,exist_ok=True)
source=(OUT/'dist').resolve();target=(ROOT/'dist').resolve()
assert source==ROOT/'artifacts'/'p009'/'dist' and (source/'index.html').is_file()
assert target==ROOT/'dist'
before=local.snapshot(local.DB)
assert before['schema']==26,'This integration is only for the verified v26 baseline'
process=local.listener()
if process:
    assert local.is_managed_local_listener(process),'Refused to stop an unrelated listener'
    assert local.get('ready')['schemaVersion']==26
saved=local.backup()
if process:
    assert local.listener_pid_matches(local.listener(),process['ProcessId'])
    subprocess.run(['powershell','-NoProfile','-Command',f"Stop-Process -Id {int(process['ProcessId'])} -ErrorAction Stop"],check=True,creationflags=subprocess.CREATE_NO_WINDOW)
    for _ in range(40):
        if not local.listener():break
        time.sleep(.25)
    assert not local.listener(),'Old local service has not stopped'
before=local.snapshot(local.DB)
if before!=saved['summary']:saved=local.backup()
with sqlite3.connect(local.DB) as db:versions=db.execute('SELECT * FROM schema_versions ORDER BY version').fetchall()
(OUT/'formal-before.json').write_text(json.dumps({'backup':saved['backup'],'snapshot':before},indent=2),encoding='utf8')
subprocess.run(['node','--import','tsx','--input-type=module','-e',"import {createStore} from './server/store.ts';const s=createStore(process.argv[1]);s.close();",str(local.DB)],cwd=ROOT,check=True,creationflags=subprocess.CREATE_NO_WINDOW)
after=local.snapshot(local.DB)
assert after['schema']==27
for table,summary in before['tables'].items():
    if table!='schema_versions':assert after['tables'][table]==summary, f'Old table changed: {table}'
with sqlite3.connect(local.DB) as db:
    assert db.execute('SELECT * FROM schema_versions WHERE version<=26 ORDER BY version').fetchall()==versions
assert after['tables']['user_profiles']['count']==0
shutil.copytree(source,target,dirs_exist_ok=True) # Preserve previous generated assets.
runtime=local.start()
assert local.get('ready')['schemaVersion']==27
report={'backup':saved['backup'],'oldTableCount':len(before['tables'])-1,'oldTablesUnchanged':True,'newProfileRows':0,'after':after,'runtime':runtime,'health':local.get('health')}
(OUT/'formal-integration.json').write_text(json.dumps(report,indent=2),encoding='utf8')
print(json.dumps({'schema':27,'oldTablesUnchanged':True,'newProfileRows':0,'url':'http://127.0.0.1:3000/#dashboard','backupVerified':True}))
