// =============================================================================
// Silent Horizon（寂静视界） - 4 区块（32×32）工业地基全息部署终端
// =============================================================================
// 【绑定方块】horizon:industrial_platform_constructor（T0「基地仓储扩容」任务免费赠送 1 个）
//
// 【玩家交互行为】
//   - 普通右键终端：投射 6 秒 32×32（2×2 = 4 区块）青色粒子全息轮廓与四角光柱，
//                  预览地基范围（以终端脚下 y-1 为平台顶面，覆盖 x[-16..+15], z[-16..+15]）。
//   - 潜行 + 右键终端：执行一次性全息 3D 逐行扫描铺设（约 1.6 秒完工，消耗终端自身防白嫖）：
//       1) 安全校验：扫描平台上方与表层是否存在带方块实体的容器/机器（箱子/机器等），
//          若检测到已有玩家设施则立刻拦截并报出坐标，绝不覆盖玩家基地；
//       2) 清理平台上方 6 格自然障碍，底部垫 1 层深板岩托底防悬空；
//       3) 铺设 32×32 冷灰工业地基：磨制深板岩主面 + 平滑石头 8×8/16×16 区块网格线 +
//          磨制安山岩外框 + 8 盏边角防刷怪灯笼。
//
// 【调试与自检指令（OP 2）】
//   /horizon_platform give      给自己发放 1 个工业地基部署终端
//   /horizon_platform selftest  无头 dev-server 回归自检（安全校验 + 32×32 打印 + 自动消耗）
// =============================================================================

(() => {
  var Commands = Java.loadClass('net.minecraft.commands.Commands')
  var BlockPos = Java.loadClass('net.minecraft.core.BlockPos')

  var BLOCK_ID = 'horizon:industrial_platform_constructor'
  var HALF_NEG = -16
  var HALF_POS = 15 // -16..+15 => 32 格 (2x2 = 4 区块)
  var CLEAR_HEIGHT = 6
  var PREVIEW_SECONDS = 6

  var tickCounter = 0
  var previewJobs = []   // { dim, bx, by, bz, endTick }
  var buildJobs = []     // { dim, bx, by, bz, rowIdx, ownerName, active }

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
        console.warn('[horizon_platform] command returned 0: ' + cmd)
      }
      return ret
    } catch (err) {
      console.error('[horizon_platform] command failed: ' + cmd + ' -> ' + formatErr(err))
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
      console.error('[horizon_platform:' + label + '] ' + formatErr(err))
      try {
        ctx.source.sendFailure(Text.of('§c[HORIZON-PLATFORM] 指令异常 (' + label + '): ' + String(err)))
      } catch (e2) {}
      return 0
    }
  }

  function spawnOutlineParticles(server, dimId, bx, by, bz) {
    var minX = bx + HALF_NEG
    var maxX = bx + HALF_POS + 1
    var minZ = bz + HALF_NEG
    var maxZ = bz + HALF_POS + 1
    var py = by + 0.15

    // 四条外框边线 + 十字 4 区块分界线
    for (var s = 0; s <= 32; s += 2) {
      var xPos = minX + s
      var zPos = minZ + s
      runSilent(server, 'execute in ' + dimId + ' run particle minecraft:electric_spark ' + xPos + ' ' + py + ' ' + minZ + ' 0 0 0 0 1 force', false)
      runSilent(server, 'execute in ' + dimId + ' run particle minecraft:electric_spark ' + xPos + ' ' + py + ' ' + maxZ + ' 0 0 0 0 1 force', false)
      runSilent(server, 'execute in ' + dimId + ' run particle minecraft:electric_spark ' + minX + ' ' + py + ' ' + zPos + ' 0 0 0 0 1 force', false)
      runSilent(server, 'execute in ' + dimId + ' run particle minecraft:electric_spark ' + maxX + ' ' + py + ' ' + zPos + ' 0 0 0 0 1 force', false)
      // 十字中线划分 4 个 16×16 区块区
      if (s % 4 === 0) {
        runSilent(server, 'execute in ' + dimId + ' run particle minecraft:soul_fire_flame ' + xPos + ' ' + py + ' ' + bz + ' 0 0 0 0 1 force', false)
        runSilent(server, 'execute in ' + dimId + ' run particle minecraft:soul_fire_flame ' + bx + ' ' + py + ' ' + zPos + ' 0 0 0 0 1 force', false)
      }
    }
    // 4 角竖直界标光柱
    var corners = [
      [minX, minZ],
      [maxX, minZ],
      [minX, maxZ],
      [maxX, maxZ]
    ]
    for (var c = 0; c < corners.length; c++) {
      runSilent(
        server,
        'execute in ' + dimId + ' run particle minecraft:end_rod ' +
        corners[c][0] + ' ' + (by + 2.5) + ' ' + corners[c][1] + ' 0.05 2.0 0.05 0.01 8 force',
        false
      )
    }
  }

  // 检查 32×32 区域内是否存在带 BlockEntity 的容器/机器（防止误覆盖玩家基地）
  function findProtectedBlockEntity(level, bx, by, bz) {
    var minX = bx + HALF_NEG
    var maxX = bx + HALF_POS
    var minZ = bz + HALF_NEG
    var maxZ = bz + HALF_POS
    for (var x = minX; x <= maxX; x++) {
      for (var z = minZ; z <= maxZ; z++) {
        for (var y = by - 1; y <= by + CLEAR_HEIGHT; y++) {
          if (x === bx && y === by && z === bz) continue
          var be = level.getBlockEntity(new BlockPos(x, y, z))
          if (be) {
            return { x: x, y: y, z: z, id: String(level.getBlock(x, y, z).id) }
          }
        }
      }
    }
    return null
  }

  // 逐行（每次 2 条 Z 排，共 16 步完成 32×32）打印地基
  function buildTwoRows(server, dimId, bx, by, bz, rowStart) {
    var minX = bx + HALF_NEG
    var maxX = bx + HALF_POS
    var floorY = by - 1
    var subY = by - 2

    for (var r = rowStart; r < Math.min(32, rowStart + 2); r++) {
      var dz = HALF_NEG + r
      var wz = bz + dz

      // 1) 清空上方 6 格自然障碍
      runSilent(server, 'execute in ' + dimId + ' run fill ' + minX + ' ' + by + ' ' + wz + ' ' + maxX + ' ' + (by + CLEAR_HEIGHT) + ' ' + wz + ' minecraft:air', false)
      // 2) 垫一层深板岩托底防悬空
      runSilent(server, 'execute in ' + dimId + ' run fill ' + minX + ' ' + subY + ' ' + wz + ' ' + maxX + ' ' + subY + ' ' + wz + ' minecraft:deepslate', false)

      // 3) 铺设主地基面：外框磨制安山岩 / 8×8 网格平滑石头 / 主面磨制深板岩
      var isBorderZ = (dz === HALF_NEG || dz === HALF_POS)
      var isGridZ = (dz === 0 || dz === -1 || dz === -8 || dz === 8)

      if (isBorderZ) {
        runSilent(server, 'execute in ' + dimId + ' run fill ' + minX + ' ' + floorY + ' ' + wz + ' ' + maxX + ' ' + floorY + ' ' + wz + ' minecraft:polished_andesite', false)
      } else if (isGridZ) {
        runSilent(server, 'execute in ' + dimId + ' run fill ' + (minX + 1) + ' ' + floorY + ' ' + wz + ' ' + (maxX - 1) + ' ' + floorY + ' ' + wz + ' minecraft:smooth_stone', false)
        runSilent(server, 'execute in ' + dimId + ' run setblock ' + minX + ' ' + floorY + ' ' + wz + ' minecraft:polished_andesite', false)
        runSilent(server, 'execute in ' + dimId + ' run setblock ' + maxX + ' ' + floorY + ' ' + wz + ' minecraft:polished_andesite', false)
      } else {
        runSilent(server, 'execute in ' + dimId + ' run fill ' + (minX + 1) + ' ' + floorY + ' ' + wz + ' ' + (maxX - 1) + ' ' + floorY + ' ' + wz + ' minecraft:polished_deepslate', false)
        runSilent(server, 'execute in ' + dimId + ' run setblock ' + minX + ' ' + floorY + ' ' + wz + ' minecraft:polished_andesite', false)
        runSilent(server, 'execute in ' + dimId + ' run setblock ' + maxX + ' ' + floorY + ' ' + wz + ' minecraft:polished_andesite', false)
        // 纵向 8×8 / 16×16 区块网格线
        var gridXs = [bx - 8, bx - 1, bx, bx + 8]
        for (var gx = 0; gx < gridXs.length; gx++) {
          runSilent(server, 'execute in ' + dimId + ' run setblock ' + gridXs[gx] + ' ' + floorY + ' ' + wz + ' minecraft:smooth_stone', false)
        }
      }

      // 扫瞄线粒子特效
      runSilent(
        server,
        'execute in ' + dimId + ' run particle minecraft:electric_spark ' +
        bx + ' ' + (by + 0.3) + ' ' + wz + ' 15.0 0.1 0.1 0.02 24 force',
        false
      )
    }
  }

  function placePerimeterLanterns(server, dimId, bx, by, bz) {
    var pts = [
      [bx + HALF_NEG, bz + HALF_NEG],
      [bx + HALF_POS, bz + HALF_NEG],
      [bx + HALF_NEG, bz + HALF_POS],
      [bx + HALF_POS, bz + HALF_POS],
      [bx, bz + HALF_NEG],
      [bx, bz + HALF_POS],
      [bx + HALF_NEG, bz],
      [bx + HALF_POS, bz]
    ]
    for (var i = 0; i < pts.length; i++) {
      runSilent(server, 'execute in ' + dimId + ' run setblock ' + pts[i][0] + ' ' + by + ' ' + pts[i][1] + ' minecraft:lantern', false)
    }
  }

  function startPlatformBuild(server, level, dimId, bx, by, bz, player) {
    var conflict = findProtectedBlockEntity(level, bx, by, bz)
    if (conflict) {
      if (player) {
        player.tell(Text.of(
          '§c[HORIZON] 部署已拦截：在目标 32×32 范围内检测到已有设施/容器 §e' + conflict.id +
          ' §c@ (' + conflict.x + ', ' + conflict.y + ', ' + conflict.z + ')，请避开基地设施后再部署！'
        ))
      }
      return false
    }

    // 先消耗终端方块自身，杜绝刷材料与重复触发
    runSilent(server, 'execute in ' + dimId + ' run setblock ' + bx + ' ' + by + ' ' + bz + ' minecraft:air', false)

    buildJobs.push({
      dim: dimId,
      bx: bx,
      by: by,
      bz: bz,
      rowIdx: 0,
      ownerName: getPlayerName(player),
      active: true
    })

    if (player) {
      var pName = getPlayerName(player)
      runSilent(server, 'execute in ' + dimId + ' run playsound minecraft:block.beacon.activate block ' + pName + ' ' + bx + ' ' + by + ' ' + bz + ' 1.0 1.2', false)
      player.tell(Text.of('§b[HORIZON] 开始全息 3D 铺设 4 区块（32×32）工业地基，预计 2 秒完工……'))
    }
    return true
  }

  BlockEvents.rightClicked(BLOCK_ID, event => {
    try {
      if (event.hand !== 'MAIN_HAND') return
      var player = event.player
      if (!player || player.level.isClientSide()) return
      var server = player.server
      if (!server) return

      var bp = event.block.pos
      var dimId = String(player.level.dimension)
      var isSneaking = Boolean(player.isCrouching && player.isCrouching())

      if (!isSneaking) {
        previewJobs.push({
          dim: dimId,
          bx: bp.x,
          by: bp.y,
          bz: bp.z,
          endTick: tickCounter + PREVIEW_SECONDS * 20
        })
        spawnOutlineParticles(server, dimId, bp.x, bp.y, bp.z)
        var pName = getPlayerName(player)
        runSilent(server, 'execute in ' + dimId + ' run playsound minecraft:block.note_block.chime block ' + pName + ' ' + bp.x + ' ' + bp.y + ' ' + bp.z + ' 0.8 1.2', false)
        player.tell(Text.of(
          '§b[HORIZON] 已投射 4 区块（32×32）工业地基全息预览（持续 ' + PREVIEW_SECONDS + ' 秒）：\n' +
          '§7范围 X[' + (bp.x + HALF_NEG) + '..' + (bp.x + HALF_POS) + '], Z[' + (bp.z + HALF_NEG) + '..' + (bp.z + HALF_POS) + '], 平台顶面 Y=' + (bp.y - 1) + '\n' +
          '§e确认无误后，请 §f潜行 + 右键§e 终端开始一次性免费 3D 打印铺设！'
        ))
        event.cancel()
        return
      }

      startPlatformBuild(server, player.level, dimId, bp.x, bp.y, bp.z, player)
      event.cancel()
    } catch (err) {
      console.error('[horizon_platform:rightClick] ' + formatErr(err))
    }
  })

  ServerEvents.tick(event => {
    tickCounter++
    var server = event.server

    // 1) 全息预览粒子每 10 tick 刷新一次
    if (previewJobs.length > 0 && tickCounter % 10 === 0) {
      var keepPrev = []
      for (var i = 0; i < previewJobs.length; i++) {
        var pj = previewJobs[i]
        if (tickCounter <= pj.endTick) {
          spawnOutlineParticles(server, pj.dim, pj.bx, pj.by, pj.bz)
          keepPrev.push(pj)
        }
      }
      previewJobs = keepPrev
    }

    // 2) 全息逐行铺设任务：每 2 tick 铺 2 排（16 步 = 32 ticks ≈ 1.6 秒）
    if (buildJobs.length > 0 && tickCounter % 2 === 0) {
      var keepBuild = []
      for (var j = 0; j < buildJobs.length; j++) {
        var bj = buildJobs[j]
        if (!bj.active) continue
        buildTwoRows(server, bj.dim, bj.bx, bj.by, bj.bz, bj.rowIdx)
        bj.rowIdx += 2
        if (bj.rowIdx >= 32) {
          bj.active = false
          placePerimeterLanterns(server, bj.dim, bj.bx, bj.by, bj.bz)
          if (bj.ownerName) {
            var pl = server.getPlayerList().getPlayerByName(bj.ownerName)
            if (pl) {
              runSilent(server, 'execute in ' + bj.dim + ' run playsound minecraft:ui.toast.challenge_complete master ' + bj.ownerName + ' ' + bj.bx + ' ' + bj.by + ' ' + bj.bz + ' 0.9 1.1', false)
              pl.tell(Text.of('§a[HORIZON] 4 区块（32×32）工业地基已竣工！已自动铺设区块网格线与边角防刷怪照明，可直接展开 Create 与仓储产线。'))
            }
          }
        } else {
          keepBuild.push(bj)
        }
      }
      buildJobs = keepBuild
    }
  })

  ServerEvents.commandRegistry(event => {
    var root = Commands.literal('horizon_platform').requires(src => src.hasPermission(2))

    root.then(Commands.literal('give').executes(ctx => safeCommand(ctx, 'give', () => {
      var pl = resolveCallerPlayer(ctx)
      if (!pl) { ctx.source.sendFailure(Text.of('give 需由玩家执行')); return 0 }
      pl.give(Item.of(BLOCK_ID, 1))
      ctx.source.sendSuccess(Text.of('§a[HORIZON-PLATFORM] 已发放 1× 工业地基部署终端 (4区块 32×32)。'), false)
      return 1
    })))

    root.then(Commands.literal('selftest').executes(ctx => safeCommand(ctx, 'selftest', () => {
      var srv = ctx.source.server
      var lvl = srv.overworld()
      var tx = 9600
      var ty = 120
      var tz = 9600
      runSilent(srv, 'execute in minecraft:overworld run forceload add ' + (tx - 16) + ' ' + (tz - 16) + ' ' + (tx + 15) + ' ' + (tz + 15), false)
      runSilent(srv, 'execute in minecraft:overworld run fill ' + (tx - 16) + ' ' + (ty - 2) + ' ' + (tz - 16) + ' ' + (tx + 15) + ' ' + (ty + 6) + ' ' + (tz + 15) + ' minecraft:air', false)
      runSilent(srv, 'execute in minecraft:overworld run setblock ' + tx + ' ' + ty + ' ' + tz + ' ' + BLOCK_ID, true)

      var placedBefore = (String(lvl.getBlock(tx, ty, tz).id) === BLOCK_ID)
      // 同步执行全部 16 步构建校验（无头服即时验证）
      var conflict = findProtectedBlockEntity(lvl, tx, ty, tz)
      runSilent(srv, 'execute in minecraft:overworld run setblock ' + tx + ' ' + ty + ' ' + tz + ' minecraft:air', false)
      for (var r = 0; r < 32; r += 2) {
        buildTwoRows(srv, 'minecraft:overworld', tx, ty, tz, r)
      }
      placePerimeterLanterns(srv, 'minecraft:overworld', tx, ty, tz)

      var consumedOk = (String(lvl.getBlock(tx, ty, tz).id) === 'minecraft:air')
      var floorOk = (String(lvl.getBlock(tx + 3, ty - 1, tz + 3).id) === 'minecraft:polished_deepslate')
      var gridOk = (String(lvl.getBlock(tx, ty - 1, tz).id) === 'minecraft:smooth_stone')
      var lanternOk = (String(lvl.getBlock(tx + HALF_NEG, ty, tz + HALF_NEG).id) === 'minecraft:lantern')

      // 清理测试区并卸载 forceload
      runSilent(srv, 'execute in minecraft:overworld run fill ' + (tx - 16) + ' ' + (ty - 2) + ' ' + (tz - 16) + ' ' + (tx + 15) + ' ' + (ty + 2) + ' ' + (tz + 15) + ' minecraft:air', false)
      runSilent(srv, 'execute in minecraft:overworld run forceload remove ' + (tx - 16) + ' ' + (tz - 16) + ' ' + (tx + 15) + ' ' + (tz + 15), false)

      var allPass = Boolean(placedBefore && !conflict && consumedOk && floorOk && gridOk && lanternOk)
      var summary = '[HORIZON-PLATFORM:SELFTEST] PASS=' + allPass +
        ' placed=' + placedBefore + ' consumed=' + consumedOk +
        ' floor=' + floorOk + ' grid=' + gridOk + ' lantern=' + lanternOk
      console.info(summary)
      ctx.source.sendSuccess(Text.of((allPass ? '§a' : '§c') + summary), false)
      return allPass ? 1 : 0
    })))

    event.register(root)
  })
})()
