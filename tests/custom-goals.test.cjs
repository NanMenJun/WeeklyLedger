const {test}=require('node:test');const assert=require('node:assert/strict');
const goals=require('../app/web/custom-goals.js');
const task={id:'t1',name:'周常',type:'count',target:3,characterIds:['a','b'],startWeek:'2026-12-10',progress:{},archived:false};
test('custom progress is isolated by character identity and week',()=>{
 const updated=goals.record(task,'a','2026-12-10',2);
 assert.equal(goals.value(updated,'a','2026-12-10'),2);
 assert.equal(goals.value(updated,'b','2026-12-10'),0);
 assert.equal(goals.value(updated,'a','2026-12-03'),0);
 assert.equal(goals.value(task,'a','2026-12-10'),0);
});
test('new goals do not appear before their creation week and archived goals are excluded',()=>{
 assert.equal(goals.forCharacter([task],'a','2026-12-03').length,0);
 assert.equal(goals.forCharacter([{...task,archived:true}],'a','2026-12-10').length,0);
 assert.equal(goals.forCharacter([task],'a','2026-12-10').length,1);
});
test('count and checkbox completion use their own target',()=>{
 const count=goals.record(task,'a','2026-12-10',3);
 const check=goals.record({...task,id:'check',type:'check',target:1},'a','2026-12-10',1);
 assert.deepEqual(goals.summary([count,check],'a','2026-12-10'),{total:2,done:2});
 assert.throws(()=>goals.record(task,'a','2026-12-10',-1));
 assert.throws(()=>goals.record(task,'a','2026-12-10',1.5));
 assert.throws(()=>goals.record(task,'unknown','2026-12-10',1));
});
test('removed participants retain progress when reselected after reload',()=>{
 const recorded=goals.record(task,'a','2026-12-10',2);
 const removed=goals.normalize([{...recorded,characterIds:['b']}],[{id:'a'},{id:'b'}])[0];
 assert.equal(goals.forCharacter([removed],'a','2026-12-10').length,0);
 assert.equal(goals.value({...removed,characterIds:['a','b']},'a','2026-12-10'),2);
});
test('deleted goals do not affect completion and can be restored',()=>{
 const deleted={...task,deleted:true};
 assert.equal(goals.forCharacter([deleted],'a','2026-12-10').length,0);
 const stored=goals.normalize([deleted],[{id:'a'},{id:'b'}])[0];
 assert.equal(stored.deleted,true);
 assert.equal(goals.forCharacter([{...stored,deleted:false}],'a','2026-12-10').length,1);
});
