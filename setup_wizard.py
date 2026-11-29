"""Guided Program Setup for the ARISE Manager.

This is NOT a second workflow. Activation writes to the SAME tables and applies the SAME rules as the existing
screens: rule_versions (effective-dated course rules, exactly like /api/course-rules/version), opportunities and
opportunity_criteria (like the workbook import and /api/opportunities/{oid}/criteria). The only new storage is
setup_draft, which holds an unfinished form so a Manager can save and resume. Nothing is applied until Activate,
and an unchanged rule is never rewritten."""
from __future__ import annotations
import json,re
from datetime import date
from fastapi import Request

RULE_KEYS=['school','program','min_credits','min_cgpa','cgpa_operator','credit_hours','required_weeks','minimum_hours','maximum_hours','prior_course_required']
STEPS=['program','eligibility','opportunities','review']

def install(core,identity,MG,err):
 app,db=core.app,core.db
 DDL="CREATE TABLE IF NOT EXISTS setup_draft(key TEXT PRIMARY KEY,data TEXT NOT NULL,step INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL DEFAULT 'Draft',updated_at TEXT,updated_by TEXT,activated_at TEXT,result TEXT)"
 with db() as c:c.execute(DDL)
 def manager(req):
  who=identity(req)
  if who[0]!=MG:err(403,'ARISE Manager access required.')
  with db() as c:c.execute(DDL)   # also true after the demo database is restored from the starting copy
  return who[1]
 def isodate(v):
  try:date.fromisoformat(str(v));return True
  except Exception:return False
 def num(v):
  try:return float(v)
  except Exception:return None
 def live_rule(c,course,cohort):
  r=core.course_rule(c,course,cohort) if course and cohort else None
  return dict(r) if r else None
 def latest_rule(c,course,cohort):
  # newest approved version, including one scheduled for a future date; used only to tell whether the form changes anything
  v=c.execute('SELECT rule_json FROM rule_versions WHERE course_code=? AND entry_cohort=? ORDER BY effective_from DESC,rule_id DESC LIMIT 1',(course,cohort)).fetchone()
  return json.loads(v['rule_json']) if v else live_rule(c,course,cohort)
 def seed(c,course=None,cohort=None):
  if not course:
   r=c.execute('SELECT course_code,entry_cohort FROM course_rules ORDER BY course_code LIMIT 1').fetchone()
   if r:course,cohort=r[0],r[1]
  rule=live_rule(c,course,cohort) or {}
  term=''
  s=c.execute('SELECT term FROM students WHERE course_code=? ORDER BY term DESC LIMIT 1',(course,)).fetchone() if course else None
  if s:term=s[0]
  o=c.execute('SELECT * FROM opportunities WHERE course_code=? ORDER BY term DESC,opportunity_id LIMIT 1',(course,)).fetchone() if course else None
  crit=c.execute('SELECT * FROM opportunity_criteria WHERE opportunity_id=?',(o['opportunity_id'],)).fetchone() if o else None
  prog={'course_code':course or '','entry_cohort':cohort or '','term':(o['term'] if o else term),'school':rule.get('school',''),'program':rule.get('program',''),
        'credit_hours':rule.get('credit_hours',''),'required_weeks':rule.get('required_weeks',''),'minimum_hours':rule.get('minimum_hours',''),'maximum_hours':rule.get('maximum_hours','')}
  elig={'min_credits':rule.get('min_credits',''),'min_cgpa':rule.get('min_cgpa',''),'cgpa_operator':rule.get('cgpa_operator','>='),'prior_course_required':rule.get('prior_course_required') or '','effective_from':'','change_reason':''}
  opp={'mode':'existing' if o else 'none','opportunity_id':o['opportunity_id'] if o else '','employer_id':o['employer_id'] if o else '','role_title':o['role_title'] if o else '',
       'work_location':(o['work_location'] if o else '') or '','start_date':(o['start_date'] if o else '') or '','end_date':(o['end_date'] if o else '') or '','close_date':o['close_date'] if o else '',
       'approved_seats':o['approved_seats'] if o else '','duties_reference':(o['duties_reference'] if o else '') or '',
       'programs':', '.join(json.loads(crit['programs'])) if crit else '','role_min_cgpa':crit['min_cgpa'] if crit else 0,'role_min_credits':crit['min_credits'] if crit else 0,'instructions':crit['instructions'] if crit else ''}
  return {'program':prog,'eligibility':elig,'opportunity':opp}
 def missing(c,d):
  m=[]
  def need(step,key,label,ok,msg):
   if not ok:m.append({'step':step,'field':key,'label':label,'msg':msg})
  p,e,o=d.get('program',{}),d.get('eligibility',{}),d.get('opportunity',{})
  for k,l in [('course_code','Course code'),('entry_cohort','Entry cohort'),('term','Internship term'),('school','School'),('program','Program')]:
   need('program',k,l,str(p.get(k,'')).strip()!='','Required')
  for k,l in [('credit_hours','Course credit hours'),('required_weeks','Required weeks'),('minimum_hours','Minimum hours'),('maximum_hours','Maximum hours')]:
   v=num(p.get(k));need('program',k,l,v is not None and v>0,'Enter a number above zero')
  a,b=num(p.get('minimum_hours')),num(p.get('maximum_hours'))
  need('program','maximum_hours','Maximum hours',not(a is not None and b is not None and a>b),'Minimum hours exceed maximum hours')
  v=num(e.get('min_credits'));need('eligibility','min_credits','Minimum earned credits',v is not None and v>=0,'Enter a number, 0 or more')
  v=num(e.get('min_cgpa'));need('eligibility','min_cgpa','Minimum CGPA',v is not None and 0<=v<=4,'Enter a number from 0 to 4')
  need('eligibility','cgpa_operator','CGPA comparison',e.get('cgpa_operator') in ('>','>='),'Choose at least or greater than')
  cur=latest_rule(c,str(p.get('course_code','')).strip(),str(p.get('entry_cohort','')).strip())
  ch=rule_changed(cur,d)
  if ch:
   need('eligibility','effective_from','Effective from',isodate(e.get('effective_from')),'Required because the rule changes. Pick a date')
   need('eligibility','change_reason','Approved change or catalog reference',len(str(e.get('change_reason','')).strip())>=10,'Required because the rule changes. At least 10 characters')
  if o.get('mode') in('existing','new'):
   if o.get('mode')=='existing':need('opportunities','opportunity_id','Opportunity',bool(o.get('opportunity_id')),'Choose an opportunity')
   else:
    need('opportunities','employer_id','Employer',bool(o.get('employer_id')),'Choose an employer')
    need('opportunities','role_title','Role title',str(o.get('role_title','')).strip()!='','Required')
   v=num(o.get('approved_seats'));need('opportunities','approved_seats','Approved seats',v is not None and v>=1,'At least 1')
   need('opportunities','close_date','Application close date',isodate(o.get('close_date')),'Pick a date')
   if o.get('start_date') or o.get('end_date'):
    need('opportunities','end_date','Training dates',isodate(o.get('start_date')) and isodate(o.get('end_date')) and str(o['start_date'])<=str(o['end_date']),'Start and end dates must both be set, start first')
  return m
 def rule_changed(cur,d):
  p,e=d.get('program',{}),d.get('eligibility',{})
  if cur is None:return True
  new={'school':p.get('school'),'program':p.get('program'),'min_credits':num(e.get('min_credits')),'min_cgpa':num(e.get('min_cgpa')),'cgpa_operator':e.get('cgpa_operator'),'credit_hours':num(p.get('credit_hours')),
       'required_weeks':num(p.get('required_weeks')),'minimum_hours':num(p.get('minimum_hours')),'maximum_hours':num(p.get('maximum_hours')),'prior_course_required':(e.get('prior_course_required') or '').strip()}
  for k in RULE_KEYS:
   a,b=cur.get(k),new[k]
   if isinstance(b,float) or isinstance(a,(int,float)):
    if num(a)!=num(b):return True
   elif (a or '')!=(b or ''):return True
  return False
 def elig_with(rule,s):
  if s['earned_credits']<rule['min_credits']:return False
  ok=(s['cgpa']>rule['min_cgpa']) if rule['cgpa_operator']=='>' else (s['cgpa']>=rule['min_cgpa'])
  if not ok:return False
  pr=(rule.get('prior_course_required') or '').strip()
  if pr and pr.upper() not in('N/A','NONE') and (s['prior_internship_status'] or '').strip().upper() not in('PASSED','COMPLETED',pr.upper()):return False
  return True
 def impact(c,d):
  p,e,o=d.get('program',{}),d.get('eligibility',{}),d.get('opportunity',{})
  course,cohort=str(p.get('course_code','')).strip(),str(p.get('entry_cohort','')).strip()
  cur=live_rule(c,course,cohort);out=[]
  studs=[dict(r) for r in c.execute('SELECT * FROM students WHERE course_code=? AND entry_cohort=?',(course,cohort))]
  apps=[dict(r) for r in c.execute("SELECT a.status,o.opportunity_id FROM applications a JOIN opportunities o USING(opportunity_id) WHERE o.course_code=?",(course,))]
  plc=c.execute("SELECT COUNT(*) FROM placements p JOIN opportunities o USING(opportunity_id) WHERE o.course_code=?",(course,)).fetchone()[0]
  res={'students':len(studs),'placements':plc,'applications_open':sum(1 for a in apps if a['status']=='Submitted'),'rule_changed':False,'now_eligible':None,'then_eligible':None,'lose':0,'gain':0}
  if cur is None:
   out.append('This course and cohort have no approved rule yet. Activating adds the first one, so '+str(len(studs))+' imported student(s) will be assessed against it.')
  core_ok=num(e.get('min_credits')) is not None and num(e.get('min_cgpa')) is not None and e.get('cgpa_operator') in('>','>=') and course and cohort
  res['rule_changed']=bool(core_ok and rule_changed(latest_rule(c,course,cohort),d))
  if res['rule_changed']:
   new={'min_credits':num(e['min_credits']),'min_cgpa':num(e['min_cgpa']),'cgpa_operator':e['cgpa_operator'],'prior_course_required':e.get('prior_course_required') or ''}
   if cur:
    before=[elig_with(cur,s) for s in studs];after=[elig_with(new,s) for s in studs]
    res['now_eligible']=sum(before);res['then_eligible']=sum(after)
    res['lose']=sum(1 for x,y in zip(before,after) if x and not y);res['gain']=sum(1 for x,y in zip(before,after) if y and not x)
    out.append(f"Academic eligibility is recalculated for {len(studs)} student(s) in this course and cohort: {sum(before)} eligible now, {sum(after)} after. {res['lose']} would lose eligibility and {res['gain']} would gain it.")
   if res['lose']:out.append('Applications already submitted stay on record. A student who no longer meets the rule is blocked when you select applicants, because selection re-checks current eligibility.')
   out.append(f"{plc} existing placement(s) keep the requirement snapshot taken when the student was selected. Their hours and weeks do not change.")
   if isodate(e.get('effective_from')) and str(e['effective_from'])>core.today().isoformat():out.append('The new rule starts on '+str(e['effective_from'])+'. Until then the current rule keeps applying.')
   out.append('The change is saved as a new effective-dated rule version with your approval reason. The imported baseline rule is not overwritten.')
  elif cur or latest_rule(c,course,cohort):out.append('The course rule is unchanged, so no rule version is written and eligibility is not affected.')
  if o.get('mode')=='existing' and o.get('opportunity_id'):
   sel=c.execute("SELECT COUNT(*) FROM applications WHERE opportunity_id=? AND status='Selected'",(o['opportunity_id'],)).fetchone()[0]
   sub=c.execute("SELECT COUNT(*) FROM applications WHERE opportunity_id=? AND status='Submitted'",(o['opportunity_id'],)).fetchone()[0]
   out.append(f"Changing dates or seats on this opportunity affects {sub} submitted and {sel} selected application(s). Selected students stay selected.")
  elif o.get('mode')=='new':out.append('A new opportunity is added. It becomes visible to eligible students only when it is approved and its employer is approved and accepting.')
  return res,out
 @app.get('/campus/setup/state')
 def setup_state(req:Request):
  manager(req)
  with db() as c:
   r=c.execute("SELECT * FROM setup_draft WHERE key='current'").fetchone()
   draft=None
   if r:draft={'data':json.loads(r['data']),'step':r['step'],'status':r['status'],'updated_at':r['updated_at'],'updated_by':r['updated_by'],'activated_at':r['activated_at'],'result':json.loads(r['result']) if r['result'] else None}
   courses=[dict(x) for x in c.execute('SELECT DISTINCT course_code,entry_cohort FROM (SELECT course_code,entry_cohort FROM course_rules UNION SELECT course_code,entry_cohort FROM rule_versions) ORDER BY 1,2')]
   emps=[dict(x) for x in c.execute('SELECT employer_id,legal_name,site_approval_status,host_status FROM employers ORDER BY legal_name')]
   opps=[dict(x) for x in c.execute("SELECT o.opportunity_id,o.role_title,o.course_code,o.term,o.approval_status,o.close_date,o.approved_seats,e.legal_name FROM opportunities o JOIN employers e USING(employer_id) ORDER BY o.term DESC,o.opportunity_id")]
   terms=[x[0] for x in c.execute('SELECT DISTINCT term FROM students ORDER BY term DESC')]
   counts={'students':c.execute('SELECT COUNT(*) FROM students').fetchone()[0],'rules':len(courses),'opportunities':len(opps),'approved_opportunities':sum(1 for o in opps if o['approval_status']=='Approved'),
           'employers':len(emps),'approved_employers':sum(1 for e in emps if e['site_approval_status']=='Approved'),'placements':c.execute('SELECT COUNT(*) FROM placements').fetchone()[0],
           'invitations':c.execute('SELECT COUNT(*) FROM invitations').fetchone()[0],'applications':c.execute('SELECT COUNT(*) FROM applications').fetchone()[0]}
   return {'draft':draft,'seed':seed(c),'courses':courses,'employers':emps,'opportunities':opps,'terms':terms,'counts':counts,'steps':STEPS}
 @app.get('/campus/setup/seed')
 def setup_seed(req:Request,course_code:str='',entry_cohort:str=''):
  manager(req)
  with db() as c:return seed(c,course_code,entry_cohort)
 @app.post('/campus/setup/draft')
 def save_draft(x:dict,req:Request):
  who=manager(req);d=x.get('data')
  if not isinstance(d,dict):err(400,'Nothing to save.')
  step=max(0,min(int(x.get('step',0) or 0),3))
  with db() as c:
   c.execute("INSERT INTO setup_draft(key,data,step,status,updated_at,updated_by) VALUES('current',?,?,'Draft',?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data,step=excluded.step,status='Draft',updated_at=excluded.updated_at,updated_by=excluded.updated_by",(json.dumps(d),step,core.now(),who))
   return {'saved':True,'missing':missing(c,d),'updated_at':core.now()}
 @app.post('/campus/setup/review')
 def review(x:dict,req:Request):
  manager(req);d=x.get('data') or {}
  with db() as c:
   m=missing(c,d);res,notes=impact(c,d)
   return {'missing':m,'impact':res,'notes':notes}
 @app.post('/campus/setup/discard')
 def discard(req:Request):
  who=manager(req)
  with db() as c:
   c.execute("DELETE FROM setup_draft WHERE key='current'");core.audit(c,'program setup','current','Draft discarded',who)
  return {'ok':True}
 @app.post('/campus/setup/activate')
 def activate(x:dict,req:Request):
  who=manager(req);d=x.get('data') or {}
  if not x.get('confirm'):err(400,'Confirm the review before activating.')
  with db() as c:
   m=missing(c,d)
   if m:err(400,'Complete the required fields first: '+', '.join(i['label'] for i in m))
   p,e,o=d['program'],d['eligibility'],d.get('opportunity',{})
   course,cohort=p['course_code'].strip(),p['entry_cohort'].strip()
   cur=latest_rule(c,course,cohort);applied=[]
   c.execute('BEGIN IMMEDIATE')
   if rule_changed(cur,d):
    rule={'course_code':course,'entry_cohort':cohort,'school':p['school'],'program':p['program'],'min_credits':num(e['min_credits']),'min_cgpa':num(e['min_cgpa']),'cgpa_operator':e['cgpa_operator'],
          'credit_hours':num(p['credit_hours']),'required_weeks':int(num(p['required_weeks'])),'minimum_hours':num(p['minimum_hours']),'maximum_hours':num(p['maximum_hours']),
          'prior_course_required':(e.get('prior_course_required') or '').strip(),'effective_from':e['effective_from'],'change_reason':e['change_reason'].strip()}
    try:c.execute('INSERT INTO rule_versions(course_code,entry_cohort,rule_json,effective_from,change_reason,approved_by,created_at) VALUES(?,?,?,?,?,?,?)',(course,cohort,json.dumps(rule),e['effective_from'],rule['change_reason'],who,core.now()))
    except Exception:err(409,'A rule version for this course, cohort and effective date already exists. Choose a different effective date.')
    core.audit(c,'course rule',course,'Version approved',who+': '+rule['change_reason']+' (via guided setup)');applied.append('Course rule version saved, effective '+e['effective_from'])
   if o.get('mode')=='existing' and o.get('opportunity_id'):
    row=c.execute('SELECT * FROM opportunities WHERE opportunity_id=?',(o['opportunity_id'],)).fetchone()
    if not row:err(404,'Opportunity not found.')
    sel=c.execute("SELECT COUNT(*) FROM applications WHERE opportunity_id=? AND status='Selected'",(row['opportunity_id'],)).fetchone()[0]
    if int(num(o['approved_seats']))<sel:err(409,f'{sel} student(s) are already selected, so seats cannot go below {sel}.')
    c.execute('UPDATE opportunities SET approved_seats=?,close_date=?,start_date=?,end_date=?,work_location=?,duties_reference=? WHERE opportunity_id=?',(int(num(o['approved_seats'])),o['close_date'],o.get('start_date') or None,o.get('end_date') or None,o.get('work_location') or None,o.get('duties_reference') or None,row['opportunity_id']))
    oid=row['opportunity_id'];core.audit(c,'opportunity',oid,'Updated via guided setup',who);applied.append('Opportunity '+oid+' updated')
   elif o.get('mode')=='new':
    emp=c.execute('SELECT * FROM employers WHERE employer_id=?',(o['employer_id'],)).fetchone()
    if not emp:err(404,'Employer not found.')
    n=c.execute('SELECT COUNT(*) FROM opportunities').fetchone()[0]+1;oid=re.sub(r'[^A-Za-z0-9]+','-',course).strip('-')+'-'+str(n)
    while c.execute('SELECT 1 FROM opportunities WHERE opportunity_id=?',(oid,)).fetchone():n+=1;oid=re.sub(r'[^A-Za-z0-9]+','-',course).strip('-')+'-'+str(n)
    status='Approved' if x.get('approve_opportunity') and emp['site_approval_status']=='Approved' else 'Pending'
    c.execute('INSERT INTO opportunities(opportunity_id,employer_id,term,role_title,school_program_fit,course_code,work_location,start_date,end_date,approved_seats,close_date,approval_status,duties_reference) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
              (oid,emp['employer_id'],p['term'].strip(),o['role_title'].strip(),p['program'],course,o.get('work_location') or None,o.get('start_date') or None,o.get('end_date') or None,int(num(o['approved_seats'])),o['close_date'],status,o.get('duties_reference') or None))
    core.audit(c,'opportunity',oid,'Added via guided setup ('+status+')',who);applied.append(f'Opportunity {oid} added as {status}')
   else:oid=None
   if oid and (o.get('programs') or num(o.get('role_min_cgpa')) or num(o.get('role_min_credits')) or o.get('instructions')):
    progs=[s.strip() for s in str(o.get('programs','')).split(',') if s.strip()]
    c.execute('INSERT INTO opportunity_criteria VALUES(?,?,?,?,?,?) ON CONFLICT(opportunity_id) DO UPDATE SET programs=excluded.programs,min_cgpa=excluded.min_cgpa,min_credits=excluded.min_credits,instructions=excluded.instructions,approved_by=excluded.approved_by',(oid,json.dumps(progs),num(o.get('role_min_cgpa')) or 0,num(o.get('role_min_credits')) or 0,str(o.get('instructions',''))[:2000],who))
    core.audit(c,'opportunity',oid,'Criteria approved (guided setup)',who);applied.append('Role requirements saved')
   if not applied:applied.append('No changes were needed. Everything already matched.')
   c.execute("INSERT INTO setup_draft(key,data,step,status,updated_at,updated_by,activated_at,result) VALUES('current',?,3,'Active',?,?,?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data,step=3,status='Active',updated_at=excluded.updated_at,updated_by=excluded.updated_by,activated_at=excluded.activated_at,result=excluded.result",(json.dumps(d),core.now(),who,core.now(),json.dumps(applied)))
   core.audit(c,'program setup','current','Activated',who+': '+'; '.join(applied))
   return {'status':'Active','applied':applied}
