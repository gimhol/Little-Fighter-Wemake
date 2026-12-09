import { PrevMap } from "../LFW/base/PrevMap";

test("PrevMap: 本帧写入在 commit 前对 get 不可见", () => {
  const map = new PrevMap<string, number>();
  map.begin();
  map.set("a", 1);
  expect(map.draft("a")).toBe(1);
  expect(map.get("a")).toBeUndefined();
  map.commit();
  expect(map.get("a")).toBe(1);
});

test("PrevMap: 新一帧没写入的 key 不会残留上一帧的值", () => {
  const map = new PrevMap<string, number>();
  map.begin();
  map.set("a", 1);
  map.commit();
  map.begin();
  map.set("b", 2);
  map.commit();
  expect(map.get("a")).toBeUndefined();
  expect(map.get("b")).toBe(2);
});

test("PrevMap: draft 支持 fallback", () => {
  const map = new PrevMap<string, number>();
  map.begin();
  expect(map.draft("a", 5)).toBe(5);
  map.set("a", 1);
  expect(map.draft("a", 5)).toBe(1);
});

test("PrevMap: 可遍历已提交的值", () => {
  const map = new PrevMap<string, number>();
  map.begin();
  map.set("a", 1);
  map.set("b", 2);
  map.commit();
  expect([...map.curr]).toEqual([
    ["a", 1],
    ["b", 2],
  ]);
});
