_G.WeeklyLedgerDB=nil
-- Simulate the game's shared slash command table and detect even self-assignment.
local otherCommand = function() end
local commands = {OTHER=otherCommand}
setmetatable(_G, {
 __index=function(_,key) if key=='SlashCmdList' then return commands end end,
 __newindex=function(t,key,value)
  assert(key~='SlashCmdList','addon must not assign the global SlashCmdList')
  rawset(t,key,value)
 end
})
local callback
function CreateFrame() return {RegisterEvent=function()end,SetScript=function(_,_,fn)callback=fn end} end
function UnitGUID()return 'Player-1-ABC'end
function UnitName()return '霜序','测试服'end
function GetRealmName()return '测试服'end
function UnitClass()return '法师','MAGE'end
function UnitLevel()return 90 end
function GetBuildInfo()return '12.1.7','71401','date',120107 end
function GetServerTime()return 1796983200 end
C_DateAndTime={GetSecondsUntilWeeklyReset=function()return 400000 end}
Enum={WeeklyRewardChestThresholdType={Raid=3,Activities=1,World=6}}
C_WeeklyRewards={GetActivities=function()
 local slots={};for _,kind in ipairs({3,1,6})do for i,threshold in ipairs(kind==3 and {2,4,6}or kind==1 and {1,4,8}or {2,4,8})do slots[#slots+1]={type=kind,index=i,threshold=threshold,progress=4,level=8,activityTierID=1}end end;return slots
end,GetNumCompletedDungeonRuns=function()return 0,0,2 end,GetSortedProgressForActivity=function()return{{difficulty=8,numPoints=3},{difficulty=1,numPoints=1}}end}
C_MythicPlus={GetRunHistory=function()return{{level=10,thisWeek=true},{level=9,thisWeek=true}}end}
C_MythicPlus.GetOwnedKeystoneChallengeMapID=function()return 501 end
C_MythicPlus.GetOwnedKeystoneLevel=function()return 10 end
C_ChallengeMode={GetMapUIInfo=function(id)assert(id==501);return '测试副本'end}
function RequestRaidInfo()end
function GetNumSavedInstances()return 0 end
local queuedTimer
C_Timer={After=function(_,fn)queuedTimer=fn end}
dofile('app/addon/WeeklyLedger/WeeklyLedger.lua')
assert(SLASH_WEEKLYLEDGER1=='/weeklyledger' and type(commands.WEEKLYLEDGER)=='function')
assert(commands.OTHER==otherCommand)
commands.WEEKLYLEDGER()
assert(WeeklyLedgerDB.characters['Player-1-ABC'],'command must refresh the current character')
callback(nil,'PLAYER_LOGIN')
assert(WeeklyLedgerDB.schemaVersion==1)
local char=WeeklyLedgerDB.characters['Player-1-ABC']
assert(char.name=='霜序' and char.modules.mythic.runs[2]==9)
assert(char.modules.world.runs[4]==1)
assert(char.modules.world.count==4)
assert(char.keystone.status=='ok' and char.keystone.name=='测试副本' and char.keystone.level==10)
assert(char.vaultChest=='unknown','missing vault API must not imply claimed')
local function chest(event)
 callback(nil,event or 'WEEKLY_REWARDS_UPDATE')
 return WeeklyLedgerDB.characters['Player-1-ABC'].vaultChest
end
local available,interacting,choose=false,false,false
C_WeeklyRewards.HasAvailableRewards=function()return available end
C_WeeklyRewards.HasInteraction=function()return interacting end
C_WeeklyRewards.CanClaimRewards=function()return choose end
assert(chest()=='none','no reward is not a confirmed claim')
available=true
assert(chest()=='ready')
choose=true
assert(chest()=='ready','preview outside the vault must not count as opened')
interacting=true
assert(chest('WEEKLY_REWARDS_ITEM_CHANGED')=='opened')
interacting=false
assert(chest('BAG_UPDATE_DELAYED')=='opened','closing the window without choosing keeps the reminder')
available=false
assert(chest('PLAYER_LOGIN')~='claimed')
available=true
assert(chest()=='opened','a temporary empty response at login cannot erase a prior opening')
available=false
assert(chest()=='claimed')
assert(chest('PLAYER_LOGIN')=='claimed')
local oldReset=C_DateAndTime.GetSecondsUntilWeeklyReset
C_DateAndTime.GetSecondsUntilWeeklyReset=function()return 600000 end
assert(chest()=='none','new reset must clear claimed marker')
available=true
assert(chest()=='ready')
available=false
assert(chest('PLAYER_LOGIN')~='claimed','early login false must not count as a claim')
available=nil
assert(chest()=='unknown')
C_WeeklyRewards.HasAvailableRewards=function()error('unavailable')end
assert(chest()=='unknown' and WeeklyLedgerDB.characters['Player-1-ABC'].modules.world.count==4)
C_DateAndTime.GetSecondsUntilWeeklyReset=oldReset
C_MythicPlus.GetOwnedKeystoneChallengeMapID=function()return nil end
C_MythicPlus.GetOwnedKeystoneLevel=function()return nil end
callback(nil,'PLAYER_LOGOUT')
assert(WeeklyLedgerDB.characters['Player-1-ABC'].keystone.status=='ok','logout empty API must preserve the last online key')
callback(nil,'BAG_UPDATE_DELAYED')
assert(WeeklyLedgerDB.characters['Player-1-ABC'].keystone.status=='ok','late logout events must not erase the key')
queuedTimer()
assert(WeeklyLedgerDB.characters['Player-1-ABC'].keystone.status=='ok','queued logout timer must not erase the key')
-- Reload the addon to represent the next UI session, then genuinely remove a key online.
dofile('app/addon/WeeklyLedger/WeeklyLedger.lua')
callback(nil,'PLAYER_LOGIN')
callback(nil,'BAG_UPDATE_DELAYED')
assert(WeeklyLedgerDB.characters['Player-1-ABC'].keystone.status=='none')
C_MythicPlus.GetOwnedKeystoneChallengeMapID=function()return 501 end
callback(nil,'BAG_UPDATE_DELAYED')
assert(WeeklyLedgerDB.characters['Player-1-ABC'].keystone.status=='loading')
C_MythicPlus=nil
callback(nil,'BAG_UPDATE_DELAYED')
assert(WeeklyLedgerDB.characters['Player-1-ABC'].modules.mythic.status=='unsupported')
assert(WeeklyLedgerDB.characters['Player-1-ABC'].keystone.status=='unsupported')
function GetAverageItemLevel() return 333,318.125 end
function GetInventoryItemID(_,slot) if slot==1 then return 12345 end end
function GetInventoryItemLink(_,slot) if slot==1 then return 'item:12345:99' end end
C_Item={GetItemInfo=function(link) return '测试护目镜',link,4,200,90,'护甲','布甲','', 'INVTYPE_HEAD',42 end,
 GetDetailedItemLevelInfo=function(link)assert(link=='item:12345:99');return 318 end,
 GetItemStats=function()return {ITEM_MOD_HASTE_RATING_SHORT=123} end}
C_TooltipInfo={GetInventoryItem=function()return {lines={{leftText='测试护目镜'},{leftText='装备：测试效果'}}}end}
callback(nil,'PLAYER_EQUIPMENT_CHANGED')
local gear=WeeklyLedgerDB.characters['Player-1-ABC'].gear
assert(gear and gear.average==318.125 and gear.items[1].lv==318)
assert(gear.items[1].stats['急速']==123 and gear.items[1].effect=='装备：测试效果')
local function sampleUpgrade()
 callback(nil,'PLAYER_EQUIPMENT_CHANGED')
 return WeeklyLedgerDB.characters['Player-1-ABC'].gear.items[1]
end
for _,case in ipairs({{'英雄',6,6},{'神话',2,6},{'神话',6,6},{'神话',8,6},{'神话',9,6},{'新路线',5,8}}) do
 C_Item.GetItemUpgradeInfo=function(link)
  assert(link=='item:12345:99')
  return {trackString=case[1],currentLevel=case[2],maxLevel=case[3]}
 end
 local u=sampleUpgrade().upgrade
 assert(u and u.track==case[1] and u.rank==case[2] and u.max==case[3],'missing or clamped upgrade')
end
C_Item.GetItemUpgradeInfo=function()error('info unavailable')end
C_TooltipInfo.GetInventoryItem=function()return {lines={{leftText='测试护目镜'},{leftText='升级等级：|cffffd200神话|r 9/6'},{leftText='装备：测试效果'}}}end
local fallback=sampleUpgrade()
assert(fallback.upgrade.track=='神话' and fallback.upgrade.rank==9 and fallback.effect=='装备：测试效果')
C_Item.GetItemUpgradeInfo=function() return nil end
C_TooltipInfo.GetInventoryItem=function()return {lines={{leftText='测试护目镜'},{leftText='套装效果 2/4'}}}end
assert(sampleUpgrade().upgrade==false,'no track on crafted or unrelated tooltip')
C_Item.GetItemUpgradeInfo=function()return {trackString='',currentLevel=0,maxLevel=0}end
assert(sampleUpgrade().upgrade==false,'zero levels are not a track')
C_Item.GetItemUpgradeInfo=function()return {trackString='英雄',currentLevel=6,maxLevel=6}end
issecretvalue=function(v)return v=='英雄'end
assert(sampleUpgrade().upgrade==nil,'private values stay unknown')
issecretvalue=nil
GetInventoryItemLink=function()return nil end
callback(nil,'PLAYER_EQUIPMENT_CHANGED')
assert(WeeklyLedgerDB.characters['Player-1-ABC'].gear.items[1].lv==318)
callback(nil,'PLAYER_LOGOUT')
queuedTimer()
assert(WeeklyLedgerDB.characters['Player-1-ABC'].gear.average==318.125)
print('addon contract: PASS')
