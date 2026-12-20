'use strict';
/* Program Configuration, beyond the four-step wizard: the cycle calendar, activity deadlines,
   announcements, partner enquiries and the report export. Each one writes to /campus/config/*,
   /campus/announcements or /campus/reports/* and changes no workflow rule. The dates set here are
   the only source of the dates students see, so nothing in the student views is written into code. */

const CFG_TABS=[
 ['','Guided setup','Course, eligibility and opportunities'],
 ['cycle','Cycle calendar','Dates students see'],
 ['activities','Activity deadlines','Each preparation requirement'],
 ['workshops','Workshop register','Who actually attended each session'],
 ['announcements','Announcements','What students read on their dashboard'],
 ['reports','Reports','Export by cycle, School and status'],
 ['partners','Partner enquiries','From the homepage form']
];
const cfgNav=active=>`<nav class="cfg-tabs" aria-label="Program Configuration sections">${CFG_TABS.map(([k,l,h])=>`<a href="#/setup${k?'/'+k:''}" ${k===active?'aria-current="page"':''}><strong>${l}</strong><small>${esc(h)}</small></a>`).join('')}</nav>`;
const cfgHead=(active,title,lead,actions='')=>pageHead({crumbs:[{label:'Manager home',href:'#/pipeline'},{label:'Program Configuration',href:'#/setup'},...(active?[{label:title}]:[])],title:'Program Configuration',lead,actions})+cfgNav(active);

let CY={cycles:[],labels:{},fields:[],pick:0};

/* ---------- Cycle calendar ---------- */
async function cfgCycle(view){
 view.innerHTML=cfgHead('cycle','Cycle calendar','The published dates for one course and term. Student deadlines, dashboard cards and reminders all read these, so nothing is fixed in the code.')+loading();
 let data;
 try{data=await api('/campus/config/cycles')}catch(ex){view.innerHTML=cfgHead('cycle','Cycle calendar','')+emptyState('ARISE access required',ex.message);return}
 CY={...data,pick:0};
 const draw=()=>{
  const c=CY.cycles[CY.pick]||{};
  $('#cfg-body').innerHTML=`<section class="card"><div class="card-head"><div><h2>${esc(c.term||'No cycle')} · ${esc(c.course||'')}</h2><p class="small muted">${plural(c.students||0,'student')} in this cycle</p></div></div>
  <form class="form cfg-grid" id="cyc-form" onsubmit="return false">${CY.fields.map(f=>`<div class="field"><label for="cy-${f}">${esc(CY.labels[f])}</label><input class="input" id="cy-${f}" type="date" value="${esc(c[f]||'')}"></div>`).join('')}</form>
  <p class="small muted" style="margin-top:10px">Leave a date empty to show students “date to be published” rather than a guess.</p>
  <p class="err" id="cyc-err" role="alert"></p>
  <div class="actions"><button class="btn primary" id="cyc-save" type="button">Publish these dates</button></div></section>`;
  $('#cyc-save').onclick=async()=>{
   const body={term:c.term,course:c.course};CY.fields.forEach(f=>body[f]=$('#cy-'+f).value);
   try{await api('/campus/config/cycle',body);Object.assign(CY.cycles[CY.pick],body);toast('Published. Students now see these dates.');$('#cyc-err').textContent=''}
   catch(ex){$('#cyc-err').textContent=ex.message}
  };
 };
 view.innerHTML=cfgHead('cycle','Cycle calendar','The published dates for one course and term. Student deadlines, dashboard cards and reminders all read these, so nothing is fixed in the code.')+
  `<div class="field" style="max-width:380px"><label for="cyc-pick">Cycle</label><select class="input" id="cyc-pick">${CY.cycles.map((c,i)=>`<option value="${i}">${esc(c.term+' · '+c.course)}</option>`).join('')}</select></div><div id="cfg-body"></div>`;
 $('#cyc-pick').onchange=ev=>{CY.pick=+ev.target.value;draw()};
 draw();
}

/* ---------- Activity deadlines ---------- */
async function cfgActivities(view){
 view.innerHTML=cfgHead('activities','Activity deadlines','A deadline, a schedule and a make-up route for each preparation requirement, for one cycle.')+loading();
 let list;
 try{list=await api('/campus/config/cycles')}catch(ex){view.innerHTML=cfgHead('activities','Activity deadlines','')+emptyState('ARISE access required',ex.message);return}
 let pick=0;
 const load=async()=>{
  const c=list.cycles[pick]||{};
  const d=await api('/campus/config/activities?term='+encodeURIComponent(c.term||'')+'&course='+encodeURIComponent(c.course||''));
  $('#cfg-body').innerHTML=`<p class="small muted">Applications close ${c.apply_close?fmtDate(c.apply_close):'on a date not yet published'} · preparation starts ${c.prep_start?fmtDate(c.prep_start):'on a date not yet published'}.</p>
  <div class="stack">${d.activities.map((a,i)=>`<details class="fold act-row"><summary><b>${esc(docName({code:a.code,title:a.title}))}</b><span class="form-ref">${esc(docRef({code:a.code,title:a.title})||'')}</span>${a.due?pill('Due '+fmtDate(a.due),'review','calendar'):pill('No deadline published')}</summary>
   <div class="form" style="padding:var(--s4)" data-code="${esc(a.code)}">
    <div class="field"><label for="ad-${i}">Deadline</label><input class="input" id="ad-${i}" type="date" value="${esc(a.due)}"></div>
    <div class="field"><label for="as-${i}">Schedule, venue, delivery format, responsible staff and required evidence</label><textarea id="as-${i}">${esc(a.details)}</textarea></div>
    <div class="field"><label for="am-${i}">Approved make-up or reassessment route</label><textarea id="am-${i}">${esc(a.makeup)}</textarea></div>
    <p class="err" role="alert"></p><div class="actions"><button class="btn" type="button" data-save="${i}">Publish for this cycle</button></div></div></details>`).join('')}</div>`;
  $$('[data-save]',view).forEach(b=>b.onclick=async()=>{
   const i=b.dataset.save,wrap=b.closest('.form'),e=$('.err',wrap);
   try{await api('/campus/config/activity',{term:c.term,course:c.course,code:wrap.dataset.code,due:$('#ad-'+i).value,details:$('#as-'+i).value,makeup:$('#am-'+i).value});
    toast('Published for '+c.term+'.');e.textContent=''}
   catch(ex){e.textContent=ex.message}
  });
 };
 view.innerHTML=cfgHead('activities','Activity deadlines','A deadline, a schedule and a make-up route for each preparation requirement, for one cycle.')+
  `<div class="field" style="max-width:380px"><label for="act-pick">Cycle</label><select class="input" id="act-pick">${list.cycles.map((c,i)=>`<option value="${i}">${esc(c.term+' · '+c.course)}</option>`).join('')}</select></div><div id="cfg-body">${loading()}</div>`;
 $('#act-pick').onchange=async ev=>{pick=+ev.target.value;await load()};
 await load();
}

/* ---------- Announcements ---------- */
async function cfgAnnouncements(view){
 const render=async()=>{
  const d=await api('/campus/announcements');
  view.innerHTML=cfgHead('announcements','Announcements','Write an announcement, publish it to student dashboards and take it down again. Start and end dates are optional.')+
  `<div class="cols"><div class="stack">
   <section class="card"><h2 id="ann-form-h">New announcement</h2><form class="form" id="ann-form" onsubmit="return false">
    <input type="hidden" id="ann-id" value="">
    <div class="field"><label for="ann-title">Title</label><input class="input" id="ann-title" type="text"></div>
    <div class="field"><label for="ann-body">Message</label><textarea id="ann-body"></textarea></div>
    <div class="cfg-grid"><div class="field"><label for="ann-starts">Show from (optional)</label><input class="input" id="ann-starts" type="date"></div>
    <div class="field"><label for="ann-ends">Show until (optional)</label><input class="input" id="ann-ends" type="date"></div></div>
    <label class="check"><input type="checkbox" id="ann-pub" checked><span>Publish to student dashboards</span></label>
    <p class="err" id="ann-err" role="alert"></p>
    <div class="actions"><button class="btn primary" type="button" id="ann-save">Save</button><button class="btn" type="button" id="ann-clear">Clear</button></div></form></section>
   <section class="card"><h2>All announcements</h2>${d.announcements.length?`<ul class="reqs">${d.announcements.map(a=>`<li class="req"><div><div class="title">${esc(a.title)} ${a.live?pill('Live','ok','check'):a.published?pill('Scheduled','review','clock'):pill('Draft')}</div><div class="meta"><span>${esc(a.body.slice(0,140))}${a.body.length>140?'…':''}</span></div><div class="meta">${a.starts?`<span>${icon('calendar','sm')}From ${fmtDate(a.starts)}</span>`:''}${a.ends?`<span>${icon('calendar','sm')}Until ${fmtDate(a.ends)}</span>`:''}<span>${icon('user','sm')}${esc(a.created_by||'ARISE')}</span></div></div><div class="actions"><button class="btn sm" data-edit="${a.id}">Edit</button><button class="btn sm danger" data-remove="${a.id}">Remove</button></div></li>`).join('')}</ul>`:emptyState('No announcements yet','Students see “no new updates” on their dashboard.')}</section>
  </div><aside class="stack"><section class="card flat"><h2>How students see this</h2><p class="small muted">A published announcement inside its date window appears in Updates &amp; Announcements on My Dashboard and counts towards the notification bell. Nothing is emailed in this pilot.</p></aside></div>`;
  const fill=a=>{$('#ann-id').value=a?a.id:'';$('#ann-title').value=a?a.title:'';$('#ann-body').value=a?a.body:'';$('#ann-starts').value=a?a.starts||'':'';$('#ann-ends').value=a?a.ends||'':'';$('#ann-pub').checked=a?!!a.published:true;$('#ann-form-h').textContent=a?'Edit announcement':'New announcement';$('#ann-title').focus()};
  $('#ann-clear').onclick=()=>fill(null);
  $('#ann-save').onclick=async()=>{
   try{await api('/campus/announcements',{id:$('#ann-id').value||null,title:$('#ann-title').value,body:$('#ann-body').value,starts:$('#ann-starts').value,ends:$('#ann-ends').value,published:$('#ann-pub').checked});
    toast('Saved.');await render()}catch(ex){$('#ann-err').textContent=ex.message}
  };
  $$('[data-edit]',view).forEach(b=>b.onclick=()=>fill(d.announcements.find(a=>a.id==b.dataset.edit)));
  $$('[data-remove]',view).forEach(b=>b.onclick=async()=>{await api('/campus/announcements/'+b.dataset.remove+'/remove',{});toast('Removed.');await render()});
 };
 view.innerHTML=cfgHead('announcements','Announcements','')+loading();
 try{await render()}catch(ex){view.innerHTML=cfgHead('announcements','Announcements','')+emptyState('ARISE access required',ex.message)}
}

/* ---------- Reports ---------- */
async function cfgReports(view){
 const qs=()=>['term','school','programme','course','status'].map(k=>k+'='+encodeURIComponent($('#rp-'+k)?.value||'')).join('&');
 let d;
 view.innerHTML=cfgHead('reports','Reports','')+loading();
 try{d=await api('/campus/reports/preview')}catch(ex){view.innerHTML=cfgHead('reports','Reports','')+emptyState('ARISE access required',ex.message);return}
 const sel=(k,label,opts)=>`<div class="field"><label for="rp-${k}">${label}</label><select class="input" id="rp-${k}"><option value="">All</option>${opts.map(o=>`<option>${esc(o)}</option>`).join('')}</select></div>`;
 const table=rows=>rows.length?`<div class="tablewrap"><table class="t"><thead><tr>${['Application ID','Student ID','Cycle','School','Program','Course','Phase','Eligibility','Form 1','Approved'].map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr><td><b>${esc(r.application_id)}</b></td><td>${esc(r.student_id)}</td><td>${esc(r.cycle)}</td><td>${esc(r.school)}</td><td>${esc(r.programme)}</td><td>${esc(r.course)}</td><td>${esc(r.phase)}</td><td>${esc(r.eligibility)}</td><td>${esc(r.form1_status)}</td><td class="num">${r.records_approved} / ${r.records_total}</td></tr>`).join('')}</tbody></table></div>`:emptyState('No cases match','Clear a filter to see more.');
 view.innerHTML=cfgHead('reports','Reports','Filter by cycle, School, program, course and phase, then export. Each row carries the official student ID, the application ID for that course and cycle, approval status and the export timestamp.')+
  `<section class="card"><form class="form cfg-grid" id="rp-form" onsubmit="return false">${sel('term','Cycle',d.filters.terms)}${sel('school','School',d.filters.schools)}${sel('programme','Program',d.filters.programmes)}${sel('course','Course',d.filters.courses)}${sel('status','Phase',d.filters.statuses)}</form>
  <div class="actions" style="margin-top:10px"><a class="btn primary" id="rp-dl" href="/campus/reports/cases.csv">${icon('download','sm')}Export CSV</a><span class="small muted" id="rp-count"></span></div></section><div id="rp-rows"></div>`;
 const refresh=async()=>{
  const r=await api('/campus/reports/preview?'+qs());
  $('#rp-rows').innerHTML=table(r.rows);
  $('#rp-count').textContent=plural(r.rows.length,'case')+' · '+r.columns.length+' columns in the export';
  $('#rp-dl').href='/campus/reports/cases.csv?'+qs();
 };
 $$('#rp-form select',view).forEach(s=>s.onchange=refresh);
 await refresh();
}

/* ---------- Partner enquiries ---------- */
async function cfgPartners(view){
 let d;
 view.innerHTML=cfgHead('partners','Partner enquiries','')+loading();
 try{d=await api('/campus/partner-enquiries')}catch(ex){view.innerHTML=cfgHead('partners','Partner enquiries','')+emptyState('ARISE access required',ex.message);return}
 view.innerHTML=cfgHead('partners','Partner enquiries','Organizations that used “Become an AURAK Partner” on the homepage. Each enquiry is routed to the partnerships contact.')+
  `<p class="callout">${icon('info')}<span>Routed to <b>${esc(d.routed_to)}</b>. In this pilot the enquiry is stored here and no email is sent; connecting the mailbox is a launch dependency.</span></p>`+
  (d.enquiries.length?`<ul class="reqs">${d.enquiries.map(e=>`<li class="req"><div><div class="title">${esc(e.organisation)}</div><div class="meta"><span>${icon('user','sm')}${esc(e.contact)}</span><span>${esc(e.email)}</span>${e.phone?`<span>${esc(e.phone)}</span>`:''}${e.sector?`<span>${esc(e.sector)}</span>`:''}</div>${e.roles?`<div class="meta"><span>Roles: ${esc(e.roles)}</span></div>`:''}${e.notes?`<div class="fb">${esc(e.notes)}</div>`:''}</div><div class="actions"><span class="small muted">${fmtStamp(e.created_at)}</span></div></li>`).join('')}</ul>`:emptyState('No enquiries yet','They appear here as organizations use the homepage form.'));
}


/* ---------- Workshop register ---------- */
async function cfgWorkshops(view){
 view.innerHTML=cfgHead('workshops','Workshop register','')+loading();
 let list;
 try{list=await api('/campus/config/cycles')}catch(ex){view.innerHTML=cfgHead('workshops','Workshop register','')+emptyState('ARISE access required',ex.message);return}
 let pick=0;
 const lead='Publish each session, then tick who attended. A student\'s own declaration is checked against this register, so attendance stops being self-certified. Until a session exists for a cycle, the student\'s declaration stands on its own.';
 const load=async()=>{
  const c=list.cycles[pick]||{};
  const d=await api('/campus/config/workshops?term='+encodeURIComponent(c.term||'')+'&course='+encodeURIComponent(c.course||''));
  const opts=Object.entries(d.activities).map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join('');
  $('#cfg-body').innerHTML=`<section class="card"><h2>Publish a session</h2>
   <form class="form cfg-grid" id="ws-form" onsubmit="return false">
    <div class="field"><label for="ws-code">Workshop</label><select class="input" id="ws-code">${opts}</select></div>
    <div class="field"><label for="ws-held">Date held</label><input class="input" id="ws-held" type="date"></div>
    <div class="field"><label for="ws-venue">Venue</label><input class="input" id="ws-venue" type="text"></div>
    <div class="field"><label for="ws-format">Delivery format</label><input class="input" id="ws-format" type="text" placeholder="In person, online"></div>
    <div class="field"><label for="ws-staff">Responsible staff</label><input class="input" id="ws-staff" type="text"></div>
   </form><p class="err" id="ws-err" role="alert"></p>
   <div class="actions"><button class="btn primary" type="button" id="ws-save">Publish session</button></div></section>
   <h2 class="sec-h">Sessions for ${esc(c.term||'')} · ${esc(c.course||'')}</h2>
   ${d.sessions.length?`<div class="stack">${d.sessions.map(s=>`<details class="fold"><summary><b>${esc(s.title)}</b><span class="form-ref">${fmtDate(s.held_on)}</span>${pill(plural(s.present.length,'student')+' present',s.present.length?'ok':'')}</summary>
    <div style="padding:var(--s4)"><p class="small muted">${[s.venue,s.format,s.staff].filter(Boolean).map(esc).join(' · ')||'No venue or staff recorded.'}</p>
    <ul class="plain ws-list">${d.students.map(st=>`<li><label class="check"><input type="checkbox" data-session="${s.id}" value="${esc(st.student_id)}" ${s.present.includes(st.student_id)?'checked':''}><span>${esc(st.student_id)}${st.full_name?' · '+esc(st.full_name):''}</span></label></li>`).join('')||'<li class="small muted">No students in this cycle.</li>'}</ul>
    <div class="actions"><button class="btn" type="button" data-save-reg="${s.id}">Save register</button><button class="btn sm danger" type="button" data-drop-reg="${s.id}">Remove session</button></div></div></details>`).join('')}</div>`:emptyState('No sessions published','Until a session exists, students certify their own attendance.')}`;
  $('#ws-save').onclick=async()=>{
   try{await api('/campus/config/workshop',{term:c.term,course:c.course,code:$('#ws-code').value,held_on:$('#ws-held').value,
     venue:$('#ws-venue').value,format:$('#ws-format').value,staff:$('#ws-staff').value});
    toast('Session published.');await load()}
   catch(ex){$('#ws-err').textContent=ex.message}
  };
  $$('[data-save-reg]',view).forEach(b=>b.onclick=async()=>{
   const id=b.dataset.saveReg;
   const present=$$('input[data-session="'+id+'"]:checked',view).map(i=>i.value);
   try{await api('/campus/config/workshop/'+id+'/attendance',{present});toast(plural(present.length,'student')+' marked present.');await load()}
   catch(ex){toast(ex.message,true)}
  });
  $$('[data-drop-reg]',view).forEach(b=>b.onclick=async()=>{
   await api('/campus/config/workshop/'+b.dataset.dropReg+'/remove',{});toast('Session removed.');await load();
  });
 };
 view.innerHTML=cfgHead('workshops','Workshop register',lead)+
  `<div class="field" style="max-width:380px"><label for="ws-pick">Cycle</label><select class="input" id="ws-pick">${list.cycles.map((c,i)=>`<option value="${i}">${esc(c.term+' · '+c.course)}</option>`).join('')}</select></div><div id="cfg-body">${loading()}</div>`;
 $('#ws-pick').onchange=async ev=>{pick=+ev.target.value;await load()};
 await load();
}

/* ---------- Route ---------- */
const wizardViewSetup=viewSetup;
viewSetup=async function(view,rest){
 const key=(rest&&rest[0])||'';
 if(key==='cycle')return cfgCycle(view);
 if(key==='activities')return cfgActivities(view);
 if(key==='workshops')return cfgWorkshops(view);
 if(key==='announcements')return cfgAnnouncements(view);
 if(key==='reports')return cfgReports(view);
 if(key==='partners')return cfgPartners(view);
 const out=await wizardViewSetup(view,rest);
 if(!key||key==='guide'||key==='start')$('#wz-root',view)?.insertAdjacentHTML('beforebegin',cfgNav(''));
 return out;
};
