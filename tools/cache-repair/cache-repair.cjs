'use strict';
const fs=require('node:fs'),path=require('node:path'),net=require('node:net');
const {createInterface}=require('node:readline/promises');
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
const read=p=>fs.readFileSync(p);
const json=p=>JSON.parse(read(p).toString('utf8'));
function checkPort(){
 return new Promise((resolve,reject)=>{
  const s=net.createServer();
  s.once('error',()=>reject(Error('本机 4174 端口正在使用或不可用。请先在周常手册的「账号与数据」停止服务，或重启电脑后先运行本工具。')));
  s.listen(4174,'127.0.0.1',()=>s.close(resolve));
 });
}
function directories(dir){
 if(!fs.existsSync(dir))return [];
 return fs.readdirSync(dir,{withFileTypes:true}).filter(e=>!e.isSymbolicLink());
}
async function repair(base,ask,guard=checkPort){
 const data=path.join(base,'data'),cache=path.join(data,'cache.json');
 for(const file of ['server.cjs','lib/sync.cjs','lib/backup.cjs','启动.cmd']){
  if(!fs.existsSync(path.join(base,file)))throw Error('请把压缩包内的两个文件一起解压到原「启动.cmd」旁边。');
 }
 const {validateBackup}=require(path.join(base,'lib/backup.cjs'));
 const {SyncEngine}=require(path.join(base,'lib/sync.cjs'));
 console.log('周常手册 · 缓存检查    不上传数据，不修改游戏文件');
 if(!fs.existsSync(cache))return console.log('未发现 data/cache.json。请确认放对了目录，若已改名请先保留原文件。');
 if(!fs.lstatSync(cache).isFile())throw Error('缓存路径不是普通文件。');
 const source=read(cache);
 let parsed=true;
 try{JSON.parse(source.toString('utf8'))}catch(e){if(!(e instanceof SyntaxError))throw e;parsed=false}
 if(parsed)return console.log('cache.json 可以解析。本工具仅处理 JSON 解析错误，没有修改文件。若仍无法启动，请查看 data/server.log 的最后几行。');
 console.log('确认 cache.json 无法解析，当前尚未改动任何文件。');
 const cfg=path.join(data,'config.json'),prefs=path.join(data,'preferences.json');
 const originals=new Map([[cache,source]]);
 for(const file of [cfg,prefs]){
  if(!fs.existsSync(file))continue;
  const bytes=read(file);originals.set(file,bytes);
  try{if(!plain(JSON.parse(bytes.toString('utf8'))))throw Error()}catch{throw Error('另有 '+path.basename(file)+' 无法解析，已停止。请保留 data 文件夹。')}
 }
 const config=originals.has(cfg)?json(cfg):{roots:[]};
 if(!Array.isArray(config.roots)||!config.roots.every(r=>typeof r==='string'&&path.isAbsolute(r)))throw Error('游戏目录配置异常，请保留 data 文件夹。');
 const roots=c=>JSON.stringify(c.roots.map(r=>path.resolve(r).toLowerCase()).sort());
 const list=[];
 let skipped=0;
 function offer(file,kind,load){
  try{
   const stat=fs.statSync(file);
   if(!stat.isFile()||stat.size>64*1024*1024)throw Error();
   const b=load();
   if(!b.config||roots(b.config)!==roots(config))throw Error();
   validateBackup({schemaVersion:1,cache:b.cache,preferences:{},config},Math.floor(Date.now()/1000));
   const count=Object.keys(b.cache.records).length,weeks=Object.keys(b.cache.history).length;
   if(!count&&!weeks)return;
   list.push({kind,cache:b.cache,count,weeks,time:stat.mtimeMs});
  }catch{skipped++}
 }
 const cleaned=source.toString('utf8').replace(/^\uFEFF/,'').replace(/\0+$/,'');
 if(cleaned&&cleaned!==source.toString('utf8'))offer(cache,'原缓存去除异常首尾字符',()=>({cache:JSON.parse(cleaned),config}));
 const tmp=cache+'.tmp';
 if(fs.existsSync(tmp))offer(tmp,'临时缓存',()=>({cache:json(tmp),config}));
 const backups=path.join(data,'backups'),updates=path.join(data,'upgrade-backups');
 for(const e of directories(backups)){
  if(!e.isFile()||!e.name.endsWith('.json'))continue;
  const file=path.join(backups,e.name);
  offer(file,'自动备份',()=>json(file));
 }
 for(const e of directories(updates)){
  if(!e.isDirectory())continue;
  const dir=path.join(updates,e.name,'data'),file=path.join(dir,'cache.json');
  if(fs.existsSync(file))offer(file,'升级前备份',()=>({cache:json(file),config:json(path.join(dir,'config.json'))}));
 }
 list.sort((a,b)=>b.time-a.time);
 const best=list[0];
 if(skipped)console.log('跳过不匹配、不可读或不完整的备份 '+skipped+' 份。');
 if(best)console.log('可用来源：'+best.kind+'，'+new Date(best.time).toLocaleString('zh-CN')+'，'+best.count+' 个缓存角色，'+best.weeks+' 个历史周。');
 else if(!config.roots.length)throw Error('未找到匹配备份或游戏目录。原文件未改动，请保留 data 文件夹并反馈。');
 else console.log('未找到匹配备份，将尝试从游戏插件存档重建。仅存在于原缓存中的角色和历史可能无法找回。');
 console.log('将先备份原文件，再尝试恢复缓存。保留现有设置、心愿单和自定义目标。');
 if(!await ask())return console.log('已取消，未写入任何文件。');
 await guard();
 function unchanged(){
  for(const [file,bytes] of originals)if(!bytes.equals(read(file)))throw Error('检查期间数据有变化，请停止服务并重新检查。');
 }
 unchanged();
 const stage=fs.mkdtempSync(path.join(data,'cache-recovery-'));
 for(const [file,bytes] of originals){
  const dest=path.join(stage,'original-'+path.basename(file));
  fs.writeFileSync(dest,bytes,{flag:'wx'});
  if(!read(dest).equals(bytes))throw Error('备份校验失败。');
 }
 console.log('原文件备份位于 data/'+path.basename(stage)+'/，请保留。');
 const fresh=path.join(stage,'cache.json');
 if(best)fs.writeFileSync(fresh,JSON.stringify(best.cache,null,2));
 const engine=new SyncEngine({dataDir:stage});
 await engine.init();engine.config=config;
 await engine.scan();
 if(engine.metrics.failed)throw Error('有 '+engine.metrics.failed+' 处读取或写入错误，未替换原缓存。请确认游戏目录可访问。');
 const snapshot=json(fresh);
 validateBackup({schemaVersion:1,config,preferences:{},cache:snapshot},Math.floor(Date.now()/1000));
 const count=Object.keys(snapshot.records).length,weeks=Object.keys(snapshot.history).length;
 if(!count)throw Error('没有找到可恢复的角色，原缓存保持不变。请确认游戏目录和插件存档。');
 await guard();unchanged();
 fs.renameSync(fresh,cache);
 console.log('缓存已恢复，包含 '+count+' 个缓存角色、'+weeks+' 个历史周。请双击原「启动.cmd」并核对记录。');
}
module.exports={repair};
if(require.main===module){
 const ask=async()=>{
  const dialog=createInterface({input:process.stdin,output:process.stdout});
  try{return (await dialog.question('输入 1 并回车确认修复，其他输入取消：')).trim()==='1'}finally{dialog.close()}
 };
 repair(__dirname,ask).catch(e=>{
  console.error('未完成修复。'+(e.code?'文件或系统错误 '+e.code+'，请检查解压位置与文件权限。':e.message));
  process.exitCode=1;
 });
}
