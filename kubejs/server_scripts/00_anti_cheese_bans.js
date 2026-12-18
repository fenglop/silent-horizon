// 集中防逃课配方移除清单（参考 CTI bbbban.js 按模组职责集中维护）
// 说明：此处只移除跨时代廉价逃课配方，不禁用合法过渡产线
ServerEvents.recipes(event => {
  const bannedRecipeIds = [
    // 堵死 Ad Astra 电力高炉廉价 1 铁 + 1 煤 -> 1 钢逃课配方（保留电力高炉其余烧炼功能）
    'ad_astra:alloying/steel_ingot_from_alloying_iron_ingot_and_coals',
  ]

  for (const id of bannedRecipeIds) {
    event.remove({ id: id })
  }
})
