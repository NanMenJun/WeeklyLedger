'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../outputs'),base=path.join(root,'周常手册');
const work=path.resolve(__dirname,'..');
const version=fs.readFileSync(path.join(base,'server.cjs'),'utf8').match(/app:'WeeklyLedger',version:'(\d+\.\d+\.\d+)'/)?.[1];
if(!version||!['web/app.js','使用说明.md'].every(name=>fs.readFileSync(path.join(base,name),'utf8').includes('本地版 v'+version)))throw Error('请统一服务、网页和说明文档的发布版本');
if(process.argv[2])throw Error('累积包自动识别历史版本，无需指定起始版本');
function compare(a,b){
 const x=a.split('.').map(Number),y=b.split('.').map(Number);
 return x[0]-y[0]||x[1]-y[1]||x[2]-y[2];
}
const versions=fs.readdirSync(work).map(name=>name.match(/^release-v(\d+\.\d+\.\d+)\.json$/)?.[1])
 .filter(v=>v&&compare(v,'0.2.1')>=0&&compare(v,version)<0).sort(compare);
for(const v of ['0.2.1','0.2.2','0.2.3'])if(!versions.includes(v))throw Error('累积包从 v0.2.4 开始，请检查版本和历史清单 '+v);
const history=versions.map(v=>{
 const old=require('../release-v'+v+'.json');
 if(old.version!==v||!old.files.length||old.files.some(f=>!/^[0-9A-F]{64}$/.test(f.sha256)))throw Error('基准清单无效 v'+v);
 return new Map(old.files.map(f=>[f.path,f.sha256]));
});
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const stage=fs.mkdtempSync(path.join(__dirname,'pack-'));
const out=path.join(stage,'upgrade-'+version);
const files=[],plan=[];
for(const name of fs.readdirSync(base,{recursive:true}).sort()){
 const p=path.join(base,name);
 if(!fs.statSync(p).isFile())continue;
 const key=name.replaceAll('\\','/');
 if(!/^(?:web\/[\w.-]+|lib\/[\w.-]+|addon\/WeeklyLedger\/WeeklyLedger\.(lua|toc)|launcher\.cjs|server\.cjs|使用说明\.md|启动\.cmd|NODE-LICENSE\.txt|runtime\/node\.exe)$/.test(key))throw Error('意外发布内容 '+name);
 const info={path:key,size:fs.statSync(p).size,sha256:hash(p)};
 files.push(info);
 const previous=history.map(index=>index.get(key)??null);
 plan.push({...info,previous});
 if(previous.every(hash=>hash===info.sha256))continue;
 if(key==='runtime/node.exe')throw Error('运行时发生变化，请先适配运行时升级');
 const target=path.join(out,'files',name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(p,target);
}
const paths=new Set(files.map(f=>f.path));
for(const prior of history)for(const key of prior.keys())if(!paths.has(key))throw Error('缺少基准文件 '+key);
const manifest=path.join(work,'release-v'+version+'.json'),snapshot=JSON.stringify({version,files},null,2);
if(fs.existsSync(manifest)&&fs.readFileSync(manifest,'utf8')!==snapshot)throw Error('同一版本已有其他内容，请勿覆盖原发布清单');
fs.writeFileSync(path.join(out,'plan.json'),JSON.stringify({version,versions,files:plan},null,2));
fs.writeFileSync(path.join(out,'upgrade.cjs'),fs.readFileSync(path.join(__dirname,'upgrade-template.cjs'),'utf8').replaceAll('__VERSION__',version));
fs.writeFileSync(path.join(stage,'升级到v'+version+'.cmd'),['@echo off','chcp 65001 >nul','cd /d "%~dp0"','if not exist "runtime\\node.exe" (',' echo 请先把压缩包中的文件解压到原周常手册文件夹，与启动.cmd放在一起。',' pause',' exit /b 1',')','"runtime\\node.exe" "upgrade-'+version+'\\upgrade.cjs"','pause',''].join('\r\n'));
fs.writeFileSync(path.join(stage,'v'+version+'更新说明.txt'),[
 '\uFEFF周常手册 v'+version+' 累积增量更新',
 '可直接升级的版本：'+versions.map(v=>'v'+v).join('、')+'。无需依次安装中间版本。',
 ...(version==='0.2.4'?['角色进度新增排序。可按装等升降序查看，或在子战网内拖动角色、用上下箭头调整顺序。已保存的自定义顺序跨周保留。']:[]),
 ...(version==='0.2.5'?['新增右上角「检查更新」。本次手动安装后，可在线查看新版并一键升级。自动检查默认关闭。']:[]),
 ...(version==='0.2.6'?['装备详情和对比新增升级路线与等级，保留超过上限的实际数值。本次包含采集插件更新，请按第 4 步刷新装备。']:[]),
 ...(version==='0.2.7'?['新增宏伟宝库开箱状态和「宝库待领」筛选。本次更新采集插件，升级后请按第 4 步重新采集。']:[]),
 '程序会识别当前版本，只补齐需要更新的文件。角色、周目标和历史数据沿用原设置。',
 '1. 保存修改，关闭旧看板网页，正常退出游戏。',
 '2. 将升级到v'+version+'.cmd 和 upgrade-'+version+' 文件夹一起解压到原启动.cmd 旁边，双击升级到v'+version+'.cmd。',
 '3. 更新程序会备份变更文件和本地数据，按需更新已配置游戏目录中的现有插件。若提示插件未安装或更新失败，请在「账号与数据」点击「安装/更新采集插件」。',
 '4. 重新启动游戏，确认 WeeklyLedger 已启用。登录角色约 10 秒后输入 /reload，再查看看板。',''
].join('\r\n'));
if(!fs.existsSync(manifest))fs.writeFileSync(manifest,snapshot,{flag:'wx'});
console.log(stage);

