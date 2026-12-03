import type { IKeyboardCallback } from '../../ditto/keyboard/IKeyboardCallback';
import type { IPointingsCallback } from '../../ditto/pointings/IPointingsCallback';
import type { IUICallback } from '../IUICallback';
import { PlayerKeyText } from "./PlayerKeyText";

export class PlayerKeyEdit extends PlayerKeyText {
  static override readonly TAGS: string[] = ["PlayerKeyEdit"];

  override on_start(): void {
    this.node.parent?.callbacks.add(this.p)
  }
  override on_stop(): void {
    this.node.parent?.callbacks.del(this.p)
  }
  override on_foucs(): void {
    super.on_foucs?.();
    this.on_key_changed();
    this.lfw.pointings.callback.add(this.r);
    this.lfw.keyboard.callback.add(this.l);

  }
  override on_blur(): void {
    super.on_blur?.();
    this.on_key_changed();
    this.lfw.pointings.callback.del(this.r);
    this.lfw.keyboard.callback.del(this.l);
  }
  private p: IUICallback = {
    on_click: (e) => {
      this.node.focused = true;
      e.stop_immediate_propagation();
    },
  }
  private l: IKeyboardCallback = {
    on_key_down: (e) => {
      if (!this.node.focused) return;
      if ("escape" !== e.key.toLowerCase()) {
        const { player, key_name } = this;
        if (player) {
          if (this.is_second_key) player.set_second_key(key_name, e.key, true);
          else player.set_key(key_name, e.key, true);
          player.save();
        }
        const others = this.node.root.search_components(
          PlayerKeyEdit,
          v => v.player === this.player && v.is_second_key === this.is_second_key
        );
        const idx = others.indexOf(this);
        const next = others[idx + 1];
        if (next) next.node.focused = true
      }
      this.node.focused = false;
    }
  }
  private r: IPointingsCallback = {
    on_click: () => {
      this.node.focused = false
    }
  };
  override on_key_changed() {
    this.node.set_text(this.key_code)
    if (this.node.focused)
      this.node.style.fill_style = "#5555FF"
    else if (this.key_code == "None")
      this.node.style.fill_style = 'gray'
    else
      this.node.style.fill_style = 'white'
  }
}


