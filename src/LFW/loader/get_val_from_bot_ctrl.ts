import type { BotController } from "../bot/BotController";
import { ATTCKING_STATES, BotStateEnum } from "../defines";
import { BotVal } from "../defines/BotVal";
import type { IValGetter, IValGetterGetter } from "../defines/IExpression";
import { abs } from "../utils";
import { get_val_getter_from_entity } from "./get_val_from_entity";
export const bot_val_getters: Record<BotVal, (e: BotController) => any> = {
  [BotVal.Desire]: e => e.desire("bot_val"),
  [BotVal.BotState]: e => e.fsm.state?.key ?? '',
  [BotVal.EnemyY]: e => e.chasings.get()?.y,
  [BotVal.EnemyDiffY]: e => {
    const chasing = e.chasings.get();
    if (!chasing) return NaN;
    return chasing.y - e.entity.y;
  },
  [BotVal.EnemyX]: e => e.chasings.get()?.x,
  [BotVal.EnemyDiffX]: e => {
    const chasing = e.chasings.get();
    if (!chasing) return NaN;
    return e.entity.facing * (chasing.x - e.entity.x);
  },
  [BotVal.EnemyState]: e => e.chasings.get()?.state,
  [BotVal.Safe]: e => {
    if (e.defends.size) return 0;
    const chasing = e.chasings.get();
    const avoiding = e.avoidings.get();
    if (chasing && abs(chasing.x - e.entity.x) < 200 && abs(chasing.z - e.entity.z) < 150) return 0;
    if (chasing && ATTCKING_STATES.some(v => chasing.state === v)) return 0;
    if (avoiding && abs(avoiding.x - e.entity.x) < 200 && abs(avoiding.z - e.entity.z) < 150) return 0;
    if (avoiding && ATTCKING_STATES.some(v => avoiding.state === v)) return 0;
    return 1;
  },
  [BotVal.EnemyOutOfRange]: e => e.en_out_of_range ? 1 : 0,
  [BotVal.TeamHpRecoverable]: e => {
    const r = e.world.team_situations.get(e.entity.team);
    if (!r) return 0;
    return r.hp_r - r.hp;
  },
  [BotVal.Avoiding]: e => e.fsm.state?.key === BotStateEnum.Avoiding ? 1 : 0,
  [BotVal.Spacing]: e => e.fsm.state?.key === BotStateEnum.Spacing ? 1 : 0,
  [BotVal.Advantage]: e => e.advantage,
  [BotVal.Advantage2]: e => e.advantage2,
  [BotVal.Advantage1]: e => e.advantage1,
  [BotVal.AdvantageFront]: e => e.advantage_front,
  [BotVal.F1]: e => e.f1,
  [BotVal.F2]: e => e.f2,
  [BotVal.F3]: e => e.f3,
}
export const bot_entity_val_getters = new Map<string, IValGetter<BotController>>();

export const get_val_from_bot_ctrl: IValGetterGetter<BotController> = (word) => {
  const val_getter = bot_val_getters[word as BotVal]
  if (val_getter) return val_getter;
  let fallback = bot_entity_val_getters.get(word);
  if (!fallback) {
    const val_getter = get_val_getter_from_entity(word);
    fallback = val_getter ? (e, ...arg) => val_getter(e.entity, ...arg) : () => word
    bot_entity_val_getters.set(word, fallback)
  }
  return fallback;
};
