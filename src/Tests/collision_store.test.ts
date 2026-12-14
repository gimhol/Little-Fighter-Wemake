import { CollisionStore } from "@/LFW/collision/CollisionStore";
import type { Collision } from "@/LFW/collision/Collision";

function make(id: number, aid: number, vid: number, m_distance: number): Collision {
  return { id, aid, vid, m_distance } as unknown as Collision;
}

describe("CollisionStore", () => {
  test("add / forEach / size", () => {
    const store = new CollisionStore();
    const a = make(1, 10, 20, 5);
    const b = make(2, 10, 30, 6);
    store.add(a);
    store.add(b);

    expect(store.size).toBe(2);
    const seen: Collision[] = [];
    store.forEach((c) => seen.push(c));
    expect(seen).toEqual([a, b]);
    expect(store.get(1)).toBe(a);
    expect(store.get(2)).toBe(b);
    expect(store.get(3)).toBeUndefined();
  });

  test("同一个 id 保留 m_distance 更小的", () => {
    const store = new CollisionStore();
    const far = make(1, 10, 20, 9);
    const near = make(1, 10, 21, 3);
    store.add(far);
    store.add(near);

    expect(store.size).toBe(1);
    expect(store.get(1)).toBe(near);
    expect(store.first(10, 20)).toBeUndefined();
    expect(store.first(10, 21)).toBe(near);
    expect(store.has(10, 20)).toBe(false);
    expect(store.has(10, 21)).toBe(true);
  });

  test("更远的同 id 碰撞被忽略", () => {
    const store = new CollisionStore();
    const near = make(1, 10, 20, 3);
    const far = make(1, 10, 21, 9);
    store.add(near);
    store.add(far);

    expect(store.size).toBe(1);
    expect(store.get(1)).toBe(near);
    expect(store.has(10, 21)).toBe(false);
  });

  test("同一对实体可以有多条碰撞", () => {
    const store = new CollisionStore();
    const a = make(1, 10, 20, 1);
    const b = make(2, 10, 20, 2);
    store.add(a);
    store.add(b);

    expect(store.size).toBe(2);
    expect(store.first(10, 20)).toBe(a);
    expect(store.collect(10, 20)).toEqual([a, b]);
    const out: Collision[] = [];
    expect(store.collect(10, 20, out)).toBe(out);
    expect(out).toEqual([a, b]);
    expect(store.collect(11, 20)).toEqual([]);
  });

  test("clear 清空两个索引", () => {
    const store = new CollisionStore();
    store.add(make(1, 10, 20, 1));
    store.clear();

    expect(store.size).toBe(0);
    expect(store.has(10, 20)).toBe(false);
    expect(store.get(1)).toBeUndefined();
  });
});
