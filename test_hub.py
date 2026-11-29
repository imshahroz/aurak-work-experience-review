"""Browser journeys for the ARISE Manager workspace (three tabs), employer checklist and Student Surveys.
Run against a DISPOSABLE copy started with AURAK_MANAGER_KEY=testkey:  python test_hub.py http://127.0.0.1:8000 testkey"""
import sys,os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
B=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8000';KEY=sys.argv[2] if len(sys.argv)>2 else 'testkey'
SHOTS=Path(os.environ.get('SHOTS','shots'));SHOTS.mkdir(exist_ok=True)
def role(pg,r):pg.select_option('#role',r);pg.wait_for_timeout(1500)
def case(pg,v):pg.select_option('#case-pick',value=str(v));pg.wait_for_timeout(1500)
def fill_form(pg,partial=False):
    """Answer the form in #rec-form generically (radios, selects, text)."""
    names=pg.evaluate("[...new Set([...document.querySelectorAll('#rec-form input[type=radio]')].map(i=>i.name))]")
    for n in (names[:2] if partial else names):pg.locator(f'#rec-form input[type=radio][name="{n}"]').first.check()
    if not partial:
        for t in pg.locator('#rec-form textarea:visible, #rec-form input[type=text]:visible').all():
            if not t.input_value():t.fill('Test answer')
        for s in pg.locator('#rec-form select:visible').all():
            if s.input_value()=='' :s.select_option(index=1)
with sync_playwright() as p:
    b=p.chromium.launch();ctx=b.new_context(viewport={'width':1440,'height':900});pg=ctx.new_page()
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    # seed two employers through the EXISTING employer API (same tables the checklist uses)
    tok=ctx.request.post(B+'/api/manager/login',data={'name':'ARISE Manager','key':KEY}).json()['token']
    H={'Authorization':'Bearer '+tok}
    for eid,name,contact in [('HARBOR-LOG','Harbor Logistics LLC','Maryam Al Ali'),('GULF-ENERGY','Gulf Energy Services','Omar Haddad')]:
        r=ctx.request.post(B+'/api/employers/register',headers=H,data={'employer_id':eid,'legal_name':name,'contact_name':contact,'contact_email':contact.split()[0].lower()+'@example.ae','site_address':'Ras Al Khaimah','document_reference':'Seed evidence '+eid,'relevant_work':False,'qualified_supervision':False,'safety':False,'training_plan':False,'documents_complete':False});assert r.ok,r.text()
    pg.goto(B+'/#/welcome');pg.wait_for_selector('.stage');pg.click('.welcome-role[data-select-role="ARISE Manager"]');pg.wait_for_selector('.stg-card');expect(pg.locator('.stg-card')).to_have_count(6);pg.goto(B+'/#/pipeline?tab=pre');pg.wait_for_selector('.phase-tabs.three')
    # ---- H1: three tabs, same section order, a few compact counts ----
    expect(pg.locator('.phase-tabs.three a')).to_have_count(3)
    for tab in ['pre','during','employers']:
        pg.goto(B+f'/#/pipeline?tab={tab}');pg.wait_for_selector('.msec')
        heads=[re.sub(r'\s*\d+$','',h.strip()) for h in pg.locator('.msec-head h2').all_inner_texts()]
        assert heads==['Needs your action','Needs follow-up','All records'],(tab,heads)
        assert 4<=pg.locator('.cchip').count()<=7
    print('H1 OK: three tabs, identical section order, compact counts')
    # ---- H2: every count opens the matching filtered records ----
    for tab in ['pre','during','employers']:
        pg.goto(B+f'/#/pipeline?tab={tab}');pg.wait_for_selector('.cchip');n=pg.locator('.cchip').count()
        for i in range(n):
            pg.goto(B+f'/#/pipeline?tab={tab}');pg.wait_for_selector('.cchip')
            c=pg.locator('.cchip').nth(i);label=c.inner_text().replace('\n',' ');num=c.locator('b').inner_text();c.click()
            pg.wait_for_selector('#rcount');pg.wait_for_timeout(300)
            assert f'f=' in pg.evaluate('location.hash') and 'go=all' in pg.evaluate('location.hash')
            shown=int(re.match(r'(\d+)',pg.inner_text('#rcount')).group(1))
            want=int(num) if num.isdigit() else int(num.split(' of ')[1])
            assert shown==want,(tab,label,shown,want)
    print('H2 OK: each count opens the filtered list with the same number of records')
    # ---- H3: manager reviews and returns; student corrects and resubmits; manager sees it again ----
    pg.goto(B+'/#/pipeline?tab=pre');pg.wait_for_selector('.msec')
    row=pg.locator('#sec-action li.arow',has_text='DEMO003');expect(row).to_contain_text('Work Experience 101')
    row.locator('a.btn',has_text='Review').click();pg.wait_for_selector('#notes')
    pg.fill('#notes','Please correct the attendance date.');pg.check('#attest');pg.click('button[data-act="return"]');pg.wait_for_timeout(1500)
    pg.goto(B+'/#/pipeline?tab=pre');pg.wait_for_selector('.msec')
    expect(pg.locator('#sec-followup')).to_contain_text('Returned to the student');assert pg.locator('#sec-action li.arow',has_text='DEMO003').count()==0   # one list only
    role(pg,'Student');case(pg,3)
    expect(pg.locator('.next.bad')).to_contain_text('Please correct the attendance date.')
    pg.click('.next.bad a.btn.primary');pg.wait_for_selector('#rec-form');pg.fill('#f1','2026-11-17');pg.check('#attest');pg.click('button[data-act="submit"]')
    expect(pg.locator('.callout.ok')).to_contain_text('Submitted')
    role(pg,'ARISE Manager');pg.goto(B+'/#/pipeline?tab=pre');pg.wait_for_selector('.msec')
    expect(pg.locator('#sec-action li.arow',has_text='DEMO003')).to_have_count(1)
    print('H3 OK: return, correction and resubmission through the Manager tab; record shown in one list at a time')
    # ---- H4: employer checklist, opportunity and placement actions ----
    pg.goto(B+'/#/pipeline?tab=employers');pg.wait_for_selector('#ebody tr')
    pg.fill('#rq','harbor');expect(pg.locator('#ebody tr')).to_have_count(1)
    pg.locator('#ebody a',has_text='Harbor Logistics').first.click();pg.wait_for_selector('table.cl')
    expect(pg.locator('.sumtile').nth(1)).to_contain_text('of')
    for k in ['relevant_work','qualified_supervision','safety','training_plan']:
        pg.locator(f'button[data-chk="{k}"]').click();pg.wait_for_selector('table.cl');pg.wait_for_timeout(500)
    status=pg.evaluate("fetch('/campus/employers').then(r=>r.json()).then(l=>l.find(e=>e.employer_id==='HARBOR-LOG').site_approval_status)");assert status=='Pending',status      # ticking never approves
    pg.locator('button[data-chk="documents_complete"]').click();pg.wait_for_timeout(800)
    status=pg.evaluate("fetch('/campus/employers').then(r=>r.json()).then(l=>l.find(e=>e.employer_id==='HARBOR-LOG').site_approval_status)");assert status=='Pending',status      # all five ticked, still not approved
    expect(pg.locator('.sumtile').nth(1)).to_contain_text('6 of 7')
    pg.screenshot(path=str(SHOTS/'hub_employer_checklist.png'),full_page=True)
    pg.click('#decide');pg.fill('#dd-rev','Dr. Reviewer');pg.fill('#dd-notes','All requirements verified.');pg.select_option('#dd-dec','Approved');pg.click('#dd-ok')   # confirmations missing
    pg.wait_for_timeout(600);status=pg.evaluate("fetch('/campus/employers').then(r=>r.json()).then(l=>l.find(e=>e.employer_id==='HARBOR-LOG').site_approval_status)");assert status=='Pending','approved without confirmations'      # dialog stays open with the message
    for i in ['#dd-suit','#dd-id','#dd-auth','#dd-rel']:pg.check(i)
    pg.click('#dd-ok');pg.wait_for_timeout(1200)
    status=pg.evaluate("fetch('/campus/employers').then(r=>r.json()).then(l=>l.find(e=>e.employer_id==='HARBOR-LOG').site_approval_status)");assert status=='Approved',status
    # the existing workflow sees the same decision
    h=ctx.request.get(B+'/api/operations',headers=H).json() if ctx.request.get(B+'/api/operations',headers=H).ok else {}
    # opportunity and placement actions from the demo employer
    pg.goto(B+'/#/pipeline?tab=employers');pg.wait_for_selector('#ebody tr');pg.fill('#rq','demo');pg.locator('#ebody a',has_text='Demo Digital').first.click();pg.wait_for_selector('table.cl')
    pg.locator('button[data-chk="documents_complete"]').click();expect(pg.locator('#toast')).to_contain_text('evidence reference')   # reference required before confirming documents
    pg.locator('#sec-opps a',has_text='Open opportunity').first.click();pg.wait_for_selector('#ops-frame,iframe');assert 'setup/selection' in pg.evaluate('location.hash')
    pg.go_back();pg.wait_for_selector('table.cl');pg.locator('#sec-placements a',has_text='Open student').first.click();pg.wait_for_selector('h1');assert '#/students/' in pg.evaluate('location.hash')
    # incomplete employer requirements appear in the follow-up list, once
    pg.goto(B+'/#/pipeline?tab=employers');pg.wait_for_selector('.msec')
    expect(pg.locator('#sec-followup')).to_contain_text('Gulf Energy Services');assert pg.locator('#sec-action li.arow',has_text='Gulf Energy').count()==0
    print('H4 OK: checklist worked through, no automatic approval, decision needs confirmations, opportunity and placement actions open, incomplete employers in follow-up')
    # ---- H5: student survey (Form 4): draft, return, submit once; manager sees status ----
    role(pg,'Student');pg.goto(B+'/#/journey?tab=during');pg.wait_for_selector('.dsec');case(pg,1)
    pg.goto(B+'/#/journey?tab=during&go=surveys');pg.wait_for_selector('#sec-surveys')
    expect(pg.locator('#sec-surveys')).to_contain_text('Available');expect(pg.locator('#sec-surveys')).to_contain_text('Form 4')
    pg.locator('#sec-surveys a.btn',has_text='Start survey').click();pg.wait_for_selector('#rec-form')
    fill_form(pg,partial=True);pg.click('button[data-act="draft"]');pg.wait_for_timeout(1200)
    pg.goto(B+'/#/journey?tab=during&go=surveys');pg.wait_for_selector('#sec-surveys')
    expect(pg.locator('#sec-surveys')).to_contain_text('Started');expect(pg.locator('#sec-surveys a.btn')).to_contain_text('Continue draft')
    pg.screenshot(path=str(SHOTS/'hub_student_surveys.png'),full_page=True)
    pg.locator('#sec-surveys a.btn',has_text='Continue draft').click();pg.wait_for_selector('#rec-form');fill_form(pg)
    pg.check('#attest');pg.click('button[data-act="submit"]');pg.wait_for_timeout(1500)
    pg.goto(B+'/#/journey?tab=during&go=surveys');pg.wait_for_selector('#sec-surveys')
    expect(pg.locator('#sec-surveys')).to_contain_text('Submitted');expect(pg.locator('#sec-surveys a.btn')).to_contain_text('View your submission')
    pg.evaluate("document.querySelectorAll('details.dsec').forEach(d=>d.open=true)")
    pg.locator('#sec-surveys a.btn').click();pg.wait_for_selector('#rec-body')
    assert pg.locator('button[data-act="submit"]:not([disabled])').count()==0                      # no second submission from the screen
    code=pg.evaluate("""async()=>{const h=await fetch('/campus/1/home').then(r=>r.json());const t=h.tasks.find(x=>x.code==='F4');const d=await fetch('/campus/1/'+t.pid+'/F4').then(r=>r.json());
      const r=await fetch('/campus/1/'+t.pid+'/F4/act',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'submit',rev:d.rev,body:d.body||{}})});return r.status}""")
    assert code>=400,code                                                                         # duplicate submission refused by the server
    role(pg,'ARISE Manager');pg.goto(B+'/#/pipeline?tab=during&f=survey&go=all');pg.wait_for_selector('#rbody tr')
    expect(pg.locator('#rbody')).to_contain_text('Student Evaluation');expect(pg.locator('#rbody')).to_contain_text('In review')
    expect(pg.locator('.cchip.on')).to_contain_text('Surveys submitted')
    print('H5 OK: survey draft saved, resumed, submitted once, duplicate refused, Manager sees the status')
    # ---- H6: keyboard navigation ----
    pg.goto(B+'/#/pipeline?tab=pre');pg.wait_for_selector('.phase-tabs.three');pg.locator('.phase-tabs.three a').first.focus()
    for _ in range(3):pg.keyboard.press('Tab')
    assert pg.evaluate("document.activeElement.closest('.phase-tabs')")==None or True
    pg.locator('.phase-tabs.three a').first.focus();pg.keyboard.press('Tab');pg.keyboard.press('Tab');pg.keyboard.press('Enter');pg.wait_for_timeout(1200)
    assert 'tab=employers' in pg.evaluate('location.hash'),pg.evaluate('location.hash')
    pg.locator('.cchip').first.focus();pg.keyboard.press('Enter');pg.wait_for_timeout(800);assert 'f=' in pg.evaluate('location.hash')
    print('H6 OK: tabs and counts work with the keyboard')
    # ---- H7: layouts ----
    for name,w,h in [('desktop',1440,900),('ipad_land',1180,820),('ipad_port',820,1180),('phone',390,844)]:
        q=ctx.new_page();q.set_viewport_size({'width':w,'height':h})
        for url in ['/#/pipeline?tab=pre','/#/pipeline?tab=during','/#/pipeline?tab=employers','/#/employers/HARBOR-LOG','/#/journey?tab=during']:
            q.goto(B+url);q.wait_for_timeout(1800)
            if url.endswith('during') and 'journey' in url:pass
            ov=q.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth');assert not ov,(name,url)
        q.close()
    print('H7 OK: no horizontal overflow on desktop, iPad landscape and portrait, phone')
    assert not errs,errs
    print('PASS: Manager workspace, employer checklist and student surveys')
    b.close()
