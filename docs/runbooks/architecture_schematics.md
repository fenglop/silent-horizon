# Runbook: 巨构建筑工具链、WorldEdit Junction 与 5 视图分层提示词

> **适用范围**：大型巨构/黑碑/飞船的 3 种起型工具链选型、参考图 + 5 视图参数化直出管线、WorldEdit 跨 Junction 坑点与硬表面飞船升级路线。
> **根因复盘（默认不加载）**：为何脚本直出 `sh_starship_112` 显方正缺层次的详细归因见 [2026-12-19-starship-voxel-granularity-retro.md](../adr/2026-12-19-starship-voxel-granularity-retro.md)。

---

## 1. 三种建筑起型工具链实测边界

`[ID: MC-ARCH-001 | Status: Verified | Baseline: MC 1.20.1 + Forge 47.4.29 | LastVerified: 2026-12-16]`

| 工具链 | 适用范围 | 已验证能力与硬伤 |
| :--- | :--- | :--- |
| **Python 参数化直出**（`.nbt` `DataVersion=3465` + Sponge v2 `.schem`） | 极速工程白盒、强数学规则结构（`1:4:9` 黑碑、通道、接口标线） | 可严格校验真实 Mod BlockState 并保留可进入内饰，但无实时三维视觉反馈，小尺度方块拼接偏积木感，**不作最终精品建筑成品** |
| **概念图 -> AI 3D（Tripo3D / Meshy）-> Blender 减面 -> ObjToSchematic / Bloxelizer** | `40–60` 格异形大轮廓粗坯（锁死 `4–6` 色工业板） | 远看圆弧与比例接近概念图，但存在近看杂色噪点、无室内动线、背面易畸变、不识别 Mod 异形块等局限，必须经 `WorldEdit //replace` 与人工精修 |
| **Axiom（独立 Fabric 1.20.1 建图实例）+ `FramedBlocks` / `Create` 精修** | 正式大型巨构主力起型与收口 | 旋转成型/路径放样可快速拉出 `40` 格平滑大圆弧并导出 `.schem`/`.nbt` 迁入 Forge 主包；**严禁将 `Sinytra Connector` 引入正式整合包** |

---

## 2. 参考图 + 5 视图 → 参数化脚本直出 3 类体量实测

`[ID: MC-ARCH-002 | Status: Verified | Baseline: dev@0564b9d | LastVerified: 2026-12-19]`

- **已实测 3 类体量**：
  - **200 格轨道环巨构** `sh_orbital_ring_200.schem`：`199×153×199`，`81,968` 非空气方块，含 `11×11` Mode A 核心区，耗时 `1.24s`。
  - **粗野主义方尖黑碑**：`sh_monolith_tower_100.schem`（`53×96×53` 预览）与 **`sh_monolith_48.nbt`**（`35×48×35`，实占 `27×48×30`，`7,954` 非空气方块，已替代旧 `t0_monolith_149.nbt` 并提交 `dev@0564b9d`，`dev-server` 冒烟 `monoOk=true`）。
  - **112 格先驱者号旗舰预览** `sh_starship_112.schem`：`31×27×112`，`11,779` 非空气方块，双体轨道炮 + 6 引擎端口对齐 `04_opening_cinematic.js`。
- **已验证好处**：
  1. 有 5 视图约束后大剪影与比例对齐极快，单次生成仅 `0.2–1.3s`；
  2. 对**强对称、大尺度几何体**（同心圆环、方尖塔、竖向切缝建筑）出图稳定度很高；
  3. Sponge v2 `.schem` 可直接突破原版 Structure `.nbt` 的 `48` 格单轴限制，并顺带预留模式 A 的 `11×11` 解耦核心区。
- **不适用边界**：硬表面载具（如飞船）若仅靠满方块脚本直出（`0 stairs`、`0 trapdoor`、`0 wall`），必然方正缺乏机械层次；详见 ADR 复盘与下方升级路线。

---

## 3. WorldEdit 跨 Directory Junction 坑点与 `.schem` 隔离

`[ID: MC-ARCH-003 | Status: Verified | Baseline: WorldEdit 7.2.15 | LastVerified: 2026-12-20]`

- **真实机制（字节码确认）**：
  - PCL2 的 `config/` 是指向 `D:\MC-Modpack\silent-horizon\config\` 的 Windows **Directory Junction**。
  - `worldedit-mod-7.2.15.jar` 的 `WorldEdit.getSafeFile` 在 `allow-symbolic-links=false` 时会拒绝跨链接读取 `.schem`，报错「该路径在允许的根目录之外」。
- **标准做法**：
  - 本地测试在 `config/worldedit/worldedit.properties` 设置 `allow-symbolic-links=true` 并执行 `/we reload`（*注：提交前按需还原或确认是否随包分发*）。
  - `config/worldedit/schematics/` 已于 2026-12-20 加入 `.packwizignore`，防止 `packwiz refresh` 将本地 `.schem` 扫入 `index.toml`；`.gitignore` 原有 `schematics/` 规则已屏蔽本地 `.schem` 提交。

---

## 4. 硬表面飞船下一轮升级路线与 5 视图分层提示词骨架

`[ID: MC-ARCH-004 | Status: Needs-Reverify | Baseline: 社区建模规范 + 待实机对比 | LastVerified: 2026-12-19]`

| 方案 | 具体动作 | 验收标准（做到什么算完成） |
| :--- | :--- | :--- |
| **路线 A（先验对比）**<br>分层参考图 + 脚本升级微构件 | ① **改造网页出图提示词**：去掉假光影与超细伪方块，强制输出平光正交 5 视图 + **1 张中段横切面图**，并明确标出 **3 层纵深**（① 骨架满方块层；② 内凹 1 格阴影沟槽/倒置楼梯层；③ 外挂活板门/围墙/铁栏杆/管线 Greebling 层）；<br>② **升级生成脚本**：封装楼梯/半砖自动朝向助手，强制引入正/倒置 `stairs`、上下 `slabs`、`walls`、`trapdoors`、`buttons`、`iron_bars`、`end_rod`/`lightning_rod`，禁用全满方块平铺舰壳 | 在 PCL2 实机并排对比旧版 `sh_starship_112` 与新版：舰首/肩部/引擎罩无明显纯方块直角锯齿，侧面具备清晰凹凸装甲沟槽与机械细节层次 |
| **路线 B（硬表面载具备选）**<br>AI 3D 网格 → `Bloxelizer` 开楼梯半砖 | 用飞船概念图经 AI 3D（Tripo3D / Meshy）或 Blender 粗拉硬表面 `.glb`/`.obj`，导入 `bloxelizer.com`（支持 `.obj`/`.stl`/`.glb`/`.gltf` 并**内置 `Stairs & Slabs` 倾斜面转换开关**）直出 `.schem` / `.litematic` 再导回 Forge | 自动生成的斜坡/机鼻/八角喷口带有真实楼梯与半砖过渡，优于纯全方块脚本直出；杂色/破面可在 WorldEdit 中快速替换清理 |
| **路线 C（门面终版精修）**<br>独立 Fabric `Axiom` 镜像精修 | 延续守则模式 A：脚本或 Bloxelizer 仅负责定死 `112` 格比例与 6 引擎锚点，最终由成员 4 在独立纯净 Fabric `Axiom` 开 `Mirror` 对称刷装甲层、倒置楼梯槽与活板门 Greebling | 进 `ad_astra:earth_orbit` 实录开场运镜时近景无穿帮、有清晰工业层级感；确认定稿后按 `≤48` 格分 3 段 `.nbt` 接入 `04_opening_cinematic.js` |

### 可直接复用的网页 5 视图分层提示词骨架

```text
Orthographic flat-lit Minecraft voxel blueprint (top, side, bottom, front, back, plus 1 mid-hull cross-section) of a twin-prong hard sci-fi flagship. Strict 1-block grid, NO smooth curves or painted fake shadows. Explicit 3-layer hull depth: Layer 1 dark deepslate core hull; Layer 2 recessed 1-block armor trenches lined with inverted stairs and slabs creating strong shadow lines; Layer 3 protruding ribs, vents, iron trapdoor blast panels, walls, railings, and antenna greebling. High-contrast cool gray/deepslate armor with restrained cyan energy conduits and warm amber bay slits.
```
