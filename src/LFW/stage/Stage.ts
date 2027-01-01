
import type { LFW } from "../LFW";
import type { World } from "../World";
import { Callbacks } from "../base/Callbacks";
import { FSM } from "../base/FSM";
import type { Background } from "../bg/Background";
import { Defines, Difficulty, type IBgData, type IStageInfo, type IStageObjectInfo, type IStagePhaseInfo } from "../defines";
import type { IDialogInfo } from "../defines/IDialogInfo";
import { Ditto } from "../ditto";
import type { Entity } from "../entity/Entity";
import { is_bot_ctrl, is_fighter, is_weapon } from "../entity/type_check";
import { abs, floor, max, min, round_float } from "../utils";
import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";
import { is_num } from "../utils/type_check";
import { Expressions } from "./Expressions";
import type { IDialogState, IStageCallbacks } from "./IStageCallbacks";
import { Item } from "./Item";
import { Status } from "./Status";

export class Stage {
  static readonly TAG: string = "Stage";
  /** 默认切关等待帧数，约 750ms，对齐 Jalousie 关闭动画。 */
  static readonly DEFAULT_NEXT_STAGE_DELAY = 45;
  readonly world: World;
  readonly lfw: LFW;
  data!: Readonly<IStageInfo>;
  next_stage?: IStageInfo;
  /** 每次在同一实例上重置关卡时递增，供 UI 判断关卡是否已切换。 */
  revision: number = 0;
  next_stage_delay: number = Stage.DEFAULT_NEXT_STAGE_DELAY;
  initial_phase: number = 0;
  team!: number;
  readonly callbacks = new Callbacks<IStageCallbacks>();
  private _disposers: (() => void)[] = [];
  private _phase_idx: number = 0;
  private _phase: IStagePhaseInfo | undefined;
  readonly items = new Set<Item>();
  private _is_stage_finish: boolean = false;
  private _is_chapter_finish: boolean = false;
  private _next_stage_waiting: boolean = false;
  private _next_stage_timer: number = 0;
  private _goto_next_x?: number;
  private _released_items: Item[] = []
  private _dialogs: IDialogState = {
    index: -1,
    list: []
  };
  private _dialog_nums = new WeakMap<IDialogInfo, number>();
  private readonly _dialog_list: IDialogInfo[] = [];
  phase_time: number = 0;
  dialog_time: number = 0;
  get title(): string { return this.data.title ?? this.bg.name }
  /** 节是否结束 */
  get is_stage_finish(): boolean { return this._is_stage_finish; }
  /** 章是否结束 */
  get is_chapter_finish(): boolean { return this._is_chapter_finish }
  get waiting_next_stage(): boolean { return this._next_stage_waiting }
  /** 关卡结束后前往的 x 坐标；章节结束不需要继续移动。 */
  get goto_next_x(): number | undefined {
    if (this.is_chapter_finish) return;
    return this._goto_next_x ?? this.right ?? this.cam_r;
  }
  set goto_next_x(v: number | undefined) { this._goto_next_x = v; }

  get bg(): Background { return this.world.bg; }
  get phases() { return this.data.phases }
  get id(): string { return this.data.id || ""; }
  get name(): string { return this.data.name || ""; }

  get time() { return this.fsm.time; }
  set time(v) { this.fsm.time = v; }

  get phase_idx(): number { return this._phase_idx };
  get phase(): IStagePhaseInfo | undefined { return this._phase; };
  get dialog_idx(): number { return this._dialogs.index }
  get dialog(): IDialogInfo | undefined { return this._dialogs.list[this._dialogs.index] }

  dialog_end_tester = new Expressions<Stage>()
  phase_end_tester = new Expressions<Stage>()

  /** 左边界 */
  left!: number;
  /** 右边界 */
  right!: number;
  near!: number;
  far!: number;
  width!: number;
  depth!: number;
  mid_x!: number;
  mid_z!: number;
  /** 玩家左边界 */
  player_l!: number;
  /** 玩家右边界 */
  player_r!: number;
  /** 相机左边界 */
  cam_l!: number;
  /** 相机右边界 */
  cam_r!: number;
  /** 敌人左边界 */
  enemy_l!: number;
  /** 敌人右边界 */
  enemy_r!: number;
  /** 饮料左边界 */
  drink_l!: number;
  /** 饮料右边界 */
  drink_r!: number;

  change_bg(data: Readonly<IBgData>): boolean {
    // FIXME: so messed up here...
    const prev_bg = this.world.bg;
    if (prev_bg?.data.id === data.id) return false;
    prev_bg.dispose();

    const world_stage = this.world.stage;
    if (world_stage && this.world.bg.data.id === data.id)
      return false;

    const { bg, terrain } = this.world
    bg.reset(data);
    terrain.reset(data.terrain);
    this.left = this.cam_l = this.player_l = this.enemy_l = bg.left
    this.right = this.cam_r = this.player_r = this.enemy_r = bg.right
    this.near = bg.near;
    this.far = bg.far;
    this.width = bg.width;
    this.depth = bg.depth;
    this.mid_x = bg.mid_x;
    this.mid_z = bg.mid_z;
    this.drink_l = Number.MIN_SAFE_INTEGER;
    this.drink_r = Number.MAX_SAFE_INTEGER;
    return true;
  }

  switch_bg(bg_id: string | undefined): boolean {
    if (!bg_id) return false;
    const data = this.lfw.datas.find_background(bg_id);
    if (!data) {
      Ditto.warn(Stage.TAG + "::switch_bg", `bg not found, id: ${bg_id}`);
      return false;
    }
    return this.change_bg(data);
  }

  refresh_phase_bounds(): void {
    const phase = this.phase;
    if (!phase) return;
    this.player_l = phase.player_l ?? 0;
    this.cam_l = phase.camera_l ?? 0;
    this.enemy_l = phase.enemy_l ?? -1200;
    this.drink_l = phase.drink_l ?? -1200;
    this.player_r = phase.player_r ?? phase.bound ?? this.bg.right;
    this.cam_r = phase.camera_r ?? phase.bound ?? this.bg.right;
    this.enemy_r = phase.enemy_r ?? ((phase.bound ?? this.bg.right) + 1200);
    this.drink_r = phase.drink_r ?? (this.bg.right + 1200);
  }

  restore_phase_objects_before(phase_idx: number): void {
    const phases = this.data.phases ?? [];
    for (let i = 0; i < phase_idx && i < phases.length; i++) {
      const phase = phases[i];
      for (const object of phase.objects ?? []) {
        const probe = new Item(this, phase, object);
        if (probe.is_fighter) continue;
        this.spawn(phase, object, this.ce);
      }
    }
  }

  constructor(world: World, data: Readonly<IStageInfo>) {
    this.world = world;
    this.lfw = world.lfw
    this.reset(data);
  }

  /** 在当前实例上重新加载关卡，保留外部挂在 callbacks 上的监听。 */
  reset(
    data: Readonly<IStageInfo>,
    initial_phase: number = 0,
    bg_data?: Readonly<IBgData>,
  ): this {
    this.clear_runtime();
    this.data = data;
    this.initial_phase = initial_phase;
    this.next_stage = data.next
      ? this.lfw.datas.stages.find(v => v.id === data.next)
      : void 0;
    this.team = this.lfw.new_team;
    this._dialog_nums = new WeakMap();
    this._dialog_list.length = 0;
    for (const phase of data.phases ?? [])
      for (const dialog of phase.dialogs ?? []) this._dialog_ref(dialog);
    this._dialogs = { index: -1, list: [] };
    this._released_items.length = 0;
    this._phase_idx = 0;
    this._phase = void 0;
    this._is_stage_finish = false;
    this._is_chapter_finish = false;
    this._next_stage_waiting = false;
    this._next_stage_timer = 0;
    this._goto_next_x = void 0;
    this.next_stage_delay = Stage.DEFAULT_NEXT_STAGE_DELAY;
    this.phase_time = 0;
    this.dialog_time = 0;
    this.phase_end_tester.reset([]);
    this.dialog_end_tester.reset([]);
    this.fsm.reset(Status.Running);

    const bid = data.bg;
    const bdt = bg_data ?? this.world.lfw.datas.backgrounds.find(v => v.id === bid);
    if (!bdt)
      Ditto.warn(Stage.TAG + "::reset", `bg not found, id: ${bid}`);
    this.change_bg(bdt ?? Defines.VOID_BG);

    const bg = this.world.bg;
    this.left = this.cam_l = this.player_l = this.enemy_l = bg.left
    this.right = this.cam_r = this.player_r = this.enemy_r = bg.right
    this.near = bg.near;
    this.far = bg.far;
    this.width = bg.width;
    this.depth = bg.depth;
    this.mid_x = bg.mid_x;
    this.mid_z = bg.mid_z;
    this.drink_l = -1200;
    this.drink_r = this.bg.width + 1200;
    this.revision++;
    return this;
  }

  readonly fsm = new FSM<Status>().add({
    key: Status.Running,
    update: () => {
      if (this._is_stage_finish) return Status.Completed;
    }
  }, {
    key: Status.Completed,
    enter: () => {
      if (this.world.replaying) return;
      this.callbacks.call('on_stage_finish', this)
      if (this.is_chapter_finish) this.callbacks.call('on_chapter_finish', this)
    },
    update: () => {
      if (this.is_chapter_finish) {
        if (this.data.next) this.begin_next_stage();
        return Status.End;
      }
      if (this.should_goto_next_stage) {
        if (this.data.next) this.begin_next_stage();
        return Status.End;
      }
    }
  }, {
    key: Status.End
  }).use(Status.Running)

  private _stop_bgm?: () => void;

  private play_phase_sounds() {
    if (this.world.replaying) return;
    const { phase } = this
    if (!phase) return;
    const { music, sounds } = phase;
    if (music !== void 0) {
      if (music) {
        this._stop_bgm = this.lfw.sounds.play_bgm(music);
      } else {
        this._stop_bgm = void 0;
        this.lfw.sounds.stop_bgm();
      }
    }
    if (sounds?.length) {
      for (const { path, x, y, z } of sounds) {
        this.lfw.sounds.play(path, x, y, z)
      }
    }
  }

  stop_bgm(): void {
    this._stop_bgm?.();
  }

  private set_phase(phase: IStagePhaseInfo | undefined) {
    if (phase === this.phase) return;
    // Ditto.debug('set_phase', phase)
    this.phase_time = 0;
    this.phase_end_tester.reset(phase?.__end_testers ?? [])

    const prev = this.phase
    if (phase?.bg) this.switch_bg(phase.bg);
    if (!this.world.replaying)
      this.callbacks.call("on_phase_changed", this, this._phase = phase, prev);
    else
      this._phase = phase;
    this.player_l = 0
    this.player_r = this.bg.right
    if (!phase) return;

    const { objects, respawn, respawn_r, health_up, mp_up, respawn_x, dialogs } = phase;
    const hp_recovery = health_up?.[this.world.dataset.difficulty] || 0;
    const hp_recovery_r = health_up?.[this.world.dataset.difficulty] || hp_recovery;
    const hp_respawn = respawn?.[this.world.dataset.difficulty] || 0;
    const hp_respawn_r = respawn_r?.[this.world.dataset.difficulty] || hp_respawn;
    const mp_recovery = mp_up?.[this.world.dataset.difficulty] || 0;

    const _respawn_x = respawn_x?.[this.world.dataset.difficulty];
    const loop_players_fighters = hp_recovery || hp_respawn || mp_recovery
    if (loop_players_fighters) {
      const teams = new Set<number>()
      for (const [, f] of this.world.puppets)
        teams.add(f.team)
      for (const f of this.world.entities) {
        if (!is_fighter(f) || !teams.has(f.team))
          continue;
        if (f.hp <= 0 && hp_respawn) {
          const hp = hp_respawn < 1 ?
            min(f.hp_max * hp_respawn, f.hp_max) :
            min(hp_respawn, f.hp_max)
          f.hp = hp;
          const hp_r = hp_respawn < 1 ?
            min(f.hp_max * hp_respawn_r, f.hp_max) :
            min(hp_respawn_r, f.hp_max)
          f.hp_r = max(hp_r, hp)
          if (typeof _respawn_x === 'number') {
            f.set_position(_respawn_x, null, null);
          }
        } else if (f.hp > 0 && hp_recovery) {
          const hp = hp_recovery < 1 ?
            min(f.hp_r + (f.hp_max - f.hp_r) * hp_recovery, f.hp_max) :
            min(f.hp_r + hp_recovery, f.hp_max)
          f.hp = hp
          const hp_r = hp_recovery_r < 1 ?
            min(f.hp_r + (f.hp_max - f.hp_r) * hp_recovery, f.hp_max) :
            min(f.hp_r + hp_recovery, f.hp_max)
          f.hp_r = max(hp_r, hp)
        }
        if (mp_recovery) f.mp = min(f.mp + mp_recovery, f.mp_max)
      }
    }
    this.play_phase_sounds();
    const { ce } = this;
    if (objects?.length) for (const object of objects) {
      this.spawn(phase, object, ce);
    }
    if (is_num(phase.cam_jump_to_x)) {
      this.world.camera.jump_x(phase.cam_jump_to_x);
    }

    this.refresh_phase_bounds()

    const player_x = is_num(phase.player_jump_to_x) ? phase.player_jump_to_x : void 0;
    const player_z = is_num(phase.player_jump_to_z) ? phase.player_jump_to_z : void 0;
    const player_f = is_num(phase.player_facing) ? phase.player_facing : void 0;

    const teams = new Set<number>();
    for (const [, v] of this.lfw.world.puppets)
      teams.add(v.team);
    for (const entity of this.world.entities) {
      if (!is_fighter(entity) || !teams.has(entity.team)) continue;
      if (player_f === 1 || player_f === -1)
        entity.facing = player_f

      this.lfw.mt.mark = `criminal_respawn`

      let x: number | null = null;
      let z: number | null = null;
      if (typeof player_x === 'number') {
        x = this.lfw.mt.range(
          max(this.player_l, player_x - 50),
          min(this.player_r, player_x + 50)
        )
      }
      if (typeof player_z === 'number') {
        z = this.lfw.mt.range(
          max(this.far, player_z - 50),
          min(this.near, player_z + 50)
        )
      }
      entity.set_position(x, null, z);
    }
    if (dialogs?.length) this.push_dialogs(dialogs)
  }
  push_dialogs(more: IDialogInfo[]) {
    const prev = this._dialogs;
    const list = [...prev.list, ...more]
    let index = prev.index;
    if (index < 0) {
      index = prev.index + 1;
      this.dialog_time = 0;
      this.dialog_end_tester.reset(list[index]?.__end_testers ?? [])
    }
    const curr = this._dialogs = { ...prev, list, index }
    if (!this.world.replaying)
      this.callbacks.call('on_dialogs_changed', curr, prev, this)
  }
  next_dialog() {
    const prev = this._dialogs
    // prev.index == prev.list.length 代表结束，这是允许的。
    if (prev.index >= prev.list.length) return
    const curr = this._dialogs = { ...prev, index: prev.index + 1 }
    this.dialog_end_tester.reset(curr.list[curr.index]?.__end_testers ?? [])
    this.dialog_time = 0;
    if (!this.world.replaying)
      this.callbacks.call('on_dialogs_changed', curr, prev, this)
  }
  clear_dialogs() {
    const prev = this._dialogs
    const curr = this._dialogs = { index: -1, list: [] }
    if (!this.world.replaying)
      this.callbacks.call('on_dialogs_changed', curr, prev, this)
  }

  enter_phase(idx: number) {
    if (this.world.stage !== this) return;
    this.set_phase(this.data.phases?.[this._phase_idx = idx])
    this._is_stage_finish = !!this.data.phases?.length && this._phase_idx >= this.data.phases.length
    this._is_chapter_finish = this._is_stage_finish && this.next_stage?.chapter !== this.data.chapter
    return
  }
  get ce() {
    let count = 0;
    for (const [, c] of this.world.puppets)
      count += c.data.base.ce ?? 1;
    if (!count)
      for (const e of this.world.entities) {
        if (!is_fighter(e) || !e.mounted || e.hp <= 0) continue;
        if (e.team !== Defines.TeamEnum.Team_1) continue;
        count += e.data.base.ce ?? 1;
      }
    if (!count) count = 1;
    switch (this.world.dataset.difficulty) {
      case Difficulty.Crazy:
        count *= 2
        break;
      case Difficulty.Easy:
      case Difficulty.Normal:
      case Difficulty.Difficult:
        break;
    }
    return count;
  }
  spawn(phase: IStagePhaseInfo, obj: IStageObjectInfo, count: number) {
    if (this.world.stage !== this) return;
    const { ratio, times = 1 } = obj;
    let spawn_count = ratio === void 0 ? 1 : floor(round_float(count * ratio, 10));
    if (spawn_count <= 0 || !times) return;

    while (spawn_count > 0) {
      const item = new Item(this, phase, obj);
      item.spawn();
      this.items.add(item);
      --spawn_count;
    }
  }
  kill_all() {
    for (const o of this.items) {
      for (const e of o.objects) {
        if (is_fighter(e) && e.team === this.team) e.hp = 0;
      }
    }
  }
  kill_soldiers() {
    for (const o of this.items) {
      if (!o.info.is_soldier) continue;
      for (const e of o.objects) {
        if (is_fighter(e) && e.team === this.team) e.hp = 0;
      }
    }
  }
  kill_boss() {
    for (const o of this.items) {
      if (!o.info.is_boss) continue;
      for (const e of o.objects) {
        if (is_fighter(e) && e.team === this.team) e.hp = 0;
      }
    }
  }
  kill_others() {
    for (const o of this.items) {
      if (o.info.is_boss || o.info.is_soldier) continue;
      for (const e of o.objects) {
        if (is_fighter(e) && e.team === this.team) e.hp = 0;
      }
    }
  }
  protected clear_runtime(): void {
    for (const f of this._disposers) f();
    this._disposers.length = 0;
    for (const item of this.items) {
      item.detach_entities();
      item.release();
    }
    this.items.clear();
    this._released_items.length = 0;

    const temp: Entity[] = [];
    const player_teams = new Set<number>();
    const { entities, puppets, del_entities } = this.world;
    if (!entities || !del_entities) return;
    for (const [, v] of puppets ?? []) {
      player_teams.add(v.team);
    }
    for (const e of entities) {
      if (is_fighter(e) && player_teams.has(e.team))
        continue;
      else if (is_weapon(e) && e.bearer && player_teams.has(e.bearer.team))
        continue;
      temp.push(e);
    }
    del_entities.call(this.world, temp);
  }
  dispose() {
    this.clear_runtime();
    this.callbacks.clear();
  }

  all_boss_dead(): boolean {
    for (const item of this.items) {
      if (!item.is_fighter) continue;
      if (!item.info.is_boss) continue;
      if (item.objects.size) return false
      if (!item.released) return false
    }
    return true;
  }
  all_fighter_dead(): boolean {
    for (const item of this.items) {
      if (!item.is_fighter) continue;
      if (item.objects.size) return false
      if (!item.released) return false
    }
    return true;
  }
  /** 对话框已完毕 */
  dialog_cleared(): boolean {
    return this._dialogs.list.length <= 0 || this._dialogs.index >= this._dialogs.list.length;
  }
  is_phase_end(): boolean {
    if (this.phase_end_tester.list.length)
      return this.phase_end_tester.flow(this)
    return this.all_fighter_dead() && this.dialog_cleared();
  }

  is_dialog_end(): boolean {
    return this.dialog_end_tester.flow(this)
  }
  check_phase_end(): boolean {
    if (this._is_stage_finish) return false;
    const ret = this.is_phase_end()
    if (!ret) return ret
    this.enter_phase(this.phase_idx + 1);
    return ret
  }
  check_dialog_end(): boolean {
    const ret = this.is_dialog_end()
    if (!ret) return ret
    this.next_dialog();
    return ret
  }
  /** 是否应该进入下一关 */
  get should_goto_next_stage(): boolean {
    if (this.is_chapter_finish || !this.is_stage_finish)
      return false;
    const target_x = this.goto_next_x;
    if (target_x === void 0) return false;

    for (const e of this.world.entities) {
      if (!is_fighter(e)) continue; // 非角色不判断
      if (e.hp <= 0) continue; // 无血，不判断
      if (is_bot_ctrl(e.ctrl)) {
        if (abs(e.x - target_x) > Defines.AI_COME_RANGE_IN_X) return false;
        continue;
      }
      if (!this.lfw.players.has(e.ctrl.player_id)) continue;
      if (e.x < target_x) return false;
    }
    return true;
  }
  get world_pause() {
    return !!this.phase?.world_pause
  }
  get control_disabled() {
    return !!this.phase?.control_disabled
  }
  get weapon_rain_disabled() {
    return !!this.phase?.weapon_rain_disabled
  }
  update() {
    if (this.phase) this.phase_time++
    if (this.dialog) this.dialog_time++
    this.fsm.update(1); if (this.id == Defines.VOID_STAGE.id) return;
    this._released_items.length = 0
    for (const item of this.items) {
      if (item.released)
        this._released_items.push(item)
      else
        item.update()
    }
    this._released_items.forEach(v => this.items.delete(v))
    this.check_phase_end();
    this.check_dialog_end();
    this.update_next_stage();
  }

  protected begin_next_stage(): void {
    if (this._next_stage_waiting) return;
    this._next_stage_waiting = true;
    this._next_stage_timer = 0;
    if (!this.world.replaying)
      this.callbacks.call('on_before_goto_next_stage', this, this.next_stage_delay);
  }

  protected update_next_stage(): void {
    if (!this._next_stage_waiting) return;
    this._next_stage_timer++;
    if (this._next_stage_timer < this.next_stage_delay) return;
    this._next_stage_waiting = false;
    this._next_stage_timer = 0;
    this.lfw.goto_next_stage();
  }

  private _dialog_ref(dialog: IDialogInfo): number {
    let num = this._dialog_nums.get(dialog);
    if (num === undefined) {
      num = this._dialog_list.length;
      this._dialog_nums.set(dialog, num);
      this._dialog_list.push(dialog);
    }
    return num;
  }

  write(w: ByteWriter): void {
    w.str(this.id);
    w.u32(this.items.size);
    for (const item of this.items) {
      w.i32(item.phase_idx);
      w.i32(item.object_idx);
      item.write(w);
    }
    w.bool(this._is_stage_finish);
    w.bool(this._is_chapter_finish);
    w.i32(this._phase_idx);
    w.f64(this.phase_time);
    w.f64(this.dialog_time);
    w.i32(this._dialogs.index);
    w.u32(this._dialogs.list.length);
    for (const dialog of this._dialogs.list) w.u32(this._dialog_ref(dialog));
    this.fsm.write(w);
    w.bool(this._next_stage_waiting);
    w.f64(this._next_stage_timer);
    w.f64(this.next_stage_delay);
    w.bool(this._goto_next_x !== void 0);
    w.f64(this._goto_next_x ?? 0);
    w.f64(this.player_l);
    w.f64(this.player_r);
    w.f64(this.cam_l);
    w.f64(this.cam_r);
    w.f64(this.enemy_l);
    w.f64(this.enemy_r);
    w.f64(this.drink_l);
    w.f64(this.drink_r);
    w.f64(this.team);
    w.i32(this.phase_end_tester.index);
    w.i32(this.dialog_end_tester.index);
  }

  read(r: ByteReader): boolean {
    if (r.str() !== this.id) return false;
    const item_n = r.u32();
    const current = [...this.items];
    const next: Item[] = [];
    for (let i = 0; i < item_n; i++) {
      const phase_idx = r.i32();
      const object_idx = r.i32();
      const phase = this.data.phases?.[phase_idx];
      const info = phase?.objects?.[object_idx];
      if (!phase || !info) return false;
      let item = current[i];
      if (!item || item.phase_idx !== phase_idx || item.object_idx !== object_idx)
        item = new Item(this, phase, info);
      item.read(r);
      next.push(item);
    }
    for (let i = item_n; i < current.length; i++) current[i].detach_entities();
    this.items.clear();
    for (const item of next) this.items.add(item);

    const is_stage_finish = r.bool();
    const is_chapter_finish = r.bool();
    const phase_idx = r.i32();
    const phase_time = r.f64();
    const dialog_time = r.f64();
    const dialog_index = r.i32();
    const dialog_n = r.u32();
    const dialogs: IDialogInfo[] = [];
    for (let i = 0; i < dialog_n; i++) {
      const dialog = this._dialog_list[r.u32()];
      if (dialog) dialogs.push(dialog);
    }
    this.fsm.read(r);
    this._next_stage_waiting = r.bool();
    this._next_stage_timer = r.f64();
    this.next_stage_delay = r.f64();
    this._goto_next_x = r.bool() ? r.f64() : void 0;
    const player_l = r.f64();
    const player_r = r.f64();
    const cam_l = r.f64();
    const cam_r = r.f64();
    const enemy_l = r.f64();
    const enemy_r = r.f64();
    const drink_l = r.f64();
    const drink_r = r.f64();
    const team = r.f64();
    const phase_end_index = r.i32();
    const dialog_end_index = r.i32();

    this._phase_idx = phase_idx;
    this._phase = this.data.phases?.[phase_idx];
    this._is_stage_finish = is_stage_finish;
    this._is_chapter_finish = is_chapter_finish;
    this.phase_time = phase_time;
    this.dialog_time = dialog_time;
    this._dialogs = { index: dialog_index, list: dialogs };
    this.phase_end_tester.reset(this._phase?.__end_testers ?? []);
    this.phase_end_tester.index = phase_end_index;
    this.dialog_end_tester.reset(this._dialogs.list[this._dialogs.index]?.__end_testers ?? []);
    this.dialog_end_tester.index = dialog_end_index;
    this.player_l = player_l;
    this.player_r = player_r;
    this.cam_l = cam_l;
    this.cam_r = cam_r;
    this.enemy_l = enemy_l;
    this.enemy_r = enemy_r;
    this.drink_l = drink_l;
    this.drink_r = drink_r;
    this.team = team;
    return true;
  }
}
