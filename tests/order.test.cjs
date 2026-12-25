const {test}=require('node:test'),assert=require('node:assert/strict');
const {orderCharacters,normalizeOrder,mergeOrder}=require('../app/web/ui-data.js');
const {validateBackup}=require('../app/lib/backup.cjs');
const rows=[null,302,311.125,311,0,302,null].map((average,id)=>({name:'同名',id:String(id),gear:average===null?{}:{average}}));
const ids=rows=>rows.map(c=>c.id).join('');
test('gear sort uses numeric equipped level, missing last both ways and manual tie break',()=>{
 assert.equal(ids(orderCharacters(rows,{mode:'high',ids:['5','1']})),'2351406');
 assert.equal(ids(orderCharacters(rows,{mode:'low',ids:[]})),'4153206');
 assert.equal(ids(rows),'0123456');
});
test('custom order survives new characters, filters, hiding and editing another account',()=>{
 const saved=['0','hidden','acctB','2','3'];
 const merged=mergeOrder(saved,['3','2','0','6']);
 assert.deepEqual(merged,['3','hidden','acctB','2','0','6']);
 assert.equal(ids(orderCharacters(rows,{mode:'custom',ids:merged})),'3206145');
 assert.equal(ids(orderCharacters(rows.slice(2),{mode:'custom',ids:merged})),'32645');
 assert.equal(ids(orderCharacters(rows,{mode:'default',ids:merged})),'0123456');
});
test('preferences tolerate old data, normalize duplicates and round-trip through backups',()=>{
 assert.deepEqual(normalizeOrder(),{mode:'default',ids:[]});
 const characterOrder=normalizeOrder({mode:'custom',ids:['A','A','','B',null]});
 assert.deepEqual(characterOrder,{mode:'custom',ids:['A','B']});
 const b={schemaVersion:1,preferences:{characterOrder},config:{roots:[]},cache:{schemaVersion:1,accounts:{},records:{},history:{}}};
 assert.deepEqual(validateBackup(b,Date.now()/1000).preferences.characterOrder,characterOrder);
});
