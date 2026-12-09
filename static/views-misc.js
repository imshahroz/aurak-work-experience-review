'use strict';
/* Record page (full screen or inside the review pane) and prototype tools. */
async function mountRecord(el,cid,pid,code,ctx){
 const render=async(flash)=>{
  const d=await fetchRecord(cid,pid,code);
  const head=ctx.head?`<div class="rec-head"><div><div class="eyebrow">${esc(d.header['Student ID']||'')} · ${esc(d.stage.replace(/^\d+ · /,''))}</div><h2 style="font-size:1.25rem">${docTitle(d)}</h2><p class="muted small">${esc(d.detail)}</p></div><div class="actions">${badge(d.state,d.blocked)}${d.state==='Pending Verification'?pill('With '+d.responsible,'review','clock'):''}<a class="btn sm back-only" href="#/queue">${icon('arrow-left','sm')}Queue</a></div></div>`:'';
  const inner=document.createElement('div');   // fresh node each render so listeners never stack
  inner.innerHTML=head+recordBody(d,{...ctx,flash});
  el.replaceChildren(inner);
  const y=scrollY;
  bindRecord(inner,d,{...ctx,flash,reload:async o=>{await render();if(o&&o.keepScroll)scrollTo(0,y)}});
 };
 await render(ctx.flash);
}

const FROM={pipeline:['Manager home','#/pipeline'],operations:['ARISE Operations','#/operations'],queue:['Review queue','#/queue'],students:['Students','#/students'],records:['All records','#/records'],work:['My work','#/work'],journey:['My Internship Journey','#/journey'],forms:['My Applications & Documents','#/forms'],training:['Career Preparation','#/training'],dashboard:['My Dashboard','#/dashboard'],dates:['Important Dates','#/dates'],opportunities:['Find an Internship','#/opportunities']};
async function viewRecord(view,rest,params){
 const [cid,pid,code]=[+rest[0],+rest[1],decodeURIComponent(rest[2]||'')];
 const from=FROM[params.get('from')]||[isStudent()?'My journey':'Home','#/'+roleHome(S.me.role)];
 view.innerHTML=`<div id="rec-root">${loading('Loading record…')}</div>`;
 const holder=$('#rec-root');
 let d;
 try{d=await fetchRecord(cid,pid,code)}catch(ex){view.innerHTML=pageHead({crumbs:[{label:from[0],href:from[1],back:true}],title:'Record unavailable'})+`<div class="callout bad" role="alert">${esc(ex.message)}</div>`;return}
 S.asof=S.asof||new Date().toISOString().slice(0,10);
 let flash;
 const draw=async()=>{
  const dd=await fetchRecord(cid,pid,code);
  const nm=docName(dd),rf=docRef(dd);
  view.innerHTML=pageHead({crumbs:[{label:from[0],href:from[1],back:true},{label:nm}],title:nm,ref:rf,lead:dd.detail,actions:badge(dd.state,dd.blocked)+(dd.state==='Pending Verification'?pill('With '+dd.responsible,'review','clock'):'')})+'<div id="rec-body"></div>';
  const body=$('#rec-body');
  body.innerHTML=recordBody(dd,{mode:'page',flash});
  const ctx={mode:'page',flash,
   reload:async o=>{const y=scrollY;await draw();if(o&&o.keepScroll)scrollTo(0,y)},
   rolechanged:async()=>{await refreshChrome();await draw()},
   done:async(action,rec)=>{
    if(action==='submit'){flash='submitted';await draw();scrollTo(0,0);$('#page-title')?.focus();return}
    toast(action==='approve'?'Approved and signed: '+rec.title:'Returned for correction: '+rec.title);
    await loadQueue().catch(()=>{});updateNavCounts();goBack(from[1]);
   }};
  bindRecord(body,dd,ctx);
 };
 await draw();
}

/* ---------- Prototype tools ---------- */
const DUTIES={'Student':'Complete preparation, upload evidence, apply, record attendance and submit reports.','ARISE Staff':'Publish workshop schedules, deadlines and make-up instructions; monitor case progress.','ARISE Manager':'Verify evidence, return corrections, select applicants, clear placements and close files.','Academic supervisor':'Prepare the training plan, conduct the visit, review reports and record the grade.','Training Entity Supervisor':'Confirm weekly work and attendance; submit the host assessment and employer survey.','Academic advisor':'Review the student’s eligibility application.','School coordinator':'Confirm school approvals, training plan and logbook.','Authorized host representative':'Sign the tripartite agreement for the host.','Authorized AURAK representative':'Sign the tripartite agreement for AURAK.'};
function protoTools(){
 dialog('Prototype tools',`<p class="muted">This is a local demonstration with synthetic students. Choose a role on the first screen, or use “View as” in the top bar to switch. Decisions you make as one role appear for the others.</p>
 <details class="fold" open><summary>Two-minute walkthrough</summary><ol style="padding:0 var(--s5) var(--s4)"><li>Open <b>ARISE Operations</b> and select <b>Pending verifications</b>. Open DEMO003’s Work Experience 101 record.</li><li>As ARISE Manager, <b>Return</b> it with a correction note.</li><li>Switch <b>View as</b> to Student, choose DEMO003, and open the returned item. Read the feedback, correct the date, attach dummy evidence and resubmit.</li><li>Switch back to ARISE Manager, open the <b>Review queue</b>, verify the evidence and approve.</li><li>Use DEMO001 for active placements and weekly reports; DEMO004 shows an eligibility block.</li></ol></details>
 <details class="fold"><summary>What each role does</summary><dl class="answers" style="padding:var(--s4)">${ROLES.map(r=>`<div><dt>${esc(r)}</dt><dd>${esc(DUTIES[r])}</dd></div>`).join('')}</dl></details>
 <details class="fold"><summary>Simulated or not yet connected</summary><p style="padding:0 var(--s4) var(--s4)">People, signatures, email and example schedules are simulated. EUMS registration and grade posting are not connected. Schools must supply approved course rules, workshop material and assessment standards. Use dummy uploads only.</p></details>
 <div class="callout bad"><strong>Reset demo data</strong>Restores the four sample students and discards every demo edit, upload and decision.<div style="margin-top:8px"><button class="btn danger sm" id="reset-demo" type="button">Reset demo data…</button></div></div>`,
 `<button class="btn" type="button" onclick="closeDialog()">Close</button>`);
 $('#reset-demo').onclick=async()=>{
  if(!confirm('Restore the four sample cases and discard all demo edits, uploads and decisions?'))return;
  try{await api('/explore/reset',{confirm:'RESET'});S.cid=null;resetOps();closeDialog();await setRole('ARISE Manager');await refreshChrome();location.hash='#/operations';toast('Demo restored to the four starting cases.')}catch(ex){toast(ex.message,true)}
 };
}
