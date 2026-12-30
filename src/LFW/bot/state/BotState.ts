
import type { IState } from "../../base/FSM";
import { Defines, Difficulty, GK, StateEnum, WeaponEnum } from "../../defines";
import type { BotStateEnum } from "../../defines/BotStateEnum";
import { BSE } from "../../defines/BotStateEnum";
import type { Entity } from "../../entity/Entity";
import type { Stage } from "../../stage/Stage";
import { abs, between, clamp, round, round_float } from "../../utils/math";
import type { World } from "../../World";
import type { BotController } from "../BotController";
import { closest } from "./closest";

const Z_KEEP_PAD_NUM = 3;
const Z_KEEP_PAD_DEN = 2;

export abstract class BotState_Base implements IState<BotStateEnum> {
  abstract key: BotStateEnum;
  readonly ctrl: BotController;
  get world(): World { return this.ctrl.world }
  get difficulty(): Difficulty { return this.ctrl.difficulty }
  get stage(): Stage { return this.world.stage }

  get s(): Stage { return this.stage }
  get c(): BotController { return this.ctrl }
  get me(): Entity { return this.ctrl.entity }
  get en(): Entity | undefined { return this.ctrl.chasings.get() }
  get weapon(): Entity | undefined { return this.ctrl.weapons.get() }
  has_front_enemy(drink: Entity): boolean {
    const en = this.en;
    if (!en) return false;
    const me = this.me;
    const drink_dx = drink.x - me.x;
    if (!drink_dx) return false;
    const enemy_dx = en.x - me.x;
    if (enemy_dx * drink_dx <= 0) return false;
    if (abs(enemy_dx) > 300) return false;
    const { w_atk_min_z, w_atk_max_z } = this.c.dataset;
    return between(round(en.z - me.z), w_atk_min_z, w_atk_max_z);
  }
  get hp_drink(): Entity | undefined {
    const list = this.ctrl.hp_drinks;
    const targets = list.targets?.length ? list.targets : [list.get()];
    return targets.find(d => d && !d.bearer && !this.has_front_enemy(d));
  }
  get mp_drink(): Entity | undefined {
    const list = this.ctrl.mp_drinks;
    const targets = list.targets?.length ? list.targets : [list.get()];
    return targets.find(d => d && !d.bearer && !this.has_front_enemy(d));
  }
  get pickup(): Entity | undefined {
    if (this.me.holding) return;
    return this.closest(this.weapon, this.hp_drink, this.mp_drink);
  }
  get av(): Entity | undefined { return this.ctrl.avoidings.get() }
  constructor(ctrl: BotController) {
    this.ctrl = ctrl;
  }
  closest(...list: (Entity | undefined)[]): Entity | undefined {
    return closest(this.me, ...list);
  }
  wanted_jumping(where: string): boolean {
    const c = this.ctrl;
    const desire = c.desire(where)
    const ret = desire < c.dataset.jump_desire * 2
    if (ret)
      c.click(GK.j)
    return ret
  }
  random_jumping(where: string): boolean {
    const c = this.ctrl;
    const { state } = c.entity.frame;
    const desire = c.desire(where)
    switch (state) {
      case StateEnum.Running: {
        const ret = desire < c.dash_desire;
        if (ret) c.click(GK.j)
        return ret;
      }
      case StateEnum.Standing:
      case StateEnum.Walking: {
        const ret = desire < c.dataset.jump_desire;
        if (ret) c.click(GK.j)
        return ret;
      }
    }
    return false;
  }
  update?(dt: number): BotStateEnum | undefined;
  enter?(): void;
  leave?(): void;


  /**
   * 防御
   * 
   * @returns 当防御时返回true，否则返回false 
   */
  handle_defends(mark: string): boolean {
    const { ctrl: c } = this;
    const me = c.entity;
    if (
      me.state !== StateEnum.Standing &&
      me.state !== StateEnum.Walking &&
      me.state !== StateEnum.Running &&
      me.state !== StateEnum.Jump &&
      me.state !== StateEnum.Dash &&
      me.state !== StateEnum.Defend
    ) return false;
    if (!me.frame.bdy?.length) return c._false(mark, 1);
    if (me.invisible) return c._false(mark, 3);
    if (me.invulnerable) return c._false(mark, 4);

    const target = c.defends.get();
    if (!target) return c._false(mark, 5);

    const en_facing = target.facing;
    if (c.desire(mark) < c.defend_desire) {
      if (en_facing < 0 && me.facing < 0)
        c.click(GK.R);
      if (en_facing > 0 && me.facing > 0)
        c.click(GK.L);
      c.click(GK.d);
      return c._true(mark, 8);
    }
    const ret = me.state == StateEnum.Defend
    return ret ? c._true(mark, 9) : c._true(mark, 9);
  }

  handle_block(): boolean {
    const { ctrl: c } = this;
    const { entity: me } = c
    if (me.blockers.size)
      c.key_down(GK.a).key_up(GK.a)
    return !!me.blockers.size
  }

  handle_bot_actions(where: string): boolean {
    return this.ctrl.handle_bot_actions(where);
  }

  protected check_alive_state(): BSE | undefined {
    if (this.me.hp <= 0) return BSE.Dead;
    if (this.me.state === StateEnum.Lying) return BSE.Lying;
  }

  protected check_common_state(check_drink: boolean = true, check_stage_end: boolean = true): BSE | undefined {
    const next = this.check_alive_state();
    if (next) return next;
    if (check_stage_end && this.stage.is_stage_finish) return BSE.StageEnd;
    if (this.me.state === StateEnum.Attacking) return BSE.Attacking;
    if (check_drink && this.me.holding?.base_type === WeaponEnum.Drink && this.can_drink())
      return BSE.Drinking;
  }

  can_drink(): boolean {
    const me = this.me;
    const drink = me.holding?.drink;
    if (!drink) return false;
    return (!drink.hp_h_empty && me.hp < me.hp_max)
      || (!drink.hp_r_empty && me.hp_r < me.hp_max)
      || (!drink.mp_h_empty && me.mp < me.mp_max);
  }

  is_drink_full(): boolean {
    const me = this.me;
    const drink = me.holding?.drink;
    if (!drink) return false;
    const has_hp = !drink.hp_h_empty || (drink.hp_h_value ?? 0) > 0;
    const has_hp_r = !drink.hp_r_empty || (drink.hp_r_value ?? 0) > 0;
    const has_mp = !drink.mp_h_empty || (drink.mp_h_value ?? 0) > 0;
    return (!has_hp || me.hp >= me.hp_max)
      && (!has_hp_r || me.hp_r >= me.hp_max)
      && (!has_mp || me.mp >= me.mp_max);
  }

  should_drop_drink(): boolean {
    const me = this.me;
    const drink = me.holding?.drink;
    if (!drink) return false;
    const has_hp = !drink.hp_h_empty || (drink.hp_h_value ?? 0) > 0;
    if (has_hp && me.hp >= me.hp_max) return true;
    return !this.can_drink() && this.is_drink_full();
  }

  protected move_away_from(av: Entity): void {
    const { c, me, s } = this;
    const av_x = av.x;
    const av_z = av.z;
    const me_x = me.x;
    const me_z = me.z;

    const { player_l, player_r } = s;
    const l = player_l;
    const r = player_r;

    const av_edge_l = l + 80;
    const av_edge_r = r - 80;
    const av_edge_b = c.world.near - 35;
    const av_edge_t = c.world.far + 35;

    const av_danger_l = l + 120;
    const av_danger_r = r - 120;
    const av_danger_b = c.world.near - 60;
    const av_danger_t = c.world.far + 60;

    let z_forwrd_key: GK;
    if (av_z > av_edge_b)
      z_forwrd_key = GK.U
    else if (av_z < av_edge_t)
      z_forwrd_key = GK.D
    else if (av_z === me_z)
      z_forwrd_key = (av_z + av.facing) > me_z ? GK.U : GK.D
    else
      z_forwrd_key = av_z > me_z ? GK.U : GK.D

    let x_forwrd_key: GK;
    if (av_x > av_edge_r)
      x_forwrd_key = GK.L
    else if (av_x < av_edge_l)
      x_forwrd_key = GK.R
    else if (av_x === me_x)
      x_forwrd_key = (av_x + av.facing) > me_x ? GK.L : GK.R;
    else
      x_forwrd_key = av_x > me_x ? GK.L : GK.R;

    const dead_zone_only =
      !av.invulnerable &&
      !(av.state === StateEnum.Lying && av.wakeup_invuln) &&
      me.holding?.base_type !== WeaponEnum.Drink
    const cornered = dead_zone_only && c.cornered(av)
    if (cornered) {
      x_forwrd_key = av_x > me_x ? GK.R : GK.L
    }

    const in_danger_x = (av_x > av_danger_r && me_x > av_edge_r && av_x < me_x) !== (av_x < av_danger_l && me_x < av_edge_l && av_x > me_x)
    const in_danger_z = (av_z > av_danger_b && me_z > av_edge_b && av_z < me_z) !== (av_z < av_danger_t && me_z < av_edge_t && av_z > me_z)
    const me_in_danger = in_danger_x && in_danger_z;
    let is_jumping = me_in_danger ? this.wanted_jumping('wj_a') : this.random_jumping('rj_a')
    let jump_desire = 0;
    if (me.frame.state === StateEnum.Running && in_danger_x && !is_jumping) {
      jump_desire = Defines.MAX_AI_DESIRE
      is_jumping = true
    }
    if (me.frame.state === StateEnum.Jump || is_jumping) {
      if (in_danger_z && me_z > av_edge_b) z_forwrd_key = GK.U;
      if (in_danger_z && me_z < av_edge_t) z_forwrd_key = GK.D;
    }

    const z_backward_key = z_forwrd_key == GK.D ? GK.U : GK.D
    const x_backward_key = x_forwrd_key == GK.L ? GK.R : GK.L
    const x_escape_safe = c.step_safe(x_forwrd_key === GK.L ? -1 : 1, 0);
    const z_escape_safe = c.step_safe(0, z_forwrd_key === GK.D ? 1 : -1);
    const { avoid_out_x } = c.dataset;
    const { difficulty } = this
    const base_desire = 100 * difficulty;
    const ext_desire = 700 * clamp(1 - abs(me_x - av_x) / avoid_out_x, 0, 1);
    const run_desire = round_float(base_desire + ext_desire);

    if (c.desire('jump_avoiding') < jump_desire) {
      c.click(GK.j);
    }
    if (x_escape_safe) {
      if (c.desire('run_avoiding') < run_desire) {
        c.dbl_click(x_forwrd_key)
      } else {
        c.key_down(x_forwrd_key)
      }
      c.key_up(x_backward_key)
    } else {
      c.key_up(GK.L, GK.R)
    }
    const rz = round(av_z - me_z)
    if (dead_zone_only && !cornered) {
      const { w_atk_min_z: z_min, w_atk_max_z: z_max } = c.dataset;
      const z_pad = abs(z_max - z_min);
      const z_keep_pad = round((z_pad * Z_KEEP_PAD_NUM) / Z_KEEP_PAD_DEN);
      const keep_z = this.difficulty >= Difficulty.Difficult;
      if (keep_z && between(rz, z_min, z_max)) {
        c.key_down(z_forwrd_key)
        c.key_up(z_backward_key)
      } else if (keep_z && between(rz, z_min - z_keep_pad, z_max + z_keep_pad)) {
        c.key_up(GK.U, GK.D)
      } else {
        this.hold_UD(rz, z_min, z_max)
      }
    } else if (z_escape_safe) {
      c.key_down(z_forwrd_key)
      c.key_up(z_backward_key)
    } else {
      c.key_up(GK.U, GK.D)
    }
  }

  /**
   * 在距离不足时长按上或下
   * 
   * @param rz 相对z距离 
   * @param min_z 最小z值
   * @param max_z 最大z值
   */
  hold_UD(rz: number, min_z: number, max_z: number): void {
    const { c } = this;
    if (rz < min_z) c.key_down(GK.U).key_up(GK.D)
    else if (rz > max_z) c.key_down(GK.D).key_up(GK.U)
    else c.key_up(GK.D, GK.U)
  }

  /**
   * 在距离不足时长按左或右
   * 
   * @param rx 相对x距离
   * @param min_x 最小x值
   * @param max_x 最大x值
   */
  hold_LR(rx: number, min_x: number, max_x: number): void {
    const { c, me } = this;
    const { facing: me_facing } = me;
    const GK_F = me_facing > 0 ? GK.R : GK.L;
    const GK_B = me_facing > 0 ? GK.L : GK.R;
    if (rx < min_x) c.key_down(GK_B).key_up(GK_F)
    else if (rx > max_x) c.key_down(GK_F).key_up(GK_B)
    else c.key_up(GK_F, GK_B)
  }

}
