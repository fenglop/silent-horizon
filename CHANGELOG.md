# Silent Horizon（寂静视界） · 更新日志

> 本文档作为多对话与多人协作的“交接班白板”。每次开发或打包前先核对最新条目，确保不会拿旧底稿覆盖已合入功能。

---

## [未打标签 / dev 最新] - 2026-12-30

### 2026-12-30 · 空间裂隙事件「双深渊传送门撕裂 + 侵蚀体逐只破门而出」0 新 Mod VFX 演出升级
- **0 新 Mod 原生 `DisplayEntity` 空间裂隙特效引擎（`kubejs/server_scripts/13_horizon_rift_vfx.js`）**：
  - 复用 `minecraft:structure_void` + `CustomModelData`（`90101–90103`，`kubejs/assets/minecraft/models/item/structure_void.json`）绑定 3 套双面零厚度自发光（`shade: false`）模型与严格二值 alpha（`0/255`）`64×512` 8 帧 `.png.mcmeta` 动态贴图（深渊暗红 × 猩红裂纹：`rift_tear_outer`、`rift_vortex_inner`、`rift_halo_ring`，总计仅 `18.1 KB`），免疫 Oculus 光影半透明深度穿帮且不污染 JEI/EMI；
  - 基于 MC 1.20.1 客户端插值（`start_interpolation` + `interpolation_duration`）与四元数自转实现四阶段演出（猩红刀锋细缝 → 3 秒向左右暴力撕裂撑开 + 6 枚黑曜石空间碎块崩离翻滚 + 贴地猩红法阵 + 沿门框椭圆精准采样 `dust_color_transition` 渐变粒子 → 破门脉冲 → 1.1 秒坍缩闭合与零实体残留）；内置 `/horizon_rift_vfx preview | clear | selftest`。
- **接入「我找到你了」空间裂隙主事件（`kubejs/server_scripts/11_horizon_rift_event.js`）**：
  - 触发时自动在玩家正前方左右 `±24°`（`8.5` 格）贴地展开两道正面朝向玩家的猩红细缝；选「安稳度日」即刻丝滑坍缩闭合；选「迎战裂隙」3 秒同步撕裂成双门后，6 只精英小队（左门 3 只 Spore 变异体 / 右门 3 只 TaCZ 持枪突击兵）隔 `0.5s` 交替从门心附带前冲 `Motion` 跃出门框并同步触发门面 `1.18×` 膨胀与 `sonic_boom` 冲击波；全歼/阵亡/清理自动坍缩零残留。
- **排坑沉淀与验收**：
  - 在 `docs/runbooks/cutscenes_kubejs.md` 新增 **`MC-CUTSCENE-010`**，固化 KubeJS 2001.6.5 Rhino 下 `Math.PI === undefined` 与 `player.yRot` 方法对象坑（改用 `JavaMath` + 显式 `PI` + `getYRot()`）以及 `DisplayEntity` 零残留演出契约；
  - 无头 `dev-server` 双自检全绿（`16/16` 脚本 `0 errors`，`HORIZON-VFX:SELFTEST PASS=true`、`HORIZON-RIFT:SELFTEST PASS=true`），PCL2 客户端含光影完整触发与破门出怪实机验收通过；清理运行期 CRLF 配置噪音并执行 `packwiz refresh` 同步 `index.toml`。

### 2026-12-30 · 方案 A 零 Mod 深空航天 UI 12 件套（Paxi）+ 7 件核心物品原生动态贴图 + Packwiz 索引总收口
- **零新增 Mod 深空航天原版 UI 12 件套（`config/paxi/resourcepacks/silent_horizon_polish/` + `config/paxi/resourcepack_load_order.json`）**：
  - 经 `Paxi 4.0` 字节码校验后采用未打包目录形式内置（`pack_format: 15`，Git/Packwiz 友好、强制顶层加载），配色严格对齐 `docs/runbooks/ui_art_direction.md`（枪灰机身 `#262D38` + 内陷格 `#1D242E` + 克制青色高光 `#38B2D6`/`#22607A` + 铭牌条 `#9AA6B6` 承托原版硬编码 `#404040` 深色标题文字，铁砧改名箱子同样零发黑）；
  - 覆盖 11 个高频容器（`inventory`、`generic_54`、`crafting_table`、`furnace`、`blast_furnace`、`smoker`、`anvil`、`stonecutter`、`smithing`、`hopper`、`dispenser`）与 `widgets.png`（暗色快捷栏、陶瓷白 + 青色准星选中框、左右副手槽精确对齐原版 UV、宇航风格统一按钮三态）。
- **7 件核心枢纽物品原生 `.png.mcmeta` 动态贴图（`kubejs/assets/horizon/textures/item/`）**：
  - 将 `monolith_fragment`、`anomaly_signal_data`、`t3_aerospace_core`、`t1_mechanical_core`、`t1_signal_decoded_core`、`t2_logic_core`、`orbital_spectrum_key` 升级为 `16×256`（16 帧）原生动态图集 + `.png.mcmeta`（帧 0 静息停顿 + 呼吸发光/斜扫流光/LED 指示灯，不干扰观感且与 `Paxi` 零加载顺序冲突）。
- **验收与 Packwiz 索引统一收口**：
  - 客户端 PCL2 实机验收通过（容器可读性、快捷栏与副手槽、7 件核心物品流光动画均无异常）；
  - 全部 9 份 JSON/mcmeta 文本文件通过 UTF-8 无 BOM + LF 校验，12 张 UI 贴图（`256×256 RGBA`）与 7 张动态贴图（`16×256 RGBA`）规格校验全绿；
  - 统一执行 `packwiz refresh`，将本批 Paxi 深空 UI / 动态贴图与上一笔 `art(p1)`（FTB Quests 主题、11 章悬浮章头、2 套可选深色 `.zip` 伴生包）一次性同步至 `index.toml`。

### 2026-12-30 · 美术 P1 收口：FTB Quests 宇航机能全局主题 + 全 11 章悬浮战技章头 + 双深色伴生资源包 + 美术 Runbook
- **宇航机能平面主义全局默认主题（`kubejs/assets/ftbquests/ftb_quests_theme.txt`、`theme_tile_light.png`）**：
  - 落地陶瓷浅灰（`#CBD3DD`）网格底板 + 深炭（`#161D28`）侧边栏/详情弹窗 + 猩红（`#B21622`）已完成连线 / 深石板灰（`#3E4A5C`）未完成连线的默认浅色主题，全项通过 WCAG 2.1 对比度门禁并在 PCL2 实机验收通过。
- **全 11 章零维护悬浮战技章头（方案 B，`kubejs/assets/horizon/textures/gui/quests/*_header.png` + `config/ftbquests/quests/chapters/*.snbt`）**：
  - 按 `00`（由此开始）、`T0–T5`、`R1`（原料提取与制备）、`D1–D3`（机械动力 / AE2 / MBD2 指南）为全部 11 个章节生成 `1152×192`（6:1，单张 `11–14 KB`）透明斜切战技悬浮章头，并按各章实际最上排任务节点顶缘保留 `>= 0.55` 格安全净距挂载（特别避让 T2 `y=-4` 上排节点至 `y=-5.8`）；
  - 零坐标耦合设计，后续新增/重排任务无需重画整张底图；节点坐标锁定型全屏 HUD 底图作为待选冻结项登记至 `MC-UNK-004`。
- **2 套客户端可选深色 `.zip` 伴生主题包（`resourcepacks/SilentHorizon_Dark_{Cyan,Volt}.zip`）**：
  - 遵循 KubeJS 优先级字节码规律（`MC-ART-003`），打包为 `.zip` 资源包以可靠覆盖 `kubejs/assets/`，内置全 11 章对应深色章头与主题配置（轨道电光青 `133.4 KB` / 碳黑酸黄 `133.1 KB`），并经 PCL2 实机切换验证通过；
  - 在 `.gitignore` 与 `.packwizignore` 的 `*.zip` 后追加 `!resourcepacks/SilentHorizon_Dark_*.zip` 白名单。
- **研究资产与验证**：
  - 新增 `docs/runbooks/ui_art_direction.md`（沉淀 `MC-ART-001` 宇航机能去说明书化、`MC-ART-002` 光学护眼与 8 套 WCAG 配色速查表、`MC-ART-003` FTB/KubeJS 字节码与 16×16 贴图校准），同步登记至 `AGENTS.md` 与 `docs/runbooks/hypotheses_and_unknowns.md`（`MC-UNK-004`）；
  - 无头 `dev-server` 实跑通过（`Done (3.221s)!`，`Loaded 4 chapter groups, 11 chapters, 90 quests, 5 reward tables`，KubeJS `4/4 startup` + `15/15 server` 均 `0 errors`），17/17 文本文件 UTF-8 无 BOM + LF 校验全过；
  - **注**：本次提交按协作隔离边界刻意暂未刷新 `index.toml`，待并行开发分支的 Paxi 暗色容器资源包与动态贴图一并收口后再统一执行 `packwiz refresh`。

## [未打标签 / dev 最新] - 2026-12-29

### 2026-12-29 · 美术 P0 收口：升级 17 张 16×16 工业像素贴图（4 物品 + 13 方块）与工业地基终端独立拆图
- **4 张物品贴图重绘（`kubejs/assets/horizon/textures/item/`）**：
  - 将原先扁平线框占位的 3 种巨构预制套件（`megastructure_armor_kit`、`megastructure_foundation_kit`、`megastructure_mechanism_kit`）统一重绘为带底部厚度、铆钉与冷灰/NASA 白/黄铜材质分层的立体工程模块，对齐 `t3_aerospace_core` 与 `anomaly_signal_data` 色板；
  - 将 `atmospheric_noise_residue`（大气阻尼噪点残渣）由高饱和紫粉水晶重构为冷灰蓝静电干扰残渣，统一冷峻硬科幻基调。
- **13 张方块贴图升级与工业地基终端独立拆图（`kubejs/assets/horizon/textures/block/`）**：
  - 亮度与金属肌理校准至本机 `create:industrial_iron_block` / `ad_astra:steel_plating` / `create:railway_casing` 真实贴图，全面升级 `megastructure_constructor_{top,side,bottom}`、`array_activator_{top,side,bottom}`、`deep_space_listening_array` 与 3 个 MBD2 独立仓（`array_energy_hatch`、`array_item_input`、`array_item_output`）；
  - 为 `horizon:industrial_platform_constructor` 独立拆分 3 面贴图（`industrial_platform_constructor_{top,side,bottom}.png`，琥珀测绘框 + `2×2` 区块蓝图网格）并更新 `kubejs/assets/horizon/models/block/industrial_platform_constructor.json`，彻底与巨构施工终端形成直观区分。
- **Packwiz 索引同步**：17/17 PNG 校验为 `16×16 RGBA`、模型引用 0 缺失、执行 `packwiz refresh` 同步 `index.toml`。

### 2026-12-29 · 第一幕（T0–T3）新模组消化收口：Flux/TaCZ 门控 + T1–T3 上层永续支线 + T3 太空应急补给表
- **`Create Ore Excavation` 锇矿防线审计通过**：拆包核实 `createoreexcavation-1.20-1.6.6.jar` 全部 15 条内置矿脉（主世界 11 条 + 下界 4 条），确认无主世界锇矿脉，火星独占锇矿锁完全安全。
- **新增轻量防逃课配方门控（`kubejs/server_scripts/12_new_mods_progression_gates.js`）**：
  - `fluxnetworks:flux_core ×4`：移除原版廉价配方，改为 `4× 通量粉尘 + 3× 黑曜石 + 1× 末影之眼 + 1× T2 集成逻辑主板`，把跨维无线供电自然锚定在 T2 末/T3 月球阶段；
  - `tacz:gun_smith_table`：移除原版木铁配方，改为 `5× 结构钢 + 2× 黄铜机壳 + 1× T1 精密机械机芯`，防止 T0 开局造现代步枪，同时保障玩家 T2 充分整备迎战 T3 裂隙小队。
- **高价值新模组编入 T1–T3 上层永续支线（主干 `y=0` 零膨胀，总任务 `84 → 90`、奖励表 `4 → 5`）**：
  - 新增 `config/ftbquests/quests/reward_tables/t3_space_supply.snbt`（`table_id: 36869L`，含发射台、2× 燃料桶、2× 氧气桶、8× 戴斯锭、16× 通量粉尘及 4 款农夫乐事大餐），接入 T3 主干与支线防外星软锁；
  - `t1_steam_signal.snbt`（`12 → 14`）：新增 `高效基建：建造小帮手与电梯`（`#elevatorid:elevators`，赠巨型火把防刷怪）与 `产线推荐：深层矿脉钻探`（赠矿脉图册）；
  - `t2_electric_info.snbt`（`12 → 14`）：新增 `工业军备：TaCZ 战术军械台` 与 `ME 进阶：扩展样板与自动补货`（串联 `ExtendedAE` + `ME Requester` + `AE2WTLib`，赠扩展分子装配室与磁铁卡），并在 `4031` 补赠 `Pipez` 万用管道与进阶升级；
  - `t3_space_megastructure.snbt`（`9 → 11`）：新增 `跨星输电：通量网络` 与 `高危警戒：「我找到你了」裂隙档案`（挂在 `5010` 深空监听阵列后提前预警双惩罚与 `/horizon_rift challenge` 补考通道）。
- **双 `/reload` 无头验证与 Packwiz 同步**：
  - 无头 `dev-server` 全绿：`Done (4.945s)!`、`EXIT_CODE=0`，`4/4` startup、`15/15` server 脚本 `0 errors / 0 warnings`，`Added 37 / Removed 8 / Modified 4 / 0 failed recipes`，`FTB Quests` 加载 `4 chapter groups, 11 chapters, 90 quests, 5 reward tables`，双 `/reload` 前后 `HORIZON-RIFT` / `HORIZON-EVENT` / `HORIZON-PLATFORM` 三合一自检全绿；已执行 `packwiz refresh` 同步 `index.toml`。

### 2026-12-29 · 新增 23 个功能/玩法/裂隙 Mod 锁版 + 安全加固 + T0 背包/黄铜三件套 +「我找到你了」空间裂隙双惩罚事件
- **新增 23 个模组同步至无头测试服并纳入 Packwiz 锁定（`58 → 81` 个唯一 `.pw.toml`）**：
  - **AE2 自动化生态（4 + 1 依赖）**：`ExtendedAE (ex-pattern-provider)`、`Glodium`、`ME Requester`、`AE2WTLib`，并将 `Cloth Config` 升为 `side = "both"` 满足服务端启动依赖；
  - **物流 / 建造 / 体验（9）**：`Building Gadgets 2`、`Pipez`、`Flux Networks`、`OpenBlocks Elevator`、`Polymorph`、`FTB Backups 2`、`PolyLib`、`Torchmaster`、`Clumps`；
  - **食物与营养循环（3）**：`Farmer's Delight`、`Spice of Life: Carrot Edition`、`AppleSkin`（`side = "client"`）；
  - **Create 后期矿脉（1）**：`Create Ore Excavation 1.6.6`（Create 6.0.8 兼容）；
  - **裂隙威胁体系（5）**：`Fungal Infection: Spore 2.2.1c`、`Spore Mini Additions 1.4.0`、`TaCZ 1.2.0-hotfix2`、`Mobs Use Gun TACZ 1.1.1`、`NeuroLib 0.3.4`。
- **Spore 与持枪敌兵安全防拆家加固**：
  - 加固 `config/sporeconfig.toml`（10 项参数）：清空主世界自然生成与实验室生成表，关闭方块破坏、爆炸毁地形、菌丘蔓延/方块感染、白昼刷新、死亡传染与刷怪笼触须；
  - 新增 `kubejs/data/mobstacz/tags/entity_types/gun_equip_blacklist.json` 禁止原版僵尸/骷髅/猪灵自然持枪，并在 `config/mobstacz-common.toml` 设置 `consume_ammo = false`。
- **KubeJS 自定义黄铜工具三件套 + T0 开局背包与食物奖励**：
  - 在 `kubejs/startup_scripts/02_horizon_items.js` 注册 `horizon:brass_pickaxe`、`horizon:brass_axe`、`horizon:brass_sword`（钻石挖掘等级），补齐 16×16 贴图与中英本地化；
  - 更新 `config/ftbquests/quests/chapters/t0.snbt`：`2001` 赠送基础背包 `sophisticatedbackpacks:backpack` + 农夫乐事三明治、`2008` 赠送无法破坏（`{Unbreakable:1b}`）黄铜三件套 + 炖牛肉、`2013` 补赠汉堡。
- **「我找到你了」空间裂隙事件 + 双重惩罚生效 + T4 终极数字采矿机**：
  - 新增 `kubejs/server_scripts/11_horizon_rift_event.js`：屏蔽所有无 `horizon_rift_mob` 标签的野生 `spore:*` 生成；月球/轨道累计持有 `>=2× horizon:anomaly_signal_data` 自动触发血红标题 `我找到你了` 与 15 秒二选一终端（`/horizon_rift choose fight|quiet`）：
    - **迎战（`fight`）**：3 秒裂隙撕裂后召唤 6 只混合小队（3 只 `Spore` 变异体 + 2 持枪掠夺者 + 1 持枪凋灵骷髅，零拆家），清场奖励 `6× 异常数据包 + 16× 戴斯锭 + 2× 精英电路 + 农夫乐事肉丸意面 + 300 XP` 并清除惩罚；
    - **安稳度日（`quiet`）**：免战关闭裂隙，但**同时触发双重惩罚**（`global.HORIZON_RIFT_PACIFIED = true` + `sh_rift_pacified` 阶段）：① `horizon:t3_aerospace_core` 合成所需异常数据包由 `4` 涨为 `5`（`+1`）；② 后续获取数据包叠加 `+10s` 静默节流冷却与开采疲劳（后续可随时用 `/horizon_rift challenge` 发起补考清除惩罚）。
  - 更新 `kubejs/server_scripts/07_t3_listening_array_recipes.js`：通过 `.modifyResult` 实现 `t3_aerospace_core` 4/5 份动态双态配方，并重做 T4 终极 `mekanism:digital_miner` 高难配方（4× 紫金锭 + 2× 终极电路 + 机器比特 + 传送核心 + T3 航天核心）。
- **无头服与客户端实机验收 + 基线收口**：
  - 无头 `dev-server` 双 `/reload` 全绿：`Done (3.774s)!`、`EXIT_CODE=0`，`4/4` startup、`14/14` server 脚本 `0 errors / 0 warnings`，`35` 新增 / `6` 移除 / `4` 修改配方 `0 failed`，`FTB Quests` 加载 `4 chapter groups, 11 chapters, 84 quests, 4 reward tables`，三合一自检全部 `PASS=true`（`HORIZON-RIFT` / `HORIZON-EVENT` / `HORIZON-PLATFORM`），客户端实机功能验收通过；
  - 还原 6 个运行期噪音配置差异，统一新增配置为 UTF-8 无 BOM + LF，并执行 `packwiz refresh` 同步 `index.toml`。

## [未打标签 / dev 最新] - 2026-12-28

### 2026-12-28 · 连锁挖矿全量汉化 + 4 区块全息工业地基终端 + T1–T3「A→B 目标倒推」任务书重构
- **FTB Ultimine 连锁挖矿全量中文汉化**：
  - 新增 `kubejs/assets/ftbultimine/lang/zh_cn.json`（完整对照 `ftb-ultimine-forge-2001.1.8.jar` 原版 `en_us.json` 补齐 52 项键位、形状菜单与配置汉化，UTF-8 无 BOM + LF）。
- **4 区块（`32×32`）全息工业地基部署终端（T0 免费赠送）**：
  - 新增方块 `horizon:industrial_platform_constructor`（`kubejs/startup_scripts/03_horizon_blocks.js` + 配套 blockstate/model/中英双语本地化）与 `kubejs/server_scripts/10_industrial_platform.js`：普通右键投射 6 秒青色 `32×32`（`2×2` 区块）全息轮廓，潜行+右键自动检测并保护范围内已有容器/机器，一次性消耗自身 1.6 秒逐行打印冷灰工业地基（磨制深板岩主面 + 平滑石头区块网格 + 磨制安山岩外框 + 8 盏边角灯笼 + 深板岩托底）；
  - 在 `config/ftbquests/quests/chapters/t0.snbt`（`0000000000002023 基地仓储扩容`）奖励中直接赠送 1 台，方便玩家开局即拉永久产线。
- **T1–T3 任务书统一重构为「方案 B：A→B 目标倒推 · 三层产线驱动」**：
  - 围绕首座巨构「深空监听阵列」确立全包三层排布规范（中轴 `y=0` 只放核心阶段产物、下方 `y=+2` 挂必需配套机器、上方 `y=-2` 挂永久产线与效率解放支线）：
    - **T1（`t1_steam_signal.snbt`）**：`16 → 12` 节点，中轴 5 主干直指 `T1 终点：初号译码信号核心`，上方前置引入 Create 刷石水洗基础矿线与蒸汽引擎动力站；
    - **T2（`t2_electric_info.snbt`）**：`16 → 12` 节点，中轴 5 主干直指 `T2 终点：突破大气噪声墙`，凸显 Create 机械手 4× 压印 AE2 芯片、电气化倍矿与 2× 零锇钢质机壳产线；
    - **T3（`t3_space_megastructure.snbt`）**：`9` 节点三层倒推，正式纳入「全息施工终端与预制模块」及上方「Create 巨构预制件大宗量产线」，并保留登火火星红利节点；
    - **T4（`t4_highenergy_quantum.snbt`）**：将 `mekanism:digital_miner`（数字型采矿机）从 T3 移至 T4 可控核聚变之后（`0000000000006020`），确立为中后期终极采矿设备。
- **无头校验与 Packwiz 索引同步**：
  - 无头 `dev-server` 双检全绿：`EXIT_CODE=0`，`4/4` startup、`13/13` server 脚本 `0 errors / 0 warnings`，`FTB Quests` 加载 `4 chapter groups, 11 chapters, 84 quests, 4 reward tables`，两次 `[HORIZON-PLATFORM:SELFTEST] PASS=true`；已执行 `packwiz refresh` 同步 `index.toml`。

### 2026-12-28 · 特殊事件白盒引擎（4 事件）+ T1–T5 任务书逻辑审计与修复
- **新增特殊事件白盒引擎（`kubejs/server_scripts/09_horizon_special_events.js`，零新增 Mod、绝不破坏方块）**：
  - 实装 4 个定稿特殊事件闭环（含聊天栏可点击终端按钮与实体右键交互）：
    - `E1 · 残骸共振`（T1 首次产出 `horizon:t1_mechanical_core` 触发，消耗电磁转子解调轨道黑匣子日志，保留译码核心）；
    - `E2 · 基础物理封锁`（T2 首次产出 `horizon:t2_logic_core` 或主世界残渣触发，瞬时微暗 + 静电脉冲并解析无大气层登月结论，附主世界连刷 3 份残渣防呆提醒）；
    - `E3 · 观测协议抉择`（T3 月球/轨道累计持有 `4× horizon:anomaly_signal_data` 触发，《群星》式互斥二选一：`sh_protocol_stealth` 隐匿滤波 vs `sh_protocol_overclock` 主动增益）；
    - `O2 · 机械谐振顶锅漂移`（T3 巨构运行期偶发，手持 `create:wrench` 右键控制器或点按钮归零校准，获 5 分钟精准锁相 + 1 份数据包）。
  - 内置普通玩家指令（`/horizon_event status|resolve|choose|calibrate`）与 OP 2 调试自检指令（`/horizon_event trigger|toggle|reset|selftest`），帧队列自维护免疫无头服首 tick 跳变。
- **全套 FTB Quests 任务书逻辑审计与 P0/P1 修复（总任务 `90 → 91`，0 悬空/循环/重复 ID）**：
  - **T1（`t1_steam_signal.snbt`）**：`序列组装：深空信号接收器`（`3016`）补连前置 `序列组装主力：机械手`（`3035`）；
  - **T2（`t2_electric_info.snbt`）**：将火星锁锇的 `风能电力扩容`（`4015`）替换为地球零锇可造的 `电网稳压：基础能量立方`（`mekanism:basic_energy_cube`）；理顺 `4038`（只验 4× 阻尼残渣）与 `4018`（验高级电路 + 轨道光谱密钥）前后顺序；
  - **T3（`t3_space_megastructure.snbt`）**：`数字型采矿机`（`5014`，需精炼黑曜石/火星锇气体压缩）前置移至登火（`5017`）之后；登火后新增可选节点 `5030`（`火星红利：锇矿、提速与风能`，验 `8× 锇锭` + `2× 速度升级` + `风力发电机`）；
  - **T4 & T5（`t4_highenergy_quantum.snbt`、`t5_endgame_horizon.snbt`）**：修复逻辑倒挂——将 `高能前驱：原子合金与终极电路`（`6016`）前移至三阶火箭之后、裂变/量子环之前；将 `超临界相移器：反物质`（`6011`）设为 T4 出口节点承载 `t5_horizon` 阶段并衔接 T5 起点 `7001`。
- **双 `/reload` 无头校验与 Packwiz 同步**：
  - 无头 `dev-server` 实测：`Done (4.697s)!`、`EXIT_CODE=0`，`FTB Quests` 加载 `4 chapter groups, 11 chapters, 91 quests, 4 reward tables`，`KubeJS Server` `12/12` 脚本 `0 errors / 0 warnings`，双 `/reload` 前后 `[HORIZON-EVENT:SELFTEST] PASS=true e1=true e2=true e3=true o2=true`；已执行 `packwiz refresh` 同步 `index.toml`。

### 2026-12-28 · 通用全息巨构施工终端（方案 A，8 秒逐层 3D 打印）+ 蓝图大炮提速
- **通用全息巨构施工终端与 3 种可复用预制套件**：
  - 新增施工方块 `horizon:megastructure_constructor`（`kubejs/startup_scripts/03_horizon_blocks.js` + 配套贴图/模型/中英双语本地化）；
  - 新增 3 种跨 T3–T5 可复用巨构施工预制套件：`horizon:megastructure_foundation_kit`（重型地基模块）、`horizon:megastructure_armor_kit`（高强装甲模块）、`horizon:megastructure_mechanism_kit`（精密传动模块）（`kubejs/startup_scripts/02_horizon_items.js`），并在 `07_t3_listening_array_recipes.js` 配齐 4 条工业串联配方（每轮产出 `×2`）。
- **8 秒逐层全息 3D 打印引擎（`kubejs/server_scripts/08_megastructure_constructor.js`）**：
  - 数据驱动 `BLUEPRINTS` 注册表架构（后续 T4/T5 巨构仅需追加表项即可复用）；
  - 普通右键投射 6 秒青色粒子全息占地框（`45×53×45`）并同时核对**相邻 6 面箱子/抽屉 + 玩家背包**的预制套件存量，主世界自动给出大气阻尼预警；
  - 潜行右键原位原子扣除 `32 地基 + 32 装甲 + 8 传动`（创造免扣）后锁定终端，通过原版 `StructureTemplate.placeInWorld` + 单层 `BoundingBox` 切片以每层 `3 ticks`（`53` 层总计约 `8 秒`）自底向上逐层打印完整白科幻巨构，完整保留全部 `FramedBlocks` 45° 斜面 `camo` NBT 与 Create 旋转轴承，并自动同步坐标给 `/horizon_array place_core` / `test_power`；
  - 新增 `/horizon_construct selftest` 与 `/horizon_construct give_kits`，无头 `dev-server` 实测全绿：`consumeOk=true framedCamoOk=true(Block{create:polished_cut_calcite}) bearingOk=true dishWhiteHits=47 PASS=true`（`11/11` 服务端脚本 `0 errors / 0 warnings`，`33` 条配方 `0 failed`）。
- **任务书引导与 Create 蓝图大炮同步提速**：
  - `config/ftbquests/quests/chapters/t3_space_megastructure.snbt`（`0000000000005010`）优先推荐全息巨构施工终端（8 秒完工），同时保留 Create 蓝图大炮可选路径；
  - `defaultconfigs/create-server.toml` 将 `schematicannonDelay` 由默认 `10` 下调至 `1`（极限 10 倍速）、`schematicannonShotsPerGunpowder` 调至 `2000`；沉淀 `docs/runbooks/architecture_schematics.md`（`MC-ARCH-008`）并刷新 `index.toml`。

### 2026-12-28 · 首座巨构 v2 视觉与成本升级（30% 白色科幻 + FramedBlocks 45° 斜面 + 单张完整蓝图）
- **单张完整 Create 蓝图合并（彻底省去两段手对坐标）**：
  - 基于 `Create 6.0.8` `CSchematics` 字节码确认蓝图大炮不受原版 `48` 格单轴限制（上限 `256 KB`），将面向玩家的 `schematics/` 合并为单张完整蓝图 `schematics/sh_listening_array_full.nbt`（`45×53×45`，`46.4 KB`，移除旧 `schematics/sh_listening_array_seg{1,2}_*.nbt`），同步更新 `.gitignore` 精确放行与 `t3_space_megastructure.snbt` 任务引导文案；开发期 `/horizon_array build_full` 后台仍同步保留新版两段模板。
- **30% NASA 洁白科幻换色 + 生存成本暴降（零海晶灯、钢耗直降 95.8%）**：
  - 顶部 31 格旋转雷达锅本地直接保留 Bloxelizer 曲面几何并换色为无缝洁白抛物面（`create:polished_cut_calcite` + `polished_cut_calcite_stairs/slab` + `white_concrete`），背面保留工业铁与铁护板骨架；
  - 彻底移除 `61` 个海底神殿 `minecraft:sea_lantern`（全换为可工业直出的 `ad_astra:glowing_iron_pillar`）与 `422` 个 `9:1` 高耗钢块 `ad_astra:steel_block`（换为 `mekanism:boiler_casing` + `create:industrial_iron_block`），整座巨构钢锭消耗由 `~4,098` 骤降至 `~172`（不到 3 组），铁锭 `~793`，创造方块 `0`。
- **底座 `FramedBlocks` 45° 真斜面装甲与离线预览升级**：
  - 在静态底座的 4 座斜撑收阶、入口拱门、屋顶檐口与方位角转塔裙边嵌入 `297` 块 `framedblocks:framed_slope` 并预写精确 `FramedBlockEntity` `BlockCamoContainer` NBT（Create 蓝图大炮原生自动扣料带贴皮打印）；
  - 扩展 `scripts/mc_preview_3d.py` 支持读取 `framedblocks:framed_slope` `camo` 贴图并渲染真实 45° 斜面网格；`06_megastructure_route3_probe.js` `selftest` 新增 `framedCamoOk=true` 实时校验（无头 `dev-server` 全绿 `EXIT_CODE=0`）；沉淀 `docs/runbooks/architecture_schematics.md`（`MC-ARCH-007`）并刷新 `index.toml`。

### 2026-12-28 · 修复队友 bf4d34a 指出的 4 项缺失 + Packwiz `index.toml` 全面刷新
- **4 个客户端 UI Mod 纳入 Packwiz（经授权放行，统一 `side = "client"`）**：新增 `mods/fancymenu.pw.toml`（`3.11.2`）、`mods/drippy-loading-screen.pw.toml`（`3.2.1`）、`mods/konkrete.pw.toml`（`1.8.0`）、`mods/melody.pw.toml`（`1.0.3`），与本地 PCL2 客户端精确对齐（追踪 Mod 总数 `54 → 58`，其中 `10` 个 `client`）。
- **补齐加载界面素材**：基于主标题背景 `title_bg_2560x1440.png` 生成风格统一的暗化虚化加载背景 `config/fancymenu/assets/loading_bg_horizon.png`（`1920×1080`），消除 `silent_horizon_loading.txt` 缺图报错。
- **收口开场轨道飞船与新增结构 NBT 运行时接入**：正式提交 `kubejs/data/horizon/structures/{feichuan,keyandasha_queneishi,crashed_lander,power_station,relay_spire,sky_ruin}.nbt` 与对应 `04_opening_cinematic.js` 改动（轨道演播室改用 `horizon:feichuan` 居中锚定，新增 `/horizon_intro spawn_structure <template>` 调试部署，`/horizon_intro selftest` 校验 `feichuan` 与 `keyandasha_queneishi` 运行时可加载），移除已淘汰旧结构 `sh_starship_48.nbt` 与 `t0_escape_pod_create.nbt`。
- **刷新 Packwiz `index.toml` 与工程保洁**：将 10 份纯 CRLF 差异的 `config/*.toml` 还原为干净 LF（`Mekanism/world.toml` 保持 `osmium shouldGenerate = false`），`worldedit.properties` 保留 `allow-symbolic-links=true` 并统一 LF，将测试残留 `config/fabric/` 写入 `.gitignore` 与 `.packwizignore`；执行 `packwiz refresh` 收录全部最新可分发文件并清除历史残留的 `config/worldedit/schematics/*.schem` 条目。

### 2026-12-28 · 首座巨构正式 MBD2 独立仓 + 上下游生存闭环 + 研究资产沉淀
- **正式 MBD2 多方块控制器、3 独立仓位与 3 维度产线（无头 `dev-server` 3/3 `PASS=true`）**：
  - 新增 `ldlib/assets/mbd2/multiblock/deep_space_listening_array.mb`（`horizon:deep_space_listening_array`，控制器 0 槽位，`11×2×11` 贴合核心大厅，`base` 1×1 静态模型 / `formed` 展开 `horizon_listening_core` + `_glowmask`）并将 `test_radar_controller.mb` 还原为 T1 静态样机；
  - 新增 3 个独立 `MBDPartMachine` 仓位（`ldlib/assets/mbd2/machine/{array_energy_hatch,array_item_input,array_item_output}.sm`）及对应 4 套冷灰方块贴图/模型与双语汉化；
  - 新增 `ldlib/assets/mbd2/recipe_type/deep_space_listening.rt`（`DimensionCondition`：主世界产 `horizon:atmospheric_noise_residue`，月球 8s / 地球轨道 6s 产 `horizon:anomaly_signal_data`）。
- **上游生存施工闭环（去创造化 + 5 核心方块配方 + 蓝图随包分发）**：
  - `sh_listening_array_seg1_base.nbt` 彻底移除测试用 `create:creative_motor`（`11,270` 块、`creative_motor = 0`），改建东侧外露 3×3 钢框生存应力接口（`(39, 2, 22)`）并通过 6 视图真 JAR 体检；
  - 在仓库根目录 `schematics/` 放入两段官方生存蓝图并在 `.gitignore` 精确放行，支持 Create 蓝图桌与蓝图大炮随包分发；
  - 新增 `kubejs/server_scripts/07_t3_listening_array_recipes.js`（串联 Create + Mekanism + AE2 + Ad Astra 月球戴斯）补齐 5 核心方块配方；`06_megastructure_route3_probe.js` 新增 `/horizon_array place_core`、`/horizon_array test_power`、`/horizon_array selftest_mbd2` 与无动力坐标提示。
- **下游价值闭环、T3 任务书实装与电文反馈**：
  - 注册 `horizon:anomaly_signal_data` 与 `horizon:t3_aerospace_core`（复用既有团队贴图）；重建 `ad_astra:nasa_workbench` 二阶火箭配方，以 `horizon:t3_aerospace_core` 替换顶部头锥形成火星航线硬门锁；
  - 实装 `config/ftbquests/quests/chapters/t3_space_megastructure.snbt`（替换占位节点为 5 核心方块任务 + 主世界防坑警告 + 新增 `0000000000005020` 信号解算节点，全包 `90` 任务 0 报错）；新增首次获得数据包与校准核心的一次性冷峻深空电文提示。
- **研究资产沉淀与校验**：更新 `docs/runbooks/mbd2_ldlib.md`（`MC-MBD2-010`）、`cutscenes_kubejs.md`（`MC-CUTSCENE-009`）与 `hypotheses_and_unknowns.md`（`MC-HYP-001` 进展）；无头 `dev-server` 双 `/reload` 全绿（`10/10` 服务端脚本 `0 errors / 0 warnings`，`29` 新增 / `5` 移除配方 `0 failed`，`EXIT_CODE=0`）。注：`index.toml` 仍暂缓执行 `packwiz refresh`，待工作区其余未提交的开场/建筑文件决定去留后再统一刷新，防止把未入库文件扫进 `index.toml` 产生悬空索引。

### 2026-12-28 · 当前缺失项（由队友 bf4d34a 记录，已于上方全部修复收口）
- [x] 标题与加载界面模组：`FancyMenu`、`Drippy Loading Screen`、`Konkrete`、`Melody` 已纳入 `mods/*.pw.toml`（`side = "client"`）。
- [x] 加载界面素材：`config/fancymenu/assets/loading_bg_horizon.png` 已补齐（`1920×1080`）。
- [x] 新建 NBT：`feichuan.nbt`、`keyandasha_queneishi.nbt` 及同批遗迹已同步至 `kubejs/data/horizon/structures/` 并接入 `04_opening_cinematic.js`。
- [x] Packwiz 索引：`index.toml` 已执行 `packwiz refresh` 全面同步并清除过期条目。

## [未打标签 / dev 最新] - 2026-12-27

### 2026-12-27 · 首座巨构「深空监听阵列」路线 3 实机跑通 + 真实 JAR 3D 离线预览与冷灰重映射工具链
- **开发期视觉自检与冷灰置换工具链（`scripts/mc_preview_3d.py`、`scripts/mc_remap_megastructure.py`，已排除出 `.mrpack`）**：
  - 新增零外网依赖离线 WebGL2 3D 预览器 `scripts/mc_preview_3d.py`：只读解包本机原版 1.20.1 + 61 个 Mod JAR 的真实 `blockstates`/`models`/`textures`，自动生成 360° 交互切片 HTML 与 Chrome 无头 6 视图拼图（`missing: 0 / Fallbacks: 0`），并产出 16 块冷灰硬科幻 vs `MC-ARCH-005` 踩坑块真贴图色卡；
  - 新增统一后处理器 `scripts/mc_remap_megastructure.py`：自动修复 `Bloxelizer` 虚构楼梯/半砖方块（`black_concrete_stairs/slab` → `create:cut_deepslate_stairs/slab` 等）、封杀禁块、支持 `--hollow` 内部盲块抽壳与 `--dish-zoning` 三段冷灰明暗分色。
- **首座巨构完整分段结构（`45×53×45`，动静分离路线 3）与 Create 旋转上限配置**：
  - 新增分段静态主楼 `kubejs/data/horizon/structures/sh_listening_array_seg1_base.nbt`（`45×27×45`，`11,273` 块，含 `create:train_door` 气密门、`11×11×9` 核心大厅、`railway_casing` 标线、`horizon:array_activator`、东侧装甲隐蔽传动井与顶部方位角护环）；
  - 新增独立 40° 倾斜旋转射电望远镜顶锅 `kubejs/data/horizon/structures/sh_listening_array_seg2_dish.nbt`（`31×26×22`，`2,687` 块，路线 III 硬表面 `.obj` → Bloxelizer 开楼梯半砖 `28.2%` → 自动抽壳分色），以及 `11×11` 极简机制探针 `sh_route3_probe_11x11.nbt`；
  - 新增 `defaultconfigs/create-server.toml`（UTF-8 无 BOM + LF），将 `maxBlocksMoved` 提升至 `4096` 以承载 31 格旋转大锅。
- **独立激活终端、方案 B 自动补胶、全景过场与 GeckoLib 核心光影验收（`MC-HYP-002` 转 `Verified`）**：
  - 新增自定义仪式感方块 `horizon:array_activator`（`kubejs/startup_scripts/03_horizon_blocks.js` + 完整模型/贴图/双语本地化）；
  - 新增路线 3 控制脚本 `kubejs/server_scripts/06_megastructure_route3_probe.js`（兼容 `build_full` 与 `build_probe`）：右键激活终端自动校验核心区 MBD2 `isFormed()`、调用 `SuperGlueEntity.span` 一键自动焊合顶锅、解除离合器红石锁驱动 `1 RPM` 旋转并带轴承实时自诊；
  - 新增 `kubejs/data/horizon/cutscenes/array_boot_full.json`（9.0s 全景运镜）与 `array_boot_test.json`（6.5s 探针运镜）；
  - 补齐 `ldlib/assets/mbd2/textures/block/horizon_listening_core_glowmask.png`，并无损修正 `ldlib/assets/mbd2/multiblock/test_radar_controller.mb`（`base` 静态方块 / `formed` 挂载 `Geckolib` 自发光核心 / `working` 与 `waiting` 干净继承），在 PCL2 + Oculus 光影下实机 `117 FPS` 验通。
- **Runbook 沉淀与校验**：更新 `docs/runbooks/architecture_schematics.md`（含 `MC-ARCH-005`/`006`）、`mbd2_ldlib.md`（`MC-MBD2-008` 校准 + `MC-MBD2-009`）与 `hypotheses_and_unknowns.md`（`MC-HYP-002` 标 `Verified`）；无头 `dev-server` 双 `/reload` 全绿（`4/4` startup、`9/9` server `0 errors / 0 warnings`，`5` 段过场加载，`EXIT_CODE=0`）；本提交仅精准暂存本轮文件，未触碰既有工作区未提交项（`packwiz refresh` 留待其余脏文件收口后发包前统一执行）。

## [未打标签 / dev 最新] - 2026-12-25

### 2026-12-25 · 建立仓库单一技术真源（AGENTS.md + docs/runbooks + create_sim_lint）并对齐 Obsidian 路由镜像
- **单一技术真源与按需路由（`AGENTS.md`、`docs/runbooks/`、`docs/adr/`）**：
  - 新增常驻入口 `AGENTS.md`，收敛版本基线、4 条 Junction 映射、编码红线、三步排错 SOP 与按需路由表（含 `FancyMenu / Drippy` UI 路由），并明确 Obsidian 总路由与 5 张研究子卡为个人知识库跨对话轻量路由壳 / 只读摘要镜像；
  - 将原 `docs/mbd2_dev_playbook.md`（保留迁移指针）无损拆分为 6 份专题 Runbook（`mbd2_ldlib.md`、`cutscenes_kubejs.md`、`create_blueprints.md`、`packwiz_quests_worldgen.md`、`architecture_schematics.md`、`hypotheses_and_unknowns.md`）与 2 份历史复盘 ADR（`docs/adr/`）。
- **Create 6.0.8 离线静态校验门禁（`scripts/create_sim_lint.py`）**：固化 5 条字节码传动/机械手/分拣硬规则与未建模方块告警，`--self-test` 6/6 全通过。
- **防污染忽略门禁（`.packwizignore`）**：显式排除 `AGENTS.md`、`scripts/` 与 `config/worldedit/schematics/`，确保开发期规范、脚本与本地蓝图不污染玩家 `.mrpack` 与 `index.toml`。

## [未打标签 / dev 最新] - 2026-12-19

### 2026-12-19 · 替换开局黑碑为 48 格粗野主义方尖碑巨塔（`sh_monolith_48.nbt`）
- **结构替换与旧文件清理**：将 `sh_monolith_48`（`35×48×35`，实占 `27×48×30`，`7,954` 非空气方块，正门已旋转朝西 `-X` 面向苏醒点）导出为 MC 1.20.1 原版 Structure `.nbt`（`DataVersion=3465`），写入 `structures/sh_monolith_48.nbt` 与 `kubejs/data/horizon/structures/sh_monolith_48.nbt`；同步删除旧版 `t0_monolith_149.nbt`（两处）与本地 `config/worldedit/schematics/t0_monolith_149.schem`。
- **更新开场坠毁脚本（`kubejs/server_scripts/04_opening_cinematic.js`）**：将 `place template` 切至 `horizon:sh_monolith_48`，将基址调整为 `monoX = crashX + 28, monoZ = crashZ - 10`（与着陆台留出 12 格间距，塔芯正对苏醒点东方地平线），分层清理 48 格净空（每层 `29,400 <= 32,768`），扩展 `forceload` 范围，并将 `1:4:9 勘测样本箱` 移至西入口前 `(monoX+8, monoY, monoZ+16)`、`monoOk` 校验点更新为 `(monoX+18, monoY+2, monoZ+17) === minecraft:black_concrete`。
- **文档与索引**：同步更新 `docs/opening_cutscene_guide.md` 与 `packwiz` `index.toml`；保留旧 `CHANGELOG.md` 历史条目不动。

### 2026-12-19 · 完成对界面 UI 的确定
- **标题主界面背景定稿（`config/fancymenu/assets/title_bg_2560x1440.png`）**：替换为「左深空留白 + 弧形行星地平线 + 右上多层环形轨道空间站」2.5K 原生分辨率（`2560×1440`，`2.75 MB`）PNG，无痕抹除参考图烤死文字与按钮，叠加 `2px` 矢量锐利极细冷灰终端框与内角 `+` 准星。
- **LOGO 与 2.5K 左侧排版校准（`config/fancymenu/assets/silent_horizon_logo.png`、`config/fancymenu/customization/silent_horizon_title.txt`）**：裁除 LOGO 右侧与上下多余透明边（`1020×270` → `782×188`）；统一 `mid-left` 左距 `x = 34`、LOGO `166×40`、5 枚主按钮 `158×18`、底部 3 枚工具图标 `18×18`，清空 3 处残留的旧 `2560×1415 / scale 5.0` 元数据，避开左下角 Forge 版本信息区。
- **顺带纳入默认配置**：纳入 `curios.pw.toml` 运行生成的默认配置 `config/curios-client.toml` 与 `config/curios-common.toml`（统一 UTF-8 无 BOM + LF），保持 `index.toml` 与 Git 追踪一致。

### 2026-12-19 · T0 任务文本回退到扩写前版本
- 将 T0 原有 12 个任务的 `description` 精确恢复为扩写前（`26c9cb5`，2026-12-18）的文本。
- 保留玩家在版本 13 调整的节点位置、当前任务与奖励、奖励 ID 及依赖；新增节点「基础采集：木头与圆石」与「石器整备与熔炉点火」的文本、任务、奖励保持不变。
- 校验：除 description 外内容与上一提交完全一致；89 个任务、T0 14 个节点、SNBT 括号/引号与依赖引用均通过。

### 2026-12-19 · 同步玩家调整的 FTB 任务书位置（版本 13）
- 以版本 13 的 `config/ftbquests/quests` 为准同步 8 个文件：T0 节点位置调整（如紧急唤醒 x=-7.5、先驱者残骸回收 x=-6、黑碑残片 x=-3.5、照明 x=-4.5、基础采集 x=-5.5、石器整备 x=-3.5），以及 T1–T5 经 FTB Quests 编辑器保存后的格式与默认字段整理。
- `t0_survival_supply.snbt` 中的铁镐奖励同步为编辑器生成的带 `Damage:0` NBT 物品；编辑器重新生成了部分奖励 ID，任务内容与数量保持不变。
- 校验：全包 SNBT 括号/引号平衡、89 个任务、依赖引用完整、无隐藏任务，T0 仍为 14 个节点。

### 2026-12-19 · T0 任务再次扩写、前期奖励加量、任意木头检测；着陆场改为延迟构建
- **同步玩家手工改动**：保留版本 12 的 T0 布局调整、新增的「4 原木 + 8 圆石」任务与工作台奖励。
- **任意木头检测**：将原木任务改为 Item Filters 的 `itemfilters:tag` + `minecraft:logs`，橡木、云杉、白桦等所有原木均可交付；同时去掉会让过滤器失效的 `weak_nbt_match`。
- **过程扩充**：新增必需节点「石器整备与熔炉点火」（石镐 + 熔炉），奖励 8 粗铁 + 8 煤 + 20 XP，让玩家直接烧出下一节点所需铁锭；`基础冶炼与铁锭储备` 改依赖该节点。T0 各节点补充速通顺序、执行步骤与奖励说明。
- **奖励加量**：基础冶炼回赠 12 铁锭 + 满耐久铁镐；安山岩/海带返 16 干海带 + 16 安山岩 + 4 安山合金；照明返 32 火把 + 8 熟牛肉 + 8 煤；铜/红石返 8 铜锭 + 4 红石；背包另赠入门级堆叠升级；仓储返 8 铁锭；锌矿返 8 锌锭 + 8 铜锭；外勤整备返 8 铁锭；残骸回收返 4 铁锭；黑碑残片返 8 黑曜石；初始补给与 T1 阶段补给池同步加量与加项。T0 任务总数 88 → 89。
- **开场修复（笔记 #4 第三次修复）**：着陆场构建改为玩家登录后延迟 40 tick，等登录流程结束、地形区块生成后再做探测和施工；`executeWakeupForTargets` 若发现 `built` 仍为 false 会延迟 20 tick 重试，避免用未初始化的 0 坐标传送。旧存档已生成的着陆舱不会自动移动。
- **校验**：`node --check` 通过；全包 SNBT 括号/引号平衡，377 个 16 位任务树 ID 无重复，T0 依赖引用完整，14 个 T0 节点、无 `invisible` 隐藏任务。

### 2026-12-19 · 修复任务链整体隐藏（真正根因：隐藏前置节点）
- **更正上一轮判断**：T0 任务不可见并非节点坐标过宽导致。真正原因是版本 10 新增的「1× 橡木原木」前置任务带有 `invisible: true`；FTB Quests 的规则会让依赖不可见前置的任务一并不可见，于是 T0 从「基础冶炼与铁锭储备」起的后续节点，以及依赖 T0 的 T1–T5 任务和章节被整体隐藏，侧栏只剩 T0。
- **修复**：移除该前置的 `invisible`，将其正式化为可见任务「基础采集：第一根原木」，补齐橡木图标、副标题、描述与隐藏吐槽；保留其任务 ID、任务 ID 与依赖关系。T0 紧凑布局继续保留，全部任务不再隐藏。
- **校验**：T0 SNBT 结构/引号平衡、全包 353 个 16 位任务树 ID 唯一；待导入新包验证。

### 2026-12-19 · 修复 T0 任务不可见与着陆舱仍陷入地表（二次修复）
- **T0 任务不可见**：将 T0 全部节点坐标恢复为扩写前的紧凑布局（约 x=-3.5..2.5）；保留版本 10 新增的隐藏「1× 橡木原木」前置（坐标移至 -2.5,0）、`one_completed` 依赖需求与任务 ID。之前节点被拉宽到 x=-9..2.5，章节打开时多数节点落在视野之外。
- **着陆舱仍陷入地表（二次修复）**：新增 `ensureChunkLoaded`，在地形探测前调用 `level.getChunk(cx, cz)` 强制加载区块；并在扫描前用无副作用的 `fill ... minecraft:air keep` 预热施工区块。原因：`level.getBlock` 在区块尚未就绪时可能读到空气，导致选址采样与 `padMaxY` 恒为 64，`baseY` 仍被压到最低高度。日志追加 `padMinY` / `padWater` 便于确认高度范围与水域采样。
- 待新世界实机验证（旧存档中的着陆舱不会自动移动）。

### 2026-12-19 · T0 任务书详细化扩写（对照 CTI 详细度）
- **保留玩家手工调整**：同步版本 10 存档中的 T0 布局改动（起始节点左移、新增隐藏前置「1× 橡木原木」、依赖关系与节点位置调整等）；隐藏节点保持隐藏，未改动任务 ID、奖励与阶段解锁逻辑。
- **重写全部 12 个可见 T0 任务描述**（`config/ftbquests/quests/chapters/t0.snbt`）：补充逐步流程、双通道获取方式、精确配方与数量、前置/翻页提示、避坑说明与下一步指引；「先驱者残骸回收」保留并展开玩家原句的 `&0&m（去自家偷点）&r`，其余节点加入同格式的隐藏吐槽/小提示。
- **校验**：SNBT 括号/引号闭合、全包 353 个 16 位任务树 ID 无重复；待导入新包实机查看 T0 文本与翻页排版。

### 2026-12-19 · 补齐鼠标手势与 Curios 饰品栏（笔记 #6、#9）
- **Shift+左键连续搬运（#6）**：通过 Packwiz 新增客户端模组 **Mouse Tweaks**（`MouseTweaks-forge-mc1.20.1-2.25.1.jar`，`side = "client"`）。启用其默认的 `LMB Tweak (without item)`：按住 Shift 并按住左键拖过物品栏，多格物品会连续触发 shift-click，移入精妙背包上层存储区；与 Sophisticated Core 既有 `mouseTweaksScrollEnabled = true` 配置对齐。`config/MouseTweaks.cfg` 维持本地不追踪。追踪模组 51 → 52 个。
- **背包饰品栏位（#9）**：通过 Packwiz 新增 **Curios API**（`curios-forge-5.14.1+1.20.1.jar`，`side = "both"`）。Sophisticated Backpacks 3.26.27.2293 自带 `compat/curios` 与 `data/curios/tags/items/back.json`，安装 Curios 后即可将精妙背包装备到背饰栏并渲染在角色背部。追踪模组 52 → 53 个。
- **索引与待验证**：`packwiz refresh` 已刷新 `index.toml`；待实机验证（客户端需同步 Mouse Tweaks，客户端与服务端需同步 Curios）。

### 2026-12-19 · 新增 IMBlocker 输入法冲突修复（笔记 #1）
- 将本机手动加入的 **IMBlocker 5.6.3** 纳入 Packwiz 追踪（`IMBlocker-5.6.3-forge+1.17-1.20.4.jar`，`side = "client"`），用于在一键挖矿等场景自动屏蔽输入法，修复中英文输入法冲突；追踪模组 53 → 54 个。`config/imblocker.json` 维持本地不追踪。

### 2026-12-19 · 修复着陆舱陷入地表深坑（笔记 #4 二次修复）
- **原因**：`findDryFlatCrashSite` 仅按 6 个采样点决定 `baseY`，而实际施工/清空区域为 24x19；当坡地或凹地坑沿高于采样点时，空气清理会在着陆舱外切出深坑，导致着陆舱埋入地表约 4-5 格。
- **修复**（`04_opening_cinematic.js`）：在 `forceload` 后新增 `scanPadSurface` 全量扫描 24x19 着陆台及外围 2 格坑沿的最高地表，改为 `baseY = max(64, padMaxY - 1 - POD_EMBED_DEPTH)`（`POD_EMBED_DEPTH = 1`，结构底边约比地表低 1 格，坑壁约 1-2 层）；日志追加 `padMaxY` 便于校验。
- **生效范围**：仅对新世界首次生成生效；旧存档已生成的着陆舱不会自动移动，待新世界实机验证。

## [未打标签 / dev 最新] - 2026-12-18

### 2026-12-18 · T1–T2 工业枢纽联动、任务扩充（44 任务 + 4 奖励池）与主界面终端 UI
- **T1–T2 自制枢纽物品与配方联动（`02_horizon_items.js`、`00_anti_cheese_bans.js`、`02_era1_steel.js`、`05_t1_t2_industrial_hub.js`、`lang/{zh_cn,en_us}.json`）**：
  - 新增注册 5 件 T1–T2 枢纽物品（`t1_mechanical_core`、`electromagnetic_rotor`、`t2_logic_core`、`atmospheric_noise_residue`、`orbital_spectrum_key`，已注册总数达 10 件），并为 `horizon:silicon_substrate` 补充 `#forge:silicon` 标签；
  - 将 `ad_astra:alloying/steel_ingot_from_alloying_iron_ingot_and_coals` 禁用逻辑统一收口至 `00_anti_cheese_bans.js`；
  - 实装 Create 机械手 `.keepHeldItem()` 批量压印 + 工作盆冲压 AE2 处理器、富集仓 `1× ae2:silicon → 2× horizon:silicon_substrate` 提纯倍增、`t2_logic_core` 枢纽门锁（ME 控制器 / NASA 工作台），以及与 `05_t2_silicon_osmium_gate.js` 对齐的零锇 `2× 钢质机壳` 量产配方（`horizon:shaped/mekanism_steel_casing_hub`），同步修复重复配方 ID `horizon:create/compacting/silicon_substrate` 冲突。
- **FTB Quests 任务扩充与 CTI 风格奖励表**：
  - 扩充 T0（6 → 12）、T1（8 → 16）、T2（7 → 16）共 44 个任务（全包任务总计 87 个），新增 4 张时代补给奖励表（`t0_survival_supply.snbt`、`t1_create_supply.snbt`、`t2_mek_supply.snbt`、`t2_ae2_supply.snbt`）；
  - 严守 T3 火星锁锇约束：`t2_mek_supply.snbt` 保持零锇（改用锡锭），T2 任务将 `upgrade_speed` 替换为地球可造的 `能量与消音升级` 并保留风力/速度升级锁锇提示。
- **设计文档**：新增 `docs/progression_and_recipes_spec.md`，梳理 T0–T5 共 24 件自制物品全时代流向、枢纽卡点与后续 T3–T5 任务扩充草案。
- **标题主界面与加载界面 UI 配置及资源入库**：
  - 新增 FancyMenu 冷灰终端风布局（`config/fancymenu/customizablemenus.txt`、`customization/silent_horizon_{title,loading}.txt`、11 张独立材质含 `2560×1440` 背景图与图标按钮）及 `config/drippyloadingscreen/options.txt`；
  - `.gitignore` 与 `.packwizignore` 将 `options.txt` 锚定为 `/options.txt` 并忽略 FancyMenu/Konkrete 运行缓存及原始垫图（注：4 个客户端 UI 模组 `FancyMenu` / `Drippy Loading Screen` / `Konkrete` / `Melody` 当前为本地测试装入，尚未纳入 Packwiz `.pw.toml`；加载背景图 `loading_bg_horizon.png` 待后续定稿替换）。
- **静态校验**：通过脚本校验 KubeJS 服务端 22 个配方 ID 无重复、FTB Quests 17 份 SNBT 括号闭合与 351 个 16 位十六进制 ID 唯一、修改文件均为 UTF-8 无 BOM + LF。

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
