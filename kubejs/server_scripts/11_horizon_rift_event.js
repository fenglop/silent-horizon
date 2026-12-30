// =============================================================================
// Silent Horizon（寂静视界） - 「逆向锁敌 · 我找到你了」空间裂隙特殊事件引擎
// =============================================================================
// 【核心流程】
//   1. 触发：月球/地球轨道累计持有 >=2 份 horizon:anomaly_signal_data 时自动触发一次
//            （或 OP 2 执行 /horizon_rift trigger 手动测试）。
//   2. 15 秒震慑抉择窗口：全屏微暗 + 血红大字「我找到你了」+ 周围 2 处空间裂隙粒子征兆；
//      玩家在聊天栏二选一：
//        - [迎战裂隙] (/horizon_rift choose fight)：3 秒空间裂隙撕开演出 -> 刷出 6 只特色混合小队
//          （3 只 Spore 变异体 + 3 只手持 TaCZ 突击步枪的远程侵蚀体，绝不破坏建筑方块）。
//          全歼奖励大量阶段核心材料（6× 异常信号数据包 + 16× 戴斯锭 + 2× 精英电路 + 农夫乐事补给）；
//          若之前处于惩罚态，打赢即刻洗白恢复原价！若战死则自动清场防堵门并转入惩罚态。
//        - [安稳度日] (/horizon_rift choose quiet)：立刻闭合裂隙、零战斗，但同时激活双重工业惩罚：
//          ① 核心材料消耗 +1（t3_aerospace_core 由 4 份数据包切为 5 份静默高耗配方）；
//          ② 监听解算耗时 +10s（每新获 1 份数据包触发 10 秒静默降频缓冲锁）。
//          后续装备成型后可随时输入 /horizon_rift challenge 主动重开裂隙打赢洗白！
//   3. 自然刷怪隔离兜底：自动拦截非本事件召唤的所有 spore:* 实体，确保平时零污染、零拆砖。
//
// 【运行与调试指令】
//   普通玩家可用：
//     /horizon_rift status              查看当前裂隙状态与双重惩罚是否生效
//     /horizon_rift choose fight|quiet  在 15 秒窗口内选择迎战或安稳度日
//     /horizon_rift challenge           处于惩罚态时主动重开空间裂隙（打赢洗白）
//   OP 2 调试指令：
//     /horizon_rift trigger             立即触发「我找到你了」空间裂隙事件
//     /horizon_rift clear               强制清理场上裂隙怪并重置惩罚状态
//     /horizon_rift selftest            无头 dev-server 全链路自检（双重惩罚 + Spore/TaCZ 刷怪验证）
// =============================================================================

(() => {
  var Commands = Java.loadClass('net.minecraft.commands.Commands')
  var ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')

  var RIFT_TAG = 'horizon_rift_mob'
  var CHOICE_WINDOW_TICKS = 20 * 15   // 15 秒抉择窗口
  var TEAR_OPEN_TICKS = 20 * 3        // 3 秒空间裂隙撕开演出
  var SILENCE_DELAY_TICKS = 20 * 10   // 安稳度日附加 +10s 静默降频缓冲

  // 共享给 07_t3_listening_array_recipes.js 的实时双态配方开关
  if (typeof global.HORIZON_RIFT_PACIFIED === 'undefined') {
    global.HORIZON_RIFT_PACIFIED = false
  }

  var tickCounter = 0
  var activeRift = null // { state: 'choosing'|'opening'|'spawning'|'fighting', dim, ownerName, cx, cy, cz, spots, portals, stateStartTick, stateEndTick, spawnQueue, spawnIndex, spawnedCount, nextSpawnTick, totalMobs, lastSec }
  var silenceLocks = {} // playerName -> { endTick, lastSec }
  var lastDataCounts = {} // playerName -> int

  function getVfx() {
    return (typeof global !== 'undefined' && global.HorizonRiftVfx) ? global.HorizonRiftVfx : null
  }

  function collapseActivePortals(server, immediate) {
    if (!activeRift || !activeRift.portals || activeRift.portals.length === 0) return
    var vfx = getVfx()
    if (vfx) {
      for (var i = 0; i < activeRift.portals.length; i++) {
        var pid = activeRift.portals[i].id
        if (immediate) vfx.destroyPortal(server, pid)
        else vfx.beginCollapse(server, pid)
      }
    }
    activeRift.portals = []
  }

  function formatErr(err) {
    try {
      if (err && err.message && err.stack) return String(err.message) + '\n' + String(err.stack)
      if (err && err.stack) return String(err.stack)
      return String(err)
    } catch (e) {
      return 'Unknown error'
    }
  }

  function runSilent(server, cmd, warnOnZero) {
    try {
      var ret = server.runCommandSilent(cmd)
      if (warnOnZero && ret === 0) {
        console.warn('[horizon_rift] command returned 0: ' + cmd)
      }
      return ret
    } catch (err) {
      console.error('[horizon_rift] command failed: ' + cmd + ' -> ' + formatErr(err))
      return 0
    }
  }

  function getPlayerName(pl) {
    if (!pl) return null
    try {
      if (pl.username) return String(pl.username)
      if (pl.gameProfile && pl.gameProfile.name) return String(pl.gameProfile.name)
      if (pl.name && pl.name.string) return String(pl.name.string)
    } catch (e) {}
    return null
  }

  function resolveCallerPlayer(ctx) {
    try {
      if (ctx && ctx.source && ctx.source.player) return ctx.source.player
    } catch (e) {}
    return null
  }

  function safeCommand(ctx, label, fn) {
    try {
      return fn()
    } catch (err) {
      console.error('[horizon_rift:' + label + '] ' + formatErr(err))
      try {
        ctx.source.sendFailure(Text.of('§c[HORIZON-RIFT] 指令异常 (' + label + '): ' + String(err)))
      } catch (e2) {}
      return 0
    }
  }

  function getStore(server) {
    var root = server.persistentData
    if (!root.contains('horizonRift')) {
      root.put('horizonRift', {})
    }
    return root.getCompound('horizonRift')
  }

  function setPacified(server, enabled) {
    var st = getStore(server)
    st.putBoolean('pacified', Boolean(enabled))
    global.HORIZON_RIFT_PACIFIED = Boolean(enabled)
  }

  function syncPacifiedFromStore(server) {
    var st = getStore(server)
    global.HORIZON_RIFT_PACIFIED = Boolean(st.getBoolean('pacified'))
  }

  function countItem(player, itemId) {
    if (!player) return 0
    try {
      return Number(player.inventory.count(Item.of(itemId)))
    } catch (e) {
      return 0
    }
  }

  function sendClickableButton(server, targetName, text, color, cmd, hoverText) {
    var payload = JSON.stringify({
      text: text,
      color: color,
      bold: true,
      clickEvent: { action: 'run_command', value: cmd },
      hoverEvent: { action: 'show_text', contents: { text: hoverText, color: 'gray' } }
    })
    runSilent(server, 'tellraw ' + targetName + ' ' + payload, false)
  }

  // ===========================================================================
  // 自然刷怪隔离兜底：严禁野生 Spore 怪污染主世界（仅放行带 horizon_rift_mob 标签的实体）
  // ===========================================================================
  EntityEvents.spawned(event => {
    try {
      var ent = event.entity
      if (!ent) return
      var typeId = String(ent.type)
      if (typeId.indexOf('spore:') === 0) {
        var tags = ent.tags
        var allowed = false
        if (tags && typeof tags.contains === 'function' && tags.contains(RIFT_TAG)) {
          allowed = true
        }
        if (!allowed) {
          event.cancel()
        }
      }
    } catch (err) {}
  })

  // ===========================================================================
  // 空间裂隙粒子演出（progress 0.0 -> 1.0 表示从细缝向两侧“扒开”）
  // ===========================================================================
  function drawRiftParticles(server, dimId, spots, progress) {
    var spread = 0.1 + progress * 1.15
    var count = Math.floor(8 + progress * 22)
    for (var i = 0; i < spots.length; i++) {
      var sp = spots[i]
      runSilent(
        server,
        'execute in ' + dimId + ' run particle minecraft:reverse_portal ' +
        sp.x + ' ' + (sp.y + 1.8) + ' ' + sp.z + ' ' +
        spread.toFixed(2) + ' 1.6 ' + spread.toFixed(2) + ' 0.05 ' + count + ' force',
        false
      )
      runSilent(
        server,
        'execute in ' + dimId + ' run particle minecraft:crimson_spore ' +
        sp.x + ' ' + (sp.y + 1.5) + ' ' + sp.z + ' ' +
        (spread * 0.8).toFixed(2) + ' 1.4 ' + (spread * 0.8).toFixed(2) + ' 0.02 ' + Math.floor(count * 0.7) + ' force',
        false
      )
      if (progress > 0.65) {
        runSilent(
          server,
          'execute in ' + dimId + ' run particle minecraft:electric_spark ' +
          sp.x + ' ' + (sp.y + 1.8) + ' ' + sp.z + ' ' +
          spread.toFixed(2) + ' 1.2 ' + spread.toFixed(2) + ' 0.08 10 force',
          false
        )
      }
    }
  }

  function clearRiftMobs(server, dimId) {
    var d = dimId || (activeRift ? activeRift.dim : 'minecraft:overworld')
    runSilent(server, 'execute in ' + d + ' run kill @e[tag=' + RIFT_TAG + ']', false)
  }

  function findNearbySpawnSpots(cx, cy, cz) {
    return [
      { x: cx + 7, y: cy, z: cz + 3 },
      { x: cx - 7, y: cy, z: cz - 3 }
    ]
  }

  // 构造 6 只混合精英小队（3 只 Spore 变异体 + 3 只手持 TaCZ 突击步枪的远程单位，左右两道传送门交替突入）
  function buildRiftSquad(spots) {
    var s0 = spots[0]
    var s1 = spots[1] || spots[0]
    return [
      // 0: 左前门 - Spore 重甲骑士率先破门冲锋
      {
        type: 'spore:knight',
        spot: s0,
        portalIdx: 0,
        playGrowl: true,
        nbtBody: 'Tags:["' + RIFT_TAG + '"],PersistenceRequired:1b,CustomName:\'{"text":"亚空间重甲骑士","color":"dark_red","bold":true}\',ActiveEffects:[{Id:13b,Amplifier:0b,Duration:12000,ShowParticles:0b},{Id:11b,Amplifier:0b,Duration:12000,ShowParticles:0b}]'
      },
      // 1: 右前门 - 持 M4A1 裂隙突击射手掩护踏出
      {
        type: 'minecraft:pillager',
        spot: s1,
        portalIdx: 1,
        playGrowl: false,
        nbtBody: 'Tags:["' + RIFT_TAG + '"],PersistenceRequired:1b,CustomName:\'{"text":"裂隙突击射手","color":"gold","bold":true}\',HandItems:[{id:"tacz:modern_kinetic_gun",Count:1b,tag:{GunId:"tacz:m4a1",GunFireMode:"AUTO",GunCurrentAmmoCount:30,HasBulletInBarrel:1b}},{}],HandDropChances:[0.08f,0.0f],ArmorItems:[{id:"minecraft:iron_boots",Count:1b},{id:"minecraft:iron_leggings",Count:1b},{id:"minecraft:iron_chestplate",Count:1b},{id:"minecraft:iron_helmet",Count:1b}],ActiveEffects:[{Id:13b,Amplifier:0b,Duration:12000,ShowParticles:0b}]'
      },
      // 2: 左前门 - Spore 裂隙撕裂者高速突进
      {
        type: 'spore:slasher',
        spot: s0,
        portalIdx: 0,
        playGrowl: false,
        nbtBody: 'Tags:["' + RIFT_TAG + '"],PersistenceRequired:1b,CustomName:\'{"text":"裂隙撕裂者","color":"red","bold":true}\',ActiveEffects:[{Id:13b,Amplifier:0b,Duration:12000,ShowParticles:0b},{Id:1b,Amplifier:0b,Duration:12000,ShowParticles:0b}]'
      },
      // 3: 右前门 - 持 MP5A5 火力压制手踏出
      {
        type: 'minecraft:pillager',
        spot: s1,
        portalIdx: 1,
        playGrowl: false,
        nbtBody: 'Tags:["' + RIFT_TAG + '"],PersistenceRequired:1b,CustomName:\'{"text":"裂隙火力压制手","color":"gold","bold":true}\',HandItems:[{id:"tacz:modern_kinetic_gun",Count:1b,tag:{GunId:"tacz:hk_mp5a5",GunFireMode:"AUTO",GunCurrentAmmoCount:30,HasBulletInBarrel:1b}},{}],HandDropChances:[0.08f,0.0f],ArmorItems:[{id:"minecraft:iron_boots",Count:1b},{id:"minecraft:iron_leggings",Count:1b},{id:"minecraft:iron_chestplate",Count:1b},{id:"minecraft:iron_helmet",Count:1b}],ActiveEffects:[{Id:13b,Amplifier:0b,Duration:12000,ShowParticles:0b}]'
      },
      // 4: 左前门 - Spore 维隙潜行猎手破门而出
      {
        type: 'spore:stalker',
        spot: s0,
        portalIdx: 0,
        playGrowl: false,
        nbtBody: 'Tags:["' + RIFT_TAG + '"],PersistenceRequired:1b,CustomName:\'{"text":"维隙潜行猎手","color":"dark_purple","bold":true}\',ActiveEffects:[{Id:13b,Amplifier:0b,Duration:12000,ShowParticles:0b}]'
      },
      // 5: 右前门 - 持 FN FAL 压轴重火力观测手登场
      {
        type: 'minecraft:wither_skeleton',
        spot: s1,
        portalIdx: 1,
        playGrowl: true,
        nbtBody: 'Tags:["' + RIFT_TAG + '"],PersistenceRequired:1b,CustomName:\'{"text":"亚空间重火力观测手","color":"dark_red","bold":true}\',HandItems:[{id:"tacz:modern_kinetic_gun",Count:1b,tag:{GunId:"tacz:fn_fal",GunFireMode:"SEMI",GunCurrentAmmoCount:20,HasBulletInBarrel:1b}},{}],HandDropChances:[0.12f,0.0f],ActiveEffects:[{Id:13b,Amplifier:0b,Duration:12000,ShowParticles:0b}]'
      }
    ]
  }

  // 从指定传送门内部伴随前冲动量 + 门面膨胀冲击波“破门而出”刷出单只侵蚀体
  function spawnOneRiftMob(server, dimId, entry, portal) {
    var sx, sy, sz, nbt
    if (portal && portal.anchor) {
      var a = portal.anchor
      sx = (a.x + a.nx * 0.45).toFixed(2)
      sy = (a.y + 0.25).toFixed(2)
      sz = (a.z + a.nz * 0.45).toFixed(2)
      var mx = (a.nx * 0.44).toFixed(3)
      var mz = (a.nz * 0.44).toFixed(3)
      var yawF = Number(a.yaw || 0).toFixed(1)
      nbt = '{Motion:[' + mx + 'd,0.22d,' + mz + 'd],Rotation:[' + yawF + 'f,0.0f],' + entry.nbtBody + '}'
      var vfx = getVfx()
      if (vfx) vfx.pulseBreach(server, portal.id, Boolean(entry.playGrowl))
    } else {
      sx = entry.spot.x
      sy = entry.spot.y + 1
      sz = entry.spot.z
      nbt = '{' + entry.nbtBody + '}'
    }
    return runSilent(
      server,
      'execute in ' + dimId + ' run summon ' + entry.type + ' ' + sx + ' ' + sy + ' ' + sz + ' ' + nbt,
      true
    ) > 0
  }

  // 无头自检或降级兜底：一次性召唤全部 6 只
  function spawnRiftSquad(server, dimId, spots) {
    var squad = buildRiftSquad(spots)
    var spawned = 0
    for (var i = 0; i < squad.length; i++) {
      if (spawnOneRiftMob(server, dimId, squad[i], null)) spawned++
    }
    return spawned
  }

  function countAliveRiftMobs(server, dimId) {
    try {
      var lvl = server.getLevel(new ResourceLocation(dimId))
      if (!lvl) return 0
      var count = 0
      var list = lvl.getEntities()
      list.forEach(ent => {
        try {
          if (ent && ent.isAlive() && ent.tags && ent.tags.contains(RIFT_TAG)) {
            count++
          }
        } catch (e) {}
      })
      return count
    } catch (err) {
      // 兜底：若 getEntities 遍历受限则用原生指令计数
      return Number(runSilent(server, 'execute in ' + dimId + ' if entity @e[tag=' + RIFT_TAG + ']', false))
    }
  }

  function triggerRiftEvent(server, player, force, source) {
    var st = getStore(server)
    if (activeRift && !force) return false
    if (activeRift) {
      clearRiftMobs(server, activeRift.dim)
      collapseActivePortals(server, true)
      activeRift = null
    }
    if (!force && st.getBoolean('first_triggered')) return false

    st.putBoolean('first_triggered', true)
    var dimId = player ? String(player.level.dimension) : 'minecraft:overworld'
    var cx = player ? Math.floor(player.x) : 0
    var cy = player ? Math.floor(player.y) : 80
    var cz = player ? Math.floor(player.z) : 0
    var spots = findNearbySpawnSpots(cx, cy, cz)
    var portals = []

    // 真实玩家在场时：在正前方左右 ±24°、8.5 格处立起两道面对玩家的猩红空间细缝
    var vfx = getVfx()
    if (player && vfx) {
      vfx.clearAll(server)
      var anchorL = vfx.findAnchorAtAngle(player, 8.5, -24.0, source)
      var anchorR = vfx.findAnchorAtAngle(player, 8.5, 24.0, source)
      var pL = vfx.spawnPortal(server, anchorL)
      var pR = vfx.spawnPortal(server, anchorR)
      vfx.setPortalStage(server, pL.id, 'slit')
      vfx.setPortalStage(server, pR.id, 'slit')
      spots = [anchorL, anchorR]
      portals = [pL, pR]
    }

    activeRift = {
      state: 'choosing',
      dim: dimId,
      ownerName: getPlayerName(player),
      cx: cx,
      cy: cy,
      cz: cz,
      spots: spots,
      portals: portals,
      stateStartTick: tickCounter,
      stateEndTick: tickCounter + CHOICE_WINDOW_TICKS,
      spawnQueue: [],
      spawnIndex: 0,
      spawnedCount: 0,
      nextSpawnTick: 0,
      totalMobs: 6,
      lastSec: -1
    }

    if (player) {
      var pName = getPlayerName(player)
      runSilent(server, 'effect give ' + pName + ' minecraft:darkness 3 0 true', false)
      runSilent(server, 'execute in ' + dimId + ' run playsound minecraft:entity.warden.heartbeat master ' + pName + ' ' + cx + ' ' + cy + ' ' + cz + ' 1.2 0.7', false)
      runSilent(server, 'execute in ' + dimId + ' run playsound minecraft:block.end_portal.spawn master ' + pName + ' ' + cx + ' ' + cy + ' ' + cz + ' 0.9 0.6', false)
      runSilent(server, 'title ' + pName + ' times 10 55 20', false)
      runSilent(server, 'title ' + pName + ' subtitle {"text":"[WARNING] 维度锚点已被反向锁定 · 空间裂隙正在展开","color":"gray"}', false)
      runSilent(server, 'title ' + pName + ' title {"text":"我找到你了","color":"dark_red","bold":true}', false)

      player.tell(Text.of('§4================================================'))
      player.tell(Text.of('§4§l[BREACH // 逆向锁敌] "我找到你了"'))
      player.tell(Text.of('§7你周围的空间正在撕开两道裂隙——高维异形与持枪侵蚀体即将破界而出！'))
      player.tell(Text.of('§e请在 15 秒内做出抉择（不选默认强制迎战）：'))
      player.tell(Text.of('§c● 迎战裂隙§7：高难度战斗（不毁方块），全歼直获 §b6× 异常信号数据包 + 16× 戴斯锭 + 2× 精英电路§7！'))
      player.tell(Text.of('§a● 安稳度日§7：立即闭合裂隙免于战斗，但触发 §e双重工业惩罚（核心材料消耗 +1 且 解算耗时 +10s）§7！'))
      player.tell(Text.of('§4================================================'))
      sendClickableButton(
        server, pName,
        '  ▶ [ 迎战空间裂隙（高难度 · 高额阶段材料） ]  ',
        'red',
        '/horizon_rift choose fight',
        '3 秒后裂隙撕开，迎战 Spore 变异体 + TaCZ 持枪小队'
      )
      sendClickableButton(
        server, pName,
        '  ▶ [ 安稳度日（零战斗 · 消耗+1 且 耗时+10s） ]  ',
        'green',
        '/horizon_rift choose quiet',
        '立刻关闭裂隙，但承受双重工业惩罚（后期可 /horizon_rift challenge 洗白）'
      )
    }
    return true
  }

  function handleRiftChoice(server, player, choice) {
    if (!activeRift || activeRift.state !== 'choosing') {
      if (player) player.tell(Text.of('§7[HORIZON-RIFT] 当前没有等待抉择的空间裂隙事件。'))
      return false
    }

    var dimId = activeRift.dim
    if (choice === 'quiet') {
      setPacified(server, true)
      collapseActivePortals(server, false)
      if (player) {
        var pName = getPlayerName(player)
        runSilent(server, 'gamestage add ' + pName + ' sh_rift_pacified', false)
        player.tell(Text.of('§e[HORIZON-RIFT] 已启动紧急静默屏蔽，空间裂隙强制坍缩闭合。'))
        player.tell(Text.of('§c[双重惩罚生效] ① T3 火星航线校准核心消耗 +1（需 5 份数据包）；② 每次监听解算附加 +10s 静默降频缓冲！'))
        player.tell(Text.of('§7（后期装备成型后，可随时输入 §f/horizon_rift challenge§7 主动重开裂隙，打赢即可解除全部惩罚）'))
      }
      activeRift = null
      return true
    }

    if (choice === 'fight') {
      activeRift.state = 'opening'
      activeRift.stateStartTick = tickCounter
      activeRift.stateEndTick = tickCounter + TEAR_OPEN_TICKS
      if (player) {
        var fn = getPlayerName(player)
        runSilent(server, 'execute in ' + dimId + ' run playsound minecraft:entity.warden.sonic_boom master ' + fn + ' ' + activeRift.cx + ' ' + activeRift.cy + ' ' + activeRift.cz + ' 0.85 0.72', false)
        runSilent(server, 'execute in ' + dimId + ' run playsound minecraft:block.glass.break master ' + fn + ' ' + activeRift.cx + ' ' + activeRift.cy + ' ' + activeRift.cz + ' 1.0 0.45', false)
        player.tell(Text.of('§4§l[HORIZON-RIFT] 两道深渊空间裂隙正在强行撕裂成传送门！3 秒后侵蚀体逐只破门而出——准备迎战！'))
      }
      return true
    }
    return false
  }

  function completeRiftVictory(server) {
    if (!activeRift) return
    var dimId = activeRift.dim
    var owner = activeRift.ownerName
    var wasPacified = Boolean(global.HORIZON_RIFT_PACIFIED)
    collapseActivePortals(server, false)
    setPacified(server, false)
    activeRift = null

    if (owner) {
      var pl = server.getPlayerList().getPlayerByName(owner)
      if (pl) {
        runSilent(server, 'gamestage remove ' + owner + ' sh_rift_pacified', false)
        runSilent(server, 'execute in ' + dimId + ' run playsound minecraft:ui.toast.challenge_complete master ' + owner + ' ' + Math.floor(pl.x) + ' ' + Math.floor(pl.y) + ' ' + Math.floor(pl.z) + ' 1.0 1.0', false)
        pl.give(Item.of('horizon:anomaly_signal_data', 6))
        pl.give(Item.of('ad_astra:desh_ingot', 16))
        pl.give(Item.of('mekanism:elite_control_circuit', 2))
        pl.give(Item.of('farmersdelight:pasta_with_meatballs', 4))
        pl.giveExperiencePoints(300)
        pl.tell(Text.of('§a================================================'))
        pl.tell(Text.of('§a§l[BREACH CLEARED] 空间裂隙已坍缩闭合！'))
        pl.tell(Text.of('§f已截获巨额阶段战利品：§b6× 深空异常信号数据包、16× 戴斯锭、2× 精英控制电路、4× 肉丸意面、300 XP§f！'))
        if (wasPacified) {
          pl.tell(Text.of('§b[惩罚已解除] §f双重工业惩罚已彻底洗白，火星航线校准核心恢复 4 份原价且取消 +10s 降频！'))
        }
        pl.tell(Text.of('§a================================================'))
      }
    }
  }

  // 玩家战死兜底：自动清场防堵复活点鞭尸，并转入双重惩罚
  EntityEvents.death('minecraft:player', event => {
    try {
      if (!activeRift || (activeRift.state !== 'fighting' && activeRift.state !== 'spawning')) return
      var deadName = getPlayerName(event.entity)
      if (deadName && deadName === activeRift.ownerName) {
        var srv = event.entity.server
        clearRiftMobs(srv, activeRift.dim)
        collapseActivePortals(srv, false)
        setPacified(srv, true)
        activeRift = null
        event.entity.tell(Text.of('§c[HORIZON-RIFT] 你已在裂隙突袭中阵亡——为防堵门已强制闭合裂隙，并自动转入「安稳度日」双重惩罚（后续可输入 /horizon_rift challenge 再次挑战洗白）。'))
      }
    } catch (err) {}
  })

  // ===========================================================================
  // 主循环：裂隙演出 / 战斗计数 / 自动触发 / 双重惩罚 +10s 静默降频缓冲
  // ===========================================================================
  ServerEvents.tick(event => {
    tickCounter++
    var server = event.server
    if (tickCounter % 40 === 1) {
      syncPacifiedFromStore(server)
    }

    // 1) 活跃空间裂隙状态机
    if (activeRift) {
      var vfx = getVfx()
      var hasPortals = Boolean(vfx && activeRift.portals && activeRift.portals.length > 0)

      if (activeRift.state === 'choosing') {
        if (tickCounter % 8 === 0) {
          if (hasPortals) {
            for (var pi = 0; pi < activeRift.portals.length; pi++) {
              vfx.emitPortalRimParticles(server, activeRift.portals[pi], false)
            }
          } else {
            drawRiftParticles(server, activeRift.dim, activeRift.spots, 0.12)
          }
        }
        var leftSec = Math.ceil((activeRift.stateEndTick - tickCounter) / 20)
        if (leftSec !== activeRift.lastSec && leftSec > 0 && activeRift.ownerName) {
          activeRift.lastSec = leftSec
          runSilent(server, 'title ' + activeRift.ownerName + ' actionbar {"text":"[我找到你了] 裂隙展开倒计时 ' + leftSec + ' 秒 · 请点击聊天栏做出抉择","color":"red"}', false)
        }
        if (tickCounter >= activeRift.stateEndTick) {
          var ownerPl = activeRift.ownerName ? server.getPlayerList().getPlayerByName(activeRift.ownerName) : null
          handleRiftChoice(server, ownerPl, 'fight')
        }
      } else if (activeRift.state === 'opening') {
        var odt = tickCounter - activeRift.stateStartTick
        var progress = Math.min(1.0, Math.max(0.0, odt / TEAR_OPEN_TICKS))
        if (hasPortals) {
          if (odt === 1) {
            for (var i1 = 0; i1 < activeRift.portals.length; i1++) {
              vfx.setPortalStage(server, activeRift.portals[i1].id, 'tearing_mid')
            }
          } else if (odt === 28) {
            for (var i2 = 0; i2 < activeRift.portals.length; i2++) {
              vfx.setPortalStage(server, activeRift.portals[i2].id, 'open')
            }
            runSilent(server, 'execute in ' + activeRift.dim + ' run playsound minecraft:block.respawn_anchor.deplete master @a ' + activeRift.cx + ' ' + activeRift.cy + ' ' + activeRift.cz + ' 1.0 0.5', false)
            runSilent(server, 'execute in ' + activeRift.dim + ' run playsound minecraft:entity.enderman.stare master @a ' + activeRift.cx + ' ' + activeRift.cy + ' ' + activeRift.cz + ' 0.45 0.55', false)
          } else if (odt === 54) {
            for (var i3 = 0; i3 < activeRift.portals.length; i3++) {
              var pp = activeRift.portals[i3]
              runSilent(server, 'execute in ' + activeRift.dim + ' run particle minecraft:sonic_boom ' + pp.cx.toFixed(2) + ' ' + pp.cy.toFixed(2) + ' ' + pp.cz.toFixed(2) + ' 0 0 0 0 1 force', false)
              runSilent(server, 'execute in ' + activeRift.dim + ' run particle minecraft:flash ' + pp.cx.toFixed(2) + ' ' + pp.cy.toFixed(2) + ' ' + pp.cz.toFixed(2) + ' 0 0 0 0 1 force', false)
            }
            runSilent(server, 'execute in ' + activeRift.dim + ' run playsound minecraft:block.end_portal.spawn master @a ' + activeRift.cx + ' ' + activeRift.cy + ' ' + activeRift.cz + ' 0.85 0.55', false)
          }
          if (tickCounter % 4 === 0) {
            for (var i4 = 0; i4 < activeRift.portals.length; i4++) {
              vfx.emitPortalRimParticles(server, activeRift.portals[i4], true)
            }
          }
        } else if (tickCounter % 4 === 0) {
          drawRiftParticles(server, activeRift.dim, activeRift.spots, progress)
        }

        if (tickCounter >= activeRift.stateEndTick) {
          activeRift.spawnQueue = buildRiftSquad(activeRift.spots)
          activeRift.spawnIndex = 0
          activeRift.spawnedCount = 0
          activeRift.nextSpawnTick = tickCounter
          activeRift.state = 'spawning'
          if (activeRift.ownerName) {
            runSilent(server, 'title ' + activeRift.ownerName + ' actionbar {"text":"【空间裂隙破界突入】侵蚀体正在逐只跨出深渊传送门！","color":"dark_red"}', false)
          }
        }
      } else if (activeRift.state === 'spawning') {
        if (hasPortals) {
          if (tickCounter % 20 === 0) {
            for (var s1 = 0; s1 < activeRift.portals.length; s1++) {
              vfx.stepPortalSpin(server, activeRift.portals[s1].id)
            }
          }
          if (tickCounter % 6 === 0) {
            for (var s2 = 0; s2 < activeRift.portals.length; s2++) {
              vfx.emitPortalRimParticles(server, activeRift.portals[s2], true)
            }
          }
        }
        if (tickCounter >= activeRift.nextSpawnTick && activeRift.spawnIndex < activeRift.spawnQueue.length) {
          var entry = activeRift.spawnQueue[activeRift.spawnIndex]
          var portalObj = hasPortals ? activeRift.portals[entry.portalIdx % activeRift.portals.length] : null
          if (spawnOneRiftMob(server, activeRift.dim, entry, portalObj)) {
            activeRift.spawnedCount++
          }
          activeRift.spawnIndex++
          activeRift.nextSpawnTick = tickCounter + 10 // 每 0.5 秒左右门交替踏出 1 只
          if (activeRift.ownerName) {
            runSilent(server, 'title ' + activeRift.ownerName + ' actionbar {"text":"【空间裂隙破界突入】侵蚀体破门而出 (' + activeRift.spawnIndex + ' / ' + activeRift.spawnQueue.length + ')","color":"dark_red"}', false)
          }
        }
        if (activeRift.spawnIndex >= activeRift.spawnQueue.length) {
          activeRift.totalMobs = activeRift.spawnedCount || activeRift.spawnQueue.length
          activeRift.state = 'fighting'
          if (activeRift.ownerName) {
            runSilent(server, 'title ' + activeRift.ownerName + ' actionbar {"text":"【空间裂隙侵蚀清除】消灭全部 ' + activeRift.totalMobs + ' 个裂隙威胁！","color":"dark_red"}', false)
          }
        }
      } else if (activeRift.state === 'fighting') {
        if (hasPortals && tickCounter % 8 === 0) {
          for (var f1 = 0; f1 < activeRift.portals.length; f1++) {
            vfx.emitPortalRimParticles(server, activeRift.portals[f1], false)
          }
        }
        if (tickCounter % 20 === 0) {
          if (hasPortals) {
            for (var f2 = 0; f2 < activeRift.portals.length; f2++) {
              vfx.stepPortalSpin(server, activeRift.portals[f2].id)
            }
          } else {
            drawRiftParticles(server, activeRift.dim, activeRift.spots, 0.85)
          }
          var alive = countAliveRiftMobs(server, activeRift.dim)
          if (alive <= 0) {
            completeRiftVictory(server)
          } else if (activeRift.ownerName) {
            runSilent(server, 'title ' + activeRift.ownerName + ' actionbar {"text":"【空间裂隙侵蚀清除】剩余威胁：' + alive + ' / ' + activeRift.totalMobs + '","color":"red"}', false)
          }
        }
      }
    }

    // 2) 安稳度日双重惩罚之②：每新获 1 份数据包施加 +10s 静默降频缓冲
    var lockNames = Object.keys(silenceLocks)
    for (var l = 0; l < lockNames.length; l++) {
      var ln = lockNames[l]
      var lock = silenceLocks[ln]
      if (tickCounter >= lock.endTick) {
        delete silenceLocks[ln]
        runSilent(server, 'title ' + ln + ' actionbar {"text":"[静默降频缓冲结束] 阵列恢复监听解算","color":"yellow"}', false)
      } else {
        var secLeft = Math.ceil((lock.endTick - tickCounter) / 20)
        if (secLeft !== lock.lastSec) {
          lock.lastSec = secLeft
          runSilent(server, 'title ' + ln + ' actionbar {"text":"[安稳度日惩罚 · 静默降频 +10s] 冷却剩余 ' + secLeft + ' 秒...","color":"gold"}', false)
        }
      }
    }

    // 3) 每 2 秒检查自动触发条件 & 数据包增量降频
    if (tickCounter % 40 === 0) {
      var players = server.getPlayerList().getPlayers()
      if (!players || players.size() === 0) return
      var st = getStore(server)
      for (var p = 0; p < players.size(); p++) {
        var pl = players.get(p)
        if (!pl) continue
        var pName = getPlayerName(pl)
        var pDim = String(pl.level.dimension)
        var dataCnt = countItem(pl, 'horizon:anomaly_signal_data')

        // 首次在月球/地球轨道持有 >=2 份异常信号数据包自动触发「我找到你了」
        if (!activeRift && !st.getBoolean('first_triggered') && (pDim === 'ad_astra:moon' || pDim === 'ad_astra:earth_orbit') && dataCnt >= 2) {
          triggerRiftEvent(server, pl, false)
        }

        // 若处于安稳度日惩罚态，每次新入包 anomaly_signal_data 施加 +10s 静默降频缓冲
        if (global.HORIZON_RIFT_PACIFIED && pName) {
          var prev = Number(lastDataCounts[pName] || 0)
          if (dataCnt > prev) {
            silenceLocks[pName] = { endTick: tickCounter + SILENCE_DELAY_TICKS, lastSec: -1 }
            runSilent(server, 'effect give ' + pName + ' minecraft:mining_fatigue 10 0 true', false)
          }
          lastDataCounts[pName] = dataCnt
        }
      }
    }
  })

  // ===========================================================================
  // 指令注册：/horizon_rift ...
  // ===========================================================================
  ServerEvents.commandRegistry(event => {
    var root = Commands.literal('horizon_rift')

    root.then(Commands.literal('status').executes(ctx => safeCommand(ctx, 'status', () => {
      syncPacifiedFromStore(ctx.source.server)
      var activeStr = activeRift ? (activeRift.state + ' @ ' + activeRift.dim) : '无'
      var penStr = global.HORIZON_RIFT_PACIFIED
        ? '§c生效中（核心消耗 +1 需 5 数据包，且解算附带 +10s 静默降频；可输入 /horizon_rift challenge 洗白）'
        : '§a未激活（正常 4 份原价与满速解算）'
      ctx.source.sendSuccess(Text.of(
        '§b[HORIZON-RIFT] 空间裂隙状态\n' +
        '§7当前裂隙：§f' + activeStr + '\n' +
        '§7安稳度日双重惩罚：' + penStr
      ), false)
      return 1
    })))

    root.then(Commands.literal('choose')
      .then(Commands.literal('fight').executes(ctx => safeCommand(ctx, 'choose_fight', () => {
        return handleRiftChoice(ctx.source.server, resolveCallerPlayer(ctx), 'fight') ? 1 : 0
      })))
      .then(Commands.literal('quiet').executes(ctx => safeCommand(ctx, 'choose_quiet', () => {
        return handleRiftChoice(ctx.source.server, resolveCallerPlayer(ctx), 'quiet') ? 1 : 0
      })))
    )

    root.then(Commands.literal('challenge').executes(ctx => safeCommand(ctx, 'challenge', () => {
      var pl = resolveCallerPlayer(ctx)
      if (!pl) { ctx.source.sendFailure(Text.of('challenge 需由玩家执行')); return 0 }
      syncPacifiedFromStore(ctx.source.server)
      if (!global.HORIZON_RIFT_PACIFIED) {
        pl.tell(Text.of('§7[HORIZON-RIFT] 当前没有生效的安稳度日惩罚，无需重开裂隙洗白。'))
        return 0
      }
      triggerRiftEvent(ctx.source.server, pl, true, ctx.source)
      handleRiftChoice(ctx.source.server, pl, 'fight')
      return 1
    })))

    root.then(Commands.literal('trigger').requires(src => src.hasPermission(2)).executes(ctx => safeCommand(ctx, 'trigger', () => {
      triggerRiftEvent(ctx.source.server, resolveCallerPlayer(ctx), true, ctx.source)
      ctx.source.sendSuccess(Text.of('§a[HORIZON-RIFT] 已手动触发「我找到你了」空间裂隙事件！'), false)
      return 1
    })))

    root.then(Commands.literal('clear').requires(src => src.hasPermission(2)).executes(ctx => safeCommand(ctx, 'clear', () => {
      var srv = ctx.source.server
      clearRiftMobs(srv, activeRift ? activeRift.dim : 'minecraft:overworld')
      collapseActivePortals(srv, true)
      var vfx = getVfx()
      if (vfx) vfx.clearAll(srv)
      activeRift = null
      setPacified(srv, false)
      getStore(srv).putBoolean('first_triggered', false)
      ctx.source.sendSuccess(Text.of('§a[HORIZON-RIFT] 已清空所有裂隙实体、传送门特效并重置惩罚与触发记录。'), false)
      return 1
    })))

    root.then(Commands.literal('selftest').requires(src => src.hasPermission(2)).executes(ctx => safeCommand(ctx, 'selftest', () => {
      var srv = ctx.source.server
      // 1) 验证触发 -> quiet 激活双重惩罚
      var trigOk = triggerRiftEvent(srv, null, true)
      var quietOk = handleRiftChoice(srv, null, 'quiet') && (global.HORIZON_RIFT_PACIFIED === true)

      // 2) 验证 Spore + TaCZ 混合小队真实召唤与清理
      var testSpots = [{ x: 9650, y: 120, z: 9650 }, { x: 9658, y: 120, z: 9654 }]
      runSilent(srv, 'execute in minecraft:overworld run forceload add 9640 9640 9670 9670', false)
      runSilent(srv, 'execute in minecraft:overworld run fill 9646 119 9646 9662 119 9662 minecraft:stone', false)
      runSilent(srv, 'execute in minecraft:overworld run fill 9646 120 9646 9662 124 9662 minecraft:air', false)
      var spawnedCnt = spawnRiftSquad(srv, 'minecraft:overworld', testSpots)
      clearRiftMobs(srv, 'minecraft:overworld')
      runSilent(srv, 'execute in minecraft:overworld run fill 9646 119 9646 9662 124 9662 minecraft:air', false)
      runSilent(srv, 'execute in minecraft:overworld run forceload remove 9640 9640 9670 9670', false)

      // 3) 恢复初始干净态
      setPacified(srv, false)
      getStore(srv).putBoolean('first_triggered', false)
      activeRift = null

      var allPass = Boolean(trigOk && quietOk && spawnedCnt === 6 && global.HORIZON_RIFT_PACIFIED === false)
      var summary = '[HORIZON-RIFT:SELFTEST] PASS=' + allPass +
        ' trig=' + trigOk + ' quietPenalty=' + quietOk + ' squadSpawned=' + spawnedCnt + '/6'
      console.info(summary)
      ctx.source.sendSuccess(Text.of((allPass ? '§a' : '§c') + summary), false)
      return allPass ? 1 : 0
    })))

    event.register(root)
  })
})()
