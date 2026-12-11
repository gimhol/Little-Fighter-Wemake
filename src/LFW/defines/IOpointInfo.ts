import { todo, fields, flt, int, str } from "../fields";
import type { FacingFlag } from "./FacingFlag";
import type { TNextFrame } from "./INextFrame";
import type { IOpointMulti } from "./IOpointMulti";
import type { IQubePair } from "./IQubePair";
import { OpointKind } from "./OpointKind";
import { OpointMultiEnum } from "./OpointMultiEnum";
import { OpointSpreading } from "./OpointSpreading";
export type __KEEP_FacingFlag = FacingFlag;

export interface IOpointInfo {
  /**
   * opoint ID（用于引用 / 标识）
   *
   * @type {?string}
   */
  id?: string;

  /**
   * opoint 名称（可读名）
   *
   * @type {?string}
   */
  name?: string;

  /**
   *
   * @type {number}
   * @memberof IOpointInfo
   * @see {OpointKind}
   */
  kind: number | OpointKind;

  /**
   * 实体数据ID
   *
   * @type {string | string[]}
   */
  oid: string | string[];

  /**
   * 实体产生的X坐标（相对frame矩形左上角）
   * @type {number}
   */
  x: number;

  /**
   * 实体产生的Y坐标（相对frame矩形左上角）
   * @type {number}
   */
  y: number;

  z?: number;

  pos_type?: number;


  /**
   * 用于：
   * * [X] LF2
   * * [X] WEMAKE
   *
   * 生成物体处于哪一帧
   *
   * - 在原版中：
   *    - action仅仅是个数字，指向某个帧.
   *
   * - 在WEMAKE中：
   *    - action是INextFrame(或多个INextFrame)
   *
   * @type {TNextFrame}
   */
  action: TNextFrame;

  /**
   * 发射初速度X
   */
  dvx?: number;

  /**
   * 发射初速度Y
   */
  dvy?: number;

  /**
   * 发射初速度Z
   */
  dvz?: number;

  /**
   * 用于：
   * * [ ] LF2
   * * [X] WEMAKE
   *
   * 生成数量。
   *
   * - 在原版中：
   *    - 生成物体的数量是通过facing实现的，facing的十位数以上为数量（数量=facing整除10）
   *    - 个位数为方向，0表示与发射者朝向相同，1表示与发射者朝向相反
   *
   * - 在WEMAKE中：
   *    - multi即代表生成数量，默认为1，若小于1，则什么都不会生成。
   *    - 生成物的朝向见通过action的facing决定
   *
   * @see {FacingFlag}
   * @type {?number}
   */
  multi?: number | IOpointMulti;

  /**
   * 最大血量
   * 将覆盖原实体的最大血量
   */
  max_hp?: number;
  hp_r?: number;
  /**
   * 生成后的血量
   * 将覆盖原实体的血量
   */
  hp?: number;

  /**
   * 生成后的最大蓝量
   * 将覆盖原实体的最大蓝量
   */
  max_mp?: number;

  /**
   * 生成后的蓝量
   * 将覆盖原实体的蓝量
   */
  mp?: number;

  /**
   * 按着上或下时，生成物被额外赋予的初速度Z
   */
  speedz?: number;

  /**
   * 用于：
   * * [ ] LF2
   * * [X] WEMAKE
   *
   * 扩散模式
   *
   * 当multi大于1，扩散模式生效。
   * @see OpointSpreading
   */
  spreading?: number | OpointSpreading;

  /**
   * 
   */
  ghost?: number;

  interval?: number;
  interval_id?: string;
  interval_mode?: number;
  motionless?: number;

  unimportant?: number;
  delay?: number;


  /* 从发射者继承多少速度 */
  inherit_speed_x?: number;
  inherit_speed_y?: number;
  inherit_speed_z?: number;

  /**
   * 生成位置的X表达式（覆盖x）
   *
   * 运行时编译为 `__gen_x`
   *
   * 变量：
   * * `w`/`h`：发射者当前帧宽/高
   * * `cx`/`cy`：发射者当前帧中心
   *
   * 函数：
   * * `rand(min, max)`
   * * `pick(a, b, ...)`
   * * `bag(a, b, ...)`（摸牌：抽完前不重复，补牌时排除刚抽中的值）
   * * `flip()`（等价于 `pick(-1, 1)`）
   * * `round(x)`
   *
   * 例：`rand(-w/6, w/6)`、`round(cx / 2)`
   */
  gen_x?: string;

  /**
   * 生成位置的Y表达式（覆盖y），语法见 {@link gen_x}
   */
  gen_y?: string;

  /**
   * 生成位置的Z表达式（覆盖z），语法见 {@link gen_x}
   */
  gen_z?: string;

  /**
   * 发射初速度X表达式（覆盖dvx），语法见 {@link gen_x}
   */
  gen_dvx?: string;

  /**
   * 发射初速度Y表达式（覆盖dvy），语法见 {@link gen_x}
   */
  gen_dvy?: string;

  /**
   * 发射初速度Z表达式（覆盖dvz），语法见 {@link gen_x}
   */
  gen_dvz?: string;

  /**
   * 扩散值X表达式（`spreading` 模式下使用），语法见 {@link gen_x}
   */
  gen_spread_x?: string;

  /**
   * 扩散值Y表达式（`spreading` 模式下使用），语法见 {@link gen_x}
   */
  gen_spread_y?: string;

  /**
   * 扩散值Z表达式（`spreading` 模式下使用），语法见 {@link gen_x}
   */
  gen_spread_z?: string;


  __indicator_info?: IQubePair;
  /** 运行时生成 */
  __gen_spread_x?: { get(emitter: unknown): number };
  /** 运行时生成 */
  __gen_spread_y?: { get(emitter: unknown): number };
  /** 运行时生成 */
  __gen_spread_z?: { get(emitter: unknown): number };

  __gen_dvx?: { get(emitter: unknown): number };
  __gen_dvy?: { get(emitter: unknown): number };
  __gen_dvz?: { get(emitter: unknown): number };

  __gen_x?: { get(emitter: unknown): number };
  __gen_y?: { get(emitter: unknown): number };
  __gen_z?: { get(emitter: unknown): number };
}

export const ALL_OPOINT_KIND = Object.values(OpointKind).filter(v => typeof v === 'number') as number[];
export const ALL_OPOINT_SPREADING = Object.values(OpointSpreading).filter(v => typeof v === 'number') as number[];
export const ALL_OPOINT_MULTI_ENUM = Object.values(OpointMultiEnum).filter(v => typeof v === 'number') as number[];

export function opoint_info_new(): IOpointInfo {
  return {
    kind: OpointKind.Normal,
    x: 0,
    y: 0,
    oid: "",
    action: { id: "" },
  };
}

export const opoint_info_fields = fields<IOpointInfo>({
  id: int('ID'),
  name: int('名称'),
  kind: int("类型", {
    options: ALL_OPOINT_KIND.map(v => ({
      value: v,
      label: OpointKind[v],
    })),
  }),
  x: int("X"),
  y: int("Y"),
  pos_type: todo,
  z: int("Z"),
  oid: str("实体数据ID"),
  action: todo,
  dvx: flt("初速度X"),
  dvy: flt("初速度Y"),
  dvz: flt("初速度Z"),
  multi: todo,
  max_hp: int("最大血量"),
  hp_r: int("hp_r"),
  hp: int("血量"),
  max_mp: int("最大蓝量"),
  mp: int("蓝量"),
  speedz: flt("额外初速度Z"),
  spreading: int("扩散模式", {
    options: ALL_OPOINT_SPREADING.map(v => ({
      value: v,
      label: OpointSpreading[v],
    })),
  }),
  ghost: int("ghost"),
  interval: int("间隔帧数"),
  interval_id: str("间隔ID"),
  interval_mode: int("间隔模式", {
    options: [
      { value: 0, label: "模式0" },
      { value: 1, label: "模式1" },
    ],
  }),
  motionless: int("停顿值"),
  unimportant: int("不重要标记"),
  delay: int("延迟帧数"),
  inherit_speed_x: flt("继承速度X"),
  inherit_speed_y: flt("继承速度Y"),
  inherit_speed_z: flt("继承速度Z"),
  gen_x: str("生成X表达式"),
  gen_y: str("生成Y表达式"),
  gen_z: str("生成Z表达式"),
  gen_dvx: str("生成初速X表达式"),
  gen_dvy: str("生成初速Y表达式"),
  gen_dvz: str("生成初速Z表达式"),
  gen_spread_x: str("扩散X表达式"),
  gen_spread_y: str("扩散Y表达式"),
  gen_spread_z: str("扩散Z表达式"),


  __gen_spread_x: todo,
  __gen_spread_y: todo,
  __gen_spread_z: todo,
  __indicator_info: todo,
  __gen_x: todo,
  __gen_y: todo,
  __gen_z: todo,
  __gen_dvx: todo,
  __gen_dvy: todo,
  __gen_dvz: todo,
})
