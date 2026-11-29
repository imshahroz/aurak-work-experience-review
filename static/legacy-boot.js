'use strict';
/* Boot for the embedded Program Configuration tools (employers, selection, content, rules, data). Manager-only. */
let isDemoPortal=false;const linkedViews=[];function renderLinked(){return false}
async function restoreDemoManager(){managerToken='session';managerName='Demo ARISE Manager'}
async function startPortal(){
 try{
  const me=await (await fetch('/campus/me')).json();
  if(me.role!=='ARISE Manager'){document.getElementById('content').innerHTML='<div class="card"><h2>ARISE Manager only</h2><p class="muted">Switch the prototype role to ARISE Manager to use Program Configuration.</p></div>';return}
  isDemoPortal=me.demo===true;
  const q=new URLSearchParams(location.search);
  if(q.get('tab'))S.adminTab=q.get('tab');
  await restoreDemoManager();await refresh();
 }catch(err){toast(err.message,true)}
}
