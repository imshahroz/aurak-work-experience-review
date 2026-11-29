"""Browser journeys for the redesigned portal. Needs: pip install playwright && playwright install chromium.
Usage: python test_journeys.py http://127.0.0.1:8000   (run against a DISPOSABLE copy: it changes demo records)"""
import sys,os,re,json,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
B=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8000'
SHOTS=Path(os.environ.get('SHOTS','shots'));SHOTS.mkdir(exist_ok=True)
sys.path.insert(0,str(Path(__file__).resolve().parent))
CONTENT=json.loads((Path(__file__).resolve().parent/'readiness_content.json').read_text(encoding='utf8'))
pdf=Path(tempfile.gettempdir())/'evidence.pdf';pdf.write_bytes(b'%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF')
def role(pg,r):
    pg.select_option('#role',r);pg.wait_for_timeout(1500)
def case(pg,sid):
    pg.select_option('#case-pick',value=str({'DEMO001':1,'DEMO002':2,'DEMO003':3,'DEMO004':4}[sid]));pg.wait_for_timeout(1500)
with sync_playwright() as p:
    b=p.chromium.launch();ctx=b.new_context(viewport={'width':1440,'height':900});pg=ctx.new_page()
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/#/journey');pg.wait_for_timeout(3000)
    # ---------- Journey 1: student finds next step, completes it, submits evidence ----------
    role(pg,'Student');case(pg,'DEMO002')
    expect(pg.locator('#next-action')).to_contain_text('Confirmation of Eligibility Application')
    pg.click('a[aria-label="Start: Work Experience 101"]')
    pg.wait_for_selector('#rec-form')
    pg.select_option('#f0','Scheduled workshop');pg.fill('#f1','2026-11-18');pg.check('#f2')
    pg.set_input_files('input[data-file="Evidence"]',str(pdf));pg.wait_for_selector('.upload.have')
    pg.check('#attest');pg.click('button[data-act="submit"]')
    expect(pg.locator('.callout.ok')).to_contain_text('Submitted for review');pg.screenshot(path=str(SHOTS/'j1_submitted.png'))
    print('J1a OK: next step found, WE101 submitted with evidence')
    # training: quiz pass saves score and unlocks next lesson
    pg.click('#nav a[data-route="training"]');pg.wait_for_selector('.reqs')
    pg.click('a[href="#/training/1"]');pg.wait_for_selector('.ls-step')
    assert pg.locator('.ls-step:not([hidden])').count()==1,'the lesson shows one section at a time'
    assert CONTENT[0]['questions'][0]['explanation'] not in pg.inner_text('body'),'no answer is shown before the attempt'
    pg.click('#quiz-begin')
    qs=CONTENT[0]['questions']
    for i,q in enumerate(qs):                                            # one question at a time
        assert pg.locator('#quiz fieldset.q:not([hidden])').count()==1
        pg.locator('#quiz fieldset.q:not([hidden]) input').nth(q['correct']).check()
        if i<len(qs)-1:pg.click('#q-next')
    pg.click('#quiz button[type=submit]');pg.wait_for_selector('.callout.ok')
    pg.locator('details.fold summary').first.click();pg.wait_for_timeout(300)
    assert qs[0]['explanation'] in pg.inner_text('body'),'explanations appear after submitting'
    pg.goto(B+'/#/training');pg.wait_for_timeout(1200)
    assert pg.locator('a[href="#/training/2"]').first.get_attribute('aria-disabled') is None,'module 2 should be unlocked'
    print('J1b OK: quiz passed, score saved, module 2 unlocked')
    # ---------- Journey 2: manager returns with feedback; student corrects; manager approves ----------
    role(pg,'ARISE Manager');pg.goto(B+'/#/queue');pg.wait_for_timeout(2500)
    items=pg.locator('.qlist li').count();assert items>=2,items
    pg.locator('.qlist a',has_text='DEMO003').click();pg.wait_for_selector('#notes')
    pg.fill('#notes','Please correct the attendance date.');pg.check('#attest');pg.click('button[data-act="return"]')
    pg.wait_for_timeout(1500)
    role(pg,'Student');case(pg,'DEMO003')
    expect(pg.locator('.next.bad')).to_contain_text('Please correct the attendance date.')
    pg.screenshot(path=str(SHOTS/'j2_returned.png'))
    pg.click('.next.bad a.btn.primary');pg.wait_for_selector('#rec-form')
    expect(pg.locator('.callout.bad')).to_contain_text('Please correct the attendance date.')
    pg.fill('#f1','2026-11-17');pg.check('#attest');pg.click('button[data-act="submit"]')
    expect(pg.locator('.callout.ok')).to_contain_text('Submitted')
    role(pg,'ARISE Manager');pg.goto(B+'/#/queue');pg.wait_for_timeout(2500)
    pg.locator('.qlist a',has_text='DEMO003').click();pg.wait_for_selector('#notes')
    expect(pg.locator('.qlist')).to_contain_text('Resubmitted')
    pg.fill('#notes','Checked against the workshop register.');pg.check('#verified');pg.check('#attest');pg.click('button[data-act="approve"]')
    pg.wait_for_timeout(2500)
    print('err:',pg.locator('#rec-err').inner_text() if pg.locator('#rec-err').count() else '')
    r=pg.evaluate("fetch('/campus/3/0/WE101').then(r=>r.json()).then(d=>d.state)");assert r=='Approved',r
    print('J2 OK: returned with feedback, corrected, resubmitted, approved')
    # ---------- Journey 3: KPI -> record -> back keeps filter and position ----------
    pg.goto(B+'/#/operations');pg.wait_for_timeout(3500)
    fr=pg.frame_locator('#ops-frame')
    fr.locator('#metric-prep').click();pg.wait_for_timeout(1500)
    fr.locator('#tab-done').click();pg.wait_for_timeout(1200)
    rows=fr.locator('#records tbody tr').count();assert rows>0
    pg.evaluate('window.scrollTo(0,300)');pg.wait_for_timeout(300)
    title_before=fr.locator('#list-title').inner_text()
    fr.locator('#records tbody tr a').first.click();pg.wait_for_selector('.page-head h1')
    assert '/record/' in pg.url,pg.url
    pg.click('.crumbs a[data-back]');pg.wait_for_timeout(1500)
    assert pg.url.endswith(tuple(['tab=done','m=prep&tab=done']) )or 'm=prep' in pg.url,pg.url
    assert fr.locator('#list-title').inner_text()==title_before
    assert fr.locator('#records tbody tr').count()==rows
    sy=pg.evaluate('scrollY');assert abs(sy-300)<80,sy
    print('J3 OK: KPI filter kept, same list and scroll after returning (scrollY=%d)'%sy)
    pg.screenshot(path=str(SHOTS/'j3_back.png'))
    print('page errors:',errs)
    b.close()
