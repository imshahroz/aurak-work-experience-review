'use strict';
/* ARISE Manager workspace: Pre-Internship, During Internship, Employers.
   Same order in every tab: 1 Needs your action, 2 Needs follow-up, 3 All records (search and filter).
   Every record appears once in the action and follow-up lists. Counts open the matching filtered records. */
const MTABS=[['pre','Pre-Internship'],['during','During the placement'],['employers','Employers']];
const MCAT=['Placement and clearance','Agreements and site forms','Progress records','Completion items'];
const STAGE_OF_CAT={'0,1':'Stage 4, Place students','2':'Stage 5, Monitor internships','3':'Stage 6, Complete and close'};
const catOf=t=>t.stage.startsWith('02')?1:t.stage.startsWith('03')?2:3;
const trunc=(s,n=90)=>{s=String(s||'');return s.length>n?s.slice(0,n-1)+'…':s};
const hq=(o)=>'#/pipeline?'+Object.entries(o).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');

function studentNext(h){
 const ns=nextStep(h,null);
 return ns.kind==='returned'?'Correct '+ns.task.title:ns.kind==='action'?(ns.task?ns.task.title:'Next step'):ns.kind==='waiting'?'Waiting for a review':ns.kind==='ineligible'?'Eligibility to be resolved':ns.kind==='done'?'Complete':'Nothing open';
}
const whoCell=(h,showStage)=>`<a href="#/students/${h.case.id}"><b>${esc(h.case.sid)}</b></a><small>${esc(h.case.program)}${showStage?' · '+esc((journeyOf(h).finished?'Completed':STAGES[journeyOf(h).current].name)):''}</small>`;

/* ---------- Student records (Pre-Internship and During Internship) ---------- */
function taskRow(h,t,ph){
 const mgr=t.state==='Pending Verification'&&t.responsible==='ARISE Manager',d=dueInfo(t,h.as_of);
 let cls='',why,label='Open record',primary=false;
 if(t.state==='Approved')why='Approved';
 else if(mgr){cls='action';why='Submitted and waiting for your decision';label='Review';primary=true}
 else if(t.state==='Returned for Correction'){cls='returned';why='Returned to the student'+(t.feedback?': '+trunc(t.feedback.notes):'')}
 else if(d?.overdue&&!t.blocked){cls='overdue';why=d.text+' · with '+(t.responsible||'the student')}
 else if(t.state==='Pending Verification'){cls='waiting';why='Waiting for '+t.responsible}
 else why=t.blocked?'Not open yet':'Not started'+(d?' · '+d.text.toLowerCase():'');
 return {kind:'task',ph,h,t,cat:ph==='pre'?0:catOf(t),cls,why,title:t.title,state:badge(t.state,t.blocked),stateKey:t.state,survey:t.code==='F4',btn:`<a class="btn sm ${primary?'primary':''}" href="${recordHref(h.case.id,t.pid,t.code,'pipeline')}">${label}</a>`,text:(h.case.sid+' '+t.title+' '+t.state+' '+(t.responsible||'')).toLowerCase()};
}
function placementRow(h){
 const j=journeyOf(h),prepDone=j.complete[0]&&j.complete[1],clearReady=prepDone&&j.groups[2].length>0&&j.done[2]===j.groups[2].length;
 const p=h.placements[0],a=(h.applications||[]).find(x=>!p||x.application_id===p.application_id)||(h.applications||[])[0];
 let cls='',why='',state='',btn=`<a class="btn sm" href="#/students/${h.case.id}">Open student</a>`,title='Placement and clearance';
 if(p){
  title=p.role_title+' · '+p.legal_name;
  if(p.final_clearance==='Cleared'){state=pill('Cleared to start','ok','check');why='Final clearance verified'}
  else if(clearReady){cls='action';state=pill('Awaiting clearance','review','clock');why='Agreements and forms are approved. Ready for final clearance.';btn=`<button class="btn sm primary" data-clear="${h.case.id}:${p.placement_id}">Verify final clearance</button>`}
  else{cls='waiting';state=pill('Awaiting clearance','review','clock');why='Waiting for agreements or site forms to be approved'}
 }else if(a){
  title=a.role_title;const open=h.as_of<=a.close_date;
  if(a.status==='Submitted'&&prepDone&&!open){cls='action';state=pill('Application submitted','review');why='Window closed and preparation complete. Ready to select.';btn=`<button class="btn sm primary" data-select="${h.case.id}:${a.application_id}">Select applicant</button>`}
  else{state=pill('Application '+a.status.toLowerCase(),a.status==='Submitted'?'review':'');why=a.status==='Submitted'?(!prepDone?'Student has outstanding preparation':'Application window closes '+fmtDate(a.close_date)):'Decision recorded'}
 }else return null;
 return {kind:'placement',ph:'during',h,t:null,cat:0,cls,why,title,state,stateKey:'Placement',survey:false,btn,text:(h.case.sid+' '+title+' placement clearance').toLowerCase()};
}
function studentRow(h){
 return {kind:'student',ph:'pre',h,t:null,cat:0,cls:'ineligible',why:'Eligibility criteria not met: '+((h.eligibility.reasons||[]).join('; ')||'review with the advisor'),title:'Eligibility',state:pill('Not eligible','bad','alert'),stateKey:'Not eligible',survey:false,btn:`<a class="btn sm" href="#/students/${h.case.id}">Open student</a>`,text:(h.case.sid+' eligibility not eligible').toLowerCase()};
}
function buildRows(ph){
 const rows=[];
 S.cohort.forEach(h=>{
  if(ph==='pre'&&journeyOf(h).notEligible)rows.push(studentRow(h));
  if(ph==='during'){const r=placementRow(h);if(r)rows.push(r)}
  phaseTasks(h,ph).forEach(t=>rows.push(taskRow(h,t,ph)));
 });
 return rows.sort((a,b)=>a.cat-b.cat||a.h.case.sid.localeCompare(b.h.case.sid));
}
const FOLLOW=['returned','overdue','waiting','ineligible'];
const matchF=(r,f)=>f==='all'||!f?true:f==='followup'?FOLLOW.includes(r.cls):f==='survey'?r.survey:f==='approved'?r.stateKey==='Approved':f==='open'?r.stateKey!=='Approved':r.cls===f;

/* ---------- Shared rendering ---------- */
function mTabs(active,labels){
 return `<nav class="phase-tabs three" aria-label="Manager workspace tabs">${MTABS.map(([k,l],i)=>`<a href="${hq({tab:k})}" ${k===active?'aria-current="page"':''}><span class="pt-n">${i+1}</span><span class="pt-t"><strong>${l}</strong><small>${esc(labels[k]||'')}</small></span></a>`).join('')}</nav>`;
}
const curCat=()=>new URLSearchParams((location.hash.split('?')[1]||'')).get('cat');
const chip=(tab,key,label,n,cur)=>`<a class="cchip ${cur===key?'on':''}" href="${hq({tab,f:key,go:'all',...(curCat()!==null?{cat:curCat()}:{})})}" ${cur===key?'aria-current="true"':''}><b>${n}</b><span>${esc(label)}</span></a>`;
const msec=(id,n,title,hint,count,body)=>`<section class="msec" id="sec-${id}"><div class="msec-head"><span class="dsec-n">${n}</span><div class="dsec-t"><h2>${title} ${count!=null?`<span class="ct">${count}</span>`:''}</h2><p class="small muted">${hint}</p></div></div>${body}</section>`;
function actionRows(rows,grouped){
 if(!rows.length)return '';
 const one=r=>`<li class="req arow"><div class="ar-who">${whoCell(r.h,grouped)}</div><div class="ar-main"><div class="title">${esc(r.title)} ${r.state}</div><div class="meta"><span>${icon('alert','sm')}${esc(r.why)}</span></div></div><div class="actions">${r.btn}</div></li>`;
 if(!grouped)return `<ul class="reqs">${rows.map(one).join('')}</ul>`;
 return MCAT.map((c,i)=>{const g=rows.filter(r=>r.cat===i);return g.length?`<h3 class="grp">${c} <span class="ct">${g.length}</span></h3><ul class="reqs">${g.map(one).join('')}</ul>`:''}).join('');
}
function allRecords(tab,rows,f,q,filters){
 return `<div class="rec-tools"><label class="sr-only" for="rq">Search records</label><input id="rq" class="input" type="search" placeholder="Search by student, record or status" value="${esc(q)}"><label class="sr-only" for="rf">Filter records</label><select id="rf" class="input">${filters.map(([k,l])=>`<option value="${k}" ${k===f?'selected':''}>${esc(l)}</option>`).join('')}</select></div>
 <p class="small muted" id="rcount" aria-live="polite"></p><div class="tablewrap"><table class="t"><thead id="rhead"></thead><tbody id="rbody"></tbody></table></div>`;
}

/* ---------- Pre-Internship and During Internship tabs ---------- */
function studentTab(tab,params){
 const catp=params.get('cat');let rows=buildRows(tab);if(catp!==null&&catp!=='')rows=rows.filter(r=>catp.split(',').includes(String(r.cat)));
 const f=params.get('f')||'all',q=params.get('q')||'';
 const act=rows.filter(r=>r.cls==='action'),fol=rows.filter(r=>FOLLOW.includes(r.cls));
 const n=k=>rows.filter(r=>r.cls===k).length;
 const surveys=tab==='during'?rows.filter(r=>r.survey):[];
 const chips=[['action','Need action',n('action')],['returned','Returned',n('returned')],['overdue','Overdue',n('overdue')],['waiting','Waiting on others',n('waiting')]];
 if(tab==='pre')chips.push(['ineligible','Not eligible',n('ineligible')]);else chips.push(['survey','Surveys submitted',surveys.filter(r=>r.stateKey!=='Not Started'&&r.stateKey!=='Draft').length+' of '+surveys.length]);
 chips.push(['all','All records',rows.length]);
 const filters=[['all','All records'],['action','Needs your action'],['followup','Needs follow-up'],['returned','Returned'],['overdue','Overdue'],['waiting','Waiting on others'],...(tab==='pre'?[['ineligible','Not eligible']]:[['survey','Student surveys']]),['open','Not yet approved'],['approved','Approved']];
 const catNote=catp!==null&&catp!==''?`<p class="callout">${icon('list')}<span>Showing only <b>${esc(tab==='pre'?'Pre-Internship':STAGE_OF_CAT[catp]||'this group')}</b> records. <a href="${hq({tab})}">Show everything in this tab</a></span></p>`:'';
 const body=catNote+`<div class="cchips" role="group" aria-label="Counts. Select one to open the matching records.">${chips.map(([k,l,v])=>chip(tab,k,l,v,f)).join('')}</div>`+
  msec('action',1,'Needs your action','Decisions you can make now.',act.length,act.length?actionRows(act,tab==='during'):emptyState('Nothing needs your decision right now',tab==='pre'?'New submissions appear here as students send them.':'Placement, clearance and form decisions appear here when they are ready.'))+
  msec('followup',2,'Needs follow-up','Returned, overdue or waiting items. Open one to see who it is with.',fol.length,fol.length?actionRows(fol,tab==='during'):emptyState('Nothing to follow up'))+
  msec('all',3,'All records','Search or filter every record in this tab. Select a count above to jump here with the filter applied.',rows.length,allRecords(tab,rows,f,q,filters));
 return {body,rows,f,q};
}
function wireRecords(view,tab,rows,f,q){
 const tb=$('#rbody'),hd=$('#rhead'),inp=$('#rq'),sel=$('#rf'),cnt=$('#rcount');if(!tb)return;
 hd.innerHTML='<tr><th>Student</th><th>Record</th><th>Status</th><th>Why it needs attention</th><th></th></tr>';
 const draw=()=>{const qq=inp.value.trim().toLowerCase(),ff=sel.value;const list=rows.filter(r=>matchF(r,ff)&&(!qq||r.text.includes(qq)));
  cnt.textContent=plural(list.length,'record')+(ff!=='all'||qq?' shown':'');
  tb.innerHTML=list.length?list.map(r=>`<tr><th scope="row">${whoCell(r.h,tab==='during')}</th><td>${esc(r.title)}</td><td>${r.state}</td><td class="small">${esc(r.why)}</td><td class="r">${r.btn}</td></tr>`).join(''):'<tr><td colspan="5"><div class="empty-in">No records match. Clear the search or choose another filter.</div></td></tr>'};
 inp.oninput=draw;sel.onchange=()=>{location.hash=hq({tab,f:sel.value,go:'all',...(curCat()!==null?{cat:curCat()}:{})})};draw();
}

/* ---------- Employers ---------- */
const CRIT=[['relevant_work','Relevant work confirmed'],['qualified_supervision','Qualified supervision confirmed'],['safety','Safety arrangements confirmed'],['training_plan','Training plan confirmed'],['documents_complete','Supporting documents complete']];
function empItems(e){
 const d=e.review?.details||{},items=[],st=(ok)=>ok?'complete':'pending';
 const reg=!!(e.legal_name&&e.site_address&&e.contact_name&&e.contact_email);
 const hist=e.site_approval_status==='Approved'&&!CRIT.some(([k])=>d[k]);
 items.push({sec:'approval',id:'registered',label:'Employer registered with contact and site details',status:st(reg),who:'ARISE Manager',due:'',note:reg?'':'Contact name or email is missing.',src:'Employer record'});
 CRIT.forEach(([k,l])=>items.push({sec:'approval',id:k,label:l,status:d[k]?'complete':hist?'historic':'pending',who:'ARISE Manager',due:'',toggle:k,evidence:k==='documents_complete'?(d.document_reference||''):'',note:hist&&!d[k]?'Approved before checklist tracking. No documentation is on file in this system.':'',src:'Employer approval checklist'}));
 const ap=e.site_approval_status==='Approved',rv=e.review?.status;
 items.push({sec:'approval',id:'decision',label:'Academic suitability and ARISE Manager approval',status:ap?'complete':'pending',who:'ARISE Manager with the academic reviewer',due:'',note:ap?(e.review?.academic_reviewer?'Reviewed by '+e.review.academic_reviewer:'Approved before checklist tracking. The reviewer and date were not recorded in this system.'):rv==='Changes requested'||rv==='Rejected'?'Decision recorded: '+rv+'. '+(e.review.notes||''):'',decision:true,src:'Employer approval checklist'});
 const forms=[['F2','Tripartite agreement (Form 2)'],['F3','Site, training plan and safety form (Form 3)'],['F5','Host performance assessment (Form 5)'],['F6','Employer satisfaction survey (Form 6)']];
 if(!e.placements.length)items.push({sec:'placement',id:'plc',label:'Placement forms (Forms 2, 3, 5 and 6)',status:'na',who:'',due:'',note:'Not applicable until a student is placed with this employer.',src:'Placement forms'});
 e.placements.forEach(p=>{const h=S.cohort.find(x=>x.case.id===p.cid);forms.forEach(([code,label])=>{
  const t=h?.tasks.find(x=>x.code===code&&x.pid===p.placement_id);
  if(!t){items.push({sec:'placement',grp:p,id:code+p.placement_id,label:label,status:'pending',who:'',due:'',note:'Record not found for this placement.',src:'Placement forms'});return}
  const d2=dueInfo(t,h.as_of),overdue=!!d2?.overdue&&!t.blocked;
  items.push({sec:'placement',grp:p,id:code+p.placement_id,label:label,status:t.state==='Approved'?'complete':overdue?'overdue':'pending',who:t.responsible||'',due:t.due||'',note:t.state==='Approved'?'':overdue?d2.text:t.blocked?'Opens when earlier steps are approved':(STATUS[t.state]||{label:t.state}).label,link:recordHref(h.case.id,t.pid,t.code,'pipeline'),src:'Placement forms'});
 })});
 return items;
}
function empInfo(e){
 const items=empItems(e),applic=items.filter(i=>i.status!=='na'),done=applic.filter(i=>i.status==='complete').length;
 const reqDone=items.filter(i=>['registered',...CRIT.map(c=>c[0])].includes(i.id)).every(i=>i.status==='complete');
 const overdue=items.filter(i=>i.status==='overdue').length,pending=applic.filter(i=>i.status==='pending').length,hist=items.filter(i=>i.status==='historic').length;
 const rv=e.review?.status;
 let cls='',why='';
 if(e.site_approval_status!=='Approved'&&reqDone&&e.review&&rv==='Pending ARISE Manager'){cls='action';why='All criteria are recorded. Ready for your decision.'}
 else if(rv==='Changes requested'||rv==='Rejected'){cls='returned';why='Decision recorded: '+rv}
 else if(overdue){cls='overdue';why=plural(overdue,'placement form')+' overdue'}
 else if(pending){cls='incomplete';why=plural(pending,'requirement')+' not yet complete'}
 else if(hist){cls='incomplete';why='Approved before checklist tracking. '+plural(hist,'requirement')+' with no documentation on file.'}
 return {e,items,done,total:applic.length,cls,why,overdue,pending,hist};
}
const EMP_STATUS=e=>e.site_approval_status==='Approved'?pill('Approved','ok','check'):e.review?.status==='Changes requested'?pill('Changes requested','warn'):e.review?.status==='Rejected'?pill('Rejected','bad'):pill('Pending approval','review','clock');
const openOpp=e=>e.opportunities.filter(o=>o.approval_status==='Approved').length;
function employersTab(params,infos){
 const f=params.get('f')||'all',q=params.get('q')||'';
 const n=k=>infos.filter(i=>i.cls===k).length;
 const act=infos.filter(i=>i.cls==='action'),fol=infos.filter(i=>['returned','overdue','incomplete'].includes(i.cls));
 const chips=[['action','Awaiting decision',n('action')],['returned','Changes requested',n('returned')],['overdue','Overdue forms',n('overdue')],['incomplete','Incomplete requirements',n('incomplete')],['all','All employers',infos.length]];
 const row=i=>`<li class="req arow"><div class="ar-who"><a href="#/employers/${esc(i.e.employer_id)}"><b>${esc(i.e.legal_name)}</b></a><small>${esc(i.e.contact_name||'No contact name')}</small></div><div class="ar-main"><div class="title">Employer requirements ${EMP_STATUS(i.e)}</div><div class="meta"><span>${icon('alert','sm')}${esc(i.why)}</span><span>${icon('list','sm')}${i.done} of ${i.total} requirements complete</span></div></div><div class="actions"><a class="btn sm ${i.cls==='action'?'primary':''}" href="#/employers/${esc(i.e.employer_id)}">${i.cls==='action'?'Review and decide':'Open checklist'}</a></div></li>`;
 const filters=[['all','All employers'],['action','Awaiting decision'],['followup','Needs follow-up'],['returned','Changes requested'],['overdue','Overdue forms'],['incomplete','Incomplete requirements'],['approved','Approved']];
 return `<div class="cchips" role="group" aria-label="Counts. Select one to open the matching records.">${chips.map(([k,l,v])=>chip('employers',k,l,v,f)).join('')}</div>`+
  msec('action',1,'Needs your action','Employers whose checklist is complete and are waiting for your decision.',act.length,act.length?`<ul class="reqs">${act.map(row).join('')}</ul>`:emptyState('No employer is waiting for a decision'))+
  msec('followup',2,'Needs follow-up','Incomplete requirements, overdue placement forms and decisions that asked for changes.',fol.length,fol.length?`<ul class="reqs">${fol.map(row).join('')}</ul>`:emptyState('No employer needs follow-up'))+
  msec('all',3,'All records','Find an employer, then open its record to see the checklist, opportunities and placements.',infos.length,`<div class="rec-tools"><label class="sr-only" for="rq">Search employers</label><input id="rq" class="input" type="search" placeholder="Search by employer, contact or opportunity" value="${esc(q)}"><label class="sr-only" for="rf">Filter employers</label><select id="rf" class="input">${filters.map(([k,l])=>`<option value="${k}" ${k===f?'selected':''}>${esc(l)}</option>`).join('')}</select></div><p class="small muted" id="rcount" aria-live="polite"></p><div class="tablewrap"><table class="t"><thead><tr><th>Employer</th><th>Contact</th><th>Opportunities</th><th>Placements</th><th>Status</th><th>Checklist</th><th></th></tr></thead><tbody id="ebody"></tbody></table></div>`);
}
function wireEmployers(infos){
 const tb=$('#ebody'),inp=$('#rq'),sel=$('#rf'),cnt=$('#rcount');if(!tb)return;
 const m=(i,f)=>f==='all'?true:f==='followup'?['returned','overdue','incomplete'].includes(i.cls):f==='approved'?i.e.site_approval_status==='Approved':i.cls===f;
 const draw=()=>{const qq=inp.value.trim().toLowerCase(),ff=sel.value;
  const list=infos.filter(i=>m(i,ff)&&(!qq||(i.e.legal_name+' '+(i.e.contact_name||'')+' '+(i.e.contact_email||'')+' '+i.e.opportunities.map(o=>o.role_title).join(' ')).toLowerCase().includes(qq)));
  cnt.textContent=plural(list.length,'employer')+(ff!=='all'||qq?' shown':'');
  tb.innerHTML=list.length?list.map(i=>`<tr><th scope="row"><a href="#/employers/${esc(i.e.employer_id)}"><b>${esc(i.e.legal_name)}</b></a><small>${esc(i.e.site_address||'')}</small></th><td class="small">${esc(i.e.contact_name||'None recorded')}<small>${esc(i.e.contact_email||'')}</small></td><td>${i.e.opportunities.length}<small>${openOpp(i.e)} approved</small></td><td>${i.e.placements.length}</td><td>${EMP_STATUS(i.e)}</td><td><div class="cellbar">${bar(i.done,i.total,'Checklist progress for '+i.e.legal_name)}<span>${i.done}/${i.total}</span></div></td><td class="r"><a class="btn sm" href="#/employers/${esc(i.e.employer_id)}">Open record</a></td></tr>`).join(''):'<tr><td colspan="7"><div class="empty-in">No employers match. Clear the search or choose another filter.</div></td></tr>'};
 inp.oninput=draw;sel.onchange=()=>{location.hash=hq({tab:'employers',f:sel.value,go:'all'})};draw();
}

/* ---------- Workspace page ---------- */
async function viewPipeline(view,params=new URLSearchParams()){
 if(!params.get('tab'))return viewManagerHome(view,params);
 await loadCurrent().catch(()=>{});await loadCohort();await loadQueue();
 const emps=await api('/campus/employers').catch(()=>[]);S.employers=emps;
 const infos=emps.map(empInfo);
 const tab=['pre','during','employers'].includes(params.get('tab'))?params.get('tab'):'pre';
 const pre=buildRows('pre'),dur=buildRows('during');
 const labels={pre:plural(pre.filter(r=>r.cls==='action').length,'item')+' need action',during:plural(dur.filter(r=>r.cls==='action').length,'item')+' need action',employers:plural(infos.filter(i=>i.cls==='action').length,'employer')+' awaiting decision'};
 let main,rows=null,f,q;
 if(tab==='employers'){main=employersTab(params,infos)}
 else{const r=studentTab(tab,params);main=r.body;rows=r.rows;f=r.f;q=r.q}
 const syl=tab==='pre'?`<p class="small muted syl">INT 101 is the zero-credit, 14-week preparation course. No INT 101 results are held in this portal. <a href="#/syllabus">View syllabus</a></p>`:'';
 view.innerHTML=pageHead({title:'Pre-Internship, placements and Training Entities',lead:'Follow every student from Pre-Internship through the placement, and keep Training Entity requirements up to date.',crumbs:[{label:'Manager home',href:'#/pipeline'},{label:'Workspace'}]})+mTabs(tab,labels)+syl+main;
 if(tab==='employers')wireEmployers(infos);else wireRecords(view,tab,rows,f,q);
 bindJourney(view,S.cohort[0],async()=>{await viewPipeline(view,params)});
}

/* ---------- Employer record with checklist ---------- */
const CL={historic:['Not on file','review','clock'],complete:['Complete','ok','check'],pending:['Pending','review','clock'],overdue:['Overdue','bad','alert'],na:['Not applicable','','']};
async function viewEmployer(view,eid){
 await loadCurrent().catch(()=>{});await loadCohort();
 const emps=await api('/campus/employers');S.employers=emps;
 const e=emps.find(x=>x.employer_id===eid);
 if(!e){view.innerHTML=pageHead({title:'Employer not found',crumbs:[{label:'Manager home',href:'#/pipeline'},{label:'Employers',href:hq({tab:'employers'})}]})+emptyState('This employer record does not exist','Return to the employer list.');return}
 const inf=empInfo(e),d=e.review?.details||{},hist=e.site_approval_status==='Approved'&&!CRIT.some(([k])=>d[k]);
 const rowHtml=i=>{
  const [lab,cls,ic]=CL[i.status];
  const ev=i.link?`<a href="${i.link}">Open form</a>`:i.evidence?`<span class="small">Reference: ${esc(i.evidence)}</span>`:i.toggle==='documents_complete'?`<label class="sr-only" for="docref">Evidence reference</label><input id="docref" class="input sm" placeholder="Evidence reference" value="${esc(d.document_reference||'')}">`:`<span class="small muted">${esc(i.src)}</span>`;
  const act=i.toggle?(i.status==='complete'?`<button class="btn sm quiet" data-chk="${i.toggle}" data-val="0">Undo</button>`:`<button class="btn sm" data-chk="${i.toggle}" data-val="1">${i.status==='historic'?'Record now':'Mark confirmed'}</button>`):i.link?`<a class="btn sm" href="${i.link}">Open</a>`:i.decision&&e.site_approval_status!=='Approved'?`<button class="btn sm primary" id="decide">Record decision</button>`:'';
  return `<tr class="cl-${i.status}"><th scope="row">${esc(i.label)}${i.note?`<small>${esc(i.note)}</small>`:''}</th><td>${pill(lab,cls,ic)}</td><td class="small">${esc(i.who||'—')}</td><td class="small">${i.due?fmtDate(i.due):'<span class="muted">No due date</span>'}</td><td>${ev}</td><td class="r">${act}</td></tr>`;
 };
 view.innerHTML=pageHead({crumbs:[{label:'Manager home',href:'#/pipeline'},{label:'Employers',href:hq({tab:'employers'})},{label:e.legal_name}],title:e.legal_name,lead:[e.site_address,e.emirate_country].filter(Boolean).join(', ')+(e.contact_name?' · Contact: '+e.contact_name+(e.contact_email?' ('+e.contact_email+')':''):''),actions:`<a class="btn" href="#/setup/employers">${icon('settings','sm')}Edit in Program Configuration</a>`})+
 `<div class="sumtiles four">${tile('Approval status',EMP_STATUS(e),e.review?.manager?'Decided by '+esc(e.review.manager):'No decision recorded')}${tile('Checklist progress',inf.done+' of '+inf.total,hist?'complete. Approved before tracking':'requirements complete',bar(inf.done,inf.total,'Checklist progress'))}${tile('Opportunities',String(e.opportunities.length),openOpp(e)+' approved')}${tile('Placements',String(e.placements.length),plural(e.placements.filter(p=>p.final_clearance==='Cleared').length,'student')+' cleared')}</div>
 <p class="callout" style="margin-bottom:16px">${icon('alert')}<span>Confirming a requirement only records it. An employer is approved only when you record a decision with the academic reviewer and the identity, authenticity and relevance confirmations. Approval checks are kept apart from the forms of individual placements. Items without a due date have none in the manual.</span></p>
 ${hist?`<p class="callout">${icon('clock')}<span><b>Approved before checklist tracking.</b> This employer was approved before the checklist existed in this system, so the supporting documentation, reviewer and approval date were not recorded here. That is a gap in the historical record, not a new decision. You can record the documentation you hold; doing so does not change the original approval.</span></p>`:''}
 <section class="phase-sec"><div class="phase-sec-head"><div><h2>Employer approval checks</h2><p class="muted">Done once per employer. These decide whether the employer can host students at all.</p></div></div>
 <div class="tablewrap"><table class="t cl"><thead><tr><th>Check</th><th>Status</th><th>Responsible</th><th>Due</th><th>Evidence</th><th></th></tr></thead><tbody>${inf.items.filter(i=>i.sec==='approval').map(rowHtml).join('')}</tbody></table></div></section>
 <section class="phase-sec"><div class="phase-sec-head"><div><h2>Placement forms</h2><p class="muted">Belong to each student placement with this employer, not to the employer approval.</p></div></div>
 <div class="tablewrap"><table class="t cl"><thead><tr><th>Form</th><th>Status</th><th>Responsible</th><th>Due</th><th>Form or evidence</th><th></th></tr></thead><tbody>${(()=>{const pl=inf.items.filter(i=>i.sec==='placement');let last='';return pl.map(i=>{let g='';if(i.grp&&i.grp.placement_id!==last){last=i.grp.placement_id;g=`<tr class="grp-row"><th colspan="6" scope="colgroup"><a href="#/students/${i.grp.cid}">${esc(i.grp.student_id)}</a> · ${esc(i.grp.role_title)}</th></tr>`}return g+rowHtml(i)}).join('')})()}</tbody></table></div></section>
 <section class="phase-sec" id="sec-opps"><div class="phase-sec-head"><div><h2>Opportunities</h2><p class="muted">Roles this employer offers. Open them in the existing opportunity actions.</p></div><a class="btn sm" href="#/setup/selection">Manage opportunities and windows</a></div>
 ${e.opportunities.length?`<ul class="reqs">${e.opportunities.map(o=>`<li class="req"><div><div class="title">${esc(o.role_title)} ${pill(o.approval_status,o.approval_status==='Approved'?'ok':'review')}</div><div class="meta"><span>${icon('calendar','sm')}${esc(o.term)}${o.close_date?' · applications close '+fmtDate(o.close_date):''}</span><span>${icon('users','sm')}${plural(o.approved_seats||0,'approved seat')}</span><span>${icon('file','sm')}${plural(o.applications,'application')}</span></div></div><div class="actions"><a class="btn sm" href="#/placements">Applicants</a><a class="btn sm primary" href="#/setup/selection">Open opportunity</a></div></li>`).join('')}</ul>`:emptyState('No opportunities yet','Add one in Program Configuration.')}</section>
 <section class="phase-sec" id="sec-placements"><div class="phase-sec-head"><div><h2>Placements</h2><p class="muted">Students placed with this employer.</p></div></div>
 ${e.placements.length?`<ul class="reqs">${e.placements.map(p=>`<li class="req"><div><div class="title"><a href="#/students/${p.cid}">${esc(p.student_id)}</a> · ${esc(p.role_title)} ${pill(p.final_clearance==='Cleared'?'Cleared to start':'Clearance '+String(p.final_clearance).toLowerCase(),p.final_clearance==='Cleared'?'ok':'review')}</div></div><div class="actions"><a class="btn sm" href="#/placements">Placement actions</a><a class="btn sm" href="#/students/${p.cid}">Open student</a></div></li>`).join('')}</ul>`:emptyState('No placements yet','They appear when a student is selected for one of this employer’s opportunities.')}</section>
 <section class="phase-sec"><div class="phase-sec-head"><div><h2>Contact history</h2><p class="muted">Faculty and employer contacts. Log new ones in Program Configuration.</p></div><a class="btn sm" href="#/setup/employers">Log a contact</a></div>
 ${e.contacts.length?`<ul class="timeline">${e.contacts.slice(0,5).map(c=>`<li><b>${esc(c.channel||'Contact')} with ${esc(c.faculty_name||'faculty')}</b><div class="when">${c.contact_date?fmtDate(c.contact_date):''}${c.follow_up_date?' · follow up '+fmtDate(c.follow_up_date):''}</div><div class="note small">${esc(c.summary||'')}</div></li>`).join('')}</ul>`:emptyState('No contacts recorded')}</section>
 <dialog id="decide-dlg" aria-labelledby="dd-t"><form method="dialog" id="dd-form" class="dlg"><h2 id="dd-t">Record employer decision</h2><p class="small muted">Approval needs every checklist requirement confirmed and all confirmations below.</p>
 <label>Decision<select id="dd-dec" class="input"><option>Approved</option><option>Changes requested</option><option>Rejected</option></select></label>
 <label>Academic reviewer<input id="dd-rev" class="input" value="${esc(e.review?.academic_reviewer||'')}"></label>
 <label>Note<textarea id="dd-notes" class="input" rows="3"></textarea></label>
 <label class="chk"><input type="checkbox" id="dd-suit"> Academic suitability confirmed</label><label class="chk"><input type="checkbox" id="dd-id"> Identity checked</label><label class="chk"><input type="checkbox" id="dd-auth"> Authenticity checked</label><label class="chk"><input type="checkbox" id="dd-rel"> Relevance checked</label>
 <div class="actions"><button type="button" class="btn" id="dd-cancel">Cancel</button><button type="submit" class="btn primary" id="dd-ok">Save decision</button></div></form></dialog>`;
 const reload=()=>viewEmployer(view,eid);
 view.querySelectorAll('[data-chk]').forEach(b=>b.onclick=async()=>{
  const k=b.dataset.chk,body={[k]:b.dataset.val==='1'};
  if(k==='documents_complete'){body.document_reference=($('#docref')?.value??d.document_reference??'').trim();if(b.dataset.val==='1'&&body.document_reference.length<3){toast('Add the evidence reference first.');$('#docref')?.focus();return}}
  b.disabled=true;try{await api('/campus/employers/'+encodeURIComponent(eid)+'/checklist',body);toast('Checklist updated.');await reload()}catch(x){toast(x.message||'Could not update.');b.disabled=false}
 });
 const dlg=$('#decide-dlg'),dec=$('#decide');
 if(dec){dec.onclick=()=>dlg.showModal();$('#dd-cancel').onclick=()=>dlg.close();
  $('#dd-form').onsubmit=async ev=>{ev.preventDefault();
   try{await api('/campus/employers/'+encodeURIComponent(eid)+'/review',{decision:$('#dd-dec').value,academic_reviewer:$('#dd-rev').value,notes:$('#dd-notes').value,academic_suitability:$('#dd-suit').checked,identity_checked:$('#dd-id').checked,authenticity_checked:$('#dd-auth').checked,relevance_checked:$('#dd-rel').checked});dlg.close();toast('Decision recorded.');await reload()}
   catch(x){toast(x.message||'Could not save the decision.')}}}
}
/* ---------- Syllabus page ---------- */
async function viewSyllabus(view){
 await loadCurrent().catch(()=>{});
 const back=S.me?.role==='Student'?['My journey','#/journey']:['Manager home','#/pipeline'];
 view.innerHTML=pageHead({crumbs:[{label:back[0],href:back[1]},{label:'INT 101 syllabus'}],title:'INT 101 Pre-Internship syllabus',lead:'Summary of the course syllabus. This portal does not hold INT 101 grades or results.'})+int101Section({tasks:[],case:{id:0},opportunities:[]},true);
 const tg=$('#tl-toggle');if(tg)tg.onclick=()=>{const open=tg.dataset.open!=='1';view.querySelectorAll('.tl-card').forEach(d=>d.open=open);tg.dataset.open=open?'1':'0';tg.textContent=open?'Collapse all':'Expand all'};
}
