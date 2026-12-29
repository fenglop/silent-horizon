// =============================================================================
// Step 1 新增高价值模组轻量阶段门控（防止 T0/T1 过早逃课）
// =============================================================================
// 1. Create Ore Excavation 1.6.6：已拆包核实 15 条默认矿脉不含任何锇矿（火星锁锇零漏洞），无需删脉。
// 2. Flux Networks（通量网络）：将 fluxnetworks:flux_core 锚定至 T2 集成逻辑主板，
//    使跨维度无线供电在 T2 中后期 / T3 月球监听阵列阶段解锁（1 块主板产 4 个核心，零枯燥肝度）。
// 3. TaCZ（永恒枪械工坊）：将 tacz:gun_smith_table 锚定至 T1 结构钢 + 黄铜机壳 + T1 精密机械机芯，
//    防止 T0 裸木铁直造现代突击步枪，同时保证玩家进入 T2 后可充分整备军械迎战 T3 裂隙小队。
// =============================================================================

ServerEvents.recipes(event => {
  // 1) 通量核心（fluxnetworks:flux_core）：原版 4 粉 + 4 黑曜石 + 1 末影之眼 -> 纳入 T2 集成逻辑主板
  event.remove({ id: 'fluxnetworks:fluxcore' })
  event.shaped(Item.of('fluxnetworks:flux_core', 4), [
    'FOF',
    'OLO',
    'FEF'
  ], {
    F: 'fluxnetworks:flux_dust',
    O: 'minecraft:obsidian',
    L: 'horizon:t2_logic_core',
    E: 'minecraft:ender_eye'
  }).id('horizon:shaped/flux_core_t2_gate')

  // 2) TaCZ 枪械工作台（tacz:gun_smith_table）：原版木头+铁 -> 纳入 T1 结构钢 + 黄铜机壳 + 精密机械机芯
  event.remove({ id: 'tacz:gun_smith_table' })
  event.shaped('tacz:gun_smith_table', [
    'SSS',
    'CMC',
    'S S'
  ], {
    S: '#forge:ingots/steel',
    C: 'create:brass_casing',
    M: 'horizon:t1_mechanical_core'
  }).id('horizon:shaped/tacz_gun_smith_table_t1_gate')
})
