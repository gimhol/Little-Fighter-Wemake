import type { IUICallback } from '../IUICallback';
import { PlayerKeyText } from "./PlayerKeyText";

/** 常态 / 悬停时的颜色（悬停时整块变亮，× 变白） */
const LABEL_IDLE = "#9aa3d6";
const LABEL_HOVER = "#ffffff";
const BOX_IDLE = "#000000";
const BOX_HOVER = "#2b2b40";

/**
 * 键位行右侧的「×」：清除该键的绑定。
 *
 * - 键位已绑定才显示 ×；未绑定（`None`）时连命中测试一起关掉，既无 × 也无悬停高亮；
 * - 鼠标悬停时整块变亮、× 变白，提示可点；
 * - `player_id` / `key_name` 的取法与 {@link PlayerKeyEdit} 一致（从父节点的 values 里取）。
 *
 * 状态每帧在 `update` 里对齐（键位可能被别的入口改掉：改键、重置），不额外注册玩家回调。
 */
export class PlayerKeyClear extends PlayerKeyText {
  static override readonly TAGS: string[] = ["PlayerKeyClear"];

  protected hovered = false;
  protected bound: boolean | null = null;

  private c: IUICallback = {
    on_click: (e) => {
      e.stop_immediate_propagation();
      const { player, key_name } = this;
      if (!player || !key_name) return;
      player.set_key(key_name, '', true).save();
    }
  }

  override on_start(): void {
    // 文字固定是 ×，不参与 i18n
    this.node.children[0]?.set_text("×");
    this.node.callbacks.add(this.c);
  }

  override on_stop(): void {
    this.node.callbacks.del(this.c);
  }

  /** 文字固定，不跟随玩家键位文本；也不需要注册玩家回调（状态在 update 里同步） */
  override on_resume(): void { }
  override on_pause(): void { }
  override on_key_changed(): void { }

  override update(): void {
    const bound = this.key_code !== "None";
    if (bound !== this.bound) {
      this.bound = bound;
      this.node.children[0]?.set_visible(bound);
      // 未绑定时整块不参与命中测试：没有点击、也没有悬停高亮
      this.node.touchable = bound;
      if (!bound) this.hovered = false;
    }

    const hovered = this.node.touchable && !!this.node.pointer_over;
    if (hovered === this.hovered) return;
    this.hovered = hovered;
    this.apply_style();
  }

  protected apply_style(): void {
    this.node.color = this.hovered ? BOX_HOVER : BOX_IDLE;
    const label = this.node.children[0];
    if (label) label.style.fill_style = this.hovered ? LABEL_HOVER : LABEL_IDLE;
  }
}
