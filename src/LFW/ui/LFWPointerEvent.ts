import type { IVector3 } from "../defines/IVector3";
import type { IUIPointerEvent } from "./IUIPointerEvent";
import { LFWUIEvent } from "./LFWUIEvent";


export class LFWPointerEvent extends LFWUIEvent implements IUIPointerEvent {
  readonly point: IVector3;
  readonly button: number;
  constructor(vec3: IVector3, btn: number) {
    super()
    this.point = vec3;
    this.button = btn
  }
}
