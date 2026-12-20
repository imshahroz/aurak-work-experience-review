"""Cycle configuration, announcements, partner enquiries and reporting.

Everything here writes to its own tables and never changes a workflow rule. The cycle table is the
single place the published dates live: campus.py reads it when it works out a deadline, so a date a
student sees on the dashboard, the journey or a record always comes from what ARISE configured, and
never from a figure written into the code.
"""
from __future__ import annotations
import csv, io, json
from datetime import date
from fastapi import Request
from fastapi.responses import Response

CYCLE_FIELDS = ['apply_open', 'apply_close', 'prep_start', 'reg_open', 'reg_close',
                'place_start', 'place_end']
CYCLE_LABELS = {
 'apply_open': 'Applications open',
 'apply_close': 'Applications close',
 'prep_start': 'Preparation starts',
 'reg_open': 'Registration opens',
 'reg_close': 'Registration closes',
 'place_start': 'Placement starts',
 'place_end': 'Placement ends',
}
# Which configured date a preparation activity is measured against when no deadline of its own is set.
ANCHOR = {'FORM1': 'apply_close'}

DDL = """
CREATE TABLE IF NOT EXISTS campus_cycle(
 term TEXT,course TEXT,apply_open TEXT,apply_close TEXT,prep_start TEXT,
 reg_open TEXT,reg_close TEXT,place_start TEXT,place_end TEXT,
 updated_at TEXT,updated_by TEXT,PRIMARY KEY(term,course));
CREATE TABLE IF NOT EXISTS campus_announcement(
 id INTEGER PRIMARY KEY,title TEXT,body TEXT,starts TEXT,ends TEXT,
 published INTEGER NOT NULL DEFAULT 0,created_by TEXT,created_at TEXT,updated_at TEXT);
CREATE TABLE IF NOT EXISTS partner_enquiry(
 id INTEGER PRIMARY KEY,organisation TEXT,contact TEXT,email TEXT,phone TEXT,
 sector TEXT,roles TEXT,notes TEXT,routed_to TEXT,created_at TEXT);
CREATE TABLE IF NOT EXISTS student_directory(
 student_id TEXT PRIMARY KEY,full_name TEXT,source TEXT);
CREATE TABLE IF NOT EXISTS workshop_session(
 id INTEGER PRIMARY KEY,term TEXT,course TEXT,code TEXT,held_on TEXT,
 venue TEXT,format TEXT,staff TEXT,created_at TEXT,created_by TEXT);
CREATE TABLE IF NOT EXISTS workshop_attendance(
 session_id INTEGER,student_id TEXT,marked_at TEXT,marked_by TEXT,
 PRIMARY KEY(session_id,student_id));
"""

# The activities whose attendance ARISE records on a register. A student's declaration is checked
# against it, so attendance stops being self-certified the moment a register exists for the cycle.
REGISTERED = {'WE101': 'Work Experience 101', 'ORIENTATION': 'Work Experience Orientation'}


def register_check(c, term, course, code, sid, declared):
 """Is this student on the register for the day they say they attended?

 Returns (ok, message). With no session published for the cycle the register is not in use yet, so
 the student's own declaration stands and the record says so rather than inventing a pass.
 """
 if code not in REGISTERED:
  return True, ''
 try:
  c.execute('SELECT 1 FROM workshop_session LIMIT 1')
 except Exception:
  return True, ''
 sessions = c.execute('SELECT * FROM workshop_session WHERE term=? AND course=? AND code=?',
                      (term, course, code)).fetchall()
 if not sessions:
  return True, ''
 marked = {r['session_id'] for r in c.execute(
  'SELECT session_id FROM workshop_attendance WHERE student_id=?', (sid,))}
 present = [s for s in sessions if s['id'] in marked]
 if not present:
  days = ', '.join(sorted({s['held_on'] for s in sessions if s['held_on']}))
  return False, ('ARISE has not recorded you as attending ' + REGISTERED[code] + '. Sessions on the '
                 'register: ' + (days or 'none dated') + '. Ask ARISE to check the register, or '
                 'submit an approved make-up instead.')
 if declared and declared not in {s['held_on'] for s in present}:
  return False, ('The date you entered does not match the session you attended. The register has '
                 'you at ' + ', '.join(sorted({s['held_on'] for s in present if s['held_on']})) + '.')
 return True, ''

# Clearly identified synthetic names. The live portal reads these from the student information
# system; see PRELAUNCH_CHECKLIST.md for the integration point.
DIRECTORY = [('DEMO001', 'Layla Haddad'), ('DEMO002', 'Sara Ahmed'),
             ('DEMO003', 'Omar Al Nuaimi'), ('DEMO004', 'Yusuf Khan')]

PARTNER_CONTACT = 'arise.partnerships@aurak.ac.ae'


def cycle_row(c, term, course):
 """The configured dates for one cycle, as a plain dict with blanks where nothing is set."""
 r = c.execute('SELECT * FROM campus_cycle WHERE term=? AND course=?', (term, course)).fetchone()
 out = {k: '' for k in CYCLE_FIELDS}
 if r:
  out.update({k: (r[k] or '') for k in CYCLE_FIELDS})
 out['term'], out['course'] = term, course
 return out


def install(core, identity, case, err, D, MG, ST, STAFF='ARISE Staff'):
 app, db = core.app, core.db
 with db() as c:
  c.executescript(DDL)
  for sid, name in DIRECTORY:
   c.execute('INSERT OR IGNORE INTO student_directory VALUES(?,?,?)',
             (sid, name, 'Synthetic demo directory'))

 def arise(req):
  who = identity(req)
  if who[0] not in (MG, STAFF):
   err(403, 'ARISE access required.')
  with db() as c:
   c.executescript(DDL)   # also true after the demo database is restored from the starting copy
  return who

 def isodate(v):
  if not v:
   return True
  try:
   date.fromisoformat(str(v)); return True
  except ValueError:
   return False

 def live(c, row, today):
  if not row['published']:
   return False
  if row['starts'] and row['starts'] > today:
   return False
  if row['ends'] and row['ends'] < today:
   return False
  return True

 # ---------------- Cycle configuration ----------------
 @app.get('/campus/config/cycles')
 def cycles(req: Request):
  arise(req)
  with db() as c:
   pairs = [dict(r) for r in c.execute(
    'SELECT DISTINCT term,course_code AS course FROM students ORDER BY term DESC,course_code')]
   out = []
   for p in pairs:
    row = cycle_row(c, p['term'], p['course'])
    row['students'] = c.execute('SELECT COUNT(*) FROM students WHERE term=? AND course_code=?',
                                (p['term'], p['course'])).fetchone()[0]
    out.append(row)
   return {'cycles': out, 'fields': CYCLE_FIELDS, 'labels': CYCLE_LABELS}

 @app.post('/campus/config/cycle')
 def save_cycle(x: dict, req: Request):
  who = arise(req)
  term, course = str(x.get('term', '')).strip(), str(x.get('course', '')).strip()
  if not term or not course:
   err(400, 'Choose a cycle.')
  vals = {k: str(x.get(k, '') or '').strip() for k in CYCLE_FIELDS}
  for k, v in vals.items():
   if not isodate(v):
    err(400, 'Enter ' + CYCLE_LABELS[k].lower() + ' as a date.')
  for a, b, msg in [('apply_open', 'apply_close', 'Applications cannot close before they open.'),
                    ('reg_open', 'reg_close', 'Registration cannot close before it opens.'),
                    ('place_start', 'place_end', 'The placement cannot end before it starts.')]:
   if vals[a] and vals[b] and vals[a] > vals[b]:
    err(400, msg)
  with db() as c:
   c.execute('INSERT INTO campus_cycle(term,course,' + ','.join(CYCLE_FIELDS) +
             ',updated_at,updated_by) VALUES(' + ','.join(['?'] * (len(CYCLE_FIELDS) + 4)) + ')'
             ' ON CONFLICT(term,course) DO UPDATE SET ' +
             ','.join(f'{k}=excluded.{k}' for k in CYCLE_FIELDS) +
             ',updated_at=excluded.updated_at,updated_by=excluded.updated_by',
             (term, course, *[vals[k] for k in CYCLE_FIELDS], core.now(), who[1]))
   core.audit(c, 'cycle', term + ' · ' + course, 'Dates published', who[1])
  return {'ok': True, 'cycle': {'term': term, 'course': course, **vals}}

 @app.get('/campus/config/activities')
 def activities(req: Request, term: str = '', course: str = ''):
  arise(req)
  with db() as c:
   plans = {r['code']: dict(r) for r in c.execute(
    'SELECT code,details,due,makeup FROM campus_plan WHERE term=? AND course=?', (term, course))}
   out = []
   for code, d in D.items():
    if not d['stage'].startswith('01'):
     continue
    p = plans.get(code, {})
    out.append({'code': code, 'title': d['title'], 'owner': d['owner'],
                'due': p.get('due') or '', 'details': p.get('details') or '',
                'makeup': p.get('makeup') or ''})
   return {'activities': out, 'cycle': cycle_row(c, term, course)}

 @app.post('/campus/config/activity')
 def save_activity(x: dict, req: Request):
  who = arise(req)
  term, course, code = (str(x.get(k, '')).strip() for k in ('term', 'course', 'code'))
  if code not in D:
   err(404, 'Unknown activity.')
  if not isodate(x.get('due')):
   err(400, 'Enter the deadline as a date.')
  with db() as c:
   c.execute('INSERT OR REPLACE INTO campus_plan VALUES(?,?,?,?,?,?)',
             (term, course, code, str(x.get('details', ''))[:6000],
              str(x.get('due', '') or ''), str(x.get('makeup', ''))[:4000]))
   core.audit(c, 'activity plan', code, 'Published for ' + term + ' · ' + course, who[1])
  return {'ok': True}

 # ---------------- Announcements ----------------
 @app.get('/campus/announcements')
 def announcements(req: Request):
  who = identity(req)
  today = core.today().isoformat()
  with db() as c:
   c.executescript(DDL)
   rows = [dict(r) for r in c.execute('SELECT * FROM campus_announcement ORDER BY id DESC')]
  staff = who[0] in (MG, STAFF)
  for r in rows:
   r['live'] = live(c, r, today)
  return {'announcements': rows if staff else [r for r in rows if r['live']], 'manage': staff}

 @app.post('/campus/announcements')
 def save_announcement(x: dict, req: Request):
  who = arise(req)
  title = str(x.get('title', '')).strip()
  body = str(x.get('body', '')).strip()
  if len(title) < 3 or len(body) < 3:
   err(422, 'Give the announcement a title and a message.')
  starts, ends = str(x.get('starts', '') or '').strip(), str(x.get('ends', '') or '').strip()
  if not isodate(starts) or not isodate(ends):
   err(400, 'Enter the start and end as dates.')
  if starts and ends and starts > ends:
   err(400, 'The end date cannot come before the start date.')
  pub = 1 if x.get('published') else 0
  with db() as c:
   if x.get('id'):
    c.execute('UPDATE campus_announcement SET title=?,body=?,starts=?,ends=?,published=?,updated_at=?'
              ' WHERE id=?', (title[:200], body[:4000], starts, ends, pub, core.now(), int(x['id'])))
    aid = int(x['id'])
   else:
    aid = c.execute('INSERT INTO campus_announcement(title,body,starts,ends,published,created_by,'
                    'created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',
                    (title[:200], body[:4000], starts, ends, pub, who[1],
                     core.now(), core.now())).lastrowid
   core.audit(c, 'announcement', str(aid), 'Published' if pub else 'Saved as draft', who[1])
  return {'ok': True, 'id': aid}

 @app.post('/campus/announcements/{aid}/remove')
 def remove_announcement(aid: int, req: Request):
  who = arise(req)
  with db() as c:
   c.execute('DELETE FROM campus_announcement WHERE id=?', (aid,))
   core.audit(c, 'announcement', str(aid), 'Removed', who[1])
  return {'ok': True}

 # ---------------- Become an AURAK Partner ----------------
 @app.post('/campus/partner-enquiry')
 def partner_enquiry(x: dict):
  org = str(x.get('organisation', '')).strip()
  contact = str(x.get('contact', '')).strip()
  email = str(x.get('email', '')).strip()
  if not org or not contact:
   err(422, 'Give your organization name and a contact person.')
  if '@' not in email or ' ' in email:
   err(422, 'Enter an email address we can reply to.')
  with db() as c:
   c.executescript(DDL)
   c.execute('INSERT INTO partner_enquiry(organisation,contact,email,phone,sector,roles,notes,'
             'routed_to,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
             (org[:200], contact[:120], email[:160], str(x.get('phone', ''))[:60],
              str(x.get('sector', ''))[:120], str(x.get('roles', ''))[:300],
              str(x.get('notes', ''))[:2000], PARTNER_CONTACT, core.now()))
  return {'ok': True, 'routed_to': PARTNER_CONTACT,
          'message': 'Thank you. Your enquiry has been recorded for the ARISE partnerships team at '
                     + PARTNER_CONTACT + '. In this pilot the enquiry is stored in the portal; no '
                     'email is sent.'}

 @app.get('/campus/partner-enquiries')
 def partner_enquiries(req: Request):
  arise(req)
  with db() as c:
   c.executescript(DDL)
   return {'enquiries': [dict(r) for r in c.execute(
    'SELECT * FROM partner_enquiry ORDER BY id DESC')], 'routed_to': PARTNER_CONTACT}

 # ---------------- Workshop register ----------------
 @app.get('/campus/config/workshops')
 def workshops(req: Request, term: str = '', course: str = ''):
  arise(req)
  with db() as c:
   rows = [dict(r) for r in c.execute(
    'SELECT * FROM workshop_session WHERE term=? AND course=? ORDER BY code,held_on', (term, course))]
   marks = {}
   for r in c.execute('SELECT session_id,student_id FROM workshop_attendance'):
    marks.setdefault(r['session_id'], []).append(r['student_id'])
   names = {r['student_id']: r['full_name'] for r in c.execute('SELECT * FROM student_directory')}
   for r in rows:
    r['present'] = sorted(marks.get(r['id'], []))
    r['title'] = REGISTERED.get(r['code'], r['code'])
   students = [dict(student_id=r['student_id'], full_name=names.get(r['student_id'], ''))
               for r in c.execute('SELECT student_id FROM students WHERE term=? AND course_code=?'
                                  ' ORDER BY student_id', (term, course))]
   return {'sessions': rows, 'students': students, 'activities': REGISTERED}

 @app.post('/campus/config/workshop')
 def save_workshop(x: dict, req: Request):
  who = arise(req)
  term, course, code = (str(x.get(k, '')).strip() for k in ('term', 'course', 'code'))
  if code not in REGISTERED:
   err(400, 'Choose a workshop.')
  held = str(x.get('held_on', '') or '').strip()
  if not isodate(held) or not held:
   err(400, 'Give the date the session was held.')
  with db() as c:
   c.executescript(DDL)
   sid = c.execute('INSERT INTO workshop_session(term,course,code,held_on,venue,format,staff,'
                   'created_at,created_by) VALUES(?,?,?,?,?,?,?,?,?)',
                   (term, course, code, held, str(x.get('venue', ''))[:160],
                    str(x.get('format', ''))[:80], str(x.get('staff', ''))[:160],
                    core.now(), who[1])).lastrowid
   core.audit(c, 'workshop session', code + ' ' + held, 'Session published', who[1])
  return {'ok': True, 'id': sid}

 @app.post('/campus/config/workshop/{sid}/attendance')
 def mark_attendance(sid: int, x: dict, req: Request):
  who = arise(req)
  present = [str(s) for s in (x.get('present') or [])][:500]
  with db() as c:
   if not c.execute('SELECT 1 FROM workshop_session WHERE id=?', (sid,)).fetchone():
    err(404, 'Session not found.')
   c.execute('DELETE FROM workshop_attendance WHERE session_id=?', (sid,))
   for s in present:
    c.execute('INSERT OR REPLACE INTO workshop_attendance VALUES(?,?,?,?)', (sid, s, core.now(), who[1]))
   core.audit(c, 'workshop register', str(sid), str(len(present)) + ' marked present', who[1])
  return {'ok': True, 'present': present}

 @app.post('/campus/config/workshop/{sid}/remove')
 def remove_workshop(sid: int, req: Request):
  who = arise(req)
  with db() as c:
   c.execute('DELETE FROM workshop_attendance WHERE session_id=?', (sid,))
   c.execute('DELETE FROM workshop_session WHERE id=?', (sid,))
   core.audit(c, 'workshop session', str(sid), 'Removed', who[1])
  return {'ok': True}

 # ---------------- Reporting ----------------
 COLUMNS = ['application_id', 'student_id', 'full_name', 'cycle', 'school', 'programme', 'course',
            'eligibility', 'phase', 'records_approved', 'records_total', 'form1_status',
            'form1_submitted', 'form1_decided', 'placement', 'clearance', 'exported_at']

 def report_rows(c, term='', school='', programme='', course='', status=''):
  out = []
  names = {r['student_id']: r['full_name'] for r in c.execute('SELECT * FROM student_directory')}
  now = core.now()
  for k in c.execute('SELECT k.*,s.* FROM campus_case k JOIN students s'
                     ' ON (k.sid,k.term,k.course)=(s.student_id,s.term,s.course_code)'
                     ' ORDER BY k.sid'):
   k = dict(k)
   if term and k['term'] != term:
    continue
   if school and k['school'] != school:
    continue
   if programme and k['program'] != programme:
    continue
   if course and k['course'] != course:
    continue
   docs = {r['code']: dict(r) for r in c.execute(
    'SELECT code,state FROM campus_doc WHERE cid=?', (k['id'],))}
   total = sum(1 for code in D)
   approved = sum(1 for d in docs.values() if d['state'] == 'Approved')
   f1 = docs.get('FORM1', {}).get('state', 'Not Started')
   ev = {r['action']: r['ts'] for r in c.execute(
    "SELECT action,MAX(ts) AS ts FROM campus_event WHERE cid=? AND code='FORM1'"
    " GROUP BY action", (k['id'],))}
   p = c.execute('SELECT p.final_clearance,o.role_title,e.legal_name FROM placements p'
                 ' JOIN opportunities o USING(opportunity_id) JOIN employers e USING(employer_id)'
                 ' WHERE p.student_id=? AND o.term=? AND o.course_code=?',
                 (k['sid'], k['term'], k['course'])).fetchone()
   elig = core.eligibility(c, k).get('status', '')
   phase = ('Completed' if approved == total else
            'During the placement' if p and p['final_clearance'] == 'Cleared' else
            'Placement clearance' if p else 'Pre-Internship')
   row = {'application_id': app_id(k), 'student_id': k['sid'],
          'full_name': names.get(k['sid'], ''), 'cycle': k['term'], 'school': k['school'],
          'programme': k['program'], 'course': k['course'], 'eligibility': elig, 'phase': phase,
          'records_approved': approved, 'records_total': total, 'form1_status': f1,
          'form1_submitted': ev.get('submit', ''), 'form1_decided': ev.get('approve', '') or
          ev.get('return', ''), 'placement': (p['legal_name'] + ' · ' + p['role_title']) if p else '',
          'clearance': p['final_clearance'] if p else '', 'exported_at': now}
   if status and row['phase'] != status:
    continue
   out.append(row)
  return out

 @app.get('/campus/reports/preview')
 def report_preview(req: Request, term: str = '', school: str = '', programme: str = '',
                    course: str = '', status: str = ''):
  arise(req)
  with db() as c:
   rows = report_rows(c, term, school, programme, course, status)
   filters = {
    'terms': [r[0] for r in c.execute('SELECT DISTINCT term FROM students ORDER BY term DESC')],
    'schools': [r[0] for r in c.execute('SELECT DISTINCT school FROM students ORDER BY school')],
    'programmes': [r[0] for r in c.execute('SELECT DISTINCT program FROM students ORDER BY program')],
    'courses': [r[0] for r in c.execute('SELECT DISTINCT course_code FROM students ORDER BY 1')],
    'statuses': ['Pre-Internship', 'Placement clearance', 'During the placement', 'Completed'],
   }
   return {'rows': rows, 'columns': COLUMNS, 'filters': filters}

 @app.get('/campus/reports/cases.csv')
 def report_csv(req: Request, term: str = '', school: str = '', programme: str = '',
                course: str = '', status: str = ''):
  arise(req)
  with db() as c:
   rows = report_rows(c, term, school, programme, course, status)
  buf = io.StringIO()
  w = csv.DictWriter(buf, fieldnames=COLUMNS)
  w.writeheader()
  for r in rows:
   w.writerow(r)
  return Response(buf.getvalue(), media_type='text/csv',
                  headers={'Content-Disposition': 'attachment; filename="aurak-work-experience.csv"'})


def app_id(k):
 """A stable application reference for one student in one course and cycle.

 campus_case already enforces one case per student, course and cycle, so this reference is unique
 by construction and a second application for the same three cannot exist.
 """
 season, _, year = str(k['term']).partition(' ')
 return 'WE-{}{}-{}-{}'.format(season[:2].upper(), year[-2:],
                               str(k['course']).replace(' ', ''), k['sid'])
