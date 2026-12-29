import { floor, get_team_info, min } from "@/LFW";
import type { IWorldRenderer } from "@/LFW/ditto/render/IWorldRenderer";
import type { Entity } from "@/LFW/entity";
import { is_human_ctrl } from "@/LFW/entity/type_check";
import type { LFW } from "@/LFW/LFW";
import type { World } from "@/LFW/World";
import type { Camera } from "../_t";
import { AmbientLight, Color, CSS2DRenderer, DirectionalLight, GreaterDepth, Object3D, OrthographicCamera, Scene, Vector3, WebGLRenderer } from "../_t";
import { BgRender } from "./BgRender";
import { CursorRender } from "./CursorRender";
import { EntityRenderer } from "./EntityRenderer";
import { EntitySpriteBatch } from "./EntitySpriteBatch";
import type { IBgLayerView } from "./IBgLayerView";
import { BG_INDICATINGS } from "./INDICATINGS";
import type { OutlineMaterial } from "./materials/OutlineMaterial";
import { ShadowBatch } from "./ShadowBatch";
import csses from "./styles.module.scss";
import { TerrainIndicator } from "./TerrainIndicator";

/** 组内是否有成员当前显示 3D 模型（模块级函数，避免每帧生成闭包） */
const group_has_model = (g: EntityRenderer[]): boolean => {
  for (let i = 0; i < g.length; i++) if (g[i].has_model) return true;
  return false;
};
const CULL_MARGIN_X = 200;
const CULL_MARGIN_Y = 400;
/** 队伍色高亮缓存：填充色沿用队伍描边色，亮边为其混白后的颜色。 */
const silhouette_color_cache = new Map<number, { fill: number; edge: number }>();
function silhouette_colors(team: number): { fill: number; edge: number } {
  let colors = silhouette_color_cache.get(team);
  if (!colors) {
    const fill = get_team_info(team).outline_color ?? 0xffffff;
    const edge = new Color(fill).lerp(new Color(0xffffff), 0.6).getHex();
    colors = { fill, edge };
    silhouette_color_cache.set(team, colors);
  }
  return colors;
}
/** 组按代表实体 z 远→近排序 */
const by_group_z = (a: EntityRenderer[], b: EntityRenderer[]) => a[0].position.z - b[0].position.z;

type RenderPass =
  | { depth: number; groups: EntityRenderer[][] }
  | { depth: number; layers: IBgLayerView[] };

export class WorldRenderer implements IWorldRenderer {
  readonly lfw: LFW;
  readonly world: World;
  readonly bg_render: BgRender;
  readonly bg_flags: TerrainIndicator;
  readonly cursor_render: CursorRender;
  readonly shadow_batch: ShadowBatch;
  readonly sprite_batch: EntitySpriteBatch;
  readonly camera: Camera;
  readonly bg_camera: OrthographicCamera;
  readonly fg_camera: OrthographicCamera;
  readonly ui_bg_camera: OrthographicCamera;
  readonly ui_fg_camera: OrthographicCamera;
  readonly ui_bg_container: Object3D;
  readonly ui_fg_container: Object3D;
  readonly ui_offset = new Vector3(0, 0, 0);
  readonly bg_container: Object3D;
  readonly fg_container: Object3D;
  readonly bg_offset = new Vector3(0, 0, 0);
  readonly world_node = new Object3D();
  readonly overlay_node = new Object3D();
  readonly world_offset = new Vector3(0, 0, 0);
  readonly ambient_light: AmbientLight;
  readonly directional_light: DirectionalLight;
  readonly bg_ambient_light: AmbientLight;
  readonly bg_directional_light: DirectionalLight;
  readonly is_scene_node = true;
  get is_3d_camera(): boolean {
    return this.bg_render.is_3d_camera;
  }
  get entity_world_scale(): number {
    return this.bg_render.entity_scale;
  }
  get scene_camera(): Camera {
    return this.bg_render.is_3d_camera ? this.bg_render.camera3d : this.camera;
  }
  protected _cameras = new Set<Camera>();
  protected _renderer?: WebGLRenderer;
  protected _css_renderer?: CSS2DRenderer;
  protected _canvas_ob = new MutationObserver(() => this.on_win_resize());
  protected _canvas_resize_ob?: ResizeObserver;
  protected scene: Scene = new Scene();
  protected bg_scene = new Scene();
  protected fg_scene = new Scene();
  protected ui_bg_scene = new Scene();
  protected ui_fg_scene = new Scene();
  protected update_max_size(): void {
    const dpr = window.devicePixelRatio || 1;
    this.lfw.viewport.set_max_size(
      Math.round((window.screen?.width ?? window.innerWidth) * dpr),
      Math.round((window.screen?.height ?? window.innerHeight) * dpr),
    );
  }
  protected _view_w = 0;
  protected _view_h = 0;
  protected _cam_w = 0;
  protected _cam_h = 0;
  protected _scene_h = -1;
  protected _center_y = NaN;
  indicators: number = 0;

  /** 实体分组复用缓冲（避免每帧 new） */
  protected _grp_pool: EntityRenderer[][] = [];
  protected _grp_map = new Map<EntityRenderer, EntityRenderer[]>();
  protected _grps: EntityRenderer[][] = [];

  private cam_p0 = new Vector3()
  private cam_p1 = new Vector3()
  private scroll_x0 = 0;
  private scroll_x1 = 0;
  cam_scroll_x = 0;

  set_renderer_size(w: number, h: number): this {
    this.lfw.viewport.set_render_size(w, h);
    this._renderer?.setSize(w, h, false);
    return this;
  }

  private _vw: number = 0;
  private _vh: number = 0;
  /** 同步 viewport.logical 到相机/光标/CSS 覆盖层；尺寸没变时直接返回 */
  protected update_view_size(): void {
    const { logical_w, logical_h } = this.lfw.viewport
    const vw = Math.max(1, Math.round(logical_w || 0));
    const vh = Math.max(1, Math.round(logical_h || 0));
    if (this._vw == vw && this._vh == vh)
      return;
    this._vw = vw;
    this._vh = vh;
    this.apply_camera_views(vw, vh, true);
    this.cursor_render?.set_view_size(vw, vh);
    this.on_win_resize();
  }

  protected apply_camera_views(vw: number, vh: number, force = false): void {
    const cam_w = Math.max(1, this.world.camera.w || 0);
    const cam_h = Math.max(1, this.world.camera.h || 0);
    const scene_h = this.world.bg?.height ?? 0;
    const center_y = this.world.camera.center_y * (this.world.bg?.zoom_y || 1);
    if (
      !force &&
      vw === this._view_w && vh === this._view_h &&
      cam_w === this._cam_w && cam_h === this._cam_h &&
      scene_h === this._scene_h && center_y === this._center_y
    ) return;
    this._view_w = vw;
    this._view_h = vh;
    this._cam_w = cam_w;
    this._cam_h = cam_h;
    this._scene_h = scene_h;
    this._center_y = center_y;

    const world_cameras: OrthographicCamera[] = [
      this.camera as OrthographicCamera,
      this.bg_camera,
      this.fg_camera,
    ];
    for (let i = 0; i < world_cameras.length; i++) {
      const camera = world_cameras[i];
      camera.left = 0;
      camera.right = cam_w;
      camera.top = center_y + cam_h;
      camera.bottom = center_y;
      camera.updateProjectionMatrix();
    }

    const ui_cameras: OrthographicCamera[] = [this.ui_bg_camera, this.ui_fg_camera];
    for (let i = 0; i < ui_cameras.length; i++) {
      const camera = ui_cameras[i];
      camera.left = 0;
      camera.right = vw;
      camera.top = vh;
      camera.bottom = 0;
      camera.updateProjectionMatrix();
    }
  }

  /** 按当前 settings.render_w/h、viewport.logical 与实际画布尺寸刷新渲染缓冲区 */
  protected update_render_resolution(): void {
    const { w, h } = this.resolve_render_size();
    const { render_w, render_h } = this.lfw.viewport;
    if (w === render_w && h === render_h) return;
    this.set_renderer_size(w, h);
    this.cursor_render?.resize_render_target(w, h);
  }

  protected resolve_render_size(): { w: number; h: number } {
    const qw = Math.max(0, Math.round(this.lfw.settings.render_w || 0));
    const qh = Math.max(0, Math.round(this.lfw.settings.render_h || 0));
    const sw = Math.max(1, this.lfw.viewport.logical_w);
    const sh = Math.max(1, this.lfw.viewport.logical_h);
    if (qw > 0 && qh > 0) {
      // 分辨率只决定像素密度：画布跟随父 div、视口跟随 div 宽高比，
      // 所以这里按视口比例取「不超过所选分辨率」的最大尺寸，避免画面被拉伸
      const s = Math.min(qw / sw, qh / sh);
      if (!(s > 0)) return { w: qw, h: qh };
      return { w: Math.max(1, Math.round(sw * s)), h: Math.max(1, Math.round(sh * s)) };
    }
    if (qw > 0) return { w: qw, h: Math.max(1, Math.round((qw * sh) / sw)) };
    if (qh > 0) return { w: Math.max(1, Math.round((qh * sw) / sh)), h: qh };
    return this.resolve_auto_render_size();
  }

  protected resolve_auto_render_size(): { w: number; h: number } {
    const sw = this.lfw.viewport.logical_w;
    const sh = this.lfw.viewport.logical_h;
    const rect = this._renderer?.domElement.getBoundingClientRect();
    const dpr = typeof window === "undefined" ? 1 : (window.devicePixelRatio || 1);
    const w = rect?.width ?? 0;
    const h = rect?.height ?? 0;
    if (w > 0 && h > 0)
      return { w: Math.max(1, Math.round(w * dpr)), h: Math.max(1, Math.round(h * dpr)) };
    return { w: Math.max(1, Math.round(sw * 4)), h: Math.max(1, Math.round(sh * 4)) };
  }
  on_win_resize = () => {
    this.update_max_size();
    if (!this._css_renderer || !this._renderer) return;
    const styles = window.getComputedStyle(this._renderer.domElement)
    const rect = this._renderer.domElement.getBoundingClientRect()
    const w = Math.round(rect.width) || parseInt(styles.width)
    const h = Math.round(rect.height) || parseInt(styles.height)
    this.lfw.viewport.set_display_size(w, h);
    const view_w = Math.max(1, this.lfw.viewport.logical_w)
    const scale = w / view_w
    this._css_renderer.setSize(w / scale, h / scale)
    this._css_renderer.domElement.style.top = styles.top;
    this._css_renderer.domElement.style.left = styles.left;
    this._css_renderer.domElement.style.width = floor(w / scale) + 'px';
    this._css_renderer.domElement.style.height = floor(h / scale) + 'px';
    this._css_renderer.domElement.style.zIndex = '1';
    this._css_renderer.domElement.style.transform = `scale(${scale})`
    this._css_renderer.domElement.style.transformOrigin = `0px 0px`
    this.cursor_render.sync_overlay()
    this.update_render_resolution()
  }
  constructor(world: World) {
    if (!world) debugger;
    if (!world.lfw) debugger;

    this.world = world;
    const lfw = this.lfw = world.lfw;
    this.update_max_size();
    const w = lfw.viewport.logical_w;
    const h = lfw.viewport.logical_h;

    this.bg_render = new BgRender(this);
    this.bg_flags = new TerrainIndicator(this);
    {
      const { w: rw, h: rh } = this.resolve_render_size();
      this.set_renderer_size(rw, rh);
    }
    this.scene.add(this.world_node);
    this.world_node.add(this.overlay_node);
    this.scene.matrixWorldAutoUpdate = false;
    this.ui_bg_scene.matrixWorldAutoUpdate = false;
    this.ui_fg_scene.matrixWorldAutoUpdate = false;
    this.shadow_batch = new ShadowBatch(this);
    this.sprite_batch = new EntitySpriteBatch(this);

    this.ui_bg_container = new Object3D();
    this.ui_bg_scene.add(this.ui_bg_container);
    this.ui_fg_container = new Object3D();
    this.ui_fg_scene.add(this.ui_fg_container);
    this.cursor_render = new CursorRender(this);

    this.bg_container = new Object3D();
    this.bg_scene.add(this.bg_container);
    this.fg_container = new Object3D();
    this.fg_scene.add(this.fg_container);
    {
      const camera = this.camera = new OrthographicCamera()
      camera.left = 0;
      camera.right = w;
      camera.top = h;
      camera.bottom = 0;
      camera.near = 0.1;
      camera.far = 1000000;
      camera.position.set(0, 0, 100)
      this.cam_p1.copy(camera.position)
      this.cam_p0.copy(camera.position)
      camera.name = "default_orthographic_camera"
      this.add_camera(camera);
      camera.updateProjectionMatrix();
      this.bg_camera = this.make_ui_camera(camera, "bg_camera")
      this.fg_camera = this.make_ui_camera(camera, "fg_camera")
      this.ui_bg_camera = this.make_ui_camera(camera, "ui_bg_camera")
      this.ui_fg_camera = this.make_ui_camera(camera, "ui_fg_camera")
    }
    // 场景光：GLB/GLTF 是 PBR（MeshStandardMaterial），无光则全黑。
    // 2D 精灵/背景均为 MeshBasicMaterial / 自定义 ShaderMaterial（无光照），不受这些灯影响。
    this.ambient_light = new AmbientLight(0xffffff, 0.7);
    this.directional_light = new DirectionalLight(0xffffff, 1.4);
    // 左上前方照向原点（平行光只看方向）；可后续按观感调整
    this.directional_light.position.set(-300, 400, 600);
    this.scene.add(this.ambient_light, this.directional_light);
    // 背景 / 前景 / 地图场景也可能渲染 3D 模型（PBR 材质需要光照）
    const bg_lights = this.add_bg_lights(this.bg_scene);
    this.bg_ambient_light = bg_lights[0];
    this.bg_directional_light = bg_lights[1];
    this.add_bg_lights(this.fg_scene);
    this.add_bg_lights(this.bg_render.map_scene);

    window.addEventListener('resize', this.on_win_resize)
    // 初始化相机/光标状态的缓存；在挂载画布前 on_win_resize 会自行提前返回
    this.update_view_size()
  }

  /** 给背景类场景补一套与主场景一致的光照；2D 图层的无光照材质不受影响 */
  protected add_bg_lights(scene: Scene): [AmbientLight, DirectionalLight] {
    const ambient = new AmbientLight(0xffffff, 0.7);
    const light = new DirectionalLight(0xffffff, 1.4);
    light.position.set(-300, 400, 600);
    scene.add(light);
    scene.add(ambient);
    return [ambient, light];
  }
  set_bg_camera3d_lighting(enabled: boolean): void {
    this.bg_ambient_light.intensity = enabled ? 1.25 : 0.7;
    this.bg_directional_light.intensity = enabled ? 2.4 : 1.4;
  }

  add_entity(entity: Entity): void {
    this.mount_renderer(entity)
  }
  /** 创建（如有）+ 挂载 + 登记渲染器 */
  protected mount_renderer(entity: Entity): void {
    let renderer: EntityRenderer = entity.renderer as EntityRenderer;
    if (!renderer) renderer = entity.renderer = new EntityRenderer(entity)
    if (!renderer || renderer.mounted) return;
    renderer.mount();
    renderer.mounted = true;
  }
  del_entity(e: Entity): void {
    const renderer: EntityRenderer = e.renderer as EntityRenderer;
    if (!renderer || !renderer.mounted) return;
    renderer.unmount();
    renderer.mounted = false;
  }
  protected render_entities(dt: number, df: number): void {
    const { entities, ghosts } = this.world;
    this.render_entities_shown = 0;
    for (let i = 0; i < entities.length; i++) this.render_entity(entities[i], dt, df);
    for (let i = 0; i < ghosts.length; i++) this.render_entity(ghosts[i], dt, df);
  }
  protected render_entity(e: Entity, dt: number, df: number): void {
    if (e.bearer || e.catcher) return;
    this.mount_renderer(e);
    const er = e.renderer as EntityRenderer;
    if (er.invisible || !this.is_in_view(e)) {
      er.culled = true;
      er.body.visible = false;
      er.update_transform(dt, df);
      er.render_attachments(dt, df);
      return;
    }
    this.render_entities_shown++;
    er.culled = false;
    er.render(dt, df);
  }
  protected is_in_view(e: Entity): boolean {
    // Perspective frustum culling is handled by Three.js per draw call.
    if (this.bg_render.is_3d_camera) return true;
    const cam = this.camera as OrthographicCamera;
    const node = this.world_node;
    const sx = node.scale.x || 1;
    const sy = node.scale.y || 1;
    const vx = node.position.x + e.x * sx - cam.position.x;
    if (vx < cam.left - CULL_MARGIN_X) return false;
    if (vx > cam.right + CULL_MARGIN_X) return false;
    const vy = node.position.y + (e.y - e.z / 2) * sy - cam.position.y;
    if (vy < cam.bottom - CULL_MARGIN_Y) return false;
    if (vy > cam.top + CULL_MARGIN_Y) return false;
    return true;
  }
  tu: number = 1;
  utime: number = 0;
  dtime: number = 0;
  dfactor: number = 1;
  dirty: boolean = false;
  render_calls: number = 0;
  render_batches: number = 0;
  render_entities_shown: number = 0;
  render_cost_ui: number = 0;
  render_cost_bg: number = 0;
  render_cost_ent: number = 0;
  render(dt: number): void {
    const info = this._renderer?.info;
    if (info) info.reset();
    this.render_batches = 0;
    this.tu = this.world.TU;
    // settings/viewport 是状态源；这里按需同步，外部无需主动通知渲染器
    this.update_view_size();
    this.update_render_resolution();
    const { logical_w, logical_h } = this.lfw.viewport;
    this.apply_camera_views(
      Math.max(1, Math.round(logical_w || 0)),
      Math.max(1, Math.round(logical_h || 0)),
    );
    const utime = this.world.lifetime
    if (this.world.FPS <= this.world.dataset.UPS) {
      this.utime = utime;
      this.dtime = this.tu;
      this.dfactor = 1;
      this.dirty = true;
    } else if (this.utime != utime) {
      this.utime = utime;
      this.dtime = 0;
      this.dfactor = 0;
      this.dirty = true;
    } else {
      this.dtime = min(this.dtime + dt, this.tu);
      this.dfactor = min(this.dtime / this.tu, 1);
    }

    if (this.dirty) {
      this.cam_p0.copy(this.cam_p1)
      this.cam_p1.x = this.world.camera.x;
      this.cam_p1.y = this.world.camera.y;
      this.scroll_x0 = this.scroll_x1;
      this.scroll_x1 = this.world.camera.scroll_x;
    }

    this.camera.position.lerpVectors(this.cam_p0, this.cam_p1, this.dfactor)
    this.cam_scroll_x = this.scroll_x0 + (this.scroll_x1 - this.scroll_x0) * this.dfactor;
    const design_x = this.camera.position.x;
    const design_y = this.camera.position.y;
    const design_z = this.camera.position.z;
    this.camera.position.set(design_x, design_y, design_z);
    this.bg_camera.position.copy(this.camera.position);
    this.fg_camera.position.copy(this.camera.position);
    this.ui_bg_camera.position.set(design_x, design_y, design_z);
    this.ui_fg_camera.position.set(design_x, design_y, design_z);
    const ui_x = design_x + this.ui_offset.x;
    const ui_y = design_y + this.lfw.viewport.logical_h + this.ui_offset.y;
    this.ui_bg_container.position.set(ui_x, ui_y, this.ui_offset.z)
    this.ui_fg_container.position.set(ui_x, ui_y, this.ui_offset.z)
    const { lfw: { settings: { entity_flags } }, camera: view_camera, bg } = this.world;
    const scale_x = bg.zoom_x;
    const scale_y = bg.zoom_y;
    const scale_z = bg.zoom_z;
    const view_x = view_camera.view_offset_x;
    const view_y = view_camera.view_offset_y;
    const view_z = view_camera.view_offset_z;
    // 真 3D 场景里 1 逻辑像素 = entity_scale 米。对话等 UI 写入的
    // view_offset 仍是 2D 逻辑像素，必须换算后再加到 3D 容器上，
    // 否则 60 像素会被当成 60 米，整座城直接被抬出画面。
    const view_scale = this.bg_render.is_3d_camera ? this.bg_render.entity_scale : 1;
    const scene_view_x = view_x * view_scale;
    const scene_view_y = view_y * view_scale;
    const scene_view_z = view_z * view_scale;
    if (this.bg_render.is_3d_camera) {
      this.world_node.position.set(
        scene_view_x + this.world_offset.x,
        scene_view_y + this.world_offset.y,
        scene_view_z + this.world_offset.z
      );
      this.world_node.scale.setScalar(this.bg_render.entity_scale);
    } else {
      this.world_node.position.set(
        view_x + this.world_offset.x + this.cam_scroll_x * (1 - scale_x),
        view_y + this.world_offset.y + this.camera.position.y * (1 - scale_y),
        view_z + this.world_offset.z
      );
      this.world_node.scale.set(scale_x, scale_y, scale_z);
    }
    this.bg_container.position.set(scene_view_x, scene_view_y, scene_view_z);
    this.fg_container.position.set(scene_view_x, scene_view_y, scene_view_z);
    this.bg_render.map_container.position.set(scene_view_x, scene_view_y, scene_view_z);
    if (entity_flags != this.indicators)
      this.indicators = entity_flags;
    this.bg_render.render(dt);
    const { bg_flags } = this.lfw.settings;
    this.bg_flags.set_visible(!!(bg_flags & BG_INDICATINGS.terrain));
    this.bg_flags.render();
    this.bg_render.set_indicator_visible(!!(bg_flags & BG_INDICATINGS.layer));
    this.render_entities(dt, this.dfactor);
    const { layers } = this.lfw;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers.at(i);
      if (!layer) continue;
      const n = layer.live_count;
      for (let j = 0; j < n; j++)
        layer.live_at(j)?.renderer.render(dt);
    }

    this.render_layers();
    this.render_calls = this._renderer?.info.render.calls ?? 0;
    this.dirty = false;
  }

  protected make_ui_camera(src: Camera, name: string): OrthographicCamera {
    const o = src as OrthographicCamera
    const c = new OrthographicCamera()
    c.left = o.left; c.right = o.right;
    c.top = o.top; c.bottom = o.bottom;
    c.near = o.near; c.far = o.far;
    c.position.copy(o.position);
    c.name = name;
    c.updateProjectionMatrix();
    return c;
  }

  protected render_layers(): void {
    const r = this._renderer;
    if (!r) return;
    const css = this._css_renderer;
    r.autoClear = false;
    let t0 = performance.now();
    r.clear(true, true, true);
    if (this.ui_bg_container.children.length) {
      this.ui_bg_scene.updateMatrixWorld();
      r.render(this.ui_bg_scene, this.ui_bg_camera);
      css?.render(this.ui_bg_scene, this.ui_bg_camera);
    }
    let t1 = performance.now();
    this.render_cost_ui = t1 - t0;

    r.clearDepth();
    if (this.bg_container.children.length) r.render(this.bg_scene, this.bg_render.bg_camera_node);
    t0 = performance.now();
    this.render_cost_bg = t0 - t1;

    const groups = this.collect_entity_groups();
    this.render_world_entities(groups);
    this.render_occluded_player_outline(groups);
    this.render_world_overlay(groups);
    // 归还复用的组数组，供下一帧再次使用
    for (let i = 0; i < groups.length; i++) this._grp_pool.push(groups[i]);
    t1 = performance.now();
    this.render_cost_ent = t1 - t0;

    if (this.fg_container.children.length) {
      r.clearDepth();
      r.render(this.fg_scene, this.fg_camera);
    }
    if (this.ui_fg_container.children.length) {
      this.ui_fg_scene.updateMatrixWorld();
      r.clearDepth();
      r.render(this.ui_fg_scene, this.ui_fg_camera);
      css?.render(this.ui_fg_scene, this.ui_fg_camera);
    }
    this.render_cost_ui += performance.now() - t1;
  }

  /** 收集已挂载实体渲染器为“组”：持有者与其持有/抓住的实体同组；组按 z 远→近排序（复用缓冲） */
  protected collect_entity_groups(): EntityRenderer[][] {
    const { entities, ghosts } = this.world;
    const map = this._grp_map;
    map.clear();
    const out = this._grps;
    out.length = 0;
    for (let i = 0; i < entities.length; i++) this.collect_entity_group(entities[i], map);
    for (let i = 0; i < ghosts.length; i++) this.collect_entity_group(ghosts[i], map);
    for (const g of map.values()) out.push(g);
    out.sort(by_group_z);
    return out;
  }

  protected collect_entity_group(e: Entity, map: Map<EntityRenderer, EntityRenderer[]>): void {
    const er = e.renderer as EntityRenderer | undefined;
    if (!er?.mounted || !er.body || er.culled) return;
    const holder = (e.bearer ?? e.catcher) as Entity | undefined;
    const hr = holder?.renderer as EntityRenderer | undefined;
    let key = er;
    if (holder && hr?.mounted && hr.body && !hr.culled) key = hr;
    let g = map.get(key);
    if (!g) {
      g = this._grp_pool.pop();
      if (!g) g = [];
      g.length = 1;
      g[0] = key;
      map.set(key, g);
    }
    if (er !== key) g.push(er);
  }

  /**
   * 实体主体绘制：组已按 z 远→近排序。
   * - 含 3D 模型的组各自独立 pass（必须隔离深度）；
   * - 连续纯 2D 组并入同一 pass（2D-2D 靠画家排序本就正确），
   *   渲染次数与“模型实体数”成正比而非实体总数。
   * 仅用索引循环，不建 passes/闭包，避免每帧分配。
   */
  protected render_world_entities(groups: EntityRenderer[][]): void {
    const r = this._renderer;
    if (!r) return;
    this.sprite_batch.hide_all();
    const map_layers = this.bg_render.map_layers;
    if (!map_layers.length) {
      if (!groups.length) return;
      this.overlay_node.visible = false;
      this.world_node.updateMatrixWorld(true);
      for (const g of groups) for (const er of g) er.body.visible = false;

      if (!this.bg_render.is_3d_camera && this.shadow_batch.collect(groups)) {
        r.clearDepth();
        r.render(this.scene, this.scene_camera);
        this.shadow_batch.end();
      }

      this.render_entity_bodies(groups);
      this.overlay_node.visible = true;
      return;
    }

    this.overlay_node.visible = false;
    this.world_node.updateMatrixWorld(true);
    for (const g of groups) for (const er of g) er.body.visible = false;
    for (const lr of map_layers) lr.node.visible = false;

    const passes = this.build_render_passes(groups, map_layers);
    for (let i = 0; i < passes.length; i++) {
      const pass = passes[i];
      if ('layers' in pass) {
        this.render_map_layers(pass.layers);
        continue;
      }
      if (!this.bg_render.is_3d_camera && this.shadow_batch.collect(pass.groups)) {
        r.clearDepth();
        r.render(this.scene, this.scene_camera);
        this.shadow_batch.end();
      }
      this.render_entity_bodies(pass.groups);
    }
    this.overlay_node.visible = true;
  }

  protected build_render_passes(
    groups: EntityRenderer[][],
    map_layers: readonly IBgLayerView[],
  ): RenderPass[] {
    const by_depth = new Map<number, IBgLayerView[]>();
    for (let i = 0; i < map_layers.length; i++) {
      const lr = map_layers[i];
      const depth = lr.depth;
      if (depth == null || !Number.isFinite(depth)) continue;
      let list = by_depth.get(depth);
      if (!list) by_depth.set(depth, list = []);
      list.push(lr);
    }
    const layer_passes = Array.from(by_depth, ([depth, layers]) => ({ depth, layers }))
      .sort((a, b) => a.depth - b.depth);

    const passes: RenderPass[] = [];
    let gi = 0;
    let li = 0;
    while (gi < groups.length || li < layer_passes.length) {
      const gz = gi < groups.length ? groups[gi][0].position.z : Infinity;
      const lz = li < layer_passes.length ? layer_passes[li].depth : Infinity;
      if (li < layer_passes.length && lz <= gz) {
        passes.push({ depth: lz, layers: layer_passes[li].layers });
        li++;
        continue;
      }
      const last = passes[passes.length - 1];
      if (last && 'groups' in last) last.groups.push(groups[gi]);
      else passes.push({ depth: gz, groups: [groups[gi]] });
      gi++;
    }
    return passes;
  }

  protected render_map_layers(layers: readonly IBgLayerView[]): void {
    const r = this._renderer;
    if (!r) return;
    const bg = this.bg_render;
    for (const lr of bg.map_layers) lr.node.visible = false;
    let any = false;
    for (const lr of layers) {
      if (!lr.layer.visible) continue;
      lr.node.visible = true;
      any = true;
    }
    if (!any) return;
    r.clearDepth();
    r.render(bg.map_scene, this.bg_camera);
  }

  protected render_entity_bodies(groups: EntityRenderer[][]): void {
    const r = this._renderer;
    if (!r) return;
    const n = groups.length;
    let i = 0;
    while (i < n) {
      const g = groups[i];
      if (group_has_model(g)) {
        // 模型组：独立 pass
        for (const er of g) er.body.visible = true;
        // 真 3D 背景的深度缓冲必须保留，角色/模型才能被建筑物挡住。
        if (!this.bg_render.is_3d_camera) r.clearDepth();
        r.render(this.scene, this.scene_camera);
        for (const er of g) er.body.visible = false;
        i++;
      } else {
        // 连续纯 2D 组：先尝试按贴图合批，合不了再走原来的合并 pass。
        let j = i;
        while (j < n && !group_has_model(groups[j])) j++;
        if (
          this.sprite_batch.enabled &&
          this.sprite_batch.render(groups, i, j, r, this.scene, this.scene_camera)
        ) {
          i = j;
          continue;
        }
        // 连续纯 2D 组并入一次 pass（同一 scene.render 内仍按 z 画家排序）
        for (let k = i; k < j; k++) for (const er of groups[k]) er.body.visible = true;
        if (!this.bg_render.is_3d_camera) r.clearDepth();
        r.render(this.scene, this.scene_camera);
        for (let k = i; k < j; k++) for (const er of groups[k]) er.body.visible = false;
        i = j;
      }
    }
  }

  /**
   * 真 3D 场景里给被建筑挡住的本地角色补一层穿透剪影。
   *
   * 做法不是拉近相机，而是把角色精灵再画一遍：
   * - `depthFunc = GreaterDepth`：只有比当前深度缓冲更远（被挡住）的像素才通过；
   * - 按角色的队伍配色（TeamInfoMap.outline_color）染成剪影，并加一层混白的亮边；
   * - 不写深度、渲染后恢复所有参数。
   * 因此角色站在楼前时不会出现高亮，走到楼后才会看到自己的轮廓。
   */
  protected render_occluded_player_outline(groups: EntityRenderer[][]): void {
    if (!this.bg_render.is_3d_camera) return;
    const r = this._renderer;
    if (!r) return;

    const targets: EntityRenderer[] = [];
    for (const entity of this.world.puppets.values()) {
      if (!is_human_ctrl(entity.ctrl) || !entity.ctrl.player?.mine) continue;
      const er = entity.renderer as EntityRenderer | undefined;
      if (!er?.mounted || er.culled) continue;
      targets.push(er);
    }
    if (!targets.length) return;

    const targetSet = new Set(targets);
    for (const group of groups) {
      for (const er of group) er.body.visible = targetSet.has(er);
    }

    const overlayVisible = this.overlay_node.visible;
    this.overlay_node.visible = false;
    const visibility: { node: Object3D; visible: boolean }[] = [];
    for (const er of targets) {
      er.body.visible = true;
      const root = er.main.sprite_root;
      for (const child of er.body.children) {
        const keep = child === root;
        if (child.visible !== keep) {
          visibility.push({ node: child, visible: child.visible });
          child.visible = keep;
        }
      }
    }

    const restores: (() => void)[] = [];
    const seen = new Set<OutlineMaterial>();
    for (const er of targets) {
      const colors = silhouette_colors(er.entity.team);
      for (const mesh of er.main.render_meshes) {
        if (!mesh.visible) continue;
        const m = mesh.material;
        if (!m || seen.has(m)) continue;
        seen.add(m);
        const depthTest = m.depthTest;
        const depthFunc = m.depthFunc;
        const depthWrite = m.depthWrite;
        const outlineWidth = m.outlineWidth;
        const outlineAlpha = m.outlineAlpha;
        const alpha = m.alpha;
        const outlineColor = m.outlineColor.clone();
        const mixStrength = m.mixStrength;
        const mixColor = m.mixColor.clone();
        const bgAlpha = m.bgAlpha;
        const fgAlpha = m.fgAlpha;
        m.depthTest = true;
        m.depthFunc = GreaterDepth;
        m.depthWrite = false;
        m.outlineWidth = Math.max(outlineWidth, 4);
        m.outlineAlpha = 1;
        m.outlineColor.set(colors.edge);
        m.mixStrength = 1;
        m.mixColor.set(colors.fill);
        m.alpha = 0.82;
        m.bgAlpha = 0;
        m.fgAlpha = 0;
        restores.push(() => {
          m.depthTest = depthTest;
          m.depthFunc = depthFunc;
          m.depthWrite = depthWrite;
          m.outlineWidth = outlineWidth;
          m.outlineAlpha = outlineAlpha;
          m.alpha = alpha;
          m.outlineColor.copy(outlineColor);
          m.mixStrength = mixStrength;
          m.mixColor.copy(mixColor);
          m.bgAlpha = bgAlpha;
          m.fgAlpha = fgAlpha;
        });
      }
    }

    if (restores.length) r.render(this.scene, this.scene_camera);

    for (const restore of restores) restore();
    for (const item of visibility) item.node.visible = item.visible;
    for (const group of groups) {
      for (const er of group) er.body.visible = false;
    }
    // 目标不在任何分组里时也不会留下一个被点亮后意外可见的 body。
    for (const er of targets) er.body.visible = false;
    this.overlay_node.visible = overlayVisible;
  }

  protected render_world_overlay(groups: EntityRenderer[][]): void {
    const r = this._renderer;
    if (!r) return;
    // 叠加层仅剩地面调试网格等，平时为空 → 整段跳过，省一次 scene.render
    if (this.overlay_node.children.length) {
      for (const g of groups) for (const er of g) er.body.visible = false;
      this.world_node.updateMatrixWorld(true);
      r.clearDepth();
      r.render(this.scene, this.scene_camera);
    }
    // 实体主体恢复可见（供下一帧 css / 单次渲染等读取）
    for (const g of groups) for (const er of g) er.body.visible = true;
  }

  set_canvas(canvas: HTMLCanvasElement | null | undefined) {
    if (this._renderer) {
      if (canvas === this._renderer.domElement)
        return;
      this._renderer.clear();
      this._renderer.dispose();
    }
    this._renderer = void 0;
    if (canvas) {
      const { render_w: w, render_h: h } = this.lfw.viewport;
      this._canvas_ob.observe(canvas, { attributes: true, attributeFilter: ['style'] })
      if (typeof ResizeObserver !== 'undefined' && !this._canvas_resize_ob) {
        this._canvas_resize_ob = new ResizeObserver(() => this.on_win_resize());
        this._canvas_resize_ob.observe(canvas);
      }
      this._renderer = new WebGLRenderer({ canvas });
      this._renderer.info.autoReset = false;
      this._renderer.setSize(w, h, false);
      this._css_renderer = new CSS2DRenderer();
      this._css_renderer.domElement.className = csses.css_2d_renderer
      this.on_win_resize()
      canvas.parentElement?.appendChild(this._css_renderer.domElement);
      this.cursor_render.set_canvas(canvas);
    } else {
      this._canvas_ob.disconnect()
      this._canvas_resize_ob?.disconnect();
      this.cursor_render.set_canvas(null);
    }
  }
  add_camera(...cameras: Camera[]) {
    for (const camera of cameras) {
      if (this._cameras.has(camera)) continue;
      this._cameras.add(camera);
    }
  }
  dispose() {
    window.removeEventListener('resize', this.on_win_resize)
    if (this._css_renderer) this._css_renderer?.domElement.remove()
    this.cursor_render.dispose()
    this._canvas_ob.disconnect()
    this._canvas_resize_ob?.disconnect()
    this._renderer?.clear();
    this._renderer?.dispose();
    this._renderer = void 0;
    this.shadow_batch.dispose();
    this.sprite_batch.dispose();
    this.bg_render.release();
    this.bg_flags.release();
  }
}
