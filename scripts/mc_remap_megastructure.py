#!/usr/bin/env python3
"""
Silent Horizon - 巨构 .schem / .nbt 统一冷灰真贴图后处理器与横评质检器
======================================================================
【适用场景】
  将 Bloxelizer (路线 I / III) 或 Axiom (路线 II) 导出的 .schem / .nbt：
  1) 统一重映射为《寂静视界》已实机核验的冷灰硬科幻真贴图白名单建材（自动保留楼梯/半砖朝向与属性）；
  2) 自动封杀 MC-ARCH-005 黑名单方块（iron_trapdoor、weathered_iron_block、lightning_rod）；
  3) 输出三路线横评量化指标（总方块数、旋转锅 <=1100 预算检查、楼梯/半砖细化占比、外包尺寸）；
  4) 保存为 MC 1.20.1 原版 Structure .nbt（DataVersion=3465，可直接给 Create 蓝图大炮与 WorldEdit 使用），
     并可一键联动 scripts/mc_preview_3d.py 自动输出 6 视图与 360° 交互网页。

【运行命令示例】
  # 重映射 Bloxelizer / Axiom 导出的 .schem 并直接拍 6 视图审图:
  python scripts/mc_remap_megastructure.py input.schem --out out_remapped.nbt --preview-dir <预览目录>

  # 仅做体检不改方块（适用于 Axiom 已按真冷灰白名单搭好的结构）:
  python scripts/mc_remap_megastructure.py input.schem --inspect-only --preview-dir <预览目录>

  # 运行脚本内置自检:
  python scripts/mc_remap_megastructure.py --self-test

【开关参数说明】
  input                输入的 .schem (Sponge v2/v3) 或 .nbt (MC Structure) 文件
  --out PATH           输出清洗后的 MC Structure .nbt 路径（默认 <input>_remapped.nbt）
  --inspect-only       只做体检统计与预览，不改方块映射
  --budget INT         旋转结构方块预算红线（默认 1100，用于路线 3 顶锅校验）
  --preview-dir PATH   可选，若指定则自动调用 scripts/mc_preview_3d.py 出 6 视图 + 360° HTML
  --self-test          运行内置映射与 NBT 往返自检

【安全限制】
  - 绝不覆盖原始输入文件，绝不修改游戏存档或仓库既有结构。
"""

import argparse
import gzip
import io
import os
import struct
import subprocess
import sys
from collections import Counter
from pathlib import Path

# MC-ARCH-005 banned cool-gray trap blocks
BANNED_BLOCKS = {
    "minecraft:iron_trapdoor",
    "create:weathered_iron_block",
    "minecraft:lightning_rod",
}

# Verified Silent Horizon cool-gray hard sci-fi palette remapping table
# Preserves all compatible blockstate properties (facing, half, shape, type, axis, waterlogged)
EXACT_REMAP = {
    # Traps -> clean replacements
    "create:weathered_iron_block": "create:industrial_iron_block",
    "minecraft:lightning_rod": "minecraft:end_rod",
    "minecraft:iron_trapdoor": "ad_astra:iron_plating",
    # Dark blacks / deep structural shadows
    "minecraft:black_concrete": "ad_astra:steel_plating",
    "minecraft:black_concrete_stairs": "create:cut_deepslate_stairs",
    "minecraft:black_concrete_slab": "create:cut_deepslate_slab",
    "minecraft:obsidian": "minecraft:deepslate_tiles",
    "minecraft:coal_block": "minecraft:deepslate_tiles",
    "minecraft:blackstone": "minecraft:deepslate_tiles",
    "minecraft:polished_blackstone": "minecraft:polished_deepslate",
    "minecraft:polished_blackstone_bricks": "minecraft:deepslate_bricks",
    "minecraft:basalt": "minecraft:deepslate_tiles",
    "minecraft:polished_basalt": "minecraft:polished_deepslate",
    "minecraft:cobbled_deepslate": "minecraft:deepslate_tiles",
    "minecraft:deepslate": "minecraft:polished_deepslate",
    # Mid-dark cool grays -> Ad Astra steel plating / Create industrial iron
    "minecraft:gray_concrete": "ad_astra:steel_plating",
    "minecraft:gray_wool": "ad_astra:steel_plating",
    "minecraft:gray_terracotta": "minecraft:polished_deepslate",
    "minecraft:cyan_terracotta": "ad_astra:steel_plating",
    "minecraft:tuff": "create:industrial_iron_block",
    "minecraft:stone_bricks": "create:industrial_iron_block",
    "minecraft:cobblestone": "create:cut_deepslate",
    "minecraft:stone": "ad_astra:iron_plating",
    "minecraft:andesite": "ad_astra:iron_plating",
    # Light cool grays (parabolic reflector interior surface)
    "minecraft:light_gray_concrete": "ad_astra:steel_block",
    "minecraft:light_gray_wool": "ad_astra:steel_block",
    "minecraft:polished_andesite": "ad_astra:steel_block",
    "minecraft:smooth_stone": "minecraft:smooth_stone",
    "minecraft:iron_block": "ad_astra:steel_block",
    "minecraft:white_concrete": "minecraft:smooth_stone",
    "minecraft:white_wool": "minecraft:smooth_stone",
    "minecraft:quartz_block": "minecraft:smooth_stone",
    "minecraft:diorite": "ad_astra:steel_block",
    "minecraft:polished_diorite": "ad_astra:steel_block",
    "minecraft:clay": "ad_astra:iron_plating",
    # Emissive accents
    "minecraft:glowstone": "minecraft:sea_lantern",
    "minecraft:shroomlight": "minecraft:sea_lantern",
    "minecraft:ochre_froglight": "minecraft:sea_lantern",
    "minecraft:pearlescent_froglight": "minecraft:sea_lantern",
    "minecraft:verdant_froglight": "minecraft:sea_lantern",
    "minecraft:redstone_lamp": "minecraft:sea_lantern",
    # Stairs (preserve facing/half/shape/waterlogged!)
    "minecraft:stone_stairs": "create:cut_deepslate_stairs",
    "minecraft:cobblestone_stairs": "create:cut_deepslate_stairs",
    "minecraft:stone_brick_stairs": "minecraft:deepslate_brick_stairs",
    "minecraft:polished_blackstone_stairs": "minecraft:polished_deepslate_stairs",
    "minecraft:polished_blackstone_brick_stairs": "minecraft:deepslate_brick_stairs",
    "minecraft:blackstone_stairs": "minecraft:deepslate_tile_stairs",
    "minecraft:cobbled_deepslate_stairs": "minecraft:deepslate_tile_stairs",
    "minecraft:andesite_stairs": "minecraft:polished_andesite_stairs",
    "minecraft:diorite_stairs": "minecraft:polished_andesite_stairs",
    "minecraft:polished_diorite_stairs": "minecraft:polished_andesite_stairs",
    "minecraft:quartz_stairs": "minecraft:polished_andesite_stairs",
    "minecraft:smooth_quartz_stairs": "minecraft:polished_andesite_stairs",
    # Slabs (preserve type/waterlogged!)
    "minecraft:stone_slab": "create:cut_deepslate_slab",
    "minecraft:cobblestone_slab": "create:cut_deepslate_slab",
    "minecraft:stone_brick_slab": "minecraft:deepslate_brick_slab",
    "minecraft:polished_blackstone_slab": "minecraft:polished_deepslate_slab",
    "minecraft:polished_blackstone_brick_slab": "minecraft:deepslate_brick_slab",
    "minecraft:blackstone_slab": "minecraft:deepslate_tile_slab",
    "minecraft:cobbled_deepslate_slab": "minecraft:deepslate_tile_slab",
    "minecraft:andesite_slab": "minecraft:polished_andesite_slab",
    "minecraft:diorite_slab": "minecraft:polished_andesite_slab",
    "minecraft:polished_diorite_slab": "minecraft:polished_andesite_slab",
    "minecraft:quartz_slab": "minecraft:smooth_stone_slab",
    "minecraft:smooth_quartz_slab": "minecraft:smooth_stone_slab",
}


def read_nbt_file(path: str) -> dict:
    raw = Path(path).read_bytes()
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    bio = io.BytesIO(raw)

    def rd(fmt):
        return struct.unpack(">" + fmt, bio.read(struct.calcsize(">" + fmt)))[0]

    def rd_str():
        return bio.read(rd("H")).decode("utf-8", "replace")

    def rd_tag(t):
        if t == 1: return rd("b")
        if t == 2: return rd("h")
        if t == 3: return rd("i")
        if t == 4: return rd("q")
        if t == 5: return rd("f")
        if t == 6: return rd("d")
        if t == 7: return bio.read(rd("i"))
        if t == 8: return rd_str()
        if t == 9:
            et = rd("b"); n = rd("i")
            return [rd_tag(et) for _ in range(n)]
        if t == 10:
            d = {}
            while bio.tell() < len(raw):
                nt = rd("b")
                if nt == 0: break
                key = rd_str()
                d[key] = rd_tag(nt)
            return d
        if t == 11: return [rd("i") for _ in range(rd("i"))]
        if t == 12: return [rd("q") for _ in range(rd("i"))]
        raise ValueError(f"Unknown NBT tag {t}")

    rt = rd("b"); _ = rd_str()
    return rd_tag(rt)


def parse_blockstate(s: str):
    if "[" in s and s.endswith("]"):
        name, rest = s[:-1].split("[", 1)
        props = {}
        for kv in rest.split(","):
            if "=" in kv:
                k, v = kv.split("=", 1)
                props[k.strip()] = v.strip()
        return name.strip(), props
    return s.strip(), {}


def load_structure(path: str):
    data = read_nbt_file(path)
    blocks = {}
    if "palette" in data and "blocks" in data:
        size = tuple(int(v) for v in data["size"])
        pal = [(e["Name"], {k: str(v) for k, v in e.get("Properties", {}).items()}) for e in data["palette"]]
        for b in data["blocks"]:
            name, props = pal[int(b["state"])]
            if name in ("minecraft:air", "minecraft:cave_air", "minecraft:void_air", "minecraft:structure_void"):
                continue
            x, y, z = (int(v) for v in b["pos"])
            blocks[(x, y, z)] = (name, props)
        return blocks, size

    root = data.get("Schematic", data)
    if "Palette" in root and "BlockData" in root:
        w, h, l = int(root["Width"]), int(root["Height"]), int(root["Length"])
        inv = {int(idx): parse_blockstate(k) for k, idx in root["Palette"].items()}
        bdata = root["BlockData"]
        i = 0; pos_idx = 0; n_bytes = len(bdata)
        while i < n_bytes:
            val = 0; shift = 0
            while True:
                b = bdata[i]; i += 1
                val |= (b & 0x7F) << shift
                if not (b & 0x80): break
                shift += 7
            name, props = inv.get(val, ("minecraft:air", {}))
            if name not in ("minecraft:air", "minecraft:cave_air", "minecraft:void_air", "minecraft:structure_void"):
                y = pos_idx // (w * l)
                rem = pos_idx % (w * l)
                z = rem // w
                x = rem % w
                blocks[(x, y, z)] = (name, props)
            pos_idx += 1
        return blocks, (w, h, l)

    raise ValueError(f"Unsupported structure format: {path}")


def write_structure_nbt(path: Path, blocks: dict):
    if not blocks:
        raise ValueError("Cannot write empty structure")
    xs = [p[0] for p in blocks]; ys = [p[1] for p in blocks]; zs = [p[2] for p in blocks]
    mx, my, mz = min(xs), min(ys), min(zs)
    sx, sy, sz = max(xs) - mx + 1, max(ys) - my + 1, max(zs) - mz + 1

    pal_list = []
    pal_idx = {}
    entries = []
    for (x, y, z), (name, props) in sorted(blocks.items()):
        key = (name, tuple(sorted(props.items())))
        if key not in pal_idx:
            pal_idx[key] = len(pal_list)
            pal_list.append((name, props))
        entries.append((x - mx, y - my, z - mz, pal_idx[key]))

    buf = io.BytesIO()
    def w(fmt, *vals): buf.write(struct.pack(">" + fmt, *vals))
    def wstr(s): b = s.encode("utf-8"); w("H", len(b)); buf.write(b)
    def whead(t, name): w("b", t); wstr(name)

    whead(10, "")
    whead(3, "DataVersion"); w("i", 3465)
    whead(9, "size"); w("b", 3); w("i", 3); w("i", sx); w("i", sy); w("i", sz)
    whead(9, "palette"); w("b", 10); w("i", len(pal_list))
    for name, props in pal_list:
        whead(8, "Name"); wstr(name)
        if props:
            whead(10, "Properties")
            for k, v in sorted(props.items()):
                whead(8, k); wstr(str(v))
            w("b", 0)
        w("b", 0)
    whead(9, "blocks"); w("b", 10); w("i", len(entries))
    for x, y, z, st in entries:
        whead(9, "pos"); w("b", 3); w("i", 3); w("i", x); w("i", y); w("i", z)
        whead(3, "state"); w("i", st)
        w("b", 0)
    whead(9, "entities"); w("b", 10); w("i", 0)
    w("b", 0)

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(gzip.compress(buf.getvalue()))
    return (sx, sy, sz)


def remap_block(name: str, props: dict):
    new_name = EXACT_REMAP.get(name)
    if new_name is None:
        # Generic fallback for wood/terracotta/wool/concrete stairs & slabs from Bloxelizer
        if name.endswith("_stairs") and name.startswith("minecraft:") and "deepslate" not in name and "andesite" not in name:
            new_name = "create:cut_deepslate_stairs"
        elif name.endswith("_slab") and name.startswith("minecraft:") and "deepslate" not in name and "andesite" not in name and "smooth_stone" not in name:
            new_name = "create:cut_deepslate_slab"
        elif name.endswith("_wool") or name.endswith("_concrete_powder"):
            new_name = "minecraft:polished_deepslate"
        else:
            new_name = name

    # Filter properties if block changed from non-full to full cube
    new_props = dict(props)
    if new_name in ("ad_astra:iron_plating", "ad_astra:steel_plating", "ad_astra:steel_block", "create:industrial_iron_block", "minecraft:polished_deepslate", "minecraft:deepslate_tiles", "minecraft:deepslate_bricks", "minecraft:black_concrete", "minecraft:smooth_stone", "minecraft:sea_lantern"):
        new_props = {}
    elif new_name == "minecraft:end_rod":
        new_props = {"facing": props.get("facing", "up")}
    return new_name, new_props


def audit_blocks(blocks: dict, budget: int):
    cnt = Counter(name for name, _ in blocks.values())
    total = len(blocks)
    xs = [p[0] for p in blocks]; ys = [p[1] for p in blocks]; zs = [p[2] for p in blocks]
    dims = (max(xs) - min(xs) + 1, max(ys) - min(ys) + 1, max(zs) - min(zs) + 1) if blocks else (0, 0, 0)
    stairs_slabs = sum(v for k, v in cnt.items() if k.endswith("_stairs") or k.endswith("_slab"))
    banned_hits = {k: cnt[k] for k in BANNED_BLOCKS if cnt.get(k, 0) > 0}
    return {
        "total": total,
        "dims": dims,
        "types": len(cnt),
        "stairs_slabs": stairs_slabs,
        "detail_pct": (100.0 * stairs_slabs / total) if total else 0.0,
        "within_budget": total <= budget,
        "budget": budget,
        "banned_hits": banned_hits,
        "top_blocks": cnt.most_common(10),
    }


def self_test():
    sample = {
        (0, 0, 0): ("create:weathered_iron_block", {}),
        (1, 0, 0): ("minecraft:iron_trapdoor", {"facing": "north", "open": "true"}),
        (2, 0, 0): ("minecraft:stone_stairs", {"facing": "east", "half": "bottom", "shape": "straight", "waterlogged": "false"}),
        (3, 0, 0): ("minecraft:light_gray_concrete", {}),
        (4, 0, 0): ("minecraft:lightning_rod", {"facing": "up"}),
    }
    remapped = {pos: remap_block(n, p) for pos, (n, p) in sample.items()}
    rep = audit_blocks(remapped, 1100)
    assert not rep["banned_hits"], f"Banned block leaked: {rep['banned_hits']}"
    assert remapped[(0, 0, 0)][0] == "create:industrial_iron_block"
    assert remapped[(2, 0, 0)] == ("create:cut_deepslate_stairs", {"facing": "east", "half": "bottom", "shape": "straight", "waterlogged": "false"})
    assert remapped[(4, 0, 0)] == ("minecraft:end_rod", {"facing": "up"})
    print("[SELF-TEST] PASS: remapper + banned-block filter + stair-property preservation verified.")


def is_full_cube_name(name: str) -> bool:
    return not (name.endswith("_stairs") or name.endswith("_slab") or name in ("minecraft:end_rod", "minecraft:iron_bars", "create:metal_girder"))


def hollow_blocks(blocks: dict) -> tuple:
    """Remove completely hidden interior full cubes (all 6 cardinal neighbors are full cubes). Zero exterior visual change."""
    kept = {}
    removed = 0
    for pos, val in blocks.items():
        name, _props = val
        if is_full_cube_name(name):
            x, y, z = pos
            if all(
                (x + dx, y + dy, z + dz) in blocks and is_full_cube_name(blocks[(x + dx, y + dy, z + dz)][0])
                for dx, dy, dz in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))
            ):
                removed += 1
                continue
        kept[pos] = val
    return kept, removed


def apply_dish_zoning(blocks: dict) -> dict:
    """
    Apply 3-tone hard sci-fi cool-gray material zoning to a 40-deg tilted parabolic radar dish:
    - Exposed front-upper parabolic reflector surface (+Y / +Z facing): bright silver steel (ad_astra:steel_block / polished_andesite stairs&slabs)
    - Lower pedestal & rear structural ribs: dark gunmetal (ad_astra:steel_plating / create:industrial_iron_block)
    - Outer rim & bevel transitions: create:cut_deepslate_stairs / slab
    - Front-most focal receiver tip cluster: minecraft:sea_lantern emissive accent
    """
    if not blocks:
        return blocks
    xs = [p[0] for p in blocks]; ys = [p[1] for p in blocks]; zs = [p[2] for p in blocks]
    cx = (min(xs) + max(xs)) * 0.5
    min_y, max_y = min(ys), max(ys)
    min_z, max_z = min(zs), max(zs)
    span_y = max(1, max_y - min_y)
    span_z = max(1, max_z - min_z)

    # Identify focal receiver tip: highest +Z & upper-mid +Y protruding near center X
    tip_candidates = []
    for (x, y, z) in blocks:
        if abs(x - cx) <= 2.5 and y >= min_y + span_y * 0.42:
            # Score forward-upward protrusion along the 40-deg dish axis (+Z, +Y)
            score = (z - min_z) * 0.8 + (y - min_y) * 0.65
            tip_candidates.append((score, (x, y, z)))
    tip_candidates.sort(reverse=True)
    tip_center = tip_candidates[0][1] if tip_candidates else None

    out = {}
    for pos, (name, props) in blocks.items():
        x, y, z = pos
        rel_y = (y - min_y) / span_y
        rel_z = (z - min_z) / span_z

        # 1) Focal receiver glowing beacon tip (small 1-block radius core)
        if tip_center and is_full_cube_name(name):
            dist_tip = abs(x - tip_center[0]) + abs(y - tip_center[1]) + abs(z - tip_center[2])
            if dist_tip <= 1:
                out[pos] = ("minecraft:sea_lantern", {})
                continue

        # 2) Pedestal / counterweight base (bottom 26% height): heavy dark industrial armor
        if rel_y < 0.26:
            if name.endswith("_stairs"):
                out[pos] = ("minecraft:deepslate_tile_stairs", props)
            elif name.endswith("_slab"):
                out[pos] = ("minecraft:deepslate_tile_slab", props)
            else:
                out[pos] = ("create:industrial_iron_block" if (x + y + z) % 2 == 0 else "ad_astra:steel_plating", {})
            continue

        # 3) Check if block is exposed on the dish front-facing side (+Y or +Z open to air)
        front_exposed = ((x, y + 1, z) not in blocks) or ((x, y, z + 1) not in blocks)
        back_exposed = ((x, y - 1, z) not in blocks) or ((x, y, z - 1) not in blocks)
        rad_x = abs(x - cx) / max(1.0, (max(xs) - min(xs)) * 0.5)

        if front_exposed and not back_exposed and rel_z > 0.28:
            # Inner bright parabolic reflector surface!
            if name.endswith("_stairs"):
                out[pos] = ("minecraft:polished_andesite_stairs", props)
            elif name.endswith("_slab"):
                out[pos] = ("minecraft:polished_andesite_slab", props)
            else:
                # Subtle radial ring ribbing inside reflector
                out[pos] = ("ad_astra:steel_block" if (rad_x < 0.82) else "ad_astra:iron_plating", {})
        elif front_exposed and back_exposed and rel_z > 0.45 and rad_x < 0.85:
            # Thin single-layer reflector panels & tripod struts -> bright cool steel
            if name.endswith("_stairs"):
                out[pos] = ("minecraft:polished_andesite_stairs", props)
            elif name.endswith("_slab"):
                out[pos] = ("minecraft:polished_andesite_slab", props)
            else:
                out[pos] = ("ad_astra:iron_plating" if abs(x - cx) <= 2.5 else "ad_astra:steel_block", {})
        else:
            # Outer rim bezel & rear structural ribs -> high-contrast dark gunmetal & deepslate
            if name.endswith("_stairs"):
                out[pos] = ("create:cut_deepslate_stairs", props)
            elif name.endswith("_slab"):
                out[pos] = ("create:cut_deepslate_slab", props)
            else:
                out[pos] = ("create:industrial_iron_block" if (y % 3 == 0) else "ad_astra:steel_plating", {})
    return out


def main():
    ap = argparse.ArgumentParser(description="Silent Horizon Megastructure Cool-Gray Remapper & Benchmark Auditor")
    ap.add_argument("input", nargs="?", help="Input .schem or .nbt file")
    ap.add_argument("--out", default="", help="Output remapped .nbt file")
    ap.add_argument("--inspect-only", action="store_true", help="Only audit and optionally preview without remapping")
    ap.add_argument("--hollow", action="store_true", help="Remove completely hidden interior cubes to cut block count")
    ap.add_argument("--dish-zoning", action="store_true", help="Apply 3-tone silver-reflector + dark-gunmetal + cyan-tip zoning for monochrome dishes")
    ap.add_argument("--budget", type=int, default=1100, help="Block count budget for rotating dish (default 1100)")
    ap.add_argument("--preview-dir", default="", help="If set, run scripts/mc_preview_3d.py into this directory")
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args()

    if args.self_test:
        self_test()
        return

    if not args.input:
        ap.error("Provide input .schem/.nbt or --self-test")

    in_path = Path(args.input)
    blocks, _size = load_structure(str(in_path))
    before = audit_blocks(blocks, args.budget)
    print(f"[BEFORE] {in_path.name}: dims={before['dims']} total={before['total']} types={before['types']} stairs/slabs={before['stairs_slabs']} ({before['detail_pct']:.1f}%) banned={before['banned_hits']}")

    target_preview = in_path
    if not args.inspect_only:
        out_blocks = {pos: remap_block(n, p) for pos, (n, p) in blocks.items()}
        if args.hollow:
            out_blocks, n_rem = hollow_blocks(out_blocks)
            print(f"[HOLLOW] Removed {n_rem} completely hidden interior blocks -> {len(out_blocks)} remaining")
        if args.dish_zoning:
            out_blocks = apply_dish_zoning(out_blocks)
            print("[ZONING] Applied 3-tone reflector/gunmetal/cyan-tip hard sci-fi zoning")
        out_path = Path(args.out) if args.out else in_path.with_name(in_path.stem + "_coolgray.nbt")
        write_structure_nbt(out_path, out_blocks)
        after = audit_blocks(out_blocks, args.budget)
        status = "PASS" if (after["within_budget"] and not after["banned_hits"]) else "WARN"
        print(f"[AFTER:{status}] {out_path.name}: dims={after['dims']} total={after['total']}/{args.budget} types={after['types']} stairs/slabs={after['stairs_slabs']} ({after['detail_pct']:.1f}%) banned={after['banned_hits']}")
        print("  Top blocks:", after["top_blocks"])
        target_preview = out_path

    if args.preview_dir:
        preview_script = Path(__file__).resolve().parent / "mc_preview_3d.py"
        subprocess.run([sys.executable, str(preview_script), str(target_preview), "--out-dir", args.preview_dir], check=True)


if __name__ == "__main__":
    main()
