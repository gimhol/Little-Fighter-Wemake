import type { IUICallback } from '../IUICallback';
import { PlayerKeyText } from "./PlayerKeyText";

/**
 * 每个玩家页底部的「重置」：把该玩家的键位恢复成默认值。
 *
 * 只重置键位，不动名字和控制方式（`PlayerKeyText` 提供 player_id 的取值）。
 */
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

  /** 文字由 i18n 提供，不需要跟着玩家键位变化刷新 */
  override on_resume(): void { }
  override on_pause(): void { }
  override on_key_changed(): void { }
}
