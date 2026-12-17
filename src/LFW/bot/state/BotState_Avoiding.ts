
import { AGK, StateEnum } from "../../defines";
import { BSE } from "../../defines/BotStateEnum";
import { BotState_Base } from "./BotState";

export class BotState_Avoiding extends BotState_Base {
  readonly key = BSE.Avoiding;
  override leave(): void {
    this.c.keys_up(AGK);
  }
  override update(): BSE | undefined {
    if (this.me.hp <= 0) return BSE.Dead;
    if (this.me.state === StateEnum.Lying) return BSE.Lying;
    const { s } = this;
    if (s.is_chapter_finish)
      return BSE.Idle;
    if (s.is_stage_finish)
      return BSE.StageEnd;
    const { c, me } = this;
    if (c.is_leave_goto_range(me))
      return BSE.Following;
    const { av } = this
    if (this.handle_bot_actions('hba_a')) return;
    if (this.handle_defends('hd_a')) return;
    if (this.handle_block()) return;
    if (!av) return BSE.Idle;

    if (c.is_leave_avoid_zone(av))
      return BSE.Idle;

    this.move_away_from(av);
  }
}
