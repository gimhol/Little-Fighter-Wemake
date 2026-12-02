import type { IPropsMeta } from "../../defines/ISchema";
import type { IUICallback } from '../IUICallback';
import type { IUIKeyEvent } from '../IUIKeyEvent';
import { UINode } from '../UINode';
import { LabelButton } from './LabelButton';
import { UIComponent } from './UIComponent';

const CTRL_TABS = ['1p', '2p', '3p', '4p'] as const;
type TCtrlTab = typeof CTRL_TABS[number];

export interface ISettingsLogicProps {
  top_bar: UINode,
  btn_misc_settings: UINode,
  btn_ctrl_settings_1p: UINode,
  btn_ctrl_settings_2p: UINode,
  btn_ctrl_settings_3p: UINode,
  btn_ctrl_settings_4p: UINode,
  misc_settings_node: UINode,
  ctrl_settings_node: UINode,
}
export class SettingsLogic extends UIComponent<ISettingsLogicProps> {
  static override readonly TAGS: string[] = ["SettingsLogic"];
  static override PROPS: IPropsMeta<ISettingsLogicProps> = {
    top_bar: { type: UINode, nullable: false },
    btn_misc_settings: { type: UINode, nullable: false },
    btn_ctrl_settings_1p: { type: UINode, nullable: false },
    btn_ctrl_settings_2p: { type: UINode, nullable: false },
    btn_ctrl_settings_3p: { type: UINode, nullable: false },
    btn_ctrl_settings_4p: { type: UINode, nullable: false },
    misc_settings_node: { type: UINode, nullable: false },
    ctrl_settings_node: { type: UINode, nullable: false },
  };

  protected get ctrl_buttons(): UINode[] {
    return [
      this.props.btn_ctrl_settings_1p,
      this.props.btn_ctrl_settings_2p,
      this.props.btn_ctrl_settings_3p,
      this.props.btn_ctrl_settings_4p,
    ]
  }

  protected check(node: UINode | undefined, checked: boolean): void {
    const btn = node?.search_component(LabelButton);
    if (btn) btn.checked = checked;
  }

  protected show_misc(): void {
    this.check(this.props.btn_misc_settings, true);
    for (const btn of this.ctrl_buttons) this.check(btn, false);
    this.props.misc_settings_node?.set_visible(true);
    this.props.ctrl_settings_node?.set_visible(false);
  }

  protected show_ctrl(tab: TCtrlTab): void {
    this.check(this.props.btn_misc_settings, false);
    this.ctrl_buttons.forEach((btn, i) => this.check(btn, CTRL_TABS[i] === tab));
    this.props.misc_settings_node?.set_visible(false);
    this.props.ctrl_settings_node?.set_visible(true);
    for (const key of CTRL_TABS) {
      this.props.ctrl_settings_node
        ?.search_node(`ctrl_player_${key}`)
        ?.set_visible(key === tab);
    }
  }

  private a: IUICallback = {
    on_click: () => this.show_misc()
  }
  private ctrl_callbacks: IUICallback[] = CTRL_TABS.map(tab => ({
    on_click: () => this.show_ctrl(tab)
  }))

  override on_start(): void {
    this.show_misc();
    this.props.btn_misc_settings?.callbacks.add(this.a)
    this.ctrl_buttons.forEach((btn, i) => btn?.callbacks.add(this.ctrl_callbacks[i]!))
  }
  override on_stop(): void {
    this.props.btn_misc_settings?.callbacks.del(this.a)
    this.ctrl_buttons.forEach((btn, i) => btn?.callbacks.del(this.ctrl_callbacks[i]!))
  }

  override on_key_down(e: IUIKeyEvent): void {
    const bar = this.props.top_bar;
    if (!bar) return;
    const buttons = bar.children;
    if (!buttons.length) return;
    const focus = bar.focused_node;
    if (!focus) {
      if ((e.game_key === "U" || e.game_key === "D") && this.props.ctrl_settings_node?.visible) {
        bar.focused = true;
      }
      return;
    }
    if (!bar.contains(focus)) return;

    const key = e.game_key;
    if (key === "L" || key === "R") {
      const step = key === "R" ? 1 : -1;
      const idx = focus === bar ? -1 : buttons.indexOf(focus);
      const next = idx < 0
        ? (step > 0 ? 0 : buttons.length - 1)
        : (idx + step + buttons.length) % buttons.length;
      buttons[next]!.focused = true;
      e.stop_immediate_propagation();
      return;
    }
    if (focus === bar) return;
    if (key === "a") {
      if (this.activate(focus)) e.stop_immediate_propagation();
      return;
    }
    if (key === "U" || key === "D") {
      bar.focused = true;
    }
  }

  protected activate(node: UINode): boolean {
    switch (node.id) {
      case "btn_misc_settings": this.show_misc(); return true;
      case "btn_ctrl_settings_1p": this.show_ctrl("1p"); return true;
      case "btn_ctrl_settings_2p": this.show_ctrl("2p"); return true;
      case "btn_ctrl_settings_3p": this.show_ctrl("3p"); return true;
      case "btn_ctrl_settings_4p": this.show_ctrl("4p"); return true;
      default: return false;
    }
  }
}
