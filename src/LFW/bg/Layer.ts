import type { IBgLayerInfo } from "../defines/IBgLayerInfo";
import type { Background } from "./Background";
export class Layer {
  readonly bg: Background;
  public info: IBgLayerInfo;
  /** 数据文件中的下标（data.layers 的位置） */
  public data_index: number = 0;
  /** loop 派生的第几个副本（>=0 表示是 loop 副本，-1 表示普通单层） */
  public loop_index: number = 0;
  public visible: boolean = false;
  public is_static: boolean = false;

  constructor(bg: Background, info: IBgLayerInfo) {
    this.bg = bg;
    this.info = info;
    this.reset(info);
  }

  reset(info: IBgLayerInfo): void {
    this.info = info;
    this.data_index = info.layer_index ?? 0;
    this.loop_index = info.loop_index ?? -1;
    const { c1, c2, cc, offsetAnimX, offsetAnimY, absolute } = info;
    this.is_static = (cc === void 0 || c1 === void 0 || c2 === void 0) &&
      !offsetAnimX &&
      !offsetAnimY &&
      !!absolute
  }

  update(count: number) {
    const { info: { c1, c2, cc } } = this;
    if (cc !== void 0 && c1 !== void 0 && c2 !== void 0) {
      const now = count % cc;
      this.visible = now >= c1 && now <= c2;
    } else {
      this.visible = true;
    }
  }
}
