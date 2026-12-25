'use strict';
const http=require('node:http');const fs=require('node:fs/promises');const path=require('node:path');const crypto=require('node:crypto');
const {SyncEngine,atomicJson}=require('./lib/sync.cjs');
const {validateBackup}=require('./lib/backup.cjs');
const ACTIVITIES=[{id:'raid',name:'团本',icon:'swords',unit:'名首领',thresholds:[]},{id:'mythic',name:'大秘境',icon:'key',unit:'次',thresholds:[]},{id:'world',name:'世界活动',icon:'mountain',unit:'次',thresholds:[]}];
async function discoverRoots(){
 const candidates=[path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','World of Warcraft','_retail_')];const roots=[];
 for(const root of candidates)if(await fs.stat(path.join(root,'WTF','Account')).then(stat=>stat.isDirectory()).catch(()=>false))roots.push(root);
 return roots;
}
async function installAddon(root,dataDir){
 const realRoot=await fs.realpath(root);const target=path.join(realRoot,'Interface','AddOns','WeeklyLedger');
 await fs.mkdir(target,{recursive:true});const actual=await fs.realpath(target);
 if(!actual.toLowerCase().startsWith(realRoot.toLowerCase()+path.sep))throw new Error('插件目标超出正式服目录');
 const existing=await fs.readdir(target);
 if(existing.length){const toc=await fs.readFile(path.join(target,'WeeklyLedger.toc'),'utf8').catch(()=>null);if(!toc?.includes('## X-WeeklyLedger-Owned: 1'))throw new Error('已有同名目录不是本程序管理的插件，未覆盖');}
 const backup=path.join(dataDir,'addon-backups',Date.now()+'-'+crypto.randomBytes(3).toString('hex'));await fs.mkdir(backup,{recursive:true});
 let interfaceVersion=null;
 try{const info=await fs.readFile(path.join(realRoot,'..','.build.info'),'utf8');const lines=info.split(/\r?\n/);const versionIndex=lines[0].split('|').findIndex(field=>field.startsWith('Version!'));const version=lines.find(line=>line.endsWith('|wow'))?.split('|')[versionIndex];const parts=version?.split('.').map(Number);if(parts?.length>=3&&parts.slice(0,3).every(Number.isInteger))interfaceVersion=parts[0]*10000+parts[1]*100+parts[2];}catch(error){if(error.code!=='ENOENT')throw error;}
 for(const name of ['WeeklyLedger.toc','WeeklyLedger.lua']){
  const file=path.join(target,name);if(existing.includes(name))await fs.copyFile(file,path.join(backup,name));
  let content=await fs.readFile(path.join(__dirname,'addon','WeeklyLedger',name),'utf8');
  if(name.endsWith('.toc')&&interfaceVersion)content=content.replace(/## Interface: \d+/,`## Interface: ${interfaceVersion}`);
  const temporary=file+'.weekly-temp';await fs.writeFile(temporary,content);await fs.rename(temporary,file);
 }
 return {installed:true,message:'采集插件已安装。请启动或重启游戏，登录角色后正常退出或 /reload。'};
}
async function createApp({dataDir=path.join(__dirname,'data'),webRoot=null,autoDiscover=true}={}){
 if(!webRoot)webRoot=await fs.stat(path.join(__dirname,'web')).then(()=>path.join(__dirname,'web')).catch(()=>path.join(__dirname,'..','界面模板'));
 const engine=new SyncEngine({dataDir});await engine.init();if(autoDiscover&&!engine.config.roots.length){const roots=await discoverRoots();if(roots.length)await engine.setRoots(roots);}
 await engine.scan();
 let preferences={};try{preferences=JSON.parse(await fs.readFile(path.join(dataDir,'preferences.json'),'utf8'));}catch(error){if(error.code!=='ENOENT')throw new Error('本地设置文件损坏，请先备份后恢复：'+error.message);}
 const identity={app:'WeeklyLedger',version:'0.2.5'};
 const updater=require('./lib/updates.cjs').createUpdater({base:__dirname,dataDir,current:identity.version});
 const token=crypto.randomBytes(32).toString('hex');let interval;let address;let preferenceWrites=Promise.resolve();
 function mutate(operation){const job=preferenceWrites.then(operation);preferenceWrites=job.catch(()=>{});return job;}
 function send(response,status,data,type='application/json; charset=utf-8'){
  response.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});response.end(type.startsWith('application/json')?JSON.stringify(data):data);
 }
 async function body(request){
  if(!request.headers['content-type']?.startsWith('application/json'))throw new Error('请求必须使用JSON');
  const chunks=[];let size=0;for await(const chunk of request){size+=chunk.length;if(size>(request.url==='/api/restore'?32:4)*1024*1024)throw new Error('请求超过本地导入大小限制');chunks.push(chunk);}return JSON.parse(Buffer.concat(chunks).toString('utf8'));
 }
 function state(week=null){return {...engine.view(week),activities:ACTIVITIES};}
 const server=http.createServer(async(request,response)=>{
  try{
   const host=request.headers.host;const expectedHost=address?'127.0.0.1:'+address.port:null;
   if(host!==expectedHost&&host!=='localhost:'+address?.port)return send(response,403,{error:'仅允许本机访问'});
   const origin=request.headers.origin;const site=request.headers['sec-fetch-site'];
   const url=new URL(request.url,'http://'+host);
   const navigation=request.method==='GET'&&request.headers['sec-fetch-dest']==='document'&&['/','/index.html'].includes(url.pathname);
   if((site==='cross-site'&&!navigation)||(site==='same-site'&&(url.pathname==='/demo-data.js'||url.pathname.startsWith('/api/')))||(origin&&origin!=='http://'+host))return send(response,403,{error:'拒绝跨站访问'});
   if(request.method==='POST'){
    if(request.headers['x-weekly-csrf']!==token)return send(response,403,{error:'本地会话已失效，请刷新页面'});
    const payload=await body(request);
    if(url.pathname==='/api/update/check')return send(response,200,await updater.check());
    if(url.pathname==='/api/update/install'){
     if(path.resolve(dataDir)!==path.join(__dirname,'data')||address.port!==(Number(process.env.WEEKLY_LEDGER_PORT)||4174))throw Error('请从启动.cmd 启动正式版再升级。');
     await preferenceWrites;
     return send(response,202,await updater.install(payload.version));
    }
    if(url.pathname==='/api/preferences'){
     if(!payload||typeof payload!=='object'||Array.isArray(payload))throw new Error('设置结构无效');
     await mutate(async()=>{await atomicJson(path.join(dataDir,'preferences.json'),payload);preferences=payload;});return send(response,200,{ok:true});
    }
    if(url.pathname==='/api/config'){await mutate(()=>engine.setRoots(payload.roots));await engine.scan();return send(response,200,state());}
    if(url.pathname==='/api/restore'){
     const next=validateBackup(payload,engine.now());
     await mutate(async()=>{engine.hold=true;
     try{
      while(engine.busy)await new Promise(resolve=>setTimeout(resolve,10));
      const previous={schemaVersion:1,preferences,config:engine.config,cache:{schemaVersion:1,accounts:engine.accounts,records:engine.records,history:engine.history}};
      await fs.mkdir(path.join(dataDir,'backups'),{recursive:true});await atomicJson(path.join(dataDir,'backups','before-restore-'+Date.now()+'.json'),previous);
      try{
       await atomicJson(path.join(dataDir,'config.json'),next.config);await atomicJson(path.join(dataDir,'cache.json'),next.cache);await atomicJson(path.join(dataDir,'preferences.json'),next.preferences);
      }catch(error){await atomicJson(path.join(dataDir,'config.json'),previous.config);await atomicJson(path.join(dataDir,'cache.json'),previous.cache);await atomicJson(path.join(dataDir,'preferences.json'),previous.preferences);throw error;}
      engine.config=next.config;engine.records=next.cache.records;engine.accounts=next.cache.accounts;engine.history=next.cache.history;preferences=next.preferences;engine.fileVersions.clear();
     }finally{engine.hold=false;}});
     await engine.scan();
     return send(response,200,{ok:true,message:'已恢复。覆盖前的数据已自动备份。'});
    }
    if(url.pathname==='/api/scan'){await engine.scan();return send(response,200,state());}
    if(url.pathname==='/api/stop'){
     await preferenceWrites;while(engine.busy)await new Promise(resolve=>setTimeout(resolve,10));
     send(response,200,{ok:true});setImmediate(()=>{clearInterval(interval);server.close();server.closeIdleConnections();});return;
    }
    if(url.pathname==='/api/install-addon'){
     if(!engine.config.roots.includes(payload.root))throw new Error('请先保存并验证游戏目录');return send(response,200,await mutate(()=>installAddon(payload.root,dataDir)));
    }
    return send(response,404,{error:'接口不存在'});
   }
   if(request.method!=='GET')return send(response,405,{error:'方法不支持'});
   if(url.pathname==='/api/state'){
    const week=url.searchParams.get('week');if(week!==null&&!/^\d{9,12}$/.test(week))throw new Error('周次无效');return send(response,200,state(week?Number(week):null));
   }
   if(url.pathname==='/api/update/status')return send(response,200,updater.status(url.searchParams.get('id')));
   if(url.pathname==='/api/health')return send(response,200,{...identity,instance:crypto.createHash('sha256').update(path.resolve(__dirname)).digest('hex')});
   if(url.pathname==='/api/backup'){
    const cache=JSON.parse(await fs.readFile(path.join(dataDir,'cache.json'),'utf8'));
    response.setHeader('Content-Disposition','attachment; filename="weekly-ledger-backup.json"');return send(response,200,{schemaVersion:1,createdAt:Date.now(),preferences,config:engine.config,cache});
   }
   if(url.pathname==='/demo-data.js'){
    const json=value=>JSON.stringify(value).replace(/</g,'\\u003c');
    return send(response,200,'window.WeeklyDemo='+json(state())+';window.WeeklyPreferences='+json(preferences)+';window.WeeklyRuntime='+json({csrf:token})+';','text/javascript; charset=utf-8');
   }
   const names=new Set(['index.html','updates.js','updates.css','styles.css','app.js','custom-goals.js','custom-goals-ui.js','visibility.js','vault-metrics.js','tracking-prompts.js','live-client.js','ui-data.js','character-order.js','gear.css','season.js','gear-model.js','gear-art.js','gear-icons.js','gear.js','wish-model.js','wish-ui.js','wishes.css']);
   const name=url.pathname==='/'?'index.html':url.pathname.slice(1);if(!names.has(name))return send(response,404,{error:'文件不存在'});
   const extension=path.extname(name);const type=extension==='.html'?'text/html; charset=utf-8':extension==='.css'?'text/css; charset=utf-8':'text/javascript; charset=utf-8';
   return send(response,200,await fs.readFile(path.join(webRoot,name)),type);
  }catch(error){send(response,400,{error:error.message});}
 });
 return {engine,server,token,async start(port=4174){await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});address=server.address();interval=setInterval(()=>void engine.scan(),5000);interval.unref();return address;},async close(){clearInterval(interval);await new Promise(resolve=>server.close(resolve));}};
}
module.exports={createApp,installAddon,discoverRoots};
if(require.main===module){createApp().then(async app=>{const address=await app.start(Number(process.env.WEEKLY_LEDGER_PORT)||4174);console.log('周常手册已启动：http://127.0.0.1:'+address.port);}).catch(error=>{console.error('启动失败：'+error.message);process.exitCode=1;});}

