StartupEvents.registry('item', event => {
  // 1. 普通基础材料（最终 ID：horizon:salvaged_hull_plate）
  event.create('horizon:salvaged_hull_plate')
    .maxStackSize(64)
    .rarity('uncommon')                    // common / uncommon / rare / epic
    .tooltip('§7从坠毁着陆舱剥离的耐压合金蒙皮')
    .tag('horizon:era0_materials')

  // 2. 关键叙事/核心物品（不可堆叠 + 附魔光泽 + 防火）
  event.create('horizon:monolith_fragment')
    .unstackable()
    .rarity('rare')
    .glow(true)
    .fireResistant(true)
    .tooltip('§b1:4:9 比例的未知致密物质样本')

  // 3. 机械动力序列组装半成品（本包 kubejs-create 已支持该类型）
  event.create('horizon:incomplete_steam_core', 'create:sequenced_assembly')

  // 4. T1 -> T2 时代过渡凭证（由深空信号接收器译码产出，用于解锁通用机械冶金灌注机）
  event.create('horizon:t1_signal_decoded_core')
    .maxStackSize(16)
    .rarity('rare')
    .glow(true)
    .tooltip('§b从近地轨道背景噪点中分离出的首个规律脉冲记录')

  // 5. T2 电子工业过渡件（串联 AE2 赛特斯硅与机械动力冲压，替代基础控制电路原先消耗的锇锭）
  event.create('horizon:silicon_substrate')
    .maxStackSize(64)
    .rarity('uncommon')
    .tooltip('§7经赛特斯硅与铜板压合的原型微电路基板')
    .tag('horizon:era2_materials')
})
