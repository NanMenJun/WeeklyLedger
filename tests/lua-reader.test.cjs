const {test}=require('node:test');const assert=require('node:assert/strict');
const {parseSavedVariables}=require('../app/lib/lua-reader.cjs');
test('parses Lua data without executing it',()=>{
 const result=parseSavedVariables('WeeklyLedgerDB = { ["schemaVersion"] = 1, characters = { ["Player-1"] = {name="霜序", list={ [1]=10,[2]=9,}, ok=true, absent=nil,},}, }');
 assert.equal(result.schemaVersion,1);assert.equal(result.characters['Player-1'].name,'霜序');assert.equal(result.characters['Player-1'].list[2],9);
});
test('decodes Lua byte escapes as UTF8 and keeps prototype keys inert',()=>{
 const data=parseSavedVariables('WeeklyLedgerDB={name="\\229\\141\\151",["__proto__"]={polluted=true}}');
 assert.equal(data.name,'南');assert.equal(Object.getPrototypeOf(data),null);assert.equal({}.polluted,undefined);
});
test('rejects code, trailing statements, truncated tables and oversized input',()=>{
 for(const text of ['WeeklyLedgerDB=os.execute("bad")','WeeklyLedgerDB={}; print(1)','WeeklyLedgerDB={name="a"'])assert.throws(()=>parseSavedVariables(text));
 assert.throws(()=>parseSavedVariables(' '.repeat(8*1024*1024+1)));
});
