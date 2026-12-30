import { AGK } from "../../defines";
import { BSE } from "../../defines/BotStateEnum";
import { BotState_Base } from "./BotState";

export class BotState_Spacing extends BotState_Base {
  readonly key = BSE.Spacing;
  override leave(): void {
    this.c.keys_up(AGK);
  }
  override update(): BSE | undefined {
    const next = this.check_alive_state()
      ?? this.check_stage_end_state()
      ?? this.check_attacking_state()
      ?? this.check_drinking_state();
    if (next) return next;
    const { c, me } = this;
    if (c.is_leave_goto_range(me))
      return BSE.Following;
    if (this.handle_bot_actions('hba_s')) return;
    if (this.handle_defends('hd_s')) return;
    if (this.handle_block()) return;

    const en = c.chasings.get();
    if (!en) return BSE.Idle;
    if (!c.should_space(en, true)) return BSE.Chasing;

    this.move_away_from(en);
  }
}
