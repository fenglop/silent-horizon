// T2 火星锁锇过渡工艺：
// 1. 原型硅基基板：AE2 赛特斯硅 (ae2:silicon) + 铜板 (#forge:plates/copper) 经机械动力工作盆冲压 (create:compacting)
// 2. 基础控制电路：移除原版锇锭灌注配方，改用 horizon:silicon_substrate + 红石灌注 (20 mB)
// 3. 钢制机壳：移除原版锇锭配方，中心件改用 horizon:salvaged_hull_plate（盘活 T0 探索与保底产线）
// 注：速度升级、风力发电机、提纯仓、电解核心、锇压缩机等仍保留原版锇锭需求，锁在 T3 火星锇矿之后。
ServerEvents.recipes(event => {
  // 1) 原型硅基基板（机械动力：工作盆 + 动力冲压机，无需加热）
  event.recipes.create.compacting(
    'horizon:silicon_substrate',
    ['ae2:silicon', '#forge:plates/copper']
  ).id('horizon:create/compacting/silicon_substrate')

  // 2) 基础控制电路：用原型硅基基板替代原版锇锭（精确匹配 Mekanism 10.4.16 JSON schema）
  event.remove({ id: 'mekanism:control_circuit/basic' })
  event.custom({
    type: 'mekanism:metallurgic_infusing',
    chemicalInput: {
      amount: 20,
      tag: 'mekanism:redstone'
    },
    itemInput: {
      ingredient: {
        item: 'horizon:silicon_substrate'
      }
    },
    output: {
      item: 'mekanism:basic_control_circuit'
    }
  }).id('horizon:mekanism/metallurgic_infusing/basic_control_circuit')

  // 3) 钢制机壳：中心件由锇锭改为回收船体装甲板
  event.remove({ id: 'mekanism:steel_casing' })
  event.shaped('mekanism:steel_casing', [
    'SGS',
    'GOG',
    'SGS'
  ], {
    S: '#forge:ingots/steel',
    G: '#forge:glass/silica',
    O: 'horizon:salvaged_hull_plate'
  }).id('horizon:shaped/steel_casing')
})
