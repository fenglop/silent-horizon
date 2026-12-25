#!/usr/bin/env python3
"""
Create 6.0.8 Sponge v2 (.schem) 离线静态校验器（create_sim_lint.py）
===================================================================
运行方式：
  python scripts/create_sim_lint.py <file1.schem> [file2.schem ...]
  python scripts/create_sim_lint.py config/worldedit/schematics/sh_create_iron_farm_survival.schem --format json
  python scripts/create_sim_lint.py --strict <file.schem>
  python scripts/create_sim_lint.py --self-test

CLI 参数开关：
  --format text|json   输出格式，默认 text
  --self-test          运行内置 5 规则全覆盖负面自测（含未支持传动方块 WARN 测试）
  --strict             将 WARN 视作 FAIL（退出码 1）

安全声明与预期行为：
  - 零第三方依赖：仅使用 Python 3 标准库（gzip / struct / argparse / json / time）。
  - 严格只读：绝不修改、创建或删除任何 .schem 或游戏文件；不启动 dev-server。
  - 退出码：0 = PASS，1 = FAIL（或 --strict 下出现 WARN），2 = 参数/文件/解析错误。

已固化 Create 6.0.8 规则（对应 docs/runbooks/create_blueprints.md）：
  - RULE1_WATER_WHEEL      水轮朝向、周边水流拓扑、FlowScore / RPM / SU 估算
  - RULE2_KINETIC_NETWORK  变速箱正负号传递、轴向对齐、齿轮对角啮合与环路冲突、SU 供需比
  - RULE3_ENCASED_FAN      鼓风机朝向 + convertToDirection 吹吸方向 + fan_transparent 透风校验
  - RULE4_CHASSIS_DEPLOYER linear_chassis 显式 ScrollValue、y=1 sticky_top=false、机械手 pos+facing*2
  - RULE5_DEPOT_BASIN_FILTER 置物台侧贴过滤漏斗（extracting=true）与工作盆底部 smart_chute 过滤检查

防假通过声明（已支持 Create 传动方块白名单，共 12 个）：
  water_wheel / large_water_wheel / creative_motor / shaft / cogwheel /
  large_cogwheel / gearbox / encased_fan / mechanical_drill /
  mechanical_press / millstone / deployer
  蓝图中若出现白名单与已知非传动结构件之外的任意 create:* 方块，强制输出
  WARN: unsupported_kinetic_block 并计入摘要，严禁静默跳过。
"""

from __future__ import annotations

import argparse
from collections import deque
import gzip
import json
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple
import struct

Pos = Tuple[int, int, int]

SUPPORTED_KINETIC_BLOCKS: Set[str] = {
    "create:water_wheel",
    "create:large_water_wheel",
    "create:creative_motor",
    "create:shaft",
    "create:cogwheel",
    "create:large_cogwheel",
    "create:gearbox",
    "create:encased_fan",
    "create:mechanical_drill",
    "create:mechanical_press",
    "create:millstone",
    "create:deployer",
}

NON_KINETIC_CREATE_BLOCKS: Set[str] = {
    "create:andesite_casing",
    "create:brass_casing",
    "create:copper_casing",
    "create:railway_casing",
    "create:depot",
    "create:basin",
    "create:chute",
    "create:smart_chute",
    "create:brass_funnel",
    "create:andesite_funnel",
    "create:linear_chassis",
    "create:secondary_linear_chassis",
    "create:radial_chassis",
    "create:cart_assembler",
    "create:mechanical_plough",
    "create:mechanical_harvester",
    "create:portable_storage_interface",
    "create:item_vault",
    "create:train_door",
    "create:andesite_bars",
    "create:brass_bars",
    "create:copper_bars",
    "create:sail_frame",
    "create:blaze_burner",
    "create:lit_blaze_burner",
    "create:copycat_base",
}

FAN_TRANSPARENT_EXACT: Set[str] = {
    "create:blaze_burner",
    "create:lit_blaze_burner",
    "create:sail_frame",
    "create:andesite_bars",
    "create:brass_bars",
    "create:copper_bars",
    "create:copycat_base",
    "minecraft:iron_bars",
    "minecraft:mangrove_roots",
}

FAN_PASSTHROUGH_EXACT: Set[str] = {
    "minecraft:air",
    "minecraft:cave_air",
    "minecraft:void_air",
    "minecraft:water",
    "minecraft:lava",
    "minecraft:fire",
    "minecraft:soul_fire",
}

FORBIDDEN_GLUE_BLOCKS: Set[str] = {
    "create:cart_assembler",
    "minecraft:powered_rail",
    "minecraft:rail",
    "minecraft:detector_rail",
    "minecraft:activator_rail",
    "minecraft:redstone_torch",
    "minecraft:lever",
}

STRESS_IMPACT: Dict[str, float] = {
    "create:encased_fan": 2.0,
    "create:mechanical_drill": 4.0,
    "create:mechanical_press": 8.0,
    "create:millstone": 4.0,
    "create:deployer": 4.0,
}

DIRS: Dict[str, Pos] = {
    "east": (1, 0, 0),
    "west": (-1, 0, 0),
    "up": (0, 1, 0),
    "down": (0, -1, 0),
    "south": (0, 0, 1),
    "north": (0, 0, -1),
}

OPPOSITE: Dict[str, str] = {
    "east": "west",
    "west": "east",
    "up": "down",
    "down": "up",
    "south": "north",
    "north": "south",
}

DIR_AXIS: Dict[str, str] = {
    "east": "x",
    "west": "x",
    "up": "y",
    "down": "y",
    "south": "z",
    "north": "z",
}

AXIS_DIRS: Dict[str, Tuple[str, str]] = {
    "x": ("west", "east"),
    "y": ("down", "up"),
    "z": ("north", "south"),
}

POSITIVE_DIRS: Set[str] = {"east", "up", "south"}

# Gearbox internal face sign factors: face -> factor relative to gearbox scalar g
# Reproduces Create RotationPropagator: straight=-1, turn same-sign=-1, turn opp-sign=+1
GEARBOX_FACE_SIGN: Dict[str, Dict[str, float]] = {
    "x": {"up": 1.0, "down": -1.0, "south": -1.0, "north": 1.0},
    "y": {"east": 1.0, "west": -1.0, "south": -1.0, "north": 1.0},
    "z": {"east": 1.0, "west": -1.0, "up": -1.0, "down": 1.0},
}


@dataclass
class Issue:
    severity: str  # "FAIL" | "WARN"
    rule: str
    code: str
    message: str
    pos: Optional[Pos] = None

    def to_dict(self) -> Dict[str, Any]:
        d: Dict[str, Any] = {
            "severity": self.severity,
            "rule": self.rule,
            "code": self.code,
            "message": self.message,
        }
        if self.pos is not None:
            d["pos"] = list(self.pos)
        return d


@dataclass
class Schematic:
    name: str
    width: int
    height: int
    length: int
    blocks: Dict[Pos, Tuple[str, Dict[str, str]]]
    block_entities: Dict[Pos, Dict[str, Any]] = field(default_factory=dict)


def parse_block_state(state_str: str) -> Tuple[str, Dict[str, str]]:
    if "[" not in state_str:
        return state_str, {}
    block_id, rest = state_str.split("[", 1)
    props_raw = rest.rstrip("]")
    props: Dict[str, str] = {}
    if props_raw:
        for pair in props_raw.split(","):
            if "=" in pair:
                k, v = pair.split("=", 1)
                props[k.strip()] = v.strip()
    return block_id.strip(), props


def read_nbt_bytes(data: bytes) -> Dict[str, Any]:
    if data[:2] == b"\x1f\x8b":
        data = gzip.decompress(data)
    pos = 0
    length = len(data)

    def need(n: int) -> None:
        if pos + n > length:
            raise ValueError(f"NBT truncated at offset {pos}, need {n} bytes")

    def u8() -> int:
        nonlocal pos
        need(1)
        v = data[pos]
        pos += 1
        return v

    def i8() -> int:
        nonlocal pos
        need(1)
        v = struct.unpack_from(">b", data, pos)[0]
        pos += 1
        return v

    def i16() -> int:
        nonlocal pos
        need(2)
        v = struct.unpack_from(">h", data, pos)[0]
        pos += 2
        return v

    def i32() -> int:
        nonlocal pos
        need(4)
        v = struct.unpack_from(">i", data, pos)[0]
        pos += 4
        return v

    def i64() -> int:
        nonlocal pos
        need(8)
        v = struct.unpack_from(">q", data, pos)[0]
        pos += 8
        return v

    def f32() -> float:
        nonlocal pos
        need(4)
        v = struct.unpack_from(">f", data, pos)[0]
        pos += 4
        return v

    def f64() -> float:
        nonlocal pos
        need(8)
        v = struct.unpack_from(">d", data, pos)[0]
        pos += 8
        return v

    def string() -> str:
        nonlocal pos
        need(2)
        n = struct.unpack_from(">H", data, pos)[0]
        pos += 2
        need(n)
        v = data[pos : pos + n].decode("utf-8", errors="replace")
        pos += n
        return v

    def payload(tag_type: int) -> Any:
        nonlocal pos
        if tag_type == 1:
            return i8()
        if tag_type == 2:
            return i16()
        if tag_type == 3:
            return i32()
        if tag_type == 4:
            return i64()
        if tag_type == 5:
            return f32()
        if tag_type == 6:
            return f64()
        if tag_type == 7:
            n = i32()
            need(n)
            v = data[pos : pos + n]
            pos += n
            return v
        if tag_type == 8:
            return string()
        if tag_type == 9:
            elem_type = u8()
            n = i32()
            return [payload(elem_type) for _ in range(n)]
        if tag_type == 10:
            obj: Dict[str, Any] = {}
            while True:
                ct = u8()
                if ct == 0:
                    break
                cn = string()
                obj[cn] = payload(ct)
            return obj
        if tag_type == 11:
            n = i32()
            need(4 * n)
            v = list(struct.unpack_from(f">{n}i", data, pos))
            pos += 4 * n
            return v
        if tag_type == 12:
            n = i32()
            need(8 * n)
            v = list(struct.unpack_from(f">{n}q", data, pos))
            pos += 8 * n
            return v
        raise ValueError(f"Unknown NBT tag type {tag_type} at offset {pos}")

    root_type = u8()
    if root_type != 10:
        raise ValueError(f"Expected root TAG_Compound (10), got {root_type}")
    _root_name = string()
    return payload(10)


def decode_varints(buf: bytes) -> List[int]:
    vals: List[int] = []
    i = 0
    n = len(buf)
    while i < n:
        val = 0
        shift = 0
        while True:
            if i >= n:
                raise ValueError("Truncated VarInt in BlockData")
            b = buf[i]
            i += 1
            val |= (b & 0x7F) << shift
            if not (b & 0x80):
                break
            shift += 7
            if shift > 35:
                raise ValueError("VarInt overflow in BlockData")
        vals.append(val)
    return vals


def load_sponge_v2(path: Path) -> Schematic:
    raw = path.read_bytes()
    root = read_nbt_bytes(raw)
    if "Schematic" in root and isinstance(root["Schematic"], dict):
        root = root["Schematic"]
    version = root.get("Version")
    if version != 2:
        raise ValueError(f"{path}: expected Sponge Schematic Version=2, got {version}")
    w = int(root["Width"])
    h = int(root["Height"])
    l = int(root["Length"])
    palette = root.get("Palette", {})
    inv_pal: Dict[int, str] = {int(v): str(k) for k, v in palette.items()}
    bd = root.get("BlockData", b"")
    indices = decode_varints(bd)
    expected = w * h * l
    if len(indices) != expected:
        raise ValueError(f"{path}: BlockData count {len(indices)} != W*H*L ({expected})")
    blocks: Dict[Pos, Tuple[str, Dict[str, str]]] = {}
    for idx, pid in enumerate(indices):
        state_str = inv_pal.get(pid, "minecraft:air")
        if state_str == "minecraft:air":
            continue
        y = idx // (w * l)
        rem = idx % (w * l)
        z = rem // w
        x = rem % w
        blocks[(x, y, z)] = parse_block_state(state_str)
    bes: Dict[Pos, Dict[str, Any]] = {}
    for be in root.get("BlockEntities", []):
        p = be.get("Pos")
        if isinstance(p, list) and len(p) == 3:
            bes[(int(p[0]), int(p[1]), int(p[2]))] = be
    return Schematic(name=str(path), width=w, height=h, length=l, blocks=blocks, block_entities=bes)


def add_pos(a: Pos, b: Pos, scale: int = 1) -> Pos:
    return (a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale)


def is_fan_transparent(block_id: str) -> bool:
    if block_id in FAN_PASSTHROUGH_EXACT or block_id in FAN_TRANSPARENT_EXACT:
        return True
    if block_id.endswith("_campfire") or block_id.endswith("_fence") or block_id.endswith("_leaves"):
        return True
    return False


def is_known_non_kinetic(block_id: str) -> bool:
    return block_id in NON_KINETIC_CREATE_BLOCKS or block_id.endswith("_seat")


def get_water_level(schem: Schematic, pos: Pos) -> Optional[int]:
    info = schem.blocks.get(pos)
    if not info:
        return None
    bid, props = info
    if bid != "minecraft:water":
        return None
    try:
        return int(props.get("level", "0"))
    except ValueError:
        return 0


def estimate_water_flow(schem: Schematic, pos: Pos) -> Tuple[int, int, int]:
    lvl = get_water_level(schem, pos)
    if lvl is None:
        return (0, 0, 0)
    if lvl >= 8:
        return (0, -1, 0)
    fx = 0
    fz = 0
    # Horizontal flow points from lower level (higher head / source) toward higher level (or falling >=8)
    for dname, (dx, _, dz) in (("east", DIRS["east"]), ("west", DIRS["west"]), ("south", DIRS["south"]), ("north", DIRS["north"])):
        nlvl = get_water_level(schem, add_pos(pos, (dx, 0, dz)))
        if nlvl is None:
            continue
        if nlvl >= 8:
            # Flowing toward falling water
            fx += dx
            fz += dz
        elif nlvl > lvl:
            fx += dx
            fz += dz
        elif nlvl < lvl:
            fx -= dx
            fz -= dz
    return (fx, 0, fz)


def vec_rotate_90(offset: Pos, axis: str) -> Pos:
    ox, oy, oz = offset
    if axis == "z":
        return (-oy, ox, 0)
    if axis == "x":
        return (0, -oz, oy)
    if axis == "y":
        return (oz, 0, -ox)
    return (0, 0, 0)


def sign(v: int) -> int:
    if v > 0:
        return 1
    if v < 0:
        return -1
    return 0


def block_axis(bid: str, props: Dict[str, str]) -> Optional[str]:
    if "axis" in props:
        return props["axis"]
    if bid == "create:millstone":
        return "y"
    if "facing" in props:
        return DIR_AXIS.get(props["facing"])
    return None


def shaft_ports(bid: str, props: Dict[str, str]) -> Set[str]:
    if bid in ("create:shaft", "create:cogwheel", "create:large_cogwheel", "create:water_wheel", "create:large_water_wheel"):
        ax = block_axis(bid, props)
        return set(AXIS_DIRS[ax]) if ax else set()
    if bid == "create:creative_motor":
        f = props.get("facing")
        return {f} if f in DIRS else set()
    if bid in ("create:encased_fan", "create:mechanical_drill"):
        f = props.get("facing")
        return {OPPOSITE[f]} if f in OPPOSITE else set()
    if bid == "create:mechanical_press":
        f = props.get("facing")
        ax = DIR_AXIS.get(f) if f else None
        return set(AXIS_DIRS[ax]) if ax else set()
    if bid == "create:millstone":
        return {"down"}
    if bid == "create:gearbox":
        ax = props.get("axis")
        return set(GEARBOX_FACE_SIGN[ax].keys()) if ax in GEARBOX_FACE_SIGN else set()
    return set()


def face_factor(bid: str, props: Dict[str, str], face: str) -> float:
    if bid == "create:gearbox":
        ax = props.get("axis")
        return GEARBOX_FACE_SIGN.get(ax, {}).get(face, 1.0)
    return 1.0


def cog_info(bid: str, props: Dict[str, str]) -> Optional[Tuple[str, str]]:
    if bid == "create:cogwheel":
        ax = props.get("axis")
        return ("small", ax) if ax in AXIS_DIRS else None
    if bid == "create:large_cogwheel":
        ax = props.get("axis")
        return ("large", ax) if ax in AXIS_DIRS else None
    if bid == "create:millstone":
        return ("small", "y")
    return None


def lint_schematic(schem: Schematic) -> Dict[str, Any]:
    t0 = time.perf_counter()
    issues: List[Issue] = []

    # 0. Unsupported Create block audit (anti-false-pass)
    unsupported_create: Dict[str, int] = {}
    creative_motor_positions: List[Pos] = []
    for pos, (bid, _props) in schem.blocks.items():
        if bid == "create:creative_motor":
            creative_motor_positions.append(pos)
            issues.append(Issue(
                severity="WARN",
                rule="POLICY",
                code="creative_motor_present",
                message="检测到 create:creative_motor；生存向蓝图禁止使用创造马达。",
                pos=pos,
            ))
        if bid.startswith("create:") and bid not in SUPPORTED_KINETIC_BLOCKS and not is_known_non_kinetic(bid):
            unsupported_create[bid] = unsupported_create.get(bid, 0) + 1
            issues.append(Issue(
                severity="WARN",
                rule="WHITELIST",
                code="unsupported_kinetic_block",
                message=f"未建模的 Create 方块 {bid}（不在静态仿真白名单内，未做力学校验）。",
                pos=pos,
            ))

    # 1. Rule 1: Water wheel FlowScore / RPM / SU
    generators: List[Tuple[Pos, float, str]] = []
    total_capacity = 0.0
    water_wheel_stats: List[Dict[str, Any]] = []
    for pos, (bid, props) in sorted(schem.blocks.items()):
        if bid in ("create:water_wheel", "create:large_water_wheel"):
            ax = block_axis(bid, props)
            if ax not in AXIS_DIRS:
                issues.append(Issue(
                    severity="FAIL",
                    rule="RULE1_WATER_WHEEL",
                    code="RULE1_WATER_WHEEL_BAD_AXIS",
                    message=f"{bid} 缺少有效 axis/facing 属性。",
                    pos=pos,
                ))
                continue
            perp_dirs = [d for d in DIRS if DIR_AXIS[d] != ax]
            flow_score = 0
            detail_flows: Dict[str, int] = {}
            for d in perp_dirs:
                off = DIRS[d]
                npos = add_pos(pos, off)
                if get_water_level(schem, npos) is None:
                    continue
                fvec = estimate_water_flow(schem, npos)
                tvec = vec_rotate_90(off, ax)
                dot = tvec[0] * fvec[0] + tvec[1] * fvec[1] + tvec[2] * fvec[2]
                contrib = sign(dot)
                if contrib != 0:
                    flow_score += contrib
                    detail_flows[d] = contrib
            is_large = bid == "create:large_water_wheel"
            rpm = float(max(-1, min(1, flow_score)) * (4 if is_large else 8))
            cap = (512.0 if is_large else 256.0) if rpm != 0.0 else 0.0
            total_capacity += cap
            water_wheel_stats.append({
                "pos": list(pos),
                "id": bid,
                "axis": ax,
                "flow_score": flow_score,
                "rpm": rpm,
                "capacity_su": cap,
                "contributors": detail_flows,
            })
            if flow_score == 0:
                issues.append(Issue(
                    severity="FAIL",
                    rule="RULE1_WATER_WHEEL",
                    code="RULE1_WATER_WHEEL_ZERO_FLOW",
                    message=f"{bid} 周围水流 FlowScore=0（无有效驱动水流或正负抵消），RPM=0。",
                    pos=pos,
                ))
            else:
                generators.append((pos, rpm, bid))
        elif bid == "create:creative_motor":
            be = schem.block_entities.get(pos, {})
            rpm = float(be.get("ScrollValue", 64))
            generators.append((pos, rpm, bid))
            total_capacity += abs(rpm) * 16384.0

    # 2. Rule 2: Kinetic network graph & BFS RPM propagation
    adj: Dict[Pos, List[Tuple[Pos, float, str]]] = {}

    def add_edge(u: Pos, v: Pos, mult_uv: float, mult_vu: float, reason: str) -> None:
        adj.setdefault(u, []).append((v, mult_uv, reason))
        adj.setdefault(v, []).append((u, mult_vu, reason))

    kinetic_positions = [p for p, (bid, _) in schem.blocks.items() if bid in SUPPORTED_KINETIC_BLOCKS and bid != "create:deployer"]
    kinetic_set = set(kinetic_positions)

    # Axial shaft-to-shaft connections (undirected, emit once per pair)
    seen_pairs: Set[Tuple[Pos, Pos, str]] = set()
    for u in kinetic_positions:
        uid, uprops = schem.blocks[u]
        uports = shaft_ports(uid, uprops)
        for d in uports:
            v = add_pos(u, DIRS[d])
            if v not in kinetic_set:
                continue
            vid, vprops = schem.blocks[v]
            opp = OPPOSITE[d]
            if opp not in shaft_ports(vid, vprops):
                continue
            key = (min(u, v), max(u, v), "shaft")
            if key in seen_pairs:
                continue
            seen_pairs.add(key)
            fu = face_factor(uid, uprops, d)
            fv = face_factor(vid, vprops, opp)
            # u_face = u_scalar * fu == v_face = v_scalar * fv  =>  v = u * (fu / fv)
            mult_uv = fu / fv
            add_edge(u, v, mult_uv, 1.0 / mult_uv, f"shaft({d})")

    # Cogwheel meshing (orthogonal same-size, diagonal large-small on same axis)
    cog_positions = [p for p in kinetic_positions if cog_info(schem.blocks[p][0], schem.blocks[p][1]) is not None]
    for i in range(len(cog_positions)):
        u = cog_positions[i]
        usize, uax = cog_info(schem.blocks[u][0], schem.blocks[u][1])  # type: ignore[misc]
        for j in range(i + 1, len(cog_positions)):
            v = cog_positions[j]
            vsize, vax = cog_info(schem.blocks[v][0], schem.blocks[v][1])  # type: ignore[misc]
            if uax != vax:
                continue
            dx, dy, dz = v[0] - u[0], v[1] - u[1], v[2] - u[2]
            coords = {"x": (dx, (dy, dz)), "y": (dy, (dx, dz)), "z": (dz, (dx, dy))}
            along, (p1, p2) = coords[uax]
            if along != 0:
                continue
            a1, a2 = abs(p1), abs(p2)
            if usize == vsize and ((a1 == 1 and a2 == 0) or (a1 == 0 and a2 == 1)):
                add_edge(u, v, -1.0, -1.0, f"cog_ortho({uax})")
            elif usize != vsize and (a1 == 1 and a2 == 1):
                if usize == "large":
                    add_edge(u, v, -2.0, -0.5, f"cog_diag({uax})")
                else:
                    add_edge(u, v, -0.5, -2.0, f"cog_diag({uax})")

    speeds: Dict[Pos, float] = {}
    conflict_pairs: Set[Tuple[Pos, Pos]] = set()
    q: deque[Pos] = deque()
    for gpos, grpm, _gid in generators:
        if gpos in speeds:
            if abs(speeds[gpos] - grpm) > 1e-3:
                issues.append(Issue(
                    severity="FAIL",
                    rule="RULE2_KINETIC_NETWORK",
                    code="RULE2_SPEED_CONFLICT",
                    message=f"动力源转速冲突：期望 {speeds[gpos]:.2f} RPM vs 实得 {grpm:.2f} RPM。",
                    pos=gpos,
                ))
            continue
        speeds[gpos] = grpm
        q.append(gpos)

    while q:
        u = q.popleft()
        su = speeds[u]
        for v, mult, reason in adj.get(u, []):
            sv_new = su * mult
            if v not in speeds:
                speeds[v] = sv_new
                q.append(v)
            elif abs(speeds[v] - sv_new) > 1e-3:
                pk = (min(u, v), max(u, v))
                if pk not in conflict_pairs:
                    conflict_pairs.add(pk)
                    issues.append(Issue(
                        severity="FAIL",
                        rule="RULE2_KINETIC_NETWORK",
                        code="RULE2_SPEED_CONFLICT",
                        message=(
                            f"速度冲突/环路崩齿（{reason}）：{u}({su:.2f} RPM) -> {v} "
                            f"推导出 {sv_new:.2f} RPM，与既有 {speeds[v]:.2f} RPM 冲突。"
                        ),
                        pos=v,
                    ))

    has_cart_assembler = any(bid == "create:cart_assembler" for bid, _ in schem.blocks.values())
    total_stress = 0.0
    consumer_speeds: List[Dict[str, Any]] = []
    for pos, (bid, _props) in sorted(schem.blocks.items()):
        if bid in ("create:encased_fan", "create:mechanical_drill", "create:mechanical_press", "create:millstone"):
            rpm = speeds.get(pos)
            impact = STRESS_IMPACT.get(bid, 0.0)
            if rpm is not None and abs(rpm) > 1e-3:
                su = abs(rpm) * impact
                total_stress += su
                consumer_speeds.append({"pos": list(pos), "id": bid, "rpm": rpm, "stress_su": su})
            elif not has_cart_assembler and generators:
                issues.append(Issue(
                    severity="FAIL",
                    rule="RULE2_KINETIC_NETWORK",
                    code="RULE2_UNPOWERED_CONSUMER",
                    message=f"机械负载 {bid} 未连接到有效动力源（RPM=0）。",
                    pos=pos,
                ))

    if generators and total_stress > total_capacity + 1e-3:
        issues.append(Issue(
            severity="FAIL",
            rule="RULE2_KINETIC_NETWORK",
            code="RULE2_OVERSTRESSED",
            message=f"SU 超载：总负载 {total_stress:.1f} SU > 总容量 {total_capacity:.1f} SU。",
            pos=None,
        ))

    # 3. Rule 3: Encased fan direction & fan_transparent check
    fan_stats: List[Dict[str, Any]] = []
    for pos, (bid, props) in sorted(schem.blocks.items()):
        if bid != "create:encased_fan":
            continue
        facing = props.get("facing", "")
        if facing not in DIRS:
            continue
        rpm = speeds.get(pos, 0.0)
        effective = rpm if facing in POSITIVE_DIRS else -rpm
        mode = "STOP" if abs(effective) <= 1e-3 else ("BLOW" if effective > 0 else "SUCK")
        fan_stats.append({"pos": list(pos), "facing": facing, "rpm": rpm, "effective": effective, "mode": mode})
        if abs(rpm) <= 1e-3:
            issues.append(Issue(
                severity="FAIL",
                rule="RULE3_ENCASED_FAN",
                code="RULE3_FAN_UNPOWERED",
                message=f"鼓风机 facing={facing} 未获得动力（RPM=0）。",
                pos=pos,
            ))
            continue
        fvec = DIRS[facing]
        blockers: List[Tuple[Pos, str]] = []
        found_depot: Optional[Pos] = None
        for step in range(1, 9):
            cpos = add_pos(pos, fvec, step)
            cinfo = schem.blocks.get(cpos)
            if cinfo is None:
                continue
            cbid = cinfo[0]
            if cbid == "create:depot":
                found_depot = cpos
                break
            if not is_fan_transparent(cbid):
                blockers.append((cpos, cbid))
        if found_depot is not None:
            if mode != "BLOW":
                issues.append(Issue(
                    severity="FAIL",
                    rule="RULE3_ENCASED_FAN",
                    code="RULE3_FAN_WRONG_DIRECTION",
                    message=(
                        f"鼓风机 facing={facing} 转速 {rpm:.2f} RPM 经 convertToDirection={effective:.2f} "
                        f"处于吸风(SUCK)状态，无法吹风加工置物台 {found_depot}。"
                    ),
                    pos=pos,
                ))
            for bpos, bbid in blockers:
                issues.append(Issue(
                    severity="FAIL",
                    rule="RULE3_ENCASED_FAN",
                    code="RULE3_FAN_BLOCKED_NON_TRANSPARENT",
                    message=f"鼓风机与置物台 {found_depot} 之间被非透风方块 {bbid}（{bpos}）阻挡（不在 fan_transparent 标签内）。",
                    pos=bpos,
                ))

    # 4. Rule 4: Linear chassis ScrollValue, y=1 sticky_top=false & deployer target
    chassis_positions: List[Pos] = []
    glued_set: Set[Pos] = set()
    chassis_missing_scroll = 0
    for pos, (bid, props) in sorted(schem.blocks.items()):
        if bid not in ("create:linear_chassis", "create:secondary_linear_chassis"):
            continue
        chassis_positions.append(pos)
        glued_set.add(pos)
        be = schem.block_entities.get(pos)
        scroll_val: Optional[int] = None
        if be and isinstance(be.get("ScrollValue"), int):
            scroll_val = int(be["ScrollValue"])
        ax = props.get("axis", "y")
        neg_dir, pos_dir = AXIS_DIRS.get(ax, ("down", "up"))
        sticky_ends: List[Tuple[str, str]] = []
        if props.get("sticky_bottom", "false") == "true":
            sticky_ends.append(("sticky_bottom", neg_dir))
        if props.get("sticky_top", "false") == "true":
            sticky_ends.append(("sticky_top", pos_dir))
        if sticky_ends and (scroll_val is None or scroll_val < 1 or scroll_val > 16):
            chassis_missing_scroll += 1
            issues.append(Issue(
                severity="FAIL",
                rule="RULE4_CHASSIS_DEPLOYER",
                code="RULE4_CHASSIS_MISSING_SCROLL_VALUE",
                message=f"{bid} 开启了粘性面但缺少合法 create:chassis BE ScrollValue（默认 8 格极易粘连环境，须显式写入 1..16）。",
                pos=pos,
            ))
        effective_range = scroll_val if scroll_val is not None else 8
        for prop_name, dname in sticky_ends:
            dvec = DIRS[dname]
            for step in range(1, effective_range + 1):
                tpos = add_pos(pos, dvec, step)
                tinfo = schem.blocks.get(tpos)
                if tinfo is None:
                    break
                tbid = tinfo[0]
                if tbid in FORBIDDEN_GLUE_BLOCKS:
                    if pos[1] == 1 and ax == "z" and prop_name == "sticky_top":
                        issues.append(Issue(
                            severity="FAIL",
                            rule="RULE4_CHASSIS_DEPLOYER",
                            code="RULE4_Y1_STICKY_TOP_HAZARD",
                            message=f"y=1 底排 linear_chassis[axis=z] 开启了 sticky_top=true，在范围 {effective_range} 内粘连禁区方块 {tbid}（{tpos}）。",
                            pos=pos,
                        ))
                    else:
                        issues.append(Issue(
                            severity="FAIL",
                            rule="RULE4_CHASSIS_DEPLOYER",
                            code="RULE4_CHASSIS_GLUES_FORBIDDEN_BLOCK",
                            message=f"底盘 {prop_name} 沿 {dname} 在范围 {effective_range} 内粘连禁区方块 {tbid}（{tpos}）。",
                            pos=pos,
                        ))
                    break
                if has_cart_assembler and tpos[1] == 0:
                    issues.append(Issue(
                        severity="FAIL",
                        rule="RULE4_CHASSIS_DEPLOYER",
                        code="RULE4_CHASSIS_GLUES_FORBIDDEN_BLOCK",
                        message=f"底盘 {prop_name} 沿 {dname} 在范围 {effective_range} 内触及 y=0 地面层（{tpos}）。",
                        pos=pos,
                    ))
                    break
                glued_set.add(tpos)

    deployer_count = 0
    for pos, (bid, props) in sorted(schem.blocks.items()):
        if bid != "create:deployer":
            continue
        deployer_count += 1
        facing = props.get("facing", "")
        if facing not in DIRS:
            continue
        target = add_pos(pos, DIRS[facing], 2)
        if target in glued_set:
            tbid = schem.blocks[target][0]
            issues.append(Issue(
                severity="FAIL",
                rule="RULE4_CHASSIS_DEPLOYER",
                code="RULE4_DEPLOYER_TARGET_BLOCKED",
                message=f"机械手作用点 pos+facing*2={target} 被已粘连结构方块 {tbid} 占据。",
                pos=pos,
            ))

    # 5. Rule 5: Depot side brass_funnel filter & Basin bottom smart_chute filter
    depot_count = 0
    basin_count = 0
    for pos, (bid, _props) in sorted(schem.blocks.items()):
        if bid == "create:depot":
            depot_count += 1
            for dname in ("east", "west", "north", "south"):
                fpos = add_pos(pos, DIRS[dname])
                finfo = schem.blocks.get(fpos)
                if not finfo:
                    continue
                fbid, fprops = finfo
                if fbid not in ("create:brass_funnel", "create:andesite_funnel"):
                    continue
                if fprops.get("facing") != dname:
                    continue
                if fprops.get("extracting", "false") != "true":
                    issues.append(Issue(
                        severity="FAIL",
                        rule="RULE5_DEPOT_BASIN_FILTER",
                        code="RULE5_DEPOT_FUNNEL_NOT_EXTRACTING",
                        message=f"置物台 {pos} 侧贴漏斗 {fbid} 未设置 extracting=true，无法正确抽出成品。",
                        pos=fpos,
                    ))
                be = schem.block_entities.get(fpos, {})
                filt = be.get("Filter")
                filt_id = filt.get("id") if isinstance(filt, dict) else None
                if fbid != "create:brass_funnel" or not filt_id:
                    issues.append(Issue(
                        severity="FAIL",
                        rule="RULE5_DEPOT_BASIN_FILTER",
                        code="RULE5_DEPOT_FUNNEL_UNFILTERED",
                        message=f"置物台 {pos} 侧贴 {fbid} 缺少黄铜过滤器 Filter.id，可能抽走未加工原料。",
                        pos=fpos,
                    ))
        elif bid == "create:basin":
            basin_count += 1
            bpos = add_pos(pos, DIRS["down"])
            binfo = schem.blocks.get(bpos)
            if not binfo:
                continue
            bbid, _bprops = binfo
            if bbid == "create:chute":
                issues.append(Issue(
                    severity="FAIL",
                    rule="RULE5_DEPOT_BASIN_FILTER",
                    code="RULE5_BASIN_BOTTOM_UNFILTERED_CHUTE",
                    message=f"工作盆 {pos} 底部连接普通 create:chute，无过滤会导致未压完原料漏出。",
                    pos=bpos,
                ))
            elif bbid == "create:smart_chute":
                be = schem.block_entities.get(bpos, {})
                filt = be.get("Filter")
                filt_id = filt.get("id") if isinstance(filt, dict) else None
                if not filt_id:
                    issues.append(Issue(
                        severity="FAIL",
                        rule="RULE5_DEPOT_BASIN_FILTER",
                        code="RULE5_BASIN_SMART_CHUTE_UNFILTERED",
                        message=f"工作盆 {pos} 底部 create:smart_chute 缺少 Filter.id 过滤设置。",
                        pos=bpos,
                    ))

    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    fail_count = sum(1 for i in issues if i.severity == "FAIL")
    warn_count = sum(1 for i in issues if i.severity == "WARN")
    return {
        "file": schem.name,
        "dimensions": [schem.width, schem.height, schem.length],
        "non_air_blocks": len(schem.blocks),
        "block_entities": len(schem.block_entities),
        "elapsed_ms": round(elapsed_ms, 2),
        "status": "FAIL" if fail_count > 0 else "PASS",
        "summary": {
            "fail_count": fail_count,
            "warn_count": warn_count,
            "unsupported_kinetic_count": sum(unsupported_create.values()),
            "unsupported_kinetic_blocks": unsupported_create,
            "water_wheels": len(water_wheel_stats),
            "creative_motors": len(creative_motor_positions),
            "capacity_su": round(total_capacity, 2),
            "stress_su": round(total_stress, 2),
            "load_pct": round((total_stress / total_capacity * 100.0), 2) if total_capacity > 0 else 0.0,
            "fans": len(fan_stats),
            "chassis": len(chassis_positions),
            "chassis_missing_scroll": chassis_missing_scroll,
            "deployers": deployer_count,
            "depots": depot_count,
            "basins": basin_count,
        },
        "water_wheel_details": water_wheel_stats,
        "consumer_details": consumer_speeds,
        "fan_details": fan_stats,
        "issues": [i.to_dict() for i in issues],
    }


def format_text_report(res: Dict[str, Any]) -> str:
    s = res["summary"]
    dims = "x".join(str(x) for x in res["dimensions"])
    lines = [
        f"=== {res['file']} ===",
        (
            f"Status: {res['status']} | Size: {dims} | Blocks: {res['non_air_blocks']} "
            f"| BEs: {res['block_entities']} | Time: {res['elapsed_ms']} ms"
        ),
        (
            f"Kinetics: water_wheels={s['water_wheels']} creative_motors={s['creative_motors']} "
            f"capacity={s['capacity_su']} SU stress={s['stress_su']} SU ({s['load_pct']}%) "
            f"| fans={s['fans']} chassis={s['chassis']} deployers={s['deployers']} "
            f"depots={s['depots']} basins={s['basins']}"
        ),
        (
            f"Checks: FAIL={s['fail_count']} WARN={s['warn_count']} "
            f"unsupported_kinetic_count={s['unsupported_kinetic_count']}"
        ),
    ]
    if s["unsupported_kinetic_blocks"]:
        lines.append(f"Unsupported Create blocks: {s['unsupported_kinetic_blocks']}")
    for iss in res["issues"]:
        p = f" @ {tuple(iss['pos'])}" if "pos" in iss else ""
        lines.append(f"  [{iss['severity']}] {iss['rule']} ({iss['code']}){p}: {iss['message']}")
    return "\n".join(lines)


def _mk_schem(
    name: str,
    blocks: Dict[Pos, str],
    bes: Optional[Dict[Pos, Dict[str, Any]]] = None,
    dims: Tuple[int, int, int] = (9, 9, 9),
) -> Schematic:
    parsed = {p: parse_block_state(s) for p, s in blocks.items()}
    return Schematic(name=name, width=dims[0], height=dims[1], length=dims[2], blocks=parsed, block_entities=bes or {})


def run_self_test() -> int:
    tests: List[Tuple[str, Schematic, Set[str], str]] = [
        (
            "R1_water_wheel_zero_flow",
            _mk_schem(
                "self_test_r1",
                {
                    (2, 2, 2): "create:water_wheel[facing=south]",
                    (2, 3, 2): "minecraft:water[level=0]",
                },
            ),
            {"RULE1_WATER_WHEEL_ZERO_FLOW"},
            "FAIL",
        ),
        (
            "R2_gear_speed_conflict",
            _mk_schem(
                "self_test_r2",
                {
                    (1, 2, 2): "create:creative_motor[facing=east]",
                    (2, 2, 2): "create:large_cogwheel[axis=x]",
                    (2, 3, 3): "create:cogwheel[axis=x]",
                    (3, 3, 3): "create:large_cogwheel[axis=x]",
                    (3, 2, 2): "create:cogwheel[axis=x]",
                },
                {(1, 2, 2): {"Id": "create:motor", "Pos": [1, 2, 2], "ScrollValue": 16}},
            ),
            {"RULE2_SPEED_CONFLICT"},
            "FAIL",
        ),
        (
            "R3_fan_sucking_and_blocked",
            _mk_schem(
                "self_test_r3",
                {
                    (1, 2, 2): "create:creative_motor[facing=east]",
                    (2, 2, 2): "create:encased_fan[facing=east]",
                    (3, 2, 2): "minecraft:glass",
                    (4, 2, 2): "create:depot",
                },
                {(1, 2, 2): {"Id": "create:motor", "Pos": [1, 2, 2], "ScrollValue": -32}},
            ),
            {"RULE3_FAN_WRONG_DIRECTION", "RULE3_FAN_BLOCKED_NON_TRANSPARENT"},
            "FAIL",
        ),
        (
            "R4_chassis_missing_scroll_and_y1_sticky_top_and_deployer",
            _mk_schem(
                "self_test_r4",
                {
                    (2, 1, 2): "create:linear_chassis[axis=z,sticky_bottom=false,sticky_top=true]",
                    (2, 1, 3): "create:cart_assembler[powered=false]",
                    (5, 3, 2): "create:linear_chassis[axis=z,sticky_bottom=false,sticky_top=true]",
                    (5, 3, 3): "minecraft:stone",
                    (5, 3, 4): "minecraft:stone",
                    (5, 3, 1): "create:deployer[facing=south]",
                },
                {
                    (5, 3, 2): {"Id": "create:chassis", "Pos": [5, 3, 2], "ScrollValue": 2},
                },
            ),
            {
                "RULE4_CHASSIS_MISSING_SCROLL_VALUE",
                "RULE4_Y1_STICKY_TOP_HAZARD",
                "RULE4_DEPLOYER_TARGET_BLOCKED",
            },
            "FAIL",
        ),
        (
            "R5_depot_unfiltered_and_basin_plain_chute",
            _mk_schem(
                "self_test_r5",
                {
                    (2, 2, 2): "create:depot",
                    (3, 2, 2): "create:brass_funnel[extracting=false,facing=east]",
                    (5, 2, 2): "create:basin[facing=down]",
                    (5, 1, 2): "create:chute[facing=down]",
                },
            ),
            {
                "RULE5_DEPOT_FUNNEL_NOT_EXTRACTING",
                "RULE5_DEPOT_FUNNEL_UNFILTERED",
                "RULE5_BASIN_BOTTOM_UNFILTERED_CHUTE",
            },
            "FAIL",
        ),
        (
            "W_unsupported_kinetic_block",
            _mk_schem(
                "self_test_warn",
                {
                    (2, 2, 2): "create:belt[facing=east,part=start,slope=horizontal]",
                },
            ),
            {"unsupported_kinetic_block"},
            "WARN",
        ),
    ]

    all_ok = True
    print("=== create_sim_lint.py --self-test ===")
    for name, schem, expected_codes, expected_sev in tests:
        res = lint_schematic(schem)
        actual_codes = {i["code"] for i in res["issues"] if i["severity"] == expected_sev}
        missing = expected_codes - actual_codes
        ok = not missing
        if name.startswith("R") and res["status"] != "FAIL":
            ok = False
        if name == "W_unsupported_kinetic_block" and res["summary"]["unsupported_kinetic_count"] != 1:
            ok = False
        if not ok:
            all_ok = False
        tag = "PASS" if ok else "FAIL"
        print(
            f"  [{tag}] {name}: expected {expected_sev} {sorted(expected_codes)} "
            f"| got {sorted(actual_codes)} | status={res['status']}"
        )
    print(f"Self-test result: {'ALL PASS' if all_ok else 'FAILED'} ({len(tests)} cases)")
    return 0 if all_ok else 1


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description="Read-only static linter for Create 6.0.8 Sponge v2 (.schem) blueprints."
    )
    parser.add_argument("files", nargs="*", help="One or more .schem files to inspect")
    parser.add_argument("--format", choices=("text", "json"), default="text", help="Output format")
    parser.add_argument("--self-test", action="store_true", help="Run built-in negative self-tests for all 5 rules")
    parser.add_argument("--strict", action="store_true", help="Treat WARN as FAIL (exit code 1)")
    args = parser.parse_args(argv)

    if args.self_test:
        return run_self_test()

    if not args.files:
        parser.print_usage(sys.stderr)
        return 2

    results: List[Dict[str, Any]] = []
    has_fail = False
    has_warn = False
    for raw_path in args.files:
        p = Path(raw_path)
        if not p.is_file():
            print(f"ERROR: file not found: {raw_path}", file=sys.stderr)
            return 2
        try:
            schem = load_sponge_v2(p)
        except Exception as exc:
            print(f"ERROR: failed to parse {raw_path}: {exc}", file=sys.stderr)
            return 2
        res = lint_schematic(schem)
        results.append(res)
        if res["status"] == "FAIL":
            has_fail = True
        if res["summary"]["warn_count"] > 0:
            has_warn = True

    if args.format == "json":
        print(json.dumps(results, ensure_ascii=False, indent=2))
    else:
        print("\n\n".join(format_text_report(r) for r in results))

    if has_fail or (args.strict and has_warn):
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
