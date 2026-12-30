import { AGK, GK, StateEnum } from "../../defines";
import { BSE } from "../../defines/BotStateEnum";
import { round } from "../../utils/math/base";
import { BotState_Base } from "./BotState";

const ATTACK_Z_THRESHOLD = 50;

export class BotState_Attacking extends BotState_Base {
  readonly key = BSE.Attacking;

  override enter(): void {
    this.c.key_up(GK.d, GK.L, GK.R, GK.j, GK.a);
  }

  override update(): BSE | undefined {
    const { c, me } = this;
    const next = this.check_alive_state();
    if (next) return next;
    if (this.stage.is_stage_finish) return BSE.StageEnd;

    if (me.state !== StateEnum.Attacking) {
      c.keys_up(AGK);
      const prev = c.fsm.prev_state?.key;
      if (prev && prev !== BSE.Attacking) return prev;
      return BSE.Idle;
    }

    if (this.handle_bot_actions('hba_atk')) return;

    c.key_up(GK.d, GK.L, GK.R, GK.j, GK.a);

    const en = this.en;
    if (!en) {
      c.key_up(GK.U, GK.D);
      return;
    }

    const rz = round(en.z - me.z);
    if (rz <= -ATTACK_Z_THRESHOLD) c.key_down(GK.U).key_up(GK.D);
    else if (rz >= ATTACK_Z_THRESHOLD) c.key_down(GK.D).key_up(GK.U);
    else c.key_up(GK.U, GK.D);
  }
}
