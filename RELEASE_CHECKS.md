## V1.18 checks

- New suite `test_prelaunch.py`: 70 checks, one block per row of the prelaunch tracker, plus desktop, tablet, phone and keyboard checks. It prints the row number with each assertion, so the run is the evidence column of `PRELAUNCH_CHECKLIST.md`.
- All existing suites pass: test_phases, test_hub, test_setup, test_journeys, test_student_names, test_forms, test_workflow, test_campus, test_insights, test_explorer. Four of them were updated for the new structure, not weakened: the homepage selector changed from `.stage` to `.hero-band`, the student role now lands on My Dashboard so the journey suites navigate there explicitly, and the four summary tiles are asserted on the dashboard instead of the journey.
- Checked by hand in the browser: the partner enquiry submits and appears under Program Configuration, an announcement reaches the student dashboard and disappears when removed, changing the application close date in the Cycle calendar changes the date on the student dashboard and the journey, and an existing Form 1 draft still opens with its saved values after the identity fields became read-only.
- Not tested here: Windows Start.bat, screen readers, Edge and Safari, the Docker build and the hosted site. AURAK single sign-on, the student information system, notification delivery and the partner mailbox are not connected, and the portal states that on screen rather than simulating success.

## V1.17 checks

- All suites pass: test_phases, test_hub, test_setup, test_journeys, test_student_names, test_forms, test_workflow, test_campus, test_insights, test_explorer.
- Checked in the browser for a new applicant and a student on placement: My forms shows exactly six rows in manual order in both cases, and no page mentions the old Site supervisor name.

## V1.16 checks

- All suites pass: test_phases, test_hub, test_setup, test_journeys, test_student_names, test_forms, test_workflow, test_campus, test_insights, test_explorer.
- test_journeys.py now walks the module the way a student does: it checks that the lesson shows one section at a time, that no explanation appears before the attempt, answers the five questions one at a time, submits, and then opens the results fold to confirm the explanations appear.
- Checked by hand in the browser: the lesson stepper moves forward and back and by dot, the last Next jumps to the check, the check refuses to advance past an unanswered question, Submit stays disabled until all five are answered, and a saved weekly report keeps its value after the field wording changed.
- Not tested here: Windows Start.bat, screen readers, Edge and Safari, the Docker build and the hosted site.

## V1.15 checks

- All suites pass against a disposable copy: test_phases, test_hub, test_setup (20/20), test_journeys, test_student_names (26/26), test_forms (24/24), plus test_workflow, test_campus, test_insights and test_explorer.
- test_forms.py checks each option list against the manual, that no form asks for more free text than before, that the agreement grid carries the numbered legend and fits without sideways scrolling, that weekly hours are calculated from the daily entries (09:00 to 17:30 less 30 minutes gives 8) and cannot be typed over, and that both a calculated total and a ticked grid answer survive save and reload.
- Field mix across all forms: 117 free text, 107 choice, 33 number, 15 tick, 11 date, 9 timesheet, 8 single line, 5 score.
- Not tested here: Windows Start.bat, screen readers, Edge and Safari, the Docker build and the hosted site.

## V1.14 checks

- All browser suites pass against a disposable copy: test_phases, test_hub, test_setup (20/20), test_journeys, test_student_names (26/26). Python suites pass: test_workflow, test_campus, test_insights, test_explorer.
- test_student_names.py rewritten for the manual v8 vocabulary: every row's displayed name is matched against the form code in its own link, "Appendix" and "ACSD" no longer appear on any student surface, a renamed row opens the record it names, the record page heading and breadcrumb use the manual name with its Form or Template number, and a draft saves and reopens on a renamed record.
- test_phases.py checks the four manual blocks in order (weeks 1 to 4, 5 to 8, 9 to 12, 13 to 16), that only the earliest unfinished block is open, that the folded explanation of the 16 weeks is present, and that INT 101 no longer appears on the student journey.
- Density measured before and after on the same build: student landing 945 to 347 words, 4101 to 1705 px, 48 to 11 headings; All records 871 to 330 words, 4083 to 1559 px, 60 to 15 rows, 121 to 31 links; student mid-placement 735 to 581 words, 3414 to 2619 px.
- Seed database migrated: every stored ACSD value, including audit text and simulated email recipients, now reads ARISE. Verified zero remaining matches.
- Not tested here: Windows Start.bat, screen readers, Edge and Safari, the Docker build and the hosted site.

## V1.13 checks

- test_student_names.py (26 checks, headless Chromium against a disposable copy): every student row shows the manual name with its form or appendix number and matches the form code in its own link; the old appendix-style labels are gone from the journey, My forms, FAQs and training; a renamed row opens the record it names; the record page heading, its supporting number and its breadcrumb use the new name; a draft saves and reopens on a renamed form; a returned record leads the next action with the reviewer comment and flags the attention tile; four status tiles in order with exactly one next-action card and both phase tabs; Program Configuration is third in the Manager navigation, opens the guided configuration, and no "Program setup" text remains; no horizontal overflow at 1440, 834 and 390 px; no page errors.
- Contrast and keyboard: all measured Student journey text passes WCAG AA (lowest measured ratio 6.03:1 on supporting text), and every one of the first 14 tab stops on My journey has a visible focus ring.
- test_phases.py, test_hub.py, test_setup.py, test_journeys.py, test_workflow.py, test_campus.py, test_insights.py, test_explorer.py all pass. test_phases.py and test_journeys.py were updated for the four status tiles and the next-action card.
- Not tested here: Windows Start.bat, screen readers, Edge and Safari, the Docker build and the hosted Render site.

## 0.21.2 verification

Twenty-eight supplied partner PNGs have local paths and file-integrity checks. The unchanged student, ARISE and supervisor workflows pass their existing tests. RAK Ports and RAK Innovation City still use online vector artwork or an in-card wordmark. Some supplied assets have limited source resolution; replacing those with official vector artwork is recommended for large-format display. Windows Start.bat, full browser visual review and screen readers remain unverified.

## 0.21.1 verification

Twenty supplied partner PNGs have local paths and basic file integrity checks. The unchanged student, ARISE and supervisor workflows pass their existing tests. Ten remaining logos rely on online vector artwork or an in-card wordmark; some supplied assets are small and should be replaced for public release. Windows Start.bat and screen readers remain unverified.

## 0.21.0 verification

Unified logo wall, no second partner group or separate labels, retained campus image, and unchanged stakeholder routes are checked by the automated explorer and UI checks. Remote vector logos require internet and source coverage; official licensed assets are still needed before public release. Windows Start.bat and screen readers remain unverified.

## Manager workspace, employers and surveys verification

test_hub.py (headless Chromium, disposable copy, synthetic data) checks: three tabs with identical section order; every count opens a filtered list with the same number of records; Manager returns a submission, student corrects and resubmits; employer checklist worked item by item with no automatic approval and a decision that needs all confirmations; opportunity and placement actions open; incomplete employers in follow-up; student survey draft, resume, single submission and Manager visibility; keyboard use of tabs and counts; no horizontal overflow on desktop, iPad landscape and portrait, and phone.

## Pre-Internship and During Internship verification

test_phases.py (headless Chromium, synthetic data, disposable copy) checks: two tabs for Student and ARISE Manager; the eight INT 101 week groupings in order; absence of invented rules, grades and Pass status; links to the CV record and training module; the five During Internship sections; manager review, student record and placement items opening existing actions; Operations, supervisor and staff views still reachable. test_journeys.py and the earlier suites also pass. Windows Start.bat and screen readers remain unverified.

## 0.20.1 verification

Role-entry screen, five large student steps, renamed labels and five lesson guides are checked by the automated explorer and UI checks. Full flow checks run in disposable copies; Windows Start.bat and screen readers remain unverified.

## 0.16.0 verification

Run in headless Chromium on Linux with synthetic data: the three acceptance journeys (student next step, evidence and quiz; manager return, student correction and resubmission, manager approval; KPI to record and back with filter and scroll kept), role boundaries for every role, desktop 1440 px and mobile 390 px screens, keyboard focus. test_campus, test_workflow, test_explorer, test_insights and test_ui.cjs pass. Not verified: Windows execution of Start.bat, real-browser PDF preview (headless Chromium has no PDF viewer), assistive-technology testing with a screen reader, Edge and Safari.



## V1.12 checks
- test_setup.py: six stages, required-field blocking, draft save and resume, rule change needs date and reason, activation confirmation, new opportunity, employer record split and historic label, keyboard, tablet and phone overflow.
- test_hub.py, test_phases.py, test_journeys.py, test_workflow.py, test_campus.py, test_insights.py, test_explorer.py all pass.
- Review package built with build_review_package.py contains no *.sqlite other than fixtures/starting.sqlite, no *.key, no uploads. Gate returns 401 without or with a wrong password and for every path when REVIEW_PASSWORD is empty; /healthz is open.
- Not tested here: the Docker build and the live Render site (no Docker or hosting account in the build environment).
