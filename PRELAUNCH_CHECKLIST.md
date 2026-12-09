# Prelaunch checklist · V1.18.0

Every row of **Internship Portal Requirements - Prelaunch.xlsx**, mapped to the feature it touched,
the change made, and the automated check that proves it. Run the checks with:

```
python test_prelaunch.py http://127.0.0.1:8000
```

The run prints one line per requirement and ends `70 / 70`. Screenshots land in `shots/`.
Supporting regression suites: `test_campus.py`, `test_explorer.py`, `test_forms.py`,
`test_phases.py`, `test_hub.py`, `test_journeys.py`, `test_student_names.py`, `test_setup.py`,
`test_workflow.py`, `test_insights.py`.

Status words used below:
**Done** the requirement is met in this release and a check proves it ·
**Done, dependency open** the portal side is finished and a named integration is still missing ·
**Flagged** a conflict with the approved manual that AURAK decides before anything changes.

---

## Homepage

| # | Requirement | Current feature | Change made | Proof | Status |
|---|---|---|---|---|---|
| 1 | Student-focused language | Welcome page led with "Work experience, governed with clarity", written for an administrator | Rebuilt to the supplied banner: "Start Your Internship Journey", with the student-facing supporting line, the campus image, the AURAK wordmark, the tagline and "View partners" | `row 1 · homepage speaks to the student`, `row 1 · student-focused supporting line` | Done |
| 2 | One student sign-in; staff secondary; Training Entity Supervisor marked external | Five equal role buttons under "Access the portal" | One primary "Sign in with your AURAK account". Staff sit below under "Other Portal Access"; the Training Entity Supervisor row carries an "External user" tag | `row 2 · one prominent student sign-in`, `row 2 · staff access is secondary`, `row 2 · Training Entity Supervisor marked as an external user` | Done, dependency open (SSO) |
| 3 | Remove the duplicate Workspaces area | A "Workspaces" section repeated the same six role entry points further down the page | Section removed with its six destination cards | `row 3 · duplicate Workspaces area removed` | Done |
| 4 | Become an AURAK Partner enquiry form | No route for an organisation to make contact | New section with a seven-field enquiry form. Posts to `/campus/partner-enquiry`, stored in `partner_enquiry` with the routed contact, and readable by ARISE under Program Configuration → Partner enquiries | `row 4 · Become an AURAK Partner form is present`, `row 4 · enquiry is accepted and routed`, `row 4 · the homepage enquiry reaches ARISE` | Done, dependency open (mailbox) |
| 5 | Remove the FAQ subtitle; agreed footer | FAQ carried the subtitle "The basics, in a few lines"; the page ended in a one-line colophon | Subtitle removed. Three-column footer added: ARISE, Quick Links (guidelines, important dates, FAQs, become a partner) and Need Help? (contact, location, hours, technical support), plus the copyright bar | `row 5 · FAQ subtitle removed`, `row 5 · agreed footer groups present` | Done, dependency open (contact content) |

## My Dashboard

| # | Requirement | Current feature | Change made | Proof | Status |
|---|---|---|---|---|---|
| 6 | Welcome, first name; programme, course, term | Student landed on the journey with a record heading | New **My Dashboard** page, first in the student navigation, opening with "Welcome, Sara" and the programme, course and term from the student record | `row 6 · Welcome, [first name]`, `row 6 · programme, course and upcoming term` | Done, dependency open (SIS) |
| 7 | Dashboard separate from the journey; summary, not duplicate forms | One page carried the summary, the next action, every form and the 16-week list | Dashboard carries the summary and links only. The forms, training content and 16-week activity list stay on My Internship Journey. The four summary tiles were removed from the journey so the split is real, not a repeat | `row 7 · dashboard and journey are separate destinations`, `row 7 · no forms, no training content and no 16-week activity list on the dashboard` | Done |
| 8 | Current phase, completed requirements, pending actions, from the actual recorded status | Phase was shown, progress was per stage | Four tiles: current phase with its preparation group, 16-week progress counted from the configured preparation start, next key date, and records approved. All read the student's saved records | `row 8 · current phase and preparation progress from the saved record`, `row 8 · completed requirements shown` | Done |
| 9 | Upcoming and overdue requirements with dates, status and links | The journey listed everything at once | Up to five requirements, returned ones first, then overdue, then dated, each with status, any missing documents, the published date and a link to that activity. An overdue count sits in the card head | `row 9 · upcoming requirements carry their published date`, `row 9 · each requirement links to its own activity` | Done |
| 10 | ARISE can create, edit, publish and remove announcements, with optional start and end dates | No announcement feature | `campus_announcement` table, with create, edit, publish, unpublish and remove under Program Configuration → Announcements. Optional start and end dates decide when a published announcement is live | `row 10 · a published announcement reaches the dashboard`, `row 10 · ARISE can create and publish an announcement`, `row 10 · ARISE can remove an announcement` | Done |
| 11 | Notify students of deadlines, missing documents, decisions and schedule changes; notification bell | Decisions appeared only next to the record | Bell in the top bar with a count, opening a list built from saved records: returned records, deadlines due or overdue, documents still missing on a started record, approvals, published schedule changes and live announcements. The panel states that email and SMS delivery is not connected | `row 11 · notification bell shows a count`, `row 11 · delivery is clearly labelled as not connected` | Done, dependency open (delivery) |
| 12 | Links to journey, training, forms, FAQs, support, plus a confidential Report a Concern | Support page held the concern form | Quick links block to the journey, Find an Internship, Career Preparation, My Applications & Documents, Important Dates and the FAQs. Help and support block with Contact ARISE, FAQs and Report a Concern, which opens the confidential form on the dashboard | `row 12 · quick links…`, `row 12 · confidential Report a Concern route`, `row 12 · a concern is recorded` | Done |

## My Internship Journey

| # | Requirement | Current feature | Change made | Proof | Status |
|---|---|---|---|---|---|
| 13 | The agreed expandable 16-week guide | A shorter "How the 16 weeks work" note in our own words | Replaced with the agreed text: the credit and registration position, the six things to complete, the three sources of support, and the School Dean route for an adjusted schedule. Titled "Understanding your 16-week preparation plan". The 14-week INT 101 syllabus stays off this page | `row 13 · the agreed expandable guide`, `row 13 · guide states the credit and registration position`, `row 13 · guide carries the agreed wording`, `row 13 · the 14-week INT 101 syllabus is kept out` | Done |
| 14 | Each activity: purpose, due date, status, responsible party, one action | Rows showed the name, status, deadline, uploads and reviewers | Every row now carries a one-line purpose, the published date or "Published plan", the real status, who acts next, and exactly one action: Start, Continue or View. Supervisor-led and ARISE-led work says so and is view-only for the student. The two areas are named "Before Your Internship" and "During & Completing Your Internship", and the preparation sequence keeps the four design groups | `row 14 · the two agreed areas`, `row 14 · four preparation groups`, `row 14 · every activity states its purpose`, `row 14 · one action per activity`, `row 14 · every activity shows its actual status`, `row 14 · published due dates are shown`, `row 14 · supervisor and employer forms are view-only` | Done |

**Razan's point about eleven steps.** The preparation period already collapses to four groups, only the earliest unfinished one open. This release took the four summary tiles and the progress and updates panels off the journey, because the dashboard now carries them, and put a one-line purpose on each row in place of the longer repeated instructions. Mandatory requirements, approval chains and the five training modules with their assessments are unchanged.

## Eligibility application (Form 1)

| # | Requirement | Current feature | Change made | Proof | Status |
|---|---|---|---|---|---|
| 15 | Autofill name, ID, email, School and programme; name and ID read-only | The student typed their full name and AURAK email | Full name and AURAK email are written in from the student record and rendered read-only, with a note saying where they come from. Student ID, School, programme, course and term appear in the record header, taken from the same record and not editable anywhere in the form | `row 15 · full name populated from the student record`, `row 15 · official student email populated`, `row 15 · the populated identity fields are read-only`, `row 15 · student ID, School and programme shown` | Done, dependency open (SIS) |
| 16 | Save as draft; prevent duplicate applications; unique ID | Drafts already saved; no visible application reference | Draft save and resume kept and tested. The application reference `WE-<cycle><year>-<course>-<student ID>` appears in the record header and on My Applications & Documents. One case per student, course and cycle is enforced by a unique key in the database, so a second application for the same three cannot be created | `row 16 · the application carries a unique ID`, `row 16 · a draft saves and resumes`, `row 16 · one eligibility application definition per student, course and cycle` | Done |
| 17 | Route to the Academic Supervisor and School Coordinator; ARISE tracks approvals, documents and timestamps | Routed Academic advisor → School coordinator → ARISE Manager, with every decision and upload stamped | Routing left unchanged. The route is shown on the record and every decision carries a role, a name and a timestamp; the report export carries the submission and decision timestamps | `row 17 · the written confirmation route is shown and tracked`, `row 20 · the CSV carries approval status and timestamps` | **Flagged** · see conflict A |

## ARISE configuration and reporting

| # | Requirement | Current feature | Change made | Proof | Status |
|---|---|---|---|---|---|
| 18 | Program Configuration third in the Manager navigation; configurable cycle dates | Program Configuration was already third. Dates were partly computed in the code | New **Cycle calendar**: applications open and close, preparation start, registration window and placement dates, per course and term, stored in `campus_cycle`. `deadline()` in campus.py now reads that table and nothing else, so no student date comes from a figure written into the code. An unset date reads "to be published" rather than a guess | `row 18 · Program Configuration stays third`, `row 18 · every cycle date is configurable`, `row 18 · the cycle saves without error` | Done |
| 19 | Publish workshops, modules, delivery formats, responsible staff, evidence, criteria and deadlines; student views follow the configuration | Per-activity plans existed only inside a record, one case at a time | New **Activity deadlines** page: every preparation requirement for a cycle, each with a deadline, the schedule, venue, delivery format, responsible staff and required evidence, and the approved make-up route. Changing the cycle changes what the student sees | `row 19 · each preparation activity can be published`, `row 19 · the student date follows the configuration, not the code` | Done |
| 20 | Report export by cycle, School, programme, course and status, with official IDs, a unique application ID, timestamps and approval status | Eligibility export existed under Advanced settings only | New **Reports** page with the five filters, a live preview and a CSV export. Seventeen columns including `application_id`, `student_id`, `cycle`, `school`, `programme`, `course`, `eligibility`, `phase`, `form1_status`, `form1_submitted`, `form1_decided`, `clearance` and `exported_at` | `row 20 · export filters…`, `row 20 · rows carry the official student ID and a unique application ID`, `row 20 · the CSV carries approval status and timestamps` | Done |

## Verification (brief section 6)

| Check | Proof | Status |
|---|---|---|
| New student signs in, sees a clean dashboard, opens the journey | `row 6`, `row 7`, `row 14` blocks | Done |
| Saves and submits an eligibility draft | `row 16 · a draft saves and resumes`; full submit-to-approval path in `test_campus.py` | Done |
| Avoids a duplicate submission | `row 16 · one eligibility application definition per student, course and cycle` | Done |
| Receives academic decisions | `test_campus.py`, `test_explorer.py` return and approve paths; dashboard notifications | Done |
| Completes preparation and sees the correct next action | `test_phases.py`, `test_journeys.py`, and the next-action card on the journey | Done |
| ARISE configuration, announcements, notification triggers, report export | rows 10, 11, 18, 19, 20 | Done |
| Supervisor and external-user routes | `test_campus.py` runs eight independent role sessions including the Training Entity Supervisor | Done |
| Desktop, tablet and phone | `verify · desktop/tablet/phone … no horizontal overflow` across four student pages, 1280 / 834 / 390 wide | Done |
| Keyboard navigation | `verify · dashboard controls are reachable in the tab order`; skip link, focus ring and `aria-current` unchanged | Done |
| Existing workflows and saved data preserved | Full regression suite re-run; form codes, field labels and stored answers unchanged | Done |
| Start.bat on Windows | No Windows environment available in this session | **Unverified** |

---

## Launch blockers

These are integrations, not portal work. Nothing in the portal claims any of them is live.

1. **AURAK single sign-on.** Clicking "Sign in with your AURAK account" states plainly that SSO is not connected and offers a prototype entry. The role switcher stays for demonstrations and is labelled "Prototype" in the top bar. An approved external-user method for the Training Entity Supervisor is part of the same piece of work.
2. **Student information system.** Full name, student ID, official email, School and programme should come from the SIS. Today they come from the `students` table and a `student_directory` table whose every row is marked `Synthetic demo directory`. Integration point: `portal_api.DIRECTORY` and the `student_directory` table, read in `campus.py` where Form 1 is opened. Nothing is guessed: a field with no verified value stays empty.
3. **Notification delivery.** The bell and the dashboard read saved records. No email, SMS or push is sent, and the panel says so.
4. **Partner enquiry mailbox.** Enquiries are stored with `routed_to = arise.partnerships@aurak.ac.ae` and shown to ARISE in the portal. Delivery to that mailbox is not connected, and the page says so.
5. **Approval routing to named staff accounts.** Decisions are recorded against a role. Routing to a specific named Academic Supervisor or School Coordinator needs the staff directory.
6. **Footer contact content.** The mailbox, office location, opening hours and technical support route read "ARISE to confirm" until ARISE supplies them.
7. **EUMS course registration.** Unchanged: the portal records clearance and registration status, the Registrar's system performs registration.
8. **Start.bat on Windows.** Not verified in this session.

## Conflicts for AURAK to decide

**A · Who confirms academic eligibility.** Tracker row 17 asks for the **Academic Supervisor** and the School Coordinator. The approved manual and the current configuration route the eligibility application to the **Academic Advisor**, then the School Coordinator, then ARISE, which also matches the catalog rule quoted in the FAQs. The routing was not changed. If AURAK confirms the tracker wording, the change is one line in `catalogue.py` (`D['FORM1']['review']`) plus the FAQ text.

**B · Who owns the site visit.** Carried over from V1.17 and still open: manual v8 assigns the initial site visit to the Academic Supervisor in one place and to the Academic Advisor in another. The supplied journey design says "Academic Supervisor records findings".

**C · INT 101.** The manual says the 16-week preparation carries no academic credit, while an INT 101 syllabus of 14 weeks exists separately. This release keeps them apart, as the brief asks, and the portal records no INT 101 result. AURAK confirms whether INT 101 remains a separate course.

**D · Footer and FAQ content.** The six homepage FAQs were rewritten for students. ARISE confirms the wording, and supplies the guidelines and calendar links that the footer points at.

## Optional improvements, after go-live

- Per-School and per-programme cycle calendars, rather than one calendar per course and term.
- Announcements targeted at a cycle, School or phase rather than all students.
- A saved-view and scheduled-email version of the report export.
- A student-facing timeline view of Important Dates once more than one cycle is configured.
- Practice questions inside the training modules. Not started: this would mean content outside AURAK's approved materials, so it waits for approved content.
