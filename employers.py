"""Manager-session routes for the employer list, record and checklist.
They read and write the SAME tables and apply the SAME rules as the existing /api/employers workflow
(host_checks, employers, employer_contacts, opportunities, placements). No separate store, no automatic approval."""
from __future__ import annotations
import json
from fastapi import HTTPException,Request
CRITERIA=['relevant_work','qualified_supervision','safety','training_plan','documents_complete']
DECISIONS=['Approved','Rejected','Changes requested']
def install(core,identity,MG,err):
 app,db=core.app,core.db
 def manager(req):
  who=identity(req)
  if who[0]!=MG:err(403,'ARISE Manager access required.')
  return who[1]
 def parse(s):
  try:return json.loads(s) if s else {}
  except Exception:return {}
 @app.get('/campus/employers')
 def employer_list(req:Request):
  manager(req)
  with db() as c:
   out=[]
   for e in c.execute('SELECT * FROM employers ORDER BY legal_name'):
    eid=e['employer_id'];h=c.execute('SELECT * FROM host_checks WHERE employer_id=?',(eid,)).fetchone()
    contacts=[]
    for r in c.execute('SELECT * FROM employer_contacts WHERE employer_id=? ORDER BY contact_id DESC',(eid,)):
     d=parse(r['details']);d['recorded_by']=r['recorded_by'];contacts.append(d)
    opps=core.rows(c.execute('SELECT o.opportunity_id,o.role_title,o.term,o.approved_seats,o.close_date,o.approval_status,o.start_date,o.end_date,(SELECT COUNT(*) FROM applications a WHERE a.opportunity_id=o.opportunity_id) AS applications FROM opportunities o WHERE o.employer_id=? ORDER BY o.opportunity_id',(eid,)))
    plc=core.rows(c.execute('SELECT p.placement_id,p.student_id,p.final_clearance,o.role_title,o.opportunity_id,(SELECT k.id FROM campus_case k WHERE k.sid=p.student_id ORDER BY k.id LIMIT 1) AS cid FROM placements p JOIN opportunities o USING(opportunity_id) WHERE o.employer_id=? ORDER BY p.placement_id',(eid,)))
    review=None
    if h:review=dict(status=h['status'],details=parse(h['details']),manager=h['manager'],academic_reviewer=h['academic_reviewer'],notes=h['notes'],updated_at=h['updated_at'])
    out.append(dict(dict(e),review=review,contacts=contacts,opportunities=opps,placements=plc))
   return out
 @app.post('/campus/employers/{eid}/checklist')
 def employer_checklist(eid:str,req:Request,x:dict):
  actor=manager(req)
  with db() as c:
   e=c.execute('SELECT * FROM employers WHERE employer_id=?',(eid,)).fetchone()
   if not e:err(404,'Employer not found')
   h=c.execute('SELECT * FROM host_checks WHERE employer_id=?',(eid,)).fetchone()
   d=parse(h['details']) if h else {}
   changed=[]
   for k in CRITERIA:
    if k in x and bool(x[k])!=bool(d.get(k)):d[k]=bool(x[k]);changed.append(k)
   if 'document_reference' in x:
    ref=str(x['document_reference']).strip()[:500]
    if ref!=d.get('document_reference',''):d['document_reference']=ref;changed.append('document_reference')
   if d.get('documents_complete') and len(str(d.get('document_reference','')).strip())<3:err(422,'Add the evidence reference before confirming that documents are complete.')
   if not changed:return {'status':h['status'] if h else 'Pending ARISE Manager','changed':[]}
   approved=e['site_approval_status']=='Approved'
   status='Approved' if approved else 'Pending ARISE Manager'
   if h:c.execute('UPDATE host_checks SET details=?,status=?,updated_at=? WHERE employer_id=?',(json.dumps(d),status,core.now(),eid))
   else:c.execute('INSERT INTO host_checks(employer_id,details,status,updated_at) VALUES(?,?,?,?)',(eid,json.dumps(d),status,core.now()))
   if not approved:c.execute("UPDATE employers SET site_approval_status='Pending',host_status='Pending' WHERE employer_id=?",(eid,))
   core.audit(c,'employer',eid,'Checklist updated',actor+': '+', '.join(changed))
   return {'status':status,'changed':changed}
 @app.post('/campus/employers/{eid}/review')
 def employer_review(eid:str,req:Request,x:dict):
  actor=manager(req)
  decision=x.get('decision');notes=str(x.get('notes','')).strip();reviewer=str(x.get('academic_reviewer','')).strip()
  if decision not in DECISIONS:err(422,'Choose a decision.')
  if len(notes)<5:err(422,'Add a note explaining the decision (at least 5 characters).')
  if len(reviewer)<2:err(422,'Name the academic reviewer.')
  with db() as c:
   h=c.execute('SELECT * FROM host_checks WHERE employer_id=?',(eid,)).fetchone()
   if not h:err(400,'Complete employer checklist first')
   d=parse(h['details'])
   if decision=='Approved' and not(all(d.get(k) for k in CRITERIA) and x.get('academic_suitability') and x.get('identity_checked') and x.get('authenticity_checked') and x.get('relevance_checked')):
    err(400,'All employer criteria and academic suitability confirmation are required')
   c.execute('UPDATE host_checks SET status=?,manager=?,academic_reviewer=?,notes=?,updated_at=? WHERE employer_id=?',(decision,actor,reviewer,notes,core.now(),eid))
   c.execute('UPDATE employers SET site_approval_status=?,host_status=? WHERE employer_id=?',(decision,'Accepting' if decision=='Approved' else 'Pending',eid))
   core.audit(c,'employer',eid,decision,actor+': '+notes)
   return {'status':decision}
