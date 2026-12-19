export enum ActionTarget {
  Attacker = 1 << 0,
  Victim = 1 << 1,
  Holder = 1 << 2,
  Catcher = 1 << 3,
  Holding = 1 << 4,
  Catching = 1 << 5,
}

export type TActionTarget = number;
