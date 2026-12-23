import { read_object, fields, int, map, obj, str, todo } from "../LFW/fields";
import { frame_info_fields, frame_info_new } from "../LFW/defines/IFrameInfo";

interface IChild {
  a: number;
  b?: string | null;
}

function child_new(): IChild {
  return { a: 0 };
}

const child_fields = fields<IChild>({
  a: int("A"),
  b: str("B", { nullable: true }),
});

interface IParent {
  name: string;
  child?: IChild | null;
  children?: IChild[] | null;
  single_or_many?: IChild | IChild[] | null;
  table?: Record<string, IChild> | null;
  tags?: string[] | null;
  any_value?: unknown;
}

const parent_fields = fields<IParent>({
  name: str("名字"),
  child: obj("子对象", { nullable: true, fields: child_fields, init: child_new }),
  children: obj("子对象数组", { nullable: true, array: true, fields: child_fields, init: child_new }),
  single_or_many: obj("单值或数组", { nullable: true, array: "auto", fields: child_fields, init: child_new }),
  table: map("键值映射", { nullable: true, value: obj("", { fields: child_fields, init: child_new }) }),
  tags: str("标签", { nullable: true, array: true }),
  any_value: todo("任意值", { nullable: true }),
});

function parent_new(): IParent {
  return { name: "default" };
}

describe("cook_object", () => {
  test("拷贝声明的字段，缺失字段保留 init 默认值，丢弃未知字段", () => {
    const ret = read_object(parent_fields, { name: "n", extra: 123 }, parent_new);
    expect(ret).toEqual({ name: "n" });
    expect(ret).not.toHaveProperty("extra");
  });

  test("递归处理对象、数组、array: 'auto' 和 map，且不修改 source", () => {
    const child = { b: "b" };
    const source = {
      name: "n",
      child,
      children: [{ b: "x" }, { a: 2 }],
      single_or_many: [{ a: 1 }],
      table: { k: { b: "v" } },
      tags: ["t1", "t2"],
    };
    const ret = read_object(parent_fields, source, parent_new);

    expect(ret.child).toEqual({ a: 0, b: "b" });
    expect(ret.child).not.toBe(child);
    expect(child).toEqual({ b: "b" });
    expect(ret.children).toEqual([{ a: 0, b: "x" }, { a: 2 }]);
    expect(ret.children![0]).not.toBe(ret.children![1]);
    expect(ret.single_or_many).toEqual([{ a: 1 }]);
    expect(ret.table).toEqual({ k: { a: 0, b: "v" } });
    expect(ret.tags).toEqual(["t1", "t2"]);
  });

  test("array: 'auto' 的单值也按其对象定义处理", () => {
    const ret = read_object(parent_fields, { name: "n", single_or_many: { b: "one" } }, parent_new);
    expect(ret.single_or_many).toEqual({ a: 0, b: "one" });
  });

  test("nullable 字段本身允许 null，但数组元素不允许 null/undefined", () => {
    expect(read_object(parent_fields, { name: "n", child: null, children: null }, parent_new)).toMatchObject({
      child: null,
      children: null,
    });
    expect(() => read_object(parent_fields, { name: "n", children: [null] }, parent_new)).toThrow("root.children[0]");
    expect(() => read_object(parent_fields, { name: "n", children: [undefined] }, parent_new)).toThrow("root.children[0]");
    expect(() => read_object(parent_fields, { name: "n", tags: ["ok", null] }, parent_new)).toThrow("root.tags[1]");
  });

  test("source 中的非法值会被校验并报错", () => {
    expect(() => read_object(parent_fields, { name: 1, tags: ["ok", 2] }, parent_new)).toThrow(/root\.name[\s\S]*root\.tags\[1\]/);
    expect(() => read_object(parent_fields, { name: "n", table: { k: { a: "bad" } } }, parent_new)).toThrow("root.table.k.a");
  });

  test("根值不是普通对象时抛错", () => {
    for (const bad of [null, undefined, [], "str", 1]) {
      expect(() => read_object(parent_fields, bad, parent_new)).toThrow("cook_object failed!");
    }
  });

  test("可处理真实字段定义：部分 source + frame_info_new 默认值", () => {
    const ret = read_object(
      frame_info_fields,
      { id: "f", name: "n", state: 1, wait: 2, centerx: 3, centery: 4, width: 5, height: 6, next: { wait: 3 } },
      frame_info_new,
    );
    expect(ret).toMatchObject({ id: "f", name: "n", width: 5, height: 6, uid: -1 });
    expect(ret.next).toEqual({ wait: 3 });
    expect(ret.uid).toBe(-1);
  });
});
