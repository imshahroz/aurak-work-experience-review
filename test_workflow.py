"""Synthetic workflow regression checks. Run: python test_workflow.py"""
import asyncio, os, tempfile
from pathlib import Path
import httpx

async def run():
 with tempfile.TemporaryDirectory() as tmp:
  os.environ['AURAK_DB_PATH']=str(Path(tmp)/'test.db')
  os.environ['AURAK_MANAGER_KEY']='test-only-private-key'
  import app as module
  from app import app, db, today
  module.SNAPSHOT_DIR=Path(tmp)/'snapshots'
  async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as c:
   async def post(path,body=None,expect=200):
    r=await c.post('/api'+path,json=body)
    assert r.status_code==expect,(path,r.status_code,r.text)
    return r.json()
   async def get(path):
    r=await c.get('/api'+path);assert r.status_code==200,(path,r.text);return r.json()
   await post('/demo',None,401)
   await post('/preparation/DEMO001/CV',{'status':'Complete'},401)
   await post('/manager/preparation/DEMO001/CV/review',{'decision':'Approved','notes':'Checked independently'},401)
   await post('/manager/login',{'name':'Manager','key':'wrong'},401)
   session=await post('/manager/login',{'name':'Test ARISE Manager','key':'test-only-private-key'})
   c.headers['Authorization']='Bearer '+session['token']
   await post('/demo')
   assert (await get('/system/version'))['version']=='1.17.0'
   await get('/operations')
   assert not (await get('/student/DEMO004'))['opportunities']
   await post('/opportunities/DEMO-ROLE/criteria',{'min_cgpa':3.6,'programs':['Computer Science']})
   assert not (await get('/student/DEMO002'))['opportunities']
   await post('/opportunities/DEMO-ROLE/criteria',{'min_cgpa':0,'programs':[]})
   ids=[]
   for sid in ['DEMO001','DEMO002','DEMO003']:
    await post('/form1',{'student_id':sid,'objective_1':'Apply academic knowledge','objective_2':'Improve teamwork skills','objective_3':'Develop technical skills','cv_reference':'CV reference'})
    ids.append((await post('/applications',{'student_id':sid,'opportunity_id':'DEMO-ROLE'}))['application_id'])
   await post(f'/applications/{ids[0]}/select',{},400)
   await post('/demo/close')
   await post(f'/applications/{ids[0]}/select',{},400)
   assert (await post('/preparation/DEMO001/SKILL1/submit',{'evidence_reference':'suspicious-file'}))['status']=='Submitted for review'
   await post('/preparation/DEMO001/SKILL1',{'status':'Complete'},400)
   await post('/manager/preparation/DEMO001/SKILL1/review',{'decision':'Approved','notes':'Not checked yet'},400)
   await post('/manager/preparation/DEMO001/SKILL1/review',{'decision':'Rejected','notes':'Certificate authenticity could not be confirmed'})
   assert not (await get('/overview'))['applications'][0]['selection_ready']
   review={'decision':'Approved','notes':'Identity and evidence independently confirmed with source','identity_checked':True,'authenticity_checked':True,'relevance_checked':True,'outcome':'Pass'}
   for sid in ['DEMO001','DEMO002','DEMO003']:
    for item in (await get('/student/'+sid))['preparation']:
     code=item['activity_code']
     if code=='FORM1':continue
     await post(f'/preparation/{sid}/{code}/submit',{'evidence_reference':f'{sid}-{code}-checked'})
     if sid=='DEMO001' and code=='WRA':
      await post(f'/manager/preparation/{sid}/{code}/review',{**review,'outcome':'Fail'})
      await post(f'/applications/{ids[0]}/select',{},400)
     await post(f'/manager/preparation/{sid}/{code}/review',review)
   await post(f'/applications/{ids[2]}/select',{},409)
   pid=(await post(f'/applications/{ids[0]}/select',{}))['placement_id']
   await post(f'/applications/{ids[1]}/select',{})
   await post(f'/applications/{ids[2]}/select',{},409)
   await post(f'/applications/{ids[2]}/waitlist')
   await post(f'/placements/{pid}/clear',None,400)
   for gate in module.GATES:await post(f'/placements/{pid}/gate/{gate}',{'completed':True})
   await post(f'/placements/{pid}/clear')
   week=(await get(f'/placements/{pid}/journey'))['weeks'][0]
   await post(f'/placements/{pid}/plan',{'week':1,'planned_tasks':'Build a small working feature','learning_objective':'Apply programming and testing knowledge','deliverable':'Working code and a short demonstration'})
   await post(f'/placements/{pid}/attendance',{'work_date':week['start'],'check_in':'09:00','check_out':'16:00','break_minutes':60,'tasks':'Developed and tested software feature'})
   await post(f'/placements/{pid}/weekly-report',{'week':1,'activities':'Developed and tested a software feature','skills':'Python development and teamwork','academic_application':'Applied software engineering concepts','challenges':'Resolved a software defect','reflection':'Improved planning and debugging skills'})
   await post(f'/placements/{pid}/weekly-report/1/review',review,400)
   q=await get(f'/placements/{pid}/progress');assert q['verified_hours']==0
   await post('/attendance/'+str(q['attendance'][0]['attendance_id'])+'/verify',{'verified_by':'Host evidence checked by manager'})
   await post(f'/placements/{pid}/weekly-report/1/review',review)
   q=await get(f'/placements/{pid}/journey');assert q['weeks'][0]['attendance']['verified']==6 and q['weeks'][0]['report']['status']=='Approved'
   result=await post(f'/placements/{pid}/assessment',{'weekly_reports':90,'site_visit':90,'host_evaluation':90,'final_report':90,'presentation':90,'verified_weeks':8,'host_satisfactory':True})
   assert result['provisional_grade'] is None
   host={'employer_id':'NEW-HOST','legal_name':'Synthetic Test Company','contact_name':'Test Supervisor','contact_email':'test@example.invalid','site_address':'RAK test location','document_reference':'DOC-test','relevant_work':False,'qualified_supervision':True,'safety':True,'training_plan':True,'documents_complete':True}
   await post('/employers/register',host)
   decision={**review,'academic_reviewer':'Faculty test reviewer','academic_suitability':True}
   await post('/employers/NEW-HOST/review',decision,400)
   await post('/employers/NEW-HOST/checklist',{**host,'relevant_work':True})
   await post('/employers/NEW-HOST/review',decision)
   await post('/employers/NEW-HOST/contacts',{'contact_date':today().isoformat(),'faculty_name':'Faculty test reviewer','channel':'Meeting','summary':'Discussed meaningful project work and supervision','seats_discussed':2})
   own=await post('/self-placements',{'student_id':'DEMO001','company':'Test Company','role_title':'Software intern','contact_email':'test@example.invalid','duties':'Relevant software development and testing tasks','document_reference':'DOC-test'})
   before=len((await get('/overview'))['placements'])
   await post(f'/self-placements/{own["request_id"]}/review',review)
   assert len((await get('/overview'))['placements'])==before
   resource=await post('/learning/resources',{'activity_code':'SKILL1','title':'Approved test learning activity','program':'Computer Science','instructions':'Review the approved material and complete this test.','question':'Which answer is correct?','options':['First','Second'],'correct_option':0})
   rid=resource['resource_id'];resources=(await get('/student/DEMO001/journey'))['resources'];assert 'correct_option' not in resources[0]
   await post(f'/learning/{rid}/answer',{'student_id':'DEMO001','option':1})
   assert (await post(f'/learning/{rid}/answer',{'student_id':'DEMO001','option':0}))['evidence_reference'].startswith('QUIZ-')
   await post('/concerns',{'student_id':'DEMO001','placement_id':pid,'category':'Communication','summary':'Need help arranging supervisor feedback'})
   assert (await post('/feedback',{'placement_id':pid,'respondent':'Student','rating':2,'comments':'Need more meaningful project work'}))['follow_up_created']
   await post('/feedback',{'placement_id':pid,'respondent':'Student','rating':2,'comments':'Duplicate'},409)
   concern=(await get('/operations'))['concerns'][0]
   await post('/concerns/'+str(concern['concern_id'])+'/action',{'status':'Escalated to ARISE','notes':'Manager arranging a corrective meeting','owner':'Academic Advisor','due_date':today().isoformat()})
   f=await c.post('/api/documents/DEMO001?category=Attendance%20sheet&placement_id='+str(pid),files={'file':('attendance.pdf',b'%PDF-1.4\nsynthetic test file\n%%EOF','application/pdf')})
   assert f.status_code==200,f.text
   did=f.json()['document_id'];await post('/documents/'+str(did)+'/review',review)
   c.headers.pop('Authorization');assert (await c.get(f'/api/documents/{did}/download')).status_code==401
   await post('/documents/'+str(did)+'/review',review,401)
   c.headers['Authorization']='Bearer '+session['token']
   assert (await c.get(f'/api/documents/{did}/download')).content.startswith(b'%PDF')
   from datetime import timedelta
   conversion=await post(f'/self-placements/{own["request_id"]}/create-role',{'employer_id':'NEW-HOST','start_date':today().isoformat(),'end_date':(today()+timedelta(days=55)).isoformat()})
   assert conversion['application_id']
   assert all(o['opportunity_id']!=f'SELF-{own["request_id"]}' for o in (await get('/student/DEMO002'))['opportunities'])
   await post('/applications',{'student_id':'DEMO002','opportunity_id':f'SELF-{own["request_id"]}'},400)
   await post(f'/self-placements/{own["request_id"]}/create-role',{'employer_id':'NEW-HOST','start_date':today().isoformat(),'end_date':(today()+timedelta(days=55)).isoformat()},409)
   await post('/course-rules/version',{'course_code':'CSCI 390','entry_cohort':'Fall 2023','school':'Engineering & Computing','program':'Computer Science','min_credits':60,'min_cgpa':3.9,'credit_hours':3,'required_weeks':8,'minimum_hours':250,'maximum_hours':320,'effective_from':today().isoformat(),'change_reason':'Synthetic approved catalog change for regression testing'})
   assert (await get('/student/DEMO001'))['eligibility']['status']=='Not eligible'
   assert (await get(f'/placements/{pid}/progress'))['placement']['minimum_hours']==240
   await post('/communications/run');count=len((await get('/operations'))['communications'])
   await post('/communications/run');messages=(await get('/operations'))['communications']
   assert len(messages)==count and all(m['status']=='Preview' for m in messages)
   await post('/communications/'+str(messages[0]['mail_id'])+'/send',None,409)
   snap=await post('/system/snapshots');await post('/system/snapshots/'+snap['name']+'/restore')
   print('PASS: Manager-only validation and bypass protection; mandatory preparation; cut-off, CGPA and capacity unchanged; employer criteria; self-placement; eight-week plans/reports and verified attendance; learning; concerns; feedback; protected files; versioned rules and placement snapshots; deduplicated email preview; data recovery.')
asyncio.run(run())
