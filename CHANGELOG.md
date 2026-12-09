## Prelaunch: homepage, My Dashboard and configured cycles (V1.18)

Built against "Internship Portal Requirements - Prelaunch.xlsx" and the two supplied design PDFs.
PRELAUNCH_CHECKLIST.md maps all 20 tracker rows to the change and the check that proves it.

- **Homepage rebuilt to the supplied banner.** "Start Your Internship Journey", written for a student, with one primary "Sign in with your AURAK account". Staff access moved below it under Other Portal Access, and the Training Entity Supervisor is marked as an external user. The duplicate Workspaces section is gone, the FAQ subtitle is gone, six student FAQs replace the prototype ones, and the agreed three-column footer is in. A Become an AURAK Partner enquiry form posts to the portal and reaches ARISE under Program Configuration.
- **My Dashboard is a new page, and the journey is no longer doing two jobs.** The dashboard carries the welcome line, four summary tiles, up to five upcoming requirements with their dates and links, personal updates, ARISE announcements, quick links and a confidential Report a Concern route. The four summary tiles and the progress and updates panels came off the journey, so the split is real rather than a repeat. No form, no training content and no 16-week activity list appears on the dashboard.
- **Announcements and a notification bell.** ARISE creates, edits, publishes and removes announcements with optional start and end dates. The bell reads saved records: returned records, deadlines due or overdue, documents still missing on a started record, approvals, published schedule changes and live announcements. Nothing is emailed, and the panel says so.
- **The journey reads like the approved design.** Before Your Internship and During & Completing Your Internship; the four preparation groups unchanged; the agreed "Understanding your 16-week preparation plan" guide in its approved wording; and every activity now carrying a one-line purpose, its published date, its real status, who acts next, and one action: Start, Continue or View. Supervisor-led and ARISE-led work says so and is view-only for the student.
- **The eligibility application stops asking for what AURAK already holds.** Full name and AURAK email are written in from the student record and read-only, with a note saying where they came from. The application reference appears on the record and on My Applications & Documents. Draft save and resume are unchanged; one application per student, course and cycle is enforced in the database.
- **Dates now come from configuration, not from code.** New Cycle calendar in Program Configuration: applications open and close, preparation start, registration window and placement dates, per course and term. `deadline()` reads that table and nothing else, so an unconfigured date reads "to be published" instead of a guess. A new Activity deadlines page publishes a deadline, schedule, delivery format, responsible staff, required evidence and make-up route for each preparation requirement.
- **Reports.** Filter by cycle, School, programme, course and phase, preview the result and export seventeen columns of CSV carrying the official student ID, the application ID, approval status and timestamps.
- **Fixed:** a submit handler that returned a promise did not cancel the native form submit, so the partner enquiry, the self-placement request and the concern form could reload the page and lose their response. All three now prevent the default explicitly. A visually hidden table label inside a horizontally scrolled table widened the page on a phone.
- Not changed: form codes, field labels, stored answers, approval chains, eligibility rules and every existing workflow. The regression suite was re-run in full.

## My forms is the six manual forms (V1.17)

- My forms listed all 31 records for a student, which is where the "thirteen forms" impression came from. It now lists the six numbered Forms in the manual and nothing else. All six always appear, in manual order, so the page matches the manual even before a placement exists; the ones not yet created read "Not open yet". The search and status filters went with the long list.
- One line at the foot points to the journey for the logbook, weekly reports, attendance sheet and the other templates, so nothing became unreachable.
- Site supervisor is renamed Training Entity Supervisor across the code, the role picker and the seed data, matching the manual and the naming already used elsewhere in the app.

## Module lessons you walk through, and forms that ask plain questions (V1.16)

- Module pages were a wall of text that said the same thing twice: a paraphrased summary accordion, then the full lesson underneath. The paraphrase is gone, and the approved lesson text is now walked one section at a time, with numbered dots you can jump between, a Back and Next pair, and the reflection exercise waiting at the end of the last section. On screen at once: 536 words down to 221, and 2326 pixels down to 1334.
- The knowledge check asks one question at a time with a progress bar, keeps Submit disabled until all five are answered, and will not let you skip a question unanswered. Answers and explanations appear only after the attempt is submitted, as the training settings require. Pass mark, retakes, attempt history and the certificate are unchanged.
- Student-facing forms now ask a plain question instead of a record label: "What did you work on this week?" rather than "Activities and tasks", and "Where would you like to be placed? List up to three companies with a contact for each, or write 'please match me'" rather than "Preferred sites and contact details (or matching request)". 127 fields across the student forms carry one. Staff still see the record label, and the stored key for every answer is unchanged, so nothing already saved was orphaned.
- Removed static/readiness-guides.js. It held a paraphrase of the lesson that no longer appears anywhere, so the approved wording is now the only wording in the app.

## Pick-and-tick forms (V1.15)

Filling a form meant typing paragraphs into boxes where the manual already gives the answer options. This release turns every closed question in the manual into something you pick, tick or count.

- Every option list is taken from the manual word for word: Form 1 gender, semester and course code (from the programme table); Form 3 type of position, credits, required verified hours at 80 per credit, and all three site recommendations rather than two; Template 5 yes/partially/no progress questions and the three overall assessments; Form 6 repeat-intern, offer status, employment type and reason for no offer; Template 2 learning outcomes graded achieved, partially achieved or not achieved, and the eight-item end-of-placement checklist as ticks.
- Agreement and rating scales now render as the manual's own grid: one row per question, tick across, with the numbered legend the manual prints above it. Form 4 went from 24 stacked dropdowns to a 22-row grid and one written answer. Form 5's 24 criteria work the same way.
- Weekly attendance is four number boxes instead of one sentence, and hours completed this week are added up from the daily entries rather than typed, so the two can never disagree. The total is read-only and saves with the draft.
- Short answers such as a name, email or job title use a single-line box instead of a paragraph box.
- Across all forms: 133 free-text fields down to 117, and 155 pick, tick or number fields, so most of a form is now chosen rather than written.
- Form question wording updated to the manual v8 role names: Academic Supervisor and Training Entity Supervisor in place of the older titles.
- New test_forms.py, 24 checks, including that each option list matches the manual, that the grid fits without sideways scrolling, and that a calculated total and a ticked grid answer both survive a save and reload.

## Manual v8 vocabulary and a journey that shows only what is live (V1.14)

Stakeholders found the system overwhelming. Measured against the build, they were right: the student landing page ran 945 words, 4101 pixels and 48 headings, and All records opened with 60 rows and 121 links. This release cuts what a person meets at once and fixes the vocabulary that made the portal and the manual read as two different systems.

- Rebuilt on the Work Experience Training Manual for Undergraduates v8. That manual has no appendices: it has six Forms and six Templates. The portal had been labelling templates and ordinary steps as though they were forms, which is why a reviewer counted thirteen forms where the manual has six. Only the six Forms are called Forms now, the six Templates are named as Templates, and the twelve preparation and closeout steps are steps. All of them are required by the manual, so nothing was removed. NAMING_MAP.md carries the full mapping.
- Vocabulary matches the manual: ARISE in place of ACSD everywhere, including the seed data; "work experience training" in place of "internship" except in course titles and "pre-internship"; "During the placement" in place of "During Internship"; Training Entity and Training Entity Supervisor in place of host, employer and site supervisor.
- Pre-Internship now follows the manual's 16-week preparation period in four blocks (weeks 1 to 4, 5 to 8, 9 to 12, 13 to 16) with the student's own records grouped inside them. The 14-week INT 101 course timeline, which came from a different document and contributed 36 of the 48 headings on the landing page, moved to its own syllabus page.
- Every step card now opens only when it is live. Finished steps, steps that have not opened yet and steps sitting with someone else fold to one line that still expands. In Pre-Internship only the earliest unfinished block is open, because the manual's blocks run in order. Inside an open step, approved records fold into a single line.
- The eight weekly reports are one entry, as the manual has one Weekly Report template used eight times, showing the week you are on with the rest behind a fold.
- All records opens with counted filter chips (needs action, in review, returned, everything) and the 15 most urgent rows instead of 60.
- Measured result: student landing 945 to 347 words, 4101 to 1705 pixels, 48 to 11 headings. All records 871 to 330 words, 4083 to 1559 pixels, 121 to 31 links. Student mid-placement 735 to 581 words.
- Tests: test_student_names.py rewritten for Forms and Templates (26 checks). test_phases.py now checks the four manual blocks, that only one is open, and that the syllabus no longer sits on the journey.

## Student form names, refreshed Student journey and Program Configuration (V1.13)

- Student view now uses the manual's own titles instead of appendix and form numbering. "Appendix IX · Work experience logbook" reads "Work Experience Logbook", "Form 4 · Student evaluation" reads "Student Evaluation of Work Experience", and so on for Forms 1 to 6 and Appendices VIII to XIII. The form or appendix number stays beside each name as smaller supporting text, so a student can still quote it to ARISE. The full mapping, and the titles that need AURAK's confirmation, are in NAMING_MAP.md.
- The names are a display layer (new static/student-labels.js). Form codes, stored records, review rules and API payloads are unchanged, so existing drafts, submissions and returned corrections open exactly as before. Staff views keep the numbered labels; the number shown to students is the shared reference between the two.
- New names are applied on every Student surface: the status tiles, the next-action card, both phase tabs, every step card, My forms (including its search), the sidebar deadlines and recent updates, the surveys card, the record page heading and breadcrumb, and server-written lines such as "Awaiting ..." on a blocked step.
- Student journey rebuilt around four questions, in order: where you are, what is completed, what needs your attention, and the one best next action, which now has its own full-width card directly under the tiles. When more than one record is returned, the rest are listed under it with the reviewer's comment and a correct-and-resubmit button.
- Pre-Internship now shows the student's own steps first, in order (eligibility application, workshops and preparation records, training modules), each as a numbered step card matching During Internship. The INT 101 14-week timeline moved below them as course reference, clearly marked as separate from the portal requirements, with its detail still inside each week.
- Visual pass across the Student journey (new static/student-v13.css): AURAK maroon reserved for what needs the student, a deep AURAK blue for step markers and progress, white surfaces, roomier step cards, consistent icons, stronger returned-item styling, and phone and tablet layouts. All measured text passes WCAG AA contrast and every tab stop has a visible focus ring.
- Program Setup renamed Program Configuration across the Manager navigation, page titles, breadcrumbs, headings, buttons, the Manager home stage card and the embedded tools. It is now the third item in the Manager navigation. Routes (#/setup), database keys and configuration rules are unchanged.
- Tests: new test_student_names.py (26 checks). test_phases.py and test_journeys.py updated for the new status tiles and next-action card.

## Manager home, guided Program Configuration and online review package (V1.12)

- Manager home shows six stages (set up, prepare students, employers and opportunities, place students, monitor internships, complete and close) with status, counts and one next action. Counts link to filtered lists with matching totals (a new `cat` filter groups During Internship records by stage).
- Program setup is a four-step guided process (Program and dates, Eligibility, Opportunities, Review and activate) with Save draft, Back, Continue, required-field marking, a draft that can be resumed, and an impact explanation before activation. New file setup_wizard.py and static/setup.js. Activation writes to rule_versions, opportunities and opportunity_criteria like the existing screens. The only new storage is the setup_draft table (CREATE TABLE IF NOT EXISTS). The previous detailed tabs are under Advanced settings.
- Employer record separates approval checks from placement forms and labels employers approved before checklist tracking as Not on file (not a new decision).
- Online review package: review_server.py, review_gate.py (shared password, HTTP Basic, from the REVIEW_PASSWORD setting only), Dockerfile, render.yaml, build_review_package.py, DEPLOY_REVIEW.md. Prototype banner shown only on the hosted site. No local data, keys or uploads are included.
- Tests: new test_setup.py; test_hub.py and test_phases.py updated for the new Manager home.

## ARISE Manager workspace, employer checklist and student surveys (unreleased)

- Internship cohort now has three tabs (Pre-Internship, During Internship, Employers) with the same order: Needs your action, Needs follow-up, All records; clickable counts open filtered records; each record appears once in the action and follow-up lists. INT 101 detail moved behind View syllabus.
- New employer list and record with a checklist built from the existing employer approval workflow and placement forms. New Manager-session routes in employers.py read and write the same tables (host_checks, employers, employer_contacts, opportunities, placements); approval still requires the decision with all confirmations.
- Student Surveys section in During Internship using the existing Form 4 (draft, submit once, read-only afterwards). Added test_hub.py. No schema change.

## Pre-Internship and During Internship structure (unreleased, no data or workflow changes)

- Student and ARISE Manager views now use two main tabs: Pre-Internship, then During Internship. Student: summary strip (current stage, completed work, next action), INT 101 syllabus as a 14-week timeline with its actual groupings, the existing preparation checklist, and During Internship sections in natural order (placement, agreements, hours and progress, supervisor feedback, evaluations and completion). Manager: new Internship cohort page (now the manager's landing page) with review submissions, preparation status, support flags, placements, pending forms, progress concerns and completion items; Operations dashboard stays in the menu.
- INT 101 content comes from the syllabus (static/int101.js). No grades, results or Pass status are created or shown; the credit prerequisite is not enforced. No database change.
- Fixed duplicate click handlers when a journey page re-rendered. Updated test_journeys.py for the role-entry screen and added test_phases.py.

## Executive design refresh (visual layer only; no workflow changes)

- New executive design system: obsidian and warm slate neutrals, alabaster surfaces, AURAK crimson reserved for primary actions, the active item and key highlights, and gold hairlines for prestige accents. Display serif (Newsreader) with Hanken Grotesk body, falling back to Georgia and the system sans when offline. Tabular numerals on all metrics.
- Rebuilt landing page: obsidian stage with architectural grid, soft crimson glow, campus photograph, frosted sign-in panel, student journey rule, ruled workspace index and hairline partner wall. The single sign-on button is a simulated entry in this prototype; the role buttons and every route are unchanged.
- Re-skinned the shell, journey, dialogs, ARISE Operations dashboard (KPI tiles and charts), program setup tools and the workspace page through shared tokens (static/tokens.css) and static/theme-executive.css.
- Fixed the menu button showing on desktop. Tablet breakpoint at 900 px keeps the drawer navigation for iPad portrait.

## 0.21.2 · 24 November 2026

- Added eight more supplied logos (IBM, Julphar, Mashreq, Parsons, Halliburton, Wynn Al Marjan Island, Radisson, Ras Al Khaimah Airport) as local assets, bringing offline logo coverage to 28 of 30 organizations.
- Adjusted the logo cards for artwork supplied on full-color canvases while retaining the single unified wall and supplied campus photograph.
- RAK Ports and RAK Innovation City remain online artwork or in-card wordmark fallbacks until assets are provided.

## 0.21.1 · 24 November 2026

- Bundled 20 supplied organization logos as local image assets, so those cards work offline and retain the artwork exactly as provided.
- Kept the single unified partner wall, with online vector requests and in-card wordmarks for the ten logos not yet supplied. The campus photograph and all stakeholder workflows remain intact.

## 0.21.0 · 24 November 2026

- Merged supplied and AURAK-reported organizations into one “Our partners” logo wall; removed all captions, count, explanatory copy and the separate “Also recognized” subsection.
- Replaced small 128-pixel favicons with scalable SVG logo requests and larger responsive cards. In-card typographic marks remain when offline or a logo is unavailable. The supplied AURAK campus photograph is unchanged.
- Kept the prototype role routes, dashboard workflows and saved records intact.

## 0.20.1 · 24 November 2026

- Added a prominent “View partners” shortcut on the welcome page and a Partners link from every role workspace, so the section is findable without scrolling through the entire entry layout.
- Displayed the supplied AURAK campus image as an explicit image element with a less intrusive title gradient. Busted cached CSS, script and photo URLs after updating an existing installation.

## 0.20.0 · 24 November 2026

- Added a responsive “Our partners” area below the welcome screen with 22 supplied names (ENBD consolidated with Emirates NBD) and a separately sourced group of eight collaborators reported by AURAK.
- Online company favicons augment the local name marks. Names remain legible offline; public use requires approved full-resolution logo artwork and partnership review.

## 0.19.0 · 24 November 2026

- Added 22 searchable student FAQs based on the supplied AURAK Internship Manual v8. The support page covers application, preparation, eligibility, placement, paid work, overseas placements, hours, Ramadan, attendance, concerns and completion. Updated the Fall Form 1 planning date from 15 May to the manual's 15 March.
- Kept the existing self-placement and concern submission forms below the FAQs. The student journey links directly to this page.

## 0.18.1 · 24 November 2026

- Replaced the welcome screen's campus illustration with the AURAK photograph supplied for this release. Kept the title contrast overlay and responsive cover treatment.

## 0.18.0 · 24 November 2026

- Rebuilt the opening page with a full-width AURAK masthead, an illustrated campus feature, five role selectors and six functional workspace entry cards.
- Each entry uses the prototype role switch and opens the matching live dashboard. The existing student journey, manager queue, forms, records and saved data are unchanged.
- Added keyboard focus and narrow-screen layouts for the new entrance.

## 0.17.0 · 24 November 2026

Added a prominent five-role prototype entry screen before role-specific workspaces. Enlarged the student journey steps and renamed student-facing stages to Internship Opportunities, Progress and Completion Procedure. Replaced the five training videos with expandable, transcript-derived lesson cards, optional tab-local practice notes, full readings and unchanged quizzes. Existing approvals, records, roles and Start.bat remain intact.

## 0.16.0 · 22 November 2026

Portal redesign. One shell with role-based navigation replaces the nested panels. ARISE Operations (Plotly Dash) is rebuilt as a compact dashboard whose cards and charts open filtered records grouped as Needs action, Waiting on others and Completed, with overdue and blocked flags; its filters and list position survive opening a record. New focused Review queue puts evidence, submission, history and Approve or Return on one screen. Students follow Eligibility, Preparation, Placement, Internship and Completion with reviewer feedback beside each returned requirement. Forms open as pages, not dialogs. Employer, selection, content, rules and data tools move under Program setup. AURAK maroon and blue visual system, mobile layout and keyboard focus throughout. Evidence images and PDFs preview inline (validated types only). The Dash dashboard now refuses non-ARISE roles. Policy, data, records, approval rules, Start.bat and requirements are unchanged.

## 0.15.1 · 19 November 2026

Windows launcher stores the reusable virtual environment and pip temporary files under Local AppData, outside the OneDrive project path. Application files and saved records stay where they are.

## 0.15.0 · 19 November 2026

Plotly Dash on the existing Operations home; six actionable measures, chart and searchable cases. Case-specific role shortcuts. Passing a quiz now creates a draft for evidence verification. No existing decisions rewritten.

# 0.14.0 · One Internship Operations portal

The original ARISE command center opens first. Its sidebar opens the student workspace, review queue, searchable forms and training, and role dashboards without leaving the portal. The separate launchpad is no longer the entry point.

# 0.13.0 · ARISE Operations first page

Added one home page for operations tools, the searchable form and lesson directory, and role dashboards. Form shortcuts open the owner role and a case with the form available. Every workspace links back home.

# 0.12.0 · Career Preparation landing page

Students start on Career Preparation, with direct links to the existing training modules and preparation forms, live progress, and a tab for the full internship journey. Staff and supervisor workspaces retain their existing starting views.

# 0.11.0 · Internship Readiness videos

Added a narrated offline video with English captions and a transcript to each of the five modules. Videos are optional study aids. Reading, assessment sequence, and certificate rules are unchanged.

# 0.10.0 · Internship Readiness training

Added all five supplied reading lessons, reflection prompts, scored quizzes, retakes and attempt history, sequence rules, records for ARISE and a printable certificate. Module passes update internship preparation automatically.

# 0.9.0 · Stakeholder progress dashboard

Students see five stages, approvals, next actions and correction comments. ARISE Staff and Managers see the cohort case tracker; managers can go straight into a pending review. Other roles share the same stage view. Existing forms and demo data are retained.

# 0.8.0 · Prototype Explorer

No-key local launcher, stakeholder switching, ARISE Staff schedule publishing, isolated synthetic reset, review handoffs, stage previews, overview and guided tour. Original data remains separate.

# 0.7.0 · Digital case file and role workspaces

Additive database changes; original v0.6 records are retained. Added Forms 1–6 and supporting appendices, scoped actor access, printable approved records, signed preparation, simulated notices and course/term plans. ARISE operations are manager-only. See README.md for upgrade steps and policy decisions.

# Release history

## 0.6.0 — 2026-11-19

- Added ARISE Manager local sessions and manager-only final validation with documented checks, reasons and decision history.
- Evidence now reaches the manager as pending; automatic flags do not decide authenticity.
- Added employer acceptance criteria, academic suitability recording, contact history and placement distribution.
- Added role-specific eligibility and student-secured request review/conversion to a private placement role.
- Added approved learning/video resources, knowledge checks, protected evidence uploads and major-level preparation coverage.
- Added eight-week plans and reports synchronized to verified daily attendance.
- Added concerns, corrective actions, feedback, dissatisfaction follow-up and employment-offer recording.
- Added deduplicated reminder outbox, weekly advisor summaries, deadline/document/evaluation requests and opt-in SMTP delivery.
- Added cohort/effective-date rule history and placement requirement snapshots. Database snapshots include uploaded evidence.
- Existing attendance wording and CGPA/cut-off/seat-allocation rules retained.
- Local pilot only; student/host/faculty identity and institutional integrations remain deployment work.


## 0.5.1 — 2026-11-16

- Install `tzdata` in the portal's own virtual environment via `Start.bat` and verify `Asia/Dubai` before starting the server. This fixes the Windows demo-load error.

## 0.5.0 — 2026-11-16

- Reorganized student and ARISE screens into guided workspaces.
- Added a Windows double-click launcher and version display.
- Added downloadable point-in-time database snapshots for local recovery and review.
- Retained AURAK manual-derived eligibility, preparation, selection, clearance and assessment rules.

## 0.4.0 — 2026-11-16

- Introduced controlled-source validation for preparation records and blocked invented references.

## 0.3.0 — 2026-11-16

- Added the student preparation roadmap and pre-selection verification workspace.

## 0.2.0 — 2026-11-16

- Added AURAK branding and the executive operations overview.

## 0.1.0 — 2026-11-16

- Initial Excel-backed local workflow demonstration.
