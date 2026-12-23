import { Defines } from "./defines/defines";
import { pixel_scale } from "./ui/px_unit";

/**
 * 视口尺寸与 UI 单位换算。
 *
 * 与渲染器解耦：由 LFW 持有。DOM/画布适配层在尺寸变化时写入测量值，
 * UI 布局只读取这里的比例，不再访问 IWorldRenderer。
 *
 * - logical_*：逻辑视口尺寸（UI 逻辑单位，对应 settings.screen_w/h）
 * - render_*：渲染缓冲区尺寸（canvas.width/height）
 * - display_*：画布显示尺寸（CSS px，getBoundingClientRect）
 * - max_*：可选渲染分辨率的设备像素上限估算
 */
export class Viewport {
  protected _logical_w: number = Defines.MODERN_SCREEN_WIDTH;
  protected _logical_h: number = Defines.MODERN_SCREEN_HEIGHT;
  protected _render_w: number = 0;
  protected _render_h: number = 0;
  protected _display_w: number = 0;
  protected _display_h: number = 0;
  protected _max_w: number = 0;
  protected _max_h: number = 0;

  get logical_w(): number { return this._logical_w; }
  get logical_h(): number { return this._logical_h; }
  get render_w(): number { return this._render_w; }
  get render_h(): number { return this._render_h; }
  get display_w(): number { return this._display_w; }
  get display_h(): number { return this._display_h; }
  get max_w(): number { return this._max_w; }
  get max_h(): number { return this._max_h; }

  /** 渲染像素 / UI 逻辑单位 */
  get px_scale_x(): number { return pixel_scale(this._render_w, this._logical_w); }
  get px_scale_y(): number { return pixel_scale(this._render_h, this._logical_h); }
  /** 画布显示像素 / UI 逻辑单位 */
  get dp_scale_x(): number { return pixel_scale(this._display_w, this._logical_w); }
  get dp_scale_y(): number { return pixel_scale(this._display_h, this._logical_h); }

  set_logical_size(w: number, h: number): this {
    if (w > 0) this._logical_w = w;
    if (h > 0) this._logical_h = h;
    return this;
  }

  set_render_size(w: number, h: number): this {
    this._render_w = w;
    this._render_h = h;
    return this;
  }

  /** 画布实测显示尺寸；0 视为暂未测到，不覆盖上一次的有效值 */
  set_display_size(w: number, h: number): this {
    if (w > 0) this._display_w = w;
    if (h > 0) this._display_h = h;
    return this;
  }

  set_max_size(w: number, h: number): this {
    this._max_w = Math.max(0, Math.round(w || 0));
    this._max_h = Math.max(0, Math.round(h || 0));
    return this;
  }
}
