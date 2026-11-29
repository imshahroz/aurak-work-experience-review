'use strict';
/* Router and chrome. Routes are hash based so the browser Back button returns to the same filtered list. */
const NAV={
 'Student':[['journey','My journey','home'],['training','Training modules','book'],['forms','My forms','file'],['support','FAQs & support','help']],
 'ARISE Manager':[['pipeline','Manager home','home'],['operations','Operations dashboard','dashboard'],['setup','Program Configuration','settings'],['queue','Review queue','check-circle'],['students','Students','users'],['placements','Work experience opportunities','briefcase'],['records','All records','list']],
 'ARISE Staff':[['operations','Operations','dashboard'],['students','Students','users'],['records','All records','list']],
 other:[['work','My work','home'],['records','Records','list']]
};
const navFor=role=>NAV[role]||NAV.other;
const ALLOWED={
 'Student':['journey','training','forms','support','record'],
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
 const navKey=name==='record'?({pipeline:'pipeline',employers:'pipeline',syllabus:'pipeline',operations:'operations',queue:'queue',students:'students',records:'records',work:'work',journey:'journey',forms:'forms',training:'training'}[r.params.get('from')]||roleHome(role)):name;
 drawNav(navKey);
 $('#where').textContent=role+' workspace';
 const titles={welcome:'Choose your role',pipeline:'Manager home',employers:'Employer record',syllabus:'INT 101 syllabus',operations:'ARISE Operations',queue:'Review queue',students:'Students',placements:'Internship Opportunities',records:'Records',setup:'Program Configuration',journey:'My journey',training:'Training modules',forms:'My forms',support:'FAQs & support',work:'My work',record:'Record'};
 document.title=(titles[name]||'Internship System')+' · AURAK Internship System';
 try{
  if(name==='operations'){
   view.hidden=true;host.hidden=false;await showOps(r.params);
   scrollTo(0,scrollMem.operations??0);return;
  }
  host.hidden=true;view.hidden=false;view.innerHTML=loading();
  if(name==='welcome')viewRoleWelcome(view);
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
  if(name==='welcome'&&r.params.get('show')==='partners')requestAnimationFrame(()=>$('#partners-title')?.scrollIntoView({block:'start'}));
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
 const roles=[['Student','user'],['ARISE Manager','check-circle'],['Academic supervisor','book'],['Training Entity Supervisor','briefcase'],['ARISE Staff','users']];
 const destinations=[
  ['Student journey','Follow your five stages and see what to do next.','Student','home'],
  ['ARISE Operations','See preparation, placements and cases needing action.','ARISE Manager','dashboard'],
  ['Career preparation','Explore interactive lessons and submit evidence.','Student','book'],
  ['Academic supervision','Review reports, site visits and final assessment.','Academic supervisor','file'],
  ['Site supervision','Confirm attendance, activities and evaluations.','Training Entity Supervisor','briefcase'],
  ['ARISE coordination','Track student records and programme operations.','ARISE Staff','users']
 ];
 const journey=['Eligibility','Preparation','Placement','Internship','Completion'];
 view.innerHTML=`<section class="stage" aria-labelledby="page-title"><div class="welcome-scene"><img class="welcome-photo" src="/static/aurak-campus.png?v=1.17.0" alt="AURAK campus and landscaped grounds"></div><div class="stage-grid" aria-hidden="true"></div><div class="stage-inner"><div class="welcome-layout"><div class="welcome-intro"><p class="stage-mark">AURAK Internship System</p><h1 id="page-title" tabindex="-1">Work experience, governed with clarity.</h1><p class="stage-lead">One authoritative view of how students prepare, place and complete their internships, from the first eligibility check to administrative closeout.</p><p class="stage-tagline">Life-Changing Education. Global Impact.</p><div class="stage-actions"><button type="button" id="show-partners" class="stage-link">View partners ${icon('arrow-right','sm')}</button></div></div><section class="welcome-feature" id="welcome-access" aria-labelledby="welcome-title"><h2 id="welcome-title">Access the portal</h2><p class="welcome-hint">Sign in with your university account, or open a workspace to review the program.</p><button type="button" id="sso-btn" class="btn primary sso-btn">Continue with AURAK single sign-on ${icon('arrow-right','sm')}</button><p id="sso-status" class="sso-note" role="status" aria-live="polite"></p><div class="welcome-divider"><span>Open a workspace as</span></div><div class="welcome-roles">${roles.map(([role,ic])=>`<button type="button" class="welcome-role" data-select-role="${esc(role)}" aria-label="Explore as ${esc(role)}"><span class="welcome-role-icon">${icon(ic)}</span><span>${esc(role.replace(' supervisor',' Supervisor'))}</span>${icon('arrow-right','sm')}</button>`).join('')}</div><div class="welcome-help"><strong>Need a starting point?</strong><p>Choose <b>Student</b> to follow one case, then switch to <b>ARISE Manager</b> to review its submissions. This is a local prototype with dummy records and simulated notifications.</p></div></section></div><ol class="stage-journey" aria-label="The student journey">${journey.map(j=>`<li>${esc(j)}</li>`).join('')}</ol></div></section><div class="welcome-body"><section class="welcome-purpose" aria-labelledby="purpose-title"><div class="sec-head"><h2 id="purpose-title">Vision and mission</h2><p>The purpose behind every placement.</p></div><p class="purpose-tagline">Life-Changing Education. Global Impact.</p><div class="purpose-grid"><article><h3>Vision</h3><p>To be a globally recognized university shaping future-ready generations through education excellence, innovation, and lifelong learning for societal impact.</p></article><article><h3>Mission</h3><p>To prepare future leaders through transformational, student-centered education that bridges academia and industry, advancing research and innovation to drive lasting societal impact.</p></article></div></section><section class="welcome-sec" aria-labelledby="ws-title"><div class="sec-head"><h2 id="ws-title">Workspaces</h2><p>Each role opens its own working view of the same program records.</p></div><div class="welcome-destinations" role="group" aria-label="Explore portal workspaces">${destinations.map(([title,description,role,ic])=>`<button type="button" class="welcome-destination" data-select-role="${esc(role)}" aria-label="Open ${esc(title)} as ${esc(role)}"><span class="welcome-destination-icon">${icon(ic)}</span><strong>${esc(title)}</strong><span class="welcome-description">${esc(description)}</span><span class="welcome-destination-link">Open workspace ${icon('arrow-right','sm')}</span></button>`).join('')}</div></section><section class="president" aria-labelledby="president-title"><figure class="president-portrait"><img src="/static/president.jpg" alt="Portrait of Prof. Bassam Alameddine, President of AURAK" loading="lazy"><figcaption><strong>Prof. Bassam Alameddine</strong><span>President, American University of Ras Al Khaimah</span></figcaption></figure><div class="president-copy"><p class="president-kicker">A message from the President</p><h2 id="president-title" class="visually-hidden">Message from the President on employability and jobs</h2><blockquote class="president-quote primary"><p>“Workforce readiness and societal impact belong within the same educational mission.”</p></blockquote><blockquote class="president-quote secondary"><p>On preparing graduates for jobs that don’t yet exist through adaptability, relevance, and future-focused learning.</p></blockquote><a class="press" href="https://gulfnews.com/opinion/op-eds/beyond-the-degree-building-partnerships-for-workforce-readiness-and-social-impact-1.500734624" target="_blank" rel="noopener noreferrer" aria-label="Read Prof. Bassam Alameddine’s op-ed in Gulf News (opens in a new tab)"><span class="press-logo"><img src="/static/gulfnews-logo.png" alt="Gulf News"></span><span class="press-text"><small>Op-ed in Gulf News · 7 November 2026</small><strong>Beyond the degree: Building partnerships for workforce readiness and social impact</strong></span><span class="press-go" aria-hidden="true">${icon('arrow-right','sm')}</span></a></div></section><section class="partners-section" aria-labelledby="partners-title"><div class="partners-heading sec-head"><h2 id="partners-title">Our partners</h2><p>Organizations that host and support AURAK students.</p></div><div class="partner-grid">${partners.map(partnerCard).join('')}</div></section><section class="lp-faq" aria-labelledby="lp-faq-title"><div class="lp-faq-intro"><h2 id="lp-faq-title">Frequently asked questions</h2><p>The basics, in a few lines.</p></div><div class="lp-faq-list"><details class="lp-faq-item"><summary>What is the AURAK Internship System?</summary><p>One place where students, supervisors and the ARISE team follow an internship from the first eligibility check through to completion.</p></details><details class="lp-faq-item"><summary>Who can use it?</summary><p>Students, ARISE managers and staff, academic supervisors and Training Entity Supervisors. Each role opens its own workspace over the same program records.</p></details><details class="lp-faq-item"><summary>How do I get started?</summary><p>Choose your role under Access the portal. Students begin on My journey, which always shows the next step to take.</p></details><details class="lp-faq-item"><summary>How many stages are there?</summary><p>Five, running from eligibility to completion. Each stage lists what is required, who reviews it and what is still outstanding.</p></details><details class="lp-faq-item"><summary>Is the information on this page real?</summary><p>No. This is a local prototype that uses dummy records and simulated notifications, so nothing here affects a real student file.</p></details><details class="lp-faq-item"><summary>Where can I find more detailed answers?</summary><p>Open the Student workspace and choose FAQs & support for answers based on the AURAK Work Experience Manual, or contact the ARISE team.</p></details></div></section><section class="accr" aria-labelledby="accr-title"><div class="sec-head"><h2 id="accr-title">Accreditations and affiliations</h2><p>Institutional and programme recognitions held by AURAK.</p></div><ul class="accr-grid"><li class="accr-card accr-caa"><span class="accr-logo"><img src="/static/accreditations/caa.png" alt="CAA, Commission for Academic Accreditation" loading="lazy"></span><span class="accr-name">Commission for Academic Accreditation, UAE</span></li><li class="accr-card accr-sacscoc"><span class="accr-logo"><img src="/static/accreditations/sacscoc.png" alt="SACSCOC accredited institution seal" loading="lazy"></span><span class="accr-name">Southern Association of Colleges and Schools Commission on Colleges</span></li><li class="accr-card accr-qaa"><span class="accr-logo"><img src="/static/accreditations/qaa.png" alt="QAA institution accredited badge" loading="lazy"></span><span class="accr-name">Quality Assurance Agency for Higher Education</span></li><li class="accr-card accr-abet"><span class="accr-logo"><img src="/static/accreditations/abet.png" alt="ABET" loading="lazy"></span><span class="accr-name">ABET accreditation</span></li><li class="accr-card accr-aacsb"><span class="accr-logo"><img src="/static/accreditations/aacsb.png" alt="AACSB accredited" loading="lazy"></span><span class="accr-name">Association to Advance Collegiate Schools of Business</span></li><li class="accr-card accr-acca"><span class="accr-logo"><img src="/static/accreditations/acca.png" alt="ACCA" loading="lazy"></span><span class="accr-name">Association of Chartered Certified Accountants</span></li><li class="accr-card accr-cfa"><span class="accr-logo"><img src="/static/accreditations/cfa.png" alt="CFA Institute University Affiliation Program" loading="lazy"></span><span class="accr-name">CFA Institute University Affiliation Program</span></li></ul></section><footer class="welcome-colophon">American University of Ras Al Khaimah · ARISE Work Experience Program · Local pilot with synthetic records</footer></div>`;
 $('#sso-btn').onclick=()=>{$('#sso-status').textContent='Single sign-on is simulated in this prototype. Choose a workspace below to continue.';$('.welcome-role',view)?.focus()};
 $('#show-partners').onclick=()=>$('#partners-title').scrollIntoView({behavior:'smooth',block:'start'});
 $$('[data-select-role]',view).forEach(btn=>btn.onclick=async()=>{
  btn.disabled=true;
  try{await setRole(btn.dataset.selectRole);S.cid=null;await loadQueue().catch(()=>{});drawRoleSwitch();location.hash='#/'+roleHome(S.me.role)}
  catch(ex){toast(ex.message,true);btn.disabled=false}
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
