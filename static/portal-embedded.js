'use strict';
if(new URLSearchParams(location.search).get('embed')==='1'&&window.parent!==window){
 document.documentElement.classList.add('embedded-workspace');
 const sendHeight=()=>{
  const dialog=document.getElementById('sheet');
  // Keep the dialog centered in its own usable frame.
  const height=dialog.open?Math.max(720,dialog.scrollHeight+120):document.body.scrollHeight;
  window.parent.postMessage({type:'aurak-frame-height',height},location.origin);
 };
 new ResizeObserver(sendHeight).observe(document.body);
 new MutationObserver(sendHeight).observe(document.getElementById('sheet'),{attributes:true,attributeFilter:['open'],childList:true,subtree:true});
 document.addEventListener('click',ev=>{
  const a=ev.target.closest('a');
  if(a&&(a.pathname==='/'||a.pathname==='/static/index.html'||(a.pathname==='/workspace'&&new URLSearchParams(a.search).has('tool')))){
   a.target='_top';
  }
 });
}
