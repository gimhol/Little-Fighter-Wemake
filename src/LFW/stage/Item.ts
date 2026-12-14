import { UNSET_NUMBER } from "../defines";
import { Defines, Difficulty, type IEntityData, type IStageObjectInfo, type IStagePhaseInfo } from "../defines";
import { TeamEnum } from "../defines/TeamEnum";
import type { Entity } from "../entity/Entity";
import type { IEntityCallbacks } from "../entity/IEntityCallbacks";
import { is_fighter, is_fighter_data, is_weapon } from "../entity/type_check";
import { Randoming, type IRandomingSnapshot } from "../helper/Randoming";
import type { LFW } from "../LFW";
import type { IItemSnapshot } from "../rollback/IWorldSnapshot";
import { round, Times } from "../utils";
import { is_num, is_str } from "../utils/type_check";
import type { World } from "../World";
import type { ByteWriter } from "../utils/ByteWriter";
import type { ByteReader } from "../utils/ByteReader";
import type { Stage } from "./Stage";

export class Item {
  readonly lfw: LFW;
  readonly world: World;
  times: number | undefined;
  data?: IEntityData | undefined;
  randoming?: Randoming<Randoming<IEntityData>>;
  private _released: boolean = false;
  private _is_fighter: boolean = false;
  readonly phase_idx: number;
  readonly object_idx: number;

  get released() { return this._released }
  get is_fighter() { return this._is_fighter }
  readonly info: Readonly<IStageObjectInfo>;
  readonly objects = new Set<Entity>();
  readonly stage: Stage;
  readonly phase: IStagePhaseInfo;
  readonly end_delay = new Times(0, 120)
  readonly entity_callback: IEntityCallbacks = {
    on_team_changed: (e) => {
      this.objects.delete(e);
      e.callbacks.del(this.entity_callback);
    },
    on_dead: (e) => {
      this.objects.delete(e);
      e.callbacks.del(this.entity_callback);
    }
  };

  constructor(stage: Stage, phase: IStagePhaseInfo, info: IStageObjectInfo) {
    this.stage = stage;
    this.phase = phase;
    this.info = info;
    this.lfw = stage.lfw;
    this.world = stage.world;
    this.phase_idx = stage.data.phases?.indexOf(phase) ?? -1;
    this.object_idx = phase.objects?.indexOf(info) ?? -1;

    this.times = info.times ? round(info.times) : void 0;

    const data_list: IEntityData[] = [];
    const randoming_list: Randoming<IEntityData>[] = [];
    let ids: string[] = []
    const id = this.info.id;
    if (typeof id === 'string') ids = [id];
    else if (Array.isArray(id)) ids = id;


    if (ids.length) {
      for (const oid of ids) {
        const data = this.lfw.datas.find(oid);
        this._is_fighter ||= is_fighter_data(data);
        if (data) data_list.push(data);
        if (data) continue;
        const rd = this.lfw.datas.get_randoming_by_group(oid);
        if (!rd.src.length) continue;
        this._is_fighter ||= rd.src.some(is_fighter_data);
        randoming_list.push(rd);
      }
      if (data_list.length === 1 && !randoming_list.length) {
        this.data = data_list[0];
      } else if (data_list.length) {
        const randoming = new Randoming(`stage_item_oid_randoming`, data_list, this.lfw.mt)
        randoming_list.push(randoming);
      }
    }

    if (randoming_list.length)
      this.randoming = new Randoming(`stage_item_oids_randoming`, randoming_list, this.lfw.mt);




  }
  update() {
    if (this._released) return;

    if (this.objects.size > 0) {
      this.end_delay.reset()
      return;
    }
    if (!this.end_delay.add())
      return;
    const { times = -1 } = this
    if (this.info.is_soldier) {
      if (this.stage.all_boss_dead() || times == 0) {
        this.release();
        return
      }
      this.spawn();
    } else if (times >= 1) {
      this.spawn();
    } else {
      this.release();
    }
  }

  spawn(): boolean {
    const data = this.data || this.randoming?.get().get();
    // eslint-disable-next-line no-debugger
    if (!data) { debugger; return false; }
    const e = this.lfw.factory.create_entity_with_bot('', this.world, data);
    // eslint-disable-next-line no-debugger
    if (!e) { debugger; return false; }
    const { enemy_l = 0, enemy_r = 0 } = this.phase;
    const { difficulty } = this.world.dataset;
    const {
      act, facing,
      x = this.lfw.mt.float() < 0.5 ? enemy_l : enemy_r, y, z, reserve,
      hp_map,
      hp,
      mp_map,
      mp = mp_map?.[difficulty],
      outline_color,
    } = this.info;
    if (this.times) this.times--;
    e.outline_color = outline_color ?? ''
    if (is_fighter(e)) {
      e.outline_color = outline_color ?? '#FF0000'
      e.stat_bar = 0;
      e.wakeup_invuln = 0;
    }
    e.dead_gone = 1;
    e.reserve = reserve ?? 0;
    this.lfw.mt.mark = `stage_item_spawn`

    const { range_x = 200, range_y = 0, range_z = 0 } = this.info;

    const min_x = x
    const max_x = x + range_x
    const min_z = is_num(z) ? z : this.stage.far;
    const max_z = is_num(z) ? z + range_z : this.stage.near;
    const min_y = is_num(y) ? y : is_weapon(e) ? 300 : 0;
    const max_y = is_num(y) ? (y + range_y) : is_weapon(e) ? 300 : 0;
    const px = this.lfw.mt.range(min_x, max_x)
    const py = this.lfw.mt.range(min_y, max_y)
    const pz = this.lfw.mt.range(min_z, max_z)
    const sx = this.world.terrain.standable_x(px, pz, this.stage.left, this.stage.right)
    const sy = is_num(y) || is_weapon(e)
      ? py
      : this.world.terrain.y(this.world.terrain.segment(sx, pz), sx, pz)

    e.set_position(sx, sy, pz)
    if (this.info.join)
      e.dead_join = 1;
      e.dead_join_hp = this.info.join ?? UNSET_NUMBER;
      e.dead_join_team = this.info.join_team ?? TeamEnum.Team_1;
      e.dead_join_reserve = this.info.join_reserve ?? UNSET_NUMBER;

    let _hp = hp_map?.[this.world.dataset.difficulty];

    if (!is_num(_hp) && is_num(hp)) {
      switch (difficulty) {
        case Difficulty.Easy: _hp = round(hp * 3 / 4); break;
        case Difficulty.Crazy: _hp = round(hp * 3 / 2); break;
        default: _hp = hp;
      }
    }
    if (is_num(_hp)) e.reset_hp(_hp)
    if (is_num(mp)) e.reset_mp(mp)

    if (is_fighter(e))
      e.name = e.data.base.name;

    e.team = this.stage.team;
    e.attach();

    if (facing == 1 || facing == -1) e.facing = facing;
    if (is_str(act)) e.enter_frame_by_id(act);
    else if (is_fighter(e)) e.enter_frame_by_id("running_0")
    else e.enter_frame(Defines.NEXT_FRAME_AUTO);

    e.callbacks.add(this.entity_callback);
    this.objects.add(e);
    return true;
  }

  release(): void {
    this._released = true;
  }

  detach_entities(): void {
    for (const e of this.objects) e.callbacks.del(this.entity_callback);
    this.objects.clear();
  }

  write(w: ByteWriter): void {
    if (this.times === undefined) w.u8(0);
    else {
      w.u8(1);
      w.f64(this.times);
    }
    w.f64(this.data ? this.lfw.datas.data_num(this.data) : -1);
    w.bool(this._released);
    this.end_delay.write(w);
    const ids: number[] = [];
    for (const e of this.objects) ids.push(e.id);
    w.u32_arr(ids);
    const rngs: Randoming<any>[] = [];
    this._walk_randomings((r) => rngs.push(r));
    w.u32(rngs.length);
    for (const rng of rngs) rng.write(w);
  }

  read(r: ByteReader): void {
    this.detach_entities();
    this.times = r.u8() ? r.f64() : undefined;
    const data_num = r.f64();
    this.data = data_num < 0 ? undefined : this.lfw.datas.data_at(data_num);
    this._released = r.bool();
    this.end_delay.read(r);
    const ids: number[] = [];
    r.u32_arr(ids);
    const rngs: Randoming<any>[] = [];
    this._walk_randomings((rng) => rngs.push(rng));
    const rng_n = r.u32();
    if (rng_n !== rngs.length) throw new Error("[Item] randoming count mismatch");
    for (const rng of rngs) rng.read(r);
    for (const id of ids) {
      const e = this.world.find_entity(id);
      if (!e) continue;
      this.objects.add(e);
      e.callbacks.add(this.entity_callback);
    }
  }
  to_snapshot(): IItemSnapshot {
    const randomings: IRandomingSnapshot[] = [];
    this._walk_randomings((r) => randomings.push(r.to_snapshot()));
    return {
      phase_idx: this.phase_idx,
      object_idx: this.object_idx,
      times: this.times ?? null,
      data_id: this.data?.id ?? null,
      released: this._released,
      end_delay: this.end_delay.to_snapshot(),
      objects: [...this.objects].map(e => e.id),
      randomings,
    };
  }

  read_snapshot(s: IItemSnapshot): void {
    this.detach_entities();
    this.times = s.times ?? void 0;
    this.data = s.data_id ? this.lfw.datas.find(s.data_id) : void 0;
    this._released = s.released;
    this.end_delay.read_snapshot(s.end_delay);
    let idx = 0;
    this._walk_randomings((r) => {
      const rs = s.randomings[idx++];
      if (rs) r.read_snapshot(rs);
    });
    for (const id of s.objects) {
      const e = this.world.find_entity(id);
      if (!e) continue;
      this.objects.add(e);
      e.callbacks.add(this.entity_callback);
    }
  }

  private _walk_randomings(visit: (r: Randoming<any>) => void): void {
    const seen = new Set<Randoming<any>>();
    const walk = (r: Randoming<any> | undefined): void => {
      if (!r || seen.has(r)) return;
      seen.add(r);
      visit(r);
      for (const v of r.src) if (v instanceof Randoming) walk(v);
    };
    walk(this.randoming);
  }
}
