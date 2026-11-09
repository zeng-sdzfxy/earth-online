"""Verify local service identity and backup/restore against isolated data."""
import importlib.util,json,tempfile,uuid
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
root=Path.cwd();spec=importlib.util.spec_from_file_location('local_service',root/'scripts/local_service.py');admin=importlib.util.module_from_spec(spec);spec.loader.exec_module(admin)
assert admin.listener_pids_from_netstat('')==[]
netstat_rows='''  TCP    127.0.0.1:3000         0.0.0.0:0              LISTENING       60536
  TCP    127.0.0.1:3000         127.0.0.1:54146        ESTABLISHED     38040
  TCP    127.0.0.1:3001         0.0.0.0:0              LISTENING       70000'''
assert admin.listener_pids_from_netstat(netstat_rows)==[60536]
assert admin.listener_pids_from_netstat(netstat_rows+'\n  TCP    [::1]:3000         [::]:0              LISTENING       60536')==[60536]
assert admin.listener_pids_from_netstat(netstat_rows+'\n  TCP    0.0.0.0:3000         0.0.0.0:0              LISTENING       70000')==[60536,70000]
with patch.object(admin.subprocess,'run',return_value=SimpleNamespace(returncode=0,stdout='',stderr='')):
 assert admin.listener() is None
with patch.object(admin.subprocess,'run',return_value=SimpleNamespace(returncode=2,stdout='',stderr='Access denied')):
 try:admin.listener()
 except RuntimeError as error:assert 'Access denied' in str(error)
 else:raise AssertionError('Listener inspection errors must not be treated as a stopped service')
managed={'ProcessId':60536,'ExecutablePath':r'D:\nodejs\node.exe','CommandLine':f'node --import tsx {admin.ROOT / "server/index.ts"} --local'}
with patch.object(admin.subprocess,'run',side_effect=[SimpleNamespace(returncode=0,stdout=netstat_rows,stderr=''),SimpleNamespace(returncode=0,stdout=json.dumps(managed),stderr='')]) as process_query:
 assert admin.listener()==managed
 assert len(process_query.call_args_list)==2
assert admin.is_managed_local_listener(managed)
assert admin.listener_pid_matches(managed,60536)
assert not admin.listener_pid_matches(managed,8220)
assert not admin.is_managed_local_listener({**managed,'CommandLine':f'node --import tsx {admin.ROOT / "other/index.ts"} --local'})
assert not admin.is_managed_local_listener({**managed,'CommandLine':f'node --import tsx {admin.ROOT / "server/index.ts"} --local-extra'})

old_start={name:getattr(admin,name) for name in ('ROOT','DATA','DB','RUNTIME')}
try:
 with tempfile.TemporaryDirectory() as temporary:
  test_root=Path(temporary);test_data=test_root/'.data';test_data.mkdir();(test_root/'dist').mkdir();(test_root/'dist/index.html').write_text('fixture',encoding='utf8');(test_root/'server/db').mkdir(parents=True);(test_root/'server/db/migrations.ts').write_text('version: 25',encoding='utf8');(test_data/'earth-online.sqlite').write_bytes(b'fixture')
  admin.ROOT=test_root;admin.DATA=test_data;admin.DB=test_data/'earth-online.sqlite';admin.RUNTIME=test_data/'local-runtime.json'
  raced_listener={'ProcessId':60536,'ExecutablePath':r'D:\nodejs\node.exe','CommandLine':f'node --import tsx {test_root / "server/index.ts"} --local'}
  class LosingChild:
   pid=8220
   def __init__(self):self.polls=0
   def poll(self):
    self.polls+=1
    return None if self.polls==1 else 1
  child=LosingChild()
  with patch.object(admin,'snapshot',return_value={'schema':25}), patch.object(admin,'backup',return_value={'backup':'fixture.sqlite','verified':True}), patch.object(admin,'listener',side_effect=[None,raced_listener,raced_listener]), patch.object(admin,'get',return_value={'schemaVersion':25}), patch.object(admin.time,'sleep'), patch.object(admin.subprocess,'Popen',return_value=child):
   started=admin.start()
  recorded=json.loads(admin.RUNTIME.read_text(encoding='utf8'))
  assert started['alreadyRunning'] and started['pid']==60536,started
  assert recorded['pid']==60536,recorded
finally:
 for name,value in old_start.items():setattr(admin,name,value)

old_runtime=admin.RUNTIME
try:
 with tempfile.TemporaryDirectory() as temporary:
  admin.RUNTIME=Path(temporary)/'local-runtime.json'
  admin.RUNTIME.write_text(json.dumps({'pid':8220}),encoding='utf8')
  with patch.object(admin,'listener',side_effect=[managed,managed,managed,None]), patch.object(admin,'get',return_value={'schemaVersion':25}), patch.object(admin,'backup',return_value={'verified':True}), patch.object(admin.subprocess,'run') as stop_process:
   stopped=admin.stop()
  assert stopped=={'stopped':True,'pid':60536},stopped
  assert 'Stop-Process -Id 60536' in stop_process.call_args.args[0][-1]
finally:
 admin.RUNTIME=old_runtime

runtime=json.loads((root/'artifacts/personal-release/runtime.json').read_text(encoding='utf8'))
source=root/runtime['dir']/'test.sqlite';directory=root/'artifacts/personal-release'/('maintenance-'+str(uuid.uuid4()));directory.mkdir()
admin.DATA=directory;admin.DB=source
before=admin.snapshot(source);saved=admin.backup(source);assert saved['verified'];assert admin.snapshot(Path(saved['backup']))==before
restored=admin.restore(saved['backup'],directory/'restored');assert restored['verified'] and not restored['switchedFormalDatabase'];assert admin.snapshot(Path(restored['database']))==before
try:admin.restore(saved['backup'],directory/'restored')
except FileExistsError:pass
else:raise AssertionError('Existing restore target must be refused')
assert admin.snapshot(source)==before
result={'status':'passed','checks':['no listener on port 3000 returns stopped','netstat identifies only TCP listeners on exact port','listener inspection errors fail closed','startup race records the actual ready listener PID','stale runtime PID reconciles only for the exact local service','foreign or non-local processes are refused','online backup and restore preserve isolated source digests'],'isolated':True}
(root/'artifacts/personal-release/maintenance-test.json').write_text(json.dumps(result,indent=2),encoding='utf8');print(json.dumps(result))
