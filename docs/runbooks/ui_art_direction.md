# UI 与美术视觉研究资产 Runbook（`MC-ART-*`）

> **定位**：沉淀《寂静视界 / Silent Horizon》经实战踩坑与定量审计验证的 UI 排版、游戏级视觉构图、暗色配色光学标准、FTB Quests 原生换肤与 16×16 像素校准资产。受 `.packwizignore` 保护，不进入玩家 `.mrpack`。

---

## 1. 风格命名与「宇航机能平面主义」去说明书化构图铁律

`[ID: MC-ART-001 | Status: Verified | Baseline: MC 1.20.1 + FTB Quests 2001.4.22 + FancyMenu 3.11.2 | LastVerified: 2026-12-29]`

### 1.1 标准风格学名与 3 条设计血统
本整合包经多轮盲测与复盘定型的标志性界面美学，在行业内归属 **「新机能硬科幻平面主义 / 战术工业极简 HUD」**，项目内部统一命名为 **「宇航机能平面主义（Aerospace Tactical Graphic / 新瑞士硬科幻机能 HUD）」**，由 3 条真实设计血统融合而成：

1. **去表格化的瑞士国际主义平面风格（De-boxed Swiss / International Typographic Style）**：保留非对称网格、强字号比例反差、超大号低透明无衬线建筑数字（如 `01`）与宽字距（Wide Tracking），**彻底放弃印刷品式的封闭表格线框**。
2. **宇航工业机能主义（Aerospace Utilitarianism / Technical Graphic HUD）**：45° 硬切角（Chamfered Corners）、局部对角警示斜纹（Diagonal Tech Hatching）、开放式取景器角标（`┌` / `┘`）、极简代号化短标（`ACT I // STAGE 01`、`SPINE`、`T1 -> T2`、`LOCK`）。
   - **行业代表参考**：《死亡搁浅》（Bridges UI）、《明日方舟》（莱茵生命 / 终末地 Endfield UI）、Bungie《失落星船 Marathon》（Graphic Realism 图形写实主义）、《镜之边缘：催化剂》。
3. **暗色 60-30-10 高反差克制色彩系统（Dark-Mode 60-30-10 Chromatic Restraint）**：低饱和深底退后 + 单一明度抬升结构带 + 极小面积锐利高饱和色块 × 防晕光陶瓷白强撞色。

### 1.2 「彻底去说明书化」4 条排版铁律（实测排坑总结）
> **反面教训（2026-12-29 实测复盘）**：即使配色正确，只要版式沿用 Web/App 仪表盘的「外大框 + 顶通栏 + 上中下 3 行泳道框 + 页脚栏 + 中文教学注释段落」，玩家与测试人员第一眼仍会判定为**“像工厂 SOP 操作说明书”**。

1. **严禁封闭盒子套盒子（Do Not Box Everything In）**：取消四周大外框、取消顶部贯通全宽横幅、取消上下辅助节点泳道框与页脚栏；仅对角放置 2 枚开放式取景器 L 角标，让外围边缘羽化无缝融进底布。
2. **非对称独立斜切章标（Asymmetrical Anchor）**：章节标题以紧凑斜切块悬浮于左上负空间（实心陶瓷白编号块 + 锐利斜切强调条 + 极简 6–8 字主标 + 1 行短英文代号），绝不拉满全宽。
3. **画面零解释性长文（Progressive Disclosure）**：**绝不在底板上印刷教程/泳道说明文字**（如“直接服务正上方主干节点”、“M1 板材 → M2 结构钢”、“目标：解锁 T2…”），一切机制说明全部留给点击任务节点后弹出的正文。
4. **单轨开放牵引 + 卫星自由悬浮**：节点坐标本身已构成三层矩阵，背景严禁二次加框重复强调——仅在主干中轴（`y = 0`）放一条**左右 45° 开放斜切的抬升跑道带**（左接紧凑 `SPINE` 尖标、右收束于双色靶心 `LOCK`），上下支线节点完全自由悬浮在暗色负空间中。

---

## 2. 暗色 UI 配色光学、WCAG 门禁与 7 套全绿机能色板库

`[ID: MC-ART-002 | Status: Verified | Baseline: WCAG 2.1 AA + Material Design Dark Mode + 16x16 Pixel Icons | LastVerified: 2026-12-29]`

### 2.1 不可逾越的 4 条色彩与光学红线
1. **图形-背景分离（Gestalt Figure-Ground）**：科技树中 `16×16` 像素图标、节点状态框与依赖连线永远是主角（Figure），底板只是衬底（Ground）。**严禁把高饱和主色或高明度纯白铺成 40%–60% 的大背景块**（会导致前景图标发脏发暗、主次倒挂）。
2. **暗色 60-30-10 配比**：底板自身建议控制在 **`Ground ~80% / 抬升单轨 ~14% / 锐利撞色焦点 <= 5%`**（叠加游戏前景节点与亮色完成线后，整屏恰好落在健康 `~65 / 25 / 10` 预算内）。
3. **防晕光（Halation）与防色差（Chromatic Aberration）**：
   - 严禁纯黑 `#000000` 配纯白 `#FFFFFF`（`21:1` 产生边缘发虚晕光）；亮白封顶采用 **87%–94% 陶瓷柔白**（`#E8F0F8` / `#ECEFF2` / `#F0ECE4`）；
   - 严禁大面积铺高饱和短波纯蓝（导致横向色差与眼疲劳）；同时严禁压暗过度成 `95%` 死黑（白天/低亮屏糊成一团）。
4. **自动化定量门禁（出图前必检）**：
   - 主标题对比度 `>= 3.0:1`（推荐 `> 8:1`）；副标/代号/微标 `>= 4.5:1`（WCAG AA）；已完成与未完成连线对底层及跑道均须 **`>= 3.0:1`**（实测 `>= 4.2:1` 更稳）；`Pure#FFF ≈ 0%`；交付前必跑**黑白灰度图**验证前景稳压背景。

### 2.2 已验证全绿的 7 套硬科幻机能色板库（全部 WCAG 0 Fail）

| 代号 | 风格定位 | 暗底 Ground | 中轴抬升 Runway | 10% 强强调 Accent | 陶瓷白 White | 完成线 / 未完成线 | 推荐定位与避坑提醒 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`V1` 轨道钴蓝** | NASA / 莱茵生命精密秩序 | `#111723` | `#1E2C45` | `#2970FF`（白字） | `#E8F0F8` | `#6ADAFF` / `#8CA2BE` | **全包主力候选 / T2 电气硅基首选**；与 2.5K 标题图同源 |
| **`V2` 国际救援橙** | 死亡搁浅 / 火星救援黑匣子 | `#14161A` | `#252931` | `#F06423`（白字） | `#ECEFF2` | `#FA944C` / `#949EAC` | **T0 坠毁求生 / 工业黑匣子首选**；中性冷石墨对图标零偏色 |
| **`P1` 轨道电光青** | 全息遥测 / 深空阵列同源 | `#0E161D` | `#1B2D3A` | `#18CBE8`（**深黑字**） | `#E8F3F7` | `#5CEAFF` / `#88A6B8` | **全包零色差通杀王 / T3 巨构首选**；与 17 张贴图及 `_glowmask` 100% 同色 |
| **`P2` 机能酸黄** | Bungie Marathon 先锋机能 | `#121417` | `#22252A` | `#D8F032`（**碳黑字** `14.7:1`） | `#EEF1F4` | `#D9F252` / `#929AA6` | **全网最破局黑马**；注意气质偏先锋潮感，若选需统一其余 UI |
| **`P3` 深空猩红** | HAL-9000 / 黑碑与空间裂隙 | `#141216` | `#27212A` | `#E03A44`（柔白字） | `#EFECEB` | `#F8727A` / `#9A929E` | **禁作全包完成线主色**（易误读为报错），仅限高危警报/裂隙局部点缀 |
| **`P4` 量子冷电紫** | AE2 / 反物质高维科研 | `#131220` | `#24213C` | `#8B5CF6`（柔白字） | `#ECEAF6` | `#BA98FF` / `#9290B2` | **雪藏留给第二幕 T4 裂变/量子/反物质**，作视觉大换档王牌 |
| **`P5` 阿波罗箔金** | 登月金箔 / 精密天文仪器 | `#161513` | `#2A2722` | `#E2B24E`（**深黑字** `9.5:1`） | `#F0ECE4` | `#F2C96B` / `#A09A8E` | **T1 蒸汽与黄铜时代质感天花板**；完胜偏脏的旧橄榄绿黄铜 |

> **明确慎用/淘汰记录**：偏绿复古的 `V4`（暗钛绿底）易与冷蓝白科幻主轴脱节，建议淘汰；浅陶瓷灰图纸 `V5`（`#CFD6DF`）高频暗场景弹开晃眼且压浅灰连线，**不推荐用于 T0–T3 主线**，仅可留给低频翻阅的《工程总纲/图鉴》特殊章。

---

## 3. FTB Quests 原生换肤与 16×16 像素校准字节码契约

`[ID: MC-ART-003 | Status: Verified | Baseline: MC 1.20.1 + FTB Quests 2001.4.22 + Create 6.0.8 + Ad Astra 1.15.21 | LastVerified: 2026-12-29]`

### 3.1 `ChapterImage` 坐标锚定与 SNBT 契约（字节码核实）
拆包 `ftb-quests-forge-2001.4.22.jar` 中 `ChapterImage.class` 与 `QuestPanel.class` 确认：
- 章节 `.snbt` 中通过顶层 `images: [ { ... } ]` 挂载透明 PNG（路径如 `horizon:textures/gui/quests/t1_hud_bg.png`）；
- 支持字段：`x`、`y`、`width`、`height`（均带 `d` 后缀）、`rotation`、`image`、`color`、`alpha`、`order`（设 `-1` 置于任务节点与依赖线下方）、`hover`、`click`、`dev`、`corner`、`dependency`；
- 默认 `corner: false` 时，渲染公式为 `x_draw = x_px - (scale * width) / 2.0`，即 `(x, y)` 严格为**图片几何中心**，与任务节点共享同一套网格坐标系，可实现亚像素精确对齐。

### 3.2 `ftb_quests_theme.txt` 全局与分章换肤契约（零新增 Mod）
拆包 `ftb-quests-forge-2001.4.22.jar` 中 `assets/ftbquests/ftb_quests_theme.txt` 与 `QuestTheme.class` 确认：
- 覆写 `kubejs/assets/ftbquests/ftb_quests_theme.txt` 可在不增任何 Mod 的前提下接管整本任务书：
  - `background`：替换丑陋的默认灰瓷砖 `ftblibrary:textures/gui/background_squares.png` 为深空暗炭微网格平铺贴图，让无边框羽化底板实现 100% 隐形融合；
  - `dependency_line_completed_color` / `dependency_line_uncompleted_color` / `dependency_line_selected_speed`：重配连线色与悬停流光速度，彻底消灭土绿 `#64DC64` 与脏粉灰 `#B4CCA3A3`；
  - `quest_completed_color` / `quest_started_color` / `widget_border` / `quest_view_background`：统一节点状态色、边栏选中态与详情弹窗框。
- `QuestTheme` 内置 `SelectorProperties`（`get(ThemeProperty, QuestObjectBase)`），支持用 `[chapter_id]` 分章覆盖主题属性（实机部署时需在 PCL2 验证分章切换热刷新表现）。
- **KubeJS 资源包覆盖优先级铁律（字节码实测 `GeneratedClientResourcePack.inject`）**：KubeJS 将 `kubejs/assets/` 插入在**第一个 `FilePackResources`（`.zip` 资源包）之前**。因此，若默认主题放在 `kubejs/assets/`，玩家可选覆盖皮肤包**必须打包为 `.zip`**（未压缩文件夹 `PathPackResources` 会落在 `kubejs/assets/` 之后而被反盖失效）；若需通过 Packwiz 分发，须在 `.packwizignore` 的 `*.zip` 后追加 `!resourcepacks/*.zip` 放行。
- **防维护膨胀阶段决策（见 `MC-UNK-004`）**：任务树节点未最终冻结前，**只启用零坐标依赖的 `ftb_quests_theme.txt` 全局换肤 + 轻量暗色 `.zip` 可选包**（支持浅陶瓷红白画布 + 碳黑边栏/详情弹窗 `context_menu`，已在 PCL2 实机跑通）；每章坐标绑定的 `ChapterImage` 定制底板保留在待选池，待全部任务定型后再一键批量生成。
- **FTB 热重载避坑**：原版 `/reload` 与 `F3 + T` 均不会重载章节 `.snbt`（`F3 + T` 只重载材质与 `ftb_quests_theme.txt`），重载章节结构必须使用 **`/ftbquests reload`**（或关闭编辑模式后重进存档）。

### 3.3 `16×16` 工业像素贴图校准法则（P0 17 张贴图实证）
- **严禁用高分 AI 生图直接缩小为 `16×16`**：缩图必然产生抗锯齿糊边与网格错位；工业方块与规则模块物品必须采用**逐像素矩阵手绘**（严格 `16×16 RGBA`、8–12 色紧致色阶、左上光照 + 右下暗切角 + 四角微铆钉）。
- **必须解包真实相邻 Mod JAR 校准亮度**：写入仓库前，从本机 `mods/*.jar` 只读解包真实邻块校验均值与明暗范围（已实测基准：`create:industrial_iron_block` 均值 `RGB(81,79,80)`、`ad_astra:steel_plating` 均值 `RGB(53,48,54)`、`ad_astra:iron_plating` 均值 `RGB(76,76,76)`），并将新物品色板锁定到团队既有精修图标（`t3_aerospace_core`、`anomaly_signal_data`、`salvaged_hull_plate` 的 8–9 色冷灰/陶瓷白/冰青/琥珀色阶），出**实景 `3×3` 邻块墙面拼接图**肉眼验收后再批量铺开。
