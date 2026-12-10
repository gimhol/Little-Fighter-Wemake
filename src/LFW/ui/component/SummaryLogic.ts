import type { Entity } from "../../entity";
import type { IEntityData } from "../../defines";
import type { IWorldCallbacks } from "../../IWorldCallbacks";
import { UIComponent } from "./UIComponent";

export class SummaryLogic extends UIComponent {
  static override readonly TAGS: string[] = ["SummaryLogic"];
  private _world_cb: IWorldCallbacks = {
    on_entities_added: entities => this.on_entities_added(entities),
    on_entities_removed: entities => this.on_entities_removed(entities),
    on_entity_changed: (e, prev_data) => this.on_entity_changed(e, prev_data),
  };
  on_entities_added(_entities: readonly Entity[]): void { }
  on_entities_removed(_entities: readonly Entity[]): void { }
  on_entity_changed(_entity: Entity, _prev_data: IEntityData): void { }
  override on_start(): void {
    super.on_start?.();
    this.world.callbacks.add(this._world_cb);
  }
  override on_stop(): void {
    super.on_stop?.();
    this.world.callbacks.del(this._world_cb);
  }
}
