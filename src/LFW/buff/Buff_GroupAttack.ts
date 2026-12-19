import { Buff } from "./Buff";
import type { Entity } from "../entity/Entity";

/**
 * “群攻”buff：让携带者 kind 0（ItrKind.Normal，拳击/普通攻击）的 itr
 * 由 arest（单攻：一次攻击只能命中一个目标）变为 vrest（群攻：可命中多个不同目标，每目标只中一次）。
 *
 * 该 buff 本身只是“标记”：模块加载时把 KIND 登记进 group_attack_flags，
 * 碰撞逻辑在 collision_new 里据此把 kind0 itr 的 rest 当 vrest 处理。
 */
export class Buff_GroupAttack extends Buff {
  static override readonly KIND = "GroupAttack";
  static override readonly GROUPS: string[] = ["GroupAttack"];
  protected override get effect_oid(): string { return "fx"; }
  protected override get effect_frame_id(): string { return "16"; }
  protected override place_effect(effect: Entity, victim: Entity): void {
    this.place_effect_center(effect, victim);
  }
  override mount(): void {
    super.mount();
    for (const vid of this.victims) {
      const victim = this.world.find_entity(vid)
      if (!victim) continue;
      victim.set_mark(Buff_GroupAttack.KIND, this.id)
    }
  }
  override unmount(): void {
    for (const vid of this.victims) {
      const victim = this.world.find_entity(vid)
      if (!victim) continue;
      victim.del_mark(Buff_GroupAttack.KIND, this.id)
    }
    super.unmount();
  }
}
