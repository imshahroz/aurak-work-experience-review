/* Render the actual UI functions against synthetic role cases, without a browser. */
const fs=require('fs'),vm=require('vm'),assert=require('assert');const nodes={};function el(id){return nodes[id]??={innerHTML:'',value:'',open:false,dataset:{},showModal(){this.open=true},close(){this.open=false},addEventListener(){}}}
const handlers={};const c=vm.createContext({document:{getElementById:el,addEventListener(name,fn){handlers[name]=fn}},fetch:async()=>({json:async()=>({}),ok:false}),console,setTimeout(){},FormData:class{},sessionStorage:{removeItem(){}}});
const js=fs.readFileSync('static/campus.js','utf8').replace('start().catch(ex=>say(ex.message));','');vm.runInContext(js,c);
const roles=['Student','ACSD Manager','Academic supervisor','Site supervisor','School coordinator','Authorized host representative','Authorized AURAK representative','Academic advisor'];
for(const role of roles){c.role=role;vm.runInContext(`cid=1;me={role,name:'Test',cases:[{id:1,sid:'DEMO'}],people:[]};home={case:{sid:'DEMO',program:'Computing',course:'CSCI 390',term:'Summer'},placements:[],tasks:[],eligibility:{},applications:[],opportunities:[],survey_status:[],legacy:[],notifications:[]};render()`,c);assert(nodes.main.innerHTML.includes(role));assert(nodes.main.innerHTML.includes('Case DEMO'));assert.equal(nodes.main.innerHTML.includes('data-grant'),role==='ACSD Manager')}
vm.runInContext("me={role:'Student',name:'Test'};doc={title:'Work Experience 101',state:'Not Started',owner:'Student',stage:'01',header:{},plan:{details:'Workshop at 09:00',makeup:'Attend on Friday'},fields:[{label:'I attended',kind:'check',required:true}],body:{},uploads:['Evidence'],files:[],history:[]};showDoc()",c);assert(nodes.inside.innerHTML.includes('data-file="Evidence"'));assert(nodes.inside.innerHTML.includes('Submit for Verification'));assert(nodes.inside.innerHTML.includes('Attend on Friday'));
vm.runInContext("me.role='ACSD Manager';doc.responsible=me.role;doc.state='Pending Verification';showDoc()",c);assert(nodes.inside.innerHTML.includes('data-act="return"'));assert(nodes.inside.innerHTML.includes('id="verified"'));assert(!nodes.inside.innerHTML.includes('data-file='));
console.log('PASS: dashboard rendering for eight roles, student submission and manager verification controls.');
nodes.main.querySelectorAll=()=>[];
vm.runInContext(fs.readFileSync('static/journey.js','utf8'),c);
vm.runInContext(`me={demo:true,role:'Student',cases:[{id:1,sid:'DEMO002'}]};cid=1;home={case:{id:1,sid:'DEMO002'},as_of:'2026-11-19',tasks:[{code:'FORM1',stage:'01 · Preparation',state:'Approved',title:'Eligibility application',pid:0},{code:'WE101',stage:'01 · Preparation',state:'Pending Verification',responsible:'ACSD Manager',title:'Work Experience 101',pid:0}],placements:[],applications:[],opportunities:[{role_title:'Sample opportunity',opportunity_id:'002'}],eligibility:{status:'Academically eligible'},survey_status:[],notifications:[]};render()`,c);
assert(nodes.main.innerHTML.includes('My internship progress'));
assert(nodes.main.innerHTML.includes('waiting for ACSD Manager'));
assert(nodes.main.innerHTML.includes('1/2 forms approved'));
vm.runInContext("activeStage=1;journey()",c);
assert(nodes.main.innerHTML.includes('data-apply="002" >Apply'));
vm.runInContext("me.role='ACSD Manager';cohort=[home];queue=[{cid:1,pid:0,code:'WE101',student:'DEMO002',title:'Work Experience 101'}];journey()",c);
assert(nodes.main.innerHTML.includes('Case tracker'));
assert(nodes.main.innerHTML.includes('data-jump="1" data-open="WE101"'));
console.log('PASS: student progress, placement availability, and ACSD tracking and review');

nodes.main.focus=()=>{};
vm.runInContext(fs.readFileSync('static/career.js','utf8'),c);
vm.runInContext(`me.role='Student';studentReadiness={modules:[{number:1,title:'Career Exploration',passed:false},{number:2,title:'Workplace Skills',locked:true}],certificate:null};render()`,c);
const landing=nodes.main.innerHTML;
assert(landing.includes('<h1>Career Preparation</h1>'));
assert(landing.includes('data-open="FORM1" data-p="0"'));
assert(landing.includes('data-open="SKILL1" data-p="0"'));
assert(/data-open="SKILL2"[^>]+disabled/.test(landing));
const click=dataset=>handlers.click({target:{closest:()=>({dataset})}});
(async()=>{
 c.openReadiness=async n=>{c.lessonOpened=n};
 await click({open:'SKILL1',p:'0'});
 assert.equal(c.lessonOpened,1);
 c.api=async route=>{c.formOpened=route;return {}};
 c.showDoc=()=>{};
 await click({open:'FORM1',p:'0'});
 assert.equal(c.formOpened,'/campus/1/0/FORM1');
 await click({studentPage:'progress'});
 assert(nodes.main.innerHTML.includes('<h1>My internship progress</h1>'));
 await click({studentPage:'career'});
 assert(nodes.main.innerHTML.includes('<h1>Career Preparation</h1>'));
 console.log('PASS: default Career Preparation landing, direct form and lesson links, and progress navigation');
})().catch(err=>{console.error(err);process.exitCode=1});

/* Journey rules of the redesigned portal (static/model.js), checked without a browser. */
(() => {
 const ctx=vm.createContext({fmtDate:x=>x,plural:(n,a,b)=>n+' '+(n===1?a:b||a+'s'),dayDiff:(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5),api:async()=>({}),isStudent:()=>true});
 vm.runInContext(fs.readFileSync('static/model.js','utf8')+';this.M={journeyOf,classify,nextStep,dueInfo,bucket,roleHome}',ctx);
 const M=ctx.M,t=(code,stage,state,extra={})=>Object.assign({code,stage,state,title:code,pid:0,responsible:state==='Pending Verification'?'ACSD Manager':'Student',blocked:'',due:''},extra);
 const home=(tasks,placements=[])=>({tasks,placements,eligibility:{status:'Academically eligible',reasons:[]},as_of:'2026-11-22',case:{id:1}});
 const h=home([t('FORM1','01 · Preparation','Approved'),t('WE101','01 · Preparation','Returned for Correction'),t('CV','01 · Preparation','Not Started'),t('F2','02 · Placement clearance','Not Started',{blocked:'Preparation incomplete'})]);
 const j=M.journeyOf(h);
 assert.deepEqual(Array.from(j.complete),[true,false,false,false,false]);
 assert.equal(j.current,1);
 assert.equal(M.bucket({code:'FORM1',stage:'01 · Preparation'}),0);
 assert.equal(M.classify(h.tasks[1],'Student'),'needs');
 assert.equal(M.classify(h.tasks[3],'Student'),'blocked');
 assert.equal(M.classify(t('X','01','Pending Verification'),'Student'),'waiting');
 assert.equal(M.nextStep(h,null).kind,'returned');
 h.tasks[1].state='Pending Verification';h.tasks[1].responsible='ACSD Manager';
 assert.equal(M.nextStep(h,null).task.code,'CV');
 h.tasks[2].state='Pending Verification';
 assert.equal(M.nextStep(h,null).kind,'waiting');
 assert.equal(M.nextStep(Object.assign(home([]),{eligibility:{status:'Not eligible',reasons:['CGPA']}}),null).kind,'ineligible');
 assert.equal(M.dueInfo({due:'2026-11-20',state:'Draft'},'2026-11-22').overdue,true);
 assert.equal(M.roleHome('ACSD Manager'),'pipeline');assert.equal(M.roleHome('Student'),'journey');assert.equal(M.roleHome('Site supervisor'),'work');
 console.log('PASS: journey stages, Needs action / Waiting / Completed grouping, next step and overdue rules');
})();
