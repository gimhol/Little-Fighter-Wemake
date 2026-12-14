import type { Entity } from "../entity/Entity";
import type { Factory } from "../Factory";
import { BotController } from "../bot/BotController";
import type { BaseController } from "./BaseController";
import { BallController } from "./BallController";
import { ControllerKind, type IControllerSnapshot, type TControllerKind } from "./IControllerSnapshot";
import { InvalidController } from "./InvalidController";
import { LocalController } from "./LocalController";

export function acquire_ctrl_by_kind(
  factory: Factory,
  entity: Entity,
  kind: TControllerKind,
  player_id: string,
): BaseController {
  switch (kind) {
    case ControllerKind.Local:
      return factory.acquire_ctrl(LocalController, player_id, entity);
    case ControllerKind.Ball:
      return factory.acquire_ctrl(BallController, player_id, entity);
    case ControllerKind.Bot:
      return factory.acquire_ctrl(BotController, player_id, entity);
    default:
      return factory.acquire_ctrl(InvalidController, "", entity);
  }
}

export function create_ctrl_from_snapshot(
  factory: Factory,
  entity: Entity,
  snapshot: IControllerSnapshot,
): BaseController {
  const ctrl = acquire_ctrl_by_kind(factory, entity, snapshot.kind, snapshot.player_id);
  ctrl.read_snapshot(snapshot);
  return ctrl;
}