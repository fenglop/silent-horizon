// =============================================================================
// Silent Horizon - 通用巨构全息逐层 3D 打印施工引擎（方案 A · T3–T5 可复用框架）
// =============================================================================
// 【玩家交互说明】
//   - 放置方块 `horizon:megastructure_constructor`（巨构全息施工终端）于平地正门前方：
//     1) 普通右键：在世界内喷出 45x53x45 青色全息占地轮廓（持续 6 秒），并检查当前维度与预制构件库存
//        （自动同时扫描玩家背包 + 终端紧贴的 6 邻容器/箱子）；
//     2) 潜行 + 右键：校验并扣除预制构件（创造模式免扣方便测试），锁定终端并启动 53 层全息逐层 3D 打印
//        （每 3 tick 刷 1 层，总计约 8 秒平滑拔地而起，100% 保留 FramedBlocks camo 贴皮与 Create 传动结构）。
// 【OP 调试指令（权限 2）】
//   /horizon_construct selftest   无头 dev-server 端到端实测（箱子扣料 + 53 层逐层打印 + FramedBlocks camo 校验）
//   /horizon_construct status     查看当前正在进行的逐层打印任务数
// =============================================================================

(() => {
  var BlockPos = Java.loadClass('net.minecraft.core.BlockPos')
  var Direction = Java.loadClass('net.minecraft.core.Direction')
  var Commands = Java.loadClass('net.minecraft.commands.Commands')
  var ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
  var BoundingBox = Java.loadClass('net.minecraft.world.level.levelgen.structure.BoundingBox')
  var StructurePlaceSettings = Java.loadClass('net.minecraft.world.level.levelgen.structure.templatesystem.StructurePlaceSettings')
  var ForgeCapabilities = Java.loadClass('net.minecraftforge.common.capabilities.ForgeCapabilities')

  var CONSTRUCTOR_ID = 'horizon:megastructure_constructor'

  // ===========================================================================
  // 通用巨构蓝图注册表（后续 T4/T5 第二、第三座巨构直接在此追加配置项即可零代码复用）
  // ===========================================================================
  var BLUEPRINTS = {
    deep_space_listening_array: {
      title: '深空监听阵列 (45×53×45)',
      size: { x: 45, y: 53, z: 45 },
      // 相对施工终端坐标的原点偏移：正门朝北面向终端，整座巨构位于终端南侧 (+Z) 2..46，X 居中 -22..+22
      originRel: { dx: -22, dy: 0, dz: 2 },
      ticksPerLayer: 3, // 53 层 * 3 tick = 159 tick (~8 秒完成)
      warnOverworld: true,
      segments: [
        { template: 'horizon:sh_listening_array_seg1_base', dx: 0, dy: 0, dz: 0, yMin: 0, yMax: 26 },
        { template: 'horizon:sh_listening_array_seg2_dish', dx: 7, dy: 27, dz: 14, yMin: 27, yMax: 52 }
      ],
      costs: [
        { item: 'horizon:megastructure_foundation_kit', count: 32, label: '巨构重型基座预制件' },
        { item: 'horizon:megastructure_armor_kit', count: 32, label: '巨构洁白装甲预制件' },
        { item: 'horizon:megastructure_mechanism_kit', count: 8, label: '巨构精密机电预制件' }
      ]
    }
  }

  var DEFAULT_BP_KEY = 'deep_space_listening_array'
  var activeJobs = []
  var previewJobs = []
  var tickNow = 0

  function formatErr(err) {
    try {
      if (err && err.message && err.stack) return String(err.message) + '\n' + String(err.stack)
      if (err && err.stack) return String(err.stack)
      return String(err)
    } catch (e) {
      return 'Unknown error'
    }
  }

  function runSilent(srv, cmd) {
    return srv.runCommandSilent(cmd)
  }

  function getStore(srv) {
    var pd = srv.persistentData
    if (!pd.contains('horizon_constructors')) {
      pd.put('horizon_constructors', {})
    }
    return pd.getCompound('horizon_constructors')
  }

  function posKey(dimId, pos) {
    return dimId + '@' + pos.x + ',' + pos.y + ',' + pos.z
  }

  // ===========================================================================
  // 容器与背包双通道材料扫描与原子扣除
  // ===========================================================================
  function collectAdjacentHandlers(lvl, centerPos) {
    var handlers = []
    var dirs = [Direction.UP, Direction.NORTH, Direction.SOUTH, Direction.EAST, Direction.WEST, Direction.DOWN]
    for (var i = 0; i < dirs.length; i++) {
      var d = dirs[i]
      var np = centerPos.relative(d)
      var be = lvl.getBlockEntity(np)
      if (!be) continue
      try {
        var cap = be.getCapability(ForgeCapabilities.ITEM_HANDLER, d.getOpposite()).orElse(null)
        if (!cap) cap = be.getCapability(ForgeCapabilities.ITEM_HANDLER, null).orElse(null)
        if (cap) handlers.push(cap)
      } catch (e) {}
    }
    return handlers
  }

  function countAvailable(lvl, centerPos, pl, itemId) {
    var total = 0
    var handlers = collectAdjacentHandlers(lvl, centerPos)
    for (var h = 0; h < handlers.length; h++) {
      var cap = handlers[h]
      var slots = Number(cap.getSlots())
      for (var s = 0; s < slots; s++) {
        var st = cap.getStackInSlot(s)
        if (st && !st.isEmpty() && String(st.id) === itemId) {
          total += Number(st.count)
        }
      }
    }
    if (pl && pl.inventory) {
      var inv = pl.inventory
      var invSize = Number(inv.getContainerSize())
      for (var i = 0; i < invSize; i++) {
        var pst = inv.getItem(i)
        if (pst && !pst.isEmpty() && String(pst.id) === itemId) {
          total += Number(pst.count)
        }
      }
    }
    return total
  }

  function consumeMaterials(lvl, centerPos, pl, costs) {
    var handlers = collectAdjacentHandlers(lvl, centerPos)
    for (var c = 0; c < costs.length; c++) {
      var need = costs[c].count
      var targetId = costs[c].item
      // 1) 优先从终端相邻箱子扣料
      for (var h = 0; h < handlers.length && need > 0; h++) {
        var cap = handlers[h]
        var slots = Number(cap.getSlots())
        for (var s = 0; s < slots && need > 0; s++) {
          var st = cap.getStackInSlot(s)
          if (st && !st.isEmpty() && String(st.id) === targetId) {
            var take = Math.min(need, Number(st.count))
            var extracted = cap.extractItem(s, take, false)
            if (extracted && !extracted.isEmpty()) {
              need -= Number(extracted.count)
            }
          }
        }
      }
      // 2) 不足部分从玩家背包补扣
      if (need > 0 && pl && pl.inventory) {
        var inv = pl.inventory
        var invSize = Number(inv.getContainerSize())
        for (var i = 0; i < invSize && need > 0; i++) {
          var pst = inv.getItem(i)
          if (pst && !pst.isEmpty() && String(pst.id) === targetId) {
            var pTake = Math.min(need, Number(pst.count))
            pst.shrink(pTake)
            need -= pTake
          }
        }
        if (pl.inventoryMenu) pl.inventoryMenu.broadcastChanges()
      }
    }
  }

  // ===========================================================================
  // 全息占地轮廓预览粒子（6 秒）
  // ===========================================================================
  function spawnHologramBounds(srv, dimId, ox, oy, oz, bp) {
    var sx = bp.size.x
    var sy = bp.size.y
    var sz = bp.size.z
    var x1 = ox + sx - 1
    var z1 = oz + sz - 1
    var yTop = oy + sy - 1

    // 底面 4 边扫描点
    for (var dx = 0; dx < sx; dx += 4) {
      runSilent(srv, 'execute in ' + dimId + ' run particle minecraft:end_rod ' + (ox + dx + 0.5) + ' ' + (oy + 0.6) + ' ' + (oz + 0.5) + ' 0 0.1 0 0.005 2 force')
      runSilent(srv, 'execute in ' + dimId + ' run particle minecraft:end_rod ' + (ox + dx + 0.5) + ' ' + (oy + 0.6) + ' ' + (z1 + 0.5) + ' 0 0.1 0 0.005 2 force')
    }
    for (var dz = 0; dz < sz; dz += 4) {
      runSilent(srv, 'execute in ' + dimId + ' run particle minecraft:end_rod ' + (ox + 0.5) + ' ' + (oy + 0.6) + ' ' + (oz + dz + 0.5) + ' 0 0.1 0 0.005 2 force')
      runSilent(srv, 'execute in ' + dimId + ' run particle minecraft:end_rod ' + (x1 + 0.5) + ' ' + (oy + 0.6) + ' ' + (oz + dz + 0.5) + ' 0 0.1 0 0.005 2 force')
    }
    // 4 角竖直光柱
    var corners = [[ox, oz], [x1, oz], [ox, z1], [x1, z1]]
    for (var c = 0; c < corners.length; c++) {
      var cx = corners[c][0] + 0.5
      var cz = corners[c][1] + 0.5
      for (var dy = 0; dy <= sy; dy += 6) {
        runSilent(srv, 'execute in ' + dimId + ' run particle minecraft:electric_spark ' + cx + ' ' + (oy + dy + 0.5) + ' ' + cz + ' 0.1 0.8 0.1 0.01 3 force')
      }
      runSilent(srv, 'execute in ' + dimId + ' run particle minecraft:end_rod ' + cx + ' ' + (yTop + 0.5) + ' ' + cz + ' 0.2 0.2 0.2 0.01 4 force')
    }
  }

  // ===========================================================================
  // 原生 StructureTemplate 单层 BoundingBox 精准打印（100% 保留 BlockEntity NBT）
  // ===========================================================================
  function placeSingleLayer(lvl, template, segOrigin, yWorld, xMin, zMin, xMax, zMax) {
    var bbox = new BoundingBox(xMin, yWorld, zMin, xMax, yWorld, zMax)
    var settings = new StructurePlaceSettings()
    if (typeof settings.setBoundingBox === 'function') {
      settings.setBoundingBox(bbox)
    } else {
      settings.m_74381_(bbox)
    }
    if (typeof template.placeInWorld === 'function') {
      return template.placeInWorld(lvl, segOrigin, segOrigin, settings, lvl.random, 2)
    }
    return template.m_230328_(lvl, segOrigin, segOrigin, settings, lvl.random, 2)
  }

  function startLayerPrintJob(srv, lvl, dimId, termPos, bpKey, onCompleteCb) {
    var bp = BLUEPRINTS[bpKey]
    var ox = termPos.x + bp.originRel.dx
    var oy = termPos.y + bp.originRel.dy
    var oz = termPos.z + bp.originRel.dz

    var sm = srv.getStructureManager()
    var loadedSegs = []
    for (var i = 0; i < bp.segments.length; i++) {
      var seg = bp.segments[i]
      var opt = sm.get(new ResourceLocation(seg.template))
      if (!opt.isPresent()) {
        return { ok: false, reason: '未找到结构模板 ' + seg.template }
      }
      loadedSegs.push({
        cfg: seg,
        tpl: opt.get(),
        origin: new BlockPos(ox + seg.dx, oy + seg.dy, oz + seg.dz)
      })
    }

    var job = {
      dimId: dimId,
      lvl: lvl,
      termPos: termPos,
      bpKey: bpKey,
      bp: bp,
      ox: ox,
      oy: oy,
      oz: oz,
      segs: loadedSegs,
      layer: 0,
      nextTick: tickNow + 2,
      onComplete: onCompleteCb || null
    }
    activeJobs.push(job)
    return { ok: true, job: job }
  }

  // ===========================================================================
  // Tick 驱动：全息轮廓预览 + 逐层 3D 打印引擎
  // ===========================================================================
  ServerEvents.tick(event => {
    tickNow++
    var srv = event.server

    // 1) 预览粒子心跳（每 15 tick 刷新一次，共 8 次 = 6 秒）
    if (previewJobs.length > 0) {
      var nextPrev = []
      for (var p = 0; p < previewJobs.length; p++) {
        var pj = previewJobs[p]
        if (tickNow >= pj.nextTick) {
          try {
            spawnHologramBounds(srv, pj.dimId, pj.ox, pj.oy, pj.oz, pj.bp)
          } catch (e) {}
          pj.left--
          pj.nextTick = tickNow + 15
        }
        if (pj.left > 0) nextPrev.push(pj)
      }
      previewJobs = nextPrev
    }

    // 2) 逐层 3D 全息打印
    if (activeJobs.length === 0) return
    var remain = []
    for (var i = 0; i < activeJobs.length; i++) {
      var job = activeJobs[i]
      if (tickNow < job.nextTick) {
        remain.push(job)
        continue
      }
      try {
        var yRel = job.layer
        var yWorld = job.oy + yRel
        var sx = job.bp.size.x
        var sz = job.bp.size.z
        var xMax = job.ox + sx - 1
        var zMax = job.oz + sz - 1

        // 先清掉该单层可能阻碍施工的地形方块（45x1x45 = 2,025 块 << 32,768）
        runSilent(srv, 'execute in ' + job.dimId + ' run fill ' + job.ox + ' ' + yWorld + ' ' + job.oz + ' ' + xMax + ' ' + yWorld + ' ' + zMax + ' minecraft:air')

        // 调用匹配高度区间的原生 StructureTemplate 单层落砖（完整保留 FramedBlocks camo NBT！）
        for (var s = 0; s < job.segs.length; s++) {
          var seg = job.segs[s]
          if (yRel >= seg.cfg.yMin && yRel <= seg.cfg.yMax) {
            placeSingleLayer(job.lvl, seg.tpl, seg.origin, yWorld, job.ox, job.oz, xMax, zMax)
          }
        }

        // 每层全息扫描光环粒子 + 节奏焊接音效
        var cx = job.ox + Math.floor(sx / 2) + 0.5
        var cz = job.oz + Math.floor(sz / 2) + 0.5
        var spread = (yRel < 27) ? 14.0 : 9.0
        runSilent(srv, 'execute in ' + job.dimId + ' run particle minecraft:end_rod ' + cx + ' ' + (yWorld + 0.6) + ' ' + cz + ' ' + spread + ' 0.2 ' + spread + ' 0.02 36 force')
        runSilent(srv, 'execute in ' + job.dimId + ' run particle minecraft:electric_spark ' + cx + ' ' + (yWorld + 0.6) + ' ' + cz + ' ' + spread + ' 0.2 ' + spread + ' 0.04 20 force')
        if (yRel % 4 === 0) {
          var pitch = (0.7 + (yRel / job.bp.size.y) * 0.9).toFixed(2)
          runSilent(srv, 'execute in ' + job.dimId + ' run playsound minecraft:block.beacon.ambient block @a ' + cx + ' ' + yWorld + ' ' + cz + ' 1.1 ' + pitch)
          runSilent(srv, 'execute in ' + job.dimId + ' run playsound minecraft:block.anvil.place block @a ' + cx + ' ' + yWorld + ' ' + cz + ' 0.45 ' + pitch)
        }

        job.layer++
        if (job.layer < job.bp.size.y) {
          job.nextTick = tickNow + job.bp.ticksPerLayer
          remain.push(job)
        } else {
          // 全部 53 层完工！
          var store = getStore(srv)
          store.putBoolean('done_' + posKey(job.dimId, job.termPos), true)
          store.remove('busy_' + posKey(job.dimId, job.termPos))
          runSilent(srv, 'execute in ' + job.dimId + ' run playsound minecraft:block.beacon.activate block @a ' + cx + ' ' + (job.oy + 10) + ' ' + cz + ' 1.8 1.0')
          if (job.onComplete) {
            job.onComplete(job)
          }
        }
      } catch (err) {
        console.error('[horizon_construct:tick] layer=' + job.layer + ' error: ' + formatErr(err))
        var stErr = getStore(srv)
        stErr.remove('busy_' + posKey(job.dimId, job.termPos))
      }
    }
    activeJobs = remain
  })

  // ===========================================================================
  // 施工终端右键交互（普通右键 = 全息勘测预览 | 潜行+右键 = 扣料逐层 3D 打印）
  // ===========================================================================
  BlockEvents.rightClicked(CONSTRUCTOR_ID, event => {
    var shouldCancel = false
    try {
      if (String(event.hand) !== 'MAIN_HAND') return
      var pl = event.player
      var lvl = event.level
      var srv = event.server
      if (!pl || !lvl || !srv || lvl.isClientSide()) return

      var bpPos = event.block.pos
      var dimId = String(lvl.dimension)
      var pKey = posKey(dimId, bpPos)
      var store = getStore(srv)
      var bp = BLUEPRINTS[DEFAULT_BP_KEY]

      if (store.getBoolean('busy_' + pKey)) {
        pl.tell(Text.of('§b[HORIZON 全息施工] 正在逐层 3D 打印中，请稍候...'))
        shouldCancel = true
      } else if (store.getBoolean('done_' + pKey)) {
        var cxDone = bpPos.x + bp.originRel.dx + 22
        var czDone = bpPos.z + bp.originRel.dz + 22
        pl.tell(Text.of('§a[HORIZON 全息施工] 该施工终端已完成「' + bp.title + '」建造！核心厅=(' + cxDone + ',' + (bpPos.y + 3) + ',' + czDone + ') | 东侧生存应力口=(' + (cxDone + 17) + ',' + (bpPos.y + 2) + ',' + czDone + ')'))
        shouldCancel = true
      } else {
        var ox = bpPos.x + bp.originRel.dx
        var oy = bpPos.y + bp.originRel.dy
        var oz = bpPos.z + bp.originRel.dz
        var isSneaking = Boolean(pl.isCrouching && pl.isCrouching())
        var isCreative = Boolean(pl.isCreative && pl.isCreative())

        // 统计当前可用预制构件（相邻箱子 + 玩家背包）
        var missingLines = []
        var statusParts = []
        for (var c = 0; c < bp.costs.length; c++) {
          var cost = bp.costs[c]
          var have = countAvailable(lvl, bpPos, pl, cost.item)
          var okFlag = isCreative || have >= cost.count
          statusParts.push((okFlag ? '§a' : '§c') + cost.label + ' ' + have + '/' + cost.count)
          if (!okFlag) {
            missingLines.push(cost.label + ' 缺少 ' + (cost.count - have) + ' 个')
          }
        }

        if (!isSneaking) {
          // 普通右键：启动 6 秒全息轮廓预览 + 汇报状态与维度预警
          previewJobs.push({ dimId: dimId, ox: ox, oy: oy, oz: oz, bp: bp, left: 8, nextTick: tickNow })
          var dimTip = (bp.warnOverworld && dimId === 'minecraft:overworld')
            ? '\n§c[警告] 当前位于主世界！地表大气阻尼会淹没深空信号，建议在月球或地球轨道部署！'
            : '\n§b[维度确认] 低大气干扰环境，适合部署深空监听阵列。'
          var actionTip = isCreative
            ? '\n§e创造模式：§f潜行 + 右键§e 立刻免费启动 8 秒逐层全息 3D 打印！'
            : '\n§e将预制构件放入终端相邻箱子或背包后，§f潜行 + 右键§e 立刻启动 8 秒逐层全息 3D 打印！'
          pl.tell(Text.of(
            '§b[HORIZON 全息勘测] 目标：' + bp.title + ' | 占地 X[' + ox + '..' + (ox + bp.size.x - 1) + '] Z[' + oz + '..' + (oz + bp.size.z - 1) + ']（正门朝北面向你）\n' +
            '§7材料检查：' + statusParts.join(' §7| ') + dimTip + actionTip
          ))
          runSilent(srv, 'execute in ' + dimId + ' run playsound minecraft:block.beacon.power_select block @a ' + bpPos.x + ' ' + bpPos.y + ' ' + bpPos.z + ' 0.8 1.25')
          shouldCancel = true
        } else {
          // 潜行 + 右键：扣料并启动 53 层全息 3D 打印
          if (!isCreative && missingLines.length > 0) {
            pl.tell(Text.of('§c[HORIZON 施工中断] 预制构件不足：' + missingLines.join('；') + '（可将预制件放在终端旁边箱子里或随身背包内）。'))
            runSilent(srv, 'execute in ' + dimId + ' run playsound minecraft:block.note_block.bass block @a ' + bpPos.x + ' ' + bpPos.y + ' ' + bpPos.z + ' 1.0 0.5')
            shouldCancel = true
          } else {
            if (!isCreative) {
              consumeMaterials(lvl, bpPos, pl, bp.costs)
            }
            store.putBoolean('busy_' + pKey, true)
            var started = startLayerPrintJob(srv, lvl, dimId, bpPos, DEFAULT_BP_KEY, job => {
              var cxF = job.ox + 22
              var czF = job.oz + 22
              // 同步记录坐标给 /horizon_array place_core / test_power 兼容复用！
              var arrPd = srv.persistentData
              if (!arrPd.contains('horizon_array_probe')) arrPd.put('horizon_array_probe', {})
              var arrStore = arrPd.getCompound('horizon_array_probe')
              arrStore.putString('last_full_dim', job.dimId)
              arrStore.putInt('last_full_cx', cxF)
              arrStore.putInt('last_full_refY', job.oy + 1)
              arrStore.putInt('last_full_cz', czF)
              pl.tell(Text.of(
                '§a[HORIZON 竣工] 「' + job.bp.title + '」53 层全息 3D 打印完成！\n' +
                '§7下一步：走入中央 11×11 大厅安放核心控制器与 3 独立仓，并在东侧应力接口 (' + (cxF + 17) + ', ' + (job.oy + 2) + ', ' + czF + ') 接入动力后右键激活终端！'
              ))
            })
            if (!started.ok) {
              store.remove('busy_' + pKey)
              pl.tell(Text.of('§c[HORIZON 施工失败] ' + started.reason))
            } else {
              pl.tell(Text.of('§b[HORIZON 全息施工] ' + (isCreative ? '创造直测模式' : '预制构件已扣除') + '，正在以 3D 激光逐层打印「' + bp.title + '」（约 8 秒）...'))
            }
            shouldCancel = true
          }
        }
      }
    } catch (err) {
      console.error('[horizon_construct:rightClick] ' + formatErr(err))
    }
    if (shouldCancel) event.cancel()
  })

  // ===========================================================================
  // OP 调试与无头 dev-server 端到端 53 层真跑自测指令：/horizon_construct ...
  // ===========================================================================
  ServerEvents.commandRegistry(event => {
    var root = Commands.literal('horizon_construct').requires(src => src.hasPermission(2))

    root.then(Commands.literal('status').executes(ctx => {
      ctx.source.sendSuccess(Text.of('§b[HORIZON 全息施工] 进行中任务=' + activeJobs.length + ' | 预览任务=' + previewJobs.length), false)
      return 1
    }))

    root.then(Commands.literal('selftest').executes(ctx => {
      try {
        var srv = ctx.source.server
        var lvl = srv.overworld()
        var dimId = 'minecraft:overworld'
        var tx = 300
        var ty = 190
        var tz = 300
        var termPos = new BlockPos(tx, ty, tz)
        var chestPos = new BlockPos(tx, ty + 1, tz)
        var bp = BLUEPRINTS[DEFAULT_BP_KEY]

        // Force-load 45x45 area + terminal
        runSilent(srv, 'execute in ' + dimId + ' run forceload add ' + (tx - 32) + ' ' + (tz - 8) + ' ' + (tx + 32) + ' ' + (tz + 56))
        runSilent(srv, 'execute in ' + dimId + ' run setblock ' + tx + ' ' + ty + ' ' + tz + ' ' + CONSTRUCTOR_ID)
        runSilent(srv, 'execute in ' + dimId + ' run setblock ' + tx + ' ' + (ty + 1) + ' ' + tz + ' minecraft:chest')

        // Populate chest with exact required prefab kits (32 + 32 + 8)
        var chestBE = lvl.getBlockEntity(chestPos)
        var cap = chestBE.getCapability(ForgeCapabilities.ITEM_HANDLER, null).orElse(null)
        cap.insertItem(0, Item.of('horizon:megastructure_foundation_kit', 32), false)
        cap.insertItem(1, Item.of('horizon:megastructure_armor_kit', 32), false)
        cap.insertItem(2, Item.of('horizon:megastructure_mechanism_kit', 8), false)

        // Verify count & consume from adjacent chest
        var c0 = countAvailable(lvl, termPos, null, 'horizon:megastructure_foundation_kit')
        var c1 = countAvailable(lvl, termPos, null, 'horizon:megastructure_armor_kit')
        var c2 = countAvailable(lvl, termPos, null, 'horizon:megastructure_mechanism_kit')
        consumeMaterials(lvl, termPos, null, bp.costs)
        var rem0 = countAvailable(lvl, termPos, null, 'horizon:megastructure_foundation_kit')
        var rem1 = countAvailable(lvl, termPos, null, 'horizon:megastructure_armor_kit')
        var rem2 = countAvailable(lvl, termPos, null, 'horizon:megastructure_mechanism_kit')
        var consumeOk = (c0 === 32 && c1 === 32 && c2 === 8 && rem0 === 0 && rem1 === 0 && rem2 === 0)

        var started = startLayerPrintJob(srv, lvl, dimId, termPos, DEFAULT_BP_KEY, job => {
          try {
            // Check 3 key points across Seg1 (FramedBlocks camo + bearing) and Seg2 (white calcite dish)
            var slopePos = new BlockPos(job.ox + 22, job.oy + 11, job.oz + 5)
            var slopeBE = lvl.getBlockEntity(slopePos)
            var camoOk = false
            var camoStr = 'NONE'
            if (slopeBE && typeof slopeBE.getCamo === 'function') {
              var camo = slopeBE.getCamo()
              if (camo && !camo.isEmpty()) {
                camoStr = String(camo.getState())
                camoOk = camoStr.indexOf('polished_cut_calcite') >= 0
              }
            }
            var bearingId = String(lvl.getBlock(job.ox + 22, job.oy + 26, job.oz + 22).id)
            var bearingOk = (bearingId === 'create:mechanical_bearing')
            // Scan dish upper zone for white calcite blocks
            var dishWhiteCount = 0
            for (var dx = 10; dx <= 34; dx += 3) {
              for (var dy = 34; dy <= 48; dy += 3) {
                for (var dz = 16; dz <= 32; dz += 3) {
                  var bid = String(lvl.getBlock(job.ox + dx, job.oy + dy, job.oz + dz).id)
                  if (bid.indexOf('polished_cut_calcite') >= 0 || bid === 'minecraft:white_concrete') {
                    dishWhiteCount++
                  }
                }
              }
            }
            var pass = consumeOk && camoOk && bearingOk && dishWhiteCount > 5
            var resMsg = '[HORIZON_CONSTRUCT_SELFTEST] consumeOk=' + consumeOk + ' framedCamoOk=' + camoOk + '(' + camoStr + ') bearingOk=' + bearingOk + ' dishWhiteHits=' + dishWhiteCount + ' PASS=' + pass
            console.info(resMsg)
          } finally {
            // Cleanup test build & force-loaded chunks
            runSilent(srv, 'execute in ' + dimId + ' run fill ' + job.ox + ' ' + job.oy + ' ' + job.oz + ' ' + (job.ox + 44) + ' ' + (job.oy + 13) + ' ' + (job.oz + 44) + ' minecraft:air')
            runSilent(srv, 'execute in ' + dimId + ' run fill ' + job.ox + ' ' + (job.oy + 14) + ' ' + job.oz + ' ' + (job.ox + 44) + ' ' + (job.oy + 27) + ' ' + (job.oz + 44) + ' minecraft:air')
            runSilent(srv, 'execute in ' + dimId + ' run fill ' + (job.ox + 6) + ' ' + (job.oy + 27) + ' ' + (job.oz + 13) + ' ' + (job.ox + 39) + ' ' + (job.oy + 53) + ' ' + (job.oz + 37) + ' minecraft:air')
            runSilent(srv, 'execute in ' + dimId + ' run setblock ' + tx + ' ' + ty + ' ' + tz + ' minecraft:air')
            runSilent(srv, 'execute in ' + dimId + ' run setblock ' + tx + ' ' + (ty + 1) + ' ' + tz + ' minecraft:air')
            var stDone = getStore(srv)
            stDone.remove('done_' + posKey(dimId, termPos))
            runSilent(srv, 'execute in ' + dimId + ' run forceload remove ' + (tx - 32) + ' ' + (tz - 8) + ' ' + (tx + 32) + ' ' + (tz + 56))
          }
        })

        ctx.source.sendSuccess(Text.of('§b[HORIZON] 已启动 53 层全息施工端到端自测 (started=' + started.ok + ', consumeOk=' + consumeOk + ')'), false)
        return (started.ok && consumeOk) ? 1 : 0
      } catch (err) {
        console.error('[horizon_construct:selftest] ' + formatErr(err))
        return 0
      }
    }))

    event.register(root)
  })
})()
