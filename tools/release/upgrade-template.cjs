'use strict';
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const online=process.argv[2]==='--online',id=process.argv[3];
const job=path.dirname(__dirname);
if(online&&(!/^[a-f0-9]{32}$/.test(id)||path.basename(job)!=='update-'+id||path.basename(path.dirname(job))!=='data'))throw Error('升级目录无效');
const base=path.resolve(__dirname,online?'../../..':'..'),{version,versions,files:plan}=require('./plan.json');
const digest=buf=>crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
const hash=p=>fs.existsSync(p)?digest(fs.readFileSync(p)):null;
const url='http://127.0.0.1:'+(Number(process.env.WEEKLY_LEDGER_PORT)||4174);
const backup=path.join(base,'data','upgrade-backups',String(Date.now()));
function ensure(file){fs.mkdirSync(path.dirname(file),{recursive:true});return file}
async function health(){
 try{const r=await fetch(url+'/api/health',{signal:AbortSignal.timeout(1800)});if(!r.ok)throw Error('无法识别本地服务');return await r.json()}
 catch(e){if(e.cause?.code==='ECONNREFUSED')return null;throw e}
}
async function stop(){
 const info=await health();
 if(!info)return;
 if(info.app!=='WeeklyLedger'||info.instance!==digest(base).toLowerCase())throw Error('另一份程序正在运行，请先在那份程序的「账号与数据」中停止服务。');
 const boot=await fetch(url+'/demo-data.js');
 if(!boot.ok)throw Error('无法读取当前后台状态');
 const match=(await boot.text()).match(/window\.WeeklyRuntime=(\{[^;]+\});/);
 if(!match)throw Error('请先在「账号与数据」停止本地服务。');
 const r=await fetch(url+'/api/stop',{method:'POST',headers:{'Content-Type':'application/json','X-Weekly-CSRF':JSON.parse(match[1]).csrf},body:'{}'});
 if(!r.ok)throw Error('服务停止失败，未更新文件');
 for(let i=0;i<40;i++){
  await new Promise(resolve=>setTimeout(resolve,100));
  if(!await health())return;
 }
 throw Error('本地服务尚未停止，请稍后重新运行更新。');
}
async function boot(){
 execFileSync(process.execPath,[path.join(base,'launcher.cjs'),'--no-open'],{cwd:base,stdio:'inherit',windowsHide:true});
 const ready=await health();
 if(ready?.version!=='__VERSION__')throw Error('请重新双击启动.cmd 并检查版本。');
}
async function update(){
 const test=process.argv.includes('--check-install');
 if(version!=='__VERSION__'||!versions.length||!plan.length)throw Error('更新清单与版本不匹配');
 let matches=versions.map((_,i)=>i);
 const seen=new Set();
 for(const f of plan){
  if(!/^(?:(?:web|lib)\/[\w.-]+|addon\/WeeklyLedger\/WeeklyLedger\.(lua|toc)|launcher\.cjs|server\.cjs|使用说明\.md|启动\.cmd|NODE-LICENSE\.txt|runtime\/node\.exe)$/.test(f.path)||f.path.includes('..')||seen.has(f.path))throw Error('文件路径无效');
  seen.add(f.path);
  if(!Array.isArray(f.previous)||f.previous.length!==versions.length||!/^[0-9A-F]{64}$/.test(f.sha256))throw Error('版本清单不完整');
  f.to=path.join(base,f.path);f.src=path.join(__dirname,'files',f.path);
  if(f.previous.some(old=>old!==f.sha256)&&hash(f.src)!==f.sha256)throw Error('更新包不完整，请重新解压 '+f.path);
  f.old=hash(f.to);
  matches=matches.filter(i=>f.previous[i]===f.old);
  if(f.old!==f.sha256&&!f.previous.includes(f.old))throw Error('现有程序文件与支持的版本不匹配，未覆盖 '+f.path);
 }
 if(!fs.existsSync(path.join(base,'launcher.cjs')))throw Error('请把升级包解压到原周常手册文件夹');
 const changed=plan.filter(f=>f.old!==f.sha256);
 if(changed.length&&matches.length!==1)throw Error('无法确认原版本，未修改文件。请检查安装目录和版本。');
 console.log(changed.length?'已识别 v'+versions[matches[0]]+'，将直接升级至 v'+version:'本地程序已是 v'+version);
 if(!changed.length&&test)return;
 if(!test)await stop();
 try{
  if(!test&&changed.length){
   for(const name of ['cache.json','preferences.json','config.json']){
    const src=path.join(base,'data',name);
    if(fs.existsSync(src))fs.copyFileSync(src,ensure(path.join(backup,'data',name)));
   }
  }
  for(const f of changed)if(f.old)fs.copyFileSync(f.to,ensure(path.join(backup,f.path)));
  for(const f of changed){
   const tmp=f.to+'.new-'+process.pid;
   fs.copyFileSync(f.src,ensure(tmp));fs.renameSync(tmp,f.to);f.written=true;
   if(hash(f.to)!==f.sha256)throw Error('写入校验失败 '+f.path);
  }
  if(!test)await boot();
 }catch(e){
  if(!test)await stop();
  for(const f of changed.filter(f=>f.written)){
   if(f.old)fs.copyFileSync(path.join(backup,f.path),f.to);
   else if(hash(f.to)===f.sha256)fs.unlinkSync(f.to);
  }
  if(!test)execFileSync(process.execPath,[path.join(base,'launcher.cjs'),'--no-open'],{cwd:base,stdio:'inherit',windowsHide:true});
  throw e;
 }
 console.log('v__VERSION__ 程序更新完成，变更 '+changed.length+' 个文件。角色数据和设置保持原位。');
 if(test)return;
 const addonFiles=plan.filter(f=>f.path.startsWith('addon/'));
 if(addonFiles.some(f=>f.old!==f.sha256)){
  const config=path.join(base,'data','config.json');
  const roots=fs.existsSync(config)?JSON.parse(fs.readFileSync(config,'utf8')).roots:[];
  const {installAddon}=require(path.join(base,'server.cjs'));
  const lua=addonFiles.find(f=>f.path.endsWith('.lua'));
  const toc=addonFiles.find(f=>f.path.endsWith('.toc'));
  // The installer adjusts Interface for the local client. Compare the plugin version separately.
  const addonVersion=file=>fs.readFileSync(file,'utf8').match(/^## Version: (.+)$/m)?.[1];
  let count=0,existing=0;
  for(const root of roots){
   const target=path.join(root,'Interface','AddOns','WeeklyLedger','WeeklyLedger.toc');
   if(!fs.existsSync(target))continue;
   existing++;
   try{
    const installed=hash(path.join(path.dirname(target),'WeeklyLedger.lua'));
    if(installed===lua.sha256&&addonVersion(target)===addonVersion(toc.to))continue;
    if(installed&&installed!==lua.sha256&&!lua.previous.includes(installed))throw Error('游戏目录内的插件有未知改动，已保留');
    await installAddon(root,path.join(base,'data'));count++;
   }catch(e){console.error('采集插件更新失败：'+e.message+'。请在账号与数据中重试。');process.exitCode=1;}
  }
  if(count)console.log('已更新 '+count+' 个现有采集插件。请重启游戏，登录角色等待 10 秒后 /reload。');
  else if(!existing)console.log('请在「账号与数据」点击「安装/更新采集插件」。');
 }
 console.log('请刷新原网页或双击启动.cmd。');
}
function report(state,message){
 if(!online)return;
 const tmp=path.join(job,'result.tmp');
 fs.writeFileSync(tmp,JSON.stringify({state,message,version}));
 fs.renameSync(tmp,path.join(job,'result.json'));
}
update().then(()=>{
 if(process.exitCode)report('warning','看板已升级，采集插件更新失败。请刷新页面，在「账号与数据」里重试安装插件。');
 else report('success','已升级至 v'+version);
},e=>{
 console.error('升级未完全成功：'+e.message);process.exitCode=1;
 report('error','升级未完成。请刷新并核对版本，查看 data/update-'+id+'/update.log。');
});
