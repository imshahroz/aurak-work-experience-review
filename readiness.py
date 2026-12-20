"""Server-side internship-readiness lessons, grading and certificate records."""
import html
import json
import random
from pathlib import Path
from uuid import uuid4
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import Request
from fastapi.responses import HTMLResponse

CONTENT=json.loads(Path(__file__).with_name('readiness_content.json').read_text(encoding='utf8'))
CODES=tuple(f'SKILL{i}' for i in range(1,6))
# Integrity rules for the module checks. Unlimited retries on a fixed set of five questions let a
# student simply resubmit until it passes, so attempts are capped and both the questions and their
# options are reordered for every attempt. A cap can be lifted by ARISE, which keeps the control
# enforceable without stranding anyone. Attempt duration is recorded so an implausibly fast pass is
# visible; it is evidence for ARISE to weigh, never an automatic judgement.
MAX_ATTEMPTS=3
FAST_SECONDS=20
DDL=("""
 CREATE TABLE IF NOT EXISTS readiness_attempt (
  id INTEGER PRIMARY KEY, cid INTEGER NOT NULL, module INTEGER NOT NULL,
  student_name TEXT NOT NULL, student_id TEXT NOT NULL,
  attempted_at TEXT NOT NULL, score INTEGER NOT NULL, answers TEXT NOT NULL
 );
 CREATE INDEX IF NOT EXISTS readiness_attempt_case ON readiness_attempt(cid,module,id);
 CREATE TABLE IF NOT EXISTS readiness_session (
  token TEXT PRIMARY KEY, cid INTEGER NOT NULL, module INTEGER NOT NULL,
  started_at TEXT NOT NULL, qorder TEXT NOT NULL, oorder TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
 );
 CREATE TABLE IF NOT EXISTS readiness_reset (
  id INTEGER PRIMARY KEY, cid INTEGER NOT NULL, module INTEGER NOT NULL,
  reset_at TEXT NOT NULL, reset_by TEXT NOT NULL, note TEXT
 );
 CREATE TABLE IF NOT EXISTS readiness_certificate (
  cid INTEGER PRIMARY KEY, certificate_id TEXT UNIQUE NOT NULL, student_name TEXT NOT NULL,
  student_id TEXT NOT NULL, issued_at TEXT NOT NULL
 );
""")

def init(db):
 with db() as c:
  c.executescript(DDL)
  try:c.execute('ALTER TABLE readiness_attempt ADD COLUMN seconds INTEGER')
  except Exception:pass   # already added on an earlier start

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
 def since(c,cid,n):
  r=c.execute('SELECT MAX(reset_at) a FROM readiness_reset WHERE cid=? AND module=?',(cid,n)).fetchone()
  return (r and r['a']) or ''
 def budget(c,cid,n):
  """Attempts used and left for this module, counting only attempts after the last reset."""
  floor=since(c,cid,n)
  used=c.execute('SELECT COUNT(*) n FROM readiness_attempt WHERE cid=? AND module=? AND attempted_at>?',(cid,n,floor)).fetchone()['n']
  return used,max(0,MAX_ATTEMPTS-used)
 def shuffled(n):
  """A fresh order of the questions, and of each question's options, for one attempt."""
  m=CONTENT[n-1]
  q=list(range(len(m['questions'])));random.shuffle(q)
  o=[]
  for i in q:
   idx=list(range(len(m['questions'][i]['options'])));random.shuffle(idx);o.append(idx)
  return q,o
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
   fastest={r['module']:r['s'] for r in c.execute('SELECT module,MIN(seconds) s FROM readiness_attempt WHERE cid=? AND score>=4 AND seconds IS NOT NULL GROUP BY module',(cid,))}
   out=[]
   for i,m in enumerate(CONTENT,1):
    used,left=budget(c,cid,i)
    out.append(dict(number=i,title=m['title'],passed=i in done,completed_at=done.get(i),
                    locked=any(j not in done for j in range(1,i)),
                    attempts_used=used,attempts_left=left,max_attempts=MAX_ATTEMPTS,
                    out_of_attempts=i not in done and left==0,
                    fast_pass=bool(fastest.get(i) is not None and fastest[i]<FAST_SECONDS),
                    fastest_seconds=fastest.get(i),
                    **{k:v for k,v in counts.get(i,{}).items() if k!='module'}))
   return dict(modules=out,certificate=dict(cert) if cert else None,max_attempts=MAX_ATTEMPTS)
 def lesson_number(n):
  if not 1<=n<=5:err(404,'Module not found.')
 @core.app.get('/readiness/{cid}/lesson/{n}')
 def lesson(cid:int,n:int,req:Request):
  lesson_number(n)
  with db() as c:
   who,k=check(c,cid,req);done=passed(c,cid)
   if any(j not in done for j in range(1,n)):err(409,'Pass the preceding modules first.')
   m=CONTENT[n-1]
   rows=c.execute('SELECT attempted_at,score,answers,seconds FROM readiness_attempt WHERE cid=? AND module=? ORDER BY id DESC',(cid,n)).fetchall()
   history=[dict(attempted_at=r['attempted_at'],score=r['score'],seconds=r['seconds'],
                 fast=bool(r['seconds'] is not None and r['seconds']<FAST_SECONDS)) for r in rows]
   latest=None
   if rows:
    latest=[dict(selected=a,correct=q['correct'],explanation=q['explanation']) for a,q in zip(json.loads(rows[0]['answers']),m['questions'])]
   used,left=budget(c,cid,n)
   can=who[0]==ST and n not in done and left>0
   # The order is drawn per attempt and held server-side, so the answer a student sends is mapped
   # back to the real question before it is marked. Nothing about the correct option is sent out.
   token=None;order=list(range(len(m['questions'])));opts=[list(range(len(q['options']))) for q in m['questions']]
   if can:
    order,opts=shuffled(n);token=uuid4().hex
    c.execute('INSERT INTO readiness_session(token,cid,module,started_at,qorder,oorder) VALUES(?,?,?,?,?,?)',
              (token,cid,n,at(),json.dumps(order),json.dumps(opts)))
   questions=[dict(prompt=m['questions'][qi]['prompt'],
                   options=[m['questions'][qi]['options'][oi] for oi in opts[pos]])
              for pos,qi in enumerate(order)]
   return dict(**{k:v for k,v in m.items() if k!='questions'},questions=questions,history=history,
               feedback=latest,passed=n in done,can_submit=can,token=token,
               attempts_used=used,attempts_left=left,max_attempts=MAX_ATTEMPTS,
               locked=who[0]==ST and n not in done and left==0)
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
   used,left=budget(c,cid,n)
   if left<=0:
    err(409,'You have used all '+str(MAX_ATTEMPTS)+' attempts for this module. Ask ARISE to review your attempts and reset them before trying again.')
   student=name(c,k);ts=at();m=CONTENT[n-1]
   # Map the answers back from the order this attempt was served in, so marking uses the real
   # question and the stored answers stay comparable across attempts.
   seconds=None
   sess=c.execute('SELECT * FROM readiness_session WHERE token=? AND cid=? AND module=? AND used=0',(str(x.get('token','')),cid,n)).fetchone()
   if sess:
    order=json.loads(sess['qorder']);opts=json.loads(sess['oorder'])
    canonical=[0]*len(order)
    for pos,qi in enumerate(order):canonical[qi]=opts[pos][answers[pos]]
    answers=canonical
    c.execute('UPDATE readiness_session SET used=1 WHERE token=?',(sess['token'],))
    try:seconds=max(0,int((datetime.fromisoformat(ts)-datetime.fromisoformat(sess['started_at'])).total_seconds()))
    except ValueError:seconds=None
   score=sum(a==q['correct'] for a,q in zip(answers,m['questions']))
   c.execute('INSERT INTO readiness_attempt(cid,module,student_name,student_id,attempted_at,score,answers,seconds) VALUES(?,?,?,?,?,?,?,?)',(cid,n,student,k['sid'],ts,score,json.dumps(answers),seconds))
   if score>=4:
    d=D[CODES[n-1]];r=get(c,k,0,d['code'])
    b={'Approved module title':m['title'],'Provider and completion reference':f'AURAK Internship Readiness · {score}/5','Completion date':ts[:10]}
    if r['state'] in ('Not Started','Draft','Returned for Correction'):
     r.update(state='Draft',body={**r['body'],**b},rev=r['rev']+1)
     write(c,k,0,d['code'],r)
     log(c,k,0,d['code'],r['rev'],who,'Quiz passed',f'{score}/5. Submit evidence for ARISE Manager verification.')
    if len(passed(c,cid))==5:
     c.execute('INSERT INTO readiness_certificate VALUES (?,?,?,?,?)',(cid,'AURAK-IR-'+uuid4().hex[:12].upper(),student,k['sid'],ts))
   used,left=budget(c,cid,n)
   return dict(score=score,passed=score>=4,attempts_used=used,attempts_left=left,
               max_attempts=MAX_ATTEMPTS,seconds=seconds,
               fast=bool(seconds is not None and seconds<FAST_SECONDS and score>=4))

 @core.app.post('/readiness/{cid}/lesson/{n}/reset')
 def reset(cid:int,n:int,x:dict,req:Request):
  """ARISE lifts the attempt cap for one student and module, with a reason on the record."""
  lesson_number(n)
  with db() as c:
   who=identity(req)
   if who[0] not in (MG,'ARISE Staff'):err(403,'Only ARISE can reset a module attempt.')
   k=case(c,cid,who)
   note=str(x.get('note','')).strip()
   if len(note)<5:err(422,'Give a short reason for the reset.')
   c.execute('INSERT INTO readiness_reset(cid,module,reset_at,reset_by,note) VALUES(?,?,?,?,?)',(cid,n,at(),who[1],note[:400]))
   core.audit(c,'module attempts','case '+str(cid)+' module '+str(n),'Attempts reset: '+note[:200],who[1])
   return dict(ok=True,attempts_left=MAX_ATTEMPTS)
 @core.app.get('/readiness/{cid}/certificate')
 def certificate(cid:int,req:Request):
  with db() as c:
   who,k=check(c,cid,req)
   r=c.execute('SELECT * FROM readiness_certificate WHERE cid=?',(cid,)).fetchone()
   if not r:err(404,'Pass all five modules to earn the certificate.')
   name,sid,num,ts=(html.escape(r[key]) for key in ('student_name','student_id','certificate_id','issued_at'))
   watermark='<aside>Prototype sample · Not an official credential</aside>' if demo else ''
   return HTMLResponse(f'''<!doctype html><html lang="en"><meta charset="utf-8"><title>Certificate of Completion</title><style>body{{max-width:800px;margin:3rem auto;padding:3rem;text-align:center;border:4px solid #a2262c;font:1.15rem/1.65 system-ui;color:#2e4f6e}}h1{{color:#a2262c}}aside{{font-size:.9rem}}@media print{{button{{display:none}}}}</style>{watermark}<h1>Certificate of Completion</h1><p>This certifies that <strong>{name}</strong> (Student ID: {sid}) has successfully completed the five-module Internship Readiness Training Program at the American University of Ras Al Khaimah (AURAK), covering career planning, workplace readiness, digital responsibility, sustainability, and job-search skills.</p><p>Date of Completion: {ts[:10]} &nbsp; · &nbsp; Certificate ID: {num}</p><button onclick="print()">Print or save as PDF</button></html>''')
