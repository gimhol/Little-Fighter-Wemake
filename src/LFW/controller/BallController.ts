
import { ChaseStrategy, EMPTY_FRAME_INFO, FID, FrameBehavior, GK, UNSET_NUMBER, type IChaseInfo, type IFrameInfo } from "../defines";
import { ChaseLost } from "../defines/ChaseLost";
import type { Entity } from "../entity/Entity";
import { closer_one, manhattan_xz } from "../helper";
import { round_float as rf } from "../utils";
import { BaseController } from "./BaseController";
import type { ControllerResult } from "./ControllerResult";
import {
  ControllerKind,
  type IControllerSnapshot,
  type TControllerKind
} from "./IControllerSnapshot";
const { L, R, U, D, j, d } = GK
export class BallController extends BaseController {
  readonly __is_ball_ctrl__ = true;
  override readonly kind: TControllerKind = ControllerKind.Ball;
  chasing: Entity | null = null;
  chase_x: number = UNSET_NUMBER;
  chase_y: number = UNSET_NUMBER;
  chase_z: number = UNSET_NUMBER;
  frame: IFrameInfo = EMPTY_FRAME_INFO;
  gave_up = false;
  dir_x: number = 0;
  dir_y: number = 0;
  dir_z: number = 0;
  leave_dir: number = 0;

  override reset(player_id: string, entity: Entity): void {
    super.reset(player_id, entity);
    this.chasing = null;
    this.gave_up = false;
    this.dir_x = 0;
    this.dir_y = 0;
    this.dir_z = 0;
    this.leave_dir = 0;
    this.frame = EMPTY_FRAME_INFO;
    this.chase_x = UNSET_NUMBER;
    this.chase_y = UNSET_NUMBER;
    this.chase_z = UNSET_NUMBER;
  }

  set_chase_point(x: number, y: number, z: number) {
    this.chase_x = rf(x);
    this.chase_y = rf(y);
    this.chase_z = rf(z);
  }

  aim_at(e: Entity, oy: number = 0) {
    const { x, y, z } = e;
    this.set_chase_point(x, y + e.frame.height * oy, z);
  }

  update_lookup(me: number, entities: Entity[]): void {
    if (this.disabled) return;
    const { chase } = this.entity.frame;
    if (!chase) return;
    const { stratedy, oy = 0.5 } = chase;
    if (stratedy === ChaseStrategy.StopOnLost && this.gave_up) return;

    const current = this.chasing;
    const still_valid = this.should_chase(current) ? current : this.chasing = null;
    if (current && (stratedy === ChaseStrategy.UntilLost || (still_valid && stratedy === ChaseStrategy.StopOnLost))) {
      this.aim_at(current, oy);
      return;
    }
    if (current && stratedy === ChaseStrategy.StopOnLost) {
      this.gave_up = true;
      this.stop_chasing();
      return;
    }
    if (stratedy === ChaseStrategy.Default)
      this.chasing = null;

    const self = this.entity;
    const x0 = self.x;
    let i1 = me - 1;
    let i2 = me + 1;
    let found: Entity | null = null;
    let found_d = Infinity;

    let e: Entity | null = null;
    do {
      let l: Entity | undefined = entities[i1];
      let r: Entity | undefined = entities[i2];
      if (found) {
        if (l && x0 - l.x >= found_d) l = void 0;
        if (r && r.x - x0 >= found_d) r = void 0;
      }
      e = closer_one(self, l, r);
      if (!e) break;
      if (!e.ghosted && this.should_chase(e)) {
        const d = manhattan_xz(self, e);
        if (d < found_d) {
          found = e;
          found_d = d;
        }
      }
      if (l === e) --i1;
      if (r === e) ++i2;
    } while (e)

    if (!found) return;
    this.chasing = found;
    this.aim_at(found, oy);
  }

  should_chase(other: Entity | null): boolean {
    if (!other) return false;
    if (
      other.frame.id === FID.Gone ||
      other.frame.id === FID.None
    ) return false;
    const { chase } = this.entity.frame;
    if (!chase) return false;
    const { flag } = chase
    const target = other.get_flag(this.entity)
    return (target & flag) == target
  }

  override update(): ControllerResult {
    if (this.disabled) return this.result.clear();
    const { frame, facing, hp } = this.entity;
    const { chase, behavior } = frame;

    if (hp > 0 && this.frame != frame) {
      this.gave_up = false;
      if (this.frame.chase && !chase) {
        this.stop_chasing()
        this.set_chase_point(this.entity.x, this.entity.y, this.entity.z);
      }
    } else if (hp <= 0 && chase) {
      this.stop_chasing()
    }

    if (behavior === FrameBehavior.JohnBiscuitLeaving) {
      const p1 = this.entity;
      this.key_down(facing < 0 ? L : R).key_up(facing < 0 ? R : L, U, D);
      if (p1.y > 40) this.key_down(d).key_up(j);
      else if (p1.y < 40) this.key_down(j).key_up(d);
      else this.key_up(j, d);
    }
    if (chase) this.update_chasing(chase)
    this.frame = frame;
    return super.update();
  }
  update_chasing(chase: IChaseInfo) {
    const { chasing } = this;
    const { facing, hp } = this.entity;

    const me = this.entity;

    if (chasing) {
      const { oy = 0.5 } = chase;
      this.aim_at(chasing, oy);
    }

    if (this.chase_x == UNSET_NUMBER) this.chase_x = this.entity.x;
    if (this.chase_y == UNSET_NUMBER) this.chase_y = this.entity.y;
    if (this.chase_z == UNSET_NUMBER) this.chase_z = this.entity.z;

    if (hp > 0 && (this.chasing || (chase.lost & ChaseLost.Hover))) {
      const over_x = chase.overshoot?.x ?? 0;
      const over_y = chase.overshoot?.y ?? 0;
      const over_z = chase.overshoot?.z ?? 0;

      const dx = this.chase_x - me.x;
      this.dir_x = this.calc_dir(dx, over_x, this.dir_x);
      if (this.dir_x > 0) this.key_down(R).key_up(L)
      else if (this.dir_x < 0) this.key_down(L).key_up(R)
      else this.key_up(L, R)

      const dz = this.chase_z - me.z;
      this.dir_z = this.calc_dir(dz, over_z, this.dir_z);
      if (this.dir_z > 0) this.key_down(D).key_up(U)
      else if (this.dir_z < 0) this.key_down(U).key_up(D)
      else this.key_up(U, D)

      const dy = this.chase_y - me.y;
      this.dir_y = this.calc_dir(dy, over_y, this.dir_y);
      if (this.dir_y > 0) this.key_down(j).key_up(d)
      else if (this.dir_y < 0) this.key_down(d).key_up(j)
      else this.key_up(j, d)
    } else {
      if (!this.leave_dir)
        this.leave_dir = facing < 0 ? -1 : 1;
      if (this.leave_dir < 0) this.key_down(L).key_up(R, U, D)
      else this.key_down(R).key_up(L, U, D)

      const dy = this.chase_y - me.y;
      if (dy < 0) this.key_down(d).key_up(j)
      else if (dy > 0) this.key_down(j).key_up(d)
      else this.key_up(j, d)
    }
    this.chasing = chasing;
  }
  calc_dir(delta: number, over: number, prev: number): number {
    let dir = prev;
    if (!dir && delta) dir = delta > 0 ? 1 : -1;
    if (dir > 0 && delta < -over) dir = -1;
    else if (dir < 0 && delta > over) dir = 1;
    return dir;
  }

  /** 停止追击：清空追击实体，目标点保留 */
  stop_chasing() {
    this.dir_x = this.dir_y = this.dir_z = 0;
    this.chasing = null;
  }

  override to_snapshot(): IControllerSnapshot {
    const ret = super.to_snapshot();
    ret.ball = {
      chasing: this.chasing?.id || UNSET_NUMBER,
      chase_x: this.chase_x,
      chase_y: this.chase_y,
      chase_z: this.chase_z,
      frame: this.frame.id,
      gave_up: this.gave_up,
      dir_x: this.dir_x,
      dir_y: this.dir_y,
      dir_z: this.dir_z,
      leave_dir: this.leave_dir,
    }
    return ret;
  }
  override read_snapshot(s: IControllerSnapshot): this {
    super.read_snapshot(s);
    const b = s.ball;
    if (!b) return this;
    this.chasing = (b.chasing == UNSET_NUMBER ? null : this.world.find_entity(b.chasing) || null);
    this.chase_x = b.chase_x
    this.chase_y = b.chase_y
    this.chase_z = b.chase_z
    this.frame = this.entity.data.frames[b.frame] ?? EMPTY_FRAME_INFO;
    this.gave_up = b.gave_up;
    this.dir_x = b.dir_x;
    this.dir_y = b.dir_y;
    this.dir_z = b.dir_z;
    this.leave_dir = b.leave_dir;
    return this;
  }

  override write(view: DataView, offset: number): number {
    const base = super.write(view, offset);
    let at = offset + base;
    view.setUint32(at, this.chasing?.id ?? 0, true); at += 4;
    view.setFloat64(at, this.chase_x, true); at += 8;
    view.setFloat64(at, this.chase_y, true); at += 8;
    view.setFloat64(at, this.chase_z, true); at += 8;
    const frame_num = this.lfw.datas.frame_num(this.entity.data, this.frame);
    view.setUint16(at, frame_num < 0 ? 0xffff : frame_num, true); at += 2;
    view.setUint8(at, this.gave_up ? 1 : 0); at += 1;
    view.setFloat64(at, this.dir_x, true); at += 8;
    view.setFloat64(at, this.dir_y, true); at += 8;
    view.setFloat64(at, this.dir_z, true); at += 8;
    view.setFloat64(at, this.leave_dir, true); at += 8;
    return at - offset;
  }

  override read(view: DataView, offset: number): number {
    const base = super.read(view, offset);
    let at = offset + base;
    const chasing_id = view.getUint32(at, true); at += 4;
    this.chasing = chasing_id ? (this.world.find_entity(chasing_id) ?? null) : null;
    this.chase_x = view.getFloat64(at, true); at += 8;
    this.chase_y = view.getFloat64(at, true); at += 8;
    this.chase_z = view.getFloat64(at, true); at += 8;
    const frame_num = view.getUint16(at, true); at += 2;
    this.frame = frame_num === 0xffff
      ? EMPTY_FRAME_INFO
      : (this.lfw.datas.frame_at(this.entity.data, frame_num) ?? EMPTY_FRAME_INFO);
    this.gave_up = view.getUint8(at) !== 0; at += 1;
    this.dir_x = view.getFloat64(at, true); at += 8;
    this.dir_y = view.getFloat64(at, true); at += 8;
    this.dir_z = view.getFloat64(at, true); at += 8;
    this.leave_dir = view.getFloat64(at, true); at += 8;
    return at - offset;
  }
}