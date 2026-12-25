'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync,spawnSync}=require('node:child_process');
const write=(file,text)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text)};
const digest=s=>crypto.createHash('sha256').update(s).digest('hex').toUpperCase();
function build(t){
 const tmp=fs.mkdtempSync(path.resolve(__dirname,'../test-upgrade-'));
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const work=path.join(tmp,'work'),tools=path.join(work,'gear-live');
 fs.mkdirSync(tools,{recursive:true});
 for(const name of ['package-update.cjs','upgrade-template.cjs'])
  fs.copyFileSync(path.resolve(__dirname,'../tools/release',name),path.join(tools,name));
 const versions=[1,2,3,4].map(n=>({
  'server.cjs':"exports.info={app:'WeeklyLedger',version:'0.2."+n+"'};",
  'web/app.js':'本地版 v0.2.'+n,
  '使用说明.md':'本地版 v0.2.'+n,
  'launcher.cjs':'','runtime/node.exe':'unchanged',
  'web/season.js':n===2?'temporary change':'original',
  'addon/WeeklyLedger/WeeklyLedger.lua':n<3?'old':'fixed',
  'addon/WeeklyLedger/WeeklyLedger.toc':'## Version: '+(n<3?'0.2.0':'0.2.3'),
  ...(n>=2?{'lib/deduplicate.cjs':'dedup'}:{})
 }));
 for(const [i,src] of versions.slice(0,3).entries()){
  const version='0.2.'+(i+1),files=Object.entries(src).map(([path,data])=>({path,sha256:digest(data)}));
  write(path.join(work,'release-v'+version+'.json'),JSON.stringify({version,files}));
 }
 function install(base,files){for(const [k,v] of Object.entries(files))write(path.join(base,k),v)}
 install(path.join(tmp,'outputs/周常手册'),versions[3]);
 const stage=execFileSync(process.execPath,[path.join(tools,'package-update.cjs')],{encoding:'utf8'}).trim();
 function setup(n){
  const dir=path.join(tmp,'install-'+n);
  install(dir,versions[n-1]);
  write(path.join(dir,'data/preferences.json'),'{"alias":"local"}');
  fs.cpSync(stage,dir,{recursive:true});
  const run=()=>spawnSync(process.execPath,[path.join(dir,'upgrade-0.2.4/upgrade.cjs'),'--check-install'],{encoding:'utf8'});
  return {dir,run};
 }
 return {setup,versions,stage};
}
test('one cumulative package upgrades all supported sources, including added and reverted files',t=>{
 const {setup,versions,stage}=build(t);
 assert.ok(!fs.existsSync(path.join(stage,'upgrade-0.2.4/files/runtime/node.exe')));
 for(const n of [1,2,3]){
  const {dir,run}=setup(n),result=run();
  assert.equal(result.status,0,result.stderr);
  assert.ok(result.stdout.includes('已识别 v0.2.'+n));
  for(const [file,text] of Object.entries(versions[3]))assert.equal(fs.readFileSync(path.join(dir,file),'utf8'),text);
  assert.equal(fs.readFileSync(path.join(dir,'data/preferences.json'),'utf8'),'{"alias":"local"}');
  assert.match(run().stdout,/已是 v0\.2\.4/);
 }
});
test('unknown files, mixed releases and corrupted package fail before writing',t=>{
 const {setup,versions}=build(t);
 for(const [n,file,data] of [[1,'web/app.js','local'],[2,'web/app.js',versions[2]['web/app.js']],[3,'upgrade-0.2.4/files/web/app.js','bad']]){
  const {dir,run}=setup(n);
  write(path.join(dir,file),data);
  assert.notEqual(run().status,0);
  assert.equal(fs.readFileSync(path.join(dir,'server.cjs'),'utf8'),versions[n-1]['server.cjs']);
  assert.equal(fs.readFileSync(path.join(dir,file),'utf8'),data);
  assert.ok(!fs.existsSync(path.join(dir,'data/upgrade-backups')));
 }
});
