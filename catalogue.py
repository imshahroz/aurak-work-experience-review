"""V6 form definitions. Field keys are stable within each release."""
import json,re
from readiness import CONTENT
from pathlib import Path
REF=json.loads(Path(__file__).with_name('manual_templates.json').read_text(encoding='utf8'))
ST,SI,AC,MG,CO,AU='Student','Training Entity Supervisor','Academic supervisor','ARISE Manager','School coordinator','Authorized AURAK representative'
D={}
def f(label,kind='text',opts=None,optional=False):return dict(label=label,kind=kind,options=opts or [],required=not optional)
def check(x):return f(x,'check')
def choice(label,*options):return f(label,'select',list(options))
def line(label,optional=False):return f(label,'line',optional=optional)
def num(label,optional=False):return f(label,'number',optional=optional)
# Course codes, credits and hours come from the manual's programme table and the 80-hours-per-credit rule.
COURSES=['COMM 290','COMM 392','BIOL 390','BIOL 391','PSYC 280','PSYC 390','BUSN 390','BUSN 391',
         'ARCH 390','ARCH 391','CSAI 390','CSAI 391','CSCI 390','CSCI 391','ENGR 390','ENGR 391',
         'Other major-specific 390 course']
ACHIEVE=['Achieved','Partially achieved','Not achieved']
OUTCOMES=['Apply academic knowledge in practice','Demonstrate professional communication',
 'Demonstrate teamwork and collaboration','Apply problem-solving and critical thinking',
 'Demonstrate professional and ethical conduct','Develop field-specific technical skills',
 'Demonstrate workplace readiness']
CLOSEOUT=['Required placement hours completed','Weekly log completed','Required reports submitted',
 'Student reflection completed','Training Entity Supervisor evaluation completed',
 'Academic Supervisor requirements completed','Required supporting documents submitted','Final assessment completed']
def fields(s):return [f(x) for x in s.split('|')]
def rubric(key,start,end,opts):
 lines=REF[key].splitlines(); lines=lines[next(i for i,l in enumerate(lines) if start in l)+1:]
 if end:lines=lines[:next(i for i,l in enumerate(lines) if end in l)]
 return [choice(l.split(' |')[0].strip(),*opts) for l in lines if ' |' in l and not any(t in l for t in ['Criteria |','Category/','Evaluation Area |','Area |','Outcome |','Satisfaction |']) and not l.split('|')[0].strip().endswith(':')]
def form(code,title,stage,owner,review,detail,cols,uploads=(),source=None,extra=()):
 # uploads are required before submission; extra are named optional slots, so a student can attach
 # the signed or scanned version of a record without it blocking the submit.
 D[code]=dict(code=code,title=title,stage=stage,owner=owner,review=review,detail=detail,fields=cols,uploads=list(uploads),extra=list(extra),source=source or code)
form('FORM1','Form 1 · Confirmation of Eligibility Application','01 · Preparation',ST,[AC,CO,MG],'Complete the application and attach the documents. Your school and ARISE review it.',[line('Full name'),line('Nationality'),choice('Gender','Female','Male','Prefer not to say'),line('Mobile number'),line('AURAK email'),line('Concentration'),choice('Semester','Fall','Spring','Summer'),choice('Course',*COURSES),f('Preferred sites and contact details (or matching request)'),choice('Placement route','Student or personal contacts','School referral','ARISE opportunities')]+fields('Learning objective 1|Learning objective 2|Learning objective 3')+[choice('Visa applicable?','Yes','No'),choice('Confidential adjustment requested?','Yes','No'),f('Confidential adjustment details','text',optional=True)],['Current CV','Unofficial transcript','Passport','Emirates ID (both sides)','Passport photograph'])
for code,title,detail,cols in [
 ('WE101','Work Experience 101','Pre-placement requirements, employer research and résumé writing.',[choice('Attendance route','Scheduled workshop','Approved make-up'),f('Session attended','date'),check('I attended this session')]),
 ('CV','CV / portfolio','Upload your tailored CV. Include a portfolio when relevant.',fields('Target role|How you tailored your CV')),
 ('ORIENTATION','Work Experience Orientation','Workplace conduct, safety, hours, logbooks, escalation and reporting.',[choice('Attendance route','Scheduled workshop','Approved make-up'),f('Session attended','date'),check('I attended this session')]),
 *[(f'SKILL{i}',CONTENT[i-1]['title'],'Complete the reading lesson and pass the quiz in Internship Readiness.',fields('Approved module title|Provider and completion reference')+[f('Completion date','date')]) for i in range(1,6)],
 ('BRIEFING','Individual academic briefing','Discuss outcomes, duties, assessment, hours, visits and escalation with your academic supervisor.',fields('Supervisor and topics covered')+[f('Briefing date','date'),check('I understand my responsibilities')]),
 ('WRA','Work Readiness Assessment','Use the published assessment format and passing standard. Attach the assessed result.',fields('Assessment or reassessment reference|Recorded result and supporting explanation')+[f('Assessment date','date')])]:
 form(code,title,'01 · Preparation',ST,([AC,MG] if code=='BRIEFING' else [MG]),detail,cols,['Evidence'])
form('F2','Form 2 · Tripartite Contract','02 · Placement clearance',ST,[SI,AU],'Review the full agreement below and the completed placement particulars before signing.',fields('Intern name, nationality and passport reference|Host legal name, address and contact|AURAK representative and contact|Training areas and agreed remuneration|Start and end dates|Credits, required hours and agreed schedule')+[check('I accept the agreement and particulars')])
safety=rubric if False else [choice(l.split('    ')[-1],'Yes','No','N/A') for l in REF['F3'].splitlines() if l.startswith('☐ Yes')]
form('F3','Form 3 · Site Confirmation Form','02 · Placement clearance',AC,[ST,SI,CO,MG],'Agree the plan with the student and host. Record the initial visit, resolve material findings and obtain clearance.',fields('Company, address and licence number, issuer and expiry|Training Entity Supervisor, contact and qualifications|Student contact at placement')+[choice('Course code',*COURSES),choice('Credits','1','2','3'),choice('Required verified training hours','80','160','240','480'),choice('Type of position','Voluntary','Paid'),line('Rate and period if paid',optional=True),f('Department, duties, dates and weekly schedule'),f('Initial visit date, attendees and verifier'),f('Objectives, delivery methods, evidence and review schedule')]+[f(f'Week {i} · tasks, skills and expected outcomes') for i in range(1,9)]+safety+fields('Findings, corrective actions and closure evidence')+[choice('Site recommendation','Suitable for placement','Approval pending corrective actions and verification','Not approved until safety concerns are resolved')],['Written host acceptance','Insurance ID (both sides)','Trade licence','Training manual or guidelines'])
agree=['Strongly disagree','Disagree','Neither agree nor disagree','Agree','Strongly agree','N/A']
form('F4','Form 4 · Student Evaluation of Work Experience Training','04 · Evaluation',ST,[AC],'Evaluate the program, host and Training Entity Supervisor. Feedback is restricted to the university.',rubric('F4','Section A:','Section D:',agree)+rubric('F4','Section D:','If you received',['Yes','No','N/A'])+[choice('Recommend this Training Entity to future students?','Yes','No'),choice('Employment type offered','Full-time','Part-time','Temporary or contract','No offer'),line('Organisation and job title if offered',optional=True),f('Recommendations for the programme and the Training Entity','text',optional=True)])
scale=['1','2','3','4','5','N/A']
form('F5','Form 5 · Work Experience Performance Assessment','04 · Evaluation',SI,[AC],'Submit directly to the academic supervisor. Only observed criteria contribute to the percentage.',rubric('F5','Part 1:','Part 1 Score',scale)+rubric('F5','Part 1 Score','Part 2:',scale)+rubric('F5','6. Overall Assessment','Part 2 Score',scale)+[choice('Supervisor evaluation under the approved syllabus','Satisfactory','Unsatisfactory'),f('Performance feedback','text',optional=True)])
form('F6','Form 6 · Employer Satisfaction Survey','04 · Evaluation',SI,[MG],'Separate employer survey for ARISE; this does not contribute to the grade.',rubric('F6','WORK EXPERIENCE PROGRAM EXPERIENCE',"Employer’s perspective" if "Employer’s perspective" in REF['F6'] else "Employer's perspective",agree)+[choice('Would you take another intern from AURAK?','Yes','No','Maybe'),choice('Employment offer','Yes, offer made','Yes, offer planned or under consideration','No'),num('Number of AURAK interns offered a job',optional=True),choice('Type of employment offered','Full-time job','Part-time job','Contract or temporary','Graduate or management trainee programme','Extended work experience training or co-op','Other','Not applicable'),line('Position title and department',optional=True),choice('If no offer, main reason','No vacancy currently available','Intern has not yet completed studies','Skills did not match current role requirements','Other','Not applicable'),f('Suggestions for improving the programme','text',optional=True)])
form('LOG','Template 2 · Work Experience Logbook','03 · During placement',ST,[SI,AC,CO],'Record weekly activities and reflect on learning. Save your progress throughout placement.',[f(f'Week {i} · dates, activities, skills, challenges and reflection') for i in range(1,9)]+[f('Competency mapping and evidence of achievement')]+[choice(o,*ACHIEVE) for o in OUTCOMES]+[check(c) for c in CLOSEOUT]+[f('Outstanding actions',optional=True)])
for i in range(1,9):
 form('WEEK'+str(i),f'Template 3 · Weekly report, week {i} of 8','03 · During placement',ST,[SI,AC],'Report what you did, learned and applied. Your Training Entity Supervisor confirms the report.',fields('Activities and tasks|Knowledge and skills|Application of academic knowledge|Challenges and responses|Reflection')+[num('Hours completed this week'),num('Total hours completed to date'),num('Absences'),num('Late arrivals')],source='WEEK')
form('VISIT','Template 5 · Site Visit Form','03 · During placement',AC,[SI,ST],'Record the midpoint visit and agree follow-up with the host and student.',[f('Visit date','date'),choice('Visit type','On-site field visit, UAE placement','Remote monitoring review, international placement')]+fields('Attendees, site and department')+[choice('Tasks relevant to the academic programme?','Yes','Partially','No'),choice('Meeting the expected learning objectives?','Yes','Partially','No'),f('Progress against learning objectives')]+rubric('VISIT','4. Training and Supervision','6. Issues',['Excellent','Good','Satisfactory','Needs improvement'])+[choice('Concerns or issues identified?','No','Yes')]+fields('Concerns and action taken|Training Entity feedback|Follow-up action, owner and deadline')+[choice('Overall assessment','Appropriate and meaningful placement','Appropriate, with minor improvements required','Not appropriate, further action required')])
form('HOURS','Template 6 · Attendance Sheet','03 · During placement',ST,[SI,AC],'Enter daily attendance with actual start, finish and breaks. The site confirms and the academic supervisor verifies the total.',[f('Daily entries','timesheet'),f('Absences or approved adjustments','text',optional=True)])
form('FINAL','Template 4 · Final Report','04 · Evaluation',ST,[AC],'Submit your own report. Your academic supervisor reviews and signs it.',fields('Introduction|Host overview|Objectives|Responsibilities and activities|Skills developed|Application of academic knowledge|Challenges and solutions|Professional development|Reflection|Recommendations|Conclusion')+[check('I confirm this report is my own work')])
form('THANKS','Template 1 · Letter of Appreciation','04 · Evaluation',ST,[],'Prepare your letter using the sample. Download to share; this pilot sends no email.',fields('Host contact|Letter of appreciation'))
form('GRADE','Academic assessment and presentation','05 · Closeout',AC,[],'Record the presentation and component marks under the approved syllabus. Form 5 contributes 20%.', [f(x,'score') for x in ['Weekly reports (30%)','Midpoint visit (15%)','Final report (20%)','Presentation (15%)']]+[f('Presentation date','date'),f('Assessment notes')])
form('CLOSE','Placement file closeout','05 · Closeout',MG,[],'Check all verified records and record the closeout decision.',[f('Closeout review notes'),check('I have checked the completed placement file')])

D['GRADE']['fields'].extend([f('Confirmed Form 5 percentage','score'),f('Approved syllabus scoring basis for Form 5')])

AD='Academic advisor'
HR='Authorized host representative'
D['FORM1']['review']=[AD,CO,MG]
D['F2']['review']=[HR,AU]

for week in range(1,9):D['WEEK'+str(week)]['fields'].append(f('Daily entries','timesheet'))
# Named optional attachments. A weekly report, the logbook and the attendance sheet are often signed
# or stamped on paper at the Training Entity, so the student can attach that copy alongside the form.
for week in range(1,9):D['WEEK'+str(week)]['extra']=['Weekly report, signed copy']
D['LOG']['extra']=['Logbook, signed copy']
D['HOURS']['extra']=['Attendance sheet, signed copy']
D['CLOSE']['fields'] += [f('Grade posting confirmation in EUMS or authorized interim reference')]

D['F3']['fields'].append(check('Material safety findings are resolved and the verifier and closure evidence are recorded'))

# ---- Student-facing wording -------------------------------------------------
# The stored key for an answer is its label, so labels never change. `ask` is what the student
# reads: a plain question in the same register as the training materials. Staff still see the
# label. Adding a question here can never orphan an answer that is already saved.
ASK={
 'FORM1':{'Full name':'Your full name, as it appears on your student record',
  'Nationality':'Your nationality','Mobile number':'Your mobile number','AURAK email':'Your AURAK email',
  'Concentration':'Your concentration, if you have one',
  'Preferred sites and contact details (or matching request)':'Where would you like to be placed? List up to three companies with a contact for each, or write "please match me" and ARISE will find one',
  'Placement route':'How did you find these options?',
  'Learning objective 1':'What do you want to learn? Objective 1',
  'Learning objective 2':'What do you want to learn? Objective 2',
  'Learning objective 3':'What do you want to learn? Objective 3',
  'Visa applicable?':'Do you hold a visa that we need a copy of?',
  'Confidential adjustment requested?':'Do you need a confidential adjustment? This is not shared with any Training Entity',
  'Confidential adjustment details':'If yes, what should we know?'},
 'CV':{'Target role':'Which role is this CV aimed at?','How you tailored your CV':'What did you change to fit that role?'},
 'WE101':{'Attendance route':'Did you attend the scheduled workshop or an approved make-up session?','Session attended':'Which date did you attend?'},
 'ORIENTATION':{'Attendance route':'Did you attend the scheduled workshop or an approved make-up session?','Session attended':'Which date did you attend?'},
 'BRIEFING':{'Supervisor and topics covered':'Who gave the briefing, and what did you cover?','Briefing date':'When was the briefing?'},
 'WRA':{'Assessment or reassessment reference':'What is the assessment reference?',
  'Recorded result and supporting explanation':'What result did you get, and is there anything that explains it?',
  'Assessment date':'When did you take it?'},
 'F2':{'Intern name, nationality and passport reference':'Your name, nationality and passport number',
  'Host legal name, address and contact':'The Training Entity: legal name, address and contact',
  'AURAK representative and contact':'Who signs for AURAK, and how do we reach them?',
  'Training areas and agreed remuneration':'What will you be trained in, and is the placement paid or voluntary?',
  'Start and end dates':'When does the placement start and finish?',
  'Credits, required hours and agreed schedule':'Your credits, the hours you must complete and your agreed working days'},
 'F4':{'Organisation and job title if offered':'If you were offered a job, which organization and what title?',
  'Recommendations for the programme and the Training Entity':'What would you tell AURAK to improve, and what should the next student know?'},
 'LOG':{'Competency mapping and evidence of achievement':'For each outcome below, what did you do that shows it?',
  'Outstanding actions':'Anything still outstanding at the end of your placement?'},
 'HOURS':{'Absences or approved adjustments':'Any absences, or changes to your schedule that were approved?'},
 'THANKS':{'Host contact':'Who are you thanking? Their name and role',
  'Letter of appreciation':'Your letter. The manual gives a sample you can follow'},
 'FINAL':{'Introduction':'Introduction: what was the placement, where, how long, and what were you responsible for?',
  'Host overview':'The Training Entity: what do they do, and which department were you in?',
  'Objectives':'What did you set out to achieve?',
  'Responsibilities and activities':'What did you actually do over the eight weeks?',
  'Skills developed':'Which skills did you build, technical and professional?',
  'Application of academic knowledge':'How did you use what you studied at AURAK?',
  'Challenges and solutions':'What was difficult, and how did you deal with it?',
  'Professional development':'How did this change you as a professional?',
  'Reflection':'Looking back, what was most valuable, and what would you do differently?',
  'Recommendations':'What would improve this placement for the next student?',
  'Conclusion':'Sum up what you gained.'}}
WEEK_ASK={'Activities and tasks':'What did you work on this week?',
 'Knowledge and skills':'What did you learn, or get better at?',
 'Application of academic knowledge':'How did you use what you studied at AURAK?',
 'Challenges and responses':'What was difficult this week, and how did you handle it?',
 'Reflection':'What was the most important thing that happened this week?',
 'Total hours completed to date':'Total hours completed so far, including this week',
 'Absences':'Days absent this week','Late arrivals':'Times you arrived late this week'}
for _i in range(1,9):ASK['WEEK'+str(_i)]=dict(WEEK_ASK)
for _i in range(1,6):ASK['SKILL'+str(_i)]={'Approved module title':'Which module did you complete?',
 'Provider and completion reference':'Who provided it, and what is the completion reference?',
 'Completion date':'When did you complete it?'}
for _code,_m in ASK.items():
 for _fl in D.get(_code,{}).get('fields',[]):
  if _fl['label'] in _m:_fl['ask']=_m[_fl['label']]
