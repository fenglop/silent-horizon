# Runbook: MBD2 1.0.40 + LDLib 1.0.52.a + GeckoLib 4.8.6

> **适用范围**：Multiblocked2 多方块 UI/Trait 绑定、`.mb`/`.rt` 二进制结构修补、`/mbd2_editor` 避坑与巨构 3D 混合渲染双模式。
> **验证场景说明**：UI 与 Trait 规则均基于 `multiblocked2-1.20.1-1.0.40.jar` 字节码检查及 `horizon:test_radar_controller`（`3×3×3` 单控制器自带槽位：`1 × iron_ingot + 512 FE -> 40 tick -> 1 × diamond`）实测；外推至 `9×9×9` 独立仓位（`MBDPartMachine`）前须按 `AGENTS.md` 元原则触发复验。

---

## 1. UI 控件 `ui:` 前缀与正则匹配规则

`[ID: MC-MBD2-001 | Status: Verified | Baseline: MBD2 1.0.40 + LDLib 1.0.52.a | LastVerified: 2026-12-16]`

- **真实机制（字节码确认）**：
  - `IUIProviderTrait.uiPrefixName()` 返回 `"ui:" + getDefinition().getName()`。
  - `ItemSlotCapabilityTraitDefinition.initTraitUI()` 匹配正则 `^ui:<name>_[0-9]+$`。
  - `ForgeEnergyCapabilityTraitDefinition.initTraitUI()` 匹配正则 `^ui:<name>$` 与 `^ui:<name>_text$`。
- **标准做法**：
  - 物品槽 `id` 必须命名为 `ui:<trait名>_0`（例如 `ui:item_in_0`、`ui:item_out_0`）。
  - FE 能量条命名为 `ui:<trait名>`（以及可选文本 `ui:<trait名>_text`）。
  - 内置固定组件 ID：`ui:progress_bar`、`ui:machine_name`、`ui:fuel_bar`、`ui:xei_lookup`。
- **验收标准**：打开机器 UI 后，铁锭/物品可顺利放入对应槽位并正常触发配方绑定。

---

## 2. 玩家可交互输入槽 `guiIO` 必须设 `BOTH`

`[ID: MC-MBD2-002 | Status: Verified | Baseline: MBD2 1.0.40 + LDLib 1.0.52.a | LastVerified: 2026-12-16]`

- **真实机制（字节码确认）**：
  - `ItemSlotCapabilityTraitDefinition.initTraitUI()` 使用 `guiIO.support(IO.OUT)` 控制 `SlotWidget.setCanTakeItems(...)`，决定玩家能否从界面取出物品。
- **标准做法**：
  - 玩家可手工放取的输入槽务必设 `guiIO = BOTH`（同时保持 `recipeHandlerIO = IN` 与 `capabilityIO = IN`）。
  - 纯输出槽设 `guiIO = OUT`。
- **验收标准**：手放错物品到输入槽后，玩家可直接点击取回。

---

## 3. `/mbd2 reload_machine_projects` 后必须重放控制器

`[ID: MC-MBD2-003 | Status: Verified | Baseline: MBD2 1.0.40 + LDLib 1.0.52.a | LastVerified: 2026-12-16]`

- **真实机制（字节码确认）**：
  - `/mbd2 reload_machine_projects` 会创建新的 `TraitDefinition` 实例，但 `MBDMachine.getTraitByDefinition()` 使用 Java 引用相等（`==` / `if_acmpne`）比对，不会替换已放置在世界中的旧方块实体上的 `additionalTraits`。
- **标准做法**：
  - 每次执行 `/mbd2 reload_machine_projects` 修改了 Trait 或 UI 定义后，**必须挖掉旧控制器重放并重新成型**（或保存退回标题界面重进存档）。
- **验收标准**：重放成型后右键打开界面，槽位与配方交互恢复生效。

---

## 4. `.mb` 与 `.rt` 为未压缩二进制 NBT

`[ID: MC-MBD2-004 | Status: Verified | Baseline: MBD2 1.0.40 + LDLib 1.0.52.a | LastVerified: 2026-12-16]`

- **真实机制**：
  - `.mb` 与 `.rt` 是**未压缩二进制 NBT**（`TAG_Compound`），非 GZip、非 JSON。
  - `PredicateBlocks.blocks` 必须为 `ArrayPayload` 包裹 `NbtTagPayload(t=11)` + `StringTag`。
- **标准做法**：
  - 用 Python 脚本批量修补前，必须先对原文件字节跑一次“读 → 写 → 逐字节一致”的无损自检。
  - 严格保留并区分 `TAG_Byte` / `TAG_Int` / `TAG_Float` / `TAG_Double`。
- **验收标准**：无损往返字节一致，且 `dev-server` 无头启动零反序列化异常。

---

## 5. FE 能量条贴图路径

`[ID: MC-MBD2-005 | Status: Verified | Baseline: MBD2 1.0.40 + LDLib 1.0.52.a | LastVerified: 2026-12-16]`

- **真实机制**：
  - `mbd2:textures/gui/forge_energy.png` 只是 Trait 列表小图标，不是进度条背景。
- **标准做法**：
  - 空条使用 `border_texture` + `mbd2:textures/gui/energy_bar_background.png`（`42×14`，边框 `1×1`）。
  - 满条使用 `resource_texture` + `mbd2:textures/gui/energy_bar_base.png`（full height `1.0`）。
- **验收标准**：连接 MEK 创造能量立方后，UI 顶部能量条正常充能显示，不再渲染成小图标。

---

## 6. `/mbd2_editor` 打开 EMI 后按 `ESC` 崩溃修复

`[ID: MC-MBD2-006 | Status: Verified | Baseline: MBD2 1.0.40 + LDLib 1.0.52.a + EMI 1.1.24 | LastVerified: 2026-12-16]`

- **真实机制**：
  - LDLib 关闭编辑器时将 `Editor.INSTANCE` 置空；从 EMI 返回时 `EmiHistory.pop()` 重开旧 `MachineEditor`，导致 `MenuTab.<init>` 抛 `editor is null`。
- **标准做法**：
  - 已由 `kubejs/startup_scripts/01_fix_mbd2_emi_esc.js` 监听 `ScreenEvent$Opening`（用 **IIFE** 作用域包裹，防 Rhino 顶层变量重声明报错）恢复 `Editor.INSTANCE`。
  - 新增 Startup 脚本写 Rhino 顶层变量时同样必须使用 IIFE 包裹。
- **验收标准**：在 `/mbd2_editor` 内查看 EMI 后按 `ESC` 返回编辑器不崩溃。

---

## 7. 巨构建筑与 MBD2 3D 混合渲染双模式并存策略

`[ID: MC-MBD2-007 | Status: Verified | Baseline: MBD2 1.0.40 + GeckoLib 4.8.6 | LastVerified: 2026-12-16]`

| 模式 | 适用对象与尺寸 | 具体动作 | 约束 / 红线 |
| :--- | :--- | :--- | :--- |
| **模式 A（主路线）**<br>保留方块建筑本体 + MBD2 局部 3D 动态核心 | `35–45` 格大型巨构（如深空监听阵列、戴森接收器等，单轴 `<= 48` 格以兼容原版 Structure `.nbt`） | 建筑本体全用真实方块搭建（有碰撞箱、人可进出交互），MBD2 只校验中央解耦核心区（约 `9×9`~`13×13`，标线 `11×11` `create:railway_casing`）；未成型时控制器为静态方块，成型通电后切换 `Geckolib 模型`，仅在核心位叠加 1 个 Blockbench 手工雕刻 3D 旋转发光核心 | **严禁**把 40 格巨构整栋隐藏替换为 3D 模型；**严禁**引入 `Sinytra Connector` |
| **模式 B（保留路线）**<br>成型后隐藏原方块，整机替换为 3D 模型 | `3×3`~`7×7` 中型精密特种机器（如科研终端、高能锻造台） | 搭建小型校验结构并配置成型后隐藏原方块，控制器挂整机 `.geo.json` + 贴图 + 动画 | **严禁用于 40 格大型巨构**，避免高模贴图拉伸、画风割裂、碰撞箱穿模与美术工作量爆炸 |

- **解耦铁律（白模先通、美术后换皮）**：代码生成或早期测试的 3D 立方体组合仅作白模验证管线；正式 3D 核心由美术在 **Blockbench（配合 `GeckoLib Animation Utils` 插件）** 制作多层机械细节、手绘 AO 贴图与开合动画，完成后**同名覆盖** `ldlib/assets/mbd2/` 下对应 3 个文件，实现零改逻辑换皮。

---

## 8. MBD2 1.0.40 + GeckoLib 4.8.6 实机踩坑与资产规范

`[ID: MC-MBD2-008 | Status: Verified | Baseline: MBD2 1.0.40 + GeckoLib 4.8.6 | LastVerified: 2026-12-16]`

1. **中文 UI 名称与新建入口**：
   - `GeckolibRenderer` 在中文编辑器中显示为 **`Geckolib 模型`**。
   - 必须在左下角 **`资源 -> 渲染器`** 面板空白处**右键新建**，不要在已有的 `shaft` 条目里修改。
2. **3 件套资源路径与格式约定**：
   - 几何模型：`ldlib/assets/mbd2/geo/<name>.geo.json`（Bedrock `format_version: "1.12.0"`）
   - 动画文件：`ldlib/assets/mbd2/animations/<name>.animation.json`（`format_version: "1.8.0"`）
   - 贴图文件：`ldlib/assets/mbd2/textures/block/<name>.png`（`64×64` 或 `128×128` RGBA；夜光部位可配 `_glowmask.png` 并开启编辑器 **`使用发光层`**）
3. **生效与动画播放避坑（实机 + 字节码已确认，2026-12-27 校准）**：
   - 新增模型/贴图文件后，客户端必须按 **`F3 + T`** 重载资源包，才能在文件选择器中识别。
   - 填路径优先点 **`从文件选择`** 按钮；若手动输入文字，**必须按 `Enter` 确认**，否则预览仍停留在默认 `fire_pedestal`。
   - **主纹理与发光层路径规则（字节码确认）**：**「纹理路径」必须填主贴图**（如 `mbd2:textures/block/horizon_listening_core.png`），**严禁直接填 `_glowmask.png`**；点亮 **`使用发光层`** 后，`AutoGlowingGeoLayer` 会自动查找同名 `_glowmask.png`。
   - **状态树绑定与动画映射**：
     - `base` 状态（未成型 / 物品栏图标）保持 1×1 静态方块模型（`json_model`）；
     - `formed` 状态点亮渲染器并挂 `Geckolib 模型`，而 `working` / `waiting` / `suspend` 的渲染器开关均保持关闭（`enable = 0`）以统一继承 `formed` 防切换闪烁；
     - 点亮 **`状态动画调度`** 后，**「原始动画名称」即机器状态名**（分别配 `formed`→`idle`、`waiting`→`idle`、`working`→`working`）。
4. **关联跨子系统规则**：`create:train_door` 气密门导出注意事项见 `docs/runbooks/create_blueprints.md`（`MC-CREATE-006`）；`horizon_listening_core` 与光影 `_glowmask.png` 已于 2026-12-27 实机通过（见 `hypotheses_and_unknowns.md` `MC-HYP-002`）。

---

## 9. 巨构路线 3「动静分离 + 独立激活终端 + 方案 B 自动补胶」实机架构

`[ID: MC-MBD2-009 | Status: Verified | Baseline: MBD2 1.0.40 + Create 6.0.8 + Story Cutscenes 1.0.2 + Oculus | LastVerified: 2026-12-27]`

首座巨构「深空监听阵列」已于 2026-12-27 实机跑通 **路线 3（动静分离双层动态）**：
1. **动静分层（引擎级硬规则）**：
   - **静态分段主楼**（`sh_listening_array_seg1_base.nbt`，`45×27×45`）：承载建筑轮廓、`create:train_door` 气密门、东侧装甲隐蔽传动井与中央 `11×11×9` 净空 MBD2 核心室；
   - **底部核心室内部**：MBD2 成型后挂 `Geckolib` 5×6×5 自发光旋转核心（`horizon_listening_core` + `_glowmask.png`）；
   - **顶层独立旋转雷达锅**（`sh_listening_array_seg2_dish.nbt`，`31×26×22`，`2,687` 块）：完全脱离 MBD2 校验盒，坐落在屋顶方位角护环中央的 `create:mechanical_bearing[facing=up]` 上，距屋面留足 `6` 格防碰撞净空，以 `1 RPM` 缓慢 360° 扫掠天空。
2. **独立激活终端与方案 B 自动补胶（`03_horizon_blocks.js` + `06_megastructure_route3_probe.js`）**：
   - 注册独立仪式感方块 `horizon:array_activator`；右键时自动扫描周围 `11×11` 内 MBD2 控制器 `isFormed()`（未成型直接拦截提示）；
   - 校验通过后调用 Create 原生 `SuperGlueEntity.span(minP, maxP)` 清理旧胶并一键焊死整个 `31×26×22` 雷达锅（玩家 0 手动涂胶），解除隐蔽离合器红石锁并触发 `MechanicalBearingBlockEntity.assemble()`，同时播放本地坐标 9.0s `Story Cutscenes` 全景运镜（`horizon:array_boot_full`）与粒子音效。
3. **关键实机避坑（2026-12-27 踩坑固化）**：
   - **Create 移动方块上限**：`2,687` 块大锅超过 Create 默认 `maxBlocksMoved = 2048`，已在 `defaultconfigs/create-server.toml` 统一提升至 `maxBlocksMoved = 4096`（注：既有旧单人存档需同步修改其 `serverconfig/create-server.toml` 或新建世界生效）。
   - **KubeJS Rhino 1.7 回调坑**：① 回调/`try` 块内避免使用 `const`（防 Rhino 误报 `TypeError: redeclaration of var`），统一用 `var`；② `ctx.source.sendSuccess(Text.of(...), false)` 必须直接传 `Text.of(...)` 而非箭头函数；③ `event.cancel()` 必须放在 `try-catch` 之外，避免拦截 KubeJS 内部的 `EventExit`。

---

## 10. 独立仓位（`MBDPartMachine` / `.sm`）、维度条件与 `11×2×11` Pattern 字节码契约

`[ID: MC-MBD2-010 | Status: Verified | Baseline: MBD2 1.0.40 + Ad Astra 1.15.21 | LastVerified: 2026-12-28]`

1. **独立仓位文件位置与开关（`MachineProject` 字节码确认）**：
   - 独立仓位使用标准 `MachineProject`（`@LDLRegister(name = "sm")`），存放在 **`ldlib/assets/mbd2/machine/*.sm`**（非压缩二进制 NBT）。
   - 核心开关：`definition.partSettings.enable = 1`（`canShare = 1`），并设 `recipeLogicSettings.enable = 0`；控制器自身可保留 **0 个内置 Trait**（`traitDefinitions = []`），所有物品/能量 IO 均通过独立仓位的 `MBDPartMachine` 挂载进多方块 `recipeHandlers`。
   - 正式实现已落地：`horizon:array_energy_hatch`（`200,000 FE`，`10,000 FE/t`）、`horizon:array_item_input`（`guiIO=BOTH`）、`horizon:array_item_output`（`guiIO=OUT`）。
2. **`DimensionCondition` 维度条件精确 NBT 结构（`MBDRecipeSerializer` + `DimensionCondition` 字节码确认）**：
   - `.rt` 内 `builtinRecipes.<id>.recipeConditions` 为 `TAG_List<TAG_Compound>`，单条结构为：
     `{ type: (STR) "dimension", data: { reverse: (B) 0, dim: (STR) "<dimension_id>" } }`。
   - 已核验 `ad_astra-forge-1.20.1-1.15.21.jar` 维度 ID：`ad_astra:moon`、`ad_astra:earth_orbit`、`ad_astra:mars` 等；正式 `deep_space_listening.rt` 已在无头 `dev-server` 上完成 3 维度真跑自测（主世界产 `horizon:atmospheric_noise_residue`，月球/地球轨道产 `horizon:anomaly_signal_data`，地球轨道提速 25%）。
3. **多方块 `placeholders` 3D 索引顺序与 `aisle_repetitions` 坑点（`MultiblockMachineProject` 字节码确认）**：
   - `serializeBlockPlaceholders` 严格按 **`x → y → z`** 三重循环扁平化（`pattern[x * Y * Z + y * Z + z]`）。
   - `layer_axis = "Y"` 时，`aisle_repetitions` 必须为长度 **`2 * Y`** 的 `TAG_Int_Array`（例：`11×2×11` 必须为 `[1, 1, 1, 1]`，沿用 `3×3×3` 的 6 元素会导致越界或错层）。
   - 单个 `BlockPlaceholder` 挂载多个 `PredicateBlocks`（如 `railway_casing` + 3 个 `minCount=1` 的独立仓）时，MBD2 内部按 `TraceabilityPredicate::or` 组合，可实现“边框任意位置替换独立仓即成型”。
4. **成型检测调用陷阱（`IMultiController` 字节码确认）**：
   - `checkPatternWithLock()` **仅做校验并返回 `boolean`，不会修改 `isFormed` 或触发 `onStructureFormed()`**；正式成型由服务端 `asyncCheckPattern` 异步检测通过后回主线程调用 `onStructureFormed()` 完成。脚本自动化校验时应等待约 `20–25 tick` 让其自然成型，再读取 `isFormed()` 与 `getParts().size()`。

