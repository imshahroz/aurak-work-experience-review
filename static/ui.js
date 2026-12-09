'use strict';
/* Core helpers shared by every view. No framework: small functions that return HTML strings. */
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const ICONS={
 home:'M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
 dashboard:'M3 3h8v10H3zM13 3h8v6h-8zM13 11h8v10h-8zM3 15h8v6H3z',
 'check-circle':'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4L12 14l-3-3',
 users:'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
 briefcase:'M3 7h18v13H3zM8 7V4h8v3M3 13h18',
 book:'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5',
 file:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8',
 list:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
 settings:'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
 search:'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
 upload:'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
 download:'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
 alert:'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
 lock:'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
 clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
 calendar:'M3 5h18v16H3zM16 3v4M8 3v4M3 11h18',
 'chevron-right':'M9 18l6-6-6-6',
 'arrow-left':'M19 12H5M12 19l-7-7 7-7',
 'arrow-right':'M5 12h14M12 5l7 7-7 7',
 check:'M20 6L9 17l-5-5',
 circle:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
 menu:'M3 6h18M3 12h18M3 18h18',
 x:'M18 6L6 18M6 6l12 12',
 play:'M5 3l14 9-14 9z',
 award:'M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM8.2 13.9L7 23l5-3 5 3-1.2-9.1',
 refresh:'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15',
 info:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
 help:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
 external:'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3',
 bell:'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
 user:'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8'
};
const icon=(n,cls='')=>`<svg class="icon ${cls}" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;
document.body.insertAdjacentHTML('afterbegin','<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>'+
 Object.entries(ICONS).map(([k,d])=>`<symbol id="i-${k}" viewBox="0 0 24 24"><path d="${d}"/></symbol>`).join('')+'</defs></svg>');

/* Network */
async function api(url,data){
 const opt=data===undefined?{}:data instanceof FormData?{method:'POST',body:data}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)};
 const r=await fetch(url,opt);
 let v={};try{v=await r.json()}catch{}
 if(!r.ok){const d=v.detail;throw Object.assign(new Error(typeof d==='string'?d:'Please check your entries and try again.'),{status:r.status})}
 return v;
}

/* Feedback */
let toastTimer;
function toast(text,bad=false){const t=$('#toast');t.textContent=text;t.className=bad?'bad':'';clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.textContent=''},5200)}
function dialog(title,bodyHtml,footHtml=''){
 const d=$('#dlg');$('#dlg-title').textContent=title;$('#dlg-body').innerHTML=bodyHtml;$('#dlg-foot').innerHTML=footHtml;
 if(!d.open)d.showModal();return d;
}
const closeDialog=()=>{const d=$('#dlg');if(d.open)d.close()};

/* Dates and counts */
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function fmtDate(iso){if(!iso)return '';const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(iso);return m?(+m[3])+' '+MONTHS[+m[2]-1]+' '+m[1]:esc(iso)}
function fmtStamp(ts){if(!ts)return '';const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(ts);return m?fmtDate(ts)+', '+m[4]+':'+m[5]:fmtDate(ts)}
function dayDiff(a,b){return Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/864e5)}
const plural=(n,one,many)=>n+' '+(n===1?one:many||one+'s');
const roleLabel=r=>r==='Student'?'You':r;

/* Status vocabulary: the same words and colours on every screen. */
const STATUS={
 'Approved':{cls:'ok',label:'Approved',icon:'check'},
 'Pending Verification':{cls:'review',label:'In review',icon:'clock'},
 'Returned for Correction':{cls:'bad',label:'Returned',icon:'alert'},
 'Draft':{cls:'',label:'Draft saved',icon:'file'},
 'Not Started':{cls:'',label:'Not started',icon:'circle'},
 'Blocked':{cls:'lock',label:'Blocked',icon:'lock'}
};
function badge(state,blocked){
 const s=STATUS[blocked&&state!=='Approved'?'Blocked':state]||{cls:'',label:state,icon:'circle'};
 return `<span class="badge ${s.cls}">${icon(s.icon,'sm')}${esc(s.label)}</span>`;
}
const pill=(text,cls='',ic='')=>`<span class="badge ${cls}">${ic?icon(ic,'sm'):''}${esc(text)}</span>`;

/* Page header used by every screen so titles, crumbs and actions sit in the same place. */
function pageHead({crumbs=[],title,lead='',actions='',ref=''}){
 return `<div class="page-head"><div>${crumbs.length?`<nav class="crumbs" aria-label="Breadcrumb">${crumbs.map(c=>c.href?`<a href="${esc(c.href)}"${c.back?` data-back="${esc(c.href)}"`:''}>${esc(c.label)}</a>`:`<span>${esc(c.label)}</span>`).join(icon('chevron-right','sm'))}</nav>`:''}<h1 id="page-title" tabindex="-1">${esc(title)}</h1>${ref?`<p class="page-ref">${esc(ref)}</p>`:''}${lead?`<p class="lead">${esc(lead)}</p>`:''}</div>${actions?`<div class="actions">${actions}</div>`:''}</div>`;
}
const emptyState=(title,text='')=>`<div class="empty"><strong>${esc(title)}</strong>${esc(text)}</div>`;
const loading=text=>`<div class="loading" role="status">${esc(text||'Loading…')}</div>`;
