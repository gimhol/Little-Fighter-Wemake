import type { Entity } from "@/LFW";
import { clamp, get_team_outline_color, get_team_text_color, is_bot_ctrl, round } from "@/LFW";
import type { EntityRenderer } from "./EntityRenderer";
import type { WorldRenderer } from "./WorldRenderer";
import { TextMesh } from "./meshs/TextMesh";

export class EntityNameRender {
  readonly owner: EntityRenderer;
  protected _mesh: TextMesh | null = null;
  protected readonly world_renderer: WorldRenderer;
  protected entity: Entity;
  protected get mesh() {
    if (this._mesh) return this._mesh;
    const ret = this._mesh = TextMesh.get()
    ret.name = `EntityNameRender_${this.entity.name}_${this.entity.id}`;
    this.owner.body.add(ret)
    return ret
  }
  constructor(owner: EntityRenderer) {
    this.owner = owner;
    this.entity = owner.entity;
    this.world_renderer = owner.owner;
  }
  on_mount() { }
  on_unmount() {
    this._mesh?.removeFromParent();
    this._mesh = null
  }
  render() {
    const { entity: e, world_renderer: { camera } } = this;
    const { name, ctrl } = e;
    if (!name) { // 无名，移除之
      this._mesh?.removeFromParent()
      this._mesh = null;
      return;
    }
    const { name_visible, invisible, lfw } = e;
    const hide_bot_name = is_bot_ctrl(ctrl) && lfw.settings.bot_name_visible === 0;
    if (!name_visible || invisible || hide_bot_name) { // 不可见
      if (this._mesh) this._mesh.visible = false;
      return;
    }
    const { team, ground_y, world } = e;
    const { position } = this.owner;

    const { mesh } = this;
    mesh.set_text(lfw, name)
    mesh.visible = true;
    if (mesh.userData.team != team) {
      mesh.userData.team = team;
      mesh.fillStyle = get_team_text_color(team);
      mesh.strokeStyle = get_team_outline_color(team);
    }
    if (this.world_renderer.is_3d_camera) {
      const head_y = position.y + (e.frame.centery ?? 0) + mesh.scale.y * 0.8;
      const view_cam = this.world_renderer.scene_camera;
      const s = this.world_renderer.entity_world_scale;
      const wp = this.world_renderer.world_node.position;
      mesh.rotation.y = Math.atan2(view_cam.position.x - (wp.x + e.x * s), view_cam.position.z - (wp.z + e.z * s));
      mesh.position.set(
        round(position.x),
        round(head_y),
        round(position.z + 0.25),
      );
      return;
    }
    if (mesh.rotation.y !== 0) mesh.rotation.y = 0;
    const { x: cam_x } = camera.position;
    const cam_y = camera.position.y + world.camera.center_y;
    const hw = (mesh.scale.x + 10) / 2;
    const min_x = cam_x + hw;
    const max_x = min_x + (world.camera.w / (world.bg.zoom_x || 1)) - 2 * hw;
    const x = clamp(position.x, min_x, max_x);
    const z = position.z + 0.2;
    const world_h = world.camera.h / (world.bg.zoom_y || 1);
    const y = clamp(
      ground_y - z / 2 - mesh.scale.y,
      cam_y + 10,
      cam_y + world_h - 10
    );
    mesh.position.set(round(x), round(y), round(z));
  }
}
