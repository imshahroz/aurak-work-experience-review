'use strict';
async function openReadiness(n){
 const url='/readiness/'+cid,summary=await api(url),count=summary.modules.filter(m=>m.passed).length;
 const cert=summary.certificate?'<p><a href="'+url+'/certificate" target="_blank" rel="noopener">Open certificate of completion</a></p>':'<p class="muted">The certificate unlocks after you pass all five modules.</p>';
 const nav='<h2>Internship Readiness</h2><p><strong>'+count+' of 5 modules passed</strong> · Explore the lesson cards, read each lesson, and score at least 4 out of 5. If you do not pass, review the feedback and try again.</p>'+cert;
 if(!n||summary.modules[n-1]?.locked){
  modal(nav+summary.modules.map(m=>'<div class="item"><div><b>'+m.number+'. '+e(m.title)+'</b><br><small>'+(m.passed?'Passed':m.locked?'Locked · pass the previous module first':m.attempts?'Try again':'Ready to start')+(m.attempts?' · '+m.attempts+' attempt(s) · best '+m.best+'/5':'')+'</small></div><button data-lesson="'+m.number+'" '+(m.locked?'disabled':'')+'>'+ (m.passed?'Review':'Open lesson')+'</button></div>').join(''));
 }else{
  const m=await api(url+'/lesson/'+n),previous=m.history.length?'<details '+(!m.passed?'open':'')+'><summary>Quiz results · latest score '+m.history[0].score+'/5</summary><ol>'+m.feedback.map((r,i)=>'<li><b>'+e(m.questions[i].prompt)+'</b><br>Your answer: '+e(m.questions[i].options[r.selected])+'<br>Correct answer: '+e(m.questions[i].options[r.correct])+'<br>'+e(r.explanation)+'</li>').join('')+'</ol><h4>Attempt history</h4><ul>'+m.history.map(a=>'<li>'+e(a.attempted_at)+' · '+a.score+'/5</li>').join('')+'</ul></details>':'';
  const interactive=lessonCards(n,e)+(me.role==='Student'?practiceCard(n,e):'');
  modal('<p><button data-lesson="0">← All five modules</button></p><span class="kicker">Module '+n+' of 5</span><h2>'+e(m.title)+'</h2><p>'+e(m.outcome)+'</p>'+previous+interactive+'<h3>Reading lesson</h3>'+m.lesson.map((line,i)=>i%2===0&&/^\d\./.test(line)?'<h4>'+e(line)+'</h4>':'<p>'+e(line)+'</p>').join('')+'<h3>Reflection</h3><p>'+e(m.reflection)+'</p>'+(m.can_submit?'<button id="begin-readiness">'+(m.history.length?'Retake quiz':'Start quiz')+'</button><form id="readiness-quiz" hidden><h3>Knowledge check</h3>'+m.questions.map((q,i)=>'<fieldset><legend>'+ (i+1)+'. '+e(q.prompt)+'</legend>'+q.options.map((o,j)=>'<label class="quiz-option"><input type="radio" required name="q'+i+'" value="'+j+'"> '+e(o)+'</label>').join('')+'</fieldset>').join('')+'<button class="primary" type="submit">Submit quiz</button></form>':m.passed?'<p><strong>Quiz passed.</strong> Your preparation record still needs manager verification.</p><button id="module-evidence">Open evidence and verification form</button> '+(n<5?'<button class="primary" data-lesson="'+(n+1)+'">Open next module</button>':cert):'<p>Switch to Student to attempt this quiz.</p>'));
  if(me.role==='Student')bindLessonPractice(n,cid,inside);
  if($('module-evidence'))$('module-evidence').onclick=()=>evidenceForm('SKILL'+n,0).catch(ex=>error(ex.message));
  if(m.can_submit){
   $('begin-readiness').onclick=()=>{$('readiness-quiz').hidden=false;$('begin-readiness').hidden=true;$('readiness-quiz').querySelector('input').focus()};
   $('readiness-quiz').onsubmit=async ev=>{
    ev.preventDefault();const button=ev.submitter;button.disabled=true;
    try{const fd=new FormData(ev.target),answers=m.questions.map((_,i)=>Number(fd.get('q'+i)));const r=await api(url+'/lesson/'+n,{token:m.token,answers});say(r.passed?'Passed · '+r.score+'/5':'Score '+r.score+'/5 · review the feedback and try again');await openReadiness(n)}catch(ex){error(ex.message);button.disabled=false}
   };
  }
 }
 for(const b of inside.querySelectorAll('[data-lesson]'))b.onclick=()=>openReadiness(Number(b.dataset.lesson)).catch(ex=>error(ex.message));
}
