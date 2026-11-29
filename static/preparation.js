const PREP_PHASES=[
  {title:'Apply & get ready',weeks:'Weeks 1–4',codes:['FORM1','WE101','CV'],summary:'Start your application and attend the first workshop.'},
  {title:'Build workplace skills',weeks:'Weeks 5–8',codes:['ORIENTATION','SKILL1','SKILL2','SKILL3','SKILL4','SKILL5'],summary:'Attend orientation and finish the five approved skilling modules.'},
  {title:'Confirm readiness',weeks:'Weeks 9–12',codes:['BRIEFING','WRA'],summary:'Meet your Academic Supervisor and pass the readiness assessment.'},
  {title:'Placement clearance',weeks:'Weeks 13–16',codes:[],summary:'ARISE and the School complete host, safety, plan and agreement checks.'}
];
const evidenceItem=code=>code!=='FORM1';
function prepNext(a){
  if(a.status==='Complete')return a.activity_code==='WRA'&&a.result==='Fail'?'Contact ARISE for the approved reassessment.':'Verified and recorded.';
  if(a.status==='Submitted for review')return 'Evidence received. The ARISE Manager will validate it.';
  if(a.activity_code==='FORM1')return 'Complete the Form 1 application above.';
  if(a.activity_code==='WE101'||a.activity_code==='ORIENTATION')return 'Attend the scheduled workshop or approved make-up. ARISE verifies attendance.';
  if(a.activity_code==='BRIEFING')return 'Attend the individual academic briefing. Your Academic Supervisor confirms it.';
  if(a.activity_code==='WRA')return 'Take the published assessment. The authorized reviewer records Pass or Fail.';
  if(a.activity_code==='CV')return 'Prepare your CV / portfolio, then enter its document or submission reference.';
  return 'Complete this approved AURAK module using the learning activities below or the published delivery route, then submit its completion reference.';
}
function roadmap(s,id){
  const done=s.preparation.filter(a=>a.status==='Complete'&&(a.activity_code!=='WRA'||a.result==='Pass')).length;
  const pct=s.preparation.length?Math.round(done/s.preparation.length*100):0;
  const last=s.validation_attempts?.[0];
  const failed=last?.outcome==='Rejected'?JSON.parse(last.checks).filter(x=>!x.passed).map(x=>x.label):[];
  return `<div class="card prep-roadmap" id="roadmap"><div class="panelhead"><div><div class="eyebrow">Your 16-week journey</div><h2>Preparation roadmap</h2></div><div class="roadmap-total">${done} / ${s.preparation.length} verified</div></div><p class="muted">Follow each stage. Submit evidence for each required activity. Only the ARISE Manager can validate completion.</p>${last?`<div class="validation-result ${last.outcome==='Rejected'?'rejected':'accepted'}"><div class="validation-result-icon">${last.outcome==='Rejected'?'!':'✓'}</div><div><b>${last.outcome==='Rejected'?'Evidence needs attention':'Evidence submitted to ARISE Manager'}</b><small>${esc(last.activity_code)} · ${esc(last.attempted_at.slice(0,16))}${failed.length?' · Checks failed: '+esc(failed.join(', ')):''}</small></div></div>`:''}<div class="progress"><i style="width:${pct}%"></i></div><div class="roadmap-stages">${PREP_PHASES.map((phase,index)=>{
    const items=s.preparation.filter(a=>phase.codes.includes(a.activity_code));
    const finished=items.filter(a=>a.status==='Complete'&&(a.activity_code!=='WRA'||a.result==='Pass')).length;
    const complete=items.length?finished===items.length:!!s.placements.some(p=>p.final_clearance==='Cleared');
    return `<section class="roadmap-stage ${complete?'is-complete':''}"><div class="roadmap-marker">${complete?'✓':index+1}</div><div class="roadmap-body"><div class="roadmap-phase"><div><span class="phase-week">${phase.weeks}</span><h3>${phase.title}</h3><p>${phase.summary}</p></div><strong>${items.length?finished+' / '+items.length+' verified':complete?'Cleared':'Upcoming'}</strong></div>${items.map(a=>`<div class="roadmap-task"><div class="roadmap-task-head"><div><b>${esc(a.activity_name)}</b><small>${esc(prepNext(a))}</small>${a.evidence_reference?`<small>Submitted evidence: ${esc(a.evidence_reference)}</small>`:''}</div>${tag(a.status==='Complete'&&a.activity_code==='WRA'&&a.result==='Fail'?'Fail':a.status)}</div>${evidenceItem(a.activity_code)&&a.status!=='Complete'?`<div class="evidence-entry"><input id="evidence_${esc(a.activity_code)}" maxlength="500" value="${esc(a.evidence_reference||'')}" placeholder="Completion record reference"><button class="btn secondary small" onclick="submitPrepEvidence('${esc(id)}','${esc(a.activity_code)}')">Send to ARISE Manager</button></div>`:''}</div>`).join('')}${index===3?`<div class="roadmap-task"><b>Final clearance</b><small>The selected placement must pass host acceptance, academic review, site safety, training plan and agreement checks.</small><button class="btn secondary small" onclick="nav('placement')">View placement case →</button></div>`:''}</div></section>`}).join('')}</div><div class="notice">The approved module materials, workshop calendar and assessment schedule must be published by ARISE and the Schools. The ARISE Manager checks the evidence and records approval, rejection or requested changes.</div></div>`;
}
async function submitPrepEvidence(studentId,code){
  const reference=document.getElementById('evidence_'+code)?.value?.trim();
  if(!reference)return toast('Enter an evidence or document reference first',true);
  try{const result=await api('/preparation/'+encodeURIComponent(studentId)+'/'+code+'/submit','POST',{evidence_reference:reference});toast(result.message,result.status==='Rejected');await refresh()}
  catch(e){toast(e.message,true)}
}
function preparation(){return validationPortal()}

async function verifyPrep(studentId,code,result=null){
  await action('/preparation/'+encodeURIComponent(studentId)+'/'+code,{status:'Complete',result,verified_by:'ARISE demo'});
}
