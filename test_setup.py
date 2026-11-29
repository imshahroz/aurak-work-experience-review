"""Guided Program Setup and Manager home. Run against a DISPOSABLE explorer server:  python test_setup.py http://127.0.0.1:8000"""
from playwright.sync_api import sync_playwright
import sys
B=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8000'
ok=lambda c,m:(print(('PASS ' if c else 'FAIL ')+m),c)[1]
res=[]
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_page(viewport={'width':1366,'height':900})
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/');pg.evaluate("fetch('/explore/role',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role:'ARISE Manager'})})");pg.wait_for_timeout(300)
    pg.goto(B+'/#/pipeline');pg.reload();pg.wait_for_timeout(1500)
    res.append(ok(pg.locator('.stg-card').count()==6,'six stages on home'))
    pg.click('#home-setup');pg.wait_for_selector('#wz-root .wz-panel')
    res.append(ok('Step 1 of 4' in pg.inner_text('#wz-title'),'wizard opens at step 1'))
    # make a new-course draft: clear a required field then continue -> blocked
    pg.fill('#wz-program-term','');pg.click('#wz-next');pg.wait_for_timeout(500)
    res.append(ok('Step 1 of 4' in pg.inner_text('#wz-title') and pg.locator('.wz-f.has-err').count()==1,'missing term blocks Continue and is marked'))
    pg.fill('#wz-program-term','Summer 2027');pg.click('#wz-next');pg.wait_for_selector('#wz-eligibility-min_credits,#wz-eligibility-min_cgpa')
    res.append(ok('Step 2' in pg.inner_text('#wz-title'),'Continue to step 2'))
    pg.fill('#wz-eligibility-min_cgpa','2.5');pg.press('#wz-eligibility-min_cgpa','Tab');pg.wait_for_timeout(500)
    res.append(ok('Required for this change' in pg.inner_text('.req-tag.cond.on'),'rule change makes reason required'))
    pg.click('#wz-save');pg.wait_for_timeout(500)
    # leave and resume
    pg.goto(B+'/#/pipeline');pg.reload();pg.wait_for_timeout(1500)
    res.append(ok('Draft in progress' in pg.inner_text('#stage-setup'),'home shows draft in progress'))
    pg.click('#stage-setup .btn');pg.wait_for_selector('#wz-root .wz-panel')
    res.append(ok('Step 2' in pg.inner_text('#wz-title') and pg.input_value('#wz-eligibility-min_cgpa')=='2.5','draft resumed at step 2 with saved value'))
    pg.click('#wz-next');pg.wait_for_timeout(500)
    res.append(ok('Step 2' in pg.inner_text('#wz-title'),'Continue blocked without reason/date'))
    pg.fill('#wz-eligibility-effective_from','2026-12-15');pg.fill('#wz-eligibility-change_reason','Approved at ARISE meeting, ref TEST-1');pg.click('#wz-next')
    pg.wait_for_selector('input[name=wz-mode]');pg.click('#wz-next');pg.wait_for_selector('#wz-confirm')
    res.append(ok(pg.is_disabled('#wz-go'),'activate disabled before confirmation'))
    txt=pg.inner_text('.wz-impact');res.append(ok('eligible now' in txt and 'snapshot' in txt,'impact explained'))
    pg.check('#wz-confirm');pg.click('#wz-go');pg.wait_for_selector('.wz-done')
    res.append(ok('active' in pg.inner_text('.wz-done').lower(),'activated'))
    # add new opportunity through wizard
    pg.click('#wz-edit-again');pg.wait_for_selector('.wz-step');pg.click('[data-step="2"]');pg.wait_for_selector('input[name=wz-mode]')
    pg.check('input[value=new]');pg.wait_for_selector('#wz-opportunity-role_title')
    pg.select_option('#wz-opportunity-employer_id','DEMO-HOST');pg.fill('#wz-opportunity-role_title','Data Intern');pg.fill('#wz-opportunity-approved_seats','3');pg.fill('#wz-opportunity-close_date','2099-02-01')
    pg.click('#wz-next');pg.wait_for_selector('#wz-confirm');pg.check('#wz-approve');pg.check('#wz-confirm');pg.click('#wz-go');pg.wait_for_selector('.wz-done')
    res.append(ok('added as Approved' in pg.inner_text('.wz-done'),'new opportunity added and approved'))
    # employer record split
    pg.goto(B+'/#/employers/DEMO-HOST');pg.reload();pg.wait_for_timeout(1500)
    t=pg.inner_text('main,#view,body')
    res.append(ok('Employer approval checks' in t and 'Placement forms' in t,'employer record split into approval checks and placement forms'))
    res.append(ok('Approved before checklist tracking' in t,'historic approval labelled'))
    # keyboard: tab reaches setup button
    pg.goto(B+'/#/pipeline');pg.reload();pg.wait_for_timeout(1200)
    n=0
    for i in range(30):
        pg.keyboard.press('Tab');n+=1
        if pg.evaluate("document.activeElement.id")=='home-setup':break
    res.append(ok(pg.evaluate("document.activeElement.id")=='home-setup','keyboard reaches Set up button in %d tabs'%n))
    # viewports
    for w,h,name in [(820,1100,'tablet'),(390,844,'phone')]:
        pg.set_viewport_size({'width':w,'height':h});pg.goto(B+'/#/setup');pg.reload();pg.wait_for_timeout(1500)
        ov=pg.evaluate("document.documentElement.scrollWidth>window.innerWidth+2")
        res.append(ok(not ov,name+' no horizontal overflow on setup'))
        pg.screenshot(path=f'setup_{name}.png',full_page=True)
        pg.goto(B+'/#/pipeline');pg.reload();pg.wait_for_timeout(1500)
        res.append(ok(not pg.evaluate("document.documentElement.scrollWidth>window.innerWidth+2"),name+' no overflow on home'))
        pg.screenshot(path=f'home_{name}.png',full_page=True)
    res.append(ok(not errs,'no page errors '+str(errs[:2])))
    b.close()
print(sum(res),'/',len(res))
