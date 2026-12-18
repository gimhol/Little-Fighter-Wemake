import type { IEntityData } from "../defines";
import type { Entity } from "../entity/Entity";
import { set_team } from "../entity/entity_helper";
import type { LFW } from "../LFW";

export class ObjectsHelper {
  readonly lfw: LFW;

  constructor(lfw: LFW) {
    this.lfw = lfw;
  }

  get all(): Entity[] {
    const ret: Entity[] = [];
    this.lfw.world.entities.forEach((v) => ret.push(v));
    this.lfw.world.ghosts.forEach((v) => ret.push(v));
    return ret;
  }
  get a(): Entity | undefined { return this.at(0) }
  get b(): Entity | undefined { return this.at(1) }
  at(idx: number): Entity | undefined { return this.all[idx]; }

  add(data: IEntityData, num: number = 1, team?: number): Entity[] {
    const ret: Entity[] = [];
    while (--num >= 0) {
      const entity = this.lfw.factory.create_entity(this.lfw.world, data);
      if (!entity) continue;
      entity.ctrl = this.lfw.factory.create_ctrl(entity.data.id, "", entity)
          set_team(entity, team || this.lfw.new_team)
      this.lfw.random_entity_info(entity)
      entity.attach();
      ret.push(entity);
    }
    return ret;
  }
  del_all() {
    this.lfw.world.del_entities(this.all);
  }
}
