import type { IPropsMeta } from "../../defines/ISchema";
import { Ditto } from "../../ditto";
import { type IUIImgInfo } from '../IUIImgInfo.dat';
import { UIImgLoader } from "../UIImgLoader";
import { UIComponent } from './UIComponent';

export interface IPictureProps {
  width?: number;
  height?: number;
}
export class Picture extends UIComponent<IPictureProps> {
  static override readonly TAGS: string[] = ["Picture", "Image"];
  static override readonly PROPS: IPropsMeta<IPictureProps> = {
    width: { type: Number, nullable: true },
    height: { type: Number, nullable: true }
  }
  protected _img_loader = new UIImgLoader(() => this.node);
  get width() {
    const w = this.props.width;
    return w == null ? this.node.w : this.node.px_len(w, "x");
  }
  get height() {
    const h = this.props.height;
    return h == null ? this.node.h : this.node.px_len(h, "y");
  }
  get src(): string { return this.node.image?.src ?? ''; }
  set src(v: string) { this.set_src(v); }
  set width(w: number) { this.props.width = w }
  set height(h: number) { this.props.height = h }
  set_src(v: string): this {
    const info: IUIImgInfo = { path: v, dw: this.width, dh: this.height }
    this._img_loader.load(info).catch(e => Ditto.warn(`[${Picture.TAG}::set_src]` + e));
    return this;
  }
}
