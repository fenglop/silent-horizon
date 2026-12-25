# Runbook: Create 6.0.8 程序化蓝图字节码硬规则与静态校验

> **适用范围**：Create 6.0.8 Sponge v2 `.schem` 生存向机械蓝图（严禁 `create:creative_motor`）、`create:train_door` 气密门导出及 `scripts/create_sim_lint.py` 门禁。
> **JAR 路径（含方括号，PowerShell 须用 `-LiteralPath`）**：`D:\MC-Modpack\dev-server\mods\[机械动力] create-1.20.1-6.0.8.jar`
> **历史过程账（默认不加载）**：21 分 55 秒 / 45 轮耗时与额度复盘见 [2026-12-20-create-blueprint-cost-retro.md](../adr/2026-12-20-create-blueprint-cost-retro.md)。

---

## 1. 水轮流速与转向（`WaterWheelBlockEntity` + `VecHelper.rotate`）

`[ID: MC-CREATE-001 | Status: Verified | Baseline: Create 6.0.8 | LastVerified: 2026-12-20]`

- **字节码规则**：
  - `VecHelper.rotate(v, 90°, Axis.Z) = (-y, +x, z)`。
  - `water_wheel[facing=south]`（`axis=z`）：顶面水向西流 + 西侧下落得 `FlowScore = +2` → **`+8.0 RPM`**（`256 SU`/个）。
  - `WaterWheelBlockEntity.getGeneratedSpeed()`：`clamp(flowScore, -1, 1) * 8 / getSize()`（普通水轮 `size=1` → `±8 RPM`；大水轮 `size=2` → `±4 RPM`、`512 SU`/个）。
  - `lazyTickRate = 60`（3 秒刷新一次流速，测试时需等待刷新周期）。
- **门禁**：已固化于 `scripts/create_sim_lint.py`（规则 `RULE1_WATER_WHEEL`）。

---

## 2. 变速箱正负号与齿轮对角冲突（`RotationPropagator`）

`[ID: MC-CREATE-002 | Status: Verified | Baseline: Create 6.0.8 | LastVerified: 2026-12-20]`

- **字节码规则**：
  - 直通 `Gearbox` 翻转符号（乘 **`-1`**）。
  - 转角时：`outFace` 与 `sourceFacing` **同正负号乘 `-1`、异号乘 `+1`**。
  - 同一垂直平面内大小齿轮对角（`|dx|=1, |dy|=1`）**必啮合**；多级升速必须逐级错开轴向平面，禁止折回造成速度冲突崩齿（或形成环路停转）。
- **门禁**：已固化于 `scripts/create_sim_lint.py`（规则 `RULE2_KINETIC_NETWORK`，含 RPM/正负号 BFS 传播、速度冲突、未供能负载与 SU 供需比校验）。

---

## 3. 鼓风机风向与透风方块（`EncasedFanBlockEntity` + `KineticBlockEntity.convertToDirection`）

`[ID: MC-CREATE-003 | Status: Verified | Baseline: Create 6.0.8 | LastVerified: 2026-12-20]`

- **字节码规则**：
  - `EncasedFanBlockEntity.getAirFlowDirection()` 先调用 `KineticBlockEntity.convertToDirection(speed, facing)`（`POSITIVE` 轴向 `east`/`up`/`south` 保持符号；`NEGATIVE` 轴向 `west`/`down`/`north` 取反），结果 `> 0` 沿 `facing` 吹风（`BLOW`），`< 0` 反向吸风（`SUCK`）。
  - 例：`facing=east` 时，正转速（`> 0`）向东吹风、负转速（`< 0`）向西吸风。
  - `data/create/tags/blocks/fan_transparent.json` 完整清单（2026-12-20 从 JAR 直接核验）：
    `create:blaze_burner`、`create:lit_blaze_burner`、`create:sail_frame`、`create:andesite_bars`、`create:brass_bars`、`create:copper_bars`、`create:copycat_base`、`minecraft:iron_bars`、`minecraft:mangrove_roots`、`#minecraft:campfires`、`#minecraft:fences`、`#minecraft:leaves`。
  - `minecraft:iron_bars` 可隔水透风，用于水洗置物台不漏水。
- **门禁**：已固化于 `scripts/create_sim_lint.py`（规则 `RULE3_ENCASED_FAN`）。

---

## 4. 底盘粘连边界与机械手射程（`LinearChassisBlock` / `ScrollValueBehaviour` / `DeployerMovementBehaviour`）

`[ID: MC-CREATE-004 | Status: Verified | Baseline: Create 6.0.8 | LastVerified: 2026-12-20]`

- **字节码规则**：
  - 线性底盘（`create:linear_chassis`）默认粘连范围 **`8` 格**。
  - **必须**在 `create:chassis` 方块实体（BE）显式写入 `ScrollValue`（`TAG_Int`）截断范围（例：6×6 盾构机写 `4`），防止粘连山体/地面/装配器。
  - `y=1` 底排必须关闭 `sticky_top=false`，防止粘连铁轨或 `create:cart_assembler`。
  - 动态结构（Contraption）上的机械手（`create:deployer`）作用点固定为 **`pos + facing * 2`**。
- **门禁**：已固化于 `scripts/create_sim_lint.py`（规则 `RULE4_CHASSIS_DEPLOYER`）。

---

## 5. 置物台分拣与工作盆出货（`DepotItemHandler` / `FunnelBlockEntity` / `BasinBlockEntity`）

`[ID: MC-CREATE-005 | Status: Verified | Baseline: Create 6.0.8 | LastVerified: 2026-12-20]`

- **字节码规则**：
  - `create:depot` 槽 `0` 为加工中物品，槽 `1..8` 为成品缓冲。
  - 侧贴过滤 `iron_nugget` / `flint` 的 `create:brass_funnel[extracting=true]` 只抽成品、不抽未洗砾石。
  - `create:basin` 底部可直接接过滤 `iron_ingot` 的 `create:smart_chute` 出货。
- **门禁**：已固化于 `scripts/create_sim_lint.py`（规则 `RULE5_DEPOT_BASIN_FILTER`）。

---

## 6. `create:train_door` 气密门结构导出注意点

`[ID: MC-CREATE-006 | Status: Verified | Baseline: Create 6.0.8 | LastVerified: 2026-12-16]`

- `create:train_door` 写入 `.nbt` / `.schem` 时必须显式设置 `visible="true"` 并成对写入 `half="lower"` 与 `half="upper"`，否则门扇可能隐形或无法正常右键开合。

---

## 7. 离线静态校验脚本 `scripts/create_sim_lint.py` 调用规范与局限说明

`[ID: MC-CREATE-007 | Status: Verified | Baseline: Python 3 stdlib + Create 6.0.8 | LastVerified: 2026-12-20]`

- **调用命令**：
  - 校验单个或多个蓝图：`python scripts/create_sim_lint.py <a.schem> [b.schem ...] [--format text|json] [--strict]`
  - 内置 5 规则负面自测：`python scripts/create_sim_lint.py --self-test`
  - 退出码：`0` = PASS、`1` = FAIL（或 `--strict` 下有 WARN）、`2` = 参数/文件/解析错误。
- **零依赖与只读边界**：仅用 Python 3 标准库解析 Sponge v2 `.schem` NBT + VarInt 调色板，不写任何游戏文件，单文件耗时 `< 1s`。
- **防假通过硬约束（已支持白名单）**：
  - 脚本当前建模 `12` 个 Create 传动方块：`water_wheel`、`large_water_wheel`、`creative_motor`、`shaft`、`cogwheel`、`large_cogwheel`、`gearbox`、`encased_fan`、`mechanical_drill`、`mechanical_press`、`millstone`、`deployer`（以及已知非传动结构件白名单）。
  - 蓝图中若出现任何未建模的 `create:*` 传动方块（如 `belt`、`clutch`、`gearshift`、`mechanical_mixer`、`crushing_wheel`、`steam_engine`、`rotation_speed_controller` 等），**必须**输出 `WARN: unsupported_kinetic_block` 并计入摘要，**严禁静默跳过**。
- **局限（Sim-to-Real Gap）与混合闭环演进**：
  - 离线脚本无法验证实体碰撞、流体动态蔓延、掉落物弹飞轨迹与 Contraption 实际行进动画。
  - 目标架构为「**层 1**：离线 `create_sim_lint.py` 毫秒级排雷」+「**层 2**：本地调试期 `127.0.0.1` 高层桥接 MCP（`paste_schematic` / `use_item_on` / `spawn_or_trigger` / `inspect_kinetics` / `inspect_state` / `reset_box`，不入正式包）」；层 2 选型追踪见 `hypotheses_and_unknowns.md`（`MC-HYP-007`、`MC-UNK-003`）。
