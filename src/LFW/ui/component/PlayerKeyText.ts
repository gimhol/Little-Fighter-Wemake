import { Defines, type IPropsMeta } from "../../defines";
import type { GameKey } from "../../defines/GameKey";
import { UIComponent } from "./UIComponent";

interface IPlayerKeyTextProps {
  player_id?: string;
  key_name?: string;
  is_second_key?: boolean;
  show_second?: boolean;
}

export class PlayerKeyText extends UIComponent<IPlayerKeyTextProps> {
  static override readonly TAGS: string[] = ["PlayerKeyText"];
  static override readonly PROPS: IPropsMeta<IPlayerKeyTextProps> = {
    player_id: String,
    key_name: String,
    is_second_key: Boolean,
    show_second: Boolean,
  }
  get player_id() {
    return this.props.player_id || this.node.find_parent(v => v.values?.player_id)?.values?.player_id || '';
  }
  get key_name() {
    return this.props.key_name || this.node.find_parent(v => v.values?.key_name)?.values?.key_name || '';
  }
  get is_second_key() {
    if (this.props.is_second_key) return true;
    if (this.node.values?.is_second_key) return true;
    return !!this.node.find_parent(v => !!v.values?.is_second_key)?.values?.is_second_key;
  }
  get show_second() {
    return !!this.props.show_second;
  }
  get player() { return this.lfw.players.get(this.player_id); }
  get key_code() {
    const { player } = this;
    if (!player) return 'None'
    const kn = this.key_name as GameKey;
    const primary = short_key_code(player.keys[kn]);
    const second = short_key_code(player.second_keys[kn]);
    if (this.show_second) {
      if (primary && second && primary !== second) return `${primary}/${second}`;
      return primary || second || 'None';
    }
    return (this.is_second_key ? second : primary) || 'None';
  }
  override on_resume() {
    this.player?.callbacks.add(this)
    this.on_key_changed();
  }
  override on_pause(): void {
    this.player?.callbacks.del(this)
  }
  on_key_changed() {
    this.node.set_text(this.key_code)
  }
  on_second_key_changed() {
    this.on_key_changed();
  }
}

function short_key_code(code: string | undefined): string {
  if (!code) return '';
  const kc = code.toUpperCase();
  return Defines.SHORT_KEY_CODES[kc] || kc;
}
