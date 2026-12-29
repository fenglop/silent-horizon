StartupEvents.registry('item', event => {
  // === T0-T1 既有核心物品 ===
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

  // === T1-T2 工业与信息时代新增枢纽物品 ===
  // 5. T1 精密机械机芯（Create -> Mekanism 钢质机壳与逻辑主板的前置机电模块）
  event.create('horizon:t1_mechanical_core')
    .maxStackSize(64)
    .rarity('uncommon')
    .tooltip('§7由黄铜齿轮与精密连杆组装的标准化机械机芯')
    .tag('horizon:era1_components')

  // 6. 初代电磁转子（接入创想附加交流发电机）
  event.create('horizon:electromagnetic_rotor')
    .maxStackSize(64)
    .rarity('uncommon')
    .tooltip('§7缠绕高纯铜线圈的初代电磁感应转子')
    .tag('horizon:era1_components')

  // 7. 硅晶基板（打通 Create 与 Mekanism -> AE2 压印硅的双通道硅基原料）
  event.create('horizon:silicon_substrate')
    .maxStackSize(64)
    .rarity('common')
    .tooltip('§7用于半导体光刻与处理器压印的高纯单晶硅基板')
    .tag('forge:silicon')
    .tag('horizon:era2_materials')

  // 8. T2 集成逻辑主板（串联 Mekanism + AE2 控制器 + Ad Astra NASA 工作台的时代核心）
  event.create('horizon:t2_logic_core')
    .maxStackSize(64)
    .rarity('rare')
    .tooltip('§b融合机械、通用机械与 ME 逻辑电路的 T2 枢纽主板')
    .tag('horizon:era2_components')

  // 9. 大气阻尼异常残渣（地表高能实验受基础物理噪声干扰的异常产物）
  event.create('horizon:atmospheric_noise_residue')
    .maxStackSize(64)
    .rarity('uncommon')
    .tooltip('§d地表高能测试受观测阻尼干扰产生的异常结晶残渣')
    .tag('horizon:era2_materials')

  // 10. 近地轨道光谱密钥（破译阻尼残渣后指向无大气轨道实验的线索凭证）
  event.create('horizon:orbital_spectrum_key')
    .maxStackSize(16)
    .rarity('rare')
    .glow(true)
    .tooltip('§b从大气阻尼残渣中破译出的近地轨道无干扰光谱密钥')

  // 11. T3 深空异常信号数据包（由深空监听阵列在月球 / 近地轨道满效运行产出）
  event.create('horizon:anomaly_signal_data')
    .maxStackSize(16)
    .rarity('epic')
    .glow(true)
    .tooltip('§b由深空监听阵列在无大气环境下捕获的高信噪比脉冲数据包')
    .tag('horizon:era3_materials')

  // 12. T3 火星航线校准核心（消耗异常信号数据包解算，作为二阶火箭头锥总装门锁）
  event.create('horizon:t3_aerospace_core')
    .maxStackSize(16)
    .rarity('epic')
    .glow(true)
    .tooltip('§b融合深空脉冲校准参数的火星转移轨道导航核心（二阶火箭必需件）')
    .tag('horizon:era3_components')

  // === 通用巨构全息施工预制构件（供巨构全息施工终端 3D 逐层打印消耗） ===
  // 13. 巨构重型基座预制件
  event.create('horizon:megastructure_foundation_kit')
    .maxStackSize(64)
    .rarity('uncommon')
    .tooltip('§7封装深板岩基座、工业铁骨架与铁轨标线的标准化预制模块')
    .tag('horizon:megastructure_kits')

  // 14. 巨构洁白装甲预制件
  event.create('horizon:megastructure_armor_kit')
    .maxStackSize(64)
    .rarity('uncommon')
    .tooltip('§f封装磨制方解石洁白装甲、45° 框架斜面与冷青发光柱的预制模块')
    .tag('horizon:megastructure_kits')

  // 15. 巨构精密机电预制件
  event.create('horizon:megastructure_mechanism_kit')
    .maxStackSize(64)
    .rarity('rare')
    .tooltip('§b封装锅炉钢壳、Create 传动轴系、结构玻璃与宇航控制模块的预制核心')
    .tag('horizon:megastructure_kits')

  // === 先驱者黄铜合金三件套（T0 基础任务完成后赠送不毁版） ===
  event.create('horizon:brass_pickaxe', 'pickaxe')
    .tier('diamond')
    .speed(7.5)
    .maxDamage(1200)
    .rarity('rare')
    .tooltip('§6先驱者黄铜合金精密采矿镐（任务奖励版附带无法破坏）')

  event.create('horizon:brass_axe', 'axe')
    .tier('diamond')
    .speed(7.5)
    .attackDamageBonus(6.0)
    .maxDamage(1200)
    .rarity('rare')
    .tooltip('§6先驱者黄铜合金重型工程斧（任务奖励版附带无法破坏）')

  event.create('horizon:brass_sword', 'sword')
    .tier('diamond')
    .attackDamageBonus(4.5)
    .maxDamage(1200)
    .rarity('rare')
    .tooltip('§6先驱者黄铜合金近战防卫刃（任务奖励版附带无法破坏）')
})
