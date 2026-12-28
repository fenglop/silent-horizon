// =============================================================================
// Silent Horizon（寂静视界） - 特殊事件白盒引擎（5 个已定稿事件）
// =============================================================================
// 【已实装事件清单（零新增 Mod，绝不破坏玩家建筑方块）】
//   E1 · 残骸共振：低轨道黑匣子苏醒（T1 主线里程碑，首次获得 t1_mechanical_core 触发）
//   E2 · 基础物理封锁：大气阻尼异常（T2->T3 主线里程碑，首次获得 t2_logic_core 或主世界残渣触发）
//   E3 · 观测协议抉择：隐匿滤波 vs 主动增益（T3 巨构里程碑，累计持有 >=4 anomaly_signal_data 触发）
//   O2 · 机械谐振：顶锅方位角漂移（T3 巨构运维事件，月球/地球轨道运行期偶发，扳手归零校准）
//
// 【运行与调试指令】
//   普通玩家可用（聊天栏按钮直接调用）：
//     /horizon_event status               查看当前事件状态与已选协议
//     /horizon_event resolve e1           提交 E1 信号解调（需背包有电磁转子 + 译码核心，仅耗 1 电磁转子）
//     /horizon_event resolve e2           提交 E2 阻尼残渣光谱分析（消耗 1 份大气阻尼异常残渣）
//     /horizon_event choose alpha         执行 E3 隐匿滤波协议（消耗 2 钢板 + 1 逻辑主板）
//     /horizon_event choose beta          执行 E3 主动增益协议（消耗 1 精英控制电路）
//     /horizon_event calibrate            手持 Create 扳手执行 O2 方位角归零校准
//   OP 2 调试与验收指令：
//     /horizon_event trigger e1|e2|e3|o2  立即强制触发指定事件（方便实机验收）
//     /horizon_event toggle               开关自动随机事件（默认开启）
//     /horizon_event reset                重置本存档全部事件进度
//     /horizon_event selftest             无头 dev-server 全链路自检（验证 4 事件状态机）
//
// 【安全限制】
//   - 所有事件绝不产生破坏方块的爆炸或地形感染；
//   - 全部延时逻辑走 ServerEvents.tick 自维护队列（免疫无头 dev-server 首 tick 跳变）。
// =============================================================================

(() => {
  var Commands = Java.loadClass('net.minecraft.commands.Commands')

  // === 可调开关与冷却参数（单位：tick，20 tick = 1 秒） ===
  var CONFIG = {
    autoEnabledDefault: true,
    inventoryCheckInterval: 40,          // 每 2 秒轮询一次玩家关键物品里程碑
    ambientCheckInterval: 200,           // 每 10 秒检查一次 O2 动态事件
    o2CooldownTicks: 20 * 60 * 25,       // O2 漂移冷却：25 分钟（选隐匿协议后自动翻倍至 50 分钟）
    o2TriggerChance: 0.04,               // 满足条件时每次 10 秒检定的触发概率
    o2LockPhaseTicks: 20 * 60 * 5        // O2 扳手校准后「精准锁相」状态持续 5 分钟
  }

  // ===========================================================================
  // 可靠服务端帧队列（免疫无头 dev-server scheduleInTicks 首 tick 跳变）
  // ===========================================================================
  var tickCounter = 0
  var tickTasks = []

  function afterTicks(delayTicks, fn) {
    tickTasks.push({ runAt: tickCounter + Math.max(1, delayTicks), fn: fn })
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
        console.warn('[horizon_event] command returned 0: ' + cmd)
      }
      return ret
    } catch (err) {
      console.error('[horizon_event] command failed: ' + cmd + ' -> ' + formatErr(err))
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
      var msg = formatErr(err)
      console.error('[horizon_event:' + label + '] ' + msg)
      try {
        ctx.source.sendFailure(Text.of('§c[HORIZON-EVENT] 指令执行异常 (' + label + '): ' + String(err)))
      } catch (e2) {}
      return 0
    }
  }

  function getStore(server) {
    var root = server.persistentData
    if (!root.contains('horizonEvents')) {
      root.put('horizonEvents', {})
    }
    var st = root.getCompound('horizonEvents')
    if (!st.contains('auto_enabled')) {
      st.putBoolean('auto_enabled', CONFIG.autoEnabledDefault)
    }
    return st
  }

  function countItem(player, itemId) {
    if (!player) return 0
    try {
      return Number(player.inventory.count(Item.of(itemId)))
    } catch (e) {
      return 0
    }
  }

  function consumeItem(player, itemId, amount) {
    if (!player || amount <= 0) return true
    if (countItem(player, itemId) < amount) return false
    var remain = amount
    var inv = player.inventory
    var size = inv.getContainerSize()
    for (var i = 0; i < size && remain > 0; i++) {
      var stack = inv.getItem(i)
      if (!stack || stack.isEmpty()) continue
      if (String(stack.id) === itemId) {
        var take = Math.min(remain, stack.count)
        stack.shrink(take)
        remain -= take
      }
    }
    try {
      inv.setChanged()
      player.inventoryMenu.broadcastChanges()
    } catch (e) {}
    return remain === 0
  }

  function giveItem(player, itemId, count) {
    if (!player) return
    try {
      player.give(Item.of(itemId, count || 1))
    } catch (err) {
      console.error('[horizon_event:giveItem] failed ' + itemId + ' -> ' + formatErr(err))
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

  function sendBanner(player, header, lines) {
    if (!player) return
    player.tell(Text.of('§8================================================'))
    player.tell(Text.of(header))
    for (var i = 0; i < lines.length; i++) {
      player.tell(Text.of(lines[i]))
    }
    player.tell(Text.of('§8================================================'))
  }

  function playSoundAt(server, dimId, soundId, targetName, x, y, z, vol, pitch) {
    runSilent(
      server,
      'execute in ' + dimId + ' run playsound ' + soundId + ' master ' + targetName + ' ' +
      Math.floor(x) + ' ' + Math.floor(y) + ' ' + Math.floor(z) + ' ' + vol + ' ' + pitch,
      false
    )
  }

  // ===========================================================================
  // E1 · 残骸共振：低轨道黑匣子苏醒（T1 主线里程碑）
  // ===========================================================================
  function triggerE1(server, player, force) {
    var st = getStore(server)
    if (!force && st.getBoolean('e1_triggered')) return false
    st.putBoolean('e1_triggered', true)
    if (force) st.putBoolean('e1_resolved', false)

    if (!player) return true
    var pName = getPlayerName(player)
    var dimId = String(player.level.dimension)
    var px = Math.floor(player.x)
    var py = Math.floor(player.y)
    var pz = Math.floor(player.z)

    sendBanner(player, '§b§l[SIGNAL // E1] 检测到低轨道残骸共振脉冲', [
      '§7你的工业机械振动意外唤醒了近地轨道漂浮残骸上的休眠黑匣子。',
      '§7加密电文正在强行切入本地信道：§f"……观测编号 04……大气衰减超阈……切勿在……"',
      '§e处置方式：§f备齐 §b1× 初代电磁转子§f 与 §b1× T1 轨道信号译码核心§f，',
      '§f         右键 §b深空信号接收器 (test_radar_controller)§f 或点击下方按钮执行解调。',
      '§8（提示：解调仅消耗 1× 电磁转子，译码核心保留用于冶金灌注机）'
    ])
    sendClickableButton(
      server, pName,
      '  ▶ [ 点击执行 E1 轨道信号解调 ]  ',
      'aqua',
      '/horizon_event resolve e1',
      '需背包持有 1× horizon:electromagnetic_rotor + 1× horizon:t1_signal_decoded_core'
    )
    playSoundAt(server, dimId, 'minecraft:block.beacon.ambient', pName, px, py, pz, 1.0, 0.7)

    // 10 秒垂直脉冲粒子束（每 10 tick 打一次）
    for (var step = 0; step < 20; step++) {
      (function (s) {
        afterTicks(s * 10 + 1, srv => {
          var live = srv.getPlayerList().getPlayerByName(pName)
          if (!live) return
          var d = String(live.level.dimension)
          runSilent(
            srv,
            'execute in ' + d + ' run particle minecraft:end_rod ' +
            live.x.toFixed(1) + ' ' + (live.y + 4 + (s % 5) * 1.5).toFixed(1) + ' ' + live.z.toFixed(1) +
            ' 0.25 2.5 0.25 0.02 14 force',
            false
          )
        })
      })(step)
    }
    return true
  }

  function resolveE1(server, player) {
    var st = getStore(server)
    if (st.getBoolean('e1_resolved')) {
      player.tell(Text.of('§7[HORIZON] E1 轨道黑匣子信号已完成解调，无需重复执行。'))
      return false
    }
    if (countItem(player, 'horizon:electromagnetic_rotor') < 1 || countItem(player, 'horizon:t1_signal_decoded_core') < 1) {
      player.tell(Text.of('§c[HORIZON] 解调条件不足：需背包持有 §e1× 初代电磁转子§c 与 §e1× T1 轨道信号译码核心§c。'))
      return false
    }
    consumeItem(player, 'horizon:electromagnetic_rotor', 1)
    st.putBoolean('e1_triggered', true)
    st.putBoolean('e1_resolved', true)

    giveItem(player, 'mekanism:ingot_steel', 4)
    giveItem(player, 'create:brass_ingot', 4)
    giveItem(player, 'horizon:salvaged_hull_plate', 2)
    player.giveExperiencePoints(80)

    var pName = getPlayerName(player)
    playSoundAt(server, String(player.level.dimension), 'minecraft:ui.toast.challenge_complete', pName, player.x, player.y, player.z, 0.9, 1.1)
    sendBanner(player, '§a§l[DECODED // E1] 先驱者黑匣子首段日志已译出', [
      '§f日志摘录 #01：「地表电离层存在异常宽频阻尼。若你已重建蒸汽工业，请尽快向电气与信息时代推进，验证地表物理测量是否已被污染。」',
      '§a已发放解调补给：§f4× 钢锭、4× 黄铜锭、2× 回收船体装甲板、80 XP。'
    ])
    return true
  }

  // ===========================================================================
  // E2 · 基础物理封锁：大气阻尼异常（T2 -> T3 登月驱动力）
  // ===========================================================================
  function triggerE2(server, player, force) {
    var st = getStore(server)
    if (!force && st.getBoolean('e2_triggered')) return false
    st.putBoolean('e2_triggered', true)
    if (force) st.putBoolean('e2_resolved', false)

    if (!player) return true
    var pName = getPlayerName(player)
    var dimId = String(player.level.dimension)

    // 瞬间微暗 2 秒（无伤害）+ 静电脉冲音效
    runSilent(server, 'effect give ' + pName + ' minecraft:darkness 2 0 true', false)
    playSoundAt(server, dimId, 'minecraft:entity.elder_guardian.curse', pName, player.x, player.y, player.z, 0.55, 1.6)
    runSilent(
      server,
      'execute in ' + dimId + ' run particle minecraft:electric_spark ' +
      player.x.toFixed(1) + ' ' + (player.y + 1.2).toFixed(1) + ' ' + player.z.toFixed(1) +
      ' 1.2 0.8 1.2 0.1 45 force',
      false
    )

    if (countItem(player, 'horizon:atmospheric_noise_residue') < 1) {
      giveItem(player, 'horizon:atmospheric_noise_residue', 1)
    }

    sendBanner(player, '§d§l[ANOMALY // E2] 基础物理封锁：地表大气阻尼异常', [
      '§7连续 1,024 次逻辑校验均出现非随机统计漂移——主世界大气层正被某种未知阻尼场系统性污染。',
      '§7已在你的采样区析出实证样本：§d1× 大气阻尼异常残渣§7。',
      '§e处置方式：§f点击下方按钮提交 1 份残渣执行光谱对照分析，锁定无大气部署方案。'
    ])
    sendClickableButton(
      server, pName,
      '  ▶ [ 点击提交 E2 大气阻尼残渣分析 ]  ',
      'light_purple',
      '/horizon_event resolve e2',
      '消耗 1× horizon:atmospheric_noise_residue，解析无大气层实验结论'
    )
    return true
  }

  function resolveE2(server, player) {
    var st = getStore(server)
    if (st.getBoolean('e2_resolved')) {
      player.tell(Text.of('§7[HORIZON] E2 大气阻尼光谱分析已完成，结论：请前往月球或地球轨道部署深空监听阵列。'))
      return false
    }
    if (!consumeItem(player, 'horizon:atmospheric_noise_residue', 1)) {
      player.tell(Text.of('§c[HORIZON] 缺少样本：需背包持有 §d1× 大气阻尼异常残渣§c。'))
      return false
    }
    st.putBoolean('e2_triggered', true)
    st.putBoolean('e2_resolved', true)

    if (countItem(player, 'horizon:orbital_spectrum_key') < 1) {
      giveItem(player, 'horizon:orbital_spectrum_key', 1)
    } else {
      giveItem(player, 'ad_astra:steel_plate', 4)
    }
    player.giveExperiencePoints(100)

    var pName = getPlayerName(player)
    playSoundAt(server, String(player.level.dimension), 'minecraft:block.beacon.power_select', pName, player.x, player.y, player.z, 1.0, 1.1)
    sendBanner(player, '§b§l[ANALYSIS // E2] 光谱结论：必须冲出大气层', [
      '§f结论确认：阻尼噪声仅存在于主世界大气带；在 §b月球 (ad_astra:moon)§f 或 §b地球轨道 (ad_astra:earth_orbit)§f 信噪比可恢复至 99.4%。',
      '§a已发放校准凭证与经验：§f近地轨道光谱密钥（若已有则补发 4× 宇航钢板）+ 100 XP。',
      '§7下一步：组装一阶火箭登月开采戴斯，并在无大气环境部署首座巨构「深空监听阵列」。'
    ])
    return true
  }

  // ===========================================================================
  // E3 · 观测协议抉择：隐匿滤波 vs 主动增益（T3 巨构核心里程碑）
  // ===========================================================================
  function triggerE3(server, player, force) {
    var st = getStore(server)
    if (!force && st.getBoolean('e3_triggered')) return false
    st.putBoolean('e3_triggered', true)
    if (force) st.putString('e3_protocol', '')

    if (!player) return true
    var pName = getPlayerName(player)
    var dimId = String(player.level.dimension)
    playSoundAt(server, dimId, 'minecraft:block.conduit.activate', pName, player.x, player.y, player.z, 1.0, 0.85)
    runSilent(server, 'title ' + pName + ' subtitle {"text":"监听阵列锁定 1:4:9 周期回波 · 请定夺底层观测协议","color":"aqua"}', false)
    runSilent(server, 'title ' + pName + ' title {"text":"观测协议抉择","color":"gold","bold":true}', false)

    sendBanner(player, '§6§l[PROTOCOL // E3] 观测者，还是被观测者？', [
      '§7深空监听阵列已捕获清晰的 §b1:4:9§7 人工规律回波。你必须为后续深空工程签署唯一底层协议（互斥，影响 T4 倾向）：',
      '§b● 协议 α · 隐匿滤波（稳健）§7：消耗 §f2× 宇航钢板 + 1× T2 逻辑主板§7 → 运行期异常频率减半，赠航天维生补给。',
      '§c● 协议 β · 主动增益（激进）§7：消耗 §f1× 精英控制电路§7 → 立即额外产出 §b2× 深空异常信号数据包§7，提高后续高危事件概率。',
      '§8（可直接点击下方按钮，或手持对应核心材料右键深空监听阵列控制器）'
    ])
    sendClickableButton(
      server, pName,
      '  ▶ [ 选择协议 α · 隐匿滤波（稳健） ]  ',
      'aqua',
      '/horizon_event choose alpha',
      '消耗 2× ad_astra:steel_plate + 1× horizon:t2_logic_core'
    )
    sendClickableButton(
      server, pName,
      '  ▶ [ 选择协议 β · 主动增益（激进） ]  ',
      'red',
      '/horizon_event choose beta',
      '消耗 1× mekanism:elite_control_circuit，立刻获 2× anomaly_signal_data'
    )
    return true
  }

  function chooseE3(server, player, branch) {
    var st = getStore(server)
    var current = String(st.getString('e3_protocol') || '')
    if (current === 'alpha' || current === 'beta') {
      player.tell(Text.of('§7[HORIZON] 本存档已签署观测协议：§e' + (current === 'alpha' ? '协议 α · 隐匿滤波' : '协议 β · 主动增益') + '§7（如需重测请由 OP 执行 /horizon_event reset）。'))
      return false
    }

    var pName = getPlayerName(player)
    var dimId = String(player.level.dimension)

    if (branch === 'alpha') {
      if (countItem(player, 'ad_astra:steel_plate') < 2 || countItem(player, 'horizon:t2_logic_core') < 1) {
        player.tell(Text.of('§c[HORIZON] 签署协议 α 材料不足：需 §e2× 宇航钢板 (ad_astra:steel_plate)§c + §e1× T2 集成逻辑主板§c。'))
        return false
      }
      consumeItem(player, 'ad_astra:steel_plate', 2)
      consumeItem(player, 'horizon:t2_logic_core', 1)
      st.putBoolean('e3_triggered', true)
      st.putString('e3_protocol', 'alpha')
      runSilent(server, 'gamestage add ' + pName + ' sh_protocol_stealth', false)
      giveItem(player, 'ad_astra:desh_ingot', 4)
      giveItem(player, 'ad_astra:fuel_bucket', 2)
      player.giveExperiencePoints(150)
      playSoundAt(server, dimId, 'minecraft:block.beacon.activate', pName, player.x, player.y, player.z, 1.0, 1.15)
      sendBanner(player, '§b§l[PROTOCOL LOCKED] 已签署：协议 α · 隐匿滤波', [
        '§7屏蔽层已挂载至监听核心，后续运行期异常频率已下调 §a50%§7。',
        '§a已发放稳健航线补给：§f4× 戴斯锭、2× 火箭燃料桶、150 XP（已写入阶段 sh_protocol_stealth）。'
      ])
      return true
    }

    if (branch === 'beta') {
      if (countItem(player, 'mekanism:elite_control_circuit') < 1) {
        player.tell(Text.of('§c[HORIZON] 签署协议 β 材料不足：需 §e1× 精英控制电路 (mekanism:elite_control_circuit)§c。'))
        return false
      }
      consumeItem(player, 'mekanism:elite_control_circuit', 1)
      st.putBoolean('e3_triggered', true)
      st.putString('e3_protocol', 'beta')
      runSilent(server, 'gamestage add ' + pName + ' sh_protocol_overclock', false)
      giveItem(player, 'horizon:anomaly_signal_data', 2)
      player.giveExperiencePoints(150)
      playSoundAt(server, dimId, 'minecraft:entity.wither.spawn', pName, player.x, player.y, player.z, 0.45, 1.35)
      sendBanner(player, '§c§l[PROTOCOL LOCKED] 已签署：协议 β · 主动增益', [
        '§7监听阵列已进入高能主动扫描模式，强行截取到额外深空脉冲包。',
        '§a已立即发放：§b2× 深空异常信号数据包§f + 150 XP（已写入阶段 sh_protocol_overclock）。',
        '§8[警告] 高能特征已外泄，后续阶段将更易触发高维异常事件。'
      ])
      return true
    }

    player.tell(Text.of('§c[HORIZON] 未知协议分支，请使用 alpha 或 beta。'))
    return false
  }

  // ===========================================================================
  // O2 · 机械谐振：顶锅方位角漂移（T3 巨构运维事件）
  // ===========================================================================
  function triggerO2(server, player, force) {
    var st = getStore(server)
    if (!force && st.getBoolean('o2_active')) return false

    st.putBoolean('o2_active', true)
    st.putLong('o2_last_tick', tickCounter)

    if (!player) return true
    var pName = getPlayerName(player)
    var dimId = String(player.level.dimension)
    playSoundAt(server, dimId, 'minecraft:block.iron_trapdoor.close', pName, player.x, player.y, player.z, 1.0, 0.55)
    playSoundAt(server, dimId, 'minecraft:block.anvil.land', pName, player.x, player.y, player.z, 0.4, 0.6)

    sendBanner(player, '§e§l[MECH // O2] 机械谐振：顶锅方位角偏移 3.4°', [
      '§7顶部 31 格旋转抛物面齿轮组出现累计相位漂移，监听信噪比下降 50%（不会损坏方块）。',
      '§e处置方式：§f手持 §bCreate 扳手 (create:wrench)§f 右键 §b深空监听阵列核心控制器§f，',
      '§f         或手持扳手点击下方按钮完成机械归零校准（奖励 5 分钟「精准锁相」+ 1 份数据包）。'
    ])
    sendClickableButton(
      server, pName,
      '  ▶ [ 手持 Create 扳手执行 O2 归零校准 ]  ',
      'yellow',
      '/horizon_event calibrate',
      '主手或副手持有 create:wrench 即可完成归零'
    )
    return true
  }

  function calibrateO2(server, player) {
    var st = getStore(server)
    if (!st.getBoolean('o2_active')) {
      player.tell(Text.of('§7[HORIZON] 当前方位角轴承运行正常，无相位漂移需要校准。'))
      return false
    }
    var mainId = player.mainHandItem ? String(player.mainHandItem.id) : ''
    var offId = player.offHandItem ? String(player.offHandItem.id) : ''
    if (mainId !== 'create:wrench' && offId !== 'create:wrench') {
      player.tell(Text.of('§c[HORIZON] 请手持 §e机械动力扳手 (create:wrench)§c 再执行方位角归零校准。'))
      return false
    }

    st.putBoolean('o2_active', false)
    st.putLong('o2_lockphase_until', tickCounter + CONFIG.o2LockPhaseTicks)
    giveItem(player, 'horizon:anomaly_signal_data', 1)
    player.giveExperiencePoints(60)

    var pName = getPlayerName(player)
    var dimId = String(player.level.dimension)
    playSoundAt(server, dimId, 'minecraft:block.smithing_table.use', pName, player.x, player.y, player.z, 1.0, 1.25)
    runSilent(
      server,
      'execute in ' + dimId + ' run particle minecraft:happy_villager ' +
      player.x.toFixed(1) + ' ' + (player.y + 1.2).toFixed(1) + ' ' + player.z.toFixed(1) +
      ' 0.8 0.8 0.8 0.05 24 force',
      false
    )
    player.tell(Text.of('§a[HORIZON // O2] 方位角齿轮归零完成！已进入 5 分钟「精准锁相」状态，额外截获 §b1× 深空异常信号数据包§a。'))
    return true
  }

  // ===========================================================================
  // 玩家交互监听（零侵入 06_megastructure_route3_probe.js）
  // ===========================================================================
  BlockEvents.rightClicked(event => {
    try {
      if (event.hand !== 'MAIN_HAND') return
      var player = event.player
      if (!player || player.level.isClientSide()) return
      var server = player.server
      if (!server) return

      var blockId = String(event.block.id)
      var heldId = player.mainHandItem ? String(player.mainHandItem.id) : ''
      var st = getStore(server)

      // 1) E1: 手持电磁转子或译码核心右键 test_radar_controller
      if (blockId === 'horizon:test_radar_controller') {
        if (st.getBoolean('e1_triggered') && !st.getBoolean('e1_resolved')) {
          if (heldId === 'horizon:electromagnetic_rotor' || heldId === 'horizon:t1_signal_decoded_core') {
            if (resolveE1(server, player)) {
              event.cancel()
              return
            }
          }
        }
      }

      // 2) E3 / O2: 右键深空监听阵列核心控制器 (horizon:deep_space_listening_array)
      if (blockId === 'horizon:deep_space_listening_array') {
        if (st.getBoolean('o2_active') && heldId === 'create:wrench') {
          if (calibrateO2(server, player)) {
            event.cancel()
            return
          }
        }
        var proto = String(st.getString('e3_protocol') || '')
        if (st.getBoolean('e3_triggered') && proto === '') {
          if (heldId === 'horizon:t2_logic_core') {
            if (chooseE3(server, player, 'alpha')) {
              event.cancel()
              return
            }
          } else if (heldId === 'mekanism:elite_control_circuit') {
            if (chooseE3(server, player, 'beta')) {
              event.cancel()
              return
            }
          }
        }
      }
    } catch (err) {
      console.error('[horizon_event:rightClick] ' + formatErr(err))
    }
  })

  // ===========================================================================
  // 主循环：帧任务队列 + 里程碑轮询 + O2 动态驱动
  // ===========================================================================
  ServerEvents.tick(event => {
    tickCounter++
    var server = event.server

    // 1) 执行到期延时回调
    if (tickTasks.length > 0) {
      var remain = []
      for (var i = 0; i < tickTasks.length; i++) {
        var task = tickTasks[i]
        if (tickCounter >= task.runAt) {
          try {
            task.fn(server)
          } catch (err) {
            console.error('[horizon_event:tickTask] ' + formatErr(err))
          }
        } else {
          remain.push(task)
        }
      }
      tickTasks = remain
    }

    var st = getStore(server)
    if (!st.getBoolean('auto_enabled')) return

    var players = server.getPlayerList().getPlayers()
    if (!players || players.size() === 0) return

    // 2) 每 2 秒检查 E1 / E2 / E3 主线里程碑
    if (tickCounter % CONFIG.inventoryCheckInterval === 0) {
      for (var p = 0; p < players.size(); p++) {
        var pl = players.get(p)
        if (!pl) continue
        var pDim = String(pl.level.dimension)

        if (!st.getBoolean('e1_triggered') && countItem(pl, 'horizon:t1_mechanical_core') >= 1) {
          triggerE1(server, pl, false)
        }

        var residueCount = countItem(pl, 'horizon:atmospheric_noise_residue')
        if (!st.getBoolean('e2_triggered') && (countItem(pl, 'horizon:t2_logic_core') >= 1 || (pDim === 'minecraft:overworld' && residueCount >= 1))) {
          triggerE2(server, pl, false)
        }
        if (pDim === 'minecraft:overworld' && residueCount >= 3 && !st.getBoolean('e2_overworld_warned')) {
          st.putBoolean('e2_overworld_warned', true)
          pl.tell(Text.of('§6[HORIZON // 防呆提示] 你已在主世界积攒了 3 份大气阻尼残渣——主世界永远无法解出深空数据包，请前往 §b月球 (ad_astra:moon)§6 或 §b地球轨道§6 部署阵列！'))
        }

        if (!st.getBoolean('e3_triggered') && (pDim === 'ad_astra:moon' || pDim === 'ad_astra:earth_orbit') && countItem(pl, 'horizon:anomaly_signal_data') >= 4) {
          triggerE3(server, pl, false)
        }
      }
    }

    // 3) 每 10 秒检查 O2（巨构漂移）动态事件
    if (tickCounter % CONFIG.ambientCheckInterval === 0) {
      var proto = String(st.getString('e3_protocol') || '')
      var o2Cool = (proto === 'alpha') ? (CONFIG.o2CooldownTicks * 2) : CONFIG.o2CooldownTicks
      var o2Last = Number(st.getLong('o2_last_tick'))
      var o2LockUntil = Number(st.getLong('o2_lockphase_until'))

      if (!st.getBoolean('o2_active') && tickCounter >= o2LockUntil && (tickCounter - o2Last) >= o2Cool) {
        for (var j = 0; j < players.size(); j++) {
          var pl2 = players.get(j)
          var d2 = String(pl2.level.dimension)
          if ((d2 === 'ad_astra:moon' || d2 === 'ad_astra:earth_orbit') && Math.random() < CONFIG.o2TriggerChance) {
            triggerO2(server, pl2, false)
            break
          }
        }
      }
    }
  })

  // ===========================================================================
  // 指令注册：/horizon_event ...
  // ===========================================================================
  ServerEvents.commandRegistry(event => {
    var root = Commands.literal('horizon_event')

    // --- 所有玩家可用子命令 ---
    root.then(Commands.literal('status').executes(ctx => safeCommand(ctx, 'status', () => {
      var srv = ctx.source.server
      var st = getStore(srv)
      var proto = String(st.getString('e3_protocol') || '未签署')
      ctx.source.sendSuccess(Text.of(
        '§b[HORIZON-EVENT] 状态总览\n' +
        '§7自动触发：§f' + (st.getBoolean('auto_enabled') ? '开启' : '关闭') +
        ' §7| E1 残骸共振：§f' + (st.getBoolean('e1_resolved') ? '已解调' : (st.getBoolean('e1_triggered') ? '待解调' : '未触发')) +
        ' §7| E2 大气封锁：§f' + (st.getBoolean('e2_resolved') ? '已分析' : (st.getBoolean('e2_triggered') ? '待分析' : '未触发')) + '\n' +
        '§7E3 观测协议：§e' + proto +
        ' §7| O2 顶锅漂移：§f' + (st.getBoolean('o2_active') ? '§e偏移中（需扳手校准）' : '正常')
      ), false)
      return 1
    })))

    root.then(Commands.literal('resolve')
      .then(Commands.literal('e1').executes(ctx => safeCommand(ctx, 'resolve_e1', () => {
        var pl = resolveCallerPlayer(ctx)
        if (!pl) { ctx.source.sendFailure(Text.of('resolve e1 需由玩家执行')); return 0 }
        return resolveE1(ctx.source.server, pl) ? 1 : 0
      })))
      .then(Commands.literal('e2').executes(ctx => safeCommand(ctx, 'resolve_e2', () => {
        var pl = resolveCallerPlayer(ctx)
        if (!pl) { ctx.source.sendFailure(Text.of('resolve e2 需由玩家执行')); return 0 }
        return resolveE2(ctx.source.server, pl) ? 1 : 0
      })))
    )

    root.then(Commands.literal('choose')
      .then(Commands.literal('alpha').executes(ctx => safeCommand(ctx, 'choose_alpha', () => {
        var pl = resolveCallerPlayer(ctx)
        if (!pl) { ctx.source.sendFailure(Text.of('choose alpha 需由玩家执行')); return 0 }
        return chooseE3(ctx.source.server, pl, 'alpha') ? 1 : 0
      })))
      .then(Commands.literal('beta').executes(ctx => safeCommand(ctx, 'choose_beta', () => {
        var pl = resolveCallerPlayer(ctx)
        if (!pl) { ctx.source.sendFailure(Text.of('choose beta 需由玩家执行')); return 0 }
        return chooseE3(ctx.source.server, pl, 'beta') ? 1 : 0
      })))
    )

    root.then(Commands.literal('calibrate').executes(ctx => safeCommand(ctx, 'calibrate', () => {
      var pl = resolveCallerPlayer(ctx)
      if (!pl) { ctx.source.sendFailure(Text.of('calibrate 需由玩家执行')); return 0 }
      return calibrateO2(ctx.source.server, pl) ? 1 : 0
    })))

    // --- OP 2 调试与回归子命令 ---
    root.then(Commands.literal('trigger').requires(src => src.hasPermission(2))
      .then(Commands.literal('e1').executes(ctx => safeCommand(ctx, 'trigger_e1', () => {
        triggerE1(ctx.source.server, resolveCallerPlayer(ctx), true)
        ctx.source.sendSuccess(Text.of('§a[HORIZON-EVENT] 已手动触发 E1 残骸共振。'), false)
        return 1
      })))
      .then(Commands.literal('e2').executes(ctx => safeCommand(ctx, 'trigger_e2', () => {
        triggerE2(ctx.source.server, resolveCallerPlayer(ctx), true)
        ctx.source.sendSuccess(Text.of('§a[HORIZON-EVENT] 已手动触发 E2 基础物理封锁。'), false)
        return 1
      })))
      .then(Commands.literal('e3').executes(ctx => safeCommand(ctx, 'trigger_e3', () => {
        triggerE3(ctx.source.server, resolveCallerPlayer(ctx), true)
        ctx.source.sendSuccess(Text.of('§a[HORIZON-EVENT] 已手动触发 E3 观测协议抉择。'), false)
        return 1
      })))
      .then(Commands.literal('o2').executes(ctx => safeCommand(ctx, 'trigger_o2', () => {
        triggerO2(ctx.source.server, resolveCallerPlayer(ctx), true)
        ctx.source.sendSuccess(Text.of('§a[HORIZON-EVENT] 已手动触发 O2 顶锅方位角漂移。'), false)
        return 1
      })))
    )

    root.then(Commands.literal('toggle').requires(src => src.hasPermission(2)).executes(ctx => safeCommand(ctx, 'toggle', () => {
      var st = getStore(ctx.source.server)
      var next = !st.getBoolean('auto_enabled')
      st.putBoolean('auto_enabled', next)
      ctx.source.sendSuccess(Text.of('§b[HORIZON-EVENT] 自动事件触发已切换为：§e' + (next ? '开启' : '关闭')), false)
      return 1
    })))

    root.then(Commands.literal('reset').requires(src => src.hasPermission(2)).executes(ctx => safeCommand(ctx, 'reset', () => {
      var srv = ctx.source.server
      var st = getStore(srv)
      st.putBoolean('e1_triggered', false)
      st.putBoolean('e1_resolved', false)
      st.putBoolean('e2_triggered', false)
      st.putBoolean('e2_resolved', false)
      st.putBoolean('e2_overworld_warned', false)
      st.putBoolean('e3_triggered', false)
      st.putString('e3_protocol', '')
      st.putBoolean('o2_active', false)
      st.putLong('o2_last_tick', 0)
      st.putLong('o2_lockphase_until', 0)
      ctx.source.sendSuccess(Text.of('§a[HORIZON-EVENT] 已重置全部 4 项事件状态。'), false)
      return 1
    })))

    root.then(Commands.literal('selftest').requires(src => src.hasPermission(2)).executes(ctx => safeCommand(ctx, 'selftest', () => {
      var srv = ctx.source.server
      var st = getStore(srv)
      var e1Ok = triggerE1(srv, null, true) && st.getBoolean('e1_triggered')
      var e2Ok = triggerE2(srv, null, true) && st.getBoolean('e2_triggered')
      var e3Ok = triggerE3(srv, null, true) && st.getBoolean('e3_triggered')
      var o2Ok = triggerO2(srv, null, true) && st.getBoolean('o2_active')

      st.putBoolean('e1_triggered', false)
      st.putBoolean('e2_triggered', false)
      st.putBoolean('e3_triggered', false)
      st.putBoolean('o2_active', false)

      var allPass = Boolean(e1Ok && e2Ok && e3Ok && o2Ok)
      var summary = '[HORIZON-EVENT:SELFTEST] PASS=' + allPass +
        ' e1=' + e1Ok + ' e2=' + e2Ok + ' e3=' + e3Ok + ' o2=' + o2Ok
      console.info(summary)
      ctx.source.sendSuccess(Text.of((allPass ? '§a' : '§c') + summary), false)
      return allPass ? 1 : 0
    })))

    event.register(root)
  })
})()
