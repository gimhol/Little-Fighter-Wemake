export enum ActionTarget {
  /** 
   * 碰撞下：collision.attacker
   * 实体下: target_entity
   */
  Attacker = 1 << 0,
  /** 
   * 碰撞下：collision.victim
   * 实体下: target_entity.catching
   */
  Victim = 1 << 1,
  Holder = 1 << 2,
  Catcher = 1 << 3,
  Holding = 1 << 4,
  Catching = 1 << 5,
  SourceEmitter = 1 << 6,
  Emitter = 1 << 7,
}

export type TActionTarget = number;
