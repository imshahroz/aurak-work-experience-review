'use strict';
let studentPage='career', studentReadiness=null;

function studentNav(page){
 return '<nav class="student-nav" aria-label="Student workspace">'+[
  ['career','Career Preparation'],['progress','Internship Progress']
 ].map(([key,label])=>'<button data-student-page="'+key+'"'+(page===key?' aria-current="page"':'')+'>'+label+'</button>').join('')+'</nav>';
}

function career(){
 const tasks=home.tasks.filter(t=>t.stage.startsWith('01'));
 const forms=tasks.filter(t=>!/^SKILL[1-5]$/.test(t.code));
 const modules=studentReadiness?.modules||[];
 const passed=modules.filter(m=>m.passed).length;
 const next=modules.find(m=>!m.passed&&!m.locked);
 const certificate=studentReadiness?.certificate;
 const corrected=tasks.find(t=>t.state==='Returned for Correction');
 const pending=tasks.filter(t=>t.state==='Pending Verification').length;
 const approved=tasks.filter(t=>t.state==='Approved').length;
 const formAction=t=>t.state==='Returned for Correction'?'Fix and resubmit':t.state==='Draft'?'Continue form':['Approved','Pending Verification'].includes(t.state)?'View form':'Open form';
 const formLink=t=>'<button data-open="'+e(t.code)+'" data-p="'+t.pid+'" aria-label="'+e(formAction(t)+': '+t.title)+'">'+formAction(t)+'</button>';
 const caseSelector=me.demo?'<div><label for="cases">Choose a case</label><select id="cases">'+me.cases.map(k=>'<option value="'+k.id+'" '+(k.id==cid?'selected':'')+'>'+e(k.sid+' · '+(caseNames[k.sid]||k.course))+'</option>').join('')+'</select></div>':'';
 main.innerHTML=studentNav('career')+
 '<div class="journey-head"><div><span class="kicker">Student · '+e(home.case.sid)+'</span><h1>Career Preparation</h1><p>'+e(home.case.program)+' · '+e(home.case.course)+' · '+e(home.case.term)+'</p></div>'+caseSelector+'</div>'+
 '<section class="career-intro"><div><h2>Get ready for your internship</h2><p>Complete the training modules and submit your preparation forms here. Use Internship Progress to follow the placement and later stages.</p><p>'+tag(home.eligibility.status||'Eligibility pending')+(home.eligibility.status==='Not eligible'?' '+e((home.eligibility.reasons||[]).join('; ')):'')+'</p></div><div class="career-counts"><strong>'+(studentReadiness?passed+' of 5':'—')+'</strong><span>modules passed</span><strong>'+approved+' of '+tasks.length+'</strong><span>requirements verified'+(pending?' · '+pending+' in review':'')+'</span></div></section>'+
 (corrected?'<p class="career-alert"><strong>Action needed:</strong> '+e(corrected.title)+' was returned. Open it to see the reviewer’s note.</p>':'')+
 '<div class="career-grid">'+
 card('Training modules','<p>Explore the interactive lesson, practise the topic and pass each quiz to unlock the next module.</p>'+
  (next?'<p><button class="primary" data-open="SKILL'+next.number+'" data-p="0">'+(next.attempts?'Retry':'Start')+' module '+next.number+'</button></p>':'')+
  (certificate?'<p><a class="btn" href="/readiness/'+cid+'/certificate" target="_blank" rel="noopener">View completion certificate</a></p>':'')+
  (modules.length?'<ol class="career-list">'+modules.map(m=>'<li class="item"><div><strong>'+e(m.title)+'</strong><br><small>'+e(m.passed?'Passed'+(m.best!=null?' · Best score '+m.best+'/5':''):m.locked?'Pass the previous module first':m.attempts?'Ready to retry':'Available')+'</small><br>'+tag(tasks.find(t=>t.code==='SKILL'+m.number)?.state||'Not Started')+'</div><button data-open="SKILL'+m.number+'" data-p="0" aria-label="'+e((m.passed?'Review ':'Open ')+m.title)+'" '+(m.locked?'disabled':'')+'>'+(m.passed?'Lesson & evidence':m.locked?'Locked':'Open lesson')+'</button></li>').join('')+'</ol>':'<p class="muted">Module progress is unavailable right now.</p><button data-readiness>Open training modules</button>'))+
 card('Forms and documents','<p>Open a form to complete it, upload supporting documents, or check its review status.</p>'+
  (forms.length?'<ul class="career-list">'+forms.map(t=>'<li class="item"><div><strong>'+e(t.title)+'</strong><br>'+tag(t.state)+(t.state==='Pending Verification'&&t.responsible?' <small>With '+e(t.responsible)+'</small>':'')+'</div>'+formLink(t)+'</li>').join('')+'</ul>':'<p>No preparation forms are listed for this case.</p>'))+
 '</div>';
 if(me.demo)$('cases').onchange=async ev=>{cid=Number(ev.target.value);await start()};
}
