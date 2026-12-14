import type { Entity } from "../entity";
import { box_gap_xz } from "../helper/manhattan_xz";

export class NearestTargets {
  self: Entity;
  max: number;
  targets: Entity[] = [];
  constructor(entity: Entity, max: number) {
    this.max = max;
    this.self = entity;
  }

  get size(): number { return this.targets.length; }

  get(): Entity | undefined { return this.targets[0]; }

  look(other: Entity) {
    const { targets, self } = this;
    if (!self || targets.includes(other)) return;

    const distance = box_gap_xz(self, other);
    const len = targets.length;
    if (len < this.max) {
      targets.push(other);
      return;
    }
    for (let i = 0; i < len; ++i) {
      if (distance > box_gap_xz(self, targets[i])) continue;
      targets.splice(i, 0, other);
      targets.length = this.max;
      break;
    }
  }

  del(condition: (target: Entity) => boolean) {
    this.targets = this.targets.filter((target) => !condition(target));
  }

  sort() {
    const { self } = this;
    this.targets.sort((a, b) => {
      const d = box_gap_xz(self, a) - box_gap_xz(self, b);
      if (d !== 0) return d;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
  }

  clear() {
    this.targets.length = 0;
  }
}
