const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs/promises');const os=require('node:os');const path=require('node:path');
const {SyncEngine,normalizeDatabase}=require('../app/lib/sync.cjs');
const now=Math.floor(Date.parse('2026-12-11T10:00:00Z')/1000);const reset=now+5*86400;
function raw(name='同名'){return {schemaVersion:1,characters:{'Player-1-ABC':{guid:'Player-1-ABC',name,realm:'测试服',className:'法师',classToken:'MAGE',updatedAt:now,nextReset:reset,version:'12.1.7',modules:{raid:{status:'ok',slots:{1:{index:1,threshold:2,progress:0,level:0},2:{index:2,threshold:4,progress:0,level:0},3:{index:3,threshold:6,progress:0,level:0}},lockouts:{}},mythic:{status:'ok',slots:{1:{index:1,threshold:1,progress:2,level:10},2:{index:2,threshold:4,progress:2,level:0},3:{index:3,threshold:8,progress:2,level:0}},count:2,runs:{1:10,2:9}},world:{status:'unsupported',message:'API unavailable'}}}}};}
function lua(value){if(typeof value==='string')return JSON.stringify(value);if(value===null)return'nil';if(typeof value!=='object')return String(value);return'{'+Object.entries(value).map(([key,item])=>'['+JSON.stringify(key)+']='+lua(item)).join(',')+'}';}
test('actual gear level and stats survive normalization; no time-only revision',()=>{
 const db=raw(),c=Object.values(db.characters)[0],read=()=>normalizeDatabase(db,{root:'/game',folder:'A'},now).characters[0];
 const before=read().revision;
 c.gear={status:'ok',average:311.125,items:{1:{id:55,lv:310,name:'护目镜',stats:{急速:200},effect:'装备：测试效果'}}};
 const item=read();
 assert.equal(item.gear.items[1].stats.急速,200);assert.notEqual(item.revision,before);
 c.updatedAt--;assert.equal(read().revision,item.revision);
 c.gear.items[1].lv++;assert.notEqual(read().revision,item.revision);
 c.gear.items[1].lv=-1;assert.equal(read().gear.status,'error');assert.equal(read().modules[0].status,'ok');
});
test('upgrade paths survive a backup and distinguish equal item levels without clamping over-cap ranks',()=>{
 const {validateBackup}=require('../app/lib/backup.cjs');
 const db=raw(),c=Object.values(db.characters)[0];
 const item={id:55,lv:321,name:'护目镜',stats:{急速:200}};
 c.gear={status:'ok',average:321,items:{1:item}};
 const read=()=>normalizeDatabase(db,{root:'/game',folder:'A'},now);
 const original=read().characters[0];
 assert.equal(original.gear.items[1].upgrade,undefined);
 item.upgrade={track:'英雄',rank:6,max:6};
 const hero=read().characters[0];
 assert.deepEqual(hero.gear.items[1].upgrade,item.upgrade);
 item.upgrade={track:'神话',rank:2,max:6};
 assert.notEqual(read().characters[0].revision,hero.revision);
 item.upgrade.rank=9;
 const {account,characters:[record]}=read();
 const restored=validateBackup({schemaVersion:1,config:{roots:[]},preferences:{},cache:{schemaVersion:1,accounts:{[account.id]:account},records:{[record.id]:record},history:{}}},now);
 assert.deepEqual(restored.cache.records[record.id].gear.items[1].upgrade,item.upgrade);
 for(const bad of [{track:'英雄',rank:-1,max:6},{track:'<img>',rank:1,max:6},{track:'神话',rank:8,max:0},42]){
  item.upgrade=bad;
  assert.equal(read().characters[0].gear.items[1].upgrade,undefined);
 }
 item.upgrade=false;assert.equal(read().characters[0].gear.items[1].upgrade,false);
});
test('account-scoped identity and unsupported module remain distinct',()=>{
 const a=normalizeDatabase(raw(),{root:'/game',folder:'A'},now);const b=normalizeDatabase(raw(),{root:'/game',folder:'B'},now);
 assert.notEqual(a.characters[0].id,b.characters[0].id);assert.equal(a.characters[0].counts[2],null);assert.equal(a.characters[0].modules[2].status,'unsupported');
 assert.throws(()=>normalizeDatabase({...raw(),schemaVersion:2},{root:'/game',folder:'A'},now));
});
test('malformed file preserves last good records while other accounts continue',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'weekly-ledger-'));
 try{
  const root=path.join(dir,'game');for(const account of ['A','B'])await fs.mkdir(path.join(root,'WTF','Account',account,'SavedVariables'),{recursive:true});
  const file=path.join(root,'WTF','Account','A','SavedVariables','WeeklyLedger.lua');await fs.writeFile(file,'WeeklyLedgerDB='+lua(raw()));
  const other=path.join(root,'WTF','Account','B','SavedVariables','WeeklyLedger.lua');await fs.writeFile(other,'WeeklyLedgerDB='+lua(raw()));
  const engine=new SyncEngine({dataDir:path.join(dir,'data'),now:()=>now});await engine.init();await engine.setRoots([root]);await engine.scan();assert.equal(engine.view().characters.length,2);
  await fs.writeFile(file,'WeeklyLedgerDB={');await fs.writeFile(other,'WeeklyLedgerDB='+lua(raw('更新角色')));await engine.scan();
  assert.equal(engine.view().characters.length,2);assert.equal(engine.metrics.failed,1);assert.ok(engine.view().characters.some(char=>char.name==='更新角色'));
  engine.now=()=>reset+10;assert.ok(engine.view().characters.every(char=>char.counts===null));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
module.exports={raw,lua,now};
test('keystone import keeps owned and absent keys distinct from legacy unknown data',()=>{
 const data=raw();const record=Object.values(data.characters)[0];
 const read=()=>normalizeDatabase(data,{root:'/game',folder:'A'},now).characters[0];
 assert.equal(read().keystone.status,'loading');
 record.keystone={status:'ok',mapId:501,level:10,name:'测试副本'};const owned=read();
 assert.deepEqual(owned.keystone,{status:'ok',mapId:501,level:10,name:'测试副本'});
 record.keystone={status:'none'};const absent=read();assert.equal(absent.keystone.status,'none');assert.notEqual(owned.revision,absent.revision);
 record.keystone={status:'ok',mapId:501,level:-1,name:'坏数据'};assert.equal(read().keystone.status,'error');
});
test('great vault status survives backup, expires on reset and never affects activity counts',()=>{
 const {validateBackup}=require('../app/lib/backup.cjs');
 const {chestInfo}=require('../app/web/ui-data.js');
 const data=raw(),input=Object.values(data.characters)[0];
 const read=()=>normalizeDatabase(data,{root:'/game',folder:'A'},now);
 const original=read().characters[0];
 assert.equal(chestInfo(original).status,'unknown');
 for(const status of ['ready','opened','claimed','none','unknown','invalid']){
  input.vaultChest=status;
  const {account,characters:[record]}=read();
  assert.deepEqual(record.counts,original.counts);
  assert.equal(record.vaultChest,status==='invalid'?'unknown':status);
  assert.equal(chestInfo(record).pending,['ready','opened'].includes(status));
  assert.equal(chestInfo({...record,sourceState:'error'}).status,'unknown');
  const restored=validateBackup({schemaVersion:1,config:{roots:[]},preferences:{},cache:{schemaVersion:1,accounts:{[account.id]:account},records:{[record.id]:record},history:{}}},now);
  assert.equal(restored.cache.records[record.id].vaultChest,record.vaultChest);
  const engine=new SyncEngine({dataDir:'unused',now:()=>reset+120});
  engine.config.roots=['/game'];engine.accounts[account.id]=account;engine.records[record.id]=record;
  assert.equal(engine.view().characters[0].vaultChest,'unknown');
  assert.equal(engine.view(record.weekStart).characters[0].vaultChest,record.vaultChest);
 }
});
test('weekly rollover clears raid lockout details in the current view',async()=>{
 const engine=new SyncEngine({dataDir:'unused',now:()=>reset+1});
 const source={root:'/game',folder:'A'};const normalized=normalizeDatabase(raw(),source,now);const character=normalized.characters[0];
 character.lockouts=[{name:'旧团本',killed:8,total:8,bosses:[{name:'首领',killed:true}]}];character.modules[0].lockouts=character.lockouts;
 engine.config.roots=['/game'];engine.accounts[normalized.account.id]=normalized.account;engine.records[character.id]=character;
 const result=engine.view().characters[0];assert.equal(result.stale,true);assert.deepEqual(result.lockouts,[]);assert.deepEqual(result.modules[0].lockouts,[]);
});
