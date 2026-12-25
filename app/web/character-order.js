'use strict';
window.WeeklyOrderUI=({getData,apply,alias,escape,icons,openDialog})=>{
  const $=selector=>document.querySelector(selector);
  const picker=$('#character-sort'),edit=$('#edit-order'),dialog=$('#order-dialog');
  const list=$('#order-list'),feedback=$('#order-feedback'),save=$('#save-order');
  const {orderCharacters,mergeOrder}=window.WeeklyData;
  let dragging=null;
  function sync(order,count){
    picker.value=order.mode;
    edit.hidden=order.mode!=='custom';
    edit.disabled=!count;
  }
  function row(char){
    const name=escape(char.name);
    return `<li class="order-row ${escape(char.color)}" data-order-id="${escape(char.id)}" draggable="true">
      <svg class="order-grip" viewBox="0 0 18 22" aria-hidden="true"><path d="M6 5h.1 M12 5h.1 M6 11h.1 M12 11h.1 M6 17h.1 M12 17h.1"/></svg>
      <div class="order-name"><strong>${name}</strong><small>${escape(char.className)} · ${escape(char.realm)}</small></div>
      <span class="order-level">装等 ${GearUI.level(char)}</span>
      <button class="icon-button" data-step="-1" aria-label="上移${name}" title="上移">${icons('arrow')}</button>
      <button class="icon-button" data-step="1" aria-label="下移${name}" title="下移">${icons('arrow')}</button></li>`;
  }
  function boundaries(group){
    for(const el of group.children){
      el.querySelector('[data-step="-1"]').disabled=!el.previousElementSibling;
      el.querySelector('[data-step="1"]').disabled=!el.nextElementSibling;
    }
  }
  function open(){
    const {accounts,characters,order}=getData();
    const sorted=orderCharacters(characters,order.ids.length?{...order,mode:'custom'}:order);
    list.innerHTML=accounts.map(account=>{
      const group=sorted.filter(c=>c.account===account.id);
      if(!group.length)return '';
      return `<h3><b>${escape(account.code)}</b> ${escape(alias(account.id))}</h3><ol>${group.map(row).join('')}</ol>`;
    }).join('');
    const groups=[...list.querySelectorAll('ol')];
    groups.forEach(boundaries);
    save.disabled=!groups.length;
    feedback.textContent=groups.length?'仅调整已追踪的角色':'当前没有追踪角色';
    openDialog('order-dialog');
    list.scrollTop=0;
  }
  function moved(el){
    const group=el.parentElement;
    boundaries(group);
    const n=Array.from(group.children).indexOf(el)+1;
    feedback.textContent=el.querySelector('strong').textContent+' 已移至第 '+n+' 位';
    el.scrollIntoView({block:'nearest'});
  }
  list.addEventListener('click',event=>{
    const button=event.target.closest('[data-step]');
    if(!button)return;
    const el=button.closest('li'),up=button.dataset.step==='-1';
    const other=up?el.previousElementSibling:el.nextElementSibling;
    if(!other)return;
    if(up)other.before(el);else other.after(el);
    moved(el);
    (button.disabled?el.querySelector('button:enabled'):button)?.focus({preventScroll:true});
  });
  function clearMark(){
    list.querySelectorAll('.insert-before,.insert-after').forEach(el=>el.classList.remove('insert-before','insert-after'));
  }
  function endDrag(){
    clearMark();
    dragging?.classList.remove('dragging');
    dragging=null;
  }
  list.addEventListener('dragstart',event=>{
    dragging=event.target.closest('li');
    if(!dragging)return;
    event.dataTransfer.setData('text/plain',dragging.querySelector('strong').textContent);
    event.dataTransfer.effectAllowed='move';
    dragging.classList.add('dragging');
  });
  function destination(event){
    const target=event.target.closest('li');
    if(!dragging||!target||target===dragging||target.parentElement!==dragging.parentElement)return null;
    const rect=target.getBoundingClientRect();
    return {target,before:event.clientY<rect.top+rect.height/2};
  }
  list.addEventListener('dragover',event=>{
    clearMark();
    const dest=destination(event);
    if(!dest)return;
    event.preventDefault();
    event.dataTransfer.dropEffect='move';
    dest.target.classList.add(dest.before?'insert-before':'insert-after');
  });
  list.addEventListener('drop',event=>{
    event.preventDefault();
    const dest=destination(event);
    if(dest){
      if(dest.before)dest.target.before(dragging);else dest.target.after(dragging);
      moved(dragging);
    }
    endDrag();
  });
  list.addEventListener('dragend',endDrag);
  dialog.addEventListener('close',endDrag);
  picker.addEventListener('change',()=>{
    const {order}=getData();
    if(picker.value==='custom'&&!order.ids.length){
      picker.value=order.mode;
      open();
    }else apply({...order,mode:picker.value});
  });
  edit.addEventListener('click',open);
  save.addEventListener('click',()=>{
    const ids=Array.from(list.querySelectorAll('[data-order-id]'),el=>el.dataset.orderId);
    apply({mode:'custom',ids:mergeOrder(getData().order.ids,ids)});
    dialog.close();
  });
  return {sync};
};

