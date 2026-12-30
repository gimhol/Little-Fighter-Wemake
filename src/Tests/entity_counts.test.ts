import { EntityCounts } from "@/LFW/EntityCounts";
import { ByteReader } from "@/LFW/utils/ByteReader";
import { ByteWriter } from "@/LFW/utils/ByteWriter";

describe("EntityCounts", () => {
  test("按 x 所在区段和队伍分别统计，reverse 返回其他队伍数量", () => {
    const counts = new EntityCounts(100);
    counts.add(10, 1);
    counts.add(49, 1);
    counts.add(40, 2);
    counts.add(150, 2);

    expect(counts.count(0, 1)).toBe(2);
    expect(counts.count(0, 2)).toBe(1);
    expect(counts.count(0, 1, true)).toBe(1);
    expect(counts.count(0, 99)).toBe(0);
    expect(counts.count(0, 99, true)).toBe(3);
    expect(counts.count(50, 1)).toBe(0);
    expect(counts.count(150, 2)).toBe(1);
    expect(counts.count(150, 2, true)).toBe(0);
  });

  test("独立队伍 team 0 不会与总数混淆", () => {
    const counts = new EntityCounts(100);
    counts.add(0, 0);
    counts.add(0, 1);
    counts.add(0, 1);

    expect(counts.count(0, 0)).toBe(1);
    expect(counts.count(0, 0, true)).toBe(2);
    expect(counts.count(0, 1)).toBe(2);
    expect(counts.count(0, 1, true)).toBe(1);
  });

  test("clear 后不保留上一帧计数，空区段返回 0", () => {
    const counts = new EntityCounts(100);
    counts.add(-120, 1);
    counts.add(50, 2);

    expect(counts.count(-100, 1)).toBe(1);
    expect(counts.count(50, 2)).toBe(1);

    counts.clear();

    expect(counts.count(-120, 1)).toBe(0);
    expect(counts.count(50, 2)).toBe(0);
    expect(counts.count(50, 2, true)).toBe(0);
    expect(counts.count(999, 1)).toBe(0);
  });

  test("区段缓存可复用，也可切换回之前的区段", () => {
    const counts = new EntityCounts(100);
    counts.add(10, 1);
    counts.add(20, 1);
    counts.add(150, 2);
    counts.add(30, 2);
    counts.add(160, 2);

    expect(counts.count(0, 1)).toBe(2);
    expect(counts.count(150, 2)).toBe(2);
    expect(counts.count(0, 2)).toBe(1);
    expect(counts.count(0, 1, true)).toBe(1);
  });

  test("total 不区分队伍，write/read 支持快照读写", () => {
    const counts = new EntityCounts(100);
    counts.add(10);
    counts.add(20, 1);
    counts.add(150);
    counts.add(-120, 1);

    expect(counts.total(0)).toBe(2);
    expect(counts.total(150)).toBe(1);
    expect(counts.total(-120)).toBe(1);

    const view = new DataView(new ArrayBuffer(1024));
    const w = new ByteWriter(view);
    counts.write(w);

    const restored = new EntityCounts(100);
    restored.add(999, 2);
    const r = new ByteReader(view, 0, w.off);
    restored.read(r);

    expect(r.off).toBe(w.off);
    expect(restored.total(0)).toBe(2);
    expect(restored.total(150)).toBe(1);
    expect(restored.total(-120)).toBe(1);
    expect(restored.total(999)).toBe(0);
    expect(restored.count(0, 0)).toBe(2);
  });

  test("advantage 返回 [-100, 100] 的整数优势程度", () => {
    const counts = new EntityCounts(100);
    counts.add(0, 1);
    counts.add(0, 1);
    counts.add(0, 2);

    expect(counts.advantage(0, 1)).toBe(33);
    expect(counts.advantage(0, 2)).toBe(-33);
    expect(counts.advantage(0, 3)).toBe(-100);
    expect(counts.advantage(999, 1)).toBe(0);

    counts.clear();
    counts.add(0, 1);
    expect(counts.advantage(0, 1)).toBe(100);
  });

  test("advantage3 合并左中右三个区段计算优势程度", () => {
    const counts = new EntityCounts(100);
    counts.add(-100, 1); // -1
    counts.add(0, 1); // 0
    counts.add(110, 1); // 1
    counts.add(-120, 2); // -1
    counts.add(250, 2); // 3，不在左中右范围

    expect(counts.advantage3(0, 1)).toBe(50);
    expect(counts.advantage3(0, 2)).toBe(-50);
    expect(counts.advantage3(250, 1)).toBe(-100);
    expect(counts.advantage3(9999, 1)).toBe(0);

    counts.clear();
    expect(counts.advantage3(0, 1)).toBe(0);
  });

  test("advantage2 合并当前区段与离目标更近的相邻区段", () => {
    const counts = new EntityCounts(100);
    counts.add(0, 1); // 0
    counts.add(10, 2); // 0
    counts.add(110, 1); // 1
    counts.add(-110, 2); // -1
    counts.add(210, 1); // 2，不应计入二区间

    expect(counts.advantage2(0, 1, 250)).toBe(33);
    expect(counts.advantage2(0, 1, -250)).toBe(-33);
    expect(counts.advantage2(0, 2, 250)).toBe(-33);
    expect(counts.advantage2(9999, 1, 10000)).toBe(0);
    // x=140 在当前区段中心(100)右侧，即使目标(130)在自身左边，也应选右邻区段
    expect(counts.advantage2(140, 1, 130)).toBe(100);
  });

  test("advantage2 可排除指定位置的己方单位", () => {
    const counts = new EntityCounts(100);
    counts.add(0, 1); // 自己
    counts.add(10, 2); // 敌人
    counts.add(110, 1); // 友军
    counts.add(-110, 2); // 敌人

    expect(counts.advantage2(0, 1, 250)).toBe(33);
    expect(counts.advantage2(0, 1, 250, 0)).toBe(0);
  });

  test("advantage_front 合并当前区段与面朝方向相邻区段", () => {
    const counts = new EntityCounts(100);
    counts.add(0, 1); // 0
    counts.add(10, 2); // 0
    counts.add(110, 1); // 1
    counts.add(-110, 2); // -1
    counts.add(210, 1); // 2

    expect(counts.advantage_front(0, 1, 1)).toBe(33);
    expect(counts.advantage_front(0, 1, -1)).toBe(-33);
    expect(counts.advantage_front(0, 2, 1)).toBe(-33);
    expect(counts.advantage_front(9999, 1, 1)).toBe(0);
  });

  test("f1 / f2 / f3 分别统计当前区段加前方 1 / 2 / 3 段", () => {
    const counts = new EntityCounts(100);
    counts.add(0, 1); // 0
    counts.add(10, 2); // 0
    counts.add(110, 1); // 1
    counts.add(210, 2); // 2
    counts.add(310, 1); // 3

    expect(counts.f1(0, 1, 1)).toBe(33);
    expect(counts.f2(0, 1, 1)).toBe(0);
    expect(counts.f3(0, 1, 1)).toBe(20);
    expect(counts.advantage_front(0, 1, 1)).toBe(counts.f1(0, 1, 1));
  });
});
