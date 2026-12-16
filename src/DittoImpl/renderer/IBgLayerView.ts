import type { Layer } from "@/LFW/bg/Layer";
import type { Object3D } from "../_t";

/**
 * 背景层的渲染单元（2D 图层 / 3D 模型层）。
 *
 * WorldRenderer 的地图深度混合渲染只需要节点可见性与深度，不关心具体是图片还是模型。
 */
export interface IBgLayerView {
  readonly layer: Layer;
  readonly layers: readonly Layer[];
  /** 挂到背景 / 地图场景里的根节点；map pass 通过切换 node.visible 控制 */
  readonly node: Object3D;
  readonly depth: number | null;
  render(dt: number): void;
  set_indicator_visible(v: boolean): void;
  release(): void;
}
