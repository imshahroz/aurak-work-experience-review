'use strict';
/* Document names, taken from the AURAK Work Experience Training Manual for Undergraduates (v8).

   The manual has no appendices. It has six Forms and six Templates, and that distinction matters:
   a Form is submitted and approved, a Template is a record the student keeps and has signed off.
   Everything else in the portal is a step, not a document, and is never labelled as one.

   Display layer only. Codes (FORM1, F2..F6, LOG, WEEK1..8, VISIT, HOURS, FINAL, THANKS), stored
   records, review rules and API payloads are unchanged, so existing submissions still open.

   kind : 'form'     a numbered Form from the manual
          'template' a numbered Template from the manual
          (absent)   a step with no manual document
*/
const DOCS={
 FORM1 :{name:'Confirmation of Eligibility Application', ref:'Form 1',     kind:'form'},
 F2    :{name:'Tripartite Contract',                     ref:'Form 2',     kind:'form'},
 F3    :{name:'Site Confirmation Form',                  ref:'Form 3',     kind:'form'},
 F4    :{name:'Student Evaluation of Work Experience Training', ref:'Form 4', kind:'form'},
 F5    :{name:'Work Experience Performance Assessment',  ref:'Form 5',     kind:'form'},
 F6    :{name:'Employer Satisfaction Survey',            ref:'Form 6',     kind:'form'},
 THANKS:{name:'Letter of Appreciation',                  ref:'Template 1', kind:'template'},
 LOG   :{name:'Work Experience Logbook',                 ref:'Template 2', kind:'template'},
 FINAL :{name:'Final Report',                            ref:'Template 4', kind:'template'},
 VISIT :{name:'Site Visit Form',                         ref:'Template 5', kind:'template'},
 HOURS :{name:'Attendance Sheet',                        ref:'Template 6', kind:'template'}
};
const weekDoc=n=>({name:'Weekly Report, week '+n+' of 8',ref:'Template 3',kind:'template'});

/* Look up by task object or by code. Returns null for a step that is not a manual document. */
function docOf(t){
 const code=typeof t==='string'?t:t&&t.code;
 if(!code)return null;
 if(DOCS[code])return DOCS[code];
 const w=/^WEEK(\d+)$/.exec(code);
 return w?weekDoc(w[1]):null;
}
const docName=t=>{const d=docOf(t);return d?d.name:(typeof t==='string'?t:(t&&t.title)||'')};
const docRef =t=>{const d=docOf(t);return d?d.ref:''};

/* Escaped HTML: the name, with the Form or Template number as smaller supporting text. */
function docTitle(t){
 const d=docOf(t);
 if(!d)return esc(typeof t==='string'?t:(t&&t.title)||'');
 return `${esc(d.name)}<span class="form-ref">${esc(d.ref)}</span>`;
}
/* Old stored titles -> new names, so sentences written by the server read the same way. */
function relabelText(s){
 if(!s)return '';
 let out=String(s);
 ((typeof S!=='undefined'&&S.home&&S.home.tasks)||[]).forEach(t=>{
  const d=docOf(t);
  if(d&&t.title&&out.includes(t.title))out=out.split(t.title).join(d.name);
 });
 return TERMS.text(out);
}

/* ---------- Vocabulary ----------
   The manual's names are used throughout the code and the seed data, so nothing needs translating
   at render time. This only catches older wording that may still sit in stored free text. */
const TERMS={
 map:[[/\bHost organisation\b/g,'Training Entity'],[/\bhost organisation\b/g,'Training Entity']],
 text(s){let o=String(s||'');this.map.forEach(([re,to])=>{o=o.replace(re,to)});return o}
};
const term=s=>TERMS.text(s);
