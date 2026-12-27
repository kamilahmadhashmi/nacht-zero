import type { AABB } from '../game/types';

export interface FlowDirection {
  dx: number;
  dz: number;
  reachable: boolean;
}

const NEIGHBOR_DIRS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

/**
 * 2D grid BFS flow-field pathfinder.
 * Zombies follow the smooth gradient toward the player, dynamically routing
 * around walls, pillars, and locked doors. Recomputed only when the player
 * changes grid cell or a door opens — ultra-fast O(cells) with zero GC churn.
 */
export class FlowFieldPathfinder {
  public readonly minX: number;
  public readonly maxX: number;
  public readonly minZ: number;
  public readonly maxZ: number;
  public readonly cellSize: number;
  public readonly cols: number;
  public readonly rows: number;

  private readonly staticBlocked: Uint8Array;
  private readonly dynamicBlocked: Uint8Array;
  private readonly dist: Int32Array;
  private readonly queue: Int32Array;
  private lastGoalCell = -1;

  constructor(minX: number, maxX: number, minZ: number, maxZ: number, cellSize = 1.0) {
    this.minX = minX;
    this.maxX = maxX;
    this.minZ = minZ;
    this.maxZ = maxZ;
    this.cellSize = cellSize;
    this.cols = Math.ceil((maxX - minX) / cellSize);
    this.rows = Math.ceil((maxZ - minZ) / cellSize);
    const total = this.cols * this.rows;
    this.staticBlocked = new Uint8Array(total);
    this.dynamicBlocked = new Uint8Array(total);
    this.dist = new Int32Array(total);
    this.queue = new Int32Array(total);
    this.dist.fill(-1);
  }

  public bakeStaticObstacles(colliders: AABB[], padding = 0.36): void {
    this.staticBlocked.fill(0);
    for (const c of colliders) {
      // Only consider obstacles at walkable torso height
      if (c.maxY < 0.6 || c.minY > 1.8) continue;
      this.markBox(this.staticBlocked, c, padding, 1);
    }
    this.lastGoalCell = -1;
  }

  public setDynamicObstacles(boxes: AABB[], padding = 0.25): void {
    this.dynamicBlocked.fill(0);
    for (const c of boxes) {
      this.markBox(this.dynamicBlocked, c, padding, 1);
    }
    this.lastGoalCell = -1;
  }

  private markBox(arr: Uint8Array, box: AABB, pad: number, val: number): void {
    const c0 = Math.max(0, Math.floor((box.minX - pad - this.minX) / this.cellSize));
    const c1 = Math.min(this.cols - 1, Math.floor((box.maxX + pad - this.minX) / this.cellSize));
    const r0 = Math.max(0, Math.floor((box.minZ - pad - this.minZ) / this.cellSize));
    const r1 = Math.min(this.rows - 1, Math.floor((box.maxZ + pad - this.minZ) / this.cellSize));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        arr[r * this.cols + c] = val;
      }
    }
  }

  public worldToCell(x: number, z: number): { c: number; r: number } {
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.minX) / this.cellSize)));
    const r = Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.minZ) / this.cellSize)));
    return { c, r };
  }

  public isBlocked(c: number, r: number): boolean {
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return true;
    const idx = r * this.cols + c;
    return this.staticBlocked[idx] === 1 || this.dynamicBlocked[idx] === 1;
  }

  public isWorldBlocked(x: number, z: number): boolean {
    const { c, r } = this.worldToCell(x, z);
    return this.isBlocked(c, r);
  }

  public updateGoal(goalX: number, goalZ: number, force = false): void {
    let { c, r } = this.worldToCell(goalX, goalZ);
    // If player stands on padded edge cell, snap to nearest walkable neighbor
    if (this.isBlocked(c, r)) {
      let found = false;
      for (let rad = 1; rad <= 3 && !found; rad++) {
        for (let dr = -rad; dr <= rad && !found; dr++) {
          for (let dc = -rad; dc <= rad && !found; dc++) {
            if (!this.isBlocked(c + dc, r + dr)) {
              c += dc;
              r += dr;
              found = true;
            }
          }
        }
      }
      if (!found) return;
    }

    const goalIdx = r * this.cols + c;
    if (!force && goalIdx === this.lastGoalCell) return;
    this.lastGoalCell = goalIdx;

    this.dist.fill(-1);
    let head = 0;
    let tail = 0;
    this.dist[goalIdx] = 0;
    this.queue[tail++] = goalIdx;

    const cols = this.cols;
    const rows = this.rows;
    while (head < tail) {
      const idx = this.queue[head++];
      const curD = this.dist[idx];
      const cr = Math.floor(idx / cols);
      const cc = idx - cr * cols;

      // 4 cardinal neighbors (prevents corner clipping)
      if (cc > 0) {
        const n = idx - 1;
        if (this.dist[n] === -1 && this.staticBlocked[n] === 0 && this.dynamicBlocked[n] === 0) {
          this.dist[n] = curD + 1;
          this.queue[tail++] = n;
        }
      }
      if (cc < cols - 1) {
        const n = idx + 1;
        if (this.dist[n] === -1 && this.staticBlocked[n] === 0 && this.dynamicBlocked[n] === 0) {
          this.dist[n] = curD + 1;
          this.queue[tail++] = n;
        }
      }
      if (cr > 0) {
        const n = idx - cols;
        if (this.dist[n] === -1 && this.staticBlocked[n] === 0 && this.dynamicBlocked[n] === 0) {
          this.dist[n] = curD + 1;
          this.queue[tail++] = n;
        }
      }
      if (cr < rows - 1) {
        const n = idx + cols;
        if (this.dist[n] === -1 && this.staticBlocked[n] === 0 && this.dynamicBlocked[n] === 0) {
          this.dist[n] = curD + 1;
          this.queue[tail++] = n;
        }
      }
    }
  }

  /**
   * Writes a normalized unit direction vector (dx, dz) steering from (x, z)
   * along the shortest navigable path into `out` — zero heap allocations per zombie.
   */
  public getDirectionInto(x: number, z: number, out: FlowDirection): FlowDirection {
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.minX) / this.cellSize)));
    const r = Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.minZ) / this.cellSize)));
    const cols = this.cols;
    const rows = this.rows;
    let bestC = c;
    let bestR = r;
    const curDist = this.dist[r * cols + c];
    let bestD = curDist === -1 ? 999999 : curDist;

    for (let i = 0; i < 8; i++) {
      const dc = NEIGHBOR_DIRS[i][0];
      const dr = NEIGHBOR_DIRS[i][1];
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      if (dc !== 0 && dr !== 0 && (this.isBlocked(c + dc, r) || this.isBlocked(c, r + dr))) continue;
      const d = this.dist[nr * cols + nc];
      if (d !== -1 && d < bestD) {
        bestD = d;
        bestC = nc;
        bestR = nr;
      }
    }

    if (curDist !== -1 && curDist < 999999) {
      let gx = 0;
      let gz = 0;
      for (let i = 0; i < 8; i++) {
        const dc = NEIGHBOR_DIRS[i][0];
        const dr = NEIGHBOR_DIRS[i][1];
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        if (dc !== 0 && dr !== 0 && (this.isBlocked(c + dc, r) || this.isBlocked(c, r + dr))) continue;
        const nd = this.dist[nr * cols + nc];
        if (nd === -1) continue;
        const diff = curDist - nd;
        if (diff > 0) {
          const w = dc !== 0 && dr !== 0 ? diff * 0.7071 : diff;
          gx += dc * w;
          gz += dr * w;
        }
      }
      const gLen = Math.hypot(gx, gz);
      if (gLen > 0.001) {
        const ndx = gx / gLen;
        const ndz = gz / gLen;
        const probeBlocked = this.isWorldBlocked(x + ndx * this.cellSize * 0.65, z + ndz * this.cellSize * 0.65);
        const tiesAxis = (Math.abs(ndz) < 0.08 && bestR !== r) || (Math.abs(ndx) < 0.08 && bestC !== c);
        if (!probeBlocked && !tiesAxis && Math.abs(ndz) + Math.abs(ndx) > 0.5) {
          const btx = this.minX + (bestC + 0.5) * this.cellSize - x;
          const btz = this.minZ + (bestR + 0.5) * this.cellSize - z;
          const bLen = Math.hypot(btx, btz) || 1;
          if ((ndx * btx + ndz * btz) / bLen > 0.86) {
            out.dx = ndx;
            out.dz = ndz;
            out.reachable = true;
            return out;
          }
        }
      }
    }

    if (bestD === 999999) {
      out.dx = 0;
      out.dz = 0;
      out.reachable = false;
      return out;
    }
    const tx = this.minX + (bestC + 0.5) * this.cellSize;
    const tz = this.minZ + (bestR + 0.5) * this.cellSize;
    const vx = tx - x;
    const vz = tz - z;
    const len = Math.hypot(vx, vz);
    if (len < 0.001) {
      out.dx = 0;
      out.dz = 0;
      out.reachable = true;
      return out;
    }
    out.dx = vx / len;
    out.dz = vz / len;
    out.reachable = true;
    return out;
  }

  public getDirection(x: number, z: number): FlowDirection {
    return this.getDirectionInto(x, z, { dx: 0, dz: 0, reachable: false });
  }

  public getDistanceAt(x: number, z: number): number {
    const { c, r } = this.worldToCell(x, z);
    return this.dist[r * this.cols + c];
  }
}
