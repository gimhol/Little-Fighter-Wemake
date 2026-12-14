import { OID, type IOpointInfo } from "../defines";
import { is_object } from "../entity/type_check";
import { Randoming } from "../helper";
import { round } from "../utils";
import type { ByteWriter } from "../utils/ByteWriter";
import type { ByteReader } from "../utils/ByteReader";
import type { LFW } from "../LFW";
const dvx_arr = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
const dvy_arr = [1, 2, 2, 3, 3, 3, 4, 4, 5, 5, 5, 6, 6];

let randoming_dvx: Randoming<number> | null = null;
let randoming_dvy: Randoming<number> | null = null;

export function spawn_ice_piece(id: string): IOpointInfo {
  const ret: IOpointInfo = {
    kind: 0,
    x: 0,
    y: 0,
    oid: OID.BrokenWeapon,
    action: { id },
    dvx: 0,
    dvy: 0,
    ghost: 1,
    speedz: 0,
    unimportant: 1,
    __gen_dvx: {
      get: (e: unknown) => {
        if (!is_object(e)) return 0;
        if (!randoming_dvx || randoming_dvx.mt !== e.lfw.mt) {
          randoming_dvx = new Randoming('ice_piece_vx', dvx_arr, e.lfw.mt)
        }
        return randoming_dvx.get();
      }
    },
    __gen_dvy: {
      get: (e: unknown) => {
        if (!is_object(e)) return 0;
        if (!randoming_dvy || randoming_dvy.mt !== e.lfw.mt) {
          randoming_dvy = new Randoming('ice_piece_vy', dvy_arr, e.lfw.mt)
        }
        return randoming_dvy.get();
      }
    },
    __gen_x: {
      get: (e: unknown) => {
        if (!is_object(e)) return 0;
        const { frame, lfw: { mt } } = e;
        const { width: w } = frame;
        const r = w / 4;
        mt.mark = `ice_piece_x`
        return round(w / 2 + mt.range(-r, r))
      }
    },
    __gen_y: {
      get: (e: unknown) => {
        if (!is_object(e)) return 0;
        const { frame, lfw: { mt } } = e;
        const { height: h } = frame;
        const r = h / 4;
        mt.mark = `ice_piece_y`
        return round(h / 2 + mt.range(-r, r))
      }
    }
  }
  return ret;
}
export const ice_piece_opoints = [
  spawn_ice_piece("130"),
  spawn_ice_piece("130"),
  spawn_ice_piece("130"),
  spawn_ice_piece("120"),
  spawn_ice_piece("120"),
  spawn_ice_piece("125"),
  spawn_ice_piece("125"),
  spawn_ice_piece("125"),
  spawn_ice_piece("125"),
  spawn_ice_piece("135"),
  spawn_ice_piece("135"),
  spawn_ice_piece("135"),
  spawn_ice_piece("135"),
  spawn_ice_piece("135"),
  spawn_ice_piece("135"),
  spawn_ice_piece("135"),
];
export function write_ice_piece_randomings(w: ByteWriter, lfw: LFW): void {
  const dvx = randoming_dvx && randoming_dvx.mt === lfw.mt ? randoming_dvx : null;
  w.bool(!!dvx);
  dvx?.write(w);
  const dvy = randoming_dvy && randoming_dvy.mt === lfw.mt ? randoming_dvy : null;
  w.bool(!!dvy);
  dvy?.write(w);
}
export function read_ice_piece_randomings(r: ByteReader, lfw: LFW): void {
  if (r.bool()) {
    if (!randoming_dvx || randoming_dvx.mt !== lfw.mt)
      randoming_dvx = new Randoming('ice_piece_vx', dvx_arr, lfw.mt);
    randoming_dvx.read(r);
  } else if (randoming_dvx && randoming_dvx.mt === lfw.mt) {
    randoming_dvx = null;
  }
  if (r.bool()) {
    if (!randoming_dvy || randoming_dvy.mt !== lfw.mt)
      randoming_dvy = new Randoming('ice_piece_vy', dvy_arr, lfw.mt);
    randoming_dvy.read(r);
  } else if (randoming_dvy && randoming_dvy.mt === lfw.mt) {
    randoming_dvy = null;
  }
}
