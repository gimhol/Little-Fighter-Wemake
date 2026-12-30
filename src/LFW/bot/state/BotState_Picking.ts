import { AGK, GK, StateEnum } from "../../defines";
import { BSE } from "../../defines/BotStateEnum";
import { abs, between, round } from "../../utils/math/base";
import { BotState_Base } from "./BotState";

const RUN_RANGE = 200;

/**
 * 捡地上的武器
 */
export class BotState_Picking extends BotState_Base {
  readonly key = BSE.Picking;

  override enter(): void {
    this.c.keys_up(AGK);
  }

  override update(): BSE | undefined {
    const { c, me } = this;
    const next = this.check_alive_state()
      ?? this.check_attacking_state()
      ?? this.check_drinking_state();
    if (next) return next;
    // 关卡结束时饮料可能就在集结/停留点附近，先捡完再回目标点
    if (!this.stage.is_stage_finish && c.is_leave_goto_range(me))
      return BSE.Following;

    const hp_drink = this.hp_drink;
    const target = hp_drink ?? this.pickup;
    if (this.stage.is_stage_finish && !hp_drink) return BSE.StageEnd;
    if (!target) return BSE.Idle;
    if (me.holding || target.bearer) return BSE.Idle;

    if (target !== hp_drink) {
      const enemy = c.chasings.get();
      const closest = this.closest(enemy, target);
      if (closest && closest === enemy)
        return this.c.should_space(enemy) ? BSE.Spacing : BSE.Chasing;
    }

    if (this.handle_bot_actions('hba_p')) return;
    if (this.handle_defends('hd_p')) return;
    if (this.handle_block()) return;

    const { x: mx, z: mz } = me;
    const { x: tx, z: tz } = target;
    const rx = round(me.facing * (tx - mx));
    const rz = round(tz - mz);
    const dir: -1 | 1 = tx >= mx ? 1 : -1;
    const far = abs(rx) > RUN_RANGE;

    switch (me.state) {
      case StateEnum.Running: {
        /* 跑不动了(比如前面有东西挡着) */
        const stuck = abs(me.x - me.prev_x) < 1;
        /* 跑反了、够近了、前面是墙/悬崖、跑不动：刹车，剩下的交给走的逻辑 */
        if (rx <= 0 || !far || stuck || !c.step_safe(dir, 0) || c.danger_ahead(dir, 0)) {
          c.keys_up(AGK).click(me.facing > 0 ? GK.L : GK.R);
          return;
        }
        /* 还远：继续跑，同时对齐Z */
        c.key_up(GK.L, GK.R);
        this.hold_UD(rz, c.dataset.w_atk_min_z, c.dataset.w_atk_max_z);
        return;
      }
      case StateEnum.Standing:
      case StateEnum.Walking:
        break;
      default:
        /* 跳/冲刺/出招/捡东西的动作：别打断，等它做完 */
        c.keys_up(AGK);
        return;
    }

    /* 还远：按欲望值决定要不要跑过去 */
    if (far) {
      const run_desire = c.should_run('sr_p', target.x);
      if (run_desire > 0) {
        c.dbh(GK.R).end(GK.R).key_up(GK.L);
        return;
      }
      if (run_desire < 0) {
        c.dbh(GK.L).end(GK.L).key_up(GK.R);
        return;
      }
    }

    const { pick_weapon_b_x: b_x, pick_weapon_f_x: f_x, pick_weapon_z: z } = c.dataset;

    /* 已经在拾取范围内：站定按A */
    if (
      between(rx, b_x, f_x) &&
      between(rz, -z, z)
    ) {
      c.keys_up(AGK).click(GK.a);
      return;
    }

    /* 只走不跑 */
    c.walk_toward(tx, tz);
  }
}
