"""Build the clean online-review package: code, static files and the synthetic starting database ONLY.
Never copies data/*.sqlite, data/manager_access.key, uploads, snapshots, prototype_workspace or tests.
Usage: python build_review_package.py OUTPUT_DIR"""
import shutil,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent;OUT=Path(sys.argv[1]).resolve()
if OUT.exists():shutil.rmtree(OUT)
OUT.mkdir(parents=True)
skip_py=('test_','build_review_package')
for f in ROOT.glob('*.py'):
    if not f.name.startswith(skip_py):shutil.copy2(f,OUT/f.name)
for n in ['requirements.txt','VERSION.json','manual_templates.json','readiness_content.json','Dockerfile','.dockerignore','render.yaml','DEPLOY_REVIEW.md','README.md','NAMING_MAP.md','CHANGELOG.md','V1_13_NOTES.md']:
    if (ROOT/n).exists():shutil.copy2(ROOT/n,OUT/n)
shutil.copytree(ROOT/'static',OUT/'static',ignore=shutil.ignore_patterns('__pycache__'))
(OUT/'fixtures').mkdir();shutil.copy2(ROOT/'fixtures/starting.sqlite',OUT/'fixtures/starting.sqlite')
(OUT/'data').mkdir();shutil.copy2(ROOT/'data/Excel_Data_Template.xlsx',OUT/'data/Excel_Data_Template.xlsx')
bad=[p for p in OUT.rglob('*') if p.suffix in('.key',) or p.name.endswith('.sqlite') and p.name!='starting.sqlite' or 'prototype_workspace' in p.parts]
assert not bad,bad
print('files:',sum(1 for p in OUT.rglob('*') if p.is_file()),'size MB:',round(sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file())/1e6,1))
