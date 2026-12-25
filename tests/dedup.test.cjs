'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {SyncEngine}=require('../app/lib/sync.cjs');
const {validateBackup}=require('../app/lib/backup.cjs');
const now=1797462000+7200;
async function fixture(t){
 const dir=await fs.mkdtemp(path.resolve(__dirname,'../dedup-test-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const root=path.join(dir,'game'),dataDir=path.join(dir,'data');
 const account=(key,install=root)=>path.join(install,'WTF','Account',key);
 async function write(key,{guid='Player-1-ABC',time=now,install=root,name='同名'}={}){
  const sv=path.join(account(key,install),'SavedVariables');
  await fs.mkdir(sv,{recursive:true});
  const file=path.join(sv,'WeeklyLedger.lua');
  await fs.writeFile(file,'WeeklyLedgerDB={schemaVersion=1,characters={one={guid="'+guid+'",name="'+name+'",realm="测试服",classToken="MAGE",updatedAt='+time+',nextReset='+(time+100000)+',modules={raid={status="loading"},mythic={status="loading"},world={status="loading"}}}}}');
  return file;
 }
 async function own(key,install=root){await fs.mkdir(path.join(account(key,install),'测试服','同名'),{recursive:true})}
 async function start(roots=[root]){const e=new SyncEngine({dataDir,now:()=>now});await e.init();await e.setRoots(roots);await e.scan();return e}
 return {dir,root,dataDir,write,own,start};
}
test('copied files disappear from cache, history and later scans; untouched Lua and independent IDs survive',async t=>{
 const {dataDir,write,own,start}=await fixture(t);
 const file=await write('user#1',{time:now-604800});await write('user#5');await write('user#7');await write('other#7',{guid:'Player-1-DEF'});
 const bytes=await fs.readFile(file);
 const e=await start();assert.equal(e.view().characters.length,4);
 const owner=e.view().characters.find(x=>e.accounts[x.account].code==='WOW5');
 await own('user#5');await e.scan();
 assert.equal(e.metrics.failed,0);assert.equal(e.metrics.duplicates,2);
 assert.equal(e.view().characters.length,2);
 assert.deepEqual(e.records[owner.id],ownerRecord(owner));
 assert.equal(Object.keys(JSON.parse(await fs.readFile(path.join(dataDir,'cache.json'))).records).length,2);
 assert.deepEqual(await fs.readFile(file),bytes);
 const old=e.view(owner.weekStart-604800).characters;
 assert.equal(old.length,1);assert.equal(old[0].account,owner.account);
 const again=await start();assert.equal(again.view().characters.length,2);
 await write('user#7',{time:now-86400});await again.scan();assert.equal(again.view().characters.length,2);
 await own('user#7');await again.scan();assert.equal(again.view().characters.length,4);
});
function ownerRecord({updated,stale,...record}){return record}
test('multiple installations, shared GUID without a unique folder, and newer conflicting records remain intact',async t=>{
 const {dir,root,write,own,start}=await fixture(t),install=path.join(dir,'other');
 await write('A',{time:now-500});await write('B');await write('A',{install});
 await own('A');await own('A',install);
 const e=await start([root,install]);assert.equal(e.view().characters.length,3);
 await write('B',{time:now-900});await e.scan();assert.equal(e.view().characters.length,3); // newer cache still wins
 await write('A',{time:now+10});await e.scan();assert.equal(e.view().characters.length,2);
 await own('B');await e.scan();assert.equal(e.view().characters.length,3);
});
test('old duplicates in history keep the original snapshot for a given week',async t=>{
 const {write,own,start}=await fixture(t);
 await write('A',{time:now-604800});await write('B',{time:now-604800});
 const e=await start();const week=e.view().characters[0].weekStart;
 await own('B');await write('A');await write('B');await e.scan();
 assert.equal(e.view(week).characters.length,1);
 assert.equal(e.view(week).characters[0].id,e.view().characters[0].id);
});
test('backup with real wishlist preferences remains restorable',()=>{
 const preferences={gearWishes:[{owner:'test',id:1,done:false}],customTasks:[]};
 const b={schemaVersion:1,preferences,config:{roots:[]},cache:{schemaVersion:1,accounts:{},records:{},history:{}}};
 assert.deepEqual(validateBackup(b,now).preferences,preferences);
});
test('same GUID with conflicting names cannot be safely assigned',async t=>{
 const {write,own,start}=await fixture(t);
 await write('A');await own('A');await write('B',{name:'另一名'});
 const e=await start();assert.equal(e.view().characters.length,2);
 assert.equal(e.metrics.ambiguous,1);assert.equal(e.metrics.duplicates,0);
});
test('a backup round trip preserves absent run lists and character revisions',()=>{
 const {normalizeDatabase}=require('../app/lib/sync.cjs');
 const slots=[1,2,3].map(index=>({index,threshold:index,progress:0,level:0}));
 const source={guid:'Player-1-F',name:'旧角色',realm:'测试服',classToken:'MAGE',updatedAt:now,nextReset:now+604800,
  modules:{raid:{status:'ok',slots},world:{status:'loading'},mythic:{status:'loading'}}};
 const {account,characters:[row]}=normalizeDatabase({schemaVersion:1,characters:{one:source}},{root:'game',folder:'user#1'},now);
 const cache={schemaVersion:1,accounts:{[account.id]:account},records:{[row.id]:row},history:{}};
 assert.deepEqual(validateBackup({schemaVersion:1,preferences:{},config:{roots:[]},cache},now).cache,cache);
});
