'use strict';
(() => {
  const demo = window.WeeklyDemo;
  const visibility = window.WeeklyVisibility;
  const customModel = window.WeeklyGoals;
  const localMode=demo.mode==='local';
  const $ = selector => document.querySelector(selector);
  const icons = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const storageKey = localMode?'weekly-ledger-local-v1':'weekly-ledger-preview-v1';
  const state = { account:'all', status:'all', search:'', week:'current', aliases:{}, goals:{}, vaultGoals:{}, compact:true, hiddenAccounts:[], hiddenCharacters:[], customTasks:[],signatures:{},offers:{} };
  state.characterOrder=window.WeeklyData.normalizeOrder();
  let gearWishes=WishModel.normalize(window.WeeklyPreferences?.gearWishes);
  const management = { tab:'characters', search:'' };
  let toastTimer;
  function notify(message) {
    $('#toast').textContent = message;
    $('#toast').classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 3600);
  }
  try {
    const saved = localMode?(window.WeeklyPreferences||{}):JSON.parse(localStorage.getItem(storageKey) || '{}');
    if (saved && typeof saved === 'object') {
      for(const [id,target] of Object.entries(saved.vaultGoals||{}))if(Number.isInteger(target)&&target>=0&&target<=9)state.vaultGoals[id]=target;
      for (const account of demo.accounts) {
        if (typeof saved.aliases?.[account.id] === 'string') state.aliases[account.id] = saved.aliases[account.id].slice(0,16);
      }
      for (const char of demo.characters) {
        const goals = saved.goals?.[char.id];
        if (Array.isArray(goals) && goals.length === 3 && goals.every(goal => Number.isInteger(goal) && goal >= 0 && goal <= 3)) state.goals[char.id] = goals;
      }
      state.characterOrder=window.WeeklyData.normalizeOrder(saved.characterOrder);
      if (typeof saved.compact === 'boolean') state.compact = saved.compact;
      Object.assign(state,visibility.normalizeVisibility(saved,demo.accounts,demo.characters));
      state.customTasks=customModel.normalize(saved.customTasks,demo.characters);
      if(localMode){
        for(const [id,name]of Object.entries(saved.aliases||{}))if(typeof name==='string')state.aliases[id]=name.slice(0,16);
        for(const [id,goals]of Object.entries(saved.goals||{}))if(Array.isArray(goals)&&goals.length===3&&goals.every(goal=>Number.isInteger(goal)&&goal>=0&&goal<=3))state.goals[id]=goals;
        const knownIds=new Set(demo.characters.map(char=>char.id));
        for(const task of Array.isArray(saved.customTasks)?saved.customTasks:[])if(Array.isArray(task?.characterIds))for(const id of task.characterIds)if(typeof id==='string')knownIds.add(id);
        state.customTasks=customModel.normalize(saved.customTasks,[...knownIds].map(id=>({id})));
        state.hiddenAccounts=Array.isArray(saved.hiddenAccounts)?saved.hiddenAccounts.filter(id=>typeof id==='string'):[];
        state.hiddenCharacters=Array.isArray(saved.hiddenCharacters)?saved.hiddenCharacters.filter(id=>typeof id==='string'):[];
        if(saved.signatures&&typeof saved.signatures==='object')state.signatures=saved.signatures;
        if(saved.offers&&typeof saved.offers==='object')state.offers=saved.offers;
      }
    }
  } catch (error) {
    notify('本地设置无法读取，已使用演示默认值。可在账号设置中重新保存。');
    console.warn('Preview preferences could not be loaded:', error);
  }
  function persist() {
    try {
      const preferences={gearWishes,characterOrder:state.characterOrder,aliases:state.aliases,goals:state.goals,vaultGoals:state.vaultGoals,compact:state.compact,hiddenAccounts:state.hiddenAccounts,hiddenCharacters:state.hiddenCharacters,customTasks:state.customTasks,signatures:state.signatures,offers:state.offers};
      localStorage.setItem(storageKey,JSON.stringify(preferences));
      if(localMode)window.WeeklyLive.savePreferences(preferences,error=>{notify('本地设置保存失败，请重试。'+error.message);$('#live-error').textContent='本地设置文件保存失败：'+error.message;});
      return true;
    } catch (error) {
      notify('浏览器未允许保存；设置仅在本次页面打开期间有效。');
      console.warn('Preview preferences could not be saved:', error);
      return false;
    }
  }
  const alias = id => state.aliases[id] || demo.accounts.find(account => account.id === id).name;
  const goalsFor = char => state.goals[char.id] || [0,0,0];
  const vaultFor = char => window.WeeklyData.vaultProgress(char,demo.activities,state.vaultGoals[char.id]??3);
  const weekRequests=window.WeeklyData.requestGate();
  const weekKey = () => localMode?new Date(((state.week==='current'?demo.currentWeekStart:Number(state.week))||demo.now)*1000+8*3600000).toISOString().slice(0,10):state.week==='current'?'2026-12-10':'2026-12-03';
  const activityFor=(char,index)=>char.modules?{...demo.activities[index],thresholds:char.modules[index].slots.map(slot=>slot.threshold)}:demo.activities[index];
  const activityLevelText=(level,index)=>index===2&&level<=1?'世界活动':index===1&&level===0?'非大秘境':`${index===1?'+':''}${level}${index===2?'层':''}`;
  function metricFor(char,index){
    const module=char.modules?.[index];const metric=window.WeeklyVaultMetrics.summarize(index===1?char.runs:char.delves,activityFor(char,index).thresholds,char.counts?.[index]);
    if(module?.status==='ok'){metric.slots=module.slots.map(slot=>({...slot,unlocked:slot.progress>=slot.threshold,remaining:Math.max(0,slot.threshold-slot.progress)}));metric.current=metric.slots.filter(slot=>slot.unlocked).at(-1)||null;}
    return metric;
  }
  const customUI = window.WeeklyGoalsUI({
    getData:()=>({tasks:state.customTasks,characters:demo.characters,candidates:visibility.trackedCharacters(currentCharacters(),state).filter(matches),week:weekKey(),alias}),
    saveTasks:tasks=>{state.customTasks=tasks;const saved=persist();render();return saved;},escape,icons
  });
  function currentCharacters() {
    if(localMode)return demo.characters;
    if (state.week === 'current') return demo.characters;
    return demo.characters.map((char,index) => ({...char,counts:index === 9 ? null : [6,8,8],raid:index === 9 ? null : [8,6,0],runs:index === 9 ? null : [10,10,10,9,9,8,8,8],delves:index === 9 ? null : [8,8,8,8,8,8,8,8],levels:[null,10,8],updated:index === 9 ? '尚未采集' : '12.09 23:10'}));
  }
  function statusFor(char) {
    if(char.sourceState==='error')return {kind:'pending',text:'导入异常·显示上次数据',next:null};
    if (!char.counts) return {kind:'pending',text:state.week === 'current' ? '本周待同步' : '未留存快照',next:null};
    const goals = goalsFor(char);
    const vault=vaultFor(char);
    const missing = demo.activities.map((_,index) => {
      const activity=activityFor(char,index);
      const goal = goals[index];
      if (!goal) return null;
      if(char.modules&&char.modules[index].status!=='ok')return null;
      const remaining = activity.thresholds[goal-1] - (char.modules?char.modules[index].slots[goal-1]?.progress:char.counts[index]);
      return remaining > 0 ? {activity,index,remaining} : null;
    }).filter(Boolean).sort((a,b) => a.remaining-b.remaining);
    if(char.modules?.some((module,index)=>goals[index]>0&&module.status!=='ok')||vault.pending)return {kind:'pending',text:'目标数据待确认',next:null};
    if(vault.target>0&&vault.remaining>0)missing.push({activity:{name:'低保',unit:'格'},index:-2,remaining:vault.remaining});
    const customTasks=customModel.forCharacter(state.customTasks,char.id,weekKey());
    for(const task of customTasks){
      const remaining=task.target-customModel.value(task,char.id,weekKey());
      if(remaining>0)missing.push({activity:{name:task.name,unit:task.type==='check'?'项':'次'},index:-1,remaining,customType:task.type});
    }
    missing.sort((a,b)=>a.remaining-b.remaining);
    if (goals.every(goal => goal === 0)&&vault.target===0&&!customTasks.length) return {kind:'tracking',text:'仅追踪进度',next:null};
    if (!missing.length) return {kind:'complete',text:'已达个人目标',next:null};
    const next = missing[0];
    return {kind:'incomplete',text:next.customType==='check'?`${next.activity.name}待完成`:`${next.activity.name}还差 ${next.remaining}${next.index === -2 ? ' 格' : next.index === 0 ? ' 名' : ' 次'}`,next};
  }
  function matches(char) {
    return (state.account === 'all' || char.account === state.account)
      && (state.status === 'all' || (state.status==='chest'?window.WeeklyData.chestInfo(char).pending:statusFor(char).kind === state.status))
      && `${escape(char.name)} ${escape(char.className)} ${escape(char.realm)} ${alias(char.account)} ${char.account}`.toLowerCase().includes(state.search.toLowerCase());
  }
  function renderAccounts() {
    const {entries,selected}=visibility.accountNavigation(demo.accounts,demo.characters,state,state.account);
    state.account=selected;
    $('#account-nav').innerHTML=entries.map(({id,count})=>{
      const name=id==='all'?'全部账号':escape(alias(id));
      const filter=`<button class="account-button ${selected===id?'active':''}" data-account="${id}" aria-pressed="${selected===id}" title="${name}"><span class="account-indicator"></span><span class="account-name">${name}</span><span class="count">${count}</span></button>`;
      if(id==='all')return filter;
      return `<div class="account-entry">${filter}<button class="account-hide" data-hide-account="${id}" title="隐藏子战网并停止提醒" aria-label="隐藏子战网 ${name}">${icons('eye-off')}</button></div>`;
    }).join('');
    $('#visible-account-count').textContent = entries.length-1;
    const hiddenCount = demo.characters.length-entries[0].count;
    $('#hidden-count').textContent = hiddenCount ? `隐藏 ${hiddenCount}` : '';
  }
  function progressCell(char,index) {
    if (!char.counts) return '<td class="pending-cell">—<small>尚无本周数据</small></td>';
    const module=char.modules?.[index];
    if(module&&module.status!=='ok')return `<td class="pending-cell" title="${escape(module.message)}">${module.status==='stale'?'待同步':module.status==='unsupported'?'暂不支持':'采集中'}<small>${escape(module.message)}</small></td>`;
    const count = char.counts[index];
    const activity = activityFor(char,index);
    const targetTier = goalsFor(char)[index];
    const maximum = activity.thresholds[2];
    const unlocked = module?module.slots.filter(slot=>slot.progress>=slot.threshold).length:activity.thresholds.filter(threshold => count >= threshold).length;
    const metric=index===0?null:metricFor(char,index);
    const levelText=metric?.current?activityLevelText(metric.current.level,index):'';
    const label=index===0?'计入低保':metric.current?metric.current.level===null?`第${metric.current.index}档待采集`:`第${metric.current.index}档 ${levelText}`:count?'尚未解锁':'尚未完成';
    const levelTooltip=metric?metric.slots.map(slot=>`第${slot.index}档（最高${slot.threshold}次）：${slot.unlocked?slot.level===null?'层数记录不完整':activityLevelText(slot.level,index):`还差${slot.remaining}次`}`).join('；'):'';
    const targetMet = targetTier > 0 && (module?module.slots[targetTier-1].progress>=module.slots[targetTier-1].threshold:count>=activity.thresholds[targetTier-1]);
    return `<td class="progress-cell ${targetMet ? 'done' : count === 0 ? 'zero' : ''}"><div class="progress-top"><span class="progress-number">${count}<small> / ${maximum}</small></span><span class="progress-label" title="${escape(levelTooltip)}">${label}</span></div><div class="vault-slots" role="img" aria-label="已解锁 ${unlocked} 档，个人目标${targetTier ? `第 ${targetTier} 档` : '未设置'}">${activity.thresholds.map((threshold,tier) => `<span class="slot ${(module?module.slots[tier].progress>=threshold:count>=threshold) ? 'unlocked' : ''} ${tier+1 === targetTier && !targetMet ? 'target' : ''}" title="${escape(metric?levelTooltip.split('；')[tier]:`第 ${tier+1} 档：${threshold}${activity.unit}`)}${tier+1 === targetTier?'（个人目标）':''}"></span>`).join('')}</div></td>`;
  }
  function chestBadge(char,detail=false) {
    if(!localMode||state.week!=='current')return '';
    const info=window.WeeklyData.chestInfo(char);
    const badge=`<span class="vault-chest ${info.status}" title="宏伟宝库 · ${info.hint}" aria-label="宏伟宝库，${info.label}">${icons('chest')}${info.label}</span>`;
    return detail?`<div class="chest-detail"><div><strong>宏伟宝库</strong>${badge}</div><p>${info.hint}</p></div>`:badge;
  }
  function stateLabel(char,row=false) {
    const status = statusFor(char);
    const missing=customModel.forCharacter(state.customTasks,char.id,weekKey()).filter(task=>customModel.value(task,char.id,weekKey())<task.target);
    const descriptions=missing.map(task=>task.type==='check'?`${task.name}未完成`:`${task.name}差${task.target-customModel.value(task,char.id,weekKey())}次`);
    const extra=missing.length?`<div class="custom-missing" title="${escape(descriptions.join('；'))}">周目标：${escape(descriptions.slice(0,2).join('、'))}${missing.length>2?` 等${missing.length}项`:''}</div>`:'';
    const vault=vaultFor(char);
    const total=vault.target>0?`<div class="vault-total">低保 ${vault.unknown===3?'待确认':`${vault.unknown?'≥':''}${vault.unlocked}`} / ${vault.target} 格</div>`:'';
    const badge=row?chestBadge(char):'';
    const line=badge?'<div class="chest-line">'+total+badge+'</div>':total;
    return `<div class="state-label ${status.kind}">${icons(status.kind === 'complete' ? 'check' : status.kind === 'pending' ? 'clock' : 'arrow')}<span>${escape(status.text)}</span></div>${line}${extra}`;
  }
  function renderSummary(characters,unclaimed) {
    const summary = {complete:0,incomplete:0,pending:0,tracking:0};
    characters.forEach(char => summary[statusFor(char).kind]++);
    $('#stat-total').textContent = characters.length;
    $('#stat-complete').textContent = summary.complete;
    $('#stat-progress').textContent = summary.incomplete;
    $('#stat-pending').textContent = summary.pending;
    $('#brief-subtitle').textContent = (state.account === 'all' ? '全部子战网 · 按个人目标统计' : `${alias(state.account)} · 按个人目标统计`) + (summary.tracking ? ` · ${summary.tracking} 个仅追踪` : '');
    const next = characters.filter(char => statusFor(char).kind === 'incomplete').sort((a,b) => statusFor(a).next.remaining-statusFor(b).next.remaining)[0];
    if (!characters.length) {
      $('#next-step').innerHTML = `${icons('eye-off')}<span>当前范围没有显示的角色，可在显示管理中恢复。</span><button data-open-management>管理显示范围${icons('arrow')}</button>`;
    } else if (state.week !== 'current') {
      $('#next-step').innerHTML = `${icons('clock')}<span>正在查看<strong>上周演示快照</strong>，不参与本周待办；目标沿用当前设置。</span><button id="back-current">回到本周${icons('arrow')}</button>`;
    } else if (state.status==='chest'&&unclaimed) {
      $('#next-step').innerHTML=icons('chest')+'<span>前往游戏内的宏伟宝库领取奖励，领取后输入 <strong>/reload</strong> 或正常退出角色，更新看板。</span>';
    } else if (unclaimed) {
      $('#next-step').innerHTML=icons('chest')+'<span>还有 <strong>'+unclaimed+' 个角色</strong> 的宏伟宝库奖励未领取。</span><button data-status="chest">查看角色'+icons('arrow')+'</button>';
    } else if (next) {
      const task = statusFor(next).next;
      const action=task.index===-2?`再解锁 <strong>${task.remaining} 个低保格子</strong>`:`再完成 <strong>${task.remaining}${task.activity.unit}${escape(task.activity.name === '团本' ? '击杀' : task.activity.name)}</strong>`;
      $('#next-step').innerHTML = `${icons('key')}<span>下一步建议：<strong>${escape(next.name)}</strong>${action}，即可达到该项目标。</span><button data-detail="${next.id}">查看角色${icons('arrow')}</button>`;
    } else {
      $('#next-step').innerHTML = `${icons('check')}<span>${summary.pending ? '当前没有待补目标；还有角色待同步，登录并保存后再确认。' : summary.tracking ? '当前没有待补目标；部分角色仅追踪进度，不计入达标数量。' : '当前账号角色已达个人目标，可以安心收工。'}</span>`;
    }
  }
  function render() {
    const scroller=$('.table-scroll');
    const scrollLeft=scroller.scrollLeft;
    const focused=document.activeElement?.matches('[data-inline-task]')?{task:document.activeElement.dataset.taskId,character:document.activeElement.dataset.taskCharacter}:null;
    renderAccounts();GearUI.sync();
    const characters = visibility.trackedCharacters(currentCharacters(),state);
    const scoped = characters.filter(char => state.account === 'all' || char.account === state.account);
    const chestFilter=$('#chest-filter');
    chestFilter.hidden=!localMode||state.week!=='current';
    if(chestFilter.hidden&&state.status==='chest')state.status='all';
    const unclaimed=scoped.filter(char=>window.WeeklyData.chestInfo(char).pending).length;
    chestFilter.querySelector('b').textContent=unclaimed;
    chestFilter.classList.toggle('has-rewards',unclaimed>0);
    const visible = window.WeeklyData.orderCharacters(characters.filter(matches),state.characterOrder);
    orderUI.sync(state.characterOrder,scoped.length);
    renderSummary(scoped,unclaimed);
    $('#result-count').textContent = `${visible.length} / ${scoped.length} 个角色`;
    document.querySelectorAll('[data-status]').forEach(button => {
      button.classList.toggle('selected',button.dataset.status === state.status);
      button.setAttribute('aria-pressed',String(button.dataset.status === state.status));
    });
    $('#page-title').textContent = state.week === 'current' ? '这一周，进度如何？' : '上一周，留下了什么？';
    $('#breadcrumb-current').textContent = state.week === 'current' ? '周常总览' : '历史周进度';
    $('#overview-nav').classList.toggle('active',state.week === 'current');
    $('#history-nav').classList.toggle('active',state.week === 'previous');
    $('#compact-toggle').checked = state.compact;
    $('.roster').classList.toggle('compact',state.compact);
    const tasks=customUI.columns();
    const middleCount=4+tasks.length;
    $('#roster-columns').innerHTML='<col class="matrix-character-col">'+demo.activities.map(()=>'<col class="matrix-activity-col">').join('')+tasks.map(()=>'<col class="matrix-task-col">').join('')+'<col class="matrix-add-col"><col class="matrix-status-col">';
    $('table').style.width=`max(100%, calc(var(--matrix-character-width) + var(--matrix-status-width) + var(--matrix-activity-width) * 3 + ${tasks.length*112+44}px))`;
    $('#roster-head').innerHTML=`<tr><th scope="col" class="matrix-character">角色 / 服务器</th>${demo.activities.map(activity=>`<th scope="col"><span>${icons(activity.icon)}${activity.name}</span><small>${activity.id==='raid'?'本周击杀':'完成次数'} · 低保档位</small></th>`).join('')}${tasks.map(task=>customUI.header(task)).join('')}<th scope="col" class="matrix-add"><button data-custom-goal="all" aria-label="添加自定义周目标" title="添加自定义周目标">${icons('plus')}</button></th><th scope="col" class="matrix-status">本周状态<small>周目标 · 宝库</small></th></tr>`;
    $('#roster-body').innerHTML = demo.accounts.map(account => {
      const group = visible.filter(char => char.account === account.id);
      if (!group.length) return '';
      return `<tr class="account-row"><th class="matrix-character" scope="row"><div class="group-title"><b>${escape(account.code)}</b><span class="group-alias">${escape(alias(account.id))}</span></div></th><td colspan="${middleCount}" class="group-spacer"></td><td class="matrix-status group-tail">${group.length} 个角色</td></tr>` + group.map(char => `<tr class="character-row ${char.color}"><td class="matrix-character"><div class="character-cell"><span class="avatar" aria-hidden="true">${escape(char.mark)}</span><div><div class="character-heading"><button class="character-name" title="查看角色装备和装等" data-gear="${char.id}">${escape(char.name)}</button><span class="character-keystone" title="${escape(window.WeeklyData.keystoneLabel(char))}">${escape(window.WeeklyData.keystoneLabel(char))}</span></div><span class="character-meta"><b class="g-inline">装等 ${GearUI.level(char)}</b> ${escape(char.className)} · ${escape(char.realm)}</span></div></div></td>${demo.activities.map((_,index) => progressCell(char,index)).join('')}${tasks.map(task=>customUI.cell(char,task)).join('')}<td class="matrix-add"></td><td class="matrix-status"><div class="status-content">${stateLabel(char,true)}<div class="state-date">${char.counts ? '采集于 ' : '最近记录：'}${escape(char.updated)}</div></div><button class="status-detail" data-detail="${char.id}" aria-label="查看 ${escape(alias(char.account))} ${escape(char.name)} 的详情">${icons('arrow')}</button></td></tr>`).join('');
    }).join('');
    const known = visible.filter(char => [0,1,2].every(index=>window.WeeklyData.moduleTotal([char],index).known===1));
    const totals=[0,1,2].map(index=>window.WeeklyData.moduleTotal(visible,index));
    $('#roster-footer').innerHTML = visible.length ? `<tr><td class="matrix-character">筛选合计 <small>· ${visible.length} 个角色</small></td>${totals.map((total,index)=>`<td><b>${total.total===null?'—':total.total}</b> ${total.total===null?'待确认':index===0?'名':'次'}${total.unknown?`<small> · ${total.unknown}角色待确认</small>`:''}</td>`).join('')}${tasks.map(task=>{const members=visible.filter(char=>task.characterIds.includes(char.id));const done=members.filter(char=>customModel.value(task,char.id,weekKey())>=task.target).length;return `<td class="task-total">${done}/${members.length} 已完成</td>`;}).join('')}<td></td><td class="matrix-status">${visible.length-known.length?`${visible.length-known.length} 个角色有数据待确认`:'仅汇总当前显示角色'}</td></tr>`:'';
    $('#empty-state').hidden = visible.length > 0;
    $('.table-scroll').hidden = visible.length === 0;
    $('#empty-title').textContent = scoped.length ? '没有符合条件的角色' : '当前范围没有显示的角色';
    $('#empty-description').textContent = scoped.length ? '试试其他账号，或清除搜索与进度筛选。' : '隐藏的角色与记录仍保留，可在显示管理中恢复。';
    $('#clear-filters').hidden = !scoped.length && !characters.length;
    $('#empty-visibility-button').hidden = scoped.length > 0;
    if(state.status==='chest'&&scoped.length&&!visible.length&&!state.search){
      $('#empty-title').textContent='暂未发现待领的宝库奖励';
      $('#empty-description').textContent=scoped.some(char=>window.WeeklyData.chestInfo(char).status==='unknown')?'还有角色的宝库状态待同步。请登录后输入 /reload 或正常退出角色。':'当前范围内没有已知待领的奖励。';
    }
    scroller.scrollLeft=scrollLeft;
    if(focused){const replacement=[...document.querySelectorAll('[data-inline-task]')].find(input=>input.dataset.taskId===focused.task&&input.dataset.taskCharacter===focused.character);if(replacement)replacement.focus({preventScroll:true});}
    updateScrollButtons();
    if(localMode)updateLiveMeta();
  }
  function updateScrollButtons(){const scroller=$('.table-scroll');$('#scroll-left').disabled=scroller.scrollLeft<=1;$('#scroll-right').disabled=scroller.scrollLeft>=scroller.scrollWidth-scroller.clientWidth-1;}
  $('.table-scroll').addEventListener('scroll',updateScrollButtons);
  window.addEventListener('resize',updateScrollButtons);
  $('#scroll-left').addEventListener('click',()=>$('.table-scroll').scrollBy({left:window.innerWidth<=760?-112:-280,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
  $('#scroll-right').addEventListener('click',()=>$('.table-scroll').scrollBy({left:window.innerWidth<=760?112:280,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
  $('#add-task-button').addEventListener('click',()=>customUI.open('all'));
  function openDialog(id) { const dialog = document.getElementById(id); if (!dialog.open) dialog.showModal(); }
  const orderUI=window.WeeklyOrderUI({
    getData:()=>({
      accounts:demo.accounts.filter(a=>state.account==='all'||a.id===state.account),
      characters:visibility.trackedCharacters(currentCharacters(),state),
      order:state.characterOrder
    }),
    apply:order=>{state.characterOrder=order;persist();render();},
    alias,escape,icons,openDialog
  });
  function renderManagement() {
    document.querySelectorAll('[data-manage-tab]').forEach(button => {
      const selected=button.dataset.manageTab===management.tab;
      button.classList.toggle('selected',selected);
      button.setAttribute('aria-pressed',String(selected));
    });
    const query=management.search.toLowerCase();
    const tracked=visibility.trackedCharacters(demo.characters,state);
    $('#management-count').textContent = management.tab==='accounts' ? `${new Set(tracked.map(char=>char.account)).size} / ${demo.accounts.length} 个在左栏` : `${tracked.length} / ${demo.characters.length} 个显示`;
    $('#visibility-dialog .visibility-note').textContent=management.tab==='accounts'
      ? '没有追踪角色的子战网不在左栏显示。隐藏子战网后，新角色和进度变化也不再提醒。恢复时保留原来的角色选择。'
      : '关闭角色后，角色会从总览、搜索和统计中移除。要停止整个账号的提醒，请切换到「子战网」。';
    let content;
    if (management.tab==='accounts') {
      content=demo.accounts.filter(account => `${escape(account.code)} ${alias(account.id)}`.toLowerCase().includes(query)).map(account => {
        const hidden=state.hiddenAccounts.includes(account.id);
        const members=demo.characters.filter(char => char.account===account.id);
        const count=tracked.filter(char=>char.account===account.id).length;
        const status=hidden?'已隐藏 · 不再提醒':count?`追踪 ${count} / ${members.length} 个角色`:'未追踪角色 · 仍接收提醒';
        const action=hidden?'恢复子战网':'隐藏子战网';
        return `<div class="management-row"><div class="management-identity">${icons('account')}<div><strong>${escape(alias(account.id))}<small>${escape(account.code)}</small></strong><span>${status}</span></div></div><button class="account-action" data-${hidden?'reveal':'hide'}-account="${account.id}" aria-label="${action} ${escape(alias(account.id))}">${action}</button></div>`;
      }).join('');
    } else {
      content=demo.accounts.map(account => {
        const members=demo.characters.filter(char => char.account===account.id && `${escape(char.name)} ${escape(char.className)} ${escape(char.realm)} ${alias(account.id)} ${escape(account.code)}`.toLowerCase().includes(query));
        if (!members.length) return '';
        const parentHidden=state.hiddenAccounts.includes(account.id);
        return `<div class="management-group"><strong>${escape(account.code)}</strong><span>${escape(alias(account.id))}</span>${parentHidden ? '<button data-reveal-account="'+account.id+'">恢复子战网</button>' : ''}</div>`+members.map(char => {
          const ownHidden=state.hiddenCharacters.includes(char.id);
          const label=parentHidden ? '随账号隐藏' : ownHidden ? '已隐藏' : '显示中';
          return `<div class="management-row ${char.color}"><div class="management-identity"><span class="avatar" aria-hidden="true">${escape(char.mark)}</span><div><strong>${escape(char.name)}</strong><span>${escape(char.className)} · ${escape(char.realm)}${parentHidden && ownHidden ? ' · 单独隐藏' : ''}</span></div></div><label class="visibility-switch ${parentHidden ? 'inherited' : ''}"><span>${label}</span><input type="checkbox" role="switch" data-visibility-type="characters" data-visibility-id="${char.id}" aria-label="显示角色 ${escape(account.code)} ${escape(char.name)}" ${ownHidden ? '' : 'checked'} ${parentHidden ? 'disabled' : ''}><i aria-hidden="true"></i></label></div>`;
        }).join('');
      }).join('');
    }
    $('#visibility-list').innerHTML=content || '<p class="management-empty">没有匹配项，试试其他角色或账号名称。</p>';
  }
  function openManagement(tab='characters') {
    if ($('#settings-dialog').open) $('#settings-dialog').close();
    management.tab=tab;
    management.search='';$('#management-search').value='';
    $('#visibility-dialog .dialog-footer>span').textContent='开关即时生效，仅影响本地看板；不删除游戏数据。';
    renderManagement();openDialog('visibility-dialog');
  }
  function setHidden(type,id,hidden) {
    const collection=type==='accounts' ? demo.accounts : demo.characters;
    const item=collection.find(entry=>entry.id===id);
    if (!item) throw new Error('Cannot change visibility of an unknown identity');
    const key=type==='accounts' ? 'hiddenAccounts' : 'hiddenCharacters';
    const next=new Set(state[key]);
    if (hidden) next.add(id); else next.delete(id);
    state[key]=[...next];
    if(type==='accounts'&&hidden){
      for(const char of demo.characters)if(char.account===id)delete state.offers[char.id];
    }
    const saved=persist();
    if ($('#detail-dialog').open && type==='characters' && hidden) $('#detail-dialog').close();
    render();
    const message=type==='accounts'
      ? hidden?'子战网已隐藏，提醒已关闭。可在「子战网 → 管理」恢复。'
        : demo.characters.some(char=>char.account===id&&visibility.isTracked(char,state))?'已恢复子战网和原有追踪设置。':'已恢复提醒。请在「角色」中开启追踪，子战网就会显示在左栏。'
      : hidden?'角色已隐藏，记录保留。':'角色已恢复。';
    if ($('#visibility-dialog').open) {
      renderManagement();
      $('#visibility-dialog .dialog-footer>span').textContent=saved ? message : '浏览器未允许保存，显示设置仅在本次页面打开期间有效。';
    } else if (saved) notify(message);
  }
  function openCustomGoal(id) {
    customUI.open(id);
  }
  function openDetail(id) {
    const char = currentCharacters().find(item => item.id === id);
    if (!char) return;
    const goals = goalsFor(char);
    const raid = char.modules&&char.modules[0].status!=='ok'?`<p>${escape(char.modules[0].message||'团本数据暂不可用')}，不展示旧的击杀结果。</p>`:char.modules?char.lockouts?.length?char.lockouts.map(lock=>`<p>${escape(lock.name)} · ${escape(lock.difficulty)} · ${lock.killed}/${lock.total}</p><div class="run-list">${lock.bosses.map(boss=>`<span class="run-chip" title="${escape(boss.name)}">${boss.killed?'✓':'—'} ${escape(boss.name)}</span>`).join('')}</div>`).join(''):'<p>未取得已保存的团本锁定明细；低保进度单独按游戏档位显示。</p>':char.raid ? ['普通','英雄','史诗'].map((difficulty,index) => `<div class="difficulty-line"><span>${difficulty}</span><div class="bosses" role="img" aria-label="${difficulty}已击杀 ${char.raid[index]} 名，共 8 名">${Array.from({length:8},(_,boss) => `<i class="boss ${boss < char.raid[index] ? 'killed' : ''}"></i>`).join('')}</div><b>${char.raid[index]} / 8</b></div>`).join('') : '<p>尚未取得本周数据，请登录该角色并等待游戏保存。</p>';
    function runDetails(runs,prefix) {
      const sourceModule=char.modules?.[prefix?1:2];
      if(sourceModule&&sourceModule.status!=='ok')return `<p>${escape(sourceModule.message||'此模块数据暂不可用')}，不作为零进度处理。</p>`;
      const index=prefix?1:2;const metric=metricFor(char,index);
      return `<p>${metric.slots.map(slot=>`第${slot.index}档：${slot.unlocked?slot.level===null?'层数待采集':activityLevelText(slot.level,index):`未解锁（差${slot.remaining}次）`}`).join(' / ')}</p>`+(runs?.length?`<div class="run-list">${metric.sorted.map((level,rank)=>`<span class="run-chip" title="排序第${rank+1}次">${activityLevelText(level,index)}</span>`).join('')}</div>`:runs===null?'<p>逐次明细未取得，不当作零次；已知档位按游戏返回显示。</p>':'<p>本周尚无完成记录。</p>');
    }
    $('#detail-content').innerHTML = `<div class="dialog-heading"><div class="detail-person ${char.color}"><span class="avatar">${escape(char.mark)}</span><div><h2 id="detail-title">${escape(char.name)}</h2><p>${escape(alias(char.account))} / ${escape(demo.accounts.find(account=>account.id===char.account)?.code||'子战网')} · ${escape(char.realm)}</p></div></div><button class="icon-button" data-close="detail-dialog" aria-label="关闭角色详情">${icons('close')}</button></div><div class="detail-body"><div class="detail-status">${stateLabel(char)}<span>${escape(char.updated)}</span></div>${chestBadge(char,true)}<section class="detail-section"><h3>${icons('swords')}团本首领进度</h3><small>${localMode?'游戏返回的团本锁定（可能含旧团本）':'演示团本 · 8 名首领'}</small>${raid}<p>低保计入：${char.counts ? char.counts[0]===null?'待采集':`${char.counts[0]} 名首领` : '待同步'}。各难度击杀不简单相加。</p></section><section class="detail-section"><h3>${icons('key')}大秘境完成记录</h3>${runDetails(char.runs,'+')}<small>${localMode?'按层数降序；档位采用游戏返回值':'按层数从高到低排列 · 全部为演示记录'}</small></section><section class="detail-section"><h3>${icons('mountain')}世界活动低保记录</h3>${runDetails(char.delves,'')}</section><section class="detail-section"><h3>${icons('vault')}个人周目标</h3><p>只判断你在意的项目，不要求每个角色刷满。</p><form id="goal-form" class="goal-form" data-character="${char.id}">${demo.activities.map((activity,index) => `<label>${activity.name}<select name="goal-${index}" aria-label="${activity.name}个人目标">${[0,1,2,3].map(tier => `<option value="${tier}" ${goals[index] === tier ? 'selected' : ''} ${tier>0&&!activityFor(char,index).thresholds[tier-1]?'disabled':''}>${tier ? `第 ${tier} 档 · ${activityFor(char,index).thresholds[tier-1]??'待采集'}${activity.unit}` : '不设目标'}</option>`).join('')}</select></label>`).join('')}<button class="primary-button" type="submit">保存个人目标</button></form><p>${localMode?'个人目标保存在本机；档位阈值由游戏提供。':'目标只保存在当前浏览器；阈值仅用于界面演示。'}</p></section></div>`;
    const vault=vaultFor(char);
    $('#goal-form').insertAdjacentHTML('afterbegin',`<div class="vault-goal-setting"><label>低保总格数<select name="goal-total" aria-label="低保总格数目标">${Array.from({length:10},(_,target)=>`<option value="${target}" ${vault.target===target?'selected':''}>${target?`合计 ${target} 格`:'不设目标'}</option>`).join('')}</select></label><p>团本、大秘境、世界活动的已解锁格数相加，任意组合均可。</p><p class="vault-goal-progress">${vault.unknown===3?'已解锁格数待确认':`${vault.unknown?'至少':''}已解锁 ${vault.unlocked} 格`}${vault.target?` / 目标 ${vault.target} 格`:''}${vault.pending?' · 部分数据待确认':''}</p></div>`);
    $('#goal-form').previousElementSibling.textContent='默认合计解锁 3 格；下方三类单项目标默认不设，可按需另外设置。';
    openDialog('detail-dialog');
  }
  function openSettings() {
    if(localMode){$('#game-roots').value=demo.roots.join('\n');}
    $('#account-settings').innerHTML = demo.accounts.map(account => `<div class="account-setting"><label for="alias-${account.id}">${escape(account.code)}</label><input id="alias-${account.id}" data-alias="${account.id}" value="${escape(alias(account.id))}" maxlength="16" aria-label="${escape(account.code)}账号别名"><span>${demo.characters.filter(char => char.account === account.id).length} 个角色</span></div>`).join('');
    openDialog('settings-dialog');
  }
  document.addEventListener('click',event => {
    const account = event.target.closest('[data-account]');
    if (account) { state.account = account.dataset.account;render(); }
    const status = event.target.closest('[data-status]');
    if (status) { state.status = status.dataset.status;render(); }
    const detail = event.target.closest('[data-detail]');
    if (detail) openDetail(detail.dataset.detail);
    const close = event.target.closest('[data-close]');
    if (close) document.getElementById(close.dataset.close).close();
    if (event.target.closest('#back-current')) setWeek('current');
    if (event.target.closest('[data-open-management]')) openManagement();
    const accountAction=event.target.closest('[data-hide-account],[data-reveal-account]');
    if(accountAction){
      const id=accountAction.dataset.hideAccount||accountAction.dataset.revealAccount;
      setHidden('accounts',id,!!accountAction.dataset.hideAccount);
      if(!$('#visibility-dialog').open)$('#account-nav [aria-pressed="true"]').focus({preventScroll:true});
    }
    const managementTab=event.target.closest('[data-manage-tab]');
    if (managementTab) {management.tab=managementTab.dataset.manageTab;management.search='';$('#management-search').value='';renderManagement();}
    const customGoal=event.target.closest('[data-custom-goal]');
    if (customGoal) openCustomGoal(customGoal.dataset.customGoal);
  });
  $('#manage-accounts').addEventListener('click',()=>openManagement('accounts'));
  $('#sidebar-visibility-button').addEventListener('click',()=>openManagement());
  $('#empty-visibility-button').addEventListener('click',()=>openManagement());
  $('#management-search').addEventListener('input',event=>{management.search=event.target.value.trim();renderManagement();});
  $('#visibility-list').addEventListener('change',event=>{
    const input=event.target.closest('[data-visibility-id]');
    if (!input) return;
    const id=input.dataset.visibilityId;
    const scrollTop=$('#visibility-list').scrollTop;
    setHidden(input.dataset.visibilityType,id,!input.checked);
    $('#visibility-list').scrollTop=scrollTop;
    const replacement=[...document.querySelectorAll('[data-visibility-id]')].find(element=>element.dataset.visibilityId===id);
    if (replacement && !replacement.disabled) replacement.focus({preventScroll:true});
  });
  $('#search').addEventListener('input',event => {state.search=event.target.value.trim();render();});
  $('#compact-toggle').addEventListener('change',event => {state.compact=event.target.checked;persist();render();});
  $('#clear-filters').addEventListener('click',() => {state.account='all';state.status='all';state.search='';$('#search').value='';render();});
  async function setWeek(week) {
    if(localMode){const previous=state.week;const request=weekRequests.begin();state.week=week;$('.roster').setAttribute('aria-busy','true');$('#live-error').textContent='正在读取所选周次…';try{const snapshot=await window.WeeklyLive.request('/api/state'+(week==='current'?'':'?week='+encodeURIComponent(week)));if(weekRequests.current(request))applySnapshot(snapshot);}catch(error){if(weekRequests.current(request)){state.week=previous;$('#week-select').value=previous;$('#live-error').textContent='历史数据读取失败：'+error.message;}}finally{if(weekRequests.current(request))$('.roster').setAttribute('aria-busy','false');}return;}
    state.week=week;$('#week-select').value=week;render();
  }
  $('#week-select').addEventListener('change',event => setWeek(event.target.value));
  $('#overview-nav').addEventListener('click',() => setWeek('current'));
  $('#history-nav').addEventListener('click',() => {if(localMode){const previous=demo.weeks.find(week=>week!==demo.currentWeekStart);if(!previous){notify('尚无历史周记录。');return;}void setWeek(String(previous));}else void setWeek('previous');});
  $('#accounts-nav').addEventListener('click',openSettings);
  $('#settings-button').addEventListener('click',openSettings);
  $('#help-button').addEventListener('click',() => openDialog('help-dialog'));
  $('#reload-button').addEventListener('click',async event => {
    if(!localMode){render();notify('演示数据已重载；当前未连接游戏，不会扫描真实账号。');return;}
    const button=event.currentTarget;button.disabled=true;
    try{applySnapshot(await window.WeeklyLive.request('/api/scan',{}));notify('本地同步已执行。');}
    catch(error){$('#live-error').textContent='同步失败：'+error.message;}
    finally{button.disabled=false;}
  });
  $('#save-accounts').addEventListener('click',() => {
    const inputs = [...document.querySelectorAll('[data-alias]')];
    const empty = inputs.find(input => !input.value.trim());
    if (empty) {empty.setCustomValidity('请输入账号别名');empty.reportValidity();empty.addEventListener('input',() => empty.setCustomValidity(''),{once:true});return;}
    inputs.forEach(input => state.aliases[input.dataset.alias]=input.value.trim());
    const saved = persist();render();$('#settings-dialog').close();if (saved) notify('账号别名已保存在本机浏览器。');
  });
  $('#detail-dialog').addEventListener('submit',event => {
    if (event.target.id !== 'goal-form') return;
    event.preventDefault();
    const form = event.target;
    state.goals[form.dataset.character]=[0,1,2].map(index => Number(form.elements[`goal-${index}`].value));
    state.vaultGoals[form.dataset.character]=Number(form.elements['goal-total'].value);
    const saved = persist();render();openDetail(form.dataset.character);if (saved) notify('个人目标已保存，总览已重新计算。');
  });
  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click',event => {
    if (event.target !== dialog) return;
    const rect=dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  }));
  document.addEventListener('keydown',event => {
    if (event.key === '/' && !document.querySelector('dialog[open]') && !['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName)) {event.preventDefault();$('#search').focus();}
  });
  function renderOffers(){
    const offers=demo.characters.filter(char=>!state.hiddenAccounts.includes(char.account)&&state.offers[char.id]&&state.hiddenCharacters.includes(char.id));
    $('#tracking-offer-banner').hidden=!offers.length;
    $('#tracking-offer-summary').textContent=`${offers.length} 个未追踪角色有新数据，是否开启追踪？`;
    $('#tracking-offers-list').innerHTML=offers.map(char=>`<div class="management-row"><div class="management-identity"><div><strong>${escape(char.name)}</strong><span>${escape(alias(char.account))} · ${escape(char.realm)}</span></div></div><div class="offer-actions"><button class="primary-button" data-enable-import="${char.id}">开启追踪</button><button class="text-button" data-dismiss-import="${char.id}">暂不开启</button></div></div>`).join('')||'<p class="management-empty">没有待确认的角色。</p>';
  }
  function updateLiveMeta(){
    const metrics=demo.metrics;
    $('#live-metrics').textContent=[
      `文件 ${metrics.total}`,`成功 ${metrics.success}`,`异常 ${metrics.failed}`,
      metrics.duplicates&&`已过滤 ${metrics.duplicates} 条重复记录`,
      metrics.ambiguous&&`${metrics.ambiguous} 组角色归属不明，已保留`,
      `${metrics.durationMs}ms`
    ].filter(Boolean).join(' · ');
    $('#live-error').textContent=metrics.errors.map(error=>error.message).slice(0,3).join('；');
    const date=timestamp=>new Date(timestamp*1000+8*3600000).toISOString().slice(5,10);
    const options='<option value="current">本周'+(demo.currentWeekStart?' · '+date(demo.currentWeekStart):' · 待采集')+'</option>'+demo.weeks.filter(week=>week!==demo.currentWeekStart).map(week=>`<option value="${week}">${date(week)} 起的一周</option>`).join('');
    if($('#week-select').innerHTML!==options){$('#week-select').innerHTML=options;$('#week-select').value=state.week;}
    if(!$('#main').hidden)$('#breadcrumb-current').textContent=state.week==='current'?'周常总览':'历史周进度';
    $('#history-nav').classList.toggle('active',state.week!=='current');
    if(!demo.characters.length){$('#empty-title').textContent='尚未采集到角色';$('#empty-description').textContent='在账号与数据中安装采集插件，登录角色并正常退出或 /reload。新导入角色默认关闭。';$('#empty-visibility-button').hidden=false;$('#empty-visibility-button').textContent='设置采集';}
    else $('#empty-visibility-button').textContent='管理显示范围';
    renderOffers();
  }
  let dataFingerprint='';
  function applySnapshot(snapshot){
    if(localMode&&!window.WeeklyData.acceptsSnapshot(snapshot,state.week))return;
    Object.assign(demo,snapshot);
    if(state.week==='current'){
      const next=window.WeeklyTracking.reconcile(state,demo.characters);const changed=JSON.stringify([next.hiddenCharacters,next.signatures,next.offers])!==JSON.stringify([state.hiddenCharacters,state.signatures,state.offers]);Object.assign(state,next);if(changed)persist();
    }
    const fingerprint=JSON.stringify([demo.characters.map(char=>[char.id,char.revision,char.stale,char.sourceState,char.gear?.status,char.vaultChest,char.updatedAt]),demo.accounts,demo.roots,state.week]);
    if(fingerprint!==dataFingerprint){dataFingerprint=fingerprint;render();if($('#visibility-dialog').open)renderManagement();}
    updateLiveMeta();
  }
  if(localMode){
    $('#live-source').hidden=false;$('#live-settings').hidden=false;
    $('.demo-badge').textContent='本地数据 · 自动同步';$('.version').textContent='本地版 v0.2.7';$('.week-picker>span').textContent='按游戏周边界';
    $('.preview-notice p').textContent='只读取本机采集插件保存的数据，不需要战网账号或密码。首次采集的角色默认关闭，由你选择是否追踪。';
    $('.setup-preview .muted').textContent='首次安装插件后，请完整重启游戏以加载采集插件。';
    $('.setup-preview h3').textContent='采集与同步';
    $('.page-footer>span:last-child').textContent='数据只保存在本机；游戏写盘后自动更新。';
    $('.bottom-notes h3').textContent='多个子战网，一个视图';
    $('#reload-button').lastChild.textContent='立即同步';
    $('#storage-note').textContent='账号别名、目标和显示偏好保存在本机 data/ 文件夹。';
    $('#help-title').textContent='如何使用周常手册？';
    $('#help-dialog .help-content').innerHTML='<p>登录角色并正常退出或 /reload，游戏保存后看板自动更新。新导入角色默认关闭，在新数据提示中选择开启。</p><ul><li>左侧管理显示范围，分别控制角色和子战网。</li><li>点角色名查看装备和属性，点行尾箭头设置低保目标。装备检索和心愿单可离线使用。</li><li>添加周目标后，在表格直接勾选或填写；点击表头修改参与角色和删除任务。</li><li>角色和本周状态固定两端，中间进度可以左右移动。</li><li>目录、备份和插件安装入口在账号与数据中。</li></ul><p>接口未知不当作零；世界活动显示游戏返回的低保计入次数和档次。后续游戏改版可能需要更新插件。</p>';
    $('#empty-visibility-button').addEventListener('click',()=>{if(!demo.characters.length){$('#visibility-dialog').close();openSettings();}});
    $('#view-tracking-offers').addEventListener('click',()=>{renderOffers();openDialog('tracking-offers-dialog');});
    document.addEventListener('click',event=>{
      const enable=event.target.closest('[data-enable-import]');const dismiss=event.target.closest('[data-dismiss-import]');
      if(!enable&&!dismiss)return;const id=enable?enable.dataset.enableImport:dismiss.dataset.dismissImport;
      const char=demo.characters.find(item=>item.id===id);
      if(!char||state.hiddenAccounts.includes(char.account))return;
      delete state.offers[id];
      if(enable)state.hiddenCharacters=state.hiddenCharacters.filter(item=>item!==id);
      persist();render();updateLiveMeta();
    });
    async function liveAction(button,action){button.disabled=true;$('#live-settings-feedback').textContent='正在处理…';try{const message=await action();$('#live-settings-feedback').textContent=message;}catch(error){$('#live-settings-feedback').textContent=error.message;}finally{button.disabled=false;}}
    $('#save-game-roots').addEventListener('click',event=>void liveAction(event.currentTarget,async()=>{applySnapshot(await window.WeeklyLive.request('/api/config',{roots:$('#game-roots').value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)}));return '目录已保存，扫描已执行。';}));
    $('#install-game-addon').addEventListener('click',event=>void liveAction(event.currentTarget,async()=>{if(!demo.roots.length)throw new Error('请先保存游戏目录');for(const root of demo.roots)await window.WeeklyLive.request('/api/install-addon',{root});return '采集插件已安装。请完整重启游戏，登录角色并正常退出或 /reload。';}));
    $('#rescan-game').addEventListener('click',event=>void liveAction(event.currentTarget,async()=>{applySnapshot(await window.WeeklyLive.request('/api/scan',{}));return '同步已执行；新角色保持关闭，数据变化时提示开启。';}));
    $('#stop-local-service').addEventListener('click',async event=>{
      event.currentTarget.disabled=true;
      try{await window.WeeklyLive.preferenceQueue;await window.WeeklyLive.request('/api/stop',{});clearInterval(window.WeeklyLive.timer);$('#settings-dialog').close();$('#live-error').textContent='本地服务已停止。需要继续使用时，请双击启动.cmd。';document.querySelectorAll('button,input,select,textarea').forEach(element=>{element.disabled=true;});}
      catch(error){$('#live-settings-feedback').textContent='停止失败：'+error.message;event.target.disabled=false;}
    });
    let restoreCandidate=null;
    $('#restore-file').addEventListener('change',async event=>{
      const file=event.target.files[0];if(!file)return;
      try{
        if(file.size>32*1024*1024)throw new Error('备份超过32MB限制');
        const backup=JSON.parse(await file.text());if(backup.schemaVersion!==1||!backup.cache||!backup.preferences)throw new Error('备份格式或版本无效');
        restoreCandidate=backup;$('#restore-summary').textContent=`备份含 ${Object.keys(backup.cache.records||{}).length} 个角色缓存、${(backup.preferences.customTasks||[]).length} 个手动目标。`;
        $('#restore-error').textContent='';$('#settings-dialog').close();openDialog('restore-dialog');
      }catch(error){$('#live-settings-feedback').textContent='备份读取失败：'+error.message;}finally{event.target.value='';}
    });
    $('#confirm-restore').addEventListener('click',async event=>{
      const button=event.currentTarget;button.disabled=true;
      try{if(!restoreCandidate)throw new Error('请先选择有效备份');await window.WeeklyLive.preferenceQueue;await window.WeeklyLive.request('/api/restore',restoreCandidate);window.location.reload();}
      catch(error){$('#restore-error').textContent='恢复失败：'+error.message;}finally{button.disabled=false;}
    });
    applySnapshot(demo);
    window.WeeklyUpdates.init(window.WeeklyLive,notify);
    window.WeeklyLive.start({applySnapshot,getWeek:()=>state.week,onError:error=>{$('#live-error').textContent='本地同步暂不可用：'+error.message+'。程序恢复后会自动重试。';}});
  }else render();
  GearUI.init({alias,characters:()=>visibility.trackedCharacters(demo.characters,state),weekly:openDetail,initial:gearWishes,saveWishes:next=>{gearWishes=next;return persist()}});
})();








