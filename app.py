"""Excel-backed internship workflow prototype, with explicit manual-derived gates."""
from __future__ import annotations

import io
import json
import os
import sqlite3
import re
import zipfile
import tempfile
from contextlib import contextmanager
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from access import require_manager
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from openpyxl import load_workbook
from pydantic import BaseModel, Field

BASE = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("AURAK_DB_PATH", BASE / "data" / "internships.db"))
SNAPSHOT_DIR = BASE / "data" / "snapshots"
VERSION_INFO = json.loads((BASE / "VERSION.json").read_text(encoding="utf-8"))
DB_PATH.parent.mkdir(parents=True, exist_ok=True)
app = FastAPI(title="AURAK Internship System - Prototype", version=VERSION_INFO["version"])
app.mount("/static", StaticFiles(directory=BASE / "static"), name="static")


@contextmanager
def db():
    con = sqlite3.connect(DB_PATH, timeout=15)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    try:
        yield con
        con.commit()
    except Exception:
        con.rollback()
        raise
    finally:
        con.close()


def rows(cur):
    return [dict(r) for r in cur.fetchall()]


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def today():
    return datetime.now(ZoneInfo("Asia/Dubai")).date()


def audit(con, entity, entity_id, action, detail=""):
    con.execute("INSERT INTO audit(event_at,entity,entity_id,action,detail) VALUES(?,?,?,?,?)",
                (now(), entity, str(entity_id), action, detail))


def init_db():
    with db() as con:
        con.executescript("""
        CREATE TABLE IF NOT EXISTS students(
          student_id TEXT NOT NULL, term TEXT NOT NULL, entry_cohort TEXT NOT NULL,
          school TEXT NOT NULL, program TEXT NOT NULL, course_code TEXT NOT NULL,
          earned_credits REAL NOT NULL, cgpa REAL NOT NULL, prior_internship_status TEXT,
          academic_standing TEXT, advisor_id TEXT, student_email TEXT,
          data_as_of TEXT, PRIMARY KEY(student_id,term,course_code));
        CREATE TABLE IF NOT EXISTS course_rules(
          course_code TEXT NOT NULL, entry_cohort TEXT NOT NULL, school TEXT, program TEXT,
          credit_hours REAL, min_credits REAL NOT NULL, cgpa_operator TEXT NOT NULL,
          min_cgpa REAL NOT NULL, prior_course_required TEXT, required_weeks REAL,
          minimum_hours REAL NOT NULL, maximum_hours REAL, effective_from TEXT,
          approved_by TEXT, PRIMARY KEY(course_code,entry_cohort));
        CREATE TABLE IF NOT EXISTS employers(
          employer_id TEXT PRIMARY KEY, legal_name TEXT NOT NULL, site_address TEXT,
          emirate_country TEXT, contact_name TEXT, contact_email TEXT,
          host_status TEXT, site_approval_status TEXT);
        CREATE TABLE IF NOT EXISTS opportunities(
          opportunity_id TEXT PRIMARY KEY, employer_id TEXT NOT NULL REFERENCES employers(employer_id),
          term TEXT NOT NULL, role_title TEXT NOT NULL, school_program_fit TEXT,
          course_code TEXT NOT NULL, work_location TEXT, start_date TEXT, end_date TEXT,
          approved_seats INTEGER NOT NULL CHECK(approved_seats>=0), close_date TEXT NOT NULL,
          approval_status TEXT NOT NULL, duties_reference TEXT);
        CREATE TABLE IF NOT EXISTS preparation(
          student_id TEXT NOT NULL, term TEXT NOT NULL, activity_code TEXT NOT NULL,
          activity_name TEXT NOT NULL, planned_week TEXT, due_date TEXT,
          status TEXT NOT NULL DEFAULT 'Not started', completion_date TEXT,
          result TEXT, verified_by TEXT, PRIMARY KEY(student_id,term,activity_code));
        CREATE TABLE IF NOT EXISTS preparation_submissions(
          student_id TEXT NOT NULL, term TEXT NOT NULL, activity_code TEXT NOT NULL,
          evidence_reference TEXT NOT NULL, submitted_at TEXT NOT NULL,
          PRIMARY KEY(student_id,term,activity_code));
        CREATE TABLE IF NOT EXISTS trusted_preparation_records(
          reference TEXT PRIMARY KEY, student_id TEXT NOT NULL, term TEXT NOT NULL,
          activity_code TEXT NOT NULL, source TEXT NOT NULL, outcome TEXT NOT NULL,
          issued_at TEXT NOT NULL, expires_at TEXT, revoked INTEGER NOT NULL DEFAULT 0,
          recorded_by TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS validation_attempts(
          attempt_id INTEGER PRIMARY KEY AUTOINCREMENT, student_id TEXT NOT NULL,
          term TEXT NOT NULL, activity_code TEXT NOT NULL, reference TEXT NOT NULL,
          attempted_at TEXT NOT NULL, outcome TEXT NOT NULL, checks TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS form1(
          student_id TEXT NOT NULL, term TEXT NOT NULL, course_code TEXT NOT NULL,
          objective_1 TEXT NOT NULL, objective_2 TEXT NOT NULL, objective_3 TEXT NOT NULL,
          preferred_roles TEXT, proposed_host TEXT, matching_requested INTEGER NOT NULL,
          cv_reference TEXT NOT NULL, submitted_at TEXT NOT NULL,
          status TEXT NOT NULL, PRIMARY KEY(student_id,term,course_code));
        CREATE TABLE IF NOT EXISTS applications(
          application_id INTEGER PRIMARY KEY AUTOINCREMENT, student_id TEXT NOT NULL,
          opportunity_id TEXT NOT NULL REFERENCES opportunities(opportunity_id),
          submitted_at TEXT NOT NULL, cgpa_at_cutoff REAL NOT NULL,
          status TEXT NOT NULL DEFAULT 'Submitted', decision_at TEXT,
          decision_by TEXT, UNIQUE(student_id,opportunity_id));
        CREATE TABLE IF NOT EXISTS placements(
          placement_id INTEGER PRIMARY KEY AUTOINCREMENT, application_id INTEGER UNIQUE NOT NULL
          REFERENCES applications(application_id), student_id TEXT NOT NULL,
          opportunity_id TEXT NOT NULL, host_acceptance INTEGER DEFAULT 0,
          academic_approval INTEGER DEFAULT 0, initial_site_visit INTEGER DEFAULT 0,
          safety_cleared INTEGER DEFAULT 0, training_plan_form3 INTEGER DEFAULT 0,
          tripartite_form2 INTEGER DEFAULT 0, readiness_passed INTEGER DEFAULT 0,
          final_clearance TEXT DEFAULT 'Pending', registration_status TEXT DEFAULT 'Not released',
          cleared_at TEXT);
        CREATE TABLE IF NOT EXISTS attendance(
          attendance_id INTEGER PRIMARY KEY AUTOINCREMENT,
          placement_id INTEGER NOT NULL REFERENCES placements(placement_id),
          work_date TEXT NOT NULL, check_in TEXT NOT NULL, check_out TEXT NOT NULL,
          break_minutes INTEGER NOT NULL, claimed_hours REAL NOT NULL,
          tasks TEXT NOT NULL, verified_hours REAL, verified_by TEXT,
          UNIQUE(placement_id,work_date));
        CREATE TABLE IF NOT EXISTS monitoring(
          monitoring_id INTEGER PRIMARY KEY AUTOINCREMENT,
          placement_id INTEGER NOT NULL REFERENCES placements(placement_id),
          event_type TEXT NOT NULL, event_date TEXT NOT NULL,
          summary TEXT NOT NULL, action_owner TEXT, action_due TEXT,
          action_status TEXT DEFAULT 'Open');
        CREATE TABLE IF NOT EXISTS assessment(
          placement_id INTEGER PRIMARY KEY REFERENCES placements(placement_id),
          weekly_reports REAL, site_visit REAL, host_evaluation REAL,
          final_report REAL, presentation REAL, verified_weeks REAL,
          host_satisfactory INTEGER, final_percentage REAL,
          final_grade TEXT, grade_status TEXT DEFAULT 'Pending');
        CREATE TABLE IF NOT EXISTS audit(
          audit_id INTEGER PRIMARY KEY AUTOINCREMENT, event_at TEXT NOT NULL,
          entity TEXT NOT NULL, entity_id TEXT NOT NULL,
          action TEXT NOT NULL, detail TEXT);
        """)


init_db()
with db() as _con:
    _con.execute("CREATE TABLE IF NOT EXISTS placement_requirements(placement_id INTEGER PRIMARY KEY,rule_json TEXT)")


def course_rule(con, course_code, entry_cohort):
    version=con.execute("SELECT rule_json FROM rule_versions WHERE course_code=? AND entry_cohort=? AND effective_from<=? ORDER BY effective_from DESC,rule_id DESC LIMIT 1",(course_code,entry_cohort,today().isoformat())).fetchone()
    if version:
        r=json.loads(version["rule_json"])
        return r
    r=con.execute("SELECT * FROM course_rules WHERE course_code=? AND entry_cohort=?",(course_code,entry_cohort)).fetchone()
    return dict(r) if r else None


def role_suitable(con, student, opportunity):
    owner=con.execute("SELECT student_id FROM self_role_owner WHERE opportunity_id=?",(opportunity["opportunity_id"],)).fetchone()
    if owner and owner['student_id']!=student['student_id']:return False
    criteria=con.execute("SELECT * FROM opportunity_criteria WHERE opportunity_id=?",(opportunity["opportunity_id"],)).fetchone()
    if not criteria:return True
    programs=json.loads(criteria["programs"])
    return (not programs or student["program"] in programs) and student["cgpa"]>=criteria["min_cgpa"] and student["earned_credits"]>=criteria["min_credits"]


def eligibility(con, student: dict) -> dict:
    rule = course_rule(con,student["course_code"],student["entry_cohort"])
    if rule is None:
        return {"status": "Review required", "reasons": ["Approved course/cohort rule is missing"]}
    rule = dict(rule)
    reasons = []
    if student["earned_credits"] < rule["min_credits"]:
        reasons.append(f"Needs {rule['min_credits']:g} earned credits")
    op = rule["cgpa_operator"]
    if op not in (">", ">="):
        return {"status": "Review required", "reasons": ["CGPA rule operator must be > or >="]}
    if not ((student["cgpa"] > rule["min_cgpa"]) if op == ">" else
            (student["cgpa"] >= rule["min_cgpa"])):
        reasons.append(f"Needs CGPA {op} {rule['min_cgpa']:g}")
    prior = rule.get("prior_course_required")
    if prior and prior.strip() and prior.strip().upper() not in ("N/A", "NONE"):
        if (student.get("prior_internship_status") or "").strip().upper() not in (
                "PASSED", "COMPLETED", prior.strip().upper()):
            reasons.append(f"Prior course {prior} completion needs verification")
    return {"status": "Not eligible" if reasons else "Academically eligible",
            "reasons": reasons or ["Academic thresholds met; approvals and readiness remain separate"],
            "required_hours": rule["minimum_hours"], "required_weeks": rule["required_weeks"]}


ACTIVITIES = [
    ("FORM1", "Form 1 application", "Weeks 1-4"),
    ("WE101", "Work Experience 101", "Weeks 1-4"),
    ("CV", "CV / portfolio", "Weeks 1-4"),
    ("ORIENTATION", "Work Experience Orientation", "Weeks 5-8"),
    *[(f"SKILL{i}", f"Approved skilling module {i}", "Weeks 5-8") for i in range(1, 6)],
    ("BRIEFING", "Individual academic briefing", "Weeks 9-12"),
    ("WRA", "Work Readiness Assessment", "Weeks 9-12"),
]


def ensure_preparation(con, student_id, term):
    for code, name, week in ACTIVITIES:
        con.execute("INSERT OR IGNORE INTO preparation(student_id,term,activity_code,activity_name,planned_week) VALUES(?,?,?,?,?)",
                    (student_id, term, code, name, week))


def is_ready(con, student_id, term):
    return not preparation_gaps(con, student_id, term)


def preparation_gaps(con, student_id, term):
    records = con.execute("SELECT activity_code,status,result FROM preparation WHERE student_id=? AND term=?",
                          (student_id, term)).fetchall()
    by_code = {r["activity_code"]: r for r in records}
    missing = [name for code, name, _ in ACTIVITIES
               if code not in by_code or by_code[code]["status"] != "Complete"]
    for code, name, _ in ACTIVITIES:
        if code in by_code and by_code[code]["status"] == "Complete" and code != "FORM1":
            if code == "CV" or code.startswith("SKILL"):
                submission=con.execute("SELECT evidence_reference FROM preparation_submissions WHERE student_id=? AND term=? AND activity_code=?",(student_id,term,code)).fetchone()
                valid=bool(submission and trusted_record_valid(con,student_id,term,code,submission["evidence_reference"]))
            else:
                valid=official_activity_valid(con,student_id,term,code,"Pass" if code=="WRA" else None)
            if not valid: missing.append(name+" trusted-source validation")
    if "WRA" in by_code and by_code["WRA"]["status"] == "Complete" and by_code["WRA"]["result"] != "Pass":
        missing.append("Work Readiness Assessment pass")
    form = con.execute("SELECT status FROM form1 WHERE student_id=? AND term=?",
                       (student_id, term)).fetchone()
    if not form or form["status"] != "Submitted":
        missing.append("submitted Form 1")
    return missing


@app.get("/")
def index():
    demo = os.environ.get("AURAK_EXPLORER") == "yes" and DB_PATH.name == "demo.sqlite" and DB_PATH.parent.parent.name == "prototype_workspace"
    return FileResponse(BASE / "static" / ("index.html" if demo else "campus.html"))


@app.get("/workspace")
def workspace():
    return FileResponse(BASE / "static" / "campus.html")


@app.get("/api/system/version")
def system_version():
    return VERSION_INFO


@app.get("/api/system/snapshots")
def list_snapshots():
    if not SNAPSHOT_DIR.exists(): return {"snapshots":[]}
    return {"snapshots":[{"name":p.name,"size_bytes":p.stat().st_size}
                         for p in sorted(SNAPSHOT_DIR.glob("aurak-snapshot-*.zip"),reverse=True)]}


@app.post("/api/system/snapshots")
def save_snapshot():
    SNAPSHOT_DIR.mkdir(parents=True,exist_ok=True)
    stamp=datetime.now(ZoneInfo("Asia/Dubai")).strftime("%Y%m%d-%H%M%S-%f")
    name=f"aurak-snapshot-{stamp}.zip"
    temp=SNAPSHOT_DIR / f"{name}.sqlite"
    with sqlite3.connect(DB_PATH) as source, sqlite3.connect(temp) as target:
        source.backup(target)
    try:
        with zipfile.ZipFile(SNAPSHOT_DIR/name,"w",compression=zipfile.ZIP_DEFLATED) as z:
            z.write(temp,"internship-data.sqlite")
            evidence_dir=BASE/'data'/'documents'
            if evidence_dir.exists():
                for evidence_file in evidence_dir.iterdir():
                    if evidence_file.is_file():z.write(evidence_file,'documents/'+evidence_file.name)
            z.writestr("snapshot.json",json.dumps({"version":VERSION_INFO["version"],"created_at":now(),
                                                    "database_file":"internship-data.sqlite"},indent=2))
    finally:
        temp.unlink(missing_ok=True)
    with db() as con: audit(con,"system",name,"Snapshot saved")
    return {"name":name,"message":"A downloadable data snapshot has been saved"}


@app.get("/api/system/snapshots/{name}")
def download_snapshot(name: str, actor: str = Depends(require_manager)):
    if not re.fullmatch(r"aurak-snapshot-\d{8}-\d{6}-\d{6}\.zip",name):
        raise HTTPException(404,"Snapshot not found")
    file=SNAPSHOT_DIR/name
    if not file.is_file(): raise HTTPException(404,"Snapshot not found")
    return FileResponse(file,filename=name,media_type="application/zip")


@app.post("/api/system/snapshots/{name}/restore")
def restore_snapshot(name: str, actor: str = Depends(require_manager)):
    if not re.fullmatch(r"aurak-snapshot-\d{8}-\d{6}-\d{6}\.zip",name):
        raise HTTPException(404,"Snapshot not found")
    archive=SNAPSHOT_DIR/name
    if not archive.is_file(): raise HTTPException(404,"Snapshot not found")
    try:
        with zipfile.ZipFile(archive) as z:
            manifest=json.loads(z.read("snapshot.json"))
            if manifest.get("version") not in {VERSION_INFO["version"], "0.14.0", "0.15.0"}:
                raise HTTPException(409,"Snapshot belongs to another app version; review its migration before restoring")
            saved=z.read("internship-data.sqlite")
            evidence={}
            for n in z.namelist():
                if n.startswith('documents/'):
                    basename=n.removeprefix('documents/')
                    if not re.fullmatch(r'[a-f0-9]{40}\.(pdf|png|jpg|jpeg|docx|xlsx)',basename):raise HTTPException(400,'Invalid document path in snapshot')
                    evidence[basename]=z.read(n)
    except (KeyError,ValueError,zipfile.BadZipFile):
        raise HTTPException(400,"Snapshot archive is damaged")
    if not saved.startswith(b"SQLite format 3\x00"):
        raise HTTPException(400,"Snapshot database is invalid")
    with tempfile.TemporaryDirectory() as tempdir:
        source_path=Path(tempdir)/"restore.sqlite"
        source_path.write_bytes(saved)
        with sqlite3.connect(source_path) as source:
            if source.execute("PRAGMA integrity_check").fetchone()[0]!="ok":
                raise HTTPException(400,"Snapshot database failed its integrity check")
            required={"students","course_rules","opportunities","applications","preparation"}
            tables={r[0] for r in source.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if not required<=tables: raise HTTPException(400,"Snapshot is missing required data tables")
        safeguard=save_snapshot()["name"]
        with sqlite3.connect(source_path) as source,sqlite3.connect(DB_PATH) as destination:
            source.backup(destination)
    evidence_dir=BASE/'data'/'documents';evidence_dir.mkdir(exist_ok=True)
    for basename,content in evidence.items():(evidence_dir/basename).write_bytes(content)
    with db() as con: audit(con,"system",name,"Snapshot restored",f"Previous state saved as {safeguard}")
    return {"status":"Restored","message":f"Data restored. Previous state saved as {safeguard}"}


@app.get("/api/overview")
def overview():
    with db() as con:
        students = rows(con.execute("SELECT * FROM students ORDER BY student_id"))
        each = [{**s, "eligibility": eligibility(con, s)} for s in students]
        counts = {"students": len(each), "eligible": sum(s["eligibility"]["status"] == "Academically eligible" for s in each)}
        for key, sql in {
            "opportunities": "SELECT COUNT(*) FROM opportunities WHERE approval_status='Approved'",
            "applications": "SELECT COUNT(*) FROM applications",
            "selected": "SELECT COUNT(*) FROM applications WHERE status='Selected'",
            "pending_clearance": "SELECT COUNT(*) FROM placements WHERE final_clearance='Pending'",
            "active": "SELECT COUNT(*) FROM placements WHERE final_clearance='Cleared'",
            "open_actions": "SELECT COUNT(*) FROM monitoring WHERE action_status='Open'",
        }.items(): counts[key] = con.execute(sql).fetchone()[0]
        applications = rows(con.execute("SELECT a.*,o.role_title,o.approved_seats,o.close_date,o.term FROM applications a JOIN opportunities o USING(opportunity_id) ORDER BY a.opportunity_id,a.cgpa_at_cutoff DESC,a.submitted_at"))
        for a in applications:
            a["preparation_gaps"] = preparation_gaps(con, a["student_id"], a["term"])
            a["selection_ready"] = not a["preparation_gaps"]
        return {"counts": counts, "students": each,
                "opportunities": rows(con.execute("SELECT o.*,e.legal_name FROM opportunities o JOIN employers e USING(employer_id) ORDER BY close_date")),
                "applications": applications,
                "placements": rows(con.execute("SELECT p.*,o.role_title,o.term FROM placements p JOIN opportunities o USING(opportunity_id) ORDER BY p.placement_id DESC")),
                "audit": rows(con.execute("SELECT * FROM audit ORDER BY audit_id DESC LIMIT 20"))}


@app.get("/api/student/{student_id}")
def student_workspace(student_id: str):
    with db() as con:
        student = con.execute("SELECT * FROM students WHERE student_id=? ORDER BY term DESC LIMIT 1", (student_id,)).fetchone()
        if not student: raise HTTPException(404, "Student not found")
        s = dict(student)
        approved = rows(con.execute("SELECT o.*,e.legal_name FROM opportunities o JOIN employers e USING(employer_id) WHERE o.term=? AND o.course_code=? AND o.approval_status='Approved' AND e.site_approval_status='Approved' AND e.host_status='Accepting' ORDER BY o.close_date",
                                    (s["term"], s["course_code"])))
        return {"student": s, "eligibility": eligibility(con, s),
                "form1": dict(x) if (x:=con.execute("SELECT * FROM form1 WHERE student_id=? AND term=? AND course_code=?",(student_id,s["term"],s["course_code"])).fetchone()) else None,
                "preparation": rows(con.execute("SELECT p.*,e.evidence_reference,e.submitted_at AS evidence_submitted_at FROM preparation p LEFT JOIN preparation_submissions e ON e.student_id=p.student_id AND e.term=p.term AND e.activity_code=p.activity_code WHERE p.student_id=? AND p.term=? ORDER BY p.rowid", (student_id, s["term"]))),
                "validation_attempts": rows(con.execute("SELECT attempt_id,activity_code,attempted_at,outcome,checks FROM validation_attempts WHERE student_id=? AND term=? ORDER BY attempt_id DESC LIMIT 10",(student_id,s["term"]))),
                "opportunities": [o for o in approved if role_suitable(con,s,o)] if eligibility(con, s)["status"] == "Academically eligible" else [],
                "applications": rows(con.execute("SELECT a.*,o.role_title FROM applications a JOIN opportunities o USING(opportunity_id) WHERE a.student_id=? ORDER BY submitted_at DESC", (student_id,))),
                "placements": rows(con.execute("SELECT p.*,o.role_title FROM placements p JOIN opportunities o USING(opportunity_id) WHERE p.student_id=? ORDER BY placement_id DESC", (student_id,)))}


class Form1In(BaseModel):
    student_id: str
    objective_1: str = Field(min_length=5)
    objective_2: str = Field(min_length=5)
    objective_3: str = Field(min_length=5)
    preferred_roles: str = ""
    proposed_host: str = ""
    matching_requested: bool = True
    cv_reference: str = Field(min_length=3)


@app.post("/api/form1")
def submit_form1(payload: Form1In):
    with db() as con:
        s=con.execute("SELECT * FROM students WHERE student_id=? ORDER BY term DESC LIMIT 1",(payload.student_id,)).fetchone()
        if not s:raise HTTPException(404,"Student record not found")
        term=s["term"]
        try:
            season,year=term.split()
            year=int(year)
            deadline={"Fall":date(year,3,15),"Spring":date(year-1,9,15),"Summer":date(year,1,15)}[season]
        except (ValueError,KeyError):raise HTTPException(400,"Term must be Spring, Summer or Fall plus year")
        status="Submitted" if today()<=deadline else "Late - ARISE review"
        con.execute("INSERT INTO form1(student_id,term,course_code,objective_1,objective_2,objective_3,preferred_roles,proposed_host,matching_requested,cv_reference,submitted_at,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(student_id,term,course_code) DO UPDATE SET objective_1=excluded.objective_1,objective_2=excluded.objective_2,objective_3=excluded.objective_3,preferred_roles=excluded.preferred_roles,proposed_host=excluded.proposed_host,matching_requested=excluded.matching_requested,cv_reference=excluded.cv_reference,submitted_at=excluded.submitted_at,status=excluded.status",
                    (s["student_id"],term,s["course_code"],payload.objective_1,payload.objective_2,payload.objective_3,payload.preferred_roles,payload.proposed_host,int(payload.matching_requested),payload.cv_reference,now(),status))
        if status=="Submitted":
            con.execute("UPDATE preparation SET status='Complete',completion_date=?,result='Submitted' WHERE student_id=? AND term=? AND activity_code='FORM1'",(today().isoformat(),s["student_id"],term))
        audit(con,"form1",s["student_id"],status,f"Term {term}")
        return {"status":status,"deadline":deadline.isoformat(),"message":"Form 1 recorded" if status=="Submitted" else "Late Form 1 recorded for ARISE review"}


class ApplicationIn(BaseModel):
    student_id: str
    opportunity_id: str


@app.post("/api/applications")
def apply(payload: ApplicationIn):
    with db() as con:
        s = con.execute("SELECT s.* FROM students s JOIN opportunities o ON s.term=o.term AND s.course_code=o.course_code WHERE s.student_id=? AND o.opportunity_id=?", (payload.student_id,payload.opportunity_id)).fetchone()
        o = con.execute("SELECT * FROM opportunities WHERE opportunity_id=?", (payload.opportunity_id,)).fetchone()
        if not s or not o: raise HTTPException(404, "Student or opportunity not found")
        s, o = dict(s), dict(o)
        e = eligibility(con, s)
        if e["status"] != "Academically eligible": raise HTTPException(400, "; ".join(e["reasons"]))
        if not role_suitable(con,s,o):raise HTTPException(400,"Student does not meet the approved employer role requirements")
        form=con.execute("SELECT status FROM form1 WHERE student_id=? AND term=? AND course_code=?",(s["student_id"],s["term"],s["course_code"])).fetchone()
        if not form or form["status"]!="Submitted":raise HTTPException(400,"Submit Form 1 within the published application process first")
        if o["approval_status"] != "Approved" or o["course_code"] != s["course_code"] or o["term"] != s["term"]:
            raise HTTPException(400, "This role is not approved and suitable for the student's course and term")
        host=con.execute("SELECT site_approval_status,host_status FROM employers WHERE employer_id=?",(o["employer_id"],)).fetchone()
        if not host or host["site_approval_status"]!="Approved" or host["host_status"]!="Accepting":
            raise HTTPException(400,"Host is not currently approved and accepting students")
        if today().isoformat() > o["close_date"]: raise HTTPException(400, "Application window has closed")
        try:
            cur = con.execute("INSERT INTO applications(student_id,opportunity_id,submitted_at,cgpa_at_cutoff) VALUES(?,?,?,?)",
                              (s["student_id"],o["opportunity_id"],now(),s["cgpa"]))
        except sqlite3.IntegrityError: raise HTTPException(409, "Student has already applied")
        audit(con,"application",cur.lastrowid,"Submitted")
        return {"application_id":cur.lastrowid,"status":"Submitted","message":"Application received; a seat has not been allocated"}


class PreparationUpdate(BaseModel):
    status: str
    result: str | None = None
    verified_by: str = "ARISE demo"


class PreparationEvidence(BaseModel):
    evidence_reference: str = Field(min_length=3, max_length=500)


SOURCE_BY_ACTIVITY={"CV":"ARISE Document","WE101":"ARISE Attendance","ORIENTATION":"ARISE Attendance",
                    "BRIEFING":"School Briefing","WRA":"School Assessment",
                    **{f"SKILL{i}":"AURAK Learning" for i in range(1,6)}}
TRUSTED_SOURCES=set(SOURCE_BY_ACTIVITY.values())


def trusted_record_checks(con, student_id, term, code, reference, expected_outcome="Pass"):
    record=con.execute("SELECT * FROM trusted_preparation_records WHERE reference=?",(reference,)).fetchone()
    used=con.execute("SELECT student_id,term,activity_code FROM preparation_submissions WHERE evidence_reference=?",(reference,)).fetchall()
    checks=[
        ("Issued record",record is not None),
        ("Approved source",bool(record and record["source"]==SOURCE_BY_ACTIVITY.get(code))),
        ("Student identity",bool(record and record["student_id"]==student_id)),
        ("Internship term",bool(record and record["term"]==term)),
        ("Assigned activity",bool(record and record["activity_code"]==code)),
        ("Completion outcome",bool(record and record["outcome"]==expected_outcome)),
        ("Current and not revoked",bool(record and not record["revoked"] and record["issued_at"]<=today().isoformat() and (not record["expires_at"] or record["expires_at"]>=today().isoformat()))),
        ("Not used for another item",all(u["student_id"]==student_id and u["term"]==term and u["activity_code"]==code for u in used)),
    ]
    return [{"label":label,"passed":passed} for label,passed in checks]


def trusted_record_valid(con, student_id, term, code, reference, expected_outcome="Pass"):
    return all(c["passed"] for c in trusted_record_checks(con,student_id,term,code,reference,expected_outcome))


def official_activity_valid(con, student_id, term, code, outcome=None):
    records=con.execute("SELECT reference FROM trusted_preparation_records WHERE student_id=? AND term=? AND activity_code=? AND outcome=?",
                        (student_id,term,code,outcome or "Pass")).fetchall()
    return any(trusted_record_valid(con,student_id,term,code,r["reference"],outcome or "Pass") for r in records)


class TrustedRecordIn(BaseModel):
    reference: str = Field(min_length=5, max_length=100)
    student_id: str
    activity_code: str
    source: str
    outcome: str = "Pass"
    expires_at: date | None = None
    recorded_by: str = "ARISE demo"


@app.post("/api/validation/trusted-records")
def register_trusted_record(payload: TrustedRecordIn, actor: str = Depends(require_manager)):
    if payload.source not in TRUSTED_SOURCES or payload.outcome not in ("Pass","Fail"):
        raise HTTPException(400,"Choose an approved source and Pass or Fail outcome")
    if payload.activity_code not in SOURCE_BY_ACTIVITY or payload.source!=SOURCE_BY_ACTIVITY[payload.activity_code]:
        raise HTTPException(400,"Choose the approved source for this preparation activity")
    with db() as con:
        p=con.execute("SELECT term FROM preparation WHERE student_id=? AND activity_code=? ORDER BY term DESC LIMIT 1",(payload.student_id,payload.activity_code)).fetchone()
        if not p: raise HTTPException(404,"Student preparation item not found")
        try:
            con.execute("INSERT INTO trusted_preparation_records(reference,student_id,term,activity_code,source,outcome,issued_at,expires_at,recorded_by) VALUES(?,?,?,?,?,?,?,?,?)",
                        (payload.reference.strip(),payload.student_id,p["term"],payload.activity_code,payload.source,payload.outcome,today().isoformat(),payload.expires_at.isoformat() if payload.expires_at else None,payload.recorded_by))
        except sqlite3.IntegrityError: raise HTTPException(409,"Reference already exists; duplicate records cannot be issued")
        audit(con,"validation",payload.reference,"Trusted source record registered",payload.recorded_by)
        return {"status":"Registered","message":"Trusted source record registered for this student and activity"}


@app.get("/api/validation/overview")
def validation_overview():
    with db() as con:
        return {"records":rows(con.execute("SELECT reference,student_id,term,activity_code,source,outcome,issued_at,expires_at,revoked FROM trusted_preparation_records ORDER BY issued_at DESC,reference LIMIT 100")),
                "attempts":rows(con.execute("SELECT * FROM validation_attempts ORDER BY attempt_id DESC LIMIT 50"))}


@app.post("/api/preparation/{student_id}/{activity_code}/submit")
def submit_preparation_evidence(student_id: str, activity_code: str, payload: PreparationEvidence):
    if activity_code not in SOURCE_BY_ACTIVITY:
        raise HTTPException(400,"Submit Form 1 through its application form")
    reference=payload.evidence_reference.strip()
    if len(reference)<3:raise HTTPException(400,"Enter evidence or an uploaded document reference")
    with db() as con:
        p=con.execute("SELECT term,status FROM preparation WHERE student_id=? AND activity_code=? ORDER BY term DESC LIMIT 1",(student_id,activity_code)).fetchone()
        if not p:raise HTTPException(404,"Preparation item not found")
        if p["status"]=="Complete":raise HTTPException(409,"Already reviewed; ask ARISE Manager to return it for correction")
        checks=trusted_record_checks(con,student_id,p["term"],activity_code,reference)
        con.execute("INSERT INTO validation_attempts(student_id,term,activity_code,reference,attempted_at,outcome,checks) VALUES(?,?,?,?,?,?,?)",(student_id,p["term"],activity_code,reference,now(),"Pending ARISE Manager",json.dumps(checks)))
        con.execute("INSERT INTO preparation_submissions(student_id,term,activity_code,evidence_reference,submitted_at) VALUES(?,?,?,?,?) ON CONFLICT(student_id,term,activity_code) DO UPDATE SET evidence_reference=excluded.evidence_reference,submitted_at=excluded.submitted_at",(student_id,p["term"],activity_code,reference,now()))
        con.execute("UPDATE preparation SET status='Submitted for review',result=NULL,verified_by=NULL,completion_date=NULL WHERE student_id=? AND term=? AND activity_code=?",(student_id,p["term"],activity_code))
        audit(con,"preparation",f"{student_id}/{activity_code}","Pending ARISE Manager",reference)
        return {"status":"Submitted for review","checks":checks,"message":"Evidence sent to ARISE Manager for validation. System flags do not approve or reject it."}


@app.post("/api/preparation/{student_id}/{activity_code}")
def update_preparation(student_id: str, activity_code: str, payload: PreparationUpdate, actor: str = Depends(require_manager)):
    if payload.status=="Complete" and activity_code!="FORM1":
        raise HTTPException(400,"Use ARISE Manager review with evidence checks and a decision reason")
    if payload.status not in ("Not started", "Scheduled", "Complete", "Make-up required"):
        raise HTTPException(400,"Invalid status")
    if activity_code == "WRA" and payload.status == "Complete" and payload.result not in ("Pass", "Fail"):
        raise HTTPException(400,"Work Readiness Assessment requires Pass or Fail")
    with db() as con:
        s=con.execute("SELECT term FROM students WHERE student_id=? ORDER BY term DESC LIMIT 1",(student_id,)).fetchone()
        if not s: raise HTTPException(404,"Student not found")
        if activity_code == "FORM1" and payload.status == "Complete":
            form=con.execute("SELECT status FROM form1 WHERE student_id=? AND term=?",(student_id,s["term"])).fetchone()
            if not form or form["status"]!="Submitted":
                raise HTTPException(400,"Submit Form 1 before verifying this preparation item")
        if payload.status=="Complete" and (activity_code=="CV" or activity_code.startswith("SKILL")):
            evidence=con.execute("SELECT evidence_reference FROM preparation_submissions WHERE student_id=? AND term=? AND activity_code=?",(student_id,s["term"],activity_code)).fetchone()
            if not evidence or not trusted_record_valid(con,student_id,s["term"],activity_code,evidence["evidence_reference"]):
                raise HTTPException(400,"A current validated trusted-source record is required before verification")
        elif payload.status=="Complete" and activity_code!="FORM1":
            if not official_activity_valid(con,student_id,s["term"],activity_code,
                                           payload.result if activity_code=="WRA" else None):
                raise HTTPException(400,"A matching official attendance, briefing or assessment record is required")
        cur=con.execute("UPDATE preparation SET status=?,result=?,completion_date=?,verified_by=? WHERE student_id=? AND term=? AND activity_code=?",
                        (payload.status,payload.result,today().isoformat() if payload.status=="Complete" else None,payload.verified_by,student_id,s["term"],activity_code))
        if not cur.rowcount: raise HTTPException(404,"Activity not found")
        audit(con,"preparation",f"{student_id}/{activity_code}",payload.status,payload.result or "")
        return {"status":payload.status}


class SelectionIn(BaseModel):
    decision_by: str = "ARISE demo"


@app.post("/api/applications/{application_id}/select")
def select(application_id: int, payload: SelectionIn, actor: str = Depends(require_manager)):
    with db() as con:
        con.execute("BEGIN IMMEDIATE")
        a=con.execute("SELECT a.*,o.approved_seats,o.close_date,o.term FROM applications a JOIN opportunities o USING(opportunity_id) WHERE application_id=?",(application_id,)).fetchone()
        if not a: raise HTTPException(404,"Application not found")
        a=dict(a)
        if a["status"] != "Submitted": raise HTTPException(400,"Only submitted applications can be selected")
        if today().isoformat() <= a["close_date"]: raise HTTPException(400,"Selection is available after the published cut-off")
        current=con.execute("SELECT s.* FROM students s JOIN opportunities o ON o.course_code=s.course_code AND o.term=s.term WHERE s.student_id=? AND o.opportunity_id=?",(a['student_id'],a['opportunity_id'])).fetchone()
        role=con.execute("SELECT * FROM opportunities WHERE opportunity_id=?",(a['opportunity_id'],)).fetchone()
        if not current or eligibility(con,dict(current))['status']!='Academically eligible' or not role_suitable(con,dict(current),dict(role)):
            raise HTTPException(400,'Current academic or employer role eligibility is not met')
        missing=preparation_gaps(con,a["student_id"],a["term"])
        if missing: raise HTTPException(400,"Cannot select: complete mandatory preparation first: "+", ".join(missing))
        campus=con.execute("SELECT id FROM campus_case WHERE (sid,term,course)=(?,?,?)",(a['student_id'],a['term'],role['course_code'])).fetchone()
        if campus and con.execute("SELECT COUNT(*) FROM campus_doc WHERE cid=? AND pid=0 AND state='Approved'",(campus[0],)).fetchone()[0]<len(ACTIVITIES):
            raise HTTPException(409,"Complete the signed preparation roadmap before selection.")
        selected=con.execute("SELECT COUNT(*) FROM applications WHERE opportunity_id=? AND status='Selected'",(a["opportunity_id"],)).fetchone()[0]
        if selected>=a["approved_seats"]: raise HTTPException(409,"Approved seats are already allocated")
        higher=con.execute("SELECT COUNT(*) FROM applications WHERE opportunity_id=? AND status='Submitted' AND cgpa_at_cutoff>?",(a["opportunity_id"],a["cgpa_at_cutoff"])).fetchone()[0]
        if higher: raise HTTPException(409,"A higher-CGPA eligible applicant remains undecided; record any approved exception separately")
        con.execute("UPDATE applications SET status='Selected',decision_at=?,decision_by=? WHERE application_id=?",(now(),payload.decision_by,application_id))
        p=con.execute("INSERT INTO placements(application_id,student_id,opportunity_id) VALUES(?,?,?)",(application_id,a["student_id"],a["opportunity_id"]))
        student_row=dict(con.execute("SELECT * FROM students WHERE student_id=? AND term=? AND course_code=(SELECT course_code FROM opportunities WHERE opportunity_id=?)",(a["student_id"],a["term"],a["opportunity_id"])).fetchone())
        con.execute("INSERT INTO placement_requirements VALUES(?,?)",(p.lastrowid,json.dumps(course_rule(con,student_row["course_code"],student_row["entry_cohort"]))))
        audit(con,"application",application_id,"Selected",f"Placement {p.lastrowid}; manager {actor}")
        return {"placement_id":p.lastrowid,"status":"Pending clearance"}


@app.post("/api/applications/{application_id}/waitlist")
def waitlist(application_id: int, actor: str = Depends(require_manager)):
    with db() as con:
        cur=con.execute("UPDATE applications SET status='Waiting list',decision_at=? WHERE application_id=? AND status='Submitted'",(now(),application_id))
        if not cur.rowcount: raise HTTPException(400,"Submitted application not found")
        audit(con,"application",application_id,"Waiting list")
        return {"status":"Waiting list"}


GATES=("host_acceptance","academic_approval","initial_site_visit","safety_cleared","training_plan_form3","tripartite_form2")


class GateIn(BaseModel):
    completed: bool
    actor: str = "ARISE demo"


@app.post("/api/placements/{placement_id}/gate/{gate}")
def set_gate(placement_id: int, gate: str, payload: GateIn, actor: str = Depends(require_manager)):
    if gate not in GATES: raise HTTPException(400,"Unknown clearance item")
    with db() as con:
        p=con.execute("SELECT p.*,o.term FROM placements p JOIN opportunities o USING(opportunity_id) WHERE placement_id=?",(placement_id,)).fetchone()
        if not p: raise HTTPException(404,"Placement not found")
        con.execute(f"UPDATE placements SET {gate}=? WHERE placement_id=?",(int(payload.completed),placement_id))
        audit(con,"placement",placement_id,f"{gate}={'Complete' if payload.completed else 'Pending'}",payload.actor)
        return {"gate":gate,"completed":payload.completed}


@app.post("/api/placements/{placement_id}/clear")
def clear_placement(placement_id: int, actor: str = Depends(require_manager)):
    with db() as con:
        p=con.execute("SELECT p.*,o.term FROM placements p JOIN opportunities o USING(opportunity_id) WHERE placement_id=?",(placement_id,)).fetchone()
        if not p: raise HTTPException(404,"Placement not found")
        case=con.execute("SELECT k.id FROM campus_case k JOIN opportunities o ON k.term=o.term AND k.course=o.course_code WHERE k.sid=? AND o.opportunity_id=?",(p["student_id"],p["opportunity_id"])).fetchone()
        if case and con.execute("SELECT COUNT(*) FROM campus_doc WHERE cid=? AND pid=? AND code IN ('F2','F3') AND state='Approved'",(case[0],placement_id)).fetchone()[0]!=2:
            raise HTTPException(409,"Signed Forms 2 and 3 are required for clearance.")
        missing=[g for g in GATES if not p[g]]
        if not is_ready(con,p["student_id"],p["term"]): missing.append("completed preparation and passed Work Readiness Assessment")
        if missing: raise HTTPException(400,"Cannot clear: "+", ".join(missing))
        con.execute("UPDATE placements SET readiness_passed=1, final_clearance='Cleared',registration_status='Ready for EUMS release',cleared_at=? WHERE placement_id=?",(now(),placement_id))
        audit(con,"placement",placement_id,"Cleared","Course registration may be released in EUMS")
        return {"status":"Cleared","registration_status":"Ready for EUMS release"}


class AttendanceIn(BaseModel):
    work_date: date
    check_in: str
    check_out: str
    break_minutes: int = Field(ge=0)
    tasks: str = Field(min_length=3)


@app.post("/api/placements/{placement_id}/attendance")
def add_attendance(placement_id: int, payload: AttendanceIn):
    try:
        start=datetime.strptime(payload.check_in,"%H:%M")
        end=datetime.strptime(payload.check_out,"%H:%M")
    except ValueError: raise HTTPException(400,"Times must be HH:MM")
    hours=round(((end-start).total_seconds()/60-payload.break_minutes)/60,2)
    if hours<=0 or hours>16: raise HTTPException(400,"Check time and break")
    with db() as con:
        p=con.execute("SELECT final_clearance FROM placements WHERE placement_id=?",(placement_id,)).fetchone()
        if not p or p["final_clearance"]!="Cleared": raise HTTPException(400,"Placement must be cleared")
        try:
            con.execute("INSERT INTO attendance(placement_id,work_date,check_in,check_out,break_minutes,claimed_hours,tasks) VALUES(?,?,?,?,?,?,?)",
                        (placement_id,payload.work_date.isoformat(),payload.check_in,payload.check_out,payload.break_minutes,hours,payload.tasks))
        except sqlite3.IntegrityError: raise HTTPException(409,"Attendance already recorded for this date")
        audit(con,"attendance",placement_id,"Submitted",f"{payload.work_date}: {hours} hours")
        return {"claimed_hours":hours,"verified_hours":0}


class VerifyIn(BaseModel):
    verified_by: str


@app.post("/api/attendance/{attendance_id}/verify")
def verify_attendance(attendance_id: int, payload: VerifyIn, actor: str = Depends(require_manager)):
    with db() as con:
        cur=con.execute("UPDATE attendance SET verified_hours=claimed_hours,verified_by=? WHERE attendance_id=? AND verified_hours IS NULL",(payload.verified_by,attendance_id))
        if not cur.rowcount: raise HTTPException(400,"Record not found or already verified")
        audit(con,"attendance",attendance_id,"Verified",payload.verified_by)
        return {"status":"Verified"}


@app.get("/api/placements/{placement_id}/progress")
def placement_progress(placement_id: int):
    with db() as con:
        p=con.execute("SELECT p.*,o.term,s.course_code,r.minimum_hours,r.required_weeks FROM placements p JOIN opportunities o USING(opportunity_id) JOIN students s ON s.student_id=p.student_id AND s.term=o.term AND s.course_code=o.course_code LEFT JOIN course_rules r ON r.course_code=s.course_code AND r.entry_cohort=s.entry_cohort WHERE p.placement_id=?",(placement_id,)).fetchone()
        if not p: raise HTTPException(404,"Placement not found")
        p=dict(p)
        snap=con.execute("SELECT rule_json FROM placement_requirements WHERE placement_id=?",(placement_id,)).fetchone()
        if snap:
            rr=json.loads(snap["rule_json"]);p.update(minimum_hours=rr["minimum_hours"],required_weeks=rr["required_weeks"])
        return {"placement":dict(p),"attendance":rows(con.execute("SELECT * FROM attendance WHERE placement_id=? ORDER BY work_date",(placement_id,))),
                "verified_hours":con.execute("SELECT COALESCE(SUM(verified_hours),0) FROM attendance WHERE placement_id=?",(placement_id,)).fetchone()[0],
                "monitoring":rows(con.execute("SELECT * FROM monitoring WHERE placement_id=? ORDER BY event_date",(placement_id,))),
                "assessment":dict(x) if (x:=con.execute("SELECT * FROM assessment WHERE placement_id=?",(placement_id,)).fetchone()) else None}


class MonitoringIn(BaseModel):
    event_type: str
    event_date: date
    summary: str = Field(min_length=3)
    action_owner: str | None = None
    action_due: date | None = None


@app.post("/api/placements/{placement_id}/monitoring")
def add_monitoring(placement_id: int, payload: MonitoringIn):
    with db() as con:
        if not con.execute("SELECT 1 FROM placements WHERE placement_id=?",(placement_id,)).fetchone():raise HTTPException(404,"Placement not found")
        cur=con.execute("INSERT INTO monitoring(placement_id,event_type,event_date,summary,action_owner,action_due) VALUES(?,?,?,?,?,?)",
                        (placement_id,payload.event_type,payload.event_date.isoformat(),payload.summary,payload.action_owner,payload.action_due.isoformat() if payload.action_due else None))
        audit(con,"monitoring",cur.lastrowid,"Recorded",payload.event_type)
        return {"monitoring_id":cur.lastrowid}


class AssessmentIn(BaseModel):
    weekly_reports: float = Field(ge=0,le=100)
    site_visit: float = Field(ge=0,le=100)
    host_evaluation: float = Field(ge=0,le=100)
    final_report: float = Field(ge=0,le=100)
    presentation: float = Field(ge=0,le=100)
    verified_weeks: float = Field(ge=0)
    host_satisfactory: bool


@app.post("/api/placements/{placement_id}/assessment")
def assess(placement_id: int, payload: AssessmentIn, actor: str = Depends(require_manager)):
    with db() as con:
        p=con.execute("SELECT s.entry_cohort,s.course_code,o.term FROM placements p JOIN opportunities o USING(opportunity_id) JOIN students s ON s.student_id=p.student_id AND s.term=o.term AND s.course_code=o.course_code WHERE p.placement_id=?",(placement_id,)).fetchone()
        if not p: raise HTTPException(404,"Placement not found")
        snapshot=con.execute("SELECT rule_json FROM placement_requirements WHERE placement_id=?",(placement_id,)).fetchone()
        rule=json.loads(snapshot["rule_json"]) if snapshot else course_rule(con,p["course_code"],p["entry_cohort"])
        if not rule:raise HTTPException(400,"Course rule missing")
        verified=con.execute("SELECT COALESCE(SUM(verified_hours),0) FROM attendance WHERE placement_id=?",(placement_id,)).fetchone()[0]
        score=round(payload.weekly_reports*.30+payload.site_visit*.15+payload.host_evaluation*.20+payload.final_report*.20+payload.presentation*.15,1)
        met=(verified>=rule["minimum_hours"] and payload.verified_weeks>=(rule["required_weeks"] or 0) and payload.host_satisfactory)
        grade=next((g for bound,g in [(90,'A'),(85,'B+'),(80,'B'),(75,'C+'),(70,'C'),(65,'D+'),(60,'D')] if score>=bound),'F') if met else None
        status="Ready for academic review" if met else "Mandatory requirement outstanding"
        con.execute("INSERT INTO assessment(placement_id,weekly_reports,site_visit,host_evaluation,final_report,presentation,verified_weeks,host_satisfactory,final_percentage,final_grade,grade_status) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(placement_id) DO UPDATE SET weekly_reports=excluded.weekly_reports,site_visit=excluded.site_visit,host_evaluation=excluded.host_evaluation,final_report=excluded.final_report,presentation=excluded.presentation,verified_weeks=excluded.verified_weeks,host_satisfactory=excluded.host_satisfactory,final_percentage=excluded.final_percentage,final_grade=excluded.final_grade,grade_status=excluded.grade_status",
                    (placement_id,payload.weekly_reports,payload.site_visit,payload.host_evaluation,payload.final_report,payload.presentation,payload.verified_weeks,int(payload.host_satisfactory),score,grade,status))
        audit(con,"assessment",placement_id,status,f"{score}%; {verified} verified hours")
        return {"score":score,"provisional_grade":grade,"status":status,"verified_hours":verified}


@app.post("/api/import")
async def import_excel(file: UploadFile = File(...), actor: str = Depends(require_manager)):
    if not (file.filename or "").lower().endswith(".xlsx"):raise HTTPException(400,"Upload .xlsx")
    data=await file.read()
    if len(data)>10_000_000:raise HTTPException(400,"Workbook exceeds 10 MB")
    try:book=load_workbook(io.BytesIO(data),read_only=True,data_only=True)
    except Exception:raise HTTPException(400,"Could not read workbook")
    required={"Students","Course Rules","Employers","Opportunities"}
    missing=required-set(book.sheetnames)
    if missing:raise HTTPException(400,"Missing sheets: "+", ".join(sorted(missing)))
    def records(name):
        it=book[name].iter_rows(min_row=4,values_only=True)
        head=[str(v).replace('*','').strip() if v else '' for v in next(it)]
        return [dict(zip(head,row)) for row in it if row[0] is not None and str(row[0]).strip()]
    def val(r,key,required=True,default=None):
        v=r.get(key)
        if v is None or v=='':
            if required:raise ValueError(f"{key} missing")
            return default
        if isinstance(v,(date,datetime)):return v.date().isoformat() if isinstance(v,datetime) else v.isoformat()
        return str(v).strip() if isinstance(v,str) else v
    try:
        with db() as con:
            counts={}
            for name in ["Course Rules","Students","Employers","Opportunities"]:
                records_ = records(name);counts[name]=len(records_)
                for r in records_:
                    if name=="Course Rules":
                        op=val(r,"CGPA_Operator")
                        if op not in (">",">="):raise ValueError("CGPA_Operator must be > or >=")
                        con.execute("INSERT INTO course_rules(course_code,entry_cohort,school,program,credit_hours,min_credits,cgpa_operator,min_cgpa,prior_course_required,required_weeks,minimum_hours,maximum_hours,effective_from,approved_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(course_code,entry_cohort) DO UPDATE SET school=excluded.school,program=excluded.program,credit_hours=excluded.credit_hours,min_credits=excluded.min_credits,cgpa_operator=excluded.cgpa_operator,min_cgpa=excluded.min_cgpa,prior_course_required=excluded.prior_course_required,required_weeks=excluded.required_weeks,minimum_hours=excluded.minimum_hours,maximum_hours=excluded.maximum_hours,effective_from=excluded.effective_from,approved_by=excluded.approved_by",
                            (val(r,"Course_Code"),val(r,"Entry_Cohort"),val(r,"School"),val(r,"Program"),val(r,"Credit_Hours"),val(r,"Minimum_Credits"),op,val(r,"Minimum_CGPA"),val(r,"Prior_Course_Required",False),val(r,"Required_Weeks"),val(r,"Minimum_Hours"),val(r,"Maximum_Hours",False),val(r,"Effective_From"),val(r,"Approved_By")))
                    elif name=="Students":
                        con.execute("INSERT INTO students(student_id,term,entry_cohort,school,program,course_code,earned_credits,cgpa,prior_internship_status,academic_standing,advisor_id,student_email,data_as_of) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(student_id,term,course_code) DO UPDATE SET entry_cohort=excluded.entry_cohort,school=excluded.school,program=excluded.program,earned_credits=excluded.earned_credits,cgpa=excluded.cgpa,prior_internship_status=excluded.prior_internship_status,academic_standing=excluded.academic_standing,advisor_id=excluded.advisor_id,student_email=excluded.student_email,data_as_of=excluded.data_as_of",
                            (val(r,"Student_ID"),val(r,"Term"),val(r,"Entry_Cohort"),val(r,"School"),val(r,"Program"),val(r,"Course_Code"),val(r,"Earned_Credits"),val(r,"CGPA"),val(r,"Prior_Internship_Status",False),val(r,"Academic_Standing",False),val(r,"Advisor_ID",False),val(r,"Student_Email"),val(r,"Data_As_Of")))
                        ensure_preparation(con,val(r,"Student_ID"),val(r,"Term"))
                    elif name=="Employers":
                        con.execute("INSERT INTO employers(employer_id,legal_name,site_address,emirate_country,contact_name,contact_email,host_status,site_approval_status) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(employer_id) DO UPDATE SET legal_name=excluded.legal_name,site_address=excluded.site_address,emirate_country=excluded.emirate_country,contact_name=excluded.contact_name,contact_email=excluded.contact_email,host_status=excluded.host_status,site_approval_status=excluded.site_approval_status",
                            (val(r,"Employer_ID"),val(r,"Legal_Name"),val(r,"Site_Address",False),val(r,"Emirate_Country",False),val(r,"Primary_Contact_Name",False),val(r,"Primary_Contact_Email",False),val(r,"Host_Status",False),val(r,"Site_Approval_Status",False)))
                    else:
                        con.execute("INSERT INTO opportunities(opportunity_id,employer_id,term,role_title,school_program_fit,course_code,work_location,start_date,end_date,approved_seats,close_date,approval_status,duties_reference) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(opportunity_id) DO UPDATE SET employer_id=excluded.employer_id,term=excluded.term,role_title=excluded.role_title,school_program_fit=excluded.school_program_fit,course_code=excluded.course_code,work_location=excluded.work_location,start_date=excluded.start_date,end_date=excluded.end_date,approved_seats=excluded.approved_seats,close_date=excluded.close_date,approval_status=excluded.approval_status,duties_reference=excluded.duties_reference",
                            (val(r,"Opportunity_ID"),val(r,"Employer_ID"),val(r,"Term"),val(r,"Role_Title"),val(r,"School_Program_Fit",False),val(r,"Course_Code"),val(r,"Work_Location",False),val(r,"Start_Date",False),val(r,"End_Date",False),val(r,"Approved_Seats"),val(r,"Application_Close_Date"),val(r,"Approval_Status"),val(r,"Duties_And_Outcomes_Reference",False)))
            audit(con,"import",file.filename,"Excel imported",str(counts))
    except (ValueError,sqlite3.IntegrityError) as e:raise HTTPException(400,str(e))
    return {"imported":counts,"message":"Source records imported; approvals and applications remain distinct"}


@app.post("/api/demo")
def load_demo():
    """Synthetic records only, isolated to a blank prototype database."""
    with db() as con:
        if con.execute("SELECT COUNT(*) FROM students").fetchone()[0]:
            raise HTTPException(409,"Database already contains students. Use a fresh DB for demo data")
        con.execute("INSERT INTO course_rules(course_code,entry_cohort,school,program,credit_hours,min_credits,cgpa_operator,min_cgpa,required_weeks,minimum_hours,maximum_hours,approved_by) VALUES('CSCI 390','Fall 2023','Engineering & Computing','Computer Science',3,60,'>=',2,8,240,320,'Synthetic demo')")
        for sid,cgpa,credits in [('DEMO001',3.74,96),('DEMO002',3.52,91),('DEMO003',3.41,82),('DEMO004',1.92,95)]:
            con.execute("INSERT INTO students(student_id,term,entry_cohort,school,program,course_code,earned_credits,cgpa,student_email,data_as_of) VALUES(?,?,?,?,?,?,?,?,?,?)",
                        (sid,'Summer 2027','Fall 2023','Engineering & Computing','Computer Science','CSCI 390',credits,cgpa,f'{sid.lower()}@example.invalid',today().isoformat()))
            ensure_preparation(con,sid,'Summer 2027')
        con.execute("INSERT INTO employers(employer_id,legal_name,site_address,emirate_country,host_status,site_approval_status) VALUES('DEMO-HOST','Demo Digital Studio','Ras Al Khaimah','UAE','Accepting','Approved')")
        con.execute("INSERT INTO opportunities(opportunity_id,employer_id,term,role_title,course_code,approved_seats,close_date,approval_status,work_location) VALUES('DEMO-ROLE','DEMO-HOST','Summer 2027','Software Development Intern','CSCI 390',2,?, 'Approved','Ras Al Khaimah')",(today().isoformat(),))
        from datetime import timedelta
        con.execute("UPDATE opportunities SET start_date=?,end_date=? WHERE opportunity_id='DEMO-ROLE'",((today()-timedelta(days=14)).isoformat(),(today()+timedelta(days=41)).isoformat()))
        audit(con,"demo","synthetic","Loaded","Four students and one two-seat role")
        return {"message":"Synthetic demo data loaded", "student_ids":["DEMO001","DEMO002","DEMO003","DEMO004"]}


@app.post("/api/demo/close")
def close_demo_window():
    with db() as con:
        if not con.execute("SELECT 1 FROM opportunities WHERE opportunity_id='DEMO-ROLE'").fetchone():
            raise HTTPException(404,"Synthetic demo opportunity not loaded")
        from datetime import timedelta
        con.execute("UPDATE opportunities SET close_date=? WHERE opportunity_id='DEMO-ROLE'",((today()-timedelta(days=1)).isoformat(),))
        audit(con,"demo","DEMO-ROLE","Advanced synthetic application window")
        return {"message":"Demo application window closed; ARISE selection can begin"}


from workflows import install
install(app,db,rows,audit,now,today,BASE,eligibility,ensure_preparation,SOURCE_BY_ACTIVITY)
with db() as _con:
    for _p in _con.execute("SELECT p.placement_id,s.course_code,s.entry_cohort FROM placements p JOIN opportunities o USING(opportunity_id) JOIN students s ON s.student_id=p.student_id AND s.term=o.term AND s.course_code=o.course_code"):
        _rule=course_rule(_con,_p['course_code'],_p['entry_cohort'])
        if _rule:_con.execute("INSERT OR IGNORE INTO placement_requirements VALUES(?,?)",(_p['placement_id'],json.dumps(_rule)))

import sys
from campus import install as install_campus
install_campus(sys.modules[__name__])
