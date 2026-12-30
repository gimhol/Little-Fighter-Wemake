export enum BotStateEnum {
  Idle = 'Idle',
  Avoiding = 'Avoiding',
  Spacing = 'Spacing',
  /** 追敌人 */
  Chasing = 'Chasing',
  Attacking = 'Attacking',
  /** 捡武器 */
  Picking = 'Picking',
  Drinking = 'Drinking',
  Following = 'Following',
  StageEnd = 'StageEnd',
  Lying = 'Lying',
  Dead = 'Dead'
}
export const BotStateEnumDescriptions: Record<BotStateEnum, string> = {
  [BotStateEnum.Idle]: "",
  [BotStateEnum.Avoiding]: "",
  [BotStateEnum.Spacing]: "拉开距离",
  [BotStateEnum.Chasing]: "",
  [BotStateEnum.Attacking]: "出招中",
  [BotStateEnum.Picking]: "捡武器",
  [BotStateEnum.Drinking]: "手持饮料",
  [BotStateEnum.Following]: "",
  [BotStateEnum.StageEnd]: "",
  [BotStateEnum.Lying]: "",
  [BotStateEnum.Dead]: "",
}
export type BSE = BotStateEnum;
export const BSE = BotStateEnum;
