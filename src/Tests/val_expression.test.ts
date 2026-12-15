import {
  EntityValExpression,
  type IEntityValExpressionOptions,
} from "../LFW/base/EntityValExpression";
import { ValBagStore } from "../LFW/base/ValBagStore";
import {
  ValExpression,
  type IValFunction,
} from "../LFW/base/ValExpression";
import { Randoming } from "../LFW/helper/Randoming";
import { MersenneTwister } from "../LFW/utils/math/MersenneTwister";
import { ByteReader } from "../LFW/utils/ByteReader";
import { ByteWriter } from "../LFW/utils/ByteWriter";

class FakeMt {
  mark = "";
  calls: unknown[][] = [];
  range(min: number, max: number): number {
    this.calls.push(["range", this.mark, min, max]);
    return min;
  }
  pick(list: number[]): number {
    this.calls.push(["pick", this.mark, ...list]);
    return list[0];
  }
}

type GetArg = Parameters<EntityValExpression["get"]>[0];

const frame = { width: 96, height: 48, centerx: 50, centery: 30 };

const make_entity = (mt: FakeMt, val_bags = new ValBagStore()): GetArg =>
  ({ frame, lfw: { mt }, world: { val_bags } }) as unknown as GetArg;

const eval_src = (
  src: string,
  mt = new FakeMt(),
  options?: IEntityValExpressionOptions,
): number => new EntityValExpression(src, options).get(make_entity(mt));

test("字面量、优先级与结合性", () => {
  expect(eval_src("1+2*3")).toBe(7);
  expect(eval_src("(1+2)*(3+4)")).toBe(21);
  expect(eval_src("-(2+3)*4")).toBe(-20);
  expect(eval_src("8/2/2")).toBe(2);
  expect(eval_src("2+3*4-6/3")).toBe(12);
  expect(eval_src(".5*2")).toBe(1);
});

test("变量与空白", () => {
  expect(eval_src("w/2+cx")).toBe(98);
  expect(eval_src(" h * 2 ")).toBe(96);
  expect(eval_src("\nw\n+\ncy")).toBe(126);
});

test("vars 可注入/覆盖", () => {
  expect(eval_src("w", new FakeMt(), { vars: { w: () => 5 } })).toBe(5);
});

test("ValExpression 可脱离 Entity 使用", () => {
  const functions = new Map<string, IValFunction<{ v: number }>>();
  functions.set("double", (args) => (target) => args[0]!(target) * 2);
  const expr = new ValExpression<{ v: number }>("double(v) + 1", {
    tag: "generic",
    vars: { v: (target) => target.v },
    functions,
  });
  expect(expr.get({ v: 3 })).toBe(7);
});

test("解析失败返回错误状态，不抛异常", () => {
  const vars = { v: (target: { v: number }) => target.v };
  const ok = new ValExpression("v + 1", { tag: "t", vars });
  expect(ok.get({ v: 2 })).toBe(3);
  expect(ok.err).toBeUndefined();

  const functions = new Map<string, IValFunction<{ v: number }>>();
  functions.set("bad", () => "bad args");
  const bad = new ValExpression("bad()", { tag: "t", vars, functions });
  expect(bad.get({ v: 2 })).toBe(0);
  expect(bad.err).toContain("bad args");

  const syntax = new ValExpression("v +", { tag: "t", vars });
  expect(syntax.get({ v: 2 })).toBe(0);
  expect(syntax.err).toContain("unexpected end of expression");
});

test("rand: 参数顺序与 mark", () => {
  const mt = new FakeMt();
  eval_src("rand(-w/6, w/6)", mt, { tag: "gen_x" });
  expect(mt.calls).toEqual([["range", "gen_x", -16, 16]]);

  const mt2 = new FakeMt();
  expect(eval_src("rand(0, 4) + rand(10, 20)", mt2, { tag: "g" })).toBe(10);
  expect(mt2.calls).toEqual([
    ["range", "g", 0, 4],
    ["range", "g", 10, 20],
  ]);
});

test("pick: 列表原样传递", () => {
  const mt = new FakeMt();
  expect(eval_src("pick(1,2,2,3)", mt, { tag: "gen_dvx" })).toBe(1);
  expect(mt.calls).toEqual([["pick", "gen_dvx", 1, 2, 2, 3]]);
});

test("bag: 摸牌语义（抽完前不重复，补牌排除刚抽中）", () => {
  const mt = new FakeMt();
  const expr = new EntityValExpression("bag(1, 2, 3)", { tag: "bag" });
  const e = make_entity(mt);
  expect([expr.get(e), expr.get(e), expr.get(e), expr.get(e)]).toEqual([1, 2, 3, 1]);
  expect(mt.calls).toEqual([
    ["range", "bag", 0, 3],
    ["range", "bag", 0, 2],
    ["range", "bag", 0, 1],
    ["range", "bag", 0, 2],
  ]);
});

test("bag: 单参数恒等", () => {
  const mt = new FakeMt();
  const expr = new EntityValExpression("bag(7)", { tag: "bag" });
  const e = make_entity(mt);
  expect([expr.get(e), expr.get(e)]).toEqual([7, 7]);
});

test("bag: 不同世界状态隔离", () => {
  const expr = new EntityValExpression("bag(1, 2, 3)", { tag: "bag" });
  const e1 = make_entity(new FakeMt(), new ValBagStore());
  const e2 = make_entity(new FakeMt(), new ValBagStore());
  expect(expr.get(e1)).toBe(1);
  expect(expr.get(e2)).toBe(1);
});

test("bag: 与 Randoming 摸牌模式逐次一致", () => {
  const ref = new Randoming("bag", [-4, -3, -2, -1, 0, 1, 2, 3, 4], new MersenneTwister(1234));
  const expr = new EntityValExpression("bag(-4, -3, -2, -1, 0, 1, 2, 3, 4)", { tag: "bag" });
  const e = { frame, lfw: { mt: new MersenneTwister(1234) }, world: { val_bags: new ValBagStore() } } as unknown as GetArg;
  for (let i = 0; i < 100; ++i) expect(expr.get(e)).toBe(ref.get());
});

test("bag: 状态随世界快照恢复，快照后新建的 bag 状态会被清空", () => {
  const store = new ValBagStore();
  const mt = new FakeMt();
  const e = make_entity(mt, store);
  const expr = new EntityValExpression("bag(1, 2, 3)", { tag: "bag" });
  expect(expr.get(e)).toBe(1);

  const view = new DataView(new ArrayBuffer(512));
  const writer = new ByteWriter(view);
  store.write(writer);

  expect(expr.get(e)).toBe(2);
  const later = new EntityValExpression("bag(7, 8)", { tag: "bag" });
  expect(later.get(e)).toBe(7);

  const reader = new ByteReader(view, 0, writer.off);
  store.read(reader);
  expect(reader.off).toBe(writer.off);
  expect(expr.get(e)).toBe(2);
  expect(later.get(e)).toBe(7);
});

test("flip: 走 pick([-1,1])", () => {
  const mt = new FakeMt();
  expect(eval_src("flip()", mt, { tag: "gen_facing" })).toBe(-1);
  expect(mt.calls).toEqual([["pick", "gen_facing", -1, 1]]);
});

test("round", () => {
  expect(eval_src("round(2.6)")).toBe(3);
  expect(eval_src("round(-2.6)")).toBe(-3);
  expect(eval_src("round(w/4)")).toBe(24);
});

test("解析错误：err 有值、get 返回 0", () => {
  const bad = [
    "w +",
    "ww",
    "foo(1)",
    "rand(1)",
    "pick()",
    "bag()",
    "flip(1)",
    "round()",
    "(w",
    "w)",
    "w$",
    "",
    "1e3",
  ];
  for (const src of bad) {
    const expr = new EntityValExpression(src, { tag: "t" });
    expect(expr.err).toBeTruthy();
    expect(expr.get(make_entity(new FakeMt()))).toBe(0);
  }
});

test("错误信息带 tag 与原因", () => {
  const expr = new EntityValExpression("ww", { tag: "gen_y" });
  expect(expr.err).toContain("[ValExpression] gen_y:");
  expect(expr.err).toContain("unknown identifier");
});
