'use strict';
/* Two phases for Student and ARISE Manager: Pre-Internship, then During Internship.
   This layer only regroups records the portal already holds (same forms, same workflows, same API). */
const PHASES=[['pre','Pre-Internship'],['during','During the placement']];
const inPhase=(t,ph)=>ph==='pre'?bucket(t)<=1:bucket(t)>=2;
const phaseTasks=(h,ph)=>h.tasks.filter(t=>inPhase(t,ph));
const phaseDefault=h=>{const j=journeyOf(h);return j.current>=2||j.finished?'during':'pre'};
const phaseName=t=>inPhase(t,'pre')?'Pre-Internship':'During the placement';
const approvedOf=ts=>ts.filter(t=>t.state==='Approved').length;
const openTasks=ts=>ts.filter(t=>t.state!=='Approved');

function phaseTabs(active,base,labels={}){
 return `<nav class="phase-tabs" aria-label="Internship phase">${PHASES.map(([k,l],i)=>`<a href="#/${base}?tab=${k}" ${k===active?'aria-current="page"':''}><span class="pt-n">${i+1}</span><span class="pt-t"><strong>${l}</strong><small>${esc(labels[k]||'')}</small></span></a>`).join(`<span class="pt-arrow" aria-hidden="true">${icon('arrow-right')}</span>`)}</nav>`;
}
const tile=(label,value,sub='',extra='',cls='')=>`<div class="sumtile ${cls}"><span class="st-l">${esc(label)}</span><strong class="st-v">${value}</strong>${sub?`<span class="st-s">${sub}</span>`:''}${extra}</div>`;
const bar=(done,total,label)=>`<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}" aria-label="${esc(label)}"><i style="width:${total?100*done/total:0}%"></i></div>`;
const secStatus=ts=>!ts.length?pill('Not started yet'):approvedOf(ts)===ts.length?pill('Complete','ok','check'):pill(approvedOf(ts)+' of '+ts.length+' approved','review');

/* ---------- Student: status strip ----------
   Four things, in the order a student asks them: where am I, what is done,
   what needs me, what is with someone else. The single next action follows below. */
function studentSummary(h,tab){
 const j=journeyOf(h),ts=phaseTasks(h,tab),done=approvedOf(ts);
 const mine=h.tasks.filter(t=>!t.blocked&&t.state!=='Approved'&&t.responsible==='Student');
 const ret=mine.filter(t=>t.state==='Returned for Correction');
 const waiting=h.tasks.filter(t=>t.state==='Pending Verification');
 const stage=j.finished?'Completed':j.notEligible?'Eligibility criteria not met':STAGES[j.current].name;
 const attnSub=ret.length?plural(ret.length,'record')+' returned for correction':mine.length?'ready for you to start or finish':'nothing is waiting on you';
 const attnBtn=mine.length?`<a class="btn sm ${ret.length?'primary':''}" href="#next-action">See what to do ${icon('arrow-right','sm')}</a>`:'';
 return `<div class="sumtiles four" aria-label="Where you are">
  ${tile('Where you are',esc(stage),'Stage '+(j.finished?5:j.current+1)+' of 5 · '+(j.current>=2||j.finished?'During the placement':'Pre-Internship'))}
  ${ts.length?tile('Completed',done+' of '+ts.length,'approved in '+(tab==='pre'?'Pre-Internship':'During the placement'),bar(done,ts.length,'Records approved in this phase')):tile('Completed','Not started','records appear once a placement is confirmed')}
  ${tile('Needs your attention',String(mine.length),attnSub,attnBtn,mine.length?(ret.length?'attn-bad':'attn-warn'):'attn-ok')}
  ${tile('Waiting on others',String(waiting.length),waiting.length?'with a reviewer, nothing for you to do':'no record is in review')}</div>`;
}

/* The one best next action, always visible, directly under the status strip. */
function nextActionBlock(h){
 const ns=nextStep(h,S.readiness);
 const ret=h.tasks.filter(t=>!t.blocked&&t.state==='Returned for Correction'&&t.responsible==='Student');
 const extra=ret.length>1?`<section class="ret-list" aria-label="Other records returned for correction"><h3>${icon('alert','sm')}Also returned for correction</h3><ul>${ret.slice(1).map(t=>`<li><div><b>${docTitle(t)}</b>${t.feedback?`<p class="small">${esc(t.feedback.by)}: ${esc(t.feedback.notes)}</p>`:''}</div><a class="btn sm" href="${recordHref(h.case.id,t.pid,t.code,'journey')}">Correct and resubmit</a></li>`).join('')}</ul></section>`:'';
 return `<div class="stack next-wrap" id="next-action" tabindex="-1">${nextCardHtml(h,ns)}${extra}</div>`;
}

/* ---------- Student: Pre-Internship ---------- */
function portalLink(h,l){
 if(l.kind==='task'){const t=h.tasks.find(x=>x.code===l.code);if(!t)return '';return `<a class="plink" href="${recordHref(h.case.id,t.pid,t.code,'journey')}">${icon('file','sm')}<span>${esc(l.label)}</span>${badge(t.state,t.blocked)}</a>`}
 if(l.kind==='module'){const m=S.readiness?.modules?.find(x=>x.number===l.n);return `<a class="plink" href="#/training/${l.n}">${icon('book','sm')}<span>${esc(l.label)}</span>${m?(m.passed?pill('Quiz passed','ok','check'):m.locked?pill('Locked','lock','lock'):pill('Open')):''}</a>`}
 if(l.kind==='opps'){const n=(h.opportunities||[]).length;return `<a class="plink" href="#/journey?tab=during&go=placement">${icon('briefcase','sm')}<span>${esc(l.label)}</span>${pill(plural(n,'opportunity','opportunities'))}</a>`}
 return '';
}
function int101Block(h,b,plain){
 return `<li class="tl-item"><details class="tl-card" id="int-${b.id}"><summary><span class="tl-weeks">${esc(b.weeks)}</span><span class="tl-title"><strong>${esc(b.title)}</strong><small>${esc(b.assessed)}</small></span><span class="tl-chev" aria-hidden="true">${icon('chevron-right','sm')}</span></summary>
 <div class="tl-body"><div class="tl-col"><h4>What this is about</h4><p>${esc(b.about)}</p><p class="small muted">Syllabus topic: ${esc(b.topic)}.</p><h4>What you need to do</h4><ul class="tl-todo">${b.todo.map(x=>`<li>${icon('check-circle','sm')}<span>${esc(x)}</span></li>`).join('')}</ul></div>
 <div class="tl-col"><h4>How it is taught and assessed</h4><p class="small">${esc(b.methods)}.</p><p class="small muted">Learning outcome${b.clo.length>1?'s':''} ${b.clo.join(', ')} · ${esc(b.assessed)}</p>
 ${b.links.length&&!plain?`<h4>Related in this portal</h4><p class="small muted" style="margin:0 0 6px">Helpful for this topic. These are separate from INT 101 itself.</p><div class="plinks">${b.links.map(l=>portalLink(h,l)).join('')}</div>`:''}</div></div></details></li>`;
}
function int101Section(h,plain){
 const C=INT101;
 return `<section class="phase-sec ref-sec" id="sec-int101"><div class="phase-sec-head"><div><span class="kicker">Course reference · not a portal requirement</span><h2>${C.code} ${C.name}: 14 weeks</h2><p class="muted">${esc(C.summary)} Your steps above are separate from this course.</p></div><button type="button" class="btn sm" id="tl-toggle" data-open="0">Expand all</button></div>
 <ol class="timeline-int">${C.blocks.map(b=>int101Block(h,b,plain)).join('')}</ol>
 <div class="info-grid">
  <div class="card flat"><h3>How INT 101 is assessed</h3><table class="mini"><tbody>${C.assessment.map(a=>`<tr><th scope="row">${esc(a[0])}<small>${esc(a[1])}</small></th><td>${a[2]}%</td></tr>`).join('')}<tr class="total"><th scope="row">Total</th><td>100%</td></tr></tbody></table>
   <p class="small muted" style="margin-top:8px">The syllabus sets a Pass at ${C.passMark}% or above. <b>No INT 101 result is recorded in this portal</b>, so no grade or Pass status is shown here.</p></div>
  <div class="card flat"><h3>Course rules in the syllabus</h3><dl class="rules">${C.rules.map(r=>`<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl></div>
  <div class="card flat"><h3>Good to know</h3><ul class="plain"><li>Class dates, times and instructor details are not part of the syllabus. Your instructor or ARISE will confirm them.</li><li>The syllabus lists a prerequisite of earned plus registered credit hours above 90. This portal does not apply that rule. Your internship eligibility is shown separately below and on your journey, so please confirm with ARISE which rules apply to your programme.</li><li>INT 101 is separate from the actual internship and from the ARISE workshops and training modules.</li></ul></div>
 </div></section>`;
}
/* The 16-week preparation period, in the four blocks the manual sets out.
   The student's own records are grouped the way the manual groups them, so the portal and the
   manual read the same way. Codes are unchanged: this only decides which block a record sits in. */
const PREP_BLOCKS=[
 {id:'weeks1',n:'Weeks 1 to 4', title:'Apply and begin preparation', ic:'file',
  hint:'Submit your eligibility application, attend Work Experience 101 and prepare your CV.',
  codes:['FORM1','WE101','CV']},
 {id:'weeks5',n:'Weeks 5 to 8', title:'Build workplace readiness', ic:'book',
  hint:'Attend Work Experience Orientation and complete the five skilling modules.',
  codes:['ORIENTATION','SKILL1','SKILL2','SKILL3','SKILL4','SKILL5'],modules:true},
 {id:'weeks9',n:'Weeks 9 to 12',title:'Confirm the placement and assess readiness',ic:'check-circle',
  hint:'Complete your academic briefing and pass the Work Readiness Assessment while ARISE confirms a Training Entity.',
  codes:['BRIEFING','WRA']},
 {id:'weeks13',n:'Weeks 13 to 16',title:'Complete clearance',ic:'award',
  hint:'Finalise the Site Confirmation Form, sign the Tripartite Contract and get final placement clearance.',
  codes:[],note:'Clearance happens once a Training Entity has accepted you. The Site Confirmation Form, the Tripartite Contract and your final clearance are handled with your placement.',
  link:['Open the placement part','#/journey?tab=during']}
];
function portalRequirements(h,j){
 const byCode=c=>h.tasks.filter(t=>c.includes(t.code));
 const mods=S.readiness?S.readiness.modules:[];
 const modsDone=mods.filter(m=>m.passed).length;
 /* The manual's blocks run in order, so only the earliest unfinished block is open. */
 let opened=false;
 const cards=PREP_BLOCKS.map((b,i)=>{
  const ts=byCode(b.codes),rows=ts.filter(t=>!/^SKILL[1-5]$/.test(t.code));
  if(b.note){
   const clr=j.cleared;
   return dsec(b.id,b.n,b.title,b.hint,clr?pill('Cleared','ok','check'):pill('Opens after a Training Entity accepts you'),
    `<p class="small">${esc(b.note)}</p><p><a class="btn sm" href="${b.link[1]}">${esc(b.link[0])} ${icon('arrow-right','sm')}</a></p>`,b.ic,clr?'done':'later');
  }
  let st=secState(ts);
  if(st==='now'){if(opened)st='later';else opened=true}
  const body=(rows.length?reqList(h,rows,'Student'):'')+(b.modules&&S.readiness?modulesBlock(h,'Student',true):'');
  const status=b.modules&&mods.length&&secState(ts)!=='done'
   ? pill(modsDone+' of '+mods.length+' quizzes passed',modsDone===mods.length?'ok':'review')
   : secStatus(ts);
  return dsec(b.id,b.n,b.title,b.hint,status,body||emptyState('Nothing to show here yet'),b.ic,st);
 }).join('');
 return `<div id="sec-portal">
 ${j.notEligible?`<div class="callout bad" style="margin-bottom:16px"><strong>${icon('alert')} Academic requirements not met</strong>${esc((h.eligibility.reasons||[]).join('; '))}</div>`:''}
 ${cards}</div>`;
}
/* The manual's description of the 16 weeks, kept out of the way until someone wants it. */
function prepAbout(){
 return `<details class="about-prep" id="sec-about-prep"><summary>${icon('info','sm')}How the 16 weeks work</summary>
 <div class="about-body"><p class="small">Preparation runs for 16 weeks before you enrol in the work experience training course. It does not carry credit and is not an extra course. By the end of it you should be able to prepare a professional application, explain the duties and learning outcomes of your placement, follow workplace conduct and safety expectations, and use AURAK's reporting channels. You must pass the Work Readiness Assessment, and AURAK must clear your placement, before you can enrol.</p>
 <p class="small muted">ARISE runs the workshops and tracks completion. Your School provides programme preparation, and your Academic Supervisor gives the individual briefing. If the standard schedule would delay your graduation, your School Dean can approve an adjusted one.</p></div></details>`;
}
function studentPre(h){const j=journeyOf(h);return prepAbout()+portalRequirements(h,j)}

/* The manual has one Weekly Report template used eight times, so the portal shows one entry
   with the week you are on, not eight separate forms competing for attention. */
function weekGroup(h,weeks,role){
 if(!weeks.length)return '';
 const done=approvedOf(weeks);
 const next=weeks.find(t=>!t.blocked&&t.state!=='Approved');
 const open=next?`<a class="btn sm ${next.state==='Returned for Correction'?'primary':''}" href="${recordHref(h.case.id,next.pid,next.code,'journey')}">${next.state==='Draft'?'Continue':next.state==='Returned for Correction'?'Correct and resubmit':'Open'} week ${/\d+/.exec(next.code)[0]} ${icon('arrow-right','sm')}</a>`:'';
 return `<ul class="reqs"><li class="req"><div><div class="title">Weekly Report<span class="form-ref">Template 3</span> ${pill(done+' of '+weeks.length+' approved',done===weeks.length?'ok':'review',done===weeks.length?'check':'clock')}</div>
  <div class="meta"><span>${icon('calendar','sm')}One report a week for the eight weeks of your placement</span></div>
  <details class="week-fold"><summary>Show all ${weeks.length} weeks</summary><ul class="reqs">${weeks.map(t=>requirementRow(h,t,role)).join('')}</ul></details></div>
  <div class="actions">${open}</div></li></ul>`;
}

/* ---------- Student: During Internship ---------- */
/* A step card. Only the live step is open: finished and not-yet-open steps collapse to one line
   that the student can still expand, so the page shows what is happening now and nothing else. */
function secState(ts,fallback,who){
 if(!ts||!ts.length)return fallback||'later';
 if(ts.every(t=>t.state==='Approved'))return 'done';
 const live=ts.filter(t=>!t.blocked&&t.state!=='Approved');
 if(!live.length)return 'later';
 const role=who||(S.me&&S.me.role);
 /* Open only when the person looking at it can act. Work sitting with someone else is collapsed. */
 return live.some(t=>t.responsible===role)?'now':'waiting';
}
function dsec(id,n,title,hint,status,body,ic,state){
 const head=`<span class="dsec-n">${n}</span><div class="dsec-t"><h2>${ic?`<span class="dsec-ic" aria-hidden="true">${icon(ic,'sm')}</span>`:''}${title}</h2><p class="small muted">${hint}</p></div><div class="dsec-st">${status}</div>`;
 if(state&&state!=='now')
  return `<details class="dsec quiet ${state}" id="sec-${id}"><summary class="dsec-head"><span class="dsec-n">${n}</span><div class="dsec-t"><h2>${ic?`<span class="dsec-ic" aria-hidden="true">${icon(ic,'sm')}</span>`:''}${title}</h2></div><div class="dsec-st">${status}</div>${icon('chevron-right','sm')}</summary><div class="dsec-body"><p class="small muted" style="margin-bottom:10px">${hint}</p>${body}</div></details>`;
 return `<section class="dsec live" id="sec-${id}"><div class="dsec-head">${head}</div><div class="dsec-body">${body}</div></section>`;
}
/* ---------- Student surveys (Form 4 is the student survey in the Work Experience Manual) ---------- */
function surveyState(t,asof){
 if(t.state==='Approved')return {label:'Submitted',cls:'ok',ic:'check',note:'Received. Thank you.'};
 if(t.state==='Pending Verification')return {label:'Submitted',cls:'ok',ic:'check',note:'Submitted and waiting to be received. It can no longer be edited.'};
 if(t.blocked)return {label:'Not available yet',cls:'',ic:'lock',note:typeof t.blocked==='string'?t.blocked:'Opens when earlier steps are approved.'};
 const d=dueInfo(t,asof);
 if(t.state==='Returned for Correction')return {label:'Returned',cls:'bad',ic:'alert',note:'Please review the comment, update your answers and submit again.'};
 if(t.state==='Draft')return {label:d?.overdue?'Started · overdue':'Started',cls:d?.overdue?'bad':'review',ic:'clock',note:'Your draft is saved. Continue whenever you are ready, then submit.'};
 if(d?.overdue)return {label:'Due',cls:'bad',ic:'alert',note:d.text};
 if(d?.soon)return {label:'Due soon',cls:'warn',ic:'clock',note:d.text};
 return {label:'Available',cls:'review',ic:'clock',note:'You can start now and save a draft at any time.'};
}
const surveyDue=(t,asof)=>{const s=surveyState(t,asof);return ['Due','Due soon','Started · overdue','Returned'].includes(s.label)};
function surveysBody(h,svs){
 if(!svs.length)return emptyState('No surveys are open yet','Surveys appear here when they apply to your internship.');
 return `<ul class="reqs">${svs.map(t=>{const s=surveyState(t,h.as_of),done=t.state==='Approved'||t.state==='Pending Verification',href=recordHref(h.case.id,t.pid,t.code,'journey');
  const label=done?'View your submission':t.state==='Draft'?'Continue draft':t.state==='Returned for Correction'?'Update and resubmit':'Start survey';
  return `<li class="req"><div><div class="title">${docTitle(t)} ${pill(s.label,s.cls,s.ic)} ${t.due&&!done?`<span class="pill">${icon('calendar','sm')}Due ${fmtDate(t.due)}</span>`:''}</div><div class="meta"><span>${esc(s.note)}</span></div><div class="small muted" style="margin-top:4px">From the AURAK Work Experience Training Manual (Form 4). Your answers are restricted to the university and are not shared with your host.</div></div><div class="actions"><a class="btn sm ${done||t.blocked?'':'primary'}" href="${href}" ${t.blocked?'aria-disabled="true"':''}>${label}</a></div></li>`}).join('')}</ul>`;
}

function studentDuring(h){
 const j=journeyOf(h),R='Student';
 const by=p=>h.tasks.filter(t=>t.stage.startsWith(p));
 const agree=by('02'),prog=by('03'),evals=[...by('04'),...by('05')].filter(t=>t.code!=='F4'),svs=h.tasks.filter(t=>t.code==='F4');
 const dur=phaseTasks(h,'during');
 const placed=h.placements.length>0,cleared=j.cleared;
 const placeStatus=cleared?pill('Cleared to start','ok','check'):placed?pill('Awaiting clearance','review','clock'):(h.applications||[]).length?pill('Application submitted','review','clock'):pill('Not started yet');
 const weeks=prog.filter(t=>/^WEEK\d+$/.test(t.code)),hoursRule=h.eligibility&&h.eligibility.required_hours?`<p class="callout" style="margin-bottom:10px">${icon('clock')}<span>Your course requires <b>${h.eligibility.required_hours} hours</b> over <b>${h.eligibility.required_weeks} weeks</b>. You record them in the logbook, the weekly reports and the attendance sheet below.</span></p>`:'';
 const fbTasks=dur.filter(t=>t.feedback),ids=new Set(dur.map(t=>t.title));
 const events=(h.notifications||[]).filter(n=>ids.has(n.title)&&(n.action==='return'||n.action==='approve')).slice(0,5);
 const fb=fbTasks.length||events.length?`${fbTasks.map(t=>`<div class="fb-card"><b>${esc(docName(t))} · returned by ${esc(t.feedback.by)}</b><p>${esc(t.feedback.notes)}</p><a class="btn sm primary" href="${recordHref(h.case.id,t.pid,t.code,'journey')}">Correct and resubmit</a></div>`).join('')}${events.length?`<ul class="timeline">${events.map(n=>`<li class="${n.action==='return'?'bad':'ok'}"><b>${esc(relabelText(n.title))}</b><div class="when">${n.action==='return'?'Returned':'Approved'} · ${fmtDate(n.ts)}</div>${n.notes?`<div class="note small">${esc(n.notes)}</div>`:''}</li>`).join('')}</ul>`:''}`:emptyState('No supervisor feedback yet','Comments from your supervisors appear here when they review your forms, weekly reports and progress visit.');
 const guard=!placed&&!(h.applications||[]).length&&j.current<2?`<div class="callout" style="margin-bottom:12px">${icon('lock')}<span>This phase opens as you finish preparation. You can look ahead here, but nothing needs doing yet.</span></div>`:'';
 return guard+
  dsec('placement',1,'Placement','Apply for an approved opportunity. After selection, ARISE verifies final clearance.',placeStatus,placementCard(h,j,R).replace('<h3>Internship opportunities and applications</h3>',''),'briefcase',cleared?'done':placed||(h.applications||[]).length?'now':'later')+
  dsec('agreements',2,'Agreements and site forms','The tripartite agreement and the site, training plan and safety form, signed by everyone involved.',secStatus(agree),agree.length?reqList(h,agree,R):emptyState('These appear once a placement is confirmed'),'file',secState(agree))+
  dsec('progress',3,'Hours and weekly progress','Keep your logbook, submit a report each week and have your attendance confirmed.',secStatus(prog),hoursRule+(prog.length?reqList(h,prog.filter(t=>!/^WEEK\d+$/.test(t.code)),R)+weekGroup(h,weeks,R):emptyState('Progress records open after clearance')),'clock',secState(prog))+
  dsec('feedback',4,'Supervisor feedback','Comments and decisions from your supervisors, next to the record they belong to.',fbTasks.length?pill(plural(fbTasks.length,'item')+' to fix','bad','alert'):pill(events.length?'Up to date':'Nothing yet'),fb,'user',fbTasks.length?'now':events.length?'done':'later')+
  dsec('surveys',5,'Surveys','Short surveys that help AURAK improve the programme. Save a draft, come back to it, then submit once.',svs.length?(()=>{const st=svs.map(t=>surveyState(t,h.as_of)),done=st.filter(x=>x.label==='Submitted').length;return done===svs.length?pill(done+' of '+svs.length+' submitted','ok','check'):pill(done+' of '+svs.length+' submitted','review','clock')})():pill('Not available yet'),surveysBody(h,svs),'list',svs.length?secState(svs,svs.every(t=>surveyState(t,h.as_of).label==='Submitted')?'done':'now'):'later')+
  dsec('completion',6,'Evaluations and completion','Evaluation forms, your final report, the academic assessment and the closing of your file.',secStatus(evals),evals.length?reqList(h,evals,R):emptyState('These appear once a placement is confirmed'),'award',secState(evals));
}

/* ---------- Student page ---------- */
async function viewStudentJourney(view,params=new URLSearchParams()){
 await loadCurrent();
 const h=S.home;if(!h){view.innerHTML=pageHead({title:'My work experience training'})+emptyState('No student record is linked to this account','Contact ARISE.');return}
 S.asof=h.as_of;
 const tab=['pre','during'].includes(params.get('tab'))?params.get('tab'):phaseDefault(h);
 const pre=phaseTasks(h,'pre'),dur=phaseTasks(h,'during');
 const labels={pre:approvedOf(pre)+' of '+pre.length+' approved',during:dur.length?approvedOf(dur)+' of '+dur.length+' approved':'Opens once you are cleared to start'};
 const pick=S.me.demo&&S.me.cases.length>1?`<label class="small muted" for="case-pick" style="display:grid;gap:3px;font-weight:600">Demo student<select id="case-pick" class="input" style="min-height:36px;width:auto">${S.me.cases.map(k=>`<option value="${k.id}" ${k.id===S.cid?'selected':''}>${esc(caseLabel(k))}</option>`).join('')}</select></label>`:'';
 const draw=()=>{
  view.innerHTML=pageHead({title:'My work experience training',lead:h.case.program+' · '+h.case.course+' · '+h.case.term,actions:pick})+studentSummary(h,tab)+nextActionBlock(h)+
   `<h2 class="phase-h">Your training, in two parts</h2><p class="phase-lead small muted">Everything you do sits in one of these. Select a part to see its steps in order.</p>`+phaseTabs(tab,'journey',labels)+
   `<div class="cols phase-cols"><div>${tab==='pre'?studentPre(h):studentDuring(h)}</div><aside class="stack">${asideHtml(h,'Student')}</aside></div>`;
  const sel=$('#case-pick');if(sel)sel.onchange=async()=>{S.cid=+sel.value;await viewStudentJourney(view,params)};
  const tg=$('#tl-toggle');if(tg)tg.onclick=()=>{const open=tg.dataset.open!=='1';view.querySelectorAll('.tl-card').forEach(d=>d.open=open);tg.dataset.open=open?'1':'0';tg.textContent=open?'Collapse all':'Expand all'};
 };
 draw();
 bindJourney(view,h,async reload=>{if(reload){await viewStudentJourney(view,params)}else draw()});
}

