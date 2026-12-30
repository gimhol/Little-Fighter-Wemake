import { CondMaker } from "../dat_translator";
import { cook_frame_indicator_info } from "../dat_translator/cook_frame_indicator_info";
import { make_buring_smoke } from "../dat_translator/make_buring_smoke";
import { make_frame_behavior } from "../dat_translator/make_frame_behavior";
import { set_hit_flag } from "../dat_translator/set_hit_flag";
import { ActionType, Defines, EntityEnum, EntityVal as EV, FacingFlag as FF, FrameBehavior, HitFlag, type IBdyInfo, type IFrameInfo, type IItrInfo, IK, OID, SE, StateEnum, type TNextFrame } from "../defines";
import { ThreatKind as TK } from "../defines/ThreatKind";
import { is_ball_data, is_fighter_data, is_weapon_data } from "../entity";
import { read_nums } from "../ui/utils/read_nums";
import { ensure, max, min } from "../utils";
import { traversal } from "../utils/container_help/traversal";
import type { IFrameInfoContext } from "./IEntityDataContext";
import { get_val_getter_from_entity } from "./get_val_from_entity";
import { preprocess_action } from "./preprocess_action";
import { preprocess_ball_frame } from "./preprocess_ball_frame";
import { preprocess_bdy } from "./preprocess_bdy";
import { preprocess_frame_pic } from "./preprocess_frame_pic";
import { preprocess_itr } from "./preprocess_itr";
import { preprocess_next_frame } from "./preprocess_next_frame";
import { preprocess_opoint } from "./preprocess_opoint";
import { preprocess_pic } from "./preprocess_pic";
import { prefab_error, resolve_prefab } from "./resolve_prefab";


const breakfall_j_expression = new CondMaker<EV>()
  .add(EV.HP, ">", 0)
  .and(EV.HitByMagicFlute, "!=", 1)
  .and(EV.CAUGHT, "!=", 1)
  .done()

const lying_roll_expression = new CondMaker<EV>()
  .add(EV.HP, ">", 0)
  .done()

/** 举重时不响应离地跳转 */
const leave_ground_expression = new CondMaker<EV>()
  .add(EV.HoldingHeavy, "!=", 1)
  .done()

export function preprocess_frame(ctx: IFrameInfoContext): IFrameInfo {
  const { lfw, data, jobs } = ctx;
  const cook_nf = (nf: TNextFrame) =>
    preprocess_next_frame(nf, lfw, jobs, get_val_getter_from_entity);
  const { frame: raw_frame } = ctx;
  const merged = resolve_prefab(raw_frame, data.frame_prefabs);
  if (!merged.ok)
    throw prefab_error('preprocess_frame', `${data.id}:${raw_frame.id}`, 'frame', merged);
  const frame = merged.value;
  ctx = { ...ctx, frame };

  if (data.processed != false) {
    // TODO: 我需要再想想 processed 与预处理的事 -Gim
  }
  else if (is_ball_data(data)) { preprocess_ball_frame(ctx); }
  else if (is_weapon_data(data)) {
    data.indexes = data.indexes || {}
    const in_the_skys: string[] = data.indexes.in_the_skys || []
    const throwings: string[] = data.indexes.throwings || []
    const on_hands: string[] = data.indexes.on_hands || []
    switch (frame.state) {
      case StateEnum.Weapon_InTheSky:
        in_the_skys.push(frame.id)
        frame.bdy?.forEach((v) => set_hit_flag(v, HitFlag.AllBoth))
        break;
      case StateEnum.Weapon_Rebounding:
      case StateEnum.HeavyWeapon_JustOnGround:
        frame.itr = void 0;
        break;
      case StateEnum.Weapon_Throwing:
        throwings.push(frame.id)
        frame.bdy?.forEach((v) => set_hit_flag(v, HitFlag.AllBoth))
        break;
      case StateEnum.HeavyWeapon_InTheSky:
        in_the_skys.push(frame.id)
        throwings.push(frame.id)
        frame.bdy?.forEach((v) => set_hit_flag(v, HitFlag.AllBoth))
        break;
      case StateEnum.Weapon_OnHand:
      case StateEnum.HeavyWeapon_OnHand:
        on_hands.push(frame.id)
        break;
    }
    if (in_the_skys.length) data.indexes.in_the_skys = in_the_skys
    if (throwings.length) data.indexes.throwings = throwings
    if (on_hands.length) data.indexes.on_hands = on_hands
  }
  if (is_weapon_data(data)) {
    frame.on_leave_ground ??= { ...Defines.NEXT_FRAME_AUTO };
  }
  if (is_fighter_data(data)) {
    switch (frame.state) {
      case StateEnum.Falling:
      case StateEnum.Caught:
      case StateEnum.Injured:
      case StateEnum.Frozen:
      case StateEnum.Burning:
        break;
      default:
        frame.stat_recover ??= 1;
    }
    switch (frame.state) {
      case StateEnum.Caught: {
        // 被抓结束由帧数据负责：默认进入摔落帧
        const falling_id = data.indexes?.falling?.[-1]?.[1];
        frame.on_caught_end ??= falling_id
          ? { id: falling_id }
          : { ...Defines.NEXT_FRAME_AUTO };
        break;
      }
    }
    switch (frame.state) {
      case StateEnum.Standing:
      case StateEnum.Walking:
      case StateEnum.Running: {
        // 意外死亡由帧数据负责：默认进入前向摔落帧
        const falling_id = data.indexes?.falling?.[1]?.[1];
        frame.on_sudden_death ??= falling_id
          ? { id: falling_id }
          : { ...Defines.NEXT_FRAME_AUTO };
        break;
      }
    }
    switch (frame.state) {
      case StateEnum.Standing:
      case StateEnum.Walking:
      case StateEnum.Running:
      case StateEnum.Jump:
      case StateEnum.Dash:
      case StateEnum.Lying:
      case StateEnum.Rowing:
        frame.toughness_recover ??= 1;
        break;
    }
    switch (frame.state) {
      case StateEnum.Standing:
      case StateEnum.Walking:
      case StateEnum.Running:
      case StateEnum.Jump:
      case StateEnum.Dash:
      case StateEnum.Rowing:
        frame.hit = frame.hit || {};
        frame.hit.s ??= { actions: [{ type: ActionType.DROP }] };
        break;
    }
    switch (frame.state) {
      case StateEnum.Standing:
      case StateEnum.Walking:
      case StateEnum.Running:
      case StateEnum.Rowing:
      case StateEnum.Defend:
        // 离地跳转由帧数据负责：默认回到auto帧，举重时不跳
        frame.on_leave_ground ??= {
          ...Defines.NEXT_FRAME_AUTO,
          expression: leave_ground_expression,
        };
        break;
    }
    if (frame.state === StateEnum.Lying && data.frames?.["102"]) {
      frame.hit = { ...frame.hit };
      frame.hit.FF ??= {
        id: "102",
        facing: FF.Ctrl,
        expression: lying_roll_expression,
      };
      frame.hit.BB ??= {
        id: "102",
        facing: FF.Ctrl,
        expression: lying_roll_expression,
      };
    }
  }

  frame.width ??= frame.pic?.w ?? 0
  frame.height ??= frame.pic?.h ?? 0

  cook_frame_indicator_info(frame);
  if (is_weapon_data(data) || is_ball_data(data))
    make_frame_behavior(frame, data.id);

  if (Array.isArray(frame.sound)) {
    frame.sound.forEach(sound => {
      jobs.push(lfw.sounds.load(sound, sound))
    })
  } else if (frame.sound) {
    jobs.push(lfw.sounds.load(frame.sound, frame.sound))
  }

  if (frame.seqs) {
    frame.__seq_map = new Map();
    traversal(frame.seqs, (k, v, o) => {
      if (!v) return;
      const nf = cook_nf(v)
      frame.__seq_map!.set(k, o[k] = nf)
    });
  }

  /*
    NOTE: 
      这是对按键受身的限制
      突然觉得可能有更好的做法：
        通过Buff与Ctrl来限制响应按键的功能
        但目前就这样吧
        - Gim 2026年6月4日
  */
  if (frame.state === SE.Falling && frame.hit?.j) {
    const j = Array.isArray(frame.hit.j) ? frame.hit.j : [frame.hit.j];
    for (const v of j) {
      if (('' + v.id) == '100' || ('' + v.id) == '108')
        v.expression = breakfall_j_expression
    }
  }

  traversal(frame.hit, (k, v, o) => { if (v) o[k] = cook_nf(v) });
  traversal(frame.hold, (k, v, o) => { if (v) o[k] = cook_nf(v) });
  traversal(frame.key_down, (k, v, o) => { if (v) o[k] = cook_nf(v) });
  traversal(frame.key_up, (k, v, o) => { if (v) o[k] = cook_nf(v) });

  if (frame.next) frame.next = cook_nf(frame.next);
  if (frame.on_dead) frame.on_dead = cook_nf(frame.on_dead);
  if (frame.on_exhaustion) frame.on_exhaustion = cook_nf(frame.on_exhaustion);
  if (frame.on_sudden_death) frame.on_sudden_death = cook_nf(frame.on_sudden_death);
  if (frame.on_landing) frame.on_landing = cook_nf(frame.on_landing);
  if (frame.on_caught_end) frame.on_caught_end = cook_nf(frame.on_caught_end);
  if (frame.on_leave_ground) frame.on_leave_ground = cook_nf(frame.on_leave_ground);


  if (
    !frame.on_x_restrict &&
    data.type == EntityEnum.Ball &&
    (frame.itr?.length || frame.bdy?.length) && (
      frame.state == StateEnum.Ball_Flying ||
      frame.state == StateEnum.Ball_3005 ||
      frame.state == StateEnum.Ball_3006
    )
  ) {
    // 拥有itr或bdy的ball在X轴或Y轴被阻，破之
    frame.on_x_restrict = { id: '20', sound: data.base.hit_sounds }
    frame.on_y_restrict = { id: '20', sound: data.base.hit_sounds }
  }

  if (frame.on_restrict) frame.on_restrict = cook_nf(frame.on_restrict);
  if (frame.on_x_restrict) frame.on_x_restrict = cook_nf(frame.on_x_restrict);
  if (frame.on_y_restrict) frame.on_y_restrict = cook_nf(frame.on_y_restrict);
  if (frame.on_z_restrict) frame.on_z_restrict = cook_nf(frame.on_z_restrict);

  if (frame.bdy) {
    frame.bdy = frame.bdy.map((n, i) => {
      const bdy = preprocess_bdy({ ...ctx, bdy: n, index: i });
      if (bdy.on_hit_ground) {
        frame.__hit_ground_bdys = frame.__hit_ground_bdys || []
        frame.__hit_ground_bdys.push(bdy)
      }
      return bdy;
    })
  }
  if (frame.itr) {
    frame.itr = frame.itr.map((n, i) => {
      const itr = preprocess_itr({ ...ctx, itr: n, index: i })
      if (itr.on_hit_ground) {
        frame.__hit_ground_itrs = frame.__hit_ground_itrs || []
        frame.__hit_ground_itrs.push(itr)
      }
      return itr;
    })
  }
  if (frame.cpoint?.actions) {
    frame.cpoint.actions = frame.cpoint.actions.map(n => preprocess_action(lfw, n, jobs, get_val_getter_from_entity));
  }
  switch (frame.state) {
    case StateEnum.Burning:
      if (data.id != OID.JulianBall2) {
        // NOTE: 猪脸D>J爆炸不应该带烟... -Gim
        frame.opoint = ensure(frame.opoint, make_buring_smoke(1));
      }
      break;
    case StateEnum.BurnRun:
      frame.opoint = ensure(frame.opoint, make_buring_smoke(2));
      break;
  }
  if (frame.opoint)
    frame.opoint = frame.opoint.map((n, i) => preprocess_opoint({ ...ctx, opoint: n, index: i }))

  const unchecked_frame = frame as any;
  if (unchecked_frame) {
    if (unchecked_frame.center) {
      const [x, y] = read_nums(unchecked_frame.center, 2);
      frame.centerx = x;
      frame.centery = y;
    }
  }
  frame.pic = preprocess_frame_pic(lfw, data, frame);
  if (frame.pics)
    frame.pics = frame.pics.map((pic) => preprocess_pic(lfw, data, pic));


  if (frame.landable === void 0)
    frame.landable = data.type === EntityEnum.Ball ? 0 : 1;

  switch (frame.behavior) {
    // shit.
    case FrameBehavior.Boomerang: {
      if (void 0 === frame.facing && data.type === EntityEnum.Ball)
        frame.facing = FF.VX
    }
  }

  const DZL = Defines.DAFUALT_QUBE_LENGTH;
  const fold_aabb = (frame: IFrameInfo) => (any: IBdyInfo | IItrInfo) => {
    const { x = 0, w = 0, z = -DZL / 2, l = DZL } = any
    const x1 = x - frame.centerx;
    const x2 = x1 + w;
    frame.__aabb_x1 = min(frame.__aabb_x1 ?? x1, x1);
    frame.__aabb_x2 = max(frame.__aabb_x2 ?? x2, x2);
    frame.__aabb_z1 = min(frame.__aabb_z1 ?? z, z);
    frame.__aabb_z2 = max(frame.__aabb_z2 ?? z + l, z + l);
  };
  frame.bdy?.forEach(fold_aabb(frame))
  frame.itr?.forEach(fold_aabb(frame))

  // 预计算威胁
  if (frame.threat == void 0 && frame.itr?.length) {
    let tk: TK = TK.None;
    for (const itr of frame.itr) {
      switch (itr.kind) {
        case IK.Normal: case IK.JohnShield:
          tk = itr.arest ? TK.ARest : TK.VRest;
          break;
        case IK.CharacterThrew:
          tk = itr.arest ? TK.CARest : TK.CVRest;
          break;
        case IK.WeaponSwing:
          tk = TK.VRest;
          break;
        case IK.ForceCatch:
        case IK.MagicFlute:
        case IK.MagicFlute2:
        case IK.Whirlwind:
        case IK.Freeze:
          tk = TK.Avoid;
          break;

      }
      if (tk == TK.VRest) break;
    }
    if (tk) {
      frame.threat = tk;
    }
  }

  return frame
}
preprocess_frame.TAG = "preprocess_frame";
