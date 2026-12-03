import { Defines, type IPropsMeta } from "../../defines";
import { GameKey } from "../../defines/GameKey";
import { UIComponent } from "./UIComponent";

interface IPlayerKeyTextProps {
  player_id?: string;
  key_name?: string;
}

export class PlayerKeyText extends UIComponent<IPlayerKeyTextProps> {
  static override readonly TAGS: string[] = ["PlayerKeyText"];
  static override readonly PROPS: IPropsMeta<IPlayerKeyTextProps> = {
    player_id: String,
    key_name: String,
  }
  get player_id() {
    return this.props.player_id || this.node.find_parent(v => v.values?.player_id)?.values?.player_id || '';
  }
  get key_name() {
    return this.props.key_name || this.node.find_parent(v => v.values?.key_name)?.values?.key_name || '';
  }
  get player() { return this.lfw.players.get(this.player_id); }
  get key_code() {
    const { player } = this;
    if (!player) return 'None'
    const kc = player.keys[this.key_name as GameKey]?.toUpperCase();
    return Defines.SHORT_KEY_CODES[kc] || kc || 'None'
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
}
