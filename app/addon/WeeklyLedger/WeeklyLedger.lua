-- No network access, combat automation, or third-party addon dependencies.
local frame = CreateFrame("Frame")
local lastError
local loggingOut = false
local function finite(value)
    if type(value) ~= "number" then return false end
    if issecretvalue and issecretvalue(value) then return false end
    return value == value and value >= 0 and value < 10000000
end
local function call(namespace, name, ...)
    if type(namespace) ~= "table" or type(namespace[name]) ~= "function" then
        error("接口不可用: " .. name)
    end
    return namespace[name](...)
end
local function collectModule(fn)
    local ok, result = pcall(fn)
    if ok then return result end
    local message = tostring(result)
    return { status = string.find(message, "接口不可用", 1, true) and "unsupported" or "error", message = string.sub(message, 1, 180) }
end
local function slotsFor(activities, kind)
    if kind == nil then error("接口不可用: 低保活动类型") end
    local slots = {}
    for _, activity in ipairs(activities) do
        if activity.type == kind then
            if not finite(activity.index) or not finite(activity.threshold) or not finite(activity.progress) or not finite(activity.level) then error("档位数据尚未可读") end
            slots[#slots + 1] = { index = activity.index, threshold = activity.threshold, progress = activity.progress, level = activity.level }
        end
    end
    table.sort(slots, function(a, b) return a.index < b.index end)
    if #slots ~= 3 then return {status = "loading", message = "等待游戏返回完整低保档位"} end
    return { status = "ok", slots = slots }
end
local equipmentSlots = {1,2,3,5,6,7,8,9,10,11,12,13,14,15,16,17}
local attributes = {
    STRENGTH="力量", AGILITY="敏捷", INTELLECT="智力", STAMINA="耐力",
    CRIT_RATING="暴击", MASTERY_RATING="精通", HASTE_RATING="急速", VERSATILITY="全能",
    CR_LIFESTEAL="吸血", CR_AVOIDANCE="闪避", CR_SPEED="加速", ARMOR="护甲"
}
local function plain(v)
    if (issecretvalue and issecretvalue(v)) or type(v) ~= "string" then return "" end
    return (v:gsub("|c%x%x%x%x%x%x%x%x",""):gsub("|r",""):gsub("|T.-|t",""):gsub("|A.-|a",""))
end
-- nil = unavailable, false = no upgrade path, table = the game's actual ranks.
local function upgradePath(track, rank, maximum)
    track=plain(track):match("^%s*(.-)%s*$")
    if track=="" or not finite(rank) or not finite(maximum) then return nil end
    if rank<1 or maximum<1 or rank%1~=0 or maximum%1~=0 then return nil end
    return {track=track,rank=rank,max=maximum}
end
local function readUpgrade(link)
    if not C_Item.GetItemUpgradeInfo then return nil end
    local info=C_Item.GetItemUpgradeInfo(link)
    if issecretvalue and issecretvalue(info) then return nil end
    if not info then return false end
    if finite(info.currentLevel) and finite(info.maxLevel) and info.currentLevel==0 and info.maxLevel==0 then return false end
    return upgradePath(info.trackString,info.currentLevel,info.maxLevel)
end
local function tooltipUpgrade(text)
    local value=text:match("^升级等级：(.*)") or text:match("^升级等级:(.*)") or text:match("^Upgrade Level:(.*)")
    if not value then return nil end
    local track, rank, maximum=value:match("^%s*(.-)%s*(%d+)%s*/%s*(%d+)%s*$")
    return upgradePath(track,tonumber(rank),tonumber(maximum))
end
local function readItem(slot, id, link)
    local name, _, _, _, _, _, kind = call(C_Item, "GetItemInfo", link)
    local level = call(C_Item, "GetDetailedItemLevelInfo", link)
    if plain(name)=="" or not finite(level) or level==0 then return nil end
    local item = {id=id, name=plain(name), lv=level, type=plain(kind), stats={}}
    local readable, upgrade=pcall(readUpgrade,link)
    if readable then item.upgrade=upgrade end
    if C_Item.GetItemStats then
        local ok, stats = pcall(C_Item.GetItemStats,link)
        if ok and type(stats)=="table" then
            for key, value in pairs(stats) do
                local label = attributes[key:gsub("^ITEM_MOD_",""):gsub("_SHORT$","")]
                if label and finite(value) and value>0 then item.stats[label]=value end
            end
        end
    end
    if C_TooltipInfo and C_TooltipInfo.GetInventoryItem then
        local ok, tip = pcall(C_TooltipInfo.GetInventoryItem, "player", slot)
        if ok and tip and tip.lines then
            local lines={}
            for index,line in ipairs(tip.lines) do
                local text=plain(line.leftText)
                local fallback=tooltipUpgrade(text)
                if fallback then
                    if not item.upgrade then item.upgrade=fallback end
                elseif index>1 and text~="" and (#lines<10) and (not next(item.stats) or text:find("^装备") or text:find("^使用") or text:find("^附魔") or text:find("^Equip:") or text:find("^Use:")) then
                    lines[#lines+1]=text
                end
            end
            item.effect=table.concat(lines,"\n")
        end
    end
    return item
end
local gearDirty=true
local function equipment(previous)
    if not gearDirty and previous then return previous end
    local result=collectModule(function()
        if InCombatLockdown and InCombatLockdown() then return {status="loading",message="脱战后重新读取装备"} end
        local _, equipped=call(_G,"GetAverageItemLevel")
        if not finite(equipped) then return {status="loading",message="等待已穿装等"} end
        local gear={status="ok",average=equipped,items={}}
        for _,slot in ipairs(equipmentSlots) do
            local id=call(_G,"GetInventoryItemID","player",slot)
            if issecretvalue and issecretvalue(id) then error("装备暂时不可读") end
            if id and id>0 then
                local link=call(_G,"GetInventoryItemLink","player",slot)
                local item=plain(link)~="" and readItem(slot,id,link) or nil
                if not item then
                    local old=previous and previous.items and previous.items[slot]
                    if old and old.id==id then item=old end
                    gear.status="loading"
                    gear.message="部分装备缓存未就绪，请稍后 /reload"
                end
                gear.items[slot]=item
            end
        end
        if not next(gear.items) and equipped>0 then return {status="loading",message="等待装备缓存"} end
        return gear
    end)
    gearDirty=result.status~="ok"
    if not result.items and previous and previous.items then
        return {status=result.status,message=result.message,average=previous.average,items=previous.items}
    end
    return result
end
-- Reward collection belongs to the current reset period, not to this week's earned slots.
local seenRewardReset, openedReset
local function rewardFlag(name)
    local ok, value=pcall(call,C_WeeklyRewards,name)
    if not ok or (issecretvalue and issecretvalue(value)) or type(value)~="boolean" then return nil end
    return value
end
local function chestState(previous, nextReset, rewardEvent)
    local last=previous and type(previous.nextReset)=="number" and math.abs(previous.nextReset-nextReset)<60 and previous.vaultChest
    if last=="opened" then openedReset=nextReset end
    local available=rewardFlag("HasAvailableRewards")
    if available==nil then return "unknown" end
    if available then
        seenRewardReset=nextReset
        if (openedReset and math.abs(openedReset-nextReset)<60) or (rewardFlag("HasInteraction") and rewardFlag("CanClaimRewards")) then
            openedReset=nextReset
            return "opened"
        end
        return "ready"
    end
    if last=="claimed" then return "claimed" end
    -- A login with no available reward alone cannot establish that it was claimed.
    if seenRewardReset and math.abs(seenRewardReset-nextReset)<60 then
        if rewardEvent then
            seenRewardReset,openedReset=nil,nil
            return "claimed"
        end
        if last=="ready" or last=="opened" then return last end
    end
    return "none"
end
local function collect(rewardEvent)
    local guid = UnitGUID("player")
    if not guid then return end
    local now = GetServerTime()
    local reset = call(C_DateAndTime, "GetSecondsUntilWeeklyReset")
    if not finite(reset) or reset <= 0 then error("周重置时间尚不可用") end
    local name, realm = UnitName("player")
    local className, classToken = UnitClass("player")
    local version, build, _, interface = GetBuildInfo()
    local activities = call(C_WeeklyRewards, "GetActivities")
    local types = Enum and Enum.WeeklyRewardChestThresholdType
    if type(activities) ~= "table" or not types then error("低保接口尚不可用") end
    local raid = collectModule(function()
        local module = slotsFor(activities, types.Raid)
        module.lockouts = {}
        if module.status ~= "ok" then return module end
        if type(GetNumSavedInstances) ~= "function" or type(GetSavedInstanceInfo) ~= "function" then module.message = "团本锁定明细接口不可用"; return module end
        for index = 1, GetNumSavedInstances() do
            local instanceName, _, resetSeconds, _, locked, _, _, isRaid, _, difficultyName, total, killed = GetSavedInstanceInfo(index)
            if isRaid and locked and finite(resetSeconds) and resetSeconds > 0 then
                local bosses = {}
                if type(GetSavedInstanceEncounterInfo) == "function" then
                    for boss = 1, (total or 0) do
                        local bossName, _, isKilled = GetSavedInstanceEncounterInfo(index, boss)
                        bosses[#bosses + 1] = {name = bossName or "未知首领", killed = isKilled == true}
                    end
                end
                module.lockouts[#module.lockouts + 1] = {name = instanceName, difficulty = difficultyName or "未知难度", total = total or 0, killed = killed or 0, bosses = bosses}
            end
        end
        return module
    end)
    local mythic = collectModule(function()
        local module = slotsFor(activities, types.Activities)
        if module.status ~= "ok" then return module end
        local history = call(C_MythicPlus, "GetRunHistory", false, false)
        module.runs = {}
        for _, run in ipairs(history) do
            if run.thisWeek ~= false and finite(run.level) and run.level > 0 then module.runs[#module.runs + 1] = run.level end
        end
        table.sort(module.runs, function(a, b) return a > b end)
        if C_WeeklyRewards.GetNumCompletedDungeonRuns then
            local _, _, count = C_WeeklyRewards.GetNumCompletedDungeonRuns()
            if finite(count) then module.count = count end
        end
        if module.count == nil then module.count = #module.runs end
        return module
    end)
    local world = collectModule(function()
        local module = slotsFor(activities, types.World)
        if module.status ~= "ok" then return module end
        module.count = 0
        for _, slot in ipairs(module.slots) do module.count = math.max(module.count, slot.progress) end
        module.message = "世界低保计入次数（含地下堡与其他世界活动）"
        module.runs = {}
        if C_WeeklyRewards.GetSortedProgressForActivity then
            local tiers = C_WeeklyRewards.GetSortedProgressForActivity(types.World, true)
            for _, tier in ipairs(tiers or {}) do
                if finite(tier.difficulty) and finite(tier.numPoints) then
                    for count = 1, math.min(tier.numPoints, 1000) do module.runs[#module.runs + 1] = math.max(1, tier.difficulty) end
                end
            end
            table.sort(module.runs, function(a, b) return a > b end)
        else
            module.runs = nil
        end
        if module.runs and #module.runs == 0 and module.count > 0 then module.runs = nil end
        return module
    end)
    local keystone = collectModule(function()
        local mapID = call(C_MythicPlus, "GetOwnedKeystoneChallengeMapID")
        local level = call(C_MythicPlus, "GetOwnedKeystoneLevel")
        if issecretvalue and (issecretvalue(mapID) or issecretvalue(level)) then error("钥匙数据尚不可读") end
        if (mapID == nil or mapID == 0) and (level == nil or level == 0) then return {status = "none"} end
        if not finite(mapID) or mapID <= 0 or not finite(level) or level <= 0 then return {status = "loading", message = "钥匙信息尚未完整"} end
        local name = call(C_ChallengeMode, "GetMapUIInfo", mapID)
        return {status = "ok", mapId = mapID, level = level, name = name or ("副本 #" .. mapID)}
    end)
    WeeklyLedgerDB = WeeklyLedgerDB or {schemaVersion = 1, characters = {}}
    if WeeklyLedgerDB.schemaVersion ~= 1 then error("保存数据版本不受支持，请先备份并更新插件") end
    local previous=WeeklyLedgerDB.characters[guid]
    local gear=equipment(previous and previous.gear)
    WeeklyLedgerDB.characters[guid] = {
        guid = guid, name = name, realm = realm and realm ~= "" and realm or GetRealmName(),
        className = className, classToken = classToken, updatedAt = now, nextReset = now + reset,
        version = version, build = build, interface = interface,
        vaultChest = chestState(previous,now+reset,rewardEvent),
        modules = {raid = raid, mythic = mythic, world = world}, keystone = keystone, gear=gear
    }
    lastError = nil
end
local function capture(rewardEvent)
    if loggingOut then return end
    local ok, message = pcall(collect,rewardEvent)
    if not ok then
        message = tostring(message)
        if lastError ~= message then print("|cffffcc66周常手册：|r采集未完成，稍后重试。" .. string.sub(message, 1, 140)) end
        lastError = message
    end
end
local rewardRefreshQueued=false
frame:SetScript("OnEvent", function(_, event, interaction)
    -- SavedVariables will write the last online snapshot. Teardown API values
    -- must never overwrite it, including queued bag/map events or timers.
    if event == "PLAYER_LOGOUT" then loggingOut = true; return end
    if event=="PLAYER_INTERACTION_MANAGER_FRAME_SHOW" then
        if not Enum or not Enum.PlayerInteractionType or interaction~=Enum.PlayerInteractionType.WeeklyRewards then return end
    end
    if event=="WEEKLY_REWARDS_UPDATE" or event=="WEEKLY_REWARDS_ITEM_CHANGED" or event=="PLAYER_INTERACTION_MANAGER_FRAME_SHOW" then
        capture(true)
        if not rewardRefreshQueued and C_Timer and C_Timer.After then
            rewardRefreshQueued=true
            C_Timer.After(1,function() rewardRefreshQueued=false; capture(true) end)
        end
        return
    end
    if event == "PLAYER_EQUIPMENT_CHANGED" or event=="PLAYER_AVG_ITEM_LEVEL_UPDATE" or event=="PLAYER_ENTERING_WORLD" then gearDirty=true end
    if event=="PLAYER_REGEN_ENABLED" and not gearDirty then return end
    if event == "PLAYER_LOGIN" then
        loggingOut = false
        seenRewardReset,openedReset=nil,nil
        gearDirty=true
        if type(RequestRaidInfo) == "function" then RequestRaidInfo() end
        capture()
        if C_Timer and C_Timer.After then
            C_Timer.After(3, function() gearDirty=true; capture() end)
            C_Timer.After(10, function() capture() end)
        end
    else capture() end
end)
for _, event in ipairs({"PLAYER_LOGIN", "PLAYER_LOGOUT", "WEEKLY_REWARDS_UPDATE", "WEEKLY_REWARDS_ITEM_CHANGED", "PLAYER_INTERACTION_MANAGER_FRAME_SHOW", "UPDATE_INSTANCE_INFO", "CHALLENGE_MODE_COMPLETED", "BAG_UPDATE_DELAYED", "CHALLENGE_MODE_MAPS_UPDATE", "PLAYER_EQUIPMENT_CHANGED","PLAYER_AVG_ITEM_LEVEL_UPDATE","PLAYER_ENTERING_WORLD","PLAYER_REGEN_ENABLED"}) do
    local ok = pcall(frame.RegisterEvent, frame, event)
    if not ok then print("周常手册：此客户端不支持事件 " .. event) end
end
SLASH_WEEKLYLEDGER1 = "/weeklyledger"
SlashCmdList.WEEKLYLEDGER = function()
    gearDirty=true
    capture()
    print("周常手册：已尝试刷新；正常退出角色或 /reload 后，本地看板会读取游戏保存的数据。")
end
