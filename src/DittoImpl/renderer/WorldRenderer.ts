import { floor, min } from "@/LFW";
import type { IWorldRenderer } from "@/LFW/ditto/render/IWorldRenderer";
import type { Entity } from "@/LFW/entity";
import type { LFW } from "@/LFW/LFW";
import type { World } from "@/LFW/World";
import type { Camera} from "../_t";
import { AmbientLight, CSS2DRenderer, DirectionalLight, Object3D, OrthographicCamera, Scene, Vector3, WebGLRenderer } from "../_t";
import { BgRender } from "./BgRender";
import type { BgLayerRender } from "./BgLayerRender";
import { CursorRender } from "./CursorRender";
import { EntityRenderer } from "./EntityRenderer";
import { BG_INDICATINGS } from "./INDICATINGS";
import { ShadowBatch } from "./ShadowBatch";
import csses from "./styles.module.scss";
import { TerrainIndicator } from "./TerrainIndicator";

/** 组内是否有成员当前显示 3D 模型（模块级函数，避免每帧生成闭包） */
const group_has_model = (g: EntityRenderer[]): boolean => {
  for (let i = 0; i < g.length; i++) if (g[i].has_model) return true;
  return false;
};
/** 组按代表实体 z 远→近排序 */
const by_group_z = (a: EntityRenderer[], b: EntityRenderer[]) => a[0].position.z - b[0].position.z;

type RenderPass =
  | { depth: number; groups: EntityRenderer[][] }
  | { depth: number; layers: BgLayerRender[] };

export class WorldRenderer implements IWorldRenderer {
  readonly lfw: LFW;
  readonly world: World;
  readonly bg_render: BgRender;
  readonly bg_flags: TerrainIndicator;
  readonly cursor_render: CursorRender;
  readonly shadow_batch: ShadowBatch;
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
  readonly is_scene_node = true;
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
  w: number = 0;
  h: number = 0;
  protected _real_w = 0;
  protected _real_h = 0;
  /** 画布实际显示宽（缓存值，随 on_win_resize 更新） */
  get real_w(): number { return this._real_w || this.w; }
  /** 画布实际显示高（缓存值） */
  get real_h(): number { return this._real_h || this.h; }
  protected _max_w = 0;
  protected _max_h = 0;
  get max_w(): number { return this._max_w; }
  get max_h(): number { return this._max_h; }
  protected update_max_size(): void {
    const dpr = window.devicePixelRatio || 1;
    this._max_w = Math.round((window.screen?.width ?? window.innerWidth) * dpr);
    this._max_h = Math.round((window.screen?.height ?? window.innerHeight) * dpr);
  }
  protected _render_w: number = 0;
  protected _render_h: number = 0;
  protected _view_w = 0;
  protected _view_h = 0;
  protected _cam_w = 0;
  protected _cam_h = 0;
  protected _scene_h = -1;
  indicators: number = 0;

  /** 实体分组复用缓冲（避免每帧 new） */
  protected _grp_pool: EntityRenderer[][] = [];
  protected _grp_map = new Map<EntityRenderer, EntityRenderer[]>();
  protected _grps: EntityRenderer[][] = [];

  private cam_p0 = new Vector3()
  private cam_p1 = new Vector3()

  set_renderer_size(w: number, h: number): this {
    this.w = w;
    this.h = h;
    this._renderer?.setSize(w, h, false);
    this.world.update_render_scale(w, h);
    return this;
  }

  set_render_resolution(w: number, h: number): void {
    const rw = Math.max(0, Math.round(w || 0));
    const rh = Math.max(0, Math.round(h || 0));
    if (rw === this._render_w && rh === this._render_h) return;
    this._render_w = rw;
    this._render_h = rh;
    this.apply_render_resolution();
  }

  set_view_size(w: number, h: number): void {
    const vw = Math.max(1, Math.round(w || 0));
    const vh = Math.max(1, Math.round(h || 0));
    this.apply_camera_views(vw, vh, true);
    this.cursor_render?.set_view_size(vw, vh);
    this.on_win_resize();
  }

  protected apply_camera_views(vw: number, vh: number, force = false): void {
    const cam_w = Math.max(1, this.world.camera.w || 0);
    const cam_h = Math.max(1, this.world.camera.h || 0);
    const scene_h = this.world.bg?.height ?? 0;
    if (
      !force &&
      vw === this._view_w && vh === this._view_h &&
      cam_w === this._cam_w && cam_h === this._cam_h &&
      scene_h === this._scene_h
    ) return;
    this._view_w = vw;
    this._view_h = vh;
    this._cam_w = cam_w;
    this._cam_h = cam_h;
    this._scene_h = scene_h;

    const center_y = this.world.camera.center_y;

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

  protected apply_render_resolution(): void {
    const { w, h } = this.resolve_render_size();
    if (w === this.w && h === this.h) return;
    this.set_renderer_size(w, h);
    this.cursor_render?.resize_render_target(w, h);
  }

  protected resolve_render_size(): { w: number; h: number } {
    const qw = Math.max(0, Math.round(this._render_w || 0));
    const qh = Math.max(0, Math.round(this._render_h || 0));
    const { screen_w, screen_h } = this.world.dataset;
    const sw = Math.max(1, screen_w);
    const sh = Math.max(1, screen_h);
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
    const { screen_w, screen_h } = this.world.dataset;
    const rect = this._renderer?.domElement.getBoundingClientRect();
    const dpr = typeof window === "undefined" ? 1 : (window.devicePixelRatio || 1);
    const w = rect?.width ?? 0;
    const h = rect?.height ?? 0;
    if (w > 0 && h > 0)
      return { w: Math.max(1, Math.round(w * dpr)), h: Math.max(1, Math.round(h * dpr)) };
    return { w: Math.max(1, Math.round(screen_w * 4)), h: Math.max(1, Math.round(screen_h * 4)) };
  }
  on_win_resize = () => {
    this.update_max_size();
    if (!this._css_renderer || !this._renderer) return;
    const styles = window.getComputedStyle(this._renderer.domElement)
    const rect = this._renderer.domElement.getBoundingClientRect()
    const w = Math.round(rect.width) || parseInt(styles.width)
    const h = Math.round(rect.height) || parseInt(styles.height)
    if (w > 0) this._real_w = w;
    if (h > 0) this._real_h = h;
    const view_w = Math.max(1, this.world.view_w)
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
    this.apply_render_resolution()
  }
  constructor(world: World) {
    if (!world) debugger;
    if (!world.lfw) debugger;

    this.world = world;
    this.lfw = world.lfw;
    this.update_max_size();
    const w = world.dataset.screen_w;
    const h = world.dataset.screen_h;

    this.bg_render = new BgRender(this);
    this.bg_flags = new TerrainIndicator(this);
    this._render_w = world.settings.render_w;
    this._render_h = world.settings.render_h;
    {
      const { w: rw, h: rh } = this.resolve_render_size();
      this.set_renderer_size(rw, rh);
    }
    this.scene.add(this.world_node);
    this.world_node.add(this.overlay_node);
    this.shadow_batch = new ShadowBatch(this);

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

    window.addEventListener('resize', this.on_win_resize)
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
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (e.bearer || e.catcher) continue;
      this.mount_renderer(e);
      e.renderer!.render(dt, df);
    }
    for (let i = 0; i < ghosts.length; i++) {
      const e = ghosts[i];
      if (e.bearer || e.catcher) continue;
      this.mount_renderer(e);
      e.renderer!.render(dt, df);
    }
  }
  tu: number = 1;
  utime: number = 0;
  dtime: number = 0;
  dfactor: number = 1;
  dirty: boolean = false;
  render(dt: number): void {
    this.tu = this.world.TU;
    this.apply_camera_views(
      Math.max(1, Math.round(this.world.view_w || 0)),
      Math.max(1, Math.round(this.world.view_h || 0)),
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
      this.cam_p1.x = this.world.camera.position.x;
      this.cam_p1.y = this.world.camera.position.y;
    }

    this.camera.position.lerpVectors(this.cam_p0, this.cam_p1, this.dfactor)
    const design_x = this.camera.position.x;
    const design_y = this.camera.position.y;
    const design_z = this.camera.position.z;
    this.camera.position.set(design_x, design_y, design_z);
    this.bg_camera.position.copy(this.camera.position);
    this.fg_camera.position.copy(this.camera.position);
    this.ui_bg_camera.position.set(design_x, design_y, design_z);
    this.ui_fg_camera.position.set(design_x, design_y, design_z);
    const ui_x = design_x + this.ui_offset.x;
    const ui_y = design_y + this.world.view_h + this.ui_offset.y;
    this.ui_bg_container.position.set(ui_x, ui_y, this.ui_offset.z)
    this.ui_fg_container.position.set(ui_x, ui_y, this.ui_offset.z)
    const { dataset: { entity_flags }, transform } = this.world;
    const { x, y, z, scale_x, scale_y, scale_z } = transform
    this.world_node.position.set(
      x + this.world_offset.x + this.world.camera.scroll_x * (1 - scale_x),
      y + this.world_offset.y + this.camera.position.y * (1 - scale_y),
      z + this.world_offset.z
    );
    this.world_node.scale.set(scale_x, scale_y, scale_z);
    if (entity_flags != this.indicators)
      this.indicators = entity_flags;
    this.bg_render.render(dt);
    const { bg_flags } = this.world.dataset;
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
        layer.live_at(j)?.renderer.render(dt, this.dfactor);
    }

    this.render_layers();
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
    r.clear(true, true, true);
    r.render(this.ui_bg_scene, this.ui_bg_camera);
    css?.render(this.ui_bg_scene, this.ui_bg_camera);

    r.clearDepth();
    r.render(this.bg_scene, this.bg_camera);
    // 实体：跨实体遮挡按“实体 z 平面”画家判定（组间清深度、组内真实深度）。
    // 纯 2D 时所有组合并为一次渲染，行为与单次 scene 渲染一致。
    const groups = this.collect_entity_groups();
    this.render_world_entities(groups);
    this.render_world_overlay(groups);
    // 归还复用的组数组，供下一帧再次使用
    for (let i = 0; i < groups.length; i++) this._grp_pool.push(groups[i]);
    css?.render(this.scene, this.camera);

    r.clearDepth();
    r.render(this.fg_scene, this.fg_camera);

    r.clearDepth();
    r.render(this.ui_fg_scene, this.ui_fg_camera);
    css?.render(this.ui_fg_scene, this.ui_fg_camera);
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
    if (!er?.mounted || !er.body) return;
    const holder = (e.bearer ?? e.catcher) as Entity | undefined;
    const hr = holder?.renderer as EntityRenderer | undefined;
    let key = er;
    if (holder && hr?.mounted && hr.body) key = hr;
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
    const map_layers = this.bg_render.map_layers;
    if (!map_layers.length) {
      if (!groups.length) return;
      this.overlay_node.visible = false;
      this.world_node.updateMatrixWorld(true);
      for (const g of groups) for (const er of g) er.body.visible = false;

      if (this.shadow_batch.collect(groups)) {
        r.clearDepth();
        r.render(this.scene, this.camera);
        this.shadow_batch.end();
      }

      this.render_entity_bodies(groups);
      this.overlay_node.visible = true;
      return;
    }

    this.overlay_node.visible = false;
    this.world_node.updateMatrixWorld(true);
    for (const g of groups) for (const er of g) er.body.visible = false;
    for (const lr of map_layers) lr.mesh.visible = false;

    const passes = this.build_render_passes(groups, map_layers);
    for (let i = 0; i < passes.length; i++) {
      const pass = passes[i];
      if ('layers' in pass) {
        this.render_map_layers(pass.layers);
        continue;
      }
      if (this.shadow_batch.collect(pass.groups)) {
        r.clearDepth();
        r.render(this.scene, this.camera);
        this.shadow_batch.end();
      }
      this.render_entity_bodies(pass.groups);
    }
    this.overlay_node.visible = true;
  }

  protected build_render_passes(
    groups: EntityRenderer[][],
    map_layers: readonly BgLayerRender[],
  ): RenderPass[] {
    const by_depth = new Map<number, BgLayerRender[]>();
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

  protected render_map_layers(layers: readonly BgLayerRender[]): void {
    const r = this._renderer;
    if (!r) return;
    const bg = this.bg_render;
    for (const lr of bg.map_layers) lr.mesh.visible = false;
    let any = false;
    for (const lr of layers) {
      if (!lr.layer.visible) continue;
      lr.mesh.visible = true;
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
        r.clearDepth();
        r.render(this.scene, this.camera);
        for (const er of g) er.body.visible = false;
        i++;
      } else {
        // 连续纯 2D 组并入一次 pass（同一 scene.render 内仍按 z 画家排序）
        let j = i;
        while (j < n && !group_has_model(groups[j])) {
          for (const er of groups[j]) er.body.visible = true;
          j++;
        }
        r.clearDepth();
        r.render(this.scene, this.camera);
        for (let k = i; k < j; k++) for (const er of groups[k]) er.body.visible = false;
        i = j;
      }
    }
  }

  protected render_world_overlay(groups: EntityRenderer[][]): void {
    const r = this._renderer;
    if (!r) return;
    // 叠加层仅剩地面调试网格等，平时为空 → 整段跳过，省一次 scene.render
    if (this.overlay_node.children.length) {
      for (const g of groups) for (const er of g) er.body.visible = false;
      this.world_node.updateMatrixWorld(true);
      r.clearDepth();
      r.render(this.scene, this.camera);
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
      const { w, h } = this;
      this._canvas_ob.observe(canvas, { attributes: true, attributeFilter: ['style'] })
      if (typeof ResizeObserver !== 'undefined' && !this._canvas_resize_ob) {
        this._canvas_resize_ob = new ResizeObserver(() => this.on_win_resize());
        this._canvas_resize_ob.observe(canvas);
      }
      this._renderer = new WebGLRenderer({ canvas });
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
    this.bg_render.release();
    this.bg_flags.release();
  }
}
