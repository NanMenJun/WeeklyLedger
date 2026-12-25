const {test}=require('node:test');const assert=require('node:assert/strict');const {validateBackup}=require('../app/lib/backup.cjs');
const now=Math.floor(Date.now()/1000);
test('backup accepts a portable empty cache and rejects malformed restore data',()=>{
 const backup={schemaVersion:1,preferences:{hiddenCharacters:[],customTasks:[],vaultGoals:{role:3}},config:{roots:[]},cache:{schemaVersion:1,records:{},accounts:{},history:{}}};
 assert.deepEqual(validateBackup(backup,now).cache.records,{});
 assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(backup)),now).preferences.vaultGoals,{role:3});
 assert.throws(()=>validateBackup({...backup,schemaVersion:2},now));
 assert.throws(()=>validateBackup({...backup,cache:{...backup.cache,records:{bad:{guid:'x'}}}},now));
 assert.throws(()=>validateBackup({...backup,preferences:{bad:1}},now));
});
