const {test}=require('node:test');const assert=require('node:assert/strict');
const {summarize}=require('../app/web/vault-metrics.js');
test('each vault tier uses the Nth highest level and ignores extra low runs',()=>{
 const levels=[2,10,9,10,8,10,9,10,10];const result=summarize(levels,[1,4,8]);
 assert.deepEqual(result.slots.map(slot=>slot.level),[10,10,8]);
 assert.equal(result.current.level,8);assert.deepEqual(levels,[2,10,9,10,8,10,9,10,10]);
});
test('locked tiers do not borrow the best level',()=>{
 const result=summarize([10,10,10,10,10,10,9],[1,4,8]);
 assert.equal(result.current.index,2);assert.equal(result.current.level,10);
 assert.deepEqual(result.slots[2],{index:3,threshold:8,unlocked:false,level:null,remaining:1});
});
test('unknown and incomplete histories never fabricate a level',()=>{
 assert.equal(summarize(null,[2,4,8]).current,null);
 assert.equal(summarize([8,8],[2,4,8],8).slots[2].level,null);
 assert.equal(summarize([],[1,4,8]).current,null);
});
