import type { Entity } from "../../entity/Entity";

export interface IWorldRenderer {
  add_entity(entity: Entity): void;
  del_entity(entity: Entity): void;
  render(dt: number): void;
  dispose(): void;
  set_render_resolution?(w: number, h: number): void;
  set_view_size?(w: number, h: number): void;
  
  /** 渲染物理像素宽，dom中即canvas.width */
  readonly w?: number;

  /** 渲染物理像素高，dom中即canvas.height*/
  readonly h?: number;

  /** 逻辑像素宽，dom中即 渲染物理像素宽÷window.devicePixelRatio */
  readonly display_w?: number;

  /** 逻辑像素高，dom中即 渲染物理像素高÷window.devicePixelRatio*/
  readonly display_h?: number;

  /** 设备物理最大像素宽*/
  readonly max_w?: number;

  /** 设备物理最大像素高*/
  readonly max_h?: number;
}
