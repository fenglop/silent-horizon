// T1 -> T2 工业与信息时代联动枢纽配方（MC 1.20.1 + Create 6.0.8 + Mekanism 10.4.16 + AE2 15.4.12 + Ad Astra 1.15.21）
// 设计原则：
// 1. 保留 T1 机械动力产线价值，在 T2 承担批量压印与芯片组装；
// 2. 枢纽件如钢质机壳/硅晶基板均提供双倍产出或双通道，避免无意义搓材料坐牢；
// 3. 大气阻尼残渣与轨道光谱密钥为 T2 末期提供可推进的生存与叙事闭环（后续可叠加 MBD2 DimensionCondition）。
ServerEvents.recipes(event => {
  const inter = 'horizon:incomplete_steam_core'

  // 1) T1 精密机械机芯（2 轮序列组装，单次产出 2 个）
  event.recipes.create.sequenced_assembly(
    [Item.of('horizon:t1_mechanical_core', 2)],
    'create:brass_casing',
    [
      event.recipes.create.deploying(inter, [inter, 'create:cogwheel']),
      event.recipes.create.deploying(inter, [inter, 'create:electron_tube']),
      event.recipes.create.pressing(inter, inter),
    ]
  )
    .transitionalItem(inter)
    .loops(2)
    .id('horizon:create/sequenced_assembly/t1_mechanical_core')

  // 2) 初代电磁转子（铜线圈 + 钢锭 + 传动杆 + T1 机芯 -> 2 个）
  event.shaped(Item.of('horizon:electromagnetic_rotor', 2), [
    'CSC',
    'RKR',
    'CSC',
  ], {
    C: 'createaddition:copper_spool',
    S: 'mekanism:ingot_steel',
    R: 'create:shaft',
    K: 'horizon:t1_mechanical_core',
  }).id('horizon:shaped/electromagnetic_rotor')

  // 3) 交流发电机接入电磁转子（仅替换中心铁棒，确保单向依赖无死锁）
  event.replaceInput(
    { id: 'createaddition:mechanical_crafting/alternator' },
    '#forge:rods/iron',
    'horizon:electromagnetic_rotor'
  )

  // 4) 通用机械钢质机壳枢纽化升级（保留 05_t2_silicon_osmium_gate.js 的 1x 保底移除与配方；此处新增接入 T1 机械机芯的零锇 2x 量产路线）
  event.shaped(Item.of('mekanism:steel_casing', 2), [
    'SGS',
    'HKH',
    'SGS',
  ], {
    S: '#forge:ingots/steel',
    G: '#forge:glass/silica',
    H: 'horizon:salvaged_hull_plate',
    K: 'horizon:t1_mechanical_core',
  }).id('horizon:shaped/mekanism_steel_casing_hub')

  // 5) 原型硅基基板进阶倍增路线（入门配方 1x AE2 硅 + 铜板 保留在 05_t2_silicon_osmium_gate.js）
  //    T2 进阶：通用机械富集仓提纯（1 AE2 硅 -> 2 原型硅基基板）
  event.custom({
    type: 'mekanism:enriching',
    input: {
      ingredient: { item: 'ae2:silicon' },
    },
    output: {
      item: 'horizon:silicon_substrate',
      count: 2,
    },
  }).id('horizon:mekanism/enriching/silicon_substrate')

  // 6) 参考 CTI：Create 机械手批量压印 AE2 电路板（保留模板不消耗，单次产出 2 个）
  event.recipes.create.deploying(
    Item.of('ae2:printed_silicon', 2),
    ['horizon:silicon_substrate', 'ae2:silicon_press']
  ).keepHeldItem().id('horizon:create/deploying/printed_silicon')

  event.recipes.create.deploying(
    Item.of('ae2:printed_logic_processor', 2),
    ['#forge:ingots/gold', 'ae2:logic_processor_press']
  ).keepHeldItem().id('horizon:create/deploying/printed_logic_processor')

  event.recipes.create.deploying(
    Item.of('ae2:printed_calculation_processor', 2),
    ['ae2:certus_quartz_crystal', 'ae2:calculation_processor_press']
  ).keepHeldItem().id('horizon:create/deploying/printed_calculation_processor')

  event.recipes.create.deploying(
    Item.of('ae2:printed_engineering_processor', 2),
    ['#forge:gems/diamond', 'ae2:engineering_processor_press']
  ).keepHeldItem().id('horizon:create/deploying/printed_engineering_processor')

  // 7) Create 工作盆批量压合 AE2 处理器（4 组原料 + 2 红石 -> 4 成品处理器）
  const processors = [
    ['ae2:logic_processor', 'ae2:printed_logic_processor', 'logic_processor'],
    ['ae2:calculation_processor', 'ae2:printed_calculation_processor', 'calculation_processor'],
    ['ae2:engineering_processor', 'ae2:printed_engineering_processor', 'engineering_processor'],
  ]
  for (const [outItem, printedCircuit, slug] of processors) {
    event.recipes.create.compacting(
      Item.of(outItem, 4),
      [`4x ${printedCircuit}`, '4x ae2:printed_silicon', '2x minecraft:redstone']
    ).id(`horizon:create/compacting/${slug}_batch`)
  }

  // 8) T2 集成逻辑主板（串联 Create + Mekanism + AE2 三模组，产出 2 个）
  event.shaped(Item.of('horizon:t2_logic_core', 2), [
    'ASA',
    'BKB',
    'LSL',
  ], {
    A: 'mekanism:alloy_infused',
    S: 'horizon:silicon_substrate',
    B: 'mekanism:basic_control_circuit',
    K: 'horizon:t1_mechanical_core',
    L: 'ae2:logic_processor',
  }).id('horizon:shaped/t2_logic_core')

  // 9) 枢纽门锁：ME 控制器与 NASA 工作台接入 T2 集成逻辑主板
  event.replaceInput(
    { id: 'ae2:network/blocks/controller' },
    'ae2:engineering_processor',
    'horizon:t2_logic_core'
  )
  event.replaceInput(
    { id: 'ad_astra:nasa_workbench' },
    'minecraft:crafting_table',
    'horizon:t2_logic_core'
  )

  // 10) T2 末期：大气阻尼异常残渣与近地轨道光谱密钥
  event.recipes.create.mixing(
    Item.of('horizon:atmospheric_noise_residue', 2),
    ['horizon:t2_logic_core', '2x mekanism:alloy_infused', '2x ae2:fluix_crystal', '2x minecraft:amethyst_shard']
  )
    .heated()
    .id('horizon:create/mixing/atmospheric_noise_residue')

  event.shaped('horizon:orbital_spectrum_key', [
    'ACA',
    'EKE',
    'ACA',
  ], {
    A: 'horizon:atmospheric_noise_residue',
    C: 'mekanism:advanced_control_circuit',
    E: 'ae2:engineering_processor',
    K: 'horizon:t1_signal_decoded_core',
  }).id('horizon:shaped/orbital_spectrum_key')
})
