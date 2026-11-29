"""Full journey, isolated SQLite, separate sessions including each required signatory."""
import os,tempfile, datetime as dt
from pathlib import Path
from fastapi.testclient import TestClient
with tempfile.TemporaryDirectory() as tmp:
 os.environ['AURAK_DB_PATH']=str(Path(tmp)/'cases.db');os.environ['AURAK_MANAGER_KEY']='test-local-secret'
 import app
 from catalogue import *
 clients={MG:TestClient(app.app)}
 def post(role,path,body=None,status=200):
  r=clients[role].post(path,json=body);assert r.status_code==status,(path,r.status_code,r.text);return r.json()
 def get(role,path):
  r=clients[role].get(path);assert r.is_success,(path,r.text);return r.json()
 post(MG,'/campus/login',{'key':'test-local-secret'});post(MG,'/api/demo');cid=get(MG,'/campus/me')['cases'][0]['id']
 def assign(role,pid=0):
  g=post(MG,f'/campus/{cid}/access',dict(name=role+' tester',role=role,pid=pid));clients[role]=TestClient(app.app);post(role,'/campus/login',{'key':g['key']})
 for role in [ST,AC,CO,AD]:assign(role)
 assert clients[ST].get('/api/overview').status_code==401 and clients[ST].get('/campus/2/home').status_code==403
 assert len(get(ST,f'/campus/{cid}/home')['opportunities'])==1
 start=app.today()-dt.timedelta(days=60);pid=0
 with app.db() as c:c.execute("UPDATE opportunities SET start_date=?,end_date=?",(start.isoformat(),(start+dt.timedelta(days=55)).isoformat()))
 def complete(code):
  d=D[code];owner=d['owner'];p=f'/campus/{cid}/{pid}/{code}';v=get(owner,p);b={}
  for field in d['fields']:
   l,t=field['label'],field['kind'];b[l]=field['options'][0] if t=='select' else True if t=='check' else '95' if t=='score' else app.today().isoformat() if t=='date' else 'Synthetic test response'
  if code=='FORM1':b['Visa applicable?']='No'
  if code=='HOURS' or code.startswith('WEEK'):
   b['Daily entries']=[{'date':(start+dt.timedelta(days=w*7+i)).isoformat(),'in':'09:00','out':'16:00','break':60} for w in (range(8) if code=='HOURS' else [int(code[4:])-1]) for i in range(5)]
  rev=post(owner,p+'/act',{'action':'draft','body':b,'rev':v['rev']})['revision']
  if d['uploads']:post(owner,p+'/act',{'action':'submit','body':b,'rev':rev,'attest':True},422)
  for label in d['uploads']:
   r=clients[owner].post(p+'/upload',data={'label':label},files={'file':('evidence.pdf',b'%PDF-1.5\nSynthetic\n%%EOF','application/pdf')});assert r.is_success,r.text;rev=r.json()['revision']
  rev=post(owner,p+'/act',{'action':'submit','body':b,'rev':rev,'attest':True})['revision']
  if code=='WE101':
   post(ST,p+'/act',{'action':'approve','rev':rev,'attest':True},403)
   post(MG,p+'/act',{'action':'approve','rev':rev,'attest':True},422)
   rev=post(MG,p+'/act',{'action':'return','rev':rev,'notes':'Please correct the attendance date.'})['revision']
   assert get(ST,p)['state']=='Returned for Correction'
   rev=post(ST,p+'/act',{'action':'submit','rev':rev,'body':b,'attest':True})['revision']
  for role in d['review']:
   rev=post(role,p+'/act',dict(action='approve',rev=rev,attest=True,verified=True,passed=True,notes='Checked against the synthetic source.',late_authority='Test fixture only'))['revision']
  assert get(owner,p)['state']=='Approved'
  r=clients[owner].get(p+'/download');assert r.status_code==200 and b'Signatures and decisions' in r.content
 complete('FORM1');aid=post(ST,f'/campus/{cid}/apply/DEMO-ROLE')['application_id'];post(MG,'/api/demo/close');post(MG,f'/api/applications/{aid}/select',{},400)
 from readiness import CONTENT
 assert clients[ST].get(f'/readiness/{cid}/lesson/2').status_code==409
 assert clients[ST].get(f'/readiness/{cid}/certificate').status_code==404
 for code in list(D)[1:11]:
  if not code.startswith('SKILL'):
   complete(code);continue
  n=int(code[-1]);url=f'/readiness/{cid}/lesson/{n}'
  lesson=get(ST,url)
  assert len(lesson['questions'])==5 and lesson['feedback'] is None
  assert all(set(q)=={'prompt','options'} for q in lesson['questions'])
  correct=[q['correct'] for q in CONTENT[n-1]['questions']]
  if n==1:
   wrong=[(i+1)%4 for i in correct]
   assert post(ST,url,{'answers':wrong})['score']==0
   assert len(get(ST,url)['feedback'])==5
   assert clients[ST].get(f'/readiness/{cid}/lesson/2').status_code==409
  correct[0]=(correct[0]+1)%4
  assert post(ST,url,{'answers':correct})=={'score':4,'passed':True}
  assert get(ST,f'/campus/{cid}/0/{code}')['state']=='Draft'
  complete(code)
 assert get(MG,f'/readiness/{cid}')['modules'][0]['attempts']==2
 assert 'CERTIFICATE' in clients[ST].get(f'/readiness/{cid}/certificate').text.upper()

 pid=post(MG,f'/api/applications/{aid}/select',{})['placement_id'];assign(SI,pid);assign(AU,pid);assign(HR,pid)
 assert clients[SI].get(f'/campus/{cid}/0/FORM1').status_code==403
 post(MG,f'/campus/{cid}/{pid}/clearance',{},409)
 post(ST,f'/campus/{cid}/{pid}/WEEK1/act',{'action':'draft','rev':0,'body':{}},409)
 for code in ['F2','F3']:complete(code)
 post(MG,f'/campus/{cid}/{pid}/clearance',{})
 for code in ['WEEK'+str(n) for n in range(1,9)]+['VISIT','HOURS','LOG','FINAL','F4','F5','F6','THANKS','GRADE','CLOSE']:complete(code)
 with app.db() as c:
  assert c.execute('SELECT SUM(verified_hours) FROM attendance').fetchone()[0]==240
  assert c.execute('SELECT final_grade FROM assessment').fetchone()[0]=='A'
  assert all(x['recipient'].endswith('@example.invalid') for x in c.execute('SELECT * FROM communications'))
 print('PASS: 32 digital records from preparation to closeout, eight independent role sessions; validation, uploads, correction, clearance, grades, downloads and isolation.')
