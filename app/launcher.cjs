'use strict';
const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');const {spawn}=require('node:child_process');
const root=__dirname;const base='http://127.0.0.1:'+(Number(process.env.WEEKLY_LEDGER_PORT)||4174);const instance=crypto.createHash('sha256').update(path.resolve(root)).digest('hex');
async function probe(){
 try{const response=await fetch(base+'/api/health',{signal:AbortSignal.timeout(800)});const data=await response.json();if(data.app!=='WeeklyLedger'||data.instance!==instance)throw new Error('4174端口已被其他程序或另一份周常手册占用');return true;}
 catch(error){if(error.message.includes('4174端口'))throw error;return false;}
}
(async()=>{
 if(!await probe()){
  fs.mkdirSync(path.join(root,'data'),{recursive:true});
  const log=fs.openSync(path.join(root,'data','server.log'),'a');let spawnError;
  const child=spawn(process.execPath,[path.join(root,'server.cjs')],{cwd:root,detached:true,windowsHide:true,stdio:['ignore',log,log]});child.on('error',error=>{spawnError=error;});child.unref();fs.closeSync(log);
  let ready=false;for(let index=0;index<90;index++){if(spawnError)throw spawnError;if(child.exitCode!==null)break;if(await probe()){ready=true;break;}await new Promise(resolve=>setTimeout(resolve,200));}
  if(!ready)throw new Error('本地服务未能启动，请查看 data/server.log；检查是否有旧程序占用4174端口');
 }
 if(!process.argv.includes('--no-open')){
  const browser=spawn('rundll32.exe',['url.dll,FileProtocolHandler',base],{windowsHide:true,detached:true,stdio:'ignore'});browser.on('error',error=>{console.error('浏览器未能打开，请手动访问 '+base+'：'+error.message);process.exitCode=1;});browser.unref();
 }
 console.log('周常手册已就绪：'+base);
})().catch(error=>{console.error('启动失败：'+error.message);process.exitCode=1;});
