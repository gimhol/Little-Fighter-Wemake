import { CollisionStore } from "@/LFW/collision/CollisionStore";
import type { Collision } from "@/LFW/collision/Collision";

let next_uid = 1;

function make(id: number, aid: number, vid: number, m_distance: number, rest = 0): Collision {
  return {
    id,
    uid: next_uid++,
    aid,
    vid,
    m_distance,
    rest,
    handlers: [],
    lfw: { new_id: next_uid++ },
  } as unknown as Collision;
}

describe("CollisionStore", () => {
  test("add / forEach / get / size", () => {
    const store = new CollisionStore({} as never);
    const a = make(1, 10, 20, 5);
    const b = make(2, 10, 30, 6);
    store.add(a);
    store.add(b);

    expect(store.size).toBe(2);
    const seen: Collision[] = [];
    store.forEach((c) => seen.push(c));
    expect(seen).toEqual([a, b]);
    expect(store.get(a.uid)).toBe(a);
    expect(store.get(b.uid)).toBe(b);
    expect(store.get(999)).toBeUndefined();
  });

  test("同一个 id 保留 m_distance 更小的", () => {
    const store = new CollisionStore({} as never);
    const far = make(1, 10, 20, 9);
    const near = make(1, 10, 21, 3);
    store.add(far);
    store.add(near);

    expect(store.size).toBe(1);
    expect(store.get(near.uid)).toBe(near);
    expect(store.get(far.uid)).toBeUndefined();
    expect(store.first(10, 20)).toBeUndefined();
    expect(store.first(10, 21)).toBe(near);
    expect(store.has(10, 20)).toBe(false);
    expect(store.has(10, 21)).toBe(true);
  });

  test("更远的同 id 碰撞被忽略", () => {
    const store = new CollisionStore({} as never);
    const near = make(1, 10, 20, 3);
    const far = make(1, 10, 21, 9);
    store.add(near);
    store.add(far);

    expect(store.size).toBe(1);
    expect(store.get(near.uid)).toBe(near);
    expect(store.has(10, 21)).toBe(false);
  });

  test("同一对实体可以有多条碰撞", () => {
    const store = new CollisionStore({} as never);
    const a = make(1, 10, 20, 1);
    const b = make(2, 10, 20, 2);
    store.add(a);
    store.add(b);

    expect(store.size).toBe(2);
    expect(store.first(10, 20)).toBe(a);
    expect(store.collect(10, 20)).toEqual([a, b]);
    expect(store.collect(11, 20)).toEqual([]);
  });

  test("begin_step 清掉本步索引，保留被引用的对象", () => {
    const store = new CollisionStore({} as never);
    const a = make(1, 10, 20, 1);
    store.add(a);
    store.retain(a.uid);
    store.begin_step();

    expect(store.size).toBe(0);
    expect(store.has(10, 20)).toBe(false);
    expect(store.get(a.uid)).toBe(a);

    store.release(a.uid);
    store.begin_step();
    expect(store.get(a.uid)).toBeUndefined();
  });

  test("reset 清空全部", () => {
    const store = new CollisionStore({} as never);
    const a = make(1, 10, 20, 1);
    store.add(a);
    store.retain(a.uid);
    store.reset();

    expect(store.size).toBe(0);
    expect(store.get(a.uid)).toBeUndefined();
    expect(store.has(10, 20)).toBe(false);
  });

  test("to_snapshot 只导出被引用的碰撞", () => {
    const store = new CollisionStore({} as never);
    const a = make(1, 10, 20, 1, 2);
    const b = make(2, 10, 30, 2, 0);
    store.add(a);
    store.add(b);
    store.retain(a.uid);

    const list = store.to_snapshot();
    expect(list.length).toBe(1);
    expect(list[0].uid).toBe(a.uid);
    expect(list[0].rest).toBe(2);
  });
});
