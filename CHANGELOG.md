# Silent Horizon（寂静视界） · 更新日志

> 本文档作为多对话与多人协作的“交接班白板”。每次开发或打包前先核对最新条目，确保不会拿旧底稿覆盖已合入功能。

---

## [未打标签 / dev 最新] - 2026-12-17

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
