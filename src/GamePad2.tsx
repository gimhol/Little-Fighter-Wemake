import cns from "classnames";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useImmer } from "use-immer";
import type { __Keyboard } from "./DittoImpl";
import csses from "./GamePad2.module.scss";
import type { LFW} from "./LFW";
import { pow } from "./LFW";
import { GameKey as GK } from "./LFW/defines/GameKey";

export interface IGamePad2Props extends React.HTMLAttributes<HTMLDivElement> {
  lfw?: LFW;
  player_id?: string;
  enabled?: boolean;
  container?: () => Element | DocumentFragment | undefined | null
}
// type TRect = { l: number; r: number; t: number; b: number };
// const get_rect = (ele: React.RefObject<HTMLElement | null>): TRect => {
//   if (!ele.current) return { l: 0, t: 0, r: 0, b: 0 };
//   const { x, y, width, height } = ele.current.getBoundingClientRect();
//   return { l: x, t: y, r: x + width, b: y + height };
// };
type TCirc = { x: number; y: number; r: number };
const get_circ = (ele: React.RefObject<HTMLElement | null>): TCirc => {
  if (!ele.current) return { x: 0, y: 0, r: 0 };
  const { x, y, width, height } = ele.current.getBoundingClientRect();
  return {
    x: x + width / 2,
    y: y + height / 2,
    r: width / 2
  };
};
interface ITouchInfo {
  id: number;
  x: number;
  y: number;
  r: number;
  end: boolean;
  pad: 'left' | 'right';
}
function copy_touch(touch: Touch, pad: ITouchInfo['pad']): ITouchInfo {
  return {
    id: touch.identifier,
    x: touch.pageX,
    y: touch.pageY,
    r: 30, // Math.max(touch.radiusX, touch.radiusY, 20),
    end: false,
    pad,
  };
}
const IDLE_HIDE_DELAY = 3000;
const STICK_DEAD_ZONE = 0.3;

export default function GamePad2(props: IGamePad2Props) {
  const { player_id, lfw, enabled, container, ..._p } = props;
  const [pressings, set_pressings] = useImmer<{ [x in GK]?: boolean }>({})
  const ref_game_pad = useRef<HTMLDivElement>(null);
  const ref_btn_a = useRef<HTMLDivElement>(null);
  const ref_btn_j = useRef<HTMLDivElement>(null);
  const ref_btn_d = useRef<HTMLDivElement>(null);
  const ref_btn_s = useRef<HTMLDivElement>(null);
  const ref_btn_h = useRef<HTMLDivElement>(null);
  const ref_left_pad = useRef<HTMLDivElement>(null);
  const ref_right_pad = useRef<HTMLDivElement>(null);
  const ref_stick_base = useRef<HTMLDivElement>(null);
  const ref_stick_knob = useRef<HTMLDivElement>(null);
  const ref_pad_text = useRef<HTMLDivElement>(null);
  const [touchs, set_touchs] = useState<ITouchInfo[]>();
  const [stick, set_stick] = useState({ x: 0, y: 0, active: false });

  useEffect(() => {
    if (!enabled) return;
    const l_pad = ref_left_pad.current;
    const r_pad = ref_right_pad.current;
    if (!player_id || !lfw || !l_pad || !r_pad) return;
    const player = lfw.players.get(player_id)
    if (!player) return;
    const btn_infos = [
      { key: GK.d, circ: () => get_circ(ref_btn_d) },
      { key: GK.j, circ: () => get_circ(ref_btn_j) },
      { key: GK.a, circ: () => get_circ(ref_btn_a) },
      { key: GK.s, circ: () => get_circ(ref_btn_s) },
      { key: GK.h, circ: () => get_circ(ref_btn_h) },
    ];
    const pressings_0 = new Map<GK, boolean>(
      [GK.U, GK.D, GK.L, GK.R, GK.d, GK.j, GK.a, GK.s, GK.h].map(v => [v, false])
    );
    const pressings_1 = new Map<GK, boolean>();
    const touches: ITouchInfo[] = [];
    const game_pad = ref_game_pad.current;
    let idle_timer: ReturnType<typeof setTimeout> | undefined;
    const show_pad = () => {
      if (idle_timer !== undefined) {
        clearTimeout(idle_timer);
        idle_timer = undefined;
      }
      game_pad?.classList.remove(csses.idle);
    };
    const schedule_hide = () => {
      if (idle_timer !== undefined) clearTimeout(idle_timer);
      idle_timer = setTimeout(() => {
        idle_timer = undefined;
        // 按住不放时保持显示，松手后再重新计时
        if (touches.length > 0) {
          schedule_hide();
          return;
        }
        game_pad?.classList.add(csses.idle);
      }, IDLE_HIDE_DELAY);
    };
    const find_touch_index = (touch_id: number) => {
      return touches.findIndex((v) => v.id === touch_id);
    };
    const pad_text = ref_pad_text.current;
    if (!pad_text) return;
    const kb = (lfw.keyboard as __Keyboard);
    const handle_touchs = () => {
      pressings_1.clear();
      for (const { circ, key } of btn_infos) {
        pressings_1.set(key, touches.some(t => {
          if (t.pad !== 'right') return false;
          const c = circ()
          const xx = pow(c.x - t.x, 2);
          const yy = pow(c.y - t.y, 2);
          const rr = pow(c.r + t.r, 2);
          return xx + yy < rr
        }))
      }
      // 左侧摇杆：取第一根落在左触控区的触点，按相对摇杆中心的偏移决定方向
      const stick_touch = touches.find((v) => v.pad === 'left');
      let stick_x = 0;
      let stick_y = 0;
      let nx = 0;
      let ny = 0;
      if (stick_touch) {
        const base = get_circ(ref_stick_base);
        const knob = get_circ(ref_stick_knob);
        const max = base.r - knob.r;
        if (max > 0) {
          let dx = stick_touch.x - base.x;
          let dy = stick_touch.y - base.y;
          const len = Math.hypot(dx, dy);
          if (len > max) {
            dx = dx / len * max;
            dy = dy / len * max;
          }
          stick_x = dx;
          stick_y = dy;
          nx = dx / max;
          ny = dy / max;
        }
      }
      // 只做方向判定，不传力度
      pressings_1.set(GK.U, ny < -STICK_DEAD_ZONE);
      pressings_1.set(GK.D, ny > STICK_DEAD_ZONE);
      pressings_1.set(GK.L, nx < -STICK_DEAD_ZONE);
      pressings_1.set(GK.R, nx > STICK_DEAD_ZONE);
      const stick_active = !!stick_touch;
      set_stick((prev) =>
        prev.x === stick_x && prev.y === stick_y && prev.active === stick_active
          ? prev
          : { x: stick_x, y: stick_y, active: stick_active }
      );
      for (const [key, prev] of pressings_0) {
        if (prev == !!pressings_1.get(key)) continue;
        if (prev) {
          kb.key_up(player.keys[key], 'touch')
        } else {
          kb.key_down(player.keys[key], 'touch')
        }
        if (pad_text.innerText.length > 10)
          pad_text.innerText = pad_text.innerText.substring(3);
        set_pressings(d => { d[key] = !prev })
        pad_text.innerText += ' ' + key + (prev ? "⬆" : "⬇");
        pressings_0.set(key, !prev);
      }
    };
    const touchstart = (e: TouchEvent) => {
      e.preventDefault();
      show_pad();
      const pad: ITouchInfo['pad'] = e.currentTarget === l_pad ? 'left' : 'right';
      for (const t of e.changedTouches) touches.push(copy_touch(t, pad));
      set_touchs([...touches])
      handle_touchs();
    };
    const touchmove = (e: TouchEvent) => {
      e.preventDefault();
      show_pad();
      for (const t of e.changedTouches) {
        const idx = find_touch_index(t.identifier);
        if (idx >= 0) touches[idx] = copy_touch(t, touches[idx].pad);
      }
      set_touchs([...touches])
      handle_touchs();
    };
    const touchend = (e: TouchEvent) => {
      for (const t of e.changedTouches) {
        const idx = find_touch_index(t.identifier);
        if (idx >= 0) touches.splice(idx, 1);
      }
      set_touchs([...touches])
      handle_touchs();
      if (touches.length === 0) schedule_hide();
    };

    show_pad();
    schedule_hide();

    l_pad.addEventListener("touchstart", touchstart, { passive: false });
    l_pad.addEventListener("touchmove", touchmove, { passive: false });
    l_pad.addEventListener("touchend", touchend, { passive: false });
    l_pad.addEventListener("touchcancel", touchend, { passive: false });
    r_pad.addEventListener("touchstart", touchstart, { passive: false });
    r_pad.addEventListener("touchmove", touchmove, { passive: false });
    r_pad.addEventListener("touchend", touchend, { passive: false });
    r_pad.addEventListener("touchcancel", touchend, { passive: false });

    return () => {
      if (idle_timer !== undefined) clearTimeout(idle_timer);
      game_pad?.classList.remove(csses.idle);
      l_pad.removeEventListener("touchstart", touchstart);
      l_pad.removeEventListener("touchmove", touchmove);
      l_pad.removeEventListener("touchend", touchend);
      l_pad.removeEventListener("touchcancel", touchend);
      r_pad.removeEventListener("touchstart", touchstart);
      r_pad.removeEventListener("touchmove", touchmove);
      r_pad.removeEventListener("touchend", touchend);
      r_pad.removeEventListener("touchcancel", touchend);
    };
  }, [lfw, player_id, enabled]);

  const _c = container?.()
  if (!_c || !enabled) return <></>

  return createPortal(
    <div {..._p} className={csses.game_pad} ref={ref_game_pad}>
      <div className={csses.pad_text} ref={ref_pad_text} />
      <div className={csses.left_pad} ref={ref_left_pad} onContextMenu={e => { e.preventDefault(); e.stopPropagation() }} />
      <div className={csses.right_pad} ref={ref_right_pad} onContextMenu={e => { e.preventDefault(); e.stopPropagation() }} />
      <div className={csses.stick_base} ref={ref_stick_base} />
      <div
        className={cns(csses.stick_knob, stick.active ? csses.active : void 0)}
        ref={ref_stick_knob}
        style={{
          left: `calc(var(--l_pad_left) ${stick.x < 0 ? '-' : '+'} ${Math.abs(stick.x)}px)`,
          bottom: `calc(var(--l_pad_bottom) ${stick.y > 0 ? '-' : '+'} ${Math.abs(stick.y)}px)`,
        }} />
      <div className={cns(csses.btn_a, pressings.a ? csses.pressing : void 0)} ref={ref_btn_a} />
      <div className={cns(csses.btn_j, pressings.j ? csses.pressing : void 0)} ref={ref_btn_j} />
      <div className={cns(csses.btn_d, pressings.d ? csses.pressing : void 0)} ref={ref_btn_d} />
      <div className={cns(csses.btn_s, pressings.s ? csses.pressing : void 0)} ref={ref_btn_s} />
      <div className={cns(csses.btn_h, pressings.h ? csses.pressing : void 0)} ref={ref_btn_h} />
      {touchs?.map(touch => (
        <div
          key={touch.id}
          className={csses.touch_circle}
          style={{ left: touch.x, top: touch.y }}>
          {touch.id}
        </div>
      ))}
    </div>
    , _c);
}
