import type { Background } from "@/LFW/bg/Background";
import type { World } from "@/LFW/World";
import { Ditto } from "@/LFW/ditto";
import * as T from "../_t";
import type { Object3D } from "../_t";
import { BgLayerRender } from "./BgLayerRender";
import type { WorldRenderer } from "./WorldRenderer";

export class BgRender {
  readonly world_renderer: WorldRenderer
  readonly world: World;
  protected bg: Background | null = null;
  protected root_node: Object3D | null = null;
  protected cam_node: Object3D | null = null;
  protected fg_root_node: Object3D | null = null;
  protected fg_cam_node: Object3D | null = null;
  protected map_root_node: Object3D | null = null;
  protected map_cam_node: Object3D | null = null;
  protected layers: BgLayerRender[] = [];
  readonly map_layers: BgLayerRender[] = [];
  readonly map_scene = new T.Scene();
  protected quaternion = new T.Quaternion();

  constructor(world_renderer: WorldRenderer) {
    this.world = world_renderer.world;
    this.world_renderer = world_renderer;
  }

  set_bg(bg: Background | null): void {
    this.clear_nodes();
    this.bg = bg;
    if (!bg) return

    const files = new Set<string>();
    for (const layer of bg.layers) {
      const { file } = layer.info;
      if (file) files.add(file);
    }
    if (!files.size) {
      this.build_nodes(bg);
      return;
    }
    Promise.all([...files].map((f) => this.world.lfw.images.retain(f))).then(() => {
      if (this.bg === bg) this.build_nodes(bg);
    }).catch((e) => {
      Ditto.warn('[BgRender::set_bg]', e);
      if (this.bg === bg) this.build_nodes(bg);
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
    this.map_scene.add(this.map_root_node, this.map_cam_node);

    let content_l = Infinity;
    let content_r = -Infinity;

    const all_layers = bg.layers;
    for (let i = 0; i < all_layers.length;) {
      const data_index = all_layers[i].data_index;
      let j = i + 1;
      while (j < all_layers.length && all_layers[j].data_index === data_index) j++;
      const layer_render = new BgLayerRender(this, all_layers.slice(i, j))
      this.layers.push(layer_render);

      const { info } = all_layers[i];
      if (!info.absolute && info.width_percent == null && layer_render.width > 0) {
        for (let k = 0; k < layer_render.anchors.length; k++) {
          const x = layer_render.anchors[k].position.x;
          content_l = Math.min(content_l, x);
          content_r = Math.max(content_r, x + layer_render.width);
        }
      }
      const is_fg = info.z > 0;
      if (info.depth != null) {
        if (info.absolute) this.map_cam_node.add(layer_render.mesh);
        else this.map_root_node.add(layer_render.mesh);
        this.map_layers.push(layer_render);
      } else if (is_fg) {
        const [root, cam] = this.ensure_fg_nodes(base.name);
        if (info.absolute) cam.add(layer_render.mesh);
        else root.add(layer_render.mesh);
      } else if (info.absolute) {
        this.cam_node!.add(layer_render.mesh);
      } else {
        this.root_node!.add(layer_render.mesh);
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

  protected clear_nodes(): void {
    this.root_node?.removeFromParent();
    this.cam_node?.removeFromParent();
    this.fg_root_node?.removeFromParent();
    this.fg_cam_node?.removeFromParent();
    this.map_root_node?.removeFromParent();
    this.map_cam_node?.removeFromParent();
    this.root_node = null
    this.cam_node = null
    this.fg_root_node = null
    this.fg_cam_node = null
    this.map_root_node = null
    this.map_cam_node = null
    this.map_layers.length = 0;
    for (const layer of this.layers) layer.release();
    this.layers.length = 0;
  }

  render(dt: number): void {
    const cam_x = this.world_renderer.camera.position.x;
    const scroll_x = this.world.camera.scroll_x;
    const cam_y = this.world_renderer.camera.position.y;
    const zoom_x = this.world.bg?.zoom_x ?? 1;
    const zoom_y = this.world.bg?.zoom_y ?? 1;
    const { root_node, fg_root_node, layers, cam_node, fg_cam_node, map_root_node, map_cam_node } = this;
    const { bg } = this.world
    if (this.bg !== bg) this.set_bg(bg)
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
    for (const layer of layers) layer.render(dt);
  }

  set_indicator_visible(v: boolean): void {
    for (const l of this.layers) l.set_indicator_visible(v);
  }

  release(): void {
    this.clear_nodes();
    this.bg = null
    this.quaternion.set(0, 0, 0, 0)
  }
}
