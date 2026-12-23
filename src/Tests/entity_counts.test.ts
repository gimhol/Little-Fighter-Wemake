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
});
