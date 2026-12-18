# 《寂静视界 (Silent Horizon)》T0–T5 枢纽配方、任务密度与奖励设计总表

> **状态区分**：本文中 **T0–T2** 已按本表完成脚本与任务实装；**T3–T5** 为待团队拍板草案（严格遵守守则“未锁定不抢跑写 T3–T5 代码”红线，仅先对齐设计骨架与防坐牢约束）。
> **参考借鉴**：配方分层、Create 批量压印减负、多方块高倍率壳体、以及任务实用道具/随机补给奖励结构借鉴自本地 `Construct Technological Innovation (CTI, MC 1.19.2)`，并全部转译为本包 **`MC 1.20.1` 路线 B（Create + Mekanism + AE2 + Ad Astra + MBD2）** 原生语法。

---

## 一、24 件自制物品全时代流向总表

### A. T0–T2 已在 `02_horizon_items.js` 注册实装（10 件）

| 时代 | 物品 ID（`horizon:*`） | 中文名 | 核心来源 | 下游消耗（枢纽去向） | 现状 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **T0** | `salvaged_hull_plate` | 回收船体装甲板 | 着陆舱战利品箱 / 工作台保底（2铁+1铜+1安山岩） | `test_radar_controller` 序列组装（每轮 1×） | **已实装** |
| **T0** | `monolith_fragment` | 黑碑残片 | 1:4:9 黑碑箱 / T1 加热搅拌保底（黑曜石+4深板岩+红石） | `test_radar_controller` 序列组装基底 | **已实装** |
| **T1** | `incomplete_steam_core` | 半成品蒸汽核心 | `sequenced_assembly` 过渡件 | `test_radar_controller`、`t1_mechanical_core` | **已实装** |
| **T1** | `t1_signal_decoded_core` | T1 初号译码信号核心 | MBD2 深空信号接收器（消耗电子管 + FE） | `mekanism:metallurgic_infuser`、`orbital_spectrum_key` | **已实装** |
| **T1** | `t1_mechanical_core` | T1 精密机械机芯 | Create 2轮序列组装（黄铜机壳+齿轮+电子管+冲压 → **2×**） | `electromagnetic_rotor`、`mekanism:steel_casing`、`t2_logic_core` | **已实装** |
| **T1** | `electromagnetic_rotor` | 初代电磁转子 | 4×铜线圈 + 2×钢锭 + 2×传动杆 + 1×T1机芯 → **2×** | 替换 `createaddition:alternator` 中心轴 | **已实装** |
| **T2** | `silicon_substrate` | 原型硅基基板 | Create 冲压（1 AE2硅+1铜板 → **1×**）/ Mek 富集仓（1 AE2硅 → **2×**） | 替代锇锭灌注 `basic_control_circuit`、Create 机械手压印 `printed_silicon`、`t2_logic_core`（含 `#forge:silicon`） | **已实装** |
| **T2** | `t2_logic_core` | T2 集成逻辑主板 | 2×灌注合金 + 2×基础电路 + 2×逻辑处理器 + 2×原型硅基基板 + 1×T1机芯 → **2×** | `ae2:controller`、`ad_astra:nasa_workbench`、`atmospheric_noise_residue` | **已实装** |
| **T2** | `atmospheric_noise_residue` | 大气阻尼异常残渣 | Create 加热搅拌（T2主板+2灌注合金+2福鲁伊克斯+2紫水晶 → **2×**） | 合成 `orbital_spectrum_key`（后续可叠加 MBD2 维度过载分支） | **已实装** |
| **T2** | `orbital_spectrum_key` | 近地轨道光谱密钥 | 4×阻尼残渣 + 2×高级电路 + 2×工程处理器 + 1×译码脉冲核心 | T2 出口任务门锁（突破大气封锁进入 T3） | **已实装** |

### B. T0 / T3–T5 已配齐 16×16 贴图、待团队拍板后注册（14 件）

| 时代 | 物品 ID（`horizon:*`） | 中文名 | 拟定用途（待后续拍板） |
| :--- | :--- | :--- | :--- |
| **T0** | `damaged_blackbox_module` | 损坏的黑匣子模块 | 坠毁叙事残骸收集（3 个拼出舰桥坠毁真相事件） |
| **T0** | `emergency_beacon_chip` | 应急信标芯片 | 坠毁初期剧情信物 / 前哨定位引导 |
| **T3** | `t3_aerospace_core` | T3 宇航抗辐射核心 | 串联 Mekanism 抗辐射化工与 Ad Astra 二/三阶火箭核心卡点 |
| **T3** | `anomaly_signal_data` | 深空异常信号数据包 | MBD2「深空监听阵列」核心区产出，驱动 T3 飞升分支与 T4 解锁 |
| **T3** | `lunar_beacon_core` | 月背休眠信标核心 | 月面异常事件（扫描→破译→抉择）关键信物 |
| **T3** | `listening_array_transceiver` | 监听阵列收发模组 | 深空监听阵列 MBD2 中央 11×11 核心区专用控制器/构件 |
| **T4** | `t4_singularity_core` | T4 奇点算力矩阵 | 串联聚变/SPS 反物质、AE2 量子环与 T4 巨构群的枢纽核心 |
| **T4** | `dyson_collector_lens` | 戴森云聚光镜片 | 戴森云接收阵列核心区专有光学组件 |
| **T4** | `matter_decompressor_kernel` | 物质解压晶核 | 物质解压器核心压缩单元（替代卡服数字采矿机的大宗矿物来源） |
| **T4** | `antimatter_containment_cell` | 反物质约束单元 | 封装 SPS 反物质并向 T5 强核稳态体汇流 |
| **T5** | `t5_strong_interaction_core` | T5 强核稳态核心 | 全时代产物大合奏制造的强互作用力稳态体（凝滴转译） |
| **T5** | `dimensional_foil_capsule` | 可控降维封装体 | 结合 AE2 空间塔执行安全区版降维封装仪式 |
| **T5** | `two_dimensional_remnant` | 二维坍缩残片 | 降维封装仪式产出的二维样本 |
| **T5** | `horizon_protocol_sigil` | 寂静视界终局协议密钥 | 「破壁广播 / 静默归隐」终章结局通关信物 |

---

## 二、全时代枢纽卡点与防坐牢配方原则

| 时代 | 核心联动枢纽（Star-Bus） | 防坐牢与防逃课机制 |
| :--- | :--- | :--- |
| **T0 坠毁** | `salvaged_hull_plate` + `monolith_fragment` | 遗迹箱子探索加速 + 合成/搅拌保底双通道，多人服拿空不死锁 |
| **T1 蒸汽** | `early_steel`（2铁→1钢）→ `t1_mechanical_core`（2×）→ `electromagnetic_rotor`（2×）→ `alternator` → `t1_signal_decoded_core` | 集中封堵 `ad_astra:alloying/steel_ingot_from_alloying_iron_ingot_and_coals`（`00_anti_cheese_bans.js`）；转子/机芯均一次双倍产出 |
| **T2 电气与信息** | `t1_signal_decoded_core` → `metallurgic_infuser`；`silicon_substrate` → `basic_control_circuit`（主世界锁锇）；`salvaged_hull_plate` / `+t1_mechanical_core` → `steel_casing`（**1×/2× 零锇**）；Create 机械手+工作盆批量压印 AE2 处理器（**2×/4×**）；`t2_logic_core` → `ae2:controller` + `ad_astra:nasa_workbench` | ① `steel_casing` 零锇且 2× 枢纽配方免坐牢；② `05_t2_silicon_osmium_gate.js` 锁死速度升级/风力/高阶机至 T3 火星锇矿；③ Create 机械手 `.keepHeldItem()` 保留模板批量压印 + 冲压 4× 处理器；④ 任务书找齐前 2 枚模板即送后 2 枚 |
| **T3 太空与巨构（草案）** | 1. 保留 `tier_1_rocket` 作为出大气层首秀，后续考虑将 `tier_2_rocket` / `tier_3_rocket` 接入 `t3_aerospace_core`；<br>2. MBD2 40 格「深空监听阵列」在月球/轨道产出 `anomaly_signal_data`；<br>3. 裂变反应堆壳体借鉴 CTI 高倍率配方（如单次合成出 **16×–48×** 壳体） | **严禁拿自制稀缺件铺 40 格巨构外壳**：自制件仅用于中央 11×11 核心区与控制器；参考 CTI 增设「外星滞留应急返程燃料+发射台」防死档奖励 |
| **T4 恒星与高能（草案）** | 1. `ae2:quantum_ring` / `mekanismgenerators:fusion_reactor_controller` 接入 `t4_singularity_core`；<br>2. MBD2「物质解压器」吃聚变电力直接产出大宗金属与行星矿脉 | 核废料、氘氚与超临界相移器保留 Mek 原版化工乐趣，仅卡核心控制器与巨构核；用解压器缓解后期采矿机卡服 |
| **T5 视界与终局（草案）** | T1–T4 全部核心 + `pellet_antimatter` + `ae2:singularity` → `t5_strong_interaction_core` & `dimensional_foil_capsule` | 不做无意义 16 轮套娃序列组装，坚持 3–5 轮精密流程 + KubeJS 安全区降维仪式演出 |

---

## 三、任务密度与奖励池设计（参考 CTI 实装与后续规划）

1. **当前已落盘扩充（T0–T2 共 44 个任务 + 4 张时代奖励表）**：
   - **T0（6 → 12 任务）**：新增火种照明、铜红石储备、精妙背包（送拾取升级）、精妙存储（送铁级升级与打包胶带）、锌矿勘探、外勤整备；绑定 `t0_survival_supply.snbt`。
   - **T1（8 → 16 任务）**：新增护目镜、传送带/溜槽、鼓风机、动力锯、黄铜与电子管、机械手（送转速控制器）、`t1_mechanical_core`、轧机与 `electromagnetic_rotor`；绑定 `t1_create_supply.snbt`。
   - **T2（7 → 16 任务）**：新增 `steel_casing`（送配置器）、能量/消音升级（送物流管道+通用线缆，速度升级提示火星锁锇）、电能熔炉、`silicon_substrate`、陨石模板（前2送后2防坐牢）、Create 批量处理器（送石英扳手）、`t2_logic_core`、4k 存储元件（送智能线缆+空白样板）、阻尼残渣与轨道密钥；绑定 `t2_mek_supply.snbt`（零锇补给池）与 `t2_ae2_supply.snbt`。
2. **后续 T3–T5 扩充目标（待下阶段与成员 2 对齐）**：
   - `t3_space_megastructure`（7 → 16+ 任务）：拆解 Mekanism 裂变燃料链（黄饼→氧化铀→氢氟酸→裂变供水防炸教学）、月面氧/燃维生、监听阵列核与外星滞留应急补给。
   - `t4_highenergy_quantum`（6 → 14+ 任务）：裂变后处理、聚变氘氚、SPS 反物质、AE2 跨星系量子桥、T4 巨构群与《群星》互斥飞升分支。
   - `t5_endgame_horizon`（5 → 10+ 任务）：强核稳态、可控降维封装仪式与双结局收束。
