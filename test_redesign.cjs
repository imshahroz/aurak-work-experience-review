/* Regression for the new role entrance and transcript-derived lesson cards. */
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const guides=fs.readFileSync('static/readiness-guides.js','utf8');
const ctx=vm.createContext({sessionStorage:{getItem(){return null},setItem(){}},document:{},console});
vm.runInContext(guides+'\n'+fs.readFileSync('static/lesson-ui.js','utf8')+'\nthis.renderLesson=lessonCards;',ctx);
for(let n=1;n<=5;n++){
 const html=ctx.renderLesson(n,x=>String(x).replaceAll('<','&lt;'));
 assert.equal((html.match(/class="lesson-card"/g)||[]).length,5);
 assert(!html.includes('<video'));
}
const s=fs.readFileSync('static/model.js','utf8');
assert(s.includes("name:'Internship Opportunities'"));
assert(s.includes("name:'Progress'"));
assert(s.includes("name:'Completion Procedure'"));
const app=fs.readFileSync('static/app.js','utf8');
const select=(app.match(/\['(?:Student|ACSD Manager|Academic supervisor|Site supervisor|ACSD Staff)'/g)||[]);
assert(select.length>=5);
assert(app.includes("location.replace('#/welcome')"));
assert(app.includes("if(name==='welcome')viewRoleWelcome(view)"));
assert(app.includes('welcome-layout')&&app.includes('welcome-destination'));
assert(app.includes('partners-section')&&app.includes('partners.map(partnerCard)'));
assert(app.includes('id="show-partners"')&&app.includes('class="welcome-photo"'));
assert(fs.readFileSync('static/index.html','utf8').includes('href="#/welcome?show=partners"'));
assert(!app.includes('Also recognized by AURAK'));
assert(app.includes('logoapi.sh/')&&app.includes('partner-wordmark'));
assert(!app.includes('partner-name'));
assert(app.includes('localPartnerLogos'));
const assets=fs.readdirSync('static/partner-logos').filter(x=>x.endsWith('.png'));
assert.equal(assets.length,28);
for(const name of assets) assert(fs.statSync('static/partner-logos/'+name).size>1000);
assert(app.includes('aurak-campus.png?v=0.21.2'));
assert(app.includes("document.body.classList.toggle('portal-welcome'"));
assert(fs.readFileSync('static/index.html','utf8').includes('class="welcome-brand"'));
assert(fs.existsSync('static/aurak-campus.png'));
assert(fs.readFileSync('static/index.html','utf8').includes('src="/static/lesson-ui.js"'));
console.log('PASS: five role entry options, renamed journey stages, five interactive lesson guides and no embedded videos.');
