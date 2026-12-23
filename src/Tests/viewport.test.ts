import { Defines } from "../LFW/defines/defines";
import { Viewport } from "../LFW/Viewport";

describe("Viewport", () => {
  test("未测到画布尺寸时缩放按 1:1", () => {
    const viewport = new Viewport().set_logical_size(800, 450);
    expect(viewport.px_scale_x).toBe(1);
    expect(viewport.dp_scale_x).toBe(1);
  });

  test("渲染像素与显示像素分别决定 px / dp 缩放", () => {
    const viewport = new Viewport()
      .set_logical_size(800, 450)
      .set_render_size(1600, 900)
      .set_display_size(1000, 600);
    expect(viewport.px_scale_x).toBe(2);
    expect(viewport.px_scale_y).toBe(2);
    expect(viewport.dp_scale_x).toBe(1.25);
    expect(viewport.dp_scale_y).toBeCloseTo(600 / 450);
  });

  test("尺寸变化后缩放立即反映，不依赖手动刷新", () => {
    const viewport = new Viewport()
      .set_logical_size(800, 450)
      .set_render_size(1600, 900)
      .set_display_size(1000, 600);

    viewport.set_display_size(1200, 900);
    expect(viewport.dp_scale_x).toBe(1.5);
    expect(viewport.px_scale_x).toBe(2);

    viewport.set_render_size(2400, 1350);
    expect(viewport.px_scale_x).toBe(3);
    expect(viewport.px_scale_y).toBe(3);

    viewport.set_logical_size(600, 300);
    expect(viewport.px_scale_x).toBe(4);
    expect(viewport.dp_scale_x).toBe(2);
  });

  test("显示尺寸为 0 时不覆盖上一次有效值", () => {
    const viewport = new Viewport().set_logical_size(800, 450).set_display_size(1000, 600);
    viewport.set_display_size(0, 0);
    expect(viewport.display_w).toBe(1000);
    expect(viewport.display_h).toBe(600);
  });

  test("max_* 取非负整数", () => {
    const viewport = new Viewport().set_max_size(1920.4, -5);
    expect(viewport.max_w).toBe(1920);
    expect(viewport.max_h).toBe(0);
  });
});

describe("viewport_from_aspect", () => {
  test("16:9 不裁安全区，只向右扩一点", () => {
    expect(Defines.viewport_from_aspect(16 / 9)).toEqual({ w: 800, h: 450 });
  });
  test("4:3 只向上扩", () => {
    expect(Defines.viewport_from_aspect(4 / 3)).toEqual({ w: 794, h: 596 });
  });
  test("21:9 只向左右扩", () => {
    const vp = Defines.viewport_from_aspect(21 / 9);
    expect(vp).toEqual({ w: 1050, h: 450 });
  });
  test("任意比例下安全区都完整可见", () => {
    for (const aspect of [0.6, 1, 4 / 3, 1.6, 16 / 9, 2.33, 3]) {
      const vp = Defines.viewport_from_aspect(aspect);
      expect(vp.w).toBeGreaterThanOrEqual(Defines.SAFE_SCREEN_WIDTH);
      expect(vp.h).toBeGreaterThanOrEqual(Defines.SAFE_SCREEN_HEIGHT);
      expect(vp.w / vp.h).toBeCloseTo(aspect, 1);
    }
  });
});

describe("parse_aspect", () => {
  test("支持 a:b / a/b / 小数", () => {
    expect(Defines.parse_aspect("16:9")).toBeCloseTo(16 / 9);
    expect(Defines.parse_aspect("21/9")).toBeCloseTo(21 / 9);
    expect(Defines.parse_aspect("1.5")).toBeCloseTo(1.5);
  });
  test("非法值返回 undefined", () => {
    expect(Defines.parse_aspect("")).toBeUndefined();
    expect(Defines.parse_aspect("abc")).toBeUndefined();
    expect(Defines.parse_aspect(undefined)).toBeUndefined();
    expect(Defines.parse_aspect("10:0")).toBeUndefined();
    expect(Defines.parse_aspect("0.1:1")).toBeUndefined();
    expect(Defines.parse_aspect("5:1")).toBeUndefined();
  });
});

describe("render_resolution_presets", () => {
  test("固定尺寸预设的展示名带宽高比", () => {
    for (const preset of Defines.RENDER_RESOLUTION_PRESETS) {
      if (!preset.w || !preset.h) continue;
      expect(preset.label).toMatch(/ \(\d+:\d+\)$/);
      expect(preset.aspect).toMatch(/^\d+:\d+$/);
    }
  });
  test("覆盖 16:9 / 16:10 / 4:3 / 21:9 多种比例", () => {
    const aspects = new Set(Defines.RENDER_RESOLUTION_PRESETS.map(v => v.aspect).filter(Boolean));
    expect(aspects).toEqual(new Set(["16:9", "16:10", "4:3", "21:9"]));
  });
  test("各预设对应的逻辑视口完整包含安全区", () => {
    for (const preset of Defines.RENDER_RESOLUTION_PRESETS) {
      const vp = Defines.resolution_viewport(preset.w, preset.h);
      if (!vp) {
        expect(preset.w).toBe(0);
        expect(preset.h).toBe(0);
        continue;
      }
      expect(vp.w).toBeGreaterThanOrEqual(Defines.SAFE_SCREEN_WIDTH);
      expect(vp.h).toBeGreaterThanOrEqual(Defines.SAFE_SCREEN_HEIGHT);
      expect(vp.w / vp.h).toBeCloseTo(preset.w / preset.h, 2);
    }
  });
});
