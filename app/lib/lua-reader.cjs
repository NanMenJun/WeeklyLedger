'use strict';
// A bounded Lua data reader. Never loads or executes a SavedVariables file.
function parseSavedVariables(text, expectedName='WeeklyLedgerDB') {
 if(typeof text!=='string'||Buffer.byteLength(text)>8*1024*1024)throw new Error('保存文件超过8MB限制');
 text=text.replace(/^\uFEFF/,'');let pos=0,nodes=0;
 const fail=message=>{throw new Error(`${message}（位置${pos}）`);};
 function skip(){
  while(pos<text.length){
   if(/\s/.test(text[pos])){pos++;continue;}
   if(text.startsWith('--',pos)){
    pos+=2;
    const block=/^\[(=*)\[/.exec(text.slice(pos));
    if(block){const end=text.indexOf(']'+block[1]+']',pos+block[0].length);if(end<0)fail('未闭合注释');pos=end+block[1].length+2;}
    else{const end=text.indexOf('\n',pos);pos=end<0?text.length:end+1;}
    continue;
   }
   break;
  }
 }
 function token(value){skip();if(!text.startsWith(value,pos))fail(`预期${value}`);pos+=value.length;}
 function identifier(){skip();const match=/^[A-Za-z_][A-Za-z_0-9]*/.exec(text.slice(pos));if(!match)fail('预期标识符');pos+=match[0].length;return match[0];}
 function string(){
  const quote=text[pos++];const bytes=[];let part='';
  const flush=()=>{if(part){bytes.push(Buffer.from(part,'utf8'));part='';}};
  while(pos<text.length){
   const ch=text[pos++];if(ch===quote){flush();return Buffer.concat(bytes).toString('utf8');}
   if(ch==='\n'||ch==='\r')fail('字符串含未转义换行');
   if(ch!=='\\'){part+=ch;continue;}
   if(pos>=text.length)fail('截断的转义');
   const escaped=text[pos++];
   if(/[0-9]/.test(escaped)){
    let digits=escaped;while(digits.length<3&&/[0-9]/.test(text[pos]||''))digits+=text[pos++];
    const byte=Number(digits);if(byte>255)fail('无效字节转义');flush();bytes.push(Buffer.from([byte]));
   }else{
    const map={a:'\x07',b:'\b',f:'\f',n:'\n',r:'\r',t:'\t',v:'\v','\\':'\\','"':'"',"'":"'",'\n':'\n'};
    if(!Object.hasOwn(map,escaped))fail('不支持的字符串转义');part+=map[escaped];
   }
  }
  fail('未闭合字符串');
 }
 function value(depth=0){
  skip();if(++nodes>250000||depth>48)fail('数据结构超过限制');
  const char=text[pos];
  if(char==='"'||char==="'")return string();
  if(char==='{'){
   pos++;const object=Object.create(null);let next=1;
   for(;;){
    skip();if(text[pos]==='}'){pos++;return object;}if(pos>=text.length)fail('未闭合数据表');
    let key,entry;
    if(text[pos]==='['){pos++;key=value(depth+1);if(!['string','number'].includes(typeof key))fail('不支持的键');token(']');token('=');entry=value(depth+1);}
    else if(/^[A-Za-z_][A-Za-z_0-9]*\s*=/.test(text.slice(pos))){key=identifier();token('=');entry=value(depth+1);}
    else{key=next++;entry=value(depth+1);}
    if(entry!==null)object[key]=entry;
    skip();if(text[pos]===','||text[pos]===';'){pos++;continue;}if(text[pos]!=='}')fail('预期表分隔符');
   }
  }
  const numeric=/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(text.slice(pos));
  if(numeric){pos+=numeric[0].length;const number=Number(numeric[0]);if(!Number.isFinite(number))fail('非有限数字');return number;}
  const word=identifier();if(word==='true')return true;if(word==='false')return false;if(word==='nil')return null;fail('保存文件包含非数据表达式');
 }
 if(identifier()!==expectedName)fail('保存变量名称不匹配');token('=');const data=value();skip();if(text[pos]===';'){pos++;skip();}if(pos!==text.length)fail('数据之后包含额外语句');if(!data||typeof data!=='object')fail('顶层必须是数据表');return data;
}
module.exports={parseSavedVariables};
