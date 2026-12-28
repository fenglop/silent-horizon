#!/usr/bin/env python3
"""
Silent Horizon - 真实 JAR 贴图 & 真实方块模型 3D 离线预览器 (方案 1 最小探针)
=============================================================================
【运行命令示例】
  1) 生成 16 块冷灰硬科幻 + 踩坑块对比样板墙（含 2D 真贴图色卡 + 3D 交互页 + 6 视图）:
     python scripts/mc_preview_3d.py --swatch --out-dir <输出目录>

  2) 渲染任意 .nbt 或 .schem 结构（生成 360° 交互 HTML + 自动无头 6 视图）:
     python scripts/mc_preview_3d.py structures/sh_monolith_48.nbt --out-dir <输出目录>
     python scripts/mc_preview_3d.py structures/t3_deep_space_array_v2.nbt --out-dir <输出目录>

  3) 仅生成交互 HTML，不调用 Chrome 截图:
     python scripts/mc_preview_3d.py structures/sh_monolith_48.nbt --out-dir <输出目录> --no-shots

【开关参数说明】
  input              可选，输入的 .nbt 或 .schem 文件路径（与 --swatch 二选一）
  --swatch           生成 16 块冷灰硬科幻 & 踩坑对照样板墙 + 2D 真贴图色卡 PNG
  --out-dir PATH     输出目录（默认输出到当前目录下的 _mc_preview_out，建议指定临时目录防污染仓库）
  --mc-jar PATH      原版 1.20.1 客户端 JAR 路径（默认自动指向本机 PCL2 1.20.1-Forge_47.4.29.jar）
  --mods-dir PATH    Mod JAR 目录（默认自动指向 PCL2 mods 目录，缺失时回退 dev-server/mods）
  --chrome PATH      Chrome/Edge 可执行文件路径（默认自动探测本机 Chrome / Edge）
  --no-shots         跳过 Chrome 无头 6 视图自动拍照，仅输出交互式 3D HTML
  --width INT        单张截图宽度（默认 1280）
  --height INT       单张截图高度（默认 900）

【安全限制与预期行为】
  - 严格只读：仅以只读方式打开原版与 Mod JAR 及输入结构文件，绝不修改游戏目录、存档或仓库源码。
  - 零假 RGB：所有表面材质直接解包自真实 JAR PNG；未匹配到几何模型的特殊 Mod 方块会显式打印
    [FALLBACK] 并回退为真贴图简化盒或紫黑占位格，绝不静默伪造颜色。
  - 已知边界：不模拟 Oculus 光影与 Create 部分动态连通材质（CTM），不渲染 GeckoLib 动画；
    定位为开发期高频 3D 审图与排错尺子，最终外观仍以 PCL2 实机为准。
"""

import argparse
import base64
import gzip
import http.server
import io
import json
import math
import os
import shutil
import socketserver
import struct
import subprocess
import sys
import threading
import time
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

DEFAULT_MC_JAR = r"C:\Users\HAY\Desktop\.minecraft\versions\1.20.1-Forge_47.4.29\1.20.1-Forge_47.4.29.jar"
DEFAULT_MODS_DIRS = [
    r"C:\Users\HAY\Desktop\.minecraft\versions\1.20.1-Forge_47.4.29\mods",
    r"D:\MC-Modpack\dev-server\mods",
]
DEFAULT_CHROME_CANDIDATES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]

# 16-block swatch wall: good cool-gray sci-fi blocks + known MC-ARCH-005 trap blocks
SWATCH_BLOCKS = [
    # Row 1 (y=0..1): Good dark / cool-gray structural blocks
    ("minecraft:deepslate_tiles", {}, "OK: deepslate_tiles"),
    ("minecraft:polished_deepslate", {}, "OK: polished_deepslate"),
    ("minecraft:deepslate_bricks", {}, "OK: deepslate_bricks"),
    ("minecraft:black_concrete", {}, "OK: black_concrete"),
    ("create:industrial_iron_block", {}, "OK: industrial_iron"),
    ("create:cut_deepslate", {}, "OK: cut_deepslate"),
    ("create:railway_casing", {}, "OK: railway_casing"),
    ("mekanism:steel_casing", {}, "OK: mek_steel_casing"),
    # Row 2 (y=2..3): Ad Astra / Mekanism / functional / glowing / MC-ARCH-005 traps
    ("ad_astra:steel_block", {}, "OK: ad_astra_steel"),
    ("ad_astra:iron_plating", {}, "OK: iron_plating"),
    ("ad_astra:steel_plating", {}, "OK: steel_plating"),
    ("minecraft:sea_lantern", {}, "OK: sea_lantern"),
    ("create:metal_girder", {"x": "false", "z": "false", "top": "true", "bottom": "true"}, "CHECK: metal_girder"),
    ("minecraft:iron_trapdoor", {"facing": "north", "half": "bottom", "open": "true"}, "TRAP: iron_trapdoor"),
    ("create:weathered_iron_block", {}, "TRAP: weathered_iron"),
    ("minecraft:lightning_rod", {"facing": "up"}, "TRAP: lightning_rod"),
]


# =============================================================================
# 1. Minimal NBT & Structure (.nbt / .schem) Reader (zero external NBT deps)
# =============================================================================

def read_nbt_file(path: str) -> dict:
    raw = Path(path).read_bytes()
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    bio = io.BytesIO(raw)

    def rd(fmt: str):
        sz = struct.calcsize(">" + fmt)
        return struct.unpack(">" + fmt, bio.read(sz))[0]

    def rd_str() -> str:
        n = rd("H")
        return bio.read(n).decode("utf-8", "replace")

    def rd_tag(t: int):
        if t == 1:
            return rd("b")
        if t == 2:
            return rd("h")
        if t == 3:
            return rd("i")
        if t == 4:
            return rd("q")
        if t == 5:
            return rd("f")
        if t == 6:
            return rd("d")
        if t == 7:
            n = rd("i")
            return bio.read(n)
        if t == 8:
            return rd_str()
        if t == 9:
            et = rd("b")
            n = rd("i")
            return [rd_tag(et) for _ in range(n)]
        if t == 10:
            d = {}
            while True:
                nt = rd("b")
                if nt == 0:
                    break
                name = rd_str()
                d[name] = rd_tag(nt)
            return d
        if t == 11:
            n = rd("i")
            return [rd("i") for _ in range(n)]
        if t == 12:
            n = rd("i")
            return [rd("q") for _ in range(n)]
        raise ValueError(f"Unknown NBT tag type: {t}")

    rt = rd("b")
    _ = rd_str()
    return rd_tag(rt)


def parse_blockstate_str(s: str):
    if "[" in s and s.endswith("]"):
        name, props_str = s[:-1].split("[", 1)
        props = {}
        for kv in props_str.split(","):
            if "=" in kv:
                k, v = kv.split("=", 1)
                props[k.strip()] = v.strip()
        return name.strip(), props
    return s.strip(), {}


def load_structure(path: str):
    """Returns (blocks_dict[(x,y,z)] -> (block_id, props_dict), (sx, sy, sz))."""
    data = read_nbt_file(path)
    blocks = {}

    # Vanilla Structure .nbt format
    if "palette" in data and "blocks" in data:
        size = tuple(int(v) for v in data["size"])
        pal = []
        for entry in data["palette"]:
            name = entry["Name"]
            props = {k: str(v) for k, v in entry.get("Properties", {}).items()}
            pal.append((name, props))
        for b in data["blocks"]:
            x, y, z = (int(v) for v in b["pos"])
            st = int(b["state"])
            name, props = pal[st]
            if name in ("minecraft:air", "minecraft:cave_air", "minecraft:void_air", "minecraft:structure_void"):
                continue
            be_nbt = b.get("nbt")
            if isinstance(be_nbt, dict) and isinstance(be_nbt.get("camo"), dict):
                camo_st = be_nbt["camo"].get("state")
                if isinstance(camo_st, dict) and "Name" in camo_st:
                    props = dict(props)
                    props["_camo"] = str(camo_st["Name"])
            blocks[(x, y, z)] = (name, props)
        return blocks, size

    # Sponge Schematic v2 / v3 (.schem)
    root = data.get("Schematic", data)
    if "Palette" in root and "BlockData" in root:
        w = int(root["Width"])
        h = int(root["Height"])
        l = int(root["Length"])
        inv_pal = {}
        for k, idx in root["Palette"].items():
            inv_pal[int(idx)] = parse_blockstate_str(k)
        bdata = root["BlockData"]
        i = 0
        idx_pos = 0
        n_bytes = len(bdata)
        while i < n_bytes:
            val = 0
            shift = 0
            while True:
                byte = bdata[i]
                i += 1
                val |= (byte & 0x7F) << shift
                if not (byte & 0x80):
                    break
                shift += 7
            name, props = inv_pal.get(val, ("minecraft:air", {}))
            if name not in ("minecraft:air", "minecraft:cave_air", "minecraft:void_air", "minecraft:structure_void"):
                y = idx_pos // (w * l)
                rem = idx_pos % (w * l)
                z = rem // w
                x = rem % w
                blocks[(x, y, z)] = (name, props)
            idx_pos += 1
        return blocks, (w, h, l)

    raise ValueError(f"Unsupported structure format in {path}")


def build_swatch_structure():
    """Builds a 2-tier 16-block showcase wall with spacing so each block & trap is clearly visible."""
    blocks = {}
    # Floor plinth (dark neutral stone border for grounding, 1 block below)
    # 8 columns * 2 spacing = 17 wide, depth 5
    for x in range(17):
        for z in range(5):
            blocks[(x, 0, z)] = ("minecraft:smooth_stone", {})

    # Back reference wall behind blocks (z=3) so cutout holes like iron_trapdoor / metal_girder pop immediately
    for x in range(17):
        for y in range(1, 5):
            blocks[(x, y, 3)] = ("minecraft:black_concrete", {})

    # Place 16 swatch blocks in 2 rows of 8 at z=1 (spaced by 2 on X, y=1 and y=3)
    for idx, (bid, props, _label) in enumerate(SWATCH_BLOCKS):
        row = idx // 8
        col = idx % 8
        x = 1 + col * 2
        y = 1 if row == 0 else 3
        blocks[(x, y, 1)] = (bid, dict(props))
        # For non-solid / trapdoor / girder / lightning_rod also place a 2nd block next to or above? Keep 1 clear specimen per slot.

    return blocks, (17, 5, 5)


# =============================================================================
# 2. Real JAR Asset Loader (blockstates, models, PNG textures)
# =============================================================================

class JarAssetIndex:
    def __init__(self, mc_jar: str, mods_dir: str, extra_asset_dirs=None):
        self.zips = []
        self.file_map = {}  # 'assets/...' -> (ZipFile, entry_name)
        self.extra_dirs = [Path(d) for d in (extra_asset_dirs or []) if Path(d).is_dir()]
        self.json_cache = {}
        self.img_cache = {}

        jar_paths = []
        if mc_jar and os.path.isfile(mc_jar):
            jar_paths.append(mc_jar)
        if mods_dir and os.path.isdir(mods_dir):
            for fn in sorted(os.listdir(mods_dir)):
                if fn.endswith(".jar"):
                    jar_paths.append(os.path.join(mods_dir, fn))

        t0 = time.time()
        for jp in jar_paths:
            try:
                zf = zipfile.ZipFile(jp, "r")
                self.zips.append(zf)
                for name in zf.namelist():
                    if name.startswith("assets/") and (name.endswith(".json") or name.endswith(".png")):
                        # Keep first match (vanilla first, then mods); mods override only non-vanilla or explicit
                        if name not in self.file_map:
                            self.file_map[name] = (zf, name)
            except Exception:
                continue
        print(f"[ASSETS] Indexed {len(self.zips)} JARs ({len(self.file_map)} asset entries) in {time.time()-t0:.2f}s")

    def close(self):
        for zf in self.zips:
            try:
                zf.close()
            except Exception:
                pass

    def read_bytes(self, rel_path: str):
        for d in self.extra_dirs:
            p = d / rel_path
            if p.is_file():
                return p.read_bytes()
        hit = self.file_map.get(rel_path)
        if hit:
            zf, name = hit
            return zf.read(name)
        return None

    def read_json(self, rel_path: str):
        if rel_path in self.json_cache:
            return self.json_cache[rel_path]
        raw = self.read_bytes(rel_path)
        if raw is None:
            self.json_cache[rel_path] = None
            return None
        try:
            obj = json.loads(raw.decode("utf-8", "replace"))
        except Exception:
            obj = None
        self.json_cache[rel_path] = obj
        return obj

    def read_texture_image(self, tex_id: str):
        """tex_id like 'minecraft:block/deepslate_tiles' or 'create:block/industrial_iron_block'."""
        if tex_id in self.img_cache:
            return self.img_cache[tex_id]
        ns, path = split_id(tex_id)
        rel = f"assets/{ns}/textures/{path}.png"
        raw = self.read_bytes(rel)
        if raw is None:
            self.img_cache[tex_id] = None
            return None
        try:
            im = Image.open(io.BytesIO(raw)).convert("RGBA")
            # Animated strip (height > width and height % width == 0): take frame 0
            if im.height > im.width and (im.height % im.width == 0):
                im = im.crop((0, 0, im.width, im.width))
            self.img_cache[tex_id] = im
            return im
        except Exception:
            self.img_cache[tex_id] = None
            return None


def split_id(rl: str):
    if ":" in rl:
        ns, path = rl.split(":", 1)
        return ns, path
    return "minecraft", rl


# =============================================================================
# 3. MC Blockstate & Model Resolver -> Baked Quads
# =============================================================================

# Block faces -> vertex positions in [0..16] box (from=[x1,y1,z1], to=[x2,y2,z2])
# Winding order: CCW when viewed from outside
def face_quad_verts(face: str, f, t):
    x1, y1, z1 = f
    x2, y2, z2 = t
    if face == "north":  # -Z
        return [(x2, y2, z1), (x1, y2, z1), (x1, y1, z1), (x2, y1, z1)]
    if face == "south":  # +Z
        return [(x1, y2, z2), (x2, y2, z2), (x2, y1, z2), (x1, y1, z2)]
    if face == "west":   # -X
        return [(x1, y2, z1), (x1, y2, z2), (x1, y1, z2), (x1, y1, z1)]
    if face == "east":   # +X
        return [(x2, y2, z2), (x2, y2, z1), (x2, y1, z1), (x2, y1, z2)]
    if face == "up":     # +Y
        return [(x1, y2, z1), (x2, y2, z1), (x2, y2, z2), (x1, y2, z2)]
    if face == "down":   # -Y
        return [(x1, y1, z2), (x2, y1, z2), (x2, y1, z1), (x1, y1, z1)]
    return []


def default_face_uv(face: str, f, t):
    x1, y1, z1 = f
    x2, y2, z2 = t
    if face in ("north", "south"):
        return [x1, 16 - y2, x2, 16 - y1]
    if face in ("west", "east"):
        return [z1, 16 - y2, z2, 16 - y1]
    if face in ("up", "down"):
        return [x1, z1, x2, z2]
    return [0, 0, 16, 16]


def rotate_point_axis(pt, origin, axis: str, angle_deg: float):
    if abs(angle_deg) < 1e-6:
        return pt
    ox, oy, oz = origin
    x, y, z = pt[0] - ox, pt[1] - oy, pt[2] - oz
    rad = math.radians(angle_deg)
    c, s = math.cos(rad), math.sin(rad)
    if axis == "x":
        ny = y * c - z * s
        nz = y * s + z * c
        return (x + ox, ny + oy, nz + oz)
    if axis == "y":
        nx = x * c + z * s
        nz = -x * s + z * c
        return (nx + ox, y + oy, nz + oz)
    if axis == "z":
        nx = x * c - y * s
        ny = x * s + y * c
        return (nx + ox, ny + oy, z + oz)
    return pt


def apply_blockstate_rot(pt, rx: int, ry: int):
    # MC blockstate x rotates clockwise around X looking from +X (negative math angle around X)
    # MC blockstate y rotates clockwise around Y looking from +Y (negative math angle around Y)
    p = pt
    if rx:
        p = rotate_point_axis(p, (8.0, 8.0, 8.0), "x", -rx)
    if ry:
        p = rotate_point_axis(p, (8.0, 8.0, 8.0), "y", -ry)
    return p


FACE_NORMALS = {
    "north": (0, 0, -1),
    "south": (0, 0, 1),
    "west": (-1, 0, 0),
    "east": (1, 0, 0),
    "up": (0, 1, 0),
    "down": (0, -1, 0),
}


def rotate_cullface(face: str, rx: int, ry: int):
    if not face or face not in FACE_NORMALS:
        return None
    nx, ny, nz = FACE_NORMALS[face]
    p = (nx, ny, nz)
    if rx:
        p = rotate_point_axis(p, (0, 0, 0), "x", -rx)
    if ry:
        p = rotate_point_axis(p, (0, 0, 0), "y", -ry)
    rx_i, ry_i, rz_i = int(round(p[0])), int(round(p[1])), int(round(p[2]))
    for k, v in FACE_NORMALS.items():
        if v == (rx_i, ry_i, rz_i):
            return k
    return None


class ModelResolver:
    def __init__(self, assets: JarAssetIndex):
        self.assets = assets
        self.resolved_model_cache = {}
        self.state_quads_cache = {}
        self.fallbacks = {}  # block_id -> reason

    def load_merged_model(self, model_id: str, depth=0):
        if depth > 12:
            return {"textures": {}, "elements": []}
        if model_id in self.resolved_model_cache:
            return self.resolved_model_cache[model_id]

        ns, path = split_id(model_id)
        rel = f"assets/{ns}/models/{path}.json"
        raw = self.assets.read_json(rel)
        if not raw:
            res = {"textures": {}, "elements": None}
            self.resolved_model_cache[model_id] = res
            return res

        textures = {}
        elements = None
        if "parent" in raw:
            parent = self.load_merged_model(raw["parent"], depth + 1)
            textures.update(parent.get("textures", {}))
            if parent.get("elements") is not None:
                elements = parent["elements"]

        if "textures" in raw and isinstance(raw["textures"], dict):
            textures.update(raw["textures"])

        if "elements" in raw and isinstance(raw["elements"], list):
            elements = raw["elements"]

        # Forge composite model support (children sub-models)
        if elements is None and isinstance(raw.get("children"), dict):
            comp_elems = []
            for _cname, child in raw["children"].items():
                if isinstance(child, dict):
                    ctex = dict(textures)
                    ctex.update(child.get("textures", {}))
                    if "parent" in child:
                        pm = self.load_merged_model(child["parent"], depth + 1)
                        merged_t = dict(pm.get("textures", {}))
                        merged_t.update(ctex)
                        for el in (pm.get("elements") or []):
                            el_copy = json.loads(json.dumps(el))
                            el_copy["_override_textures"] = merged_t
                            comp_elems.append(el_copy)
                    elif "elements" in child:
                        for el in child["elements"]:
                            el_copy = json.loads(json.dumps(el))
                            el_copy["_override_textures"] = ctex
                            comp_elems.append(el_copy)
            if comp_elems:
                elements = comp_elems

        res = {"textures": textures, "elements": elements}
        self.resolved_model_cache[model_id] = res
        return res

    def resolve_tex_ref(self, ref: str, textures: dict):
        cur = ref
        for _ in range(8):
            if not isinstance(cur, str):
                return None
            if cur.startswith("#"):
                key = cur[1:]
                if key not in textures:
                    return None
                cur = textures[key]
            else:
                return cur
        return None

    def match_when(self, when_obj: dict, props: dict) -> bool:
        if not when_obj:
            return True
        if "OR" in when_obj:
            return any(self.match_when(sub, props) for sub in when_obj["OR"])
        if "AND" in when_obj:
            return all(self.match_when(sub, props) for sub in when_obj["AND"])
        for k, expected in when_obj.items():
            val = str(props.get(k, "")).lower()
            allowed = [s.strip().lower() for s in str(expected).split("|")]
            if val not in allowed:
                return False
        return True

    def pick_variant_models(self, block_id: str, props: dict):
        ns, name = split_id(block_id)
        bs = self.assets.read_json(f"assets/{ns}/blockstates/{name}.json")
        if not bs:
            return []

        picked = []
        if "variants" in bs and isinstance(bs["variants"], dict):
            variants = bs["variants"]
            best = None
            best_score = -1
            for vkey, vval in variants.items():
                if vkey == "":
                    score = 0
                    matched = True
                else:
                    matched = True
                    score = 0
                    for kv in vkey.split(","):
                        if "=" not in kv:
                            continue
                        k, v = kv.split("=", 1)
                        if str(props.get(k, "")).lower() != v.lower():
                            matched = False
                            break
                        score += 1
                if matched and score > best_score:
                    best_score = score
                    best = vval
            # Fallback to first variant if properties didn't match (e.g. default placement)
            if best is None and variants:
                best = next(iter(variants.values()))
            if best is not None:
                entry = best[0] if isinstance(best, list) else best
                picked.append(entry)

        if "multipart" in bs and isinstance(bs["multipart"], list):
            for part in bs["multipart"]:
                when = part.get("when")
                if self.match_when(when, props):
                    ap = part.get("apply")
                    if isinstance(ap, list):
                        picked.append(ap[0])
                    elif isinstance(ap, dict):
                        picked.append(ap)

        return picked

    def build_framed_slope_quads(self, props: dict):
        """True 45-degree wedge mesh matching FramedBlocks 9.4.3 SlopeShapes bytecode."""
        camo_id = props.get("_camo")
        tex_use = None
        if camo_id:
            cquads, _ = self.get_quads_for_state(camo_id, {})
            if cquads:
                tex_use = cquads[0][2]
        if not tex_use:
            tex_use = "framedblocks:block/framed_block"

        stype = str(props.get("type", "bottom")).lower()
        facing = str(props.get("facing", "north")).lower()
        # Base wedge in [0..16] for type=bottom, facing=north:
        # Solid back wall at z=0 (y=0..16), solid bottom at y=0 (z=0..16), sloped face from (z=0,y=16) to (z=16,y=0)
        base_faces = [
            # Sloped diagonal face (facing +Z, +Y)
            ([(0, 16, 0), (16, 16, 0), (16, 0, 16), (0, 0, 16)], [(0, 0), (1, 0), (1, 1), (0, 1)], None),
            # Back wall (north, -Z)
            ([(16, 16, 0), (0, 16, 0), (0, 0, 0), (16, 0, 0)], [(0, 0), (1, 0), (1, 1), (0, 1)], "north"),
            # Bottom face (down, -Y)
            ([(0, 0, 16), (16, 0, 16), (16, 0, 0), (0, 0, 0)], [(0, 0), (1, 0), (1, 1), (0, 1)], "down"),
            # West triangle (x=0, facing -X)
            ([(0, 16, 0), (0, 0, 16), (0, 0, 0), (0, 0, 0)], [(0, 0), (1, 1), (0, 1), (0, 1)], None),
            # East triangle (x=16, facing +X)
            ([(16, 16, 0), (16, 0, 0), (16, 0, 16), (16, 0, 16)], [(1, 0), (1, 1), (0, 1), (0, 1)], None),
        ]
        # SlopeType Z-rotation (matches SlopeShapes.lambda$makeCache$4):
        # bottom: 0 deg, top: 180 deg around Z (DOWN -> UP), horizontal: 90 deg around Z (DOWN -> WEST)
        rz = 0
        if stype == "top":
            rz = 180
        elif stype == "horizontal":
            rz = -90  # rotates DOWN (0,-1,0) -> WEST (-1,0,0) in right-handed coords!
        ry_map = {"north": 0, "east": 90, "south": 180, "west": 270}
        ry = ry_map.get(facing, 0)

        quads = []
        for pts, uvs, _cf in base_faces:
            tpts = pts
            if rz:
                tpts = [rotate_point_axis(p, (8.0, 8.0, 8.0), "z", rz) for p in tpts]
            if ry:
                tpts = [apply_blockstate_rot(p, 0, ry) for p in tpts]
            pts01 = [(p[0] / 16.0, p[1] / 16.0, p[2] / 16.0) for p in tpts]
            quads.append((pts01, uvs, tex_use, None))
        return quads, False

    def get_quads_for_state(self, block_id: str, props: dict):
        """
        Returns (quads_list, is_full_opaque_cube_hint).
        Each quad: (verts_4x3_in_0_1, uvs_4x2_in_0_1, tex_id, cullface_or_None)
        """
        key = (block_id, tuple(sorted(props.items())))
        if key in self.state_quads_cache:
            return self.state_quads_cache[key]

        if block_id == "framedblocks:framed_slope":
            res = self.build_framed_slope_quads(props)
            self.state_quads_cache[key] = res
            return res

        entries = self.pick_variant_models(block_id, props)
        quads = []
        fallback_tex = None
        is_full_box = False

        for entry in entries:
            mid = entry.get("model")
            if not mid:
                continue
            rx = int(entry.get("x", 0))
            ry = int(entry.get("y", 0))
            merged = self.load_merged_model(mid)
            textures = merged.get("textures", {})
            elements = merged.get("elements")

            if not elements:
                # Try picking any real texture from textures dict for fallback box
                for tk in ("all", "particle", "side", "front", "top", "0", "1", "texture"):
                    if tk in textures:
                        ft = self.resolve_tex_ref(textures[tk], textures)
                        if ft and self.assets.read_texture_image(ft) is not None:
                            fallback_tex = ft
                            break
                if not fallback_tex:
                    for tv in textures.values():
                        ft = self.resolve_tex_ref(tv, textures)
                        if ft and self.assets.read_texture_image(ft) is not None:
                            fallback_tex = ft
                            break
                continue

            if len(elements) == 1:
                el0 = elements[0]
                if el0.get("from") == [0, 0, 0] and el0.get("to") == [16, 16, 16] and "rotation" not in el0:
                    is_full_box = True

            for el in elements:
                f = el.get("from", [0, 0, 0])
                t = el.get("to", [16, 16, 16])
                el_rot = el.get("rotation")
                el_texs = el.get("_override_textures", textures)
                faces = el.get("faces", {})
                for fname, fdata in faces.items():
                    tex_id = self.resolve_tex_ref(fdata.get("texture", ""), el_texs)
                    if not tex_id:
                        continue
                    pts = face_quad_verts(fname, f, t)
                    if not pts:
                        continue
                    if el_rot:
                        origin = el_rot.get("origin", [8, 8, 8])
                        axis = el_rot.get("axis", "y")
                        angle = float(el_rot.get("angle", 0))
                        pts = [rotate_point_axis(p, origin, axis, angle) for p in pts]
                    pts = [apply_blockstate_rot(p, rx, ry) for p in pts]
                    pts01 = [(p[0] / 16.0, p[1] / 16.0, p[2] / 16.0) for p in pts]

                    uv = fdata.get("uv")
                    if not uv:
                        uv = default_face_uv(fname, f, t)
                    u1, v1, u2, v2 = uv[0] / 16.0, uv[1] / 16.0, uv[2] / 16.0, uv[3] / 16.0
                    # Corners matching face_quad_verts: TL, TR, BR, BL
                    uvs = [(u1, v1), (u2, v1), (u2, v2), (u1, v2)]
                    frot = int(fdata.get("rotation", 0)) // 90
                    if frot % 4:
                        s = frot % 4
                        uvs = uvs[-s:] + uvs[:-s]

                    cf = rotate_cullface(fdata.get("cullface"), rx, ry)
                    quads.append((pts01, uvs, tex_id, cf))

        if not quads:
            # Explicit fallback: try guessing texture by block name if model was custom loader
            if not fallback_tex:
                ns, name = split_id(block_id)
                for cand in (f"{ns}:block/{name}", f"{ns}:block/{name}_side", f"{ns}:block/{name}_top"):
                    if self.assets.read_texture_image(cand) is not None:
                        fallback_tex = cand
                        break
            tex_use = fallback_tex if fallback_tex else "__MISSING__"
            self.fallbacks[block_id] = f"fallback_box(tex={tex_use})"
            for fname in ("north", "south", "west", "east", "up", "down"):
                pts = face_quad_verts(fname, [0, 0, 0], [16, 16, 16])
                pts01 = [(p[0] / 16.0, p[1] / 16.0, p[2] / 16.0) for p in pts]
                uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
                quads.append((pts01, uvs, tex_use, fname))
            is_full_box = True

        res = (quads, is_full_box)
        self.state_quads_cache[key] = res
        return res


# =============================================================================
# 4. Atlas Packing & Geometry Baking
# =============================================================================

def make_missing_texture(tile=16):
    im = Image.new("RGBA", (tile, tile), (255, 0, 255, 255))
    dr = ImageDraw.Draw(im)
    h = tile // 2
    dr.rectangle([0, 0, h - 1, h - 1], fill=(20, 20, 20, 255))
    dr.rectangle([h, h, tile - 1, tile - 1], fill=(20, 20, 20, 255))
    return im


def classify_alpha(im: Image.Image) -> str:
    """Returns 'opaque', 'cutout', or 'translucent'."""
    alpha = list(im.getchannel("A").tobytes())
    mn = min(alpha)
    if mn >= 250:
        return "opaque"
    mid = sum(1 for a in alpha if 20 < a < 235)
    if mid > len(alpha) * 0.05:
        return "translucent"
    return "cutout"


def bake_mesh_and_atlas(blocks: dict, resolver: ModelResolver, assets: JarAssetIndex):
    # Step 1: Resolve all block states & determine full-opaque-cube occupancy for culling
    resolved_cells = {}
    tex_alpha_kind = {}
    used_textures = set()

    for pos, (bid, props) in blocks.items():
        quads, is_full_box = resolver.get_quads_for_state(bid, props)
        all_opaque = is_full_box
        for _pts, _uvs, tid, _cf in quads:
            used_textures.add(tid)
            if tid not in tex_alpha_kind:
                im = assets.read_texture_image(tid) if tid != "__MISSING__" else None
                tex_alpha_kind[tid] = classify_alpha(im) if im is not None else "opaque"
            if tex_alpha_kind[tid] != "opaque":
                all_opaque = False
        resolved_cells[pos] = (quads, all_opaque, bid)

    # Step 2: Pack used textures into a crisp power-of-2 atlas (32x32 tiles to support 16x and 32x textures cleanly)
    tile_sz = 32
    tex_list = sorted(used_textures)
    n_tex = max(1, len(tex_list))
    cols = max(1, int(math.ceil(math.sqrt(n_tex))))
    atlas_dim = 1
    while atlas_dim < cols * tile_sz:
        atlas_dim *= 2
    cols_fit = atlas_dim // tile_sz
    atlas = Image.new("RGBA", (atlas_dim, atlas_dim), (0, 0, 0, 0))
    uv_rect = {}
    missing_count = 0
    for idx, tid in enumerate(tex_list):
        im = assets.read_texture_image(tid) if tid != "__MISSING__" else None
        if im is None:
            im = make_missing_texture(tile_sz)
            missing_count += 1
        elif im.size != (tile_sz, tile_sz):
            im = im.resize((tile_sz, tile_sz), Image.Resampling.NEAREST)
        cx = (idx % cols_fit) * tile_sz
        cy = (idx // cols_fit) * tile_sz
        atlas.paste(im, (cx, cy))
        # Slight half-pixel inset avoids bleeding while keeping NEAREST crisp
        eps = 0.001 / atlas_dim
        uv_rect[tid] = (
            cx / atlas_dim + eps,
            cy / atlas_dim + eps,
            (cx + tile_sz) / atlas_dim - eps,
            (cy + tile_sz) / atlas_dim - eps,
        )

    # Step 3: Emit triangles (pos3, normal3, uv2, layerY1) into opaque/cutout vs translucent buffers
    opaque_verts = []
    trans_verts = []
    dir_offsets = {
        "north": (0, 0, -1),
        "south": (0, 0, 1),
        "west": (-1, 0, 0),
        "east": (1, 0, 0),
        "up": (0, 1, 0),
        "down": (0, -1, 0),
    }

    for (bx, by, bz), (quads, _all_op, _bid) in resolved_cells.items():
        for pts, uvs, tid, cf in quads:
            if cf in dir_offsets:
                dx, dy, dz = dir_offsets[cf]
                nb = resolved_cells.get((bx + dx, by + dy, bz + dz))
                if nb is not None and nb[1]:  # neighbor is full opaque cube
                    continue

            # Compute geometric face normal
            p0, p1, p2, p3 = pts
            ux, uy, uz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
            vx, vy, vz = p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]
            nx = uy * vz - uz * vy
            ny = uz * vx - ux * vz
            nz = ux * vy - uy * vx
            nl = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
            nx, ny, nz = nx / nl, ny / nl, nz / nl

            au0, av0, au1, av1 = uv_rect[tid]
            du, dv = au1 - au0, av1 - av0
            mapped_uvs = [(au0 + u * du, av0 + v * dv) for (u, v) in uvs]
            wpts = [(bx + p[0], by + p[1], bz + p[2]) for p in pts]

            buf = trans_verts if tex_alpha_kind.get(tid) == "translucent" else opaque_verts
            # Two triangles: (0,1,2) and (0,2,3)
            for vi in (0, 1, 2, 0, 2, 3):
                px, py, pz = wpts[vi]
                tu, tv = mapped_uvs[vi]
                buf.extend((px, py, pz, nx, ny, nz, tu, tv, float(by)))

    bio = io.BytesIO()
    atlas.save(bio, format="PNG", optimize=True)
    atlas_b64 = base64.b64encode(bio.getvalue()).decode("ascii")
    return atlas_b64, opaque_verts, trans_verts, len(tex_list), missing_count


# =============================================================================
# 5. Standalone Offline WebGL2 HTML Viewer Generator
# =============================================================================

HTML_TEMPLATE = r"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>Silent Horizon 3D Preview - __TITLE__</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: #14181f; font-family: "Segoe UI", system-ui, sans-serif; color: #e5ecf4; }
  canvas { display: block; width: 100vw; height: 100vh; cursor: grab; }
  canvas:active { cursor: grabbing; }
  #hud {
    position: fixed; top: 12px; left: 12px; z-index: 10;
    background: rgba(15, 20, 28, 0.86); border: 1px solid rgba(130, 160, 195, 0.28);
    border-radius: 8px; padding: 10px 12px; width: 300px; backdrop-filter: blur(6px);
    font-size: 12px; line-height: 1.5;
  }
  #hud h1 { font-size: 14px; font-weight: 600; color: #7dd3fc; margin-bottom: 4px; }
  .row { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
  button {
    background: #222c3a; color: #dce7f5; border: 1px solid #3a4c63; border-radius: 4px;
    padding: 3px 7px; font-size: 11px; cursor: pointer;
  }
  button:hover { background: #2f3f55; border-color: #7dd3fc; }
  .slider-row { margin-top: 8px; display: flex; align-items: center; gap: 8px; }
  input[type=range] { flex: 1; }
  .meta { color: #9db0c7; font-size: 11px; margin-top: 4px; }
  #label-overlay {
    position: fixed; bottom: 10px; right: 12px; z-index: 10;
    background: rgba(15, 20, 28, 0.78); padding: 4px 10px; border-radius: 4px;
    font-size: 12px; color: #cbd5e1; border: 1px solid rgba(148,163,184,0.25);
  }
</style>
</head>
<body>
<canvas id="gl"></canvas>
<div id="hud">
  <h1>__TITLE__</h1>
  <div class="meta">__META__</div>
  <div class="row">
    <button onclick="setCam('iso_ne')">东北俯视</button>
    <button onclick="setCam('iso_sw')">西南俯视</button>
    <button onclick="setCam('front')">正视(-Z)</button>
    <button onclick="setCam('back')">背视(+Z)</button>
    <button onclick="setCam('left')">左视(-X)</button>
    <button onclick="setCam('right')">右视(+X)</button>
    <button onclick="setCam('top')">顶视(+Y)</button>
    <button onclick="setCam('closeup')">近景仰视</button>
    <button onclick="toggleSky()">切换昼/夜背景</button>
  </div>
  <div class="slider-row">
    <span>Y剖面</span>
    <input id="yslice" type="range" min="0" max="__MAX_Y__" value="__MAX_Y__" />
    <span id="yslice_val">__MAX_Y__</span>
  </div>
  <div class="meta">左键旋转 · 右键/Shift平移 · 滚轮缩放（真实 JAR 贴图 &amp; 几何体，非 Oculus 光影）</div>
</div>
<div id="label-overlay">READY</div>

<script>
const SCENE = __SCENE_JSON__;
const ATLAS_B64 = "__ATLAS_B64__";

const params = new URLSearchParams(location.search);
if (params.get('hud') === '0') {
  document.getElementById('hud').style.display = 'none';
}

const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true });
if (!gl) {
  document.getElementById('label-overlay').textContent = 'WEBGL2_UNAVAILABLE';
  throw new Error('WebGL2 not available');
}

function b64ToFloat32(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}

const vsSrc = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec2 aUv;
layout(location=3) in float aLayerY;
uniform mat4 uMVP;
uniform float uMaxY;
out vec3 vNorm;
out vec2 vUv;
out float vClip;
void main() {
  vNorm = aNorm;
  vUv = aUv;
  vClip = (aLayerY <= uMaxY + 0.01) ? 1.0 : -1.0;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

const fsSrc = `#version 300 es
precision highp float;
in vec3 vNorm;
in vec2 vUv;
in float vClip;
uniform sampler2D uTex;
uniform int uCutout;
out vec4 fragColor;
void main() {
  if (vClip < 0.0) discard;
  vec4 c = texture(uTex, vUv);
  if (uCutout == 1 && c.a < 0.45) discard;
  vec3 n = normalize(vNorm);
  // Crisp MC-like directional lighting: bright top, medium N/S, slightly darker E/W, soft bottom fill
  vec3 sunDir = normalize(vec3(0.45, 0.82, 0.35));
  float ndl = max(dot(n, sunDir), 0.0);
  float hemi = 0.56 + 0.24 * (n.y * 0.5 + 0.5);
  float shade = clamp(hemi * 0.72 + ndl * 0.46, 0.42, 1.08);
  fragColor = vec4(c.rgb * shade, c.a);
}`;

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
const prog = gl.createProgram();
gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
gl.linkProgram(prog);
gl.useProgram(prog);

function makeVAO(arr) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
  const stride = 9 * 4;
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 32);
  gl.bindVertexArray(null);
  return { vao, count: arr.length / 9 };
}

const opaqueMesh = makeVAO(b64ToFloat32(SCENE.opaqueB64));
const transMesh = makeVAO(b64ToFloat32(SCENE.transB64));

// Math helpers
function mat4Persp(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0
  ]);
}
function mat4LookAt(eye, center, up) {
  let zx = eye[0]-center[0], zy = eye[1]-center[1], zz = eye[2]-center[2];
  let zl = Math.hypot(zx, zy, zz) || 1; zx/=zl; zy/=zl; zz/=zl;
  let xx = up[1]*zz - up[2]*zy, xy = up[2]*zx - up[0]*zz, xz = up[0]*zy - up[1]*zx;
  let xl = Math.hypot(xx, xy, xz) || 1; xx/=xl; xy/=xl; xz/=xl;
  let yx = zy*xz - zz*xy, yy = zz*xx - zx*xz, yz = zx*xy - zy*xx;
  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx*eye[0]+xy*eye[1]+xz*eye[2]),
    -(yx*eye[0]+yy*eye[1]+yz*eye[2]),
    -(zx*eye[0]+zy*eye[1]+zz*eye[2]),
    1
  ]);
}
function mat4Mul(a, b) {
  const o = new Float32Array(16);
  for (let i=0;i<4;i++) for (let j=0;j<4;j++) {
    o[j*4+i] = a[i]*b[j*4] + a[4+i]*b[j*4+1] + a[8+i]*b[j*4+2] + a[12+i]*b[j*4+3];
  }
  return o;
}

const cx = SCENE.center[0], cy = SCENE.center[1], cz = SCENE.center[2];
const radius = Math.max(SCENE.radius, 4.0);
let target = [cx, cy, cz];
let yaw = Math.PI * 0.25, pitch = 0.42, dist = radius * 2.15;
let maxY = SCENE.maxY;
let daySky = true;
let texReady = false;

function setCam(name) {
  target = [cx, cy, cz];
  const fit = Math.max(radius * 2.15, (SCENE.spanY || 10) * 1.48);
  if (name === 'iso_ne') { yaw = Math.PI * 0.25; pitch = 0.44; dist = fit; }
  else if (name === 'iso_sw') { yaw = -Math.PI * 0.75; pitch = 0.36; dist = fit; }
  else if (name === 'front') { yaw = -Math.PI * 0.5; pitch = 0.08; dist = fit * 1.02; }
  else if (name === 'back') { yaw = Math.PI * 0.5; pitch = 0.08; dist = fit * 1.02; }
  else if (name === 'left') { yaw = Math.PI; pitch = 0.08; dist = fit * 1.02; }
  else if (name === 'right') { yaw = 0.0; pitch = 0.08; dist = fit * 1.02; }
  else if (name === 'top') { yaw = -Math.PI * 0.5; pitch = 1.48; dist = radius * 2.15; }
  else if (name === 'closeup') { yaw = -Math.PI * 0.38; pitch = -0.10; dist = radius * 1.32; target = [cx, cy * 0.85, cz]; }
  document.getElementById('label-overlay').textContent = `VIEW: ${name.toUpperCase()} | ${SCENE.title}`;
  render();
}
function toggleSky() { daySky = !daySky; render(); }

const yslider = document.getElementById('yslice');
yslider.addEventListener('input', () => {
  maxY = parseFloat(yslider.value);
  document.getElementById('yslice_val').textContent = String(maxY);
  render();
});

// Mouse controls
let dragMode = 0, lx = 0, ly = 0;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => { dragMode = (e.button === 2 || e.shiftKey) ? 2 : 1; lx = e.clientX; ly = e.clientY; });
window.addEventListener('mouseup', () => { dragMode = 0; });
window.addEventListener('mousemove', e => {
  if (!dragMode) return;
  const dx = e.clientX - lx, dy = e.clientY - ly;
  lx = e.clientX; ly = e.clientY;
  if (dragMode === 1) {
    yaw -= dx * 0.008;
    pitch = Math.max(-1.52, Math.min(1.52, pitch + dy * 0.008));
  } else {
    const scale = dist * 0.0015;
    const rx = -Math.sin(yaw), rz = Math.cos(yaw);
    target[0] -= rx * dx * scale;
    target[2] -= rz * dx * scale;
    target[1] += dy * scale;
  }
  render();
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  dist = Math.max(2.0, Math.min(radius * 8.0, dist * (e.deltaY > 0 ? 1.12 : 0.89)));
  render();
}, { passive: false });

const uMVP = gl.getUniformLocation(prog, 'uMVP');
const uMaxY = gl.getUniformLocation(prog, 'uMaxY');
const uCutout = gl.getUniformLocation(prog, 'uCutout');

function render() {
  if (!texReady) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.floor(window.innerWidth * dpr);
  const h = Math.floor(window.innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  gl.viewport(0, 0, w, h);
  if (daySky) gl.clearColor(0.56, 0.67, 0.80, 1.0);
  else gl.clearColor(0.08, 0.10, 0.14, 1.0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);

  const eye = [
    target[0] + dist * Math.cos(pitch) * Math.cos(yaw),
    target[1] + dist * Math.sin(pitch),
    target[2] + dist * Math.cos(pitch) * Math.sin(yaw)
  ];
  const proj = mat4Persp(Math.PI / 4.2, w / Math.max(h, 1), 0.2, radius * 20);
  const view = mat4LookAt(eye, target, [0, 1, 0]);
  const mvp = mat4Mul(proj, view);
  gl.uniformMatrix4fv(uMVP, false, mvp);
  gl.uniform1f(uMaxY, maxY);

  // Pass 1: Opaque & cutout (alpha discard)
  gl.disable(gl.BLEND);
  gl.depthMask(true);
  gl.uniform1i(uCutout, 1);
  gl.bindVertexArray(opaqueMesh.vao);
  gl.drawArrays(gl.TRIANGLES, 0, opaqueMesh.count);

  // Pass 2: Translucent (stained glass, structural glass)
  if (transMesh.count > 0) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1i(uCutout, 0);
    gl.bindVertexArray(transMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, transMesh.count);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}

window.addEventListener('resize', render);

const img = new Image();
img.onload = () => {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  texReady = true;
  const initCam = params.get('cam') || (location.hash ? location.hash.slice(1) : 'iso_ne');
  if (params.get('sky') === 'dark') daySky = false;
  setCam(initCam);
  window.__PREVIEW_DONE__ = true;
};
img.src = "data:image/png;base64," + ATLAS_B64;
</script>
</body>
</html>
"""


def write_viewer_html(out_html: Path, title: str, blocks: dict, size, atlas_b64: str, opaque_verts, trans_verts, meta_text: str):
    if blocks:
        xs = [p[0] for p in blocks]
        ys = [p[1] for p in blocks]
        zs = [p[2] for p in blocks]
        min_x, max_x = min(xs), max(xs) + 1
        min_y, max_y = min(ys), max(ys) + 1
        min_z, max_z = min(zs), max(zs) + 1
    else:
        min_x = min_y = min_z = 0
        max_x, max_y, max_z = size

    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5
    cz = (min_z + max_z) * 0.5
    dx, dy, dz = max_x - min_x, max_y - min_y, max_z - min_z
    radius = math.sqrt(dx * dx + dy * dy + dz * dz) * 0.55

    op_bytes = struct.pack(f"<{len(opaque_verts)}f", *opaque_verts) if opaque_verts else b""
    tr_bytes = struct.pack(f"<{len(trans_verts)}f", *trans_verts) if trans_verts else b""

    scene = {
        "title": title,
        "center": [cx, cy, cz],
        "radius": radius,
        "spanY": dy,
        "maxY": max_y,
        "opaqueB64": base64.b64encode(op_bytes).decode("ascii"),
        "transB64": base64.b64encode(tr_bytes).decode("ascii"),
    }

    html = (
        HTML_TEMPLATE.replace("__TITLE__", title)
        .replace("__META__", meta_text)
        .replace("__MAX_Y__", str(int(max_y)))
        .replace("__SCENE_JSON__", json.dumps(scene, ensure_ascii=False))
        .replace("__ATLAS_B64__", atlas_b64)
    )
    out_html.write_text(html, encoding="utf-8", newline="\n")


# =============================================================================
# 6. 2D Real-Texture Swatch Contact Sheet PNG
# =============================================================================

def generate_swatch_card_png(out_png: Path, assets: JarAssetIndex, resolver: ModelResolver):
    cols, rows = 4, 4
    cell_w, cell_h = 260, 140
    pad = 16
    img = Image.new("RGBA", (cols * cell_w + pad * 2, rows * cell_h + pad * 2 + 44), (24, 28, 35, 255))
    dr = ImageDraw.Draw(img)
    dr.text((pad, 14), "Silent Horizon Real-JAR Texture Swatch Card (16 Blocks: Cool-Gray OK vs MC-ARCH-005 Traps)", fill=(160, 215, 255, 255))

    for idx, (bid, props, label) in enumerate(SWATCH_BLOCKS):
        r, c = idx // cols, idx % cols
        x0 = pad + c * cell_w
        y0 = pad + 44 + r * cell_h
        is_trap = label.startswith("TRAP:")
        border_col = (220, 75, 75, 255) if is_trap else (70, 95, 125, 255)
        dr.rectangle([x0, y0, x0 + cell_w - 10, y0 + cell_h - 10], fill=(35, 41, 51, 255), outline=border_col, width=2)

        quads, _ = resolver.get_quads_for_state(bid, props)
        tex_ids = []
        for _pts, _uvs, tid, _cf in quads:
            if tid not in tex_ids:
                tex_ids.append(tid)
        # Pick primary texture (prefer side/front/first real texture)
        chosen_im = None
        for tid in tex_ids:
            im = assets.read_texture_image(tid)
            if im is not None:
                chosen_im = im
                break
        if chosen_im is None:
            chosen_im = make_missing_texture(64)

        # Draw checkerboard behind swatch so alpha cutout holes (like iron_trapdoor) are unmistakable!
        tx, ty, ts = x0 + 12, y0 + 16, 80
        for yy in range(0, ts, 10):
            for xx in range(0, ts, 10):
                cc = (65, 70, 80, 255) if ((xx // 10 + yy // 10) % 2 == 0) else (45, 50, 58, 255)
                dr.rectangle([tx + xx, ty + yy, tx + xx + 9, ty + yy + 9], fill=cc)

        swatch = chosen_im.resize((ts, ts), Image.Resampling.NEAREST)
        img.alpha_composite(swatch, (tx, ty))
        dr.rectangle([tx, ty, tx + ts, ty + ts], outline=(110, 125, 145, 255), width=1)

        # Compute real average RGB of non-transparent pixels
        raw_rgba = chosen_im.tobytes()
        pxs = [(raw_rgba[i], raw_rgba[i + 1], raw_rgba[i + 2]) for i in range(0, len(raw_rgba), 4) if raw_rgba[i + 3] > 128]
        if pxs:
            ar = sum(p[0] for p in pxs) // len(pxs)
            ag = sum(p[1] for p in pxs) // len(pxs)
            ab = sum(p[2] for p in pxs) // len(pxs)
            alpha_pct = int(round(100 * len(pxs) / max(1, chosen_im.width * chosen_im.height)))
        else:
            ar = ag = ab = 0
            alpha_pct = 0

        title_col = (255, 130, 130, 255) if is_trap else (225, 235, 245, 255)
        dr.text((tx + ts + 10, ty + 2), label, fill=title_col)
        dr.text((tx + ts + 10, ty + 24), bid.split(":")[0] + ":", fill=(150, 170, 195, 255))
        dr.text((tx + ts + 10, ty + 40), bid.split(":")[1][:20], fill=(190, 205, 220, 255))
        dr.text((tx + ts + 10, ty + 62), f"RGB({ar},{ag},{ab})", fill=(170, 190, 210, 255))
        dr.text((tx + ts + 10, ty + 78), f"Opaque: {alpha_pct}%", fill=(170, 190, 210, 255))

    img.save(out_png)
    print(f"[SWATCH] Saved real-JAR 2D texture card: {out_png}")


# =============================================================================
# 7. Headless Chrome 6-View Capture & Contact Sheet Stitcher
# =============================================================================

def find_chrome(override: str = None):
    if override and os.path.isfile(override):
        return override
    for cand in DEFAULT_CHROME_CANDIDATES:
        if os.path.isfile(cand):
            return cand
    return shutil.which("chrome") or shutil.which("msedge")


def capture_6views(html_path: Path, out_dir: Path, prefix: str, chrome_exe: str, width: int, height: int):
    views = ["iso_ne", "iso_sw", "front", "right", "top", "closeup"]
    serve_dir = str(html_path.parent)
    html_name = html_path.name

    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=serve_dir, **kwargs)
        def log_message(self, format, *args):
            pass

    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    th = threading.Thread(target=httpd.serve_forever, daemon=True)
    th.start()

    shot_paths = []
    try:
        for v in views:
            out_png = out_dir / f"{prefix}_{v}.png"
            url = f"http://127.0.0.1:{port}/{html_name}?hud=0&cam={v}"
            cmd = [
                chrome_exe,
                "--headless=new",
                "--disable-gpu-sandbox",
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-webgl",
                "--ignore-gpu-blocklist",
                "--no-sandbox",
                "--hide-scrollbars",
                f"--window-size={width},{height}",
                "--virtual-time-budget=2500",
                f"--screenshot={str(out_png)}",
                url,
            ]
            proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30)
            if proc.returncode != 0 or not out_png.is_file():
                err = proc.stderr.decode("utf-8", "replace")[:400]
                raise RuntimeError(f"Chrome screenshot failed for {v}: rc={proc.returncode} {err}")
            shot_paths.append((v, out_png))
    finally:
        httpd.shutdown()
        httpd.server_close()

    # Stitch 3x2 contact sheet (each tile 640x450 -> total 1920x900)
    tw, th_sz = 640, 450
    sheet = Image.new("RGB", (tw * 3, th_sz * 2), (20, 24, 31))
    for idx, (v, sp) in enumerate(shot_paths):
        im = Image.open(sp).convert("RGB").resize((tw, th_sz), Image.Resampling.LANCZOS)
        c, r = idx % 3, idx // 3
        sheet.paste(im, (c * tw, r * th_sz))
        dr = ImageDraw.Draw(sheet)
        tag = f"{prefix} | {v.upper()}"
        box_w = max(130, len(tag) * 7 + 16)
        dr.rectangle([c * tw + 8, r * th_sz + 8, c * tw + 8 + box_w, r * th_sz + 32], fill=(15, 20, 28))
        dr.text((c * tw + 14, r * th_sz + 14), tag, fill=(125, 211, 252))

    sheet_path = out_dir / f"{prefix}_6views.png"
    sheet.save(sheet_path, optimize=True)
    print(f"[SHOTS] Saved 6-view contact sheet: {sheet_path}")
    return sheet_path, shot_paths


def main():
    ap = argparse.ArgumentParser(description="Silent Horizon Real-JAR 3D Structure Previewer")
    ap.add_argument("input", nargs="?", help="Path to .nbt or .schem structure file")
    ap.add_argument("--swatch", action="store_true", help="Render 16-block cool-gray vs trap swatch wall & 2D card")
    ap.add_argument("--out-dir", default="_mc_preview_out", help="Output directory")
    ap.add_argument("--mc-jar", default=DEFAULT_MC_JAR, help="Vanilla 1.20.1 client JAR path")
    ap.add_argument("--mods-dir", default="", help="Mods JAR directory")
    ap.add_argument("--chrome", default="", help="Chrome/Edge executable path")
    ap.add_argument("--no-shots", action="store_true", help="Skip headless Chrome 6-view screenshots")
    ap.add_argument("--width", type=int, default=1280)
    ap.add_argument("--height", type=int, default=900)
    args = ap.parse_args()

    if not args.swatch and not args.input:
        ap.error("Provide an input .nbt/.schem file or --swatch")

    mods_dir = args.mods_dir
    if not mods_dir:
        for d in DEFAULT_MODS_DIRS:
            if os.path.isdir(d):
                mods_dir = d
                break

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    repo_root = Path(__file__).resolve().parent.parent
    extra_dirs = [repo_root / "kubejs"]

    assets = JarAssetIndex(args.mc_jar, mods_dir, extra_asset_dirs=extra_dirs)
    resolver = ModelResolver(assets)

    try:
        if args.swatch:
            prefix = "swatch_16blocks"
            title = "Cold-Gray Swatch Wall (16 Blocks)"
            blocks, size = build_swatch_structure()
            generate_swatch_card_png(out_dir / "swatch_real_jar_card.png", assets, resolver)
        else:
            in_path = Path(args.input)
            prefix = in_path.stem
            title = in_path.name
            blocks, size = load_structure(str(in_path))

        t0 = time.time()
        atlas_b64, op_verts, tr_verts, n_tex, n_miss = bake_mesh_and_atlas(blocks, resolver, assets)
        distinct_blocks = len(set(b[0] for b in blocks.values()))
        meta = (
            f"Size: {size[0]}x{size[1]}x{size[2]} | Blocks: {len(blocks)} ({distinct_blocks} types) | "
            f"Quads: {(len(op_verts)+len(tr_verts))//54} | Textures: {n_tex} (missing: {n_miss}) | "
            f"Fallbacks: {len(resolver.fallbacks)}"
        )
        print(f"[BAKE] {prefix}: {meta} ({time.time()-t0:.2f}s)")
        for fb_bid, fb_reason in sorted(resolver.fallbacks.items()):
            print(f"  [FALLBACK] {fb_bid} -> {fb_reason}")

        out_html = out_dir / f"{prefix}_viewer.html"
        write_viewer_html(out_html, title, blocks, size, atlas_b64, op_verts, tr_verts, meta)
        print(f"[HTML] Interactive 360 viewer: {out_html}")

        if not args.no_shots:
            chrome_exe = find_chrome(args.chrome)
            if not chrome_exe:
                print("[WARN] Chrome/Edge not found; skipping headless screenshots.", file=sys.stderr)
            else:
                capture_6views(out_html, out_dir, prefix, chrome_exe, args.width, args.height)
    finally:
        assets.close()


if __name__ == "__main__":
    main()
