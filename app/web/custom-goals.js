(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.WeeklyGoals=api;})(globalThis,function(){
 'use strict';
 function value(task,character,week){return task.progress[week]?.[character] || 0;}
 function forCharacter(tasks,character,week){return tasks.filter(task=>!task.archived&&!task.deleted&&task.startWeek<=week&&task.characterIds.includes(character));}
 function summary(tasks,character,week){const applicable=forCharacter(tasks,character,week);return {total:applicable.length,done:applicable.filter(task=>value(task,character,week)>=task.target).length};}
 function record(task,character,week,amount){
  if(!task.characterIds.includes(character)||!/^\d{4}-\d{2}-\d{2}$/.test(week)||!Number.isInteger(amount)||amount<0||amount>9999||(task.type==='check'&&amount>1))throw new Error('Invalid custom goal progress');
  return {...task,progress:{...task.progress,[week]:{...task.progress[week],[character]:amount}}};
 }
 function normalize(items,characters){
  if(!Array.isArray(items))return [];
  const known=new Set(characters.map(char=>char.id));const ids=new Set();
  return items.filter(task=>task&&typeof task.id==='string'&&!ids.has(task.id)&&(ids.add(task.id),true)&&typeof task.name==='string'&&task.name.trim()&&['count','check'].includes(task.type)&&Number.isInteger(task.target)&&task.target>0&&task.target<=999&&Array.isArray(task.characterIds)&&typeof task.startWeek==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(task.startWeek)).map(task=>{
   const next={id:task.id,name:task.name.trim().slice(0,20),type:task.type,target:task.type==='check'?1:task.target,characterIds:[...new Set(task.characterIds.filter(id=>known.has(id)))],startWeek:task.startWeek,archived:task.archived===true,deleted:task.deleted===true,progress:{}};
   if(task.progress&&typeof task.progress==='object')for(const [week,values]of Object.entries(task.progress)){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(week)||!values||typeof values!=='object')continue;
    for(const [character,amount]of Object.entries(values))if(known.has(character)&&Number.isInteger(amount)&&amount>=0&&amount<=9999&&(next.type!=='check'||amount<=1)){
     next.progress[week]??={};next.progress[week][character]=amount;
    }
   }
   return next;
  }).filter(task=>task.characterIds.length);
 }
 return {value,forCharacter,summary,record,normalize};
});
