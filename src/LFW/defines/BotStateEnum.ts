export enum BotStateEnum {
  Idle = 'Idle',
  Avoiding = 'Avoiding',
  Spacing = 'Spacing',
  /** 追敌人 */
  Chasing = 'Chasing',
  /** 捡武器 */
  Picking = 'Picking',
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
  [BotStateEnum.Picking]: "捡武器",
  [BotStateEnum.Following]: "",
  [BotStateEnum.StageEnd]: "",
  [BotStateEnum.Lying]: "",
  [BotStateEnum.Dead]: "",
}
export type BSE = BotStateEnum;
export const BSE = BotStateEnum;


