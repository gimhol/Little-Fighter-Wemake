import { EntitySections } from "@/LFW/EntitySections";
import type { Entity } from "@/LFW/entity/Entity";

function make(at: { x: number, z?: number }) {
  return { x: at.x, z: at.z ?? 0 } as Entity;
}

function setup() {
  const sections = new EntitySections({} as never);
  const target = make({ x: 150, z: 10 });
  const left_same = make({ x: 100, z: 0 });
  const left_far = make({ x: -200, z: 0 });
  const right_same = make({ x: 200, z: 0 });
  const right_far = make({ x: 600, z: 0 });
  for (const e of [left_far, left_same, target, right_same, right_far])
    sections.add(e);
  return { sections, target, left_same, left_far, right_same, right_far };
}

test("left_near 返回左侧最近的实体", () => {
  const { sections, target, left_same } = setup();
  expect(sections.left_near(target)).toBe(left_same);
});

test("right_near 返回右侧最近的实体", () => {
  const { sections, target, right_same } = setup();
  expect(sections.right_near(target)).toBe(right_same);
});

test("同一区段内的实体会参与左右就近判定", () => {
  const sections = new EntitySections({} as never);
  const target = make({ x: 150 });
  const left = make({ x: 149 });
  const right = make({ x: 151 });
  for (const e of [left, target, right]) sections.add(e);
  expect(sections.left_near(target)).toBe(left);
  expect(sections.right_near(target)).toBe(right);
});

test("同侧距离相同时取Z更近的实体", () => {
  const sections = new EntitySections({} as never);
  const target = make({ x: 300, z: 0 });
  const z_far = make({ x: 200, z: 100 });
  const z_near = make({ x: 200, z: 10 });
  for (const e of [z_far, z_near, target]) sections.add(e);
  expect(sections.left_near(target)).toBe(z_near);
});

test("没有对应方向的实体时返回 null", () => {
  const sections = new EntitySections({} as never);
  const target = make({ x: 0 });
  sections.add(target);
  expect(sections.left_near(target)).toBeNull();
  expect(sections.right_near(target)).toBeNull();
});
