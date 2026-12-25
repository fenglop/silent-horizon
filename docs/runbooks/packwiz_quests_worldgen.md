# Runbook: Packwiz、FTB Quests、战利品表、模组兼容与火星锁锇

> **适用范围**：`.packwizignore` 防污染、Packwiz 模组清单与 CurseForge 并包、FTB Quests SNBT 编辑规范、原生战利品表、已验证兼容边界及 T2–T3 火星独占锇矿方案 A。
> **数字校准说明（2026-12-20）**：本文件已对照 `CHANGELOG.md`（2026-12-19）与当前磁盘 `mods/*.pw.toml` 校准旧手册中已过期的 44 Mod / 64 任务 / 226 ID 等统计数据。

---

## 1. `.packwizignore` 锚定与防污染规则

`[ID: MC-PACK-001 | Status: Verified | Baseline: packwiz (dev@0564b9d + 2026-12-20 patch) | LastVerified: 2026-12-20]`

- **结构目录锚定坑点（已在 `cc108bb` 实测验证）**：
  - `.packwizignore` 若只写 `structures/`，会同时忽略根目录 `/structures/` 与运行时目录 `kubejs/data/horizon/structures/`，导致 `.mrpack` 导出缺 `.nbt`、测试端 `place template` 静默失败。
  - **正确写法**（严禁破坏）：
    ```gitignore
    /structures/
    !kubejs/data/horizon/structures/
    !kubejs/data/horizon/structures/*.nbt
    ```
- **本地客户端配置与运行副产物隔离**：
  - `config/MouseTweaks.cfg`、`config/imblocker.json`、`config/lithium.properties`、`config/oculus.properties`、`config/worldedit/.archive-unpack/`、FancyMenu/Konkrete 运行缓存及原始垫图、`CHANGELOG.md`、`docs/` 均排除于 Packwiz 之外（`worldedit.properties` 时间戳同样属本地副产物）。
- **2026-12-20 新增开发资产防污染项**：
  - `AGENTS.md`、`scripts/`、`config/worldedit/schematics/` 已增量加入 `.packwizignore`（严格保持 UTF-8 无 BOM + LF）。
  - `.gitignore` 中 `AGENTS.md`、`docs/`、`scripts/` **正常受 Git 追踪**，本地 `.schem` 由现有 `schematics/` 规则屏蔽。

---

## 2. Packwiz 模组清单与 CurseForge 自动并包机制（已校准）

`[ID: MC-PACK-002 | Status: Verified | Baseline: 2026-12-19 磁盘实测 | LastVerified: 2026-12-20]`

- **CurseForge 自动并包机制**：`mode = "metadata:curseforge"` 的 `.pw.toml` 会在执行 `packwiz modrinth export -y` 时自动下载并打入压缩包的 `overrides/mods/`；Modrinth 包写入 `modrinth.index.json`。
- **统计数字校准（对照旧手册 2026-12-17）**：
  - 旧手册旧值：`44 Mod`（`36` Modrinth + `8` CurseForge）。
  - **当前磁盘实测（2026-12-20 核对 `mods/*.pw.toml`）**：共 **`54` 个追踪 Mod**（`44` 个 Modrinth/其他 + `10` 个 CurseForge 元数据包，其中 **`6` 个标 `side = "client"`**）。
  - 2026-12-18~19 主要增量：`Sophisticated Core/Backpacks/Storage`、`Inventory Tweaks: ReFoxed`、`JustEnoughCharacters`、`FTB Ultimine`（45→51），`Mouse Tweaks 2.25.1`（51→52），`Curios API 5.14.1`（52→53），`IMBlocker 5.6.3`（53→54）。
  - **未入索引提示**：`FancyMenu`、`Drippy Loading Screen`、`Konkrete`、`Melody` 4 个客户端 UI 模组按 `CHANGELOG.md` 2026-12-18 记录为本地测试装入，尚未纳入 Packwiz `.pw.toml`。

---

## 3. FTB Quests SNBT 与 Edit Mode 防反写规范（已校准）

`[ID: MC-PACK-003 | Status: Verified | Baseline: FTB Quests 1.20.1 (CHANGELOG 2026-12-19) | LastVerified: 2026-12-19]`

- **Edit Mode 反写陷阱**：
  - 游戏启动时若开启 Edit Mode，在外部磁盘修改/恢复 `.snbt` 后若直接退出游戏，游戏会将**旧内存里的任务树反向写回磁盘**覆盖改动（曾导致 `t0.snbt` 丢失、`chapter_groups.snbt` 清空或混入测试章 `1.snbt`）。
  - **标准动作**：外部改完 `.snbt` 后，**必须**先在游戏内执行 `/ftbquests reload`，再保存退出。
- **SNBT 校验硬约束**：
  - 章节内 `autofocus_id` 必须指向 **Quest ID**，绝不能填 Task ID。
  - 跨文件全部 16 位十六进制任务树 ID 必须全局唯一。
  - **`invisible: true` 前置陷阱（2026-12-19 实测根因）**：FTB Quests 会连带隐藏所有依赖不可见前置节点的下游任务及后续章节（曾导致 T0 后续与 T1–T5 整体消失、侧栏只剩 T0）。禁止用隐藏前置做常规主线节点。
  - **任意木头检测（2026-12-19 实测）**：使用 `itemfilters:tag` + `minecraft:logs`，且必须**去掉会导致过滤器失效的 `weak_nbt_match`**。
- **统计数字校准（对照旧手册 2026-12-17）**：
  - 旧手册旧值：`13` 个 SNBT、`4` 章组、`11` 章、`64` 任务、`226` 唯一 ID。
  - **当前基线（`CHANGELOG.md` 2026-12-19）**：**`89` 个任务、`T0 14 节点`、`377` 个唯一 16 位十六进制 ID、无 `invisible` 隐藏任务、4 张时代补给奖励表**（`t0_survival_supply.snbt`、`t1_create_supply.snbt`、`t2_mek_supply.snbt`、`t2_ae2_supply.snbt`）。

---

## 4. 原生战利品表与自制件接入巨构 3 项已知缺点

`[ID: MC-PACK-004 | Status: Verified | Baseline: dev@0564b9d (CHANGELOG 2026-12-19) | LastVerified: 2026-12-19]`

- **零额外 Mod 原生战利品表**（`Lootr` 暂缓接入）：
  - `horizon:chests/escape_pod`：挂载于 `t0_escape_pod_crash` 内 `[11,3,5]` 箱子与 `[11,3,9]` 木桶。
  - `horizon:chests/monolith_cache`：**已校准（2026-12-19）**至 `sh_monolith_48` 西入口前 `(monoX+8, monoY, monoZ+16)`（旧 `t0_monolith_149` 基座 `[+2,+1,+4]` 已随旧结构淘汰）。
  - `mypack:chests/tech_cache`：对齐队友 5 座地表遗迹内全部 8 个宝箱。
- **自制件接入巨构的 3 项已知缺点（防遗忘）**：
  1. `horizon:monolith_fragment` 当前 `.unstackable()`，未来若批量合成巨构核心方块必须改为可堆叠（`16` 或 `64`）。
  2. 一旦探索掉落变为刚需，必须始终保留「探索加速 + 产线保底」双通道防多人服拿空死锁，且严禁用高成本自制件铺 40 格大建筑外壳。
  3. 每次改配方必须同步更新任务书文案，防与 EMI 冲突。

---

## 5. 已验证 Mod 兼容边界与配方收口

`[ID: MC-PACK-005 | Status: Verified | Baseline: Create 6.0.8 + Mek 10.4.16 + Ad Astra 1.15.21 | LastVerified: 2026-12-18]`

- **`Almost Unified`**：`config/almostunified/unify.json` 中 `priorityOverrides` 的值是**单个 modid 字符串**，不是数组。
- **`Ad Astra 1.15.21`**：自带粉碎配方引用 `#forge:sandstone/venus_sandstone` 但未给 `ad_astra:venus_sandstone` 打该 tag，已由 `kubejs/server_scripts/01_compat_fixes.js` 兜底补全。
- **`Create 6.0.8` 钢与板材分工**：Create 提供金属板材（如 `iron_sheet`）但无钢锭；钢锭与矿粉统一走 `Mekanism 10.4.16`（`kubejs/server_scripts/02_era1_steel.js` 已验证机械动力加热搅拌炼钢）。
- **封堵 Ad Astra 炼钢逃课**：`ad_astra:alloying/steel_ingot_from_alloying_iron_ingot_and_coals`（1 铁 + 1 煤 → 1 钢）禁用逻辑已统一收口至 `kubejs/server_scripts/00_anti_cheese_bans.js`。
- **`ftb-xmod-compat`（`2.1.3`）**：恢复 FTB Quests 悬停/点击跳查配方的 `RecipeModHelper` 桥接（经 EMI `JemiRecipesGui` 接管），并打通 `FTB Library` 与 `KubeJS Stages` 联动。

---

## 6. T2–T3 火星独占锇矿与双母节点替换（方案 A）

`[ID: MC-PACK-006 | Status: Verified | Baseline: Mekanism 10.4.16 + Ad Astra 1.15.21 | LastVerified: 2026-12-18]`

1. **矿脉独占火星（`ad_astra:mars`）**：
   - `config/Mekanism/world.toml` 关闭主世界默认锇矿生成（`shouldGenerate = false`），严禁回退。
   - 通过 `kubejs/data/horizon/worldgen/` 与 `forge/biome_modifier/add_mars_osmium_ore.json` 将 `mekanism:osmium_ore` 独占注入火星 3 个生物群系（替换 `ad_astra:mars_stone_replaceables`）。
2. **T2 双母节点替换（`05_t2_silicon_osmium_gate.js` + `05_t1_t2_industrial_hub.js`）**：
   - 新增 `horizon:silicon_substrate`（原型硅基基板，补充 `#forge:silicon` 标签）：`ae2:silicon + #forge:plates/copper` 经机械动力工作盆冲压，并支持富集仓 `1× ae2:silicon → 2× horizon:silicon_substrate` 提纯倍增。
   - `mekanism:control_circuit/basic`（基础控制电路）：冶金灌注底料由锇锭改为 `horizon:silicon_substrate`。
   - `mekanism:steel_casing`（钢制机壳）：中心件由锇锭改为 `horizon:salvaged_hull_plate`（另有零锇 `2× 钢质机壳` 量产配方 `horizon:shaped/mekanism_steel_casing_hub`）。
3. **高阶锁锇与奖励对齐**：
   - 速度升级（`upgrade_speed`）、风力发电机（`wind_generator`）、提纯仓、电解核心、锇压缩机等保留原版 `forge:ingots/osmium` 需求，自然锁在登火之后。
   - `t2_mek_supply.snbt` 严守零锇（改用锡锭）；T2 任务将 `upgrade_speed` 替换为地球可造的能量与消音升级。

---

## 7. 模组体量对标与路线 1 机制边界

`[ID: MC-PACK-007 | Status: Verified | Baseline: Silent Horizon 路线 B / 路线 1 | LastVerified: 2026-12-17]`

- **体量对标实测**：本地《格雷科技休闲版》实装 **`72` JAR**（核心科技/化工/AE2/地图约 `34` + 性能/修复/JEI/建筑辅助约 `38`）；公开整合包 `CTI` 约 **`520` Mod**（1.19.2 Forge，含自研 `CTNHCore` 等）。《寂静视界》保持紧凑骨架，先做深 T0–T1 再渐进扩内容。
- **路线 1 机制定案**（详稿见 [questbook_design_notes.md](../questbook_design_notes.md) 与 [progression_and_recipes_spec.md](../progression_and_recipes_spec.md)）：
  - 不引入 `Sinytra Connector` / `Valkyrien Skies`。
  - 主线采用 **`Ad Astra` 底层 + Datapack 自定义星系 + MBD2「星际跃迁舰桥」多方块 + `Story Cutscenes` 演出**。
  - T2 科研机器利用 MBD2 `DimensionCondition` 在主世界地表因大气阻尼吐出携带地外坐标/光谱线索的异常残渣，轨道维度正常产出。
  - T3–T5《群星》三飞升分支（基因/机械/灵能）约 `80%` 逻辑可用现有 **`KubeJS`（属性修饰器）+ `Game Stages` + `Recipe Stages`** 落地（严禁 T0–T1 未测通前提前展开配方）。
