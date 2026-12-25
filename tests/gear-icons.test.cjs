const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.resolve(__dirname,'../app/web',name),'utf8');
const get=(name,object)=>vm.runInNewContext(read(name)+'\n'+object);
test('actual icons replace slot art for known item IDs and gracefully fall back',()=>{
 const ctx=vm.createContext({GearIcons:{items:{42:0},data:['YWJj']}});
 const art=vm.runInContext(read('gear-art.js')+'\nGearArt',ctx);
 assert.match(art.icon({id:42,i:0,seed:42}),/^<img .*src="data:image\/jpeg;base64,YWJj"/);
 assert.match(art.icon({id:43,i:0,seed:43}),/^<svg /);
 delete ctx.GearIcons;
 assert.match(art.icon({id:42,i:0,seed:42}),/^<svg /);
});
test('all catalog items resolve offline to a deduplicated 56px JPEG',()=>{
 const pack=get('gear-icons.js','GearIcons'),catalog=get('season.js','GearSeason.rows');
 assert.match(read('index.html'),/gear-icons\.js[\s\S]*gear-art\.js/);
 const keys=new Set(catalog.map(x=>pack.items[x.id]));
 assert.ok(!keys.has(undefined));assert.ok(keys.size<catalog.length);
 for(const idx of Object.values(pack.items))assert.ok(pack.data[idx]);
 for(const image of pack.data){
  const b=Buffer.from(image,'base64');
  assert.equal(b.readUInt16BE(0),0xffd8);assert.equal(b.readUInt16BE(b.length-2),0xffd9);
  const offset=Math.max(b.indexOf(Buffer.from('ffc0','hex')),b.indexOf(Buffer.from('ffc2','hex')));
  assert.ok(offset>0);
  assert.equal(b.readUInt16BE(offset+5),56);
  assert.equal(b.readUInt16BE(offset+7),56);
 }
});
