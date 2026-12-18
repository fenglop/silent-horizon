# Silent Horizon（寂静视界） · 更新日志

> 本文档作为多对话与多人协作的“交接班白板”。每次开发或打包前先核对最新条目，确保不会拿旧底稿覆盖已合入功能。

---

## [未打标签 / dev 最新] - 2026-12-18

### 2026-12-18 · 玩家体验（QoL）核心模组补全与物品贴图资源入库
- **通过 Packwiz 新增 6 个玩家体验模组（追踪模组总计 51 个）**：
  - `Sophisticated Core`（`sophisticatedcore-1.20.1-1.5.47.2523.jar`，`side = "both"`）：精妙系列共享前置库；
  - `Sophisticated Backpacks`（`sophisticatedbackpacks-1.20.1-3.26.27.2293.jar`，`side = "both"`）：可升级、支持快捷键与功能插件的背包系统；
  - `Sophisticated Storage`（`sophisticatedstorage-1.20.1-1.5.29.2277.jar`，`side = "both"`）：木桶、箱子与多级升级仓储系统；
  - `Inventory Tweaks: ReFoxed`（`invtweaks-1.20.1-1.2.0.jar`，`side = "both"`）：一键整理与自动补货；
  - `JustEnoughCharacters`（`jecharacters-1.20.1-forge-4.6.12.jar`，`side = "client"`）：中文拼音 / 全拼 / 首字母搜索适配（仅客户端）；
  - `FTB Ultimine (Forge)`（`ftb-ultimine-forge-2001.1.8.jar`，`side = "both"`）：连锁挖矿 / 砍树与形状切换。
- **QoL 初始配置入库与双端验证**：纳入上述模组生成的基础配置（`config/invtweaks-client.toml`、`config/jecharacters.toml`、`config/sophisticatedcore-*.toml`、`config/sophisticatedbackpacks-common.toml`、`config/sophisticatedstorage-*.toml`、`defaultconfigs/ftbultimine/*.snbt`，统一 UTF-8 无 BOM + LF）。6 个 JAR 全部通过哈希校验并同步至本地 PCL2 客户端 `mods/`，其中 5 个 `both` 端模组已同步至 `dev-server/mods/`；`dev-server` 无头启动 `Done (3.098s)!` 并正常 `stop`，KubeJS startup `3/3`、server `6/6` 均为 `0 errors and 0 warnings`，配方事件 `Added 8 recipes, removed 4 recipes, modified 1 recipes, with 0 failed recipes in 62.19 ms`，FTB Quests 加载 `4 chapter groups, 11 chapters, 64 quests, 0 reward tables`。
- **自定义物品贴图资源入库（`kubejs/assets/horizon/textures/item/`）**：
  - 更新 4 张既有物品贴图：`incomplete_steam_core.png`、`salvaged_hull_plate.png`、`silicon_substrate.png`、`t1_signal_decoded_core.png`；
  - 新增 19 张后续阶段物品贴图：`anomaly_signal_data.png`、`antimatter_containment_cell.png`、`atmospheric_noise_residue.png`、`damaged_blackbox_module.png`、`dimensional_foil_capsule.png`、`dyson_collector_lens.png`、`electromagnetic_rotor.png`、`emergency_beacon_chip.png`、`horizon_protocol_sigil.png`、`listening_array_transceiver.png`、`lunar_beacon_core.png`、`matter_decompressor_kernel.png`、`orbital_spectrum_key.png`、`t1_mechanical_core.png`、`t2_logic_core.png`、`t3_aerospace_core.png`、`t4_singularity_core.png`、`t5_strong_interaction_core.png`、`two_dimensional_remnant.png`。
- **忽略规则与防回退校验**：将本地测试生成的 `config/oculus.properties` 加入 `.gitignore` 与 `.packwizignore`（保留本地磁盘文件），确认 `config/Mekanism/world.toml` 维持 `shouldGenerate = false`（火星独占锇矿不回退）。

### 2026-12-18 · 火星独占锇矿与 T2 原型硅基基板过渡方案（方案 A）
- **新增自制物品 `horizon:silicon_substrate`（原型硅基基板）**：于 `02_horizon_items.js` 注册、补齐 16×16 贴图（`silicon_substrate.png`）与中英文名，配方为机械动力工作盆冲压 `ae2:silicon + #forge:plates/copper`（串联 AE2 陨石探索）。
- **替换 T2 两个核心母节点配方（`05_t2_silicon_osmium_gate.js`）**：
  - `mekanism:control_circuit/basic`（基础控制电路）：冶金灌注底料由锇锭改为 `horizon:silicon_substrate`；
  - `mekanism:steel_casing`（钢制机壳）：中心件由锇锭改为 `horizon:salvaged_hull_plate`（盘活 T0 探索与保底产线）；
  - 其余速度升级、风力发电机、提纯仓、电解核心、锇压缩机等仍保留原版锇锭需求，自然锁至火星之后。
- **锇矿迁移至火星（`ad_astra:mars`）**：在 `config/Mekanism/world.toml` 关闭主世界默认锇矿生成（`shouldGenerate = false`），并通过 `kubejs/data/horizon/worldgen/` 与 `forge/biome_modifier/add_mars_osmium_ore.json` 将 `mekanism:osmium_ore` 独占注入火星 3 个生物群系（替换 `ad_astra:mars_stone_replaceables`）。
- **任务书同步**：更新 `t2_electric_info.snbt` 与 `res_materials.snbt` 说明，避免与 EMI 真实配方及矿物分布脱节。

### 2026-12-18 (`cd08b37`) · 补齐 FTB XMod Compat 与封堵 Ad Astra 炼钢逃课
- **修复任务书点击查配方与 Game Stages 桥接（#2）**：通过 Packwiz 新增 `ftb-xmod-compat`（`ftb-xmod-compat-forge-2.1.3.jar`）并同步至 `dev-server` 与本地客户端，恢复 `FTB Quests` 悬停/点击跳查配方的 `RecipeModHelper` 桥接（经 EMI `JemiRecipesGui` 接管），同时打通 `FTB Library` 与 `KubeJS Stages` 联动。
- **封堵 Ad Astra 电力高炉廉价炼钢逃课（+3）**：在 `kubejs/server_scripts/02_era1_steel.js` 中移除 `ad_astra:alloying/steel_ingot_from_alloying_iron_ingot_and_coals`（1 铁 + 1 煤 → 1 钢），保留 T1「土法炼钢」与 T2 通用机械冶金灌注机标准炼钢路线，同时保留电力高炉其余烧炼功能。
- **排查 ++9（FTB Chunks 小地图花屏）**：确认当前 `ftb-chunks-forge-2001.3.9` 已为最新 1.20.1 版本，待测试端实机确认触发条件后再决定采用配置调优或切换 Xaero 地图。

### 2026-12-17 · 开场轨道演播室与地面坠毁选址大合并
- **保留新版近地轨道实机演出**：将玩家传入 `ad_astra:earth_orbit` `(10000, 200, 10000)` 演播室，加载飞船 `horizon:sh_starship_48` 与自定义深空星云背景（`earth_orbit.json` + `deep_space_nebula.png`），配合 6 引擎/爆炸实时粒子与混音音效（`04_opening_cinematic.js`、`opening_crash_live.json`）。
- **主世界绝不刷出主船**：移除测试包里误入主世界的 `buildStarshipWreckage()`，主世界仅保留着陆舱废墟（`t0_escape_pod_crash`）与 1:4:9 黑碑（`t0_monolith_149`）。
- **补回地面干燥陆地选址与校验**：合并 `findDryFlatCrashSite`（从 `getSharedSpawnPos()` 向外搜索干燥平坦陆地，避开深海/水体）、主世界 6 格深地基、37 格上方净空、区块 `forceload` 以及 `podOk`/`monoOk` 实机校验。
- **补回原生战利品表**：着陆舱箱子/木桶挂载 `horizon:chests/escape_pod`，黑碑西侧基座放置 `1:4:9 勘测样本箱`（`horizon:chests/monolith_cache`）。
- **工程与发版门禁**：确立多 AI 对话“开工看 `git log`/磁盘 → 收工扫 `diff` 并提交 `dev` + 滚动记 `CHANGELOG.md` → 出包带 commit 短哈希”闭环，清除游戏内测试章 `1.snbt`。

### 2026-12-17 (`0c63100`) · 修复 Packwiz 漏打包结构文件与主世界落海问题
- 修复 `.packwizignore` 未锚定 `structures/` 导致 `kubejs/data/horizon/structures/*.nbt` 未纳入 `index.toml` 的问题。
- 为 `04_opening_cinematic.js` 增加 `findDryFlatCrashSite`、`forceload` 与 `podOk`/`monoOk` 校验。

### 2026-12-17 (`e5649e4`) · 接入 T0 自制件到 T1 序列组装与原生战利品表
- 将 `horizon:monolith_fragment` 与 `horizon:salvaged_hull_plate` 接入 T1 `horizon:test_radar_controller` 序列组装配方。
- 新增 `horizon:chests/escape_pod`、`horizon:chests/monolith_cache`、`mypack:chests/tech_cache` 原生战利品表，并切换开场舞台参数校准。

### 2026-12-17 (`a8ea0a4`) · 三层 FTB Quests 任务书与开场演出管线
- 搭建 3 层 FTB Quests 任务书（4 章组、11 章、64 任务），打通 T0→T1 雷达闭环与三阶段开场演出基线。
