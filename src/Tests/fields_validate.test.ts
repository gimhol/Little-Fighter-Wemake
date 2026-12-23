import { fields, obj, str, validate_fields } from "../LFW/fields";

interface IListInfo {
  list?: string[] | null
}

interface IAutoListInfo {
  list?: string | string[] | null
}

interface IRowInfo {
  x: string
}

interface IHolderInfo {
  rows?: IRowInfo[] | null
}

describe("validate_fields: nullable array", () => {
  const list_fields = fields<IListInfo>({
    list: str("列表", { nullable: true, array: true }),
  });

  test("字段本身仍可为 null 或缺省", () => {
    expect(validate_fields({ list: null }, list_fields)).toBe(true);
    expect(validate_fields({}, list_fields)).toBe(true);
  });

  test("字段本身可缺省，但元素不可为 null/undefined", () => {
    expect(validate_fields({ list: ["a", "b"] }, list_fields)).toBe(true);

    const errors: string[] = [];
    expect(validate_fields({ list: [null] }, list_fields, errors)).toBe(false);
    expect(errors.some(e => e.includes("root.list[0]"))).toBe(true);

    expect(validate_fields({ list: [undefined] }, list_fields)).toBe(false);

    const sparse = new Array<string>(2);
    sparse[1] = "a";
    expect(validate_fields({ list: sparse }, list_fields)).toBe(false);
  });

  test("array: 'auto' 的元素同样不可为 null", () => {
    const auto_fields = fields<IAutoListInfo>({
      list: str("列表", { nullable: true, array: "auto" }),
    });
    expect(validate_fields({ list: "a" }, auto_fields)).toBe(true);
    expect(validate_fields({ list: ["a"] }, auto_fields)).toBe(true);
    expect(validate_fields({ list: null }, auto_fields)).toBe(true);
    expect(validate_fields({ list: [null] }, auto_fields)).toBe(false);
  });

  test("对象数组的元素不可为 null", () => {
    const row_fields = fields<IRowInfo>({ x: str("x") });
    const holder_fields = fields<IHolderInfo>({
      rows: obj("行", { nullable: true, array: true, fields: row_fields, init: () => ({ x: '' }) }),
    });
    expect(validate_fields({ rows: [{ x: "a" }] }, holder_fields)).toBe(true);
    expect(validate_fields({ rows: [null] }, holder_fields)).toBe(false);
  });
});
