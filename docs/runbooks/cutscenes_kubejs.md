# Runbook: Story Cutscenes + WATERMeDIA + KubeJS 与开场选址

> **适用范围**：开场三阶段演出、`Story Cutscenes (vitralcutscenes)`、`WATERMeDIA`、KubeJS 自定义指令防静默吞错、无头双 `/reload` 门禁及主世界坠毁选址。
> **关联成员指南**：面向团队成员的实机自测指令与 Replay Mod 录片步骤保留在 [opening_cutscene_guide.md](../opening_cutscene_guide.md)，两者互链不重复维护。

---

## 1. 过场演出「真维度演播室 + 双模式热切」架构

`[ID: MC-CUTSCENE-001 | Status: Verified | Baseline: Story Cutscenes 1.0.2 + Ad Astra 1.15.21 | LastVerified: 2026-12-17]`

- **限制原因**：`Story Cutscenes` 原生 `"stage"` 属于客户端只读静态方块缓存，服务端 `/particle` 无法在虚拟舞台中刷出实体/粒子且天空控制受限。
- **可行方案**：
  - 在真实维度 **`ad_astra:earth_orbit`** `(10000, 200, 10000)`（远离轨道空间站原点 `0, 0`）搭建远点演播区，放置 `horizon:sh_starship_48` 并铺设高空 `barrier` 托台。
  - 同时承载 `earth_orbit.json` + `deep_space_nebula.png`（`18,000` 颗恒星与星云天穹）+ 服务端 6 引擎/电弧/再入火焰实时 3D 粒子 + `Story Cutscenes` 运镜/抖动/`2.39:1` 黑边/24 条原生 Mod 混音。
  - 控制器 `kubejs/server_scripts/04_opening_cinematic.js` 保留单开关热切槽位：`const INTRO_MODE = 'live_studio'; // 可选: 'live_studio' | 'watermedia_video'`；放入独立纯净端光影 + Replay Mod 录制的 `config/vitralcutscenes/videos/opening_crash.mp4` 即可零重构切为全屏视频开场。
  - 过场末尾切黑瞬间 `CUTSCENE_TICKS = 278`（约 `13.9s`）完成传送与睁眼衔接。

---

## 2. `Story Cutscenes`（`vitralcutscenes-forge-mc1.20.1-1.0.2.jar`）字节码契约

`[ID: MC-CUTSCENE-002 | Status: Verified | Baseline: vitralcutscenes 1.0.2 + WATERMeDIA 3.0.4 | LastVerified: 2026-12-17]`

| 验证项 | 字节码确认机制 | 标准写法与验收标准 |
| :--- | :--- | :--- |
| **`/cutscene play` 坐标语法** | `SceneCommands.register` 中 `at` 分支只解析 `<player>`；传入世界坐标 `BlockPosArgument` 时前面**没有 `at`** | 必须写 `cutscene play <targets> <scene> <x> <y> <z> [turns]`，且 `<x> <y> <z>` 所在区块须已加载；`runCommandSilent` 返回 `0` 须打 `console.warn` |
| **跨维度传送同步时序** | 客户端切换维度、加载区块与 `Stage`/粒子同步存在数 tick 延迟 | 跨维度播片前先 `forceload add` + `effect give blindness 2 0 true`，延迟 `PREP_TICKS = 16`（`0.8s`）后解除失明并同步启动 `cutscene play` 与粒子 |
| **演播期玩家状态与旁观者限制** | `Config.spectators` 默认为 `false`，直接切 `spectator` 会被拒播过场 | 演播期间使用 `gamemode creative` + `effect give invisibility` + `barrier` 托台，播完再切回 `survival` |
| **`WATERMeDIA` 依赖与视频路径校验** | `WaterVideo.class` 要求 `watermedia` `[3.0.1,3.1)`；实测 `WaterMedia 3.0.4 + watermedia_binaries 3.0.4` 匹配；路径禁止 `..`、前导 `/` 与 `:` | MP4 仅能放在 `<游戏目录>/config/vitralcutscenes/videos/<纯文件名>`，JSON 内只写纯文件名 |
| **后续主线事件原生触发器** | `Triggers$Type` 原生包含 16 类触发器（含 `FTBQUESTS_QUEST`、`FTBQUESTS_CHAPTER`、`DIMENSION`、`AREA`、`STRUCTURE`） | T1 监听阵列通电、T3 入轨等事件优先用 `data/horizon/cutscene_triggers/*.json` 复用挂载 |

---

## 3. KubeJS 自定义指令「防静默吞错」固定模板

`[ID: MC-CUTSCENE-003 | Status: Verified | Baseline: MC 1.20.1 + KubeJS 2001.6.5-build.26 | LastVerified: 2026-12-17]`

- **真实陷阱**：Minecraft 1.20.1 `Commands.performCommand` 会把 Rhino 抛出的 `WrappedException` 统一吞成聊天红字 `试图执行该命令时出现意外错误`（`An unexpected error occurred trying to execute that command`），且 **`latest.log`、`debug.log`、`kubejs/server.log` 均不输出堆栈**。
- **标准模板**（见 `kubejs/server_scripts/04_opening_cinematic.js`）：
  - 用可空 `ctx.source.player`（`resolveCallerPlayer(ctx)`）+ 兼容 `profile.name` / `username` / `name.string` 的 `getPlayerName(player)`，**禁止直接访问 `ctx.source.playerOrException`**。
  - 所有子命令及 `server.scheduleInTicks` 回调全部包裹 `safeCommand(ctx, label, fn)` / `try-catch`，异常时主动 `console.error(formatError(err))` + `ctx.source.sendFailure(...)` 把真实错误印到聊天栏与 `logs/kubejs/server.log`。
  - `runCommandSilent` 返回值 `ok === 0` 时必须打印 `console.warn`。
  - 为复杂子系统内置 OP 级 `selftest` 子命令（如 `/horizon_intro selftest`），让无头服在无玩家登录时也能自测建场、`forceload`、`cutscene play` 调度与延迟回调。

---

## 4. 无头 `dev-server` 双 `/reload` 回归门禁

`[ID: MC-CUTSCENE-004 | Status: Verified | Baseline: dev-server + KubeJS 2001.6.5-build.26 | LastVerified: 2026-12-17]`

- **执行序列**：改动 KubeJS 指令、数据包或过场后，在推进客户端前先用无头服连续跑：
  `status → play → selftest → reload → reload → status → play → selftest → stop`
- **验收标准**：
  - `logs/kubejs/server.log` 为 `0 errors and 0 warnings`；
  - `vitralcutscenes` 加载数量正确；
  - 全程无 `An unexpected error occurred`；
  - 服务端 `stop` 正常退出（`EXIT_CODE=0`）。

---

## 5. 客户端独占大包双端严格分侧

`[ID: MC-CUTSCENE-005 | Status: Verified | Baseline: WATERMeDIA 3.0.4 (+ Binaries 3.0.4) | LastVerified: 2026-12-17]`

- `watermedia-3.0.4.jar` 与 `watermedia_binaries-3.0.4.jar`（`145.4 MB`）在 Packwiz 中必须标 `side = "client"`。
- 仅部署至 PCL2 `mods/`，**严禁**放进 `D:\MC-Modpack\dev-server\mods\`。

---

## 6. 主世界坠毁点干燥选址与 `04_opening_cinematic.js` 基线（2026-12-19 校准）

`[ID: MC-CUTSCENE-006 | Status: Verified | Baseline: dev@0564b9d (CHANGELOG 2026-12-19) | LastVerified: 2026-12-19]`

- **干燥平坦选址（防落海/悬崖）**：
  - 硬编码 `(16, 16)` 易落入深海或悬崖；`place template` 遇未加载区块会静默跳过。
  - 以 `overworld.getSharedSpawnPos()` 为中心按半径 `[0, 16, 32, 48, 64, 80, 96, 128]` 扩展环执行 9 点采样（`findDryFlatCrashSite`，基面下限 `y=64` 避开水体/海草/冰），配合 `execute in minecraft:overworld run forceload add/remove`、6 格深地基与 `podOk` / `monoOk` 放置校验。
  - **硬红线**：主世界绝不刷出主船 `sh_starship_48`（已移除早期测试包误入主世界的 `buildStarshipWreckage()`）。
- **已合入的 2026-12-19 三次着陆场防深坑修复（校准旧手册，均已在磁盘 `04_opening_cinematic.js` 核实存在）**：
  1. **延迟构建**：`GROUND_BUILD_DELAY_TICKS = 40`（登录后等待 40 tick 地形区块生成后再探测施工）；`executeWakeupForTargets` 若发现 `built` 仍为 `false` 会延迟 `20 tick` 重试，避免用未初始化的 0 坐标传送。
  2. **强制加载预热**：`ensureChunkLoaded(level, x, z)` 调用 `level.getChunk(cx, cz)`，并在扫描前用无副作用的 `fill ... minecraft:air keep` 预热施工区块，防止 `level.getBlock` 读到空气把 `padMaxY` 恒读成 64。
  3. **全量坑沿扫描**：`forceload` 后调用 `scanPadSurface` 全量扫描 `24×19` 着陆台及外围 `2` 格坑沿最高地表，`baseY = max(64, padMaxY - 1 - POD_EMBED_DEPTH)`（`POD_EMBED_DEPTH = 1`，坑壁约 `1–2` 层）；日志输出 `padMinY` / `padMaxY` / `padWater`。
- **已合入的 2026-12-19 黑碑替换（校准旧手册）**：
  - 旧版 `t0_monolith_149.nbt`（两处及本地 `.schem`）与原 `37` 格净空逻辑**已淘汰删除**。
  - 现用 **`horizon:sh_monolith_48`**（`35×48×35`，实占 `27×48×30`，`7,954` 非空气方块，正门朝西 `-X` 面向苏醒点），基址 `monoX = crashX + 28, monoZ = crashZ - 10`（距着陆台 `12` 格），分层清理 `48` 格净空（每层 `29,400 <= 32,768`）；`1:4:9 勘测样本箱` 位于 `(monoX+8, monoY, monoZ+16)`；`monoOk` 校验点为 `(monoX+18, monoY+2, monoZ+17) === minecraft:black_concrete`。
- **生效范围提醒**：以上着陆场与黑碑修复仅对**新世界首次生成**生效；旧存档不会自动移动，待新世界客户端实机验证（见 `hypotheses_and_unknowns.md` `MC-HYP-005`）。

---

## 7. 已证伪 / 禁止复用的红线路径（Anti-Patterns）

`[ID: MC-CUTSCENE-007 | Status: Verified | Baseline: Story Cutscenes 1.0.2 + KubeJS 2001.6.5 | LastVerified: 2026-12-17]`

| 踩坑点 | 为什么会卡死 / 返工 | 正确替代方案 |
| :--- | :--- | :--- |
| 用 HyperFrames / Three.js / Python 合成音频程序化生成外部视频冒充 MC 过场 | 脱离 MC 真实方块材质与光影，观感割裂且无法融入实机流程（**已明确禁用并彻底清理**） | 走实机 `Story Cutscenes` 轨道演播室，或独立纯净端 **光影 + Replay Mod** 实录 MP4 + `WATERMeDIA` |
| `runCommandSilent` 执行陌生指令且不检查返回值 | Brigadier 语法微差（如坐标前多写 `at`）会被静默吞掉，误以为 Mod 失效 | 记录返回值 `ok === 0` 时打 `console.warn`，并用无头服明文跑一次指令核对解析输出 |
| 未看 `git log` / `CHANGELOG.md` / 磁盘最新版就整文件覆写脚本 | 多 AI 对话并发时容易把其他对话合入的功能（如干燥陆地选址、战利品表）整块抹除 | 开工先查 Git 白板并重读磁盘文件，仅做局部增量编辑，收工立即 `git diff` + 提交 `dev` |

---

## 8. 后续高性价比可优化项（待办）

`[ID: MC-CUTSCENE-008 | Status: Needs-Reverify | Baseline: dev@0564b9d | LastVerified: 2026-12-20]`

1. **演出视听实机精调**：核对 `deep_space_nebula.png` 在 `earth_orbit.json` 中的仰角与尺度、平衡 24 条模组音效响度（避免爆炸/发射声压过 `digital_beep` 警报），必要时把粒子步进从 `3 tick` 调至 `4–5 tick` 照顾低配帧率。
2. **建筑成型后升级真光影 MP4 成片**：等 `sh_starship_48` 与地表废墟精修完成后，在独立纯净测试端开光影 + Replay Mod 录制 `14s` `opening_crash.mp4`，将 `INTRO_MODE` 切为 `'watermedia_video'`。
3. **主线后续事件模板化复用**：基于 `cutscene_triggers/*.json`（任务/章节/维度/区域触发），批量复用在 T1 监听阵列首次通电、T3 入轨、T5 终局等关键节点。
4. **普通玩家可点的「黑匣子剧情重播」入口**：在任务书引导页或着陆舱提供不限 OP 2、且不重置世界状态与 `intro_done` 的单人重播入口。
5. **一键防污染发版校验脚本**：在 `scripts/` 下固化 PowerShell 脚本，串联「校验 `git status` 干净 → `packwiz refresh` → 动态校验 `mods/*.pw.toml`（**校准：当前为 `54` Mod，非旧记 `44` Mod**）与 `structures/*.nbt` → 导出绑定 commit 短哈希的 `.mrpack`」。

---

## 9. 无头服计时跳变、NASA 工作台配方与 Create 蓝图分发规范（2026-12-28 新增）

`[ID: MC-CUTSCENE-009 | Status: Verified | Baseline: KubeJS 2001.6.5 + Ad Astra 1.15.21 + Create 6.0.8 | LastVerified: 2026-12-28]`

1. **无头 `dev-server` 首 tick `scheduleInTicks` 跳变避坑**：
   - 刚启动的无头服务端尚未有玩家进入时，KubeJS `ScheduledEvents.currentTick` 初始为 `0` 并在首 tick 跳变同步到世界 `gameTime`，导致刚开服立即注册的 `server.scheduleInTicks(10, ...)` 与 `server.scheduleInTicks(190, ...)` 在同一帧内瞬间同时触发。
   - **标准做法**：无头自动化测试或高精度延时任务改用 `ServerEvents.tick` 自维护帧计数器队列（如 `06_megastructure_route3_probe.js` 中的 `afterTicks()`），完全免疫首 tick 跳变。
2. **`ad_astra:nasa_workbench` 14 槽火箭门锁配方规范**：
   - 二阶火箭原始配方 ID 为 `ad_astra:nasa_workbench/tier_2_rocket_from_nasa_workbench`，类型 `ad_astra:nasa_workbench`，`ingredients` 固定为 `14` 槽数组（索引 `0` 为顶部头锥，索引 `1..6` 为箭体 `#ad_astra:desh_blocks`，索引 `7..13` 为尾翼/燃料箱/引擎）。
   - 通过 `event.remove({ id: ... })` + `event.custom({ type: 'ad_astra:nasa_workbench', ... })` 仅将索引 `0` 替换为 `horizon:t3_aerospace_core`，保持其余 13 槽原汁原味与 EMI 完整反查。
3. **Create 6.0.8 官方蓝图随包分发路径（`CreatePaths` 字节码确认）**：
   - `CreatePaths.SCHEMATICS_DIR = GAME_DIR.resolve("schematics")`；将纯生存 `.nbt` 放入仓库根目录 `schematics/` 并在 `.gitignore` 中仅精确放行官方蓝图（如 `!schematics/sh_listening_array_*.nbt`，继续屏蔽 `schematics/*` 下个人临时文件与 `uploaded/`），即可随 Packwiz `.mrpack` 自动下发至玩家 Create 蓝图桌。

---

## 10. KubeJS Rhino `Math.PI` 陷阱与 0 新 Mod `DisplayEntity` 空间裂隙演出规范（2026-12-30 新增）

`[ID: MC-CUTSCENE-010 | Status: Verified | Baseline: MC 1.20.1 + Forge 47.4.29 + KubeJS 2001.6.5-build.26 | LastVerified: 2026-12-30]`

1. **KubeJS 2001.6.5 Rhino `Math.PI === undefined` 与实体朝向读取避坑（实测铁证）**：
   - 无头服与客户端实测均证实：KubeJS 2001.6.5 的 Rhino 环境中 `Math.sin` / `Math.cos` / `Math.floor` 可用，**但 `Math.PI === undefined`**；同时 `player.yRot` 为方法对象而非数字，直接 `Number(player.yRot)` 或 `yaw * Math.PI / 180` 会静默变成 `NaN` 导致坐标指令全部静默失效。
   - **标准写法**：凡涉弧度与三角函数，一律用 KubeJS 内置全局绑定 `var JMath = (typeof JavaMath !== 'undefined') ? JavaMath : Math` + 显式常量 `var PI = 3.141592653589793`；读朝向用 `player.getYRot()`（依次兜底 `getYHeadRot()` / `getLookAngle()` / `player.facing`）；读世界坐标用 `ctx.source.getPosition()` / `ent.position()` / `ent.getX/Y/Z()` 并强制 `isFinite` 校验。
2. **0 新 Mod 空间裂隙传送门演出契约（`13_horizon_rift_vfx.js` + `11_horizon_rift_event.js`）**：
   - **免重启热重载与 Oculus 免疫**：通过 `kubejs/assets/minecraft/models/item/structure_void.json` 的 `CustomModelData`（`90101` 外裂隙面 / `90102` 前置视差旋涡 / `90103` 贴地法阵）绑定双面零厚度 `shade: false` 平面模型与严格二值 alpha（`0/255`）`64×512`（8 帧）`.png.mcmeta` 动态贴图——`F3 + T` 即可热重载、不污染 JEI/EMI、在 Oculus 光影下无半透明深度穿帮。
   - **平滑插值与四元数自转**：每次更新 `item_display` / `block_display` 的 `transformation` 必须同帧写入 `start_interpolation: 0` 与 `interpolation_duration`；持续自转步进严格 `< 180°`（实装 `110° / 20t`）防四元数 SLERP 反转；贴地法阵旋转四元数为 `q = q_x(90°) * q_z(phi)`。
   - **破门突入与零残留清理**：主事件在玩家前方左右 `±24°`（`8.5` 格）自动贴地展开两道面向玩家的传送门，怪物按 `10 ticks` 间隔带 `Motion` 前冲动量与 `Rotation` 逐只跃出门框并同步触发门面 `1.18×` 膨胀与 `sonic_boom`；所有展示实体均打标 `horizon_rift_vfx`，胜利/安稳度日/阵亡/清理全部经异步坍缩队列 `kill` 归零。
   - **无头服自检区块避坑**：`forceload add` 刚加载的远端区块同 tick 尚未进入实体可索引态，导致 `@e[tag=...]` 返回 `0`；自检 `DisplayEntity` 的召唤、插值与清理须在服务端启动即常驻的主世界出生点区块 `(0, 120, 0)` 执行。
