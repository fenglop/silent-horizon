// T1 蒸汽时代末期：机械动力烈焰人加热搅拌「土法炼钢」
// 设计意图：2 铁 + 4 煤/木炭 -> 1 钢（故意亏铁且需要烈焰人燃烧室，进 T2 换通用机械后实现 1:1 效率翻倍）
ServerEvents.recipes(event => {
  event.recipes.create.mixing(
    'mekanism:ingot_steel',                         // 产物：统一后的通用机械钢锭
    ['2x #forge:ingots/iron', '4x #minecraft:coals'] // 输入：2 铁锭 + 4 煤或木炭（用标签兼容木炭）
  )
    .heated()                                       // 门槛：工作盆下方必须有加热状态的烈焰人燃烧室
    .id('horizon:create/mixing/early_steel')        // 专属配方 ID，方便以后排查或用 Recipe Stages 上锁

  // 堵死 Ad Astra 电力高炉廉价 1 铁 + 1 煤 -> 1 钢逃课配方（保留电力高炉普通电熔炉/高炉烧矿功能）
  event.remove({ id: 'ad_astra:alloying/steel_ingot_from_alloying_iron_ingot_and_coals' })
})