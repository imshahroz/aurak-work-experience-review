/* Manager home: the six-stage sequence. Every count links to the filtered list that has the same number of records. */
const STAGES6=[
 ['setup','Program Configuration','Choose the course, term, rules and roles.'],
 ['prepare','Prepare students','Eligibility, the eligibility application and the preparation roadmap.'],
 ['employers','Manage employers and opportunities','Approve hosts and publish roles.'],
 ['place','Place students','Applications, selection, agreements and clearance.'],
 ['monitor','Monitor internships','Weekly progress, attendance and concerns.'],
 ['close','Complete and close','Final evaluations, surveys and completion.']];
const mstat=rows=>({n:rows.length,act:rows.filter(r=>r.cls==='action').length,fol:rows.filter(r=>FOLLOW.includes(r.cls)).length});
function stageCounts(label,href,n,act){return n?`<a class="stg-ct ${act?'act':''}" href="${href}"><b>${n}</b> ${label}</a>`:`<span class="stg-ct zero"><b>0</b> ${label}</span>`}
async function viewManagerHome(view,params){
 view.innerHTML=pageHead({title:'Manager home',lead:'Six stages from configuration to close. Each shows what needs you and the one next step.',actions:`<a class="btn primary" id="home-setup" href="#/setup">${icon('settings','sm')}Open Program Configuration</a>`})+loading('Loading your stages…');
 await loadCurrent().catch(()=>{});await loadCohort();await loadQueue().catch(()=>{});
 const [emps,st]=await Promise.all([api('/campus/employers').catch(()=>[]),api('/campus/setup/state').catch(()=>null)]);
 S.employers=emps;const infos=emps.map(empInfo);
 let miss=0;
 if(st){const d=st.draft?.data||{program:st.seed.program,eligibility:st.seed.eligibility,opportunity:st.seed.opportunity};const r=await api('/campus/setup/review',{data:d}).catch(()=>null);miss=r?r.missing.length:0}
 const pre=buildRows('pre'),dur=buildRows('during');
 const S2=mstat(pre),S4=mstat(dur.filter(r=>r.cat<=1)),S5=mstat(dur.filter(r=>r.cat===2)),S6=mstat(dur.filter(r=>r.cat===3));
 const eAct=infos.filter(i=>i.cls==='action').length,eFol=infos.filter(i=>['returned','overdue','incomplete'].includes(i.cls)).length;
 const dr=st?.draft,c=st?.counts||{};
 const lk=(tab,f,cat)=>hq({tab,f,go:'all',...(cat?{cat}:{})});
 const status=(n,a,f)=>!n?pill('Nothing yet','','clock'):a?pill('Needs action','bad','alert'):f?pill('Follow up','review','clock'):pill('On track','ok','check');
 const cards=[];
 // 1 setup
 const sDraft=dr&&dr.status==='Draft';
 cards.push({k:'setup',pill:sDraft?pill('Draft in progress','review','clock'):dr?pill('Active','ok','check'):c.rules?pill('Ready from imported data','ok','check'):pill('Not started','bad','alert'),
  body:sDraft?`<span class="stg-ct ${miss?'act':''}"><b>${miss}</b> required items missing</span><span class="stg-ct zero">Saved ${fmtStamp(dr.updated_at)}</span>`:`<span class="stg-ct zero"><b>${c.rules||0}</b> approved rule${c.rules===1?'':'s'}</span><span class="stg-ct zero"><b>${c.approved_opportunities||0}</b> approved role${c.approved_opportunities===1?'':'s'}</span>`,
  btn:`<a class="btn primary" href="#/setup">${sDraft?'Continue configuration':dr?'Manage configuration':c.rules?'Review configuration':'Start configuration'}</a>`});
 cards.push({k:'prepare',pill:status(S2.n,S2.act,S2.fol),body:stageCounts('need your action',lk('pre','action'),S2.act,true)+stageCounts('need follow-up',lk('pre','followup'),S2.fol),
  btn:`<a class="btn ${S2.act?'primary':''}" href="${S2.act?lk('pre','action'):S2.fol?lk('pre','followup'):hq({tab:'pre'})}">${S2.act?'Review '+plural(S2.act,'submission'):S2.fol?'Follow up '+S2.fol:'Open Pre-Internship'}</a>`});
 cards.push({k:'employers',pill:status(infos.length,eAct,eFol),body:stageCounts('awaiting your decision',lk('employers','action'),eAct,true)+stageCounts('need follow-up',lk('employers','followup'),eFol)+`<span class="stg-ct zero"><b>${emps.reduce((a,e)=>a+openOpp(e),0)}</b> approved role${emps.reduce((a,e)=>a+openOpp(e),0)===1?'':'s'}</span>`,
  btn:`<a class="btn ${eAct?'primary':''}" href="${eAct?lk('employers','action'):eFol?lk('employers','followup'):hq({tab:'employers'})}">${eAct?'Decide on '+plural(eAct,'employer'):eFol?'Follow up '+eFol:'Open Employers'}</a>`});
 const dst=(S,cat,label)=>({pill:status(S.n,S.act,S.fol),body:stageCounts('need your action',lk('during','action',cat),S.act,true)+stageCounts('need follow-up',lk('during','followup',cat),S.fol),
  btn:`<a class="btn ${S.act?'primary':''}" href="${S.act?lk('during','action',cat):S.fol?lk('during','followup',cat):hq({tab:'during',...(cat?{cat}:{})})}">${S.act?'Review '+S.act:S.fol?'Follow up '+S.fol:label}</a>`});
 cards.push({k:'place',...dst(S4,'0,1','Open placements')});cards.push({k:'monitor',...dst(S5,'2','Open monitoring')});cards.push({k:'close',...dst(S6,'3','Open completion')});
 const totalAct=S2.act+eAct+S4.act+S5.act+S6.act;
 const acts=[...pre,...dur].filter(r=>r.cls==='action'),fols=S2.fol+eFol+S4.fol+S5.fol+S6.fol;
 const empAct=infos.filter(i=>i.cls==='action');
 view.innerHTML=pageHead({title:'Manager home',lead:'Six stages from configuration to close. Each shows what needs you and the one next step.',actions:`<a class="btn primary" id="home-setup" href="#/setup">${icon('settings','sm')}Open Program Configuration</a>`})+
 `<ol class="stages" aria-label="The six stages of the internship program">${STAGES6.map(([k,t,h],i)=>{const cd=cards.find(x=>x.k===k);return `<li class="stg-card" id="stage-${k}"><div class="stg-h"><span class="stg-n" aria-hidden="true">${i+1}</span><div><h2>${t}</h2><p class="small muted">${h}</p></div></div><div class="stg-s">${cd.pill}</div><div class="stg-b">${cd.body}</div><div class="stg-a">${cd.btn}</div></li>`}).join('')}</ol>
 <nav class="home-links" aria-label="Open a workspace"><span class="small muted">Go straight to</span><a class="btn sm quiet" href="${hq({tab:'pre'})}">Pre-Internship</a><a class="btn sm quiet" href="${hq({tab:'during'})}">During the placement</a><a class="btn sm quiet" href="${hq({tab:'employers'})}">Employers</a><a class="btn sm quiet" href="#/operations">Operations dashboard</a><a class="btn sm quiet" href="#/queue">Review queue</a><a class="btn sm quiet" href="#/syllabus">INT 101 syllabus</a></nav>`+
 msec('action',1,'Needs your action','The first few decisions waiting for you. Select a stage above to see them all.',totalAct,totalAct?`${acts.length?actionRows(acts.slice(0,5),false):''}${acts.length<5?`<ul class="reqs">${empAct.slice(0,5-acts.length).map(i=>`<li class="req arow"><div class="ar-who"><a href="#/employers/${esc(i.e.employer_id)}"><b>${esc(i.e.legal_name)}</b></a><small>Employer</small></div><div class="ar-main"><div class="title">Employer approval ${EMP_STATUS(i.e)}</div><div class="meta"><span>${icon('alert','sm')}${esc(i.why)}</span></div></div><div class="actions"><a class="btn sm primary" href="#/employers/${esc(i.e.employer_id)}">Review and decide</a></div></li>`).join('')}</ul>`:''}${totalAct>5?`<p class="small"><a href="${lk('pre','action')}">Open the full list in each stage above</a></p>`:''}`:emptyState('Nothing needs your decision right now','New submissions and ready decisions appear here.'))+
 msec('followup',2,'Needs follow-up','Returned, overdue or waiting items.',fols,fols?`<p>${[S2.fol&&`<a href="${lk('pre','followup')}">${S2.fol} in Prepare students</a>`,eFol&&`<a href="${lk('employers','followup')}">${eFol} in Employers</a>`,S4.fol&&`<a href="${lk('during','followup','0,1')}">${S4.fol} in Place students</a>`,S5.fol&&`<a href="${lk('during','followup','2')}">${S5.fol} in Monitor internships</a>`,S6.fol&&`<a href="${lk('during','followup','3')}">${S6.fol} in Complete and close</a>`].filter(Boolean).join(' · ')}</p>`:emptyState('Nothing to follow up'))+
 msec('all',3,'All records','Search every student record, or open a workspace.',null,`<form class="rec-tools" id="home-search" role="search"><label class="sr-only" for="hq">Search all student records</label><input id="hq" class="input" type="search" placeholder="Search by student, record or status"><select id="hqt" class="input" aria-label="Search in"><option value="pre">In Pre-Internship</option><option value="during">In placements</option><option value="employers">In Employers</option></select><button class="btn">Search</button></form>`);
 $('#home-search').onsubmit=ev=>{ev.preventDefault();location.hash=hq({tab:$('#hqt').value,q:$('#hq').value.trim(),f:'all',go:'all'})};
 bindJourney(view,S.cohort[0],async()=>{await viewManagerHome(view,params)});
}
