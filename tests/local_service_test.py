"""Verify local backup/restore against an isolated preview, never the formal database."""
import importlib.util,json,uuid
from pathlib import Path
root=Path.cwd();spec=importlib.util.spec_from_file_location('local_service',root/'scripts/local_service.py');admin=importlib.util.module_from_spec(spec);spec.loader.exec_module(admin)
runtime=json.loads((root/'artifacts/personal-release/runtime.json').read_text(encoding='utf8'))
source=root/runtime['dir']/'test.sqlite';directory=root/'artifacts/personal-release'/('maintenance-'+str(uuid.uuid4()));directory.mkdir()
admin.DATA=directory;admin.DB=source
before=admin.snapshot(source);saved=admin.backup(source);assert saved['verified'];assert admin.snapshot(Path(saved['backup']))==before
restored=admin.restore(saved['backup'],directory/'restored');assert restored['verified'] and not restored['switchedFormalDatabase'];assert admin.snapshot(Path(restored['database']))==before
try:admin.restore(saved['backup'],directory/'restored')
except FileExistsError:pass
else:raise AssertionError('Existing restore target must be refused')
assert admin.snapshot(source)==before
result={'status':'passed','checks':['online backup while preview remains running','source and backup integrity foreign keys and all-row digests','restore new directory identical','existing restore destination refused','source unchanged'],'isolated':True}
(root/'artifacts/personal-release/maintenance-test.json').write_text(json.dumps(result,indent=2),encoding='utf8');print(json.dumps(result))
