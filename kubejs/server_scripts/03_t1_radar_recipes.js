// T0-T1 生存闭环配方：
// 1. T0 可选物品保底获取（与 Phase C 遗迹箱子构成双通道，防多人服拿空卡任务）
// 2. T1 机械动力序列组装：产出 horizon:test_radar_controller（使用 horizon:incomplete_steam_core 过渡件）
// 3. T2 入口门槛：mekanism:metallurgic_infuser 需消耗雷达译码产出的 horizon:t1_signal_decoded_core
ServerEvents.recipes(event => {
  // 1) T0 回收船体装甲板：保底工作台合成（2 铁锭 + 1 铜锭 + 1 安山岩）
  event.shaped('horizon:salvaged_hull_plate', [
    'IA',
    'CI'
  ], {
    I: '#forge:ingots/iron',
    C: '#forge:ingots/copper',
    A: 'minecraft:andesite'
  }).id('horizon:shaped/salvaged_hull_plate_fallback')

  // 2) T0/T1 黑碑残片：保底加热搅拌合成（1 黑曜石 + 4 深板岩 + 1 红石 -> 1 黑碑残片）
  event.recipes.create.mixing(
    'horizon:monolith_fragment',
    ['minecraft:obsidian', '4x minecraft:deepslate', 'minecraft:redstone']
  )
    .heated()
    .id('horizon:create/mixing/monolith_fragment_fallback')

  // 3) T1 终局控制器：机械动力序列组装（2 轮循环）
  //    monolith_fragment 当前为 unstackable(1)，故作为单次基底输入避免多轮机械手卡堆叠
  const inter = 'horizon:incomplete_steam_core'
  event.recipes.create.sequenced_assembly(
    ['horizon:test_radar_controller'],
    'horizon:monolith_fragment',
    [
      event.recipes.create.deploying(inter, [inter, 'horizon:salvaged_hull_plate']),
      event.recipes.create.deploying(inter, [inter, 'mekanism:ingot_steel']),
      event.recipes.create.deploying(inter, [inter, 'create:electron_tube']),
      event.recipes.create.pressing(inter, inter)
    ]
  )
    .transitionalItem(inter)
    .loops(2)
    .id('horizon:create/sequenced_assembly/test_radar_controller')

  // 4) T1 -> T2 入口门槛：重做通用机械冶金灌注机配方，接入 T1 雷达译码核心
  event.remove({ output: 'mekanism:metallurgic_infuser' })
  event.shaped('mekanism:metallurgic_infuser', [
    'SFS',
    'RCR',
    'SFS'
  ], {
    S: 'mekanism:ingot_steel',
    F: 'minecraft:furnace',
    R: 'minecraft:redstone',
    C: 'horizon:t1_signal_decoded_core'
  }).id('horizon:shaped/metallurgic_infuser')
})
