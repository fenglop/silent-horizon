// =============================================================================
// T3 首座巨构「深空监听阵列」核心部件生存合成配方
// =============================================================================
// 定位：串联 Create + Mekanism + AE2 + Ad Astra 月球戴斯（星型总线），
//       将首座巨构的 5 个核心功能方块全部纳入生存可合成闭环：
//   1) horizon:deep_space_listening_array  核心控制器（绑定 T2 轨道光谱密钥 + 月球戴斯）
//   2) horizon:array_energy_hatch          阵列高能输入仓
//   3) horizon:array_item_input            阵列数据载片输入仓
//   4) horizon:array_item_output           阵列信号数据输出仓
//   5) horizon:array_activator             深空阵列激活终端（绑定 Create 离合器）
// =============================================================================

ServerEvents.recipes(event => {
  // 1) 深空监听阵列核心控制器（登月获得戴斯锭 + T2 轨道光谱密钥后解锁制作）
  event.shaped('horizon:deep_space_listening_array', [
    'DED',
    'LKL',
    'DSD'
  ], {
    D: 'ad_astra:desh_ingot',
    E: 'mekanism:elite_control_circuit',
    L: 'horizon:t2_logic_core',
    K: 'horizon:orbital_spectrum_key',
    S: 'mekanism:steel_casing'
  }).id('horizon:shaped/deep_space_listening_array')

  // 2) 阵列高能输入仓（FE 200,000）
  event.shaped('horizon:array_energy_hatch', [
    'SDS',
    'CBC',
    'SDS'
  ], {
    S: 'ad_astra:steel_plating',
    D: 'ad_astra:desh_ingot',
    C: 'mekanism:advanced_control_circuit',
    B: 'mekanism:basic_energy_cube'
  }).id('horizon:shaped/array_energy_hatch')

  // 3) 阵列数据载片输入仓（顶部漏斗标识输入方向）
  event.shaped('horizon:array_item_input', [
    'SHS',
    'DCD',
    'SRS'
  ], {
    S: 'ad_astra:steel_plating',
    H: 'minecraft:hopper',
    D: 'ad_astra:desh_ingot',
    C: 'ae2:calculation_processor',
    R: 'create:railway_casing'
  }).id('horizon:shaped/array_item_input')

  // 4) 阵列信号数据输出仓（底部漏斗镜像对称）
  event.shaped('horizon:array_item_output', [
    'SRS',
    'DCD',
    'SHS'
  ], {
    S: 'ad_astra:steel_plating',
    R: 'create:railway_casing',
    D: 'ad_astra:desh_ingot',
    C: 'ae2:engineering_processor',
    H: 'minecraft:hopper'
  }).id('horizon:shaped/array_item_output')

  // 5) 深空阵列激活终端（串联机械动力离合器与逻辑主板）
  event.shaped('horizon:array_activator', [
    'GEG',
    'DLD',
    'RCR'
  ], {
    G: 'mekanism:structural_glass',
    E: 'create:electron_tube',
    D: 'ad_astra:desh_ingot',
    L: 'horizon:t2_logic_core',
    R: 'create:railway_casing',
    C: 'create:clutch'
  }).id('horizon:shaped/array_activator')

  // 5b) 巨构全息施工终端（方案 A：投喂预制构件 8 秒 3D 逐层打印完整巨构）
  event.shaped('horizon:megastructure_constructor', [
    'GLG',
    'DBD',
    'SRS'
  ], {
    G: 'ad_astra:glowing_iron_pillar',
    L: 'horizon:t2_logic_core',
    D: 'ad_astra:desh_ingot',
    B: 'mekanism:steel_casing',
    S: 'create:polished_cut_calcite',
    R: 'create:railway_casing'
  }).id('horizon:shaped/megastructure_constructor')

  // 5c) 3 种通用巨构预制构件（供全息施工终端消耗，串联全包核心工业产线）
  event.shaped(Item.of('horizon:megastructure_foundation_kit', 2), [
    'DID',
    'PRP',
    'DID'
  ], {
    D: 'minecraft:deepslate_tiles',
    I: 'create:industrial_iron_block',
    P: 'ad_astra:iron_plating',
    R: 'create:railway_casing'
  }).id('horizon:shaped/megastructure_foundation_kit')

  event.shaped(Item.of('horizon:megastructure_armor_kit', 2), [
    'CWC',
    'FGF',
    'CWC'
  ], {
    C: 'create:polished_cut_calcite',
    W: 'minecraft:white_concrete',
    F: 'framedblocks:framed_slope',
    G: 'ad_astra:glowing_iron_pillar'
  }).id('horizon:shaped/megastructure_armor_kit')

  event.shaped(Item.of('horizon:megastructure_mechanism_kit', 2), [
    'BSB',
    'GLG',
    'DRD'
  ], {
    B: 'mekanism:boiler_casing',
    S: 'create:shaft',
    G: 'mekanism:structural_glass',
    L: 'horizon:t2_logic_core',
    D: 'ad_astra:desh_ingot',
    R: 'create:gearbox'
  }).id('horizon:shaped/megastructure_mechanism_kit')

  // 6) T3 火星航线校准核心：双态配方（联动「我找到你了」空间裂隙事件惩罚）
  //    - 正常态（未选安稳度日 / 已迎战打赢裂隙）：消耗 4 份深空异常信号数据包
  event.shaped('horizon:t3_aerospace_core', [
    'AEA',
    'DND',
    'AEA'
  ], {
    A: 'horizon:anomaly_signal_data',
    E: 'mekanism:elite_control_circuit',
    D: 'ad_astra:desh_ingot',
    N: 'ad_astra:rocket_nose_cone'
  }).modifyResult((grid, result) => {
    return global.HORIZON_RIFT_PACIFIED ? Item.empty : result
  }).id('horizon:shaped/t3_aerospace_core')

  //    - 静默惩罚态（选了「安稳度日」未洗白）：消耗 +1（需 5 份深空异常信号数据包）
  event.shaped('horizon:t3_aerospace_core', [
    'AEA',
    'ANA',
    'DED'
  ], {
    A: 'horizon:anomaly_signal_data',
    E: 'mekanism:elite_control_circuit',
    D: 'ad_astra:desh_ingot',
    N: 'ad_astra:rocket_nose_cone'
  }).modifyResult((grid, result) => {
    return global.HORIZON_RIFT_PACIFIED ? result : Item.empty
  }).id('horizon:shaped/t3_aerospace_core_pacified')

  // 7) T3 出口门锁：二阶火箭 NASA 工作台配方改用 horizon:t3_aerospace_core 替代顶部原版头锥
  //    强制闭环：登月挖戴斯 -> 建深空监听阵列 -> 产异常信号数据包 -> 解算火星航线 -> 造二阶火箭登火挖锇
  event.remove({ id: 'ad_astra:nasa_workbench/tier_2_rocket_from_nasa_workbench' })
  event.custom({
    type: 'ad_astra:nasa_workbench',
    ingredients: [
      { item: 'horizon:t3_aerospace_core' },
      { tag: 'ad_astra:desh_blocks' },
      { tag: 'ad_astra:desh_blocks' },
      { tag: 'ad_astra:desh_blocks' },
      { tag: 'ad_astra:desh_blocks' },
      { tag: 'ad_astra:desh_blocks' },
      { tag: 'ad_astra:desh_blocks' },
      { item: 'ad_astra:rocket_fin' },
      { item: 'ad_astra:desh_tank' },
      { item: 'ad_astra:desh_tank' },
      { item: 'ad_astra:rocket_fin' },
      { item: 'ad_astra:rocket_fin' },
      { item: 'ad_astra:desh_engine' },
      { item: 'ad_astra:rocket_fin' }
    ],
    result: {
      count: 1,
      id: 'ad_astra:tier_2_rocket'
    }
  }).id('horizon:nasa_workbench/tier_2_rocket')

  // 8) T4 终极采矿机：大幅提高数字型采矿机门槛（耐热合金 + 终极电路 + 火星航线核心 + 传送核心 + Robit）
  event.remove({ output: 'mekanism:digital_miner' })
  event.shaped('mekanism:digital_miner', [
    'CUC',
    'TRT',
    'CHC'
  ], {
    C: 'ad_astra:calorite_ingot',
    U: 'mekanism:ultimate_control_circuit',
    T: 'mekanism:teleportation_core',
    R: 'mekanism:robit',
    H: 'horizon:t3_aerospace_core'
  }).id('horizon:shaped/t4_digital_miner')
})
