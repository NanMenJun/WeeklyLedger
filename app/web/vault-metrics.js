(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.WeeklyVaultMetrics=api;})(globalThis,function(){
 'use strict';
 function summarize(records,thresholds,completedCount){
  const known=Array.isArray(records);
  const sorted=known?records.filter(level=>Number.isFinite(level)&&level>0).slice().sort((a,b)=>b-a):[];
  const count=Number.isInteger(completedCount)&&completedCount>=0?completedCount:sorted.length;
  const slots=thresholds.map((threshold,index)=>({index:index+1,threshold,unlocked:count>=threshold,level:known&&count>=threshold&&sorted.length>=threshold?sorted[threshold-1]:null,remaining:Math.max(0,threshold-count)}));
  return {sorted,slots,current:slots.filter(slot=>slot.unlocked).at(-1)||null};
 }
 return {summarize};
});
