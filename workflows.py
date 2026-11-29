"""Meeting-note workflows. All final validation decisions belong to ARISE Manager."""
import asyncio
import hashlib
import io
import json
import os
import secrets
import smtplib
import ssl
import zipfile
from datetime import date, datetime, timedelta
from email.message import EmailMessage
from pathlib import Path
from typing import Literal
from fastapi import Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field
from access import require_manager, login, SESSIONS
from fastapi import Header

class Login(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    key: str

class Review(BaseModel):
    decision: Literal['Approved','Rejected','Changes requested']
    notes: str = Field(min_length=5, max_length=3000)
    identity_checked: bool = False
    authenticity_checked: bool = False
    relevance_checked: bool = False
    outcome: Literal['Pass','Fail'] = 'Pass'

class Host(BaseModel):
    employer_id: str = Field(min_length=2, max_length=80, pattern=r'^[A-Za-z0-9_-]+$')
    legal_name: str = Field(min_length=3, max_length=200)
    contact_name: str = Field(min_length=2, max_length=100)
    contact_email: str = Field(min_length=5, max_length=200)
    site_address: str = Field(min_length=3, max_length=300)
    document_reference: str = Field(min_length=3, max_length=500)
    relevant_work: bool = False
    qualified_supervision: bool = False
    safety: bool = False
    training_plan: bool = False
    documents_complete: bool = False

class HostDecision(Review):
    academic_reviewer: str = Field(min_length=2, max_length=100)
    academic_suitability: bool = False

class Contact(BaseModel):
    contact_date: date
    faculty_name: str = Field(min_length=2, max_length=100)
    channel: Literal['Email','Phone','Meeting','Referral']
    summary: str = Field(min_length=5, max_length=3000)
    seats_discussed: int = Field(default=0, ge=0)
    follow_up_date: date | None = None

class SelfPlacement(BaseModel):
    student_id: str
    company: str = Field(min_length=3, max_length=200)
    role_title: str = Field(min_length=3, max_length=200)
    contact_email: str = Field(min_length=5, max_length=200)
    duties: str = Field(min_length=10, max_length=3000)
    document_reference: str = Field(min_length=3, max_length=500)

class Week(BaseModel):
    week: int = Field(ge=1, le=8)
    planned_tasks: str = Field(min_length=5, max_length=3000)
    learning_objective: str = Field(min_length=5, max_length=1000)
    deliverable: str = Field(min_length=3, max_length=1000)

class Report(BaseModel):
    week: int = Field(ge=1, le=8)
    activities: str = Field(min_length=10, max_length=5000)
    skills: str = Field(min_length=5, max_length=2000)
    academic_application: str = Field(min_length=5, max_length=2000)
    challenges: str = Field(min_length=3, max_length=2000)
    reflection: str = Field(min_length=5, max_length=2000)

class Concern(BaseModel):
    student_id: str
    placement_id: int | None = None
    category: Literal['Learning relevance','Supervision','Communication','Safety','Harassment','Other']
    summary: str = Field(min_length=10, max_length=4000)

class ConcernAction(BaseModel):
    status: Literal['Open','In progress','Escalated to ARISE','Resolved']
    notes: str = Field(min_length=5, max_length=3000)
    owner: str = Field(min_length=2, max_length=100)
    due_date: date

class Feedback(BaseModel):
    placement_id: int
    respondent: Literal['Student','Employer']
    rating: int = Field(ge=1, le=5)
    comments: str = Field(min_length=3, max_length=4000)
    job_offer: Literal['Not applicable','Offer made','Planned','No offer'] = 'Not applicable'

class Resource(BaseModel):
    activity_code: str
    title: str = Field(min_length=3, max_length=200)
    program: str = '*'
    instructions: str = Field(min_length=10, max_length=4000)
    video_url: str = ''
    question: str = Field(min_length=5, max_length=1000)
    options: list[str] = Field(min_length=2, max_length=5)
    correct_option: int = Field(ge=0, le=4)

class Answer(BaseModel):
    student_id: str
    option: int = Field(ge=0, le=4)

class Rule(BaseModel):
    course_code: str
    entry_cohort: str
    school: str
    program: str
    min_credits: float = Field(ge=0)
    min_cgpa: float = Field(ge=0, le=4)
    cgpa_operator: Literal['>','>='] = '>='
    credit_hours: float = Field(gt=0)
    required_weeks: int = Field(ge=1)
    minimum_hours: float = Field(gt=0)
    maximum_hours: float = Field(gt=0)
    prior_course_required: str = ''
    effective_from: date
    change_reason: str = Field(min_length=10, max_length=2000)

class Invitation(BaseModel):
    student_ids: list[str] = Field(min_length=1)
    due_date: date
    message: str = Field(min_length=5, max_length=2000)

class PlacementConversion(BaseModel):
    employer_id: str
    start_date: date
    end_date: date


class RoleCriteria(BaseModel):
    programs: list[str] = []
    min_cgpa: float = Field(default=0,ge=0,le=4)
    min_credits: float = Field(default=0,ge=0)
    instructions: str = Field(default='',max_length=2000)


class MailConfig(BaseModel):
    mode: Literal['Preview','SMTP'] = 'Preview'


def install(app, db, rows, audit, now, today, BASE, eligibility, ensure_preparation, SOURCE_BY_ACTIVITY):
    with db() as c:
        c.executescript('''
        CREATE TABLE IF NOT EXISTS self_role_owner(opportunity_id TEXT PRIMARY KEY,student_id TEXT,request_id INTEGER UNIQUE);
        CREATE TABLE IF NOT EXISTS opportunity_criteria(opportunity_id TEXT PRIMARY KEY,programs TEXT,min_cgpa REAL,min_credits REAL,instructions TEXT,approved_by TEXT);
        CREATE TABLE IF NOT EXISTS invitations(student_id TEXT,term TEXT,due_date TEXT,PRIMARY KEY(student_id,term));
        CREATE TABLE IF NOT EXISTS manager_reviews(review_id INTEGER PRIMARY KEY,student_id TEXT,term TEXT,activity_code TEXT,reference TEXT,decision TEXT,notes TEXT,manager TEXT,reviewed_at TEXT,checks TEXT);
        CREATE TABLE IF NOT EXISTS host_checks(employer_id TEXT PRIMARY KEY,details TEXT,status TEXT,academic_reviewer TEXT,manager TEXT,notes TEXT,updated_at TEXT);
        CREATE TABLE IF NOT EXISTS employer_contacts(contact_id INTEGER PRIMARY KEY,employer_id TEXT,details TEXT,recorded_by TEXT,created_at TEXT);
        CREATE TABLE IF NOT EXISTS self_placements(request_id INTEGER PRIMARY KEY,student_id TEXT,term TEXT,company TEXT,role_title TEXT,contact_email TEXT,duties TEXT,document_reference TEXT,status TEXT DEFAULT 'Pending ARISE Manager',manager_notes TEXT,submitted_at TEXT);
        CREATE TABLE IF NOT EXISTS weekly_plans(placement_id INTEGER,week INTEGER,planned_tasks TEXT,learning_objective TEXT,deliverable TEXT,approved_by TEXT,updated_at TEXT,PRIMARY KEY(placement_id,week));
        CREATE TABLE IF NOT EXISTS weekly_reports(placement_id INTEGER,week INTEGER,activities TEXT,skills TEXT,academic_application TEXT,challenges TEXT,reflection TEXT,status TEXT,submitted_at TEXT,reviewer TEXT,review_notes TEXT,PRIMARY KEY(placement_id,week));
        CREATE TABLE IF NOT EXISTS concerns(concern_id INTEGER PRIMARY KEY,student_id TEXT,placement_id INTEGER,category TEXT,summary TEXT,status TEXT,owner TEXT,due_date TEXT,action_notes TEXT,created_at TEXT);
        CREATE TABLE IF NOT EXISTS concern_history(event_id INTEGER PRIMARY KEY,concern_id INTEGER,actor TEXT,status TEXT,notes TEXT,created_at TEXT);
        CREATE TABLE IF NOT EXISTS feedback(feedback_id INTEGER PRIMARY KEY,placement_id INTEGER,respondent TEXT,rating INTEGER,comments TEXT,job_offer TEXT,submitted_at TEXT,UNIQUE(placement_id,respondent));
        CREATE TABLE IF NOT EXISTS learning_resources(resource_id INTEGER PRIMARY KEY,activity_code TEXT,title TEXT,program TEXT,instructions TEXT,video_url TEXT,question TEXT,options TEXT,correct_option INTEGER,approved_by TEXT,created_at TEXT);
        CREATE TABLE IF NOT EXISTS learning_attempts(attempt_id INTEGER PRIMARY KEY,resource_id INTEGER,student_id TEXT,term TEXT,option INTEGER,passed INTEGER,created_at TEXT);
        CREATE TABLE IF NOT EXISTS rule_versions(rule_id INTEGER PRIMARY KEY,course_code TEXT,entry_cohort TEXT,rule_json TEXT,effective_from TEXT,change_reason TEXT,approved_by TEXT,created_at TEXT,UNIQUE(course_code,entry_cohort,effective_from));
        CREATE TABLE IF NOT EXISTS documents(document_id INTEGER PRIMARY KEY,student_id TEXT,placement_id INTEGER,category TEXT,original_name TEXT,stored_name TEXT,sha256 TEXT,size_bytes INTEGER,status TEXT DEFAULT 'Pending ARISE Manager',uploaded_at TEXT);
        CREATE TABLE IF NOT EXISTS communications(mail_id INTEGER PRIMARY KEY,dedupe_key TEXT UNIQUE,recipient TEXT,subject TEXT,body TEXT,status TEXT DEFAULT 'Preview',created_at TEXT,sent_at TEXT,error TEXT);
        ''')
    doc_dir = BASE / 'data' / 'documents'
    doc_dir.mkdir(exist_ok=True)

    def student(c, sid):
        s = c.execute('SELECT * FROM students WHERE student_id=? ORDER BY term DESC LIMIT 1',(sid,)).fetchone()
        if not s: raise HTTPException(404,'Student not found')
        return dict(s)

    def placement(c, pid):
        p=c.execute('SELECT p.*,o.start_date,o.end_date,o.term,o.employer_id FROM placements p JOIN opportunities o USING(opportunity_id) WHERE placement_id=?',(pid,)).fetchone()
        if not p: raise HTTPException(404,'Placement not found')
        return dict(p)

    def queue(c, key, recipient, subject, body):
        # Preview is the safe default. No delivery claimed until SMTP acknowledges it.
        c.execute('INSERT OR IGNORE INTO communications(dedupe_key,recipient,subject,body,created_at) VALUES(?,?,?,?,?)',(key,(hashlib.sha256((recipient or 'demo').encode()).hexdigest()[:10]+'@example.invalid') if not (recipient or '').endswith('@example.invalid') else recipient,subject,body,now()))

    def week_dates(p, week):
        start=date.fromisoformat(p['start_date'])+timedelta(days=(week-1)*7)
        return start, start+timedelta(days=6)

    @app.post('/api/manager/login')
    def manager_login(x: Login): return login(x.name.strip(),x.key)

    @app.post('/api/manager/logout')
    def manager_logout(authorization:str|None=Header(default=None)):
        SESSIONS.pop((authorization or '').removeprefix('Bearer '),None)
        return {'status':'Signed out'}

    @app.get('/api/manager/session')
    def manager_session(actor: str=Depends(require_manager)): return {'name':actor,'role':'ARISE Manager'}

    @app.get('/api/operations')
    def operations(actor: str=Depends(require_manager)):
        with db() as c:
            employers=rows(c.execute('SELECT e.*,h.details,h.status AS review_status,h.academic_reviewer,h.notes FROM employers e LEFT JOIN host_checks h USING(employer_id)'))
            dist=rows(c.execute('SELECT e.legal_name,o.employer_id,COUNT(DISTINCT o.opportunity_id) AS roles,COALESCE(SUM(o.approved_seats),0) AS seats FROM employers e LEFT JOIN opportunities o USING(employer_id) GROUP BY e.employer_id'))
            for d in dist:
                d['placed']=c.execute('SELECT COUNT(*) FROM placements p JOIN opportunities o USING(opportunity_id) WHERE o.employer_id=?',(d['employer_id'],)).fetchone()[0]
            return {'employers':employers,'distribution':dist,'role_criteria':rows(c.execute('SELECT * FROM opportunity_criteria')),
                'contacts':rows(c.execute('SELECT * FROM employer_contacts ORDER BY contact_id DESC')),
                'self_placements':rows(c.execute('SELECT * FROM self_placements ORDER BY request_id DESC')),
                'reviews':rows(c.execute('SELECT * FROM manager_reviews ORDER BY review_id DESC LIMIT 100')),
                'pending':rows(c.execute("SELECT p.*,s.program,e.evidence_reference FROM preparation p JOIN students s ON s.student_id=p.student_id AND s.term=p.term LEFT JOIN preparation_submissions e ON e.student_id=p.student_id AND e.term=p.term AND e.activity_code=p.activity_code WHERE p.status='Submitted for review'")),
                'concerns':rows(c.execute('SELECT * FROM concerns ORDER BY concern_id DESC')),
                'feedback':rows(c.execute('SELECT * FROM feedback ORDER BY feedback_id DESC')),
                'documents':rows(c.execute('SELECT * FROM documents ORDER BY document_id DESC')),
                'communications':rows(c.execute('SELECT * FROM communications ORDER BY mail_id DESC LIMIT 150')),
                'rules':rows(c.execute('SELECT * FROM rule_versions ORDER BY rule_id DESC')),
                'resources':rows(c.execute('SELECT * FROM learning_resources ORDER BY resource_id DESC')), 'skill_gaps':rows(c.execute("SELECT s.program,p.activity_name,COUNT(*) total,SUM(CASE WHEN p.status='Complete' AND COALESCE(p.result,'Pass')='Pass' THEN 1 ELSE 0 END) verified FROM preparation p JOIN students s ON s.student_id=p.student_id AND s.term=p.term WHERE p.activity_code LIKE 'SKILL%' GROUP BY s.program,p.activity_code ORDER BY s.program,p.activity_code"))}

    @app.post('/api/manager/preparation/{sid}/{code}/review')
    def prep_review(sid:str,code:str,x:Review,actor:str=Depends(require_manager)):
        if code not in SOURCE_BY_ACTIVITY: raise HTTPException(400,'Unknown review activity')
        if x.decision=='Approved' and not (x.identity_checked and x.authenticity_checked and x.relevance_checked):
            raise HTTPException(400,'Confirm identity, authenticity and relevance before approval')
        with db() as c:
            s=student(c,sid)
            sub=c.execute('SELECT * FROM preparation_submissions WHERE student_id=? AND term=? AND activity_code=?',(sid,s['term'],code)).fetchone()
            if not sub: raise HTTPException(400,'Student must submit evidence first')
            ref=sub['evidence_reference']
            if x.decision=='Approved' and ref.startswith('DOC-'):
                d=c.execute('SELECT student_id FROM documents WHERE document_id=?',(ref[4:],)).fetchone()
                if not d or d['student_id']!=sid:raise HTTPException(400,'Uploaded document is missing or belongs to another student')
            if x.decision=='Approved' and ref.startswith('QUIZ-'):
                a=c.execute('SELECT a.*,r.activity_code FROM learning_attempts a JOIN learning_resources r USING(resource_id) WHERE attempt_id=?',(ref[5:],)).fetchone()
                if not a or a['student_id']!=sid or a['term']!=s['term'] or a['activity_code']!=code or not a['passed']:raise HTTPException(400,'Knowledge-check evidence does not match a passed attempt for this student, term and activity')
            # The manager creates a verified record only after checking the evidence.
            if x.decision=='Approved':
                used=c.execute('SELECT * FROM trusted_preparation_records WHERE reference=?',(ref,)).fetchone()
                if used and (used['student_id']!=sid or used['term']!=s['term'] or used['activity_code']!=code):
                    raise HTTPException(409,'Reference belongs to another student, term or activity')
                c.execute('INSERT INTO trusted_preparation_records(reference,student_id,term,activity_code,source,outcome,issued_at,recorded_by) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(reference) DO UPDATE SET outcome=excluded.outcome,issued_at=excluded.issued_at,expires_at=NULL,revoked=0,recorded_by=excluded.recorded_by',(ref,sid,s['term'],code,SOURCE_BY_ACTIVITY[code],x.outcome,today().isoformat(),actor))
            else:
                c.execute('UPDATE trusted_preparation_records SET revoked=1 WHERE reference=? AND student_id=? AND term=? AND activity_code=?',(ref,sid,s['term'],code))
            status=('Complete' if x.outcome=='Pass' else 'Make-up required') if x.decision=='Approved' else x.decision
            c.execute('UPDATE preparation SET status=?,result=?,verified_by=?,completion_date=? WHERE student_id=? AND term=? AND activity_code=?',(status,x.outcome if x.decision=='Approved' else None,actor,today().isoformat() if x.decision=='Approved' else None,sid,s['term'],code))
            c.execute('INSERT INTO manager_reviews(student_id,term,activity_code,reference,decision,notes,manager,reviewed_at,checks) VALUES(?,?,?,?,?,?,?,?,?)',(sid,s['term'],code,ref,x.decision,x.notes,actor,now(),json.dumps(x.model_dump())))
            if x.decision!='Approved' or x.outcome!='Pass':
                c.execute("UPDATE placements SET final_clearance='Pending',registration_status='Hold — preparation requires manager review' WHERE student_id=? AND opportunity_id IN (SELECT opportunity_id FROM opportunities WHERE term=?)",(sid,s['term']))
            audit(c,'manager review',f'{sid}/{code}',x.decision,actor+': '+x.notes)
            queue(c,f'review:{sid}:{code}:{secrets.token_hex(8)}',s['student_email'],f'{code}: {x.decision}',x.notes)
            return {'status':x.decision,'message':'ARISE Manager decision recorded'}

    @app.post('/api/opportunities/{oid}/criteria')
    def role_criteria(oid:str,x:RoleCriteria,actor:str=Depends(require_manager)):
        with db() as c:
            if not c.execute('SELECT 1 FROM opportunities WHERE opportunity_id=?',(oid,)).fetchone():raise HTTPException(404,'Opportunity not found')
            c.execute('INSERT INTO opportunity_criteria VALUES(?,?,?,?,?,?) ON CONFLICT(opportunity_id) DO UPDATE SET programs=excluded.programs,min_cgpa=excluded.min_cgpa,min_credits=excluded.min_credits,instructions=excluded.instructions,approved_by=excluded.approved_by',(oid,json.dumps(x.programs),x.min_cgpa,x.min_credits,x.instructions,actor))
            audit(c,'opportunity',oid,'Criteria approved',actor)
            return {'status':'Role eligibility criteria saved'}

    @app.post('/api/employers/register')
    def employer_register(x:Host,actor:str=Depends(require_manager)):
        if '@' not in x.contact_email: raise HTTPException(400,'A valid contact email is required')
        with db() as c:
            if c.execute('SELECT 1 FROM employers WHERE employer_id=?',(x.employer_id,)).fetchone():raise HTTPException(409,'Employer ID exists; use the checklist update route')
            c.execute("INSERT INTO employers(employer_id,legal_name,site_address,contact_name,contact_email,host_status,site_approval_status) VALUES(?,?,?,?,?,'Pending','Pending')",(x.employer_id,x.legal_name,x.site_address,x.contact_name,x.contact_email))
            c.execute('INSERT INTO host_checks(employer_id,details,status,updated_at) VALUES(?,?,?,?)',(x.employer_id,json.dumps(x.model_dump()),'Pending ARISE Manager',now()))
            audit(c,'employer',x.employer_id,'Registered',actor)
            return {'status':'Pending ARISE Manager'}

    @app.post('/api/employers/{eid}/checklist')
    def checklist(eid:str,x:Host,actor:str=Depends(require_manager)):
        with db() as c:
            if eid!=x.employer_id or not c.execute('SELECT 1 FROM employers WHERE employer_id=?',(eid,)).fetchone():raise HTTPException(404,'Employer not found')
            c.execute('INSERT INTO host_checks(employer_id,details,status,updated_at) VALUES(?,?,?,?) ON CONFLICT(employer_id) DO UPDATE SET details=excluded.details,status=excluded.status,updated_at=excluded.updated_at',(eid,json.dumps(x.model_dump()),'Pending ARISE Manager',now()))
            c.execute("UPDATE employers SET site_approval_status='Pending',host_status='Pending' WHERE employer_id=?",(eid,))
            audit(c,'employer',eid,'Checklist updated',actor)
            return {'status':'Pending ARISE Manager'}

    @app.post('/api/employers/{eid}/review')
    def employer_review(eid:str,x:HostDecision,actor:str=Depends(require_manager)):
        with db() as c:
            h=c.execute('SELECT * FROM host_checks WHERE employer_id=?',(eid,)).fetchone()
            if not h:raise HTTPException(400,'Complete employer checklist first')
            details=json.loads(h['details'])
            if x.decision=='Approved' and not (all(details.get(k) for k in ['relevant_work','qualified_supervision','safety','training_plan','documents_complete']) and x.academic_suitability and x.identity_checked and x.authenticity_checked and x.relevance_checked):raise HTTPException(400,'All employer criteria and academic suitability confirmation are required')
            c.execute('UPDATE host_checks SET status=?,manager=?,academic_reviewer=?,notes=?,updated_at=? WHERE employer_id=?',(x.decision,actor,x.academic_reviewer,x.notes,now(),eid))
            c.execute('UPDATE employers SET site_approval_status=?,host_status=? WHERE employer_id=?',(x.decision,'Accepting' if x.decision=='Approved' else 'Pending',eid))
            audit(c,'employer',eid,x.decision,actor+': '+x.notes)
            return {'status':x.decision}

    @app.post('/api/employers/{eid}/contacts')
    def contact(eid:str,x:Contact,actor:str=Depends(require_manager)):
        with db() as c:
            if not c.execute('SELECT 1 FROM employers WHERE employer_id=?',(eid,)).fetchone():raise HTTPException(404,'Employer not found')
            c.execute('INSERT INTO employer_contacts(employer_id,details,recorded_by,created_at) VALUES(?,?,?,?)',(eid,x.model_dump_json(),actor,now()))
            return {'status':'Contact recorded'}

    @app.post('/api/self-placements')
    def self_placement(x:SelfPlacement):
        with db() as c:
            s=student(c,x.student_id)
            cur=c.execute('INSERT INTO self_placements(student_id,term,company,role_title,contact_email,duties,document_reference,submitted_at) VALUES(?,?,?,?,?,?,?,?)',(x.student_id,s['term'],x.company,x.role_title,x.contact_email,x.duties,x.document_reference,now()))
            audit(c,'self placement',cur.lastrowid,'Submitted',x.student_id)
            return {'status':'Pending ARISE Manager','request_id':cur.lastrowid}

    @app.post('/api/self-placements/{rid}/review')
    def self_review(rid:int,x:Review,actor:str=Depends(require_manager)):
        if x.decision=='Approved' and not (x.identity_checked and x.authenticity_checked and x.relevance_checked):raise HTTPException(400,'Complete all validation checks')
        with db() as c:
            r=c.execute('SELECT * FROM self_placements WHERE request_id=?',(rid,)).fetchone()
            if not r:raise HTTPException(404,'Request not found')
            c.execute('UPDATE self_placements SET status=?,manager_notes=? WHERE request_id=?',(x.decision,x.notes,rid))
            audit(c,'self placement',rid,x.decision,actor+': '+x.notes)
            return {'status':x.decision,'message':'Request reviewed. Employer approval, academic approval and placement clearance remain required; no seat or placement was created.'}

    @app.post('/api/self-placements/{rid}/create-role')
    def create_self_role(rid:int,x:PlacementConversion,actor:str=Depends(require_manager)):
        if x.end_date<=x.start_date:raise HTTPException(400,'End date must follow start date')
        with db() as c:
            r=c.execute('SELECT * FROM self_placements WHERE request_id=?',(rid,)).fetchone()
            if not r or r['status']!='Approved':raise HTTPException(400,'Approve the student-secured request first')
            host=c.execute('SELECT * FROM employers WHERE employer_id=?',(x.employer_id,)).fetchone()
            if not host or host['site_approval_status']!='Approved' or host['host_status']!='Accepting':raise HTTPException(400,'Choose a fully approved, accepting employer')
            if c.execute('SELECT 1 FROM self_role_owner WHERE request_id=?',(rid,)).fetchone():raise HTTPException(409,'This request already has a placement role')
            s=student(c,r['student_id'])
            if eligibility(c,s)['status']!='Academically eligible':raise HTTPException(400,'Student must meet the academic course requirements')
            form=c.execute("SELECT 1 FROM form1 WHERE student_id=? AND term=? AND status='Submitted'",(s['student_id'],s['term'])).fetchone()
            if not form:raise HTTPException(400,'Submitted Form 1 is required')
            oid=f'SELF-{rid}'
            c.execute("INSERT INTO opportunities(opportunity_id,employer_id,term,role_title,school_program_fit,course_code,start_date,end_date,approved_seats,close_date,approval_status,duties_reference) VALUES(?,?,?,?,?,?,?,?,1,?,'Approved',?)",(oid,x.employer_id,s['term'],r['role_title'],s['program'],s['course_code'],x.start_date.isoformat(),x.end_date.isoformat(),(today()-timedelta(days=1)).isoformat(),r['duties']))
            c.execute('INSERT INTO self_role_owner VALUES(?,?,?)',(oid,s['student_id'],rid))
            a=c.execute("INSERT INTO applications(student_id,opportunity_id,submitted_at,cgpa_at_cutoff,status) VALUES(?,?,?,?,'Submitted')",(s['student_id'],oid,now(),s['cgpa']))
            audit(c,'self placement',rid,'Approved request linked to private role',actor)
            return {'status':'Role created for student','application_id':a.lastrowid,'message':'Continue in Selection. Mandatory preparation and normal clearance checks still apply.'}

    @app.get('/api/student/{sid}/journey')
    def student_journey(sid:str):
        with db() as c:
            s=student(c,sid)
            resources=rows(c.execute("SELECT resource_id,activity_code,title,program,instructions,video_url,question,options FROM learning_resources WHERE program IN ('*',?) ORDER BY resource_id DESC",(s['program'],)))
            return {'resources':resources,'learning_attempts':rows(c.execute('SELECT * FROM learning_attempts WHERE student_id=? AND term=?',(sid,s['term']))),'invitations':rows(c.execute('SELECT * FROM invitations WHERE student_id=? AND term=?',(sid,s['term']))),'self_placements':rows(c.execute('SELECT * FROM self_placements WHERE student_id=?',(sid,))), 'concerns':rows(c.execute('SELECT * FROM concerns WHERE student_id=?',(sid,))),'documents':rows(c.execute('SELECT document_id,category,original_name,status,placement_id FROM documents WHERE student_id=?',(sid,))),'reviews':rows(c.execute('SELECT activity_code,decision,notes,manager,reviewed_at FROM manager_reviews WHERE student_id=? AND term=? ORDER BY review_id DESC',(sid,s['term'])))}

    @app.post('/api/learning/resources')
    def resource(x:Resource,actor:str=Depends(require_manager)):
        if x.activity_code not in SOURCE_BY_ACTIVITY:raise HTTPException(400,'Choose an existing preparation activity')
        if x.correct_option>=len(x.options) or any(not o.strip() for o in x.options):raise HTTPException(400,'Check answer options')
        if x.video_url and not x.video_url.startswith('https://'):raise HTTPException(400,'Use an HTTPS video link')
        with db() as c:
            cur=c.execute('INSERT INTO learning_resources(activity_code,title,program,instructions,video_url,question,options,correct_option,approved_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',(x.activity_code,x.title,x.program,x.instructions,x.video_url,x.question,json.dumps(x.options),x.correct_option,actor,now()))
            return {'status':'Resource published','resource_id':cur.lastrowid}

    @app.post('/api/learning/{rid}/answer')
    def answer(rid:int,x:Answer):
        with db() as c:
            s=student(c,x.student_id)
            r=c.execute('SELECT * FROM learning_resources WHERE resource_id=?',(rid,)).fetchone()
            if not r or r['program'] not in ('*',s['program']):raise HTTPException(404,'Assigned resource not found')
            if x.option>=len(json.loads(r['options'])):raise HTTPException(400,'Invalid answer')
            passed=x.option==r['correct_option']
            cur=c.execute('INSERT INTO learning_attempts(resource_id,student_id,term,option,passed,created_at) VALUES(?,?,?,?,?,?)',(rid,x.student_id,s['term'],x.option,int(passed),now()))
            return {'status':'Knowledge check passed' if passed else 'Review the material and try again','evidence_reference':f'QUIZ-{cur.lastrowid}' if passed else None,'message':'Passing this check does not complete preparation. Submit evidence for ARISE Manager validation.'}

    @app.post('/api/placements/{pid}/plan')
    def plan(pid:int,x:Week,actor:str=Depends(require_manager)):
        with db() as c:
            placement(c,pid)
            c.execute('INSERT INTO weekly_plans VALUES(?,?,?,?,?,?,?) ON CONFLICT(placement_id,week) DO UPDATE SET planned_tasks=excluded.planned_tasks,learning_objective=excluded.learning_objective,deliverable=excluded.deliverable,approved_by=excluded.approved_by,updated_at=excluded.updated_at',(pid,x.week,x.planned_tasks,x.learning_objective,x.deliverable,actor,now()))
            audit(c,'training plan',f'{pid}/{x.week}','Updated',actor)
            return {'status':'Week planned'}

    @app.post('/api/placements/{pid}/weekly-report')
    def report(pid:int,x:Report):
        with db() as c:
            p=placement(c,pid)
            if p['final_clearance']!='Cleared':raise HTTPException(400,'Placement must be cleared before reporting')
            start,end=week_dates(p,x.week)
            if today()<start:raise HTTPException(400,'Cannot report a future training week')
            old=c.execute('SELECT status FROM weekly_reports WHERE placement_id=? AND week=?',(pid,x.week)).fetchone()
            if old and old['status']=='Approved':raise HTTPException(409,'Approved report is locked; ask ARISE Manager to return it for correction')
            c.execute("INSERT INTO weekly_reports(placement_id,week,activities,skills,academic_application,challenges,reflection,status,submitted_at) VALUES(?,?,?,?,?,?,?,'Pending ARISE Manager',?) ON CONFLICT(placement_id,week) DO UPDATE SET activities=excluded.activities,skills=excluded.skills,academic_application=excluded.academic_application,challenges=excluded.challenges,reflection=excluded.reflection,status=excluded.status,submitted_at=excluded.submitted_at,reviewer=NULL,review_notes=NULL",(pid,x.week,x.activities,x.skills,x.academic_application,x.challenges,x.reflection,now()))
            audit(c,'weekly report',f'{pid}/{x.week}','Submitted')
            return {'status':'Pending ARISE Manager'}

    @app.post('/api/placements/{pid}/weekly-report/{week}/review')
    def report_review(pid:int,week:int,x:Review,actor:str=Depends(require_manager)):
        with db() as c:
            p=placement(c,pid)
            start,end=week_dates(p,week)
            stats=c.execute('SELECT COUNT(*) n,SUM(CASE WHEN verified_hours IS NULL THEN 1 ELSE 0 END) pending FROM attendance WHERE placement_id=? AND work_date BETWEEN ? AND ?',(pid,start.isoformat(),end.isoformat())).fetchone()
            if x.decision=='Approved' and (not stats['n'] or stats['pending'] or not x.relevance_checked):raise HTTPException(400,'Verify attendance for this week and confirm learning relevance before approval')
            cur=c.execute('UPDATE weekly_reports SET status=?,reviewer=?,review_notes=? WHERE placement_id=? AND week=?',(x.decision,actor,x.notes,pid,week))
            if not cur.rowcount:raise HTTPException(404,'Report not found')
            audit(c,'weekly report',f'{pid}/{week}',x.decision,actor+': '+x.notes)
            return {'status':x.decision}

    @app.get('/api/placements/{pid}/journey')
    def placement_journey(pid:int):
        with db() as c:
            p=placement(c,pid); weeks=[]
            for w in range(1,9):
                start,end=week_dates(p,w)
                a=c.execute('SELECT COALESCE(SUM(claimed_hours),0) claimed,COALESCE(SUM(verified_hours),0) verified,COUNT(*) n,SUM(CASE WHEN verified_hours IS NULL THEN 1 ELSE 0 END) pending FROM attendance WHERE placement_id=? AND work_date BETWEEN ? AND ?',(pid,start.isoformat(),end.isoformat())).fetchone()
                plan=c.execute('SELECT * FROM weekly_plans WHERE placement_id=? AND week=?',(pid,w)).fetchone()
                report=c.execute('SELECT * FROM weekly_reports WHERE placement_id=? AND week=?',(pid,w)).fetchone()
                weeks.append({'week':w,'start':start.isoformat(),'end':end.isoformat(),'attendance':dict(a),'plan':dict(plan) if plan else None,'report':dict(report) if report else None,'overdue':today()>end and not report})
            return {'placement':p,'weeks':weeks,'feedback':rows(c.execute('SELECT * FROM feedback WHERE placement_id=?',(pid,)))}

    @app.post('/api/concerns')
    def concern(x:Concern):
        with db() as c:
            s=student(c,x.student_id)
            if x.placement_id and placement(c,x.placement_id)['student_id']!=x.student_id:raise HTTPException(400,'Placement does not belong to student')
            owner=s.get('advisor_id') or 'ARISE Manager — assign Academic Advisor'
            cur=c.execute("INSERT INTO concerns(student_id,placement_id,category,summary,status,owner,due_date,created_at) VALUES(?,?,?,?,'Open',?,?,?)",(x.student_id,x.placement_id,x.category,x.summary,owner,(today()+timedelta(days=1)).isoformat(),now()))
            audit(c,'concern',cur.lastrowid,'Raised',owner)
            return {'status':'Concern recorded','owner':owner}

    @app.post('/api/concerns/{cid}/action')
    def concern_action(cid:int,x:ConcernAction,actor:str=Depends(require_manager)):
        with db() as c:
            cur=c.execute('UPDATE concerns SET status=?,owner=?,action_notes=?,due_date=? WHERE concern_id=?',(x.status,x.owner,x.notes,x.due_date.isoformat(),cid))
            if not cur.rowcount:raise HTTPException(404,'Concern not found')
            c.execute('INSERT INTO concern_history(concern_id,actor,status,notes,created_at) VALUES(?,?,?,?,?)',(cid,actor,x.status,x.notes,now()))
            return {'status':x.status}

    @app.post('/api/feedback')
    def feedback(x:Feedback):
        with db() as c:
            p=placement(c,x.placement_id)
            if c.execute('SELECT 1 FROM feedback WHERE placement_id=? AND respondent=?',(x.placement_id,x.respondent)).fetchone():raise HTTPException(409,'Feedback already submitted')
            c.execute('INSERT INTO feedback(placement_id,respondent,rating,comments,job_offer,submitted_at) VALUES(?,?,?,?,?,?)',(x.placement_id,x.respondent,x.rating,x.comments,x.job_offer,now()))
            if x.rating<=2:
                s=student(c,p['student_id'])
                c.execute("INSERT INTO concerns(student_id,placement_id,category,summary,status,owner,due_date,created_at) VALUES(?,?,'Supervision',?,'Open',?,?,?)",(p['student_id'],x.placement_id,'Low satisfaction: '+x.comments,s.get('advisor_id') or 'ARISE Manager',(today()+timedelta(days=1)).isoformat(),now()))
            return {'status':'Feedback recorded','follow_up_created':x.rating<=2}

    @app.post('/api/documents/{sid}')
    async def document_upload(sid:str,category:str,placement_id:int|None=None,file:UploadFile=File(...)):
        if category not in ('Attendance sheet','CV','Employer documents','Final report','Other'):raise HTTPException(400,'Choose a document category')
        ext=Path(file.filename or '').suffix.lower()
        if ext not in ('.pdf','.png','.jpg','.jpeg','.docx','.xlsx'):raise HTTPException(400,'Use PDF, PNG, JPG, DOCX or XLSX')
        content=await file.read(10*1024*1024+1)
        if not content or len(content)>10*1024*1024:raise HTTPException(400,'File must be between 1 byte and 10 MB')
        magic={'.pdf':b'%PDF-', '.png':b'\x89PNG\r\n\x1a\n','.jpg':b'\xff\xd8\xff','.jpeg':b'\xff\xd8\xff','.docx':b'PK','.xlsx':b'PK'}
        if not content.startswith(magic[ext]):raise HTTPException(400,'File contents do not match extension')
        if ext in ('.docx','.xlsx'):
            try:
                with zipfile.ZipFile(io.BytesIO(content)) as z:
                    if sum(i.file_size for i in z.infolist())>50*1024*1024 or '[Content_Types].xml' not in z.namelist() or not any(n.startswith('word/' if ext=='.docx' else 'xl/') for n in z.namelist()):raise ValueError()
            except Exception:raise HTTPException(400,'Invalid Office document')
        digest=hashlib.sha256(content).hexdigest()
        with db() as c:
            student(c,sid)
            if placement_id and placement(c,placement_id)['student_id']!=sid:raise HTTPException(400,'Placement does not belong to student')
            if c.execute('SELECT 1 FROM documents WHERE student_id=? AND category=? AND sha256=?',(sid,category,digest)).fetchone():raise HTTPException(409,'This document was already uploaded')
            stored=secrets.token_hex(20)+ext
            (doc_dir/stored).write_bytes(content)
            cur=c.execute('INSERT INTO documents(student_id,placement_id,category,original_name,stored_name,sha256,size_bytes,uploaded_at) VALUES(?,?,?,?,?,?,?,?)',(sid,placement_id,category,Path(file.filename).name,stored,digest,len(content),now()))
            return {'status':'Pending ARISE Manager','document_id':cur.lastrowid,'reference':f'DOC-{cur.lastrowid}'}

    @app.get('/api/documents/{did}/download')
    def document_download(did:int,actor:str=Depends(require_manager)):
        with db() as c:
            d=c.execute('SELECT * FROM documents WHERE document_id=?',(did,)).fetchone()
            if not d or not (doc_dir/d['stored_name']).exists():raise HTTPException(404,'Document file not found')
            return FileResponse(doc_dir/d['stored_name'],filename=d['original_name'],media_type='application/octet-stream',headers={'X-Content-Type-Options':'nosniff'})

    @app.post('/api/documents/{did}/review')
    def document_review(did:int,x:Review,actor:str=Depends(require_manager)):
        if x.decision=='Approved' and not (x.identity_checked and x.authenticity_checked and x.relevance_checked):raise HTTPException(400,'Complete all document checks')
        with db() as c:
            cur=c.execute('UPDATE documents SET status=? WHERE document_id=?',(x.decision,did))
            if not cur.rowcount:raise HTTPException(404,'Document not found')
            audit(c,'document',did,x.decision,actor+': '+x.notes)
            return {'status':x.decision,'message':'Document reviewed; uploaded attendance sheets do not automatically add verified hours'}

    @app.post('/api/course-rules/version')
    def rule_version(x:Rule,actor:str=Depends(require_manager)):
        if x.minimum_hours>x.maximum_hours:raise HTTPException(400,'Minimum hours exceed maximum hours')
        with db() as c:
            try:c.execute('INSERT INTO rule_versions(course_code,entry_cohort,rule_json,effective_from,change_reason,approved_by,created_at) VALUES(?,?,?,?,?,?,?)',(x.course_code,x.entry_cohort,x.model_dump_json(),x.effective_from.isoformat(),x.change_reason,actor,now()))
            except Exception:raise HTTPException(409,'This course/cohort/effective date version already exists')
            audit(c,'course rule',x.course_code,'Version approved',actor+': '+x.change_reason)
            return {'status':'Rule version saved','message':'Effective-date rules apply to the matching entry cohort. Existing placement requirement snapshots are retained.'}

    @app.post('/api/communications/invite')
    def invite(x:Invitation,actor:str=Depends(require_manager)):
        if x.due_date<today():raise HTTPException(400,'Deadline cannot be in the past')
        with db() as c:
            count=0
            for sid in dict.fromkeys(x.student_ids):
                s=student(c,sid)
                if eligibility(c,s)['status']!='Academically eligible':continue
                c.execute('INSERT INTO invitations VALUES(?,?,?) ON CONFLICT(student_id,term) DO UPDATE SET due_date=excluded.due_date',(sid,s['term'],x.due_date.isoformat()))
                queue(c,f'invite:{sid}:{s["term"]}:{x.due_date}',s['student_email'],'AURAK internship application invitation',x.message+f'\nDeadline: {x.due_date}\nOpen Student portal > Preparation > Form 1.')
                count+=1
            return {'status':f'{count} eligible student invitations prepared','message':'Messages are in the outbox preview; no delivery is claimed.'}

    def automation_tick():
        with db() as c:
            today_s=today().isoformat(); week_key=str(today()-timedelta(days=today().weekday()))
            for p in rows(c.execute('SELECT p.*,o.start_date,o.end_date,o.term,o.employer_id FROM placements p JOIN opportunities o USING(opportunity_id)')):
                s=student(c,p['student_id']); total=c.execute('SELECT COALESCE(SUM(verified_hours),0) FROM attendance WHERE placement_id=?',(p['placement_id'],)).fetchone()[0]
                reports=c.execute("SELECT COUNT(*) FROM weekly_reports WHERE placement_id=? AND status='Approved'",(p['placement_id'],)).fetchone()[0]
                open_concerns=c.execute("SELECT COUNT(*) FROM concerns WHERE student_id=? AND status!='Resolved'",(s['student_id'],)).fetchone()[0]
                planned=c.execute('SELECT COUNT(*) FROM weekly_plans WHERE placement_id=?',(p['placement_id'],)).fetchone()[0]
                advisor=c.execute('SELECT email FROM advisor_directory WHERE advisor_id=?',(s.get('advisor_id'),)).fetchone()
                queue(c,f'digest:{p["placement_id"]}:{week_key}',advisor['email'] if advisor else '',f'Weekly internship update — {s["student_id"]}',f'Placement {p["placement_id"]}\nVerified hours: {total}\nApproved weekly reports: {reports}/8\nWeeks with agreed tasks and objectives: {planned}/8\nOpen concerns: {open_concerns}\nReview attendance, objectives and open concerns in Monitoring.')
                for w in range(1,9):
                    start,end=week_dates(p,w)
                    if today()>end and not c.execute('SELECT 1 FROM weekly_reports WHERE placement_id=? AND week=?',(p['placement_id'],w)).fetchone():
                        queue(c,f'report-reminder:{p["placement_id"]}:{w}:{week_key}',s['student_email'],f'Week {w} report is overdue','Open My placement > Weekly work and submit your report.')
                if today_s>=p['end_date']:
                    host=c.execute('SELECT contact_email FROM employers WHERE employer_id=?',(p['employer_id'],)).fetchone()
                    for who,email in [('Student',s['student_email']),('Employer',host['contact_email'] if host else '')]:
                        if not c.execute('SELECT 1 FROM feedback WHERE placement_id=? AND respondent=?',(p['placement_id'],who)).fetchone():queue(c,f'evaluation:{p["placement_id"]}:{who}',email,'AURAK internship evaluation request',f'Please complete the {who.lower()} evaluation for placement {p["placement_id"]}. Use the portal evaluation form.')
            for host in rows(c.execute("SELECT e.* FROM employers e JOIN host_checks h USING(employer_id) WHERE h.status='Pending ARISE Manager'")):
                queue(c,f'host-documents:{host["employer_id"]}',host['contact_email'],'AURAK employer documentation request','Please provide the required organization documents, qualified supervisor details and agreed training plan to ARISE for manager validation.')
            for invitation in rows(c.execute('SELECT * FROM invitations')):
                due=date.fromisoformat(invitation['due_date'])
                if 0 <= (due-today()).days <= 7:
                    s=student(c,invitation['student_id'])
                    form=c.execute('SELECT 1 FROM form1 WHERE student_id=? AND term=?',(s['student_id'],s['term'])).fetchone()
                    if not form:queue(c,f'invitation-reminder:{s["student_id"]}:{invitation["due_date"]}:{today_s}',s['student_email'],'Internship application deadline approaching',f'Your invitation deadline is {due}. Complete Form 1. Opportunity-specific cut-offs remain shown in the portal.')
            for application in rows(c.execute('SELECT a.*,o.role_title FROM applications a JOIN opportunities o USING(opportunity_id)')):
                s=student(c,application['student_id'])
                queue(c,f'application-status:{application["application_id"]}:{application["status"]}',s['student_email'],f'Internship application: {application["status"]}',f'{application["role_title"]}: {application["status"]}. Check your portal for preparation, selection and clearance updates.')
            for s in rows(c.execute('SELECT * FROM students')):
                pending=c.execute("SELECT COUNT(*) FROM preparation WHERE student_id=? AND term=? AND status!='Complete'",(s['student_id'],s['term'])).fetchone()[0]
                if pending:queue(c,f'prep-reminder:{s["student_id"]}:{s["term"]}:{week_key}',s['student_email'],'Your internship preparation needs attention',f'{pending} items need completion or ARISE Manager validation. Open your preparation roadmap.')
        return {'status':'Automation checks completed'}

    with db() as c:
        c.execute('CREATE TABLE IF NOT EXISTS advisor_directory(advisor_id TEXT PRIMARY KEY,name TEXT,email TEXT)')

    @app.post('/api/advisors')
    def advisor(x:dict,actor:str=Depends(require_manager)):
        if not x.get('advisor_id') or '@' not in x.get('email',''):raise HTTPException(400,'Advisor ID and valid email are required')
        with db() as c:c.execute('INSERT INTO advisor_directory VALUES(?,?,?) ON CONFLICT(advisor_id) DO UPDATE SET name=excluded.name,email=excluded.email',(x['advisor_id'],x.get('name',''),x['email']))
        return {'status':'Advisor contact saved'}

    @app.post('/api/communications/run')
    def run_automations(actor:str=Depends(require_manager)):return automation_tick()

    @app.get('/api/communications/{mid}/eml')
    def mail_preview(mid:int,actor:str=Depends(require_manager)):
        with db() as c:
            m=c.execute('SELECT * FROM communications WHERE mail_id=?',(mid,)).fetchone()
            if not m:raise HTTPException(404,'Message not found')
            msg=EmailMessage();msg['Subject']=m['subject'];msg['To']=m['recipient'];msg['From']=os.environ.get('AURAK_SMTP_FROM','internships@example.invalid');msg.set_content(m['body'])
            return Response(msg.as_bytes(),media_type='message/rfc822',headers={'Content-Disposition':f'attachment; filename="message-{mid}.eml"'})

    @app.post('/api/communications/{mid}/send')
    def send_mail(mid:int,actor:str=Depends(require_manager)):
        raise HTTPException(409,'Notifications are simulated. No mail is sent.')

    async def scheduler():
        while True:
            try:
                await asyncio.to_thread(automation_tick)
            except Exception:pass
            await asyncio.sleep(60)
    @app.on_event('startup')
    async def start_scheduler():app.state.automation_task=asyncio.create_task(scheduler())
    @app.on_event('shutdown')
    async def stop_scheduler():
        task=getattr(app.state,'automation_task',None)
        if task:task.cancel()
