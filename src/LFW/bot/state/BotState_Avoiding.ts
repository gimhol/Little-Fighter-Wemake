
import { AGK } from "../../defines";
import { BSE } from "../../defines/BotStateEnum";
import { BotState_Base } from "./BotState";

export class BotState_Avoiding extends BotState_Base {
  readonly key = BSE.Avoiding;
  override leave(): void {
    this.c.keys_up(AGK);
  }
  override update(): BSE | undefined {
    const next = this.check_alive_state()
      ?? this.check_stage_end_state()
      ?? this.check_attacking_state()
      ?? this.check_drinking_state();
    if (next) return next;
    const { c, me, av } = this;
    if (c.is_leave_goto_range(me))
      return BSE.Following;
    if (this.handle_bot_actions('hba_a')) return;
    if (this.handle_defends('hd_a')) return;
    if (this.handle_block()) return;
    if (!av) return BSE.Idle;

    if (c.is_leave_avoid_zone(av))
      return BSE.Idle;

    this.move_away_from(av);
  }
}
