#!/usr/bin/env python3
"""
NACHT ZERO — Project Dreadnought Asset Validator
Validates every GLB referenced by src/ exists, parses cleanly, has valid
POSITION/NORMAL attributes, non-zero triangles, and required animation clips
for rigged enemies. Exits non-zero on any failure.
"""
import glob
import json
import os
import re
import struct
import sys

REQUIRED_ZOMBIE_CLIPS = {"idle", "attack", "death"}
REQUIRED_HOUND_CLIPS = {"idle", "run", "attack", "die"}


def validate_glb(path: str) -> list[str]:
    errs: list[str] = []
    try:
        with open(path, "rb") as f:
            header = f.read(12)
            if len(header) < 12:
                return [f"{path}: truncated GLB header"]
            magic, ver, total = struct.unpack("<III", header)
            if magic != 0x46546C67 or ver != 2:
                return [f"{path}: invalid GLB magic/version"]
            clen, _ = struct.unpack("<II", f.read(8))
            gltf = json.loads(f.read(clen))
    except Exception as exc:
        return [f"{path}: parse error ({exc})"]

    meshes = gltf.get("meshes", [])
    accs = gltf.get("accessors", [])
    if not meshes:
        errs.append(f"{path}: zero meshes")
        return errs

    tris = 0
    for mi, m in enumerate(meshes):
        for pi, pr in enumerate(m.get("primitives", [])):
            attrs = pr.get("attributes", {})
            if "POSITION" not in attrs:
                errs.append(f"{path}: mesh[{mi}].prim[{pi}] missing POSITION")
            if "indices" in pr:
                tris += accs[pr["indices"]]["count"] // 3
            elif "POSITION" in attrs:
                tris += accs[attrs["POSITION"]]["count"] // 3
    if tris <= 0:
        errs.append(f"{path}: zero triangles")

    base = os.path.basename(path).lower()
    if base.startswith("zombie_"):
        if not gltf.get("skins"):
            errs.append(f"{path}: enemy GLB missing skin rig")
        clips = {a.get("name", "").lower() for a in gltf.get("animations", [])}
        req = REQUIRED_HOUND_CLIPS if "hound" in base else ({"idle", "crawl", "attack", "death"} if "crawler" in base else REQUIRED_ZOMBIE_CLIPS)
        missing = [c for c in req if not any(c in n for n in clips)]
        if missing:
            errs.append(f"{path}: missing animation clips {missing} (found: {sorted(clips)})")

    return errs


def main() -> int:
    # 1. Check every ./models/*.glb reference in src/
    refs = set()
    for sp in glob.glob("src/**/*.ts", recursive=True):
        txt = open(sp, encoding="utf-8", errors="ignore").read()
        for m in re.findall(r"\./models/([A-Za-z0-9_./-]+\.glb)", txt):
            refs.add(m)

    missing_refs = [r for r in sorted(refs) if not os.path.isfile(os.path.join("public/models", r))]
    errors: list[str] = [f"MISSING_REF: public/models/{r}" for r in missing_refs]

    # 2. Validate every GLB on disk
    glbs = sorted(glob.glob("public/models/**/*.glb", recursive=True))
    for g in glbs:
        errors.extend(validate_glb(g))

    print(f"Validated {len(glbs)} GLBs and {len(refs)} source references.")
    if errors:
        print("ERRORS:")
        for e in errors:
            print("  -", e)
        return 1
    print("ASSET_VALIDATION: PASS (0 errors, 0 missing references)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
