import { is_ball, is_fighter, is_weapon } from "../entity/type_check";
import { NestedMultiMap } from "../utils/container_help/nested_multi_map";
import { collision_copy, collision_read, collision_write, type Collision } from "./Collision";
import type { ICollisionSnapshot } from "./ICollisionSnapshot";
import type { LFW } from "../LFW";
import type { ByteWriter } from "../utils/ByteWriter";
import type { ByteReader } from "../utils/ByteReader";

export class CollisionStore {
  constructor(private readonly lfw: LFW) {}
  private readonly _by_key = new Map<number, Collision>();
  private readonly _by_uid = new Map<number, Collision>();
  private readonly _pair = new NestedMultiMap<number, number, Collision>();
  private readonly _refs = new Map<number, number>();
  private readonly _graves: Collision[] = [];

  get size(): number {
    return this._by_key.size;
  }

  acquire_shell(): Collision {
    return this._graves.pop() ?? ({} as Collision);
  }

  recycle_shell(collision: Collision): void {
    this._graves.push(collision);
  }

  add(collision: Collision): void {
    const key = this._key_of(collision);
    const prev = this._by_key.get(key);
    if (prev && prev.m_distance <= collision.m_distance) {
      this.recycle_shell(collision);
      return;
    }
    if (prev) this._drop(prev);
    this._by_key.set(key, collision);
    this._by_uid.set(collision.uid, collision);
    this._pair.add(collision.aid, collision.vid, collision);
  }

  copy(uid: number): number {
    const src = this._by_uid.get(uid);
    if (!src) return 0;
    const c = this.acquire_shell();
    collision_copy(src, c);
    c.uid = src.lfw.new_id;
    c.handlers = src.handlers.slice();
    this._by_uid.set(c.uid, c);
    return c.uid;
  }

  get(uid: number): Collision | undefined {
    return this._by_uid.get(uid);
  }

  forEach(fn: (collision: Collision) => void): void {
    this._by_key.forEach(fn);
  }

  begin_step(): void {
    this._by_key.clear();
    this._pair.clear();
    this._sweep();
  }

  reset(): void {
    this._by_key.clear();
    this._pair.clear();
    this._by_uid.clear();
    this._refs.clear();
  }

  retain(uid: number): void {
    this._refs.set(uid, (this._refs.get(uid) ?? 0) + 1);
  }

  release(uid: number): void {
    const n = this._refs.get(uid);
    if (!n) return;
    if (n > 1) this._refs.set(uid, n - 1);
    else this._refs.delete(uid);
  }

  first(aid: number, vid: number): Collision | undefined {
    return this._pair.first(aid, vid);
  }

  has(aid: number, vid: number): boolean {
    return this._pair.has(aid, vid);
  }

  collect(aid: number, vid: number, out: Collision[] = []): Collision[] {
    return this._pair.collect(aid, vid, out);
  }

  write(w: ByteWriter): void {
    let n = 0;
    for (const uid of this._refs.keys()) if (this._by_uid.has(uid)) n++;
    w.u32(n);
    for (const uid of this._refs.keys()) {
      const c = this._by_uid.get(uid);
      if (!c) continue;
      w.u32(this._refs.get(uid) ?? 1);
      collision_write(w, c);
    }
  }

  read(r: ByteReader): void {
    this.reset();
    const n = r.u32();
    for (let i = 0; i < n; i++) {
      const refs = r.u32();
      const c = collision_read(this.lfw, r);
      if (!c) continue;
      this._by_uid.set(c.uid, c);
      if (refs > 0) this._refs.set(c.uid, refs);
    }
  }
  to_snapshot(): ICollisionSnapshot[] {
    const ret: ICollisionSnapshot[] = [];
    for (const uid of this._refs.keys()) {
      const c = this._by_uid.get(uid);
      if (c) ret.push({ uid: c.uid, aid: c.aid, vid: c.vid, adata_id: c.adata_id, vdata_id: c.vdata_id, aframe_id: c.aframe_id, bframe_id: c.bframe_id, itr_index: c.itr_index, bdy_index: c.bdy_index, ax: c.ax, ay: c.ay, az: c.az, vx: c.vx, vy: c.vy, vz: c.vz, dx: c.dx, dy: c.dy, dz: c.dz, m_distance: c.m_distance, rest: c.rest, mutual: c.mutual });
    }
    return ret;
  }

  restore(list: readonly ICollisionSnapshot[], build: (s: ICollisionSnapshot) => Collision | null): void {
    this.reset();
    for (const s of list) {
      const c = build(s);
      if (c) this._by_uid.set(c.uid, c);
    }
  }

  private _key_of(collision: Collision): number {
    return collision.rest ? collision.uid : collision.aid;
  }

  private _drop(collision: Collision): void {
    const key = this._key_of(collision);
    if (this._by_key.get(key) === collision) this._by_key.delete(key);
    this._pair.delete(collision.aid, collision.vid);
    if (this._by_uid.get(collision.uid) === collision) this._by_uid.delete(collision.uid);
    this._refs.delete(collision.uid);
    this.recycle_shell(collision);
  }

  private _sweep(): void {
    for (const [uid, collision] of this._by_uid) {
      if (this._refs.get(uid)) continue;
      this._by_uid.delete(uid);
      this._graves.push(collision);
    }
  }

  find_1(collision_ids: number[], predicate: (c: Collision) => unknown): Collision | undefined {
    for (let i = 0; i < collision_ids.length; i++) {
      const c = this.get(collision_ids[i]);
      if (c && predicate(c)) return c;
    }
    return void 0;
  }
  static readonly V_IS_FIGHTER = (c: Collision) => is_fighter(c.victim);
  static readonly V_IS_WEAPON = (c: Collision) => is_weapon(c.victim);
  static readonly V_IS_BALL = (c: Collision) => is_ball(c.victim);
  static readonly A_IS_FIGHTER = (c: Collision) => is_fighter(c.attacker);
  static readonly A_IS_WEAPON = (c: Collision) => is_weapon(c.attacker);
  static readonly A_IS_BALL = (c: Collision) => is_ball(c.attacker);
  readonly V_IS_FIGHTER = CollisionStore.V_IS_FIGHTER;
  readonly V_IS_WEAPON = CollisionStore.V_IS_WEAPON;
  readonly V_IS_BALL = CollisionStore.V_IS_BALL;
  readonly A_IS_FIGHTER = CollisionStore.A_IS_FIGHTER;
  readonly A_IS_WEAPON = CollisionStore.A_IS_WEAPON;
  readonly A_IS_BALL = CollisionStore.A_IS_BALL;
}
