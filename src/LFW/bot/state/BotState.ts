
import type { IState } from "../../base/FSM";
import { GK, StateEnum, type LGK } from "../../defines";
import type { BotStateEnum } from "../../defines/BotStateEnum";
import type { Difficulty } from "../../defines/Difficulty";
import type { Entity } from "../../entity/Entity";
import type { Stage } from "../../stage/Stage";
import type { World } from "../../World";
import type { BotController } from "../BotController";
import { closest } from "./closest";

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
  get pickup(): Entity | undefined { return this.ctrl.pickups.get() }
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
        const ret = desire < c.dataset.dash_desire;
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
    const { ctrl: c } = this;
    const me = c.entity;
    const { bot } = me.data.base

    if (!bot) return false;
    const results: (LGK[] | string)[] = []
    let action_ids = bot.frames?.[me.frame.id]
    if (action_ids) for (const aid of action_ids) {
      const action = bot.actions[aid];
      const result = this.ctrl.handle_action(where + '1', action)
      if (result) results.push(result)
    }

    action_ids = bot.states?.[me.state]
    if (action_ids) for (const aid of action_ids) {
      const action = bot.actions[aid];
      const result = this.ctrl.handle_action(where + '2', action)
      if (result) results.push(result)
    }

    if (!results.length) return false

    me.lfw.mt.mark = where
    const result = me.lfw.mt.pick(results)
    if (!result) return false;

    if (Array.isArray(result)) {
      /*
        动作键是"按一下"：重复写的键(如 Davis 的 ["F","F"])是在明确要双击(起跑)，
        直接走 db_hit；其它键单击。Bot 的单击不会跨帧累计成双击，见 BotController.update。
      */
      const single: LGK[] = [];
      const dbl: LGK[] = [];
      const seen = new Set<LGK>();
      for (const k of result) {
        if (seen.has(k)) dbl.push(k);
        else { seen.add(k); single.push(k); }
      }
      this.ctrl.key_up(...result);
      if (dbl.length) this.ctrl.db_hit(...dbl).end(...dbl);
      if (single.length) this.ctrl.start(...single).end(...single);
      me.lfw.mt.case('keys', result.join())
    } else {
      this.ctrl.bot_frame = result
      me.lfw.mt.case('frame', result)
    }
    return true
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

