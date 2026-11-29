"""V1.13 checks: student-friendly form names, the refreshed journey layout and Program Configuration.
Run against a DISPOSABLE explorer server:  python test_student_names.py http://127.0.0.1:8000"""
import sys,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
B=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8000'
SHOTS=Path(os.environ.get('SHOTS','shots'));SHOTS.mkdir(exist_ok=True)
res=[]
def ok(c,label):
    print(('PASS ' if c else 'FAIL ')+label);return c
# code -> (student-facing name, supporting reference)
EXPECT={'FORM1':('Confirmation of Eligibility Application','Form 1'),
 'F2':('Tripartite Contract','Form 2'),
 'F3':('Site Confirmation Form','Form 3'),
 'F4':('Student Evaluation of Work Experience Training','Form 4'),
 'F5':('Work Experience Performance Assessment','Form 5'),
 'F6':('Employer Satisfaction Survey','Form 6'),
 'THANKS':('Letter of Appreciation','Template 1'),
 'LOG':('Work Experience Logbook','Template 2'),
 'WEEK1':('Weekly Report, week 1 of 8','Template 3'),
 'WEEK8':('Weekly Report, week 8 of 8','Template 3'),
 'FINAL':('Final Report','Template 4'),
 'VISIT':('Site Visit Form','Template 5'),
 'HOURS':('Attendance Sheet','Template 6')}
OLD=['Appendix','ACSD','Form 1 · Eligibility application','Form 2 · Tripartite agreement',
 'Form 3 · Site, training plan and safety','Form 4 · Student evaluation','Form 5 · Host performance assessment']
def role(pg,r):pg.select_option('#role',r);pg.wait_for_timeout(1600)
def case(pg,sid):pg.select_option('#case-pick',value=str({'DEMO001':1,'DEMO002':2,'DEMO003':3,'DEMO004':4}[sid]));pg.wait_for_timeout(1600)
# every row's visible label, paired with the form code in its own link
ROWS="""Array.from(document.querySelectorAll('li.req')).map(li=>{
 const a=li.querySelector('a[href*="#/record/"]'); if(!a) return null;
 const m=/#\\/record\\/\\d+\\/\\d+\\/([^?]+)/.exec(a.getAttribute('href'));
 const t=li.querySelector('.title');
 return m?{code:decodeURIComponent(m[1]),text:t?t.textContent.trim():'',href:a.getAttribute('href')}:null;
}).filter(Boolean)"""
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_context(viewport={'width':1440,'height':950}).new_page()
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/#/journey');pg.wait_for_timeout(2500)
    role(pg,'Student');case(pg,'DEMO001')

    # ---- 1. every student row shows the manual name and its number, matched to the right code ----
    seen={}
    for tab in ('pre','during'):
        pg.goto(B+'/#/journey?tab='+tab);pg.wait_for_timeout(2000)
        pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)")
        for r in pg.evaluate(ROWS):seen[r['code']]=r
    missing=[c for c in EXPECT if c not in seen]
    res.append(ok(not missing,'every expected form appears on the journey (missing: %s)'%missing))
    bad=[(c,seen[c]['text']) for c in EXPECT if c in seen and (EXPECT[c][0] not in seen[c]['text'] or EXPECT[c][1] not in seen[c]['text'])]
    res.append(ok(not bad,'each row shows the manual name and its number: %s'%bad[:3]))

    # ---- 2. the old appendix-style labels are gone from every student surface ----
    body=''
    for url in ['/#/journey?tab=pre','/#/journey?tab=during','/#/forms','/#/support','/#/training']:
        pg.goto(B+url);pg.wait_for_timeout(1800);body+=pg.inner_text('body')
    left=[o for o in OLD if o in body]
    res.append(ok(not left,'old labels and ACSD gone from journey, forms, support and training: %s'%left))

    # ---- 3. a renamed link opens the form it names, and the record page keeps the number ----
    pg.goto(B+'/#/journey?tab=during');pg.wait_for_timeout(2000)
    pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)")
    pg.locator('li.req',has_text='Work Experience Logbook').locator('a.btn').first.click()
    pg.wait_for_selector('#rec-form,#rec-body');pg.wait_for_timeout(600)
    res.append(ok('/LOG' in pg.evaluate('location.hash'),'logbook row opens the LOG record'))
    res.append(ok('Work Experience Logbook' in pg.inner_text('#page-title'),'record page heading uses the manual name'))
    res.append(ok('Template 2' in pg.inner_text('.page-ref'),'record page keeps the template number as supporting text'))
    res.append(ok('Work Experience Logbook' in pg.inner_text('.crumbs'),'breadcrumb uses the manual name'))

    # ---- 4. a draft still saves, reopens and submits on a renamed form ----
    pg.goto(B+'/#/journey?tab=during');pg.wait_for_timeout(1800)
    pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)")
    pg.locator('li.req',has_text='Weekly Report, week 1 of 8').locator('a.btn').first.click();pg.wait_for_selector('#rec-form')
    res.append(ok('/WEEK1' in pg.evaluate('location.hash'),'Week 1 row opens the WEEK1 record'))
    pg.fill('#f0','Shadowed the release checklist and wrote the summary')
    pg.click('button[data-act="draft"]');pg.wait_for_timeout(1200)
    pg.reload();pg.wait_for_selector('#rec-form');pg.wait_for_timeout(800)
    res.append(ok('release checklist' in pg.input_value('#f0'),'draft saved and reopened on a renamed form'))

    # ---- 5. a returned record and its comment stay easy to see under the new names ----
    role(pg,'ARISE Manager');pg.goto(B+'/#/queue');pg.wait_for_timeout(2500)
    pg.locator('.qlist a',has_text='DEMO003').click();pg.wait_for_selector('#notes')
    pg.fill('#notes','Please attach the signed attendance slip.');pg.check('#attest')
    pg.click('button[data-act="return"]');pg.wait_for_timeout(1800)
    role(pg,'Student');pg.goto(B+'/#/journey');pg.wait_for_timeout(2000);case(pg,'DEMO003')
    txt=pg.inner_text('#next-action')
    res.append(ok('returned for correction' in txt.lower(),'returned record leads the next action'))
    res.append(ok('attendance slip' in txt,'the reviewer comment is shown with it'))
    res.append(ok('attn-bad' in (pg.locator('.sumtile').nth(2).get_attribute('class') or ''),'"Needs your attention" is flagged for a returned record'))
    pg.screenshot(path=str(SHOTS/'v13_student_returned.png'),full_page=True)

    # ---- 6. the four status tiles and the single next action ----
    pg.goto(B+'/#/journey');pg.wait_for_timeout(1800);case(pg,'DEMO001')
    tiles=[t.strip().upper() for t in pg.locator('.sumtile .st-l').all_inner_texts()]
    res.append(ok(tiles==['WHERE YOU ARE','COMPLETED','NEEDS YOUR ATTENTION','WAITING ON OTHERS'],'four status tiles in order: %s'%tiles))
    res.append(ok(pg.locator('#next-action .next').count()==1,'exactly one next-action card'))
    res.append(ok(pg.locator('.phase-tabs a').count()==2,'Pre-Internship and During Internship stay prominent'))
    res.append(ok(pg.evaluate("getComputedStyle(document.querySelector('#sec-portal')).display")!='none' if pg.locator('#sec-portal').count() else True,'pre-internship steps render'))

    # ---- 7. Program Configuration is the third Manager nav item and opens ----
    role(pg,'ARISE Manager');pg.goto(B+'/#/pipeline');pg.wait_for_selector('.stg-card')
    nav=[x.strip() for x in pg.locator('#nav a span').all_inner_texts()]
    res.append(ok(len(nav)>2 and nav[2]=='Program Configuration','Program Configuration is third in the Manager navigation: %s'%nav))
    pg.click('#nav a[data-route="setup"]');pg.wait_for_selector('#wz-root .wz-panel')
    res.append(ok('Program Configuration' in pg.inner_text('#page-title'),'it opens the guided configuration'))
    res.append(ok('Program Configuration' in pg.inner_text('.crumbs'),'its breadcrumb reads Program Configuration'))
    pg.goto(B+'/#/pipeline');pg.wait_for_selector('#stage-setup')
    res.append(ok('Program Configuration' in pg.inner_text('#stage-setup'),'the Manager home stage card is renamed'))
    pg.goto(B+'/#/setup/advanced');pg.wait_for_selector('.tabs');pg.wait_for_timeout(800)
    res.append(ok('Program Configuration' in pg.inner_text('#page-title'),'advanced settings keep the name'))
    res.append(ok('Program setup' not in pg.inner_text('body'),'no "Program setup" left in the Manager interface'))

    # ---- 8. no horizontal overflow on the student journey, and no page errors ----
    for name,w,h in [('desktop',1440,900),('tablet',834,1112),('phone',390,844)]:
        pg.set_viewport_size({'width':w,'height':h})
        role(pg,'Student');pg.goto(B+'/#/journey');pg.wait_for_timeout(2000)
        over=pg.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+1')
        res.append(ok(not over,name+' student journey has no horizontal overflow'))
        pg.screenshot(path=str(SHOTS/('v13_student_'+name+'.png')),full_page=True)
    res.append(ok(not errs,'no page errors %s'%errs[:3]))
    b.close()
print('%d / %d'%(sum(1 for x in res if x),len(res)))
sys.exit(0 if all(res) else 1)
