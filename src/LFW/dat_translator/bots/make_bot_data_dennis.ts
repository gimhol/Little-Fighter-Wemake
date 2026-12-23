import { BotVal, E_Val, GK, OID, SE } from "../../defines";
import { range } from "../../utils";
import { CondMaker } from "../CondMaker";
import { BotMaker } from "./BotMaker";
import { DESIRE_D_2, DESIRE_D_4, DESIRE_D_7, DESIRE_X_1, DESIRE_X_2, DESIRE_X_4, DESIRE_X_5, DESIRE_X_12 } from "./constants";
import { frames } from "./frames";

const mp_ge_40 = new CondMaker<BotVal | E_Val>()
  .add(E_Val.MP, '>=', 40)
  .done();
const mp_ge_75 = new CondMaker<BotVal | E_Val>()
  .add(E_Val.MP, '>=', 75)
  .done();
const mp_ge_75_and_enemy_not_oor = new CondMaker<BotVal | E_Val>()
  .add(E_Val.MP, '>=', 75)
  .and(BotVal.EnemyOutOfRange, '!=', 1)
  .done();
const mp_ge_100 = new CondMaker<BotVal | E_Val>()
  .add(E_Val.MP, '>=', 100)
  .done();
const enemy_diff_x_lt_neg_100 = new CondMaker<BotVal | E_Val>()
  .or(BotVal.EnemyDiffX, '<', -100)
  .done();


export function make_bot_data_dennis(): BotMaker {
  return new BotMaker(OID.Dennis)
    .set_dataset({
      pick_weapon_f_x: 26,
      w_atk_x: 66,
      r_atk_x: 92,
      d_atk_min_x: 45,
      d_atk_max_x: 125,
    })
    .set_erays({
      ball_far: [{ x: 1, z: 0, min_x: 240 }],
      ball_far_back: [{ x: 1, z: 0, min_x: -10000, max_x: -240 }],
      ball_near: [{ x: 1, z: 0, min_x: 50 }],
      ball_near_back: [{ x: 1, z: 0, min_x: -10000, max_x: -50 }],
    })
    .set_actions(
      // d>a：远距离(x >= 240)，按够连几发分档
      {
        action_id: 'd>a_far_low',
        desire: DESIRE_X_1,
        eray_id: 'ball_far',
        expression: 'mp>=40&&mp<80',
        keys: [GK.d, 'F', GK.a],
      },
      {
        action_id: 'd>a_far_mid',
        desire: DESIRE_X_2,
        eray_id: 'ball_far',
        expression: 'mp>=80&&mp<150',
        keys: [GK.d, 'F', GK.a],
      },
      {
        action_id: 'd>a_far_high',
        desire: DESIRE_X_4,
        eray_id: 'ball_far',
        expression: 'mp>=150',
        keys: [GK.d, 'F', GK.a],
      },
      {
        action_id: 'd>a_far_back_low',
        desire: DESIRE_X_1,
        eray_id: 'ball_far_back',
        expression: 'mp>=40&&mp<80',
        keys: [GK.d, 'B', GK.a],
      },
      {
        action_id: 'd>a_far_back_mid',
        desire: DESIRE_X_2,
        eray_id: 'ball_far_back',
        expression: 'mp>=80&&mp<150',
        keys: [GK.d, 'B', GK.a],
      },
      {
        action_id: 'd>a_far_back_high',
        desire: DESIRE_X_4,
        eray_id: 'ball_far_back',
        expression: 'mp>=150',
        keys: [GK.d, 'B', GK.a],
      },

      // d>a：其他距离(x >= 50)，按够连几发分档
      {
        action_id: 'd>a_near_low',
        desire: DESIRE_D_7,
        eray_id: 'ball_near',
        expression: 'mp>=40&&mp<80',
        keys: [GK.d, 'F', GK.a],
      },
      {
        action_id: 'd>a_near_mid',
        desire: DESIRE_D_4,
        eray_id: 'ball_near',
        expression: 'mp>=80&&mp<150',
        keys: [GK.d, 'F', GK.a],
      },
      {
        action_id: 'd>a_near_high',
        desire: DESIRE_D_2,
        eray_id: 'ball_near',
        expression: 'mp>=150',
        keys: [GK.d, 'F', GK.a],
      },
      {
        action_id: 'd>a_near_back_low',
        desire: DESIRE_D_7,
        eray_id: 'ball_near_back',
        expression: 'mp>=40&&mp<80',
        keys: [GK.d, 'B', GK.a],
      },
      {
        action_id: 'd>a_near_back_mid',
        desire: DESIRE_D_4,
        eray_id: 'ball_near_back',
        expression: 'mp>=80&&mp<150',
        keys: [GK.d, 'B', GK.a],
      },
      {
        action_id: 'd>a_near_back_high',
        desire: DESIRE_D_2,
        eray_id: 'ball_near_back',
        expression: 'mp>=150',
        keys: [GK.d, 'B', GK.a],
      },

      // d>a+a
      {
        action_id: 'd>a+a',
        desire: DESIRE_X_12,
        eray: [{ x: 1, z: 0 }],
        expression: mp_ge_40,
        keys: [GK.Attack],
      },

      // dva
      {
        action_id: 'dva',
        desire: DESIRE_X_5,
        gain: -20,
        span: 1,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 120, max_d: 900 }],
        expression: mp_ge_75,
        keys: [GK.d, GK.D, GK.a],
      },

      // d>j（中距离高概率：150 <= x <= 240）
      {
        action_id: 'd>j',
        desire: DESIRE_X_2,
        eray: [
          { x: 1, z: 0, min_x: 150, max_x: 240 },
          { x: 1, z: 0.3, min_x: 150, max_x: 240 },
          { x: 1, z: -0.3, min_x: 150, max_x: 240 },
        ],
        expression: mp_ge_75_and_enemy_not_oor,
        keys: [GK.d, 'F', GK.j],
      },
      {
        action_id: 'd>j_back',
        desire: DESIRE_X_2,
        eray: [
          { x: 1, z: 0, min_x: -240, max_x: -150 },
          { x: 1, z: 0.3, min_x: -240, max_x: -150 },
          { x: 1, z: -0.3, min_x: -240, max_x: -150 },
        ],
        expression: mp_ge_75_and_enemy_not_oor,
        keys: [GK.d, 'B', GK.j],
      },
      // d>j（其他距离低概率：50 <= x <= 300）
      {
        action_id: 'd>j_low',
        desire: DESIRE_D_4,
        eray: [
          { x: 1, z: 0, min_x: 50, max_x: 300 },
          { x: 1, z: 0.3, min_x: 50, max_x: 300 },
          { x: 1, z: -0.3, min_x: 50, max_x: 300 },
        ],
        expression: mp_ge_75_and_enemy_not_oor,
        keys: [GK.d, 'F', GK.j],
      },
      {
        action_id: 'd>j_low_back',
        desire: DESIRE_D_4,
        eray: [
          { x: 1, z: 0, min_x: -300, max_x: -50 },
          { x: 1, z: 0.3, min_x: -300, max_x: -50 },
          { x: 1, z: -0.3, min_x: -300, max_x: -50 },
        ],
        expression: mp_ge_75_and_enemy_not_oor,
        keys: [GK.d, 'B', GK.j],
      },

      // run_atk+dva
      {
        action_id: 'run_atk+dva',
        desire: DESIRE_D_2,
        gain: -20,
        span: 1,
        eray: [{ x: 1, z: 0, min_x: -10, max_x: 120, max_d: 900 }],
        expression: mp_ge_75,
        keys: [GK.d, GK.D, GK.a],
      },
      // cancel_d>j
      {
        action_id: 'cancel_d>j',
        desire: DESIRE_X_2,
        eray: [
          { x: 1, z: 0, min_x: 0, max_x: 1000, reverse: true },
          { x: 1, z: 0.2, min_x: 0, max_x: 1000, reverse: true },
          { x: 1, z: -0.2, min_x: 0, max_x: 1000, reverse: true },
        ],
        expression: enemy_diff_x_lt_neg_100,
        keys: [GK.Jump],
      },

      // d^a
      {
        action_id: 'd^a',
        desire: DESIRE_D_4,
        eray: [{ x: 1, z: 0, min_x: 120, max_x: 2000, max_d: 1000000 }],
        expression: mp_ge_100,
        keys: [GK.d, GK.U, GK.a],
      },

      // catching_d>j
      {
        action_id: 'catching_d>j',
        desire: DESIRE_X_1,
        expression: mp_ge_75,
        keys: [GK.d, 'F', GK.j],
      },

      // catching_dva
      {
        action_id: 'catching_dva',
        desire: DESIRE_X_1,
        gain: -20,
        span: 1,
        expression: mp_ge_75,
        keys: [GK.d, GK.D, GK.a],
      },

    ).set_states(
      [SE.Catching],
      ['catching_d>j', 'catching_dva', 'd^a']
    ).set_frames(
      [
        ...frames.standings,
        ...frames.walkings
      ],
      [
        'd>a_far_low', 'd>a_far_mid', 'd>a_far_high',
        'd>a_far_back_low', 'd>a_far_back_mid', 'd>a_far_back_high',
        'd>a_near_low', 'd>a_near_mid', 'd>a_near_high',
        'd>a_near_back_low', 'd>a_near_back_mid', 'd>a_near_back_high',
        'd>j', 'd>j_low',
        'd^a', 'dva',
        'd>j_back', 'd>j_low_back'
      ]
    ).set_frames(
      [...frames.punchs],
      ['dva', 'd>j', 'd>j_low', 'd>j_back', 'd>j_low_back']
    ).set_frames(
      [88, 89],
      ['run_atk+dva']
    ).set_frames(
      range(235, 262),
      ["d>a+a"]
    ).set_frames(
      range(280, 290),
      ["cancel_d>j"]
    );
}

BotMaker.register(OID.Dennis, make_bot_data_dennis)
