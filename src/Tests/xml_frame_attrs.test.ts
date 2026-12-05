import { XMLElement } from "../DittoImpl/xml/XMLElement";
import { xml_2_frame } from "../LFW/dat_translator/xml/xml_x_frame";
import { xml_2_map } from "../LFW/dat_translator/xml/xml_x_map";

/** 只实现 XMLElement 读取所需的最小 DOM 节点 */
class FakeAttributes {
  private readonly list: { name: string; value: string }[];
  constructor(values: Record<string, string>) {
    this.list = Object.entries(values).map(([name, value]) => ({ name, value }));
  }
  get length(): number { return this.list.length; }
  item(i: number): { name: string; value: string } | null { return this.list[i] ?? null; }
}

class FakeNode {
  readonly tagName: string;
  readonly attributes: FakeAttributes;
  readonly children: FakeNode[] = [];
  textContent = "";

  constructor(tag: string, values: Record<string, string> = {}) {
    this.tagName = tag;
    this.attributes = new FakeAttributes(values);
  }
  getAttribute(name: string): string | null {
    for (let i = 0; i < this.attributes.length; i++) {
      const attr = this.attributes.item(i);
      if (attr?.name === name) return attr.value;
    }
    return null;
  }
}

function node(tag: string, values: Record<string, string> = {}, children: FakeNode[] = []): FakeNode {
  const ret = new FakeNode(tag, values);
  ret.children.push(...children);
  return ret;
}

function element(tag: string, values: Record<string, string> = {}, children: FakeNode[] = []): XMLElement {
  return new XMLElement(node(tag, values, children) as unknown as Element);
}

const INLINE: Record<string, string> = {
  id: "64",
  name: "on_ground",
  state: "1004",
  wait: "1201",
  center: "24,35",
  size: "48,48",
  landable: "1",
  state_label: "Weapon_OnGround",
  gravity_enabled: "1",
  dv: "1,2,3",
  sound: "data/001.wav",
};

describe("XMLElement <attrs>", () => {
  test("attr / has_attr / attrs / get_* 都认 <attrs>", () => {
    const el = element("frame", { id: "1" }, [
      node("attrs", { wait: "2", center: "24,35" }),
    ]);

    expect(el.attr("wait")).toBe("2");
    expect(el.has_attr("wait")).toBe(true);
    expect(el.has_attr("missing")).toBe(false);
    expect(el.get_num("wait")).toBe(2);
    expect(el.nums_attr("center")).toEqual([24, 35]);
    expect(el.attrs).toEqual([
      { name: "id", value: "1" },
      { name: "wait", value: "2" },
      { name: "center", value: "24,35" },
    ]);
    expect(el.as_object({})).toEqual({ id: "1", wait: "2", center: "24,35" });
  });

  test("元素自身属性优先，多个 <attrs> 后者覆盖前者", () => {
    const el = element("frame", { wait: "1" }, [
      node("attrs", { wait: "2", hp: "10", landable: "0" }),
      node("attrs", { wait: "3", mp: "20", landable: "1" }),
    ]);

    expect(el.get_num("wait")).toBe(1);
    expect(el.get_num("hp")).toBe(10);
    expect(el.get_num("mp")).toBe(20);
    expect(el.get_num("landable")).toBe(1);
  });

  test("只是读取属性，不会改写元素", () => {
    const el = element("frame", { id: "1" }, [node("attrs", { wait: "2" })]);
    expect(el.attr("wait")).toBe("2");
    expect(el.children.length).toBe(1);
    expect(el.children[0].tag).toBe("attrs");
    expect(el.attr("id")).toBe("1");
  });
});

describe("xml_2_frame <attrs>", () => {
  test("属性分组写法与内联写法等价", () => {
    const inline = xml_2_frame(element("frame", INLINE));
    const grouped = xml_2_frame(element("frame", {
      id: "64",
      name: "on_ground",
      state: "1004",
    }, [
      node("attrs", { wait: "1201", center: "24,35" }),
      node("attrs", { size: "48,48", landable: "1", state_label: "Weapon_OnGround" }),
      node("attrs", { dv: "1,2,3", sound: "data/001.wav", gravity_enabled: "1" }),
    ]));

    expect(grouped).toEqual(inline);
  });

  test("已解析的帧属性来自分组属性", () => {
    const info = xml_2_frame(element("frame", { id: "64" }, [
      node("attrs", { wait: "1201", center: "24,35" }),
      node("attrs", { size: "48,48", landable: "1" }),
    ]));

    expect(info.wait).toBe(1201);
    expect(info.centerx).toBe(24);
    expect(info.centery).toBe(35);
    expect(info.width).toBe(48);
    expect(info.height).toBe(48);
    expect(info.landable).toBe(1);
  });

  test("帧的子元素同样支持 <attrs>", () => {
    const inline = xml_2_frame(element("frame", { id: "1" }, [
      node("bdy", { kind: "0", qube: "16,16,19,19" }),
    ]));
    const grouped = xml_2_frame(element("frame", { id: "1" }, [
      node("bdy", {}, [node("attrs", { kind: "0", qube: "16,16,19,19" })]),
    ]));

    expect(grouped).toEqual(inline);
    expect(grouped.bdy?.[0]).toMatchObject({ kind: 0, x: 16, y: 16, w: 19, h: 19 });
  });

  test("xml_2_map 的 id/key 也能从 <attrs> 里取", () => {
    const entity = element("entity", {}, [
      node("frame", {}, [node("attrs", { id: "64", wait: "3" })]),
      node("frame", {}, [node("attrs", { key: "on_ground" })]),
    ]);

    const frames = xml_2_map(entity, "frame", xml_2_frame);
    expect(Object.keys(frames ?? {})).toEqual(["64", "on_ground"]);
  });
});
