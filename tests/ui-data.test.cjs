const {test}=require('node:test');const assert=require('node:assert/strict');const {acceptsSnapshot,moduleTotal,requestGate,vaultProgress}=require('../app/web/ui-data.js');
test('out-of-order week snapshots cannot overwrite the selected week',()=>{assert.equal(acceptsSnapshot({selectedWeek:1000000000},'current'),false);assert.equal(acceptsSnapshot({selectedWeek:null},'1000000000'),false);assert.equal(acceptsSnapshot({selectedWeek:null},'current'),true);const gate=requestGate();const old=gate.begin();const latest=gate.begin();assert.equal(gate.current(old),false);assert.equal(gate.current(latest),true);});
test('unknown modules do not count as zero',()=>{const row={counts:[0,2,null],modules:[{status:'ok'},{status:'ok'},{status:'unsupported'}]};assert.deepEqual(moduleTotal([row],2),{total:null,known:0,unknown:1});assert.deepEqual(moduleTotal([row,{counts:[0,1,4],modules:[{status:'ok'},{status:'ok'},{status:'ok'}]}],2),{total:4,known:1,unknown:1});assert.equal(moduleTotal([row],0).total,0);});
const activities=[{thresholds:[2,4,6]},{thresholds:[1,4,8]},{thresholds:[2,4,8]}];
test('keystone label only says no key for an explicit absence',()=>{
 const {keystoneLabel}=require('../app/web/ui-data.js');
 assert.equal(keystoneLabel({keystone:{status:'ok',name:'测试副本',level:10,mapId:501}}),'测试副本 +10');
 assert.equal(keystoneLabel({keystone:{status:'none'}}),'没有钥匙');
 assert.equal(keystoneLabel({}),'钥匙待同步');assert.equal(keystoneLabel({stale:true,keystone:{status:'none'}}),'钥匙待同步');
});
test('vault target adds unlocked slots across categories, not activity completion counts',()=>{
 assert.deepEqual(vaultProgress({counts:[2,1,2]},activities,3),{unlocked:3,unknown:0,target:3,remaining:0,complete:true,pending:false});
 assert.equal(vaultProgress({counts:[0,0,8]},activities,3).complete,true);
 assert.equal(vaultProgress({counts:[0,0,3]},activities,3).remaining,2);
});
test('vault goal trusts per-slot game progress and distinguishes unknown from incomplete',()=>{
 const row={counts:[99,0,null],modules:[{status:'ok',slots:[{threshold:2,progress:2},{threshold:4,progress:2},{threshold:6,progress:2}]},{status:'ok',slots:[{threshold:1,progress:0},{threshold:4,progress:0},{threshold:8,progress:0}]},{status:'unsupported'}]};
 assert.deepEqual(vaultProgress(row,activities,3),{unlocked:1,unknown:1,target:3,remaining:2,complete:false,pending:true});
 row.modules[0].slots.forEach(slot=>{slot.progress=6;});assert.equal(vaultProgress(row,activities,3).complete,true);assert.equal(vaultProgress(row,activities,3).pending,false);
 assert.equal(vaultProgress({...row,stale:true},activities,3).unlocked,0);
 assert.equal(vaultProgress({counts:null},activities,3).unknown,3);
});
test('disabled total vault goal does not mark an unsynced character complete',()=>{
 assert.deepEqual(vaultProgress({counts:null},activities,0),{unlocked:0,unknown:3,target:0,remaining:0,complete:false,pending:false});
});
