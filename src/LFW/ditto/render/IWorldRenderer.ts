import type { Entity } from "../../entity/Entity";
/*
FIXME:
  ui布局反过来访问了IWorldRenderer的尺寸…… 
  直觉出发，这似乎不太对，但目前没想好。
    -Gim 
*/
export interface IWorldRenderer {
  add_entity(entity: Entity): void;
  del_entity(entity: Entity): void;
  render(dt: number): void;
  dispose(): void;
  set_render_resolution?(w: number, h: number): void;
  set_view_size?(w: number, h: number): void;
  
  /** 渲染宽（渲染像素），dom中即canvas.width */
  readonly w?: number;

  /** 渲染高（渲染像素），dom中即canvas.height*/
  readonly h?: number;

  /** 画布显示宽，dom中即 canvas.getBoundingClientRect().width */
  readonly display_w?: number;

  /** 画布显示高，dom中即 canvas.getBoundingClientRect().height*/
  readonly display_h?: number;

  /** 最大宽（设备像素）dom中即 screen.width × devicePixelRatio*/
  readonly max_w?: number;

  /** 最大高（设备像素）dom中即 screen.height × devicePixelRatio*/
  readonly max_h?: number;
}
