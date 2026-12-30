import type { LFW, Entity } from ".";
import { abs, round } from "./utils/math/base";
import type { ByteReader } from "./utils/ByteReader";
import type { ByteWriter } from "./utils/ByteWriter";


export class EntitySections {
  readonly section: number;
  readonly lfw: LFW;
  readonly all: Entity[] = [];
  private readonly _buckets = new Map<number, Entity[]>();
  private _last_section = NaN;
  private _last_bucket?: Entity[];

  constructor(lfw: LFW, section: number = 300) {
    this.lfw = lfw;
    this.section = section;
  }

  private _bucket_at(section: number): Entity[] | undefined {
    if (section !== this._last_section) {
      this._last_section = section;
      this._last_bucket = this._buckets.get(section);
    }
    return this._last_bucket;
  }

  section_at(x: number): number {
    return round(x / this.section);
  }

  get(x: number): Entity[] {
    return this._bucket_at(this.section_at(x)) ?? [];
  }

  get_section(section: number): Entity[] {
    return this._bucket_at(section) ?? [];
  }

  clear(): void {
    this._buckets.clear();
    this.all.length = 0;
    this._last_section = NaN;
    this._last_bucket = undefined;
  }

  add(entity: Entity): void {
    const section = this.section_at(entity.x);
    let bucket = this._bucket_at(section);
    if (!bucket) {
      bucket = [];
      this._buckets.set(section, bucket);
      this._last_section = section;
      this._last_bucket = bucket;
    }
    bucket.push(entity);
    this.all.push(entity);
  }

  left_near(entity: Entity, predicate?: (e: Entity) => boolean): Entity | null {
    const center = this.section_at(entity.x);
    let best: Entity | null = null;
    let best_dx = Infinity;
    let best_dz = Infinity;
    for (const [section, bucket] of this._buckets) {
      if (section > center) continue;
      for (const e of bucket) {
        if (e === entity) continue;
        if (predicate && !predicate(e)) continue;
        const dx = entity.x - e.x;
        if (dx <= 0) continue;
        const dz = abs(entity.z - e.z);
        if (dx < best_dx || (dx === best_dx && dz < best_dz)) {
          best = e;
          best_dx = dx;
          best_dz = dz;
        }
      }
    }
    return best;
  }

  right_near(entity: Entity, predicate?: (e: Entity) => boolean): Entity | null {
    const center = this.section_at(entity.x);
    let best: Entity | null = null;
    let best_dx = Infinity;
    let best_dz = Infinity;
    for (const [section, bucket] of this._buckets) {
      if (section < center) continue;
      for (const e of bucket) {
        if (e === entity) continue;
        if (predicate && !predicate(e)) continue;
        const dx = e.x - entity.x;
        if (dx <= 0) continue;
        const dz = abs(entity.z - e.z);
        if (dx < best_dx || (dx === best_dx && dz < best_dz)) {
          best = e;
          best_dx = dx;
          best_dz = dz;
        }
      }
    }
    return best;
  }

  write(w: ByteWriter): void {
    const section_of = new Map<Entity, number>();
    for (const [section, bucket] of this._buckets) {
      for (const entity of bucket) section_of.set(entity, section);
    }
    w.u32(this.all.length);
    for (const entity of this.all) {
      w.f64(section_of.get(entity) ?? this.section_at(entity.x));
      w.u32(entity.id);
    }
  }

  read(r: ByteReader): void {
    this.clear();
    const n = r.u32();
    for (let i = 0; i < n; i++) {
      const section = r.f64();
      const entity = this.lfw.world.find_entity(r.u32());
      if (!entity) continue;
      let bucket = this._buckets.get(section);
      if (!bucket) {
        bucket = [];
        this._buckets.set(section, bucket);
      }
      bucket.push(entity);
      this.all.push(entity);
    }
    this._last_section = NaN;
    this._last_bucket = undefined;
  }
}
