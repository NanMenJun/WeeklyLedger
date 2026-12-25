const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs/promises');const os=require('node:os');const path=require('node:path');
const {createApp}=require('../app/server.cjs');
test('local HTTP API rejects cross-site writes and persists preferences',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'weekly-api-'));const app=await createApp({dataDir:dir,autoDiscover:false});
 try{
  const address=await app.start(0);const base='http://127.0.0.1:'+address.port;
  assert.equal((await fetch(base+'/api/state')).status,200);
  assert.equal((await fetch(base+'/demo-data.js',{headers:{'Sec-Fetch-Site':'same-site'}})).status,403);
  assert.equal((await fetch(base+'/api/preferences',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://evil.test','X-Weekly-CSRF':app.token},body:'{}'})).status,403);
  assert.equal((await fetch(base+'/api/preferences',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
  const saved=await fetch(base+'/api/preferences',{method:'POST',headers:{'Content-Type':'application/json','X-Weekly-CSRF':app.token},body:JSON.stringify({hiddenCharacters:['a'],customTasks:[]})});assert.equal(saved.status,200);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(dir,'preferences.json'),'utf8')).hiddenCharacters,['a']);
  assert.equal((await fetch(base+'/data/preferences.json')).status,404);
  const backup=await (await fetch(base+'/api/backup')).json();
  const restored=await fetch(base+'/api/restore',{method:'POST',headers:{'Content-Type':'application/json','X-Weekly-CSRF':app.token},body:JSON.stringify(backup)});assert.equal(restored.status,200);
  assert.equal((await fs.readdir(path.join(dir,'backups'))).length,1);
  assert.equal((await fetch(base+'/demo-data.js',{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
 }finally{await app.close();await fs.rm(dir,{recursive:true,force:true});}
});

const {installAddon}=require('../app/server.cjs');
test('addon install uses build metadata and refuses unrelated folders',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'weekly-install-'));
 try{const root=path.join(dir,'_retail_');await fs.mkdir(root,{recursive:true});await fs.writeFile(path.join(dir,'.build.info'),'Branch!STRING:0|Version!STRING:0|Product!STRING:0\ncn|13.0.2.1|wow\n');
 await installAddon(root,path.join(dir,'data'));const target=path.join(root,'Interface','AddOns','WeeklyLedger');assert.match(await fs.readFile(path.join(target,'WeeklyLedger.toc'),'utf8'),/Interface: 130002/);
 await fs.writeFile(path.join(target,'WeeklyLedger.toc'),'unrelated');await assert.rejects(()=>installAddon(root,path.join(dir,'data')));assert.equal(await fs.readFile(path.join(target,'WeeklyLedger.toc'),'utf8'),'unrelated');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

