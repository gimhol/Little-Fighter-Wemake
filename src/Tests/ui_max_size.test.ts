/* eslint-disable @typescript-eslint/no-explicit-any */

jest.mock("../LFW", () => ({
  LFW: class LFW {
    static readonly ZIPS: string[] = [];
  },
}));

import { Vector3 } from "three";
import { Ditto } from "../LFW/ditto/Instance";
import type { IXMLElement } from "../LFW/ditto/xml/IXMLElement";
import {
  compute_flex_layout,
  type IFlexContainerInput,
  type IFlexItemInput,
} from "../LFW/ui/flex_layout";
import { UINode } from "../LFW/ui/UINode";
import { UINodeBuilder } from "../LFW/ui/UINodeBuilder";
import { cook_ui_info } from "../LFW/ui/cook_ui_info";
import { xml_to_ui_info } from "../LFW/ui/xml_to_ui_info";

beforeAll(() => {
  Ditto.setup({
    Vector3: Vector3 as any,
    UINodeRenderer: class { } as any,
    MD5: () => 'x',
    warn: () => { },
  } as any);
});

function make_lfw(): any {
  return {
    dev: false,
    t: (k: string) => k,
    images: {
      measure_text: (text: string) => ({ text, w: Math.max(1, text.length * 8), h: 16, scale: 1 }),
    },
    factory: { create_components: () => [] },
    settings: { screen_w: 794, screen_h: 450 },
    viewport: { px_scale_x: 1, px_scale_y: 1, dp_scale_x: 1, dp_scale_y: 1 },
  };
}

function make_node(): UINode {
  return new UINode(make_lfw());
}

function item(over: Partial<IFlexItemInput> = {}): IFlexItemInput {
  return {
    key: 0,
    width: 100,
    height: 20,
    grow: 0,
    shrink: 1,
    basis: "auto",
    align_self: "auto",
    order: 0,
    stretchable: false,
    ...over,
  };
}

function container(over: Partial<IFlexContainerInput> = {}): IFlexContainerInput {
  return {
    width: 300,
    height: 100,
    direction: "row",
    wrap: "nowrap",
    justify: "flex-start",
    align: "stretch",
    align_content: "stretch",
    row_gap: 0,
    col_gap: 0,
    padding: [0, 0, 0, 0],
    ...over,
  };
}

describe("UINode 尺寸上限", () => {
  test("resize 超过上限时被压回，且之后仍按上限封顶", () => {
    const node = make_node();
    node.set_max(120, 50);
    node.resize(300, 300);
    expect([node.w, node.h]).toEqual([120, 50]);

    node.resize(80, 20);
    expect([node.w, node.h]).toEqual([80, 20]);
  });

  test("set_max_w / set_max_h 立即压回当前尺寸", () => {
    const node = make_node();
    node.resize(300, 300);
    node.set_max_w(200);
    expect(node.w).toBe(200);
    expect(node.h).toBe(300);
    node.set_max_h(100);
    expect(node.h).toBe(100);
  });

  test("把上限清 0 后恢复自由尺寸", () => {
    const node = make_node();
    node.set_max(120, 50);
    node.resize(300, 300);
    node.set_max(0, 0);
    node.resize(300, 300);
    expect([node.w, node.h]).toEqual([300, 300]);
  });
});

describe("flex 分配尊重尺寸上限", () => {
  test("grow 撞到 max_w 后，剩余空间分给其它子项", () => {
    const out = compute_flex_layout(container({ width: 300 }), [
      item({ key: 0, width: 100, grow: 1, max_width: 120 }),
      item({ key: 1, width: 100, grow: 1 }),
    ]);
    expect(out[0].width).toBeCloseTo(120);
    expect(out[1].width).toBeCloseTo(180);
    expect(out[1].x).toBeCloseTo(120);
  });

  test("全部子项都撞上限时，剩余空间留在尾部", () => {
    const out = compute_flex_layout(container({ width: 300 }), [
      item({ key: 0, width: 100, grow: 1, max_width: 110 }),
      item({ key: 1, width: 100, grow: 1, max_width: 110 }),
    ]);
    expect(out[0].width).toBeCloseTo(110);
    expect(out[1].width).toBeCloseTo(110);
    expect(out[1].x).toBeCloseTo(110);
  });

  test("stretch 跟随行高但不突破 max_h", () => {
    const out = compute_flex_layout(
      container({ width: 300, height: 100, align_content: "flex-start" }),
      [
        item({ key: 0, height: 20, stretchable: true }),
        item({ key: 1, height: 60, max_height: 30 }),
      ]
    );
    expect(out[1].height).toBeCloseTo(30);
    expect(out[0].height).toBeCloseTo(30);
  });

  test("basis 大于上限时按上限排布", () => {
    const out = compute_flex_layout(container({ width: 400 }), [
      item({ key: 0, width: 100, basis: 300, max_width: 120 }),
      item({ key: 1, width: 100 }),
    ]);
    expect(out[0].width).toBeCloseTo(120);
    expect(out[1].x).toBeCloseTo(120);
  });

  test("未设置上限时行为不变", () => {
    const out = compute_flex_layout(container({ width: 300 }), [
      item({ key: 0, width: 100, grow: 1 }),
      item({ key: 1, width: 100, grow: 1 }),
    ]);
    expect(out[0].width).toBeCloseTo(150);
    expect(out[1].width).toBeCloseTo(150);
  });
});

describe("max_w / max_h 数据解析", () => {
  test("XML 属性解析为数字", () => {
    const attrs: Record<string, string> = {
      id: 'n',
      size: '200,100',
      max_w: '120',
      max_h: '64',
    };
    const el = {
      attr: (name: string) => attrs[name],
      children: [],
    } as unknown as IXMLElement;
    const info = xml_to_ui_info(el);
    expect(info.max_w).toBe(120);
    expect(info.max_h).toBe(64);
    expect(info.size).toEqual([200, 100]);
  });

  test("cook + 建树：初始 size 会被上限压回", async () => {
    const lfw = make_lfw();
    const info = await cook_ui_info(lfw, { id: 'n', size: [200, 100], max_w: 120 } as any);
    expect(info.max_w).toBe(120);
    const node = UINodeBuilder.create(lfw, info);
    expect([node.w, node.h]).toEqual([120, 100]);
  });

  test("px 模式：上限按渲染缩放换算", () => {
    const lfw = make_lfw();
    lfw.viewport.px_scale_x = 2;
    lfw.viewport.px_scale_y = 2;
    const node = new UINode(lfw);
    node.set_px_lengths({ size: [400, 200], max: [200, 200] });
    expect([node.w, node.h]).toEqual([100, 100]);
  });
});
