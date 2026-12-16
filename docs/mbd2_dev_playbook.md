# Silent Horizon (MC 1.20.1 / Forge 47.4.29) — MBD2 与双端开发经验手册

> 适用基线：`MC 1.20.1` · `Forge 47.4.29` · `Multiblocked2 1.0.40` · `LDLib 1.0.52.a` · `Create 6.0.8` · `Mekanism 10.4.16` · `Ad Astra 1.15.21` · `EMI 1.1.24`

## 0. 研究资产保质期与推翻原则

**默认复用，遇界必验，以当前实测为准。**
- 平时直接复用本手册结论，仅在以下 3 种情况触发怀疑与复验：
  1. **版本变更**：升级了 MBD2、LDLib、Forge 或核心科技模组；
  2. **实测冲突**：按手册执行但结果与游戏实测不符（当前日志、字节码与实测高于旧笔记）；
  3. **跨场景外推**：从 `3x3x3` 单控制器自带槽位外推到 `9x9x9` 带独立仓位（`MBDPartMachine`）的巨构。
- 一旦推翻旧结论，需同步更新本文件并标注日期。

---

## 1. MBD2 1.0.40 + LDLib 1.0.52.a 已验证坑点

1. **UI 控件 ID 必须带 `ui:` 前缀**
   - `IUIProviderTrait.uiPrefixName()` 返回 `"ui:" + traitName`。
   - 物品槽必须命名为 `ui:<traitName>_0`（匹配 `^ui:<name>_[0-9]+$`）；FE 能量条命名为 `ui:<traitName>`（以及 `ui:<traitName>_text`）；内置固定 ID 为 `ui:progress_bar`、`ui:machine_name`、`ui:fuel_bar`、`ui:xei_lookup`。
2. **玩家输入槽 `guiIO` 设 `BOTH`**
   - `ItemSlotCapabilityTraitDefinition.initTraitUI()` 使用 `guiIO.support(IO.OUT)` 决定能否从界面取出物品。
   - 因此可手工放取的输入槽需设 `guiIO = BOTH`（同时保持 `recipeHandlerIO = IN` 与 `capabilityIO = IN`），纯输出槽设 `guiIO = OUT`。
3. **`/mbd2 reload_machine_projects` 后必须重放控制器**
   - 重载会创建新的 `TraitDefinition` 对象，但 `MBDMachine.getTraitByDefinition()` 用 `==` 引用比对，不会替换已放置在世界中的旧方块实体里的 `additionalTraits`。
   - **验收动作**：每次重载改过 Trait/UI 的机器后，挖掉旧控制器重放并重新成型，或退存档重进。
4. **`.mb` 与 `.rt` 为未压缩二进制 NBT**
   - 非 GZip、非 JSON；`PredicateBlocks.blocks` 必须为 `ArrayPayload` 包裹 `NbtTagPayload(t=11)` + `StringTag`。
   - 脚本批量修补前需先对原字节做一次“读->写->逐字节一致”无损校验，严格区分 `TAG_Byte`/`TAG_Int`/`TAG_Float`。
5. **FE 能量条贴图路径**
   - `mbd2:textures/gui/forge_energy.png` 仅是小图标；进度条需用 `mbd2:textures/gui/energy_bar_background.png`（`border_texture`，42x14，border 1x1）+ `mbd2:textures/gui/energy_bar_base.png`（`resource_texture`）。
6. **`/mbd2_editor` + EMI 按 `ESC` 崩溃**
   - 已由 `kubejs/startup_scripts/01_fix_mbd2_emi_esc.js`（IIFE 作用域恢复 `Editor.INSTANCE`）修复，新增 Startup 脚本写 Rhino 顶层变量时同样注意使用 IIFE 避免重声明报错。

---

## 2. 双端工作流与编码规范

- **单一真源 + Junction 同步**：所有修改只写入 `D:\MC-Modpack\silent-horizon`，通过 4 条 Junction（`kubejs`、`config`、`defaultconfigs`、`ldlib`）同时同步到 PCL2 客户端与 `D:\MC-Modpack\dev-server`。
- **排错三步闭环**：`看双端 latest.log -> javap 查目标 jar 真实字节码 -> 先无头跑通 dev-server 冒烟测试再进客户端`。
- **编码铁律**：
  - MC 读取的 `.json` / `.js` / `.toml` / `.gitignore` / `.packwizignore` 一律 **UTF-8 无 BOM + LF**。
  - Windows PowerShell 5.1 含中文 `.ps1` 脚本一律 **UTF-8 带 BOM**。
  - PowerShell 操作含 `[` 的 Mod 文件名必须使用 `-LiteralPath`。
- **已确认配方兼容边界**：
  - `Almost Unified` 的 `priorityOverrides` 为单个 modid 字符串（非数组）。
  - `Ad Astra 1.15.21` 金星砂岩 tag 缺失已由 `kubejs/server_scripts/01_compat_fixes.js` 兜底。
  - `Create 6.0.8` 含板材无钢锭，钢锭与矿粉统一走 `Mekanism 10.4.16`。
