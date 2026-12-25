'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawn,execFile}=require('node:child_process');
const run=require('node:util').promisify(execFile);
const key=require('./update-key.cjs');
const releases='https://github.com/NanMenJun/WeeklyLedger/releases/';
const system=path.join(process.env.SystemRoot||'C:\\Windows','System32');
const validVersion=v=>typeof v==='string'&&/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(v);
function newer(a,b){
 if(!validVersion(a)||!validVersion(b))throw Error('无法识别版本号');
 const target=a.split('.').map(Number),current=b.split('.').map(Number);
 for(let i=0;i<3;i++)if(target[i]!==current[i])return target[i]>current[i];
 return false;
}
function verifyManifest(raw,publicKey=key){
 let x;
 try{
  const {payload,signature}=JSON.parse(raw);
  const data=Buffer.from(payload,'base64');
  if(!crypto.verify('sha256',data,publicKey,Buffer.from(signature,'base64')))throw Error();
  x=JSON.parse(data);
 }catch{throw Error('更新清单签名验证失败，已停止更新。')}
 if(x.app!=='WeeklyLedger'||!validVersion(x.version)||!Array.isArray(x.from)||!x.from.every(validVersion)||
    !Number.isSafeInteger(x.size)||x.size<=0||x.size>64*1024*1024||!/^[a-f0-9]{64}$/.test(x.sha256)||
    typeof x.notes!=='string'||x.notes.length>3000)throw Error('更新清单格式异常，已停止更新。');
 return x;
}
function verifyArchive(data,manifest){
 if(data.length!==manifest.size||crypto.createHash('sha256').update(data).digest('hex')!==manifest.sha256)throw Error('更新包大小或校验值不匹配，未安装。');
}
async function proxy(){
 if(process.env.HTTPS_PROXY||process.env.https_proxy)return [];
 const reg=path.join(system,'reg.exe');
 const query=async name=>(await run(reg,['query','HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings','/v',name],{windowsHide:true})).stdout.trim().split(/\s+/).pop();
 try{
  if(await query('ProxyEnable')!=='0x1')return [];
  const value=await query('ProxyServer');
  const https=value.split(';').find(v=>v.startsWith('https='));
  const address=https?https.slice(6):value;
  if(/^(?:https?:\/\/)?[\w.-]+:\d+$/.test(address))return ['--proxy',address];
 }catch(e){if(e.code!==1)throw Error('读取系统代理设置失败。')}
 return [];
}
async function download(url,limit,seconds){
 const args=['--disable','--silent','--show-error','--fail','--location','--max-redirs','5','--proto','=https','--proto-redir','=https',
  '--connect-timeout','8','--max-time',String(seconds),'--max-filesize',String(limit),'--header','Cache-Control: no-cache',...await proxy(),url];
 try{
  const {stdout}=await run(path.join(system,'curl.exe'),args,{encoding:'buffer',windowsHide:true,timeout:(seconds+3)*1000,maxBuffer:limit+1});
  return stdout;
 }catch(e){
  if(e.code==='ENOENT')throw Error('系统缺少 curl.exe，请使用离线更新包。');
  throw Error('无法从 GitHub 下载更新信息或文件，请检查网络、稍后重试或使用离线包。');
 }
}
const unzip=String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=[IO.Compression.ZipFile]::OpenRead($env:WL_ZIP)
$prefix='upgrade-'+$env:WL_VERSION+'/'
try{
 $total=0
 foreach($item in $archive.Entries){
  if(!$item.FullName.StartsWith($prefix,[StringComparison]::Ordinal)){continue}
  $name=$item.FullName.Substring($prefix.Length)
  if($name -notmatch '^(plan\.json|upgrade\.cjs|files/([\w.-]+/)*[\w.-]+)$' -or $name.Contains('..')){throw 'entry'}
  $total+=$item.Length
  if($total -gt 134217728){throw 'size'}
  $target=[IO.Path]::Combine($env:WL_DIR,$item.FullName)
  [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
  [IO.Compression.ZipFileExtensions]::ExtractToFile($item,$target,$false)
 }
}finally{$archive.Dispose()}
`;
async function extract(zip,dest,version){
 const shell=path.join(system,'WindowsPowerShell','v1.0','powershell.exe');
 try{
  await run(shell,['-NoProfile','-NonInteractive','-Command',unzip],{windowsHide:true,timeout:30000,
   env:{...process.env,WL_ZIP:zip,WL_DIR:dest,WL_VERSION:version}});
 }catch{throw Error('更新包解压失败，请确认本地磁盘空间和写入权限。');}
}
function launch(entry,id,dir){
 return new Promise((resolve,reject)=>{
  const log=fs.openSync(path.join(dir,'update.log'),'a');
  try{
   const child=spawn(process.execPath,[entry,'--online',id],{cwd:dir,windowsHide:true,detached:true,stdio:['ignore',log,log]});
   child.once('error',()=>reject(Error('独立升级程序启动失败。')));
   child.once('spawn',()=>{child.unref();resolve()});
  }finally{fs.closeSync(log)}
 });
}
function createUpdater({base,dataDir,current,get=download,publicKey=key,start=launch}){
 let offer=null,checking=null,active=null;
 function status(id){
  if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))throw Error('无效升级编号');
  const file=path.join(dataDir,'update-'+id,'result.json');
  if(fs.existsSync(file)){
   const result=JSON.parse(fs.readFileSync(file,'utf8'));
   if(active===id)active=null;
   return result;
  }
  return {state:'running'};
 }
 async function check(){
  if(checking)return checking;
  checking=(async()=>{
   const m=verifyManifest(await get(releases+'latest/download/WeeklyLedger-Update.json',65536,18),publicKey);
   const available=newer(m.version,current);
   const supported=m.from.includes(current)&&fs.existsSync(path.join(base,'runtime/node.exe'));
   offer=available&&supported?m:null;
   return {current,version:m.version,notes:m.notes,size:m.size,available,supported};
  })();
  try{return await checking}finally{checking=null}
 }
 async function install(version){
  if(active&&status(active).state==='running')throw Error('已有升级正在进行');
  const m=offer;
  if(!m||version!==m.version||!newer(version,current))throw Error('请重新检查更新并确认版本。');
  const id=crypto.randomBytes(16).toString('hex');
  active=id;
  const dir=path.join(dataDir,'update-'+id);
  try{
   const bytes=await get(releases+'download/v'+version+'/WeeklyLedger-Update.zip',m.size,90);
   verifyArchive(bytes,m);
   fs.mkdirSync(dir);
   const zip=path.join(dir,'download.zip');
   fs.writeFileSync(zip,bytes,{flag:'wx'});
   await extract(zip,dir,version);
   const folder=path.join(dir,'upgrade-'+version);
   const plan=JSON.parse(fs.readFileSync(path.join(folder,'plan.json'),'utf8'));
   if(plan.version!==version||!plan.versions.includes(current))throw Error('升级包与当前版本不兼容。');
   await start(path.join(folder,'upgrade.cjs'),id,dir);
   return {id};
  }catch(e){active=null;throw e}
 }
 return {check,install,status};
}
module.exports={createUpdater,verifyManifest,verifyArchive,newer,extract};
