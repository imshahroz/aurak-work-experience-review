'use strict';
/* Portal state and the rules that turn raw records into stages, groups and next steps.
   Nothing here changes policy: it only re-labels and groups what the API already returns. */
const S={me:null,cid:null,home:null,readiness:null,cohort:[],reqs:{},queue:[],prev:'',route:''};
const ROLES=['Student','ARISE Staff','ARISE Manager','Academic supervisor','Training Entity Supervisor','Academic advisor','School coordinator','Authorized host representative','Authorized AURAK representative'];
const ARISE=['ARISE Staff','ARISE Manager'];
const isARISE=()=>ARISE.includes(S.me?.role);
const isManager=()=>S.me?.role==='ARISE Manager';
const isStudent=()=>S.me?.role==='Student';
const CASE_LABEL={DEMO001:'Cleared placement',DEMO002:'New applicant',DEMO003:'Workshop submitted',DEMO004:'Eligibility not met'};
const caseLabel=k=>k.sid+(CASE_LABEL[k.sid]?' · '+CASE_LABEL[k.sid]:'');
const roleHome=role=>role==='Student'?'dashboard':role==='ARISE Manager'?'pipeline':ARISE.includes(role)?'operations':'work';

const STAGES=[
 {key:'eligibility',name:'Eligibility',hint:'Confirm you meet the academic requirements and submit your Confirmation of Eligibility Application (Form 1).'},
 {key:'preparation',name:'Preparation',hint:'Attend the workshops, finish the five training modules and complete the readiness checks.'},
 {key:'placement',name:'Internship Opportunities',hint:'Apply for an opportunity, then complete the agreement, site plan and final clearance.'},
 {key:'internship',name:'Progress',hint:'Log your attendance and weekly work. Your supervisors confirm each step.'},
 {key:'completion',name:'Completion Procedure',hint:'Submit evaluations and the final report. Your academic supervisor records the grade and ARISE closes the file.'}
];
const bucket=t=>t.code==='FORM1'?0:({1:1,2:2,3:3}[+t.stage.slice(0,2)]??4);

/* Stage logic: a stage is complete when every record in it is approved (placement also needs clearance). */
function journeyOf(h){
 const groups=STAGES.map((_,i)=>h.tasks.filter(t=>bucket(t)===i));
 const done=groups.map(g=>g.filter(t=>t.state==='Approved').length);
 const cleared=h.placements.length>0&&h.placements.every(p=>p.final_clearance==='Cleared');
 const complete=groups.map((g,i)=>g.length>0&&done[i]===g.length&&(i!==2||cleared));
 const notEligible=h.eligibility?.status==='Not eligible';
 let current=complete.findIndex(x=>!x);
 const finished=current===-1;if(finished)current=4;
 return {groups,done,complete,current,finished,cleared,notEligible};
}
const prepTasks=h=>h.tasks.filter(t=>bucket(t)<=1);

/* Grouping used on every work list: Needs action, Waiting on others, Completed. */
function classify(t,role){
 if(t.state==='Approved')return 'done';
 if(t.blocked)return 'blocked';
 return t.responsible===role?'needs':'waiting';
}
const WEIGHT={'Returned for Correction':0,'Pending Verification':1,'Draft':2,'Not Started':3};
const byUrgency=(a,b)=>(WEIGHT[a.state]??4)-(WEIGHT[b.state]??4)||String(a.due||'9999').localeCompare(String(b.due||'9999'));
function dueInfo(t,asof){
 if(!t.due||t.state==='Approved')return null;
 const d=dayDiff(asof,t.due);
 if(d<0)return {cls:'bad',text:'Overdue by '+plural(-d,'day'),overdue:true};
 if(d<=14)return {cls:'warn',text:'Due '+(d===0?'today':'in '+plural(d,'day')),soon:true};
 return {cls:'',text:'Due '+fmtDate(t.due)};
}

/* Plain-language "what is required" line for a record. */
function reqLines(t){
 const r=S.reqs[t.code]||{},out=[];
 if(/^SKILL[1-5]$/.test(t.code))out.push({ic:'book',text:'Pass the module quiz (4 of 5), then submit evidence'});
 else if((r.uploads||[]).length)out.push({ic:'upload',text:'Upload: '+r.uploads.join(', ')});
 if((r.review||[]).length)out.push({ic:'user',text:'Reviewed by '+r.review.join(' → ')});
 return out;
}

/* Loaders */
async function loadMe(){S.me=await api('/campus/me');return S.me}
async function loadReqs(){try{S.reqs=await (await fetch('/explore/requirements')).json()}catch{S.reqs={}}}
async function loadFeedback(h){
 /* Reviewer feedback sits next to the requirement it belongs to. */
 await Promise.all(h.tasks.filter(t=>t.state==='Returned for Correction').map(async t=>{
  try{const d=await api('/campus/'+h.case.id+'/'+t.pid+'/'+t.code);
   const r=[...d.history].reverse().find(x=>x.action==='return');
   if(r)t.feedback={by:r.role,notes:r.notes,ts:r.ts};
  }catch{}
 }));
 return h;
}
async function loadHome(cid){const h=await api('/campus/'+cid+'/home');await loadFeedback(h);return h}
async function loadCurrent(){
 if(!S.me.cases.length){S.home=null;return}
 if(!S.me.cases.some(k=>k.id===S.cid)){
  const demo2=S.me.cases.find(k=>k.sid==='DEMO002');
  S.cid=(S.me.demo&&demo2?demo2:S.me.cases[0]).id;
 }
 S.home=await loadHome(S.cid);
 // ARISE sees the attempt record too: it is the evidence behind a passed module.
 S.readiness=(isStudent()||['ARISE Manager','ARISE Staff'].includes(S.me.role))?await api('/readiness/'+S.cid).catch(()=>null):null;
}
async function loadCohort(){
 S.cohort=await Promise.all(S.me.cases.map(k=>k.id===S.cid&&S.home?S.home:loadHome(k.id)));
 return S.cohort;
}
async function loadQueue(){S.queue=isManager()?await api('/campus/manager/queue'):[];return S.queue}

/* A one-line summary of a case for lists. */
function caseSummary(h){
 const j=journeyOf(h),asof=h.as_of;
 const prep=prepTasks(h),prepDone=prep.filter(t=>t.state==='Approved').length;
 const open=h.tasks.filter(t=>t.state!=='Approved'&&!t.blocked).sort(byUrgency);
 const pendingMgr=h.tasks.filter(t=>t.state==='Pending Verification'&&t.responsible==='ARISE Manager');
 const returned=h.tasks.filter(t=>t.state==='Returned for Correction');
 const overdue=open.filter(t=>dueInfo(t,asof)?.overdue);
 const nextTask=pendingMgr[0]||returned[0]||open[0];
 return {j,stage:STAGES[j.current].name,finished:j.finished,prepDone,prepTotal:prep.length,pendingMgr,returned,overdue,nextTask,notEligible:j.notEligible};
}

/* Next step for a student: corrections first, then the first thing they can do, then a clear "waiting" state. */
function nextStep(h,readiness){
 const j=journeyOf(h);
 if(j.notEligible)return {kind:'ineligible',reasons:h.eligibility.reasons||[]};
 const mine=h.tasks.filter(t=>!t.blocked&&t.state!=='Approved'&&t.responsible==='Student');
 const ret=mine.filter(t=>t.state==='Returned for Correction');
 if(ret.length)return {kind:'returned',task:ret[0],others:ret.slice(1)};
 const order=(a,b)=>bucket(a)-bucket(b);
 const todo=mine.filter(t=>t.state!=='Pending Verification').sort(order);
 const inStage=todo.filter(t=>bucket(t)===j.current);
 const pick=inStage[0]||todo[0];
 if(pick){
  /* Training modules: the next step is the quiz until it is passed, then evidence. */
  let module=null;
  if(/^SKILL[1-5]$/.test(pick.code)&&readiness){
   const m=readiness.modules.find(x=>x.number===+pick.code.slice(-1));
   if(m&&!m.passed&&!m.locked)module={m,mode:'quiz'};
   else if(m&&m.locked){const nm=readiness.modules.find(x=>!x.passed&&!x.locked);if(nm)module={m:nm,mode:'quiz'}}
  }
  return {kind:'action',task:pick,module,others:todo.filter(t=>t!==pick).slice(0,3),sameStage:bucket(pick)===j.current};
 }
 const waiting=h.tasks.filter(t=>t.state==='Pending Verification');
 if(waiting.length)return {kind:'waiting',tasks:waiting};
 return {kind:j.finished?'done':'idle'};
}

const recordHref=(cid,pid,code,from)=>'#/record/'+cid+'/'+pid+'/'+encodeURIComponent(code)+(from?'?from='+encodeURIComponent(from):'');
async function setRole(role){
 await api('/explore/role',{role});
 await loadMe();
}
