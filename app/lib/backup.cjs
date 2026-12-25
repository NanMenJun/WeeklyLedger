'use strict';
const {normalizeDatabase}=require('./sync.cjs');
const plain=value=>value&&typeof value==='object'&&!Array.isArray(value);
const id=value=>typeof value==='string'&&/^[a-f0-9]{20}$/.test(value);
function validateBackup(input,now){
 if(!plain(input)||input.schemaVersion!==1||!plain(input.preferences)||!plain(input.cache)||input.cache.schemaVersion!==1||!plain(input.config)||!Array.isArray(input.config.roots))throw new Error('备份格式或版本无效');
 const allowed=new Set(['aliases','goals','vaultGoals','compact','hiddenAccounts','hiddenCharacters','customTasks','signatures','offers','gearWishes','characterOrder']);
 if(Object.keys(input.preferences).some(key=>!allowed.has(key)))throw new Error('备份包含未知设置字段');
 if(input.config.roots.length>20||input.config.roots.some(root=>typeof root!=='string'||root.length>2000))throw new Error('备份目录配置无效');
 const cache=input.cache;if(!plain(cache.accounts)||!plain(cache.records)||!plain(cache.history))throw new Error('备份缓存结构无效');
 if(Object.keys(cache.accounts).length>500)throw new Error('备份账号数超过限制');
 const accounts={};
 for(const [key,account]of Object.entries(cache.accounts)){
  if(!id(key)||account.id!==key||!id(account.rootId)||typeof account.name!=='string'||account.name.length>160)throw new Error('备份账号无效');
  accounts[key]={id:key,name:account.name,code:typeof account.code==='string'?account.code.slice(0,160):'子战网',rootId:account.rootId};
 }
 const tokens={demon:'DEMONHUNTER',mage:'MAGE',druid:'DRUID',paladin:'PALADIN',warrior:'WARRIOR',priest:'PRIEST',shaman:'SHAMAN',warlock:'WARLOCK',hunter:'HUNTER',monk:'MONK'};
 function records(value){
  if(!plain(value)||Object.keys(value).length>10000)throw new Error('备份角色列表无效');const result={};
  for(const [key,record]of Object.entries(value)){
   if(!plain(record)||!accounts[record.account]||key!==record.account+':'+record.guid||!Array.isArray(record.modules)||record.modules.length!==3)throw new Error('备份角色身份无效');
   const normalized=normalizeDatabase({schemaVersion:1,characters:{one:{...record,classToken:record.classToken||tokens[record.color]||'PRIEST',modules:{raid:record.modules[0],mythic:record.modules[1],world:record.modules[2]}}}},{root:'restore',folder:'restore'},now).characters[0];
   result[key]={...normalized,id:key,account:record.account};
  }
  return result;
 }
 const history={};for(const [week,data]of Object.entries(cache.history)){
  if(!/^\d+$/.test(week)||Number(week)>now+7*86400)throw new Error('备份历史周无效');
  if(Number(week)>=now-12*604800)history[week]=records(data);
 }
 return {preferences:JSON.parse(JSON.stringify(input.preferences)),config:{roots:input.config.roots},cache:{schemaVersion:1,accounts,records:records(cache.records),history}};
}
module.exports={validateBackup};
