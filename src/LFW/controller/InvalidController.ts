import { BaseController } from "./BaseController";
import type { ControllerResult } from "./ControllerResult";

export class InvalidController extends BaseController {
  readonly is_invalid_controller = true;
  override update(): ControllerResult {
    return this.result;
  }
}