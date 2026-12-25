'use strict';
window.WeeklyGoalsUI = function ({getData,saveTasks,escape,icons}) {
 const $=selector=>document.querySelector(selector);
 const model=window.WeeklyGoals;
 const dialog=$('#custom-goal-dialog');
 let selectedId='all';
 let editingId=null;
 let lastDeletedId=null;
 let candidates=[];
 function feedback(message){$('#custom-feedback').textContent=message;}
 function taskList(){
  const data=getData();
  const tasks=data.tasks.filter(task=>!task.deleted&&task.startWeek<=data.week&&(selectedId==='all'||task.characterIds.includes(selectedId)));
  $('#custom-existing').innerHTML=tasks.length ? tasks.map(task=>{
   const members=task.characterIds.map(id=>data.characters.find(char=>char.id===id)).filter(Boolean).filter(char=>selectedId==='all'||char.id===selectedId);
   return `<section class="custom-task ${task.archived?'archived':''}"><div class="custom-task-heading"><button class="task-title-button" type="button" data-edit-task="${escape(task.id)}">${escape(task.name)}</button><span>${task.type==='check'?'完成勾选':`目标 ${task.target} 次`}</span><button type="button" data-archive-task="${escape(task.id)}">${task.archived?'恢复':'停用'}</button></div>${task.archived?'<p class="muted">已停用，记录保留。</p>':members.map(char=>{
    const amount=model.value(task,char.id,data.week);
    return `<label class="custom-record"><span>${escape(char.name)}<small>${escape(data.alias(char.account))} / ${escape(char.realm)}</small></span>${task.type==='check'?`<input type="checkbox" data-task-id="${escape(task.id)}" data-task-character="${char.id}" aria-label="${escape(task.name)} ${escape(data.alias(char.account))} ${char.name}已完成" ${amount?'checked':''}>`:`<span class="record-number"><input type="number" min="0" max="9999" step="1" value="${amount}" data-task-id="${escape(task.id)}" data-task-character="${char.id}" aria-label="${escape(task.name)} ${escape(data.alias(char.account))} ${char.name}完成次数"><small> / ${task.target}</small></span>`}</label>`;
   }).join('')}<small class="task-scope">${task.characterIds.length>1?'停用会作用于此目标的全部 '+task.characterIds.length+' 个角色。':'仅作用于此角色。'}</small></section>`;
  }).join('') : '<p class="custom-empty">还没有目标，填写下方表单即可添加。</p>';
  const deleted=data.tasks.filter(task=>task.deleted);
  if(deleted.length)$('#custom-existing').insertAdjacentHTML('beforeend',`<details class="deleted-goals"><summary>已删除任务（${deleted.length}）</summary>${deleted.map(task=>`<div><span>${escape(task.name)}</span><button type="button" data-restore-task="${escape(task.id)}">恢复任务</button></div>`).join('')}</details>`);
 }
 function open(id){
  selectedId=id;
  editingId=null;
  const data=getData();
  candidates=data.candidates;
  // A row can always configure that character even if a status filter changes later.
  if(id!=='all'&&!candidates.some(char=>char.id===id)){
   const char=data.characters.find(char=>char.id===id);if(char)candidates=[char];
  }
  const char=data.characters.find(char=>char.id===id);
  $('#custom-goal-title').textContent=char?`${char.name}的周目标`:'自定义周目标';
  $('#custom-week').textContent=`记录周次：${data.week} 起的这一周；手动记录，仅存本地。`;
  $('#custom-create-form').reset();
  $('#custom-form-title').textContent='添加新目标';
  $('#custom-create-button').textContent='添加目标';
  $('#custom-type').disabled=false;$('#custom-target').readOnly=false;
  $('#delete-task-button').hidden=true;$('#undo-delete-button').hidden=true;
  $('#custom-existing').hidden=false;
  $('#custom-target-field').hidden=false;
  $('#custom-target').required=true;
  $('#custom-recipients').innerHTML=candidates.map(char=>`<label><input type="checkbox" name="recipient" value="${char.id}" ${id==='all'||id===char.id?'checked':''}><span>${char.name}<small>${escape(data.alias(char.account))}</small></span></label>`).join('') || '<p class="muted">当前没有显示的角色，请先到左侧管理显示范围中恢复。</p>';
  $('#custom-create-button').disabled=!candidates.length;
  feedback('');taskList();
  if(!dialog.open)dialog.showModal();
 }
 function columns(){const data=getData();return data.tasks.filter(task=>!task.archived&&!task.deleted&&task.startWeek<=data.week);}
 function header(task){return `<th scope="col" class="task-column"><button data-edit-task="${escape(task.id)}" title="编辑参与角色、名称或删除任务">${escape(task.name)}</button><small>${task.type==='check'?'勾选完成':`每周 ${task.target} 次`} · 设置</small></th>`;}
 function cell(char,task){
  const data=getData();
  if(!task.characterIds.includes(char.id))return '<td class="task-cell non-participant"><span title="此角色未参加">—</span></td>';
  const amount=model.value(task,char.id,data.week);
  const attributes=`data-task-id="${escape(task.id)}" data-task-character="${char.id}" data-inline-task="true"`;
  const label=escape(`${task.name} ${data.alias(char.account)} ${char.name}`);
  return `<td class="task-cell ${amount>=task.target?'task-done':''}">${task.type==='check'?`<input type="checkbox" ${attributes} aria-label="${label}已完成" ${amount?'checked':''}>`:`<span class="inline-count"><input type="number" min="0" max="9999" step="1" value="${amount}" ${attributes} aria-label="${label}完成次数"><small>/${task.target}</small></span>`}</td>`;
 }
 function edit(id){
  open('all');editingId=id;
  const data=getData();const task=data.tasks.find(item=>item.id===id);
  $('#custom-goal-title').textContent='编辑周目标';$('#custom-form-title').textContent='任务与参与角色';
  $('#custom-existing').hidden=true;
  $('#custom-name').value=task.name;$('#custom-type').value=task.type;$('#custom-type').disabled=true;
  $('#custom-target').value=task.target;$('#custom-target').readOnly=true;
  $('#custom-target-field').hidden=task.type==='check';$('#custom-target').required=task.type!=='check';
  $('#custom-recipients').innerHTML=data.characters.map(char=>`<label><input type="checkbox" name="recipient" value="${char.id}" ${task.characterIds.includes(char.id)?'checked':''}><span>${char.name}<small>${escape(data.alias(char.account))}</small></span></label>`).join('');
  $('#custom-create-button').disabled=false;$('#custom-create-button').textContent='保存任务设置';$('#delete-task-button').hidden=false;
  feedback('调整参与角色会保留已有进度；不参加的角色在表格中显示横线。');
 }
 $('#custom-type').addEventListener('change',()=>{
  const check=$('#custom-type').value==='check';$('#custom-target-field').hidden=check;$('#custom-target').required=!check;
 });
 $('#custom-create-form').addEventListener('submit',event=>{
  event.preventDefault();
  const data=getData();const name=$('#custom-name').value.trim();
  const characterIds=[...dialog.querySelectorAll('[name="recipient"]:checked')].map(input=>input.value);
  const type=$('#custom-type').value;const target=type==='check'?1:Number($('#custom-target').value);
  if(!name){feedback('请填写目标名称。');$('#custom-name').focus();return;}
  if(!characterIds.length){feedback('至少选择一个适用角色。');return;}
  if(!Number.isInteger(target)||target<1||target>999){feedback('目标次数需为 1–999 的整数。');return;}
  if(editingId){
   const saved=saveTasks(data.tasks.map(task=>task.id===editingId?{...task,name,characterIds}:task));
   feedback(saved?'任务设置已保存，参与角色已更新。':'设置仅本次有效，浏览器未允许保存。');return;
  }
  const task={id:crypto.randomUUID(),name,type,target,characterIds,startWeek:data.week,progress:{},archived:false,deleted:false};
  const saved=saveTasks([...data.tasks,task]);
  taskList();$('#custom-name').value='';
  dialog.close();
  $('#inline-save-status').textContent=saved?'任务已添加到表头，可直接在表格勾选或填写。':'任务仅本次有效，浏览器未允许保存。';
  const heading=[...document.querySelectorAll('th [data-edit-task]')].find(button=>button.dataset.editTask===task.id);
  if(heading){
   const scroller=$('.table-scroll');
   const rightWidth=$('#roster-head .matrix-status').getBoundingClientRect().width;
   const headingRight=heading.parentElement.getBoundingClientRect().right-scroller.getBoundingClientRect().left+scroller.scrollLeft;
   scroller.scrollTo({left:Math.max(0,headingRight-(scroller.clientWidth-rightWidth)),behavior:'instant'});
  }
 });
 function recordProgress(event){
  const input=event.target.closest('[data-task-id]');if(!input)return;
  const data=getData();const task=data.tasks.find(item=>item.id===input.dataset.taskId);
  const amount=task.type==='check'?Number(input.checked):Number(input.value);
  if(input.value===''||!Number.isInteger(amount)||amount<0||amount>9999){input.setCustomValidity('请输入 0–9999 的整数。');feedback('请输入有效的完成次数，之前保存的进度仍保留。');$('#inline-save-status').textContent='请输入有效次数，之前保存的进度仍保留。';if(event.type==='change')input.reportValidity();return;}
  input.setCustomValidity('');
  const updated=model.record(task,input.dataset.taskCharacter,data.week,amount);
  const saved=saveTasks(data.tasks.map(item=>item.id===task.id?updated:item));
  feedback(saved?'本周进度已保存，总览已更新。':'进度仅本次有效，浏览器未允许本地保存。');
  $('#inline-save-status').textContent=saved?'本周任务进度已保存。':'进度仅本次有效，浏览器未允许保存。';
 }
 $('#custom-existing').addEventListener('input',recordProgress);
 $('#custom-existing').addEventListener('change',recordProgress);
 $('#roster-body').addEventListener('input',recordProgress);
 $('#roster-body').addEventListener('change',recordProgress);
 document.addEventListener('click',event=>{
  const button=event.target.closest('[data-edit-task]');if(button)edit(button.dataset.editTask);
  const restore=event.target.closest('[data-restore-task]');if(restore)restoreTask(restore.dataset.restoreTask);
 });
 function restoreTask(id){
  const data=getData();const saved=saveTasks(data.tasks.map(task=>task.id===id?{...task,deleted:false}:task));
  open('all');feedback(saved?'任务已恢复，原进度仍保留。':'恢复仅本次有效，浏览器未允许保存。');
 }
 $('#delete-task-button').addEventListener('click',()=>{
  if(!editingId)return;
  const id=editingId;const data=getData();
  const saved=saveTasks(data.tasks.map(task=>task.id===id?{...task,deleted:true}:task));
  lastDeletedId=id;open('all');
  feedback(saved?'任务已删除，可撤销；之后也能从已删除任务中恢复。':'删除仅本次有效，浏览器未允许保存。');
  $('#undo-delete-button').hidden=false;
 });
 $('#undo-delete-button').addEventListener('click',()=>{if(lastDeletedId)restoreTask(lastDeletedId);});
 $('#custom-existing').addEventListener('click',event=>{
  const button=event.target.closest('[data-archive-task]');if(!button)return;
  const data=getData();const task=data.tasks.find(item=>item.id===button.dataset.archiveTask);
  const saved=saveTasks(data.tasks.map(item=>item.id===task.id?{...item,archived:!item.archived}:item));
  taskList();feedback(saved?(task.archived?'目标已恢复。':'目标已停用，记录仍保留，可随时恢复。'):'设置仅本次有效，浏览器未允许保存。');
 });
 return {open,cell,header,columns,edit};
};
