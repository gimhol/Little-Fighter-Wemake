import type { IUICallback } from '../IUICallback';
import { PlayerKeyText } from "./PlayerKeyText";

const LABEL_IDLE = "#9aa3d6";
const LABEL_HOVER = "#ffffff";

export class PlayerKeyClear extends PlayerKeyText {
  static override readonly TAGS: string[] = ["PlayerKeyClear"];

  protected hovered = false;
  protected bound: boolean | null = null;

  private c: IUICallback = {
    on_click: (e) => {
      e.stop_immediate_propagation();
      const { player, key_name } = this;
      if (!player || !key_name) return;
      if (this.is_second_key) player.set_second_key(key_name, '', true).save();
      else player.set_key(key_name, '', true).save();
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
    let dirty = false;
    const bound = this.key_code !== "None";
    if (bound !== this.bound) {
      this.bound = bound;
      this.node.children[0]?.set_visible(bound);
      this.node.touchable = bound;
      if (!bound) this.hovered = false;
      dirty = true;
    }

    const hovered = this.node.touchable && !!this.node.pointer_over;
    if (hovered !== this.hovered) {
      this.hovered = hovered;
      dirty = true;
    }
    if (dirty) this.apply_style();
  }

  protected apply_style(): void {
    const label = this.node.children[0];
    if (!label) return;
    label.style.fill_style = this.hovered ? LABEL_HOVER : LABEL_IDLE;
    label.style.underline_color = this.hovered ? LABEL_HOVER : "";
    label.style.underline_width = this.hovered ? 2 : 0;
  }
}
