"""Run only synthetic cases. Legacy relative paths also resolve inside the demo directory."""
import os,shutil,sys,sqlite3
from pathlib import Path
ROOT=Path(__file__).resolve().parent
RUN=ROOT/'prototype_workspace';RUN.mkdir(exist_ok=True)
for file in ROOT.glob('*.py'):
 if file.name!='prototype.py':shutil.copy2(file,RUN/file.name)
for n in ['VERSION.json','manual_templates.json','readiness_content.json']:shutil.copy2(ROOT/n,RUN/n)
shutil.copytree(ROOT/'static',RUN/'static',dirs_exist_ok=True)
# On an in-place upgrade, copytree preserves old files. Remove only the five
# bundled training videos and their sidecars now replaced by interactive guides.
for static_root in (ROOT/'static', RUN/'static'):
 media=static_root/'readiness-media'
 for n in range(1,6):
  for suffix in ('.mp4','.png','.vtt','-transcript.txt'):
   (media/f'module-{n:02}{suffix}').unlink(missing_ok=True)
data=RUN/'data';data.mkdir(exist_ok=True)
shutil.copy2(ROOT/'data/Excel_Data_Template.xlsx',data/'Excel_Data_Template.xlsx')
dbfile=data/'demo.sqlite'
def reset():
 with sqlite3.connect(ROOT/'fixtures/starting.sqlite') as source,sqlite3.connect(dbfile) as dest:source.backup(dest)
 for name in ['documents','snapshots']:
  dest=data/name
  if dest.exists():shutil.rmtree(dest)
  dest.mkdir()
if not dbfile.exists():reset()
os.environ['AURAK_DB_PATH']=str(dbfile);os.environ['AURAK_EXPLORER']='yes'
sys.path.insert(0,str(RUN))
import app as core
from fastapi import Request,HTTPException
from fastapi.responses import JSONResponse
from catalogue import ST,MG,AC,SI,AD,CO,AU,HR,D
roles=[ST,'ARISE Staff',MG,AC,SI,AD,CO,HR,AU]
app=core.app
@app.post('/explore/role')
def role(x:dict):
 if x.get('role') not in roles:raise HTTPException(400,'Unknown perspective')
 r=JSONResponse({'ok':True});r.set_cookie('perspective',x['role'],samesite='strict');return r
@app.post('/explore/reset')
def restore(x:dict):
 if x.get('confirm')!='RESET':raise HTTPException(400,'Confirm demo reset.')
 reset()
 from readiness import init
 init(core.db)
 return {'ok':True}


@app.get('/explore/catalogue')
def catalogue():
 return {'forms': [
     {k: form[k] for k in ('code','title','stage','owner','detail')}
     for form in D.values()
 ]}

@app.get('/explore/requirements')
def requirements():
 return {code:{'owner':f['owner'],'review':list(f['review']),'uploads':list(f['uploads']),'detail':f['detail'],'title':f['title']} for code,f in D.items()}

from insights import mount_insights
mount_insights(app, core.today)
