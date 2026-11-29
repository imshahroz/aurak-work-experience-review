"""Browser checks for the Pre-Internship / During Internship structure (Student and ARISE Manager) and the INT 101 syllabus boundaries.
Usage: python test_phases.py http://127.0.0.1:8000   (run against a DISPOSABLE copy of the app)"""
import sys,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
B=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8000'
SHOTS=Path(os.environ.get('SHOTS','shots'));SHOTS.mkdir(exist_ok=True)
WEEKS=['Week 1','Week 2','Week 3','Weeks 4–5','Week 6','Weeks 7–10','Weeks 11–12','Weeks 13–14']
def role(pg,r):pg.select_option('#role',r);pg.wait_for_timeout(1500)
def case(pg,sid):pg.select_option('#case-pick',value=str({'DEMO001':1,'DEMO002':2,'DEMO003':3,'DEMO004':4}[sid]));pg.wait_for_timeout(1500)
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_context(viewport={'width':1440,'height':900}).new_page()
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/#/journey');pg.wait_for_timeout(2500)
    # ---- Student, new applicant: Pre-Internship is the default tab ----
    role(pg,'Student');case(pg,'DEMO002')
    tabs=pg.locator('.phase-tabs a');assert tabs.count()==2
    assert 'Pre-Internship' in tabs.nth(0).inner_text() and 'During the placement' in tabs.nth(1).inner_text()
    assert tabs.nth(0).get_attribute('aria-current')=='page'
    tiles=pg.locator('.sumtile');assert tiles.count()==4
    for i,t in enumerate(['WHERE YOU ARE','COMPLETED','NEEDS YOUR ATTENTION','WAITING ON OTHERS']):assert t in tiles.nth(i).inner_text().upper(),tiles.nth(i).inner_text()
    nxt=pg.locator('#next-action')                                            # the one best next action, by its manual name and number
    expect(nxt).to_contain_text('Confirmation of Eligibility Application');expect(nxt).to_contain_text('Form 1')
    assert 'Appendix' not in pg.inner_text('body')                            # the manual has Forms and Templates, no appendices
    # Pre-Internship follows the manual's 16 weeks in four blocks, and only the live block is open
    blocks=[x.strip().lower() for x in pg.locator('#sec-portal .dsec-n').all_inner_texts()]
    assert blocks==['weeks 1 to 4','weeks 5 to 8','weeks 9 to 12','weeks 13 to 16'],blocks
    assert pg.locator('#sec-portal .dsec.live').count()==1,'only the earliest unfinished block is open'
    assert pg.locator('#sec-about-prep').count()==1                           # the manual's explanation, folded away
    page=pg.inner_text('body')
    for bad in ['one hour per week','three opportunities','Passed','Pass —']:assert bad not in page,bad
    assert 'INT 101' not in page, 'the course syllabus no longer crowds the student journey'
    pg.locator('#sec-portal .dsec.live a.btn',has_text='Start').first.click();pg.wait_for_selector('#rec-form')
    pg.go_back();pg.wait_for_selector('.phase-tabs')
    pg.goto(B+'/#/journey?tab=during');pg.wait_for_selector('.dsec')
    expect(pg.locator('.dsec')).to_have_count(6)
    assert [x.strip() for x in pg.locator('.dsec-t h2').all_inner_texts()]==['Placement','Agreements and site forms','Hours and weekly progress','Supervisor feedback','Surveys','Evaluations and completion']
    print('P1 OK: student Pre-Internship timeline, boundaries, links; During Internship sections')
    # ---- Student with placement: During tab by default, existing records open ----
    pg.goto(B+'/#/journey');pg.wait_for_selector('.phase-tabs');case(pg,'DEMO001')
    assert pg.locator('.phase-tabs a[aria-current=page]').inner_text().startswith('2') and 'During' in pg.locator('.phase-tabs a[aria-current=page]').inner_text()
    assert pg.locator('.dsec.quiet').count()>0, 'finished and not-yet-open sections are folded away'
    assert pg.locator('.dsec.live').count()<pg.locator('.dsec').count(), 'not every section is open at once'
    pg.evaluate("document.querySelectorAll('details.dsec').forEach(d=>d.open=true)")   # open them to check the contents
    expect(pg.locator('#sec-placement')).to_contain_text('Cleared to start')
    pg.locator('#sec-agreements a',has_text='View').first.click();pg.wait_for_selector('#rec-body');pg.go_back();pg.wait_for_selector('.dsec')
    pg.screenshot(path=str(SHOTS/'phase_student_during.png'),full_page=True)
    print('P2 OK: cleared student lands on During Internship; agreement record opens')
    # ---- ARISE Manager ----
    pg.goto(B+'/#/welcome');pg.wait_for_selector('.stage');pg.click('.welcome-role[data-select-role="ARISE Manager"]');pg.wait_for_selector('.stg-card')
    assert pg.evaluate('location.hash')=='#/pipeline' and pg.locator('.stg-card').count()==6
    pg.goto(B+'/#/pipeline?tab=pre');pg.wait_for_selector('.phase-tabs')
    tabs=pg.locator('.phase-tabs a');assert tabs.count()==3
    expect(pg.locator('#sec-action')).to_contain_text('DEMO003')
    expect(pg.locator('#sec-followup')).to_contain_text('DEMO004')
    pg.locator('#sec-action li.arow',has_text='DEMO003').locator('a.btn',has_text='Review').click();pg.wait_for_selector('#notes')       # opens the existing review action
    pg.go_back();pg.wait_for_selector('.phase-tabs')
    pg.fill('#rq','DEMO002');pg.locator('#rbody a').first.click();pg.wait_for_selector('h1')                                         # opens the student record
    assert '#/students/2' in pg.evaluate('location.hash')
    pg.goto(B+'/#/pipeline?tab=during');pg.wait_for_selector('.cchip')
    expect(pg.locator('#rbody')).to_contain_text('Cleared to start')
    for h in ['Needs your action','Needs follow-up','All records']:expect(pg.locator('.msec-head h2',has_text=h)).to_be_visible()
    pg.screenshot(path=str(SHOTS/'phase_manager_during.png'),full_page=True)
    print('P3 OK: manager Pre and During tabs; items open student record and review action')
    # ---- other stakeholders and Operations remain reachable ----
    pg.click('#nav a[data-route="operations"]');pg.wait_for_selector('#ops-frame')
    role(pg,'Academic supervisor');assert 'work' in pg.evaluate('location.hash')
    role(pg,'ARISE Staff');pg.wait_for_timeout(800);assert pg.evaluate('location.hash')=='#/operations'
    print('P4 OK: Operations, supervisor and staff views still reachable')
    assert not errs,errs
    print('PASS: Pre-Internship / During Internship journeys for Student and ARISE Manager')
    b.close()
