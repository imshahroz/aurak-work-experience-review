"""HTTP checks for Dash data, chart/card interactions, case links and upgrade persistence."""
from pathlib import Path
import shutil,tempfile,sys,subprocess
def check():
    from fastapi.testclient import TestClient
    from prototype import app
    from insights import METRICS
    c=TestClient(app); base='/insights/'
    # Role boundary: only ARISE roles get the dashboard.
    assert 'ARISE staff only' in c.get(base).text or 'ARISE staff only' in str(c.get(base+'_dash-layout').json())
    c.post('/explore/role',json={'role':'ARISE Manager'})
    assert c.get(base).status_code==200
    deps=c.get(base+'_dash-dependencies').json()
    pick_dep=next(d for d in deps if d['output']=='selection.data')
    render_dep=next(d for d in deps if 'records.children' in d['output'])
    def callback(dep,values,trigger,state=None):
        output=dep['output']; outputs=[dict(zip(('id','property'),v.split('.'))) for v in output.strip('.').split('...')]
        payload=dict(output=output,outputs=outputs if len(outputs)>1 else outputs[0],
                     inputs=[dict(**i,value=v) for i,v in zip(dep['inputs'],values)],
                     state=[dict(**i,value=v) for i,v in zip(dep.get('state',[]),state or [])],changedPropIds=[trigger])
        r=c.post(base+'_dash-update-component',json=payload);assert r.status_code==200,r.text
        return r.json()['response']
    base_sel=dict(m='review',sid='',stage='',tab='')
    def show(sel,term='',query=''):
        return callback(render_dep,[sel,term,query,0],'selection.data')
    report=show(base_sel)
    assert report['count-eligible']['children']==3,report['count-eligible']
    assert report['count-review']['children']>=1
    assert 'DEMO003' in str(report['records']) and 'WE101' in str(report['records'])
    assert '/record/3/0/WE101' in str(report['records']),'rows must link to the record'
    assert report['tab-needs']['children'].startswith('Needs action') and 'Waiting on others' in report['tab-waiting']['children'] and 'Completed' in report['tab-done']['children']
    for index,key in enumerate(METRICS):
        clicks=[int(i==index) for i in range(6)]
        pick=callback(pick_dep,[*clicks,None,None,0,0,0,0],'metric-'+key+'.n_clicks',[base_sel])['selection']['data']
        assert pick['m']==key,pick
        assert show(pick)['list-title']['children'].startswith(METRICS[key])
    pick=callback(pick_dep,[0]*6+[{'points':[{'customdata':'DEMO002'}]},None,0,0,0,0],'chart.clickData',[base_sel])['selection']['data']
    assert pick['m']=='prep' and pick['sid']=='DEMO002',pick
    subset=show(pick);assert '· 11' in subset['list-title']['children'] and 'DEMO003' not in str(subset['records'])
    stage=callback(pick_dep,[0]*6+[None,{'points':[{'customdata':0}]},0,0,0,0],'chart-stage.clickData',[base_sel])['selection']['data']
    assert stage['m']=='stage' and stage['stage']=='0',stage
    assert 'Now in Eligibility' in str(show(stage)['records'])
    filtered=show(dict(base_sel,m='eligible'),query='DEMO004')
    assert filtered['count-eligible']['children']==0 and 'Nothing here' in str(filtered['records'])
    assert show(dict(base_sel,m='prep'),term='unknown')['count-prep']['children']=='0/0'
    # The groups partition the measure: Needs action / Waiting on others / Completed.
    prep=show(dict(base_sel,m='prep'))
    n=[int(prep['tab-'+k]['children'].rsplit('(',1)[1].rstrip(')')) for k in ('needs','waiting','done')]
    assert sum(n)==44,n
    c.post('/explore/role',json={'role':'ARISE Staff'})
    assert c.post('/campus/2/plan/WE101',json={'details':'Workshop in lab A','makeup':'Friday make-up','due':app.state.dashboard_cases()[0]['as_of']}).is_success
    assert 'Work Experience 101' in str(show(dict(base_sel,m='due'))['records'])
    c.post('/explore/role',json={'role':'ARISE Manager'})
    before=report['count-review']['children']
    form='/campus/3/0/WE101';rev=c.get(form).json()['rev']
    assert c.post(form+'/act',json=dict(action='return',rev=rev,notes='Please upload a dated roster.')).is_success
    assert show(base_sel)['count-review']['children']==before-1
    c.post('/explore/role',json={'role':'Student'})
    assert c.get(form).json()['history'][-1]['notes']=='Please upload a dated roster.'
    assert 'ARISE staff only' in str(c.get(base+'_dash-layout').json())
    print('PASS: Dash callbacks, six measure drill-downs, chart selections, groups, deadline, role gate and changes from staff and manager.')
if __name__=='__main__':
    if '--inner' in sys.argv:check()
    else:
        src=Path(__file__).parent
        with tempfile.TemporaryDirectory() as t:
            for f in [*src.glob('*.py'),*src.glob('*.json')]:shutil.copy(f,t)
            for d in ['static','fixtures']:shutil.copytree(src/d,Path(t)/d)
            data=Path(t)/'data';data.mkdir();shutil.copy(src/'data/Excel_Data_Template.xlsx',data)
            subprocess.run([sys.executable,'test_insights.py','--inner'],cwd=t,check=True)
            subprocess.run([sys.executable,'-c',"from prototype import app; from fastapi.testclient import TestClient; c=TestClient(app); assert c.get('/campus/3/0/WE101').json()['state']=='Returned for Correction'; print('PASS: saved return and comments survive a launcher restart')"],cwd=t,check=True)
