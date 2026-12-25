const {test}=require('node:test');
const assert=require('node:assert/strict');
const {isTracked,trackedCharacters,normalizeVisibility,accountNavigation}=require('../app/web/visibility.js');
const characters=[{id:'a-same',account:'a',name:'同名'},{id:'b-same',account:'b',name:'同名'},{id:'a-other',account:'a',name:'其他'}];
const accounts=[{id:'a'},{id:'b'},{id:'empty'}];
test('sidebar omits empty accounts and falls back to all when the last tracked character disappears',()=>{
  const prefs={hiddenAccounts:[],hiddenCharacters:['b-same']};
  assert.deepEqual(accountNavigation(accounts,characters,prefs,'b'),{selected:'all',entries:[{id:'all',count:2},{id:'a',count:2}]});
  prefs.hiddenCharacters=[];
  assert.deepEqual(accountNavigation(accounts,characters,prefs,'b'),{selected:'b',entries:[{id:'all',count:3},{id:'a',count:2},{id:'b',count:1}]});
});
test('a manually hidden account stays off the sidebar even with new characters',()=>{
  const prefs={hiddenAccounts:['a'],hiddenCharacters:['b-same']};
  const updated=[...characters,{account:'a',id:'a-new'}];
  assert.deepEqual(accountNavigation(accounts,updated,prefs,'a'),{selected:'all',entries:[{id:'all',count:0}]});
});
test('hide a character by identity without affecting same-name characters',()=>{
  const preferences={hiddenAccounts:[],hiddenCharacters:['a-same']};
  assert.deepEqual(trackedCharacters(characters,preferences).map(c=>c.id),['b-same','a-other']);
});
test('restoring an account preserves its independently hidden character',()=>{
  const preferences={hiddenAccounts:['a'],hiddenCharacters:['a-same']};
  assert.deepEqual(trackedCharacters(characters,preferences).map(c=>c.id),['b-same']);
  const restored={...preferences,hiddenAccounts:[]};
  assert.equal(isTracked(characters[0],restored),false);
  assert.equal(isTracked(characters[2],restored),true);
});
test('all accounts hidden leaves no characters in the dashboard',()=>{
  assert.deepEqual(trackedCharacters(characters,{hiddenAccounts:['a','b'],hiddenCharacters:[]}),[]);
});
test('saved visibility rejects malformed values and unknown identities',()=>{
  assert.deepEqual(normalizeVisibility({hiddenAccounts:['a','a','unknown'],hiddenCharacters:'invalid'},[{id:'a'},{id:'b'}],characters),{hiddenAccounts:['a'],hiddenCharacters:[]});
});
