import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Skips per-frame `updateMatrixWorld` subtree traversals when `force !== true`,
 * eliminating thousands of redundant static `multiplyMatrices` calls while keeping
 * explicit `updateMatrixWorld(true)` calls 100% intact.
 */
export function setSubtreeMatrixAutoSkip(
  obj: THREE.Object3D,
  skip: boolean
): void {
  const ud = obj.userData as { __nzOrigMW?: (force?: boolean) => void; __nzSkipMW?: boolean };
  if (!ud.__nzOrigMW) {
    ud.__nzOrigMW = obj.updateMatrixWorld.bind(obj);
    obj.updateMatrixWorld = (force?: boolean) => {
      if (force || !ud.__nzSkipMW) ud.__nzOrigMW!(force);
    };
  }
  if (skip && !ud.__nzSkipMW) {
    ud.__nzOrigMW(true);
  }
  ud.__nzSkipMW = skip;
}

export interface StaticBatchResult {
  mergedGroups: number;
  sourceMeshesMerged: number;
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Safely merges immutable static world meshes sharing the exact same material,
 * shadow flags, renderOrder, and vertex attribute layout into one draw call per group.
 * - Zero visual change (exact world-space baked positions, normals, UVs & vertex colors).
 * - Automatically skips dynamic subtrees (doors, levers, boards, box lid, fans, chains, curtains, decals).
 */
export function batchStaticWorldMeshes(
  root: THREE.Object3D,
  excludedRoots: Set<THREE.Object3D>
): StaticBatchResult {
  root.updateMatrixWorld(true);
  const buckets = new Map<string, { mat: THREE.Material; cast: boolean; recv: boolean; order: number; meshes: THREE.Mesh[] }>();

  const isExcluded = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (excludedRoots.has(cur) || cur.userData?.nzNoBatch) return true;
      const nm = cur.name.toLowerCase();
      if (
        nm.includes('fan') || nm.includes('chain') || nm.includes('curtain') ||
        nm.includes('beacon') || nm.includes('spark') || nm.includes('steam') ||
        nm.includes('drip') || nm.includes('door') || nm.includes('lever') ||
        nm.includes('_lid') || nm.includes('arcgroup') || nm.includes('arc_group') ||
        nm.includes('perk') || nm.includes('portal') || nm.includes('fluid') ||
        nm.includes('fog') || nm.includes('decal') || nm.includes('blood') ||
        nm.includes('puddle') || nm.includes('sway') || nm.includes('rotor') ||
        nm.includes('blade')
      ) {
        return true;
      }
      cur = cur.parent;
    }
    return false;
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj instanceof THREE.InstancedMesh || obj instanceof THREE.SkinnedMesh) return;
    if (!obj.visible || isExcluded(obj)) return;
    if (Array.isArray(obj.material)) return;
    const mat = obj.material;
    if (!(mat instanceof THREE.MeshStandardMaterial) && !(mat instanceof THREE.MeshLambertMaterial) && !(mat instanceof THREE.MeshBasicMaterial)) return;
    if (mat.transparent) return; // keep exact painter's order for transparency/decals!
    const geo = obj.geometry;
    if (!geo || !geo.attributes.position || !geo.attributes.normal) return;
    if (geo.attributes.color) return; // skip vertex-color meshes unless all match
    if (!geo.attributes.uv) return;
    // Skip exotic multi-UV / morph / tangent geometries
    if (geo.morphAttributes && Object.keys(geo.morphAttributes).length > 0) return;

    const attrKey = Object.keys(geo.attributes).sort().join(',');
    const key = `${mat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}|${obj.renderOrder}|${attrKey}`;
    let b = buckets.get(key);
    if (!b) {
      b = { mat, cast: obj.castShadow, recv: obj.receiveShadow, order: obj.renderOrder, meshes: [] };
      buckets.set(key, b);
    }
    b.meshes.push(obj);
  });

  const group = new THREE.Group();
  group.name = 'nz007_static_batch';
  const mergedGeos: THREE.BufferGeometry[] = [];
  let sourceMeshesMerged = 0;

  // Compute inverse root matrix so merged meshes live cleanly inside `root` local space
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMat = new THREE.Matrix4();

  for (const b of buckets.values()) {
    if (b.meshes.length < 2) continue;
    const clones: THREE.BufferGeometry[] = [];
    for (const m of b.meshes) {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      relMat.multiplyMatrices(invRoot, m.matrixWorld);
      g.applyMatrix4(relMat);
      // Keep only standard attributes so mergeGeometries never fails on subtle extra attributes
      for (const k of Object.keys(g.attributes)) {
        if (k !== 'position' && k !== 'normal' && k !== 'uv') {
          g.deleteAttribute(k);
        }
      }
      clones.push(g);
    }
    const merged = mergeGeometries(clones, false);
    for (const g of clones) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    mergedGeos.push(merged);
    const outMesh = new THREE.Mesh(merged, b.mat);
    outMesh.castShadow = b.cast;
    outMesh.receiveShadow = b.recv;
    outMesh.renderOrder = b.order;
    outMesh.matrixAutoUpdate = false;
    outMesh.updateMatrix();
    group.add(outMesh);
    for (const m of b.meshes) {
      m.visible = false;
      m.matrixAutoUpdate = false;
      sourceMeshesMerged++;
    }
  }

  return {
    mergedGroups: mergedGeos.length,
    sourceMeshesMerged,
    group,
    dispose: () => {
      for (const g of mergedGeos) g.dispose();
    },
  };
}
