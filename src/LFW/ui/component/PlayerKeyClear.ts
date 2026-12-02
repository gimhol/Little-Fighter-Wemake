import type { IUICallback } from '../IUICallback';
import { PlayerKeyText } from "./PlayerKeyText";

const LABEL_IDLE = "#9aa3d6";
const LABEL_HOVER = "#ffffff";
const BOX_IDLE = "#000000";
const BOX_HOVER = "#2b2b40";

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
    this.node.children[0]?.set_text("×");
    this.node.callbacks.add(this.c);
  }

  override on_stop(): void {
    this.node.callbacks.del(this.c);
  }

  override on_resume(): void { }
  override on_pause(): void { }
  override on_key_changed(): void { }

  override update(): void {
    const bound = this.key_code !== "None";
    if (bound !== this.bound) {
      this.bound = bound;
      this.node.children[0]?.set_visible(bound);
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
