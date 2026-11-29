"""V1.15: forms ask for a choice wherever the manual gives one, and hours are calculated, not typed.
Run against a DISPOSABLE explorer server:  python test_forms.py http://127.0.0.1:8000"""
import sys,os
from pathlib import Path
from playwright.sync_api import sync_playwright
import catalogue as C
B=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8000'
SHOTS=Path(os.environ.get('SHOTS','shots'));SHOTS.mkdir(exist_ok=True)
res=[]
def ok(c,label):
    print(('PASS ' if c else 'FAIL ')+label);return c
kinds=lambda code:[f['kind'] for f in C.D[code]['fields']]
opts =lambda code,label:next((f['options'] for f in C.D[code]['fields'] if f['label']==label),None)

# ---- 1. the option lists come from the manual, word for word ----
REC3=['Suitable for placement','Approval pending corrective actions and verification','Not approved until safety concerns are resolved']
res.append(ok(opts('F3','Site recommendation')==REC3,'Form 3 carries all three recommendations from the manual'))
res.append(ok(opts('F3','Type of position')==['Voluntary','Paid'],'Form 3 position type is a choice'))
res.append(ok(opts('F3','Required verified training hours')==['80','160','240','480'],'hours follow the 80-per-credit rule'))
OV5=['Appropriate and meaningful placement','Appropriate, with minor improvements required','Not appropriate, further action required']
res.append(ok(opts('VISIT','Overall assessment')==OV5,'Template 5 overall assessment matches the manual'))
res.append(ok(opts('VISIT','Tasks relevant to the academic programme?')==['Yes','Partially','No'],'Template 5 progress questions are Yes/Partially/No'))
res.append(ok(opts('F6','Would you take another intern from AURAK?')==['Yes','No','Maybe'],'Form 6 repeat-intern question is a choice'))
res.append(ok(opts('FORM1','Gender')==['Female','Male','Prefer not to say'],'Form 1 gender is a choice'))
res.append(ok(opts('FORM1','Semester')==['Fall','Spring','Summer'],'Form 1 semester is a choice'))
res.append(ok('CSCI 390' in (opts('FORM1','Course') or []) and 'ARCH 391' in (opts('FORM1','Course') or []),
  'course codes come from the manual programme table'))
ACH=['Achieved','Partially achieved','Not achieved']
res.append(ok(all(opts('LOG',o)==ACH for o in ['Apply academic knowledge in practice','Demonstrate workplace readiness']),'logbook outcomes are graded by choice'))

# ---- 2. less typing than before ----
before={'FORM1':10,'F3':15,'F4':1,'F6':2,'LOG':11,'WEEK1':6,'VISIT':6}
worse=[c for c,n in before.items() if kinds(c).count('text')>n]
res.append(ok(not worse,'no form asks for more free text than before: %s'%worse))
res.append(ok(kinds('WEEK1').count('number')==4,'weekly attendance is four numbers, not a sentence'))
res.append(ok(kinds('LOG').count('check')==8,'the end-of-placement checklist is eight ticks'))
res.append(ok(kinds('F6').count('select')>=5,'Form 6 is mostly choices now'))
total_text=sum(kinds(c).count('text') for c in C.D)
total_choice=sum(kinds(c).count('select')+kinds(c).count('check')+kinds(c).count('number') for c in C.D)
print('   free-text fields: %d   choice/number/tick fields: %d'%(total_text,total_choice))
res.append(ok(total_choice>total_text,'across all forms there are more pick-and-tick fields than free-text ones'))

# ---- 3. in the browser: a choice renders as a dropdown and hours are calculated ----
def role(pg,r):pg.select_option('#role',r);pg.wait_for_timeout(1700)
def case(pg,n):pg.select_option('#case-pick',value=str(n));pg.wait_for_timeout(1700)
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_context(viewport={'width':1366,'height':950}).new_page()
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/#/journey');pg.wait_for_timeout(2500)
    role(pg,'Student');case(pg,1)
    pg.goto(B+'/#/journey?tab=during');pg.wait_for_timeout(2100)
    pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)")
    pg.locator('li.req',has_text='Weekly Report, week 1 of 8').locator('a.btn').first.click()
    pg.wait_for_selector('#rec-form');pg.wait_for_timeout(700)
    res.append(ok(pg.locator('#rec-form input[type=number]').count()>=4,'weekly report shows number boxes'))
    pg.fill('.times input[data-col=date]','2027-07-05')
    pg.fill('.times input[data-col=in]','09:00');pg.fill('.times input[data-col=out]','17:30')
    pg.fill('.times input[data-col=break]','30');pg.wait_for_timeout(400)
    res.append(ok(pg.input_value('input.derived')=='8','hours are added up from the daily entries (8 for 09:00 to 17:30 less 30 min)'))
    res.append(ok(pg.get_attribute('input.derived','readonly') is not None,'the calculated total cannot be typed over'))
    pg.click('button[data-act="draft"]');pg.wait_for_timeout(1300);pg.reload();pg.wait_for_selector('#rec-form');pg.wait_for_timeout(700)
    res.append(ok(pg.input_value('input.derived')=='8','the calculated total saves with the draft'))
    pg.screenshot(path=str(SHOTS/'v15_weekly_report.png'),full_page=True)
    # Form 4 is now almost entirely dropdowns
    pg.goto(B+'/#/record/1/1/F4?from=journey');pg.wait_for_selector('#rec-form');pg.wait_for_timeout(700)
    sel=pg.locator('#rec-form select').count();ta=pg.locator('#rec-form textarea').count()
    rows=pg.locator('#rec-form table.grid-scale tbody tr').count()
    res.append(ok(sel+rows>=20 and ta<=2,'Form 4 asks %d grid rows and %d dropdowns, with %d written answers'%(rows,sel,ta)))
    res.append(ok(pg.locator('.scale-legend').count()>=1,'the grid carries the numbered legend from the manual'))
    res.append(ok(not pg.evaluate("[...document.querySelectorAll('.scale-wrap')].some(w=>w.scrollWidth>w.clientWidth+1)"),
      'the grid fits without sideways scrolling'))
    pg.locator('table.grid-scale tbody tr').first.locator('input[type=radio]').nth(4).check()
    pg.click('button[data-act="draft"]');pg.wait_for_timeout(1300);pg.reload();pg.wait_for_selector('#rec-form');pg.wait_for_timeout(700)
    res.append(ok(pg.locator('table.grid-scale tbody tr').first.locator('input[type=radio]').nth(4).is_checked(),
      'a ticked grid answer saves and comes back'))
    pg.screenshot(path=str(SHOTS/'v15_form4.png'),full_page=True)
    res.append(ok(not errs,'no page errors %s'%errs[:2]))
    b.close()
print('%d / %d'%(sum(1 for x in res if x),len(res)))
sys.exit(0 if all(res) else 1)
