import type { IStyle } from "../defines/IStyle";
import { round_float } from "../utils/math/round_float";
import type { IAlignmentInfo } from "./alignment";
import type { IFlexStyleData } from "./flex_style";

export type TLengthUnit = "ui" | "px" | "dp";

/** 渲染像素 → 逻辑单位的缩放；尺寸非法时按 1:1 */
export function pixel_scale(render_px: number, view_px: number): number {
  return render_px > 0 && view_px > 0 ? render_px / view_px : 1;
}

export function px_to_ui(value: number, scale: number): number {
  return scale > 0 ? value / scale : value;
}

const CSS_PX_RE = /(-?\d*\.?\d+)px/gi;

/** 缩放 CSS 长度串中的 px 值（font / letter-spacing 等） */
export function scale_css_px(value: string | undefined, factor: number): string | undefined {
  if (!value || factor === 1) return value;
  return value.replace(CSS_PX_RE, (_, num: string) => `${round_float(Number(num) * factor)}px`);
}

/** `px` 模式下需换算的原始长度（渲染像素） */
export interface IPxLengths {
  pos?: [number, number];
  size?: [number, number];
  max?: [number, number];
  alignment?: IAlignmentInfo["offset"];
  flex?: IFlexStyleData;
  style?: IStyle;
  outline_width?: number;
}
