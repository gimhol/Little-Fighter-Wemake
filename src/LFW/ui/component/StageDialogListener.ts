import type { IDialogInfo } from "../../defines/IDialogInfo";
import type { IWorldCallbacks } from "../../IWorldCallbacks";
import type { Stage } from "../../stage";
import type { IStageCallbacks } from "../../stage/IStageCallbacks";
import type { UIComponent } from "./UIComponent";

export class StageDialogListener {
  readonly owner: UIComponent;
  protected _handler?: (dialog?: IDialogInfo, prev?: IDialogInfo) => void;

  protected _stage?: Stage;
  protected _revision = -1;
  protected _dialog?: IDialogInfo | undefined;
  protected readonly _world_cbs: IWorldCallbacks = { on_stage_change: c => this.set_stage(c), };
  protected readonly _stage_cbs: IStageCallbacks = { on_dialogs_changed: (_1, _2, s) => this.set_dialog(s.dialog) };

  get lfw() { return this.owner.lfw; }

  constructor(owner: UIComponent, handler?: (dialog?: IDialogInfo, prev?: IDialogInfo) => void) {
    this.owner = owner;
    this._handler = handler;
  }
  start(): void {
    this.set_stage(this.lfw.world.stage);
    this.lfw.world.callbacks.add(this._world_cbs);
  }
  stop(): void {
    this.lfw.world.callbacks.del(this._world_cbs);
    this._stage?.callbacks.del(this._stage_cbs);
  }
  set_handler(handler: (dialog: IDialogInfo | undefined) => void): this {
    this._handler = handler;
    return this;
  }
  protected set_stage(stage: Stage) {
    if (this._stage === stage && this._revision === stage.revision) return;
    this._stage?.callbacks.del(this._stage_cbs);
    stage.callbacks.add(this._stage_cbs);
    this._stage = stage;
    this._revision = stage.revision;
    this.set_dialog(stage.dialog);
  }
  protected set_dialog(dialog: IDialogInfo | undefined) {
    if (this._dialog == dialog) return;
    const prev = this._dialog;
    this._handler?.(this._dialog = dialog, prev);
  }
}
