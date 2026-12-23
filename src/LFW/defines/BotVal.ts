
export enum BotVal {
  Desire = 'desire',
  BotState = 'bot_status',
  /** 当前追击敌人的高度 */
  EnemyY = "enemy_y",
  /** 当前追击敌人的相对高度 */
  EnemyDiffY = "enemy_diff_y",
  EnemyX = "enemy_x",
  EnemyDiffX = "enemy_diff_x",
  EnemyState = "enemy_state",
  /** 是否处于比较安全的位置 */
  Safe = "safe",
  EnemyOutOfRange = "en_oor",
  /** 队伍可回血总量 */
  TeamHpRecoverable = "team_hp_recoverable",
  Avoiding = "avoiding",
  Spacing = "spacing",
  /** 当前区段的队伍优势程度 [-100,100] */
  Advantage = "advantage",
  /** 当前区段+目标方向相邻区段的优势程度 [-100,100] */
  Advantage2 = "advantage2",
  /** 当前单个区段的优势程度 [-100,100] */
  Advantage1 = "advantage1",
  /** 当前区段+面朝方向相邻区段的优势程度 [-100,100] */
  AdvantageFront = "advantage_front",
  F1 = "f1",
  F2 = "f2",
  F3 = "f3",
}
export const BotValDescriptions: Record<BotVal, string> = {
  [BotVal.Desire]: "",
  [BotVal.BotState]: "",
  [BotVal.EnemyY]: "",
  [BotVal.EnemyDiffY]: "",
  [BotVal.EnemyX]: "",
  [BotVal.EnemyDiffX]: "",
  [BotVal.EnemyState]: "",
  [BotVal.Safe]: "",
  [BotVal.EnemyOutOfRange]: "",
  [BotVal.TeamHpRecoverable]: "",
  [BotVal.Avoiding]: "",
  [BotVal.Spacing]: "",
  [BotVal.Advantage]: "",
  [BotVal.Advantage2]: "",
  [BotVal.Advantage1]: "",
  [BotVal.AdvantageFront]: "",
  [BotVal.F1]: "",
  [BotVal.F2]: "",
  [BotVal.F3]: "",
}
