'use strict';
const fs=require('node:fs/promises'),path=require('node:path');

// Only traverse names returned by the filesystem, never paths from saved data.
async function deduplicate(records,history,locations,metrics){
 const groups=new Map(),directories=new Map();
 for(const row of Object.values(records)){
  const location=locations.get(row.account);
  if(!location||!/^Player-[0-9]+-[a-f0-9]+$/i.test(row.guid))continue;
  const key=location.root+'\0'+row.guid;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(row);
 }
 async function subdir(parent,name){
  if(!directories.has(parent)){
   directories.set(parent,fs.readdir(parent,{withFileTypes:true}).then(entries=>
    new Map(entries.map(entry=>[entry.name.toLowerCase(),entry]))));
  }
  const entry=(await directories.get(parent)).get(name.toLowerCase());
  if(!entry)return null;
  if(!entry.isDirectory())throw new Error('角色路径类型异常');
  return path.join(parent,entry.name);
 }
 for(const group of groups.values()){
  if(group.length<2)continue;
  const first=group[0],owners=[];
  if(group.some(x=>x.name!==first.name||x.realm!==first.realm||x.classToken!==first.classToken||x.sourceState==='error')){
   metrics.ambiguous++;continue;
  }
  try{
   for(const row of group){
    const realm=await subdir(locations.get(row.account).dir,row.realm);
    if(realm&&await subdir(realm,row.name))owners.push(row);
   }
  }catch(error){
   metrics.ambiguous++;metrics.failed++;
   metrics.errors.push({source:'dedup',message:'无法核对角色目录，保留原记录 '+(error.code||error.message)});
   continue;
  }
  const owner=owners[0];
  if(owners.length!==1||group.some(x=>x.updatedAt>owner.updatedAt||
    (x.updatedAt===owner.updatedAt&&x.revision!==owner.revision))){
   metrics.ambiguous++;continue;
  }
  // Original snapshots take priority. Fill missing weeks with the newest copy.
  const copies=group.filter(x=>x!==owner),archived=[...copies];
  for(const week of Object.values(history)){
   for(const copy of copies){
    if(!week[copy.id])continue;
    archived.push(week[copy.id]);delete week[copy.id];
   }
  }
  for(const snapshot of archived.sort((a,b)=>b.updatedAt-a.updatedAt)){
   if(snapshot.weekStart===owner.weekStart)continue;
   const week=history[snapshot.weekStart]??={};
   week[owner.id]??={...snapshot,id:owner.id,account:owner.account};
  }
  for(const copy of copies){delete records[copy.id];metrics.duplicates++;}
 }
}
module.exports={deduplicate};
