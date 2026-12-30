// =============================================================================
// Silent Horizon（寂静视界） - 空间裂隙「撕裂 -> 传送门 -> 破门脉冲 -> 坍缩」VFX 演出引擎
// =============================================================================
// 【用途与设计边界】
//   - 0 新 Mod：基于 MC 1.20.1 原生 item_display / block_display 客户端插值动画（60+ FPS）
//     + structure_void CustomModelData（90101~90103，F3+T 热重载无需重启）
//     + 严格二值 alpha（0/255）防 Oculus 光影半透明深度穿帮
//     + 沿门框椭圆精准采样的 dust_color_transition / reverse_portal / electric_spark / sonic_boom 粒子。
//   - 安全限制：绝不破坏或修改任何世界方块；所有特效实体统一打标 horizon_rift_vfx，
//     结束/重试/清场自动 kill，确保零实体残留。
//
// 【运行与调试指令（OP 2）】
//   /horizon_rift_vfx preview   在玩家正前方 ~8 格完整演示 10.5 秒四阶段演出（不刷怪、不扣血）：
//                               [1/4] 猩红细缝征兆 (0.0s-1.5s)
//                               [2/4] 强行撕裂扩张成深渊暗红传送门 (1.5s-4.5s)
//                               [3/4] 维持旋转 + 3 次模拟侵蚀体破门脉冲 (4.5s-9.2s)
//                               [4/4] 急速坍缩闭合与实体清理 (9.2s-10.5s)
//   /horizon_rift_vfx clear     立即清理全部空间裂隙 VFX 展示实体与运行中动画
//   /horizon_rift_vfx selftest  无头 dev-server 命令行语法/实体召唤/插值/粒子全链路自检
//
// 【对外接口（供 11_horizon_rift_event.js 后续正式接入）】
//   global.HorizonRiftVfx = { spawnPortal, setPortalStage, pulseBreach, closePortal, clearAll }
// =============================================================================

(() => {
  var Commands = Java.loadClass('net.minecraft.commands.Commands')
  var ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
  var JMath = (typeof JavaMath !== 'undefined') ? JavaMath : Math
  var PI = 3.141592653589793

  var VFX_GLOBAL_TAG = 'horizon_rift_vfx'
  var CMD_OUTER = 90101
  var CMD_INNER = 90102
  var CMD_HALO = 90103

  var SHARD_BLOCKS = [
    'minecraft:crying_obsidian',
    'minecraft:blackstone',
    'minecraft:redstone_block',
    'minecraft:obsidian',
    'minecraft:crying_obsidian',
    'minecraft:blackstone'
  ]

  // 6 枚空间碎块在门框椭圆上的锚点角度（左 3 枚、右 3 枚）
  var SHARD_ANGLES_DEG = [-52, 0, 52, 128, 180, 232]

  var tickCounter = 0
  var portalSeq = 0
  var activePortals = {} // id -> portalState
  var activePreview = null // { portalId, ownerName, startTick, dim }
  var closingJobs = [] // [{ portalId, startTick }]

  function f3(n) {
    return Number(n).toFixed(3)
  }

  function runCmd(server, cmd) {
    try {
      return Number(server.runCommandSilent(cmd))
    } catch (err) {
      console.error('[horizon_rift_vfx] cmd failed: ' + cmd + ' -> ' + String(err))
      return 0
    }
  }

  function getPlayerName(pl) {
    if (!pl) return null
    try {
      if (pl.username) return String(pl.username)
      if (pl.gameProfile && pl.gameProfile.name) return String(pl.gameProfile.name)
    } catch (e) {}
    return null
  }

  function resolveCallerPlayer(ctx) {
    try {
      if (ctx && ctx.source && ctx.source.player) return ctx.source.player
    } catch (e) {}
    return null
  }

  // 绕局部 Z 轴旋转 theta（弧度）的单位四元数 [x, y, z, w]
  function quatZ(theta) {
    var h = theta * 0.5
    return [0.0, 0.0, JMath.sin(h), JMath.cos(h)]
  }

  // 先绕 Z 旋 phi、再绕 X 躺平 90° 到地面的单位四元数 q = q_x(90°) * q_z(phi)
  function quatGroundSpin(phi) {
    var k = 0.70710678
    var a = JMath.sin(phi * 0.5)
    var b = JMath.cos(phi * 0.5)
    return [k * b, -k * a, k * a, k * b]
  }

  // 简单 3D 翻滚四元数（先 Y 后 X 再 Z 近似，用于黑曜石碎块失重缓慢翻滚）
  function quatTumble(ax, ay, az) {
    var cx = JMath.cos(ax * 0.5), sx = JMath.sin(ax * 0.5)
    var cy = JMath.cos(ay * 0.5), sy = JMath.sin(ay * 0.5)
    var cz = JMath.cos(az * 0.5), sz = JMath.sin(az * 0.5)
    return [
      sx * cy * cz + cx * sy * sz,
      cx * sy * cz - sx * cy * sz,
      cx * cy * sz + sx * sy * cz,
      cx * cy * cz - sx * sy * sz
    ]
  }

  function fmtQuat(q) {
    return '[' + f3(q[0]) + 'f,' + f3(q[1]) + 'f,' + f3(q[2]) + 'f,' + f3(q[3]) + 'f]'
  }

  function fmtVec3f(x, y, z) {
    return '[' + f3(x) + 'f,' + f3(y) + 'f,' + f3(z) + 'f]'
  }

  function mergeDisplayTransform(server, dimId, entityTag, durTicks, tx, ty, tz, sx, sy, sz, q) {
    var nbt =
      '{start_interpolation:0,interpolation_duration:' + Math.max(1, Math.floor(durTicks)) +
      ',transformation:{left_rotation:' + fmtQuat(q) +
      ',right_rotation:[0.0f,0.0f,0.0f,1.0f]' +
      ',translation:' + fmtVec3f(tx, ty, tz) +
      ',scale:' + fmtVec3f(sx, sy, sz) + '}}'
    return runCmd(server, 'execute in ' + dimId + ' run data merge entity @e[tag=' + entityTag + ',limit=1] ' + nbt)
  }

  // 兼容 KubeJS/Rhino 1.20.1 读取玩家水平朝向角（严防方法对象转 NaN）
  function getPlayerYaw(player) {
    try {
      if (typeof player.getYRot === 'function') {
        var v1 = Number(player.getYRot())
        if (isFinite(v1)) return v1
      }
    } catch (e) {}
    try {
      if (typeof player.getYHeadRot === 'function') {
        var v2 = Number(player.getYHeadRot())
        if (isFinite(v2)) return v2
      }
    } catch (e) {}
    try {
      if (typeof player.getLookAngle === 'function') {
        var lk = player.getLookAngle()
        var lx = Number(lk.x()), lz = Number(lk.z())
        if (isFinite(lx) && isFinite(lz) && (lx * lx + lz * lz) > 1e-4) {
          return JMath.atan2(-lx, lz) * 180.0 / PI
        }
      }
    } catch (e) {}
    try {
      var f = String(player.facing || '').toLowerCase()
      if (f === 'south') return 0.0
      if (f === 'west') return 90.0
      if (f === 'north') return 180.0
      if (f === 'east') return 270.0
    } catch (e) {}
    return 0.0
  }

  function readNum(fnOrVal) {
    try {
      var v = (typeof fnOrVal === 'function') ? fnOrVal() : fnOrVal
      var n = Number(v)
      return isFinite(n) ? n : NaN
    } catch (e) {
      return NaN
    }
  }

  // 多级安全读取实体世界坐标 (x, y, z)，彻底规避 KubeJS/Rhino 重载方法转 NaN 坑
  function getEntityPos(ent, source) {
    // 1) CommandSourceStack.getPosition() -> Vec3
    if (source) {
      try {
        var sp = (typeof source.getPosition === 'function') ? source.getPosition() : source.position
        if (sp) {
          var sx = readNum(typeof sp.x === 'function' ? function () { return sp.x() } : sp.x)
          var sy = readNum(typeof sp.y === 'function' ? function () { return sp.y() } : sp.y)
          var sz = readNum(typeof sp.z === 'function' ? function () { return sp.z() } : sp.z)
          if (isFinite(sx) && isFinite(sy) && isFinite(sz)) return { x: sx, y: sy, z: sz, src: 'source.pos' }
        }
      } catch (e) {}
    }
    // 2) Entity.position() -> Vec3
    if (ent) {
      try {
        var ep = (typeof ent.position === 'function') ? ent.position() : null
        if (ep) {
          var ex = readNum(typeof ep.x === 'function' ? function () { return ep.x() } : ep.x)
          var ey = readNum(typeof ep.y === 'function' ? function () { return ep.y() } : ep.y)
          var ez = readNum(typeof ep.z === 'function' ? function () { return ep.z() } : ep.z)
          if (isFinite(ex) && isFinite(ey) && isFinite(ez)) return { x: ex, y: ey, z: ez, src: 'ent.position()' }
        }
      } catch (e) {}
      // 3) Entity.getX() / getY() / getZ() 显式无参调用
      try {
        var gx = Number(ent.getX())
        var gy = Number(ent.getY())
        var gz = Number(ent.getZ())
        if (isFinite(gx) && isFinite(gy) && isFinite(gz)) return { x: gx, y: gy, z: gz, src: 'ent.getXYZ()' }
      } catch (e) {}
      // 4) EntityKJS.block (BlockContainerJS)
      try {
        var blk = ent.block
        if (blk) {
          var bx = Number(blk.x), by = Number(blk.y), bz = Number(blk.z)
          if (isFinite(bx) && isFinite(by) && isFinite(bz)) return { x: bx + 0.5, y: by, z: bz + 0.5, src: 'ent.block' }
        }
      } catch (e) {}
      // 5) 原始属性兜底
      try {
        var rx = Number(ent.x), ry = Number(ent.y), rz = Number(ent.z)
        if (isFinite(rx) && isFinite(ry) && isFinite(rz)) return { x: rx, y: ry, z: rz, src: 'ent.xyz' }
      } catch (e) {}
    }
    return { x: 0.0, y: 80.0, z: 0.0, src: 'fallback' }
  }

  // 在玩家视野前方 dist 格、水平偏角 angleOffsetDeg（负=偏左，正=偏右）自动贴地寻找安全锚点，并让门正面精准朝向玩家
  function findAnchorAtAngle(player, dist, angleOffsetDeg, source) {
    var yaw = getPlayerYaw(player)
    if (!isFinite(yaw)) yaw = 0.0
    var pos = getEntityPos(player, source)
    var px = pos.x
    var py = pos.y
    var pz = pos.z
    var rayYaw = yaw + Number(angleOffsetDeg || 0)
    var rad = rayYaw * PI / 180.0
    var fx = -JMath.sin(rad)
    var fz = JMath.cos(rad)
    var tx = px + fx * dist
    var tz = pz + fz * dist
    var bx = Math.floor(tx)
    var bz = Math.floor(tz)
    var baseY = Math.floor(py)
    var groundY = py

    try {
      var lvl = player.level
      for (var dy = 3; dy >= -5; dy--) {
        var checkY = baseY + dy
        var below = lvl.getBlock(bx, checkY - 1, bz)
        var at = lvl.getBlock(bx, checkY, bz)
        var above1 = lvl.getBlock(bx, checkY + 1, bz)
        var above2 = lvl.getBlock(bx, checkY + 2, bz)
        if (below && below.id !== 'minecraft:air' && below.id !== 'minecraft:cave_air' &&
            at && (at.id === 'minecraft:air' || at.id === 'minecraft:cave_air') &&
            above1 && (above1.id === 'minecraft:air' || above1.id === 'minecraft:cave_air') &&
            above2 && (above2.id === 'minecraft:air' || above2.id === 'minecraft:cave_air')) {
          groundY = checkY
          break
        }
      }
    } catch (e) {}

    // 计算由门心精准指向玩家的法线与朝向角（即使偏置 ±24° 也保证正门对准玩家）
    var dx = px - tx
    var dz = pz - tz
    var len = JMath.sqrt(dx * dx + dz * dz)
    var nx = len > 1e-4 ? (dx / len) : -fx
    var nz = len > 1e-4 ? (dz / len) : -fz
    var faceYaw = JMath.atan2(-nx, nz) * 180.0 / PI
    var portalYaw = ((faceYaw % 360.0) + 360.0) % 360.0

    return {
      dim: String(player.level.dimension),
      x: Number(tx.toFixed(2)),
      y: Number(groundY.toFixed(2)),
      z: Number(tz.toFixed(2)),
      yaw: Number(portalYaw.toFixed(1)),
      // 面向玩家（门外法线）方向向量，以及门面右侧水平基向量
      nx: nx,
      nz: nz,
      rx: nz,
      rz: -nx
    }
  }

  // 在玩家正前方 dist 格自动贴地寻找安全锚点（防悬空过高或半埋地面）
  function findAnchorInFront(player, dist, source) {
    return findAnchorAtAngle(player, dist, 0.0, source)
  }

  // 生成单个空间裂隙传送门（1 主撕裂面 + 1 前置旋涡层 + 1 地面法阵 + 6 枚环绕碎块）
  function spawnPortal(server, anchor) {
    portalSeq++
    var pid = 'rvfx_' + portalSeq
    var dim = anchor.dim
    var cx = anchor.x
    var cy = anchor.y + 2.05 // 4.1 格高门面刚好贴近地面
    var cz = anchor.z
    var yawF = f3(anchor.yaw) + 'f'

    var outerTag = pid + '_outer'
    var innerTag = pid + '_inner'
    var haloTag = pid + '_halo'
    var okCount = 0

    // 1) 主深渊暗红撕裂面（从极小点出发）
    okCount += runCmd(
      server,
      'execute in ' + dim + ' run summon minecraft:item_display ' + f3(cx) + ' ' + f3(cy) + ' ' + f3(cz) + ' ' +
      '{Tags:["' + VFX_GLOBAL_TAG + '","' + pid + '","' + outerTag + '"],Rotation:[' + yawF + ',0.0f],' +
      'billboard:"fixed",view_range:2.5f,shadow_radius:0.0f,brightness:{sky:15,block:15},item_display:"fixed",' +
      'item:{id:"minecraft:structure_void",Count:1b,tag:{CustomModelData:' + CMD_OUTER + '}},' +
      'interpolation_duration:1,start_interpolation:0,' +
      'transformation:{left_rotation:[0.0f,0.0f,0.0f,1.0f],right_rotation:[0.0f,0.0f,0.0f,1.0f],translation:[0.0f,0.0f,0.0f],scale:[0.02f,0.05f,0.02f]}}'
    )

    // 2) 前置 3D 视差暗红旋涡裂丝（向玩家一侧前移 0.12 格防 Z-fighting）
    var ix = cx + anchor.nx * 0.12
    var iz = cz + anchor.nz * 0.12
    okCount += runCmd(
      server,
      'execute in ' + dim + ' run summon minecraft:item_display ' + f3(ix) + ' ' + f3(cy) + ' ' + f3(iz) + ' ' +
      '{Tags:["' + VFX_GLOBAL_TAG + '","' + pid + '","' + innerTag + '"],Rotation:[' + yawF + ',0.0f],' +
      'billboard:"fixed",view_range:2.5f,shadow_radius:0.0f,brightness:{sky:15,block:15},item_display:"fixed",' +
      'item:{id:"minecraft:structure_void",Count:1b,tag:{CustomModelData:' + CMD_INNER + '}},' +
      'interpolation_duration:1,start_interpolation:0,' +
      'transformation:{left_rotation:[0.0f,0.0f,0.0f,1.0f],right_rotation:[0.0f,0.0f,0.0f,1.0f],translation:[0.0f,0.0f,0.0f],scale:[0.01f,0.01f,0.01f]}}'
    )

    // 3) 贴地猩红撕裂法阵（平躺于地面 +0.06 格）
    var qGround0 = quatGroundSpin(0.0)
    okCount += runCmd(
      server,
      'execute in ' + dim + ' run summon minecraft:item_display ' + f3(cx) + ' ' + f3(anchor.y + 0.06) + ' ' + f3(cz) + ' ' +
      '{Tags:["' + VFX_GLOBAL_TAG + '","' + pid + '","' + haloTag + '"],Rotation:[' + yawF + ',0.0f],' +
      'billboard:"fixed",view_range:2.5f,shadow_radius:0.0f,brightness:{sky:15,block:15},item_display:"fixed",' +
      'item:{id:"minecraft:structure_void",Count:1b,tag:{CustomModelData:' + CMD_HALO + '}},' +
      'interpolation_duration:1,start_interpolation:0,' +
      'transformation:{left_rotation:' + fmtQuat(qGround0) + ',right_rotation:[0.0f,0.0f,0.0f,1.0f],translation:[0.0f,0.0f,0.0f],scale:[0.01f,0.01f,0.01f]}}'
    )

    // 4) 6 枚空间断裂黑曜石/红石碎块（初始紧贴垂直细缝中心）
    var shardTags = []
    for (var i = 0; i < SHARD_BLOCKS.length; i++) {
      var st = pid + '_s' + i
      shardTags.push(st)
      okCount += runCmd(
        server,
        'execute in ' + dim + ' run summon minecraft:block_display ' + f3(cx) + ' ' + f3(cy) + ' ' + f3(cz) + ' ' +
        '{Tags:["' + VFX_GLOBAL_TAG + '","' + pid + '","' + st + '"],Rotation:[' + yawF + ',0.0f],' +
        'billboard:"fixed",view_range:2.5f,shadow_radius:0.0f,brightness:{sky:15,block:15},' +
        'block_state:{Name:"' + SHARD_BLOCKS[i] + '"},' +
        'interpolation_duration:1,start_interpolation:0,' +
        'transformation:{left_rotation:[0.0f,0.0f,0.0f,1.0f],right_rotation:[0.0f,0.0f,0.0f,1.0f],translation:[0.0f,0.0f,0.0f],scale:[0.01f,0.01f,0.01f]}}'
      )
    }

    var state = {
      id: pid,
      anchor: anchor,
      cx: cx,
      cy: cy,
      cz: cz,
      outerTag: outerTag,
      innerTag: innerTag,
      haloTag: haloTag,
      shardTags: shardTags,
      spinTheta: 0.0,
      haloPhi: 0.0,
      shardStep: 0,
      openFactor: 0.0, // 0.0=细缝 -> 1.0=完全撑开
      spawnOk: okCount
    }
    activePortals[pid] = state
    return state
  }

  // 更新 6 枚黑曜石空间碎块的位置与翻滚姿态（radiusX 随裂隙撕开由 0.14 -> 1.48 撑开）
  function animateShards(server, p, durTicks, radiusX, radiusY, scaleVal) {
    p.shardStep++
    var dim = p.anchor.dim
    for (var i = 0; i < p.shardTags.length; i++) {
      var a = SHARD_ANGLES_DEG[i] * PI / 180.0
      var bob = JMath.sin(p.shardStep * 0.85 + i * 1.3) * 0.14
      var lx = JMath.cos(a) * radiusX
      var ly = JMath.sin(a) * radiusY + bob
      var lz = (i % 2 === 0 ? 0.18 : -0.14)
      var sx = scaleVal * (i % 3 === 0 ? 1.15 : 0.85)
      var sy = scaleVal * 1.35
      var sz = scaleVal * 0.85
      var q = quatTumble(p.shardStep * 0.55 + i, p.shardStep * 0.72 + i * 0.6, p.shardStep * 0.4 + i * 1.1)
      mergeDisplayTransform(server, dim, p.shardTags[i], durTicks, lx - sx * 0.5, ly - sy * 0.5, lz - sz * 0.5, sx, sy, sz, q)
    }
  }

  // 阶段切换：'slit' | 'tearing_mid' | 'open' | 'collapse_slit' | 'collapse_vanish'
  function setPortalStage(server, pid, stage) {
    var p = activePortals[pid]
    if (!p) return false
    var dim = p.anchor.dim
    var qId = [0.0, 0.0, 0.0, 1.0]

    if (stage === 'slit') {
      p.openFactor = 0.08
      mergeDisplayTransform(server, dim, p.outerTag, 22, 0, 0, 0, 0.18, 3.65, 0.10, qId)
      mergeDisplayTransform(server, dim, p.innerTag, 22, 0, 0, 0, 0.02, 0.02, 0.02, quatZ(p.spinTheta))
      mergeDisplayTransform(server, dim, p.haloTag, 22, 0, 0, 0, 0.85, 0.85, 0.08, quatGroundSpin(p.haloPhi))
      animateShards(server, p, 22, 0.18, 1.35, 0.14)
    } else if (stage === 'tearing_mid') {
      p.openFactor = 0.38
      p.spinTheta += 1.4
      p.haloPhi -= 0.9
      mergeDisplayTransform(server, dim, p.outerTag, 22, 0, 0, 0, 0.88, 3.95, 0.12, qId)
      mergeDisplayTransform(server, dim, p.innerTag, 22, 0, 0, 0, 0.65, 2.65, 0.10, quatZ(p.spinTheta))
      mergeDisplayTransform(server, dim, p.haloTag, 22, 0, 0, 0, 2.10, 2.10, 0.10, quatGroundSpin(p.haloPhi))
      animateShards(server, p, 22, 0.72, 1.55, 0.22)
    } else if (stage === 'open') {
      p.openFactor = 1.0
      p.spinTheta += 1.9
      p.haloPhi -= 1.2
      mergeDisplayTransform(server, dim, p.outerTag, 24, 0, 0, 0, 2.75, 4.10, 0.12, qId)
      mergeDisplayTransform(server, dim, p.innerTag, 24, 0, 0, 0, 2.15, 3.15, 0.10, quatZ(p.spinTheta))
      mergeDisplayTransform(server, dim, p.haloTag, 24, 0, 0, 0, 3.40, 3.40, 0.10, quatGroundSpin(p.haloPhi))
      animateShards(server, p, 24, 1.48, 1.75, 0.27)
    } else if (stage === 'collapse_slit') {
      p.openFactor = 0.05
      p.spinTheta += 2.2
      p.haloPhi -= 1.8
      mergeDisplayTransform(server, dim, p.outerTag, 11, 0, 0, 0, 0.09, 4.35, 0.08, qId)
      mergeDisplayTransform(server, dim, p.innerTag, 11, 0, 0, 0, 0.05, 1.80, 0.08, quatZ(p.spinTheta))
      mergeDisplayTransform(server, dim, p.haloTag, 11, 0, 0, 0, 0.60, 0.60, 0.08, quatGroundSpin(p.haloPhi))
      animateShards(server, p, 11, 0.12, 0.85, 0.12)
    } else if (stage === 'collapse_vanish') {
      p.openFactor = 0.0
      mergeDisplayTransform(server, dim, p.outerTag, 8, 0, 0, 0, 0.01, 0.01, 0.01, qId)
      mergeDisplayTransform(server, dim, p.innerTag, 8, 0, 0, 0, 0.01, 0.01, 0.01, quatZ(p.spinTheta))
      mergeDisplayTransform(server, dim, p.haloTag, 8, 0, 0, 0, 0.01, 0.01, 0.01, quatGroundSpin(p.haloPhi))
      for (var i = 0; i < p.shardTags.length; i++) {
        mergeDisplayTransform(server, dim, p.shardTags[i], 8, 0, 0, 0, 0.01, 0.01, 0.01, qId)
      }
    }
    return true
  }

  // 传送门开启期间持续顺滑自转（每次推进 +110°，绝不反转）
  function stepPortalSpin(server, pid) {
    var p = activePortals[pid]
    if (!p || p.openFactor < 0.8) return
    p.spinTheta += 1.92 // ~110 deg
    p.haloPhi -= 1.05   // ~-60 deg
    var dim = p.anchor.dim
    mergeDisplayTransform(server, dim, p.innerTag, 20, 0, 0, 0, 2.15, 3.15, 0.10, quatZ(p.spinTheta))
    mergeDisplayTransform(server, dim, p.haloTag, 20, 0, 0, 0, 3.40, 3.40, 0.10, quatGroundSpin(p.haloPhi))
    animateShards(server, p, 20, 1.48, 1.75, 0.27)
  }

  // 模拟/实战「怪物破门而出」瞬间爆冲脉冲
  function pulseBreach(server, pid, playGrowl) {
    var p = activePortals[pid]
    if (!p) return
    var dim = p.anchor.dim
    var qId = [0.0, 0.0, 0.0, 1.0]
    // 门面猛胀 1.18x，4 tick 后在 tick 循环里或自然回弹
    mergeDisplayTransform(server, dim, p.outerTag, 4, 0, 0, 0, 3.25, 4.45, 0.14, qId)
    p.pulseRecoverTick = tickCounter + 5

    // 朝向玩家前方喷射冲击波 + 猩红爆裂火花
    var fx = p.cx + p.anchor.nx * 0.65
    var fz = p.cz + p.anchor.nz * 0.65
    runCmd(server, 'execute in ' + dim + ' run particle minecraft:sonic_boom ' + f3(fx) + ' ' + f3(p.cy) + ' ' + f3(fz) + ' 0 0 0 0 1 force')
    runCmd(server, 'execute in ' + dim + ' run particle minecraft:dust_color_transition 1.0 0.12 0.18 1.8 0.15 0.01 0.04 ' + f3(fx) + ' ' + f3(p.cy) + ' ' + f3(fz) + ' 0.65 1.15 0.65 0.05 28 force')
    runCmd(server, 'execute in ' + dim + ' run particle minecraft:electric_spark ' + f3(fx) + ' ' + f3(p.cy) + ' ' + f3(fz) + ' 0.55 1.05 0.55 0.18 18 force')
    runCmd(server, 'execute in ' + dim + ' run playsound minecraft:entity.shulker.teleport master @a ' + f3(p.cx) + ' ' + f3(p.cy) + ' ' + f3(p.cz) + ' 1.0 0.55')
    if (playGrowl) {
      runCmd(server, 'execute in ' + dim + ' run playsound minecraft:entity.ender_dragon.growl master @a ' + f3(p.cx) + ' ' + f3(p.cy) + ' ' + f3(p.cz) + ' 0.65 0.65')
    }
  }

  // 精准沿当前门框椭圆边缘（而非随机大盒子）发射猩红渐变 + 吸能粒子
  function emitPortalRimParticles(server, p, highEnergy) {
    var dim = p.anchor.dim
    var rx = 0.08 + p.openFactor * 1.28
    var ry = 1.65 + p.openFactor * 0.32
    var samples = highEnergy ? 12 : 8
    var phase = (tickCounter * 0.25) % (PI * 2.0)

    for (var i = 0; i < samples; i++) {
      var ang = phase + (PI * 2.0 * i) / samples
      var lx = JMath.cos(ang) * rx
      var ly = JMath.sin(ang) * ry
      var wx = p.cx + p.anchor.rx * lx
      var wy = p.cy + ly
      var wz = p.cz + p.anchor.rz * lx
      // 猩红(#FA1426) -> 深渊暗黑红(#1A0208) 渐变粒子紧贴裂隙边缘
      runCmd(
        server,
        'execute in ' + dim + ' run particle minecraft:dust_color_transition 0.98 0.08 0.15 1.35 0.10 0.01 0.03 ' +
        f3(wx) + ' ' + f3(wy) + ' ' + f3(wz) + ' 0.06 0.06 0.06 0.01 2 force'
      )
    }

    // 门心向内吸入的暗域粒子流
    runCmd(
      server,
      'execute in ' + dim + ' run particle minecraft:reverse_portal ' +
      f3(p.cx) + ' ' + f3(p.cy) + ' ' + f3(p.cz) + ' ' +
      f3(rx * 0.65) + ' ' + f3(ry * 0.72) + ' ' + f3(rx * 0.65) + ' 0.06 ' + (highEnergy ? 18 : 10) + ' force'
    )

    if (highEnergy) {
      // 上下尖端电弧撕裂火花
      runCmd(server, 'execute in ' + dim + ' run particle minecraft:electric_spark ' + f3(p.cx) + ' ' + f3(p.cy + ry) + ' ' + f3(p.cz) + ' 0.18 0.18 0.18 0.12 6 force')
      runCmd(server, 'execute in ' + dim + ' run particle minecraft:electric_spark ' + f3(p.cx) + ' ' + f3(p.cy - ry * 0.85) + ' ' + f3(p.cz) + ' 0.18 0.18 0.18 0.12 6 force')
    }
  }

  function beginCollapse(server, pid) {
    var p = activePortals[pid]
    if (!p) return false
    var dim = p.anchor.dim
    setPortalStage(server, pid, 'collapse_slit')
    runCmd(server, 'execute in ' + dim + ' run playsound minecraft:block.beacon.deactivate master @a ' + f3(p.cx) + ' ' + f3(p.cy) + ' ' + f3(p.cz) + ' 0.9 0.55')
    runCmd(server, 'execute in ' + dim + ' run playsound minecraft:entity.enderman.teleport master @a ' + f3(p.cx) + ' ' + f3(p.cy) + ' ' + f3(p.cz) + ' 0.85 0.5')
    closingJobs.push({ portalId: pid, startTick: tickCounter })
    return true
  }

  function destroyPortal(server, pid) {
    var p = activePortals[pid]
    if (!p) return
    runCmd(server, 'execute in ' + p.anchor.dim + ' run kill @e[tag=' + pid + ']')
    delete activePortals[pid]
  }

  function clearAll(server) {
    activePreview = null
    closingJobs = []
    var ids = Object.keys(activePortals)
    for (var i = 0; i < ids.length; i++) {
      destroyPortal(server, ids[i])
    }
    // 全维度兜底清扫，杜绝任何遗留展示实体
    var dims = ['minecraft:overworld', 'ad_astra:moon', 'ad_astra:earth_orbit', 'ad_astra:mars']
    for (var d = 0; d < dims.length; d++) {
      runCmd(server, 'execute in ' + dims[d] + ' run kill @e[tag=' + VFX_GLOBAL_TAG + ']')
    }
  }

  // 导出接口供 11_horizon_rift_event.js 正式接入
  global.HorizonRiftVfx = {
    findAnchorAtAngle: findAnchorAtAngle,
    findAnchorInFront: findAnchorInFront,
    spawnPortal: spawnPortal,
    setPortalStage: setPortalStage,
    stepPortalSpin: stepPortalSpin,
    pulseBreach: pulseBreach,
    emitPortalRimParticles: emitPortalRimParticles,
    beginCollapse: beginCollapse,
    destroyPortal: destroyPortal,
    clearAll: clearAll
  }

  // ===========================================================================
  // 主循环：驱动脉冲突发回弹 + /horizon_rift_vfx preview 四阶段演出时间轴
  // ===========================================================================
  ServerEvents.tick(event => {
    tickCounter++
    var server = event.server

    // 1) 破门脉冲回弹（5 tick 后丝滑回弹到标准开启尺寸）
    var pids = Object.keys(activePortals)
    for (var i = 0; i < pids.length; i++) {
      var p = activePortals[pids[i]]
      if (p.pulseRecoverTick && tickCounter >= p.pulseRecoverTick) {
        p.pulseRecoverTick = 0
        if (p.openFactor >= 0.8) {
          mergeDisplayTransform(server, p.anchor.dim, p.outerTag, 10, 0, 0, 0, 2.75, 4.10, 0.12, [0.0, 0.0, 0.0, 1.0])
        }
      }
    }

    // 1.5) 异步坍缩关闭队列（供正式战斗结束/安稳度日/阵亡后丝滑闭合零残留）
    for (var c = closingJobs.length - 1; c >= 0; c--) {
      var cj = closingJobs[c]
      var cdt = tickCounter - cj.startTick
      var cp = activePortals[cj.portalId]
      if (!cp) {
        closingJobs.splice(c, 1)
        continue
      }
      if (cdt === 12) {
        setPortalStage(server, cp.id, 'collapse_vanish')
      } else if (cdt >= 22) {
        runCmd(server, 'execute in ' + cp.anchor.dim + ' run particle minecraft:dust_color_transition 0.95 0.08 0.15 1.8 0.08 0.01 0.03 ' + f3(cp.cx) + ' ' + f3(cp.cy) + ' ' + f3(cp.cz) + ' 0.25 0.8 0.25 0.06 24 force')
        destroyPortal(server, cp.id)
        closingJobs.splice(c, 1)
      }
    }

    // 2) 独立最小探针演出时间轴（共 210 ticks ≈ 10.5 秒）
    if (activePreview) {
      var dt = tickCounter - activePreview.startTick
      var pv = activePortals[activePreview.portalId]
      if (!pv) {
        activePreview = null
        return
      }
      var dim = pv.anchor.dim
      var owner = activePreview.ownerName

      // 阶段 1：0..30t (0.0s - 1.5s) 空间猩红刀锋细缝征兆
      if (dt === 1) {
        setPortalStage(server, pv.id, 'slit')
        runCmd(server, 'execute in ' + dim + ' run playsound minecraft:entity.warden.heartbeat master @a ' + f3(pv.cx) + ' ' + f3(pv.cy) + ' ' + f3(pv.cz) + ' 1.2 0.65')
        runCmd(server, 'execute in ' + dim + ' run playsound minecraft:block.respawn_anchor.ambient master @a ' + f3(pv.cx) + ' ' + f3(pv.cy) + ' ' + f3(pv.cz) + ' 1.0 0.5')
        if (owner) runCmd(server, 'title ' + owner + ' actionbar {"text":"[裂隙探针 1/4] 猩红空间细缝浮现...","color":"red"}')
      }

      // 阶段 2A：30t (1.5s) 首次强行撕开半幅 + 电弧暴走
      if (dt === 30) {
        setPortalStage(server, pv.id, 'tearing_mid')
        runCmd(server, 'execute in ' + dim + ' run playsound minecraft:entity.warden.sonic_boom master @a ' + f3(pv.cx) + ' ' + f3(pv.cy) + ' ' + f3(pv.cz) + ' 0.7 0.7')
        runCmd(server, 'execute in ' + dim + ' run playsound minecraft:block.glass.break master @a ' + f3(pv.cx) + ' ' + f3(pv.cy) + ' ' + f3(pv.cz) + ' 1.0 0.45')
        if (owner) runCmd(server, 'title ' + owner + ' actionbar {"text":"[裂隙探针 2/4] 空间裂隙正在向两侧强行撕裂扩张！","color":"dark_red"}')
      }

      // 阶段 2B：55t (2.75s) 彻底撕开成完整深渊暗红传送门
      if (dt === 55) {
        setPortalStage(server, pv.id, 'open')
        runCmd(server, 'execute in ' + dim + ' run playsound minecraft:block.respawn_anchor.deplete master @a ' + f3(pv.cx) + ' ' + f3(pv.cy) + ' ' + f3(pv.cz) + ' 1.0 0.5')
        runCmd(server, 'execute in ' + dim + ' run playsound minecraft:entity.enderman.stare master @a ' + f3(pv.cx) + ' ' + f3(pv.cy) + ' ' + f3(pv.cz) + ' 0.45 0.55')
      }

      // 门面彻底撑开瞬间（80t = 4.0s）：全屏爆闪 + 音爆冲击波
      if (dt === 80) {
        runCmd(server, 'execute in ' + dim + ' run particle minecraft:sonic_boom ' + f3(pv.cx) + ' ' + f3(pv.cy) + ' ' + f3(pv.cz) + ' 0 0 0 0 1 force')
        runCmd(server, 'execute in ' + dim + ' run particle minecraft:flash ' + f3(pv.cx) + ' ' + f3(pv.cy) + ' ' + f3(pv.cz) + ' 0 0 0 0 1 force')
        runCmd(server, 'execute in ' + dim + ' run playsound minecraft:block.end_portal.spawn master @a ' + f3(pv.cx) + ' ' + f3(pv.cy) + ' ' + f3(pv.cz) + ' 0.85 0.55')
        if (owner) runCmd(server, 'title ' + owner + ' actionbar {"text":"[裂隙探针 3/4] 深渊传送门成型 · 模拟侵蚀体逐只破门脉冲","color":"red"}')
      }

      // 阶段 3：门体持续旋转（每 20 tick 推一次顺滑 110° 插值）+ 3 次模拟破门脉冲
      if (dt >= 85 && dt <= 165 && (dt - 85) % 20 === 0) {
        stepPortalSpin(server, pv.id)
      }
      if (dt === 100) pulseBreach(server, pv.id, true)
      if (dt === 128) pulseBreach(server, pv.id, false)
      if (dt === 156) pulseBreach(server, pv.id, false)

      // 阶段 4：182t (9.1s) 急速压缩回细缝 -> 195t 缩点 -> 205t 彻底销毁清理
      if (dt === 182) {
        setPortalStage(server, pv.id, 'collapse_slit')
        runCmd(server, 'execute in ' + dim + ' run playsound minecraft:block.beacon.deactivate master @a ' + f3(pv.cx) + ' ' + f3(pv.cy) + ' ' + f3(pv.cz) + ' 1.0 0.55')
        runCmd(server, 'execute in ' + dim + ' run playsound minecraft:entity.enderman.teleport master @a ' + f3(pv.cx) + ' ' + f3(pv.cy) + ' ' + f3(pv.cz) + ' 0.9 0.5')
        if (owner) runCmd(server, 'title ' + owner + ' actionbar {"text":"[裂隙探针 4/4] 空间裂隙坍缩闭合","color":"gray"}')
      }
      if (dt === 194) {
        setPortalStage(server, pv.id, 'collapse_vanish')
      }
      if (dt >= 204) {
        runCmd(server, 'execute in ' + dim + ' run particle minecraft:dust_color_transition 0.95 0.08 0.15 1.8 0.08 0.01 0.03 ' + f3(pv.cx) + ' ' + f3(pv.cy) + ' ' + f3(pv.cz) + ' 0.25 0.8 0.25 0.06 24 force')
        destroyPortal(server, pv.id)
        if (owner) runCmd(server, 'title ' + owner + ' actionbar {"text":"[裂隙探针完成] 0 残留实体 · 可随时再敲 /horizon_rift_vfx preview 重看","color":"green"}')
        activePreview = null
        return
      }

      // 边缘精准粒子循环（每 4 tick 刷新一帧，撕裂期高频高能）
      if (dt < 194 && dt % 4 === 0) {
        emitPortalRimParticles(server, pv, dt >= 30 && dt <= 175)
      }
    }
  })

  // ===========================================================================
  // 指令注册：/horizon_rift_vfx preview | clear | selftest
  // ===========================================================================
  ServerEvents.commandRegistry(event => {
    var root = Commands.literal('horizon_rift_vfx').requires(src => src.hasPermission(2))

    root.then(Commands.literal('preview').executes(ctx => {
      var srv = ctx.source.server
      var pl = resolveCallerPlayer(ctx)
      if (!pl) {
        ctx.source.sendFailure(Text.of('§c[HORIZON-VFX] preview 需由游戏内玩家执行'))
        return 0
      }
      clearAll(srv)
      var anchor = findAnchorInFront(pl, 8.0, ctx.source)
      var portal = spawnPortal(srv, anchor)
      activePreview = {
        portalId: portal.id,
        ownerName: getPlayerName(pl),
        startTick: tickCounter,
        dim: anchor.dim
      }
      pl.tell(Text.of(
        '§c[HORIZON-VFX] §f已在你正前方 8 格（' + anchor.x + ', ' + anchor.y + ', ' + anchor.z +
        ' | yaw=' + anchor.yaw + ' | entities=' + portal.spawnOk + '/9）启动 10.5 秒空间裂隙撕裂探针（不刷怪、不损方块、自动清理）。'
      ))
      return 1
    }))

    root.then(Commands.literal('clear').executes(ctx => {
      clearAll(ctx.source.server)
      ctx.source.sendSuccess(Text.of('§a[HORIZON-VFX] 已清理全部空间裂隙 VFX 展示实体。'), false)
      return 1
    }))

    root.then(Commands.literal('selftest').executes(ctx => {
      var srv = ctx.source.server
      var dim = 'minecraft:overworld'
      // 1) 在常驻出生点区块召唤真实盔甲架，实测 findAnchorInFront 对真实 MC Entity 的坐标/朝向解析
      runCmd(srv, 'execute in ' + dim + ' run kill @e[tag=rvfx_probe_dummy]')
      runCmd(srv, 'execute in ' + dim + ' run summon minecraft:armor_stand 2.5 120.0 -3.5 {Tags:["rvfx_probe_dummy"],NoGravity:1b,Rotation:[45.0f,0.0f]}')
      var dummy = null
      try {
        var lvl = srv.getLevel(new ResourceLocation(dim))
        if (lvl) {
          lvl.getEntities().forEach(e => {
            if (!dummy && e && e.tags && e.tags.contains('rvfx_probe_dummy')) dummy = e
          })
        }
      } catch (e) {}

      var diag = 'no_dummy'
      var anchor = { dim: dim, x: 0.0, y: 120.0, z: 0.0, yaw: 180.0, nx: 0.0, nz: -1.0, rx: -1.0, rz: 0.0 }
      var anchorOk = false
      if (dummy) {
        var dPos = getEntityPos(dummy, null)
        diag = 'Math.PI=' + String(Math.PI) + ' Math.sin(1)=' + String(Math.sin(1)) +
          ' src=' + dPos.src + ' dPos=(' + dPos.x + ',' + dPos.y + ',' + dPos.z + ')'
        anchor = findAnchorInFront(dummy, 8.0, null)
        anchorOk = isFinite(anchor.x) && isFinite(anchor.y) && isFinite(anchor.z) && isFinite(anchor.yaw) &&
          JMath.abs(anchor.x - (2.5 - JMath.sin(PI / 4) * 8.0)) < 0.25 &&
          JMath.abs(anchor.z - (-3.5 + JMath.cos(PI / 4) * 8.0)) < 0.25
        runCmd(srv, 'execute in ' + dim + ' run kill @e[tag=rvfx_probe_dummy]')
      }
      console.info('[HORIZON-VFX:DIAG] ' + diag + ' -> anchor=(' + anchor.x + ',' + anchor.y + ',' + anchor.z + ',yaw=' + anchor.yaw + ')')

      var portal = spawnPortal(srv, anchor)
      var aliveBefore = runCmd(srv, 'execute in ' + dim + ' if entity @e[tag=' + portal.id + ']')
      var m1 = mergeDisplayTransform(srv, dim, portal.outerTag, 10, 0, 0, 0, 2.75, 4.10, 0.12, [0, 0, 0, 1])
      var m2 = mergeDisplayTransform(srv, dim, portal.haloTag, 10, 0, 0, 0, 3.40, 3.40, 0.10, quatGroundSpin(1.0))
      var m3 = mergeDisplayTransform(srv, dim, portal.innerTag, 20, 0, 0, 0, 2.15, 3.15, 0.10, quatZ(1.92))
      var pErr = false
      try {
        var parsed = srv.commands.dispatcher.parse(
          'particle minecraft:dust_color_transition 0.98 0.08 0.15 1.35 0.10 0.01 0.03 0 122 0 0.1 0.1 0.1 0.01 2 force',
          srv.createCommandSourceStack()
        )
        pErr = parsed.reader.canRead() || (parsed.exceptions && parsed.exceptions.size() > 0)
      } catch (e) {
        pErr = true
      }
      destroyPortal(srv, portal.id)
      var aliveAfter = runCmd(srv, 'execute in ' + dim + ' if entity @e[tag=' + portal.id + ']')

      var pass = (anchorOk && portal.spawnOk === 9 && m1 > 0 && m2 > 0 && m3 > 0 && !pErr && aliveBefore === 9 && aliveAfter === 0)
      var msg = '[HORIZON-VFX:SELFTEST] PASS=' + pass +
        ' anchorOk=' + anchorOk + ' spawnOk=' + portal.spawnOk + '/9 mergeOk=' + (m1 > 0 && m2 > 0 && m3 > 0) +
        ' dustSyntaxOk=' + (!pErr) + ' aliveBefore=' + aliveBefore + ' aliveAfter=' + aliveAfter
      console.info(msg)
      ctx.source.sendSuccess(Text.of((pass ? '§a' : '§c') + msg), false)
      return pass ? 1 : 0
    }))

    event.register(root)
  })
})()
