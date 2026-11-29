# V1.13: what works, what is simulated, what needs AURAK confirmation

## Works (tested)
- Student labels use the AURAK Work Experience Manual's own titles, with the form or appendix number as smaller supporting text next to each name. One name per item, used on every Student surface: status tiles, next action, both phase tabs, every step card, My forms and its search, sidebar deadlines and recent updates, the surveys card, the record page heading and breadcrumb, and server-written lines such as "Awaiting ...".
- Each renamed row was checked against the form code in its own link, so a name can never point at the wrong form. Drafts, submissions, reviews and returned corrections still work on the renamed forms: a draft saved on "Weekly Report · Week 1" reopens with its answers, and a Manager return shows the comment next to the student's record under the new name.
- Student journey leads with where you are, what is completed, what needs your attention and the one best next action, which has its own full-width card. Extra returned records are listed under it with their comments.
- Pre-Internship shows the student's own steps first, in order, as numbered cards matching During Internship. The INT 101 timeline sits below them as course reference, with detail inside each week rather than on the main journey.
- Desktop, tablet and phone layouts have no horizontal overflow. All measured text passes WCAG AA contrast and every tab stop on My journey has a visible focus ring.
- Program Setup is renamed Program Configuration everywhere in the Manager interface and is the third navigation item. Its routes, database keys and configuration rules are unchanged, and the guided four-step flow and Advanced settings still work.
- All earlier journeys still pass: test_phases, test_hub, test_setup, test_journeys, test_workflow, test_campus, test_insights, test_explorer, plus the new test_student_names (26 checks).

## How the renaming was done
- The new names come from the appendix headings in `manual_templates.json`, which carry the manual's own wording. They were not invented.
- The names are a display layer (`static/student-labels.js`). Form codes (FORM1, F2, F3, F4, F5, F6, LOG, WEEK1 to WEEK8, VISIT, HOURS, FINAL, THANKS), stored records, review rules and API payloads are untouched, so nothing in the database had to change and old submissions open normally.
- Staff views keep the numbered labels, because staff work from the numbered forms. The number shown beside each student-facing name is the shared reference between the two views.

## Simulated
- Role switching and single sign-on (a role picker, not real accounts).
- Email, signatures, EUMS registration and grade posting.
- The online review site's data is invented and resets on restart.

## Not tested
- Windows Start.bat, screen readers, Edge and Safari.
- The Docker build and the hosted site from this build environment.

## Needs AURAK confirmation (naming)
1. **Form 3.** The manual title is "Site Confirmation Form (Site Confirmation, Training Plan and Site Safety Confirmation)". The parenthetical is too long for a step card, so the display label is "Site Confirmation Form".
2. **Form 5.** The manual title ends in "Form". The trailing word was dropped: "Work Experience Performance Assessment".
3. **Appendix VIII.** The manual calls it a "Sample Letter of Appreciation" because it prints a template. The student writes a real letter, so the label is "Letter of Appreciation".
4. **Form 1.** The full title is "Work Experience Confirmation of Eligibility Application". The leading "Work Experience" was dropped for length.
5. **Appendix VII.** Not present in the bundled manual extracts and not referenced anywhere in the application. Confirm what it is and whether the portal should point to it.
6. **Weekly reports.** One Appendix X form is used eight times and is shown as "Weekly Report · Week N". Confirm that this matches what supervisors expect to receive.

## Needs AURAK policy confirmation (carried forward from V1.12)
- Who may activate or change the program configuration, and whether a second approver is required.
- Whether a rule change may take effect on a past date.
- How to document employers approved before checklist tracking.
- Whether a new role can be approved by the Manager alone when the employer is already approved.
- INT 101: the credit prerequisite is shown but not enforced; Pass at 60% is noted but no grades or Pass status are held.
- Form 4 is the only verified student survey. No extra survey questions were supplied, so none were added.
