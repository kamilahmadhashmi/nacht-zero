#!/usr/bin/env python3
"""
NACHT ZERO — Project Dreadnought Asset Inspector
Reads every GLB under public/models/ directly from binary chunks and emits:
  - exact byte size, embedded image byte share, triangle count
  - material count, image count & mime types, skin bone count, animation clip list
  - flags oversized textures (>1 MB embedded images) & high material counts (>6)
Usage:
  python tools/assets/inspect-assets.py [--json out.json]
"""
import argparse
import glob
import json
import os
import struct
import sys


def inspect_glb(path: str) -> dict:
    sz = os.path.getsize(path)
    with open(path, "rb") as f:
        magic, version, total_len = struct.unpack("<III", f.read(12))
        if magic != 0x46546C67:
            raise ValueError(f"Not a valid GLB: {path}")
        chunk_len, chunk_type = struct.unpack("<II", f.read(8))
        gltf = json.loads(f.read(chunk_len))

    meshes = gltf.get("meshes", [])
    accs = gltf.get("accessors", [])
    bvs = gltf.get("bufferViews", [])
    imgs = gltf.get("images", [])
    mats = gltf.get("materials", [])
    skins = gltf.get("skins", [])
    anims = gltf.get("animations", [])

    tris = 0
    prims = 0
    has_tangents = False
    for m in meshes:
        for pr in m.get("primitives", []):
            prims += 1
            attrs = pr.get("attributes", {})
            if "TANGENT" in attrs:
                has_tangents = True
            if "indices" in pr:
                tris += accs[pr["indices"]]["count"] // 3
            elif "POSITION" in attrs:
                tris += accs[attrs["POSITION"]]["count"] // 3

    img_bytes = 0
    mimes = {}
    for im in imgs:
        mt = im.get("mimeType", "unknown")
        mimes[mt] = mimes.get(mt, 0) + 1
        if "bufferView" in im:
            img_bytes += bvs[im["bufferView"]].get("byteLength", 0)

    bones = len(skins[0].get("joints", [])) if skins else 0
    mat_names = [m.get("name", f"mat_{i}") for i, m in enumerate(mats)]
    anim_names = [a.get("name", f"anim_{i}") for i, a in enumerate(anims)]
    exts = gltf.get("extensionsUsed", [])

    flags = []
    if img_bytes > 500_000:
        flags.append("LARGE_IMAGES")
    if len(mats) > 6:
        flags.append("HIGH_MAT_COUNT")
    if sz > 1_000_000:
        flags.append("OVER_1MB")

    return {
        "file": path.replace("\\", "/"),
        "bytes": sz,
        "imageBytes": img_bytes,
        "imageSharePct": round((img_bytes / sz) * 100, 1) if sz else 0.0,
        "triangles": tris,
        "primitives": prims,
        "materials": len(mats),
        "materialNames": mat_names,
        "images": len(imgs),
        "imageMimes": mimes,
        "bones": bones,
        "animations": anim_names,
        "extensions": exts,
        "hasTangents": has_tangents,
        "flags": flags,
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default="public/models")
    ap.add_argument("--json", default="")
    args = ap.parse_args()

    files = sorted(glob.glob(os.path.join(args.root, "**", "*.glb"), recursive=True))
    if not files:
        print(f"No GLB files found under {args.root}", file=sys.stderr)
        return 1

    rows = [inspect_glb(p) for p in files]
    total_bytes = sum(r["bytes"] for r in rows)
    total_img = sum(r["imageBytes"] for r in rows)
    total_tris = sum(r["triangles"] for r in rows)

    print(f"Scanned {len(rows)} GLB assets | Total: {total_bytes/1048576:.2f} MB | Images: {total_img/1048576:.2f} MB | Tris: {total_tris:,}")
    print("-" * 98)
    print(f"{'Asset':44s} {'Size':>8s} {'Img%':>6s} {'Tris':>7s} {'Mats':>5s} {'Bones':>5s} {'Flags'}")
    print("-" * 98)
    for r in rows:
        rel = os.path.relpath(r["file"], args.root).replace("\\", "/")
        print(f"{rel:44s} {r['bytes']/1024:7.1f}K {r['imageSharePct']:5.1f}% {r['triangles']:7d} {r['materials']:5d} {r['bones']:5d} {','.join(r['flags'])}")

    if args.json:
        os.makedirs(os.path.dirname(args.json) or ".", exist_ok=True)
        with open(args.json, "w", encoding="utf-8") as f:
            json.dump({"summary": {"count": len(rows), "totalBytes": total_bytes, "imageBytes": total_img, "totalTriangles": total_tris}, "assets": rows}, f, indent=2)
        print(f"\nWrote JSON report: {args.json}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
