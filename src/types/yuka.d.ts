declare module 'yuka' {
  export class Vector3 {
    x: number;
    y: number;
    z: number;
    constructor(x?: number, y?: number, z?: number);
    set(x: number, y: number, z: number): this;
    copy(v: Vector3): this;
    length(): number;
    lengthSq(): number;
    normalize(): this;
    multiplyScalar(s: number): this;
    add(v: Vector3): this;
    sub(v: Vector3): this;
    clampLength(min: number, max: number): this;
  }

  export class GameEntity {
    position: Vector3;
    boundingRadius: number;
    neighbors: GameEntity[];
  }

  export class SteeringBehavior {
    active: boolean;
    weight: number;
    calculate(vehicle: Vehicle, force: Vector3, delta?: number): Vector3;
  }

  export class SeparationBehavior extends SteeringBehavior {
    constructor();
  }

  export class SeekBehavior extends SteeringBehavior {
    target: Vector3;
    constructor(target?: Vector3);
  }

  export class SteeringManager {
    behaviors: SteeringBehavior[];
    add(behavior: SteeringBehavior): this;
    remove(behavior: SteeringBehavior): this;
    calculate(delta: number, result: Vector3): Vector3;
  }

  export class Vehicle extends GameEntity {
    velocity: Vector3;
    maxSpeed: number;
    maxForce: number;
    mass: number;
    steering: SteeringManager;
    update(delta: number): this;
  }
}
