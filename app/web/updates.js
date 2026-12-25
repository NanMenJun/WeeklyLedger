'use strict';
window.WeeklyUpdates={init(live,notify){
 const el=id=>document.getElementById(id);
 const entry=el('check-updates'),dialog=el('updates-dialog'),close=el('updates-close'),retry=el('updates-retry');
 const apply=el('updates-apply'),auto=el('auto-update-check'),status=el('updates-status'),notes=el('updates-notes');
 const key='weeklyledger.update.',today=new Date().toDateString();
 let installing=false,checking=false,offer=null;
 entry.hidden=false;
 el('installed-version').textContent=document.querySelector('.version').textContent;
 function remember(name,value){
  try{
   if(value===undefined)return localStorage.getItem(key+name);
   localStorage.setItem(key+name,value);
  }catch{
   auto.checked=false;auto.disabled=true;auto.parentElement.title='浏览器未允许保存自动检查设置';
  }
 }
 function show(text,detail='',warn=false){
  status.textContent=text;status.classList.toggle('warn',warn);
  notes.hidden=!detail;notes.textContent=detail;
  retry.disabled=checking||installing;
  close.disabled=installing;
  el('upgrade-notice').hidden=apply.hidden=!offer||installing;
 }
 function badge(version){
  entry.textContent=version?'新版 v'+version:'检查更新';
  entry.classList.toggle('available',!!version);
 }
 async function check(){
  if(checking||installing)return;
  checking=true;offer=null;
  show('正在检查 GitHub 发行版…');
  try{
   const data=await live.request('/api/update/check',{});
   checking=false;
   remember('day',today);remember('latest',data.available?data.version:'');
   badge(data.available&&data.version);
   if(!data.available)return show('已是最新版本','当前使用 v'+data.current+'，无需升级。');
   if(!data.supported)return show('发现新版 v'+data.version,'当前安装不支持直接升级，请手动下载完整包并按说明迁移。',true);
   offer=data.version;
   show('发现新版 v'+data.version+' · '+Math.ceil(data.size/1024)+' KB',data.notes);
  }catch(error){
   checking=false;show('检查未完成',error.message+' 本地看板可继续使用。',true);
   if(!dialog.open)entry.textContent='检查失败 · 重试';
  }
 }
 async function monitor(id){
  const until=Date.now()+90000;
  while(Date.now()<until){
   await new Promise(resolve=>setTimeout(resolve,1000));
   let result;
   try{result=await live.request('/api/update/status?id='+id)}catch{continue} // Service restarts during this step.
   if(result.state==='running')continue;
   if(result.state==='success'){
    const health=await live.request('/api/health');
    if(health.version!==result.version)throw Error('服务版本尚未切换，请稍后刷新。');
    remember('latest','');remember('completed',result.version);
    location.reload();return;
   }
   throw Error(result.message||'请检查本地升级日志。');
  }
  throw Error('等待重启超时。请重新双击启动.cmd，查看版本和 data/server.log。');
 }
 apply.onclick=async()=>{
  if(!offer||installing)return;
  const version=offer;offer=null;installing=true;
  show('正在下载并校验 v'+version+'…','请保持看板打开。');
  try{
   await live.preferenceQueue;
   const {id}=await live.request('/api/update/install',{version});
   show('正在备份并升级…','看板会短暂断开，重启后自动刷新。');
   await monitor(id);
  }catch(error){
   installing=false;show('请检查升级结果',error.message,true);
   retry.textContent='刷新看板';retry.onclick=()=>location.reload();
  }
 };
 auto.checked=remember('auto')==='yes';
 auto.onchange=()=>remember('auto',auto.checked?'yes':'no');
 close.onclick=()=>dialog.close();dialog.oncancel=e=>{if(installing)e.preventDefault()};
 dialog.onclose=()=>{if(installing)dialog.showModal()};
 entry.onclick=()=>{dialog.showModal();if(!installing)void check()};
 retry.onclick=check;
 const completed=remember('completed');
 if(completed){remember('completed','');notify('已升级至 v'+completed+'，本地服务已重启。')}
 if(auto.checked){
  if(remember('day')!==today)void check();
  else badge(remember('latest'));
 }
}};
