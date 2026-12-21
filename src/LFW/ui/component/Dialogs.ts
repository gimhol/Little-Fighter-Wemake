import type { IDialogInfo } from "../../defines/IDialogInfo";
import type { IPropsMeta } from "../../defines/ISchema";
import { Ditto } from "../../ditto/Instance";
import { UIImgLoader } from "../UIImgLoader";
import { UINode } from "../UINode";
import { StageDialogListener } from "./StageDialogListener";
import { UIComponent } from "./UIComponent";

export interface IDialogsProps {
  head_node?: UINode | null;
  text?: UINode | null;
  talker?: UINode | null;
}
export class Dialogs extends UIComponent<IDialogsProps> {
  static override readonly TAGS: string[] = ["Dialogs"];
  static override readonly PROPS: IPropsMeta<IDialogsProps> = {
    head_node: UINode,
    text: UINode,
    talker: UINode
  }
  protected _listner = new StageDialogListener(this, (d) => this.set_dialog(d));
  protected _head_loader = new UIImgLoader(() => this.props.head_node)
  protected _scale = 0
  protected _scale_target = 0

  override on_start(): void {
    super.on_start?.();
    this._listner.start();
  }

  override on_stop(): void {
    this._listner.stop();
  }
  hide_dialog() {
    this._scale_target = 0
    this.props.text?.set_text('');
    this.props.talker?.set_text('');
    this._head_loader.set_img('').catch(e => Ditto.warn('' + e))
  }
  show_dialog(dialog: IDialogInfo) {
    this.node.visible = true;
    this._scale_target = 1
    this.props.text?.set_text(dialog.i18n || '');

    const fighter = dialog.fighter ? this.lfw.datas.find_fighter(dialog.fighter) : void 0
    if (fighter) {
      this.props.talker?.set_text(fighter.base.name || '')
    } else {
      this.props.talker?.set_text('')
    }
    if (fighter?.base.head) {
      this._head_loader.set_img(fighter.base.head).catch(e => Ditto.warn('' + e))
    } else {
      this._head_loader.set_img('').catch(e => Ditto.warn('' + e))
    }
  }
  override update(dt: number): void {
    const step = dt / 120;
    if (this._scale < this._scale_target) this._scale = Math.min(this._scale_target, this._scale + step);
    else if (this._scale > this._scale_target) this._scale = Math.max(this._scale_target, this._scale - step);
    if (this._scale_target === 0 && this._scale === 0) this.node.visible = false;
    this.node.set_scale(this._scale, this._scale, 1)
  }
  set_dialog(dialog: IDialogInfo | undefined) {
    if (dialog) {
      this.show_dialog(dialog);
    } else {
      this.hide_dialog()
    }
    this.world.camera.set_view_offset(0, dialog ? 60 : 0, 0)
  }
}