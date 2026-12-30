
import { AGK, GK, SE, UNSET_NUMBER, WeaponEnum as WT } from "../../defines";
import { BSE } from "../../defines/BotStateEnum";
import { BotState_Base } from "./BotState";

/**
 * 关卡结束
 */
export class BotState_StageEnd extends BotState_Base {
  override key = BSE.StageEnd;
  override enter(): void {
    this.ctrl.keys_up(AGK);
  }
  override leave(): void {
    this.ctrl.keys_up(AGK);
  }
  override update(): BSE | undefined {
    const next = this.check_alive_state();
    if (next) return next;
    const { c, me, stage } = this
    if (this.handle_block()) return;

    /*
    章结束，什么都不用干
    */
    if (stage.is_chapter_finish)
      return;

    const stage_end = stage.is_stage_finish;
    const running = me.state == SE.Running

    const target_x = c.following?.x ?? c.goingto_x;
    const has_target = typeof target_x === 'number' && target_x != UNSET_NUMBER;
    if (stage_end && has_target && !c.is_enter_goto_range(me))
      return BSE.Following;

    if (me.holding?.base_type === WT.Drink && this.can_drink())
      return BSE.Drinking;
    if (!me.holding && this.hp_drink)
      return BSE.Picking;

    if (!stage_end) {
      if (running) c.key_down(me.facing > 0 ? GK.L : GK.R)
      return BSE.Idle;
    }

    if (has_target) {
      if (running) c.key_down(me.facing < 0 ? GK.R : GK.L);
      else c.keys_up(AGK);
      return;
    }

    /*
    目前全都是往右跑进入下一节
    */
    if (!running) {
      c.keys_up(AGK).dbh(GK.R);
    }
  }
}
