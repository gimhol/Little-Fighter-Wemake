import { AGK, BSE, GK, StateEnum, UNSET_NUMBER } from "../../defines";
import { BotState_Base } from "./BotState";


export class BotState_Following extends BotState_Base {
  readonly key = BSE.Following;
  override enter(): void {
    this.ctrl.keys_up(AGK);
  }
  override update() {
    if (this.me.hp <= 0) return BSE.Dead;
    if (this.me.state === StateEnum.Lying) return BSE.Lying;
    const { s } = this;
    if (s.is_chapter_finish)
      return BSE.Idle;
    if (s.is_stage_finish)
      return BSE.StageEnd;
    if (this.handle_defends('hd_f')) return;
    if (this.handle_block()) return;
    this.random_jumping('rj_f');

    const { ctrl: c } = this;
    const me = c.entity;

    const en_x = c.following?.x ?? c.goingto_x;
    const en_z = c.following?.z ?? c.goingto_z;
    if (en_x == UNSET_NUMBER || en_z == UNSET_NUMBER)
      return BSE.Idle;
    const should_run = me.frame.state == StateEnum.Walking && this.ctrl.should_run('sr_f', en_x)
    if (should_run) c.dbh(should_run > 0 ? GK.R : GK.L)
    else c.walk_toward(en_x, en_z, 10);

    if (!this.ctrl.is_enter_goto_range(me)) return;

    if (me.state == StateEnum.Running) { // 别跑了
      this.ctrl.key_down(me.facing < 0 ? GK.R : GK.L)
    }
    // TODO: 是不是该想个办法让持续位移招式（dennis d>j）停下来？
    return BSE.Idle;
  }
}
