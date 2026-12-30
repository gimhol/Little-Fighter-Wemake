import { AGK, GK, StateEnum as SE, WeaponEnum as WT } from "../../defines";
import { BSE } from "../../defines/BotStateEnum";
import { BotState_Base } from "./BotState";

export class BotState_Drinking extends BotState_Base {
  readonly key = BSE.Drinking;

  override enter(): void {
    this.c.keys_up(AGK);
  }

  override leave(): void {
    const { c, me } = this;
    c.keys_up(AGK);
    if (me.state === SE.Drink) c.click(GK.d);
  }

  override update(): BSE | undefined {
    const next = this.check_common_state(false);
    if (next) return next;

    const { c, me, av } = this;
    if (me.holding?.base_type !== WT.Drink) {
      c.keys_up(AGK);
      return BSE.Idle;
    }
    if (!this.can_drink() && this.is_drink_full()) {
      c.keys_up(AGK);
      if (this.can_drop_key()) {
        c.click(GK.s);
        return BSE.Idle;
      }
      if (me.state === SE.Drink) c.click(GK.d);
      return;
    }
    if (c.is_leave_goto_range(me))
      return BSE.Following;
    if (this.handle_bot_actions('hba_dr')) return;
    if (this.handle_defends('hd_dr')) return;
    if (this.handle_block()) return;
    if (av) {
      if (me.state === SE.Drink) c.click(GK.d);
      this.move_away_from(av);
      return;
    }

    c.keys_up(AGK);
    if (
      me.state === SE.Running ||
      me.state === SE.Standing ||
      me.state === SE.Walking
    ) {
      c.click(GK.a);
    } else if (
      me.frame.hit?.d &&
      me.state !== SE.Drink &&
      me.state !== SE.Defend &&
      me.state !== SE.Rowing
    ) {
      c.click(GK.d);
    }
  }

  private can_drop_key(): boolean {
    switch (this.me.state) {
      case SE.Standing:
      case SE.Walking:
      case SE.Running:
      case SE.Jump:
      case SE.Dash:
      case SE.Rowing:
        return true;
      default:
        return false;
    }
  }
}
