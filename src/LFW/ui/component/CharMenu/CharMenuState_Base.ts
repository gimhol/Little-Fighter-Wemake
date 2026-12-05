import type { LFW } from "../../../LFW";
import type { IUIKeyEvent } from "../../IUIKeyEvent";
import type { CharMenuLogic } from "./CharMenuLogic";
import type { CharMenuState } from "./CharMenuState";
import type { ICharMenuState } from "./ICharMenuState";

export class CharMenuState_Base implements Required<ICharMenuState> {
  get name() { return this.key }
  readonly key: CharMenuState;
  readonly owner: CharMenuLogic;
  readonly lfw: LFW;
  constructor(key: CharMenuState, owner: CharMenuLogic) {
    this.key = key;
    this.owner = owner;
    this.lfw = owner.lfw;
  }
  on_key_down(e: IUIKeyEvent): void {
    void e;
  }
  update(dt: number): void | CharMenuState | undefined {
    void dt;
  }
  enter(): void { }
  leave(): void { }
}
