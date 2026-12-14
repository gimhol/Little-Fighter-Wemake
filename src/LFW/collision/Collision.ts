import type { LFW } from "../LFW";
import type { World } from "../World";
import { Buff_GroupAttack } from "../buff/Buff_GroupAttack";
import { is_bot_ctrl } from "../entity/type_check";
import { ENTITY_PRIORITY_MAP, HitFlag, ItrKind, StateEnum, type IBdyInfo, type IBounding, type IFrameInfo, type IItrInfo, } from "../defines";
import { Ditto } from "../ditto";
import type { Entity } from "../entity";
import { abs, max } from "../utils/math/base";
import { collisions_keeper } from "./CollisionKeeper";
import type { ICollisionSnapshot } from "./ICollisionSnapshot";
import type { ByteWriter } from "../utils/ByteWriter";
import type { ByteReader } from "../utils/ByteReader";

export interface ICollisionInits {
  /**
   * 攻击方
   *
   * @type {Entity}
   * @memberof Collision
   */
  attacker: Entity;

  /**
   * 被攻击方
   *
   * @type {Entity}
   * @memberof Collision
   */
  victim: Entity;

  /**
   * 攻击方的itr
   *
   * @type {IItrInfo}
   * @memberof Collision
   */
  itr: Readonly<IItrInfo>;

  /**
   * 被攻击方的bdy
   *
   * @type {IBdyInfo}
   * @memberof Collision
   */
  bdy: Readonly<IBdyInfo>;

  /**
   * 攻击方的frame
   *
   * @type {IFrameInfo}
   * @memberof Collision
   */
  aframe: Readonly<IFrameInfo>;

  /**
   * 被攻击方的frame
   *
   * @type {IFrameInfo}
   * @memberof Collision
   */
  bframe: Readonly<IFrameInfo>;
  itr_index: number;
  bdy_index: number;
}

export interface ICollisionFunc {
  (collision: Collision): void
}
export interface Collision extends ICollisionInits, ICollisionSnapshot {
  id: number;
  lfw: LFW;
  world: World;
  aid: number;
  vid: number;
  attacker: Entity;
  victim: Entity;
  itr: Readonly<IItrInfo>;
  bdy: Readonly<IBdyInfo>;
  aframe: Readonly<IFrameInfo>;
  bframe: Readonly<IFrameInfo>;

  /**
   * 攻击方判定框
   *
   * @type {IBounding}
   * @memberof Collision
   */
  a_cube: Readonly<IBounding>;

  /**
   * 被攻击方的判定框
   *
   * @type {IBounding}
   * @memberof Collision
   */
  b_cube: Readonly<IBounding>;
  ax: number;
  ay: number;
  az: number;
  vx: number;
  vy: number;
  vz: number;
  dx: number;
  dy: number;
  dz: number;
  m_distance: number;
  adata_id: string;
  vdata_id: string;
  aframe_id: string;
  bframe_id: string;
  itr_index: number;
  bdy_index: number;
  priority: number;

  handlers: ICollisionFunc[];
  injury: number | null;
  injury_r: number | null;
  real_injury: number | null;
  real_injury_r: number | null;
  rest: number;
  mutual?: boolean;
}

export function collision_new(o: Readonly<ICollisionInits>): Collision {
  let { itr, itr_index } = o;
  const { attacker: a, victim: v, aframe, bframe, bdy, bdy_index } = o;
  const world = a.world;
  const ax = a.x;
  const ay = a.y;
  const az = a.z;
  const vx = v.x;
  const vy = v.y;
  const vz = v.z;
  const dx = vx - ax;
  const dy = vy - ay;
  const dz = vz - az;
  const a_cube = world.get_bounding(a, aframe, itr);
  const b_cube = world.get_bounding(v, bframe, bdy);

  do {
    if (o.itr.kind !== ItrKind.WeaponSwing) break;
    const prefab_id = a.bearer?.frame.wpoint?.attacking;
    if (!prefab_id) { itr_index = -1; break; }
    const itr_prefab = a.data.itr_prefabs?.[prefab_id];
    if (!itr_prefab) { itr_index = -1; break; }
    itr = { ...o.itr, ...itr_prefab };
     
  } while (0);

  let rest = 0;
  const { min_vrest, vrest_offset, itr_arest } = a.world.dataset;
  if (!itr.arest && itr.vrest) {
    rest = max(min_vrest, itr.vrest + vrest_offset)
  } else if (itr.kind === ItrKind.Normal && a.marks.has(Buff_GroupAttack.KIND)) {
    rest = max(min_vrest, (itr.arest || itr_arest) + vrest_offset)
  }
  const c: Partial<Collision> = a.world.collision_store.acquire_shell()
  c.id = rest ? a.lfw.new_id : a.id;
  c.uid = a.lfw.new_id;
  c.lfw = a.lfw;
  c.world = a.world;
  c.aid = a.id;
  c.vid = v.id;
  c.attacker = a;
  c.victim = v;
  c.itr = itr;
  c.bdy = bdy;
  c.aframe = aframe;
  c.bframe = bframe;
  c.ax = ax;
  c.ay = ay;
  c.az = az;
  c.vx = vx;
  c.vy = vy;
  c.vz = vz;
  c.dx = dx;
  c.dy = dy;
  c.dz = dz;
  c.adata_id = a.data.id;
  c.vdata_id = v.data.id;
  c.aframe_id = aframe.id;
  c.bframe_id = bframe.id;
  c.itr_index = itr_index;
  c.bdy_index = bdy_index;
  c.m_distance = abs(dx) + abs(dy) + abs(dz);
  c.a_cube = a_cube
  c.b_cube = b_cube
  c.rest = rest;
  if (c.handlers) c.handlers.length = 0;
  else c.handlers = [];
  c.priority = ENTITY_PRIORITY_MAP[a.data.type];
  c.injury = null;
  c.injury_r = null;
  c.real_injury = null;
  c.real_injury_r = null;
  c.mutual = false;
  return c as Collision; // 虽然有个as.... 但是...
}

const inits: ICollisionInits = {} as ICollisionInits
export function collision_copy(src: Collision, dst: Collision): void {
  dst.id = src.id;
  dst.uid = src.uid;
  dst.lfw = src.lfw;
  dst.world = src.world;
  dst.aid = src.aid;
  dst.vid = src.vid;
  dst.attacker = src.attacker;
  dst.victim = src.victim;
  dst.itr = src.itr;
  dst.bdy = src.bdy;
  dst.aframe = src.aframe;
  dst.bframe = src.bframe;
  dst.a_cube = src.a_cube;
  dst.b_cube = src.b_cube;
  dst.ax = src.ax;
  dst.ay = src.ay;
  dst.az = src.az;
  dst.vx = src.vx;
  dst.vy = src.vy;
  dst.vz = src.vz;
  dst.dx = src.dx;
  dst.dy = src.dy;
  dst.dz = src.dz;
  dst.m_distance = src.m_distance;
  dst.adata_id = src.adata_id;
  dst.vdata_id = src.vdata_id;
  dst.aframe_id = src.aframe_id;
  dst.bframe_id = src.bframe_id;
  dst.itr_index = src.itr_index;
  dst.bdy_index = src.bdy_index;
  dst.priority = src.priority;
  dst.handlers = src.handlers;
  dst.injury = src.injury;
  dst.injury_r = src.injury_r;
  dst.real_injury = src.real_injury;
  dst.real_injury_r = src.real_injury_r;
  dst.rest = src.rest;
  dst.mutual = src.mutual;
}
export function collision_get(attacker: Entity, victim: Entity): Collision | null {
  const aframe = attacker.frame;
  const bframe = victim.frame;
  const { itr } = aframe;
  const { bdy } = bframe;
  if (!itr?.length || !bdy?.length) return null;
  for (let i = 0; i < itr.length; ++i) {
    for (let j = 0; j < bdy.length; ++j) {
      inits.victim = victim;
      inits.attacker = attacker;
      inits.itr = itr[i]
      inits.bdy = bdy[j]
      inits.aframe = aframe;
      inits.bframe = bframe;
      inits.itr_index = i;
      inits.bdy_index = j;
      const collision = collision_new(inits);
      if (!collision_test(collision)) {
        attacker.world.collision_store.recycle_shell(collision);
        continue;
      }
      return collision
    }
  }
  return null
}

export function collision_to_snapshot(c: Collision): ICollisionSnapshot {
  return {
    uid: c.uid,
    aid: c.aid,
    vid: c.vid,
    adata_id: c.adata_id,
    vdata_id: c.vdata_id,
    aframe_id: c.aframe_id,
    bframe_id: c.bframe_id,
    itr_index: c.itr_index,
    bdy_index: c.bdy_index,
    ax: c.ax,
    ay: c.ay,
    az: c.az,
    vx: c.vx,
    vy: c.vy,
    vz: c.vz,
    dx: c.dx,
    dy: c.dy,
    dz: c.dz,
    m_distance: c.m_distance,
    rest: c.rest,
    mutual: c.mutual
  }
}

export function collision_write(w: ByteWriter, c: Collision): void {
  const datas = c.lfw.datas;
  const adata = datas.find(c.adata_id);
  const vdata = datas.find(c.vdata_id);
  const adata_num = adata ? datas.data_num(adata) : -1;
  const vdata_num = vdata ? datas.data_num(vdata) : -1;
  const aframe_num = adata ? datas.frame_index(adata, c.aframe_id) : -1;
  const bframe_num = vdata ? datas.frame_index(vdata, c.bframe_id) : -1;
  w.u32(c.uid);
  w.u32(c.id);
  w.u32(c.aid);
  w.u32(c.vid);
  w.f64(adata_num);
  w.f64(vdata_num);
  w.f64(aframe_num);
  w.f64(bframe_num);
  w.i32(c.itr_index);
  w.i32(c.bdy_index);
  w.f64(c.ax);
  w.f64(c.ay);
  w.f64(c.az);
  w.f64(c.vx);
  w.f64(c.vy);
  w.f64(c.vz);
  w.f64(c.dx);
  w.f64(c.dy);
  w.f64(c.dz);
  w.f64(c.m_distance);
  w.f64(c.rest);
  w.bool(!!c.mutual);
}

export function collision_read(lfw: LFW, r: ByteReader): Collision | null {
  const uid = r.u32();
  const id = r.u32();
  const aid = r.u32();
  const vid = r.u32();
  const adata_num = r.f64();
  const vdata_num = r.f64();
  const aframe_num = r.f64();
  const bframe_num = r.f64();
  const itr_index = r.i32();
  const bdy_index = r.i32();
  const ax = r.f64();
  const ay = r.f64();
  const az = r.f64();
  const vx = r.f64();
  const vy = r.f64();
  const vz = r.f64();
  const dx = r.f64();
  const dy = r.f64();
  const dz = r.f64();
  const m_distance = r.f64();
  const rest = r.f64();
  const mutual = r.bool();

  const attacker = lfw.world.find_entity(aid);
  const victim = lfw.world.find_entity(vid);
  if (!attacker || !victim) return null;
  const adata = adata_num < 0 ? undefined : lfw.datas.data_at(adata_num);
  const vdata = vdata_num < 0 ? undefined : lfw.datas.data_at(vdata_num);
  if (!adata || !vdata) return null;
  const aframe = aframe_num < 0 ? undefined : lfw.datas.frame_at(adata, aframe_num);
  const bframe = bframe_num < 0 ? undefined : lfw.datas.frame_at(vdata, bframe_num);
  if (!aframe || !bframe) return null;
  const itr = aframe.itr?.[itr_index];
  const bdy = bframe.bdy?.[bdy_index];
  if (!itr || !bdy) return null;

  const c = collision_new({ attacker, victim, aframe, bframe, itr, bdy, itr_index, bdy_index });
  c.uid = uid;
  c.id = id;
  c.adata_id = adata.id;
  c.vdata_id = vdata.id;
  c.aframe_id = aframe.id;
  c.bframe_id = bframe.id;
  c.itr_index = itr_index;
  c.bdy_index = bdy_index;
  c.ax = ax;
  c.ay = ay;
  c.az = az;
  c.vx = vx;
  c.vy = vy;
  c.vz = vz;
  c.dx = dx;
  c.dy = dy;
  c.dz = dz;
  c.m_distance = m_distance;
  c.rest = rest;
  c.mutual = mutual;
  return c;
}
export function collision_from_snapshot(lfw: LFW, snapshot: ICollisionSnapshot): Collision | null {
  const attacker = lfw.world.find_entity(snapshot.aid)
  if (!attacker) return null;
  const victim = lfw.world.find_entity(snapshot.vid)
  if (!victim) return null;

  const adata = lfw.datas.find_object(snapshot.adata_id)
  if (!adata) return null;
  const vdata = lfw.datas.find_object(snapshot.vdata_id)
  if (!vdata) return null;

  const aframe = adata.frames[snapshot.aframe_id]
  if (!aframe) return null;
  const bframe = vdata.frames[snapshot.bframe_id]
  if (!bframe) return null;

  const itr = aframe.itr?.[snapshot.itr_index];
  if (!itr) return null;
  const bdy = bframe.bdy?.[snapshot.bdy_index];
  if (!bdy) return null;

  inits.attacker = attacker;
  inits.victim = victim;
  inits.aframe = aframe;
  inits.bframe = bframe;
  inits.itr = itr;
  inits.bdy = bdy;
  inits.itr_index = snapshot.itr_index;
  inits.bdy_index = snapshot.bdy_index;
  const ret = collision_new(inits)
  Object.assign(ret, snapshot)
  return ret;
}

export function collision_test(c: Collision): boolean {
  if (c.bdy_index < 0) return false; // should not happen
  if (c.itr_index < 0) return false; // should not happen
  const { itr, attacker, victim, a_cube, b_cube, bdy, rest } = c
  // 掉落(被击落/放下)的武器：在被重新拾取/主动投掷/被击中前不产生攻击判定
  if (attacker.dropping) return false;
  if (
    (attacker.state === StateEnum.Weapon_OnHand || attacker.state === StateEnum.HeavyWeapon_OnHand) &&
    victim.state === StateEnum.Weapon_OnGround
  ) return false;
  if (!rest && attacker.arest) return false;
  if (rest && victim.get_v_rest(c.aid)) return false;

  if (itr.kind !== ItrKind.Heal) {
    const b_catcher = victim.catcher;
    if (victim.invulnerable) return false;
    if (b_catcher && b_catcher.frame.cpoint?.hurtable !== 1) return false
  }

  if (
    (itr.kind === ItrKind.Pick || itr.kind === ItrKind.PickSecretly) &&
    victim.bot_ignore == 1 &&
    is_bot_ctrl(attacker.ctrl)
  ) return false;

  if (
    a_cube.left > b_cube.right ||
    a_cube.right < b_cube.left ||
    a_cube.bottom > b_cube.top ||
    a_cube.top < b_cube.bottom ||
    a_cube.far > b_cube.near ||
    a_cube.near < b_cube.far
  ) return false;

  const ally_flag = attacker.is_ally(victim) ? HitFlag.Ally : HitFlag.Enemy;
  const bdy_flag = bdy.hit_flag ?? HitFlag.AllEnemy;
  const itr_flag = itr.hit_flag ?? HitFlag.AllEnemy;
  if (
    !(itr_flag & victim.data.type) ||
    !(bdy_flag & attacker.data.type) ||
    (
      !(itr_flag & ally_flag) &&
      !(bdy_flag & ally_flag)
    )
  ) return false;
  if (
    victim.team === attacker.team && victim.emitter &&
    victim.emitter === attacker.emitter &&
    victim.spawn_time === attacker.spawn_time
  ) return false;

  if (bdy.__tester) {
    const ret = bdy.__tester.run(c);
    if (c.lfw.dev && bdy.__tester.debug) Ditto.Log('bdy.__tester:', bdy.__tester.debug())
    if (!ret) return false;
  }
  if (itr.__tester) {
    const ret = itr.__tester.run(c);
    if (c.lfw.dev && itr.__tester.debug) Ditto.Log('itr.__tester:', itr.__tester.debug())
    if (!ret) return false;
  }
  return collisions_keeper.load_handlers(c);
}