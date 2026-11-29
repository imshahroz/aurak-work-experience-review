'use strict';
const steps=['Preparation','Placement','Internship','Evaluation','Completion'];
const hints=['Complete the preparation checklist and obtain approvals before selection.','Apply for an opportunity, then finish the agreement, site plan and clearance.','Log attendance and weekly work. The supervisors confirm progress.','Submit the final report and evaluations.','The academic supervisor records the grade, then ARISE closes the case.'];
const caseNames={DEMO001:'Cleared placement',DEMO002:'New applicant',DEMO003:'Workshop submitted',DEMO004:'Eligibility criteria not met'};
let activeStage=null,activeKey='';
const acsd=()=>['ARISE Staff','ARISE Manager'].includes(me.role);
function phase(h){
 const groups=steps.map((_,i)=>h.tasks.filter(t=>Number(t.stage.slice(0,2))===i+1));
 const done=groups.map(g=>g.filter(t=>t.state==='Approved').length);
 const cleared=h.placements.length>0&&h.placements.every(p=>p.final_clearance==='Cleared');
 const complete=groups.map((g,i)=>g.length>0&&done[i]===g.length&&(i!==1||cleared));
 const current=complete.findIndex(x=>!x);
 return {groups,done,complete,current,cleared};
}
const todo=t=>!t.blocked&&t.state!=='Approved';
const weight=t=>({'Returned for Correction':0,'Pending Verification':1,'Draft':2,'Not Started':3}[t.state]??4);
const opener=(t,label)=>'<button data-open="'+e(t.code)+'" data-p="'+t.pid+'">'+e(label)+'</button>';
function caseStatus(h){
 const m=phase(h);
 return h.eligibility.status==='Not eligible'?'Eligibility criteria not met':m.current===-1?'Completed':steps[m.current];
}
function journey(){
 const m=phase(home), blocked=home.eligibility.status==='Not eligible', focus=m.current===-1?4:m.current, key=me.role+':'+cid+':'+focus;
 if(activeKey!==key){activeStage=focus;activeKey=key}
 const own=home.tasks.filter(t=>todo(t)&&t.responsible===me.role).sort((a,b)=>weight(a)-weight(b));
 const next=own.find(t=>m.groups[focus].includes(t))||own.find(t=>t.state==='Pending Verification'||t.state==='Returned for Correction');
 const info=home.tasks.find(t=>t.state==='Pending Verification'&&m.groups[focus].includes(t));
 const managerWaiting=(cohort||[]).reduce((n,h)=>n+h.tasks.filter(t=>t.state==='Pending Verification'&&t.responsible==='ARISE Manager').length,0);
 const caseSelect='<label for="cases">Choose a case</label><select id="cases">'+me.cases.map(k=>'<option value="'+k.id+'" '+(k.id==cid?'selected':'')+'>'+e(k.sid+' · '+(caseNames[k.sid]||k.course))+'</option>').join('')+'</select>';
 const cohortTable=acsd()?card('Case tracker','<p class="muted">'+cohort.length+' demo cases · '+managerWaiting+' submissions waiting for ARISE Manager review</p><div class="tracker">'+cohort.map(h=>{
  const p=phase(h), i=p.current<0?4:p.current, pending=h.tasks.find(t=>t.state==='Pending Verification'&&t.responsible==='ARISE Manager')||h.tasks.find(t=>t.state==='Pending Verification')||p.groups[i].find(todo);
  return '<div class="tracker-row"><div><strong>'+e(h.case.sid)+'</strong><br><small>'+e(caseStatus(h))+'</small></div><div>'+p.complete.filter(Boolean).length+' of 5 stages complete<br><small>'+(h.eligibility.status==='Not eligible'?'Eligibility criteria not met':pending?e(pending.title+' · '+pending.responsible):p.current<0?'Case closed':'Waiting for next milestone')+'</small></div><button data-jump="'+h.case.id+'">'+(h.case.id==cid?'Selected case':'Open case')+'</button></div>';
 }).join('')+'</div>'):'';
 const managerQueue=mgr()?card('ARISE review queue',queue.length?queue.map(q=>'<div class="item"><div><strong>'+e(q.title)+'</strong><br><small>'+e(q.student)+' · Ready for review</small></div><button data-jump="'+q.cid+'" data-open="'+e(q.code)+'" data-p="'+q.pid+'">Review</button></div>').join(''):'<p>No submissions are waiting for your review.</p>'):'';
 const display=activeStage??focus, g=m.groups[display];
 const applyReady=m.groups[0].some(t=>t.code==='FORM1'&&t.state==='Approved')&&home.eligibility.status==='Academically eligible';
 const clearanceReady=m.complete[0]&&m.groups[1].length>0&&m.done[1]===m.groups[1].length;
 const placement=display===1?'<div class="placement-summary">'+[
  ...home.placements.map(p=>'<div class="item"><div><b>'+e(p.role_title)+'</b><br><small>'+e(p.legal_name)+' · '+e(p.final_clearance)+'</small></div>'+(mgr()&&p.final_clearance!=='Cleared'?'<button data-clear="'+p.placement_id+'" '+(!clearanceReady?'disabled':'')+'>Verify final clearance</button>':'')+'</div>'),
  ...home.applications.map(a=>'<div class="item"><span>'+e(a.role_title)+' · '+e(a.status)+(mgr()&&a.status==='Submitted'&&home.as_of<=a.close_date?' · Waiting for application window to close':'')+'</span>'+(mgr()&&a.status==='Submitted'?'<button data-selectapp="'+a.application_id+'" '+(!m.complete[0]||home.as_of<=a.close_date?'disabled':'')+'>Select</button>':'')+'</div>'),
  ...(!home.placements.length?home.opportunities.filter(o=>!home.applications.some(a=>a.opportunity_id===o.opportunity_id)).map(o=>'<div class="item"><strong>'+e(o.role_title)+'</strong>'+(me.role==='Student'?'<button data-apply="'+e(o.opportunity_id)+'" '+(!applyReady?'disabled':'')+'>Apply</button>':'')+'</div>'):[])
 ].join('')+(!applyReady&&me.role==='Student'&&!home.placements.length?'<p class="muted">Form 1 approval is needed before you can apply.</p>':'')+(mgr()?'<p><a href="/workspace?role=ARISE+Manager&amp;tool=operations">Manage application windows in ARISE operations</a></p>':'')+'</div>':'';
 const list=g.map(t=>'<div class="item"><div><strong>'+e(t.title)+'</strong><br>'+tag(t.state)+' <small>'+e(t.blocked||(t.state==='Approved'?'':t.responsible===me.role?'Your action':'With '+t.responsible))+'</small></div>'+opener(t,me.role==='ARISE Staff'&&display===0?'Open schedule':t.state==='Approved'||t.blocked||t.responsible!==me.role?'View':t.state==='Pending Verification'?'Review':'Open')+'</div>').join('');
 const count=m.complete.filter(Boolean).length;
 const change=home.notifications.find(n=>n.notes&&/return/i.test(n.action)&&home.tasks.some(t=>t.title===n.title&&t.state==='Returned for Correction'));
 main.innerHTML=(me.role==='Student'&&typeof studentNav==='function'?studentNav('progress'):'')+(acsd()?'<h1>Internship cases</h1>'+cohortTable+managerQueue:'')+
 '<div class="journey-head"><div><span class="kicker">'+e(me.role)+' · '+e(home.case.sid)+'</span><h1>'+(me.role==='Student'?'My internship progress':'Case progress')+'</h1><p>'+e(home.case.program)+' · '+e(home.case.course)+' · '+e(home.case.term)+'</p></div><div>'+caseSelect+'</div></div>'+
 '<div class="grid"><section>'+
 '<div class="card status-card"><strong>'+count+' of 5 stages complete</strong><progress max="5" value="'+count+'" aria-label="Internship stages complete"></progress><p>'+e(caseStatus(home))+' · '+e(home.eligibility.status||'Placement record')+'</p>'+(blocked?'<p>'+e((home.eligibility.reasons||[]).join('; '))+'</p>':'')+'</div>'+
 '<div class="journey-steps" aria-label="Internship stages">'+steps.map((s,i)=>'<button data-stage="'+i+'" aria-pressed="'+(i===display)+'"><small>0'+(i+1)+'</small><strong>'+e(s)+'</strong><span>'+(m.complete[i]?'Complete':m.current===i?'Current':i<m.current?'In progress':'Upcoming')+'</span>'+(m.groups[i].length?'<small>'+m.done[i]+'/'+m.groups[i].length+' forms approved</small>':'')+'</button>').join('')+'</div>'+
 card(e(steps[display]),'<p>'+hints[display]+'</p>'+(display===0&&['Student','ARISE Staff','ARISE Manager'].includes(me.role)?'<p><button data-readiness>Internship Readiness · 5 learning modules</button></p>':'')+placement+(list||'<p class="muted">'+(display===1?'Placement forms appear after a selection is confirmed.':'Forms appear once a placement is assigned. Clearance is required before you can submit internship work.')+'</p>'))+
 '</section><aside>'+card('What happens next?',me.role==='ARISE Staff'&&m.current===0?'<p>Check the submission status here, or open a preparation item to publish its schedule.</p><button data-stage="0">Open preparation</button>':blocked?'<p>Review the eligibility criteria with your academic advisor before applying.</p>':next?'<p><strong>'+e(next.title)+'</strong></p><p>'+(next.state==='Pending Verification'?'Review this submission.':next.state==='Returned for Correction'?'Update the form and resubmit it.':'Open the form to continue.')+'</p>'+opener(next,next.state==='Pending Verification'?'Review submission':'Continue'):m.current===-1?'<p>All stages are complete.</p>':info?'<p><strong>'+e(info.title)+'</strong> is waiting for '+e(info.responsible)+'.</p>':acsd()&&m.current===1&&clearanceReady?'<p>Review the placement and verify final clearance.</p><button data-stage="1">Open placement</button>':'<p>'+hints[focus]+'</p>')+
 (change?card('Correction requested','<strong>'+e(change.title)+'</strong><p>'+e(change.notes)+'</p>'):'')+
 (me.role==='Student'&&home.survey_status.length?card('Evaluation status',home.survey_status.map(t=>'<p>'+e(t.title)+' · '+e(t.state)+'</p>').join('')):'')+(me.role==='Student'?'<details class="card"><summary>Student services</summary><p><button data-service="self-placement">Propose my own placement</button></p><button data-service="concern">Report a concern</button></details>':'')+
 (mgr()?'<p><a href="/workspace?role=ARISE+Manager&amp;tool=operations">ARISE operations</a></p>':'')+
 '</aside></div>';
 $('cases').onchange=async ev=>{cid=Number(ev.target.value);await start()};
 for(const b of main.querySelectorAll('[data-stage]'))b.onclick=()=>{activeStage=Number(b.dataset.stage);journey();main.querySelector('.journey-steps [aria-pressed="true"]')?.focus()};
}
