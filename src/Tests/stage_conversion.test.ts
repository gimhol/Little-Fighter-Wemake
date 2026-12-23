import { make_stage_info_list } from "@/LFW/dat_translator";

test("原版 stage 的 x 缺省与 -1000 转换", () => {
  const stages = make_stage_info_list([
    "<stage> id: 0",
    "<phase> bound: 1000",
    "id: 300 hp: 100 x: -1000",
    "id: 301 hp: 100",
    "id: 302 x: 123",
    "<phase_end>",
    "<stage_end>",
  ].join("\n"));
  const objects = stages[0]!.phases![0]!.objects!;
  expect(objects[0]!.id).toEqual(["300"]);
  expect(objects[0]!.x).toBeUndefined();
  expect("x" in objects[0]!).toBe(false);
  expect(objects[0]!.facing).toBeUndefined();
  expect(objects[1]!.x).toBe(1080);
  expect(objects[1]!.facing).toBe(-1);
  expect(objects[2]!.x).toBe(123);
});

test("bound 在条目之后也按原版规则回填缺省 x", () => {
  const stages = make_stage_info_list([
    "<stage> id: 1",
    "<phase>",
    "id: 300",
    "bound: 900",
    "id: 301",
    "id: 302 x: -100",
    "<phase_end>",
    "<stage_end>",
  ].join("\n"));
  const objects = stages[0]!.phases![0]!.objects!;
  expect(objects[0]!.x).toBe(980);
  expect(objects[1]!.x).toBe(980);
  expect(objects[2]!.x).toBe(-100);
  expect(objects[2]!.facing).toBe(1);
});

test("没有 bound 时，原版缺省 x 转成 500", () => {
  const stages = make_stage_info_list([
    "<stage> id: 2",
    "<phase>",
    "id: 300",
    "id: 301 x: -1000",
    "<phase_end>",
    "<stage_end>",
  ].join("\n"));
  const objects = stages[0]!.phases![0]!.objects!;
  expect(objects[0]!.x).toBe(500);
  expect(objects[1]!.x).toBeUndefined();
});
