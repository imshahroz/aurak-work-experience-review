'use strict';
/* Student workspace and the journey renderer that ARISE reuses for a single case. */
const stageSel=JSON.parse(sessionStorage.getItem('stageSel')||'{}');
const setStage=(cid,i)=>{stageSel[cid]=i;sessionStorage.setItem('stageSel',JSON.stringify(stageSel))};

/* ---------- Requirement rows ---------- */
function actionFor(h,t,role){
 const href=recordHref(h.case.id,t.pid,t.code,'journey');
 const mine=t.responsible===role&&!t.blocked&&t.state!=='Approved';
 /* Three labels only, the way the approved journey design sets them out: Start, Continue or View. */
 let label='View',cls='';
 if(mine&&['Returned for Correction','Draft'].includes(t.state)){label='Continue';cls='primary'}
 else if(mine&&t.state==='Pending Verification'){label=role==='Student'?'View':'Review';cls=role==='Student'?'':'primary'}
 else if(mine){label=role==='Student'&&/^SKILL/.test(t.code)?'Start':'Start';cls='primary'}
 return `<a class="btn sm ${cls}" href="${href}" aria-label="${esc(label+': '+docName(t))}">${label}</a>`;
}
/* Who the student is waiting for, in the words the design uses. */
function leadBy(t,role){
 const r=S.reqs[t.code]||{};
 if(t.state==='Approved')return '';
 if(t.state==='Pending Verification')return `<span>${icon('clock','sm')}With ${esc(t.responsible)}</span>`;
 if(r.owner&&r.owner!==role&&role==='Student'){
  const who=/ARISE/.test(r.owner)?'ARISE-led':/supervisor/i.test(r.owner)?'Supervisor-led':esc(r.owner)+'-led';
  return `<span>${icon('user','sm')}${who}, nothing to submit</span>`;
 }
 if(!t.blocked&&t.responsible&&t.responsible!==role)return `<span>${icon('user','sm')}${esc(t.responsible)} to act</span>`;
 return '';
}
function requirementRow(h,t,role){
 const due=dueInfo(t,h.as_of),lines=t.state==='Approved'?[]:reqLines(t);
 const purpose=(S.reqs[t.code]||{}).detail||'';
 return `<li class="req ${t.state==='Returned for Correction'?'returned':''}"><div><div class="title">${docTitle(t)} ${badge(t.state,t.blocked)}${due?pill(due.text,due.cls,due.overdue?'alert':'calendar'):t.due?'':pill('Published plan')}</div>
 ${purpose?`<p class="req-purpose">${esc(us(purpose))}</p>`:''}
 <div class="meta">${leadBy(t,role)}${t.blocked&&t.state!=='Approved'?`<span>${icon('lock','sm')}${esc(relabelText(t.blocked))}</span>`:''}${lines.map(l=>`<span>${icon(l.ic,'sm')}${esc(l.text)}</span>`).join('')}</div>
 ${t.feedback?`<div class="fb"><b>Feedback from ${esc(t.feedback.by)}</b>${esc(t.feedback.notes)}</div>`:''}</div>
 <div class="actions">${t.blocked&&t.state!=='Approved'?'':actionFor(h,t,role)}</div></li>`;
}
/* Inside an open step, finished records fold into one line so the list shows what is outstanding. */
const reqList=(h,ts,role)=>{
 const done=ts.filter(t=>t.state==='Approved'),rest=ts.filter(t=>t.state!=='Approved');
 if(!done.length||!rest.length)return `<ul class="reqs">${ts.map(t=>requirementRow(h,t,role)).join('')}</ul>`;
 return `<ul class="reqs">${rest.map(t=>requirementRow(h,t,role)).join('')}</ul>`
  +`<details class="done-fold"><summary>${icon('check','sm')}${plural(done.length,'record')} already approved</summary>`
  +`<ul class="reqs">${done.map(t=>requirementRow(h,t,role)).join('')}</ul></details>`;
};

/* ---------- Stage panel: Needs action / Waiting / Not yet available / Completed ---------- */
function stageSections(h,tasks,role,opts={}){
 const needs=tasks.filter(t=>classify(t,role)==='needs').sort(byUrgency);
 const waiting=tasks.filter(t=>classify(t,role)==='waiting').sort(byUrgency);
 const blocked=tasks.filter(t=>classify(t,role)==='blocked');
 const done=tasks.filter(t=>t.state==='Approved');
 const mineLabel=role==='Student'?'Your turn':'Needs your action';
 return [
  needs.length?`<section class="sect"><h3>${mineLabel} ${pill(String(needs.length),'bad')}</h3>${reqList(h,needs,role)}</section>`:'',
  waiting.length?`<section class="sect"><h3>Waiting on others ${pill(String(waiting.length),'review')}</h3>${reqList(h,waiting,role)}</section>`:'',
  blocked.length?`<section class="sect"><h3>Not available yet ${pill(String(blocked.length))}</h3>${blocked.length>4?`<details class="fold"><summary>Show ${blocked.length} items that unlock later</summary>${reqList(h,blocked,role)}</details>`:reqList(h,blocked,role)}</section>`:'',
  done.length?`<section class="sect"><details class="fold"><summary>Completed ${pill(String(done.length),'ok')}</summary>${reqList(h,done,role)}</details></section>`:''
 ].join('');
}

/* ---------- Training modules inside Preparation (student) ---------- */
function modulesBlock(h,role,bare){
 const R=S.readiness;if(!R||role!=='Student')return '';
 const passed=R.modules.filter(m=>m.passed).length;
 const evidence=n=>h.tasks.find(t=>t.code==='SKILL'+n);
 return `<section class="sect">${bare?'':`<h3>Training modules ${pill(passed+' of 5 quizzes passed',passed===5?'ok':'review')}</h3>`}
 <p class="small muted" style="margin:-2px 0 8px">Pass each quiz (4 of 5) to unlock the next module, then submit your evidence for ARISE Manager verification.</p>
 <ul class="reqs">${R.modules.map(m=>{
  const ev=evidence(m.number),mgrState=ev?.state||'Not Started';
  const quiz=m.passed?pill('Quiz passed'+(m.best!=null?' · '+m.best+'/5':''),'ok','check'):m.locked?pill('Locked','lock','lock'):pill(m.attempts?'Quiz not passed · best '+m.best+'/5':'Quiz not started','');
  const act=m.locked?`<a class="btn sm" aria-disabled="true">Locked</a>`:!m.passed?`<a class="btn sm primary" href="#/training/${m.number}">${m.attempts?'Retake quiz':'Start module'}</a>`:mgrState==='Approved'?`<a class="btn sm" href="${recordHref(h.case.id,0,'SKILL'+m.number,'journey')}">View</a>`:`<a class="btn sm ${mgrState==='Returned for Correction'?'primary':''}" href="${recordHref(h.case.id,0,'SKILL'+m.number,'journey')}">${mgrState==='Returned for Correction'?'Correct and resubmit':mgrState==='Pending Verification'?'View submission':'Submit evidence'}</a>`;
  return `<li class="req ${mgrState==='Returned for Correction'?'returned':''}"><div><div class="title">${m.number}. ${esc(m.title)} ${quiz} ${m.passed?badge(mgrState):''}</div><div class="meta">${ev&&ev.state==='Pending Verification'?`<span>${icon('clock','sm')}Evidence with ${esc(ev.responsible)}</span>`:''}${m.passed&&mgrState==='Not Started'?`<span>${icon('upload','sm')}Next: submit your evidence</span>`:''}</div>${ev?.feedback?`<div class="fb"><b>Feedback from ${esc(ev.feedback.by)}</b>${esc(ev.feedback.notes)}</div>`:''}</div><div class="actions">${act}</div></li>`;
 }).join('')}</ul>${R.certificate?`<p style="margin-top:8px"><a class="btn sm" href="/readiness/${h.case.id}/certificate" target="_blank" rel="noopener">${icon('award','sm')}View completion certificate</a></p>`:''}</section>`;
}

/* ---------- Placement stage extras ---------- */
function placementCard(h,j,role){
 const mgr=role==='ARISE Manager',student=role==='Student';
 const prepDone=j.complete[0]&&j.complete[1];
 const clearanceReady=prepDone&&j.groups[2].length>0&&j.done[2]===j.groups[2].length;
 const form1=h.tasks.find(t=>t.code==='FORM1'),applyReady=form1?.state==='Approved'&&h.eligibility.status==='Academically eligible';
 const apps=h.applications||[],opps=(h.opportunities||[]).filter(o=>!apps.some(a=>a.opportunity_id===o.opportunity_id));
 const rows=[
  ...h.placements.map(p=>`<li class="req"><div><div class="title">${esc(p.role_title)} ${badge(p.final_clearance==='Cleared'?'Approved':'Pending Verification')}${pill(p.final_clearance==='Cleared'?'Cleared to start':'Clearance '+p.final_clearance.toLowerCase(),p.final_clearance==='Cleared'?'ok':'review')}</div><div class="meta"><span>${icon('briefcase','sm')}${esc(p.legal_name)}</span>${p.start_date?`<span>${icon('calendar','sm')}${fmtDate(p.start_date)} – ${fmtDate(p.end_date)}</span>`:''}</div></div><div class="actions">${mgr&&p.final_clearance!=='Cleared'?`<button class="btn sm primary" data-clear="${h.case.id}:${p.placement_id}" ${clearanceReady?'':'disabled'}>Verify final clearance</button>`:''}</div></li>`),
  ...apps.map(a=>{
   const open=h.as_of<=a.close_date;
   return `<li class="req"><div><div class="title">${esc(a.role_title)} ${pill(a.status,a.status==='Submitted'?'review':'')}</div><div class="meta">${mgr&&a.status==='Submitted'?(open?`<span>${icon('clock','sm')}Application window closes ${fmtDate(a.close_date)}</span>`:!prepDone?`<span>${icon('lock','sm')}Student has outstanding preparation</span>`:''):`<span>${icon('calendar','sm')}Applied · closes ${fmtDate(a.close_date)}</span>`}</div></div><div class="actions">${mgr&&a.status==='Submitted'?`<button class="btn sm primary" data-select="${h.case.id}:${a.application_id}" ${!prepDone||open?'disabled':''}>Select applicant</button>`:''}</div></li>`}),
  ...(!h.placements.length?opps.map(o=>`<li class="req"><div><div class="title">${esc(o.role_title)} ${pill('Open for applications','ok')}</div><div class="meta"><span>${icon('briefcase','sm')}${esc(o.legal_name||'Approved host')}</span><span>${icon('calendar','sm')}Apply by ${fmtDate(o.close_date)}</span></div></div><div class="actions">${student?`<button class="btn sm ${applyReady?'primary':''}" data-apply="${esc(o.opportunity_id)}" ${applyReady?'':'disabled'}>Apply</button>`:''}</div></li>`):[])
 ];
 const note=student&&!h.placements.length&&!applyReady?`<div class="callout" style="margin-bottom:8px">${icon('lock')} Your Confirmation of Eligibility Application (Form 1) must be approved before you can apply.</div>`:'';
 return `<section class="sect"><h3>Internship opportunities and applications</h3>${note}${rows.length?`<ul class="reqs">${rows.join('')}</ul>`:emptyState('Nothing to show yet',student?'Approved opportunities for your course appear here once you are eligible.':'No applications or placements for this case.')}</section>`;
}

/* ---------- Journey page ---------- */
function stepperHtml(h,j,sel,cid){
 return `<ol class="stepper" aria-label="Internship stages">${STAGES.map((s,i)=>{
  const state=j.complete[i]?'Complete':j.current===i&&!j.finished?'In progress':i<j.current?'In progress':'Up next';
  const g=j.groups[i];
  return `<li><button type="button" data-stage="${i}" aria-pressed="${i===sel}" ${i===j.current&&!j.finished?'aria-current="step"':''} class="${j.complete[i]?'done':''} ${i===j.current&&!j.finished?'current':''}" aria-label="Step ${i+1}: ${s.name}. ${state}${g.length?', '+j.done[i]+' of '+g.length+' complete':''}"><span class="step-icon">${icon(['check-circle','book','briefcase','clock','award'][i])}</span><span class="n">${j.complete[i]?icon('check','sm'):''}Step ${i+1}</span><span class="t">${s.name}</span><span class="s">${state}${g.length?' · '+j.done[i]+'/'+g.length:''}</span><span class="step-open">Explore step ${icon('arrow-right','sm')}</span></button></li>`}).join('')}</ol>`;
}
function nextCardHtml(h,ns){
 const href=t=>recordHref(h.case.id,t.pid,t.code,'journey');
 if(ns.kind==='ineligible')return `<div class="next bad"><div><div class="eyebrow">Eligibility</div><h2>You do not meet the academic requirements yet</h2><p class="why">${esc(ns.reasons.join('; ')||'Please review the criteria with your academic advisor.')}</p><p class="why">Speak with your academic advisor about your options. No action is possible in the portal until the criteria are met.</p></div></div>`;
 if(ns.kind==='returned'){
  const t=ns.task;
  return `<div class="next bad"><div><div class="eyebrow">Action needed · returned for correction</div><h2>Fix and resubmit: ${docTitle(t)}</h2>${t.feedback?`<div class="quote"><b>${esc(t.feedback.by)}:</b> ${esc(t.feedback.notes)}</div>`:''}${ns.others.length?`<p class="why" style="margin-top:6px">${plural(ns.others.length,'other record')} also returned.</p>`:''}</div><a class="btn primary" href="${href(t)}">Correct and resubmit ${icon('arrow-right','sm')}</a></div>`;
 }
 if(ns.kind==='action'){
  const t=ns.task,r=S.reqs[t.code]||{},due=dueInfo(t,h.as_of),mod=ns.module;
  const label=mod?(mod.m.attempts?'Retake module '+mod.m.number+' quiz':'Start module '+mod.m.number):t.state==='Draft'?'Continue':'Start';
  const dest=mod?'#/training/'+mod.m.number:href(t);
  return `<div class="next"><div><div class="eyebrow">${ns.sameStage?'Your next step':'You can work on this now'}</div><h2>${mod?esc(mod.m.number+'. '+mod.m.title):docTitle(t)}</h2><p class="why">${esc(mod?'Explore the interactive lesson, practise the topic and pass the quiz with at least 4 of 5. Then submit evidence for verification.':r.detail||'')}</p><div class="meta" style="margin-top:6px;display:flex;gap:6px 14px;flex-wrap:wrap;font-size:.86rem;color:var(--muted)">${due?`<span>${icon('calendar','sm')}${esc(due.text)}</span>`:''}${reqLines(t).map(l=>`<span>${icon(l.ic,'sm')}${esc(l.text)}</span>`).join('')}</div>${ns.others.length?`<p class="small muted" style="margin-top:8px">Also ready: ${ns.others.map(o=>`<a href="${href(o)}">${esc(docName(o))}</a>`).join(' · ')}</p>`:''}</div><a class="btn primary" href="${dest}">${label} ${icon('arrow-right','sm')}</a></div>`;
 }
 if(ns.kind==='waiting')return `<div class="next"><div><div class="eyebrow">Nothing for you to do right now</div><h2>${plural(ns.tasks.length,'requirement')} in review</h2><p class="why">${ns.tasks.map(t=>esc(docName(t))+' (with '+esc(t.responsible)+')').join('; ')}. You will see their decision here. If something is returned, the feedback appears next to the requirement.</p></div></div>`;
 if(ns.kind==='done')return `<div class="next done"><div><div class="eyebrow">Journey complete</div><h2>Every stage is complete</h2><p class="why">Your internship file has been closed. Completed records stay available in each stage.</p></div></div>`;
 return `<div class="next"><div><div class="eyebrow">Up to date</div><h2>No action is needed at the moment</h2><p class="why">The next stage opens once the current one is complete.</p></div></div>`;
}
/* What ARISE needs in order to trust a passed module: how many attempts it took, the best score,
   how fast the passing attempt was, and a way to lift the cap with a reason on the record. */
function moduleAudit(h,role){
 const R=S.readiness;
 if(!R||!['ARISE Manager','ARISE Staff'].includes(role))return '';
 const rows=R.modules.filter(m=>m.attempts);
 if(!rows.length)return `<section class="card"><h2>Training module attempts</h2><p class="small muted">No attempts recorded yet.</p></section>`;
 return `<section class="card"><h2>Training module attempts</h2><ul class="reqs">${rows.map(m=>`<li class="req"><div><div class="title">${m.number}. ${esc(m.title)} ${m.passed?pill('Passed '+m.best+'/5','ok','check'):m.out_of_attempts?pill('Out of attempts','bad','alert'):pill('Best '+m.best+'/5')}</div>
  <div class="meta"><span>${icon('clock','sm')}${plural(m.attempts_used,'attempt')} of ${m.max_attempts} used</span>${m.fastest_seconds!=null?`<span class="${m.fast_pass?'bad':''}">${icon(m.fast_pass?'alert':'check','sm')}passed in ${m.fastest_seconds}s</span>`:''}</div>
  ${m.fast_pass?'<p class="small bad">Passed faster than the questions can be read. Worth checking before the evidence is verified.</p>':''}</div>
  <div class="actions"><button class="btn sm" type="button" data-reset-module="${m.number}">Reset attempts</button></div></li>`).join('')}</ul>
  <p class="small muted" style="margin-top:8px">Questions and options are served in a different order on every attempt, and ${R.max_attempts} attempts are allowed before the module locks.</p></section>`;
}
function bindModuleAudit(view,h,after){
 $$('[data-reset-module]',view).forEach(b=>b.onclick=()=>{
  const n=b.dataset.resetModule;
  dialog('Reset module '+n+' attempts','<p class="small muted">The student gets a fresh set of attempts. The reason is recorded against the case.</p><div class="field"><label for="rs-note">Reason</label><textarea id="rs-note"></textarea></div><p class="err" id="rs-err" role="alert"></p>',
   '<button class="btn primary" type="button" id="rs-go">Reset attempts</button>');
  $('#rs-go').onclick=async()=>{
   try{await api('/readiness/'+h.case.id+'/lesson/'+n+'/reset',{note:$('#rs-note').value});closeDialog();toast('Attempts reset.');if(after)await after()}
   catch(ex){$('#rs-err').textContent=ex.message}
  };
 });
}
function asideHtml(h,role,opts={}){
 const total=h.tasks.length,done=h.tasks.filter(t=>t.state==='Approved').length;
 const dl=h.tasks.filter(t=>t.due&&t.state!=='Approved').map(t=>({t,d:dueInfo(t,h.as_of)})).filter(x=>x.d&&(x.d.overdue||x.d.soon||dayDiff(h.as_of,x.t.due)<=45)).sort((a,b)=>a.t.due.localeCompare(b.t.due)).slice(0,4);
 const act={submit:'submitted',return:'returned',approve:'approved',draft:'saved a draft for','Attachment saved':'attached a file to'};
 const feed=h.notifications.filter(n=>act[n.action]).slice(0,4);
 if(opts.compact)return `<section class="card"><h2>Deadlines</h2>${dl.length?`<ul class="timeline">${dl.map(x=>`<li class="${x.d.overdue?'bad':''}"><b><a href="${recordHref(h.case.id,x.t.pid,x.t.code,'journey')}">${esc(docName(x.t))}</a></b><div class="when">${fmtDate(x.t.due)} · ${esc(x.d.text)}</div></li>`).join('')}</ul>`:'<p class="small muted">No deadlines in the next 45 days. Dates appear here as ARISE publishes them.</p>'}</section>
 <section class="card flat"><h2>Need help?</h2><p class="small muted">Read the manual-based FAQs, propose your own host, or report a concern.</p><p style="margin-top:8px"><a class="btn sm" href="#/support">Open Help &amp; Support</a></p></section>`;
 return `<section class="card"><h2>Overall progress</h2><div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}" aria-label="Approved records"><i style="width:${total?100*done/total:0}%"></i></div><p class="small muted" style="margin-top:8px">${done} of ${total} records approved</p></section>
 <section class="card"><h2>Deadlines</h2>${dl.length?`<ul class="timeline">${dl.map(x=>`<li class="${x.d.overdue?'bad':''}"><b><a href="${recordHref(h.case.id,x.t.pid,x.t.code,'journey')}">${esc(docName(x.t))}</a></b><div class="when">${fmtDate(x.t.due)} · ${esc(x.d.text)}</div></li>`).join('')}</ul>`:'<p class="small muted">No deadlines in the next 45 days. Dates appear here as ARISE publishes them.</p>'}</section>
 <section class="card"><h2>Recent updates</h2>${feed.length?`<ul class="timeline">${feed.map(n=>`<li class="${n.action==='return'?'bad':n.action==='approve'?'ok':''}"><b>${esc(relabelText(n.title))}</b><div class="when">${esc(act[n.action])} · ${fmtDate(n.ts)}</div>${n.notes&&n.action==='return'?`<div class="note small">${esc(n.notes)}</div>`:''}</li>`).join('')}</ul>`:'<p class="small muted">Updates appear here as work progresses.</p>'}</section>
 ${role==='Student'?`<section class="card flat"><h2>Need help?</h2><p class="small muted">Read the manual-based FAQs, propose your own host, or report a concern.</p><p style="margin-top:8px"><a class="btn sm" href="#/support">Open Help &amp; Support</a></p></section>`:''}`;
}

function journeyPage(h,role,opts={}){
 const j=journeyOf(h),sel=stageSel[h.case.id]??(j.finished?4:j.current);
 const ns=role==='Student'?nextStep(h,S.readiness):null;
 const stage=STAGES[sel],tasks=j.groups[sel];
 const forModules=sel===1&&role==='Student'&&S.readiness;
 const stageTasks=forModules?tasks.filter(t=>!/^SKILL[1-5]$/.test(t.code)):tasks;
 const stageBody=stageSections(h,stageTasks,role)||(tasks.length?'':emptyState(sel===3?'Internship records appear after placement clearance':'Records for this stage appear once a placement is confirmed','Nothing is required from you here yet.'));
 const approvedHere=j.done[sel],totalHere=tasks.length;
 const staff=role!=='Student';
 const caseInfo=staff?`<section class="card"><h2>Case summary</h2><dl class="kv"><dt>Student</dt><dd>${esc(h.case.sid)}</dd><dt>Program</dt><dd>${esc(h.case.program)}</dd><dt>School</dt><dd>${esc(h.case.school)}</dd><dt>Course</dt><dd>${esc(h.case.course)} · ${esc(h.case.term)}</dd><dt>CGPA</dt><dd>${esc(h.case.cgpa)} · ${esc(h.case.earned_credits)} credits</dd><dt>Eligibility</dt><dd>${pill(h.eligibility.status||'Unknown',h.eligibility.status==='Not eligible'?'bad':'ok')}</dd></dl>${(h.eligibility.reasons||[]).length?`<p class="small muted" style="margin-top:8px">${esc(h.eligibility.reasons.join('; '))}</p>`:''}</section>`+moduleAudit(h,role):'';
 return `${staff?'':''}<div class="stack">
 ${staff?'':nextCardHtml(h,ns)}
 <div>${stepperHtml(h,j,sel,h.case.id)}</div></div>
 <div class="cols" style="margin-top:var(--s5)"><div>
  <div class="card-head"><div><h2 id="stage-h" tabindex="-1">${stage.name}${j.complete[sel]?' '+pill('Complete','ok','check'):''}</h2><p class="muted small" style="margin-top:2px">${esc(stage.hint)}</p></div>${totalHere?`<span class="muted small">${approvedHere} of ${totalHere} approved</span>`:''}</div>
  ${sel===0&&j.notEligible?`<div class="callout bad" style="margin-top:12px"><strong>${icon('alert')} Academic requirements not met</strong>${esc((h.eligibility.reasons||[]).join('; '))}</div>`:''}
  ${stageBody}${forModules?modulesBlock(h,role):''}${sel===2?placementCard(h,j,role):''}
 </div><aside class="stack">${caseInfo}${asideHtml(h,role)}</aside></div>`;
}
function bindJourney(root,h,rerender){
 bindModuleAudit(root,h,async()=>{S.readiness=await api('/readiness/'+h.case.id).catch(()=>null);if(rerender)await rerender(false)});
 if(root._jb)root.removeEventListener('click',root._jb);
 root._jb=async ev=>{
  const b=ev.target.closest('button');if(!b)return;
  const q=b.dataset;
  try{
   if('stage'in q){setStage(h.case.id,+q.stage);rerender();$('#stage-h')?.focus({preventScroll:false});return}
   if('apply'in q){b.disabled=true;await api('/campus/'+h.case.id+'/apply/'+encodeURIComponent(q.apply),{});toast('Application submitted.');await rerender(true)}
   if('select'in q){const [cid,aid]=q.select.split(':');b.disabled=true;await api('/api/applications/'+aid+'/select',{});toast('Applicant selected. Assign the host representative and complete clearance.');await rerender(true)}
   if('clear'in q){const [cid,pid]=q.clear.split(':');b.disabled=true;await api('/campus/'+cid+'/'+pid+'/clearance',{});toast('Placement cleared.');await rerender(true)}
  }catch(ex){toast(ex.message,true);b.disabled=false}
 };
 root.addEventListener('click',root._jb);
}

/* ---------- Training modules ---------- */
async function viewTraining(view,n,params){
 const cid=+(params.get('case')||S.cid);
 if(!S.me.cases.some(k=>k.id===cid)){view.innerHTML=pageHead({title:'Career Preparation'})+emptyState('No case selected');return}
 if(!S.home||S.home.case.id!==cid)S.home=await loadHome(cid);
 const sum=await api('/readiness/'+cid),count=sum.modules.filter(m=>m.passed).length;
 const ev=num=>S.home.tasks.find(t=>t.code==='SKILL'+num);
 const crumbs=[{label:'Career Preparation',href:n?'#/training':''}];
 const cert=sum.certificate?`<a class="btn sm" href="/readiness/${cid}/certificate" target="_blank" rel="noopener">${icon('award','sm')}View completion certificate</a>`:'';
 if(!n||sum.modules[n-1]?.locked){
  view.innerHTML=pageHead({crumbs:[{label:'Home',href:'#/'+roleHome(S.me.role)},{label:'Career Preparation'}],title:'Career Preparation',lead:'Five training modules. Walk the lesson one section at a time, then answer a five-question check. Score at least 4 of 5 to unlock the next module.',actions:cert})+
  `<div class="card" style="margin-bottom:var(--s4)"><div class="card-head"><h2>${count} of 5 modules passed</h2></div><div class="progress"><i style="width:${count*20}%"></i></div></div><ul class="reqs">${sum.modules.map(m=>{
   const e=ev(m.number);
   return `<li class="req"><div><div class="title">${m.number}. ${esc(m.title)} ${m.passed?pill('Quiz passed · best '+m.best+'/5','ok','check'):m.locked?pill('Locked','lock','lock'):m.attempts?pill('Not passed · best '+m.best+'/5',''):pill('Ready to start','review')}${m.passed&&e?badge(e.state):''}</div><div class="meta">${m.locked?`<span>${icon('lock','sm')}Pass module ${m.number-1} first</span>`:''}${m.attempts?`<span>${plural(m.attempts,'attempt')}</span>`:''}</div></div><div class="actions"><a class="btn sm ${!m.passed&&!m.locked?'primary':''}" href="#/training/${m.number}${cid!==S.cid?'?case='+cid:''}" ${m.locked?'aria-disabled="true"':''}>${m.passed?'Review lesson':m.locked?'Locked':m.attempts?'Retake quiz':'Start module'}</a></div></li>`}).join('')}</ul>`;
  return;
 }
 const m=await api('/readiness/'+cid+'/lesson/'+n);
 const e=ev(n);
 const prev=m.history.length?`<details class="fold" ${!m.passed?'open':''}><summary>Quiz results · latest score ${m.history[0].score}/5</summary><div style="padding:var(--s4)"><ol>${m.feedback.map((r,i)=>`<li style="margin-bottom:10px"><b>${esc(m.questions[i].prompt)}</b><br>Your answer: ${esc(m.questions[i].options[r.selected])}<br>Correct answer: ${esc(m.questions[i].options[r.correct])}<br><span class="muted">${esc(r.explanation)}</span></li>`).join('')}</ol><h3>Attempt history</h3><ul>${m.history.map(a=>`<li>${esc(fmtStamp(a.attempted_at))} · ${a.score}/5</li>`).join('')}</ul></div></details>`:'';
 const after=m.passed?`<div class="callout ok"><strong>${icon('check')} Quiz passed</strong>Your score is saved${n<5?' and the next module is unlocked':''}. Your training evidence still needs ARISE Manager verification before this requirement counts as approved.<div class="actions" style="margin-top:10px">${e?`<a class="btn primary sm" href="${recordHref(cid,0,'SKILL'+n,'training')}">${e.state==='Approved'?'View approved evidence':e.state==='Pending Verification'?'View submission':e.state==='Returned for Correction'?'Correct and resubmit evidence':'Submit evidence'}</a>`:''}${n<5?`<a class="btn sm" href="#/training/${n+1}">Next module</a>`:cert}</div></div>`:'';
 view.innerHTML=pageHead({crumbs:[{label:'Home',href:'#/'+roleHome(S.me.role)},{label:'Career Preparation',href:'#/training'},{label:'Module '+n}],title:m.title,lead:m.outcome,actions:`<span class="badge ${m.passed?'ok':''}">Module ${n} of 5</span>`})+
 `<div class="cols"><div class="stack lesson">${after}${prev}${lessonStepper(n,m,esc)}${isStudent()?practiceCard(n,esc):''}
 ${m.locked?`<section class="card"><h2>Knowledge check</h2><p class="callout warn">${icon('alert')}<span>You have used all ${m.max_attempts} attempts for this module. Contact ARISE: they can review your attempts and reset them.</span></p></section>`:''}
 ${m.can_submit?`<section class="card" id="quiz-card"><h2>Knowledge check</h2><p class="muted small" style="margin-bottom:var(--s3)">Five questions, one at a time. You need at least 4 correct to pass, and you have ${m.attempts_left} of ${m.max_attempts} attempts left. The questions come in a different order each time. Answers and explanations appear once you submit.</p><button class="btn primary" id="quiz-begin" type="button">${m.history.length?'Retake the check':'Start the check'}</button><form id="quiz" hidden><p class="q-prog" id="q-prog">Question 1 of ${m.questions.length}</p>${m.questions.map((q,i)=>`<fieldset class="q" ${i?'hidden':''}><legend>${esc(q.prompt)}</legend>${q.options.map((o,j)=>`<label class="opt"><input type="radio" required name="q${i}" value="${j}"><span>${esc(o)}</span></label>`).join('')}</fieldset>`).join('')}<p class="err" id="q-warn" role="alert"></p><p class="err" id="quiz-err" role="alert"></p><div class="q-nav"><button type="button" class="btn" id="q-back" disabled>Back</button><button type="button" class="btn primary" id="q-next">Next question ${icon('arrow-right','sm')}</button><button class="btn primary" type="submit" hidden>Submit all five answers</button></div></form></section>`:m.passed?'':`<div class="callout">Switch to the Student role to take this quiz.</div>`}</div>
 <aside class="stack"><section class="card"><h2>Modules</h2><ol class="timeline">${sum.modules.map(x=>`<li class="${x.passed?'ok':''}"><b>${x.number===n?esc(x.title):`<a href="#/training/${x.number}"${x.locked?' aria-disabled="true"':''}>${esc(x.title)}</a>`}</b><div class="when">${x.passed?'Passed':x.locked?'Locked':'Available'}</div></li>`).join('')}</ol></section></aside></div>`;
 bindLessonStepper(view);
 if(isStudent())bindLessonPractice(n,cid,view);
 const begin=$('#quiz-begin');
 if(begin){
  begin.onclick=()=>{$('#quiz').hidden=false;begin.hidden=true;bindQuizFlow(view)};
  $('#quiz').onsubmit=async ev=>{
   ev.preventDefault();const btn=ev.submitter;btn.disabled=true;
   try{const fd=new FormData(ev.target),r=await api('/readiness/'+cid+'/lesson/'+n,{token:m.token,answers:m.questions.map((_,i)=>Number(fd.get('q'+i)))});
    toast(r.passed?'Passed · '+r.score+'/5. Your score is saved.':'Score '+r.score+'/5. Review the feedback and try again.',!r.passed);
    await viewTraining(view,n,params);window.scrollTo({top:0});$('#page-title')?.focus();
   }catch(ex){$('#quiz-err').textContent=ex.message;btn.disabled=false}
  };
 }
}

/* ---------- My forms (flat index) ---------- */
function recordRows(h){return h.tasks.map(t=>({...t,cid:h.case.id,sid:h.case.sid,asof:h.as_of}))}
function recordsTable(rows,{student=false,from=''}={}){
 if(!rows.length)return emptyState('No records match','Clear a filter or search term to see more.');
 return `<div class="tablewrap"><table class="t"><thead><tr>${student?'<th scope="col">Student</th>':''}<th scope="col">Record</th><th scope="col">Stage</th><th scope="col">Status</th><th scope="col">With</th><th scope="col">Deadline</th><th scope="col"><span class="sr-only">Action</span></th></tr></thead><tbody>${rows.map(r=>{
  const due=dueInfo(r,r.asof);
  return `<tr>${student?`<td><a href="#/students/${r.cid}">${esc(r.sid)}</a></td>`:''}<td><b>${docTitle(r)}</b></td><td>${esc(r.stage.replace(/^\d+ · /,''))}</td><td>${badge(r.state,r.blocked)}</td><td>${r.state==='Approved'?'<span class="muted">–</span>':r.blocked?'<span class="muted">Blocked</span>':esc(r.responsible||'–')}</td><td>${r.due?fmtDate(r.due)+(due&&due.cls?'<br>'+pill(due.text,due.cls):''):'<span class="muted">Not set</span>'}</td><td class="act">${r.pending?'<span class="muted small">Not open yet</span>':`<a class="btn sm ${r.responsible===S.me.role&&r.state!=='Approved'&&!r.blocked?'primary':''}" href="${recordHref(r.cid,r.pid,r.code,from)}" aria-label="Open ${esc(docName(r))}${student?' for '+esc(r.sid):''}">Open</a>`}</td></tr>`}).join('')}</tbody></table></div>`;
}
async function viewStudentForms(view,params){
 await loadCurrent();const h=S.home;S.asof=h.as_of;
 /* The manual has six numbered Forms. This page is those six and nothing else, so the count here
    matches the count in the manual. Templates and preparation steps live on the journey. */
 const FORMS=['FORM1','F2','F3','F4','F5','F6'];
 const mine=Object.fromEntries(recordRows(h).filter(r=>FORMS.includes(r.code)).map(r=>[r.code,r]));
 const rows=FORMS.map(code=>mine[code]||{code,cid:h.case.id,sid:h.case.sid,asof:h.as_of,pending:true,
   title:(S.reqs[code]||{}).title||code,stage:(S.reqs[code]||{}).stage||'',state:'Not started',responsible:'',due:null});
 const apps=h.applications||[];
 view.innerHTML=pageHead({title:'My Applications & Documents',lead:'Your application reference, the six forms in the AURAK Work Experience Training Manual, and the opportunities you applied to.'})+
 `<section class="card appref"><div><h2>Application reference</h2><p class="small muted">One application per student, course and cycle. Quote this reference when you contact ARISE.</p></div><p class="appref-id">${esc(h.case.app_id||'Not issued yet')}</p><dl class="kv"><dt>Student ID</dt><dd>${esc(h.case.sid)}</dd><dt>Course and cycle</dt><dd>${esc(h.case.course)} · ${esc(h.case.term)}</dd><dt>School</dt><dd>${esc(h.case.school||'')}</dd></dl></section>`+
 `<h2 class="sec-h">My forms</h2>`+
 recordsTable(rows,{from:'forms'})+
 `<p class="small muted" style="margin-top:14px">Your logbook, weekly reports, attendance sheet and the other templates are on <a href="#/journey">your journey</a>, with the step they belong to.</p>`+
 `<h2 class="sec-h">My applications</h2>`+
 (apps.length?`<ul class="reqs">${apps.map(a=>`<li class="req"><div><div class="title">${esc(a.role_title)} ${pill(a.status,a.status==='Submitted'?'review':a.status==='Selected'?'ok':'')}</div><div class="meta"><span>${icon('calendar','sm')}Applications close ${fmtDate(a.close_date)}</span></div></div><div class="actions"><a class="btn sm" href="#/opportunities">View</a></div></li>`).join('')}</ul>`:emptyState('You have not applied to an opportunity yet','Approved opportunities for your course appear under Find an Internship once your eligibility application is approved.'));
}
const debounce=(fn,ms)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms)}};

/* ---------- Support ---------- */
const SUPPORT_FAQ=[
 ['Getting started','How do I get a placement request letter?','Ask ARISE for support with a proposed employer. The coordinating team sends the host expectations document and placement request letter to the proposed host as part of placement arrangements.'],
 ['Getting started','When should I apply for work experience?','Submit Form 1 through the published channel before your intended term. The manual gives planning dates of 15 March for Fall, 15 September for Spring and 15 January for Summer. Follow the published calendar for your cycle and contact ARISE if you need to submit a late request with reasons.'],
 ['Getting started','Who is eligible to apply?','Your School checks the course and cohort study plan, prerequisites and written academic approvals. The general catalog rule requires at least two years of coursework, a CGPA of 2.0 or higher, and approval from the Academic Advisor and School Internship Coordinator. A School may require more. A coursework or CGPA exception requires a Dean recommendation and Provost approval.'],
 ['Getting started','What must I complete before I can start?','Complete the required preparation, both workshops, assigned skilling modules, academic briefing and a passing Work Readiness Assessment. A suitable host, written acceptance, initial site review, approved training plan, signed agreement and final clearance are also required before training begins. Open My journey to see your own pending actions.'],
 ['Getting started','Is the 16-week preparation period the internship itself?','No. The 16-week preparation plan comes before enrollment and does not add internship credit hours. A standard three-credit workplace placement normally runs for eight weeks.'],
 ['Getting started','What if I miss a required workshop?','Complete an approved make-up activity and submit its required evidence before placement clearance. Check your published preparation plan or contact ARISE for the approved session and deadline.'],
 ['Placement','Can I find my own internship company?','Yes. Submit the proposed host and role through the portal for coordination. Student-sourced and University-matched placements follow the same School suitability, site safety, training-plan, acceptance and agreement checks. Use “Propose my own placement” below.'],
 ['Placement','What proof of acceptance must the company provide?','AURAK obtains written host acceptance identifying the student, course, site and department, duties, dates, work pattern, hours and named Training Entity Supervisor. The School confirms that the duties fit the course learning outcomes.'],
 ['Placement','Can I use the company where I already work?','You may propose your current employer. Provide written confirmation of the training department, supervisor, duties and schedule. The School Coordinator and Dean must approve the proposed duties and supervision; the training plan must show relevant learning outcomes and how supervised hours and performance will be verified. The manual does not require a different department in every case.'],
 ['Placement','Can the internship be paid?','Yes. The host may offer a paid or voluntary placement. Any agreed remuneration is recorded in Form 3 and the approved placement terms.'],
 ['Placement','Can the placement be in another UAE emirate?','Yes, if the host and site meet the School’s academic suitability, supervision, safety and approval requirements. Confirm the actual location in Form 3 before placement clearance.'],
 ['Placement','Can I do the placement outside the UAE?','Yes, with advance approval. Submit the host, duties, supervisor, schedule, insurance and emergency information before making travel commitments. AURAK completes the international suitability and remote site review, monitoring arrangements, agreements and clearance before registration and travel.'],
 ['Placement','Can I take another course during my placement?','Concurrent courses require the School Dean’s approval. The placement schedule must still fit the academic timetable and approved hours.'],
 ['Placement','Can I change employer or start at a new site?','Do not move to a new site on your own. Notify ARISE and your Academic Supervisor, give reasons in writing, and wait for the School’s review and written approval of any reassignment before starting at the new site. Report an immediate safety risk as soon as it is safe to do so.'],
 ['Placement','Can I start my placement before the semester begins?','Only after academic and placement clearance, all required signatures and registration in the correct course before training starts. An earlier date must be included in the approved placement schedule; the manual does not grant automatic early-start permission.'],
 ['Placement','When will the internship course appear in my schedule?','The manual does not promise that the course is added a fixed number of days before the semester. Registration is coordinated with the Registrar and must be completed for the correct course before training starts. Check the published registration calendar and your case status.'],
 ['During the placement','How many hours do I need?','AURAK requires at least 80 verified workplace hours per credit: 80 for one credit, 160 for two and 240 for three. A standard three-credit placement is eight weeks and at least 240 hours. If your approved plan requires two separate three-credit courses, each needs distinct hours, for at least 480 in total. Complete the full approved schedule even if you reach the hour minimum early.'],
 ['During the placement','Can I work longer hours during Ramadan?','No. The daily placement schedule during Ramadan must not exceed six hours. Your approved plan must still provide a feasible way to complete the course requirements.'],
 ['During the placement','How are my attendance and work recorded?','Record your actual start and end times, breaks, absences and daily tasks in the approved attendance sheet and logbook. Your host supervisor verifies hours and tasks; your Academic Supervisor reviews the records and gives weekly feedback.'],
 ['During the placement','What if I have a concern about safety or inappropriate duties?','Report concerns immediately to both ARISE and your Academic Supervisor through the designated channels. If your supervisor is unavailable or involved in the concern, contact ARISE and the School Work Experience Coordinator. Move to safety first if there is an immediate risk. Use “Report a concern” below.'],
 ['Completing the placement','What do I submit at the end?','Follow your course deadlines for eight weekly reports, verified attendance and logbook, final report with a one-page summary, final presentation and post-placement meeting. Submit Form 4 to evaluate the experience; the host sends its performance assessment directly to the Academic Supervisor. Send the host a letter of appreciation using the manual’s template.'],
 ['Completing the placement','What do I need to pass?','Meet the verified hour requirement for your registered course, complete the approved duration and receive a satisfactory host evaluation. Your Academic Supervisor applies the approved syllabus and assigns the final grade. These mandatory conditions apply even if your weighted assignment score is high.']
];
async function viewSupport(view){
 await loadCurrent();const h=S.home;
 view.innerHTML=pageHead({title:'Help & Support',lead:'Quick answers from the AURAK Work Experience Manual, plus a way to contact ARISE about a host or concern.'})+
 `<section class="card faq-card"><div class="faq-head"><div><h2>Frequently asked questions</h2><p class="small muted">Select a question to read the answer. Your published course plan and deadlines govern your individual case.</p></div><label class="faq-search">Find an answer<input id="faq-search" type="search" placeholder="Search hours, forms, placement…" aria-label="Search frequently asked questions"></label></div><div id="faq-list">${[...new Set(SUPPORT_FAQ.map(([category])=>category))].map(category=>`<section class="faq-section"><h3>${esc(category)}</h3>${SUPPORT_FAQ.filter(([c])=>c===category).map(([,q,a])=>`<details class="faq-item"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>`).join('')}</div><p id="faq-empty" class="muted" role="status" hidden>No matching questions. Try another term or use the support options below.</p></section><div class="cols"><div class="stack">
 <section class="card"><h2>Propose my own placement</h2><p class="muted small" style="margin-bottom:var(--s3)">Already have an employer in mind? Give ARISE the details and the written acceptance reference.</p><form class="form" id="own" onsubmit="return false">${[['company','Company'],['role','Proposed role'],['duties','Duties'],['reference','Written host acceptance reference']].map(([k,l])=>`<div class="field"><label for="s-${k}">${l}</label><input id="s-${k}" type="text"></div>`).join('')}<p class="err" id="own-err" role="alert"></p><div><button class="btn primary" type="submit">Submit to ARISE</button></div></form></section>
 <section class="card"><h2>Report a concern</h2><p class="muted small" style="margin-bottom:var(--s3)">Describe what happened. ARISE and your academic supervisor are notified.</p><form class="form" id="concern" onsubmit="return false"><div class="field"><label for="s-summary">What happened?</label><textarea id="s-summary"></textarea></div><p class="err" id="concern-err" role="alert"></p><div><button class="btn primary" type="submit">Submit to ARISE</button></div></form></section></div>
 <aside class="stack">${h.survey_status.length?`<section class="card"><h2>Evaluation status</h2><ul class="timeline">${h.survey_status.map(t=>`<li><b>${docTitle(t)}</b><div class="when">${esc((STATUS[t.state]||{label:t.state}).label)}</div></li>`).join('')}</ul></section>`:''}<section class="card flat"><h2>Who to ask</h2><p class="small muted">Questions about eligibility: your academic advisor. Questions about deadlines or evidence: ARISE.</p></section></aside></div>`;
 const send=async(service,fields,errId)=>{
  const x=Object.fromEntries(fields.map(k=>[k,$('#s-'+k).value]));x.pid=h.placements[0]?.placement_id;
  try{const v=await api('/campus/'+h.case.id+'/student-service/'+service,x);toast(v.message);fields.forEach(k=>$('#s-'+k).value='');$('#'+errId).textContent=''}catch(ex){$('#'+errId).textContent=ex.message}
 };
 $('#own').addEventListener('submit',ev=>{ev.preventDefault();send('self-placement',['company','role','duties','reference'],'own-err')});
 $('#concern').addEventListener('submit',ev=>{ev.preventDefault();send('concern',['summary'],'concern-err')});
 $('#faq-search').oninput=ev=>{const q=ev.target.value.trim().toLowerCase();let found=0;$$('.faq-section',view).forEach(section=>{let count=0;$$('.faq-item',section).forEach(item=>{const match=item.textContent.toLowerCase().includes(q);item.hidden=!match;if(match){count++;found++}});section.hidden=!count});$('#faq-empty').hidden=!!found};
}
