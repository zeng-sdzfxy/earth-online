"""Run independent M014 browser suites; never starts or modifies formal 3000."""
import json, os, socket, subprocess, sys, time
from pathlib import Path
from urllib.request import urlopen
OUT=Path('artifacts/mvp-closeout');OUT.mkdir(parents=True,exist_ok=True)
suites=[('system',3101,'system_browser_server.ts',['system_browser.py']),('identity',3112,'identity_browser_server.ts',['identity_browser.py']),('skills',3102,'skills_browser_server.ts',['skills_browser.py']),('rewards',3104,'rewards_browser_server.ts',['rewards_browser.py']),('achievements',3105,'achievements_browser_server.ts',['achievements_browser.py']),('reports',3108,'reports_browser_server.ts',['reports_browser.py']),('observations',3110,'observations_browser_server.ts',['observations_browser.py']),('personal-data',3111,'personal_data_browser_server.ts',['personal_data_browser.py']),('streaming',3103,'chat_browser_server.ts',['chat_browser.py']),('restored',3114,'recovery_browser_server.ts',['recovery_browser.py'])]
for rank,roll in [('NONE','20'),('D','60'),('S','99.5')]:suites.append(('awakening-'+rank,3101,'system_browser_server.ts',['awakening_browser.py',rank],roll))
if len(sys.argv)>1:
    selected=set(sys.argv[1:]);suites=[item for item in suites if item[0] in selected]
    if len(suites)!=len(selected):raise ValueError('Unknown suite')
results=[]
for item in suites:
    name,port,server,command=item[:4]
    with socket.socket() as probe:
        if probe.connect_ex(('127.0.0.1',port))==0:raise RuntimeError(f'Refusing occupied test port {port}')
    print('START '+name,flush=True)
    env=os.environ.copy()
    if len(item)>4:env['TEST_TALENT_ROLL']=item[4]
    with (OUT/(name+'-server.log')).open('w',encoding='utf-8') as server_log, (OUT/(name+'-browser.log')).open('w',encoding='utf-8') as log:
        child=subprocess.Popen(['node','--import','tsx','tests/'+server],stdout=server_log,stderr=subprocess.STDOUT,env=env,creationflags=subprocess.CREATE_NO_WINDOW if os.name=='nt' else 0)
        try:
            deadline=time.monotonic()+50
            while True:
                if child.poll() is not None:raise RuntimeError(name+' server exited')
                try:
                    with urlopen(f'http://127.0.0.1:{port}/api/health',timeout=1) as response:
                        if response.status==200:break
                except Exception:pass
                if time.monotonic()>deadline:raise TimeoutError(name+' server readiness')
                time.sleep(.3)
            result=subprocess.run([sys.executable,'tests/'+command[0],*command[1:]],stdout=log,stderr=subprocess.STDOUT,timeout=240)
            results.append({'suite':name,'exitCode':result.returncode})
            (OUT/'browser-suite.json').write_text(json.dumps(results,indent=2),encoding='utf-8')
            print(('PASS ' if result.returncode==0 else 'FAIL ')+name,flush=True)
            if result.returncode:raise RuntimeError(name+' failed; inspect log')
        finally:
            child.terminate()
            try:child.wait(timeout=5)
            except subprocess.TimeoutExpired:child.kill();child.wait(timeout=5)
print(json.dumps({'status':'passed','suites':len(results)}),flush=True)
