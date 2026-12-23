/* eslint-disable @typescript-eslint/no-explicit-any */

// UINode 的运行时依赖会经由 action/Actor 反向引用 LFW 入口，形成循环；
// 测试里用轻量 LFW 占位打断循环，只验证节点构建与单位换算。
jest.mock("../LFW", () => ({
  LFW: class LFW {
    static readonly ZIPS: string[] = [];
  },
}));

import { Vector3 } from "three";
import { Ditto } from "../LFW/ditto/Instance";
import type { IXMLElement } from "../LFW/ditto/xml/IXMLElement";
import type { ICookedUIInfo } from "../LFW/loader/ui/ICookedUIInfo";
import { UINodeBuilder } from "../LFW/ui/UINodeBuilder";
import { cook_ui_info } from "../LFW/ui/cook_ui_info";
import { pixel_scale, px_to_ui, scale_css_px } from "../LFW/ui/px_unit";
import { xml_to_ui_info } from "../LFW/ui/xml_to_ui_info";

beforeAll(() => {
  Ditto.setup({
    Vector3: Vector3 as any,
    UINodeRenderer: class { /* 无头测试不渲染 */ } as any,
  } as any);
});

interface IStubScale {
  x: number;
  y: number;
}

function make_lfw(scale: IStubScale = { x: 2, y: 4 }, dp: IStubScale = { x: 1, y: 1 }) {
  return {
    settings: { screen_w: 800, screen_h: 450 },
    viewport: {
      get px_scale_x() { return scale.x; },
      get px_scale_y() { return scale.y; },
      get dp_scale_x() { return dp.x; },
      get dp_scale_y() { return dp.y; },
    },
    factory: { create_components: () => [] },
    t: (k: string) => k,
  } as any;
}

function cooked(over: Partial<ICookedUIInfo> = {}): ICookedUIInfo {
  return {
    id: "node",
    name: "node",
    pos: [0, 0, 0],
    scale: [1, 1, 1],
    center: [0, 0, 0],
    size_declared: true,
    pos_declared: true,
    values: {},
    component: [],
    ...over,
  } as ICookedUIInfo;
}

function el(values: Record<string, string>): IXMLElement {
  return {
    tag: "node",
    attrs: [],
    children: [],
    text: "",
    parent: void 0,
    attr: (name: string) => values[name],
    nums_attr: (name: string, sep = ",") =>
      values[name] == null ? void 0 : values[name].split(sep).map((s) => Number(s.trim())),
    as_object: () => void 0,
    action_str: () => "",
  } as unknown as IXMLElement;
}

describe("px_unit", () => {
  test("按渲染像素与逻辑视口求缩放", () => {
    expect(pixel_scale(1920, 800)).toBe(2.4);
    expect(pixel_scale(1067, 1067)).toBe(1);
  });

  test("渲染像素尺寸缺失或非法时按 1:1", () => {
    expect(pixel_scale(0, 800)).toBe(1);
    expect(pixel_scale(-1, 800)).toBe(1);
  });

  test("像素换算成逻辑单位", () => {
    expect(px_to_ui(100, 2.4)).toBeCloseTo(41.6667, 4);
    expect(px_to_ui(100, 0)).toBe(100);
  });

  test("缩放 CSS 长度串里的 px", () => {
    expect(scale_css_px("normal 16px/20px Arial", 0.5)).toBe("normal 8px/10px Arial");
    expect(scale_css_px("1.5px", 0.5)).toBe("0.75px");
    expect(scale_css_px("1em", 0.5)).toBe("1em");
    expect(scale_css_px(void 0, 0.5)).toBeUndefined();
  });
});

describe("px 数据解析", () => {
  test("XML 属性", () => {
    expect(xml_to_ui_info(el({ size: "100,50", px: "true" })).px).toBe(true);
    expect(xml_to_ui_info(el({ size: "100,50", px: "1" })).px).toBe(true);
    expect(xml_to_ui_info(el({ size: "100,50", px: "false" })).px).toBe(false);
    expect(xml_to_ui_info(el({ size: "100,50" })).px).toBeUndefined();
    expect(xml_to_ui_info(el({ size: "100,50", dp: "true" })).dp).toBe(true);
    expect(xml_to_ui_info(el({ size: "100,50", dp: "1" })).dp).toBe(true);
    expect(xml_to_ui_info(el({ size: "100,50", dp: "false" })).dp).toBe(false);
    expect(xml_to_ui_info(el({ size: "100,50" })).dp).toBeUndefined();
  });

  test("根节点 px 的尺寸取画布，不按数据 size 缩放", async () => {
    const lfw = { settings: { screen_w: 800, screen_h: 450 } } as any;
    const info = await cook_ui_info(lfw, { id: "page", px: true, size: "100,100" });
    expect(info.size).toEqual([800, 450, 0]);
    expect(info.size_declared).toBe(false);
    expect(info.follow_screen).toBe(true);

    const dp_info = await cook_ui_info(lfw, { id: "page_dp", dp: true, size: "100,100" });
    expect(dp_info.size).toEqual([800, 450, 0]);
    expect(dp_info.size_declared).toBe(false);
    expect(dp_info.follow_screen).toBe(true);

    const normal = await cook_ui_info(lfw, { id: "page2", size: "100,100,0" });
    expect(normal.size).toEqual([100, 100, 0]);
  });

  test("cook 保留布尔值", async () => {
    const lfw = { settings: { screen_w: 800, screen_h: 450 } } as any;
    const info = await cook_ui_info(lfw, { id: "x", px: true, size: "100,50" });
    expect(info.px).toBe(true);
    const dp_on = await cook_ui_info(lfw, { id: "w", dp: true, size: "100,50" });
    expect(dp_on.dp).toBe(true);
    const off = await cook_ui_info(lfw, { id: "y", px: false, size: "100,50" });
    expect(off.px).toBe(false);
    const missing = await cook_ui_info(lfw, { id: "z", size: "100,50" });
    expect(missing.px).toBeUndefined();
  });
});

describe("UINodeBuilder 的 px 模式", () => {
  test("尺寸与坐标按渲染像素换算，z 不换算", () => {
    const lfw = make_lfw();
    const node = UINodeBuilder.create(lfw, cooked({
      pos: [200, 100, 2],
      size: [200, 100, 0],
      px: true,
    }));
    expect(node.x).toBe(100);
    expect(node.y).toBe(25);
    expect(node.z).toBe(2);
    expect(node.w).toBe(100);
    expect(node.h).toBe(25);

    const normal = UINodeBuilder.create(lfw, cooked({
      pos: [200, 100, 0],
      size: [200, 100, 0],
    }));
    expect(normal.x).toBe(200);
    expect(normal.w).toBe(200);
  });

  test("图片推导的尺寸也按 px 换算", () => {
    const lfw = make_lfw();
    const node = UINodeBuilder.create(lfw, cooked({
      size: [120, 80, 0],
      size_declared: false,
      size_from_img: true,
      px: true,
    }));
    expect(node.w).toBe(60);
    expect(node.h).toBe(20);
  });

  test("未显式声明的 pos / size 保持原单位", () => {
    const lfw = make_lfw();
    const node = UINodeBuilder.create(lfw, cooked({
      pos: [80, 40, 0],
      pos_declared: false,
      size: [80, 40, 0],
      size_declared: false,
      px: true,
    }));
    expect(node.x).toBe(80);
    expect(node.y).toBe(40);
    expect(node.w).toBe(80);
    expect(node.h).toBe(40);
  });

  test("子节点继承 px，可用 false 退出", () => {
    const lfw = make_lfw();
    const root = UINodeBuilder.create(lfw, cooked({
      pos: [200, 100, 0],
      size: [200, 100, 0],
      px: true,
      items: [
        cooked({ id: "inherit", pos: [80, 40, 0], size: [80, 40, 0] }),
        cooked({ id: "off", pos: [80, 40, 0], size: [80, 40, 0], px: false }),
      ],
    }));
    const [inherit, off] = root.children;
    expect(inherit.px).toBe(true);
    expect(inherit.x).toBe(40);
    expect(inherit.y).toBe(10);
    expect(inherit.w).toBe(40);
    expect(inherit.h).toBe(10);

    expect(off.px).toBe(false);
    expect(off.x).toBe(80);
    expect(off.y).toBe(40);
    expect(off.w).toBe(80);
    expect(off.h).toBe(40);
  });

  test("对齐偏移、flex 长度、文本样式与描边统一换算", () => {
    const lfw = make_lfw();
    const node = UINodeBuilder.create(lfw, cooked({
      pos: [0, 0, 0],
      size: [100, 100, 0],
      px: true,
      alignment: { left: "left", top: "top", offset: { l: 10, r: 20, t: 30, b: 40 } },
      flex: {
        display: "flex",
        direction: "row",
        gap: 8,
        row_gap: 12,
        col_gap: 16,
        padding: "4,6,8,10",
      },
      style: {
        font: "16px Arial",
        padding_l: 4,
        padding_t: 8,
        line_width: 2,
        underline_width: 3,
        shadow_blur: 4,
        shadow_offset_x: 6,
        shadow_offset_y: 8,
      },
      outlineWidth: 2,
    }));
    // scale: x = 2, y = 4 → fx = 0.5, fy = 0.25
    expect(node.alignment?.offset).toEqual({ l: 5, r: 10, t: 7.5, b: 10 });
    expect(node.flex.row_gap).toBe(3);
    expect(node.flex.col_gap).toBe(8);
    expect(node.flex.padding).toEqual([1, 3, 2, 5]);
    expect(node.style.font).toBe("8px Arial");
    expect(node.style.padding_l).toBe(2);
    expect(node.style.padding_t).toBe(2);
    expect(node.style.line_width).toBe(1);
    expect(node.style.underline_width).toBe(1.5);
    expect(node.style.shadow_blur).toBe(2);
    expect(node.style.shadow_offset_x).toBe(3);
    expect(node.style.shadow_offset_y).toBe(2);
    expect(node.outlineWidth).toBe(1);
  });

  test("flex basis 按父节点主轴换算", () => {
    const lfw = make_lfw();
    const root = UINodeBuilder.create(lfw, cooked({
      id: "root",
      size: [100, 100, 0],
      px: true,
      flex: { display: "flex", direction: "column" },
      items: [
        cooked({ id: "child", pos: [0, 0, 0], size: [10, 10, 0], flex: { basis: 40 } }),
      ],
    }));
    // column → 主轴为 y，fy = 0.25
    expect(root.children[0].flex.basis).toBe(10);
  });

  test("渲染缩放变化后重新换算全部长度", () => {
    const scale = { x: 2, y: 4 };
    const lfw = make_lfw(scale);
    const root = UINodeBuilder.create(lfw, cooked({
      pos: [200, 100, 0],
      size: [200, 100, 0],
      px: true,
      alignment: { left: "left", offset: { l: 10 } },
      style: { font: "16px Arial", padding_l: 4 },
      outlineWidth: 2,
      items: [cooked({ id: "child", pos: [80, 40, 0], size: [80, 40, 0] })],
    }));
    expect(root.w).toBe(100);
    expect(root.children[0].w).toBe(40);

    scale.x = 4;
    scale.y = 4;
    root.update(0);

    expect(root.x).toBe(50);
    expect(root.y).toBe(25);
    expect(root.w).toBe(50);
    expect(root.h).toBe(25);
    expect(root.alignment?.offset).toEqual({ l: 2.5, r: 0, t: 0, b: 0 });
    expect(root.style.font).toBe("4px Arial");
    expect(root.style.padding_l).toBe(1);
    expect(root.outlineWidth).toBe(0.5);
    expect(root.children[0].x).toBe(20);
    expect(root.children[0].y).toBe(10);
    expect(root.children[0].w).toBe(20);
    expect(root.children[0].h).toBe(10);
  });

  test("px_len 供组件换算参数", () => {
    const lfw = make_lfw();
    const node = UINodeBuilder.create(lfw, cooked({ px: true, size: [10, 10, 0] }));
    expect(node.px_len(100, "x")).toBe(50);
    expect(node.px_len(100, "y")).toBe(25);

    const normal = UINodeBuilder.create(lfw, cooked({ size: [10, 10, 0] }));
    expect(normal.px_len(100, "x")).toBe(100);
  });
});

describe("UINodeBuilder 的 dp 模式", () => {
  test("dp 按画布显示尺寸换算，不受渲染缩放影响", () => {
    const lfw = make_lfw({ x: 2, y: 4 }, { x: 5, y: 10 });
    const node = UINodeBuilder.create(lfw, cooked({
      pos: [200, 100, 2],
      size: [200, 100, 0],
      dp: true,
    }));
    expect(node.length_unit).toBe("dp");
    expect(node.x).toBe(40);
    expect(node.y).toBe(10);
    expect(node.z).toBe(2);
    expect(node.w).toBe(40);
    expect(node.h).toBe(10);
    expect(node.px).toBe(false);
    expect(node.dp).toBe(true);
  });

  test("px 与 dp 在混合子树中各用各的比例", () => {
    const lfw = make_lfw({ x: 2, y: 4 }, { x: 5, y: 10 });
    const root = UINodeBuilder.create(lfw, cooked({
      id: "root",
      pos: [0, 0, 0],
      size: [200, 100, 0],
      px: true,
      items: [
        cooked({ id: "child_dp", pos: [100, 50, 0], size: [100, 50, 0], dp: true }),
        cooked({ id: "child_px", pos: [100, 50, 0], size: [100, 50, 0] }),
      ],
    }));
    expect(root.length_unit).toBe("px");
    expect(root.w).toBe(100);
    expect(root.children[0].length_unit).toBe("dp");
    expect(root.children[0].w).toBe(20);
    expect(root.children[0].h).toBe(5);
    expect(root.children[1].length_unit).toBe("px");
    expect(root.children[1].w).toBe(50);
    expect(root.children[1].h).toBe(12.5);
  });

  test("dp 继承、退出与冲突优先级", () => {
    const lfw = make_lfw({ x: 2, y: 4 }, { x: 5, y: 10 });
    const root = UINodeBuilder.create(lfw, cooked({
      id: "root",
      size: [200, 100, 0],
      dp: true,
      items: [
        cooked({ id: "inherit", pos: [100, 50, 0], size: [100, 50, 0] }),
        cooked({ id: "off", pos: [100, 50, 0], size: [100, 50, 0], dp: false }),
        cooked({ id: "phys", pos: [100, 50, 0], size: [100, 50, 0], px: true }),
        cooked({ id: "both", pos: [100, 50, 0], size: [100, 50, 0], px: true, dp: true }),
      ],
    }));
    const [inherit, off, phys, both] = root.children;
    expect(inherit.length_unit).toBe("dp");
    expect(inherit.w).toBe(20);
    expect(off.length_unit).toBe("ui");
    expect(off.w).toBe(100);
    expect(phys.length_unit).toBe("px");
    expect(phys.w).toBe(50);
    expect(both.length_unit).toBe("dp");
    expect(both.w).toBe(20);
  });

  test("画布显示缩放变化后重算 dp，渲染缩放变化不影响 dp", () => {
    const render = { x: 2, y: 4 };
    const dp = { x: 5, y: 10 };
    const lfw = make_lfw(render, dp);
    const root = UINodeBuilder.create(lfw, cooked({
      pos: [0, 0, 0],
      size: [100, 100, 0],
      dp: true,
      items: [
        cooked({ id: "child", pos: [50, 50, 0], size: [50, 50, 0] }),
      ],
    }));
    expect(root.w).toBe(20);
    expect(root.children[0].x).toBe(10);
    expect(root.children[0].w).toBe(10);

    dp.x = 10;
    dp.y = 20;
    root.update(0);
    expect(root.w).toBe(10);
    expect(root.children[0].x).toBe(5);
    expect(root.children[0].w).toBe(5);

    render.x = 4;
    render.y = 8;
    root.update(0);
    expect(root.w).toBe(10);
    expect(root.children[0].w).toBe(5);
  });

  test("px_len 按当前单位换算", () => {
    const lfw = make_lfw({ x: 2, y: 4 }, { x: 5, y: 10 });
    const phys = UINodeBuilder.create(lfw, cooked({ px: true, size: [10, 10, 0] }));
    const logical = UINodeBuilder.create(lfw, cooked({ dp: true, size: [10, 10, 0] }));
    const none = UINodeBuilder.create(lfw, cooked({ size: [10, 10, 0] }));
    expect(phys.px_len(100, "x")).toBe(50);
    expect(phys.px_len(100, "y")).toBe(25);
    expect(logical.px_len(100, "x")).toBe(20);
    expect(logical.px_len(100, "y")).toBe(10);
    expect(none.px_len(100, "x")).toBe(100);
  });
});
