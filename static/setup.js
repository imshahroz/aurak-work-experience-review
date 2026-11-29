/* Guided Program Configuration. Four short steps over the existing rules, opportunities and criteria.
   It writes through /campus/setup/* which uses the same tables as the existing screens. Detailed tabs stay under Advanced settings. */
const legacyViewSetup=viewSetup;
const WZ=[['program','Program and dates','Course, term and training length'],['eligibility','Eligibility','Who can take part'],['opportunities','Opportunities','Roles students apply to'],['review','Review and activate','Check everything, then go live']];
let W={st:null,d:null,step:0,miss:[],impact:null,notes:[],show:false,savedAt:''};
const wget=(p)=>{const [a,b]=p.split('.');return W.d?.[a]?.[b]??''};
const wset=(p,v)=>{const [a,b]=p.split('.');(W.d[a]??={})[b]=v};
function wzField(p,label,o={}){
 const {type='text',help='',req=true,opts=null,list='',min='',max='',step=''}=o,id='wz-'+p.replace('.','-'),v=wget(p);
 const tag=req===true?'<span class="req-tag">Required</span>':req===false?'<span class="opt-tag">Optional</span>':`<span class="req-tag cond" data-cond="${p}">${req}</span>`;
 const ctl=opts?`<select id="${id}" class="input" data-k="${p}">${opts.map(([k,l])=>`<option value="${esc(k)}" ${String(v)===String(k)?'selected':''}>${esc(l)}</option>`).join('')}</select>`
  :type==='area'?`<textarea id="${id}" class="input" rows="3" data-k="${p}">${esc(v)}</textarea>`
  :`<input id="${id}" class="input" type="${type}" data-k="${p}" value="${esc(v)}" ${list?`list="${list}"`:''} ${min!==''?`min="${min}"`:''} ${max!==''?`max="${max}"`:''} ${step?`step="${step}"`:''} aria-describedby="${id}-h">`;
 return `<div class="wz-f" data-f="${p}"><label for="${id}">${label} ${tag}</label>${ctl}<p class="wz-h small muted" id="${id}-h">${help}</p><p class="wz-e small" role="alert" hidden></p></div>`;
}
async function wzReview(){
 try{const r=await api('/campus/setup/review',{data:W.d});W.miss=r.missing;W.impact=r.impact;W.notes=r.notes}catch(e){}
}
function wzPaint(){
 const here=WZ[W.step][0];
 $$('.wz-f[data-f]').forEach(f=>{const p=f.dataset.f,key=p.split('.')[1],m=W.miss.find(x=>x.field===key&&(W.show||W.step===3)),e=$('.wz-e',f);
  f.classList.toggle('has-err',!!m);e.hidden=!m;e.textContent=m?m.label+': '+m.msg:''});
 const ch=W.impact?.rule_changed;
 $$('.req-tag.cond').forEach(t=>{const k=t.dataset.cond.split('.')[1];if(k==='effective_from'||k==='change_reason'){t.textContent=ch?'Required for this change':'Needed only if you change a rule';t.classList.toggle('on',!!ch)}});
 const box=$('#wz-miss');if(!box)return;
 const mine=W.miss.filter(m=>m.step===here);
 box.hidden=!(W.show&&mine.length);
 box.innerHTML=mine.length?`<strong>${plural(mine.length,'required item')} still missing on this step</strong><ul>${mine.map(m=>`<li><a href="#wz-${m.step==='program'?'program':m.step==='eligibility'?'eligibility':'opportunity'}-${m.field}" data-jump="${m.step}.${m.field}">${esc(m.label)}</a>: ${esc(m.msg)}</li>`).join('')}</ul>`:'';
 $$('[data-jump]',box).forEach(a=>a.onclick=ev=>{ev.preventDefault();const el=$('#wz-'+a.dataset.jump.replace('.','-').replace(/^opportunities/,'opportunity'));el?.focus()});
 const lbls=WZ.map((s,i)=>W.miss.filter(m=>m.step===s[0]).length);
 $$('.wz-step').forEach((b,i)=>{const n=lbls[i];const s=$('.wz-sub',b);if(i<3&&s){s.textContent=n?plural(n,'item')+' missing':'Complete';s.classList.toggle('okk',!n)}});
}
function wzCollect(){$$('[data-k]').forEach(el=>wset(el.dataset.k,el.type==='checkbox'?el.checked:el.value))}
async function wzSave(silent){
 wzCollect();
 try{const r=await api('/campus/setup/draft',{data:W.d,step:W.step});W.miss=r.missing;W.savedAt=r.updated_at;wzStatus();if(!silent)toast('Draft saved. You can leave and resume later.');return true}
 catch(e){toast(e.message,true);return false}
}
function wzStatus(){const s=$('#wz-saved');if(s)s.textContent=W.savedAt?'Draft saved '+fmtStamp(W.savedAt):'Not saved yet. Use Save draft to keep your work.'}
async function wzGo(n,save=true){
 if(save&&!await wzSave(true))return;
 W.step=Math.max(0,Math.min(3,n));await wzReview();wzRender();$('#wz-title')?.focus();
}
function wzStepper(){
 return `<ol class="wz-steps" aria-label="Program Configuration steps">${WZ.map((s,i)=>`<li><button class="wz-step ${i===W.step?'cur':''} ${i<W.step?'past':''}" data-step="${i}" ${i===W.step?'aria-current="step"':''}><span class="wz-n">${i+1}</span><span><strong>${s[1]}</strong><small>${esc(s[2])}</small><small class="wz-sub"></small></span></button></li>`).join('')}</ol>`;
}
function wzBodyProgram(){
 const st=W.st,cs=st.courses;
 return `<p class="wz-intro">Tell the system which course and term this cycle is for, and how long the training lasts. Start from a course that already has an approved rule, or type a new one.</p>
 ${cs.length?`<div class="wz-f"><label for="wz-start">Start from an existing course <span class="opt-tag">Optional</span></label><select id="wz-start" class="input"><option value="">Keep what is below</option>${cs.map(c=>`<option value="${esc(c.course_code)}|${esc(c.entry_cohort)}">${esc(c.course_code)}, ${esc(c.entry_cohort)} cohort</option>`).join('')}</select><p class="wz-h small muted">Fills the fields below from the approved rule now in force. You can still edit them.</p></div>`:''}
 <div class="wz-grid">${wzField('program.course_code','Internship course code',{help:'The course students register for, as shown in the catalog.'})}
 ${wzField('program.entry_cohort','Entry cohort',{help:'The catalog year the rule belongs to. Students are matched on this.'})}
 ${wzField('program.term','Internship term',{help:'Students and opportunities must use exactly the same term text.',list:'wz-terms'})}<datalist id="wz-terms">${st.terms.map(t=>`<option value="${esc(t)}">`).join('')}</datalist>
 ${wzField('program.school','School',{help:'The school that owns the program.'})}
 ${wzField('program.program','Program',{help:'The degree program.'})}
 ${wzField('program.credit_hours','Course credit hours',{type:'number',min:0,step:'any',help:'Credit hours the course carries.'})}
 ${wzField('program.required_weeks','Required weeks of training',{type:'number',min:1,step:1,help:'How many weeks the student must train.'})}
 ${wzField('program.minimum_hours','Minimum training hours',{type:'number',min:0,step:'any',help:'Lowest total hours that count as complete.'})}
 ${wzField('program.maximum_hours','Maximum training hours',{type:'number',min:0,step:'any',help:'Highest total hours allowed. Must not be below the minimum.'})}</div>`;
}
function wzBodyElig(){
 const d=W.d.program,cur=W.st.seed.eligibility;
 return `<p class="wz-intro">These are the academic requirements to join the internship. Approval, preparation and placement checks are separate and are not changed here.</p>
 <p class="callout">${icon('alert')}<span>The values shown are the approved rule now in force for ${esc(d.course_code||'this course')}. If you change one, the rule is saved as a new effective-dated version with your approval reason. The imported baseline is never overwritten, and students already placed keep the requirements they were selected under.</span></p>
 <div class="wz-grid">${wzField('eligibility.min_credits','Minimum earned credits',{type:'number',min:0,step:'any',help:'Credits a student must already have.'})}
 ${wzField('eligibility.min_cgpa','Minimum CGPA',{type:'number',min:0,max:4,step:'0.01',help:'On the 4.0 scale.'})}
 ${wzField('eligibility.cgpa_operator','CGPA comparison',{opts:[['>=','At least this value'],['>','Greater than this value']],help:'Choose how the minimum is applied.'})}
 ${wzField('eligibility.prior_course_required','Prior internship course',{req:false,help:'Only if a course must be completed first. Leave blank if none.'})}
 ${wzField('eligibility.effective_from','Effective from',{type:'date',req:'Needed only if you change a rule',help:'The date the changed rule starts to apply.'})}
 ${wzField('eligibility.change_reason','Approved change or catalog reference',{type:'area',req:'Needed only if you change a rule',help:'Who approved the change and where it is recorded. At least 10 characters.'})}</div>`;
}
function wzBodyOpps(){
 const st=W.st,o=W.d.opportunity,mode=o.mode||'none';
 const exOpts=[['','Choose an opportunity'],...st.opportunities.map(x=>[x.opportunity_id,`${x.role_title} · ${x.legal_name} · ${x.term}`])];
 const empOpts=[['','Choose an employer'],...st.employers.map(e=>[e.employer_id,`${e.legal_name} (${e.site_approval_status==='Approved'?'approved':'not yet approved'})`])];
 const dates=`${wzField('opportunity.start_date','Training start date',{type:'date',req:false,help:'When the training begins.'})}${wzField('opportunity.end_date','Training end date',{type:'date',req:false,help:'When it ends. Set both dates or neither.'})}${wzField('opportunity.close_date','Application close date',{type:'date',help:'Applications close after this date. Selection opens the day after.'})}${wzField('opportunity.approved_seats','Approved seats',{type:'number',min:1,step:1,help:'How many students the employer can host.'})}${wzField('opportunity.work_location','Work location',{req:false,help:'Where the work takes place.'})}${wzField('opportunity.duties_reference','Duties reference',{req:false,help:'A document or reference describing the duties.'})}`;
 const crit=`<details class="wz-adv" ${(o.programs||+o.role_min_cgpa||+o.role_min_credits||o.instructions)?'open':''}><summary>Extra employer requirements (optional)</summary><p class="small muted">Academic eligibility always applies. These only narrow who sees the role. Seat allocation is unchanged.</p><div class="wz-grid">${wzField('opportunity.programs','Eligible programs',{req:false,help:'Comma separated. Leave blank for any eligible program.'})}${wzField('opportunity.role_min_cgpa','Employer minimum CGPA',{type:'number',req:false,min:0,max:4,step:'0.01',help:'0 means no extra minimum.'})}${wzField('opportunity.role_min_credits','Employer minimum credits',{type:'number',req:false,min:0,step:'any',help:'0 means no extra minimum.'})}${wzField('opportunity.instructions','Approved requirements or reference',{type:'area',req:false,help:'Where these requirements were approved.'})}</div></details>`;
 return `<p class="wz-intro">An opportunity is a role at an approved employer that eligible students apply to. Set up one now, or skip and add roles later from the Employers workspace.</p>
 <fieldset class="wz-modes"><legend>What would you like to do?</legend>
 ${[['existing','Update an existing opportunity','Change its dates, seats or close date.',st.opportunities.length>0],['new','Add a new opportunity','Create a role for an employer on the list.',st.employers.length>0],['none','Skip for now','Leave opportunities as they are.',true]].map(([k,l,h,on])=>`<label class="wz-mode ${on?'':'off'}"><input type="radio" name="wz-mode" value="${k}" ${mode===k?'checked':''} ${on?'':'disabled'}><span><strong>${l}</strong><small>${h}${on?'':' Nothing to choose from yet.'}</small></span></label>`).join('')}</fieldset>
 ${mode==='existing'?`<div class="wz-grid">${wzField('opportunity.opportunity_id','Opportunity',{opts:exOpts,help:'The role to update.'})}${dates}</div>${crit}`:''}
 ${mode==='new'?`<div class="wz-grid">${wzField('opportunity.employer_id','Employer',{opts:empOpts,help:'Only an approved employer can have students placed. If it is not approved yet, the role is saved as Pending.'})}${wzField('opportunity.role_title','Role title',{help:'What students will see.'})}${dates}</div>${crit}`:''}
 ${mode==='none'?`<p class="callout">${icon('alert')}<span>No opportunity will be added or changed. Students can only apply to approved roles, so add one before students apply.</span></p>`:''}`;
}
function wzSumRow(l,v){return `<div class="wz-sr"><dt>${l}</dt><dd>${v===''||v==null?'<span class="muted">Not set</span>':esc(v)}</dd></div>`}
function wzBodyReview(){
 const d=W.d,p=d.program,e=d.eligibility,o=d.opportunity,mc=s=>W.miss.filter(m=>m.step===s).length;
 const card=(i,t,rows,n)=>`<section class="wz-card"><div class="wz-card-h"><h3>${t}</h3>${n?pill(plural(n,'item')+' missing','bad','alert'):pill('Complete','ok','check')}<button class="btn sm quiet" data-edit="${i}">Edit</button></div><dl>${rows}</dl></section>`;
 const emp=W.st.employers.find(x=>x.employer_id===o.employer_id),ex=W.st.opportunities.find(x=>x.opportunity_id===o.opportunity_id);
 const oppRows=o.mode==='none'?wzSumRow('Opportunity','Skipped for now'):wzSumRow('Mode',o.mode==='new'?'Add a new opportunity':'Update an existing opportunity')+wzSumRow('Role',o.mode==='new'?o.role_title:ex?.role_title)+wzSumRow('Employer',o.mode==='new'?emp?.legal_name:ex?.legal_name)+wzSumRow('Seats',o.approved_seats)+wzSumRow('Applications close',o.close_date?fmtDate(o.close_date):'')+wzSumRow('Training dates',o.start_date&&o.end_date?fmtDate(o.start_date)+' to '+fmtDate(o.end_date):'');
 const blocked=W.miss.length>0,newOpp=o.mode==='new',empOk=emp?.site_approval_status==='Approved';
 const live=W.st.counts.placements>0||W.st.counts.applications>0;
 return `<p class="wz-intro">Check the configuration below. Nothing has changed yet. The changes are applied only when you activate.</p>
 ${blocked?`<div class="wz-miss" role="alert"><strong>${plural(W.miss.length,'required item')} still missing. Activation is switched off until they are filled in.</strong><ul>${W.miss.map(m=>`<li>${esc(m.label)}: ${esc(m.msg)} <button class="linkbtn" data-edit="${WZ.findIndex(s=>s[0]===m.step)}">Go to step</button></li>`).join('')}</ul></div>`:''}
 <div class="wz-cards">${card(0,'Program and dates',wzSumRow('Course',p.course_code)+wzSumRow('Entry cohort',p.entry_cohort)+wzSumRow('Term',p.term)+wzSumRow('School and program',[p.school,p.program].filter(Boolean).join(', '))+wzSumRow('Training',p.required_weeks&&p.minimum_hours?`${p.required_weeks} weeks, ${p.minimum_hours} to ${p.maximum_hours} hours`:''),mc('program'))}
 ${card(1,'Eligibility',wzSumRow('Minimum earned credits',e.min_credits)+wzSumRow('Minimum CGPA',e.min_cgpa!==''?(e.cgpa_operator==='>'?'Greater than ':'At least ')+e.min_cgpa:'')+wzSumRow('Prior course',e.prior_course_required||'None')+(W.impact?.rule_changed?wzSumRow('Effective from',e.effective_from?fmtDate(e.effective_from):'')+wzSumRow('Approval reason',e.change_reason):''),mc('eligibility'))}
 ${card(2,'Opportunities',oppRows,mc('opportunities'))}</div>
 <section class="wz-impact" aria-labelledby="wz-imp-t"><h3 id="wz-imp-t">What activating will do</h3><ul>${W.notes.map(n=>`<li>${esc(n)}</li>`).join('')||'<li>Nothing else is affected.</li>'}</ul>
 <h4>If the program is already running</h4><ul class="small"><li>Student records, submissions, applications, placements and signed forms are never deleted or reset.</li><li>A changed eligibility rule is added as a new dated version. It affects who counts as eligible from its start date. Students already selected keep the requirements they were placed under.</li><li>Changing seats, dates or the close date on a role affects only that role. Seats cannot go below the number of students already selected.</li><li>Every change is written to the audit log with your name.</li>${live?`<li>This system already holds ${plural(W.st.counts.applications,'application')} and ${plural(W.st.counts.placements,'placement')}, so read the notes above before you activate.</li>`:''}</ul></section>
 ${newOpp?`<label class="wz-ck"><input type="checkbox" id="wz-approve" ${empOk?'':'disabled'}> <span>Approve this new role for students now. ${empOk?'':'Not available because the employer is not approved yet. The role will be saved as Pending.'}</span></label>`:''}
 <label class="wz-ck"><input type="checkbox" id="wz-confirm" ${blocked?'disabled':''}> <span>I have checked this configuration and approve activating it.</span></label>`;
}
function wzRender(){
 const v=$('#wz-root');if(!v)return;
 const body=[wzBodyProgram,wzBodyElig,wzBodyOpps,wzBodyReview][W.step]();
 const act=W.st.draft?.status==='Active';
 v.innerHTML=`${act?`<p class="callout ok">${icon('check-circle')}<span>Last activated ${fmtStamp(W.st.draft.activated_at)} by ${esc(W.st.draft.updated_by||'a Manager')}. Edits stay in draft until you activate again.</span></p>`:''}${wzStepper()}
 <section class="wz-panel" aria-labelledby="wz-title"><div class="wz-top"><h2 id="wz-title" tabindex="-1">Step ${W.step+1} of 4: ${WZ[W.step][1]}</h2><span class="small muted" id="wz-saved" aria-live="polite"></span></div>
 <div class="wz-miss" id="wz-miss" role="alert" hidden></div>${body}
 <div class="wz-foot"><button class="btn" id="wz-back" ${W.step===0?'disabled':''}>Back</button><span class="grow"></span><button class="btn" id="wz-save">Save draft</button>${W.step<3?'<button class="btn primary" id="wz-next">Continue</button>':'<button class="btn primary" id="wz-go" disabled>Activate program</button>'}</div></section>`;
 wzStatus();wzPaint();wzWire();
}
function wzWire(){
 $$('.wz-step').forEach(b=>b.onclick=()=>wzGo(+b.dataset.step));
 $$('[data-edit]').forEach(b=>b.onclick=()=>wzGo(+b.dataset.edit,false));
 const dirtyChange=async()=>{wzCollect();await wzReview();wzPaint()};
 $$('[data-k]').forEach(el=>el.addEventListener('change',dirtyChange));
 $$('input[name=wz-mode]').forEach(r=>r.onchange=async()=>{wzCollect();W.d.opportunity.mode=r.value;await wzSave(true);await wzReview();wzRender();$('input[name=wz-mode]:checked')?.focus()});
 const st=$('#wz-start');if(st)st.onchange=async()=>{if(!st.value)return;const [c,h]=st.value.split('|');try{const s=await api('/campus/setup/seed?course_code='+encodeURIComponent(c)+'&entry_cohort='+encodeURIComponent(h));W.d=s;await wzReview();wzRender();toast('Filled from the approved rule for '+c+'. Check each step.')}catch(e){toast(e.message,true)}};
 $('#wz-back')?.addEventListener('click',()=>wzGo(W.step-1));
 $('#wz-save')?.addEventListener('click',async()=>{await wzSave(false);await wzReview();wzPaint()});
 $('#wz-next')?.addEventListener('click',async()=>{wzCollect();await wzReview();const mine=W.miss.filter(m=>m.step===WZ[W.step][0]);if(mine.length){W.show=true;wzPaint();await wzSave(true);const first=$('.wz-f.has-err input,.wz-f.has-err select,.wz-f.has-err textarea');first?.focus();toast('Fill in the required items to continue, or use Save draft to come back later.',true);return}W.show=false;await wzGo(W.step+1)});
 const ck=$('#wz-confirm'),go=$('#wz-go');
 if(ck&&go){ck.onchange=()=>{go.disabled=!ck.checked||W.miss.length>0};go.onclick=async()=>{go.disabled=true;try{wzCollect();const r=await api('/campus/setup/activate',{data:W.d,confirm:true,approve_opportunity:!!$('#wz-approve')?.checked});W.st=await api('/campus/setup/state');W.d=W.st.draft.data;wzDone(r.applied)}catch(e){toast(e.message,true);go.disabled=false}}}
}
function wzDone(applied){
 $('#wz-root').innerHTML=`<section class="wz-panel wz-done" aria-labelledby="wz-title"><h2 id="wz-title" tabindex="-1">${icon('check-circle')} Program Configuration is active</h2><ul>${applied.map(a=>`<li>${esc(a)}</li>`).join('')}</ul><p>Nothing else was changed. Your next steps:</p><div class="wz-next"><a class="btn primary" href="#/pipeline">Back to the Manager home</a><a class="btn" href="${hq({tab:'pre'})}">Prepare students</a><a class="btn" href="${hq({tab:'employers'})}">Manage employers</a><button class="btn quiet" id="wz-edit-again">Edit the configuration again</button></div></section>`;
 $('#wz-title').focus();$('#wz-edit-again').onclick=async()=>{W.step=0;await wzReview();wzRender()};
}
viewSetup=async function(view,rest){
 const key=rest&&rest[0];
 if(key&&key!=='guide'&&key!=='start'){return legacyViewSetup(view,rest)}
 view.innerHTML=pageHead({crumbs:[{label:'Manager home',href:'#/pipeline'},{label:'Program Configuration'}],title:'Program Configuration',lead:'Four short steps. Nothing changes until you activate on the last step. You can save a draft and come back.',actions:`<a class="btn" href="#/setup/advanced">${icon('settings','sm')}Advanced settings</a>`})+loading('Loading the configuration…')+'<div id="wz-root"></div>';
 try{W.st=await api('/campus/setup/state')}catch(e){view.innerHTML=pageHead({title:'Program Configuration'})+emptyState('Program Configuration is available to the ARISE Manager',e.message);return}
 W.d=W.st.draft?.data||JSON.parse(JSON.stringify({program:W.st.seed.program,eligibility:W.st.seed.eligibility,opportunity:W.st.seed.opportunity}));
 W.step=W.st.draft&&W.st.draft.status==='Draft'?W.st.draft.step:0;W.show=false;W.savedAt=W.st.draft?.status==='Draft'?W.st.draft.updated_at:'';
 await wzReview();$('.loading',view)?.remove();
 const note=W.st.draft&&W.st.draft.status==='Draft'?`<p class="callout">${icon('clock')}<span>Resuming your saved draft from ${fmtStamp(W.st.draft.updated_at)}. <button class="linkbtn" id="wz-discard">Discard draft and start again</button></span></p>`:'';
 $('#wz-root').insertAdjacentHTML('beforebegin',note);$('#wz-discard')&&($('#wz-discard').onclick=async()=>{if(!confirm('Discard this draft? The live program is not changed.'))return;await api('/campus/setup/discard',{});viewSetup(view,rest)});
 wzRender();
};
