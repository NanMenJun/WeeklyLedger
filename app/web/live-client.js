'use strict';
window.WeeklyLive = {
 async request(route,payload){
  const options={cache:'no-store'};
  if(payload!==undefined){options.method='POST';options.headers={'Content-Type':'application/json','X-Weekly-CSRF':window.WeeklyRuntime.csrf};options.body=JSON.stringify(payload);options.keepalive=true;}
  const response=await fetch(route,options);const result=await response.json();if(!response.ok)throw new Error(result.error||'本地服务返回错误');return result;
 },
 preferenceQueue:Promise.resolve(),
 savePreferences(preferences,onError){
  const copy=JSON.parse(JSON.stringify(preferences));
  this.preferenceQueue=this.preferenceQueue.then(()=>this.request('/api/preferences',copy)).catch(error=>{onError(error);});
 },
 start({applySnapshot,onError,getWeek}){
  let busy=false;
  const poll=async()=>{if(busy)return;busy=true;try{const week=getWeek();applySnapshot(await this.request('/api/state'+(week==='current'?'':'?week='+encodeURIComponent(week))));}catch(error){onError(error);}finally{busy=false;}};
  const timer=setInterval(()=>{if(!document.hidden)void poll();},5000);this.timer=timer;window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});return poll;
 }
};
