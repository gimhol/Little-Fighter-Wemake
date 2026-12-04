import type { IKeyboardCallback } from '../../ditto/keyboard/IKeyboardCallback';
import type { IPointingsCallback } from '../../ditto/pointings/IPointingsCallback';
import type { IUICallback } from '../IUICallback';
import { PlayerKeyText } from "./PlayerKeyText";

export class PlayerKeyEdit extends PlayerKeyText {
  static override readonly TAGS: string[] = ["PlayerKeyEdit"];
  static readonly BLINK_MS = 150;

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
      const captured = "escape" !== e.key.toLowerCase();
      this.node.focused = false;
      if (captured) {
        const { player, key_name } = this;
        if (player) {
          if (this.is_second_key) player.set_second_key(key_name, e.key, true);
          else player.set_key(key_name, e.key, true);
          player.save();
          this.lfw.sounds.play_preset('ok');
        }
        const others = this.node.root.search_components(
          PlayerKeyEdit,
          v => v.player === this.player && v.is_second_key === this.is_second_key
        );
        const idx = others.indexOf(this);
        const next = others[idx + 1];
        if (next) next.node.focused = true;
      }
    }
  }
  private r: IPointingsCallback = {
    on_click: () => {
      this.node.focused = false
    }
  };
  override on_key_changed() {
    this.node.set_text(this.key_code);
    this.refresh_style();
  }
  override update(): void {
    this.refresh_style();
  }
  protected _font_size = -1;
  protected refresh_style() {
    const font_size = this.node.px ? this.node.px_len(16) : 16;
    if (this._font_size !== font_size) {
      this._font_size = font_size;
      this.node.style.font = `bold ${font_size}px Arial`;
      this.node.refresh_text_layout();
    }
    if (this.node.focused) {
      const blue = Math.floor(Date.now() / PlayerKeyEdit.BLINK_MS) % 2 === 0;
      this.node.style.fill_style = blue ? "#5555FF" : "white";
    } else if (this.key_code == "None")
      this.node.style.fill_style = 'gray'
    else
      this.node.style.fill_style = 'white'
  }
}


