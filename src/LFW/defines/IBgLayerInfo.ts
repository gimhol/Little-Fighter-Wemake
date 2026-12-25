import { todo, fields, flt, int, obj, str } from "../fields";
import { vec3_new as vec3_new, type IVec3 } from "./IModelInfo";
import { make_schema } from "../utils/schema";

const vec3_fields = fields<IVec3>({
  x: flt("X"),
  y: flt("Y"),
  z: flt("Z"),
});

export interface IBgLayerInfo {
  /** 预留的 */
  id?: string;

  /** 预留的 */
  name?: string;

  /**
   * 图层图片资源路径（必填）
   * 
   * Layer image resource path (required).
   * 
   * 支持倍数图：无 ! 时按 @4x.webp → @4x.png → @3x → @2x → 原路径 顺序自动选择可用版本
   * 
   * Scale variants: without '!', tries @4x.webp → @4x.png → @3x → @2x → original path in order
   * 
   * 以 ! 开头 = 精确匹配：只使用该路径本身，不做 @Nx/格式回退查找
   * 
   * '!' prefix = exact match: use this path as-is, skip @Nx/format fallback resolution
   * 
   * 需固定倍数图时：路径直接写 xxx@4x.png 并加 ! 前缀
   * 
   * To pin a scale: write it explicitly (e.g. xxx@4x.png) with a '!' prefix
   */
  file?: string;

  /**
   * 绝对定位开关（非 0 时不随相机移动）
   * 
   * Absolute positioning flag (non-zero = does not follow camera).
   */
  absolute?: number;

  /**
   * Layer的颜色（可选）
   * 当file存在时，此值无效
   */
  color?: number | string;

  /**
   * 图层不透明度（可选，0~1，默认 1）
   * 1 = 完全不透明；作用于整层
   */
  opacity?: number;

  width: number;
  height: number;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;

  depth?: number;

  /**
   * 目标显示宽度（可选，仅图层带图时生效）
   * - 缺省 = 图片自身显示尺寸
   * - 未开 uv_loop：整图缩放/拉伸到该尺寸
   * - 开 uv_loop：目标尺寸超过原图尺寸的轴按 UV 循环平铺，未超过则缩放铺满
   */
  dw?: number;
  /** 目标显示高度（可选，同上） */
  dh?: number;
  width_percent?: number;
  center?: number;
  /**
   * UV 平铺循环开关（非 0 = 目标超出原图尺寸时循环平铺，而非拉伸）
   */
  uv_loop?: number;

  /** 
   * x轴循环布置间隔距离
   */
  loop?: number;
  /** 循环周期帧数（总帧数），now = count % cc */
  cc?: number;
  /** 循环内开始显示帧（含），now >= c1 时可见 */
  c1?: number;
  /** 循环内结束显示帧（含），now <= c2 时可见 */
  c2?: number;

  /** UV偏移动画，横轴(像素/秒) */
  offsetAnimX?: number;
  /** UV偏移动画，纵轴(像素/秒) */
  offsetAnimY?: number;

  /**
   * 3D 模型资源路径（glb / gltf）。
   *
   * 与 `file` 二选一：设置本字段时该层按 3D 模型渲染。
   * 也可以直接把 glb / gltf 路径写在 `file` 中，此时同样按模型层处理。
   */
  model?: string;

  /**
   * 模型缩放（缺省 1, 1, 1）。
   *
   * 单位与图层坐标一致；glTF 常用米制单位，地图使用像素，通常需要显式缩放。
   */
  scale?: IVec3;

  /** 模型旋转（欧拉角，弧度，缺省 0；three.js 默认 XYZ 顺序） */
  rotation?: IVec3;

  /**
   * 要播放的 glTF 动画片段名。
   *
   * - 缺省：只在模型加载后显示静态姿态
   * - `"*"`：自动播放模型中的第一个动画片段
   */
  anim?: string;
  /** 动画是否循环（非 0 循环，缺省 1） */
  anim_loop?: number;
  /** 动画速度倍率（缺省 1） */
  anim_speed?: number;
  /** 是否倒放（非 0 倒放，缺省 0） */
  anim_reverse?: number;

  layer_index?: number;
  loop_index?: number;
}
export function bg_layer_info_new(): IBgLayerInfo {
  return {
    width: 0,
    height: 0,
    x: 0,
    y: 0,
    z: 0,
    w: 0,
    h: 0
  }
}

export const bg_layer_info_fields = fields<IBgLayerInfo>({
  id: str("预留ID"),
  name: str("预留名称"),
  file: str("文件"),
  absolute: int("绝对"),
  color: todo,
  opacity: flt("不透明度"),
  width: int("宽度"),
  height: int("高度"),
  x: int("X"),
  y: int("Y"),
  z: int("Z"),
  w: int("W"),
  h: int("H"),
  depth: flt("深度"),
  dw: flt("目标显示宽"),
  dh: flt("目标显示高"),
  width_percent: flt("目标宽度百分比"),
  center: int("居中"),
  uv_loop: int("UV循环"),
  loop: int("循环间隔"),
  cc: int("CC"),
  c1: int("C1"),
  c2: int("C2"),
  offsetAnimX: flt("UV动画X"),
  offsetAnimY: flt("UV动画Y"),
  model: str("模型"),
  scale: obj("模型缩放", { nullable: true, fields: vec3_fields, init: vec3_new }),
  rotation: obj("模型旋转(弧度)", { nullable: true, fields: vec3_fields, init: vec3_new }),
  anim: str("模型动画片段"),
  anim_loop: int("模型动画循环"),
  anim_speed: flt("模型动画速度"),
  anim_reverse: int("模型动画倒放"),
  layer_index: int('__layer_index', { nullable: true }),
  loop_index: int('__loop_index', { nullable: true }),
})
export const Schema_IBgLayerInfo = make_schema<IBgLayerInfo>({
  key: "IBgLayerInfo",
  type: "object",
  properties: {
    id: { type: 'string', nullable: true },
    name: { type: 'string', nullable: true },
    file: { type: 'string', nullable: true },
    absolute: { type: 'number', nullable: true },
    color: { type: 'string', nullable: true },
    opacity: { type: 'number', nullable: true },
    width: { type: 'number' },
    height: { type: 'number' },
    x: { type: 'number' },
    y: { type: 'number' },
    z: { type: 'number' },
    w: { type: 'number' },
    h: { type: 'number' },
    depth: { type: 'number', nullable: true },
    dw: { type: 'number', nullable: true },
    dh: { type: 'number', nullable: true },
    width_percent: { type: 'number', nullable: true },
    center: { type: 'number', nullable: true },
    uv_loop: { type: 'number', nullable: true },
    loop: { type: 'number', nullable: true },
    cc: { type: 'number', nullable: true },
    c1: { type: 'number', nullable: true },
    c2: { type: 'number', nullable: true },
    offsetAnimX: { type: 'number', nullable: true },
    offsetAnimY: { type: 'number', nullable: true },
    model: { type: 'string', nullable: true },
    scale: {
      type: 'object',
      nullable: true,
      properties: {
        x: { type: 'number', nullable: true },
        y: { type: 'number', nullable: true },
        z: { type: 'number', nullable: true },
      },
    },
    rotation: {
      type: 'object',
      nullable: true,
      properties: {
        x: { type: 'number', nullable: true },
        y: { type: 'number', nullable: true },
        z: { type: 'number', nullable: true },
      },
    },
    anim: { type: 'string', nullable: true },
    anim_loop: { type: 'number', nullable: true },
    anim_speed: { type: 'number', nullable: true },
    anim_reverse: { type: 'number', nullable: true },
    layer_index: { type: 'number', nullable: true },
    loop_index: { type: 'number', nullable: true },
  },
});

const MODEL_FILE_RE = /\.(?:glb|gltf)$/i;

/** 去掉模型路径的 `!`（精确）/ `?`（模糊）前缀 */
export function strip_model_path_prefix(path: string): string {
  return path.startsWith("!") || path.startsWith("?") ? path.slice(1) : path;
}

/** 路径是否为 glb / gltf（忽略 `!` / `?` 前缀，大小写不敏感） */
export function is_bg_model_file(file: string | undefined): boolean {
  if (!file) return false;
  return MODEL_FILE_RE.test(strip_model_path_prefix(file.trim()));
}

/**
 * 取图层的 3D 模型路径：显式 `model` 优先，否则当 `file` 是 glb / gltf 时使用它。
 *
 * 返回值保留原始的 `!` / `?` 前缀，由渲染层解析。
 */
export function bg_layer_model_path(info: Pick<IBgLayerInfo, "model" | "file">): string | undefined {
  const model = info.model?.trim();
  if (model) return model;
  const file = info.file?.trim();
  if (file && is_bg_model_file(file)) return file;
  return void 0;
}
