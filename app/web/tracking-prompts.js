(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.WeeklyTracking=api;})(globalThis,function(){
 'use strict';
 function reconcile(preferences,characters){
  const hidden=new Set(preferences.hiddenCharacters||[]);const signatures={...preferences.signatures};const offers={...preferences.offers};
  for(const character of characters){
   const signature=character.revision;if(typeof signature!=='string')continue;
   if(!Object.hasOwn(signatures,character.id)){hidden.add(character.id);offers[character.id]=signature;}
   else if(hidden.has(character.id)&&signatures[character.id]!==signature&&character.sourceState!=='error')offers[character.id]=signature;
   if(!hidden.has(character.id)||preferences.hiddenAccounts?.includes(character.account))delete offers[character.id];
   signatures[character.id]=signature;
  }
  return {hiddenCharacters:[...hidden],signatures,offers};
 }
 return {reconcile};
});
