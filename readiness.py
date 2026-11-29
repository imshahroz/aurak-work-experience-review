"""Server-side internship-readiness lessons, grading and certificate records."""
import html
import json
from pathlib import Path
from uuid import uuid4
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import Request
from fastapi.responses import HTMLResponse

CONTENT=json.loads(Path(__file__).with_name('readiness_content.json').read_text(encoding='utf8'))
CODES=tuple(f'SKILL{i}' for i in range(1,6))
DDL=("""
 CREATE TABLE IF NOT EXISTS readiness_attempt (
  id INTEGER PRIMARY KEY, cid INTEGER NOT NULL, module INTEGER NOT NULL,
  student_name TEXT NOT NULL, student_id TEXT NOT NULL,
  attempted_at TEXT NOT NULL, score INTEGER NOT NULL, answers TEXT NOT NULL
 );
 CREATE INDEX IF NOT EXISTS readiness_attempt_case ON readiness_attempt(cid,module,id);
 CREATE TABLE IF NOT EXISTS readiness_certificate (
  cid INTEGER PRIMARY KEY, certificate_id TEXT UNIQUE NOT NULL, student_name TEXT NOT NULL,
  student_id TEXT NOT NULL, issued_at TEXT NOT NULL
 );
""")

def init(db):
 with db() as c:c.executescript(DDL)

def install(core,case,identity,approved,get,log,write,D,err,ST,MG,OK,demo):
 db=core.db
 init(db)
 def at():
  return datetime.now(ZoneInfo('Asia/Dubai')).isoformat(timespec='seconds')
 def passed(c,cid):
  return {r['module']:r['completed_at'] for r in c.execute('SELECT module,MIN(attempted_at) completed_at FROM readiness_attempt WHERE cid=? AND score>=4 GROUP BY module',(cid,))}
 def name(c,k):
  saved=get(c,k,0,'FORM1')['body'].get('Full name','').strip()
  if saved:return saved
  if demo:return 'Demo Student '+k['sid']
  err(409,'Enter your full name in Form 1 and save it first.')
 def check(c,cid,req):
  who=identity(req)
  if who[0] not in (ST,MG,'ARISE Staff'):
   err(403,'Readiness records are available to the student and ARISE.')
  return who,case(c,cid,who)
 @core.app.get('/readiness/{cid}')
 def summary(cid:int,req:Request):
  with db() as c:
   who,k=check(c,cid,req);done=passed(c,cid)
   counts={r['module']:dict(r) for r in c.execute('SELECT module,COUNT(*) attempts, MAX(score) best FROM readiness_attempt WHERE cid=? GROUP BY module',(cid,))}
   cert=c.execute('SELECT certificate_id,issued_at FROM readiness_certificate WHERE cid=?',(cid,)).fetchone()
   return dict(modules=[dict(number=i,title=m['title'],passed=i in done,completed_at=done.get(i),locked=any(j not in done for j in range(1,i)),**{k:v for k,v in counts.get(i,{}).items() if k!='module'}) for i,m in enumerate(CONTENT,1)],certificate=dict(cert) if cert else None)
 def lesson_number(n):
  if not 1<=n<=5:err(404,'Module not found.')
 @core.app.get('/readiness/{cid}/lesson/{n}')
 def lesson(cid:int,n:int,req:Request):
  lesson_number(n)
  with db() as c:
   who,k=check(c,cid,req);done=passed(c,cid)
   if any(j not in done for j in range(1,n)):err(409,'Pass the preceding modules first.')
   m=CONTENT[n-1]
   rows=c.execute('SELECT attempted_at,score,answers FROM readiness_attempt WHERE cid=? AND module=? ORDER BY id DESC',(cid,n)).fetchall()
   history=[dict(attempted_at=r['attempted_at'],score=r['score']) for r in rows]
   latest=None
   if rows:
    latest=[dict(selected=a,correct=q['correct'],explanation=q['explanation']) for a,q in zip(json.loads(rows[0]['answers']),m['questions'])]
   return dict(**{k:v for k,v in m.items() if k!='questions'},questions=[dict(prompt=q['prompt'],options=q['options']) for q in m['questions']],history=history,feedback=latest,passed=n in done,can_submit=who[0]==ST and n not in done)
 @core.app.post('/readiness/{cid}/lesson/{n}')
 def submit(cid:int,n:int,x:dict,req:Request):
  lesson_number(n);answers=x.get('answers')
  if not isinstance(answers,list) or len(answers)!=5 or any(type(a) is not int or a not in range(4) for a in answers):
   err(422,'Choose one answer for each of the five questions.')
  with db() as c:
   c.execute('BEGIN IMMEDIATE')
   who,k=check(c,cid,req)
   if who[0]!=ST:err(403,'Switch to Student to take the quiz.')
   done=passed(c,cid)
   if n in done:err(409,'This module is already passed.')
   if any(j not in done for j in range(1,n)):err(409,'Pass the preceding modules first.')
   student=name(c,k);ts=at();m=CONTENT[n-1];score=sum(a==q['correct'] for a,q in zip(answers,m['questions']))
   c.execute('INSERT INTO readiness_attempt(cid,module,student_name,student_id,attempted_at,score,answers) VALUES(?,?,?,?,?,?,?)',(cid,n,student,k['sid'],ts,score,json.dumps(answers)))
   if score>=4:
    d=D[CODES[n-1]];r=get(c,k,0,d['code'])
    b={'Approved module title':m['title'],'Provider and completion reference':f'AURAK Internship Readiness · {score}/5','Completion date':ts[:10]}
    if r['state'] in ('Not Started','Draft','Returned for Correction'):
     r.update(state='Draft',body={**r['body'],**b},rev=r['rev']+1)
     write(c,k,0,d['code'],r)
     log(c,k,0,d['code'],r['rev'],who,'Quiz passed',f'{score}/5. Submit evidence for ARISE Manager verification.')
    if len(passed(c,cid))==5:
     c.execute('INSERT INTO readiness_certificate VALUES (?,?,?,?,?)',(cid,'AURAK-IR-'+uuid4().hex[:12].upper(),student,k['sid'],ts))
   return dict(score=score,passed=score>=4)
 @core.app.get('/readiness/{cid}/certificate')
 def certificate(cid:int,req:Request):
  with db() as c:
   who,k=check(c,cid,req)
   r=c.execute('SELECT * FROM readiness_certificate WHERE cid=?',(cid,)).fetchone()
   if not r:err(404,'Pass all five modules to earn the certificate.')
   name,sid,num,ts=(html.escape(r[key]) for key in ('student_name','student_id','certificate_id','issued_at'))
   watermark='<aside>Prototype sample · Not an official credential</aside>' if demo else ''
   return HTMLResponse(f'''<!doctype html><html lang="en"><meta charset="utf-8"><title>Certificate of Completion</title><style>body{{max-width:800px;margin:3rem auto;padding:3rem;text-align:center;border:4px solid #a2262c;font:1.15rem/1.65 system-ui;color:#2e4f6e}}h1{{color:#a2262c}}aside{{font-size:.9rem}}@media print{{button{{display:none}}}}</style>{watermark}<h1>Certificate of Completion</h1><p>This certifies that <strong>{name}</strong> (Student ID: {sid}) has successfully completed the five-module Internship Readiness Training Program at the American University of Ras Al Khaimah (AURAK), covering career planning, workplace readiness, digital responsibility, sustainability, and job-search skills.</p><p>Date of Completion: {ts[:10]} &nbsp; · &nbsp; Certificate ID: {num}</p><button onclick="print()">Print or save as PDF</button></html>''')
