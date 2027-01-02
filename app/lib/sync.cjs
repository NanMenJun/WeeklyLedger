'use strict';
const fs=require('node:fs/promises');const path=require('node:path');const crypto=require('node:crypto');
const {parseSavedVariables}=require('./lua-reader.cjs');
const {deduplicate}=require('./deduplicate.cjs');
const WEEK=604800;
const hash=value=>crypto.createHash('sha256').update(value).digest('hex').slice(0,20);
const list=value=>Array.isArray(value)?value:Object.values(value||{});
const text=(value,max=160)=>typeof value==='string'?value.slice(0,max):'';
const number=(value,min=0,max=100000)=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
function normalizeKeystone(value){
 if(!value)return {status:'loading',message:'尚未采集钥匙'};
 if(value.status==='none')return {status:'none'};
 if(value.status==='ok'&&Number.isInteger(value.mapId)&&number(value.mapId,1)&&Number.isInteger(value.level)&&number(value.level,1,1000))return {status:'ok',mapId:value.mapId,level:value.level,name:text(value.name)||'副本 #'+value.mapId};
 return {status:['loading','unsupported','error'].includes(value.status)?value.status:'error',message:text(value.message)||'钥匙数据无效'};
}
const classes={DEMONHUNTER:'demon',MAGE:'mage',DRUID:'druid',PALADIN:'paladin',WARRIOR:'warrior',PRIEST:'priest',SHAMAN:'shaman',WARLOCK:'warlock',HUNTER:'hunter',MONK:'monk',DEATHKNIGHT:'warrior',ROGUE:'hunter',EVOKER:'monk'};
function normalizeUpgrade(value){
 if(value===false)return false;
 if(!value||typeof value.track!=='string'||!/^\p{L}[\p{L}\p{M} '-]{0,39}$/u.test(value.track))return;
 if(![value.rank,value.max].every(n=>Number.isInteger(n)&&number(n,1,999)))return;
 return {track:value.track,rank:value.rank,max:value.max};
}
function normalizeGear(value){
 if(value==null)return null;
 const fail={status:'error',message:'装备快照无效，请更新插件后重新采集'};
 if(!['ok','loading','error','unsupported'].includes(value.status))return fail;
 const gear={status:value.status,message:text(value.message)};
 if(!value.items)return value.status==='ok'?fail:gear;
 if(typeof value.items!=='object'||!number(value.average,0,10000))return fail;
 gear.average=value.average;gear.items={};
 for(const [slot,item] of Object.entries(value.items)){
  if(!/^(?:[1235-9]|1[0-7])$/.test(slot)||!item||!Number.isSafeInteger(item.id)||item.id<1||!text(item.name)||!number(item.lv,1,10000))return fail;
  const stats={};
  for(const [name,n] of Object.entries(item.stats||{}).sort()){
   if(!['力量','敏捷','智力','耐力','暴击','急速','精通','全能','吸血','闪避','加速','护甲'].includes(name)||!number(n,0,10000000))return fail;
   stats[name]=n;
  }
  gear.items[slot]={id:item.id,name:text(item.name),lv:item.lv,type:text(item.type,50),stats,effect:text(item.effect,1400)};
  const upgrade=normalizeUpgrade(item.upgrade);
  if(upgrade!==undefined)gear.items[slot].upgrade=upgrade;
 }
 return gear;
}
function normalizeDatabase(raw,source,now){
 if(raw.schemaVersion!==1)throw new Error('不支持的数据格式版本，请更新本地程序或插件');
 if(!raw.characters||typeof raw.characters!=='object')throw new Error('角色列表缺失');
 const accountId=hash(path.resolve(source.root).toLowerCase()+'\0'+source.folder);
 const suffix=source.folder.match(/#(\d+)$/);
 const account={id:accountId,name:source.folder,code:suffix?'WOW'+suffix[1]:'子战网',rootId:hash(path.resolve(source.root).toLowerCase())};
 const characters=[];
 for(const record of Object.values(raw.characters)){
  if(!record||!text(record.guid)||!text(record.name)||!text(record.realm)||!number(record.updatedAt,1,now+300)||!number(record.nextReset,record.updatedAt-1,record.updatedAt+8*86400))throw new Error('角色身份、时间或周边界无效');
  if(characters.length>=1000)throw new Error('角色数量超过单文件限制');
  const nextReset=Math.round(record.nextReset/60)*60;const weekStart=nextReset-WEEK;
  const modules=['raid','mythic','world'].map((key,index)=>{
   const module=record.modules?.[key];
   if(!module||!['ok','unsupported','error','loading'].includes(module.status))throw new Error('模块状态缺失或无效');
   if(module.status!=='ok')return {id:key,status:module.status,message:text(module.message)||'暂未取得数据',slots:[],runs:null,count:null};
   const slots=list(module.slots).map(slot=>{
    if(!slot||!Number.isInteger(slot.index)||slot.index<1||slot.index>3||!Number.isInteger(slot.threshold)||!number(slot.threshold,1,1000)||!number(slot.progress)||!number(slot.level,0,1000))throw new Error('低保档位结构无效');
    return {index:slot.index,threshold:slot.threshold,progress:slot.progress,level:slot.level};
   }).sort((a,b)=>a.index-b.index);
   if(slots.length!==3||slots.some((slot,i)=>slot.index!==i+1||(i>0&&slot.threshold<=slots[i-1].threshold)))throw new Error('低保档位不完整');
   const runs=module.runs==null?null:list(module.runs);
   if(runs&&runs.some(level=>!number(level,1,1000)))throw new Error('层数记录无效');
   if(runs&&runs.length>10000)throw new Error('层数记录过多');
   const count=key==='mythic'&&number(module.count)?module.count:Math.max(...slots.map(slot=>slot.progress));
   const lockouts=index===0?list(module.lockouts).map(lock=>({name:text(lock.name),difficulty:text(lock.difficulty),total:number(lock.total,0,100)?lock.total:0,killed:number(lock.killed,0,100)?lock.killed:0,bosses:list(lock.bosses).slice(0,100).map(boss=>({name:text(boss.name),killed:boss.killed===true}))})):[];
   return {id:key,status:'ok',message:text(module.message),slots,runs:runs?.slice().sort((a,b)=>b-a)||null,count,lockouts};
  });
  const keystone=normalizeKeystone(record.keystone);
  const gear=normalizeGear(record.gear);
  const vaultChest=['ready','opened','claimed','none'].includes(record.vaultChest)?record.vaultChest:'unknown';
  const revision=hash(JSON.stringify([record.name,record.realm,record.classToken,weekStart,modules,keystone,...(vaultChest==="unknown"?[]:[vaultChest]),...(gear?.items?[gear.average,Object.values(gear.items).map(item=>[item.id,item.lv,item.stats,...(item.upgrade?[item.upgrade]:[])])]:[])]));
  characters.push({id:accountId+':'+record.guid,guid:record.guid,account:accountId,name:text(record.name,80),realm:text(record.realm,120),className:text(record.className,60),classToken:text(record.classToken,32),gear,color:classes[record.classToken]||'priest',mark:Array.from(record.name)[0],version:text(record.version),build:text(record.build),updatedAt:record.updatedAt,nextReset,weekStart,modules,counts:modules.map(module=>module.count),runs:modules[1].runs,delves:modules[2].runs,raid:null,lockouts:modules[0].lockouts||[],goals:[0,0,0],keystone,vaultChest,sourceState:'ok',revision});
 }
 return {account,characters};
}
async function atomicJson(file,data){
 const temp=file+'.tmp';await fs.writeFile(temp,JSON.stringify(data,null,2),'utf8');await fs.rename(temp,file);
}
class SyncEngine{
 constructor({dataDir,now=()=>Math.floor(Date.now()/1000)}){this.dataDir=dataDir;this.now=now;this.config={roots:[]};this.records={};this.accounts={};this.history={};this.metrics={total:0,success:0,failed:0,dirty:0,durationMs:0,updatedAt:null,errors:[]};this.fileVersions=new Map();this.busy=false;this.writeQueue=Promise.resolve();}
 async init(){
  await fs.mkdir(this.dataDir,{recursive:true});
  for(const name of ['config','cache']){
   try{const data=JSON.parse(await fs.readFile(path.join(this.dataDir,name+'.json'),'utf8'));if(name==='config'){if(!Array.isArray(data.roots)||data.roots.some(root=>typeof root!=='string'))throw new Error('目录配置无效');this.config={roots:data.roots};}else{if(data.schemaVersion!==1||!data.records||!data.accounts)throw new Error('缓存版本或结构无效');this.records=data.records;this.accounts=data.accounts;this.history=data.history||{};}}
   catch(error){if(error.code!=='ENOENT')throw new Error(`${name}文件无法读取：${error.message}`);}
  }
 }
 async setRoots(roots){
  if(!Array.isArray(roots)||roots.length>20||roots.some(root=>typeof root!=='string'||root.length>2000))throw new Error('游戏目录列表无效');
  const resolved=[];
  for(const input of roots){
   let root=await fs.realpath(path.resolve(input));
   if(await fs.stat(path.join(root,'_retail_')).then(stat=>stat.isDirectory()).catch(()=>false))root=await fs.realpath(path.join(root,'_retail_'));
   if(!await fs.stat(path.join(root,'WTF','Account')).then(stat=>stat.isDirectory()).catch(()=>false))throw new Error('目录中未找到 WTF/Account，请选择正式服目录');
   resolved.push(root);
  }
  const next={roots:[...new Set(resolved)]};await atomicJson(path.join(this.dataDir,'config.json'),next);this.config=next;this.fileVersions.clear();
 }
 async log(event){
  try{const file=path.join(this.dataDir,'sync.log');const size=await fs.stat(file).then(stat=>stat.size).catch(()=>0);if(size>2*1024*1024)await fs.rename(file,file+'.previous');await fs.appendFile(file,JSON.stringify({time:new Date().toISOString(),...event})+'\n');}catch(error){this.metrics.logError=error.message;}
 }
 async scan(){
  if(this.busy||this.hold)return;this.busy=true;const start=Date.now();const metrics={total:0,success:0,failed:0,dirty:0,errors:[],durationMs:0,updatedAt:this.now()};
  try{
   const accounts={...this.accounts},records={...this.records},locations=new Map(),versions=new Map();
   const history=Object.fromEntries(Object.entries(this.history).map(([week,rows])=>[week,{...rows}]));
   metrics.duplicates=0;metrics.ambiguous=0;
   for(const root of this.config.roots){
    const accountRoot=path.join(root,'WTF','Account');let folders;
    try{folders=await fs.readdir(accountRoot,{withFileTypes:true});}catch(error){metrics.failed++;metrics.errors.push({source:hash(root),message:'游戏目录不可读取：'+error.code});continue;}
    for(const folder of folders.filter(entry=>entry.isDirectory()).slice(0,500)){
     const rootKey=path.resolve(root).toLowerCase(),accountId=hash(rootKey+'\0'+folder.name);
     locations.set(accountId,{root:rootKey,dir:path.join(accountRoot,folder.name)});
     const file=path.join(accountRoot,folder.name,'SavedVariables','WeeklyLedger.lua');let stat;
     try{stat=await fs.stat(file);}catch(error){if(error.code!=='ENOENT'){metrics.failed++;metrics.errors.push({source:hash(file),message:error.code});}continue;}
     metrics.total++;
     const sourceId=hash(file);const version=stat.mtimeMs+':'+stat.size;
     try{
      if(stat.size>8*1024*1024)throw new Error('保存文件超过8MB限制');
      const actual=await fs.realpath(file);const actualRoot=await fs.realpath(accountRoot);if(!actual.toLowerCase().startsWith(actualRoot.toLowerCase()+path.sep))throw new Error('保存文件超出配置目录');
      const prior=this.fileVersions.get(file);
      const data=prior?.version===version?prior.data:normalizeDatabase(parseSavedVariables(await fs.readFile(file,'utf8')),{root,folder:folder.name},this.now());
      accounts[data.account.id]=data.account;
      for(const character of data.characters){
       const previous=records[character.id];if(previous&&previous.updatedAt>character.updatedAt)continue;
       if(previous&&previous.weekStart!==character.weekStart){history[previous.weekStart]??={};history[previous.weekStart][previous.id]=previous;}
       records[character.id]=character;
      }
      versions.set(file,{version,data});metrics.success++;
     }catch(error){metrics.failed++;metrics.dirty++;metrics.errors.push({source:sourceId,message:error.message});for(const record of Object.values(records))if(record.account===accountId)records[record.id]={...record,sourceState:'error'};}
    }
   }
   await deduplicate(records,history,locations,metrics);
   const cutoff=this.now()-12*WEEK;for(const week of Object.keys(history))if(Number(week)<cutoff||!Object.keys(history[week]).length)delete history[week];
   await atomicJson(path.join(this.dataDir,'cache.json'),{schemaVersion:1,accounts,records,history});
   Object.assign(this,{accounts,records,history,fileVersions:versions});
  }catch(error){metrics.failed++;metrics.errors.push({source:'local-cache',message:error.message});}
  finally{metrics.durationMs=Date.now()-start;this.metrics=metrics;this.busy=false;void this.log({type:'scan',total:metrics.total,success:metrics.success,failed:metrics.failed,dirty:metrics.dirty,duplicates:metrics.duplicates,ambiguous:metrics.ambiguous,durationMs:metrics.durationMs});}
 }
 view(weekStart=null){
  const rootIds=new Set(this.config.roots.map(root=>hash(path.resolve(root).toLowerCase())));
  const accounts=Object.values(this.accounts).filter(account=>rootIds.has(account.rootId));const accountIds=new Set(accounts.map(account=>account.id));
  const records=weekStart?{...this.history[weekStart],...Object.fromEntries(Object.entries(this.records).filter(([,record])=>record.weekStart===weekStart))}:this.records;
  const now=this.now();
  const characters=Object.values(records).filter(char=>accountIds.has(char.account)).map(char=>{
   const stale=!weekStart&&now>=char.nextReset;
   return {...char,vaultChest:stale?'unknown':char.vaultChest??'unknown',counts:stale?null:char.counts,runs:stale?null:char.runs,delves:stale?null:char.delves,lockouts:stale?[]:char.lockouts,modules:char.modules.map(module=>stale?{...module,status:'stale',message:'本周尚未同步',runs:null,lockouts:[]}:module),updated:new Date(char.updatedAt*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}),stale};
  });
  const knownStarts=Object.values(this.records).map(record=>record.weekStart);
  const latest=knownStarts.length?Math.max(...knownStarts):null;
  const currentWeekStart=latest===null?null:latest+Math.max(0,Math.floor((now-latest)/WEEK))*WEEK;
  return {mode:'local',accounts,characters,metrics:this.metrics,roots:this.config.roots,weeks:[...new Set([...Object.keys(this.history).map(Number),...knownStarts])].sort((a,b)=>b-a),now,currentWeekStart,selectedWeek:weekStart};
 }
}
module.exports={SyncEngine,normalizeDatabase,atomicJson};

