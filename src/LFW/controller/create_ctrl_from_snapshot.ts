import type { Entity } from "../entity/Entity";
import type { Factory } from "../Factory";
import { BotController } from "../bot/BotController";
import type { BaseController } from "./BaseController";
import { BallController } from "./BallController";
import { ControllerKind, type IControllerSnapshot } from "./IControllerSnapshot";
import { InvalidController } from "./InvalidController";
import { LocalController } from "./LocalController";

export function create_ctrl_from_snapshot(
  factory: Factory,
  entity: Entity,
  snapshot: IControllerSnapshot,
): BaseController {
  let ctrl: BaseController;
  switch (snapshot.kind) {
    case ControllerKind.Local:
      ctrl = factory.acquire_ctrl(LocalController, snapshot.player_id, entity);
      break;
    case ControllerKind.Ball:
      ctrl = factory.acquire_ctrl(BallController, snapshot.player_id, entity);
      break;
    case ControllerKind.Bot:
      ctrl = factory.acquire_ctrl(BotController, snapshot.player_id, entity);
      break;
    default:
      ctrl = factory.acquire_ctrl(InvalidController, '', entity);
      break;
  }
  ctrl.read_snapshot(snapshot);
  return ctrl;
}
