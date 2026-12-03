import { CaseConverter } from "../LFW/CaseConverter";
import { Factory } from "../LFW/Factory";

/** register_component 只读取静态成员，测试用假组件即可 */
const make = (TAGS: unknown) => ({ TAGS }) as unknown as Parameters<typeof Factory.register_component>[0];

const ArrayTagComponent = make(["ArrayTagComponent", "array_tag_alias"]);
const StringTagComponent = make("StringTagComponent");

describe("CaseConverter.flat 归一化", () => {
  test("大小写与分隔符不同的写法归一化结果一致", () => {
    for (const name of [
      "PlayerKeyText",
      "player_key_text",
      "player-key-text",
      "PLAYER KEY TEXT",
      "player.key.text",
      "playerkeytext",
    ]) {
      expect(CaseConverter.flat(name)).toBe("playerkeytext");
    }
  });
});

describe("Factory 组件宽松命名", () => {
  beforeAll(() => {
    Factory.register_component(ArrayTagComponent);
    Factory.register_component(StringTagComponent);
  });

  test("精确命名仍可查找", () => {
    expect(Factory.get_component("ArrayTagComponent")).toBe(ArrayTagComponent);
    expect(Factory.components.get("ArrayTagComponent")).toBe(ArrayTagComponent);
  });

  test("大小写与分隔符不同的写法均可查找", () => {
    for (const name of [
      "arrayTagComponent",
      "array_tag_component",
      "array-tag-component",
      "ARRAY_TAG_COMPONENT",
      "array tag component",
      "ARRAY-TAG-COMPONENT",
      "arraytagcomponent",
      "  array---tag___component  ",
    ]) {
      expect(Factory.get_component(name)).toBe(ArrayTagComponent);
    }
  });

  test("TAGS 为字符串时同样支持宽松命名", () => {
    expect(Factory.get_component("StringTagComponent")).toBe(StringTagComponent);
    expect(Factory.get_component("string_tag_component")).toBe(StringTagComponent);
    expect(Factory.get_component("string-tag-component")).toBe(StringTagComponent);
  });

  test("多标签的别名也可查找", () => {
    expect(Factory.get_component("array_tag_alias")).toBe(ArrayTagComponent);
    expect(Factory.get_component("ArrayTagAlias")).toBe(ArrayTagComponent);
    expect(Factory.get_component("array-tag-alias")).toBe(ArrayTagComponent);
  });

  test("未注册的名字返回 undefined", () => {
    expect(Factory.get_component("not_exists_component")).toBeUndefined();
    expect(Factory.get_component("")).toBeUndefined();
  });
});
