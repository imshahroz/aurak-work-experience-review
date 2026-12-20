"""Role-scoped V6 forms. SQLite transactions include signatures, decisions and evidence."""
from __future__ import annotations
import json, secrets, hashlib, time, html, re, io, zipfile
from datetime import date,datetime,timedelta
from urllib.parse import urlsplit,quote
from fastapi import HTTPException,Request,File,Form,UploadFile
from fastapi.responses import JSONResponse,Response,FileResponse
from catalogue import D,REF,ST,SI,AC,MG,CO,AU,AD,HR
from access import MANAGER_KEY,SESSIONS
import readiness, portal_api
ROLES=[ST,SI,AC,CO,AU,AD,HR]
PENDING='Pending Verification'; RETURN='Returned for Correction'; OK='Approved'
def err(n,msg):raise HTTPException(n,msg)
def obj(r):return dict(r) if r else {}
def digest(s):return hashlib.sha256(s.encode()).hexdigest()
def stamp():return datetime.now().astimezone().isoformat(timespec='seconds')
def install(core):
 app,db=core.app,core.db
 with db() as c:
  c.executescript("""
  CREATE TABLE IF NOT EXISTS campus_case(id INTEGER PRIMARY KEY,sid TEXT,term TEXT,course TEXT,UNIQUE(sid,term,course));
  CREATE TABLE IF NOT EXISTS campus_grant(id INTEGER PRIMARY KEY,cid INT,role TEXT,name TEXT,secret TEXT UNIQUE);
  CREATE TABLE IF NOT EXISTS campus_doc(cid INT,pid INT,code TEXT,state TEXT,step INT,body TEXT,rev INT,PRIMARY KEY(cid,pid,code));
  CREATE TABLE IF NOT EXISTS campus_file(id INTEGER PRIMARY KEY,cid INT,pid INT,code TEXT,label TEXT,name TEXT,mime TEXT,data BLOB,hash TEXT);
  CREATE TABLE IF NOT EXISTS campus_event(id INTEGER PRIMARY KEY,cid INT,pid INT,code TEXT,rev INT,role TEXT,name TEXT,action TEXT,notes TEXT,ts TEXT);
  CREATE TABLE IF NOT EXISTS campus_revision(cid INT,pid INT,code TEXT,rev INT,snapshot TEXT,PRIMARY KEY(cid,pid,code,rev));
  CREATE TABLE IF NOT EXISTS campus_plan(term TEXT,course TEXT,code TEXT,details TEXT,due TEXT,makeup TEXT,PRIMARY KEY(term,course,code));
  """)
 with db() as c:
  c.execute('CREATE TABLE IF NOT EXISTS campus_assign(grant_id INTEGER,cid INTEGER,pid INTEGER,PRIMARY KEY(grant_id,cid,pid))')
  c.execute('CREATE TABLE IF NOT EXISTS campus_binding(grant_id INTEGER,pid INTEGER,PRIMARY KEY(grant_id,pid))')
  c.execute('INSERT OR IGNORE INTO campus_assign SELECT g.id,g.cid,COALESCE(b.pid,0) FROM campus_grant g LEFT JOIN campus_binding b ON g.id=b.grant_id')
 import os
 demo=os.environ.get('AURAK_EXPLORER')=='yes' and core.DB_PATH.name=='demo.sqlite' and core.DB_PATH.parent.parent.name=='prototype_workspace'
 sessions={}
 def sync(c):
  c.execute('INSERT OR IGNORE INTO campus_case(sid,term,course) SELECT student_id,term,course_code FROM students')
 def identity(req):
  if demo:
   role=req.cookies.get('perspective',ST);return (role,'Demo '+role,0)
  token=req.cookies.get('aurak_session','')
  m=SESSIONS.get(token) or {}
  if m.get('expires',0)>time.time():return (MG,m['name'],0)
  s=sessions.get(token)
  if s and s[0]>time.time():return s[1:]
  err(401,'Sign in to continue.')
 @app.middleware('http')
 async def protect(req,nxt):
  path=req.url.path
  if req.method not in ('GET','HEAD','OPTIONS') and (origin:=req.headers.get('origin')) and urlsplit(origin).netloc!=req.headers.get('host'):return JSONResponse({'detail':'Cross-origin changes are disabled.'},403)
  if path.startswith('/api/') and path!='/api/manager/login':
   token=(req.headers.get('authorization') or '').removeprefix('Bearer ')
   if token in ('','session'):token=req.cookies.get('aurak_session','')
   if demo and identity(req)[0]==MG:
    token='local-manager-simulation';SESSIONS[token]=dict(name='Demo ARISE Manager',expires=time.time()+3600)
   if (SESSIONS.get(token) or {}).get('expires',0)<=time.time():return JSONResponse({'detail':'ARISE manager access required.'},401)
   if not req.headers.get('authorization') or req.headers.get('authorization')=='Bearer session':req.scope['headers']=[(k,v) for k,v in req.scope['headers'] if k!=b'authorization']+[(b'authorization',('Bearer '+token).encode())]
   if req.method=='POST':
    match=re.fullmatch(r'/api/placements/(\d+)/(assessment|gate/[^/]+|attendance|weekly-report(?:/\d+/review)?|plan)',path)
    if match:
     with db() as c:
      n=int(match.group(1));has=c.execute("SELECT 1 FROM campus_doc WHERE pid=? LIMIT 1",(n,)).fetchone()
     if has:return JSONResponse({'detail':'This placement uses signed forms. Open its role workspace to make this change.'},409)
   if path.endswith('/send') and '/communications/' in path:return JSONResponse({'detail':'Simulated notifications only.'},409)
  result=await nxt(req)
  if path.startswith(('/campus','/api/','/readiness/')):result.headers['Cache-Control']='no-store'
  result.headers['X-Content-Type-Options']='nosniff'
  return result
 def case(c,cid,who):
  if not demo and who[0]!=MG and not c.execute('SELECT 1 FROM campus_assign a JOIN campus_grant g ON g.id=a.grant_id WHERE a.cid=? AND g.id=? AND role=?',(cid,who[2],who[0])).fetchone():err(403,'This case is not assigned to you.')
  row=c.execute('SELECT k.*,s.program,s.school,s.entry_cohort,s.earned_credits,s.cgpa,s.prior_internship_status,s.academic_standing,s.course_code FROM campus_case k JOIN students s ON (k.sid,k.term,k.course)=(s.student_id,s.term,s.course_code) WHERE k.id=?',(cid,)).fetchone()
  if not row:err(404,'Case not found.')
  return dict(row)
 def placement(c,k,pid):
  p=obj(c.execute('SELECT p.*,o.start_date,o.end_date,o.term,o.role_title,e.legal_name FROM placements p JOIN opportunities o USING(opportunity_id) JOIN employers e USING(employer_id) WHERE p.placement_id=? AND p.student_id=? AND o.term=? AND o.course_code=?',(pid,k['sid'],k['term'],k['course'])).fetchone())
  if pid and not p:err(404,'Placement is not part of this case.')
  return p
 def get(c,k,pid,code):
  row=obj(c.execute('SELECT * FROM campus_doc WHERE cid=? AND pid=? AND code=?',(k['id'],pid,code)).fetchone())
  return dict(state=row.get('state','Not Started'),step=row.get('step',0),body=json.loads(row.get('body','{}')),rev=row.get('rev',0))
 def prep(code):return D[code]['stage'].startswith('01')
 def may(role,d):
  return demo or role in [MG,d['owner'],*d['review']] or (role==ST and d['code'] in ['GRADE','CLOSE'])
 def actor(d,r):return d['review'][r['step']] if r['state']==PENDING else d['owner']
 def deadline(c,k,p,code):
  """A published date, never one written into the code: the cycle ARISE configured decides."""
  cyc=portal_api.cycle_row(c,k['term'],k['course'])
  anchor=portal_api.ANCHOR.get(code)
  if anchor and cyc.get(anchor):return cyc[anchor]
  if p.get('start_date') and (code.startswith('WEEK') or code=='VISIT'):
   n=4 if code=='VISIT' else int(code[4:]);return (date.fromisoformat(p['start_date'])+timedelta(days=n*7-1)).isoformat()
  return ''
 def readplan(c,k,p,code):
  plan=obj(c.execute('SELECT details,due,makeup FROM campus_plan WHERE (term,course,code)=(?,?,?)',(k['term'],k['course'],code)).fetchone())
  return dict(details=plan.get('details') or 'Session or course instructions have not been published.',due=plan.get('due') or deadline(c,k,p,code),makeup=plan.get('makeup') or 'Contact ARISE for an approved make-up or reassessment before submitting.')
 def block(c,k,p,code):
  if prep(code):return ''
  if not p:return 'A confirmed selection is needed.'
  if code not in ['F2','F3'] and p['final_clearance']!='Cleared':return 'Complete placement clearance first.'
  required=(['HOURS','F5','FINAL','VISIT','LOG']+['WEEK'+str(i) for i in range(1,9)] if code=='GRADE' else ['GRADE','F4','F6','THANKS'] if code=='CLOSE' else [])
  for dep in required:
   if get(c,k,p['placement_id'],dep)['state']!=OK:return 'Awaiting '+D[dep]['title']+'.'
  return ''
 def scope(c,req,cid,pid,code):
  who=identity(req);k=case(c,cid,who);d=D.get(code)
  if not d or not may(who[0],d):err(403,'This form is restricted to its assigned participants.')
  if prep(code)!=(pid==0):err(400,'Wrong stage for this form.')
  p=placement(c,k,pid)
  if not demo and who[0] in [SI,AU,HR] and not c.execute('SELECT 1 FROM campus_binding WHERE grant_id=? AND pid=?',(who[2],pid)).fetchone():err(403,'Not assigned to this placement.')
  return who,k,p,d,get(c,k,pid,code)
 with db() as c:c.execute('CREATE TABLE IF NOT EXISTS campus_binding(grant_id INTEGER,pid INTEGER,PRIMARY KEY(grant_id,pid))')
 def log(c,k,pid,code,rev,who,action,notes):
  c.execute('INSERT INTO campus_event(cid,pid,code,rev,role,name,action,notes,ts) VALUES(?,?,?,?,?,?,?,?,?)',(k['id'],pid,code,rev,*who[:2],action,notes,stamp()))
 def result(r):return {'state':r['state'],'revision':r['rev']}
 @app.post('/campus/login')
 def login(x:dict):
  key=str(x.get('key',''));token=secrets.token_urlsafe(32)
  if secrets.compare_digest(digest(key),digest(MANAGER_KEY)):
   name='ARISE Manager';role=MG;SESSIONS[token]=dict(name=name,expires=time.time()+3600)
  else:
   with db() as c:g=c.execute('SELECT * FROM campus_grant WHERE secret=?',(digest(key),)).fetchone()
   if not g:err(401,'The access key was not recognized.')
   role,name=g['role'],g['name'];sessions[token]=(time.time()+3600,role,name,g['id'])
  res=JSONResponse(dict(role=role,name=name));res.set_cookie('aurak_session',token,httponly=True,samesite='strict',max_age=3600);return res
 @app.post('/campus/logout')
 def logout(req:Request):
  t=req.cookies.get('aurak_session','');sessions.pop(t,None);SESSIONS.pop(t,None);r=JSONResponse({'ok':True});r.delete_cookie('aurak_session');return r
 @app.get('/campus/me')
 def me(req:Request):
  who=identity(req)
  with db() as c:
   sync(c);cases=core.rows(c.execute('SELECT * FROM campus_case ORDER BY sid' if demo or who[0]==MG else 'SELECT DISTINCT k.* FROM campus_case k JOIN campus_assign g ON g.cid=k.id WHERE g.grant_id=? ORDER BY k.sid',() if demo or who[0]==MG else (who[2],)))
  with db() as c:people=core.rows(c.execute('SELECT id,role,name FROM campus_grant WHERE role!=? ORDER BY name',(ST,))) if who[0]==MG else []
  return dict(demo=demo,role=who[0],name=who[1],cases=cases,people=people)
 @app.post('/campus/{cid}/access')
 def grant(cid:int,x:dict,req:Request):
  who=identity(req)
  if who[0]!=MG:err(403,'ARISE Manager only.')
  role=x.get('role');name=str(x.get('name','')).strip()
  if role not in ROLES or not name or len(name)>100:err(400,'Choose a role and enter a name.')
  with db() as c:
   k=case(c,cid,who);pid=int(x.get('pid') or 0)
   if role in [SI,AU,HR] and not pid:err(400,'Assign this person to a selected placement first.')
   if pid:placement(c,k,pid)
   existing=x.get('existing')
   if existing:
    person=c.execute('SELECT * FROM campus_grant WHERE id=? AND role=?',(existing,role)).fetchone()
    if not person or role==ST:err(400,'Select an existing supervisor with the same role.')
    gid=person['id'];name=person['name'];key='Existing key remains valid'
   else:
    key=secrets.token_urlsafe(22);gid=c.execute('INSERT INTO campus_grant(cid,role,name,secret) VALUES(?,?,?,?)',(cid,role,name,digest(key))).lastrowid
   c.execute('INSERT OR IGNORE INTO campus_assign VALUES(?,?,?)',(gid,cid,pid))
   if pid:c.execute('INSERT OR IGNORE INTO campus_binding VALUES(?,?)',(gid,pid))
   log(c,k,pid,'ACCESS',0,who,'Assigned',role+': '+name);return dict(key=key,role=role,name=name)
 @app.post('/campus/{cid}/plan/{code}')
 def plan(cid:int,code:str,x:dict,req:Request):
  who=identity(req)
  if who[0] not in [MG,'ARISE Staff'] or code not in D:err(403,'ARISE Manager only.')
  with db() as c:
   k=case(c,cid,who);due=x.get('due','')
   if due:
    try:date.fromisoformat(due)
    except ValueError:err(400,'Invalid deadline.')
   if code=='FORM1' and due and due!=deadline(c,k,{},code) and not str(x.get('details','')).strip():err(400,'Record the published revised deadline authority in the instructions.')
   c.execute('INSERT OR REPLACE INTO campus_plan VALUES(?,?,?,?,?,?)',(k['term'],k['course'],code,str(x.get('details',''))[:6000],due,str(x.get('makeup',''))[:4000]))
   log(c,k,0,code,0,who,'Published plan','Course and term schedule updated');return {'ok':True}
 @app.get('/campus/{cid}/home')
 def home(cid:int,req:Request):
  who=identity(req)
  with db() as c:
   k=case(c,cid,who);ps=core.rows(c.execute('SELECT placement_id FROM placements JOIN opportunities USING(opportunity_id) WHERE student_id=? AND term=? AND course_code=?',(k['sid'],k['term'],k['course'])))
   ps=[placement(c,k,i['placement_id']) for i in ps if demo or who[0] not in [SI,AU,HR] or c.execute('SELECT 1 FROM campus_binding WHERE grant_id=? AND pid=?',(who[2],i['placement_id'])).fetchone()]
   tasks=[]
   for p in [{},*ps]:
    pid=p.get('placement_id',0)
    for code,d in D.items():
     if prep(code)!=(not pid) or not may(who[0],d):continue
     r=get(c,k,pid,code);responsible=actor(d,r) if r['state']!=OK else ''
     have={a[0] for a in c.execute('SELECT DISTINCT label FROM campus_file WHERE cid=? AND pid=? AND code=?',(k['id'],pid,code))}
     missing=[u for u in d['uploads'] if u not in have] if r['state'] in ('Draft',RETURN) else []
     tasks.append(dict(code=code,pid=pid,title=d['title'],stage=d['stage'],state=r['state'],responsible=responsible,due=readplan(c,k,p,code)['due'],blocked=block(c,k,p,code),missing_docs=missing))
   notices=[]
   for t in tasks:
    if e:=c.execute('SELECT action,notes,ts FROM campus_event WHERE cid=? AND pid=? AND code=? ORDER BY id DESC LIMIT 1',(cid,t['pid'],t['code'])).fetchone():
     notices.append(dict(title=t['title'],**dict(e)))
   elig=core.eligibility(c,k);opps=[]
   if who[0] in [ST,MG] and elig['status']=='Academically eligible':
    for o in c.execute("SELECT o.*,e.legal_name FROM opportunities o JOIN employers e USING(employer_id) WHERE o.term=? AND o.course_code=? AND o.approval_status='Approved' AND e.site_approval_status='Approved' AND e.host_status='Accepting' AND o.close_date>=?",(k['term'],k['course'],core.today().isoformat())):
     if core.role_suitable(c,dict(student_id=k['sid'],**k),dict(o)):opps.append(dict(o))
   applications=core.rows(c.execute('SELECT a.application_id,a.status,a.opportunity_id,o.role_title,o.close_date FROM applications a JOIN opportunities o USING(opportunity_id) WHERE a.student_id=? AND o.course_code=? AND o.term=?',(k['sid'],k['course'],k['term'])))
   if who[0] in [SI,AU,HR]:k={i:k[i] for i in ['id','sid','course','term','program']};elig={};applications=[]
   past=core.rows(c.execute("SELECT activity_name,status,verified_by FROM preparation WHERE student_id=? AND term=? AND status!='Not started'",(k['sid'],k['term']))) if who[0] in [MG,ST,AC] else []
   survey_status=[dict(code=code,pid=p['placement_id'],title=D[code]['title'],state=get(c,k,p['placement_id'],code)['state']) for p in ps for code in ['F5','F6']] if who[0]==ST else []
   if k.get('term') and k.get('course'):
    k['app_id']=portal_api.app_id(k)
    nm=c.execute('SELECT full_name,source FROM student_directory WHERE student_id=?',(k['sid'],)).fetchone()
    k['full_name']=nm['full_name'] if nm else ''
    k['identity_source']=nm['source'] if nm else 'Not connected to the student information system'
   return dict(as_of=core.today().isoformat(),case=k,cycle=portal_api.cycle_row(c,k.get('term',''),k.get('course','')),legacy=past,survey_status=survey_status,placements=ps,tasks=tasks,notifications=sorted(notices,key=lambda n:n['ts'],reverse=True)[:8],eligibility=elig,opportunities=opps,applications=applications)
 # Internal read model for the local Dash application; reuse the same case rules.
 if demo:
  def dashboard_cases():
   from starlette.requests import Request
   req=Request({'type':'http','headers':[(b'cookie',b'perspective="ARISE Manager"')]})
   return [home(row['id'],req) for row in me(req)['cases']]
  app.state.dashboard_cases=dashboard_cases
 @app.get('/campus/{cid}/{pid}/{code}')
 def detail(cid:int,pid:int,code:str,req:Request):
  with db() as c:
   who,k,p,d,r=scope(c,req,cid,pid,code)
   files=core.rows(c.execute('SELECT id,label,name FROM campus_file WHERE cid=? AND pid=? AND code=?',(cid,pid,code)))
   if who[0] in [SI,AU,HR]:files=[a for a in files if a['label']!='Insurance ID (both sides)']
   resources=core.rows(c.execute("SELECT resource_id,title,instructions,question,options,video_url FROM learning_resources WHERE activity_code=? AND program IN (?, '*')",(code,k['program']))) if prep(code) else []
   if code=='HOURS' and r['state']=='Not Started':
    r['body']['Daily entries']=[{'date':a['work_date'],'in':a['check_in'],'out':a['check_out'],'break':a['break_minutes']} for a in c.execute('SELECT * FROM attendance WHERE placement_id=? ORDER BY work_date',(pid,))]
   hdr={'Student ID':k['sid'],'Programme':k['program'],'Course':k['course'],'Term':k['term']}
   if p:hdr.update({'Host':p['legal_name'],'Placement role':p['role_title'],'Placement dates':str(p['start_date'])+' – '+str(p['end_date'])})
   locked=[]
   if code=='FORM1':
    hdr.update({'School':k['school'],'Earned credits':k['earned_credits'],'CGPA':k['cgpa']})
    # Verified student data is written in, not asked for. The student cannot edit these, and the
    # stored answer always matches the record the university holds.
    nm=c.execute('SELECT full_name FROM student_directory WHERE student_id=?',(k['sid'],)).fetchone()
    em=c.execute('SELECT student_email FROM students WHERE student_id=? AND term=? AND course_code=?',(k['sid'],k['term'],k['course'])).fetchone()
    verified={'Full name':(nm['full_name'] if nm else ''),'AURAK email':(em['student_email'] if em else '')}
    for label,value in verified.items():
     if value:r['body'][label]=value;locked.append(label)
    hdr['Application ID']=portal_api.app_id(k)
   if r['state']==OK:
    saved=c.execute('SELECT snapshot FROM campus_revision WHERE (cid,pid,code,rev)=(?,?,?,?)',(cid,pid,code,r['rev'])).fetchone()
    if saved:hdr=json.loads(saved[0])['header']
   return dict(**d,**r,locked=locked,header=hdr,resources=resources,plan=readplan(c,k,p,code),files=files,reference=REF.get(d['source'],''),history=core.rows(c.execute('SELECT rev,role,name,action,notes,ts FROM campus_event WHERE cid=? AND pid=? AND code=? ORDER BY id',(cid,pid,code))),blocked=block(c,k,p,code),responsible=actor(d,r))
 def editable(who,d,r):
  if who[0]!=d['owner'] or r['state'] not in ['Not Started','Draft',RETURN]:err(403,'Only the assigned author can edit an open draft.')
 def write(c,k,pid,code,r):
  c.execute('INSERT OR REPLACE INTO campus_doc VALUES(?,?,?,?,?,?,?)',(k['id'],pid,code,r['state'],r['step'],json.dumps(r['body']),r['rev']))
 @app.post('/campus/{cid}/{pid}/{code}/upload')
 async def upload(cid:int,pid:int,code:str,req:Request,label:str=Form(...),file:UploadFile=File(...)):
  raw=await file.read(8*1024*1024+1)
  if not raw or len(raw)>8*1024*1024:err(400,'Use a file under 8 MB.')
  ext=(file.filename or '').split('.')[-1].lower();valid={'pdf':raw.startswith(b'%PDF-'),'jpg':raw.startswith(b'\xff\xd8\xff'),'jpeg':raw.startswith(b'\xff\xd8\xff'),'png':raw.startswith(b'\x89PNG\r\n\x1a\n')}
  if ext=='docx':
   try:
    with zipfile.ZipFile(io.BytesIO(raw)) as z:valid[ext]='word/document.xml' in z.namelist()
   except zipfile.BadZipFile:pass
  if not valid.get(ext):err(400,'Use a PDF, DOCX, PNG or JPEG matching its file type.')
  with db() as c:
   c.execute('BEGIN IMMEDIATE');who,k,p,d,r=scope(c,req,cid,pid,code);editable(who,d,r)
   if label not in [*d['uploads'],*d.get('extra',[]),'Visa','Supporting document']:err(400,'Unknown attachment type.')
   c.execute('DELETE FROM campus_file WHERE (cid,pid,code,label)=(?,?,?,?)',(cid,pid,code,label))
   c.execute('INSERT INTO campus_file(cid,pid,code,label,name,mime,data,hash) VALUES(?,?,?,?,?,?,?,?)',(cid,pid,code,label,re.split(r'[/\\]',file.filename)[-1][:150],'application/octet-stream',raw,hashlib.sha256(raw).hexdigest()))
   r.update(state='Draft',rev=r['rev']+1);write(c,k,pid,code,r);log(c,k,pid,code,r['rev'],who,'Attachment saved',label);return result(r)
 @app.get('/campus/{cid}/{pid}/{code}/file/{fid}')
 def download(cid:int,pid:int,code:str,fid:int,req:Request,inline:int=0):
  with db() as c:
   who,*_=scope(c,req,cid,pid,code)
   a=c.execute('SELECT * FROM campus_file WHERE (id,cid,pid,code)=(?,?,?,?)',(fid,cid,pid,code)).fetchone()
   if not a or (who[0] in [SI,AU,HR] and a['label']=='Insurance ID (both sides)'):err(404,'File not available.')
   kind={'pdf':'application/pdf','png':'image/png','jpg':'image/jpeg','jpeg':'image/jpeg'}.get(a['name'].rsplit('.',1)[-1].lower())
   if inline and kind and bytes(a['data'][:8]).startswith({'application/pdf':b'%PDF-','image/png':b'\x89PNG','image/jpeg':b'\xff\xd8\xff'}[kind]):
    # Preview in the review screen: validated type, sandboxed, never executed.
    return Response(a['data'],media_type=kind,headers={'Content-Disposition':"inline; filename*=UTF-8''"+quote(a['name'],safe=''),**({} if kind=='application/pdf' else {'Content-Security-Policy':'sandbox'})})
   return Response(a['data'],media_type='application/octet-stream',headers={'Content-Disposition':"attachment; filename*=UTF-8''"+quote(a['name'],safe='')})
 def checkbody(c,k,p,d,b):
  for v in d['fields']:
   label=v['label'];x=b.get(label)
   if x is not None and v['kind'] in ('text','date','select') and not isinstance(x,str):err(422,'Invalid entry: '+label)
   if isinstance(x,str):x=x.strip()
   if v['required'] and (x is None or x=='' or x is False or x==[]):err(422,'Complete: '+label)
   if x is None or x=='':continue
   if v['kind']=='select' and x not in v['options']:err(422,'Choose an available option: '+label)
   if v['kind']=='check' and x is not True:err(422,'Confirmation required: '+label)
   if v['kind']=='score':
    try:assert 0<=float(x)<=100
    except (AssertionError,ValueError,TypeError):err(422,'Enter a mark between 0 and 100.')
   if v['kind']=='date':
    try:date.fromisoformat(x)
    except (TypeError,ValueError):err(422,'Invalid date: '+label)
  code=d['code'];pid=p.get('placement_id',0);need=list(d['uploads'])
  if code in readiness.CODES and not c.execute('SELECT 1 FROM readiness_attempt WHERE cid=? AND module=? AND score>=4',(k['id'],int(code[-1]))).fetchone():
   err(422,'Pass the module quiz before submitting preparation evidence.')
  # Workshop attendance is checked against the register ARISE publishes, so a student cannot pass
  # the requirement on their own say-so once a session exists for their cycle.
  if code in portal_api.REGISTERED and b.get('Attendance route')!='Approved make-up':
   okay,why=portal_api.register_check(c,k['term'],k['course'],code,k['sid'],str(b.get('Session attended','') or '').strip())
   if not okay:err(422,why)
  if code=='FORM1':
   if b.get('Visa applicable?')=='Yes':need.append('Visa')
   if b.get('Confidential adjustment requested?')=='Yes' and not b.get('Confidential adjustment details','').strip():err(422,'Describe the adjustment privately for your school.')
  have={r[0] for r in c.execute('SELECT label FROM campus_file WHERE (cid,pid,code)=(?,?,?)',(k['id'],pid,code))}
  if missing:=set(need)-have:err(422,'Attach: '+', '.join(sorted(missing)))
  if code=='F5' and not any(b.get(v['label']) in ['1','2','3','4','5'] for v in d['fields']):err(422,'Rate at least one observed criterion.')
  if code=='HOURS' and any(get(c,k,pid,'WEEK'+str(i))['state']!=OK for i in range(1,9)):
   err(409,'Save as draft until all eight weekly reports are confirmed; then reconcile the final attendance sheet.')
  if code=='HOURS' or code.startswith('WEEK'):
   if not isinstance(b.get('Daily entries'),list):err(422,'Enter daily attendance rows.')
   # Each row is checked on its own so the message names the day and the reason, rather than
   # asking the student to hunt through the sheet for whatever was wrong.
   seen={};problems=[]
   for n,row in enumerate(b['Daily entries'],1):
    where='Row '+str(n)
    try:
     day=date.fromisoformat(row['date']).isoformat()
    except (TypeError,KeyError,ValueError):
     problems.append(where+': enter a valid date.');continue
    where='Row '+str(n)+' ('+day+')'
    try:
     start=datetime.strptime(row['in'],'%H:%M');end=datetime.strptime(row['out'],'%H:%M');mins=int(row['break'])
    except (TypeError,KeyError,ValueError):
     problems.append(where+': enter a start time, a finish time and the break in minutes.');continue
    net=(end-start).total_seconds()/60-mins
    if day>core.today().isoformat():problems.append(where+': this date is in the future.')
    elif day in seen:problems.append(where+': this date is already entered on row '+str(seen[day])+'.')
    elif p['start_date'] and day<p['start_date']:problems.append(where+': before the placement started on '+p['start_date']+'.')
    elif p['end_date'] and day>p['end_date']:problems.append(where+': after the placement ended on '+p['end_date']+'.')
    elif mins<0:problems.append(where+': the break cannot be negative.')
    elif net<=0:problems.append(where+': the finish time and break leave no worked time.')
    elif net>1440:problems.append(where+': more hours than there are in a day.')
    elif code.startswith('WEEK') and p['start_date'] and (date.fromisoformat(day)-date.fromisoformat(p['start_date'])).days//7+1!=int(code[4:]):
     wk=(date.fromisoformat(day)-date.fromisoformat(p['start_date'])).days//7+1
     problems.append(where+': this day falls in week '+str(wk)+', not week '+code[4:]+'.')
    else:seen[day]=n
   if problems:err(422,'; '.join(problems[:6])+('' if len(problems)<=6 else '; and '+str(len(problems)-6)+' more'))
   if code=='HOURS':
    signed={row['work_date']:row for row in c.execute('SELECT * FROM attendance WHERE placement_id=? AND verified_hours IS NOT NULL',(pid,))}
    for day,row in signed.items():
     if not any(x['date']==day and x['in']==row['check_in'] and x['out']==row['check_out'] and int(x['break'])==row['break_minutes'] for x in b['Daily entries']):err(422,'Reconcile the signed weekly attendance for '+day+' before submitting.')

 def grade(c,k,p,b):
  pid=p['placement_id'];h=get(c,k,pid,'HOURS')['body']['Daily entries']
  def mins(t):a,z=map(int,t.split(':'));return a*60+z
  hours=sum(mins(x['out'])-mins(x['in'])-int(x['break']) for x in h)/60
  rule=c.execute('SELECT rule_json FROM placement_requirements WHERE placement_id=?',(pid,)).fetchone()
  rule=json.loads(rule[0]) if rule else core.course_rule(c,k['course'],k['entry_cohort'])
  if not rule:err(409,'Confirm course and cohort requirements before grading.')
  start=date.fromisoformat(p['start_date'] or min(x['date'] for x in h));weeks=len({(date.fromisoformat(x['date'])-start).days//7 for x in h})
  host=get(c,k,pid,'F5')['body'];ratings=[int(host[v['label']]) for v in D['F5']['fields'] if v['options']==['1','2','3','4','5','N/A'] and host[v['label']]!='N/A']
  hostscore=float(b['Confirmed Form 5 percentage'])
  if hours<rule['minimum_hours'] or weeks<(rule['required_weeks'] or 0) or host['Supervisor evaluation under the approved syllabus']!='Satisfactory':err(409,'Mandatory completion criteria outstanding: check verified hours, weeks and host evaluation.')
  scores=[float(b[v['label']]) for v in D['GRADE']['fields'][:4]];score=round(sum(x*y for x,y in zip(scores,[.30,.15,.20,.15]))+.20*hostscore,1)
  letter=next(g for cutoff,g in [(90,'A'),(85,'B+'),(80,'B'),(75,'C+'),(70,'C'),(65,'D+'),(60,'D'),(0,'F')] if score>=cutoff)
  c.execute('INSERT OR REPLACE INTO assessment VALUES(?,?,?,?,?,?,?,?,?,?,?)',(pid,scores[0],scores[1],hostscore,scores[2],scores[3],weeks,1,score,letter,'Academic decision recorded'))
  b['Recorded assessment']=f'{score}% · {letter} · {hours:g} verified hours over {weeks} weeks'
 def approved(c,k,p,d,b,who):
  code=d['code'];pid=p.get('placement_id',0)
  if prep(code):
   sid,term=k['sid'],k['term'];core.ensure_preparation(c,sid,term)
   ref=f"CASE-{k['id']}-{code}"
   if code=='FORM1':
    c.execute('INSERT OR REPLACE INTO form1 VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',(sid,term,k['course'],*(b['Learning objective '+str(i)] for i in (1,2,3)),b['Preferred sites and contact details (or matching request)'],'',int(b['Placement route']=='ARISE opportunities'),ref,stamp(),'Submitted'))
   else:
    c.execute('INSERT OR REPLACE INTO trusted_preparation_records(reference,student_id,term,activity_code,source,outcome,issued_at,recorded_by) VALUES(?,?,?,?,?,?,?,?)',(ref,sid,term,code,core.SOURCE_BY_ACTIVITY[code],'Pass',core.today().isoformat(),who[1]))
    c.execute('INSERT OR REPLACE INTO preparation_submissions VALUES(?,?,?,?,?)',(sid,term,code,ref,stamp()))
   c.execute("UPDATE preparation SET status='Complete',verified_by=?,completion_date=?,result='Pass' WHERE student_id=? AND term=? AND activity_code=?",(who[1],core.today().isoformat(),sid,term,code))
  if code=='F2':c.execute('UPDATE placements SET tripartite_form2=1 WHERE placement_id=?',(pid,))
  if code=='F3':
   if b['Site recommendation']!='Suitable for placement':err(409,'Return Form 3 until material findings are resolved.')
   c.execute('UPDATE placements SET host_acceptance=1,initial_site_visit=1,safety_cleared=1,academic_approval=1,training_plan_form3=1 WHERE placement_id=?',(pid,))
   for i in range(1,9):c.execute('INSERT OR REPLACE INTO weekly_plans VALUES(?,?,?,?,?,?,?)',(pid,i,b[f'Week {i} · tasks, skills and expected outcomes'],b['Objectives, delivery methods, evidence and review schedule'],'See signed Form 3',who[1],stamp()))
  if code.startswith('WEEK'):
   c.execute('INSERT OR REPLACE INTO weekly_reports VALUES(?,?,?,?,?,?,?,?,?,?,?)',(pid,int(code[4:]),*[b[v['label']] for v in d['fields'][:5]],'Approved',stamp(),who[1],'Digitally confirmed by site and academic supervisors'))
  if code=='HOURS' or code.startswith('WEEK'):
   for x in b['Daily entries']:
    def minutes(t):a,z=map(int,t.split(':'));return a*60+z
    hrs=(minutes(x['out'])-minutes(x['in'])-int(x['break']))/60
    c.execute('INSERT INTO attendance(placement_id,work_date,check_in,check_out,break_minutes,claimed_hours,tasks,verified_hours,verified_by) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(placement_id,work_date) DO UPDATE SET check_in=excluded.check_in,check_out=excluded.check_out,break_minutes=excluded.break_minutes,claimed_hours=excluded.claimed_hours,verified_hours=excluded.verified_hours,verified_by=excluded.verified_by',(pid,x['date'],x['in'],x['out'],x['break'],hrs,x.get('tasks',''),hrs,who[1]))
  if code=='GRADE':grade(c,k,p,b)
 @app.post('/campus/{cid}/{pid}/{code}/act')
 def act(cid:int,pid:int,code:str,x:dict,req:Request):
  with db() as c:
   c.execute('BEGIN IMMEDIATE');who,k,p,d,r=scope(c,req,cid,pid,code)
   if not isinstance(x.get('body',{}),dict):err(422,'Invalid form content.')
   if x.get('rev')!=r['rev']:err(409,'This form changed. Reopen it before continuing.')
   if reason:=block(c,k,p,code):err(409,reason)
   action=x.get('action');notes=str(x.get('notes','')).strip()[:4000]
   if action in ['draft','submit']:
    editable(who,d,r);body=x.get('body',{})
    if not isinstance(body,dict) or len(json.dumps(body))>200000:err(422,'Invalid form content.')
    r['body']={v['label']:body[v['label']] for v in d['fields'] if v['label'] in body}
    if action=='submit':
     checkbody(c,k,p,d,r['body'])
     if x.get('attest') is not True:err(422,'Confirm this submission to sign it.')
     r.update(state=PENDING if d['review'] else OK,step=0)
    else:r['state']='Draft'
   elif action in ['approve','return']:
    if r['state']!=PENDING or actor(d,r)!=who[0]:err(403,'This decision belongs to the next assigned reviewer.')
    if action=='return':
     if not notes:err(422,'Explain what needs correcting.')
     r.update(state=RETURN,step=0)
    else:
     if x.get('attest') is not True:err(422,'Confirm review before signing.')
     if code=='F5' and who[0]==AC and not notes:err(422,'Record how you reviewed the host evaluation against the syllabus.')
     if prep(code) and who[0]==MG:
      if x.get('verified') is not True or not notes:err(422,'Check identity, authenticity and relevance; record the source you checked.')
      if code=='WRA' and x.get('passed') is not True:err(422,'Verify a passing result or return for reassessment.')
      if code=='FORM1':
       submitted=c.execute("SELECT MIN(ts) FROM campus_event WHERE cid=? AND pid=0 AND code='FORM1' AND action='submit'",(cid,)).fetchone()[0]
       # Only a published deadline can make an application late. With no cycle configured there is
       # no date to be late against, and inventing one would reject a valid application.
       published=readplan(c,k,p,code)['due']
       if submitted and published and submitted[:10]>published:err(409,'Late application. Confirm a revised university deadline or refer this case to ARISE.')

     r['step']+=1
     if r['step']==len(d['review']):r['state']=OK
   else:err(400,'Unknown action.')
   if r['state']==OK:approved(c,k,p,d,r['body'],who)
   r['rev']+=1;write(c,k,pid,code,r);log(c,k,pid,code,r['rev'],who,action,notes)
   if action!='draft':
    metadata={'Student ID':k['sid'],'Programme':k['program'],'Course':k['course'],'Term':k['term']}
    if code=='FORM1':metadata.update({'School':k['school'],'Earned credits':k['earned_credits'],'CGPA':k['cgpa']})
    if p:metadata.update({'Host':p['legal_name'],'Role':p['role_title'],'Dates':str(p['start_date'])+' – '+str(p['end_date'])})
    attachments=core.rows(c.execute('SELECT label,name,hash FROM campus_file WHERE cid=? AND pid=? AND code=?',(cid,pid,code)))
    snap=dict(header=metadata,form=r,attachments=attachments,actor=who[:2],action=action,notes=notes)
    c.execute('INSERT INTO campus_revision VALUES(?,?,?,?,?)',(cid,pid,code,r['rev'],json.dumps(snap)))
    recipient=(actor(d,r) if r['state']!=OK else d['owner']).lower().replace(' ','-')+'@example.invalid'
    c.execute("INSERT OR IGNORE INTO communications(dedupe_key,recipient,subject,body,created_at) VALUES(?,?,?,?,?)",(f'campus:{cid}:{pid}:{code}:{r["rev"]}',recipient,d['title']+' · '+r['state'],'Open the assigned case to review the update.',stamp()))
   return result(r)
 @app.get('/campus/{cid}/{pid}/{code}/download')
 def export(cid:int,pid:int,code:str,req:Request):
  v=detail(cid,pid,code,req)
  if v['state']!=OK:err(409,'The signed copy becomes available after approval.')
  esc=lambda x:html.escape(str(x));body=''.join('<h3>'+esc(key)+'</h3><p>'+esc(val if not isinstance(val,list) else '\n'.join(' · '.join(map(str,row.values())) for row in val))+'</p>' for key,val in v['body'].items())
  signatures=''.join('<li>'+esc(' · '.join(str(e[a]) for a in ('ts','name','role','action','notes')))+'</li>' for e in v['history'] if e['action']!='draft')
  with db() as c:k=case(c,cid,identity(req))
  h=f'<!doctype html><meta charset=utf-8><title>{esc(v["title"])}</title><style>body{{font:16px/1.5 system-ui;max-width:800px;margin:40px auto;color:#19354c}}h1{{color:#84233b}}p,pre{{white-space:pre-wrap}}small{{color:#555}}</style><strong>AURAK · ARISE</strong><h1>{esc(v["title"])}</h1><p>{esc(k["sid"])} · {esc(k["term"])} · {esc(k["course"])} · Approved</p>{body}<h2>Supporting documents</h2>'+''.join('<p>'+esc(a['label']+': '+a['name'])+'</p>' for a in v['files'])+'<h2>Signatures and decisions</h2><ul>'+signatures+'</ul>'
  h+='<h2>Case details</h2>'+''.join('<p>'+esc(a)+': '+esc(b)+'</p>' for a,b in v['header'].items())
  if code=='F2':h+='<h2>Agreement terms</h2><pre>'+esc(v['reference'])+'</pre>'
  return Response(h,media_type='text/html',headers={'Content-Disposition':f'attachment; filename="AURAK-case-{cid}-{pid}-{code}.html"'})
 @app.post('/campus/{cid}/apply/{oid}')
 def apply(cid:int,oid:str,req:Request):
  who=identity(req)
  if who[0]!=ST:err(403,'Student action.')
  with db() as c:
   k=case(c,cid,who)
   o=c.execute('SELECT course_code,term FROM opportunities WHERE opportunity_id=?',(oid,)).fetchone()
   if not o or tuple(o)!=(k['course'],k['term']):err(403,'Role not available for this case.')
   if get(c,k,0,'FORM1')['state']!=OK:err(409,'Complete Form 1 approvals first.')
  return core.apply(core.ApplicationIn(student_id=k['sid'],opportunity_id=oid))
 @app.post('/campus/{cid}/{pid}/clearance')
 def clear(cid:int,pid:int,req:Request):
  who=identity(req)
  if who[0]!=MG:err(403,'ARISE Manager action.')
  with db() as c:
   k=case(c,cid,who);placement(c,k,pid)
   for code in [i for i in D if prep(i)]+['F2','F3']:
    if get(c,k,0 if prep(code) else pid,code)['state']!=OK:err(409,'Outstanding: '+D[code]['title'])
  return core.clear_placement(pid,who[1])
 @app.get('/campus/manager/queue')
 def manager_queue(req:Request):
  if identity(req)[0]!=MG:err(403,'Manager access required.')
  with db() as c:
   found=[]
   for r in c.execute("SELECT c.sid,c.term,c.course,d.* FROM campus_doc d JOIN campus_case c ON c.id=d.cid WHERE state=? ORDER BY c.sid",(PENDING,)):
    if D[r['code']]['review'][r['step']]==MG:found.append(dict(cid=r['cid'],pid=r['pid'],code=r['code'],student=r['sid'],title=D[r['code']]['title']))
   return found
 @app.post('/campus/{cid}/quiz/{rid}')
 def quiz(cid:int,rid:int,x:dict,req:Request):
  who=identity(req)
  if who[0]!=ST:err(403,'Student action.')
  with db() as c:
   k=case(c,cid,who);r=c.execute("SELECT * FROM learning_resources WHERE resource_id=? AND program IN ('*',?)",(rid,k['program'])).fetchone()
   n=x.get('option')
   if not r or type(n)!=int or not 0<=n<len(json.loads(r['options'])):err(422,'Choose an answer.')
   passed=n==r['correct_option'];aid=c.execute('INSERT INTO learning_attempts(resource_id,student_id,term,option,passed,created_at) VALUES(?,?,?,?,?,?)',(rid,k['sid'],k['term'],n,passed,stamp())).lastrowid
   return dict(message=f'Knowledge check passed. Completion reference: QUIZ-{aid}. Submit evidence for ARISE review.' if passed else 'Review the material and try again.')
 @app.post('/campus/{cid}/student-service/{service}')
 def student_service(cid:int,service:str,x:dict,req:Request):
  who=identity(req)
  if who[0]!=ST:err(403,'Student action.')
  with db() as c:
   k=case(c,cid,who)
   if service=='concern':
    notes=str(x.get('summary','')).strip()
    if len(notes)<10:err(422,'Describe the concern.')
    pid=int(x.get('pid') or 0);placement(c,k,pid)
    c.execute("INSERT INTO concerns(student_id,placement_id,category,summary,status,owner,created_at) VALUES(?,?,?,?,'Open',?,?)",(k['sid'],pid or None,'Supervision',notes[:4000],'Academic supervisor / ARISE',stamp()))
   elif service=='self-placement':
    vals=[str(x.get(i,'')).strip() for i in ['company','role','duties','reference']]
    if not all(vals):err(422,'Complete the host, role, duties and evidence reference.')
    c.execute('INSERT INTO self_placements(student_id,term,company,role_title,contact_email,duties,document_reference,submitted_at) VALUES(?,?,?,?,?,?,?,?)',(k['sid'],k['term'],vals[0],vals[1],'host@example.invalid',vals[2],vals[3],stamp()))
   else:err(404,'Unknown service.')
   return {'message':'Received. Your case is awaiting review.'}

 import employers as _emp
 _emp.install(core,identity,MG,err)
 import setup_wizard as _sw
 _sw.install(core,identity,MG,err)
 portal_api.install(core,identity,case,err,D,MG,ST)
 readiness.install(core,case,identity,approved,get,log,write,D,err,ST,MG,OK,demo)
