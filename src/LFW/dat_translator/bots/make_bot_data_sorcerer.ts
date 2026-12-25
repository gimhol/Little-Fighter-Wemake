import { BotStateEnum, BotVal, EntityVal as E_Val, GK, OID } from "../../defines";
import { bot_ball_dba } from "./bot_ball_dba";
import { bot_ball_dbj } from "./bot_ball_dbj";
import { bot_ball_dfa } from "./bot_ball_dfa";
import { bot_ball_dfj } from "./bot_ball_dfj";
import { add_crazy_eray } from "./bot_crazy_eray";
import { bot_idle_action } from "./bot_idle_action";
import { BotMaker } from "./BotMaker";
import { frames } from "./frames";


export function make_bot_data_sorcerer(): BotMaker {
  return new BotMaker(OID.Sorcerer)
    .set_dataset({
      pick_weapon_f_x: 33,
      w_atk_x: 70,
      r_atk_x: 115,
      d_atk_min_x: 60,
      d_atk_max_x: 157,
    })
    .set_actions(
      // d>a
      bot_ball_dfa(75, void 0, 100, 10000)((a) => {
        if (a.eray) add_crazy_eray(a.eray, 23);
        return a;
      }),
      bot_ball_dba(75, void 0, 100, 10000)((a) => {
        if (a.eray) add_crazy_eray(a.eray, 23);
        return a;
      }),
      // d>j
      bot_ball_dfj(125, void 0, 100, 10000)((a) => {
        if (a.eray) add_crazy_eray(a.eray, 9);
        return a;
      }),
      bot_ball_dbj(125, void 0, 100, 10000)((a) => {
        if (a.eray) add_crazy_eray(a.eray, 9);
        return a;
      }),
      // dvj
      bot_idle_action('dvj', [GK.Defend, GK.Down, GK.Jump], 350)((a, c) => {
        a.status = [BotStateEnum.Idle, BotStateEnum.Chasing, BotStateEnum.Avoiding, BotStateEnum.Spacing]
        a.expression = c.and(E_Val.HpRecoverable, '>=', 50).and(BotVal.Safe, '==', 1).done()
        return a;
      }),
      // d^j
      bot_idle_action('d^j', [GK.Defend, GK.Up, GK.Jump], 350)((a, c) => {
        // todo, need ally test
        a.status = [BotStateEnum.Idle, BotStateEnum.Chasing, BotStateEnum.Avoiding, BotStateEnum.Spacing]
        a.expression = c.and(E_Val.HpRecoverable, '>=', 50).and(BotVal.Safe, '==', 1).done()
        return a;
      }),
    ).set_frames(
      [
        ...frames.standings,
        ...frames.walkings
      ],
      ['d>a', 'd>j', 'd^j', 'dvj', 'd>a_back', 'd>j_back']
    );
}

BotMaker.register(OID.Sorcerer, make_bot_data_sorcerer)
