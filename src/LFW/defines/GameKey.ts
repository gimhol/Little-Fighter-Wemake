/* eslint-disable @typescript-eslint/no-duplicate-enum-values */
export enum GK {
  /** Left */
  L = "L",
  Left = "L",

  /** Right */
  R = "R",
  Right = "R",

  /** Up */
  U = "U",
  Up = "U",

  /** Down */
  D = "D",
  Down = "D",

  /** Attack */
  a = "a",
  Attack = "a",

  /** Jump */
  j = "j",
  Jump = "j",

  /** Defend */
  d = "d",
  Defend = "d",

  /** Drop */
  s = "s",
  Drop = "s",

  /** Heavy Attack */
  h = "h",
  Heavy = "h",
  HeavyAttack = "h",
}
export type GameKey = GK;
export const GameKey = GK;
export type LGK = GK | "L" | "R" | "U" | "D" | "a" | "j" | "d" | "s" | "h";
export const GKLabels: Record<LGK, string> = {
  [GK.L]: "<",
  [GK.R]: ">",
  [GK.U]: "^",
  [GK.D]: "v",
  [GK.a]: "A",
  [GK.j]: "J",
  [GK.d]: "D",
  [GK.s]: "S",
  [GK.h]: "H",
}
export const GKDescriptions: Record<GK, string> = {
  [GK.L]: "",
  [GK.R]: "",
  [GK.U]: "",
  [GK.D]: "",
  [GK.a]: "",
  [GK.j]: "",
  [GK.d]: "",
  [GK.s]: "",
  [GK.h]: "",
}
/** 
 * 全部按键 
 * 
 * 该数组的顺序会影响按键跳转的先后判定，在前面的会被先判定
 */
export const AGK: GK[] = [GK.d, GK.L, GK.R, GK.U, GK.D, GK.j, GK.a, GK.s, GK.h];
export const CONFLICTS_KEY_MAP: Record<GK, GK | undefined> = {
  [GK.a]: void 0,
  [GK.j]: void 0,
  [GK.d]: void 0,
  [GK.s]: void 0,
  [GK.h]: void 0,
  [GK.L]: GK.R,
  [GK.R]: GK.L,
  [GK.U]: GK.D,
  [GK.D]: GK.U,
};
