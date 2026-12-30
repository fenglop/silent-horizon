# Silent Horizon — AGENTS.md（常驻工程硬规则与按需路由）

> **定位**：本文件为仓库唯一常驻 AI/协作入口，仅收载高频硬红线、排错 SOP 与路由表。细则与字节码证据按需查阅 `docs/runbooks/*.md`，不在本文件重复背诵。

---

## 1. 版本基线、单一真源与环境硬红线

### 1.1 版本基线（2026-12-19 校准）
- **核心栈**：`MC 1.20.1` · `Forge 47.4.29` · `Create 6.0.8` · `Multiblocked2 1.0.40` · `LDLib 1.0.52.a` · `GeckoLib 4.8.6` · `Mekanism 10.4.16` · `Ad Astra 1.15.21` · `EMI 1.1.24` · `Story Cutscenes (vitralcutscenes) 1.0.2` · `WATERMeDIA 3.0.4 (+ Binaries 3.0.4)` · `KubeJS 2001.6.5-build.26` · `FTB Quests` · `Almost Unified`。
- **仓库规模快照**：`mods/*.pw.toml` 共 `54` 个（`44` Modrinth + `10` CurseForge 元数据包，其中 `6` 个 `side = "client"`）；FTB Quests `89` 任务 / `T0 14 节点` / `377` 个唯一 16 位十六进制 ID。

### 1.2 单一技术真源与目录映射
- **唯一技术真源**：本文件 `AGENTS.md` + `docs/runbooks/*.md`。
  - 仓库 `docs/mbd2_dev_playbook.md` 已标注迁移指针仅作只读归档；Obsidian `01-项目笔记/Silent Horizon/MC-Silent Horizon-开发研究资产与排坑手册.md`（及 5 张研究子卡）定位为个人知识库跨对话轻量路由壳 / 只读摘要镜像（非技术真源，冲突时以本文件、`docs/runbooks/*.md` 与当前实测为准，严禁双边维护分叉）。
  - 团队分工与阶段拍板决策仍以 Obsidian `守则/寂静视界/寂静视界-当前流程与决策.md` 为准；多人变更白板见仓库根目录 `CHANGELOG.md`。
- **4 条 Directory Junction（单一写入源）**：所有代码、配置、资源**只写入** `D:\MC-Modpack\silent-horizon`，通过 `kubejs`、`config`、`defaultconfigs`、`ldlib` 4 条 Windows Directory Junction 同步到：
  - PCL2 客户端：`C:\Users\HAY\Desktop\.minecraft\versions\1.20.1-Forge_47.4.29`
  - 本地无头服：`D:\MC-Modpack\dev-server`
- **双端日志精确路径**：
  - 客户端：`C:\Users\HAY\Desktop\.minecraft\versions\1.20.1-Forge_47.4.29\logs\latest.log`
  - 服务端：`D:\MC-Modpack\dev-server\logs\latest.log`（KubeJS 报错见 `logs\kubejs\server.log`）
- **服务端默认配置**：一律写入 `defaultconfigs/`，禁止只改单人存档 `serverconfig/`。

### 1.3 编码、PowerShell 与防污染红线
- **MC 读取文件编码**：`.json` / `.js` / `.toml` / `.gitignore` / `.packwizignore` / `.md` / `.py` 一律 **UTF-8 无 BOM + LF (`\n`)**。
- **PowerShell 5.1 含中文脚本**：含中文的 `.ps1`（如 `start-dev-server.ps1`）一律 **UTF-8 带 BOM**，防止按 GBK 解析导致引号报错。
- **方括号路径转义**：PowerShell 操作含 `[` 的 Mod 文件名（如 `D:\MC-Modpack\dev-server\mods\[机械动力] create-1.20.1-6.0.8.jar`、`[FTB 任务]`）**必须**使用 `-LiteralPath`。
- **客户端大包严格分侧**：`watermedia-3.0.4.jar` 与 `watermedia_binaries-3.0.4.jar`（`145.4 MB`）在 Packwiz 中必须标 `side = "client"`，仅部署 PCL2 `mods/`，严禁放进 `D:\MC-Modpack\dev-server\mods\`。
- **模组与 Git 禁区**：
  - 严禁引入 `Sinytra Connector` 或 `Valkyrien Skies`；除非用户明确要求，AI 不擅自增删 Mod。
  - Git 严禁提交 `mods/*.jar`、`saves/`、`logs/`、`schematics/`（本地 `.schem` 放 `config/worldedit/schematics/`）；`.packwizignore` 须持续排除 `AGENTS.md`、`scripts/`、`config/worldedit/schematics/` 及本地客户端配置，且保持 `/structures/` + `!kubejs/data/horizon/structures/` 锚定规则。
  - `AGENTS.md`、`docs/`、`scripts/` 正常受 Git 追踪。

---

## 2. 研究资产保质期与推翻原则（元原则）

**默认复用，遇界必验，以当前实测为准。**
1. **显式绑定边界**：每条技术规则必须绑定 Mod 版本与验证场景（例：`MBD2 1.0.40 + LDLib 1.0.52.a`，`3×3×3` 单控制器自带槽位）。
2. **仅在以下 3 种信号触发怀疑与复验**（平时直接复用，不从零重复查）：
   - **版本/环境变更**：升级了 Mod、Forge 或 MC 版本；
   - **实测与资产冲突**：按手册执行与游戏行为不符——此时**当前日志、字节码与实测永远高于旧笔记**；
   - **跨场景外推**：如从 `3×3×3` 单控制器自带槽位外推至 `9×9×9` 独立仓位（`MBDPartMachine`），实测前只能算“待验证假设”。
3. **推翻即反写**：一旦证实旧条目过期或有误，当场更新对应 `docs/runbooks/*.md` 的 `Status`（`Verified` / `Needs-Reverify` / `Deprecated`）与 `LastVerified` 日期，避免下次重复踩坑。

---

## 3. 工程、排错与成本硬纪律

### 3.1 开工必查与防覆写
- 任何代码/配置/文档改动前先执行：`git status`、`git log -n 5 --stat`，并现读根目录 `CHANGELOG.md` 最新条目与待改文件的**磁盘最新版**。
- **严禁**凭记忆对已有文件做整文件覆写（Overwrite）；仅允许基于当前磁盘内容的局部增量修改。
- 多人/多对话并行期间，**禁止**回退或顺手修改非本任务触及的脏文件。

### 3.2 三步排错 SOP
1. **双端日志交叉核查**：先读客户端与 `dev-server` 两份 `latest.log`，定位命令是否执行、脚本是否加载及异常栈。
2. **字节码 / 类型核实**：用 JDK 17 `javap -c -p` / `javap -v` 查 `mods/*.jar` 或核对 `ProbeJS` 导出的 `.d.ts`，禁止靠记忆裸写 API / 正则 / BlockState。
3. **服务端无头冒烟先行**：改脚本/配置/MBD2 后先跑 `dev-server`，确认输出 `Done` 且 `stop` 正常退出（`EXIT_CODE=0`）、日志无反序列化或脚本报错，再进 PCL2 验收。

### 3.3 成本与上下文硬约束
- 切换独立大课题时新开对话或执行 `/compact`，**禁止**背着 `> 300` 步历史或大量图片跑高思考模型。
- 查 JAR 字节码或长日志时，统一用**单次批处理脚本**或只读 `research` 子代理，单次输出严格控制在 **`< 150` 行**；严禁将数万字节原始 `javap` 或日志倾倒进主上下文。
- 缓存已知带方括号的 JAR 路径（如 `D:\MC-Modpack\dev-server\mods\[机械动力] create-1.20.1-6.0.8.jar`），避免反复试错路径。
- 玩家在线帮测时先对齐作业边界（例如本轮仅做离线校验与出 `.schem`，不擅自启动 `dev-server`）。

### 3.4 收工与出包门禁
- 改动后执行 `git diff --stat`（必要时逐块看 `git diff`）核对无误删既有功能，并在 `CHANGELOG.md` 顶部按 `YYYY-MM-DD · 标题` 滚动追加改动。
- 涉及运行时脚本或资源增改后，按需执行 `packwiz refresh` 并确认未将开发期文件扫入 `index.toml`；导出 `.mrpack` 必须在工作区干净后执行，文件名须绑定当前 `dev` commit 短哈希（如 `Silent-Horizon-0.1.0-alpha-<shortHash>.mrpack`）。

---

## 4. 按需路由表与代码门禁入口

修改对应子系统前，**按需读取**下列专题 Runbook（默认不加载 `docs/adr/` 历史复盘）：

| 子系统 / 任务范围 | 必读文档 | 备注 |
| :--- | :--- | :--- |
| MBD2 1.0.40 / LDLib / GeckoLib 4.8.6 渲染 | `docs/runbooks/mbd2_ldlib.md` | UI 正则、`guiIO`、`.mb/.rt` NBT、双模式混合渲染 |
| 过场演出 / WATERMeDIA / KubeJS 指令与选址 | `docs/runbooks/cutscenes_kubejs.md` | 另见成员录制与指令指南 `docs/opening_cutscene_guide.md` |
| Create 6.0.8 机械蓝图 / 气密门 / 静态校验 | `docs/runbooks/create_blueprints.md` | 5 条字节码硬规则 + `create:train_door` + 校验器边界 |
| Packwiz / FTB Quests / 战利品表 / 兼容与火星锁锇 | `docs/runbooks/packwiz_quests_worldgen.md` | `.packwizignore`、Edit Mode 防反写、方案 A 锁锇 |
| 建筑起型工具链 / WorldEdit Junction / 5 视图 | `docs/runbooks/architecture_schematics.md` | 3 工具链边界、`allow-symbolic-links=true`、分层提示词 |
| UI 与美术视觉规范 / FTB 换肤 / 16×16 像素校准 | `docs/runbooks/ui_art_direction.md` | 宇航机能平面主义排版铁律、60-30-10/WCAG 7 色板库、`ftb_quests_theme.txt` 契约 |
| 标题与加载界面 UI（FancyMenu / Drippy） | `config/fancymenu/`、`config/drippyloadingscreen/options.txt`、`CHANGELOG.md` | `customizablemenus.txt` 须写完整 Java 类名、关 `parallax` 防锯齿、`/options.txt` 锚定；4 个 UI Mod 已入 Packwiz（`side = "client"`） |
| 待验证假设与未拍板项汇总 | `docs/runbooks/hypotheses_and_unknowns.md` | `MC-HYP-*` 与 `MC-UNK-*` 统一追踪 |
| 历史过程账与根因复盘（默认不读） | `docs/adr/` | 飞船体素粒度复盘、Create 蓝图耗时与额度账 |

### 代码门禁入口（Create 蓝图）
- 生成或修改任何 Create 6.0.8 Sponge v2 `.schem` 蓝图前/后，**必须**运行：
  - `python scripts/create_sim_lint.py <path-to-file.schem>`（零第三方依赖、只读、单文件 `< 1s`）
  - 校验脚本自身回归：`python scripts/create_sim_lint.py --self-test`
- 该脚本已固化水轮流速、齿轮/变速箱符号与冲突、鼓风机吹吸与 `fan_transparent`、底盘 `ScrollValue`/机械手射程、置物台/工作盆过滤 5 条规则，并对未建模 Create 传动方块强制输出 `WARN: unsupported_kinetic_block`。不在本文件重复背诵 5 条细则。

---

## 5. Runbook 条目化增量更新格式

后续新增或局部更新 `docs/runbooks/*.md` 条目时，统一保留 4 字段固定头部（不设手动引用计数器）：

```text
[ID: MC-<DOMAIN>-<NNN> | Status: Verified | Baseline: <Mod Version> | LastVerified: YYYY-MM-DD]
```

- `Status` 仅允许取值：`Verified` / `Needs-Reverify` / `Deprecated`。
- `<DOMAIN>` 约定：`MBD2`、`CUTSCENE`、`CREATE`、`PACK`、`ARCH`、`ART`、`HYP`、`UNK`。
- 局部更新优先只改目标条目字段与正文，并同步更新该条的 `LastVerified`，避免重写整份 Runbook。

---

## 6. 高频关键文件速查路径

| 用途 | 仓库相对路径 |
| :--- | :--- |
| 开场三阶段演出与主世界选址控制器 | `kubejs/server_scripts/04_opening_cinematic.js` |
| `/mbd2_editor` + EMI ESC 崩溃修复（IIFE 示例） | `kubejs/startup_scripts/01_fix_mbd2_emi_esc.js` |
| 逃课配方统一禁用入口（含 Ad Astra 炼钢） | `kubejs/server_scripts/00_anti_cheese_bans.js` |
| 火星独占锇矿开关（维持 `shouldGenerate = false`） | `config/Mekanism/world.toml` |
| T2 原型硅基基板与双母节点替换 | `kubejs/server_scripts/05_t2_silicon_osmium_gate.js` |
| WorldEdit 跨 Junction 开关（`allow-symbolic-links=true`） | `config/worldedit/worldedit.properties` |
| 随包分发的运行时原版结构 `.nbt`（勿删 `.packwizignore` `!` 锚定） | `kubejs/data/horizon/structures/` |
| 本地 Create `.schem` 蓝图（已排除出 Git 与 Packwiz） | `config/worldedit/schematics/` |
| Create 6.0.8 离线静态校验门禁 | `scripts/create_sim_lint.py` |
