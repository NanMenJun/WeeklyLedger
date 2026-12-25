const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {repair}=require('../tools/cache-repair/cache-repair.cjs');
const {createApp}=require('../app/server.cjs');
const work=path.dirname(__dirname),yes=async()=>true,free=async()=>{};
const write=(file,bytes)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,bytes)};
async function fixture(t){
 const dir=fs.mkdtempSync(path.join(work,'cache-check-')),root=path.join(dir,'fake game'),dataDir=path.join(dir,'data');
 t.after(async()=>{await new Promise(r=>setTimeout(r,80));if(path.dirname(dir)===work&&path.basename(dir).startsWith('cache-check-')&&fs.realpathSync(dir)===dir)fs.rmSync(dir,{recursive:true,force:true})});
 for(const item of ['启动.cmd','server.cjs','lib'])fs.cpSync(path.join(work,'app',item),path.join(dir,item),{recursive:true});
 const cfg=JSON.stringify({roots:[root]}),pref=JSON.stringify({goals:{one:[1,0,0]},gearWishes:[],characterOrder:{mode:'high',ids:[]}});
 const cache=path.join(dataDir,'cache.json'),sv=path.join(root,'WTF/Account/a#1/SavedVariables/WeeklyLedger.lua'),now=Math.floor(Date.now()/1000);
 write(sv,'WeeklyLedgerDB={schemaVersion=1,characters={one={guid="Player-1-ABC",name="角色甲",realm="测试服",classToken="MAGE",updatedAt='+now+',nextReset='+(now+60000)+',modules={raid={status="loading"},mythic={status="loading"},world={status="loading"}}}}}');
 write(path.join(dataDir,'config.json'),cfg);write(path.join(dataDir,'preferences.json'),pref);
 const newApp=()=>createApp({dataDir,autoDiscover:false});
 const first=await newApp();assert.equal(first.engine.view().characters.length,1);
 const good=fs.readFileSync(cache,'utf8');
 const bad=Buffer.alloc(512);
 write(cache,bad);
 const check=()=>{assert.deepEqual(fs.readFileSync(cache),bad);assert.equal(fs.readFileSync(path.join(dataDir,'preferences.json'),'utf8'),pref)};
 async function verify(){
  const next=await newApp();const {port}=await next.start(0);
  try{const view=await(await fetch('http://127.0.0.1:'+port+'/api/state')).json();assert.equal(view.characters.length,1)}finally{await next.close()}
  assert.equal(fs.readFileSync(path.join(dataDir,'preferences.json'),'utf8'),pref);
  assert.equal(fs.readFileSync(path.join(dataDir,'config.json'),'utf8'),cfg);
  const folder=fs.readdirSync(dataDir).find(n=>n.startsWith('cache-recovery-'));
  return fs.readFileSync(path.join(dataDir,folder,'original-cache.json'));
 }
 return {dir,root,cfg,dataDir,cache,good,bad,sv,newApp,verify,check};
}
test('bad cache fails startup, rebuilding from game restores startup and retains settings',async t=>{
 const f=await fixture(t);await assert.rejects(f.newApp,/cache文件无法读取/);
 await repair(f.dir,yes,free);assert.deepEqual(await f.verify(),f.bad);
});
test('existing backup preserves characters and archived weeks even with no remaining addon file',async t=>{
 const f=await fixture(t);fs.unlinkSync(f.sv);
 const b=JSON.parse(f.good),row=Object.values(b.records)[0],w=row.weekStart-604800;
 b.history[w]={[row.id]:{...row,weekStart:w,nextReset:row.weekStart,updatedAt:row.updatedAt-604800}};
 const data=path.join(f.dataDir,'upgrade-backups/123/data');
 write(path.join(data,'config.json'),f.cfg);write(path.join(data,'cache.json'),JSON.stringify(b));
 await repair(f.dir,yes,free);assert.deepEqual(await f.verify(),f.bad);
 assert.ok(JSON.parse(fs.readFileSync(f.cache)).history[w]);
});
test('healthy, cancelled, conflict and empty results leave original intact',async t=>{
 const f=await fixture(t);
 await repair(f.dir,async()=>false,free);f.check();
 await assert.rejects(repair(f.dir,yes,async()=>{throw Error('service active')}),/service active/);f.check();
 fs.unlinkSync(f.sv);await assert.rejects(repair(f.dir,yes,free),/没有找到/);f.check();
 write(f.cache,f.good);await repair(f.dir,()=>assert.fail(),free);assert.equal(fs.readFileSync(f.cache,'utf8'),f.good);
});
test('valid JSON padded with zeroes is recovered and exact original retained',async t=>{
 const f=await fixture(t);fs.unlinkSync(f.sv);const raw=Buffer.concat([Buffer.from(f.good),f.bad]);write(f.cache,raw);
 await repair(f.dir,yes,free);assert.deepEqual(await f.verify(),raw);
});
