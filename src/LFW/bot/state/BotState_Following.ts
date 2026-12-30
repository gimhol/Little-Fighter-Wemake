import { AGK, BSE, GK, StateEnum, UNSET_NUMBER, WeaponEnum as WT } from "../../defines";
import { BotState_Base } from "./BotState";


export class BotState_Following extends BotState_Base {
  readonly key = BSE.Following;
  override enter(): void {
    this.ctrl.keys_up(AGK);
  }
  override update() {
    const next = this.check_alive_state()
      ?? this.check_attacking_state();
    if (next) return next;
    if (this.handle_defends('hd_f')) return;
    if (this.handle_block()) return;
    this.random_jumping('rj_f');

    const { ctrl: c } = this;
    const me = c.entity;

    const en_x = c.following?.x ?? c.goingto_x;
    const en_z = c.following?.z ?? c.goingto_z;
    if (en_x == UNSET_NUMBER || en_z == UNSET_NUMBER)
      return this.stage.is_stage_finish ? BSE.StageEnd : BSE.Idle;
    const should_run = me.frame.state == StateEnum.Walking && this.ctrl.should_run('sr_f', en_x)
    if (should_run) c.dbh(should_run > 0 ? GK.R : GK.L)
    else c.walk_toward(en_x, en_z, 10);

    if (!this.ctrl.is_enter_goto_range(me)) return;

    if (me.state == StateEnum.Running) { // 别跑了
      this.ctrl.key_down(me.facing < 0 ? GK.R : GK.L)
    }
    // TODO: 是不是该想个办法让持续位移招式（dennis d>j）停下来？
    if (me.holding?.base_type === WT.Drink && this.can_drink())
      return BSE.Drinking;
    return this.stage.is_stage_finish ? BSE.StageEnd : BSE.Idle;
  }
}
