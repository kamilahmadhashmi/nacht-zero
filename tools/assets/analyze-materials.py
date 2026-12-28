#!/usr/bin/env python3
"""
NACHT ZERO — Material & Texture Budget Analyzer
Reports material duplication, unshared texture overhead, and worst offenders
across weapons, enemies, and environment props.
"""
import glob
import json
import os
import struct


def main() -> int:
    groups = {"enemies": [], "weapons": [], "props": [], "operator": []}
    for p in sorted(glob.glob("public/models/**/*.glb", recursive=True)):
        rel = os.path.relpath(p, "public/models").replace("\\", "/")
        with open(p, "rb") as f:
            f.read(12)
            cl, _ = struct.unpack("<II", f.read(8))
            g = json.loads(f.read(cl))
        mats = g.get("materials", [])
        imgs = g.get("images", [])
        bvs = g.get("bufferViews", [])
        img_kb = sum(bvs[i["bufferView"]].get("byteLength", 0) for i in imgs if "bufferView" in i) / 1024
        entry = (rel, len(mats), len(imgs), img_kb, sum(len(m.get("primitives", [])) for m in g.get("meshes", [])))
        if rel.startswith("zombie_"):
            groups["enemies"].append(entry)
        elif rel.startswith("props/"):
            groups["props"].append(entry)
        elif "operator" in rel:
            groups["operator"].append(entry)
        else:
            groups["weapons"].append(entry)

    for grp, items in groups.items():
        if not items:
            continue
        print(f"\n=== {grp.upper()} ({len(items)} assets) ===")
        for rel, nm, ni, ikb, np in sorted(items, key=lambda x: (-x[1], -x[3])):
            print(f"  {rel:34s} mats={nm:2d} prims={np:2d} imgs={ni:2d} img={ikb:7.1f} KB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
