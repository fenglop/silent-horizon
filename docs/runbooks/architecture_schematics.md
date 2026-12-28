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

---

## 5. 参数化生成外观与方块替代实机踩坑（2026-12-27 实测复盘）

`[ID: MC-ARCH-005 | Status: Verified | Baseline: MC 1.20.1 + Create 6.0.8 + Oculus | LastVerified: 2026-12-27]`

基于 `t3_deep_space_array_v3`（`37×29×48`）进 PCL2 实机粘贴并对比 6 张游戏内实拍截图的失败复盘，固化以下硬红线：

1. **禁止用手填 RGB 的 2D 正交假预览图作为建筑验收依据**：
   - Python 手填纯色 RGB 的正交图会完全掩盖真实贴图色差、非满方块几何孔洞、3D 透视（FOV）遮挡与 Oculus 光影下的发光衰减。
   - **标准做法**：脚本生成任何待检色板前，必须直接解包 Mod/原版 JAR 中的真实方块贴图核验色卡；外观最终验收只认游戏内实机视角（或 `Axiom` 实时建图）。
2. **冷灰硬科幻严禁凭记忆误用的 3 类失真方块**：
   - `minecraft:iron_trapdoor`：实机为**纯白带四孔**排风板，绝非深灰装甲片，严禁贴在深板岩外缘充当金属装甲（会变成刺眼白块）；
   - `create:weathered_iron_block`：实机偏**棕褐锈色**，绝非冷灰旧铁，严禁与工业铁交错拼接冷灰主壳体；
   - `minecraft:lightning_rod`：实机为**亮橙红铜色**，严禁大量充当冷灰银色天线针。
3. **禁止对薄构件做 3D 45° 单格步进斜拉杆**：
   - `create:metal_girder`、`minecraft:iron_bars` 等非满方块按 `(x+1, y+1, z+1)` 空间斜向步进时无共面连接，实机必碎成悬空悬浮碎片。
4. **尺度压缩与外缘外挂红线**：
   - `100–140` 格颗粒度的精细概念图严禁硬压进 `<= 48` 格后仍强塞双层背板与外圈贴片——会导致薄抛物面退化为 `6–8` 格厚的实心石鼓、圆盘外缘变成锯齿狼牙棒；
   - 严守 `MC-ARCH-001`：**Python 脚本仅用于纯数学规则白盒与 `11×11` 核心区接口标线**，高精异形巨构外观必须走 `Axiom` 实时建图或 `AI 3D → Bloxelizer（真冷灰色卡）→ 人工精修`。

---

## 6. 本地真实 JAR 3D 预览器 + 路线 III 硬表面体素管线实测（2026-12-27）

`[ID: MC-ARCH-006 | Status: Verified | Baseline: MC 1.20.1 + Create 6.0.8 + Ad Astra 1.15.21 + Bloxelizer | LastVerified: 2026-12-27]`

1. **方案 1 本地离线真实 JAR 3D 预览器（`scripts/mc_preview_3d.py`）**：
   - 直接只读解包本机原版 `1.20.1` + `61` 个 Mod JAR 的真实 `blockstates/*.json`、`models/block/*.json` 与 `16×16` PNG 贴图（零假 RGB，支持楼梯/半砖/活板门透孔/桁架/透明玻璃），`0.3s` 索引、`missing: 0 / Fallbacks: 0`，输出可 360° 拖拽 + Y 轴切片的离线 WebGL2 HTML 与无头 Chrome 自动 6 视图拼图。
   - **定位边界**：高频修型与 AI 看图自检尺子（能 100% 暴露色差、穿帮孔洞与透红石块），但不模拟 Oculus 光影与动态 CTM，最终终检仍以 PCL2 实机为准。
2. **三路线曲面雷达锅横评结论（同靶：31 格 40° 斜向深空抛物面锅）**：
   - **路线 I（AI 3D 文生模型 → Bloxelizer）**：已否决跳过。
   - **路线 II（独立 Fabric `Axiom`）**：手控上限高，但需独立建图实例与人工工时，适合成员 4 后期精修。
   - **路线 III（参数化硬表面 `.obj` → `Bloxelizer` 开 `Stairs & Slabs` → `scripts/mc_remap_megastructure.py`）**：已获实机认可——`28.2%` 真实楼梯/半砖过渡，配合 `--hollow` 抽壳与 `--dish-zoning` 三段冷灰明暗分色，几分钟内即可产出可旋转的高精度斜向射电望远镜。
3. **Bloxelizer 导出暗坑与自动修复（`scripts/mc_remap_megastructure.py`）**：
   - `Bloxelizer` 开 `Stairs & Slabs` 会生成原版不存在的虚构方块（如 `minecraft:black_concrete_stairs` / `black_concrete_slab`），直接粘贴会变空气；须经 `mc_remap_megastructure.py` 自动无损映射为真实的 `create:cut_deepslate_stairs/slab`、`minecraft:polished_andesite_stairs/slab`、`ad_astra:steel_plating`、`ad_astra:steel_block`、`create:industrial_iron_block` 等冷灰真贴图白名单块（同时自动拦截 `MC-ARCH-005` 三类禁块）。
4. **已实机验证的冷灰硬科幻建材白名单（16 块真贴图色卡核验）**：
   - 暗部/主壳：`minecraft:deepslate_tiles`、`minecraft:polished_deepslate`、`minecraft:deepslate_bricks`、`ad_astra:steel_plating`、`create:industrial_iron_block`
   - 亮部/反射面饰边：`ad_astra:steel_block`、`ad_astra:iron_plating`、`minecraft:polished_andesite_{stairs,slab}`、`create:cut_deepslate_{stairs,slab}`
   - 点缀与核心标线：`minecraft:sea_lantern`（配 `cyan_stained_glass` 凹槽灯带）、`create:railway_casing`（`11×11` 核心区标线）、`create:metal_girder`（仅限纯水平/竖直）

---

## 7. FramedBlocks 9.4.3 斜面 `camo` NBT、Create 单张大蓝图与低成本白科幻色板（2026-12-28）

`[ID: MC-ARCH-007 | Status: Verified | Baseline: MC 1.20.1 + Create 6.0.8 + FramedBlocks 9.4.3 + Mekanism 10.4.16 + Ad Astra 1.15.21 | LastVerified: 2026-12-28]`

1. **Create 6.0.8 蓝图大炮突破 48 格限制（`CSchematics` 字节码确认）**：
   - 原版 `/place template`（结构方块）受限于 `48×48×48`，但 Create `SchematicItem` / `Schematicannon` 读取 `schematics/*.nbt` 仅受文件大小限制（`maxTotalSchematicSize = 256 KB`），**无 48 格单轴上限**。
   - 玩家侧分发优先在 `schematics/` 提供单张合并蓝图（如 `sh_listening_array_full.nbt`，`45×53×45`，仅 `46.4 KB`）一次打印完成；`kubejs/data/horizon/structures/` 内保留 `<=48` 格分段仅供开发指令 `/place template` 调用。
2. **`FramedBlocks 9.4.3` 45° 斜面预写 `camo` NBT 与 Create 蓝图大炮兼容**：
   - `FramedBlocks` 原生内置 `FramedBlockEntityItemRequirement` 与 `FramedBlockSafeNbtWriter`，在 `.nbt` 中写入 `framedblocks:framed_slope`（`facing` 指向高背墙，`type=bottom|top|horizontal`，`solid=true`，`y_slope=false`）及 BlockEntity NBT：
     `{ id: "framedblocks:framed_tile", camo: { type: "framedblocks:block", state: { Name: "<方块ID>" } }, glowing: 0b, intangible: 0b }`
   - 蓝图大炮会自动统计并扣除「框架斜面 + 伪装方块」两份原料并直接打印出带贴皮斜面（无头 `dev-server` 实测 `framedCamoOk=true`）。稳妥起见，`FramedBlocks` 仅用于静态底座，旋转 Contraption 顶锅保持常规方块与楼梯/半砖。
3. **低成本 30% 白色科幻建材替换规范（生存成本实测优化）**：
   - **去海底神殿卡点**：用 `ad_astra:glowing_iron_pillar`（冷青发光，配方 `1 铁柱 + 1 萤石粉`）彻底替代 `minecraft:sea_lantern`（全包无工业配方）。
   - **去 9:1 吞钢坑**：严禁把金属储存块 `ad_astra:steel_block`（`9 钢锭 → 1 块`）当大面积装饰边条；改用 `mekanism:boiler_casing`（`4 钢 + 1 铁 → 4`）、`ad_astra:iron_plating`（`9 铁板 → 64`）与 `create:industrial_iron_block`（切石机 `1 铁 → 2`）。
   - **洁白曲面无斑马纹**：白色抛物面必须让满方块与楼梯/半砖同色系匹配（如 `create:polished_cut_calcite` + `create:polished_cut_calcite_stairs/slab` + `minecraft:white_concrete`），避免白方块混搭黑楼梯产生横条斑马纹。

---

## 8. 通用全息巨构逐层 3D 打印施工引擎（方案 A，2026-12-28）

`[ID: MC-ARCH-008 | Status: Verified | Baseline: MC 1.20.1 + Forge 47.4.29 + KubeJS 2001.6.5 + FramedBlocks 9.4.3 + Create 6.0.8 | LastVerified: 2026-12-28]`

1. **为什么万级方块巨构不能只依赖 Create 蓝图大炮**：
   - 即使单张完整蓝图已绕过 `48` 格限制，Create 蓝图大炮默认 `schematicannonDelay = 10`（每秒仅放 `2` 块），打印 `14,015` 块巨构耗时近 **2 小时**；即使在 `defaultconfigs/create-server.toml` 中将 `schematicannonDelay = 1` 压到极限（`20` 块/秒），仍需约 **11.7 分钟**且需要玩家搬运几十箱杂项方块。
   - **正式定型方案（方案 A）**：保留蓝图大炮极限提速（`delay = 1`、`shotsPerGunpowder = 2000`）作为可选手动路线，主推 **通用全息巨构施工终端（`horizon:megastructure_constructor`）+ 3 种可复用预制套件（`foundation/armor/mechanism_kit`）** 实现约 **8 秒逐层 3D 全息打印**。
2. **原生 `StructureTemplate` 单层 Y 切片无损打印契约（`08_megastructure_constructor.js`）**：
   - 使用原版 `StructurePlaceSettings.setBoundingBox(new BoundingBox(xMin, yWorld, zMin, xMax, yWorld, zMax))`（SRG `m_74381_`）配合 `StructureTemplate.placeInWorld(lvl, origin, origin, settings, lvl.random, 2)`（SRG `m_230328_`），按 `y = 0 .. sizeY - 1` 每 `3 ticks` 打印一层。
   - 该方式**直接复用多段 NBT 模板**且完整保留 100% BlockState 属性与 BlockEntity NBT（包括 `FramedBlocks` `BlockCamoContainer` 贴皮与 Create 机械轴承状态），无头 `dev-server` `/horizon_construct selftest` 实测 `consumeOk=true framedCamoOk=true bearingOk=true dishWhiteHits=47 PASS=true`。
3. **双来源原子扣料与跨巨构扩展规范**：
   - **普通右键**：投射 `6s` 青色全息边界粒子框 + 核对相邻 6 面容器（`IItemHandler` / `Container`）与玩家背包总存量 + 维度阻尼提示；
   - **潜行右键**：校验足量后先原子扣料（优先从周围箱子扣、不足再补扣背包，创造免扣）并锁定终端防重复点击，完工后将坐标自动写入 `horizon_array_probe` 实现与 `/horizon_array place_core` / `test_power` 无缝衔接；
   - 后续 T4/T5 巨构只需在 `08_megastructure_constructor.js` 的 `BLUEPRINTS` 字典中追加表项即可复用同一套施工终端与 3 种预制套件。


