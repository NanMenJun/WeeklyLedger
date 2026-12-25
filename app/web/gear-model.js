'use strict';
const GearModel=(()=>{
 const sources=['地下堡','大秘境','团本'],armor=['布甲','皮甲','锁甲','板甲'];
 const labels=['头部','颈部','肩部','披风','胸部','护腕','主手','副手','手套','腰带','腿部','脚部','戒指 1','戒指 2','饰品 1','饰品 2'];
 const slots=labels.map(x=>x.split(' ')[0]),positions=[1,2,3,15,5,9,16,17,10,6,7,8,11,12,13,14];
 const invIndex={1:0,2:1,3:2,16:3,5:4,20:4,9:5,13:6,17:6,21:6,15:6,26:6,14:7,23:7,22:7,10:8,6:9,7:10,8:11,11:12,12:14};
 const weapons={0:'单手斧',1:'双手斧',2:'弓',3:'枪械',4:'单手锤',5:'双手锤',6:'长柄武器',7:'单手剑',8:'双手剑',9:'战刃',10:'法杖',13:'拳套',15:'匕首',18:'弩',19:'魔杖'};
 const classes=['','WARRIOR','PALADIN','HUNTER','ROGUE','PRIEST','DEATHKNIGHT','SHAMAN','MAGE','WARLOCK','MONK','DRUID','DEMONHUNTER','EVOKER'];
 const classArmor=[0,4,4,3,2,1,4,3,1,1,2,2,2,3];
 const catalog=GearSeason.rows.map(row=>{
  const i=invIndex[row.inventory],slot=slots[i];
  if(slot===undefined)throw Error('未知装备部位 '+row.inventory);
  const group=({1:'首饰',3:'披风',6:'武器',7:'副手',12:'首饰',14:'饰品'})[i]||armor[row.sub-1]||'装饰品';
  const type=i===6?weapons[row.sub]||'武器':i===7?(row.inventory===14?'盾牌':'法器'):group;
  return {...row,i,seed:row.id,slot,group,type,mode:row.via?'套装兑换':row.source==='团本'?'掉落':'',stats:Object.fromEntries(row.attrs.map(k=>[k,null]))};
 });
 const matchesSlot=(x,slot)=>!slot||x.slot===slot||(slot==='副手'&&x.inventory===13);
 function find(f){
  const q=(f.query||'').toLowerCase().trim();
  const result=catalog.filter(x=>(!f.source||x.source===f.source)&&(!f.group||f.group===x.group)&&matchesSlot(x,f.slot)&&(!f.attr||x.attrs.includes(f.attr))&&
   (!q||[x.name,x.id,x.place,x.from,x.via,x.type].join(' ').toLowerCase().includes(q)));
  if(f.order)result.sort((a,b)=>a[f.order].localeCompare(b[f.order],'zh-CN'));
  return result;
 }
 function loadout(c){
  if(!c?.gear?.items)return null;
  const items=positions.map((slot,i)=>{
   const x=c.gear.items[slot];
   return x?{...x,i,seed:x.id,slot:slots[i]}:null;
  });
  return {items,average:c.gear.average.toFixed(1),token:c.classToken};
 }
 function suitable(x,token){
  const id=classes.indexOf(token),armorType=armor[classArmor[id]-1];
  return (!armorType||!armor.includes(x.group)||x.group===armorType)&&
    (!x.classes.length||id<1||x.classes.includes(id));
 }
 function candidates(item,role){
  return catalog.filter(x=>matchesSlot(x,item.slot)&&x.group!=='装饰品'&&suitable(x,role.token));
 }
 return {catalog,labels,slots,sources,armor,find,loadout,candidates,suitable};
})();
