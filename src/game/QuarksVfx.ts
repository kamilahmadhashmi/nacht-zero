import * as THREE from 'three';
import {
  ApplyForce,
  BatchedRenderer,
  Bezier,
  ColorOverLife,
  ColorRange,
  ConstantColor,
  ConstantValue,
  Gradient,
  IntervalValue,
  ParticleSystem as QParticleSystem,
  PiecewiseBezier,
  PointEmitter,
  RenderMode,
  SizeOverLife,
  SphereEmitter,
  Vector3 as QVec3,
  Vector4 as QVec4,
} from 'three.quarks';

/**
 * GPU-batched particle effects layer powered by `three.quarks` (`BatchedRenderer`).
 * Collapses muzzle sparks, arterial blood mist bursts, cordite smoke, and grenade
 * fireballs into minimal draw calls with automatic lifecycle cleanup.
 */
export class QuarksVfx {
  private readonly batch = new BatchedRenderer();
  private readonly scene: THREE.Scene;
  private readonly softTex: THREE.CanvasTexture;
  private readonly sparkMat: THREE.MeshBasicMaterial;
  private readonly mistMat: THREE.MeshBasicMaterial;
  private readonly fireMat: THREE.MeshBasicMaterial;
  private readonly smokeMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.scene.add(this.batch);

    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    this.softTex = new THREE.CanvasTexture(c);

    this.sparkMat = new THREE.MeshBasicMaterial({
      map: this.softTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.mistMat = new THREE.MeshBasicMaterial({
      map: this.softTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.fireMat = new THREE.MeshBasicMaterial({
      map: this.softTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.smokeMat = new THREE.MeshBasicMaterial({
      map: this.softTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
  }

  private emit(sys: QParticleSystem, pos: THREE.Vector3): void {
    sys.emitter.position.copy(pos);
    this.batch.addSystem(sys);
    this.scene.add(sys.emitter);
  }

  public burstBloodMist(pos: THREE.Vector3, headshot: boolean): void {
    const sys = new QParticleSystem({
      duration: 0.7,
      looping: false,
      autoDestroy: true,
      worldSpace: true,
      startLife: new IntervalValue(0.32, headshot ? 0.65 : 0.48),
      startSpeed: new IntervalValue(headshot ? 2.4 : 1.4, headshot ? 6.8 : 4.1),
      startSize: new IntervalValue(headshot ? 0.16 : 0.12, headshot ? 0.44 : 0.28),
      startColor: new ColorRange(new QVec4(0.68, 0.06, 0.06, 0.9), new QVec4(0.28, 0.02, 0.02, 0.78)),
      emissionOverTime: new ConstantValue(0),
      emissionBursts: [
        { time: 0, count: new ConstantValue(headshot ? 28 : 14), cycle: 1, interval: 0.01, probability: 1 },
      ],
      shape: new SphereEmitter({ radius: headshot ? 0.18 : 0.12, thickness: 1 }),
      material: this.mistMat,
      renderMode: RenderMode.BillBoard,
      behaviors: [
        new ApplyForce(new QVec3(0, -1, 0), new ConstantValue(9.5)),
        new SizeOverLife(new PiecewiseBezier([[new Bezier(0.6, 1.35, 1.9, 2.2), 0]])),
        new ColorOverLife(
          new Gradient(
            [
              [new QVec3(1, 0.85, 0.85), 0],
              [new QVec3(0.4, 0.08, 0.08), 1],
            ],
            [
              [0.9, 0],
              [0, 1],
            ]
          )
        ),
      ],
    });
    this.emit(sys, pos);
  }

  public burstMuzzleSparks(pos: THREE.Vector3, colorHex = 0xffcf70): void {
    const col = new THREE.Color(colorHex);
    const sys = new QParticleSystem({
      duration: 0.3,
      looping: false,
      autoDestroy: true,
      worldSpace: true,
      startLife: new IntervalValue(0.08, 0.22),
      startSpeed: new IntervalValue(2.5, 7.5),
      startSize: new IntervalValue(0.04, 0.11),
      startColor: new ConstantColor(new QVec4(col.r, col.g, col.b, 1)),
      emissionOverTime: new ConstantValue(0),
      emissionBursts: [
        { time: 0, count: new ConstantValue(12), cycle: 1, interval: 0.01, probability: 1 },
      ],
      shape: new PointEmitter(),
      material: this.sparkMat,
      renderMode: RenderMode.StretchedBillBoard,
      speedFactor: 0.08,
      behaviors: [
        new ApplyForce(new QVec3(0, -1, 0), new ConstantValue(8)),
        new ColorOverLife(
          new Gradient(
            [
              [new QVec3(1, 1, 0.9), 0],
              [new QVec3(col.r * 0.6, col.g * 0.3, 0.05), 1],
            ],
            [
              [1, 0],
              [0, 1],
            ]
          )
        ),
      ],
    });
    this.emit(sys, pos);
  }

  public burstExplosion(pos: THREE.Vector3, scale = 1): void {
    const fire = new QParticleSystem({
      duration: 0.85,
      looping: false,
      autoDestroy: true,
      worldSpace: true,
      startLife: new IntervalValue(0.28, 0.68),
      startSpeed: new IntervalValue(2.2 * scale, 8.5 * scale),
      startSize: new IntervalValue(0.38 * scale, 1.15 * scale),
      startColor: new ColorRange(new QVec4(1, 0.88, 0.45, 1), new QVec4(1, 0.35, 0.06, 0.9)),
      emissionOverTime: new ConstantValue(0),
      emissionBursts: [
        { time: 0, count: new ConstantValue(30), cycle: 1, interval: 0.01, probability: 1 },
      ],
      shape: new SphereEmitter({ radius: 0.25 * scale, thickness: 1 }),
      material: this.fireMat,
      renderMode: RenderMode.BillBoard,
      behaviors: [
        new SizeOverLife(new PiecewiseBezier([[new Bezier(0.5, 1.4, 1.9, 0.2), 0]])),
        new ColorOverLife(
          new Gradient(
            [
              [new QVec3(1, 0.72, 0.28), 0],
              [new QVec3(0.35, 0.06, 0.02), 1],
            ],
            [
              [0.95, 0],
              [0, 1],
            ]
          )
        ),
      ],
    });
    this.emit(fire, pos);

    const smoke = new QParticleSystem({
      duration: 1.8,
      looping: false,
      autoDestroy: true,
      worldSpace: true,
      startLife: new IntervalValue(0.9, 1.75),
      startSpeed: new IntervalValue(0.9 * scale, 3.0 * scale),
      startSize: new IntervalValue(0.55 * scale, 1.4 * scale),
      startColor: new ConstantColor(new QVec4(0.14, 0.13, 0.12, 0.62)),
      emissionOverTime: new ConstantValue(0),
      emissionBursts: [
        { time: 0.04, count: new ConstantValue(18), cycle: 1, interval: 0.01, probability: 1 },
      ],
      shape: new SphereEmitter({ radius: 0.45 * scale, thickness: 1 }),
      material: this.smokeMat,
      renderMode: RenderMode.BillBoard,
      behaviors: [
        new ApplyForce(new QVec3(0, 1, 0), new ConstantValue(2.4)),
        new SizeOverLife(new PiecewiseBezier([[new Bezier(0.8, 1.4, 1.9, 2.5), 0]])),
        new ColorOverLife(
          new Gradient(
            [
              [new QVec3(0.22, 0.2, 0.18), 0],
              [new QVec3(0.08, 0.08, 0.08), 1],
            ],
            [
              [0.58, 0],
              [0, 1],
            ]
          )
        ),
      ],
    });
    this.emit(smoke, pos);
  }

  public update(dt: number): void {
    this.batch.update(dt);
  }

  public dispose(): void {
    this.scene.remove(this.batch);
    this.sparkMat.dispose();
    this.mistMat.dispose();
    this.fireMat.dispose();
    this.smokeMat.dispose();
    this.softTex.dispose();
  }
}
