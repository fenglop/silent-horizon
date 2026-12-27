// =============================================================================
// Silent Horizon - 路线 3 首座巨构控制器（兼容 11x11 探针 + 45x53x45 分段完整版）
// =============================================================================
// 【游戏内运行指令（OP 2）】
//   /horizon_array build_full       在玩家前方一键拼接 2 段完整深空监听阵列 (45x53x45)
//   /horizon_array build_probe      在玩家前方一键搭出 11x11 最小素白盒探针
//   /horizon_array status           查看最近一次生成的阵列坐标状态
//   /horizon_array reset_cutscene   重置首次竣工过场标记，方便反复重播验收
//   /horizon_array selftest         无头 dev-server 全链路回归自检
//
// 【玩家交互行为】
//   - 右键中央仪式感方块 `horizon:array_activator`：
//     1) 自动识别当前是 11x11 探针（bearing +10）还是 45x53x45 完整分段阵列（bearing +25）；
//     2) 检查 11x11 核心区是否存在 MBD2 控制器；若有但未成型，拦截并给出终端报错；
//     3) 方案 B 自动补胶：清理顶部旧胶并生成精确包围盒 SuperGlueEntity 焊死整口雷达锅；
//     4) 解除隐蔽离合器红石锁并启动 MechanicalBearing 慢速旋转（完整巨构 1 RPM / 探针 2 RPM）；
//     5) 首次激活触发本地坐标 Story Cutscenes 环绕演出 + 实时粒子/音效（再次右键安全停机）。
//   - 潜行 + 右键 `horizon:array_activator`：仅补胶与切换旋转启停，不播过场。
// =============================================================================

(() => {
  var SuperGlueEntity = Java.loadClass('com.simibubi.create.content.contraptions.glue.SuperGlueEntity')
  var BlockPos = Java.loadClass('net.minecraft.core.BlockPos')
  var Commands = Java.loadClass('net.minecraft.commands.Commands')
  var ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')

  var ACTIVATOR_ID = 'horizon:array_activator'
  var BEARING_ID = 'create:mechanical_bearing'
  var MOTOR_ID = 'create:creative_motor'

  var PROBE_TEMPLATE = 'horizon:sh_route3_probe_11x11'
  var FULL_SEG1_TEMPLATE = 'horizon:sh_listening_array_seg1_base'
  var FULL_SEG2_TEMPLATE = 'horizon:sh_listening_array_seg2_dish'

  var CUTSCENE_PROBE = 'horizon:array_boot_test'
  var CUTSCENE_FULL = 'horizon:array_boot_full'

  // Both Probe and Full Base place horizon:array_activator at (cx, baseY+2, cz-3) relative to core floor reference (cx, baseY, cz)
  // (In Full Base 45x27x45: activator is at (22, 3, 19), so reference baseY = 1, bearing is at (22, 26, 22) => dy = +25!)
  var CENTER_DX = 0
  var CENTER_DY = -2
  var CENTER_DZ = 3

  var MODES = {
    probe: {
      rpm: 2,
      motorRel: { dx: 4, dy: 1, dz: 0 },
      lockRel: { dx: 4, dy: 2, dz: 1 },
      dishMinRel: { dx: -6, dy: 1, dz: -6 },
      dishMaxRel: { dx: 6, dy: 4, dz: 6 },
      cutscene: CUTSCENE_PROBE,
      cutsceneTicks: 132
    },
    full: {
      rpm: 1,
      motorRel: { dx: 6, dy: 1, dz: 0 },
      lockRel: { dx: 6, dy: 2, dz: 1 },
      // Dish seg2 (31x26x22) mounted at (cx-15, bearingY+1, cz-8) => spans x[-15..+15], y[+1..+26], z[-8..+13]
      dishMinRel: { dx: -15, dy: 1, dz: -8 },
      dishMaxRel: { dx: 15, dy: 26, dz: 13 },
      cutscene: CUTSCENE_FULL,
      cutsceneTicks: 184
    }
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
      return ctx.source.player || null
    } catch (e) {
      return null
    }
  }

  function runSilent(srv, cmd, warnOnZero) {
    var ok = srv.runCommandSilent(cmd)
    if (ok === 0 && warnOnZero !== false) {
      console.warn('[horizon_array] command returned 0: ' + cmd)
    }
    return ok
  }

  function safeCommand(ctx, label, fn) {
    try {
      return fn()
    } catch (err) {
      var msg = '[horizon_array:' + label + '] ' + formatErr(err)
      console.error(msg)
      try {
        ctx.source.sendFailure(Text.of('§c' + msg))
      } catch (e) {}
      return 0
    }
  }

  function getStore(srv) {
    var pd = srv.persistentData
    if (!pd.contains('horizon_array_probe')) {
      pd.put('horizon_array_probe', {})
    }
    return pd.getCompound('horizon_array_probe')
  }

  function keyForPos(dimId, x, y, z) {
    return dimId + '@' + x + ',' + y + ',' + z
  }

  function inspectNearbyMbd2Controller(lvl, cx, baseY, cz) {
    for (var dy = 1; dy <= 5; dy++) {
      for (var dx = -5; dx <= 5; dx++) {
        for (var dz = -5; dz <= 5; dz++) {
          var pos = new BlockPos(cx + dx, baseY + dy, cz + dz)
          var be = lvl.getBlockEntity(pos)
          if (!be) continue
          try {
            if (typeof be.getMetaMachine === 'function') {
              var mm = be.getMetaMachine()
              if (mm && typeof mm.isFormed === 'function' && typeof mm.getParts === 'function') {
                return {
                  found: true,
                  formed: Boolean(mm.isFormed()),
                  blockId: String(lvl.getBlock(cx + dx, baseY + dy, cz + dz).id),
                  pos: pos
                }
              }
            }
          } catch (e) {}
        }
      }
    }
    return { found: false, formed: true, blockId: null, pos: null }
  }

  function findBearingAndMode(lvl, cx, baseY, cz) {
    // Check full megastructure bearing first (y = baseY + 25), then probe (y = baseY + 10), then scan 6..34
    if (String(lvl.getBlock(cx, baseY + 25, cz).id) === BEARING_ID) {
      return { pos: new BlockPos(cx, baseY + 25, cz), modeName: 'full', cfg: MODES.full }
    }
    if (String(lvl.getBlock(cx, baseY + 10, cz).id) === BEARING_ID) {
      return { pos: new BlockPos(cx, baseY + 10, cz), modeName: 'probe', cfg: MODES.probe }
    }
    for (var dy = 6; dy <= 34; dy++) {
      if (String(lvl.getBlock(cx, baseY + dy, cz).id) === BEARING_ID) {
        var isFull = dy >= 18
        return { pos: new BlockPos(cx, baseY + dy, cz), modeName: isFull ? 'full' : 'probe', cfg: isFull ? MODES.full : MODES.probe }
      }
    }
    return null
  }

  function ensureSlowMotorSpeed(lvl, cx, baseY, cz, cfg) {
    var mx = cx + cfg.motorRel.dx
    var my = baseY + cfg.motorRel.dy
    var mz = cz + cfg.motorRel.dz
    if (String(lvl.getBlock(mx, my, mz).id) !== MOTOR_ID) return false
    var be = lvl.getBlockEntity(new BlockPos(mx, my, mz))
    if (!be) return false
    try {
      if (be.generatedSpeed && typeof be.generatedSpeed.setValue === 'function') {
        be.generatedSpeed.setValue(cfg.rpm)
        if (typeof be.updateGeneratedRotation === 'function') {
          be.updateGeneratedRotation()
        }
        return true
      }
    } catch (e) {
      console.warn('[horizon_array] failed to set motor RPM: ' + formatErr(e))
    }
    return false
  }

  function applyAutoSuperGlue(lvl, cx, bearingY, cz, cfg) {
    var minP = new BlockPos(cx + cfg.dishMinRel.dx, bearingY + cfg.dishMinRel.dy, cz + cfg.dishMinRel.dz)
    var maxP = new BlockPos(cx + cfg.dishMaxRel.dx, bearingY + cfg.dishMaxRel.dy, cz + cfg.dishMaxRel.dz)
    var aabb = SuperGlueEntity.span(minP, maxP)

    var removed = 0
    try {
      var glueClass = SuperGlueEntity.__javaObject__ || SuperGlueEntity
      var entities = lvl.getEntitiesOfClass(glueClass, aabb.inflate(0.5))
      for (var i = 0; i < entities.size(); i++) {
        entities.get(i).discard()
        removed++
      }
    } catch (e) {
      console.warn('[horizon_array] glue cleanup warning: ' + formatErr(e))
    }

    var glue = new SuperGlueEntity(lvl, aabb)
    lvl.addFreshEntity(glue)
    return { removed: removed, entity: glue, minP: minP, maxP: maxP }
  }

  function setDishRunning(srv, lvl, cx, baseY, cz, hit, shouldRun, pl) {
    var bearingPos = hit.pos
    var cfg = hit.cfg
    ensureSlowMotorSpeed(lvl, cx, baseY, cz, cfg)

    var lx = cx + cfg.lockRel.dx
    var ly = baseY + cfg.lockRel.dy
    var lz = cz + cfg.lockRel.dz
    var bearingBE = lvl.getBlockEntity(bearingPos)

    if (shouldRun) {
      var glueInfo = applyAutoSuperGlue(lvl, cx, bearingPos.y, cz, cfg)
      lvl.getBlock(lx, ly, lz).set('minecraft:polished_deepslate')
      srv.scheduleInTicks(3, () => {
        try {
          var be = lvl.getBlockEntity(bearingPos)
          if (be && typeof be.isRunning === 'function' && !be.isRunning() && typeof be.assemble === 'function') {
            be.assemble()
          }
        } catch (err) {
          console.error('[horizon_array] assemble callback failed: ' + formatErr(err))
        }
      })
      srv.scheduleInTicks(8, () => {
        try {
          var be = lvl.getBlockEntity(bearingPos)
          if (!be) return
          var running = Boolean(typeof be.isRunning === 'function' && be.isRunning())
          var spd = (typeof be.getSpeed === 'function') ? Number(be.getSpeed()) : 0
          if (!running && pl) {
            var ex = (typeof be.getLastAssemblyException === 'function') ? be.getLastAssemblyException() : null
            var exMsg = ex ? String(ex.component ? ex.component.getString() : ex) : ('speed=' + spd + ' (未收到转速或方块数超限)')
            pl.tell(Text.of('§c[HORIZON 轴承诊断] 顶锅未能起转：' + exMsg + ' | bearingSpeed=' + spd))
          }
        } catch (err) {
          console.warn('[horizon_array] post-check warning: ' + formatErr(err))
        }
      })
      return { ok: true, running: true, bearingPos: bearingPos, glueRemoved: glueInfo.removed }
    } else {
      lvl.getBlock(lx, ly, lz).set('minecraft:redstone_block')
      try {
        if (bearingBE && typeof bearingBE.isRunning === 'function' && bearingBE.isRunning() && typeof bearingBE.disassemble === 'function') {
          bearingBE.disassemble()
        }
      } catch (err) {
        console.warn('[horizon_array] disassemble warning: ' + formatErr(err))
      }
      return { ok: true, running: false, bearingPos: bearingPos, glueRemoved: 0 }
    }
  }

  function spawnActivationEffects(srv, dimId, cx, baseY, cz, isFull) {
    var steps = isFull ? [0, 12, 26, 42, 60, 80, 102, 126, 150] : [0, 10, 22, 36, 52, 70, 92, 114]
    var topY = isFull ? (baseY + 26.5) : (baseY + 10.5)
    var yStep = isFull ? 3.1 : 1.15
    var spread = isFull ? 6.0 : 3.5
    for (var sIdx = 0; sIdx < steps.length; sIdx++) {
      (function (tick, idx) {
        srv.scheduleInTicks(tick, () => {
          try {
            var yRing = baseY + 2 + idx * yStep
            runSilent(srv, 'execute in ' + dimId + ' run particle minecraft:end_rod ' + (cx + 0.5) + ' ' + yRing.toFixed(1) + ' ' + (cz + 0.5) + ' ' + spread + ' 0.6 ' + spread + ' 0.04 55 force', false)
            runSilent(srv, 'execute in ' + dimId + ' run particle minecraft:electric_spark ' + (cx + 0.5) + ' ' + topY.toFixed(1) + ' ' + (cz + 0.5) + ' ' + (spread + 1.5) + ' 1.2 ' + (spread + 1.5) + ' 0.06 42 force', false)
            if (idx === 0) {
              runSilent(srv, 'execute in ' + dimId + ' run playsound minecraft:block.beacon.activate block @a ' + cx + ' ' + (baseY + 4) + ' ' + cz + ' 1.8 0.8', false)
            } else if (idx === 3) {
              runSilent(srv, 'execute in ' + dimId + ' run playsound minecraft:block.beacon.power_select block @a ' + cx + ' ' + (baseY + 12) + ' ' + cz + ' 1.6 1.05', false)
            }
          } catch (err) {
            console.error('[horizon_array] particle tick error: ' + formatErr(err))
          }
        })
      })(steps[sIdx], sIdx)
    }
  }

  function playInaugurationCutscene(srv, pl, dimId, cx, baseY, cz, cfg) {
    var pname = getPlayerName(pl)
    if (!pname) return false
    var wasCreative = pl.isCreative()
    var origMode = wasCreative ? 'creative' : 'survival'

    if (!wasCreative) {
      runSilent(srv, 'gamemode creative ' + pname, true)
    }
    var invisSec = Math.ceil(cfg.cutsceneTicks / 20) + 2
    runSilent(srv, 'effect give ' + pname + ' minecraft:invisibility ' + invisSec + ' 0 true', true)
    var ok = runSilent(srv, 'execute in ' + dimId + ' run cutscene play ' + pname + ' ' + cfg.cutscene + ' ' + cx + ' ' + (baseY + 2) + ' ' + cz, true)

    srv.scheduleInTicks(cfg.cutsceneTicks, () => {
      try {
        runSilent(srv, 'effect clear ' + pname + ' minecraft:invisibility', false)
        if (origMode !== 'creative') {
          runSilent(srv, 'gamemode ' + origMode + ' ' + pname, false)
        }
      } catch (err) {
        console.error('[horizon_array] cutscene restore error: ' + formatErr(err))
      }
    })
    return ok !== 0
  }

  // ===========================================================================
  // Standalone Activator Block Right-Click Handler
  // ===========================================================================
  BlockEvents.rightClicked(ACTIVATOR_ID, event => {
    var shouldCancel = false
    try {
      if (String(event.hand) !== 'MAIN_HAND') return
      var pl = event.player
      var lvl = event.level
      var srv = event.server
      if (!pl || !lvl || !srv || lvl.isClientSide()) return

      var bp = event.block.pos
      var cx = bp.x + CENTER_DX
      var baseY = bp.y + CENTER_DY
      var cz = bp.z + CENTER_DZ
      var dimId = String(lvl.dimension)

      // 1) Check MBD2 controller if placed in the 11x11 core zone
      var mbd = inspectNearbyMbd2Controller(lvl, cx, baseY, cz)
      if (mbd.found && !mbd.formed) {
        pl.tell(Text.of('§c[HORIZON] 核心区多方块未成型（检测到 ' + mbd.blockId + '），无法执行阵列激活。'))
        runSilent(srv, 'execute in ' + dimId + ' run playsound minecraft:block.note_block.bass block ' + getPlayerName(pl) + ' ' + bp.x + ' ' + bp.y + ' ' + bp.z + ' 1.0 0.5', false)
        shouldCancel = true
      } else {
        // 2) Auto-detect Full Megastructure vs 11x11 Probe
        var hit = findBearingAndMode(lvl, cx, baseY, cz)
        if (!hit) {
          pl.tell(Text.of('§e[HORIZON] 未在中心柱上方检测到 create:mechanical_bearing（请先使用 /horizon_array build_full 或 build_probe）。'))
          shouldCancel = true
        } else {
          var bearingBE = lvl.getBlockEntity(hit.pos)
          var currentlyRunning = Boolean(bearingBE && typeof bearingBE.isRunning === 'function' && bearingBE.isRunning())
          var nextRun = !currentlyRunning

          var res = setDishRunning(srv, lvl, cx, baseY, cz, hit, nextRun, pl)
          if (!res.ok) {
            pl.tell(Text.of('§c[HORIZON] 阵列启动失败：' + res.reason))
            shouldCancel = true
          } else {
            var store = getStore(srv)
            var posKey = keyForPos(dimId, cx, baseY, cz)
            var alreadyPlayed = store.getBoolean('cutscene_' + posKey)
            var isSneaking = Boolean(pl.isCrouching && pl.isCrouching())

            if (nextRun) {
              var modeTag = (hit.modeName === 'full') ? '完整分段阵列(1 RPM)' : '11x11探针(2 RPM)'
              var coreTag = mbd.found ? ('MBD2已成型(' + mbd.blockId + ')') : '无MBD2控制器直测模式'
              var dimWarn = (dimId === 'minecraft:overworld')
                ? ' §6[主世界大气阻尼提示]'
                : ' §b[低大气干扰确认]'
              pl.tell(Text.of('§b[HORIZON] ' + modeTag + ' 启动 · 自动补胶焊合完成 · ' + coreTag + dimWarn))
              spawnActivationEffects(srv, dimId, cx, baseY, cz, hit.modeName === 'full')

              if (!alreadyPlayed && !isSneaking) {
                store.putBoolean('cutscene_' + posKey, true)
                store.putString('last_pos_key', posKey)
                playInaugurationCutscene(srv, pl, dimId, cx, baseY, cz, hit.cfg)
              }
            } else {
              pl.tell(Text.of('§7[HORIZON] 深空监听阵列已安全停机，顶部抛物面已归位锁定。'))
              runSilent(srv, 'execute in ' + dimId + ' run playsound minecraft:block.beacon.deactivate block @a ' + cx + ' ' + (baseY + 4) + ' ' + cz + ' 1.2 0.8', false)
            }
            shouldCancel = true
          }
        }
      }
    } catch (err) {
      console.error('[horizon_array:rightClick] ' + formatErr(err))
    }
    if (shouldCancel) event.cancel()
  })

  // ===========================================================================
  // OP Utility & Headless Selftest Commands: /horizon_array ...
  // ===========================================================================
  ServerEvents.commandRegistry(event => {
    var root = Commands.literal('horizon_array').requires(src => src.hasPermission(2))

    root.then(Commands.literal('build_full').executes(ctx => safeCommand(ctx, 'build_full', () => {
      var pl = resolveCallerPlayer(ctx)
      var srv = ctx.source.server
      if (!pl) {
        ctx.source.sendFailure(Text.of('build_full 需由游戏内玩家执行'))
        return 0
      }
      var lvl = pl.level
      var dimId = String(lvl.dimension)
      // Place 45x53x45 megastructure cleanly 6 blocks in front (+Z) of player so entrance (-Z) faces player!
      var bx = Math.floor(pl.x) - 22
      var by = Math.floor(pl.y)
      var bz = Math.floor(pl.z) + 6

      // Clear air in 2 horizontal bands (each <= 32,768 blocks!)
      runSilent(srv, 'execute in ' + dimId + ' run fill ' + (bx - 1) + ' ' + by + ' ' + (bz - 1) + ' ' + (bx + 45) + ' ' + (by + 13) + ' ' + (bz + 45) + ' minecraft:air', false)
      runSilent(srv, 'execute in ' + dimId + ' run fill ' + (bx - 1) + ' ' + (by + 14) + ' ' + (bz - 1) + ' ' + (bx + 45) + ' ' + (by + 27) + ' ' + (bz + 45) + ' minecraft:air', false)
      runSilent(srv, 'execute in ' + dimId + ' run fill ' + (bx + 5) + ' ' + (by + 27) + ' ' + (bz + 12) + ' ' + (bx + 40) + ' ' + (by + 54) + ' ' + (bz + 38) + ' minecraft:air', false)

      var ok1 = runSilent(srv, 'execute in ' + dimId + ' run place template ' + FULL_SEG1_TEMPLATE + ' ' + bx + ' ' + by + ' ' + bz, true)
      var ok2 = runSilent(srv, 'execute in ' + dimId + ' run place template ' + FULL_SEG2_TEMPLATE + ' ' + (bx + 7) + ' ' + (by + 27) + ' ' + (bz + 14), true)
      if (ok1 === 0 || ok2 === 0) {
        ctx.source.sendFailure(Text.of('§c分段模板放置失败: seg1=' + ok1 + ' seg2=' + ok2))
        return 0
      }

      var cx = bx + 22
      var cz = bz + 22
      var refBaseY = by + 1
      srv.scheduleInTicks(2, () => {
        try {
          ensureSlowMotorSpeed(lvl, cx, refBaseY, cz, MODES.full)
        } catch (err) {
          console.error('[horizon_array:build_full] motor init failed: ' + formatErr(err))
        }
      })

      var store = getStore(srv)
      store.putString('last_probe', 'FULL:' + dimId + '@' + cx + ',' + refBaseY + ',' + cz)
      ctx.source.sendSuccess(Text.of(
        '§a[HORIZON] 已拼接 2 段完整深空监听阵列 (45×53×45)！正门朝向你！\n' +
        '§7走过气密门进入 11×11 核心厅，右键中央激活终端 (' + cx + ', ' + (by + 3) + ', ' + (cz - 3) + ') 即可自动补胶启动 31 格旋转雷达锅 + 9s 全景演出！'
      ), false)
      return 1
    })))

    root.then(Commands.literal('build_probe').executes(ctx => safeCommand(ctx, 'build_probe', () => {
      var pl = resolveCallerPlayer(ctx)
      var srv = ctx.source.server
      if (!pl) {
        ctx.source.sendFailure(Text.of('build_probe 需由游戏内玩家执行'))
        return 0
      }
      var lvl = pl.level
      var dimId = String(lvl.dimension)
      var bx = Math.floor(pl.x) + 4
      var by = Math.floor(pl.y)
      var bz = Math.floor(pl.z) - 5

      runSilent(srv, 'execute in ' + dimId + ' run fill ' + (bx - 2) + ' ' + by + ' ' + (bz - 2) + ' ' + (bx + 14) + ' ' + (by + 17) + ' ' + (bz + 14) + ' minecraft:air', false)
      var placed = runSilent(srv, 'execute in ' + dimId + ' run place template ' + PROBE_TEMPLATE + ' ' + bx + ' ' + by + ' ' + bz, true)
      if (placed === 0) {
        ctx.source.sendFailure(Text.of('§c模板放置失败：' + PROBE_TEMPLATE))
        return 0
      }

      var cx = bx + 6
      var cz = bz + 6
      srv.scheduleInTicks(2, () => {
        try {
          ensureSlowMotorSpeed(lvl, cx, by, cz, MODES.probe)
        } catch (err) {
          console.error('[horizon_array:build_probe] motor init failed: ' + formatErr(err))
        }
      })

      var store = getStore(srv)
      store.putString('last_probe', 'PROBE:' + dimId + '@' + cx + ',' + by + ',' + cz)
      ctx.source.sendSuccess(Text.of(
        '§a[HORIZON] 已在 (' + bx + ', ' + by + ', ' + bz + ') 生成 11×11 路线 3 最小实机探针！'
      ), false)
      return 1
    })))

    root.then(Commands.literal('reset_cutscene').executes(ctx => safeCommand(ctx, 'reset_cutscene', () => {
      var store = getStore(ctx.source.server)
      var keys = store.getAllKeys()
      var toRemove = []
      keys.forEach(k => {
        if (String(k).startsWith('cutscene_')) toRemove.push(String(k))
      })
      for (var i = 0; i < toRemove.length; i++) {
        store.remove(toRemove[i])
      }
      ctx.source.sendSuccess(Text.of('§a[HORIZON] 已重置 ' + toRemove.length + ' 条竣工演出记录，下次右键激活器将重新播放过场。'), false)
      return 1
    })))

    root.then(Commands.literal('status').executes(ctx => safeCommand(ctx, 'status', () => {
      var store = getStore(ctx.source.server)
      var last = store.getString('last_probe') || '(未生成)'
      ctx.source.sendSuccess(Text.of('§b[HORIZON] 最近阵列: ' + last + ' | 激活方块: ' + ACTIVATOR_ID), false)
      return 1
    })))

    root.then(Commands.literal('selftest').executes(ctx => safeCommand(ctx, 'selftest', () => {
      var srv = ctx.source.server
      var overworld = srv.overworld()
      var sm = srv.getStructureManager()
      var okProbe = sm.get(new ResourceLocation('horizon', 'sh_route3_probe_11x11')).isPresent()
      var okSeg1 = sm.get(new ResourceLocation('horizon', 'sh_listening_array_seg1_base')).isPresent()
      var okSeg2 = sm.get(new ResourceLocation('horizon', 'sh_listening_array_seg2_dish')).isPresent()
      // Live runtime test of full-size dish SuperGlue (31x26x22) spawn + cleanup
      var g1 = applyAutoSuperGlue(overworld, 0, 220, 0, MODES.full)
      var g2 = applyAutoSuperGlue(overworld, 0, 220, 0, MODES.full)
      var glueCleanupOk = g2.removed >= 1
      if (g2.entity) g2.entity.discard()
      var mbdCheck = inspectNearbyMbd2Controller(overworld, 0, 200, 0)
      var msg = '[HORIZON_ARRAY_SELFTEST] probe=' + okProbe + ' seg1=' + okSeg1 + ' seg2=' + okSeg2 + ' fullGlueCleanup=' + glueCleanupOk + ' mbdScan=' + (mbdCheck != null)
      console.info(msg)
      ctx.source.sendSuccess(Text.of('§a' + msg), false)
      return (okProbe && okSeg1 && okSeg2 && glueCleanupOk) ? 1 : 0
    })))

    event.register(root)
  })
})()
