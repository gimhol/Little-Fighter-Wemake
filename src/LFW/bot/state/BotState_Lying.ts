import { AGK, BSE, Defines, GK, StateEnum } from "../../defines";
import type { Entity } from "../../entity";
import { BotState_Base } from "./BotState";

/**
 * 倒地
 *
 * - 简单/普通：什么都不按（倒地时不再输出按键）
 * - 是否翻滚由数据集的 lying_roll_chance 决定（倒地时双击方向键）
 * - 近战角色触发翻滚时一半朝目标、一半远离；远程角色始终远离
 */
export class BotState_Lying extends BotState_Base {
  readonly key = BSE.Lying;
  override enter(): void {
    this.c.keys_up(AGK);
  }
  override update(): BSE | undefined {
    const { c, me } = this;
    if (me.hp <= 0) return BSE.Dead;
    if (me.state === StateEnum.Lying) {
      const chance = c.dataset.lying_roll_chance;
      if (!chance) return;
      const en = c.chasings.get();
      if (!en) return;
      if (c.desire('lying_roll') >= Defines.desire(chance)) return;
      c.dbh(this.roll_key(en));
      return;
    }
    /* 起身了：按最近的目标回到对应状态 */
    const { en, av, pickup } = this;
    const closest = this.closest(en, av, pickup);
    if (av && av === closest) return BSE.Avoiding;
    if (en && en === closest)
      return c.should_space(en) ? BSE.Spacing : BSE.Chasing;
    if (pickup && pickup === closest) return BSE.Picking;
    return BSE.Idle;
  }
  /** 远程角色：bot 数据里走攻盲区 w_atk_m_x > 20（这类会想拉开距离再出手） */
  private get is_ranged(): boolean {
    return (this.c.dataset.w_atk_m_x ?? -1) > 20;
  }
  /**
   * 翻滚方向键（翻滚帧会按 FacingFlag.Ctrl 转向，按键方向就是翻滚方向）
   *
   * 近战角色一半朝目标、一半远离；远程角色始终远离
   */
  private roll_key(en: Entity): GK {
    const en_right = en.x >= this.me.x;
    const toward = !this.is_ranged &&
      this.c.desire('lying_roll_toward') < Defines.desire(0.5);
    if (toward) return en_right ? GK.R : GK.L;
    return en_right ? GK.L : GK.R;
  }
}
