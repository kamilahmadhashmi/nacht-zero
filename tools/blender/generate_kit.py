"""
NACHT ZERO — Project Dreadnought Blender 4.2 Modular Kit Generator
Generates beveled, thickness-modeled, UV-unwrapped PBR architectural/industrial/railway/medical GLBs
directly from official Blender Python API (bpy) with zero external paid assets.

Usage:
  blender --background --python tools/blender/generate_kit.py -- public/models/kit
"""
import math
import os
import sys
import bpy
import bmesh


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, color, roughness=0.58, metallic=0.65, emission=None, em_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and em_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = em_strength
    return mat


def add_box(name, size, loc, mat, bevel=0.015, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    return obj


def add_cyl(name, r, depth, loc, mat, segs=16, rot=(0, 0, 0), bevel=0.006):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=r, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 1
        mod.limit_method = "ANGLE"
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(mat)
    return obj


def join_by_material():
    """Joins mesh objects sharing the same material so each GLB exports with minimal draw calls."""
    by_mat = {}
    for obj in list(bpy.data.objects):
        if obj.type != "MESH" or not obj.data.materials:
            continue
        mat = obj.data.materials[0]
        by_mat.setdefault(mat.name, []).append(obj)
    for mat_name, objs in by_mat.items():
        if len(objs) < 2:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        objs[0].name = f"Merged_{mat_name}"


def export_selected(out_path):
    join_by_material()
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        # Python builders already author in Three.js Y-up coordinates (X right, Y up, Z forward)!
        export_yup=False,
        export_apply=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=True,
    )
    print(f"EXPORTED: {out_path} ({os.path.getsize(out_path):,} bytes)")


def build_decon_arch(out_dir):
    clear_scene()
    steel = make_pbr_mat("DeconSteel", (0.20, 0.23, 0.24), roughness=0.46, metallic=0.82)
    hazard = make_pbr_mat("DeconHazard", (0.58, 0.36, 0.08), roughness=0.62, metallic=0.25)
    chrome = make_pbr_mat("DeconPipe", (0.48, 0.52, 0.53), roughness=0.32, metallic=0.92)
    lamp = make_pbr_mat("DeconLamp", (0.15, 0.45, 0.38), roughness=0.3, metallic=0.1, emission=(0.25, 0.85, 0.68), em_strength=1.8)

    # Wide chamfered twin steel portals + base gussets + top header housing
    for sx in (-1.38, 1.38):
        add_box(f"Post_{sx}", (0.26, 2.86, 0.52), (sx, 1.43, 0), steel, bevel=0.02)
        add_box(f"Base_{sx}", (0.38, 0.16, 0.68), (sx, 0.08, 0), hazard, bevel=0.015)
        add_cyl(f"Manifold_{sx}", 0.045, 2.35, (sx * 0.84, 1.28, 0.0), chrome, segs=12, rot=(math.pi / 2, 0, 0))
        # Dual horizontal spray nozzles angled inward
        for ny in (0.75, 1.25, 1.75, 2.2):
            add_cyl(f"Noz_{sx}_{ny}", 0.028, 0.12, (sx * 0.78, ny, 0.0), chrome, segs=8, rot=(0, math.pi / 2, 0), bevel=0.0)
        # Pressure valve flange box
        add_box(f"ValveBox_{sx}", (0.16, 0.28, 0.22), (sx * 0.96, 1.35, 0.28), steel, bevel=0.01)

    # Overhead beveled header + recessed surgical wash fixture + top pipe bridge
    add_box("HeaderMain", (3.06, 0.42, 0.58), (0, 2.86, 0), steel, bevel=0.025)
    add_box("HeaderTrim", (2.88, 0.08, 0.62), (0, 2.66, 0), hazard, bevel=0.01)
    add_box("WashLens", (1.65, 0.06, 0.18), (0, 2.62, 0), lamp, bevel=0.005)
    add_cyl("PipeBridge", 0.055, 2.55, (0, 3.16, 0), chrome, segs=12, rot=(0, math.pi / 2, 0))
    # Overhead downward shower nozzle bar
    for nx in (-0.8, -0.28, 0.28, 0.8):
        add_cyl(f"TopNoz_{nx}", 0.032, 0.14, (nx, 2.56, 0.14), chrome, segs=10, rot=(math.pi / 2, 0, 0), bevel=0.0)

    # Slotted drainage grate recessed along floor threshold
    add_box("DrainFrame", (2.52, 0.04, 0.46), (0, 0.02, 0), steel, bevel=0.006)

    export_selected(os.path.join(out_dir, "kit_decon_arch.glb"))


def build_transformer(out_dir):
    clear_scene()
    body = make_pbr_mat("TxBody", (0.16, 0.19, 0.18), roughness=0.58, metallic=0.72)
    steel = make_pbr_mat("TxSteel", (0.28, 0.30, 0.31), roughness=0.44, metallic=0.85)
    ceramic = make_pbr_mat("TxCeramic", (0.36, 0.22, 0.16), roughness=0.22, metallic=0.05)
    copper = make_pbr_mat("TxCopper", (0.58, 0.33, 0.18), roughness=0.35, metallic=0.92)

    # Heavy concrete/steel skid base + main chamfered oil tank
    add_box("Skid", (1.85, 0.16, 1.32), (0, 0.08, 0), steel, bevel=0.015)
    add_box("Tank", (1.52, 1.56, 0.98), (0, 0.94, 0), body, bevel=0.03)
    add_box("LidFlange", (1.62, 0.10, 1.08), (0, 1.74, 0), steel, bevel=0.012)

    # Ribbed cooling radiator fin banks on both sides
    for side in (-1, 1):
        for i in range(6):
            fx = -0.56 + i * 0.22
            add_box(f"Fin_{side}_{i}", (0.045, 1.18, 0.26), (fx, 0.92, side * 0.62), body, bevel=0.006)
        add_cyl(f"Hdr_{side}", 0.04, 1.32, (0, 1.48, side * 0.62), steel, segs=10, rot=(0, math.pi / 2, 0))

    # Top oil conservator drum + twin angled brackets
    add_cyl("Conservator", 0.22, 1.18, (0, 2.08, -0.22), body, segs=16, rot=(0, math.pi / 2, 0))
    for bx in (-0.36, 0.36):
        add_box(f"Brk_{bx}", (0.06, 0.34, 0.18), (bx, 1.88, -0.22), steel, bevel=0.006)

    # Three stacked ribbed ceramic HV bushings with copper terminals (upright along Y!)
    for ix in (-0.42, 0.0, 0.42):
        add_cyl(f"BushBase_{ix}", 0.07, 0.12, (ix, 1.84, 0.22), steel, segs=12, rot=(math.pi / 2, 0, 0))
        for ring in range(4):
            add_cyl(f"BushRib_{ix}_{ring}", 0.095 - ring * 0.01, 0.075, (ix, 1.94 + ring * 0.08, 0.22), ceramic, segs=14, rot=(math.pi / 2, 0, 0), bevel=0.01)
        add_cyl(f"Term_{ix}", 0.025, 0.14, (ix, 2.30, 0.22), copper, segs=8, rot=(math.pi / 2, 0, 0))

    # Side flanged control junction cabinet
    add_box("CtrlBox", (0.28, 0.72, 0.48), (0.88, 0.88, 0.0), steel, bevel=0.015)

    export_selected(os.path.join(out_dir, "kit_transformer.glb"))


def build_rail_bogie(out_dir):
    clear_scene()
    iron = make_pbr_mat("BogieIron", (0.14, 0.12, 0.11), roughness=0.72, metallic=0.78)
    rim = make_pbr_mat("WheelRim", (0.34, 0.32, 0.30), roughness=0.42, metallic=0.88)
    spring = make_pbr_mat("CoilSpring", (0.26, 0.18, 0.12), roughness=0.62, metallic=0.75)

    # Dual steel axles + flanged railway wheels (standard gauge ~1.435m)
    for ax_x in (-0.82, 0.82):
        add_cyl(f"Axle_{ax_x}", 0.09, 2.02, (ax_x, 0.44, 0), iron, segs=14)
        for wz in (-0.74, 0.74):
            add_cyl(f"Wheel_{ax_x}_{wz}", 0.44, 0.14, (ax_x, 0.44, wz), rim, segs=22, bevel=0.012)
            flz = wz - 0.07 if wz > 0 else wz + 0.07
            add_cyl(f"Flange_{ax_x}_{wz}", 0.48, 0.04, (ax_x, 0.44, flz), rim, segs=22, bevel=0.004)
            # Axle journal box
            add_box(f"Journal_{ax_x}_{wz}", (0.28, 0.28, 0.18), (ax_x, 0.44, wz * 1.18), iron, bevel=0.014)

    # Cast steel side frames & central bolster beam
    for sz in (-0.92, 0.92):
        add_box(f"SideFrame_{sz}", (2.22, 0.22, 0.18), (0, 0.54, sz), iron, bevel=0.02)
        add_box(f"BottomTie_{sz}", (1.12, 0.12, 0.16), (0, 0.26, sz), iron, bevel=0.012)
        # Dual coil suspension springs
        for sx in (-0.18, 0.18):
            add_cyl(f"Spring_{sz}_{sx}", 0.11, 0.26, (sx, 0.39, sz), spring, segs=12, rot=(math.pi / 2, 0, 0))

    add_box("Bolster", (0.48, 0.28, 2.04), (0, 0.62, 0), iron, bevel=0.02)
    add_cyl("CenterPlate", 0.24, 0.10, (0, 0.78, 0), iron, segs=18, rot=(math.pi / 2, 0, 0))

    export_selected(os.path.join(out_dir, "kit_rail_bogie.glb"))


def build_vent_fan(out_dir):
    clear_scene()
    shroud = make_pbr_mat("FanShroud", (0.24, 0.26, 0.27), roughness=0.52, metallic=0.80)
    blade = make_pbr_mat("FanBlade", (0.16, 0.15, 0.14), roughness=0.45, metallic=0.86)
    rust = make_pbr_mat("FanRust", (0.28, 0.17, 0.12), roughness=0.76, metallic=0.55)

    # Outer square mounting flange + bolted frame
    add_box("FlangeTop", (1.62, 0.16, 0.42), (0, 0.73, 0), rust, bevel=0.014)
    add_box("FlangeBot", (1.62, 0.16, 0.42), (0, -0.73, 0), rust, bevel=0.014)
    add_box("FlangeL", (0.16, 1.32, 0.42), (-0.73, 0, 0), rust, bevel=0.014)
    add_box("FlangeR", (0.16, 1.32, 0.42), (0.73, 0, 0), rust, bevel=0.014)

    # Circular inner housing ring (hollowed cylinder)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.66, minor_radius=0.09, major_segments=24, minor_segments=10, location=(0, 0, 0))
    ring = bpy.context.active_object
    ring.name = "ShroudRing"
    for p in ring.data.polygons:
        p.use_smooth = True
    ring.data.materials.append(shroud)

    # Central motor hub + 4 radial struts
    add_cyl("Hub", 0.19, 0.34, (0, 0, 0), shroud, segs=16)
    for i in range(4):
        ang = i * (math.pi / 2) + math.pi / 4
        add_box(f"Strut_{i}", (0.05, 1.30, 0.05), (0, 0, -0.14), rust, bevel=0.005, rot=(0, 0, ang))

    # 6 angled industrial impeller blades
    for i in range(6):
        ang = i * (math.pi * 2 / 6)
        bx = math.cos(ang) * 0.38
        by = math.sin(ang) * 0.38
        add_box(f"Blade_{i}", (0.42, 0.16, 0.025), (bx, by, 0.04), blade, bevel=0.004, rot=(0.45, 0.0, ang))

    export_selected(os.path.join(out_dir, "kit_vent_fan.glb"))


def build_iso_curtain(out_dir):
    clear_scene()
    chrome = make_pbr_mat("CurtainRail", (0.56, 0.59, 0.58), roughness=0.28, metallic=0.92)
    vinyl = make_pbr_mat("CurtainVinyl", (0.34, 0.42, 0.39), roughness=0.68, metallic=0.02)

    # Overhead chrome track rail + twin ceiling drop rods
    add_cyl("TrackRail", 0.024, 2.35, (0, 2.35, 0), chrome, segs=10, rot=(0, math.pi / 2, 0), bevel=0.0)
    for rx in (-0.98, 0.98):
        add_cyl(f"DropRod_{rx}", 0.015, 0.65, (rx, 2.68, 0), chrome, segs=8, rot=(math.pi / 2, 0, 0), bevel=0.0)

    # Rippled draped vinyl privacy curtain built procedurally with bmesh
    mesh = bpy.data.meshes.new("CurtainMesh")
    obj = bpy.data.objects.new("Curtain", mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    cols, rows = 20, 8
    verts = []
    for r in range(rows + 1):
        v = r / rows
        y = 2.32 - v * 1.98
        row_v = []
        for c in range(cols + 1):
            u = c / cols
            x = -1.08 + u * 2.16
            wave = math.sin(u * math.pi * 7.5) * (0.045 + v * 0.032) + math.sin(v * 3.1 + u * 4.0) * 0.018
            row_v.append(bm.verts.new((x, y, wave)))
        verts.append(row_v)
    for r in range(rows):
        for c in range(cols):
            bm.faces.new((verts[r][c], verts[r][c + 1], verts[r + 1][c + 1], verts[r + 1][c]))
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj.data.materials.append(vinyl)

    export_selected(os.path.join(out_dir, "kit_iso_curtain.glb"))


def main():
    argv = sys.argv
    out_dir = argv[argv.index("--") + 1] if "--" in argv else "public/models/kit"
    os.makedirs(out_dir, exist_ok=True)
    build_decon_arch(out_dir)
    build_transformer(out_dir)
    build_rail_bogie(out_dir)
    build_vent_fan(out_dir)
    build_iso_curtain(out_dir)
    print("ALL_BLENDER_KITS_DONE")


if __name__ == "__main__":
    main()
