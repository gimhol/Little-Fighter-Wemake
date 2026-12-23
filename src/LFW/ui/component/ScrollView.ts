import { GK, type IPropsMeta } from "../../defines";
import type { IPointingEvent } from "../../ditto/pointings/IPointingEvent";
import type { IPointingsCallback } from "../../ditto/pointings/IPointingsCallback";
import { max, round } from "../../utils/math/base";
import { clamp } from "../../utils/math/clamp";
import { UINode } from "../UINode";
import type { IUICompnentCallbacks } from "./IUICompnentCallbacks";
import { SliderHandle } from "./Slider/SliderHandle";
import { UIComponent } from "./UIComponent";

export interface IScrollViewProps {
  /** 滚动方向，row=横向，col=纵向（默认 col） */
  direction?: 'row' | 'col';
  /**
   * 内容节点（被滚动的内容），缺省为视口的第一个可见子节点。
   *
   * 滚动视图会把该节点整体平移，因此要求它直接挂在视口节点下，
   * 且「未被滚动时内容起点与视口起点对齐」这一几何关系由 data 保证即可，
   * 组件会自动根据内容子节点实际包围盒推算可滚动区间。
   */
  content?: UINode;
  /** 可选：关联的滚动条（SliderHandle 组件 id），会自动双向同步 */
  scrollbar?: SliderHandle;
  /**
   * 可选：滚动条轨道节点（UINode）。
   *
   * 提供时 ScrollView 把它当作滚动条整体：内容不足一屏时隐藏轨道，
   * 可滚动时显示，并控制第一个子节点（thumb）的尺寸与位置。
   * 与 scrollbar_thumb 二选一，优先本项。
   */
  scrollbar_track?: UINode;
  /**
   * 可选：单独指定滚动条 thumb 节点（UINode）。
   *
   * 仅在未配置 scrollbar_track 时使用；此时 thumb 的父节点被视为轨道。
   */
  scrollbar_thumb?: UINode;
  /** 是否允许鼠标拖拽内容滚动（默认 true） */
  draggable?: boolean;
  /** 是否允许使用方向键滚动（默认 true，需视口/内容节点持有焦点） */
  keyboard?: boolean;
  /** 是否响应滚轮滚动（默认 true，需光标位于视口内） */
  wheel?: boolean;
  /** 滚轮滚动倍率（默认 1；delta 已换算为 UI 像素） */
  wheel_speed?: number;
  /**
   * 是否额外隐藏视口外的内容子节点（默认 false，仅当需要“虚拟化”时才开启）。
   *
   * 视口节点已启用 overflow:hidden 裁剪（越界部分不再绘制、不再响应指针），一般无需开启本项；
   * 注意若内容由 VerticalLayout 等“跳过隐藏子节点”的布局排版，开启裁剪会导致排版塌缩/跳动。
   */
  cull?: boolean;
  /** 方向键每步滚动的像素（默认 40） */
  step?: number;
  /** 平滑速度 0~1，每帧向目标靠近的比例（默认 0.4；<=0 或 >=1 时直接跳变） */
  speed?: number;
  /** 触发拖拽判定前允许的指针位移 px（默认 8） */
  drag_threshold?: number;
  /** 焦点在内容子节点之间移动时，是否自动滚动使其保持可见（默认 true） */
  follow_focus?: boolean;
}

export interface IScrollViewCallbacks extends IUICompnentCallbacks {
  on_scroll?(offset: number, factor: number, component: ScrollView): void;
  on_scroll_start?(component: ScrollView): void;
  on_scroll_end?(component: ScrollView): void;
}

const KEY_REPEAT_MS = 80;

export class ScrollView extends UIComponent<IScrollViewProps, IScrollViewCallbacks> {
  static override readonly TAGS: string[] = ["ScrollView"];
  static override readonly PROPS: IPropsMeta<IScrollViewProps> = {
    direction: { type: String, oneof: ["row", "col"], nullable: true },
    content: UINode,
    scrollbar: SliderHandle,
    scrollbar_track: UINode,
    scrollbar_thumb: UINode,
    draggable: { type: Boolean, nullable: true },
    keyboard: { type: Boolean, nullable: true },
    wheel: { type: Boolean, nullable: true },
    cull: { type: Boolean, nullable: true },
    step: Number,
    speed: Number,
    drag_threshold: Number,
    wheel_speed: Number,
    follow_focus: { type: Boolean, nullable: true },
  }

  protected _content: UINode | undefined;
  protected _followed: UINode | undefined;
  protected _captured = false;
  protected _base_x = 0;
  protected _base_y = 0;

  /** 当前实际滚动的像素（0 ~ max_scroll，从“内容起点对齐视口起点”算起） */
  protected _offset = 0;
  /** 目标滚动像素（带平滑） */
  protected _target_offset = 0;
  protected _reported = -1;

  /** 被本组件隐藏（裁剪）的内容子节点 */
  protected _culled = new Set<UINode>();
  protected _cull_orig = new Map<UINode, boolean>();

  // 拖拽
  protected _armed = false;
  protected _dragging = false;
  protected _last_axis = 0;
  protected _drag_dist = 0;

  // 键盘
  protected _key_active = false;
  protected _key_time = 0;

  // 滚动条同步
  protected _last_slider_factor: number | null = null;
  protected _scrollbar: SliderHandle | undefined;
  protected _sb_track: UINode | undefined;
  protected _sb_thumb: UINode | undefined;
  protected _sb_dragging = false;
  /** 拖动时指针相对 thumb 起始端的偏移（点中轨道时=len/2，使 thumb 居中于指针） */
  protected _sb_grab = 0;

  get direction() { return this.props.direction ?? 'col'; }
  get is_col() { return this.direction === 'col'; }
  get step() { return this.node.px_len(this.props.step ?? 40, this.is_col ? "y" : "x"); }
  get speed() { const v = this.props.speed; return v == null ? 0.4 : v; }
  get draggable() { return this.props.draggable !== false; }
  get keyboard() { return this.props.keyboard !== false; }
  get wheel_enabled() { return this.props.wheel !== false; }
  get wheel_speed() { return this.props.wheel_speed ?? 1; }
  get cull() { return this.props.cull === true; }
  get drag_threshold() { return this.node.px_len(this.props.drag_threshold ?? 8, this.is_col ? "y" : "x"); }
  get follow_focus() { return this.props.follow_focus !== false; }

  /** 内容节点（被滚动的节点） */
  get content(): UINode | undefined {
    if (this._content) return this._content;
    const c = this.props.content;
    if (c) return this._content = c;
    const child = this.node.children.find(v => v.self_visible) ?? this.node.children[0];
    return this._content = child;
  }
  set content(v: UINode | undefined) {
    this._content = v;
    this._captured = false;
    this._target_offset = 0;
    this._offset = 0;
  }

  /** 滚动条轨道节点（跨子树按 id 查找并缓存） */
  protected get scrollbar_track(): UINode | undefined {
    if (this._sb_track) return this._sb_track;
    const p = this.props.scrollbar_track;
    if (p) return this._sb_track = p;
    const raw = (this.props_holder as any).raw ?? {};
    const id =
      this.props_holder.str('scrollbar_track') ??
      (typeof raw.scrollbar_track === 'string' ? raw.scrollbar_track : void 0);
    if (!id) return void 0;
    const found = this.node.root?.search_node(id) ?? this.lfw.ui?.search_node(id);
    if (found) this._sb_track = found;
    return found;
  }

  /** 滚动条 thumb 节点：优先显式配置，其次取轨道第一个子节点 */
  protected get scrollbar_thumb(): UINode | undefined {
    if (this._sb_thumb) return this._sb_thumb;
    const p = this.props.scrollbar_thumb;
    if (p) return this._sb_thumb = p;
    const track = this.scrollbar_track;
    if (track) return this._sb_thumb = track.children[0];
    const raw = (this.props_holder as any).raw ?? {};
    const id =
      this.props_holder.str('scrollbar_thumb') ??
      (typeof raw.scrollbar_thumb === 'string' ? raw.scrollbar_thumb : void 0) ??
      (this.props_holder.str('scrollbar') ? void 0 : 'scroll_thumb');
    if (!id) return void 0;
    const found = this.node.root?.search_node(id) ?? this.lfw.ui?.search_node(id);
    if (found) this._sb_thumb = found;
    return found;
  }

  /**
   * 关联的滚动条 SliderHandle
   *
   * 常规 props 解析只查自身子树/祖先自身的组件；滚动条常在兄弟子树深处
   * （如视口右侧的独立轨道），因此额外做一次整棵树的兜底查找。
   * 找到后缓存；没找到不缓存，后续帧会继续重试（通常首帧即命中）。
   */
  protected get scrollbar(): SliderHandle | undefined {
    if (this._scrollbar) return this._scrollbar;
    const p = this.props.scrollbar;
    if (p) return this._scrollbar = p;
    const id = this.props_holder.str('scrollbar');
    if (!id) return void 0;
    const found = this.node.root?.search_component(SliderHandle, c => c.id === id);
    if (found) this._scrollbar = found;
    return found;
  }

  /** 可滚动像素（内容超出视口的部分）；内容不足一屏时为 0 */
  get max_scroll(): number {
    const [lo, hi] = this.range();
    return max(0, hi - lo);
  }
  get dragging() { return this._dragging || this._sb_dragging; }
  /** 当前滚动像素 */
  get offset() { return this._offset; }
  set offset(v: number) { this.scroll_to(v); }
  /** 当前进度 0~1 */
  get factor() {
    const m = this.max_scroll;
    return m > 0 ? clamp(this._offset / m, 0, 1) : 0;
  }
  set factor(v: number) { this.scroll_to(clamp(v, 0, 1) * this.max_scroll); }

  override on_start(): void {
    super.on_start?.();
    // 启用 overflow:hidden：视口矩形外的内容（渲染与指针）都会被裁剪
    this.node.clip_children = true;
    // 拖拽与滚轮都通过 pointings 订阅（拖拽在 on_pointer_down 内按 draggable 判定）
    this.lfw.pointings.callback.add(this.p);
    this._captured = false;
    this._target_offset = this._offset;
  }
  override on_stop(): void {
    super.on_stop?.();
    this.lfw.pointings.callback.del(this.p);
    this._armed = false;
    this._dragging = false;
  }
  override on_resume(): void {
    super.on_resume?.();
    this.node.clip_children = true;
    this._armed = false;
    this._dragging = false;
  }

  /**
   * 滚动到指定像素（从“内容起点对齐视口起点”算起），带平滑
   */
  scroll_to(offset: number): this {
    this._target_offset = clamp(offset, 0, this.max_scroll);
    return this;
  }
  /** 相对滚动（向下/向右为正） */
  scroll_by(delta: number): this {
    return this.scroll_to(this._target_offset + delta);
  }
  scroll_to_start(): this { return this.scroll_to(0); }
  scroll_to_end(): this { return this.scroll_to(this.max_scroll); }

  on_scroll(cb: (offset: number, factor: number, component: ScrollView) => void): this {
    this.callbacks.add({ on_scroll: cb });
    return this;
  }

  /**
   * 滚动使指定节点可见（节点需位于内容子树内）
   */
  ensure_visible(node: UINode): boolean {
    const m = this.max_scroll;
    if (m <= 0) return false;
    const [s, e] = this.node_range(node);
    const view = this.is_col ? this.node.h : this.node.w;
    const win_lo = this.window_lo();
    const win_hi = win_lo + view;
    let o = this._target_offset;
    if (s < win_lo) {
      o += s - win_lo;
    } else if (e > win_hi) {
      o += e - win_hi;
    }
    if (o !== this._target_offset) this.scroll_to(o);
    return o !== this._target_offset;
  }

  override update(dt: number): void {
    const c = this.content;
    if (!c) return;
    if (!this._captured) {
      this._base_x = c.x;
      this._base_y = c.y;
      this._captured = true;
    }

    // 内容尺寸变化后收敛目标
    this._target_offset = clamp(this._target_offset, 0, this.max_scroll);
    if (this._dragging || this._sb_dragging || this.speed <= 0 || this.speed >= 1) {
      this._offset = this._target_offset;
    } else {
      this._offset += (this._target_offset - this._offset) * this.speed;
      if (Math.abs(this._target_offset - this._offset) < 0.5) this._offset = this._target_offset;
    }

    // 拖拽中不抢焦点跟随（否则 ensure_visible 会与拖拽互相拉扯）
    if (this.follow_focus && !this._dragging && !this._sb_dragging) {
      const foc = this.focused_in(c);
      if (foc !== this._followed) {
        this._followed = foc;
        if (foc) this.ensure_visible(foc);
      }
    }

    this.apply_offset();
    this.sync_scrollbar(); // 尽早同步滚动条（内容一变就更新 thumb）
    this.update_cull();
    this.update_keys(dt);

    const o = round(this._offset);
    if (o !== this._reported) {
      this._reported = o;
      this.callbacks.call('on_scroll', this._offset, this.factor, this);
    }
  }

  /** 可滚动区间（内容起点/终点允许的平移量，相对基础位置，单位 px） */
  protected range(): [number, number] {
    const c = this.content;
    if (!c) return [0, 0];
    if (this.is_col) {
      const vh = this.node.h;
      if (vh <= 0) return [0, 0];
      const vt = this.node.cross.top;
      const [ct, cb] = this.box(c);
      if (cb - ct <= vh) return [0, 0];
      return [ct - vt + this._base_y, cb - (vt + vh) + this._base_y];
    }
    const vw = this.node.w;
    if (vw <= 0) return [0, 0];
    const vl = this.node.cross.left;
    const [cl, cr] = this.box(c);
    if (cr - cl <= vw) return [0, 0];
    return [cl - vl + this._base_x, cr - (vl + vw) + this._base_x];
  }

  /** 视口起点在内容坐标系中的位置（对应 offset=0 的窗口起点） */
  protected window_lo(): number {
    const [lo] = this.range();
    const c = this.content;
    if (!c) return this._offset;
    if (this.is_col) {
      return this.node.cross.top - this._base_y + lo + this._offset;
    }
    return this.node.cross.left - this._base_x + lo + this._offset;
  }

  /** 内容节点子节点的包围盒（内容坐标系） */
  protected box(c: UINode): [number, number] {
    let lo = 0;
    let hi = 0;
    let first = true;
    for (const child of c.children) {
      if (!child.self_visible && !this._culled.has(child)) continue;
      const [s, e] = this.node_range(child);
      if (first) { lo = s; hi = e; first = false; }
      else {
        lo = Math.min(lo, s);
        hi = Math.max(hi, e);
      }
    }
    return [lo, hi];
  }

  protected node_range(n: UINode): [number, number] {
    const c = this.content;
    let ox = 0;
    let oy = 0;
    for (let p: UINode | undefined = n; p && p !== c; p = p.parent) {
      ox += p.x;
      oy += p.y;
    }
    if (this.is_col) {
      return [oy + n.cross.top, oy + n.cross.bottom];
    }
    return [ox + n.cross.left, ox + n.cross.right];
  }

  protected apply_offset(): void {
    const c = this.content;
    if (!c) return;
    const [lo] = this.range();
    const t = lo + this._offset;
    if (this.is_col) {
      const y = this._base_y - t;
      if (c.y !== y) c.y = y;
    } else {
      const x = this._base_x - t;
      if (c.x !== x) c.x = x;
    }
  }

  protected update_cull(): void {
    if (!this.cull) return;
    const c = this.content;
    if (!c) return;
    const view = this.is_col ? this.node.h : this.node.w;
    if (view <= 0) return;
    const win_lo = this.window_lo();
    const win_hi = win_lo + view;
    for (const child of c.children) {
      const [s, e] = this.node_range(child);
      const inside = e > win_lo && s < win_hi;
      if (inside) {
        if (this._culled.delete(child)) {
          const orig = this._cull_orig.get(child);
          if (child.self_visible !== (orig ?? true)) child.visible = orig ?? true;
        }
      } else if (!this._culled.has(child) && child.self_visible) {
        if (!this._cull_orig.has(child)) this._cull_orig.set(child, true);
        this._culled.add(child);
        child.visible = false;
      }
    }
  }

  // ===================== 方向键 =====================
  protected key_dir(): number {
    const k = this.keys;
    const hold = (gk: GK) => !k[gk].is_end();
    if (this.is_col) {
      return (hold(GK.D) ? 1 : 0) - (hold(GK.U) ? 1 : 0);
    }
    return (hold(GK.R) ? 1 : 0) - (hold(GK.L) ? 1 : 0);
  }
  protected update_keys(dt: number): void {
    if (!this.keyboard || this.max_scroll <= 0) { this._key_active = false; this._key_time = 0; return; }
    const c = this.content;
    if (!(this.node.focused || (!!c && c.focused))) { this._key_active = false; this._key_time = 0; return; }
    const dir = this.key_dir();
    if (!dir) { this._key_active = false; this._key_time = 0; return; }
    if (!this._key_active) {
      this._key_active = true;
      this._key_time = 0;
      this.scroll_by(dir * this.step);
      return;
    }
    this._key_time += dt;
    while (this._key_time >= KEY_REPEAT_MS) {
      this._key_time -= KEY_REPEAT_MS;
      this.scroll_by(dir * this.step);
    }
  }

  /** 焦点节点是否位于内容子树内 */
  protected focused_in(c: UINode): UINode | undefined {
    const f = this.node.focused_node;
    if (!f || f === this.node || f === c) return void 0;
    for (let n: UINode | undefined = f; n; n = n.parent) {
      if (n === c) return f;
    }
    return void 0;
  }

  /** 让内容子树内持有焦点的节点失焦（拖拽开始时调用，避免松开后被焦点跟随吸回） */
  protected unfocus_content(): void {
    const c = this.content;
    if (!c) return;
    const f = this.focused_in(c);
    if (f) f.focused = false;
  }

  protected pointer_axis_px(e: IPointingEvent): number {
    const p = this.world.lfw.ui_from_scene(e.scene_x, e.scene_y);
    return this.is_col ? p.y : p.x;
  }
  protected pointer_in_view(e: IPointingEvent): boolean {
    const g = this.node.geo;
    const p = this.world.lfw.ui_from_scene(e.scene_x, e.scene_y);
    if (this.is_col) return p.y >= g.top && p.y <= g.bottom;
    return p.x >= g.left && p.x <= g.right;
  }
  /** 指针是否落在某节点矩形内（双向判定，便于命中轨道） */
  protected pointer_in_node(e: IPointingEvent, n: UINode): boolean {
    const g = n.geo;
    const p = this.world.lfw.ui_from_scene(e.scene_x, e.scene_y);
    return p.x >= g.left && p.x <= g.right && p.y >= g.top && p.y <= g.bottom;
  }

  /** 由滚动条轨道上的指针位置换算进度（考虑抓取偏移 _sb_grab） */
  protected scrollbar_pointer(e: IPointingEvent): void {
    const thumb = this.scrollbar_thumb;
    const track = thumb?.parent;
    if (!thumb || !track) return;
    const m = this.max_scroll;
    if (m <= 0) return;
    const len = this.is_col ? thumb.h : thumb.w;
    const tlen = this.is_col ? track.h : track.w;
    const travel = tlen - len;
    if (travel <= 0) return;
    const g = track.geo;
    const start = this.is_col ? g.top : g.left;
    // thumb 起始端 = 指针 - 抓取偏移；轨道点击时 _sb_grab=len/2 → thumb 居中于指针
    const p = this.pointer_axis_px(e) - this._sb_grab;
    const f = clamp((p - start) / travel, 0, 1);
    this.factor = f;
    this._offset = this._target_offset; // 拖动时即时跟随
    this.apply_offset();
    this.sync_scrollbar(); // thumb 立刻跟到指针下
  }

  protected p: IPointingsCallback = {
    on_pointer_down: (e: IPointingEvent): void => {
      if (!this.node.visible || this.node.disabled) return;
      if (e.button !== 0) return;
      if (this.max_scroll <= 0) return;
      // 滚动条轨道优先（轨道在视口外/右，需先于内容拖拽判定）
      const thumb = this.scrollbar_thumb;
      const track = thumb?.parent;
      if (thumb && track && this.pointer_in_node(e, track)) {
        this.unfocus_content();
        this._sb_dragging = true;
        const axis = this.pointer_axis_px(e);
        if (this.pointer_in_node(e, thumb)) {
          // 点中 thumb 本体：只“抓住”，保持指针相对 thumb 起始端的偏移，不立即滚动
          const cur_start = this.is_col ? thumb.geo.top : thumb.geo.left;
          this._sb_grab = axis - cur_start;
        } else {
          // 点中轨道空白：跳到指针处（指针=thumb 中心）
          const len = this.is_col ? thumb.h : thumb.w;
          this._sb_grab = len / 2;
          this.scrollbar_pointer(e);
        }
        return;
      }
      // 内容拖拽仅限真正的视口矩形内（含横向范围）
      if (!this.draggable) return;
      if (!this.pointer_in_node(e, this.node)) return;
      // 子控件（如音量滑条）已抢占本次手势时，内容拖拽让位
      if (this.lfw.pointings.grabbing !== void 0) return;
      this._armed = true;
      this._dragging = false;
      this._drag_dist = 0;
      this._last_axis = this.pointer_axis_px(e);
    },
    on_pointer_move: (e: IPointingEvent): void => {
      if (this._sb_dragging) {
        this.scrollbar_pointer(e);
        return;
      }
      if (!this._armed) return;
      const px = this.pointer_axis_px(e);
      const d = px - this._last_axis;
      this._last_axis = px;
      if (!this._dragging) {
        this._drag_dist += Math.abs(d);
        if (this._drag_dist < this.drag_threshold) return;
        this._dragging = true;
        this.unfocus_content();
        this.callbacks.call('on_scroll_start', this);
      }
      // 内容跟随指针移动
      this._target_offset = clamp(this._target_offset - d, 0, this.max_scroll);
      this._offset = this._target_offset;
      this.apply_offset();
      this.sync_scrollbar();
    },
    on_pointer_up: (): void => this.end_drag(),
    on_pointer_cancel: (): void => this.end_drag(),
    on_wheel: (e: IPointingEvent): void => {
      if (!this.wheel_enabled) return;
      if (!this.node.visible || this.node.disabled) return;
      if (this._armed || this._dragging || this._sb_dragging) return;
      if (this.max_scroll <= 0) return;
      // 只有光标真正位于视口矩形内时才滚动（不含右侧滚动条）
      if (!this.pointer_in_node(e, this.node)) return;
      // 主方向增量优先，其次使用另一轴：
      // 例如横向列表可用普通鼠标的“垂直滚轮”滚动（Shift/触控板横滑时系统会把增量放到 deltaX/deltaY 其中之一）
      const dx = e.delta_x ?? 0;
      const dy = e.delta_y ?? 0;
      const d = this.is_col ? (dy || dx) : (dx || dy);
      if (!d) return;
      this.scroll_by(d * this.wheel_speed);
    },
  };
  protected end_drag(): void {
    if (this._dragging) this.callbacks.call('on_scroll_end', this);
    this._armed = false;
    this._dragging = false;
    this._sb_dragging = false;
  }

  protected sync_scrollbar(): void {
    // 轨道整体受控：无需滚动时整条隐藏，需要时再显示并同步 thumb
    const track = this.scrollbar_track;
    if (track) {
      const show = this.max_scroll > 0;
      if (track.self_visible !== show) track.set_visible(show);
      if (!show) return;
      const thumb = this.scrollbar_thumb;
      if (thumb) this.sync_thumb(thumb);
      return;
    }
    // 仅配置 thumb 的旧数据：轨道 = thumb.parent
    const thumb = this.scrollbar_thumb;
    if (thumb) {
      this.sync_thumb(thumb);
      return;
    }
    const sb = this.scrollbar;
    if (!sb) return;
    if (sb.min_value !== 0) sb.min_value = 0;
    if (sb.max_value !== 100) sb.max_value = 100;
    if (this._last_slider_factor == null) {
      this._last_slider_factor = sb.factor;
    } else if (sb.factor !== this._last_slider_factor) {
      this._last_slider_factor = sb.factor;
      this.factor = sb.factor;
    }
    const want = this.factor;
    if (Math.abs(sb.factor - want) > 1e-4) sb.factor = want;
    this._last_slider_factor = sb.factor;

    const sbt = sb.node;
    const slider_track = sbt.parent;
    if (!slider_track) return;
    const view = this.is_col ? this.node.h : this.node.w;
    const m = this.max_scroll;
    if (!(view > 0)) return;
    const track_len = this.is_col ? slider_track.h : slider_track.w;
    if (!(track_len > 0)) return;
    const content_len = view + m;
    const ratio = content_len > 0 ? view / content_len : 1;
    const min_len = Math.min(20, track_len);
    const len = Math.round(clamp(track_len * ratio, min_len, track_len));
    if (this.is_col) {
      if (sbt.h !== len) sbt.resize(sbt.w, len);
    } else {
      if (sbt.w !== len) sbt.resize(len, sbt.h);
    }
  }

  /**
   * 直接驱动滚动条 thumb：尺寸 = 轨道 × 视口/内容；位置随 factor（内容进度）。
   * 轨道 = thumb 的父节点；坐标系取各自 cross（thumb 居中与否都成立）。
   */
  protected sync_thumb(thumb: UINode): void {
    const track = thumb.parent;
    if (!track) return;
    const view = this.is_col ? this.node.h : this.node.w;
    const m = this.max_scroll;
    if (!(view > 0)) return;
    const track_len = this.is_col ? track.h : track.w;
    if (!(track_len > 0)) return;

    // 尺寸
    const content_len = view + m;
    const ratio = content_len > 0 ? clamp(view / content_len, 0, 1) : 1;
    const min_len = Math.min(20, track_len);
    const len = Math.round(clamp(track_len * ratio, min_len, track_len));
    if (this.is_col) {
      if (thumb.w !== track.w || thumb.h !== len) thumb.resize(track.w, len);
    } else {
      if (thumb.w !== len || thumb.h !== track.h) thumb.resize(len, track.h);
    }

    // 位置：thumb 顶端 = 轨道顶端 + 行程 × factor
    const travel = track_len - len;
    if (travel <= 0) return;
    const f = this.factor;
    const top = (this.is_col ? track.cross.top : track.cross.left) + travel * f;
    // 节点 pos（track 局部）= rect 顶端 - cross.axis
    const pos = top - (this.is_col ? thumb.cross.top : thumb.cross.left);
    if (this.is_col) {
      const y = round(pos);
      if (thumb.y !== y) thumb.y = y;
    } else {
      const x = round(pos);
      if (thumb.x !== x) thumb.x = x;
    }
  }
}
