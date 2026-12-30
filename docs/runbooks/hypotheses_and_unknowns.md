# Runbook: 待验证假设与未拍板项汇总

> **定位**：集中追踪所有尚未经实机验证的技术假设（`MC-HYP-*`）与待团队拍板的未知项（`MC-UNK-*`），避免散落在多个手册中造成遗漏或误把推测当成 `Verified` 事实。
> **流转规则**：验证通过后迁入对应专题 Runbook 并标 `Status: Verified`；推翻后注明原因并标 `Deprecated`。

---

## 一、待验证假设（`MC-HYP-*`）

### `MC-HYP-001` · 巨构独立仓位（`MBDPartMachine`）与 40 格大外壳解耦联调
`[ID: MC-HYP-001 | Status: Needs-Reverify | Baseline: MBD2 1.0.40 + Create 6.0.8 | LastVerified: 2026-12-28]`
- **假设内容**：从 `3×3×3` 单控制器自带槽位外推至 `11×2×11` `horizon:deep_space_listening_array`（独立输入/输出/能量仓 `MBDPartMachine`），以及核心区 `11×11`（`create:railway_casing` 标线）的 MBD2 `Pattern` 校验与分段大建筑外壳解耦联调。
- **阶段进展（2026-12-28 无头实测）**：
  - 正式 `deep_space_listening_array.mb`（控制器 0 槽位）+ 3 个独立仓 `.sm`（`array_energy_hatch` / `array_item_input` / `array_item_output`）+ 3 维度 `deep_space_listening.rt` 已在无头 `dev-server` 全链路实跑通过（`minecraft:overworld`、`ad_astra:moon`、`ad_astra:earth_orbit` 全部 `formed=true, parts=3`，实际产出 3/3 `PASS=true`）；
  - 底座已去创造化改为纯生存东侧应力接口（`creative_motor = 0`）并补齐 5 方块生存配方 + 二阶火箭门锁 + T3 任务书 + `schematics/` 随包分发；
  - **剩余待验**：PCL2 客户端实机检查 3D 核心/仓位 UI/蓝图大炮 1:1 打印，以及退回标题重进存档/多人联机下的不失联与不吞物稳定性。
- **验收标准**：客户端重进存档与联机状态下独立仓 IO 稳定无失联/吞物，蓝图大炮两段实打 0 错位。

### `MC-HYP-002` · `horizon_listening_core` GeckoLib 接入与光影兼容性
`[ID: MC-HYP-002 | Status: Verified | Baseline: MBD2 1.0.40 + GeckoLib 4.8.6 + Oculus | LastVerified: 2026-12-27]`
- **实机验证结果（2026-12-27）**：已补齐像素对齐的 `ldlib/assets/mbd2/textures/block/horizon_listening_core_glowmask.png`，在 `test_radar_controller.mb` 中完成 `base`（静态方块）与 `formed`（`Geckolib 模型` + `AutoGlowingGeoLayer`）分离，并在 PCL2 + Oculus 光影下 `117 FPS` 实机渲染通过，无缺材质、无黑块、无过曝（细则已沉淀至 `docs/runbooks/mbd2_ldlib.md` `MC-MBD2-008`；后续美术在 Blockbench 精修后同名覆盖 3 件套即可零改逻辑换皮）。

### `MC-HYP-003` · 独立 Fabric `Axiom` 导出的 `.schem` 跨端迁入 Forge 1.20.1
`[ID: MC-HYP-003 | Status: Needs-Reverify | Baseline: Axiom (Fabric 1.20.1) -> Forge 47.4.29 | LastVerified: 2026-12-20]`
- **假设内容**：建筑队友在独立纯净 Fabric `Axiom` 实例导出的 `.schem` 迁入本包 `Forge 1.20.1` 的实操流程与 BlockState 兼容度。
- **验收标准**：迁入后经 WorldEdit 粘贴（`allow-symbolic-links=true`）无方块丢失或朝向错乱，且未污染正式包。

### `MC-HYP-004` · T0–T1 `FTB Quests + Game Stages + Recipe Stages + KubeJS` 串行联调
`[ID: MC-HYP-004 | Status: Needs-Reverify | Baseline: FTB Quests + KubeJS 2001.6.5 | LastVerified: 2026-12-20]`
- **假设内容**：T0–T1 全链路阶段解锁、配方隐藏/开放及任务书触发器在干净存档从零手打时无隐性死锁或逃课漏洞。
- **验收标准**：完成白盒试玩且无合成死锁、无超模逃课，阶段触发与 EMI 显示一致。

### `MC-HYP-005` · 开场轨道演播室与 2026-12-19 修复的客户端/多人包实测
`[ID: MC-HYP-005 | Status: Needs-Reverify | Baseline: dev@0564b9d | LastVerified: 2026-12-20]`
- **假设内容**：
  1. `deep_space_nebula.png` 在 `earth_orbit.json` 中的天穹视角、轨道实时粒子密度与 24 条 Mod 音效实际响度平衡；
  2. 新世界首次生成时 `04_opening_cinematic.js` 延迟 `40 tick` + `ensureChunkLoaded` + `scanPadSurface` 三次修复及新黑碑 `sh_monolith_48` 的实机视觉与坐标校验；
  3. 导出测试 `.mrpack`（**注**：旧记录中 `Silent-Horizon-0.1.0-alpha-cc108bb.mrpack` 已过期，后续应以最新 `dev` commit 导出包为准）的多人导入流程。
- **验收标准**：新世界着陆舱不再陷入深坑，`monoOk=true` 且黑碑西门面向苏醒点，多人无卡黑屋或粒子掉帧问题。

### `MC-HYP-006` · Create 6.0.8 两份生存向蓝图 PCL2 实机验收
`[ID: MC-HYP-006 | Status: Needs-Reverify | Baseline: Create 6.0.8 | LastVerified: 2026-12-20]`
- **待测文件**：`config/worldedit/schematics/sh_create_tunnel_bore_6x6.schem` 与 `sh_create_iron_farm_survival.schem`（均已通过 `scripts/create_sim_lint.py` 静态校验）。
- **验收标准**：
  1. **盾构机**：放矿车、拉拉杆、向北推进时正常装配，排液/铺轨/回收铁轨与红石火把正常，且不粘连地面或山体；
  2. **刷铁机**：水轮自动起转（3 秒 `lazyTickRate` 后）、风扇东向透铁栅栏水洗、木桶稳定产出 `iron_ingot` 且燧石岩浆池无堵塞。

### `MC-HYP-007` · 本地 MC 高层调试桥接 MVP（层 2）
`[ID: MC-HYP-007 | Status: Needs-Reverify | Baseline: 本地调试期限定 | LastVerified: 2026-12-20]`
- **设计边界**：仅绑定 `127.0.0.1`、Server Thread 排队执行、限定测试区且**不入正式整合包**；只暴露约 6 个高层原子接口：`paste_schematic(name, pos, clear_box)`、`use_item_on(item_id, pos, face, sneak)`、`spawn_or_trigger(...)`、`inspect_kinetics(box)`、`inspect_state(box)`、`reset_box(box)`。
- **优先 MVP**：先打通 `paste_schematic` + `use_item_on` + `inspect_kinetics` 3 个核心接口。
- **验收标准**：在常驻测试世界不重启前提下，AI 通过 MCP `10 秒` 内完成“粘贴蓝图 → 真实道具启动 → 回读真实转速/产出”，且对正式包 `pack.toml` / `index.toml` 零污染。

### `MC-HYP-008` · 火星独占锇矿脉密度与 T2 硅基基板节奏
`[ID: MC-HYP-008 | Status: Needs-Reverify | Baseline: Mekanism 10.4.16 + Ad Astra 1.15.21 | LastVerified: 2026-12-20]`
- **假设内容**：`mekanism:osmium_ore` 注入火星 3 群系（`Y=-64..96`）后的实际矿脉密度与开采体验，以及 T2 串联 AE2 陨石制作 `horizon:silicon_substrate` 的进度节奏。
- **验收标准**：主世界无锇矿、火星稳定可挖到足够锇矿；T2 地球阶段推进顺畅无材料卡点。

### `MC-HYP-009` · `ftb-chunks-forge-2001.3.9` 小地图花屏排查
`[ID: MC-HYP-009 | Status: Needs-Reverify | Baseline: ftb-chunks-forge-2001.3.9 | LastVerified: 2026-12-18]`
- **现状**：`ftb-chunks-forge-2001.3.9` 已为最新 1.20.1 版本，待测试端实机确认触发花屏条件（如显卡驱动/光影/分辨率）。
- **验收标准**：复现并定位触发条件，拍板采用配置调优或切换 Xaero 地图。

---

## 二、未知项（待团队拍板，`MC-UNK-*`）

### `MC-UNK-001` · 首版目标体量与通关时长定档
`[ID: MC-UNK-001 | Status: Needs-Reverify | Baseline: N/A | LastVerified: 2026-12-20]`
- 定位为 `20–40 小时` 精致中小型整合包，还是更长线多星球巨构包？

### `MC-UNK-002` · 原版奇幻要素处理（下界 / 末地 / 附魔）
`[ID: MC-UNK-002 | Status: Needs-Reverify | Baseline: N/A | LastVerified: 2026-12-20]`
- 下界目前暂定可作为无限岩浆来源地；下界、末地与附魔整体做科幻转译还是弱化旁路尚未定案。

### `MC-UNK-003` · 本地调试期高层桥接实现选型
`[ID: MC-UNK-003 | Status: Needs-Reverify | Baseline: N/A | LastVerified: 2026-12-20]`
- 层 2 本地调试桥采用「KubeJS 本地桥接」还是「纯开发期几十 KB 极简独立 Forge 调试 Mod + MCP Server」尚未拍板（需结合开发维护成本与调用原生 `Item.useOn` 的完整度决定）。

### `MC-UNK-004` · FTB 任务书每章定制坐标对齐 HUD 底板（`ChapterImage` 待选池）
`[ID: MC-UNK-004 | Status: Needs-Reverify | Baseline: FTB Quests 2001.4.22 + MC-ART-001/002/003 | LastVerified: 2026-12-29]`
- **待选内容**：为各章节加装「宇航机能平面主义」专属坐标对齐 `ChapterImage` 底板（含非对称斜切章标、`SPINE` 开放中轴跑道带、右上巨幅编号与终点靶心，默认浅陶瓷红白 + 可选暗色资源包覆盖；完整规范与 7 套 WCAG 全绿 Hex 色板已沉淀在 `docs/runbooks/ui_art_direction.md`）。
- **暂缓原因（2026-12-29 拍板）**：后续仍会持续新增与调整任务节点，坐标强绑定底板每次增改任务都需重新出图与对齐，开发期维护成本过高。
- **当前生效替代**：已先启用**零维护全局换肤**（`kubejs/assets/ftbquests/ftb_quests_theme.txt` + `theme_tile_light.png` 默认浅陶瓷红白，外加 `SilentHorizon_Dark_Cyan.zip` / `SilentHorizon_Dark_Volt.zip` 两枚纯全局暗色护眼 `.zip` 资源包），不受后续任何任务增删影响；待全包任务树坐标最终冻结后，再决定是否批量启用每章定制 `ChapterImage` 底板。
