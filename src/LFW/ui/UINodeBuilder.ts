import type { LFW } from "../LFW";
import type { ICookedUIInfo } from "../loader/ui/ICookedUIInfo";
import { is_num } from "../utils/type_check/is_num";
import type { UILayer } from "./UILayer";
import { UINode } from "./UINode";
import { parse_alignment } from "./alignment";
import type { UIComponent } from "./component/UIComponent";
import { normalize_flex_style } from "./flex_style";
import type { IPxLengths } from "./px_unit";

/**
 * 把 cook 阶段的 UI 树转换为 {@link UINode} 树
 *
 * 属于“建树”和“初始化映射”的信息（模板合并后的 `items` / `component` / `count`
 * 以及各字段的赋值）都只在这里出现；UINode 本身不认识 cook 产物类型。
 *
 * @export
 * @class UINodeBuilder
 */
export class UINodeBuilder {
  /**
   * 递归构造节点树（含组件工厂、`count` 展开、flex 刷新）
   */
  static create(lfw: LFW, info: ICookedUIInfo, parent?: UINode, layer?: UILayer): UINode {
    const ret = new UINode(lfw, parent, layer);
    UINodeBuilder.fill(ret, info);
    const components: UIComponent[] = info.component
      ? lfw.factory.create_components(ret, info.component)
      : [];
    ret._attach_components(components);

    if (info.items) {
      for (const item_info of info.items) {
        const count = (is_num(item_info.count) && item_info.count > 0) ? item_info.count : 1;
        for (let i = 0; i < count; i++)
          ret.add_child(UINodeBuilder.create(lfw, item_info, ret));
      }
    }
    for (const component of components)
      component.on_add?.();
    ret.fire_singleton_links();
    ret.flush_flex();
    return ret;
  }

  /**
   * 把 cook 数据写入节点（初始化映射的唯一定义处）
   */
  protected static fill(node: UINode, info: ICookedUIInfo): void {
    node.id = info.id;
    node.name = info.name;
    node.image_desc = info.img ? { ...info.img } : null;
    node.template_values = info.template_values;
    node.disabled = info.disabled == true;
    node.visible = info.visible != false;
    node.clip_children = info.clips == true;
    node.local_only = info.local_only;
    node.ignore_esc = info.ignore_esc == true;
    node.touchable = info.touchable;
    node.opacity = info.opacity ?? 1;
    node.center.set(...info.center);
    node.stretchable = !info.size;
    node.follow_screen = info.follow_screen === true;
    node.pos.set(...info.pos);
    node.set_max(info.max_w ?? 0, info.max_h ?? 0);
    if (info.size) node.resize(...info.size);
    node.set_alignment(info.alignment);
    node.scale.set(...info.scale);
    node.flex.assign(info.flex);
    if (info.style) node.style.assign(info.style);
    node.image = info.img_info ?? null;
    node.color = info.color ?? '';
    node.outlineColor = info.outlineColor;
    node.outlineWidth = info.outlineWidth;
    node.outlineAlpha = info.outlineAlpha;
    node.auto_focus = info.auto_focus ?? false;
    if (typeof info.background === 'string')
      node.background = info.background;
    if (typeof info.foreground === 'string')
      node.foreground = info.foreground;
    if (typeof info.backgroundAlpha === 'number')
      node.backgroundAlpha = info.backgroundAlpha;
    if (typeof info.foregroundAlpha === 'number')
      node.foregroundAlpha = info.foregroundAlpha;

    node.px = info.px;
    node.dp = info.dp;
    const length_unit = node.length_unit;
    if (length_unit !== "ui") node.set_px_lengths(UINodeBuilder.px_lengths_of(info));
    if (info.i18n) node.set_i18n(info.i18n, length_unit === "ui" ? info.txt_info : null);
    else if (length_unit !== "ui" && info.txt_info) node.set_text(info.txt_info.text);
    else node.text = info.txt_info ?? null;

    node.set_actions(info.actions);
    if (info.values) Object.assign(node.values, info.values);
  }

  protected static px_lengths_of(info: ICookedUIInfo): IPxLengths | undefined {
    const ret: IPxLengths = {};
    if (info.size && (info.size_declared || info.size_from_img))
      ret.size = [info.size[0], info.size[1]];
    if (info.max_w != null || info.max_h != null)
      ret.max = [info.max_w ?? 0, info.max_h ?? 0];
    if (info.pos_declared)
      ret.pos = [info.pos[0], info.pos[1]];
    const offset = parse_alignment(info.alignment)?.offset;
    if (offset) ret.alignment = offset;
    const flex = normalize_flex_style(info.flex);
    if (flex) ret.flex = flex;
    if (info.style) ret.style = info.style;
    if (info.outlineWidth) ret.outline_width = info.outlineWidth;
    return Object.keys(ret).length ? ret : void 0;
  }
}
