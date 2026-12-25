# Silent Horizon (MC 1.20.1 / Forge 47.4.29) — MBD2 与双端开发经验手册

> **⚠️ 迁移指针（2026-12-20）**：本文档的全部有效实测内容（含 MBD2/LDLib/GeckoLib 4.8.6、`create:train_door`、3 种建筑工具链与待测项）已无损迁入单一技术真源 `AGENTS.md` 与 `docs/runbooks/`（见 `docs/runbooks/mbd2_ldlib.md`、`create_blueprints.md`、`architecture_schematics.md`、`hypotheses_and_unknowns.md`）。原正文暂保留防死链，后续请只更新 `docs/runbooks/`，待人工确认后再清理本文件。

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

---

## 3. 巨构建筑与 MBD2 3D 混合渲染管线（2026-12-16 实测研究资产）

### 3.1 双模式并存策略（已拍板保留）

- **模式 A（35~45 格大型巨构主路线）：保留方块建筑本体 + MBD2 局部 3D 动态核心**
  - 建筑本体全部使用真实方块搭建（有碰撞箱、人可进出交互，单轴控制在 `<= 48` 格以兼容原版 Structure `.nbt`），MBD2 只校验中央解耦核心区（约 `9x9`~`13x13`）；
  - 未成型时控制器为普通静态方块，成型通电后在控制器上切换为 `Geckolib 模型`，仅在核心位置叠加 1 个 Blockbench 手工雕刻的 3D 旋转发光核心。
- **模式 B（`3x3`~`7x7` 中型精密机器保留路线）：成型后隐藏原方块，整机替换为 3D 模型**
  - 适用于科研终端、高能锻造台等中型特种机器；**严禁用于 40 格大型巨构**，避免高模贴图拉伸、画风割裂、碰撞箱穿模及美术工作量爆炸。

### 3.2 三种建筑起型工具链实测边界

| 工具链 | 适用范围 | 已验证能力与硬伤 |
| :--- | :--- | :--- |
| **Python 参数化直出**（`.nbt` `DataVersion=3465` + Sponge v2 `.schem`） | 极速工程白盒、强数学规则结构（`1:4:9` 黑碑、通道、接口标线） | 可严格校验真实 Mod BlockState 并保留可进入内饰，但无实时三维视觉反馈，小尺度方块拼接偏积木感，**不作最终精品建筑成品**。 |
| **概念图 -> AI 3D（Tripo3D / Meshy）-> Blender 减面 -> ObjToSchematic / Bloxelizer** | 40~60 格异形大轮廓粗坯（锁死 4~6 色工业板） | 远看圆弧与比例接近概念图，但存在近看杂色噪点、无室内动线、背面易畸变、不识别 Mod 异形块等局限，必须经 `WorldEdit //replace` 与人工精修。 |
| **Axiom（独立 Fabric 1.20.1 建图实例）+ `FramedBlocks` / `Create` 精修** | 正式大型巨构主力起型与收口 | 旋转成型/路径放样可快速拉出 40 格平滑大圆弧并导出 `.schem`/`.nbt` 迁入 Forge 主包；**严禁将 Sinytra Connector 引入正式整合包**。 |

### 3.3 MBD2 1.0.40 + GeckoLib 4.8.6 实机踩坑与资产规范

1. **中文 UI 名称与新建入口**
   - `GeckolibRenderer` 在中文编辑器里显示为 **`Geckolib 模型`**。
   - 必须在左下角 `资源 -> 渲染器` 面板空白处**右键新建**，不要在已有的 `shaft` 条目里修改。
2. **资源路径与格式约定**
   - 几何模型：`ldlib/assets/mbd2/geo/<name>.geo.json`（Bedrock `format_version: "1.12.0"`）
   - 动画文件：`ldlib/assets/mbd2/animations/<name>.animation.json`（`format_version: "1.8.0"`）
   - 贴图文件：`ldlib/assets/mbd2/textures/block/<name>.png`（`64x64` 或 `128x128` RGBA；夜光部位可配 `_glowmask.png` 并开启编辑器 **`使用发光层`**）。
3. **生效与动画播放避坑（实机已确认）**
   - 新增模型/贴图文件后，客户端必须按 **`F3 + T`** 重载资源包才能在文件选择器中识别。
   - 填路径优先点 **`从文件选择`** 按钮（手动输入文字须按 `Enter` 确认，否则预览仍停留在默认 `fire_pedestal`）。
   - 必须点亮 **`状态动画调度`** 开关（实心圆点），并在 `原始动画组` 中将机器状态名（如 `base` / `waiting`、`working`）一一映射到动画文件中的循环动画名（`idle`、`working`）。
4. **Create 6.0.8 气密门结构导出注意点**
   - `create:train_door` 写入 `.nbt` / `.schem` 时必须显式设置 `visible="true"` 并成对写入 `half="lower"` 与 `half="upper"`，否则门扇可能隐形或无法正常右键开合。
5. **精细度边界与“白模先通、美术后换皮”解耦铁律**
   - 代码生成或早期测试的 3D 立方体组合仅作白模验证管线；正式 3D 核心须由美术在 **Blockbench（配合 `GeckoLib Animation Utils` 插件）** 制作多层机械细节、手绘 AO 贴图与开合动画，完成后**同名覆盖** `ldlib/assets/mbd2/` 下对应 3 个文件即可零改逻辑完成换皮。

### 3.4 待进一步实测项

- 核心区 `11x11`（`create:railway_casing` 标线）的 MBD2 `Pattern` 校验与 40 格大建筑外壳解耦联调；
- `_glowmask.png` 自发光层与后续光影（Oculus）的渲染兼容性；
- 建筑队友在独立 Fabric `Axiom` 实例导出的 `.schem` 迁入本包 `Forge 1.20.1` 的实操流程验证。
