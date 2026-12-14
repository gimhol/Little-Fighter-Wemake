import type { Collision } from "./Collision";
import { NestedMultiMap } from "../utils/container_help/nested_multi_map";

export class CollisionStore {
  private readonly _by_id = new Map<number, Collision>();
  private readonly _pair = new NestedMultiMap<number, number, Collision>();

  get size(): number {
    return this._by_id.size;
  }

  add(collision: Collision): void {
    const prev = this._by_id.get(collision.id);
    if (prev && prev.m_distance <= collision.m_distance) return;
    if (prev) this._pair.delete(prev.aid, prev.vid);
    this._by_id.set(collision.id, collision);
    this._pair.add(collision.aid, collision.vid, collision);
  }

  get(id: number): Collision | undefined {
    return this._by_id.get(id);
  }

  forEach(fn: (collision: Collision) => void): void {
    this._by_id.forEach(fn);
  }

  clear(): void {
    this._by_id.clear();
    this._pair.clear();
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
}
