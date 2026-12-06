import type { ILFWCallback } from "../../ILFWCallback";
import { UIComponent } from "./UIComponent";

export class ChangeLogLogic extends UIComponent {
  static override readonly TAGS: string[] = ["ChangeLogLogic"];

  protected _callbacks: ILFWCallback = {
    on_lang_changed: () => this.reopen(),
  };

  override on_start(): void {
    this.lfw.callbacks.add(this._callbacks);
  }

  override on_stop(): void {
    this.lfw.callbacks.del(this._callbacks);
  }

  protected reopen(): void {
    const root = this.node;
    const layer = root.layer;
    if (!layer || layer.ui !== root) return;
    window.setTimeout(() => {
      if (layer.ui === root) layer.set({ id: root.id });
    }, 0);
  }
}
