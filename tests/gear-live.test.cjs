const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.resolve(__dirname,'../app/web',name),'utf8');
const m=vm.runInNewContext(read('season.js')+'\n'+read('gear-model.js')+'\nGearModel');
const w=require('../app/web/wish-model.js');
test('production library has only sourced zhCN items plus exchange routes',()=>{
 assert.equal(m.catalog.length,465);
 assert.equal(new Set(m.catalog.map(x=>x.id)).size,465);
 for(const item of m.catalog){
  assert.ok(item.place&&item.from&&item.slot&&item.type&&item.id>0&&item.id<800000);
  assert.doesNotMatch(item.name+item.via+item.from+item.place,/[<>"\x00]|演示|示例|虚构/);
 }
 for(const a of m.armor)assert.ok(m.find({group:a}).length>0);
 assert.equal(m.find({query:'尼姆瑞莎'}).length,12);
 assert.equal(m.find({query:'268199'})[0].place,'潮缚石窟');
 assert.equal(m.find({source:'地下堡'}).length,78);
 assert.equal(m.find({source:'大秘境'}).length,208);
 assert.equal(m.find({source:'团本'}).filter(x=>x.via).length,65);
 assert.ok(m.find({attr:'暴击',group:'皮甲'}).length);
});
test('live slots and class restrictions respect both rings, weapons and missing snapshots',()=>{
 assert.equal(m.loadout({}),null);
 const role=m.loadout({classToken:'MAGE',gear:{average:301.81,items:{1:{id:1},11:{id:4},12:{id:5},16:{id:6}}}});
 assert.equal(role.average,'301.8');assert.equal(role.items[12].id,4);assert.equal(role.items[13].id,5);
 assert.ok(m.candidates(role.items[0],role).every(x=>x.group==='布甲'));
 assert.ok(!m.candidates(role.items[6],role).some(x=>x.id===268199));
 assert.ok(m.candidates(role.items[6],{token:'MONK'}).some(x=>x.id===268199));
 assert.ok(m.candidates(role.items[13],role).some(x=>x.id===158366));
});
test('wishlist restores by identity, keeps hidden targets and separates obtained items',()=>{
 const people=[{id:'a',name:'同名'},{id:'b',name:'同名'}];
 const data=w.normalize([{owner:'a',id:268199,done:false},{owner:'b',id:268199,done:false},null,{owner:'a',id:268199,done:false}]);
 assert.equal(w.groupByCharacter(w.targets(data,people,m.catalog),people).length,2);
 assert.equal(w.targets(data,people.slice(1),m.catalog).length,1);
 const saved=w.change(data,'a',268199,'finish');
 assert.equal(w.targets(saved,people,m.catalog,true)[0].character.id,'a');
 assert.equal(w.targets(saved,people,m.catalog)[0].character.id,'b');
});
