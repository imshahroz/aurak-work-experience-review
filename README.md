# AURAK Work Experience Training · Prototype Explorer 1.18.0

**Upgrade:** Stop the previous portal (Ctrl+C) and back up its folder. Extract the ZIP, then copy the **contents** of its application folder into the folder containing your existing Start.bat. Keep your existing `data` and `prototype_workspace` folders. Start.bat creates its Python environment once under `%LOCALAPPDATA%\AURAK\internship\venv` and reuses it on later runs. It ignores the old in-folder `.venv` to avoid Windows path-length errors such as WinError 206. The portal and its saved records stay in the existing project folder. No Windows setting change or administrator access is needed for this launcher. A separate extraction starts a fresh demo from the included synthetic fixture. Runtime demo records, uploaded files and access keys are not included in the ZIP. Use Python 3.11 or newer. The initial dependency installation needs internet; charts and interactive lessons are served locally.

**What is new in 1.18 (prelaunch release):** the homepage follows the supplied design, students get a separate **My Dashboard**, and every date a student sees comes from a cycle ARISE configures. See `PRELAUNCH_CHECKLIST.md` for all 20 tracker rows with their evidence, `STUDENT_WALKTHROUGH.md` for the five student screens, and `CHANGELOG.md` for the full list. Three things are not connected in this pilot and the portal says so on screen: AURAK single sign-on, the student information system and notification delivery.

**Homepage:** one primary **Sign in with your AURAK account**. Staff sit below it under *Other Portal Access*; the Training Entity Supervisor is marked as an external user. Single sign-on is not connected, so the button says so and offers a prototype entry. Below the banner: vision and mission, the President's message, the partner wall, a **Become an AURAK Partner** enquiry form, six student FAQs and the footer. Enquiries are stored in the portal and listed under Program Configuration → Partner enquiries; no email is sent.

**Student navigation:** My Dashboard, My Internship Journey, Find an Internship, Career Preparation, My Applications & Documents, Important Dates, Help & Support. The dashboard is a short overview with a notification bell; the journey holds the activities, the forms and the training. Nothing is in both places.

**Program Configuration (ARISE Manager, third in the navigation):** six sections. *Guided setup* is the existing four-step wizard over course rules, eligibility and opportunities. *Cycle calendar* publishes the application window, preparation start, registration window and placement dates for a course and term, and those dates are what students see. *Activity deadlines* publishes a deadline, schedule, delivery format, responsible staff, required evidence and make-up route for each preparation requirement. *Announcements* writes to student dashboards, with optional start and end dates. *Reports* filters by cycle, School, programme, course and phase and exports CSV. *Partner enquiries* lists what came in from the homepage.

**Start:** Double-click Start.bat and leave its window open. Open http://127.0.0.1:8000. The AURAK welcome page has a large Work Experience panel with five role buttons and six shortcuts on the right. Every role button and shortcut opens the corresponding working stakeholder workspace. Select Student, ARISE Manager, Academic Supervisor, Site Supervisor or ARISE Staff. ARISE Operations opens when an ARISE role is selected. Inside a workspace, use **View as** at the top right to switch perspectives, or **Choose role** to return to the welcome page. The (i) button holds the guide, role overview and Reset Demo Data. Each role opens on its own home: Student on **My Dashboard**, ARISE on **Operations**, other roles on **My work**.

**Two-minute walkthrough:** In Operations select **Pending verifications** and open DEMO003’s Work Experience 101 (or use **Review queue**). Return it with a correction note. Switch **View as** to Student, choose DEMO003: the reviewer’s feedback shows next to the requirement and in the **Your next step** card. Correct the date, attach dummy evidence and resubmit. Switch back to ARISE Manager, open **Review queue**, check the evidence, tick the verification box and approve. Use the browser Back button after opening a record from Operations: your card, chart selection, tab and scroll position are still there.

**Training and verification:** Passing a quiz unlocks the next lesson and saves the score. Select **Open evidence and verification form**, attach a dummy record, confirm completion and submit. The ARISE Manager verifies the evidence. A training certificate confirms quiz completion only. Approvals saved by prior releases remain historical records.

**Student FAQs:** Open **Help & Support** from the Student navigation or **Need help?** on the journey. Search or expand 22 answers drawn from the supplied Work Experience Manual v8. The self-placement request and concern report remain below the answers. The published course plan determines an individual student's schedule and deadlines.

**Welcome-page partners:** Use **View partners ↓** or the **Partners** link in each stakeholder workspace. One unified logo wall contains the 22 supplied organizations (ENBD consolidated with Emirates NBD) plus eight names from AURAK public partner coverage. Twenty-eight user-supplied PNG logo files are now bundled locally and render without internet. The remaining two tiles (RAK Ports and RAK Innovation City) request online vector artwork; if unavailable or offline, a clean in-card typographic wordmark appears. Some supplied PNGs are low-resolution or have nontransparent backgrounds; replace those with approved vector/high-resolution artwork for publication. Confirm organization relationships and logo usage rights before public deployment. This visual section does not create internship opportunities or open seats. The supplied campus photograph remains embedded in the welcome panel.

**Explore:** choose Test as at the top of the page. Stay on the same case to see decisions move between roles. Use Prototype Overview for responsibilities, pending actions and simulation limits. How to Use This Prototype guides you through the entire journey. DEMO001 is already cleared for monitoring and evaluation; DEMO003 has a pending workshop submission. Signed forms are historical records; to edit a submission, return it to the author before approval. For alternative decisions on completed examples, start a fresh case workflow or restore the starting dataset.

**Where things are:** ARISE Operations (KPI cards, two charts, and records grouped as Needs action, Waiting on others and Completed). Review queue (evidence, submission and Approve or Return on one screen; Manager only). Students (cohort tracker and case view). Placements (select applicants, verify clearance). All records (search across every form). Program Configuration (guided four-step configuration, with employers, selection windows, content, rules, eligibility export, executive summary, data and backups under Advanced settings; Manager only). Students open five large step cards: Eligibility, Preparation, Internship Opportunities, Progress and Completion Procedure. Each card reveals requirements, status and next actions.

**Internship Readiness:** Open Student → Career Preparation, or select a module from the Weeks 5 to 8 group on the journey. Each of five sequential modules displays the supplied reading lesson, reflection and a five-question quiz. Score 4/5 or better to unlock the next module. Failed attempts can be retaken; grading and answer explanations are handled by the server. ARISE can view progress and scores by case. After all five passes, open the printable certificate. The prototype uses a demo certificate watermark. The five supplied video scripts now appear as expandable lesson cards and optional practice prompts. Practice notes are held in the browser tab; they do not count as evidence or approval. The old bundled videos and captions are removed on launch, including from an upgraded demo folder.

**Reset:** Reset Demo Data restores the four synthetic cases, removing changes and evidence from the demo only. Existing installation records are not opened; the isolated demo runs in prototype_workspace. Use dummy uploads only. The prototype runs on loopback and does not send emails. Do not expose this freely switchable prototype as a live university service.

**Testing:** python test_explorer.py, python test_campus.py, python test_workflow.py and python test_insights.py check roles, the full form lifecycle, retained operations and the dashboard in disposable copies. node test_ui.cjs checks journey and grouping rules. Optional browser journeys: python test_phases.py http://127.0.0.1:8000 checks the Pre-Internship and During Internship journeys for Student and ARISE Manager. python test_student_names.py http://127.0.0.1:8000 checks the student form names, the refreshed journey and Program Configuration. python test_hub.py http://127.0.0.1:8000 testkey (start the disposable copy with AURAK_MANAGER_KEY=testkey) checks the Manager workspace, employer checklist and student survey journeys. Other optional browser journeys: pip install playwright, playwright install chromium, then python test_journeys.py http://127.0.0.1:8000 against a disposable copy (it changes demo records).

## User guide: what changed in V1.14

**The manual is the vocabulary.** Everything is named as the Work Experience Training Manual v8
names it. The office is **ARISE**. The activity is **work experience training**; "internship" is
kept only in course titles and in "pre-internship". The host is a **Training Entity** and their
supervisor is the **Training Entity Supervisor**.

**Six Forms, six Templates, and steps.** The manual has no appendices. Six numbered Forms are
submitted and approved. Six numbered Templates are records you keep and have signed off. Everything
else, such as Work Experience 101 or the Work Readiness Assessment, is a step, not paperwork. The
number sits beside each name in smaller text so you can quote it to ARISE.

| What you see | Supporting text |
|---|---|
| Confirmation of Eligibility Application | Form 1 |
| Tripartite Contract | Form 2 |
| Site Confirmation Form | Form 3 |
| Student Evaluation of Work Experience Training | Form 4 |
| Work Experience Performance Assessment | Form 5 |
| Employer Satisfaction Survey | Form 6 |
| Letter of Appreciation | Template 1 |
| Work Experience Logbook | Template 2 |
| Weekly Report, week N of 8 | Template 3 |
| Final Report | Template 4 |
| Site Visit Form | Template 5 |
| Attendance Sheet | Template 6 |

**Only the live step is open.** Pre-Internship follows the manual's 16 weeks in four blocks, and
only the earliest unfinished block is open; the others fold to one line you can still expand. The
same holds during the placement: finished work, work that has not opened yet and work sitting with
someone else all fold away. Inside an open step, approved records fold into a single line, and the
eight weekly reports appear as one entry showing the week you are on.

**All records** opens with counted chips, needs action, in review, returned and everything, and the
15 most urgent rows. Use a chip or the search box rather than scrolling.

**INT 101** has its own syllabus page under the Manager menu. It is no longer part of the student
journey, because the manual says preparation carries no credit and is not an extra course.

## User guide: the Student journey and form names (V1.13)

**What a student sees first.** Open **My journey**. Four tiles answer four questions, in this order:

1. **Where you are**: the current stage, and which of the five stages it is.
2. **Completed**: how many records are approved in the part you have open.
3. **Needs your attention**: how many things are waiting on you. The tile turns red when a record has been returned for correction.
4. **Waiting on others**: how many records are with a reviewer, so you know there is nothing to do about them.

Directly under the tiles is **one next action**, in a single wide card: what to do, why, and one button. If a reviewer returned something, that comes first, with their comment quoted and a *Correct and resubmit* button. Where more than one record is returned, the rest are listed just under that card, each with its own comment and button.

**Your internship, in two parts.** Below the next action are the two parts, as before: **1 Pre-Internship** and **2 During Internship**. Each one lists its steps as numbered cards, in the order you do them.

- *Pre-Internship*: 1 Eligibility application, 2 Workshops and preparation records, 3 Training modules. Under those steps, the **INT 101 14-week course timeline** is kept as reference and marked as separate from the portal requirements. Detailed instructions live inside each step or each week, so the main journey stays short.
- *During Internship*: 1 Placement, 2 Agreements and site forms, 3 Hours and weekly progress, 4 Supervisor feedback, 5 Surveys, 6 Evaluations and completion.

**Form names.** Forms are named as the AURAK Work Experience Manual names them, not by their appendix number. The number stays beside the name in smaller text, so you can quote it to ARISE:

| What you see | Supporting text |
|---|---|
| Confirmation of Eligibility Application | Form 1 · Appendix I |
| Tripartite Contract | Form 2 · Appendix II |
| Site Confirmation Form | Form 3 · Appendix III |
| Student Evaluation of Work Experience | Form 4 · Appendix IV |
| Work Experience Performance Assessment | Form 5 · Appendix V |
| Employer Satisfaction Survey | Form 6 · Appendix VI |
| Letter of Appreciation | Appendix VIII |
| Work Experience Logbook | Appendix IX |
| Weekly Report · Week 1 to Week 8 | Appendix X |
| Internship Final Report | Appendix XI |
| Site Visit Form | Appendix XII |
| Work Experience Attendance Sheet | Appendix XIII |

The same name is used everywhere a student sees that form: the tiles, the next action, the step cards, My forms and its search, the deadlines and recent updates in the sidebar, and the heading and breadcrumb of the form itself. Staff views keep the numbered labels, and the number shown to students is the shared reference between the two. Nothing changed underneath: a draft saved before this release opens with the same answers. NAMING_MAP.md holds the full mapping and the titles that still need AURAK's confirmation.

**Program Configuration.** What was called Program Setup is now **Program Configuration**, and it is the third item in the ARISE Manager navigation. It is the same four-step guided process over the same rules, opportunities and criteria, with the detailed tabs under Advanced settings.

## User guide: Manager home and Program Configuration (V1.12)

**Manager home** is the first page an ARISE Manager sees. It shows the work as six stages, left to right and top to bottom:

1. **Program Configuration**: course, term, rules and roles.
2. **Prepare students**: eligibility, the eligibility application (Form 1) and the preparation roadmap (the Pre-Internship tab).
3. **Manage employers and opportunities**: approve hosts and publish roles (the Employers tab).
4. **Place students**: applications, selection, agreements and clearance (During Internship, placement and agreement items).
5. **Monitor internships**: weekly progress, attendance and concerns (During Internship, progress records).
6. **Complete and close**: final evaluations, surveys and completion items (During Internship, completion items).

Each stage card shows a status, what needs your action, what needs follow-up and one next-step button. Every count is a link; it opens the list filtered to exactly that many records. Below the stages, Manager home shows the first few decisions waiting for you, a follow-up summary and a search box. **Pre-Internship**, **During Internship**, **Employers**, the **Operations dashboard**, the Review queue and the INT 101 syllabus stay one click away.

**Open Program Configuration** (the dark red button on Manager home, and the third item in the menu) opens a four-step guide. It reads and writes the same rules, opportunities and role requirements as before; it is not a second system.

1. **Program and dates**: course code, entry cohort, internship term, school, program, credit hours, required weeks and training hours. "Start from an existing course" fills the form from the approved rule.
2. **Eligibility**: minimum earned credits, minimum CGPA and how it is compared, and any prior course. If you change a rule, the effective date and approval reason become required.
3. **Opportunities**: update an existing opportunity, add a new one for an employer, or skip. Optional extra employer requirements narrow who sees the role. Seats, dates and close date are set here.
4. **Review and activate**: a summary of every step with what is missing, an explanation of what activating will do (including how many students would gain or lose eligibility), and two confirmations. Nothing changes until you press **Activate program**.

Required fields are tagged **Required**. Missing items are listed, marked on the field and shown on the step list. **Save draft** keeps your work; leaving and returning resumes the draft. **Back** and **Continue** move between steps, and Continue stops on a step that has missing required items. The old detailed tabs (employers, selection windows, eligibility list, monitoring, communications, preparation content, catalog rules, summary, data and backups) remain under **Advanced settings**.

**Changing an active program.** Student records, submissions, applications, placements and signed forms are never deleted or reset. A changed eligibility rule is saved as a new effective-dated rule version and the imported baseline is not overwritten. A rule that starts in the future leaves the current rule in force until its date. Students already selected keep the requirements they were placed under (their requirement snapshot). Seats on a role cannot go below the number already selected. Re-activating an unchanged setup writes nothing. Every change is recorded in the audit log.

**Employer checklist, two parts.** An employer record now separates **Employer approval checks** (registration, relevant work, qualified supervision, safety, training plan, supporting documents, academic suitability and the Manager decision) from **Placement forms**, which belong to each student placement (Forms 2, 3, 5 and 6, grouped by student). If an employer was approved before checklist tracking existed, the missing documentation is shown as **Not on file** with a note that the approval pre-dates tracking and that the reviewer and date were not recorded. This is a gap in the history, not a new decision. Recording documentation later does not change the original approval.

## User guide: ARISE Manager workspace, employers and surveys

**Internship cohort (ARISE Manager landing page).** Three prominent tabs: **Pre-Internship**, **During Internship** and **Employers**. Each tab has the same order: **1 Needs your action** (decisions you can make now), **2 Needs follow-up** (returned, overdue or waiting items) and **3 All records** (search box and filter). A few compact counts sit above the sections. Select a count to jump to All records with that filter applied; the list shows the same number. A record appears once across the action and follow-up lists. Each row shows who it concerns, its status, why it needs attention and one button.
- *Pre-Internship*: student submissions awaiting review (button opens the existing review, where you comment, approve or return), returned, overdue and waiting items, and students who are not eligible. The INT 101 detail is behind **View syllabus**.
- *During Internship*: grouped in order as placement and clearance decisions, agreements and site forms, progress records, and completion items. Each row shows the student's current stage. The **Surveys submitted** count lists the student evaluation (Form 4).
- *Employers*: list with contact, opportunities, placements, approval status and checklist progress. Open an employer to see its **checklist**, opportunities (existing opportunity actions), placements (existing student and placement actions) and contact history.

**Employer checklist.** Items come from the requirements already in the employer approval workflow (registration details, relevant work, qualified supervision, safety, training plan, supporting documents with an evidence reference, academic suitability and Manager decision) and from the placement forms for each placed student (Forms 2, 3, 5 and 6, with responsible person and due date from the form). Status is Complete, Pending, Overdue or Not applicable, with an overall progress bar. Confirming an item only records it. **An employer is approved only when you record a decision** with the academic reviewer and the identity, authenticity and relevance confirmations, exactly as in the existing workflow. Incomplete requirements appear in the Employers follow-up list. Items without a due date have none in the manual.

**Student surveys.** In **My journey > During Internship** a **Surveys** section lists Form 4, the Student Evaluation of the Work Experience Program (wording from the Work Experience Manual, Appendix IV). Statuses: Not available yet, Available, Due or Due soon, Started (draft saved), Returned and Submitted. Save a draft, come back and continue, then submit once; a submitted survey is read-only and the server refuses a second submission. When a survey is due it is mentioned under *Next action* without hiding other requirements.

## User guide: Pre-Internship, then During Internship

The Student and ARISE Manager views follow one sequence with two main tabs: **1 Pre-Internship** then **2 During Internship**. Other roles (academic supervisor, site supervisor, ARISE staff) and the ARISE Operations dashboard are unchanged and stay in the portal; use *Choose role* or the *View as* menu.

**Student**
1. Open **My journey**. The top strip shows your *current stage*, your *completed work* for the open tab and your *next action* (one button). If a reviewer returned a record, a red card with their comment stays at the top.
2. **Pre-Internship** shows the INT 101 course as a 14-week timeline: Week 1, Week 2, Week 3, Weeks 4–5, Week 6, Weeks 7–10, Weeks 11–12, Weeks 13–14. Open a week to read what it is about, what you need to do, how it is taught and assessed, and related portal tools (CV record, training modules, opportunities). Below it is *Your preparation checklist in this portal* (Form 1, Work Experience 101, CV, orientation, briefing, readiness assessment and the training modules).
3. **During Internship** lists, in order: Placement, Agreements and site forms, Hours and weekly progress, Supervisor feedback, Evaluations and completion. Existing forms open exactly as before.

**ARISE Manager**
1. Sign in as ARISE Manager to land on **Internship cohort**. Use the two tabs.
2. **Pre-Internship**: submissions to review (button opens the review), preparation status by student, and students who need support (flagged for unmet eligibility, a record returned for correction, or a passed due date).
3. **During Internship**: placements (with Select applicant and Verify final clearance), pending agreements and forms, progress concerns (returned or overdue), and completion items. Every row opens the student record or the existing action. **Operations dashboard** and **Review queue** remain in the menu.

**What INT 101 shows and does not show.** INT 101 is a zero-credit, 14-week preparation course. The page shows the syllabus topics, assessment plan (15%, 20%, 15%, 50%) and the Pass threshold of 60%. It records no INT 101 grade: **no INT 101 result is held in this portal, so nobody is shown as passed or failed.** INT 101 is kept separate from the actual internship and from the ARISE workshops and training modules; links to portal tools are suggestions by topic only.

## Roles and stages
| Record | Author → sign-off or receipt |
|---|---|
| Form 1: eligibility and documents | Student → academic advisor → School coordinator → ARISE Manager |
| Workshops, tailored CV/portfolio, five approved modules, readiness assessment | Student → ARISE Manager; original result and evidence checked independently |
| Individual academic briefing | Student acknowledges → academic supervisor confirms → ARISE Manager verifies |
| Form 2: tripartite agreement | Student → authorized host representative → authorized AURAK representative |
| Form 3: site, eight-week plan and initial safety review | Academic supervisor prepares/signs with actual visit findings → student → site supervisor → School coordinator → ARISE Manager |
| Appendix IX: logbook | Student → site supervisor → academic supervisor → School coordinator |
| Appendix X: weekly reports (eight) | Student → site supervisor → academic supervisor |
| Appendix XII: midpoint visit | Academic supervisor → site supervisor → student acknowledges |
| Appendix XIII: attendance | Student → site supervisor → academic supervisor verifies |
| Form 4: student evaluation | Student → academic supervisor receives; ARISE can review |
| Form 5: performance assessment | Site supervisor → academic supervisor directly |
| Form 6: employer satisfaction | Site supervisor → ARISE Manager receives; not a grade |
| Appendix XI: final report; Appendix VIII: letter | Student → academic supervisor for report; letter is prepared by student for download |
| Grade and closeout | Academic supervisor records grade; ARISE Manager closes the administrative file |

“Approve” for a survey or acknowledgement records receipt/signature; it does not authorize altering the respondent’s answers. A manager cannot sign for another role. Only provide representative keys to authorized signatories. Form 1 disclosures and identity files are never available to a site supervisor. Form 4 is not shared with the host. Host access to Form 3 excludes the insurance attachment.

## Configuration and unresolved policy
- The 16-week plan is a preparation period, separate from the placement. The manual suggests weeks 1–4 for Form 1, Work Experience 101 and CV; 5–8 for orientation and five modules; 9–12 for briefing/readiness; 13–16 for make-ups and final clearance. Actual session dates, venues, course deadlines, approved make-ups, the five module titles, assessment questions and the readiness passing standard must be supplied by ARISE and the Schools. Unpublished dates remain visible as pending.
- Employer checklist: the checklist uses the requirements in the existing employer approval workflow and the placement forms. The Work Experience Manual text itself was not part of the supplied project files, so AURAK must confirm the list, who is responsible for each item, and any due dates. Student survey: only Form 4 (Appendix IV) was found; no separate survey question set was supplied.
- INT 101 (syllabus): the syllabus lists an earned plus registered credit-hour prerequisite above 90, a Pass at 60% or above, and no class dates, instructor or hours rule. The portal displays these as syllabus content only. It does not enforce the credit prerequisite for internship eligibility, does not require any number of opportunities or weekly hours because of INT 101, and holds no INT 101 results. AURAK must confirm how INT 101 relates to internship eligibility, where INT 101 results are recorded, and how the syllabus 14 weeks relate to the manual's 16-week preparation plan and its workshops.
- Form 1 uses Manual v8 planning dates: Fall 15 March, Spring 15 September (preceding year), Summer 15 January. The published cycle calendar controls individual dates. Late submissions remain reviewable; no silent waiver.
- Schools must confirm cohort-specific course rules. Never convert a missing rule into eligibility. No automatic CGPA waiver, reassignment, extension, or approval of a shortfall. The ordinary eight-report workflow is implemented; handle extraordinary academic decisions through the approved university procedure before reconciling them.
- Form 5 includes university-service questions near a printed Part 1 subtotal. Their treatment in a student's score is ambiguous. The academic supervisor must use and record the approved syllabus scoring basis and confirmed percentage. The app does not decide how those questions count. The satisfactory result is a separate host decision.
- The app uses ordered review queues and authenticated pilot attestations. The manual does not mandate this exact electronic signing order, formal e-signature provider, file limits, proof formats, or retention period. PDF, JPEG, PNG and DOCX up to 8 MB per document are implementation limits, not academic policy. “Supporting document” is optional. The host expectations notice is guidance; the appreciation letter is a template, not an assessment.
- Uploaded files are checked for permitted type and size; that does not establish authenticity. ARISE checks the actual source. The pilot has no malware scanner, identity provider, legally qualified e-signature, live EUMS interface, or external mail delivery. Do not deploy it as-is for real identity or medical documents. Production needs university authentication, named manager accounts, revocation, secure hosting and storage, retention/access policy, and IT/security approval.

## Version history and tests
See CHANGELOG.md, VERSION.json and RELEASE_MANIFEST.json. The release contains source-history.bundle with the v0.6.0 baseline and v0.8.0 tag. To inspect history: git clone source-history.bundle review-copy. No data, keys or evidence are stored in Git. FastAPI + SQLite; the Excel workbook feeds the existing setup/import workflow.

Automated checks: install httpx in a test environment; run python test_campus.py and python test_workflow.py. The former drives the complete role lifecycle with separate authenticated sessions and isolated test data. node test_ui.cjs checks dashboard and dialog rendering. These checks do not certify Windows, accessibility or support production deployment.
