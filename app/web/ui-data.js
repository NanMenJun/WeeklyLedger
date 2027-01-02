(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.WeeklyData=api;})(globalThis,function(){
 'use strict';
 function acceptsSnapshot(snapshot,selectedWeek){return String(snapshot.selectedWeek??'current')===String(selectedWeek);}
 function requestGate(){let generation=0;return {begin:()=>++generation,current:value=>value===generation};}
 function moduleTotal(characters,index){
  const known=characters.filter(char=>!char.stale&&char.sourceState!=='error'&&Number.isFinite(char.counts?.[index])&&(!char.modules||char.modules[index].status==='ok'));
  return {total:known.length?known.reduce((sum,char)=>sum+char.counts[index],0):null,known:known.length,unknown:characters.length-known.length};
 }
 const chestStates={
  ready:['待开启','有奖励待领，尚未记录开箱。前往宏伟宝库查看并选择奖励。'],
  opened:['已开未领','已在宝库查看奖励，仍有奖励可领。'],
  claimed:['已领取','本周已记录领取，当前没有待领的奖励。'],
  none:['暂无可领','当前没有可领取的奖励，未记录到本周领取过程。'],
  unknown:['待同步','登录角色，等约 10 秒后输入 /reload 或正常退出角色以同步宝库状态。']
 };
 function chestInfo(char){
  const status=!char.stale&&char.sourceState!=='error'&&Object.hasOwn(chestStates,char.vaultChest)?char.vaultChest:'unknown';
  const [label,hint]=chestStates[status];
  return {status,label,hint,pending:status==='ready'||status==='opened'};
 }
 function vaultProgress(character,activities,target){
  let unlocked=0,unknown=0;
  for(let index=0;index<3;index++){
   if(character.stale||character.sourceState==='error'||!character.counts){unknown++;continue;}
   const module=character.modules?.[index];
   const slots=module?.status==='ok'?module.slots:!character.modules&&Number.isFinite(character.counts[index])?activities[index].thresholds.map(threshold=>({threshold,progress:character.counts[index]})):null;
   if(!Array.isArray(slots)||slots.length!==3||slots.some(slot=>!Number.isFinite(slot.threshold)||slot.threshold<=0||!Number.isFinite(slot.progress))){unknown++;continue;}
   unlocked+=slots.filter(slot=>slot.progress>=slot.threshold).length;
  }
  const remaining=Math.max(0,target-unlocked);
  return {unlocked,unknown,target,remaining,complete:target>0&&remaining===0,pending:target>0&&remaining>0&&unknown>0};
 }
 function keystoneLabel(character){
  const key=character.keystone;
  if(character.stale||character.sourceState==='error'||!key)return '钥匙待同步';
  if(key.status==='none')return '没有钥匙';
  if(key.status==='ok'&&key.name&&Number.isInteger(key.level)&&key.level>0)return `${key.name} +${key.level}`;
  return '钥匙待同步';
 }
 function normalizeOrder(value){
  const mode=['custom','high','low'].includes(value?.mode)?value.mode:'default';
  const ids=Array.isArray(value?.ids)?[...new Set(value.ids.filter(id=>typeof id==='string'&&id))]:[];
  return {mode,ids};
 }
 function orderCharacters(rows,{mode,ids}){
  if(mode==='default')return rows.slice();
  const positions=new Map(ids.map((id,index)=>[id,index]));
  const rank=row=>positions.get(row.id)??ids.length;
  return rows.slice().sort((a,b)=>{
   if(mode!=='custom'){
    const x=a.gear?.average,y=b.gear?.average;
    if(Number.isFinite(x)!==Number.isFinite(y))return Number.isFinite(x)?-1:1;
    if(Number.isFinite(x)&&x!==y)return mode==='high'?y-x:x-y;
   }
   return rank(a)-rank(b);
  });
 }
 // Only replace slots present in this editor. Other accounts and hidden roles retain their places.
 function mergeOrder(saved,edited){
  const visible=new Set(edited);
  let index=0;
  const result=saved.map(id=>visible.has(id)?edited[index++]:id);
  return result.concat(edited.slice(index));
 }
 return {chestInfo,acceptsSnapshot,requestGate,moduleTotal,vaultProgress,keystoneLabel,normalizeOrder,orderCharacters,mergeOrder};
});
