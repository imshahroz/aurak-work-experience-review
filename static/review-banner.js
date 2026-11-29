/* Shown only on the hosted team review (the gate answers /review-info there). */
fetch('/review-info',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{if(!j||!j.review)return;
 const b=document.createElement('div');b.id='review-banner';b.setAttribute('role','note');
 b.textContent='Prototype for team review. Invented demo data only. Role switching and single sign-on are simulated. Changes may be reset at any time.';
 b.style.cssText='position:sticky;top:0;z-index:9999;background:#1A1D22;color:#fff;padding:8px 14px;font:600 .85rem/1.3 system-ui,sans-serif;text-align:center';
 document.body.prepend(b)}).catch(()=>{});
