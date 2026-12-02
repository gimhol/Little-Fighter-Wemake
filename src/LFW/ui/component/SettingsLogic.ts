import type { IPropsMeta } from "../../defines/ISchema";
import type { IUICallback } from '../IUICallback';
import { UINode } from '../UINode';
import { LabelButton } from './LabelButton';
import { UIComponent } from './UIComponent';

/** 控制设置按玩家分成 4 个分页：1P / 2P / 3P / 4P */
const CTRL_TABS = ['1p', '2p', '3p', '4p'] as const;
type TCtrlTab = typeof CTRL_TABS[number];

export interface ISettingsLogicProps {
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
    btn_misc_settings: { type: UINode, nullable: false },
    btn_ctrl_settings_1p: { type: UINode, nullable: false },
    btn_ctrl_settings_2p: { type: UINode, nullable: false },
    btn_ctrl_settings_3p: { type: UINode, nullable: false },
    btn_ctrl_settings_4p: { type: UINode, nullable: false },
    misc_settings_node: { type: UINode, nullable: false },
    ctrl_settings_node: { type: UINode, nullable: false },
  };

  /** 4 个分页按钮（顺序与 CTRL_TABS 一致） */
  protected get ctrl_buttons(): UINode[] {
    return [
      this.props.btn_ctrl_settings_1p,
      this.props.btn_ctrl_settings_2p,
      this.props.btn_ctrl_settings_3p,
      this.props.btn_ctrl_settings_4p,
    ];
  }

  protected check(node: UINode | undefined, checked: boolean): void {
    const btn = node?.search_component(LabelButton);
    if (btn) btn.checked = checked;
  }

  /** 切到「其他设置」 */
  protected show_misc(): void {
    this.check(this.props.btn_misc_settings, true);
    for (const btn of this.ctrl_buttons) this.check(btn, false);
    this.props.misc_settings_node?.set_visible(true);
    this.props.ctrl_settings_node?.set_visible(false);
  }

  /** 切到某个玩家的「控制设置」：只显示那一列 */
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
  /** 4 个分页按钮的点击回调（下标与 CTRL_TABS 对应） */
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
}
