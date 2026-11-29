'use strict';
/* ARISE workspace (Operations, Review queue, Students, Placements, Records, Program Configuration) and the home for other roles. */

/* ---------- Operations: Plotly Dash dashboard kept mounted so filters and position survive opening a record ---------- */
let opsFrame=null,opsQuery='';
const OPS_KEYS=['m','sid','stage','term','q','tab'];
const opsQs=p=>{const o=new URLSearchParams();OPS_KEYS.forEach(k=>{if(p.get(k))o.set(k,p.get(k))});return o.toString()};
async function showOps(params){
 const host=$('#ops-host'),want=opsQs(params);
 if(!opsFrame){
  host.innerHTML=`<div id="ops-head"></div><iframe id="ops-frame" title="ARISE Operations dashboard" src="/insights/${want?'?'+want:''}"></iframe>`;
  opsFrame=$('#ops-frame');opsQuery=want;
 }else if(want&&want!==opsQuery){opsFrame.src='/insights/?'+want;opsQuery=want}
 await loadQueue().catch(()=>{});
 const n=S.queue.length;
 $('#ops-head').innerHTML=pageHead({title:'ARISE Operations',lead:'Today’s picture of eligibility, preparation, verification and placement. Select a card or chart to see the records behind it.',
  actions:isManager()?`<a class="btn ${n?'primary':''}" href="#/queue">${icon('check-circle','sm')}${n?'Review '+plural(n,'pending verification'):'Review queue is clear'}</a>`:`<a class="btn primary" href="#/students">${icon('users','sm')}View students</a>`});
 updateNavCounts();
}
function resetOps(){opsFrame=null;opsQuery='';$('#ops-host').innerHTML=''}
function onOpsMessage(d){
 if(d.type==='insights-height'&&opsFrame&&Number.isFinite(d.height))opsFrame.style.height=Math.min(4000,Math.max(560,d.height+8))+'px';
 if(d.type==='ops-state'&&typeof d.query==='string'){opsQuery=d.query;if(location.hash.startsWith('#/operations'))history.replaceState(null,'','#/operations'+(d.query?'?'+d.query:''))}
 if(d.type==='open-route'&&/^#\/(record|students)\/[\w\/%.?=&-]+$/.test(String(d.hash)))location.hash=d.hash;
}

/* ---------- Review queue ---------- */
async function viewQueue(view,rest){
 await loadQueue();
 const details=await Promise.all(S.queue.slice(0,40).map(q=>api('/campus/'+q.cid+'/'+q.pid+'/'+q.code).then(d=>({q,d})).catch(()=>({q,d:null}))));
 if(!details.length){
  view.innerHTML=pageHead({crumbs:[{label:'ARISE Operations',href:'#/operations'},{label:'Review queue'}],title:'Review queue',lead:'Submissions waiting for your verification.'})+`<div class="empty"><strong>Nothing is waiting for you</strong>New submissions appear here as soon as students send them. <p style="margin-top:12px"><a class="btn" href="#/operations">Back to Operations</a></p></div>`;
  updateNavCounts();return;
 }
 const key=x=>x.cid+'/'+x.pid+'/'+x.code;
 const wide=!matchMedia('(max-width:1020px)').matches;
 let sel=rest.length>=3?details.find(x=>key(x.q)===rest[0]+'/'+rest[1]+'/'+rest[2]):null;
 if(!sel&&wide){sel=details[0];history.replaceState(null,'','#/queue/'+key(sel.q))}
 view.innerHTML=pageHead({crumbs:[{label:'ARISE Operations',href:'#/operations'},{label:'Review queue'}],title:'Review queue',lead:'Evidence, context and your decision on one screen. '+plural(details.length,'submission')+' waiting.'})+
 `<div class="split ${sel?'has-detail':''}"><ul class="qlist" aria-label="Submissions waiting for review">${details.map(({q,d})=>{
   const subs=d?d.history.filter(h=>h.action==='submit'):[],again=d&&d.history.some(h=>h.action==='return');
   return `<li><a href="#/queue/${key(q)}" ${sel&&key(sel.q)===key(q)?'aria-current="true"':''}><b>${esc(q.student)}</b>${esc(q.title)}<br><small>${subs.length?'Submitted '+fmtDate(subs[subs.length-1].ts):''}</small> ${again?pill('Resubmitted','warn'):''}</a></li>`}).join('')}</ul>
 <section class="pane" aria-live="polite" id="q-pane">${sel?loading('Loading submission…'):emptyState('Choose a submission','Select one from the list to review it.')}</section></div>`;
 if(!sel)return;
 const idx=details.indexOf(sel);
 const pane=$('#q-pane');
 await mountRecord(pane,sel.q.cid,sel.q.pid,sel.q.code,{mode:'pane',head:true,
  done:async(action,d)=>{
   toast((action==='approve'?'Approved and signed: ':'Returned for correction: ')+d.title+(details.length>1?'. '+plural(details.length-1,'submission')+' left.':'. Queue is clear.'));
   await loadQueue();updateNavCounts();
   const rem=details.filter(x=>x!==sel),next=rem[idx]||rem[0];
   location.hash=next?'#/queue/'+key(next.q):'#/queue';
   if(!next)route();
  }});
}

/* ---------- Students ---------- */
function stageCell(s){return s.notEligible?pill('Not eligible','bad'):s.finished?pill('Complete','ok','check'):`<b>${esc(s.stage)}</b>`}
async function viewStudents(view,params){
 await loadCurrent();await loadCohort();
 const q=(params.get('q')||'').toLowerCase(),stage=params.get('stage')||'',st=params.get('status')||'';
 const rows=S.cohort.map(h=>({h,s:caseSummary(h)})).filter(({h,s})=>{
  if(q&&!(h.case.sid+' '+h.case.program+' '+h.case.course).toLowerCase().includes(q))return false;
  if(stage&&String(s.j.current)!==stage)return false;
  if(st==='action'&&!s.pendingMgr.length)return false;
  if(st==='returned'&&!s.returned.length)return false;
  if(st==='overdue'&&!s.overdue.length)return false;
  if(st==='ineligible'&&!s.notEligible)return false;
  return true;
 });
 view.innerHTML=pageHead({crumbs:[{label:'ARISE Operations',href:'#/operations'},{label:'Students'}],title:'Students',lead:'Every student in the cycle, where they are in the journey, and what happens next.'})+
 `<form class="filters" role="search" onsubmit="return false"><label class="grow">Search<input id="s-q" type="search" value="${esc(params.get('q')||'')}" placeholder="Student ID, programme or course"></label>
 <label>Stage<select id="s-stage"><option value="">All stages</option>${STAGES.map((x,i)=>`<option value="${i}" ${stage===String(i)?'selected':''}>${x.name}</option>`).join('')}</select></label>
 <label>Status<select id="s-st"><option value="">Any status</option><option value="action" ${st==='action'?'selected':''}>Waiting for ARISE Manager</option><option value="returned" ${st==='returned'?'selected':''}>Has returned records</option><option value="overdue" ${st==='overdue'?'selected':''}>Overdue records</option><option value="ineligible" ${st==='ineligible'?'selected':''}>Not eligible</option></select></label></form>
 <p class="small muted" role="status" style="margin-bottom:8px">${plural(rows.length,'student')}</p>
 ${rows.length?`<div class="tablewrap"><table class="t"><thead><tr><th scope="col">Student</th><th scope="col">Programme and course</th><th scope="col">Stage</th><th scope="col">Preparation</th><th scope="col">Next step</th><th scope="col"><span class="sr-only">Open</span></th></tr></thead><tbody>${rows.map(({h,s})=>{
   const nt=s.nextTask;
   return `<tr><td><b>${esc(h.case.sid)}</b><br><span class="small muted">${esc(CASE_LABEL[h.case.sid]||'')}</span></td><td>${esc(h.case.program)}<br><span class="small muted">${esc(h.case.course)} · ${esc(h.case.term)}</span></td><td>${stageCell(s)}</td><td style="min-width:130px"><div class="progress" aria-hidden="true"><i style="width:${s.prepTotal?100*s.prepDone/s.prepTotal:0}%"></i></div><span class="small muted">${s.prepDone} of ${s.prepTotal} approved</span></td><td>${s.notEligible?'<span class="muted">Academic criteria not met</span>':nt?`${esc(nt.title)}<br><span class="small muted">${nt.state==='Pending Verification'?'In review with '+esc(nt.responsible):nt.state==='Returned for Correction'?'Returned to student':esc(nt.responsible)+' to act'}</span>${s.overdue.length?'<br>'+pill(plural(s.overdue.length,'overdue record'),'bad','alert'):''}`:'<span class="muted">Complete</span>'}</td><td class="act"><a class="btn sm" href="#/students/${h.case.id}" aria-label="Open case ${esc(h.case.sid)}">Open case</a></td></tr>`}).join('')}</tbody></table></div>`:emptyState('No students match','Clear a filter to see more.')}`;
 const upd=()=>{const p=new URLSearchParams();[['q','#s-q'],['stage','#s-stage'],['status','#s-st']].forEach(([k,id])=>{if($(id).value)p.set(k,$(id).value)});history.replaceState(null,'','#/students'+(p.toString()?'?'+p:''));const y=scrollY;viewStudents(view,p).then(()=>{scrollTo(0,y);const i=$('#s-q');i.focus();i.setSelectionRange(i.value.length,i.value.length)})};
 $('#s-q').oninput=debounce(upd,250);$('#s-stage').onchange=upd;$('#s-st').onchange=upd;
}
async function viewCase(view,cid){
 const h=await loadHome(cid);S.asof=h.as_of;
 const draw=()=>{view.innerHTML=pageHead({crumbs:[{label:'Students',href:'#/students',back:true},{label:h.case.sid}],title:h.case.sid+' · '+h.case.program,lead:h.case.course+' · '+h.case.term+(CASE_LABEL[h.case.sid]?' · '+CASE_LABEL[h.case.sid]:'')})+journeyPage(h,S.me.role)};
 draw();
 bindJourney(view,h,async reload=>{if(reload){Object.assign(h,await loadHome(cid))}draw()});
}

/* ---------- Placements ---------- */
async function viewPlacements(view){
 await loadCurrent();await loadCohort();
 const ready=[],waiting=[],placed=[];
 S.cohort.forEach(h=>{
  const j=journeyOf(h),prepDone=j.complete[0]&&j.complete[1],clearReady=prepDone&&j.groups[2].length>0&&j.done[2]===j.groups[2].length;
  (h.applications||[]).forEach(a=>{
   const open=h.as_of<=a.close_date;
   if(a.status!=='Submitted'){placed.push({h,kind:'application',a});return}
   (prepDone&&!open?ready:waiting).push({h,kind:'application',a,open,prepDone});
  });
  h.placements.forEach(p=>(p.final_clearance==='Cleared'?placed:clearReady?ready:waiting).push({h,kind:'placement',p,clearReady}));
 });
 const row=x=>{
  const {h}=x,mgr=isManager();
  if(x.kind==='application')return `<li class="req"><div><div class="title"><a href="#/students/${h.case.id}">${esc(h.case.sid)}</a> · ${esc(x.a.role_title)} ${pill(x.a.status,x.a.status==='Submitted'?'review':'')}</div><div class="meta">${x.a.status==='Submitted'?(x.open?`<span>${icon('clock','sm')}Application window closes ${fmtDate(x.a.close_date)}</span>`:!x.prepDone?`<span>${icon('lock','sm')}Student has outstanding preparation</span>`:`<span>${icon('check','sm')}Window closed and preparation complete</span>`):''}</div></div><div class="actions">${mgr&&x.a.status==='Submitted'?`<button class="btn sm ${x.prepDone&&!x.open?'primary':''}" data-select="${h.case.id}:${x.a.application_id}" ${x.prepDone&&!x.open?'':'disabled'}>Select applicant</button>`:''}</div></li>`;
  return `<li class="req"><div><div class="title"><a href="#/students/${h.case.id}">${esc(h.case.sid)}</a> · ${esc(x.p.role_title)} ${pill(x.p.final_clearance==='Cleared'?'Cleared to start':'Clearance '+x.p.final_clearance.toLowerCase(),x.p.final_clearance==='Cleared'?'ok':'review')}</div><div class="meta"><span>${icon('briefcase','sm')}${esc(x.p.legal_name)}</span>${x.p.start_date?`<span>${icon('calendar','sm')}${fmtDate(x.p.start_date)} – ${fmtDate(x.p.end_date)}</span>`:''}${x.p.final_clearance!=='Cleared'&&!x.clearReady?`<span>${icon('lock','sm')}Agreement or site plan outstanding</span>`:''}</div></div><div class="actions">${mgr&&x.p.final_clearance!=='Cleared'?`<button class="btn sm ${x.clearReady?'primary':''}" data-clear="${h.case.id}:${x.p.placement_id}" ${x.clearReady?'':'disabled'}>Verify final clearance</button>`:''}<a class="btn sm" href="#/students/${h.case.id}">Open case</a></div></li>`;
 };
 const sec=(t,items,cls,open)=>items.length?`<section class="sect"><h3>${t} ${pill(String(items.length),cls)}</h3>${open?'':''}<ul class="reqs">${items.map(row).join('')}</ul></section>`:'';
 view.innerHTML=pageHead({crumbs:[{label:'ARISE Operations',href:'#/operations'},{label:'Placements'}],title:'Placements',lead:'Select applicants once the window closes, then verify final clearance before the internship starts.',actions:`<a class="btn" href="#/setup/selection">${icon('settings','sm')}Manage application windows</a>`})+
 (ready.length||waiting.length||placed.length?sec('Needs action',ready,'bad')+sec('Waiting on others',waiting,'review')+(placed.length?`<section class="sect"><details class="fold"><summary>Completed ${pill(String(placed.length),'ok')}</summary><ul class="reqs">${placed.map(row).join('')}</ul></details></section>`:''):emptyState('No applications or placements yet','They appear here once eligible students apply.'));
 bindJourney(view,{case:{id:0}},async()=>{await viewPlacements(view)});
}

/* ---------- Records (searchable across all cases) ---------- */
async function viewRecords(view,params){
 await loadCurrent();await loadCohort();S.asof=S.home?.as_of;
 const q=(params.get('q')||'').toLowerCase(),stage=params.get('stage')||'',st=params.get('status')||'',lim=+(params.get('all')?9999:15);
 const role=S.me.role;
 const rel=r=>isARISE()||(S.reqs[r.code]?.owner===role||(S.reqs[r.code]?.review||[]).includes(role));
 const all=S.cohort.flatMap(recordRows).filter(rel);
 const match=r=>(!q||(r.title+' '+r.sid+' '+r.code).toLowerCase().includes(q))&&(!stage||bucket(r)===+stage)&&(!st||(st==='mine'?classify(r,role)==='needs':st==='review'?r.state==='Pending Verification':st==='returned'?r.state==='Returned for Correction':st==='blocked'?!!r.blocked&&r.state!=='Approved':st==='done'?r.state==='Approved':true));
 const rows=all.filter(match).sort((a,b)=>byUrgency(a,b));
 view.innerHTML=pageHead({crumbs:isARISE()?[{label:'ARISE Operations',href:'#/operations'},{label:'All records'}]:[{label:'My work',href:'#/work'},{label:'Records'}],title:isARISE()?'All records':'Records',lead:isARISE()?'Search every form and requirement across all students.':'Records you prepare or review.'})+
 `<form class="filters" role="search" onsubmit="return false"><label class="grow">Search<input id="r-q" type="search" value="${esc(params.get('q')||'')}" placeholder="Student ID or form name"></label>
 <label>Stage<select id="r-stage"><option value="">All stages</option>${STAGES.map((x,i)=>`<option value="${i}" ${stage===String(i)?'selected':''}>${x.name}</option>`).join('')}</select></label>
 <label>Status<select id="r-st"><option value="">Any status</option><option value="mine" ${st==='mine'?'selected':''}>Needs my action</option><option value="review" ${st==='review'?'selected':''}>In review</option><option value="returned" ${st==='returned'?'selected':''}>Returned</option><option value="blocked" ${st==='blocked'?'selected':''}>Blocked</option><option value="done" ${st==='done'?'selected':''}>Approved</option></select></label></form>
 ${(()=>{/* Counts first, so nobody has to scroll a long list to find out what needs doing. */
   const n=k=>all.filter(r=>match_(r,k)).length,match_=(r,k)=>(!q||(r.title+' '+r.sid+' '+r.code).toLowerCase().includes(q))&&(!stage||bucket(r)===+stage)&&(k==='mine'?classify(r,role)==='needs':k==='review'?r.state==='Pending Verification':k==='returned'?r.state==='Returned for Correction':true);
   const chips=[['mine','Needs action'],['review','In review'],['returned','Returned'],['','Everything']];
   return `<div class="rec-chips" role="group" aria-label="Filter records">${chips.map(([k,l])=>`<button type="button" class="chip ${st===k?'on':''}" data-st="${k}">${l}<span>${k?n(k):all.length}</span></button>`).join('')}</div>`;
  })()}
 <p class="small muted" role="status" style="margin-bottom:8px">${plural(rows.length,'record')}${rows.length>lim?' · showing the '+lim+' most urgent':''}</p>${recordsTable(rows.slice(0,lim),{student:true,from:'records'})}${rows.length>lim?`<p style="margin-top:12px"><button class="btn" id="r-all" type="button">Show all ${rows.length}</button></p>`:''}`;
 const upd=extra=>{const p=new URLSearchParams();[['q','#r-q'],['stage','#r-stage'],['status','#r-st']].forEach(([k,id])=>{if($(id).value)p.set(k,$(id).value)});if(extra)p.set('all','1');history.replaceState(null,'','#/records'+(p.toString()?'?'+p:''));const y=scrollY;viewRecords(view,p).then(()=>{scrollTo(0,y);if(!extra){const i=$('#r-q');i.focus();i.setSelectionRange(i.value.length,i.value.length)}})};
 $('#r-q').oninput=debounce(()=>upd(),250);$('#r-stage').onchange=()=>upd();$('#r-st').onchange=()=>upd();
 view.querySelectorAll('.rec-chips .chip').forEach(c=>c.onclick=()=>{$('#r-st').value=c.dataset.st;upd()});
 $('#r-all')&&($('#r-all').onclick=()=>upd(true));
}

/* ---------- Home for supervisors, advisors, coordinators and signers ---------- */
async function viewWork(view){
 await loadCurrent();await loadCohort();S.asof=S.home?.as_of;
 const role=S.me.role;
 const mine=S.cohort.flatMap(recordRows).filter(r=>S.reqs[r.code]?.owner===role||(S.reqs[r.code]?.review||[]).includes(role));
 const needs=mine.filter(r=>classify(r,role)==='needs').sort(byUrgency),waiting=mine.filter(r=>classify(r,role)==='waiting'&&r.state==='Pending Verification');
 const upcoming=mine.filter(r=>classify(r,role)==='waiting'&&r.state!=='Pending Verification');
 const done=mine.filter(r=>r.state==='Approved');
 const first=needs[0];
 const next=first?`<div class="next"><div><div class="eyebrow">Your next action</div><h2>${first.state==='Pending Verification'?'Review':'Complete'}: ${esc(first.title)}</h2><p class="why">${esc(first.sid)} · ${plural(needs.length,'item')} need${needs.length===1?'s':''} your action.</p></div><a class="btn primary" href="${recordHref(first.cid,first.pid,first.code,'work')}">${first.state==='Pending Verification'?'Review now':'Open'} ${icon('arrow-right','sm')}</a></div>`:`<div class="next done"><div><div class="eyebrow">All clear</div><h2>Nothing needs your action</h2><p class="why">${waiting.length?plural(waiting.length,'item')+' are with other reviewers.':'New items appear here when they reach you.'}</p></div></div>`;
 const list=(rows,from)=>recordsTable(rows,{student:true,from});
 view.innerHTML=pageHead({title:'My work',lead:role+' · records you prepare, review or sign.',actions:`<a class="btn" href="#/records">${icon('list','sm')}All my records</a>`})+
 `<div class="stack">${next}
 ${needs.length?`<section><div class="card-head" style="margin-bottom:8px"><h2>Needs your action ${pill(String(needs.length),'bad')}</h2></div>${list(needs,'work')}</section>`:''}
 ${waiting.length?`<section><div class="card-head" style="margin-bottom:8px"><h2>Waiting on others ${pill(String(waiting.length),'review')}</h2></div>${list(waiting,'work')}</section>`:''}
 ${upcoming.length?`<details class="fold"><summary>Coming up ${pill(String(upcoming.length))}</summary><div style="padding:var(--s3)">${list(upcoming.slice(0,40),'work')}</div></details>`:''}
 ${done.length?`<details class="fold"><summary>Completed ${pill(String(done.length),'ok')}</summary><div style="padding:var(--s3)">${list(done.slice(0,40),'work')}</div></details>`:''}</div>`;
}

/* ---------- Program Configuration: existing admin tools, one tidy entry point ---------- */
const SETUP_TABS=[['employers','Employers and hosts','team','employers'],['selection','Selection and windows','team','selection'],['students','Eligibility list','team','students'],['monitoring','Monitoring','team','monitoring'],['communications','Communications','team','communications'],['learning','Preparation content','team','learning'],['rules','Catalog rules','team','rules'],['summary','Executive summary','overview',''],['data','Data and backups','data','']];
function viewSetup(view,rest){
 const key=rest[0]||'employers',t=SETUP_TABS.find(x=>x[0]===key)||SETUP_TABS[0];
 view.innerHTML=pageHead({crumbs:[{label:'Manager home',href:'#/pipeline'},{label:'Program Configuration'}],title:'Program Configuration',lead:'Advanced settings for employers, selection windows, content, rules and data. For the guided version, use the four-step Program Configuration.',actions:`<a class="btn primary" href="#/setup">Open guided configuration</a>`})+
 `<nav class="tabs" aria-label="Program Configuration sections">${SETUP_TABS.map(x=>`<a href="#/setup/${x[0]}" ${x[0]===t[0]?'aria-current="page"':''}>${x[1]}</a>`).join('')}</nav><iframe id="tool" class="tool-frame" title="${esc(t[1])}" src="/static/legacy.html?embed=1&view=${t[2]}${t[3]?'&tab='+t[3]:''}"></iframe>`;
}
function onToolHeight(){}
