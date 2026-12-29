import type { Background } from "@/LFW/bg/Background";
import { bg_layer_model_path } from "@/LFW/defines/IBgLayerInfo";
import type { IBgData } from "@/LFW/defines/IBgData";
import { UNSET_NUMBER } from "@/LFW/defines";
import { Ditto } from "@/LFW/ditto";
import type { Entity } from "@/LFW/entity";
import { is_fighter, is_human_ctrl } from "@/LFW/entity/type_check";
import type { World } from "@/LFW/World";
import type { Object3D } from "../_t";
import * as T from "../_t";
import { BgLayerRender } from "./BgLayerRender";
import { BgModelRender } from "./BgModelRender";
import {
  bg_camera3d_entity_scale,
  bg_camera3d_legacy_center,
  configure_bg_camera3d,
  configure_bg_follow_camera3d,
} from "./BgCamera3D";
import type { IBgLayerView } from "./IBgLayerView";
import type { WorldRenderer } from "./WorldRenderer";

export class BgRender {
  readonly world_renderer: WorldRenderer
  readonly world: World;
  protected bg_data: Readonly<IBgData> | null = null;
  protected change_seq: number = 0;
  protected root_node: Object3D | null = null;
  protected cam_node: Object3D | null = null;
  protected fg_root_node: Object3D | null = null;
  protected fg_cam_node: Object3D | null = null;
  protected map_root_node: Object3D | null = null;
  protected map_cam_node: Object3D | null = null;
  /** 3D 模型层：与实体共用游戏世界坐标，节点每帧镜像 world_node 的变换 */
  protected bg_model_node: Object3D | null = null;
  protected fg_model_node: Object3D | null = null;
  protected map_model_node: Object3D | null = null;
  protected layers: IBgLayerView[] = [];
  readonly map_layers: IBgLayerView[] = [];
  readonly map_scene = new T.Scene();
  readonly map_container = new T.Object3D();
  readonly camera3d = new T.PerspectiveCamera(55, 1, 0.1, 2000);
  protected camera3d_enabled = false;
  protected camera3d_entity_scale = 1;
  protected camera3d_focus = new T.Vector3();
  protected camera3d_focus_target = new T.Vector3();
  protected camera3d_focus_ready = false;
  protected camera3d_spread_x = 0;
  protected camera3d_spread_z = 0;
  protected quaternion = new T.Quaternion();

  constructor(world_renderer: WorldRenderer) {
    this.world = world_renderer.world;
    this.world_renderer = world_renderer;
    this.camera3d.name = "bg_perspective_camera";
    this.map_scene.add(this.map_container);
  }

  /** Current background render camera: perspective for true-3D maps, otherwise legacy orthographic. */
  get bg_camera_node(): T.Camera {
    return this.camera3d_enabled ? this.camera3d : this.world_renderer.bg_camera;
  }
  /** Whether the active background opts into `<camera type="perspective">`. */
  get is_3d_camera(): boolean {
    return this.camera3d_enabled;
  }
  /** Legacy pixel-sized entity sprites/effects are scaled by this when a 3D camera is active. */
  get entity_scale(): number {
    return this.camera3d_enabled ? this.camera3d_entity_scale : 1;
  }

  private handle_change(): void {
    this.clear_nodes();
    const { bg } = this.world;
    const data = this.bg_data = bg.data;
    this.camera3d_enabled = !!data.camera;
    this.camera3d_focus_ready = false;
    this.camera3d_entity_scale = bg_camera3d_entity_scale(data.camera);
    this.world_renderer.set_bg_camera3d_lighting(this.camera3d_enabled);
    if (data.camera) this.configure_camera3d(data.camera);
    const seq = ++this.change_seq;
    const files = new Set<string>();
    for (const layer of bg.layers) {
      if (bg_layer_model_path(layer.info)) continue;
      const { file } = layer.info;
      if (file) files.add(file);
    }
    if (!files.size) {
      this.build_nodes(bg);
      return;
    }
    Promise.all([...files].map((f) => this.world.lfw.images.retain(f))).then(() => {
      if (this.change_seq !== seq || this.world.bg.data !== data) return;
      this.build_nodes(bg);
    }).catch((e) => {
      Ditto.warn('[BgRender::set_bg]', e);
      if (this.change_seq !== seq || this.world.bg.data !== data) return;
      this.build_nodes(bg);
    });
  }

  protected build_nodes(bg: Background): void {
    const { base } = bg.data

    this.cam_node = new T.Object3D();
    this.cam_node.name = "Background(Cam Follower):" + base.name;

    this.root_node = new T.Object3D();
    this.root_node.name = "Background:" + base.name;

    this.map_root_node = new T.Object3D();
    this.map_root_node.name = "Background(Map):" + base.name;
    this.map_cam_node = new T.Object3D();
    this.map_cam_node.name = "Background(Map Cam):" + base.name;
    this.bg_model_node = new T.Object3D();
    this.bg_model_node.name = "Background(Model World):" + base.name;
    this.map_model_node = new T.Object3D();
    this.map_model_node.name = "Background(Map Model World):" + base.name;
    this.map_container.add(this.map_root_node, this.map_cam_node, this.map_model_node);
    this.world_renderer.bg_container.add(this.bg_model_node);

    let content_l = Infinity;
    let content_r = -Infinity;

    const all_layers = bg.layers;
    for (let i = 0; i < all_layers.length;) {
      const data_index = all_layers[i].data_index;
      let j = i + 1;
      while (j < all_layers.length && all_layers[j].data_index === data_index) j++;
      const { info } = all_layers[i];
      const group = all_layers.slice(i, j);
      const is_model = !!bg_layer_model_path(info);
      const layer_render: IBgLayerView = is_model
        ? new BgModelRender(this, group)
        : new BgLayerRender(this, group);
      this.layers.push(layer_render);

      if (layer_render instanceof BgLayerRender && !info.absolute && info.width_percent == null && layer_render.width > 0) {
        for (let k = 0; k < layer_render.anchors.length; k++) {
          const x = layer_render.anchors[k].position.x;
          content_l = Math.min(content_l, x);
          content_r = Math.max(content_r, x + layer_render.width);
        }
      }
      const is_fg = info.z > 0;
      if (info.depth != null) {
        if (is_model) {
          (info.absolute ? this.map_cam_node : this.map_model_node).add(layer_render.node);
        } else if (info.absolute) {
          this.map_cam_node.add(layer_render.node);
        } else {
          this.map_root_node.add(layer_render.node);
        }
        this.map_layers.push(layer_render);
      } else if (is_fg) {
        const [root, cam] = this.ensure_fg_nodes(base.name);
        if (is_model) {
          if (info.absolute) cam.add(layer_render.node);
          else this.ensure_fg_model_node(base.name).add(layer_render.node);
        } else if (info.absolute) {
          cam.add(layer_render.node);
        } else {
          root.add(layer_render.node);
        }
      } else if (is_model) {
        if (info.absolute) this.cam_node!.add(layer_render.node);
        else this.bg_model_node!.add(layer_render.node);
      } else if (info.absolute) {
        this.cam_node!.add(layer_render.node);
      } else {
        this.root_node!.add(layer_render.node);
      }
      i = j;
    }
    bg.content_left = content_l === Infinity ? null : content_l;
    bg.content_right = content_r === -Infinity ? null : content_r;
    this.world_renderer.bg_container.add(this.root_node, this.cam_node);
  }

  /** 惰性创建前景（z>0 图层）的根 / 相机跟随节点，挂到 fg_container */
  protected ensure_fg_nodes(name: string | undefined): [Object3D, Object3D] {
    if (this.fg_root_node && this.fg_cam_node) return [this.fg_root_node, this.fg_cam_node];
    this.fg_cam_node = new T.Object3D();
    this.fg_cam_node.name = "Foreground(Cam Follower):" + name;
    this.fg_root_node = new T.Object3D();
    this.fg_root_node.name = "Foreground:" + name;
    this.world_renderer.fg_container.add(this.fg_root_node, this.fg_cam_node);
    return [this.fg_root_node, this.fg_cam_node];
  }

  /** 惰性创建前景模型的世界坐标根节点，挂到 fg_container */
  protected ensure_fg_model_node(name: string | undefined): Object3D {
    if (this.fg_model_node) return this.fg_model_node;
    this.fg_model_node = new T.Object3D();
    this.fg_model_node.name = "Foreground(Model World):" + name;
    this.world_renderer.fg_container.add(this.fg_model_node);
    return this.fg_model_node;
  }

  protected clear_nodes(): void {
    this.root_node?.removeFromParent();
    this.cam_node?.removeFromParent();
    this.fg_root_node?.removeFromParent();
    this.fg_cam_node?.removeFromParent();
    this.map_root_node?.removeFromParent();
    this.map_cam_node?.removeFromParent();
    this.bg_model_node?.removeFromParent();
    this.fg_model_node?.removeFromParent();
    this.map_model_node?.removeFromParent();
    this.root_node = null
    this.cam_node = null
    this.fg_root_node = null
    this.fg_cam_node = null
    this.map_root_node = null
    this.map_cam_node = null
    this.bg_model_node = null
    this.fg_model_node = null
    this.map_model_node = null
    this.map_layers.length = 0;
    for (const layer of this.layers) layer.release();
    this.layers.length = 0;
  }

  render(dt: number): void {
    const { bg } = this.world
    if (this.bg_data !== bg.data) this.handle_change()
    if (this.camera3d_enabled && bg.data.camera) {
      if (bg.data.camera.follow) this.configure_follow_camera3d(bg.data.camera, dt);
      else this.configure_camera3d(bg.data.camera);
    }
    const cam_x = this.world_renderer.camera.position.x;
    const scroll_x = this.world_renderer.cam_scroll_x;
    const cam_y = this.world_renderer.camera.position.y;
    const zoom_x = bg.zoom_x ?? 1;
    const zoom_y = bg.zoom_y ?? 1;
    const zoom_z = bg.zoom_z ?? 1;
    const { root_node, fg_root_node, layers, cam_node, fg_cam_node, map_root_node, map_cam_node } = this;
    this.world_renderer.camera.getWorldQuaternion(this.quaternion);
    if (root_node) {
      root_node.setRotationFromQuaternion(this.quaternion);
      root_node.position.x = scroll_x * (1 - zoom_x);
      root_node.position.y = cam_y * (1 - zoom_y);
    }
    if (fg_root_node) {
      fg_root_node.setRotationFromQuaternion(this.quaternion);
      fg_root_node.position.x = scroll_x * (1 - zoom_x);
      fg_root_node.position.y = cam_y * (1 - zoom_y);
    }
    if (map_root_node) {
      map_root_node.setRotationFromQuaternion(this.quaternion);
      map_root_node.position.x = scroll_x * (1 - zoom_x);
      map_root_node.position.y = cam_y * (1 - zoom_y);
    }
    if (cam_node) {
      cam_node.setRotationFromQuaternion(this.quaternion);
      cam_node.position.x = cam_x;
    }
    if (fg_cam_node) {
      fg_cam_node.setRotationFromQuaternion(this.quaternion);
      fg_cam_node.position.x = cam_x;
    }
    if (map_cam_node) {
      map_cam_node.setRotationFromQuaternion(this.quaternion);
      map_cam_node.position.x = cam_x;
    }
    if (this.camera3d_enabled) {
      this.update_model_node(this.bg_model_node, 0, 0, 0, 1, 1, 1);
    } else {
      const { world_offset } = this.world_renderer;
      const model_x = world_offset.x + scroll_x * (1 - zoom_x);
      const model_y = world_offset.y + cam_y * (1 - zoom_y);
      const model_z = world_offset.z;
      this.update_model_node(this.bg_model_node, model_x, model_y, model_z, zoom_x, zoom_y, zoom_z);
      this.update_model_node(this.fg_model_node, model_x, model_y, model_z, zoom_x, zoom_y, zoom_z);
      this.update_model_node(this.map_model_node, model_x, model_y, model_z, zoom_x, zoom_y, zoom_z);
    }
    for (const layer of layers) layer.render(dt);
  }

  protected configure_camera3d(info: NonNullable<IBgData["camera"]>): void {
    const aspect = this.world.camera.w / Math.max(1, this.world.camera.h);
    configure_bg_camera3d(this.camera3d, info, aspect);
  }

  protected configure_follow_camera3d(info: NonNullable<IBgData["camera"]>, dt: number): void {
    const local: Entity[] = [];
    const human: Entity[] = [];
    const fighters: Entity[] = [];
    for (const e of this.world.entities) {
      if (!is_fighter(e) || e.hp <= 0) continue;
      fighters.push(e);
      if (!is_human_ctrl(e.ctrl)) continue;
      if (e.ctrl.player?.mine) local.push(e);
      else human.push(e);
    }
    const picked = local.length ? local : human.length ? human : fighters;
    const camera = this.world.camera;
    const scale = this.camera3d_entity_scale;
    let sumY = 0, sumZ = 0, minX = 0, maxX = 0, minZ = 0, maxZ = 0;
    if (picked.length) {
      minX = minZ = Infinity;
      maxX = maxZ = -Infinity;
      for (const e of picked) {
        sumY += e.y;
        sumZ += e.z;
        if (e.x < minX) minX = e.x;
        if (e.x > maxX) maxX = e.x;
        if (e.z < minZ) minZ = e.z;
        if (e.z > maxZ) maxZ = e.z;
      }
    }
    const camY = camera.dested_y !== UNSET_NUMBER ? camera.dested_y : camera.target_y;
    const [centerX, centerZ] = bg_camera3d_legacy_center(
      this.world_renderer.camera.position.x,
      camera.world_w,
      camY,
      camera.world_h,
    );
    this.camera3d_focus_target.set(
      centerX * scale,
      (picked.length ? sumY / picked.length : 0) * scale,
      // 真 3D 的前后焦点直接取角色深度：旧相机的 centerZ 依赖 target_y，
      // 而 target_y 在对话（world_pause）期间不会继续由 World 刷新，会被
      // 竖直跟随逻辑钳到 0，导致 3D 背景在打开对话框时瞬间跳走。
      (picked.length ? sumZ / picked.length : centerZ) * scale,
    );
    const k = this.camera3d_focus_ready ? 1 - Math.exp(-Math.max(0, dt) / 90) : 1;
    if (!this.camera3d_focus_ready) {
      this.camera3d_focus.copy(this.camera3d_focus_target);
      this.camera3d_spread_x = (maxX - minX) * scale;
      this.camera3d_spread_z = (maxZ - minZ) * scale;
      this.camera3d_focus_ready = true;
    } else {
      this.camera3d_focus.x = this.camera3d_focus_target.x;
      this.camera3d_focus.y += (this.camera3d_focus_target.y - this.camera3d_focus.y) * k;
      this.camera3d_focus.z += (this.camera3d_focus_target.z - this.camera3d_focus.z) * k;
      this.camera3d_spread_x += ((maxX - minX) * scale - this.camera3d_spread_x) * k;
      this.camera3d_spread_z += ((maxZ - minZ) * scale - this.camera3d_spread_z) * k;
    }
    const aspect = camera.w / Math.max(1, camera.h);
    const focus: readonly [number, number, number] = [
      this.camera3d_focus.x,
      this.camera3d_focus.y,
      this.camera3d_focus.z,
    ];
    configure_bg_follow_camera3d(
      this.camera3d,
      info,
      aspect,
      focus,
      { x: this.camera3d_spread_x, z: this.camera3d_spread_z },
    );
  }

  protected update_model_node(
    node: Object3D | null,
    x: number, y: number, z: number,
    sx: number, sy: number, sz: number,
  ): void {
    if (!node) return;
    node.position.set(x, y, z);
    node.scale.set(sx, sy, sz);
  }

  set_indicator_visible(v: boolean): void {
    for (const l of this.layers) l.set_indicator_visible(v);
  }

  release(): void {
    this.change_seq++;
    this.bg_data = null;
    this.camera3d_enabled = false;
    this.camera3d_entity_scale = 1;
    this.camera3d_focus_ready = false;
    this.camera3d_spread_x = 0;
    this.camera3d_spread_z = 0;
    this.world_renderer.set_bg_camera3d_lighting(false);
    this.clear_nodes();
    this.quaternion.set(0, 0, 0, 0)
  }
}
