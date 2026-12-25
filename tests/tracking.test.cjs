const {test}=require('node:test');const assert=require('node:assert/strict');const {reconcile}=require('../app/web/tracking-prompts.js');
const char={id:'a',revision:'one'};
test('hidden account suppresses pending, changed and new offers without enabling any new characters',()=>{
 const prefs={hiddenAccounts:['friend'],hiddenCharacters:['old'],signatures:{old:'before',enabled:'before'},offers:{old:'before'}};
 const chars=['old','enabled','new'].map(id=>({id,account:'friend',revision:'after'}));
 const next=reconcile(prefs,[...chars,{...char,account:'mine'}]);
 assert.deepEqual(next.offers,{a:'one'});
 assert.deepEqual(next.hiddenCharacters,['old','new','a']);
 const restored=reconcile({...next,hiddenAccounts:[]},chars);
 assert.deepEqual(restored.offers,{a:'one'});
 assert.equal(reconcile(restored,[{...chars[0],revision:'latest'}]).offers.old,'latest');
});
test('first import stays disabled and offers tracking',()=>{const result=reconcile({hiddenCharacters:[],signatures:{},offers:{}},[char]);assert.deepEqual(result.hiddenCharacters,['a']);assert.equal(result.offers.a,'one');});
test('dismissed content is not reoffered until meaningful data changes',()=>{let result=reconcile({hiddenCharacters:['a'],signatures:{a:'one'},offers:{}},[char]);assert.deepEqual(result.offers,{});result=reconcile(result,[{...char,revision:'two'}]);assert.equal(result.offers.a,'two');assert.deepEqual(result.hiddenCharacters,['a']);});
test('enabled characters remain enabled and are not prompted',()=>{const result=reconcile({hiddenCharacters:[],signatures:{a:'one'},offers:{}},[{...char,revision:'two'}]);assert.deepEqual(result.hiddenCharacters,[]);assert.deepEqual(result.offers,{});});
