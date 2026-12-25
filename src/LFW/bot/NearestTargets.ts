import type { Entity } from "../entity";
import { manhattan_xz } from "../helper/manhattan_xz";
import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";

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

  check(other: Entity) {
    const { targets, self } = this;
    if (!self || targets.includes(other)) return;

    const distance = manhattan_xz(self, other);
    const len = targets.length;
    if (len < this.max) {
      targets.push(other);
      return;
    }
    for (let i = 0; i < len; ++i) {
      if (distance > manhattan_xz(self, targets[i])) continue;
      targets.splice(i, 0, other);
      targets.length = this.max;
      break;
    }
  }

  filter(condition: (target: Entity) => unknown) {
    const l = this.targets;
    const n = l.length;
    let i = 0;
    let j = 0;
    for (; j < n; j++) {
      if (condition(l[j])) {
        l[i++] = l[j];
      }
    }
    l.length = i;
  }
  del(target: Entity) {
    const l = this.targets;
    const n = l.length;
    let i = 0;
    let j = 0;
    for (; j < n; j++) {
      if (l[j] != target) {
        l[i++] = l[j];
      }
    }
    l.length = i;
  }
  sort() {
    const { self } = this;
    this.targets.sort((a, b) => {
      const d = manhattan_xz(self, a) - manhattan_xz(self, b);
      if (d !== 0) return d;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
  }

  clear() {
    this.targets.length = 0;
  }

  read(r: ByteReader): void {
    const n = r.u16();
    const { world } = this.self;
    for (let i = 0; i < n; i++) {
      const e = world.find_entity(r.u32());
      if (e) this.targets.push(e);
    }
  }

  write(w: ByteWriter): void {
    w.u16(this.targets.length);
    for (const e of this.targets) w.u32(e.id);
  }
}
