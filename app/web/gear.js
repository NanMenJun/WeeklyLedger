const GearUI=(()=>{
 const model=GearModel;
 const {icon}=GearArt;
 const $=s=>document.querySelector(s);
 const glyph=id=>`<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
 const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const dialog=$('#gear-panel'),catalog=$('#gear-book');
 
 const tag=source=>`<span class="g-src s${model.sources.indexOf(source)}">${glyph(['mountain','key','swords'][model.sources.indexOf(source)])}${source}</span>`;
 const srcTabs=(selected,items)=>`<div class="g-tabs" role="group" aria-label="装备来源">${['',...model.sources].map(s=>`<button data-source="${s}" aria-pressed="${s===selected}">${s||'全部来源'}<small>${s?items.filter(x=>x.source===s).length:items.length}</small></button>`).join('')}</div>`;
 function upgradeLabel(item){
  if(!item.lv||item.upgrade===false)return '';
  const u=item.upgrade;
  if(!u)return '<span class="g-rank pending" title="请确认采集插件已更新，登录该角色约 10 秒后输入 /reload">升级等级待采集</span>';
  return '<span class="g-rank'+(u.rank>u.max?' boosted':'')+'">'+esc(u.track)+'（'+esc(u.rank)+'/'+esc(u.max)+'）</span>';
 }
 const idBlock=x=>`<div class="g-item">${icon(x)}<div><strong>${esc(x.name)}</strong><small>${x.slot} · ${esc(x.type||'类型待同步')}　<b>${x.lv?'装等 '+x.lv:'物品 ID '+x.id}</b>${upgradeLabel(x)}</small></div></div>`;
 const attribs=x=>`<div class="g-attrs">${Object.entries(x.stats).map(([k,v])=>`<div>${esc(k)}<strong>${v===null?'':'+'+v}</strong></div>`).join('')}</div>${x.effect?`<p class="g-effect">${esc(x.effect)}</p>`:''}${x.via?`<p class="g-effect">套装兑换 · ${esc(x.via)}</p>`:''}${!Object.keys(x.stats).length&&!x.effect?'<p class="g-effect">暂无固定属性数据</p>':''}`;
 const caption=x=>Object.keys(x.stats).filter(t=>['暴击','精通','急速','全能'].includes(t)).join(' / ');
 const options=(list,label)=>`<option value="">${label}</option>`+list.map(x=>`<option>${x}</option>`).join('');
 const select=(field,label,list,placeholder)=>`<label>${label}<select data-field="${field}">${options(list,placeholder)}</select></label>`;
 const wishPage=$('#wishes');
 let character,role,idx=0,source='',compareId=null,context=null,wishes;
 function open(id,slot=0){
   character=context.characters().find(c=>c.id===id);if(!character)return;
   role=model.loadout(character);
   idx=role?.items[slot]?slot:Math.max(0,role?.items.findIndex(Boolean)??0);source='';compareId=null;
   const tracked=context.characters();
   const name=esc(character.name);
   dialog.innerHTML=`<header class="g-header"><div class="g-who ${character.color}"><span class="avatar">${esc(character.mark)}</span><div><div class="g-line"><h2 id="gear-title">${name}</h2><span>${esc(character.className)}</span></div><small>${esc(context.alias(character.account))} · ${esc(character.realm)}</small></div></div>
     <div class="g-avg"><b>${role?.average||'—'}</b><span>已穿装等</span></div>
     <div class="g-push"></div>
     <button class="g-link" data-action="weekly">周常详情 ${glyph('arrow')}</button>
     <button class="icon-button" data-close="gear-panel" aria-label="关闭角色装备">${glyph('close')}</button></header>
     <div class="g-panes">
     <section class="g-closet"><div class="g-line"><h3>已穿装备</h3><small>${role?character.updated:'待采集'}</small><select aria-label="切换角色" id="gear-character">${tracked.map(c=>`<option value="${c.id}" ${c.id===id?'selected':''}>${esc(c.name)} · ${esc(c.className)} · ${esc(c.realm)} · ${esc(context.alias(c.account))}</option>`).join('')}</select></div>
     ${role?'<div class="g-slots"></div>':`<p class="g-blank">${esc(character.gear?.message||"尚无装备快照")}。请确认已安装新版插件，登录该角色数秒后输入 /reload。</p>`}</section>
     <section class="g-detail" aria-label="装备属性与可获取装备"></section></div>
     <footer class="g-line"><small role="status">${esc(character.sourceState==="error"?"读取异常，显示上次快照":character.gear?.message||"点星标加入心愿单")}</small><button class="g-link" data-action="wishes" data-owner="${id}">心愿单</button><button class="g-link" data-action="book">装备检索 ${glyph('arrow')}</button></footer>`;
   wishes.counts();
   if(role){
     dialog.querySelector('.g-slots').innerHTML=role.items.map((x,i)=>`<button class="g-slot" data-slot="${i}" ${x?'':'disabled'}>${x?icon(x):glyph('swords')}<span><small>${model.labels[i]}</small><strong>${esc(x?.name||"未装备")}</strong></span><b>${x?.lv||'—'}</b></button>`).join('');
     if(role.items[idx])details();else $(".g-detail").textContent="暂无已穿装备";
   }else dialog.querySelector('.g-detail').innerHTML='<div class="g-blank">当前装等和属性待采集，暂时无法比较。<br><button class="g-link" data-action="book">浏览全部装备</button></div>';
   if(!dialog.open)dialog.showModal();
   dialog.scrollTop=0;
 }
 function comparison(current,x){
   return `<div class="g-line"><h3>属性对比</h3><button class="g-link" data-action="cancel">返回当前属性</button></div>
   <div class="g-match"><div>${idBlock(current)}${attribs(current)}</div><div>${idBlock(x)}${attribs(x)}</div></div>
   <small>候选装备仅列属性种类，数值随实际装等变化。</small>`;
 }
 function details(){
   const item=role.items[idx];
   const all=model.candidates(item,role);
   const items=all.filter(x=>!source||x.source===source);
   const other=items.find(x=>x.id===compareId);
   dialog.querySelectorAll('[data-slot]').forEach(btn=>btn.setAttribute('aria-pressed',String(Number(btn.dataset.slot)===idx)));
   $('.g-detail').innerHTML=`<div class="g-stats">${other?comparison(item,other):`<div class="g-line"><h3>当前属性</h3><small>${model.labels[idx]} · 已装备</small></div>${idBlock(item)}${attribs(item)}`}</div>
   <div class="g-line g-drop-title"><h3>同部位可获取装备</h3><small>${all.length} 件 · 点击对比</small></div>
   <small>按部位和已知职业限制筛选，具体拾取专精以游戏为准。</small>
   ${srcTabs(source,all)}
   <div class="g-drops">${items.map(x=>`<div class="w-drop"><button data-compare="${x.id}" aria-pressed="${compareId===x.id}">${icon(x)}<span><strong>${x.name}</strong><small>${x.place} · ${x.from}${x.via?" · 兑换":""}</small></span><span class="g-side">${tag(x.source)}<small>${caption(x)}</small></span></button>${wishes.star(character.id,x)}</div>`).join('')}</div>`;
 }
 dialog.addEventListener('change',e=>{if(e.target.id==='gear-character')open(e.target.value,idx)});
 dialog.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b)return;
   const d=b.dataset;
   if(d.action==='weekly'){dialog.close();context.weekly(character.id);return;}
   if(d.action==='book'){dialog.close();wishes.setPicker(character.id);showCatalog(true);return;}
   if(d.action==='wishes'){dialog.close();showWishes(character.id);return;}
   if(d.star){
     const id=Number(d.star);
     dialog.querySelector('footer small').textContent=wishes.toggle(character.id,id);
     b.outerHTML=wishes.star(character.id,model.catalog.find(x=>x.id===id));
     dialog.querySelector('[data-star="'+id+'"]').focus({preventScroll:true});
     return;
   }
   if(d.slot!==undefined){idx=Number(d.slot);compareId=null;}
   else if(d.source!==undefined){source=d.source;compareId=null;}
   else if(d.compare)compareId=compareId===Number(d.compare)?null:Number(d.compare);
   else if(d.action==='cancel')compareId=null;
   else return;
   details();
   const mobile=matchMedia('(max-width: 880px)').matches;
   if(mobile&&d.source===undefined) $('.g-detail').scrollIntoView({block:'start'});
   if(compareId!==null){
     const list=dialog.querySelector('.g-drops');
     const chosen=list.querySelector('[data-compare][aria-pressed=true]');
     if(chosen&&list.scrollHeight>list.clientHeight)list.scrollTop=chosen.offsetTop-list.offsetTop-list.clientHeight/2+chosen.offsetHeight/2;
   }
   if(d.compare||d.source!==undefined){
      const target=d.compare?dialog.querySelector('[data-compare="'+d.compare+'"]'):dialog.querySelector('[data-source="'+source+'"]');
      target?.focus({preventScroll:true});
   }
 });
 let filter={},selectedId,visibleRows,limit=40,scrollY=0;
 function init(ctx){
   context=ctx;
   document.body.insertAdjacentHTML('beforeend',GearArt.defs);
   catalog.innerHTML=`<div class="g-catalog-top"><div><h1>装备检索</h1><p>${GearSeason.season} · 离线库 ${GearSeason.updated} · 属性数值随装等变化</p></div><button class="g-link" data-action="back">返回周常总览 ${glyph('arrow')}</button></div>
     <section class="g-library"><div class="g-tools"><div class="g-line"><div id="g-sources"></div><button class="g-link" data-action="clear">${glyph('refresh')}重置筛选</button></div>
     <div class="g-filters"><label>关键词<div class="g-key">${glyph('search')}<input type="search" placeholder="装备、物品 ID、副本、首领" id="gear-query"></div></label>
      ${select('group','装备类型',[...model.armor,'武器','副手','首饰','披风','饰品','装饰品'],'全部类型')}
      ${select('slot','装备部位',[...new Set(model.slots)],'全部部位')}
      ${select('attr','副属性',['暴击','急速','精通','全能'],'全部属性')}
     </div></div>
     <div class="g-split"><div class="g-results"><div class="g-line"><strong aria-live="polite" id="gear-total"></strong><select aria-label="排序方式" data-field="order"><option value="">默认排序</option><option value="place">按副本名称</option><option value="name">按装备名称</option></select></div>
     <div class="g-scroll"><div class="g-result g-head"><span>装备 / 部位</span><span>副属性</span><span>获取地点</span><span>部位</span></div><div id="g-rows"></div></div></div>
     <section class="g-inspect" aria-label="所选装备详情"></section></div></section>`;
   wishes=createWishes({...ctx,esc,glyph,icon,tag,caption,showCatalog,showWishes,inspectItem:id=>{
     reset();filter.query=String(id);$('#gear-query').value=filter.query;
     showCatalog(false);
     if(matchMedia('(max-width: 1000px)').matches)$('.g-inspect').scrollIntoView({block:'start'});
   }});
   wishes.bindPicker(catalog);
   $('#wish-nav').onclick=()=>showWishes();
   $('#gear-nav').onclick=()=>{wishes.setPicker('');showCatalog(false)};
   $('#gear-query').oninput=e=>{filter.query=e.target.value;refresh()};
   catalog.onchange=e=>{if(e.target.dataset.field){filter[e.target.dataset.field]=e.target.value;refresh()}};
   catalog.onclick=e=>{
     const b=e.target.closest('button');if(!b)return;
     const d=b.dataset;
     if(d.source!==undefined){filter.source=d.source;refresh()}
     if(d.item){
       selectedId=Number(d.item);inspect();
       if(matchMedia('(max-width: 1000px)').matches)$('.g-inspect').scrollIntoView({block:'start'});
     }
     if(d.action==='clear'){reset();refresh()}
     if(d.action==='more'){limit+=40;rows()}
     if(d.action==='back')$('#overview-nav').click();
     if(d.action==='result')$('.g-results').scrollIntoView({block:'start'});
     if(d.action==='same'){
       const x=visibleRows.find(item=>item.id===selectedId);
       reset();filter.slot=x.slot;filter.group=x.group;
       for(const field of ['slot','group'])catalog.querySelector('[data-field="'+field+'"]').value=filter[field];
       refresh();$('.g-results').scrollIntoView({block:'start'});
     }
   };
   document.addEventListener('click',e=>{
     const b=e.target.closest('[data-gear]');if(b){open(b.dataset.gear);return}
     if((!catalog.hidden||!wishPage.hidden)&&e.target.closest('#overview-nav,#history-nav,[data-account]'))hideCatalog();
   },true);
   document.addEventListener('keydown',e=>{
     if(!catalog.hidden&&e.key==='/'&&!document.querySelector('dialog[open]')&&!e.target.matches('input,select,textarea')){
       e.preventDefault();e.stopImmediatePropagation();$('#gear-query').focus();
     }
   },true);
   if(location.hash==='#wishlist')showWishes();
   if(location.hash==='#catalog')showCatalog(false);
   if(location.hash==='#equipment'&&ctx.characters().length)open(ctx.characters()[0].id);
 }
 function reset(){
   filter={};selectedId=null;$('#gear-query').value='';
   catalog.querySelectorAll('select').forEach(s=>s.selectedIndex=0);
 }
 function showWishes(owner=''){
   if(!$('#main').hidden)scrollY=window.scrollY;
   $('#main').hidden=true;catalog.hidden=true;wishPage.hidden=false;
   document.body.classList.add('g-browsing');
   $('#gear-nav').classList.remove('active');
   $('#wish-nav').classList.add('active');
   $('#breadcrumb-current').textContent='装备心愿单';
   wishes.view(owner);window.scrollTo(0,0);
 }
 function showCatalog(fresh){
   if(!$('#main').hidden)scrollY=window.scrollY;
   wishPage.hidden=true;$('#wish-nav').classList.remove('active');
   $('#main').hidden=true;catalog.hidden=false;
   if(fresh)reset();
   document.body.classList.add('g-browsing');
   $('#gear-nav').classList.add('active');
   $('#breadcrumb-current').textContent='装备检索';
   refresh();window.scrollTo(0,0);
 }
 function hideCatalog(){
   wishPage.hidden=true;$('#wish-nav').classList.remove('active');
   document.body.classList.remove('g-browsing');
   $('#gear-nav').classList.remove('active');
   $('#main').hidden=false;catalog.hidden=true;
   $('#breadcrumb-current').textContent=window.WeeklyDemo.selectedWeek?'历史周进度':'周常总览';
   window.scrollTo(0,scrollY);
 }
 function refresh(){
   const pool=model.find({...filter,source:''});
   visibleRows=filter.source?pool.filter(x=>x.source===filter.source):pool;
   $('#g-sources').innerHTML=srcTabs(filter.source||'',pool);
   $('#gear-total').textContent=`找到 ${visibleRows.length} 件装备`;
   limit=40;
   if(!visibleRows.slice(0,limit).some(x=>x.id===selectedId))selectedId=visibleRows[0]?.id;
   rows();$('.g-scroll').scrollTop=0;
 }
 function rows(){
   $('#g-rows').innerHTML=visibleRows.slice(0,limit).map(x=>`<button class="g-result" data-item="${x.id}">
      <span class="g-item">${icon(x)}<span><strong>${x.name}</strong><small>${x.type}${x.via?" · 套装兑换":""}</small></span></span>
      <span>${caption(x)}</span><span>${x.place}<small>${x.source} · ${x.from}</small></span><b>${x.slot}</b></button>`).join('')+
     (limit<visibleRows.length?'<button class="g-more g-link" data-action="more">加载更多装备</button>':'')||
     '<div class="g-blank">没有符合条件的装备。<br><button class="g-link" data-action="clear">清除筛选</button></div>';
   inspect();
 }
 function inspect(){
   const x=visibleRows.find(o=>o.id===selectedId);
   catalog.querySelectorAll('[data-item]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.item)===selectedId)));
   $('.g-inspect').innerHTML=x?`<div class="g-line"><h3>装备详情</h3><small>物品 ID ${x.id}</small></div>
    ${idBlock(x)}${attribs(x)}
    <div class="g-origin"><h3>获取方式</h3>${tag(x.source)}<strong>${x.place}</strong><small>${x.from}</small></div>
    ${wishes.pickerHtml(x)}
    <button class="g-link" data-action="same">查看同类${x.slot}装备 ${glyph('arrow')}</button>
    <button class="g-link" data-action="result">返回列表</button>`:'<p class="g-blank">请在列表中选择一件装备。</p>';
 }
 function sync(){
   if(!wishes)return;
   wishes.counts();
   if(!wishPage.hidden)wishes.refresh();
   if(!catalog.hidden)inspect();
   if(dialog.open){
    const next=context.characters().find(c=>c.id===character.id);
    if(!next)dialog.close();
    else if(next.updatedAt!==character.updatedAt||next.revision!==character.revision)open(next.id,idx);
   }
 }
 return {init,open,sync,level:c=>c.gear?.average==null?'待采集':c.gear.average.toFixed(1)+(c.gear.status==='ok'?'':'*')};
})();
