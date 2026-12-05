import type * as T from "../_t";
import { LineMaterial } from "../_t";

/**
 * 调试线框材质：线宽按 CSS 像素计
 *
 * three 的 LineMaterial 默认 `worldUnits = true`，线宽会按世界单位算，
 * 画布一放大线就跟着变粗；这里统一关掉，并把 resolution 设成画布 CSS 尺寸，
 * 这样 linewidth 就是屏幕上的像素数。
 */
export function make_debug_line_material(mp: T.LineMaterialParameters): T.LineMaterial {
  return new LineMaterial({ ...mp, worldUnits: false }) as T.LineMaterial;
}

export function apply_debug_line_resolution(mat: T.LineMaterial, w: number, h: number): boolean {
  if (!(w > 0) || !(h > 0)) return false;
  mat.resolution.set(w, h);
  return true;
}

export function sync_debug_lines_resolution(obj: T.Object3D, w: number, h: number): void {
  if (!(w > 0) || !(h > 0)) return;
  obj.traverse((o) => {
    const mat = (o as T.Mesh).material as T.LineMaterial | undefined;
    if (mat?.isLineMaterial) mat.resolution.set(w, h);
  });
}
