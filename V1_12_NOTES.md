# V1.12: what works, what is simulated, what needs AURAK confirmation

## Works (tested)
- Manager home with six stages, status, counts and one next action each; every count opens a list with the same number of records.
- Guided Program Setup (4 steps) with Save draft, resume, Back, Continue, required-field marking, review page, impact explanation and activation through the existing rules, opportunities and role-requirement tables.
- Employer record split into approval checks and placement forms; employers approved before checklist tracking are labelled "Not on file", not as a new decision.
- All earlier journeys: student Pre-Internship and During Internship, surveys (Form 4 only), review, return and correction, selection, clearance, signed forms through closeout, Operations dashboard. Existing suites test_hub, test_phases, test_journeys, test_workflow, test_campus, test_insights and test_explorer pass; new test_setup passes (20 checks including keyboard, tablet and phone overflow).
- Review package builds clean (no local database, keys or uploads) and its password gate was tested locally with uvicorn.

## Simulated
- Role switching and single sign-on (a role picker, not real accounts).
- Email, signatures, EUMS registration and grade posting.
- The online site's data is invented and resets on restart.

## Not tested
- The Docker build and the live Render site (no Docker or hosting account in the build environment). The site is not live until you complete DEPLOY_REVIEW.md and open the link.
- Real Manager sign-in through the university directory.

## Needs AURAK policy confirmation
- Who may activate or change program setup, and whether a second approver is required.
- Whether a rule change may take effect on a past date (the screen accepts any date; selection always re-checks current eligibility).
- How to document employers approved before checklist tracking (who supplies the missing evidence, and by when).
- Whether a new role can be approved by the Manager alone when the employer is already approved.
- INT 101: the credit prerequisite is shown but not enforced; Pass at 60% is noted but no grades or Pass status are held.
- Form 4 is the only verified survey. No extra survey questions were supplied, so none were added.
- Whether the free review site may hold even invented AURAK branding and wording outside the university network.
