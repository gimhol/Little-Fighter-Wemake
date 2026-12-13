import type { IEntityData } from "../../../src/LFW/defines";
import { is_attack_frame, pick_empty_hand_next, pick_next_frame_id, step_vx } from "./calc_attack_reach_x";

/** 跑攻前摇位移的推算参数 */
export interface IRunAttackWindupOpts {
  /**
   * 帧 `dvx` 的缩放系数
   *
   * 对应世界数据 `fvx_f`，缺省 `0.5`
   */
  fvx_f?: number;
  /** 最多向前走多少帧，防止数据成环导致死循环，缺省 12 */
  max_steps?: number;
}

/** 跑攻前摇位移的推算结果 */
export interface IRunAttackWindup {
  /** 跑攻首帧 id（`running_*` 帧的 `hit.a` 指向的帧，空手那条分支） */
  entry?: string;
  /** 前摇期间累计的向前位移（px） */
  dx: number;
  /** 走过的帧摘要，形如 `85:6:-`（id:wait:dvx） */
  walk: string[];
}

/** 从下一帧数据中取空手分支的帧 id（没有表达式的那条） */
/**
 * 推算一个角色的跑攻前摇位移
 *
 * 跑攻的触发距离 = 跑攻判定框能打到的距离 + 前摇期间的向前位移，
 * 后者本函数这样算：
 *
 * 1. 取 `running_*` 帧 `hit.a` 里**没有表达式**的那条分支（空手时走的分支），
 *    得到跑攻首帧；
 * 2. 初始速度取 `running_*` 帧的 `|dvx| * fvx_f`（跑动速度）；
 * 3. 从首帧沿 `next` 走，直到遇到第一个带攻击判定的帧为止；
 * 4. 每帧速度取 `max(当前速度, |dvx| * fvx_f)`，位移累加 `速度 * wait`。
 *
 * @param data 角色数据
 * @param opts 推算参数
 * @returns 首帧 id、累计位移、走过的帧摘要
 */
export function calc_run_attack_windup_x(
  data: IEntityData,
  opts: IRunAttackWindupOpts = {},
): IRunAttackWindup {
  const { fvx_f = 0.5, max_steps = 12 } = opts;
  const frames = data.frames ?? {};
  const running_ids = Object.keys(frames).filter((id) => /^running/.test(id));

  let entry: string | undefined;
  for (const id of running_ids) {
    const hit_a = frames[id]?.hit?.a;
    if (!hit_a) continue;
    entry = pick_empty_hand_next(hit_a);
    if (entry) break;
  }
  if (!entry) return { dx: 0, walk: [] };

  let vx = 0;
  for (const id of running_ids) {
    const dvx = frames[id]?.dvx;
    if (dvx) vx = Math.max(vx, Math.abs(dvx) * fvx_f);
  }

  let dx = 0;
  let id: string | undefined = entry;
  const walk: string[] = [];
  for (let i = 0; id && i < max_steps; ++i) {
    const frame = frames[id];
    if (!frame) break;
    walk.push(`${id}:${frame.wait ?? 0}:${frame.dvx ?? '-'}`);
    if (is_attack_frame(frame)) break;
    vx = step_vx(vx, frame.dvx, fvx_f);
    dx += vx * (frame.wait > 0 ? frame.wait : 1);
    id = pick_next_frame_id(frame.next);
  }
  return { entry, dx: Math.round(dx), walk };
}


