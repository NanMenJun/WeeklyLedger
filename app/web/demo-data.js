/* 全部数据为界面演示；阈值不代表国服当前赛季规则。 */
window.WeeklyDemo = {
  accounts: [
    { id: 'wow1', name: '主力远征队', code: 'WOW1', note: '主号与常玩角色' },
    { id: 'wow2', name: '第二小队', code: 'WOW2', note: '轮换与培养角色' },
    { id: 'wow3', name: '休闲小队', code: 'WOW3', note: '随心上线' }
  ],
  activities: [
    { id: 'raid', name: '团本', icon: 'swords', unit: '名首领', thresholds: [2, 4, 6] },
    { id: 'mythic', name: '大秘境', icon: 'key', unit: '次', thresholds: [1, 4, 8] },
    { id: 'delve', name: '世界活动', icon: 'mountain', unit: '次', thresholds: [2, 4, 8] }
  ],
  // 后续自定义活动通过独立配置扩展，当前不渲染自定义列。
  extensions: [],
  characters: [
    { id: 'wow1-dh', account: 'wow1', name: '暮刃', className: '恶魔猎手', color: 'demon', mark: '刃', realm: '万色星辰', counts: [6, 7, 8], levels: [null, 10, 8], goals: [0, 0, 0], updated: '今天 17:24', raid: [8, 6, 0], runs: [10, 10, 10, 10, 10, 10, 9], delves: [8, 8, 8, 8, 8, 8, 8, 8] },
    { id: 'wow1-mage', account: 'wow1', name: '霜序', className: '法师', color: 'mage', mark: '霜', realm: '万色星辰', counts: [6, 8, 4], levels: [null, 10, 8], goals: [0, 0, 0], updated: '今天 16:48', raid: [8, 6, 0], runs: [10, 10, 10, 10, 10, 10, 10, 10], delves: [8, 8, 8, 8] },
    { id: 'wow1-druid', account: 'wow1', name: '林间晚风', className: '德鲁伊', color: 'druid', mark: '林', realm: '白银之手', counts: [2, 4, 6], levels: [null, 8, 8], goals: [0, 0, 0], updated: '今天 15:32', raid: [4, 2, 0], runs: [8, 8, 7, 7], delves: [8, 8, 8, 8, 8, 8] },
    { id: 'wow1-paladin', account: 'wow1', name: '烬羽', className: '圣骑士', color: 'paladin', mark: '烬', realm: '白银之手', counts: [4, 4, 8], levels: [null, 8, 8], goals: [0, 0, 0], updated: '今天 14:06', raid: [6, 4, 0], runs: [8, 8, 8, 8], delves: [8, 8, 8, 8, 8, 8, 8, 8] },
    { id: 'wow2-warrior', account: 'wow2', name: '北境来信', className: '战士', color: 'warrior', mark: '北', realm: '死亡之翼', counts: [2, 2, 4], levels: [null, 7, 8], goals: [0, 0, 0], updated: '今天 12:41', raid: [4, 2, 0], runs: [7, 6], delves: [8, 8, 8, 8] },
    { id: 'wow2-priest', account: 'wow2', name: '月落乌啼', className: '牧师', color: 'priest', mark: '月', realm: '死亡之翼', counts: [0, 0, 8], levels: [null, null, 8], goals: [0, 0, 0], updated: '昨天 22:16', raid: [0, 0, 0], runs: [], delves: [8, 8, 8, 8, 8, 8, 8, 8] },
    { id: 'wow2-shaman', account: 'wow2', name: '暮刃', className: '萨满祭司', color: 'shaman', mark: '暮', realm: '万色星辰', counts: [0, 1, 2], levels: [null, 6, 8], goals: [0, 0, 0], updated: '昨天 21:09', raid: [0, 0, 0], runs: [6], delves: [8, 8] },
    { id: 'wow2-warlock', account: 'wow2', name: '星河入梦', className: '术士', color: 'warlock', mark: '星', realm: '死亡之翼', counts: null, goals: [0, 0, 0], updated: '上周五 23:12', raid: null, runs: null, delves: null },
    { id: 'wow3-hunter', account: 'wow3', name: '风过无痕', className: '猎人', color: 'hunter', mark: '风', realm: '凤凰之神', counts: [0, 1, 4], levels: [null, 5, 8], goals: [0, 0, 0], updated: '昨天 20:35', raid: [0, 0, 0], runs: [5], delves: [8, 8, 8, 8] },
    { id: 'wow3-monk', account: 'wow3', name: '山月不归', className: '武僧', color: 'monk', mark: '山', realm: '凤凰之神', counts: null, goals: [0, 0, 0], updated: '尚未采集', raid: null, runs: null, delves: null }
  ]
};




window.WeeklyDemo.characters[0].keystone={status:'ok',name:'演示副本',mapId:501,level:10};
window.WeeklyDemo.characters[1].keystone={status:'none'};
