import type { IUICallback } from '../IUICallback';
import { PlayerKeyText } from "./PlayerKeyText";

export class PlayerKeyReset extends PlayerKeyText {
  static override readonly TAGS: string[] = ["PlayerKeyReset"];

  private c: IUICallback = {
    on_click: () => {
      const { player } = this;
      if (!player) return;
      if (player.reset_keys(true)) player.save();
    }
  }

  override on_start(): void {
    this.node.callbacks.add(this.c);
  }

  override on_stop(): void {
    this.node.callbacks.del(this.c);
  }

  override on_resume(): void { }
  override on_pause(): void { }
  override on_key_changed(): void { }
}
