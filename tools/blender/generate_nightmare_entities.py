"""
NACHT ZERO — Project Nightmare: Original Blender 4.2.9 LTS Entity & Bio-Growth Generator.
Sculpts 4 distinct, disturbing biological horror GLB assets (zero zombies, zero external rips):
  - entity_flesh_mass.glb   (THE FLESH MASS — towering asymmetric fused organic horror w/ bone spines)
  - entity_observer.glb     (THE OBSERVER — elongated 2.35m concave-skulled staring sentinel)
  - entity_crawler.glb      (THE CRAWLER — four-limbed dorsal-spined corridor skitterer)
  - entity_bio_growth.glb   (Biological contamination cluster climbing walls, corners & boxcar)

All assets are CC0 / original project assets. Exported upright with `export_yup=False`,
smooth-shaded, material-joined to minimize WebGL draw calls.
"""
import math
import os
import random
import bpy
from mathutils import Vector, Euler

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "models", "nightmare"))
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, roughness=0.45, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def organic_displace(obj, seed=1, amp=0.06, freq=3.5):
    rng = random.Random(seed)
    p1 = rng.uniform(0, 6.28)
    p2 = rng.uniform(0, 6.28)
    p3 = rng.uniform(0, 6.28)
    mesh = obj.data
    for v in mesh.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        n = (
            math.sin(x * freq + p1) * math.cos(y * freq * 1.13 + p2)
            + math.sin(z * freq * 0.91 + p3) * 0.7
            + math.cos((x + y + z) * freq * 1.7 + p1) * 0.35
        )
        normal = v.normal if v.normal.length > 0.001 else v.co.normalized()
        v.co += normal * (n * amp)
    mesh.update()


def smooth_obj(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_smooth()
    obj.select_set(False)


def add_blob(name, loc, scale, mat, subdiv=3, seed=1, amp=0.04, freq=4.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    organic_displace(obj, seed=seed, amp=amp, freq=freq)
    obj.data.materials.append(mat)
    smooth_obj(obj)
    return obj


def add_taper_limb(name, p0, p1, r0, r1, mat, segs=12, rings=5, seed=1, amp=0.015):
    v0 = Vector(p0)
    v1 = Vector(p1)
    axis = v1 - v0
    length = axis.length
    if length < 1e-4:
        return None
    mid = (v0 + v1) * 0.5
    bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r0, radius2=r1, depth=length, location=mid)
    obj = bpy.context.active_object
    obj.name = name
    quat = Vector((0, 0, 1)).rotation_difference(axis.normalized())
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = quat
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if amp > 0:
        organic_displace(obj, seed=seed, amp=amp, freq=5.5)
    obj.data.materials.append(mat)
    smooth_obj(obj)
    return obj


def add_bone_spike(name, base, tip, radius, mat, seed=1):
    return add_taper_limb(name, base, tip, radius, radius * 0.14, mat, segs=7, seed=seed, amp=0.008)


def join_by_material_and_export(filename):
    """Join meshes sharing the same material into one object per material, then export GLB (Y-up)."""
    # Convert from Blender Z-up authoring coordinates cleanly into Three.js Y-up
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    by_mat = {}
    for o in objs:
        m = o.data.materials[0].name if o.data.materials else "default"
        by_mat.setdefault(m, []).append(o)

    bpy.ops.object.select_all(action='DESELECT')
    joined = []
    for mname, group in by_mat.items():
        if len(group) > 1:
            bpy.context.view_layer.objects.active = group[0]
            for g in group:
                g.select_set(True)
            bpy.ops.object.join()
            j = bpy.context.active_object
            j.name = f"part_{mname}"
            joined.append(j)
            bpy.ops.object.select_all(action='DESELECT')
        else:
            group[0].name = f"part_{mname}"
            joined.append(group[0])

    # Seat lowest vertex firmly at Z=0 in Blender (which becomes Y=0 in Three.js after export_yup=True)
    min_z = 999.0
    for j in joined:
        for v in j.data.vertices:
            wz = (j.matrix_world @ v.co).z
            if wz < min_z:
                min_z = wz
    for j in joined:
        j.location.z -= min_z
        j.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Use export_yup=True so Blender Z-up authoring becomes exact Three.js Y-up upright!
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        use_selection=True,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
    )
    tris = sum(sum(len(p.vertices) - 2 for p in j.data.polygons) for j in joined)
    sz = os.path.getsize(out_path) / 1024.0
    print(f"EXPORTED {filename}: {sz:.1f} KB | {tris} tris | {len(joined)} mats")


def build_flesh_mass():
    """THE FLESH MASS (~2.25m): fused asymmetric tissue, exposed spine/ribs, wet sacs, club arms."""
    clear_scene()
    m_flesh = make_mat("wet_flesh", (0.31, 0.085, 0.08), roughness=0.22)
    m_bruise = make_mat("necrotic_bruise", (0.16, 0.055, 0.075), roughness=0.28)
    m_bone = make_mat("bleached_bone", (0.68, 0.62, 0.50), roughness=0.46)
    m_sac = make_mat("pustule_sac", (0.48, 0.24, 0.14), roughness=0.14, emission=(0.14, 0.03, 0.01), emission_strength=0.4)

    # Core asymmetric bulbous mass
    add_blob("core_lower", (0.0, 0.0, 0.92), (0.56, 0.46, 0.62), m_flesh, subdiv=3, seed=11, amp=0.07, freq=3.6)
    add_blob("core_upper", (-0.08, 0.06, 1.54), (0.62, 0.48, 0.58), m_bruise, subdiv=3, seed=23, amp=0.08, freq=3.9)
    add_blob("hump_right", (0.38, -0.10, 1.72), (0.36, 0.32, 0.38), m_flesh, subdiv=2, seed=31, amp=0.05, freq=4.5)
    add_blob("skull_embedded", (-0.16, 0.28, 1.98), (0.22, 0.20, 0.26), m_bone, subdiv=2, seed=41, amp=0.025, freq=6.0)
    add_blob("skull_cowl", (-0.12, 0.16, 2.04), (0.28, 0.26, 0.28), m_bruise, subdiv=2, seed=47, amp=0.04, freq=5.2)

    # Thick pillar-like fused lower supports / dripping roots
    for i, (px, py, rad) in enumerate([(-0.34, -0.05, 0.22), (0.30, 0.08, 0.25), (0.0, -0.26, 0.18), (-0.12, 0.22, 0.17)]):
        add_taper_limb(f"root_leg_{i}", (px, py, 0.0), (px * 0.72, py * 0.72, 0.88), rad * 0.85, rad * 1.15, m_flesh, segs=10, seed=60 + i, amp=0.025)

    # Twisted reaching arms (asymmetric silhouette!)
    add_taper_limb("arm_l_up", (-0.54, 0.02, 1.62), (-0.88, 0.28, 1.18), 0.17, 0.12, m_flesh, seed=71, amp=0.02)
    add_taper_limb("arm_l_low", (-0.88, 0.28, 1.18), (-0.72, 0.68, 0.62), 0.12, 0.09, m_bruise, seed=72, amp=0.018)
    add_taper_limb("arm_r_up", (0.56, 0.06, 1.56), (0.94, 0.22, 1.05), 0.21, 0.15, m_bruise, seed=73, amp=0.024)
    add_taper_limb("arm_r_low", (0.94, 0.22, 1.05), (0.86, 0.56, 0.42), 0.15, 0.11, m_flesh, seed=74, amp=0.02)

    # Claws / bone splinters at arm ends
    for side, tip, dx in [("l", (-0.72, 0.68, 0.62), -1), ("r", (0.86, 0.56, 0.42), 1)]:
        for k in range(3):
            off = (k - 1) * 0.07
            add_bone_spike(f"claw_{side}_{k}", (tip[0] + off, tip[1], tip[2]), (tip[0] + off * 1.6 + dx * 0.04, tip[1] + 0.18, tip[2] - 0.22), 0.032, m_bone, seed=80 + k)

    # Exposed dorsal spine ridges & rib-cage spikes bursting from torso
    for k in range(6):
        z = 1.05 + k * 0.19
        ang = -0.25 + k * 0.08
        add_bone_spike(f"spine_{k}", (0.0, -0.34, z), (0.06 * math.sin(k), -0.68 - 0.06 * math.cos(k), z + 0.16), 0.045, m_bone, seed=90 + k)
        for s in (-1, 1):
            add_bone_spike(f"rib_{k}_{s}", (s * 0.28, 0.26, z), (s * 0.58, 0.48 + 0.06 * math.cos(ang), z + 0.08), 0.032, m_bone, seed=100 + k * 3 + s)

    # Wet glistening pustule sacs
    sac_spots = [
        (0.24, 0.36, 1.48, 0.14), (-0.34, 0.32, 1.32, 0.12), (0.14, 0.40, 1.06, 0.15),
        (-0.22, -0.38, 1.62, 0.16), (0.42, 0.18, 1.88, 0.11),
    ]
    for i, (sx, sy, sz, sr) in enumerate(sac_spots):
        add_blob(f"sac_{i}", (sx, sy, sz), (sr, sr * 0.9, sr * 1.15), m_sac, subdiv=2, seed=120 + i, amp=0.015, freq=5.5)

    # Hanging visceral tendrils
    for i in range(5):
        ang = i * 1.25
        bx, by = math.cos(ang) * 0.42, math.sin(ang) * 0.32
        add_taper_limb(f"tendril_{i}", (bx, by, 1.15), (bx * 1.18, by * 1.18 + 0.08, 0.38 + (i % 2) * 0.16), 0.048, 0.014, m_flesh, segs=7, seed=140 + i, amp=0.012)

    join_by_material_and_export("entity_flesh_mass.glb")


def build_observer():
    """THE OBSERVER (~2.38m): unnaturally tall pallid sentinel, concave skull, rib spurs, kneeling-long arms."""
    clear_scene()
    m_skin = make_mat("pallid_skin", (0.56, 0.54, 0.50), roughness=0.38)
    m_shroud = make_mat("charcoal_shroud", (0.08, 0.09, 0.10), roughness=0.88)
    m_void = make_mat("hollow_void", (0.015, 0.012, 0.014), roughness=0.95)
    m_bone = make_mat("observer_bone", (0.70, 0.66, 0.58), roughness=0.45)

    # Hyper-elongated legs
    for s in (-1, 1):
        add_taper_limb(f"shin_{s}", (s * 0.16, 0.0, 0.0), (s * 0.18, -0.08, 0.68), 0.055, 0.048, m_skin, segs=8, seed=201 + s, amp=0.008)
        add_taper_limb(f"thigh_{s}", (s * 0.18, -0.08, 0.68), (s * 0.15, 0.02, 1.24), 0.048, 0.072, m_skin, segs=8, seed=205 + s, amp=0.008)

    # Gaunt curved torso & ragged shroud
    add_blob("pelvis", (0.0, 0.0, 1.26), (0.19, 0.14, 0.16), m_shroud, subdiv=2, seed=210, amp=0.02, freq=4.5)
    add_taper_limb("spine_core", (0.0, 0.0, 1.28), (0.04, -0.06, 1.94), 0.12, 0.16, m_skin, segs=10, seed=211, amp=0.015)
    add_blob("chest_gaunt", (0.04, -0.04, 1.84), (0.24, 0.14, 0.24), m_skin, subdiv=2, seed=212, amp=0.025, freq=5.2)

    # Tattered hanging shroud cape
    for i in range(5):
        ang = (i - 2) * 0.42
        x = math.sin(ang) * 0.22
        y = -math.cos(ang) * 0.13
        add_taper_limb(f"shroud_{i}", (x, y, 1.66), (x * 1.35, y - 0.14, 0.56 + (i % 2) * 0.18), 0.085, 0.025, m_shroud, segs=6, seed=220 + i, amp=0.022)

    # Twisted neck & uncanny tilted featureless head with sunken eye hollows
    add_taper_limb("neck", (0.04, -0.04, 2.02), (0.09, 0.05, 2.22), 0.052, 0.042, m_skin, segs=8, seed=230, amp=0.006)
    add_blob("head", (0.11, 0.07, 2.34), (0.115, 0.135, 0.18), m_skin, subdiv=3, seed=231, amp=0.012, freq=6.0, rot=(0.14, 0.24, 0.0))
    for s in (-1, 1):
        add_blob(f"eye_void_{s}", (0.11 + s * 0.045, 0.185, 2.34 + s * 0.012), (0.028, 0.025, 0.036), m_void, subdiv=1, seed=235 + s, amp=0.002)
    add_blob("mouth_void", (0.11, 0.19, 2.25), (0.024, 0.02, 0.048), m_void, subdiv=1, seed=239, amp=0.004)

    # Disturbingly long hanging arms + elongated needle fingers
    for s in (-1, 1):
        shoulder = (s * 0.26, -0.02, 1.92)
        elbow = (s * 0.34, 0.04, 1.24)
        wrist = (s * 0.30, 0.16, 0.56)
        add_taper_limb(f"uarm_{s}", shoulder, elbow, 0.055, 0.038, m_skin, segs=8, seed=240 + s, amp=0.008)
        add_taper_limb(f"farm_{s}", elbow, wrist, 0.038, 0.028, m_skin, segs=8, seed=245 + s, amp=0.006)
        for f in range(3):
            fx = wrist[0] + (f - 1) * 0.032
            add_bone_spike(f"finger_{s}_{f}", (fx, wrist[1], wrist[2]), (fx + s * 0.02, wrist[1] + 0.05, wrist[2] - 0.24), 0.012, m_bone, seed=250 + f)

    # Subtle dorsal bone spurs protruding from shoulders
    for k in range(4):
        z = 1.56 + k * 0.14
        add_bone_spike(f"obs_spur_{k}", (0.02, -0.14, z), (0.03, -0.34, z + 0.08), 0.022, m_bone, seed=260 + k)

    join_by_material_and_export("entity_observer.glb")


def build_crawler():
    """THE CRAWLER (~0.88m tall, 1.55m span): four-limbed biological skitterer w/ dorsal carapace."""
    clear_scene()
    m_chitin = make_mat("wet_chitin", (0.14, 0.09, 0.08), roughness=0.22)
    m_flesh = make_mat("pale_belly", (0.42, 0.22, 0.20), roughness=0.30)
    m_bone = make_mat("crawler_spine", (0.64, 0.58, 0.46), roughness=0.45)

    # Low arched torso
    add_blob("body_front", (0.0, 0.22, 0.44), (0.28, 0.34, 0.22), m_flesh, subdiv=2, seed=301, amp=0.035, freq=4.5)
    add_blob("body_rear", (0.0, -0.24, 0.36), (0.22, 0.30, 0.18), m_chitin, subdiv=2, seed=302, amp=0.03, freq=4.5)
    add_blob("carapace", (0.0, 0.08, 0.56), (0.31, 0.42, 0.14), m_chitin, subdiv=2, seed=303, amp=0.03, freq=5.5)

    # Eyeless split skull projecting forward
    add_blob("head_c", (0.0, 0.62, 0.40), (0.16, 0.22, 0.13), m_flesh, subdiv=2, seed=304, amp=0.02, freq=6.0)
    for s in (-1, 1):
        add_bone_spike(f"mandible_{s}", (s * 0.10, 0.72, 0.36), (s * 0.04, 0.90, 0.30), 0.026, m_bone, seed=308 + s)

    # 4 splayed arachnid-humanoid limbs + long grasping tips
    limbs = [
        ((-0.26, 0.34, 0.42), (-0.64, 0.52, 0.56), (-0.82, 0.66, 0.0)),
        ((0.26, 0.34, 0.42), (0.64, 0.52, 0.56), (0.82, 0.66, 0.0)),
        ((-0.22, -0.28, 0.36), (-0.58, -0.44, 0.52), (-0.74, -0.60, 0.0)),
        ((0.22, -0.28, 0.36), (0.58, -0.44, 0.52), (0.74, -0.60, 0.0)),
    ]
    for i, (sh, kn, ft) in enumerate(limbs):
        add_taper_limb(f"cl_u_{i}", sh, kn, 0.065, 0.045, m_flesh, segs=8, seed=310 + i, amp=0.01)
        add_taper_limb(f"cl_l_{i}", kn, ft, 0.045, 0.024, m_chitin, segs=8, seed=320 + i, amp=0.008)
        add_bone_spike(f"cl_spur_{i}", kn, (kn[0] * 1.18, kn[1], kn[2] + 0.16), 0.022, m_bone, seed=330 + i)

    # Dorsal vertebral spikes
    for k in range(5):
        y = -0.32 + k * 0.18
        add_bone_spike(f"d_spike_{k}", (0.0, y, 0.56), (0.0, y - 0.10, 0.80 - abs(k - 2) * 0.05), 0.028, m_bone, seed=340 + k)

    join_by_material_and_export("entity_crawler.glb")


def build_bio_growth():
    """Organic wall/corner contamination cluster (pulsing sacs, branching sinews, rib calcifications)."""
    clear_scene()
    m_tissue = make_mat("bio_tissue", (0.28, 0.065, 0.07), roughness=0.20)
    m_vein = make_mat("bio_vein", (0.14, 0.04, 0.055), roughness=0.25)
    m_sac = make_mat("bio_sac", (0.52, 0.22, 0.12), roughness=0.12, emission=(0.16, 0.03, 0.01), emission_strength=0.45)
    m_bone = make_mat("bio_calc", (0.64, 0.58, 0.48), roughness=0.48)

    add_blob("bio_base", (0.0, 0.0, 0.22), (0.65, 0.58, 0.28), m_vein, subdiv=3, seed=401, amp=0.06, freq=4.0)
    add_blob("bio_lobe1", (0.26, 0.14, 0.42), (0.34, 0.28, 0.26), m_tissue, subdiv=2, seed=402, amp=0.045, freq=4.5)
    add_blob("bio_lobe2", (-0.28, -0.10, 0.36), (0.30, 0.32, 0.22), m_tissue, subdiv=2, seed=403, amp=0.04, freq=4.5)

    for i, (px, py, pz, r) in enumerate([(0.05, 0.08, 0.52, 0.14), (-0.18, 0.16, 0.46, 0.11), (0.34, -0.12, 0.44, 0.10), (-0.06, -0.22, 0.42, 0.12)]):
        add_blob(f"bio_sac_{i}", (px, py, pz), (r, r, r * 1.1), m_sac, subdiv=2, seed=410 + i, amp=0.012, freq=5.5)

    for i in range(6):
        ang = i * (math.pi / 3)
        ox, oy = math.cos(ang), math.sin(ang)
        add_taper_limb(f"bio_root_{i}", (ox * 0.22, oy * 0.22, 0.22), (ox * 1.05, oy * 1.05, 0.02), 0.065, 0.018, m_vein, segs=7, seed=420 + i, amp=0.018)

    for i in range(4):
        ang = i * 1.55 + 0.3
        add_bone_spike(f"bio_rib_{i}", (math.cos(ang) * 0.18, math.sin(ang) * 0.18, 0.34), (math.cos(ang) * 0.42, math.sin(ang) * 0.42, 0.86), 0.032, m_bone, seed=430 + i)

    join_by_material_and_export("entity_bio_growth.glb")


if __name__ == "__main__":
    build_flesh_mass()
    build_observer()
    build_crawler()
    build_bio_growth()
    print("ALL NIGHTMARE BLENDER ASSETS GENERATED.")
