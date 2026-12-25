import type { LFW } from "@/LFW";
import { parse_rgba } from "@/LFW";
import type { IStyle } from "@/LFW/defines/IStyle";
import { wrap_text } from "@/LFW/utils/text/wrap_text";
import { max, round } from "@/LFW/utils";
import type { BufferGeometry } from "three";
import { CanvasTexture, DataTexture, LinearFilter, Mesh, RGBAFormat, UnsignedByteType } from "three";
import { MaterialFactory, MaterialKind, MeshFactory } from "../factory";
import { get_static_plane_geometry } from "../GeometryKeeper";
import { BLACK, TextMaterial } from "../materials";

const TEXT_GEOMETRY = get_static_plane_geometry(1, 1);

function make_text_texture(canvas: HTMLCanvasElement): CanvasTexture {
  const ret = new CanvasTexture(canvas);
  ret.minFilter = LinearFilter;
  ret.magFilter = LinearFilter;
  ret.generateMipmaps = false;
  return ret;
}

/** SDF 编码范围（纹理像素）：距离 ∈ [-SPREAD, +SPREAD] 映射到 0~255 */
const SDF_SPREAD = 16;

/** 两遍 chamfer 距离变换（近似欧氏距离，误差 <2%） */
function chamfer(seed: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e6;
  const D1 = 1;
  const D2 = 1.41421356;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = seed[i] ? 0 : INF;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let v = d[i];
      if (v === 0) continue;
      if (x > 0) v = Math.min(v, d[i - 1] + D1);
      if (y > 0) {
        v = Math.min(v, d[i - w] + D1);
        if (x > 0) v = Math.min(v, d[i - w - 1] + D2);
        if (x < w - 1) v = Math.min(v, d[i - w + 1] + D2);
      }
      d[i] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      let v = d[i];
      if (v === 0) continue;
      if (x < w - 1) v = Math.min(v, d[i + 1] + D1);
      if (y < h - 1) {
        v = Math.min(v, d[i + w] + D1);
        if (x < w - 1) v = Math.min(v, d[i + w + 1] + D2);
        if (x > 0) v = Math.min(v, d[i + w - 1] + D2);
      }
      d[i] = v;
    }
  }
  return d;
}

/**
 * 由画布 alpha 生成有符号距离场贴图。
 *
 * 编码：r 通道 = (0.5 + sd / (2 * SDF_SPREAD)) * 255，sd 单位是纹理像素，字形内部为负。
 * shader 里据此可以画任意宽度/颜色的真描边，且不需要重烘焙。
 */
function build_sdf_texture(ctx: CanvasRenderingContext2D, w: number, h: number, spread: number = SDF_SPREAD): DataTexture {
  const img = ctx.getImageData(0, 0, w, h).data;
  const inside = new Uint8Array(w * h);
  const outside = new Uint8Array(w * h);
  let any = false;
  for (let i = 0, n = w * h; i < n; i++) {
    const is_in = img[i * 4 + 3] >= 128 ? 1 : 0;
    inside[i] = is_in;
    outside[i] = is_in ? 0 : 1;
    if (is_in) any = true;
  }
  const data = new Uint8Array(w * h * 4);
  if (any) {
    const d_out = chamfer(inside, w, h);
    const d_in = chamfer(outside, w, h);
    for (let i = 0, n = w * h; i < n; i++) {
      const sd = inside[i] ? -d_in[i] : d_out[i];
      const v = Math.max(0, Math.min(255, Math.round(255 * (0.5 + sd / (2 * spread)))));
      data[i * 4] = v;
      data[i * 4 + 1] = v;
      data[i * 4 + 2] = v;
      data[i * 4 + 3] = 255;
    }
  }
  const tex = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType);
  tex.flipY = true;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}
const DEFAULT_FONT_SIZE = 9;
const DEFAULT_FONT = `${DEFAULT_FONT_SIZE}px Arial`;
const DEFAULT_SUPERSAMPLE = 2;
const MAX_SUPERSAMPLE = 8;

interface ITextLineInfo { x: number; y: number; t: string; w: number; h: number; }

function split_text_to_lines(text: string, ctx: CanvasRenderingContext2D, style: IStyle): [ITextLineInfo[], number, number] {
  let w = 0, h = 0;
  const { padding_l = 0, padding_r = 0, padding_t = 0, padding_b = 0 } = style;
  const wrap_width = style.wrap ? (style.wrap_width ?? 0) - padding_l - padding_r : 0;
  const line_scale = style.line_height && style.line_height > 0 ? style.line_height : 1;
  const final_lines: string[] = [];
  for (const src of text.split("\n")) {
    if (wrap_width > 0 && src) final_lines.push(...wrap_text(src, wrap_width, (s) => ctx.measureText(s).width));
    else final_lines.push(src);
  }
  const lines = final_lines.map<ITextLineInfo>((line, idx, arr) => {
    const t = idx === arr.length - 1 ? line : line + "\n";
    const { width, fontBoundingBoxAscent: a, fontBoundingBoxDescent: d } = ctx.measureText(t);
    const natural = a + d;
    const line_h = natural * line_scale;
    const ret = { x: 0, y: h + (line_h - natural) / 2 + a, t, w: width, h: natural };
    w = max(w, width);
    h += line_h;
    return ret;
  });
  w += padding_l + padding_r;
  h += padding_t + padding_b;
  if (style.text_align === "center") for (const l of lines) l.x = round((w - padding_l - padding_r) / 2);
  if (style.text_align === "right") for (const l of lines) l.x = round(w - padding_l - padding_r);
  return [lines, w, h];
}

function draw_underline(style: IStyle, ctx: CanvasRenderingContext2D, lines: ITextLineInfo[]) {
  const { underline_color, underline_width } = style;
  if (!underline_width) return;
  const { padding_l = 0, padding_t = 0 } = style;
  const align = style.text_align ?? 'left';
  ctx.strokeStyle = underline_color ?? style.fill_style ?? "white";
  ctx.lineWidth = underline_width;
  for (const { x, y, w } of lines) {
    let sx: number, ex: number;
    if (align === 'right') { sx = x - w; ex = x; }
    else if (align === 'center') { sx = x - w / 2; ex = x + w / 2; }
    else { sx = x; ex = x + w; }
    ctx.beginPath();
    ctx.moveTo(padding_l + sx, padding_t + y + underline_width + 1);
    ctx.lineTo(padding_l + ex, padding_t + y + underline_width + 1);
    ctx.stroke();
  }
}

function need_stroke(style: IStyle): boolean {
  if (!style.stroke_style) return false;
  if (!style.line_width || style.line_width < 0) return false;
  return !!parse_rgba(style.stroke_style)?.a;
}

function need_fill(style: IStyle): boolean {
  if (!style.fill_style) return true;
  return !!parse_rgba(style.fill_style)?.a;
}

function apply_text_style(style: IStyle, ctx: CanvasRenderingContext2D, s: number = 1) {
  ctx.font = style.font ?? DEFAULT_FONT;
  ctx.fillStyle = style.fill_style ?? "white";
  ctx.strokeStyle = style.stroke_style ?? "";
  ctx.lineWidth = style.line_width ?? 0;
  ctx.lineJoin = (style.line_join ?? "round") as CanvasLineJoin;
  ctx.lineCap = (style.line_cap ?? "round") as CanvasLineCap;
  if (style.miter_limit != null) ctx.miterLimit = style.miter_limit;
  ctx.textAlign = (style.text_align ?? "left") as CanvasTextAlign;
  ctx.shadowColor = style.shadow_color ?? "";
  ctx.shadowBlur = style.shadow_color ? (style.shadow_blur ?? 0) * s : 0;
  ctx.shadowOffsetX = style.shadow_color ? (style.shadow_offset_x ?? 0) * s : 0;
  ctx.shadowOffsetY = style.shadow_color ? (style.shadow_offset_y ?? 0) * s : 0;
  ctx.imageSmoothingEnabled = style.smoothing ?? false;
}

export class TextMesh extends Mesh<BufferGeometry, TextMaterial> {
  static get(): TextMesh {
    return MeshFactory.get('SmallText', TextMesh)
  }
  static KIND = 'SmallText'
  static create = () => new TextMesh()
  static reset = (inst: TextMesh) => inst.reset()

  protected _fillStyle: string = '';
  protected _strokeStyle: string = '';
  protected _has_stroke: boolean = false;
  protected _text: string = '';
  protected _canvas: HTMLCanvasElement;
  protected _ctx: CanvasRenderingContext2D;
  protected _texture: CanvasTexture;
  protected _style: IStyle = {};
  protected _style_version: number = 0;
  protected _baked_text: string = '';
  protected _baked_style_version: number = -1;
  protected _baked_scale: number = 0;
  protected _outline_width: number = 0;
  /** 文字逻辑尺寸（含 padding），用于 centering / 布局 */
  protected _text_w: number = 0;
  protected _text_h: number = 0;
  protected _lfw?: LFW;

  constructor() {
    const m = MaterialFactory.get(MaterialKind.Text, TextMaterial);
    super(TEXT_GEOMETRY, m);
    this._canvas = document.createElement('canvas');
    this._ctx = this._canvas.getContext('2d', { willReadFrequently: true })!;
    this._texture = make_text_texture(this._canvas);
    this.material.texture = this._texture;
  }

  reset(): void {
    this._text = '';
    this._fillStyle = '';
    this._strokeStyle = '';
    this._has_stroke = false;
    this._style = {};
    this._style_version = 0;
    this._baked_text = '';
    this._baked_style_version = -1;
    this._baked_scale = 0;
    this._outline_width = 0;
    this._text_w = 0;
    this._text_h = 0;
    this._lfw = void 0;
    this._texture.dispose();
    const canvas = document.createElement('canvas');
    this._canvas = canvas;
    this._ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    this._texture = make_text_texture(canvas);
    this.material.texture = this._texture;
    this.material.mixStrength = 0;
    this.material.mixColor = BLACK;
    this.material.outlineAlpha = 0;
    this.material.outlineWidth = 0;
    this.material.outlineColor = BLACK;
    this.material.sdf = void 0;
    this.material.useSdf = 0;
  }

  get text(): string { return this._text; }
  get text_w(): number { return this._text_w; }
  get text_h(): number { return this._text_h; }

  get outline_width(): number { return this._outline_width; }
  /**
   * 文字外描边宽度（逻辑单位）。
   *
   * shader 按纹理像素计算描边（texel = outlineWidth / textureSize），
   * 所以这里乘上超采样倍率，描边的视觉宽度才不随贴图分辨率变化。
   */
  set outline_width(v: number) {
    const nv = v || 0;
    if (this._outline_width === nv) return;
    this._outline_width = nv;
    // 贴图留白和 SDF 范围都取决于描边宽度，所以宽度变了必须重烘焙
    if (this._text) this._bake();
    else this.material.outlineWidth = nv * this._baked_scale;
  }



  
  /**
   * 文字贴图超采样倍率：让 1 个逻辑单位至少覆盖 1 个渲染像素。
   *
   * 逻辑单位 = 渲染像素 / 渲染缩放；固定倍率（原来 UI 文字 2、名字 4）在
   * 高分辨率或大窗口下会低于屏幕像素密度，贴图被放大 → 文字发虚。
   */
  protected _supersample(): number {
    const viewport = this._lfw?.viewport;
    const r = viewport ? Math.max(viewport.px_scale_x, viewport.px_scale_y) : 0;
    if (!(r > 0)) return DEFAULT_SUPERSAMPLE;
    return Math.min(MAX_SUPERSAMPLE, Math.max(1, Math.ceil(r)));
  }

  /** 渲染分辨率升高后重烘焙贴图（只升不降，避免尺寸变化时反复重绘） */
  ensure_resolution(): void {
    if (!this._text) return;
    if (this._supersample() <= this._baked_scale) return;
    this._bake();
  }

  get style(): IStyle { return this._style; }
  set style(v: IStyle) {
    this._style = v || {};
    this._style_version++;
    // 完整样式烘焙：颜色/描边已画入画布，关闭材质染色/描边
    if (Object.keys(this._style).length > 0) {
      this.material.mixStrength = 0;
      this.material.outlineAlpha = 0;
      this.material.outlineWidth = 0;
    }
    if (this._text) this._bake();
  }
  set_style(v: IStyle): this {
    this.style = v;
    return this;
  }

  get fillStyle() { return this._fillStyle }
  set fillStyle(v: string) {
    this._fillStyle = v
    this.material.mixStrength = v ? 1 : 0;
    this.material.mixColor = v ? v : BLACK
  }

  get strokeStyle() { return this._strokeStyle }
  set strokeStyle(v: string) {
    this._strokeStyle = v
    this._has_stroke = !!v;
    this.material.outlineAlpha = v ? 1 : 0;
    this.material.outlineColor = v ? v : BLACK;
    if (this._text) this._bake();
  }

  async set_text(lfw: LFW, text: string): Promise<this> {
    this._lfw = lfw;
    if (this._text === text && this._baked_text === text && this._baked_style_version === this._style_version) {
      // 文本没变，但渲染分辨率可能变高了（窗口放大 / 改渲染设置）→ 重烘焙
      this.ensure_resolution();
      return this;
    }
    this._text = text;
    this._bake();
    return this;
  }

  protected _bake(): void {
    this._draw_text();
    this.material.texture = this._texture;
    this._rebuild_sdf();
    this.material.needsUpdate = true;
  }

  /** 由当前画布 alpha 重建距离场（每次重烘焙贴图后调用；描边宽度/颜色变化不需要） */
  protected _rebuild_sdf(): void {
    const { _canvas, _ctx } = this;
    const w = _canvas.width;
    const h = _canvas.height;
    if (!w || !h || !this._text) {
      this.material.sdf = void 0;
      this.material.useSdf = 0;
      return;
    }
    const old = this.material.sdf;
    const outline_texels = Math.max(0, this.material.outlineWidth);
    const spread = Math.max(SDF_SPREAD, Math.ceil(outline_texels) + 4);
    this.material.sdf = build_sdf_texture(_ctx, w, h, spread);
    this.material.sdfSpread = spread;
    this.material.useSdf = 1;
    old?.dispose();
  }

  /**
   * 描边要在贴图里留出足够边距（逻辑单位），否则描边带会被画布边缘截断，
   * SDF 距离饱和后整块 quad 都会被当成描边（表现为一片纯色）。
   */
  protected _style_with_outline_padding(style: IStyle): IStyle {
    const need = this._outline_width > 0 ? this._outline_width + 1 : 0;
    if (need <= 0) return style;
    const pad = (v: number | undefined) => Math.max(v ?? 0, need);
    return {
      ...style,
      padding_l: pad(style.padding_l),
      padding_r: pad(style.padding_r),
      padding_t: pad(style.padding_t),
      padding_b: pad(style.padding_b),
    };
  }

  protected _draw_text(): void {    if (Object.keys(this._style).length > 0) {
      this._draw_styled();
    } else {
      this._draw_plain();
    }
  }

  /** 简单模式：白色文字 + 材质染色/描边（实体名字等） */
  protected _draw_plain(): void {
    const { _canvas, _ctx } = this;
    if (!this._text) {
      if (this._baked_text === '') return;
      this._baked_text = '';
      this._baked_style_version = this._style_version;
      this._baked_scale = 0;
      this._text_w = 0;
      this._text_h = 0;
      _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
      this._texture.needsUpdate = true;
      this.scale.set(1, 1, 1);
      return;
    }
    this._baked_text = this._text;
    this._baked_style_version = this._style_version;

    const s = Math.max(DEFAULT_SUPERSAMPLE, this._supersample());
    const font = `${DEFAULT_FONT_SIZE * s}px Arial`;
    _ctx.font = font;
    _ctx.textAlign = 'left';
    _ctx.textBaseline = 'alphabetic';
    _ctx.imageSmoothingEnabled = false;

    const metrics = _ctx.measureText(this._text);
    const tw = Math.max(1, Math.ceil(metrics.width));
    const th = Math.max(1, Math.ceil(metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent));
    this._text_w = tw / s;
    this._text_h = th / s;

    const stroke_w = this._has_stroke ? s : 0;
    const pad = stroke_w * 2;

    this.material.outlineWidth = stroke_w;
    const cw = tw + 2 * pad;
    const ch = th + 2 * pad;

    if (_canvas.width !== cw || _canvas.height !== ch) {
      _canvas.width = cw;
      _canvas.height = ch;
      this._texture.dispose();
      this._texture = make_text_texture(_canvas);
    }

    _ctx.font = font;
    _ctx.fillStyle = 'white';
    _ctx.textAlign = 'left';
    _ctx.textBaseline = 'top';
    _ctx.imageSmoothingEnabled = false;

    _ctx.clearRect(0, 0, cw, ch);
    _ctx.fillText(this._text, pad, pad);

    this.scale.x = cw / s;
    this.scale.y = ch / s;
    this._baked_scale = s;
    this._texture.needsUpdate = true;
  }

  /** 完整样式烘焙：font/多行/padding/超采样/对齐/阴影/下划线/填充/描边（UI 文本） */
  protected _draw_styled(): void {
    const { _canvas, _ctx } = this;
    const text = this._text;
    if (!text) {
      if (this._baked_text === '') return;
      this._baked_text = '';
      this._baked_style_version = this._style_version;
      this._baked_scale = 0;
      this._text_w = 0;
      this._text_h = 0;
      _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
      this._texture.needsUpdate = true;
      this.scale.set(1, 1, 1);
      return;
    }
    this._baked_text = text;
    this._baked_style_version = this._style_version;

    const style = this._style;
    const scale = Math.max(style.scale ?? 1, this._supersample());
    const draw_style = this._style_with_outline_padding(style);
    const { padding_l = 0, padding_t = 0 } = draw_style;

    _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
    apply_text_style(draw_style, _ctx, scale);

    const [lines, w, h] = split_text_to_lines(text, _ctx, draw_style);
    this._text_w = w;
    this._text_h = h;

    const cw = Math.max(1, Math.ceil(scale * w));
    const ch = Math.max(1, Math.ceil(scale * h));

    if (_canvas.width !== cw || _canvas.height !== ch) {
      _canvas.width = cw;
      _canvas.height = ch;
      this._texture.dispose();
      this._texture = make_text_texture(_canvas);
      // 画布尺寸变化会重置状态，需重新应用样式
      apply_text_style(draw_style, _ctx, scale);
    }

    _ctx.save();
    _ctx.scale(scale, scale);

    const fill = draw_style.fill_style ?? 'white';
    const nf = need_fill(draw_style);
    const ns = need_stroke(draw_style);

    if (nf || ns) {
      apply_text_style(draw_style, _ctx, scale);
      if (nf) _ctx.fillStyle = fill;
      for (const { x, y, t } of lines) {
        if (ns) _ctx.strokeText(t, padding_l + x, padding_t + y);
        if (nf) _ctx.fillText(t, padding_l + x, padding_t + y);
      }
      draw_underline(draw_style, _ctx, lines);
    }

    _ctx.restore();

    this.scale.x = cw / scale;
    this.scale.y = ch / scale;
    this._baked_scale = scale;
    this.material.outlineWidth = this._outline_width * scale;
    this._texture.needsUpdate = true;
  }
}

MeshFactory.register(TextMesh)
