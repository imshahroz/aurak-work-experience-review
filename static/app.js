'use strict';
/* Router and chrome. Routes are hash based so the browser Back button returns to the same filtered list. */
const NAV={
 'Student':[['dashboard','My Dashboard','dashboard'],['journey','My Internship Journey','home'],['opportunities','Find an Internship','briefcase'],['training','Career Preparation','book'],['forms','My Applications & Documents','file'],['dates','Important Dates','calendar'],['support','Help & Support','help']],
 'ARISE Manager':[['pipeline','Manager home','home'],['operations','Operations dashboard','dashboard'],['setup','Program Configuration','settings'],['queue','Review queue','check-circle'],['students','Students','users'],['placements','Work experience opportunities','briefcase'],['records','All records','list']],
 'ARISE Staff':[['operations','Operations','dashboard'],['students','Students','users'],['records','All records','list']],
 other:[['work','My work','home'],['records','Records','list']]
};
const navFor=role=>NAV[role]||NAV.other;
const ALLOWED={
 'Student':['dashboard','journey','opportunities','training','forms','dates','support','record'],
 'ARISE Manager':['pipeline','employers','syllabus','operations','queue','students','placements','records','setup','record','training'],
 'ARISE Staff':['operations','students','records','record','training'],
 other:['work','records','record','training']
};
const allowed=(role,name)=>(ALLOWED[role]||ALLOWED.other).includes(name);
const scrollMem={};

function parseHash(){
 const raw=location.hash.replace(/^#\/?/,''),[path,qs]=raw.split('?');
 const parts=path.split('/').filter(Boolean);
 return {name:parts[0]||'',rest:parts.slice(1),params:new URLSearchParams(qs||''),key:raw};
}
function updateNavCounts(){
 $$('#nav .count').forEach(c=>c.remove());
 const q=$('#nav a[data-route="queue"]');
 if(q&&S.queue.length)q.insertAdjacentHTML('beforeend',`<span class="count" aria-label="${S.queue.length} waiting">${S.queue.length}</span>`);
}
function drawNav(active){
 $('#nav').innerHTML=navFor(S.me.role).map(([k,l,ic])=>`<a href="#/${k}" data-route="${k}" ${k===active?'aria-current="page"':''}>${icon(ic)}<span>${l}</span></a>`).join('');
 updateNavCounts();
}
function drawRoleSwitch(){
 const sel=$('#role');
 sel.innerHTML=ROLES.map(r=>`<option ${r===S.me.role?'selected':''}>${esc(r)}</option>`).join('');
}
async function refreshChrome(){await loadMe();drawRoleSwitch();drawNav(parseHash().name);await loadQueue().catch(()=>{});updateNavCounts()}

function goBack(fallback){
 const f=fallback.replace(/^#\/?/,'').split('?')[0];
 if(S.prev&&S.prev.split('?')[0]===f)history.back();else location.hash=fallback;
}

async function route(){
 if(!S.me)return;
 const r=parseHash();let {name}=r;
 const role=S.me.role;
 if(!name){location.replace('#/welcome');return}
 if(name!=='welcome'&&!allowed(role,name)){const h='#/'+roleHome(role);if(location.hash!==h){location.replace(h);return}name=roleHome(role);r.name=name;r.rest=[]}
 const mk=k=>String(k).startsWith('operations')?'operations':k;
 scrollMem[mk(S.route)]=scrollY;
 S.prev=S.route;S.route=r.key;
 document.body.classList.toggle('portal-welcome',name==='welcome');
 document.body.classList.remove('nav-open');$('#menu').setAttribute('aria-expanded','false');
 const view=$('#view'),host=$('#ops-host');
 const navKey=name==='record'?({pipeline:'pipeline',employers:'pipeline',syllabus:'pipeline',operations:'operations',queue:'queue',students:'students',records:'records',work:'work',journey:'journey',forms:'forms',training:'training',dashboard:'dashboard',dates:'dates',opportunities:'opportunities'}[r.params.get('from')]||roleHome(role)):name;
 drawNav(navKey);
 $('#where').textContent=role+' workspace';
 const titles={welcome:'AURAK Internship Portal',dashboard:'My Dashboard',opportunities:'Find an Internship',dates:'Important Dates',pipeline:'Manager home',employers:'Employer record',syllabus:'INT 101 syllabus',operations:'ARISE Operations',queue:'Review queue',students:'Students',placements:'Internship Opportunities',records:'Records',setup:'Program Configuration',journey:'My Internship Journey',training:'Career Preparation',forms:'My Applications & Documents',support:'Help & Support',work:'My work',record:'Record'};
 document.title=(titles[name]||'Internship System')+' · AURAK Internship System';
 try{
  if(name==='operations'){
   view.hidden=true;host.hidden=false;await showOps(r.params);
   scrollTo(0,scrollMem.operations??0);return;
  }
  host.hidden=true;view.hidden=false;view.innerHTML=loading();
  if(name==='welcome')viewRoleWelcome(view);
  else if(name==='dashboard')await viewDashboard(view,r.params);
  else if(name==='dates')await viewDates(view);
  else if(name==='opportunities')await viewOpportunities(view);
  else if(name==='journey')await viewStudentJourney(view,r.params);
  else if(name==='pipeline')await viewPipeline(view,r.params);
  else if(name==='employers')await viewEmployer(view,decodeURIComponent(r.rest[0]||''));
  else if(name==='syllabus')await viewSyllabus(view);
  else if(name==='training')await viewTraining(view,+r.rest[0]||0,r.params);
  else if(name==='forms')await viewStudentForms(view,r.params);
  else if(name==='support')await viewSupport(view);
  else if(name==='queue')await viewQueue(view,r.rest);
  else if(name==='students')r.rest[0]?await viewCase(view,+r.rest[0]):await viewStudents(view,r.params);
  else if(name==='placements')await viewPlacements(view);
  else if(name==='records')await viewRecords(view,r.params);
  else if(name==='work')await viewWork(view);
  else if(name==='setup')viewSetup(view,r.rest);
  else if(name==='record')await viewRecord(view,r.rest,r.params);
  const back=scrollMem[mk(r.key)];
  if(back!=null&&S.prev!==r.key&&name!=='queue'){scrollTo(0,back)}else if(name!=='queue'){scrollTo(0,0);if(name!=='record')$('#page-title')?.focus({preventScroll:true})}
  if(r.params.get('go'))requestAnimationFrame(()=>document.getElementById('sec-'+r.params.get('go'))?.scrollIntoView({block:'start'}));
  if(name==='welcome'&&r.params.get('show')){const t={partners:'#partners-title',partner:'#partner-form',faq:'#faq-section'}[r.params.get('show')];if(t)requestAnimationFrame(()=>$(t)?.scrollIntoView({block:'start'}));}
 }catch(ex){
  if(ex.status===401){location.href='/workspace';return}
  view.innerHTML=pageHead({title:'Something went wrong'})+`<div class="callout bad" role="alert">${esc(ex.message)}</div><p style="margin-top:12px"><a class="btn" href="#/${roleHome(role)}">Back to home</a></p>`;
 }
}

async function boot(){
 icon_init();
 try{await loadMe()}catch{location.href='/workspace';return}
 await loadReqs();
 if(S.me.demo&&!location.hash)history.replaceState(null,'','#/welcome');
 drawRoleSwitch();await loadQueue().catch(()=>{});
 await route();
}
function viewRoleWelcome(view){
 const partnerList=[
  ['ADNOC','adnoc.ae'],['Ajman Bank','ajmanbank.ae'],['Al Tayer Group','altayer.com'],['Amazon','amazon.com'],
  ['DAMAC','damacproperties.com'],['du','du.ae'],['e&','eand.com'],['Emirates National Schools','ens.sch.ae'],
  ['Emirates NBD','emiratesnbd.com'],['Etihad Rail','etihadrail.ae'],['HCT','hct.ac.ae'],['HSBC','hsbc.ae'],
  ['IBM','ibm.com'],['Julphar','julphar.net'],['Mashreq','mashreq.com'],['Ministry of Civil Defence',''],
  ['Ministry of Education','moe.gov.ae'],['RAK Municipality','mun.rak.ae'],['RAK Police','rakpolice.gov.ae'],
  ['RAKBANK','rakbank.ae'],['RAKEZ','rakez.com'],['TDRA','tdra.gov.ae']
 ];
 const reportedPartners=[
  ['Baker Hughes','bakerhughes.com'],['Parsons','parsons.com'],['Halliburton','halliburton.com'],
  ['RAK Ports','rakports.ae'],['Wynn Al Marjan Island','wynnresorts.com'],['Radisson','radissonhotels.com'],
  ['RAK Innovation City','rakinnovationcity.com'],['Ras Al Khaimah Airport','rakairport.com']
 ];
 const localPartnerLogos={
  'ADNOC':'adnoc','Ajman Bank':'ajman-bank','Al Tayer Group':'al-tayer-group','Amazon':'amazon',
  'DAMAC':'damac','du':'du','e&':'e-and','Emirates National Schools':'emirates-national-schools',
  'Emirates NBD':'emirates-nbd','Etihad Rail':'etihad-rail','HCT':'hct','HSBC':'hsbc',
  'Ministry of Civil Defence':'civil-defence','Ministry of Education':'ministry-of-education',
  'RAK Municipality':'rak-municipality','RAK Police':'rak-police','RAKBANK':'rakbank',
  'RAKEZ':'rakez','TDRA':'tdra','Baker Hughes':'baker-hughes','IBM':'ibm',
  'Julphar':'julphar','Mashreq':'mashreq','Parsons':'parsons',
  'Halliburton':'halliburton','Wynn Al Marjan Island':'wynn-al-marjan',
  'Radisson':'radisson','Ras Al Khaimah Airport':'rak-airport'
 };
 const partners=[...partnerList,...reportedPartners];
 const partnerCard=([name,domain])=>{
  const src=localPartnerLogos[name]?`/static/partner-logos/${localPartnerLogos[name]}.png`:domain?`https://logoapi.sh/${encodeURIComponent(domain)}.svg?fallback=404`:'';
  const canvas=['Parsons','Halliburton','RAKBANK'].includes(name)?' partner-card--canvas':'';
  return `<div class="partner-card${canvas}" role="img" aria-label="${esc(name)} logo" title="${esc(name)}"><span class="partner-wordmark" aria-hidden="true">${esc(name)}</span>${src?`<img loading="lazy" decoding="async" src="${src}" alt="" onload="this.parentElement.classList.add('logo-loaded')" onerror="this.remove()">`:''}</div>`;
 };
 const staffRoles=[['ARISE Manager','check-circle','ARISE Manager'],['Academic supervisor','book','Academic Supervisor'],['ARISE Staff','users','ARISE Staff'],['Training Entity Supervisor','briefcase','Training Entity Supervisor']];
 const FAQ=[
  ['What is the AURAK Internship Portal?','One place where you apply, complete your preparation, find a placement and track every requirement through to completion.'],
  ['Who can use it?','Students, the ARISE team, academic supervisors and Training Entity Supervisors. Your Training Entity Supervisor signs in as an external user.'],
  ['How do I get started?','Sign in with your AURAK account. You land on My Dashboard, which shows your current phase, your next key date and what needs your attention.'],
  ['How long does preparation take?','Sixteen weeks before you register for the course. It carries no additional academic credits.'],
  ['Where do I find my deadlines?','Important Dates shows the published calendar for your course and term, together with the deadlines that apply to you.'],
  ['Who do I contact for help?','ARISE for deadlines, placements and evidence. Your academic advisor for eligibility. Both are under Help & Support.']
 ];
 const footer=`<footer class="site-foot"><div class="foot-grid">
  <div><h2>ARISE</h2><p>American University of Ras Al Khaimah</p><p class="muted">Supporting your journey from education to employment.</p></div>
  <div><h2>Quick Links</h2><ul class="foot-links"><li><a href="#/welcome?show=faq">Internship Guidelines</a></li><li><a href="#/welcome?show=faq">Important Dates</a></li><li><a href="#/welcome?show=faq">Frequently Asked Questions</a></li><li><a href="#/welcome?show=partner">Become a Partner</a></li></ul></div>
  <div><h2>Need Help?</h2><ul class="foot-links need"><li>${icon('file','sm')}<span>Contact ARISE<small>ARISE to confirm the published mailbox before launch</small></span></li><li>${icon('home','sm')}<span>Office Location<small>ARISE to confirm the office and campus building</small></span></li><li>${icon('clock','sm')}<span>Office Hours<small>ARISE to confirm the published opening hours</small></span></li><li>${icon('help','sm')}<span>Technical Support<small>ARISE to confirm the IT service desk route</small></span></li></ul></div>
 </div><div class="foot-bar"><span>&copy; 2026 American University of Ras Al Khaimah</span><span class="foot-legal">Privacy Policy · Accessibility · AURAK Website</span></div></footer>`;
 view.innerHTML=`<section class="hero-band" aria-labelledby="page-title"><img class="hero-photo" src="/static/aurak-campus.png?v=1.18.0" alt="AURAK campus and landscaped grounds">
 <div class="hero-inner">
  <div class="hero-copy">
   <div class="hero-brand"><img src="/static/aurak-logo.png" alt="American University of Ras Al Khaimah"><span>Work Experience Training</span></div>
   <p class="hero-kicker">Internship Portal</p>
   <h1 id="page-title" tabindex="-1">Start Your Internship Journey</h1>
   <p class="hero-lead">Find internship opportunities, complete your training requirements and track your progress, all in one place.</p>
   <p class="hero-tagline">Life-Changing Education. Global Impact.</p>
   <button type="button" id="show-partners" class="hero-link">View partners ${icon('arrow-right','sm')}</button>
  </div>
  <section class="access-card" id="welcome-access" aria-labelledby="welcome-title">
   <h2 id="welcome-title">Access Your Internship Portal</h2>
   <p class="access-lead">Sign in with your AURAK account to access your personalised dashboard and manage your internship journey.</p>
   <button type="button" id="sso-btn" class="btn primary sso-btn">${icon('user','sm')}Sign in with your AURAK account ${icon('arrow-right','sm')}</button>
   <p id="sso-status" class="sso-note" role="status" aria-live="polite"></p>
   <div class="access-divider"><span>Other Portal Access</span></div>
   <ul class="access-roles">${staffRoles.map(([role,ic,label])=>`<li><button type="button" data-select-role="${esc(role)}"><span class="ar-ic">${icon(ic,'sm')}</span><span class="ar-l">${esc(label)}</span>${role==='Training Entity Supervisor'?'<span class="ar-tag">External user</span>':''}${icon('arrow-right','sm')}</button></li>`).join('')}</ul>
   <p class="access-help">${icon('help','sm')}<a href="#/welcome?show=faq">Need help signing in?</a></p>
  </section>
 </div></section>
 <div class="welcome-body">
 <section class="welcome-purpose" aria-labelledby="purpose-title"><div class="sec-head"><h2 id="purpose-title">Vision and mission</h2><p>The purpose behind every placement.</p></div><p class="purpose-tagline">Life-Changing Education. Global Impact.</p><div class="purpose-grid"><article><h3>Vision</h3><p>To be a globally recognized university shaping future-ready generations through education excellence, innovation, and lifelong learning for societal impact.</p></article><article><h3>Mission</h3><p>To prepare future leaders through transformational, student-centered education that bridges academia and industry, advancing research and innovation to drive lasting societal impact.</p></article></div></section>
 <section class="president" aria-labelledby="president-title"><figure class="president-portrait"><img src="/static/president.jpg" alt="Portrait of Prof. Bassam Alameddine, President of AURAK" loading="lazy"><figcaption><strong>Prof. Bassam Alameddine</strong><span>President, American University of Ras Al Khaimah</span></figcaption></figure><div class="president-copy"><p class="president-kicker">A message from the President</p><h2 id="president-title" class="visually-hidden">Message from the President on employability and jobs</h2><blockquote class="president-quote primary"><p>&ldquo;Workforce readiness and societal impact belong within the same educational mission.&rdquo;</p></blockquote><blockquote class="president-quote secondary"><p>On preparing graduates for jobs that don&rsquo;t yet exist through adaptability, relevance, and future-focused learning.</p></blockquote><a class="press" href="https://gulfnews.com/opinion/op-eds/beyond-the-degree-building-partnerships-for-workforce-readiness-and-social-impact-1.500734624" target="_blank" rel="noopener noreferrer" aria-label="Read the op-ed in Gulf News (opens in a new tab)"><span class="press-logo"><img src="/static/gulfnews-logo.png" alt="Gulf News"></span><span class="press-text"><small>Op-ed in Gulf News &middot; 7 November 2026</small><strong>Beyond the degree: Building partnerships for workforce readiness and social impact</strong></span><span class="press-go" aria-hidden="true">${icon('arrow-right','sm')}</span></a></div></section>
 <section class="partners-section" aria-labelledby="partners-title"><div class="partners-heading sec-head"><h2 id="partners-title">Our partners</h2><p>Organizations that host and support AURAK students.</p></div><div class="partner-grid">${partners.map(partnerCard).join('')}</div></section>
 <section class="partner-cta" id="partner-form" aria-labelledby="partner-cta-title"><div class="pc-copy"><h2 id="partner-cta-title">Become an AURAK Partner</h2><p>Host an AURAK student, shape the skills your sector needs and meet graduates before they enter the market. Tell us about your organisation and the ARISE partnerships team will be in touch.</p></div>
  <form class="form pc-form" id="partner-enquiry" onsubmit="return false">
   <div class="pc-grid">
    <div class="field"><label for="pe-organisation">Organisation</label><input class="input" id="pe-organisation" type="text" autocomplete="organization"></div>
    <div class="field"><label for="pe-contact">Contact person</label><input class="input" id="pe-contact" type="text" autocomplete="name"></div>
    <div class="field"><label for="pe-email">Email</label><input class="input" id="pe-email" type="email" autocomplete="email"></div>
    <div class="field"><label for="pe-phone">Phone (optional)</label><input class="input" id="pe-phone" type="tel" autocomplete="tel"></div>
    <div class="field"><label for="pe-sector">Sector (optional)</label><input class="input" id="pe-sector" type="text"></div>
    <div class="field"><label for="pe-roles">Roles you could offer (optional)</label><input class="input" id="pe-roles" type="text"></div>
   </div>
   <div class="field"><label for="pe-notes">Anything else we should know (optional)</label><textarea id="pe-notes"></textarea></div>
   <p class="err" id="pe-err" role="alert"></p><p class="ok-note" id="pe-ok" role="status"></p>
   <div><button class="btn primary" type="submit">Send enquiry</button></div>
  </form></section>
 <section class="lp-faq" id="faq-section" aria-labelledby="lp-faq-title"><div class="lp-faq-intro"><h2 id="lp-faq-title">Frequently asked questions</h2></div><div class="lp-faq-list">${FAQ.map(([q,a])=>`<details class="lp-faq-item"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section>
 <section class="accr" aria-labelledby="accr-title"><div class="sec-head"><h2 id="accr-title">Accreditations and affiliations</h2><p>Institutional and programme recognitions held by AURAK.</p></div><ul class="accr-grid">${[['caa','CAA, Commission for Academic Accreditation','Commission for Academic Accreditation, UAE'],['sacscoc','SACSCOC accredited institution seal','Southern Association of Colleges and Schools Commission on Colleges'],['qaa','QAA institution accredited badge','Quality Assurance Agency for Higher Education'],['abet','ABET','ABET accreditation'],['aacsb','AACSB accredited','Association to Advance Collegiate Schools of Business'],['acca','ACCA','Association of Chartered Certified Accountants'],['cfa','CFA Institute University Affiliation Program','CFA Institute University Affiliation Program']].map(([k,alt,name])=>`<li class="accr-card accr-${k}"><span class="accr-logo"><img src="/static/accreditations/${k}.png" alt="${esc(alt)}" loading="lazy"></span><span class="accr-name">${esc(name)}</span></li>`).join('')}</ul></section>
 ${footer}</div>`;
 $('#sso-btn').onclick=()=>{
  $('#sso-status').innerHTML='<b>AURAK single sign-on is not connected in this pilot.</b> Until it is, use the prototype entry below to open a student account with synthetic records. <button type="button" class="linkbtn" data-select-role="Student">Continue as a student (prototype)</button>';
  bindRoleButtons();
  $('[data-select-role="Student"]',$('#sso-status'))?.focus();
 };
 $('#show-partners').onclick=()=>$('#partners-title').scrollIntoView({behavior:'smooth',block:'start'});
 function bindRoleButtons(){
  $$('[data-select-role]',view).forEach(btn=>btn.onclick=async()=>{
   btn.disabled=true;
   try{await setRole(btn.dataset.selectRole);S.cid=null;await loadQueue().catch(()=>{});drawRoleSwitch();location.hash='#/'+roleHome(S.me.role)}
   catch(ex){toast(ex.message,true);btn.disabled=false}
  });
 }
 bindRoleButtons();
 $('#partner-enquiry').addEventListener('submit',async ev=>{
  ev.preventDefault();
  const body=Object.fromEntries(['organisation','contact','email','phone','sector','roles','notes'].map(k=>[k,$('#pe-'+k).value]));
  try{const v=await api('/campus/partner-enquiry',body);$('#pe-err').textContent='';$('#pe-ok').textContent=v.message;
   ['organisation','contact','email','phone','sector','roles','notes'].forEach(k=>$('#pe-'+k).value='')}
  catch(ex){$('#pe-ok').textContent='';$('#pe-err').textContent=ex.message}
 });
}
function icon_init(){
 $('#menu').innerHTML=icon('menu');$('#dlg-x').innerHTML=icon('x');$('#proto-tools').innerHTML=icon('info');
 $('#menu').onclick=()=>{const o=document.body.classList.toggle('nav-open');$('#menu').setAttribute('aria-expanded',String(o))};
 $('#dlg-x').onclick=closeDialog;
 $('#proto-tools').onclick=protoTools;
 $('#role').onchange=async ev=>{
  try{await setRole(ev.target.value);S.cid=null;await loadQueue().catch(()=>{});drawNav('');const h='#/'+roleHome(S.me.role);if(location.hash===h)route();else location.hash=h}
  catch(ex){toast(ex.message,true)}
 };
 $('#dlg').addEventListener('click',e=>{if(e.target.id==='dlg')closeDialog()});
 document.addEventListener('click',e=>{
  const a=e.target.closest('a[data-back]');
  if(a&&!e.ctrlKey&&!e.metaKey){e.preventDefault();goBack(a.dataset.back)}
  if(document.body.classList.contains('nav-open')&&!e.target.closest('#side')&&!e.target.closest('#menu'))document.body.classList.remove('nav-open');
 });
 window.addEventListener('hashchange',route);
 window.addEventListener('message',ev=>{
  if(ev.origin!==location.origin||!ev.data)return;
  if(opsFrame&&ev.source===opsFrame.contentWindow)onOpsMessage(ev.data);
  const tool=$('#tool');if(tool&&ev.source===tool.contentWindow&&ev.data.type==='legacy-height')onToolHeight(ev.data);
 });
 if('scrollRestoration'in history)history.scrollRestoration='manual';
}
boot();
