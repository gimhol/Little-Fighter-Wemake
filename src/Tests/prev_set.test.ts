import { PrevSet } from "../LFW/base/PrevMap";

test("PrevSet: 本帧 add 在 commit 前对 has 不可见", () => {
  const set = new PrevSet<string>();
  set.begin();
  set.add("a");
  expect(set.has_draft("a")).toBe(true);
  expect(set.has("a")).toBe(false);
  set.commit();
  expect(set.has("a")).toBe(true);
  expect(set.size).toBe(1);
});

test("PrevSet: 新一帧没 add 的值不会残留上一帧", () => {
  const set = new PrevSet<string>();
  set.begin();
  set.add("a");
  set.commit();
  set.begin();
  set.add("b");
  set.commit();
  expect(set.has("a")).toBe(false);
  expect(set.has("b")).toBe(true);
  expect([...set.curr]).toEqual(["b"]);
});
