import type { Entity } from "../../entity/Entity";

export interface IWorldRenderer {
  add_entity(entity: Entity): void;
  del_entity(entity: Entity): void;
  render(dt: number): void;
  dispose(): void;
  set_render_resolution?(w: number, h: number): void;
  set_view_size?(w: number, h: number): void;
  readonly w?: number;
  readonly h?: number;
  readonly real_w?: number;
  readonly real_h?: number;
  readonly max_w?: number;
  readonly max_h?: number;
}
