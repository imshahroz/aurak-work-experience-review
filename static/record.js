'use strict';
/* One record (form, evidence, history, decision) rendered the same way for authors, reviewers and read-only viewers. */
const IMG=/\.(png|jpe?g)$/i,PDF=/\.pdf$/i;
const recPath=d=>'/campus/'+d.cid+'/'+d.pid+'/'+d.code;
const canEdit=d=>d.owner===S.me.role&&!d.blocked&&['Draft','Not Started','Returned for Correction'].includes(d.state);
const canReview=d=>d.state==='Pending Verification'&&d.responsible===S.me.role;
const isPrep=d=>d.stage.startsWith('01');
const lastReturn=d=>[...d.history].reverse().find(h=>h.action==='return');

async function fetchRecord(cid,pid,code){
 const d=await api('/campus/'+cid+'/'+pid+'/'+code);
 d.cid=cid;d.pid=pid;
 if(isStudent()&&/^SKILL[1-5]$/.test(code))d.module=(await api('/readiness/'+cid).catch(()=>null))?.modules?.find(m=>m.number===+code.slice(-1))||null;
 return d;
}

/* ---------- Read-only presentation of saved answers ---------- */
function answerValue(v,val){
 if(v.kind==='timesheet'){
  const rows=Array.isArray(val)?val:[];
  return rows.length?`<div class="tablewrap"><table class="t"><thead><tr><th>Date</th><th>Start</th><th>End</th><th>Break (min)</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${fmtDate(r.date)}</td><td>${esc(r.in)}</td><td>${esc(r.out)}</td><td class="num">${esc(r.break)}</td></tr>`).join('')}</tbody></table></div>`:'–';
 }
 if(val===true)return 'Confirmed';
 if(v.kind==='date'&&val)return fmtDate(val);
 /* A value chosen from a list is portal wording, so its spelling is corrected on display; free
    text the student typed is shown exactly as written. */
 return val?esc(v.options?us(val):val):'<span class="muted">Not provided</span>';
}
const answersHtml=d=>`<dl class="answers">${d.fields.map(v=>`<div><dt>${esc(us(v.label))}</dt><dd>${answerValue(v,d.body[v.label])}</dd></div>`).join('')}</dl>`;

/* ---------- Editable fields ---------- */
/* Hours are read off the daily entries rather than typed, so the two can never disagree. */
/* The same attendance rules the server enforces, run as the student types, so the offending row
   is named on the spot instead of the whole sheet being rejected on submit. D holds the record,
   which carries the placement window and the week this sheet belongs to. */
function attendanceProblems(root,d){
 const rows=$$('.times',root),out=[];
 if(!rows.length||!d)return out;
 const today=(S.asof||new Date().toISOString().slice(0,10));
 const span=String(d.header?.['Placement dates']||'').split(/\s[\u2013\u2014-]\s/);
 const from=(span[0]||'').trim(),to=(span[1]||'').trim();
 const week=/^WEEK(\d)$/.exec(d.code||'');
 const seen={};
 rows.forEach((r,i)=>{
  const g=k=>($('[data-col="'+k+'"]',r)?.value||'').trim();
  const day=g('date'),a=g('in'),b=g('out'),br=g('break');
  const say=m=>out.push({row:r,n:i+1,day,text:m});
  if(!day&&!a&&!b)return;                       // an untouched row is not an error yet
  if(!day)return say('enter the date');
  if(!a||!b)return say('enter a start and a finish time');
  if(day>today)return say('this date is in the future');
  if(seen[day])return say('already entered on row '+seen[day]);
  if(from&&day<from)return say('before the placement started on '+fmtDate(from));
  if(to&&day>to)return say('after the placement ended on '+fmtDate(to));
  const mins=+br||0;
  if(mins<0)return say('the break cannot be negative');
  const [ah,am]=a.split(':').map(Number),[bh,bm]=b.split(':').map(Number);
  let net=(bh*60+bm)-(ah*60+am);if(net<0)net+=1440;
  net-=mins;
  if(net<=0)return say('the finish time and break leave no worked time');
  if(week&&from){
   const n=Math.floor((Date.parse(day)-Date.parse(from))/86400000/7)+1;
   if(n!==+week[1])return say('this day falls in week '+n+', not week '+week[1]);
  }
  seen[day]=i+1;
 });
 return out;
}
function markAttendance(root,d){
 const problems=attendanceProblems(root,d);
 $$('.times',root).forEach(r=>{r.classList.remove('bad-row');$('.row-err',r)?.remove()});
 problems.forEach(p=>{
  p.row.classList.add('bad-row');
  p.row.insertAdjacentHTML('beforeend','<p class="row-err">'+esc('Row '+p.n+': '+p.text+'.')+'</p>');
 });
 const box=$('#times-summary',root);
 if(box)box.innerHTML=problems.length
  ? '<span class="bad">'+icon('alert','sm')+plural(problems.length,'row')+' to fix before you can submit.</span>'
  : '';
 return problems;
}
function autoHours(root){
 const rows=$$('.times',root);if(!rows.length)return;
 let mins=0;
 rows.forEach(r=>{const g=k=>$('[data-col="'+k+'"]',r)?.value||'';
  const a=g('in'),b=g('out');if(!a||!b)return;
  const [ah,am]=a.split(':').map(Number),[bh,bm]=b.split(':').map(Number);
  let d=(bh*60+bm)-(ah*60+am);if(d<0)d+=1440;
  mins+=Math.max(0,d-(+g('break')||0));});
 const want=Math.round(mins/60*100)/100;
 root.querySelectorAll('.field').forEach(fd=>{
  const lab=fd.querySelector('label,.lab');
  if(lab&&/^Hours completed this week/.test(lab.textContent.trim())){
   const i=fd.querySelector('input');if(!i)return;
   i.value=want;i.readOnly=true;i.classList.add('derived');
   if(!fd.querySelector('.derived-note'))lab.insertAdjacentHTML('beforeend','<span class="derived-note">added up from the daily entries</span>');
  }});
}
function timesRow(r={}){
 return `<div class="times">${[['date','Date','date'],['in','Start','time'],['out','End','time'],['break','Break (min)','number']].map(([k,n,t])=>`<label>${n}<input class="input" type="${t}" data-col="${k}" value="${esc(r[k]??(k==='break'?0:''))}"${k==='break'?' min="0"':''}></label>`).join('')}<button type="button" class="btn sm" data-del aria-label="Remove this day">Remove</button></div>`;
}
function fieldsHtml(d){
 /* Runs of questions that share one answer scale are drawn as the manual draws them: a grid you
    tick across, rather than a column of identical dropdowns. */
 const groups=[];
 d.fields.forEach((v,i)=>{
  const last=groups[groups.length-1];
  const same=last&&last.scale&&last.opts.length===v.options.length&&last.opts.every((o,k)=>o===v.options[k]);
  if(v.kind==='select'&&v.options.length>=3&&same)last.items.push([v,i]);
  else groups.push({scale:v.kind==='select'&&v.options.length>=3,opts:v.options,items:[[v,i]]});
 });
 return groups.map(g=>{
  if(g.scale&&g.items.length>=3){
   /* Long scales are numbered with a legend, the way the manual prints them, so the grid fits. */
   const longScale=g.opts.filter(o=>o.length>12).length>=2;
   const short=o=>o.toUpperCase()==='N/A'?'N/A':String(g.opts.filter(x=>x.toUpperCase()!=='N/A').indexOf(o)+1);
   const legend=longScale?`<p class="scale-legend">${g.opts.map(o=>o.toUpperCase()==='N/A'?'N/A = not applicable':`<b>${short(o)}</b> = ${esc(o.toLowerCase())}`).join(' · ')}</p>`:'';
   const head=g.opts.map(o=>`<th scope="col"${longScale?` title="${esc(us(o))}"`:''}>${longScale?short(us(o)):esc(us(o))}</th>`).join('');
   const rows=g.items.map(([v,i])=>{
    const val=d.body[v.label];
    return `<tr><th scope="row">${esc((isStudent()&&v.ask)?v.ask:v.label)}${v.required?'<span class="req-mark" title="Required"> *</span>':''}</th>`+
     g.opts.map(o=>`<td><label><input type="radio" name="f${i}" value="${esc(o)}" ${val===o?'checked':''}><span class="sr-only">${esc(us(o))}</span></label></td>`).join('')+'</tr>';
   }).join('');
   return `<div class="field">${legend}<div class="scale-wrap"><table class="grid-scale"><thead><tr><th scope="col">Question</th>${head}</tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  return g.items.map(([v,i])=>oneField(d,v,i)).join('');
 }).join('');
}
function oneField(d,v,i){
 {
  const ask=(isStudent()&&v.ask)?v.ask:v.label;
  const val=d.body[v.label],id='f'+i,opt=v.required?'<span class="req-mark" title="Required"> *</span>':'<span class="hint"> (optional)</span>';
  /* Verified student data is shown, not asked for. The value still submits, so the stored answer
     always matches the record the university holds. */
  if((d.locked||[]).includes(v.label))
   return `<div class="field locked"><label for="${id}">${esc(us(v.label))}</label><input id="${id}" class="input derived" type="text" value="${esc(val)}" readonly aria-readonly="true"><span class="derived-note">${icon('lock','sm')}from your AURAK student record, so you cannot change it here</span></div>`;
  if(v.kind==='timesheet')return `<div class="field"><span class="lab">Daily entries${opt}</span><div id="times" class="stack tight">${(val?.length?val:[{}]).map(timesRow).join('')}</div><div><button type="button" class="btn sm" data-add>Add a day</button></div><p id="times-summary" class="small" role="status" aria-live="polite"></p></div>`;
  if(v.kind==='check')return `<div class="field"><label class="check"><input id="${id}" type="checkbox" ${val?'checked':''}><span>${esc(us(v.label))}${opt}</span></label></div>`;
  let input;
  if(v.kind==='select')input=`<select id="${id}"><option value="">Choose…</option>${v.options.map(o=>`<option value="${esc(o)}" ${val===o?'selected':''}>${esc(us(o))}</option>`).join('')}</select>`;
  else if(v.kind==='text')input=`<textarea id="${id}">${esc(val)}</textarea>`;
  else if(v.kind==='line')input=`<input id="${id}" type="text" value="${esc(val)}">`;
  else input=`<input id="${id}" type="${v.kind==='score'?'number':v.kind}"${v.kind==='score'?' min="0" max="100" step="any"':''} value="${esc(val)}">`;
  return `<div class="field"><label for="${id}">${esc(us(ask))}${opt}</label>${input}</div>`;
 }
}
function collectBody(root,d){
 const out={};
 d.fields.forEach((v,i)=>{
  if(v.kind==='timesheet')out[v.label]=$$('.times',root).map(r=>Object.fromEntries($$('input',r).map(x=>[x.dataset.col,x.value])));
  else if(v.kind==='check')out[v.label]=!!$('#f'+i,root)?.checked;
  else out[v.label]=$('#f'+i,root)?.value??(root.querySelector('input[name="f'+i+'"]:checked')?.value||'');
 });
 return out;
}

/* ---------- Evidence ---------- */
const fileUrl=(d,f,inline)=>recPath(d)+'/file/'+f.id+(inline?'?inline=1':'');
function uploadSlots(d){
 const need=[...d.uploads];
 const slots=[...need.map(l=>({label:l,required:true})),
  ...(d.extra||[]).map(l=>({label:l,required:false})),
  ...(d.code==='FORM1'?[{label:'Visa',required:false,note:'Only if a visa applies to you'}]:[]),
  {label:'Supporting document',required:false}];
 return slots.map(s=>{
  const have=d.files.find(f=>f.label===s.label);
  return `<div class="upload ${have?'have':''}"><div class="row"><div><b>${esc(s.label)}</b> ${s.required?'<span class="badge bad">Required</span>':'<span class="badge">Optional</span>'}${s.note?`<div class="hint small muted">${esc(s.note)}</div>`:''}</div>${have?`<span class="badge ok">${icon('check','sm')}Uploaded</span>`:''}</div>${have?`<div class="small"><a href="${fileUrl(d,have)}">${esc(have.name)}</a> · choose a new file to replace it</div>`:''}<input type="file" data-file="${esc(s.label)}" accept=".pdf,.docx,.png,.jpg,.jpeg" aria-label="${have?'Replace ':'Upload '}${esc(s.label)}"></div>`;
 }).join('')+'<p class="small muted">PDF, DOCX, PNG or JPEG · up to 8 MB each. Choosing a file saves it to your draft straight away.</p>';
}
function evidenceHtml(d,preview=true){
 if(!d.files.length)return `<div class="empty"><strong>No evidence attached</strong>Nothing has been uploaded for this record.</div>`;
 return `<div class="evidence">${d.files.map(f=>`<div class="file"><header><b>${esc(f.label)} <span class="muted" style="font-weight:400">· ${esc(f.name)}</span></b><span class="actions"><a class="btn sm" href="${fileUrl(d,f,true)}" target="_blank" rel="noopener">${icon('external','sm')}Open</a><a class="btn sm" href="${fileUrl(d,f)}">${icon('download','sm')}Download</a></span></header>${preview&&IMG.test(f.name)?`<img src="${fileUrl(d,f,true)}" alt="Preview of ${esc(f.name)}">`:preview&&PDF.test(f.name)?`<iframe src="${fileUrl(d,f,true)}" title="Preview of ${esc(f.name)}"></iframe>`:''}</div>`).join('')}</div>`;
}

/* ---------- Side information ---------- */
function reviewPath(d){
 if(!d.review.length)return '<p class="small muted">Recorded when you submit.</p>';
 return `<ol class="timeline">${d.review.map((r,i)=>{
  const done=d.state==='Approved'||(d.state==='Pending Verification'&&i<d.step);
  const now=d.state==='Pending Verification'&&i===d.step;
  return `<li class="${done?'ok':''}"><b>${esc(r)}</b> <span class="muted small">${done?'· approved':now?'· reviewing now':''}</span></li>`;
 }).join('')}</ol>`;
}
function historyHtml(d){
 const rows=d.history.filter(h=>['submit','return','approve'].includes(h.action));
 if(!rows.length)return '<p class="small muted">No decisions yet.</p>';
 const verb={submit:'Submitted',return:'Returned for correction',approve:'Approved'};
 return `<ol class="timeline">${[...rows].reverse().map(h=>`<li class="${h.action==='return'?'bad':h.action==='approve'?'ok':''}"><b>${verb[h.action]}</b> · ${esc(h.role)}<div class="when">${fmtStamp(h.ts)}</div>${h.notes?`<div class="note">${esc(h.notes)}</div>`:''}</li>`).join('')}</ol>`;
}
function infoCard(d){
 const asof=S.asof||new Date().toISOString().slice(0,10),due=d.plan.due?dueInfo({due:d.plan.due,state:d.state},asof):null;
 return `<section class="card"><h2>Requirements</h2><dl class="kv"><dt>Deadline</dt><dd>${d.plan.due?fmtDate(d.plan.due)+(due&&due.cls?' '+pill(due.text,due.cls):''):'Not yet published'}</dd><dt>Prepared by</dt><dd>${esc(d.owner)}</dd><dt>Reviewed by</dt><dd>${d.review.length?esc(d.review.join(' → ')):'No reviewer'}</dd><dt>Uploads</dt><dd>${d.uploads.length?esc(d.uploads.join(', ')):'None required'}</dd></dl>${d.plan.details&&!d.plan.details.startsWith('Session or')?`<p class="small" style="margin-top:12px"><b>Schedule and instructions</b><br>${esc(us(d.plan.details))}</p>`:'<p class="small muted" style="margin-top:12px">Session details have not been published yet.</p>'}${isPrep(d)?`<p class="small muted"><b>Make-up:</b> ${esc(us(d.plan.makeup))}</p>`:''}</section>`;
}
function planPanel(d){
 if(!(isARISE()))return '';
 return `<details class="fold"><summary>Publish schedule and instructions</summary><div class="form" style="padding:var(--s4)"><div class="field"><label for="plan">Session date and time, venue, approved content and instructions</label><textarea id="plan">${esc(d.plan.details.startsWith('Session')?'':d.plan.details)}</textarea></div><div class="field"><label for="due">Deadline</label><input id="due" type="date" value="${esc(d.plan.due)}"></div><div class="field"><label for="makeup">Approved make-up or reassessment instructions</label><textarea id="makeup">${esc(us(d.plan.makeup))}</textarea></div><div><button class="btn" type="button" data-plan>Publish for this course and term</button></div></div></details>`;
}
function resourcesHtml(d){
 return (d.resources||[]).map(r=>`<section class="card"><h3>${esc(us(r.title))}</h3><p class="small">${esc(us(r.instructions))}</p>${r.video_url?.startsWith('https://')?`<p><a href="${esc(r.video_url)}" target="_blank" rel="noopener">Open learning material</a></p>`:''}${isStudent()?`<div class="field"><label for="q${r.resource_id}">${esc(us(r.question))}</label><select id="q${r.resource_id}">${JSON.parse(r.options).map((o,i)=>`<option value="${i}">${esc(o)}</option>`).join('')}</select></div><div class="actions" style="margin-top:8px"><button class="btn sm" type="button" data-quiz="${r.resource_id}">Check answer</button><span id="answer${r.resource_id}" role="status" class="small"></span></div>`:''}</section>`).join('');
}

/* ---------- Banners ---------- */
function banners(d,ctx){
 const out=[];
 if(ctx.flash==='submitted')out.push(`<div class="callout ok" role="status"><strong>${icon('check')} Submitted${d.state==='Pending Verification'?' for review':''}</strong>${d.state==='Pending Verification'?`It is now with ${esc(d.responsible)}. You will see their decision here and on your journey. You do not need to do anything else for this requirement.`:'Your submission has been recorded.'}<div class="actions" style="margin-top:10px"><a class="btn sm primary" href="#/${roleHome(S.me.role)}">${isStudent()?'Back to my journey':'Back to home'}</a></div></div>`);
 if(d.state==='Returned for Correction'){
  const r=lastReturn(d);
  out.push(`<div class="callout bad" role="alert"><strong>${icon('alert')} Returned for correction${r?' by '+esc(r.role):''}</strong>${r?`<span class="muted small" style="color:inherit">${fmtStamp(r.ts)}</span><div class="quote">${esc(r.notes)}</div>`:''}${canEdit(d)?'<div style="margin-top:6px">Correct the entries below, then resubmit.</div>':''}</div>`);
 }
 if(d.blocked)out.push(`<div class="callout">${icon('lock')} <b>Not available yet.</b> ${esc(relabelText(d.blocked))}</div>`);
 if(S.me.demo&&!canEdit(d)&&!canReview(d)&&d.state!=='Approved'&&!d.blocked&&d.responsible&&d.responsible!==S.me.role)
  out.push(`<div class="callout"><strong>${icon('info')} This step is with ${esc(d.responsible)}</strong>You are viewing as ${esc(S.me.role)}, so this record is read-only. In this prototype you can switch role to act on it.<div class="actions" style="margin-top:10px"><button class="btn sm" type="button" data-act-as="${esc(d.responsible)}">Switch to ${esc(d.responsible)}</button></div></div>`);
 if(d.module&&!d.module.passed&&canEdit(d))out.push(`<div class="callout warn"><strong>${icon('book')} Pass the quiz first</strong>${d.module.locked?'Pass the previous module to unlock this one.':'Evidence can be submitted after you score at least 4 out of 5 on the module quiz.'}<div class="actions" style="margin-top:10px">${d.module.locked?'':`<a class="btn sm primary" href="#/training/${d.module.number}">Open module ${d.module.number}</a>`}</div></div>`);
 return out.join('');
}

/* ---------- Layout ---------- */
function factsHtml(d){
 const keep=['Application ID','Student ID','School','Programme','Course','Term','Host','Placement role','Placement dates'];
 return `<div class="facts">${keep.filter(k=>d.header[k]).map(k=>`<div class="fact"><div class="k">${esc(us(k))}</div><div class="v">${esc(d.header[k])}</div></div>`).join('')}</div>`;
}
function decisionPanel(d){
 const prep=isPrep(d)&&S.me.role==='ARISE Manager';
 const need=prep?'Record the source you checked and your findings':'Review comments or correction instructions';
 return `<section class="decision" aria-labelledby="dec-h"><h3 id="dec-h">${icon('check-circle')} Your decision</h3>
 <div class="field"><label for="notes">${need}</label><textarea id="notes" placeholder="${prep?'e.g. Checked the attendance record against the workshop register.':'Explain what needs correcting, or note what you checked.'}"></textarea><span class="hint">Required when returning. ${prep?'Required for approval too.':''}</span></div>
 ${prep?`<label class="check"><input type="checkbox" id="verified"><span>I checked the student’s identity, the evidence source and its relevance, and recorded my checks above.</span></label>${d.code==='WRA'?'<label class="check"><input type="checkbox" id="passed"><span>I verified a passing result under the published standard.</span></label>':''}`:''}
 <label class="check"><input type="checkbox" id="attest"><span>I confirm my review and sign as ${esc(S.me.name)} (${esc(S.me.role)}).</span></label>
 <p class="err" id="rec-err" role="alert"></p>
 <div class="actions"><button class="btn danger" type="button" data-act="return">Return for correction</button><button class="btn primary" type="button" data-act="approve">Approve and sign</button></div></section>`;
}
function authorForm(d){
 const prep=isPrep(d),returned=d.state==='Returned for Correction';
 const label=(returned?'Resubmit':'Submit')+(prep?' for verification':' and sign');
 const locked=d.module&&!d.module.passed;
 return `<form class="form" id="rec-form" onsubmit="return false" novalidate>${fieldsHtml(d)}<div><h3 style="margin-bottom:8px">Evidence and documents</h3><div class="stack tight">${uploadSlots(d)}</div></div>
 <div class="formfoot"><label class="check"><input type="checkbox" id="attest"><span>${prep?'I confirm I completed this requirement and submit my evidence as':'I confirm the information and sign as'} ${esc(S.me.name)} (${esc(S.me.role)}).</span></label><p class="err" id="rec-err" role="alert"></p>
 <div class="actions"><button class="btn primary" type="button" data-act="submit" ${locked?'disabled aria-disabled="true"':''}>${label}</button><button class="btn" type="button" data-act="draft">Save draft</button></div>${locked?'<p class="small muted">Pass the module quiz to enable submission.</p>':''}</div></form>`;
}
function recordBody(d,ctx){
 const edit=canEdit(d),review=canReview(d),pane=ctx.mode==='pane';
 const side=[infoCard(d),`<section class="card"><h2>Review path</h2>${reviewPath(d)}</section>`,`<section class="card"><h2>Activity</h2>${historyHtml(d)}</section>`,planPanel(d),d.reference?`<details class="fold"><summary>Read the manual template</summary><pre style="white-space:pre-wrap;padding:0 var(--s4) var(--s4);font:inherit">${esc(d.reference)}</pre></details>`:'',resourcesHtml(d)].join('');
 let main='';
 if(edit)main=`<section class="card"><h2>${returned(d)?'Correct and resubmit':'Complete this requirement'}</h2>${authorForm(d)}</section>`;
 else{
  main=`<section class="card"><h2>Submission</h2>${answersHtml(d)}</section><section class="card"><h2>Evidence</h2>${evidenceHtml(d)}</section>`;
  if(d.state==='Approved')main+=`<div><a class="btn" href="${recPath(d)}/download">${icon('download','sm')}Download signed form</a></div>`;
 }
 if(pane&&review){
  const ev=main;
  return `<div class="stack">${banners(d,ctx)}${factsHtml(d)}</div><div class="rv" style="margin-top:var(--s4)"><div class="stack">${ev}</div><aside class="rv-side">${decisionPanel(d)}<section class="card"><h2>Activity</h2>${historyHtml(d)}</section><details class="fold"><summary>Review path and requirements</summary><div class="stack" style="padding:var(--s4)">${infoCard(d)}<div>${reviewPath(d)}</div></div></details></aside></div>`;
 }
 if(review)main+=decisionPanel(d);
 if(pane)return `<div class="stack">${banners(d,ctx)}${factsHtml(d)}${main}<details class="fold"><summary>Activity, review path and requirements</summary><div class="stack" style="padding:var(--s4)">${side}</div></details></div>`;
 return `<div class="stack">${banners(d,ctx)}${factsHtml(d)}</div><div class="cols" style="margin-top:var(--s4)"><div class="stack">${main}</div><aside class="stack">${side}</aside></div>`;
}
const returned=d=>d.state==='Returned for Correction';

/* ---------- Behaviour ---------- */
function bindRecord(root,d,ctx){
 const err=t=>{const e=$('#rec-err',root);if(e){e.textContent=t;e.scrollIntoView({block:'center',behavior:'smooth'})}else toast(t,true)};
 let busy=false;
 root.addEventListener('input',ev=>{if(ev.target.closest('.times')){autoHours(root);markAttendance(root,d)}});
 autoHours(root);markAttendance(root,d);
 root.addEventListener('change',async ev=>{
  const input=ev.target;if(!input.dataset?.file||!input.files[0]||busy)return;
  try{busy=true;
   const saved=await api(recPath(d)+'/act',{action:'draft',rev:d.rev,body:collectBody(root,d)});d.rev=saved.revision;
   const fd=new FormData();fd.set('file',input.files[0]);fd.set('label',input.dataset.file);
   await api(recPath(d)+'/upload',fd);
   toast('Saved to your draft: '+input.dataset.file);
   await ctx.reload({keepScroll:true});
  }catch(ex){err(ex.message);input.value=''}finally{busy=false}
 });
 root.addEventListener('click',async ev=>{
  const b=ev.target.closest('button');if(!b||busy)return;
  const q=b.dataset;
  try{
   if('add'in q){$('#times',root).insertAdjacentHTML('beforeend',timesRow());autoHours(root);markAttendance(root,d);return}
   if('del'in q){b.closest('.times').remove();autoHours(root);markAttendance(root,d);return}
   if('actAs'in q){busy=true;await setRole(q.actAs);ctx.rolechanged&&ctx.rolechanged();return}
   if('plan'in q){busy=true;await api('/campus/'+d.cid+'/plan/'+d.code,{details:$('#plan',root).value,due:$('#due',root).value,makeup:$('#makeup',root).value});toast('Schedule published for this course and term.');await ctx.reload({keepScroll:true});return}
   if('quiz'in q){busy=true;const y=await api('/campus/'+d.cid+'/quiz/'+q.quiz,{option:Number($('#q'+q.quiz,root).value)});$('#answer'+q.quiz,root).textContent=y.message;return}
   if('act'in q){
    busy=true;const action=q.act;
    if(action==='submit'){
     const body=collectBody(root,d);
     const miss=d.fields.find(v=>v.required&&v.kind!=='timesheet'&&(body[v.label]===''||body[v.label]===false));
     if(miss)return err('Complete: '+miss.label);
     const needFiles=[...d.uploads,...(body['Visa applicable?']==='Yes'?['Visa']:[])].filter(l=>!d.files.some(f=>f.label===l));
     if(needFiles.length)return err('Attach: '+needFiles.join(', '));
     if(!$('#attest',root).checked)return err('Tick the confirmation box to sign and submit.');
    }
    if(action==='return'&&!$('#notes',root).value.trim())return err('Explain what needs correcting before you return this record.');
    if(action==='approve'&&!$('#attest',root).checked)return err('Tick the confirmation box to approve and sign.');
    const payload={action,rev:d.rev,body:canEdit(d)?collectBody(root,d):{},attest:$('#attest',root)?.checked||false,verified:$('#verified',root)?.checked||false,passed:$('#passed',root)?.checked||false,notes:$('#notes',root)?.value||'',late_authority:''};
    b.disabled=true;
    try{await api(recPath(d)+'/act',payload)}catch(ex){b.disabled=false;throw ex}
    if(action==='draft'){toast('Draft saved.');await ctx.reload({keepScroll:true})}
    else await ctx.done(action,d);
   }
  }catch(ex){err(ex.message)}finally{busy=false}
 });
}
