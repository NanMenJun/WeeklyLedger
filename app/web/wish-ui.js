function createWishes({initial,saveWishes,characters,alias,esc,glyph,icon,tag,caption,showCatalog,showWishes,inspectItem}){
 const root=document.querySelector('#wishes');

 const model=WishModel;
 const book=GearModel.catalog;
 let list=initial,owner='',source='',done=false,picker='',warning='',notice='',previous=null;
 const active=(c,id)=>list.some(w=>w.owner===c&&w.id===id&&!w.done);
 const findItem=id=>book.find(x=>x.id===id);
 const candidates=()=>model.targets(list,characters(),book);
 function counts(){
   const rows=candidates();
   document.querySelector('#wish-count').textContent=rows.length;
   const link=document.querySelector('#gear-panel [data-action="wishes"]');
   if(link)link.textContent='心愿单 · '+rows.filter(x=>x.character.id===link.dataset.owner).length;
 }
 function save(){
   warning=saveWishes(list)?'':'心愿单暂未保存，请检查本地存储';
   counts();
 }
 function toggle(c,id){
   const x=findItem(id);
   if(!x||!characters().some(row=>row.id===c))return;
   const added=!active(c,id);
   list=model.change(list,c,id,added?'add':'remove');
   save();
   return warning||(added?`已加入 · ${x.place} · ${x.from}`:'已移出心愿单');
 }
 function star(c,x){
   const selected=active(c,x.id), label=(selected?'移出心愿单':'加入心愿单')+' · '+x.name;
   return `<button class="w-star" data-star="${x.id}" aria-label="${label}" title="${label}" aria-pressed="${selected}">${glyph('wish')}</button>`;
 }
 function characterOptions(selected,label){
   return `<option value="">${label}</option>`+characters().map(c=>`<option value="${c.id}" ${selected===c.id?'selected':''}>${esc(c.name)} · ${esc(c.className)} · ${esc(c.realm)} · ${esc(alias(c.account))}</option>`).join('');
 }
 function pickerHtml(x){
   if(!characters().some(c=>c.id===picker))picker='';
   const selected=active(picker,x.id);
   const target=characters().find(c=>c.id===picker);
   const hint=target&&!GearModel.suitable(x,target.classToken)?'该角色不在已知适用职业中，请核对后再添加。':!characters().length?'请先在周常总览开启角色追踪。':'';
   return `<div class="w-picker"><label>目标角色<select data-who>${characterOptions(picker,'选择角色')}</select></label>
     <button class="w-add" data-add="${x.id}" ${picker?'':'disabled'} aria-pressed="${selected}">${glyph('wish')}${selected?'已加入 · 点击移除':'加入心愿单'}</button>
     <button class="g-link" data-view-wishes>查看心愿单 ${glyph('arrow')}</button><small role="status">${esc(warning||hint)}</small></div>`;
 }
 function bindPicker(container){
   container.addEventListener('change',e=>{
     if(!e.target.matches('[data-who]'))return;
     picker=e.target.value;
     const add=container.querySelector('[data-add]');
     container.querySelector('.w-picker').outerHTML=pickerHtml(findItem(Number(add.dataset.add)));
     container.querySelector('[data-who]').focus({preventScroll:true});
   });
   container.addEventListener('click',e=>{
     if(e.target.closest('[data-view-wishes]')){showWishes(picker);return}
     const b=e.target.closest('[data-add]');if(!b||!picker)return;
     const id=Number(b.dataset.add),message=toggle(picker,id);
     container.querySelector('.w-picker').outerHTML=pickerHtml(findItem(id));
     container.querySelector('.w-picker [role=status]').textContent=message;
     container.querySelector('[data-add]').focus({preventScroll:true});
   });
 }
 function groupHtml({character:c,items}){
   return `<section class="w-group">
    <header class="${c.color}"><span class="avatar">${esc(c.mark)}</span><h3>${esc(c.name)}</h3>
    <small>${esc(c.className)} · ${esc(c.realm)} · ${esc(alias(c.account))}</small>
    <small>${done?'已获得':'待获取'} ${items.length} 件</small>
    <button class="g-link" data-wact="browse" data-owner="${c.id}" aria-label="为${esc(c.name)}添加装备">${glyph('plus')}添加装备</button></header>
    ${items.map(x=>`<div class="w-row" data-owner="${c.id}" data-id="${x.id}">
      <button class="g-item" data-wact="view" title="在装备检索中查看详情">${icon(x)}<span><strong>${x.name}</strong><small>${x.slot} · ${x.type}</small></span></button>
      <div class="w-level"><b>${caption(x)||"—"}</b><small>${x.via?"套装兑换":""}</small></div>
      <div class="w-location">${tag(x.source)}<div><strong>${x.place}</strong><small>${x.source==='团本'&&x.from!=='小怪掉落'?'Boss · ':''}${x.from}</small></div></div>
      <div class="w-actions"><button data-wact="${done?'restore':'finish'}">${glyph(done?'refresh':'check')}${done?'重新追踪':'已获得'}</button><button data-wact="remove" title="移除目标" aria-label="移除 ${esc(c.name)} 的${x.name}">${glyph('close')}</button></div>
    </div>`).join('')}</section>`;
 }
 function render(){
   const filter=rows=>rows.filter(x=>!owner||x.character.id===owner);
   const pending=filter(candidates()),found=filter(model.targets(list,characters(),book,true));
   const scope=done?found:pending;
   const rows=scope.filter(x=>!source||x.item.source===source);
   const groups=model.groupByCharacter(rows,characters());
   const blocked=!!source||!!owner||done;
   root.innerHTML=`<div class="g-catalog-top"><div><h1>装备心愿单</h1><p>按角色查看目标装备和掉落地点。心愿单跨周保留，不计入低保进度。</p></div>
     <button class="w-add" data-wact="browse">${glyph('plus')}选择目标装备</button></div>
    <div class="w-board"><div class="w-tools">
     <div class="g-line"><div class="w-stage"><button data-wact="pending" aria-pressed="${!done}">待获取 <b>${pending.length}</b></button><button data-wact="found" aria-pressed="${done}">已获得 <b>${found.length}</b></button></div>
      <select aria-label="筛选目标角色" id="w-person">${characterOptions(owner,'全部角色')}</select></div>
     <div class="g-tabs" role="group" aria-label="筛选掉落来源">${['','大秘境','团本','地下堡'].map(s=>`<button data-wsrc="${s}" aria-pressed="${source===s}">${s||'全部来源'}<small>${scope.filter(row=>!s||row.item.source===s).length}</small></button>`).join('')}</div>
    </div>
    <div class="w-notice" role="status" ${notice||warning?'':'hidden'}>${esc(warning||notice)}${previous?'<button class="g-link" data-wact="undo">撤销</button>':''}</div>
    ${groups.map(groupHtml).join('')||`<div class="g-blank">${blocked?'当前筛选下没有目标。':'还没有待获取的装备。'}<button class="g-link" data-wact="${blocked?'reset':'browse'}">${blocked?'查看全部待获取目标':'去装备检索选一件'}</button></div>`}</div>
    <p class="w-note">${GearSeason.season} · 选中装备名可查看属性，拿到后点「已获得」。</p>`;
 }
 function view(id=''){
   owner=characters().some(c=>c.id===id)?id:'';
   source='';done=false;previous=null;notice='';render();counts();
 }
 root.addEventListener('change',e=>{
   if(e.target.id==='w-person'){owner=e.target.value;render()}
 });
 root.addEventListener('click',e=>{
   const button=e.target.closest('button');if(!button)return;
   const {wact,wsrc}=button.dataset;
   if(wsrc!==undefined)source=wsrc;
   if(wact==='browse'){picker=button.dataset.owner||owner;showCatalog(true);return}
   if(wact==='undo'&&previous){list=previous;previous=null;notice='已撤销';save()}
   if(wact==='reset'){view();return}
   if(wact==='found'||wact==='pending'){done=wact==='found';source=''}
   const row=button.closest('.w-row');
   if(row){
     const id=Number(row.dataset.id),c=row.dataset.owner;
     if(wact==='view'){picker=c;inspectItem(id);return}
     previous=list;
     list=model.change(list,c,id,wact==='restore'?'add':wact);
     notice=findItem(id).name+' · '+({remove:'已移除',finish:'已标记获得',restore:'已重新追踪'})[wact];
     save();
   }
   render();
 });
 counts();
 return {refresh(){if(owner&&!characters().some(c=>c.id===owner))owner="";render()},view,star,pickerHtml,bindPicker,toggle,counts,setPicker:id=>{picker=id}};
}
