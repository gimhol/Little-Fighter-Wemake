import { XMLElement } from "../DittoImpl/xml/XMLElement";
import { AnimationClip } from "three";
import { resolve_bg_model_path, select_bg_model_clip } from "../DittoImpl/renderer/bg_model_util";
import type { IBgData } from "../LFW/defines/IBgData";
import { bg_layer_info_new, bg_layer_model_path, is_bg_model_file } from "../LFW/defines/IBgLayerInfo";
import { xml_2_bg_layer, xml_x_bg_layer } from "../LFW/dat_translator/xml/xml_x_bg_layer";
import { preprocess_bg_data } from "../LFW/loader/preprocess_bg_data";

class FakeAttributes {
  readonly list: { name: string; value: string }[];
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
  setAttribute(name: string, value: string): void {
    const attr = this.attributes.list.find((v) => v.name === name);
    if (attr) attr.value = value;
    else this.attributes.list.push({ name, value });
  }
  removeAttribute(name: string): void {
    const index = this.attributes.list.findIndex((v) => v.name === name);
    if (index >= 0) this.attributes.list.splice(index, 1);
  }
}

function element(tag: string, values: Record<string, string> = {}): XMLElement {
  return new XMLElement(new FakeNode(tag, values) as unknown as Element);
}

const xml = {
  create: (tag: string) => element(tag),
};

describe("背景 3D 模型层数据", () => {
  it("从 <layer> 读取 model / 变换 / 动画属性", () => {
    const info = xml_2_bg_layer(
      element("layer", {
        model: "bg/demo/scene.glb",
        x: "120",
        y: "40",
        z: "-10",
        depth: "-5",
        scale: "0.5,0.25,1",
        rotation: "0,0.5,0",
        anim: "Idle",
        anim_loop: "0",
        anim_speed: "1.5",
        anim_reverse: "1",
        opacity: "0.8",
      }),
      2,
    );

    expect(info).toMatchObject({
      model: "bg/demo/scene.glb",
      x: 120,
      y: 40,
      z: -10,
      depth: -5,
      scale: { x: 0.5, y: 0.25, z: 1 },
      rotation: { x: 0, y: 0.5, z: 0 },
      anim: "Idle",
      anim_loop: 0,
      anim_speed: 1.5,
      anim_reverse: 1,
      opacity: 0.8,
    });
  });

  it("model 层 XML 往返保持字段", () => {
    const layer = bg_layer_info_new();
    layer.model = "!bg/demo/scene.glb";
    layer.x = 120;
    layer.y = 40;
    layer.z = -10;
    layer.depth = -5;
    layer.scale = { x: 0.5, y: 0.25, z: 1 };
    layer.rotation = { x: 0, y: 0.5, z: 0 };
    layer.anim = "*";
    layer.anim_loop = 0;
    layer.anim_speed = 1.5;
    layer.anim_reverse = 1;
    layer.opacity = 0.8;

    const parsed = xml_2_bg_layer(xml_x_bg_layer(xml as never, layer, "layer"), 0);
    expect(parsed).toEqual(layer);
  });

  it("只写了部分 model 属性时，往返不会凭空补全空轴", () => {
    const layer = bg_layer_info_new();
    layer.model = "bg/demo/scene.glb";
    layer.rotation = { z: 1 };
    layer.anim = "Idle";

    const parsed = xml_2_bg_layer(xml_x_bg_layer(xml as never, layer, "layer"), 0);
    expect(parsed.rotation).toEqual({ z: 1 });
    expect(parsed.scale).toBeUndefined();
    expect(parsed.anim).toBe("Idle");
  });

  it("文件名以 glb / gltf 结尾会被识别为模型层", () => {
    expect(bg_layer_model_path({ model: "bg/a/scene.glb" })).toBe("bg/a/scene.glb");
    expect(bg_layer_model_path({ file: "bg/a/scene.glb" })).toBe("bg/a/scene.glb");
    expect(bg_layer_model_path({ file: "!bg/a/scene.GLTF" })).toBe("!bg/a/scene.GLTF");
    expect(bg_layer_model_path({ file: "bg/a/scene.png" })).toBeUndefined();
    expect(bg_layer_model_path({ file: "bg/a/scene.glb.bak" })).toBeUndefined();
    expect(is_bg_model_file("?bg/a/scene.glb")).toBe(true);
    expect(is_bg_model_file("bg/a/scene.png")).toBe(false);
  });

  it("预处理时模型层不走图片加载", () => {
    const load_img = jest.fn(() => Promise.resolve({}));
    const lfw = { images: { load_img } };
    const layer = (patch: Partial<ReturnType<typeof bg_layer_info_new>>) => ({
      ...bg_layer_info_new(),
      ...patch,
    });
    const data: IBgData = {
      id: "model_bg",
      type: "background",
      base: { name: "Model BG" },
      layers: [
        layer({ model: "bg/demo/scene.glb" }),
        layer({ file: "bg/demo/ground.png" }),
        layer({ file: "bg/demo/props.gltf" }),
      ],
    };
    preprocess_bg_data(lfw as never, data, [] as never);
    expect(load_img).toHaveBeenCalledTimes(1);
    expect(load_img).toHaveBeenCalledWith("bg/demo/ground.png", "bg/demo/ground.png");
  });
});

describe("背景模型层路径与动画", () => {
  it("解析 ! / ? 路径前缀", () => {
    expect(resolve_bg_model_path("!bg/a/scene.glb")).toEqual({ path: "bg/a/scene.glb", exact: true });
    expect(resolve_bg_model_path("?bg/a/scene.glb")).toEqual({ path: "bg/a/scene.glb", exact: false });
    expect(resolve_bg_model_path("bg/a/scene.glb")).toEqual({ path: "bg/a/scene.glb", exact: true });
  });

  it("按名称或 * 选择动画片段", () => {
    const clips = [new AnimationClip("Idle", 1, []), new AnimationClip("Run", 1, [])];
    expect(select_bg_model_clip("*", clips)?.name).toBe("Idle");
    expect(select_bg_model_clip("Run", clips)?.name).toBe("Run");
    expect(select_bg_model_clip("Missing", clips)).toBeUndefined();
    expect(select_bg_model_clip(undefined, clips)).toBeUndefined();
  });
});
