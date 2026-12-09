'use strict';
/* My Dashboard: a short personal overview. Everything on it is read from the student's own saved
   records and the cycle ARISE configured. No forms, no training content and no 16-week activity
   list live here: those belong to My Internship Journey. */

const firstName=h=>String(h.case.full_name||'').trim().split(/\s+/)[0]||h.case.sid;
const CYCLE_LABELS={apply_open:'Applications open',apply_close:'Applications close',prep_start:'Preparation starts',reg_open:'Registration opens',reg_close:'Registration closes',place_start:'Placement starts',place_end:'Placement ends'};
const CYCLE_ORDER=['apply_open','apply_close','prep_start','reg_open','reg_close','place_start','place_end'];

/* Which of the four preparation blocks the student is in, by the configured preparation start. */
function prepWeek(h){
 const start=h.cycle&&h.cycle.prep_start;
 if(!start)return {week:0,total:16,note:'Preparation dates have not been published yet.'};
 const days=dayDiff(start,h.as_of);
 if(days<0)return {week:0,total:16,note:'Preparation starts '+fmtDate(start)+'.'};
 const week=Math.min(16,Math.floor(days/7)+1);
 return {week,total:16,note:week>=16?'Preparation period complete.':'Week '+week+' of the 16-week preparation period.'};
}

/* The next published date that has not passed: a configured cycle date or a record deadline. */
function nextKeyDate(h){
 const out=[];
 CYCLE_ORDER.forEach(k=>{const v=h.cycle&&h.cycle[k];if(v&&v>=h.as_of)out.push({date:v,label:CYCLE_LABELS[k],why:h.case.term+' cycle'})});
 h.tasks.filter(t=>t.due&&t.state!=='Approved'&&!t.blocked&&t.responsible==='Student')
  .forEach(t=>out.push({date:t.due,label:docName(t),why:docRef(t)||'Deadline for this requirement',overdue:t.due<h.as_of,task:t}));
 out.sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 const late=out.filter(x=>x.overdue);
 return late[0]||out[0]||null;
}

/* Upcoming and overdue requirements, newest deadline first, with a link to the journey activity. */
function dashRequirements(h){
 const mine=h.tasks.filter(t=>!t.blocked&&t.state!=='Approved'&&t.responsible==='Student');
 const rank=t=>t.state==='Returned for Correction'?0:dueInfo(t,h.as_of)?.overdue?1:t.due?2:3;
 return mine.sort((a,b)=>rank(a)-rank(b)||String(a.due||'9999').localeCompare(String(b.due||'9999'))).slice(0,5);
}

/* Notifications are derived from records and announcements that are actually saved. The bell is a
   view of those; no message is sent anywhere in this pilot. */
function notifications(h,anns){
 const out=[];
 (anns||[]).forEach(a=>out.push({kind:'news',ic:'info',title:a.title,text:a.body,when:a.updated_at||a.created_at,href:'#/dashboard'}));
 h.tasks.filter(t=>t.state==='Returned for Correction'&&t.responsible==='Student')
  .forEach(t=>out.push({kind:'decision',ic:'alert',cls:'bad',title:docName(t)+' needs correcting',text:'A reviewer returned this record with comments.',href:recordHref(h.case.id,t.pid,t.code,'dashboard')}));
 h.tasks.filter(t=>!t.blocked&&t.state!=='Approved'&&t.responsible==='Student'&&t.due).forEach(t=>{
  const d=dueInfo(t,h.as_of);
  if(d&&(d.overdue||d.soon))out.push({kind:'deadline',ic:d.overdue?'alert':'clock',cls:d.overdue?'bad':'warn',title:docName(t)+' · '+d.text,text:'Deadline '+fmtDate(t.due)+'.',href:recordHref(h.case.id,t.pid,t.code,'dashboard')});
 });
 h.tasks.filter(t=>t.responsible==='Student'&&(t.missing_docs||[]).length&&t.state!=='Not Started')
  .forEach(t=>out.push({kind:'documents',ic:'upload',cls:'warn',title:'Documents still needed for '+docName(t),text:t.missing_docs.join(', '),href:recordHref(h.case.id,t.pid,t.code,'dashboard')}));
 (h.notifications||[]).filter(n=>['approve','Published plan'].includes(n.action)).slice(0,6).forEach(n=>out.push({
  kind:n.action==='approve'?'decision':'schedule',ic:n.action==='approve'?'check':'calendar',cls:n.action==='approve'?'ok':'',
  title:relabelText(n.title)+(n.action==='approve'?' was approved':' schedule was updated'),text:n.notes||'',when:n.ts,href:'#/journey'}));
 return out;
}

async function loadAnnouncements(){
 try{return (await api('/campus/announcements')).announcements||[]}catch{return []}
}

function bellRender(){
 const b=$('#bell');if(!b)return;
 const n=S.notify?S.notify.filter(x=>x.cls==='bad'||x.cls==='warn'||x.kind==='news').length:0;
 b.hidden=!isStudent();
 b.setAttribute('aria-label',n?n+' notifications':'Notifications');
 b.innerHTML=icon('bell')+(n?`<span class="bell-dot">${n}</span>`:'');
 b.onclick=()=>{
  const list=S.notify||[];
  dialog('Notifications',list.length?`<ul class="notify">${list.map(x=>`<li class="${x.cls||''}"><span class="n-ic">${icon(x.ic,'sm')}</span><div><b>${esc(x.title)}</b>${x.text?`<p class="small">${esc(x.text)}</p>`:''}${x.when?`<p class="small muted">${fmtStamp(x.when)}</p>`:''}</div><a class="btn sm" href="${x.href}" data-close-dialog>Open</a></li>`).join('')}</ul><p class="small muted" style="margin-top:12px">These are read from your saved records and from ARISE announcements. Email and SMS delivery is not connected in this pilot.</p>`:'<p class="small muted">Nothing needs your attention right now.</p>','');
  $$('[data-close-dialog]').forEach(a=>a.onclick=()=>closeDialog());
 };
}

/* ---------- The page ---------- */
async function viewDashboard(view,params){
 await loadCurrent();
 const h=S.home;
 if(!h){view.innerHTML=pageHead({title:'My Dashboard'})+emptyState('No student record is linked to this account','Contact ARISE.');return}
 S.asof=h.as_of;
 const anns=await loadAnnouncements();
 S.notify=notifications(h,anns);bellRender();
 const j=journeyOf(h),w=prepWeek(h),nk=nextKeyDate(h),reqs=dashRequirements(h);
 const blockName=['Weeks 1 to 4 · Apply and begin preparation','Weeks 5 to 8 · Build workplace readiness','Weeks 9 to 12 · Confirm your placement','Weeks 13 to 16 · Complete clearance'][Math.min(3,Math.max(0,Math.ceil(w.week/4)-1))];
 const phase=j.finished?'Completed':j.notEligible?'Eligibility criteria not met':j.current>=2?'During and completing your internship':'Pre-Internship';
 const approved=h.tasks.filter(t=>t.state==='Approved').length;
 const overdue=reqs.filter(t=>dueInfo(t,h.as_of)?.overdue).length;
 const pick=S.me.demo&&S.me.cases.length>1?`<label class="small muted" for="case-pick" style="display:grid;gap:3px;font-weight:600">Demo student<select id="case-pick" class="input" style="min-height:36px;width:auto">${S.me.cases.map(k=>`<option value="${k.id}" ${k.id===S.cid?'selected':''}>${esc(caseLabel(k))}</option>`).join('')}</select></label>`:'';

 const reqRow=t=>{
  const d=dueInfo(t,h.as_of);
  return `<li class="dash-req"><div><b>${docTitle(t)}</b><div class="meta">${badge(t.state)}${(t.missing_docs||[]).length?`<span>${icon('upload','sm')}${plural(t.missing_docs.length,'document')} still needed</span>`:''}</div></div>
  <div class="dash-when">${t.due?`<span class="${d&&d.overdue?'bad':''}">${fmtDate(t.due)}</span>`:'<span class="muted">Published plan</span>'}</div>
  <a class="btn sm ${t.state==='Returned for Correction'?'primary':''}" href="${recordHref(h.case.id,t.pid,t.code,'dashboard')}">${t.state==='Draft'?'Continue':t.state==='Returned for Correction'?'Correct':'Open'}</a></li>`;
 };

 view.innerHTML=pageHead({title:'My Dashboard',lead:'Your internship progress, upcoming requirements and important updates.',actions:pick})+
 `<section class="welcome-bar"><h2>Welcome, ${esc(firstName(h))}</h2><p>${esc(h.case.program)} · ${esc(h.case.course)} · ${esc(h.case.term)}</p></section>
 <div class="dash-tiles">
  <section class="card dash-tile"><h3>${icon('home','sm')}Current phase</h3><strong>${esc(phase)}</strong><p class="small muted">${esc(j.notEligible?'Speak with your academic advisor.':blockName)}</p></section>
  <section class="card dash-tile"><h3>${icon('clock','sm')}16-week preparation</h3><strong>Week ${w.week} of ${w.total}</strong>${bar(w.week,w.total,'Preparation weeks elapsed')}<p class="small muted">${esc(w.note)}</p></section>
  <section class="card dash-tile ${nk&&nk.overdue?'bad':''}"><h3>${icon('calendar','sm')}Next key date</h3><strong>${nk?fmtDate(nk.date):'Not published yet'}</strong><p class="small muted">${nk?esc(nk.label)+' · '+esc(nk.why):'Dates appear here as ARISE publishes them.'}</p></section>
  <section class="card dash-tile"><h3>${icon('check-circle','sm')}Completed</h3><strong>${approved} of ${h.tasks.length}</strong>${bar(approved,h.tasks.length,'Records approved')}<p class="small muted">records approved so far</p></section>
 </div>
 <div class="cols dash-cols">
  <div class="stack">
   <section class="card"><div class="card-head"><div><h2>Upcoming requirements</h2>${overdue?`<p class="small bad">${plural(overdue,'requirement')} overdue</p>`:''}</div><a class="btn sm" href="#/journey">View my internship journey ${icon('arrow-right','sm')}</a></div>
   ${reqs.length?`<ul class="dash-reqs">${reqs.map(reqRow).join('')}</ul>`:emptyState('Nothing is waiting on you','Anything in review sits with a reviewer. You will see their decision here.')}</section>
   <section class="card"><h2>Updates and announcements</h2>
    <h3 class="dash-sub">Personalised updates</h3>
    ${S.notify.filter(x=>x.kind!=='news').length?`<ul class="notify">${S.notify.filter(x=>x.kind!=='news').slice(0,5).map(x=>`<li class="${x.cls||''}"><span class="n-ic">${icon(x.ic,'sm')}</span><div><b>${esc(x.title)}</b>${x.text?`<p class="small">${esc(x.text)}</p>`:''}</div><a class="btn sm" href="${x.href}">Open</a></li>`).join('')}</ul>`:'<p class="small muted">No decisions, deadlines or missing documents need your attention.</p>'}
    <h3 class="dash-sub">ARISE announcements</h3>
    ${anns.length?`<ul class="notify">${anns.map(a=>`<li><span class="n-ic">${icon('info','sm')}</span><div><b>${esc(a.title)}</b><p class="small">${esc(a.body)}</p>${a.ends?`<p class="small muted">Until ${fmtDate(a.ends)}</p>`:''}</div></li>`).join('')}</ul>`:'<p class="small muted">No new announcements.</p>'}
   </section>
  </div>
  <aside class="stack">
   <section class="card"><h2>Quick links</h2><div class="quick-links">
    ${[['#/journey','home','My internship journey'],['#/opportunities','briefcase','Find an internship'],['#/training','book','Career preparation'],['#/forms','file','My applications and documents'],['#/dates','calendar','Important dates'],['#/support','help','Guidelines and FAQs']].map(([href,ic,l])=>`<a class="qlink" href="${href}">${icon(ic,'sm')}<span>${l}</span>${icon('arrow-right','sm')}</a>`).join('')}
   </div></section>
   <section class="card"><h2>Help and support</h2><div class="quick-links">
    <a class="qlink" href="#/support">${icon('help','sm')}<span>Contact ARISE</span>${icon('arrow-right','sm')}</a>
    <a class="qlink" href="#/support">${icon('user','sm')}<span>Frequently asked questions</span>${icon('arrow-right','sm')}</a>
    <button class="qlink danger" type="button" id="dash-concern">${icon('alert','sm')}<span>Report a concern</span>${icon('arrow-right','sm')}</button>
   </div><p class="small muted" style="margin-top:8px">A concern goes to ARISE and your Academic Supervisor. It is not shared with your Training Entity.</p></section>
  </aside>
 </div>`;
 const sel=$('#case-pick');if(sel)sel.onchange=async()=>{S.cid=+sel.value;await viewDashboard(view,params)};
 $('#dash-concern').onclick=()=>{
  dialog('Report a concern','<p class="small muted">Describe what happened. ARISE and your Academic Supervisor are notified. Move to safety first if there is an immediate risk.</p><div class="field"><label for="dc-summary">What happened?</label><textarea id="dc-summary"></textarea></div><p class="err" id="dc-err" role="alert"></p>',
   '<button class="btn primary" type="button" id="dc-send">Submit to ARISE</button>');
  $('#dc-send').onclick=async()=>{
   try{const v=await api('/campus/'+h.case.id+'/student-service/concern',{summary:$('#dc-summary').value,pid:h.placements[0]?.placement_id});closeDialog();toast(v.message)}
   catch(ex){$('#dc-err').textContent=ex.message}
  };
 };
}

/* ---------- Important dates ---------- */
async function viewDates(view){
 await loadCurrent();const h=S.home;
 if(!h){view.innerHTML=pageHead({title:'Important Dates'})+emptyState('No student record is linked to this account');return}
 S.asof=h.as_of;
 const rows=CYCLE_ORDER.filter(k=>h.cycle&&h.cycle[k]).map(k=>({date:h.cycle[k],label:CYCLE_LABELS[k],kind:'Cycle'}));
 const deadlines=h.tasks.filter(t=>t.due&&t.state!=='Approved').map(t=>({date:t.due,label:docName(t),kind:docRef(t)||'Requirement',task:t}));
 const all=[...rows,...deadlines].sort((a,b)=>a.date.localeCompare(b.date));
 view.innerHTML=pageHead({title:'Important Dates',lead:'The published calendar for '+h.case.term+' · '+h.case.course+', and the deadlines that apply to you.'})+
 (all.length?`<div class="tablewrap"><table class="t"><thead><tr><th scope="col">Date</th><th scope="col">What happens</th><th scope="col">Type</th><th scope="col"><span class="sr-only">Action</span></th></tr></thead><tbody>${all.map(r=>`<tr class="${r.date<h.as_of?'past':''}"><td><b>${fmtDate(r.date)}</b></td><td>${esc(r.label)}</td><td>${esc(r.kind)}</td><td class="act">${r.task?`<a class="btn sm" href="${recordHref(h.case.id,r.task.pid,r.task.code,'dates')}">Open</a>`:''}</td></tr>`).join('')}</tbody></table></div>`:emptyState('No dates published yet','ARISE publishes the cycle calendar before applications open.'))+
 `<p class="small muted" style="margin-top:14px">Every date here comes from the cycle ARISE published for your course and term. Where a date is missing, it has not been published yet.</p>`;
}

/* ---------- Find an internship ---------- */
async function viewOpportunities(view){
 await loadCurrent();const h=S.home;
 if(!h){view.innerHTML=pageHead({title:'Find an Internship'})+emptyState('No student record is linked to this account');return}
 S.asof=h.as_of;
 const j=journeyOf(h);
 const draw=()=>{
  view.innerHTML=pageHead({title:'Find an Internship',lead:'Approved opportunities for your course and term, your applications, and your own proposed host.'})+
  `<div class="cols"><div class="stack">${placementCard(h,j,'Student')}
   <section class="card"><h2>Propose your own host</h2><p class="small muted" style="margin-bottom:var(--s3)">Already have an organisation in mind? Give ARISE the details and the written acceptance reference. The same School suitability, site safety and agreement checks apply.</p>
   <form class="form" id="own" onsubmit="return false">${[['company','Organisation'],['role','Proposed role'],['duties','Duties'],['reference','Written host acceptance reference']].map(([k,l])=>`<div class="field"><label for="s-${k}">${l}</label><input class="input" id="s-${k}" type="text"></div>`).join('')}<p class="err" id="own-err" role="alert"></p><div><button class="btn primary" type="submit">Submit to ARISE</button></div></form></section>
  </div><aside class="stack"><section class="card flat"><h2>Before you apply</h2><p class="small muted">Your Confirmation of Eligibility Application must be approved and your academic eligibility confirmed before you can apply for an opportunity.</p><p style="margin-top:8px"><a class="btn sm" href="#/journey">Open my journey</a></p></section></aside></div>`;
  $('#own').addEventListener('submit',async ev=>{
   ev.preventDefault();
   const x=Object.fromEntries(['company','role','duties','reference'].map(k=>[k,$('#s-'+k).value]));
   try{const v=await api('/campus/'+h.case.id+'/student-service/self-placement',x);toast(v.message);['company','role','duties','reference'].forEach(k=>$('#s-'+k).value='');$('#own-err').textContent=''}
   catch(ex){$('#own-err').textContent=ex.message}
  });
  bindJourney(view,h,async reload=>{if(reload){await viewOpportunities(view)}else draw()});
 };
 draw();
}
