"""Run in a throwaway release copy so existing demo edits are untouched."""
from fastapi.testclient import TestClient
from pathlib import Path
import tempfile,shutil,subprocess,sys
with tempfile.TemporaryDirectory() as t:
 root=Path(__file__).resolve().parent
 for p in list(root.glob('*.py'))+list(root.glob('*.json')):shutil.copy(p,t)
 for d in ['fixtures','static']:shutil.copytree(root/d,Path(t)/d)
 data=Path(t)/'data';data.mkdir();shutil.copy(root/'data/Excel_Data_Template.xlsx',data)
 subprocess.run([sys.executable,'-c',"""
from fastapi.testclient import TestClient
from prototype import app,roles
c=TestClient(app)
landing=c.get('/').text
assert 'id="role"' in landing and 'aurak-logo.png' in landing and 'src="/static/app.js?v=1.17.0"' in landing
assert 'src="/static/legacy-boot.js"' in c.get('/static/legacy.html').text
reqs=c.get('/explore/requirements').json();assert {'FORM1','WE101','SKILL1'}<=set(reqs) and reqs['WE101']['uploads']
assert 'src="/static/career.js"' in c.get('/workspace').text
forms=c.get('/explore/catalogue').json()['forms']
assert {'FORM1','F2','F3','SKILL1','SKILL5','HOURS','GRADE','CLOSE'}<={f['code'] for f in forms}
assert all(set(f)=={'code','title','stage','owner','detail'} for f in forms)
for r in roles:
 assert c.post('/explore/role',json={'role':r}).is_success
 me=c.get('/campus/me').json();assert me['role']==r and len(me['cases'])==4,(r,me)
 assert c.get('/campus/1/home').is_success
c.post('/explore/role',json={'role':'ARISE Manager'})
assert c.get('/api/overview').is_success
q=c.get('/campus/manager/queue').json();assert q[0]['cid']==3
p='/campus/3/0/WE101'
assert c.post(p+'/act',json={'action':'return','rev':1,'notes':'Please correct your date'}).is_success
c.post('/explore/role',json={'role':'Student'})
assert c.get(p).json()['history'][-1]['notes']=='Please correct your date'
from readiness import CONTENT
assert c.post('/readiness/2/lesson/1',json={'answers':[q['correct'] for q in CONTENT[0]['questions']]}).json()['passed']
assert c.post('/explore/reset',json={'confirm':'RESET'}).is_success
assert c.get(p).json()['state']=='Pending Verification'
print('PASS: all role switches, live queue, return comments and isolated reset')
r=c.get('/readiness/2')
assert r.is_success and len(r.json()['modules'])==5 and not r.json()['modules'][0]['passed']
for i in range(1,6):
 assert c.get(f'/static/readiness-media/module-{i:02}.mp4').status_code==404
 assert 'lessonStepper(n,m,esc)' in c.get('/static/views-student.js').text
assert 'Choose your role' in c.get('/static/app.js').text
assert 'Completion Procedure' in c.get('/static/model.js').text
"""],cwd=t,check=True)
