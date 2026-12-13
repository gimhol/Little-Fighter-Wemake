import { StateEnum } from "../../../src/LFW/defines";
import type { IEntityData, IFrameInfo, IHitKeyMap, TNextFrame } from "../../../src/LFW/defines";

/**
 * 从下一帧数据里取"空手分支"的帧 id
 *
 * 角色帧的 `hit.a` / `key_down.a` 是按表达式排的候选列表（持武器、喝饮料…），
 * 机器人数据默认都是空手，所以取**没有表达式**的那条；都没有时退回最后一条。
 */
export function pick_empty_hand_next(next: TNextFrame | undefined): string | undefined {
  if (!next) return;
  const list = Array.isArray(next) ? next : [next];
  const item = list.find((v) => !v.expression) ?? list[list.length - 1];
  const id = item?.id;
  return Array.isArray(id) ? id[0] : id;
}

/** 从下一帧数据里取首个帧 id（沿 `next` 前进用） */
export function pick_next_frame_id(next: TNextFrame | undefined): string | undefined {
  if (!next) return;
  const first = Array.isArray(next) ? next[0] : next;
  const id = first?.id;
  return Array.isArray(id) ? id[0] : id;
}

/** 该帧是否已经带攻击判定 */
export function is_attack_frame(frame: IFrameInfo): boolean {
  return !!frame.itr?.some((v) => !!v.injury || v.dvx !== undefined);
}

/**
 * 找某个状态下按某键进入的招式首帧（空手分支）
 *
 * @param data 角色数据
 * @param state 状态，如 `StateEnum.Standing`
 * @param key 按键，如 `'a'`
 * @returns 招式首帧 id
 */
export function find_attack_entry(
  data: IEntityData,
  state: StateEnum,
  key: keyof IHitKeyMap = 'a',
): string | undefined {
  const frames = data.frames ?? {};
  for (const id of Object.keys(frames)) {
    const frame = frames[id];
    if (frame.state !== state) continue;
    const next = frame.hit?.[key] ?? frame.key_down?.[key];
    if (!next) continue;
    const entry = pick_empty_hand_next(next);
    if (entry) return entry;
  }
  return;
}

/** 沿 `next` 走一段招式帧 */
export function walk_attack_chain(
  data: IEntityData,
  entry: string | undefined,
  max_steps = 14,
): IFrameInfo[] {
  const frames = data.frames ?? {};
  const ret: IFrameInfo[] = [];
  const seen = new Set<string>();
  let id = entry;
  while (id && ret.length < max_steps && !seen.has(id)) {
    seen.add(id);
    const frame = frames[id];
    if (!frame) break;
    ret.push(frame);
    id = pick_next_frame_id(frame.next);
  }
  return ret;
}

/** 角色躯干判定框相对自身 x 的左右边界 */
export interface IBodyX {
  /** 左边界（相对 x，通常为负） */
  left: number;
  /** 右边界（相对 x） */
  right: number;
}

/** 取角色站立帧的躯干判定框（相对自身 x） */
export function get_body_x(data: IEntityData): IBodyX | undefined {
  const frames = data.frames ?? {};
  for (const id of Object.keys(frames)) {
    const frame = frames[id];
    if (frame.state !== 0) continue;
    const bdy = frame.bdy?.[0];
    if (!bdy) continue;
    const centerx = frame.centerx ?? 0;
    return {
      left: (bdy.x ?? 0) - centerx,
      right: (bdy.x ?? 0) + (bdy.w ?? 0) - centerx,
    };
  }
  return;
}

/** 招式判定框相对自身 x 的范围 */
export interface IAttackReachX {
  /** 招式首帧 id */
  entry?: string;
  /** 判定框最远边界（相对 x） */
  far: number;
  /** 判定框最近边界（相对 x） */
  near: number;
  /** 站立帧的躯干判定框 */
  body?: IBodyX;
  /** 首个判定帧自己的躯干判定框 */
  hitBody?: IBodyX;
  /**
   * 触发距离：判定框最远边界 - 躯干左边界
   *
   * 即"敌方贴着自己时，还能在多远处按攻击键打到"，对应 `w_atk_x`。
   */
  trigger: number;
}

/**
 * 测量一段招式（从 `entry` 起）的判定框范围
 *
 * 判定框换算按 `World.get_bounding`：
 * 面向右时 `left = x - centerx + itr.x`，所以相对自身 x 的范围就是
 * `itr.x - centerx` 到 `itr.x - centerx + itr.w`。
 */
export function measure_attack_reach_x(
  data: IEntityData,
  entry: string | undefined,
  max_steps = 14,
): IAttackReachX {
  const body = get_body_x(data);
  let far = -Infinity;
  let near = Infinity;
  let hitBody: IBodyX | undefined;
  for (const frame of walk_attack_chain(data, entry, max_steps)) {
    if (!frame.itr) continue;
    const centerx = frame.centerx ?? 0;
    for (const itr of frame.itr) {
      if (!itr.injury && itr.dvx === undefined) continue;
      if (!hitBody && frame.bdy?.[0]) {
        const b = frame.bdy[0];
        hitBody = { left: (b.x ?? 0) - centerx, right: (b.x ?? 0) + (b.w ?? 0) - centerx };
      }
      const left = (itr.x ?? 0) - centerx;
      far = Math.max(far, left + (itr.w ?? 0));
      near = Math.min(near, left);
    }
  }
  if (!isFinite(far)) return { entry, far: 0, near: 0, body, hitBody, trigger: 0 };
  return {
    entry,
    far,
    near,
    body,
    hitBody,
    trigger: body ? far - body.left : far,
  };
}

/**
 * 推算走攻触发距离 `w_atk_x`
 *
 * 取站立帧按攻击键进入的招式（空手分支），测判定框最远边界，
 * 再减掉自身躯干左边界（敌方身体挡在最前面的部分）。
 */
export function calc_standing_attack_x(
  data: IEntityData,
  max_steps = 14,
): IAttackReachX {
  const entry = find_attack_entry(data, StateEnum.Standing);
  return measure_attack_reach_x(data, entry, max_steps);
}

/**
 * 按引擎的 `SpeedMode.Default` 推进一帧速度
 *
 * - `dvx` 为正：速度只升不降（`current < target` 时取 `target`）；
 * - `dvx` 为负：速度直接翻转成负值（刹车/回退）；
 * - `dvx` 未定义：保持原速度。
 */
export function step_vx(vx: number, dvx: number | undefined, fvx_f: number): number {
  if (dvx === undefined) return vx;
  const target = dvx * fvx_f;
  if (target > 0 && vx < target) return target;
  if (target < 0 && vx > target) return target;
  return vx;
}

/** 冲刺攻击（d_atk_*）的推算结果 */
export interface IDashAttackX {
  /** 冲刺攻击首帧 id */
  entry?: string;
  /** 前摇位移（px）：按下攻击键到出现判定之间的前冲距离（可能为负 = 刹车） */
  windup: number;
  /** 判定生效帧累计的位移（px） */
  hit_move: number;
  /** 招式判定框范围 */
  reach: IAttackReachX;
  /** 冲刺攻击最小触发距离 `d_atk_min_x` */
  min: number;
  /** 冲刺攻击最大触发距离 `d_atk_max_x` */
  max: number;
}

/** 冲刺攻击推算参数 */
export interface IDashAttackXOpts {
  /** 帧 dvx 缩放系数（世界数据 fvx_f），缺省 0.5 */
  fvx_f?: number;

  /** 冲刺速度（世界数据 dash_distance * dash_x_f），缺省 15 * 0.5 */
  dash_vx?: number;
  /** 帧 dvy 缩放系数（世界数据 fvy_f），缺省 0.5 */
  fvy_f?: number;
  /** 重力（世界数据 gravity），缺省 0.4375 */
  gravity?: number;
  /** 判定生效帧位移的收缩系数（"适当减少"），缺省 0.5 */
  shrink?: number;
  /** 最多前进帧数，缺省 32 */
  max_steps?: number;
}

/**
 * 推算冲刺攻击的触发距离 `d_atk_min_x` / `d_atk_max_x`
 *
 * - `min` = 前摇位移（负值（刹车）按 0 处理）；
 * - `max` = (前摇位移 + 判定框超出该判定帧躯干前缘的距离 + **判定生效帧累计位移**) × shrink。
 *
 * 速度逐帧按 `step_vx` 推进（`dvx` 为负时会直接翻成负值，即刹车），
 * `shrink` 是"适当减少"的系数，缺省 0.5。
 */
export function calc_dash_attack_x(
  data: IEntityData,
  opts: IDashAttackXOpts = {},
): IDashAttackX {
  const {
    fvx_f = 0.5,

    dash_vx = 15 * 0.5,
    fvy_f = 0.5,
    gravity = 0.4375,
    shrink = 0.5,
    max_steps = 32
  } = opts;
  const entry = find_attack_entry(data, StateEnum.Dash);
  const reach = measure_attack_reach_x(data, entry, max_steps);
  const frames = data.frames ?? {};

  let vx = dash_vx;
  let windup = 0;
  let hit_move = 0;
  let id: string | undefined = entry;
  const seen = new Set<string>();
  while (id && seen.size < max_steps && !seen.has(id)) {
    seen.add(id);
    const frame = frames[id];
    if (!frame) break;
    vx = step_vx(vx, frame.dvx, fvx_f);
    let ticks = frame.wait > 0 ? frame.wait : 1;
    /** 竖直运动算出落地时间（跟 on_landing 无关，只看 dvy / fvy_f / gravity） */
    if ((frame.dvy ?? 0) > 0 && gravity > 0) {
      const vy0 = (frame.dvy ?? 0) * fvy_f;
      const land_ticks = (2 * vy0) / gravity;
      if (land_ticks < ticks) ticks = land_ticks;
    }
    const move = vx * ticks;
    if (is_attack_frame(frame)) hit_move += move;
    else if (!hit_move) windup += move;
    id = pick_next_frame_id(frame.next);
  }

  const body = reach.hitBody ?? reach.body;
  const reach_x = body ? reach.far - body.right : reach.far;
  return {
    entry,
    windup: Math.round(windup),
    hit_move: Math.round(hit_move),
    reach,
    min: Math.max(0, Math.round(windup)),
    max: Math.round(windup + reach_x + hit_move * shrink),
  };
}




/** 跑攻触发距离 `r_atk_x` 的推算结果 */
export interface IRunAttackX {
  /** 跑攻首帧 id */
  entry?: string;
  /** 前摇位移（px） */
  windup: number;
  /** 判定生效帧累计位移（px，时长按帧自带的 wait） */
  hit_move: number;
  /** 招式判定框范围 */
  reach: IAttackReachX;
  /** 跑攻触发距离 `r_atk_x` */
  x: number;
}

/** 跑攻触发距离推算参数 */
export interface IRunAttackXOpts {
  /** 帧 dvx 缩放系数（世界数据 fvx_f），缺省 0.5 */
  fvx_f?: number;
  /** 判定生效帧位移的收缩系数（"适当减少"），缺省 0.5 */
  shrink?: number;
  /** 最多前进帧数，缺省 32 */
  max_steps?: number;
}

/**
 * 推算跑攻触发距离 `r_atk_x`
 *
 * 和 `calc_dash_attack_x` 同一套道理，区别只是判定生效帧的时长**直接取帧的 `wait`**
 * （跑攻在地面上，没有落地截断）：
 *
 * ```
 * r_atk_x = (前摇位移 + (判定框 far − 判定帧躯干 body.right) + 判定帧累计位移) × shrink
 * ```
 */
export function calc_run_attack_x(
  data: IEntityData,
  opts: IRunAttackXOpts = {},
): IRunAttackX {
  const { fvx_f = 0.5, shrink = 0.5, max_steps = 32 } = opts;
  const entry = find_attack_entry(data, StateEnum.Running);
  const reach = measure_attack_reach_x(data, entry, max_steps);
  const frames = data.frames ?? {};

  let vx = 0;
  for (const id of Object.keys(frames)) {
    if (!/^running/.test(id)) continue;
    const dvx = frames[id]?.dvx;
    if (dvx) vx = Math.max(vx, Math.abs(dvx) * fvx_f);
  }

  let windup = 0;
  let hit_move = 0;
  let id: string | undefined = entry;
  const seen = new Set<string>();
  while (id && seen.size < max_steps && !seen.has(id)) {
    seen.add(id);
    const frame = frames[id];
    if (!frame) break;
    vx = step_vx(vx, frame.dvx, fvx_f);
    const move = vx * (frame.wait > 0 ? frame.wait : 1);
    if (is_attack_frame(frame)) hit_move += move;
    else if (!hit_move) windup += move;
    else break;
    id = pick_next_frame_id(frame.next);
  }

  const body = reach.hitBody ?? reach.body;
  const reach_x = body ? reach.far - body.right : reach.far;
  return {
    entry,
    windup: Math.round(windup),
    hit_move: Math.round(hit_move),
    reach,
    x: Math.round(windup + reach_x + hit_move * shrink),
  };
}

