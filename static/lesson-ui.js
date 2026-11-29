'use strict';
/* Module pages: the lesson is walked one section at a time, then the knowledge check is answered
   one question at a time. The words are the approved training material, unchanged. Nothing here
   reveals a correct answer before the attempt is submitted, as the training settings require.
   Practice notes stay in the browser tab and are never submitted as internship evidence. */

const PRACTICE_PROMPTS={
  1:'Name a role you want to explore, one strength you can demonstrate, and a SMART goal.',
  2:'Write your three priorities for tomorrow and one respectful question for your supervisor.',
  3:'Describe a safe way to check a chart or AI-generated claim before using it at work.',
  4:'Describe one improvement you could measure and who must approve it.',
  5:'Draft one accurate CV bullet and a short situation–task–action–result story.'
};

/* The lesson arrives as heading, paragraph, heading, paragraph. Pair them up. */
function lessonSteps(lesson){
 const out=[];
 for(let i=0;i<lesson.length;i++){
  if(/^\d+\.\s/.test(lesson[i])) out.push({head:lesson[i].replace(/^\d+\.\s*/,''),body:lesson[i+1]||''}),i++;
  else if(out.length) out[out.length-1].body+=' '+lesson[i];
  else out.push({head:'',body:lesson[i]});
 }
 return out;
}

function lessonStepper(n,m,escape){
 const steps=lessonSteps(m.lesson);
 const dots=steps.map((s,i)=>`<button type="button" class="ls-dot${i?'':' on'}" data-go="${i}" aria-label="Section ${i+1}: ${escape(s.head)}"><span>${i+1}</span></button>`).join('');
 const panels=steps.map((s,i)=>`<article class="ls-step${i?'':' on'}" data-step="${i}" ${i?'hidden':''} tabindex="-1">
   <p class="ls-count">Section ${i+1} of ${steps.length}</p><h3>${escape(s.head)}</h3><p class="ls-body">${escape(s.body)}</p>
   ${i===steps.length-1?`<div class="ls-reflect"><h4>${escape('Reflection exercise')}</h4><p>${escape(m.reflection)}</p></div>`:''}
  </article>`).join('');
 return `<section class="card lesson-journey" id="lesson">
  <div class="card-head"><div><div class="eyebrow">The lesson</div><h2>Work through it one section at a time</h2></div></div>
  <div class="ls-rail" role="group" aria-label="Lesson sections">${dots}</div>
  <div class="ls-panels" aria-live="polite">${panels}</div>
  <div class="ls-nav"><button type="button" class="btn" id="ls-back" disabled>${icon('arrow-right','sm')}Back</button>
   <span class="ls-prog" id="ls-prog">1 of ${steps.length}</span>
   <button type="button" class="btn primary" id="ls-next">Next ${icon('arrow-right','sm')}</button></div>
 </section>`;
}

function practiceCard(n,escape){
 return `<section class="card practice-card"><div class="eyebrow">Try it yourself · optional practice</div><h2>Put the lesson into action</h2><p>${escape(PRACTICE_PROMPTS[n])}</p><label for="practice-note">Your notes</label><textarea id="practice-note" rows="4" placeholder="Write your thoughts here…"></textarea><p id="practice-state" class="small muted" role="status">Notes are saved only in this browser tab. They are not submitted or verified.</p></section>`;
}

function bindLessonPractice(n,cid,root=document){
 const box=root.querySelector('#practice-note');if(!box)return;
 const key=`aurak-practice-${cid}-${n}`;
 box.value=sessionStorage.getItem(key)||'';
 box.addEventListener('input',()=>{sessionStorage.setItem(key,box.value);root.querySelector('#practice-state').textContent='Practice note saved in this browser tab. Submit actual evidence separately.'});
}

/* Walking the lesson. The last Next hands the student to the knowledge check. */
function bindLessonStepper(root=document){
 const panels=[...root.querySelectorAll('.ls-step')];if(!panels.length)return;
 const dots=[...root.querySelectorAll('.ls-dot')],back=root.querySelector('#ls-back'),next=root.querySelector('#ls-next'),prog=root.querySelector('#ls-prog');
 let at=0;
 const show=(i,focus)=>{
  at=Math.max(0,Math.min(panels.length-1,i));
  panels.forEach((p,k)=>{p.hidden=k!==at;p.classList.toggle('on',k===at)});
  dots.forEach((d,k)=>{d.classList.toggle('on',k===at);d.classList.toggle('seen',k<at)});
  back.disabled=at===0;
  prog.textContent=(at+1)+' of '+panels.length;
  next.innerHTML=at===panels.length-1?'Go to the knowledge check '+icon('arrow-right','sm'):'Next '+icon('arrow-right','sm');
  if(focus)panels[at].focus();
 };
 back.onclick=()=>show(at-1,true);
 next.onclick=()=>{
  if(at<panels.length-1)return show(at+1,true);
  const q=root.querySelector('#quiz-card');
  if(q){q.scrollIntoView({behavior:'smooth',block:'start'});root.querySelector('#quiz-begin')?.focus()}
 };
 dots.forEach(d=>d.onclick=()=>show(+d.dataset.go,true));
 show(0,false);
}

/* One question at a time, with a review before submitting. No answer is revealed until after. */
function bindQuizFlow(root=document){
 const form=root.querySelector('#quiz');if(!form)return;
 const qs=[...form.querySelectorAll('fieldset.q')];if(!qs.length)return;
 const bar=form.querySelector('#q-prog'),back=form.querySelector('#q-back'),next=form.querySelector('#q-next'),
       submit=form.querySelector('button[type=submit]'),warn=form.querySelector('#q-warn');
 let at=0;
 const answered=i=>!!qs[i].querySelector('input:checked');
 const show=i=>{
  at=Math.max(0,Math.min(qs.length-1,i));
  qs.forEach((q,k)=>{q.hidden=k!==at});
  bar.textContent='Question '+(at+1)+' of '+qs.length;
  bar.style.setProperty('--q-fill',((at+1)/qs.length*100)+'%');
  back.disabled=at===0;
  const last=at===qs.length-1;
  next.hidden=last;submit.hidden=!last;
  submit.disabled=last&&qs.some((_,k)=>!answered(k));
  warn.textContent='';
  qs[at].querySelector('input')?.focus();
 };
 form.addEventListener('change',()=>{submit.disabled=qs.some((_,k)=>!answered(k));warn.textContent=''});
 back.onclick=()=>show(at-1);
 next.onclick=()=>{
  if(!answered(at)){warn.textContent='Choose an answer to continue.';return}
  show(at+1);
 };
 show(0);
}
