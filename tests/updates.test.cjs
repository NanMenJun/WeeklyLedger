'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {newer,verifyManifest,verifyArchive,createUpdater}=require('../app/lib/updates.cjs');
const {publicKey,privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
const zip=Buffer.from('test');
const meta={app:'WeeklyLedger',version:'0.2.10',from:['0.2.5'],notes:'test',size:zip.length,sha256:crypto.createHash('sha256').update(zip).digest('hex')};
function sign(data){
 const raw=Buffer.from(JSON.stringify(data));
 return JSON.stringify({payload:raw.toString('base64'),signature:crypto.sign('sha256',raw,privateKey).toString('base64')});
}
test('版本按数字比较，禁止降级和不规范版本号',()=>{
 assert.ok(newer('0.2.10','0.2.9'));
 assert.ok(!newer('0.2.9','0.3.0'));
 assert.ok(!newer('1.0.0','1.0.0'));
 for(const invalid of ['0.2.5-beta','v0.2.6','0.01.0','/tmp','..'])assert.throws(()=>newer(invalid,'0.2.5'));
});
test('拒绝错误签名、被修改的清单、跨应用和过大的压缩包',()=>{
 const raw=sign(meta);
 assert.deepEqual(verifyManifest(raw,publicKey),meta);
 assert.throws(()=>verifyManifest(raw),/签名/);
 const tampered=JSON.parse(raw);
 tampered.payload=JSON.parse(sign({...meta,version:'5.1.1'})).payload;
 assert.throws(()=>verifyManifest(JSON.stringify(tampered),publicKey),/签名/);
 for(const alter of [{app:'Test'},{size:999999999},{from:null},{version:'../'}])assert.throws(()=>verifyManifest(sign({...meta,...alter}),publicKey),/格式/);
 verifyArchive(zip,meta);
 for(const bad of ['test2','best'])assert.throws(()=>verifyArchive(Buffer.from(bad),meta),/校验/);
});
test('不允许跳过检查、指定下载地址、无适配版本安装或读取其他路径',async()=>{
 let count=0;
 const u=createUpdater({base:__dirname,dataDir:__dirname,current:'0.2.4',publicKey,get:async url=>{
  count++;assert.equal(url,'https://github.com/NanMenJun/WeeklyLedger/releases/latest/download/WeeklyLedger-Update.json');return sign(meta);
 }});
 await assert.rejects(u.install('0.2.10'));
 const [a,b]=await Promise.all([u.check(),u.check()]);
 assert.deepEqual(a,b);assert.equal(a.available,true);assert.equal(a.supported,false);
 await assert.rejects(u.install('0.2.10'));await assert.rejects(u.install('https://example.org'));
 assert.throws(()=>u.status('../'));assert.equal(count,1);
});
