const WishModel=(()=>{
 function normalize(data){
   if(!Array.isArray(data))return [];
   const seen=new Set();
   return data.filter(x=>{
     if(!x||typeof x.owner!=='string'||!Number.isSafeInteger(x.id)||x.id<=0||typeof x.done!=='boolean')return false;
     const key=x.owner+':'+x.id;
     if(seen.has(key))return false;
     seen.add(key);return true;
   }).map(({owner,id,done})=>({owner,id,done}));
 }
 function change(list,owner,id,action){
   if(!['add','remove','finish'].includes(action))throw Error('未知心愿单操作');
   const others=list.filter(row=>row.id!==id||row.owner!==owner);
   return action==='remove'?others:[{owner,id,done:action==='finish'},...others];
 }
 function targets(list,characters,catalog,done=false){
   const people=new Map(characters.map(c=>[c.id,c]));
   const items=new Map(catalog.map(i=>[i.id,i]));
   return list.filter(row=>row.done===done&&people.has(row.owner)&&items.has(row.id))
     .map(row=>({character:people.get(row.owner),item:items.get(row.id)}));
 }
 function groupByCharacter(entries,roster){
   const groups=new Map(roster.map(character=>[character.id,{character,items:[]}]));
   for(const {character,item} of entries){
     groups.get(character.id)?.items.push(item);
   }
   return [...groups.values()].filter(group=>group.items.length);
 }
 return {normalize,change,targets,groupByCharacter};
})();
if(typeof module==='object')module.exports=WishModel;
