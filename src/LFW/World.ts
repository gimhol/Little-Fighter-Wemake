import { Callbacks } from './base/Callbacks';
import { FPS } from './base/FPS';
import { PrevMap, PrevSet, type ReadonlyPrevMap, type ReadonlyPrevSet } from './base/PrevMap';
import { Ticker } from './base/Ticker';
import { ValBagStore } from './base/ValBagStore';
import { Background } from "./bg/Background";
import type { Buff } from "./buff/Buff";
import { Camera } from './Camera';
import { CMDS } from './cmds';
import { collision_get, type Collision } from "./collision/Collision";
import { collisions_keeper } from "./collision/CollisionKeeper";
import { CollisionStore } from "./collision/CollisionStore";
import {
  BGG,
  CheatEnum,
  Defines,
  FID,
  GK,
  GONE_FRAME_INFO,
  OID,
  SE,
  UNSET_NUMBER,
  WT,
  type IBdyInfo, type IBgData, type IBounding,
  type IFrameInfo, type IItrInfo,
  type ISettings,
  type ITerrainInfo,
  type IVector3Like
} from "./defines";
import { SyncRenderEnum } from "./defines/SyncRenderEnum";
import { Ditto } from './ditto/Instance';
import type { IWorldRenderer } from "./ditto/render/IWorldRenderer";
import type { Entity } from "./entity";
import {
  is_ball,
  is_ball_ctrl,
  is_bot_ctrl,
  is_fighter,
  is_human_ctrl,
  is_weapon
} from "./entity";
import { spark_point } from './entity/entity_helper';
import { summary_mgr } from "./entity/SummaryMgr";
import type { IWorldCallbacks } from "./IWorldCallbacks";
import type { LFW } from "./LFW";
import type { Settings } from "./Settings";
import { Stage } from "./stage/Stage";
import { read_ice_piece_randomings, write_ice_piece_randomings } from './state/spawn_ice_piece';
import { TeamSituation } from './TeamSituation';
import { TerrainWorld } from "./terrain/TerrainWorld";
import { Transform } from "./Transform";
import { pixel_scale } from "./ui/px_unit";
import { round_float } from './utils';
import type { ByteReader } from './utils/ByteReader';
import type { ByteWriter } from './utils/ByteWriter';
import { between, floor, max, min, round } from './utils/math/base';
import { clamp } from './utils/math/clamp';
import { Times } from './utils/Times';
import { WorldDataset } from "./WorldDataset";
const LOOKUP_UPDATE_INTERVAL = 2;
const MAX_DEBUG_ENTITIES = 355
const MAX_STEP_ERRORS = 120
const WEAPON_X_SECTION = 750;
const x_sorter = (a: Entity, b: Entity) => {
  const d = a.aabb_min_x - b.aabb_min_x;
  if (d !== 0) return d;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
function write_number(w: ByteWriter, v: number): void { w.f64(v); }
function read_number(r: ByteReader): number { return r.f64(); }

export class World {
  static readonly TAG: string = "World";
  readonly lfw: LFW;
  readonly dataset: WorldDataset = new WorldDataset()
  get settings(): Settings { return this.lfw.settings }
  readonly callbacks = new Callbacks<IWorldCallbacks>();
  private _sleeping: boolean = false;
  private _bg: Background;
  private _terrain_world?: TerrainWorld;
  private _stage: Stage;
  private _need_FPS: boolean = true;
  private _need_UPS: boolean = true;
  private _FPS = new FPS(0.9);
  private _lifetime: number = 0;
  private _render_worker_id?: ReturnType<typeof Ditto.Render.add>;
  private _update_worker?: Ticker;
  /**
   * 临时实体列表
   *
   * 每次更新前，此map会被清除
   */
  private _entities_map = new Map<string, Entity[]>();
  readonly buffs = new Map<string, Buff>();
  protected readonly _dead_buffs: Buff[] = [];
  private _game_time = new Times();
  private _counts = new Map<string, number>()
  /** 待移除实体 */
  private _gones = new Set<Entity>();
  // private _freshs = new Set<Entity>();
  private _paused: 0 | 1 | 2 = 0;
  private _fn_locked: 0 | 1 = 0;
  restoring: boolean = false;
  replaying: boolean = false;
  readonly camera: Camera;
  public renderer: IWorldRenderer;
  /** 渲染像素 / UI 逻辑单位的缩放 */
  protected _px_scale_x: number = 1;
  protected _px_scale_y: number = 1;
  protected _dp_scale_x: number = 1;
  protected _dp_scale_y: number = 1;

  readonly transform: Transform = new Transform()
  readonly entity_map = new Map<number, Entity>();
  readonly entities: Entity[] = [];
  readonly ghosts: Entity[] = [];
  /**
   * 被玩家操作的角色
   * 键: 玩家ID
   * 值: 角色
   */
  readonly puppets = new Map<string, Entity>();
  readonly puppet_teams = new Set<number>();
  readonly val_bags = new ValBagStore();
  readonly collision_store: CollisionStore
  pairs_compared: number = 0;
  render_cost: number = 0;
  public alive_players_count: number = 0;
  public readonly alive_players_count_by_team = new Map<number, number>();
  private readonly _alive_players_by_team = new Map<number, number>();
  private readonly _team_situations = new PrevMap<number, TeamSituation>();
  get team_situations(): ReadonlyPrevMap<number, TeamSituation> {
    return this._team_situations;
  }
  private readonly _alive_teams = new PrevSet<number>();
  get alive_teams(): ReadonlyPrevSet<number> {
    return this._alive_teams;
  }


  public TU: number = 1;
  /** 追帧：每次更新时额外连续推进的最大帧数（网络重连回放用，0 = 关闭） */
  public extra_steps: number = 0;
  /** 追帧：每次额外推进的时间预算(ms)，避免长时间阻塞主线程 */
  public extra_step_budget_ms: number = 16;
  readonly ground_weapon_counts = new Map<number, number>();
  get bg() { return this._bg; }

  get terrain(): TerrainWorld {
    const terrain = this._bg.data.terrain;
    if (!this._terrain_world || this._terrain_world.source !== terrain)
      this._terrain_world = new TerrainWorld(terrain);
    return this._terrain_world;
  }
  set bg(v: Background) {
    if (v === this._bg) return;
    const o = this._bg;
    this._bg = v;
    this._terrain_world = new TerrainWorld(this._bg.data.terrain);
    this.transform.set_scale(
      this._bg.zoom_x,
      this._bg.zoom_y,
      this._bg.zoom_z
    )
    o.dispose();
  }
  get stage() {
    return this._stage;
  }
  set stage(v) {
    if (v === this._stage) return;
    const o = this._stage;
    this._stage = v;
    this.callbacks.call("on_stage_change", v, o);
    o.dispose();
    v.enter_phase(0);
    for (const e of this.entities) {
      const { ctrl } = e;
      if (!is_bot_ctrl(ctrl)) continue;
      if (ctrl.goingto_x == UNSET_NUMBER) continue;
      ctrl.come(e.x, e.y, e.z)
    }
  }
  on_dataset_change(k: string, curr: any, prev: any) {
    this.callbacks.call('on_dataset_change', k as any, curr, prev, this)
  };
  on_settings_change(k: keyof ISettings, curr: ISettings[typeof k], prev: ISettings[typeof k]) {
    if (k === 'render_w' || k === 'render_h') {
      this.renderer.set_render_resolution?.(this.settings.render_w, this.settings.render_h);
      const viewport = Defines.resolution_viewport(this.settings.render_w, this.settings.render_h);
      if (viewport) this.set_view_size(viewport.w, viewport.h);
      this.update_scales();
    } else if (k === 'screen_w' || k === 'screen_h') {
      this.update_scales();
      this.renderer.set_view_size?.(this.settings.screen_w, this.settings.screen_h);
    } else if (k === 'sync_render')
      this.start_render();
    this.callbacks.call('on_settings_change', k, curr, prev, this)
  };
  get max_render_w(): number { return this.renderer.max_w ?? 0 }
  get max_render_h(): number { return this.renderer.max_h ?? 0 }

  apply_render_resolution(w: number, h: number): this {
    const max_w = this.max_render_w;
    const max_h = this.max_render_h;
    if (max_w > 0 && max_h > 0 && w > 0 && h > 0 && (w > max_w || h > max_h)) {
      w = 0;
      h = 0;
    }
    this.settings.render_w = w;
    this.settings.render_h = h;
    return this;
  }
  get view_w(): number { return this.settings.screen_w }
  get view_h(): number { return this.settings.screen_h }
  get px_scale_x(): number { return this._px_scale_x }
  get px_scale_y(): number { return this._px_scale_y }
  get dp_scale_x(): number { return this._dp_scale_x }
  get dp_scale_y(): number { return this._dp_scale_y }

  /** 尺寸变化时重算渲染缩放 */
  update_scales(w?: number, h?: number): this {
    this._px_scale_x = pixel_scale(w ?? this.renderer?.w ?? 0, this.view_w);
    this._px_scale_y = pixel_scale(h ?? this.renderer?.h ?? 0, this.view_h);
    this._dp_scale_x = pixel_scale(this.renderer?.real_w ?? 0, this.view_w);
    this._dp_scale_y = pixel_scale(this.renderer?.real_h ?? 0, this.view_h);
    return this;
  }
  set_view_size(w: number, h: number): this {
    this.settings.screen_w = w;
    this.settings.screen_h = h;
    return this;
  }
  ui_from_scene(sx: number, sy: number): { x: number; y: number } {
    return {
      x: (sx + 1) / 2 * this.view_w,
      y: (1 - sy) / 2 * this.view_h,
    };
  }
  scene_from_ui(x: number, y: number): { x: number; y: number } {
    return {
      x: this.view_w > 0 ? (x / this.view_w) * 2 - 1 : 0,
      y: this.view_h > 0 ? 1 - (y / this.view_h) * 2 : 0,
    };
  }
  get player_l() { return this.stage.player_l; }
  get player_r() { return this.stage.player_r; }
  get left() { return this.stage.left; }
  get right() { return this.stage.right; }
  get near() { return this.stage.near; }
  get far() { return this.stage.far; }
  get width() { return this.stage.width; }
  get depth() { return this.stage.depth; }
  get middle() { return this.stage.middle; }
  get paused() { return this._paused == 1; }
  set paused(v: boolean) { this.set_paused(v ? 1 : 0); }
  get fn_locked(): boolean { return this._fn_locked == 1; }
  get safe(): boolean { return !this.stage.is_stage_finish && !this.stage.is_chapter_finish; }
  set fn_locked(v: boolean) { this.set_fn_locked(v ? 1 : 0); }
  get counts(): ReadonlyMap<string, number> { return this._counts }
  get game_time() { return this._game_time.value }
  get lifetime() { return this._lifetime }

  constructor(lfw: LFW, screen?: { screen_w?: number; screen_h?: number }) {
    this.lfw = lfw;
    this.collision_store = new CollisionStore(this.lfw);
    if (screen?.screen_w && screen?.screen_h) {
      this.settings.screen_w = screen.screen_w;
      this.settings.screen_h = screen.screen_h;
    }
    this._bg = new Background(this, Defines.VOID_BG);
    this.transform.set_scale(this._bg.zoom_x, this._bg.zoom_y, this._bg.zoom_z)
    this._stage = new Stage(this, Defines.VOID_STAGE);
    this.camera = new Camera(this);
    this.renderer = new Ditto.WorldRender(this);
    this.update_scales();
    this.dataset.on_dataset_change = this.on_dataset_change.bind(this)
    this.settings.on_settings_change = this.on_settings_change.bind(this)
  }
  team_come(_team: number, x: number, y: number, z: number) {
    for (const e of this.entities) {
      const { ctrl, team } = e;
      if (_team === team && is_bot_ctrl(ctrl)) {
        ctrl.come(x, y, z)
      }
    }
  }
  team_move(_team: number) {
    for (const e of this.entities) {
      const { ctrl, team } = e;
      if (_team === team && is_bot_ctrl(ctrl)) {
        ctrl.move()
      }
    }
  }
  team_stay(_team: number) {
    for (const e of this.entities) {
      const { ctrl, team } = e;
      if (_team === team && is_bot_ctrl(ctrl)) {
        ctrl.stay()
      }
    }
  }
  team_follow(target: Entity) {
    for (const e of this.entities) {
      const { ctrl, team } = e;
      if (target.team === team && is_bot_ctrl(ctrl)) {
        ctrl.follow(target)
      }
    }
  }
  bind_player_fighter(player_id: string, next: Entity | undefined, notify: boolean = true): void {
    const prev = this.puppets.get(player_id);
    if (prev === next) return;
    if (prev) this.puppets.delete(player_id);
    if (next) this.puppets.set(player_id, next);
    if (notify && !this.restoring) this.callbacks.call("on_player_fighter_changed", player_id, prev, next);
  }
  add_entities(...entities: Entity[]) {
    const added: Entity[] = [];
    const binds: [string, Entity][] = [];
    for (const e of entities) {
      if (this.entity_map.has(e.id)) continue;

      if (is_fighter(e) && this.lfw.players.has(e.ctrl.player_id))
        binds.push([e.ctrl.player_id, e]);
      if (e.ghosted) this.ghosts.push(e);
      else this.entities.push(e);
      this.entity_map.set(e.id, e)
      this.renderer.add_entity(e);
      added.push(e);
    }
    for (const [pid, e] of binds) this.bind_player_fighter(pid, e);
    if (added.length && !this.restoring) this.callbacks.call("on_entities_added", added);
  }

  list_entities(name: string, predicate: (o: Entity) => boolean): ReadonlyArray<Entity> {
    let ret = this._entities_map.get(name)
    if (ret) return ret;
    this._entities_map.set(name, ret = [])
    for (const o of this.entities) {
      if (predicate(o)) {
        ret.push(o);
      }
    }
    return ret;
  }

  alive_enemies(team: number): readonly Entity[] {
    const name = `ef_${team}`
    const ret = this._entities_map.get(name)
    if (ret) return ret;
    const predicate = (o: Entity) => {
      return is_fighter(o) && team != o.team && o.hp > 0
    }
    return this.list_entities(name, predicate);
  }

  alive_allies(team: number, id: number): readonly Entity[] {
    const name = `af_${team}`
    const ret = this._entities_map.get(name)
    if (ret) return ret;
    const predicate = (o: Entity) => {
      return is_fighter(o) && o.team == team && o.hp > 0 && o.id != id;
    }
    return this.list_entities(name, predicate);
  }


  del_entity(entity: Entity): this {
    entity.set_frame(GONE_FRAME_INFO)
    return this
  }

  del_entities(entities: Entity[]): this {
    for (const e of entities)
      this.del_entity(e);
    return this;
  }

  stop_render() {
    if (this._render_worker_id) Ditto.Render.del(this._render_worker_id);
    this._render_worker_id = 0;
  }
  get FPS() {
    switch (this.settings.sync_render as SyncRenderEnum) {
      case SyncRenderEnum.Unlimited: return 1000
      case SyncRenderEnum.FPS_60: return 60
      case SyncRenderEnum.FPS_120: return 120
      case SyncRenderEnum.Sync: return this.dataset.UPS
      case SyncRenderEnum.Half: return floor(this.dataset.UPS / 2)
    }
  }
  start_render() {
    const { sync_render } = this.settings
    const { FPS } = this;
    if (this._render_worker_id) Ditto.Render.del(this._render_worker_id);
    if (sync_render == SyncRenderEnum.Sync) return;
    if (sync_render == SyncRenderEnum.Half) return;
    let prev_time = 0;
    let fix_radio = 1;
    const ideally_dt = 1000 / FPS;
    const on_render = (time: number) => {
      if (prev_time == 0) {
        prev_time = time;
        return;
      }
      const real_dt = time - prev_time;
      if (real_dt < fix_radio * ideally_dt) return;
      this.render_once(real_dt);
      this._FPS.update(real_dt);
      if (this._need_FPS) this.callbacks.call("on_fps_update", this._FPS.value);
      fix_radio = 1 - clamp(6 * (FPS - this._FPS.value) / FPS, 0, 1);
      prev_time = time;
    };
    if (this._render_worker_id) Ditto.Render.del(this._render_worker_id);
    this._render_worker_id = Ditto.Render.add(on_render);
  }

  stop_update() {
    this._update_worker?.stop();
    this._update_worker = void 0;
  }
  get ticker(): Ticker | undefined { return this._update_worker }
  before_update?(): void;
  after_update?(): void;
  sleep(): void {
    this._sleeping = true;
    this._update_worker?.pause();
  }
  awake(): void {
    this._sleeping = false;
    this._update_worker?.resume();
  }

  protected base_step_ms(): number {
    let { playrate, UPS, atom_time } = this.dataset;
    if (!between(playrate, 0.01, 1000)) {
      Ditto.warn(`[${World.TAG}::start_update] playrate must be between 0.01 and 1000, but got ${playrate}, now reset to 1.0`);
      playrate = this.dataset.playrate = 1
    }
    if (UPS !== 30 && UPS !== 60) {
      Ditto.warn(`[${World.TAG}::start_update] UPS must be 30 or 60, but got ${UPS}, now reset to 60`);
      UPS = this.dataset.UPS = 60
      atom_time = this.dataset.atom_time = 1;
    }
    if (!(atom_time > 0)) {
      Ditto.warn(`[${World.TAG}::start_update] atom_time must be > 0, but got ${atom_time}, now reset to 1`);
      atom_time = this.dataset.atom_time = 1;
    }
    return 1000 / UPS / playrate;
  }

  protected update_once(dt: number): void {
    if (this._sleeping) return;
    this.before_update?.();
    if (this._sleeping) return;
    this.step();
    if (this.extra_steps > 0) this.catch_up();

    const { sync_render } = this.settings;
    if (sync_render == SyncRenderEnum.Sync) {
      this.render_once(dt);
      this._FPS.update(dt);
      if (this._need_FPS) this.callbacks.call("on_fps_update", this._FPS.value);
    } else if (sync_render == SyncRenderEnum.Half && floor(this._lifetime / this.dataset.playrate) % 2) {
      this.render_once(dt * 2);
      this._FPS.update(dt * 2);
      if (this._need_FPS) this.callbacks.call("on_fps_update", this._FPS.value);
    }

    const worker = this._update_worker;
    if (worker) {
      this.TU = (1000 / this.dataset.UPS) * worker.span;
      if (this._need_UPS)
        this.callbacks.call("on_ups_update", worker.rate, 0, 1 / worker.span);
    }
    this.after_update?.();

    if (this.settings.sync_render !== sync_render)
      this.start_render();
  }

  /**
   * 追帧：在时间预算内连续推进多帧（不渲染），直到驱动说停（world.sleep）或预算用尽
   */
  protected catch_up(): void {
    const t0 = Ditto.Clock.now();
    for (let i = 0; i < this.extra_steps; i++) {
      if (this._sleeping) break;
      this.before_update?.();
      if (this._sleeping) break;
      this.step();
      this.after_update?.();
      if (Ditto.Clock.now() - t0 >= this.extra_step_budget_ms) break;
    }
  }

  start_update() {
    this.stop_update();
    this.base_step_ms();
    this.TU = 1000 / this.dataset.UPS;
    const worker = new Ticker({
      step_ms: () => this.base_step_ms(),
      on_step: (dt) => {
        try {
          this.update_once(dt);
          this._step_error_count = 0;
        } catch (e: any) {
          this.on_step_error(e);
        }
      },
    });
    this._update_worker = worker;
    worker.start();
  }

  private _step_error_count: number = 0;
  private _step_error_time: number = 0;
  protected on_step_error(e: any): void {
    this._step_error_count++;
    const now = Date.now();
    if (now - this._step_error_time > 1000) {
      this._step_error_time = now;
      Ditto.warn(e);
      if (e?.errors) Ditto.warn(e.errors);
    }
    if (this._step_error_count >= MAX_STEP_ERRORS) {
      Ditto.warn(`[${World.TAG}::start_update] ${this._step_error_count} times update error in a row, stop update loop`);
      this.stop_update();
    }
  }

  private _bound: [number, number, number, number] = [0, 0, 0, 0]
  get_bound(e: Entity): [number, number, number, number] {
    const {
      player_l, player_r, enemy_l, enemy_r, team, near, far,
      drink_l, drink_r
    } = this.stage;
    let l = Number.MIN_SAFE_INTEGER;
    let r = Number.MAX_SAFE_INTEGER;
    if (is_fighter(e)) {
      if (e.team === team) {
        l = enemy_l;
        r = enemy_r;
      } else {
        l = player_l;
        r = player_r;
      }
    } else if (is_weapon(e) && e.base_type == WT.Drink) {
      l = drink_l;
      r = drink_r;
    }
    this._bound[0] = l;
    this._bound[1] = r;
    this._bound[2] = near;
    this._bound[3] = far;
    return this._bound;
  }

  /** TODO: 感觉这不太对 */
  protected apply_cliff(e: Entity, seg: Readonly<ITerrainInfo>, x: number, z: number): void {
    e.terrain = this.terrain.base;
    if (!is_fighter(e)) {
      e.enter_frame(Defines.NEXT_FRAME_GONE);
      return;
    }
    const frame_id = seg.cliff_frame || e.data.indexes?.injured?.[e.facing === 1 ? 1 : -1];
    e.x = x;
    e.z = z;
    e.y = seg.cliff_respawn_y ?? this.bg.height;
    e.vy = 0;
    if (frame_id) e.enter_frame_by_id(frame_id);
  }

  private _ret_restric: IVector3Like & { terrain: Readonly<ITerrainInfo> } = {
    x: 0, y: 0, z: 0,
    terrain: TerrainWorld.horizon
  }
  /**
   * 限制“实体”位置
   *
   * @param {Entity} e
   * @memberof World
   */
  restrict(e: Entity): typeof this._ret_restric {
    let { x, y, z } = e;
    const ret = this._ret_restric;
    if (e.bearer || e.catcher || e.ghosted) {
      ret.terrain = this.terrain.base;
      ret.x = x;
      ret.y = y;
      ret.z = z;
      return ret;
    }
    const [left, right, near, far] = this.get_bound(e);
    x = clamp(x, left, right);
    z = clamp(z, far, near);
    if (is_weapon(e)) {
      if (e.is_on_ground && x < left - e.l_len || x > right + e.r_len) {
        e.enter_frame(Defines.NEXT_FRAME_GONE);
        ret.terrain = this.terrain.base;
        ret.x = x;
        ret.y = y;
        ret.z = z;
        return ret;
      }
    } else if (is_ball(e)) {
      if (x < left - 800 - e.l_len || x > right + 800 + e.r_len) {
        e.enter_frame(Defines.NEXT_FRAME_GONE);
        ret.terrain = this.terrain.base;
        ret.x = x;
        ret.y = y;
        ret.z = z;
        return ret;
      }
    }

    const rising = e.vy > 0;
    const prev_y = e.prev_y;

    // 防御 + 下：同时按住防御与下方向才会穿过 through 平台
    let drop_through = false;
    if (
      is_fighter(e) &&
      e.is_on_ground &&
      e.terrain?.through &&
      e.state === SE.Defend &&
      !e.ctrl.is_end(GK.D) && !e.ctrl.is_end(GK.Defend) &&
      y > e.ground_y - 1
    ) {
      y = e.ground_y - 1;
      drop_through = true;
    }

    let seg = this.terrain.segment(x, z, y, rising, prev_y, drop_through);
    if (seg.cliff && y <= this.terrain.y(seg, x, z) + this.terrain.step) {
      this.apply_cliff(e, seg, x, z);
      ret.x = e.x;
      ret.y = e.y;
      ret.z = e.z;
      return ret;
    }

    if (null != this.terrain.enterable(seg, x, y, z)) {
      ret.terrain = seg;
      ret.x = x;
      ret.y = y;
      ret.z = z;
      return ret;
    }

    // 被地形挡住：只处理水平方向。按上一帧在阻挡地形的哪一侧，退回那一侧的面；
    // 上一帧就在地形内部的那一轴不动，竖向穿透交给 update_landable 落地。
    const prev_x = e.prev_x;
    const prev_z = e.prev_z;
    if (prev_x <= seg.x1) x = seg.x1 - 1;
    else if (prev_x >= seg.x2) x = seg.x2 + 1;
    if (prev_z <= seg.z1) z = seg.z1 - 1;
    else if (prev_z >= seg.z2) z = seg.z2 + 1;
    x = clamp(x, left, right);
    z = clamp(z, far, near);
    seg = this.terrain.segment(x, z, y, rising, prev_y, drop_through);

    ret.terrain = seg;
    ret.x = x;
    ret.y = y;
    ret.z = z;
    return ret;
  }

  protected update_ui() {
    const { layers } = this.lfw;
    layers?.resize_follow_screen();
    const uidt = round_float(16.66666 * this.dataset.atom_time);
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers.at(i);
      if (!layer) continue;
      const n = layer.live_count;
      for (let j = 0; j < n; j++) {
        const ui = layer.live_at(j);
        if (!ui || ui.disabled) continue;
        ui.update(uidt);
      }
    }
    this.lfw.host_node.update(uidt);
  }

  protected update_sim_ui() {
    const { sim_uis } = this.lfw;
    if (!sim_uis.size) return;
    const uidt = round_float(16.66666 * this.dataset.atom_time);
    for (const ui of sim_uis) ui.update_sim(uidt);
  }

  change_bg(bg_id: string | undefined): void {
    if (this.stage.bg.id == bg_id)
      return;

    let bg_data: IBgData | undefined;
    if (bg_id == Defines.RANDOM_BG.id) {
      if (this.dataset.LF2_NET) {
        bg_data = this.lfw.datas.get_random_bg([BGG.Regular, BGG.Hidden])
      } else {
        bg_data = this.lfw.datas.get_random_bg([BGG.Regular])
      }
    } else if (bg_id) {
      bg_data = this.lfw.datas.find_background(bg_id);
    }
    if (!bg_data) bg_data = Defines.VOID_BG;

    const stage = new Stage(this, Defines.VOID_STAGE);
    stage.change_bg(bg_data);
    this.stage = stage
  }

  change_stage(stage_id: string | undefined) {
    const stage_data = this.lfw.datas.stages.find((v) => v.id === stage_id) || Defines.VOID_STAGE;
    if (stage_data == this.stage.data) return;
    this.stage = new Stage(this, stage_data);
  }
  get stage_limit() {
    return this.stage.id !== Defines.VOID_STAGE.id && !this.lfw.is_cheat(CheatEnum.HERO_FT)
  }
  protected handle_cmds() {
    const { cmds, lcmds } = this.lfw;
    if (cmds.length) {
      this.lfw.command_applying = true;
      try { CMDS.handle(this, cmds) } finally { this.lfw.command_applying = false }
    }
    if (lcmds.length) CMDS.handle(this, lcmds);
  }

  protected collect_dead_buff(buff: Buff): void {
    buff.update(this.dataset.atom_time);
    if (buff.dead) this._dead_buffs.push(buff);
  }

  step() {
    this._step();
    this._lifetime++;
    this.lfw.cmds.length = 0;
    this.lfw.lcmds.length = 0;
    this.lfw.broadcasts.length = 0;
  }
  protected _step() {
    this._entities_map.clear();
    if (!this.replaying) {
      this.transform.update();
      // this.handle_keys();
      this.update_ui();
    } else {
      this.update_sim_ui();
    }
    this.handle_cmds();
    if (!this.replaying) {
      this.update_camera();
      this.bg.update();
    }

    if (this._paused == 1) return;
    if (this._paused == 2) this._paused = 1
    this._game_time.add();
    this.puppet_teams.clear()

    if (this.stage.world_pause) return;
    if (Ditto.DEV && this.entities.length > MAX_DEBUG_ENTITIES)
      Ditto.debug(`[World::update_once]entities.size = ${this.entities.length}`)
    this.collision_store.begin_step();
    this.pairs_compared = 0;
    this._dead_buffs.length = 0;
    this.buffs.forEach(this.collect_dead_buff, this);
    for (let i = 0; i < this._dead_buffs.length; i++) {
      const buff = this._dead_buffs[i];
      buff.unmount();
      this.buffs.delete(buff.id);
      this.lfw.factory.recycle_buff(buff);
    }

    let offset = 0;
    let alive_players_count = 0;
    const alive_players_by_team = this._alive_players_by_team;
    alive_players_by_team.clear();
    let puppet_x_sum = 0;
    let puppet_z_sum = 0;
    let puppet_y_sum = 0;
    let puppet_count = 0;
    let local_x_sum = 0;
    let local_z_sum = 0;
    let local_y_sum = 0;
    let human_x_sum = 0;
    let human_z_sum = 0;
    let human_y_sum = 0;
    let fighter_x_sum = 0;
    let fighter_z_sum = 0;
    let fighter_y_sum = 0;
    let local_count = 0;
    let human_count = 0;
    let fighter_count = 0;
    const cam_w = this.camera.world_w
    // 前瞻量：固定世界距离（不随 zoom 缩放，zoom 越大屏幕上前瞻越明显）
    const lead = Defines.SAFE_SCREEN_WIDTH / 6
    const entities = this.entities;
    const ghosts = this.ghosts;
    this._team_situations.begin();
    this._alive_teams.begin();
    for (let i = 0; i < entities.length; i++) {
      const a = entities[i];
      if (offset) entities[i - offset] = a;
      if (a.frame.id === FID.Gone || a.state === SE.Gone) {
        a.hp = a.hp_r = 0;
        this._gones.add(a);
        ++offset
        continue;
      }
      if (this._gones.has(a)) {
        ++offset
        continue;
      }
      a.update();
      if (a.hp > 0 && is_human_ctrl(a.ctrl)) {
        alive_players_count++;
        const team = a.team;
        alive_players_by_team.set(team, (alive_players_by_team.get(team) ?? 0) + 1);
      }

      if (is_fighter(a)) {
        const { team, hp } = a;
        if (hp > 0) this._alive_teams.add(team);
        let r = this._team_situations.draft(team);
        if (!r) {
          r = new TeamSituation();
          this._team_situations.set(team, r);
        }
        r.add(a);


        const x = a.x - cam_w / 2 + a.facing * lead;
        const z = a.z;
        const y = a.y;
        fighter_x_sum += x;
        fighter_z_sum += z;
        fighter_y_sum += y;
        fighter_count++;
        if (is_human_ctrl(a.ctrl) && a.hp > 0) {
          if (a.ctrl.player.mine) {
            local_x_sum += x;
            local_z_sum += z;
            local_y_sum += y;
            local_count++;
          } else {
            human_x_sum += x;
            human_z_sum += z;
            human_y_sum += y;
            human_count++;
          }
        }
        if (this.is_puppet(a)) {
          this.puppet_teams.add(a.team)
          puppet_x_sum += x;
          puppet_z_sum += z;
          puppet_y_sum += y;
          puppet_count++;
        }
      }
    }
    entities.length -= offset;
    this._team_situations.commit();
    this._alive_teams.commit();

    let goffset = 0;
    for (let i = 0; i < ghosts.length; i++) {
      const a = ghosts[i];
      if (goffset) ghosts[i - goffset] = a;
      if (a.frame.id === FID.Gone || a.state === SE.Gone) {
        a.hp = a.hp_r = 0;
        this._gones.add(a);
        ++goffset
        continue;
      }
      if (this._gones.has(a)) {
        ++goffset
        continue;
      }
      a.update_ghost();
    }
    ghosts.length -= goffset;

    const len = entities.length;
    entities.sort(x_sorter);
    this.ground_weapon_counts.clear();

    for (let i = 0; i < len; i++) {
      const a = entities[i];
      if (a.frame.id === FID.Gone) continue;
      if (is_weapon(a) && a.is_on_ground) {
        const section = round(a.x / WEAPON_X_SECTION);
        const count = this.ground_weapon_counts.get(section) ?? 0;
        this.ground_weapon_counts.set(section, count + 1)
      }
      const { ctrl, lifetime } = a
      const lookingup = 0 == (lifetime % LOOKUP_UPDATE_INTERVAL);
      if (lookingup && (is_ball_ctrl(ctrl) || is_bot_ctrl(ctrl)))
        ctrl.update_lookup(i, entities)

      const a_max_x = a.aabb_max_x;
      const a_min_z = a.aabb_min_z;
      const a_max_z = a.aabb_max_z;
      for (let j = i + 1; j < len; j++) {
        const b = entities[j];
        if (a_max_x < b.aabb_min_x) break;
        if (b.frame.id === FID.Gone) continue;
        if (a_max_z < b.aabb_min_z || b.aabb_max_z < a_min_z) continue;
        // 细致的碰撞判定
        this.pairs_compared++;
        const c1 = collision_get(a, b);
        const c2 = collision_get(b, a);
        const p1 = c1?.priority ?? Infinity;
        const p2 = c2?.priority ?? Infinity;
        const mutual = !!(c1 && c2);
        if (c1) {
          c1.mutual = mutual;
          if (p1 <= p2) this.collision_store.add(c1)
        }
        if (c2) {
          c2.mutual = mutual;
          if (p2 <= p1) this.collision_store.add(c2)
        }
      }
    }

    // 高地图（bg.height 超过经典屏高）用“角色平均高度”驱动镜头 Y，让相机能上下跟；
    // 普通/老地图沿用 z 深度（经典数据里 far 承载了纵向范围，保持原行为）
    const half_h = this.camera.world_h / 2
    const use_y = (this.bg.data.dataset?.cam_y_follow ?? 0) > 0;
    let cam_x = NaN;
    let cam_z = 0;
    let cam_y = 0;
    if (local_count) {
      cam_x = local_x_sum / local_count;
      cam_z = local_z_sum / local_count;
      cam_y = local_y_sum / local_count;
    } else if (human_count) {
      cam_x = human_x_sum / human_count;
      cam_z = human_z_sum / human_count;
      cam_y = human_y_sum / human_count;
    } else if (puppet_count) {
      cam_x = puppet_x_sum / puppet_count;
      cam_z = puppet_z_sum / puppet_count;
      cam_y = puppet_y_sum / puppet_count;
    } else if (fighter_count) {
      cam_x = fighter_x_sum / fighter_count;
      cam_z = fighter_z_sum / fighter_count;
      cam_y = fighter_y_sum / fighter_count;
    }
    if (!isNaN(cam_x)) {
      this.camera.target_x = round(cam_x);
      this.camera.target_y = use_y
        ? round(cam_y) - half_h
        : -0.5 * round(cam_z) - half_h;
    }

    this.collision_store.forEach(collisions_keeper.handle);

    const removed: Entity[] = [];
    const unbinds: string[] = [];
    for (const entity of this._gones) {
      this.entity_map.delete(entity.id)
      const puppet = this.puppets.get(entity.ctrl.player_id)
      if (puppet === entity) unbinds.push(entity.ctrl.player_id);
      this.renderer.del_entity(entity);
      removed.push(entity);
    }
    for (const pid of unbinds) this.bind_player_fighter(pid, void 0);
    if (removed.length && !this.restoring) this.callbacks.call("on_entities_removed", removed);
    for (const entity of removed) {
      entity.release();
      this.lfw.factory.recycle_entity(entity)
    }
    this._gones.clear()
    this.alive_players_count = alive_players_count;
    this.alive_players_count_by_team.clear();
    for (const [team, count] of alive_players_by_team)
      this.alive_players_count_by_team.set(team, count);
    this.stage.update();
  }

  render_once(dt: number) {
    const t0 = Ditto.Clock.now();
    this.renderer.render(dt);
    const spent = Ditto.Clock.now() - t0;
    this.render_cost = this.render_cost ? this.render_cost * 0.9 + spent * 0.1 : spent;
  }

  update_camera() {
    const old_cam_x = round(this.camera.x);
    const old_cam_y = round(this.camera.y);
    this.camera.update();
    const new_cam_x = round(this.camera.x);
    const new_cam_y = round(this.camera.y);
    if (old_cam_x !== new_cam_x || old_cam_y !== new_cam_y)
      this.callbacks.call("on_cam_move", new_cam_x, new_cam_y);
  }

  /**
   * 火花特效
   *
   * @param {number} x x坐标
   * @param {number} y y坐标
   * @param {number} z z坐标
   * @param {string} f 帧ID
   * @return {void}
   * @memberof World
   */
  spark(x: number, y: number, z: number, f: string, o: string = Defines.SPARK_OID): void {
    if (this.entities.length + this.ghosts.length > MAX_DEBUG_ENTITIES) return;
    const e = this.lfw.factory.create_entity_by_oid(this, o);
    if (!e) return;
    e.outline_alpha = 0;
    e.outline_width = 0;
    e.outline_color = UNSET_NUMBER;
    e.set_position(x, y, z);
    e.enter_frame_by_id(f);
    e.attach(true);
  }
  spark2(r0: IBounding, r1: IBounding, f: string, o: string = Defines.SPARK_OID): readonly [number, number, number] {
    const pos = spark_point(r0, r1, this.lfw.mt)
    this.spark(...pos, f, o);
    return pos;
  }
  spark3(c: Collision, f: string, o: string = Defines.SPARK_OID): readonly [number, number, number] {
    return this.spark2(c.acube, c.bcube, f, o);
  }
  etc(x: number, y: number, z: number, f: string): void {
    const e = this.lfw.factory.create_entity_by_oid(this, OID.Etc)
    if (!e) return;
    e.outline_alpha = 0;
    e.outline_width = 0;
    e.outline_color = UNSET_NUMBER;
    e.x = round(x);
    e.y = round(y);
    e.z = round(z);
    e.enter_frame_by_id(f);
    e.attach(true);
  }
  get_bounding(e: Entity, f: IFrameInfo, i: IItrInfo | IBdyInfo): IBounding {
    const {
      x = 0, y = 0, w = 0, h = 0,
      l = Defines.DAFUALT_QUBE_LENGTH,
      z = -Defines.DAFUALT_QUBE_LENGTH / 2
    } = i
    const left =
      e.facing > 0
        ? e.x - f.centerx + x
        : e.x + f.centerx - x - w;
    const top = e.y + f.centery - y;
    const far = e.z + z;
    return {
      left: round(left),
      right: round(left + w),
      top: round(top),
      bottom: round(top - h),
      far: round(far),
      near: round(far + l),
    };
  }

  set_paused(v: 0 | 1 | 2) {
    if (this._paused === v) return;
    const changed = (!v) !== (!this._paused)
    this._paused = v;
    if (changed) this.callbacks.call("on_pause_change", !!v);
  }

  set_fn_locked(v: 0 | 1) {
    if (this._fn_locked === v) return;
    this._fn_locked = v;
    this.callbacks.call("on_fn_locked_change", v);
  }

  write(w: ByteWriter, frame: number): void {
    w.f64(frame);
    w.bool(this.safe);
    w.str(this.bg?.data.id ?? '');

    const records: { e: Entity; ghost: boolean }[] = [];
    for (const e of this.entities) records.push({ e, ghost: false });
    for (const e of this.ghosts) records.push({ e, ghost: true });
    w.u32(records.length);
    const lengths: number[] = [];
    for (const rec of records) {
      w.f64(rec.e.id);
      w.f64(rec.e.data.uid);
      w.bool(rec.ghost);
      lengths.push(w.reserve(4));
    }
    for (let i = 0; i < records.length; i++) {
      const start = w.off;
      records[i].e.write(w);
      w.patch_u32(lengths[i], w.off - start);
    }

    this.collision_store.write(w);

    w.u32(this.buffs.size);
    for (const [id, buff] of this.buffs) {
      if (typeof buff.kind === 'number') {
        w.u8(0);
        w.f64(buff.kind);
      } else {
        w.u8(1);
        w.str(buff.kind);
      }
      w.str(id);
      const pos = w.reserve(4);
      buff.write(w);
      w.patch_u32(pos, w.off - pos - 4);
    }

    this.stage.write(w);
    this.lfw.datas.write_randomings(w);

    this.camera.write(w);
    this._game_time.write(w);
    w.f64(this._lifetime);
    this.dataset.write(w);
    w.str(this.lfw.game_mode ?? '');
    w.f64(this.lfw.id_counter);
    w.f64(this.lfw.team_counter);
    this.lfw.mt.write(w);
    w.u8(this._paused);
    w.u8(this._fn_locked);
    w.f64(this.alive_players_count);

    w.u32(this.alive_players_count_by_team.size);
    for (const [team, count] of this.alive_players_count_by_team) {
      w.f64(team);
      w.f64(count);
    }
    this._team_situations.write(w, write_number, TeamSituation.write);
    this._alive_teams.write(w, write_number);

    w.u32(this.ground_weapon_counts.size);
    for (const [section, count] of this.ground_weapon_counts) {
      w.f64(section);
      w.f64(count);
    }
    summary_mgr.write(w);

    w.u32(this.lfw.cmds.length);
    for (const cmd of this.lfw.cmds) w.str(cmd);
    this.lfw.write_keys(w);

    w.u32(this.puppets.size);
    for (const [pid, fighter] of this.puppets) {
      w.str(pid);
      w.f64(fighter.id);
    }

    w.u32(this.lfw.sim_uis.size);
    for (const ui of this.lfw.sim_uis) {
      w.str(ui.sim_id);
      const pos = w.reserve(4);
      ui.write_sim(w);
      w.patch_u32(pos, w.off - pos - 4);
    }

    w.u32(this.puppet_teams.size);
    for (const team of this.puppet_teams) w.f64(team);
    this.lfw.weapons.write_randomings(w);
    write_ice_piece_randomings(w, this.lfw);
    this.val_bags.write(w);
  }

  read(r: ByteReader): boolean {
    r.f64();
    const safe = r.bool();
    const bg_id = r.str();
    if (!safe) return false;
    if (bg_id !== (this.bg?.data.id ?? '')) return false;
    this.restoring = true;
    try {
      const record_n = r.u32();
      const headers: { id: number; data_num: number; ghost: boolean; len: number }[] = [];
      for (let i = 0; i < record_n; i++) {
        headers.push({
          id: r.f64(),
          data_num: r.f64(),
          ghost: r.bool(),
          len: r.u32(),
        });
      }

      const wanted = new Set<number>();
      for (const h of headers) wanted.add(h.id);
      const live = [...this.entities, ...this.ghosts];
      const live_by_id = new Map<number, Entity>();
      for (const e of live) live_by_id.set(e.id, e);
      for (const e of live) {
        if (wanted.has(e.id)) continue;
        this.entity_map.delete(e.id);
        this.renderer.del_entity(e);
        if (this.puppets.get(e.ctrl.player_id) === e)
          this.puppets.delete(e.ctrl.player_id);
        e.detach_for_rollback();
        this.lfw.factory.recycle_entity(e);
      }

      this.entities.length = 0;
      this.ghosts.length = 0;
      this.entity_map.clear();
      this.puppets.clear();
      this.puppet_teams.clear();
      this.clear_step_caches();

      const by_id = new Map<number, Entity>();
      const records: (Entity | undefined)[] = [];
      for (const h of headers) {
        let e = by_id.get(h.id);
        if (e) {
          records.push(e);
          continue;
        }
        e = live_by_id.get(h.id);
        if (!e) {
          const data = h.data_num < 0 ? undefined : this.lfw.datas.data_at(h.data_num);
          if (!data) {
            records.push(undefined);
            continue;
          }
          e = this.lfw.factory.create_entity(this, data);
          if (!e) {
            records.push(undefined);
            continue;
          }
        }
        e.id = h.id;
        if (!e.mounted) e.mount_for_rollback();
        by_id.set(h.id, e);
        records.push(e);
      }

      this.entities.length = 0;
      this.ghosts.length = 0;
      this.entity_map.clear();
      for (let i = 0; i < record_n; i++) {
        const e = records[i];
        if (!e) continue;
        if (headers[i].ghost) this.ghosts.push(e);
        else this.entities.push(e);
      }
      for (const e of this.entities) this.entity_map.set(e.id, e);
      for (const e of this.ghosts) this.entity_map.set(e.id, e);

      for (let i = 0; i < record_n; i++) {
        const e = records[i];
        if (!e) {
          r.skip(headers[i].len);
          continue;
        }
        const start = r.off;
        e.read(r);
        if (r.off - start !== headers[i].len) return false;
      }

      this.collision_store.read(r);

      for (const e of this.entity_map.values()) e.buffs.clear();
      this.buffs.clear();
      this.clear_dead_buffs();
      const buff_n = r.u32();
      for (let i = 0; i < buff_n; i++) {
        const kind_tag = r.u8();
        const kind = kind_tag === 0 ? r.f64() : r.str();
        const id = r.str();
        const len = r.u32();
        const buff = this.lfw.factory.create_buff(kind, this.lfw, id);
        if (!buff) {
          r.skip(len);
          continue;
        }
        const start = r.off;
        buff.mount();
        buff.read(r);
        const consumed = r.off - start;
        if (consumed < len) r.skip(len - consumed);
        else if (consumed > len) return false;
        for (const vid of buff.victims) {
          const victim = this.find_entity(vid);
          if (victim) victim.buffs.set(buff.id, buff);
        }
      }

      if (!this.stage.read(r)) return false;
      this.lfw.datas.read_randomings(r);

      this.camera.read(r);
      this._game_time.read(r);
      this._lifetime = r.f64();
      this.dataset.read(r);
      this.lfw.game_mode = (r.str() || void 0) as typeof this.lfw.game_mode;
      this.lfw.id_counter = r.f64();
      this.lfw.team_counter = r.f64();
      this.lfw.mt.read(r);
      this._paused = r.u8() as 0 | 1 | 2;
      this._fn_locked = r.u8() ? 1 : 0;
      this.alive_players_count = r.f64();

      this.alive_players_count_by_team.clear();
      const team_count_n = r.u32();
      for (let i = 0; i < team_count_n; i++) {
        this.alive_players_count_by_team.set(r.f64(), r.f64());
      }
      this._team_situations.read(r, read_number, TeamSituation.read2);
      this._alive_teams.read(r, read_number);

      this.ground_weapon_counts.clear();
      const weapon_count_n = r.u32();
      for (let i = 0; i < weapon_count_n; i++) {
        this.ground_weapon_counts.set(r.f64(), r.f64());
      }
      summary_mgr.read(r);

      this.lfw.cmds.length = 0;
      const cmd_n = r.u32();
      for (let i = 0; i < cmd_n; i++) this.lfw.cmds.push(r.str());
      this.lfw.lcmds.length = 0;
      this.lfw.broadcasts.length = 0;
      this.lfw.read_keys(r);

      this.puppets.clear();
      this.puppet_teams.clear();
      const fighter_n = r.u32();
      for (let i = 0; i < fighter_n; i++) {
        const pid = r.str();
        const eid = r.f64();
        const e = this.entity_map.get(eid);
        if (e) this.bind_player_fighter(pid, e, false);
      }

      const sim_n = r.u32();
      for (let i = 0; i < sim_n; i++) {
        const sim_id = r.str();
        const len = r.u32();
        let ui: { read_sim(r: ByteReader): void } | undefined;
        for (const it of this.lfw.sim_uis) {
          if (it.sim_id === sim_id) {
            ui = it;
            break;
          }
        }
        if (!ui) {
          r.skip(len);
          continue;
        }
        const start = r.off;
        ui.read_sim(r);
        const consumed = r.off - start;
        if (consumed < len) r.skip(len - consumed);
        else if (consumed > len) return false;
      }

      this.puppet_teams.clear();
      const puppet_team_n = r.u32();
      for (let i = 0; i < puppet_team_n; i++) this.puppet_teams.add(r.f64());
      this.lfw.weapons.read_randomings(r);
      read_ice_piece_randomings(r, this.lfw);
      this.val_bags.read(r);
      return true;
    } finally {
      this.restoring = false;
    }
  }

  clear_step_caches(): void {
    this._entities_map.clear();
    this.collision_store.reset();
    this._gones.clear();
    this.ground_weapon_counts.clear();
    this.pairs_compared = 0;
  }

  clear_dead_buffs(): void {
    this._dead_buffs.length = 0;
  }

  dispose() {
    this.callbacks.call("on_disposed");
    this.stop_update();
    this.stop_render();
    this.del_entities(Array.from(this.entities));
    this.del_entities(Array.from(this.ghosts));
    this.alive_players_count = 0;
    this.alive_players_count_by_team.clear();
    this._alive_players_by_team.clear();
    this.renderer.dispose();
    this.callbacks.clear()
  }

  add_count(key: string, o: number) {
    const v = this._counts.get(key) || 0
    this._counts.set(key, v + o);
    this.callbacks.call('on_counts');
  }

  clear() {
    this.set_fn_locked(0);
    this.dataset.infinity_mp = 0;
    this.dataset.playrate = 1;
    this.extra_steps = 0;
    this.entities.forEach(v => v.set_frame(GONE_FRAME_INFO))
    this.ghosts.forEach(v => v.set_frame(GONE_FRAME_INFO))
    this.buffs.forEach(v => v.duration = 0)
    if (this.stage.id !== Defines.VOID_STAGE.id)
      this.stage = new Stage(this, Defines.VOID_STAGE)
    if (this.stage.bg.id !== Defines.VOID_BG.id)
      this.stage.change_bg(Defines.VOID_BG)
    this.paused = false;
    this.camera.reset()
    this.alive_players_count = 0;
    this.alive_players_count_by_team.clear();
    this._alive_players_by_team.clear();
    this.callbacks.call('on_counts');
    this._counts.clear()
  }

  reset_game_time(): void {
    this._game_time.reset()
  }

  find_entity(id: number) {
    return this.entity_map.get(id);
  }

  is_puppet(e: Entity): boolean {
    const pid = e.ctrl?.player_id;
    return pid != null && this.puppets.get(pid) === e;
  }

  weapon_section_at(x: number): number {
    return round(x / WEAPON_X_SECTION);
  }

  random_weapon_x(exclude_section?: number): number {
    const { mt } = this.lfw;
    const { left, right } = this;
    const width = right - left;
    let band_x = 0;
    let band_len = 0;
    if (exclude_section != null) {
      const half = WEAPON_X_SECTION / 2;
      const l = max(left, exclude_section * WEAPON_X_SECTION - half);
      const r = min(right, exclude_section * WEAPON_X_SECTION + half);
      if (r - l < width) {
        band_x = l;
        band_len = max(0, r - l);
      }
    }
    let x = mt.range(left, right - band_len);
    if (band_len > 0 && x >= band_x) x += band_len;
    return x;
  }

  weapon_count_at(x: number): number {
    return this.ground_weapon_counts.get(this.weapon_section_at(x)) ?? 0
  }
  private calc_puppet_teams() {
    this.puppet_teams.clear();
    for (const e of this.entities) {
      if (!is_fighter(e)) continue;
      if (e.hp <= 0) continue;
      if (!this.is_puppet(e)) continue;
      this.puppet_teams.add(e.team)
    }
  }


  game_result(refresh: boolean = false): '' | 'drawn' | 'over' | 'win' {
    if (refresh) this.calc_puppet_teams();

    /* 大于一队，游戏未结束 */
    if (this.alive_teams.size > 1) return '';
    if (this.alive_teams.size <= 0) return 'drawn';

    /* 非闯关模式下，剩余队伍 <= 1, 游戏结束 */
    if (this.stage.id === Defines.VOID_STAGE.id)
      return 'over';

    /* 玩家队伍是否存活 */
    let puppet_team_alive = false;
    for (const team of this.puppet_teams) {
      if (this.alive_teams.has(team)) {
        puppet_team_alive = true;
        break;
      }
    }

    if (!puppet_team_alive)
      return 'over'

    if (!this.stage.is_stage_finish || !this.stage.is_chapter_finish)
      return '';

    return 'win';
  }
}
