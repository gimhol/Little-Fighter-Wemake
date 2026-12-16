import { useMemo, useRef, type RefObject } from "react";
import classNames from "classnames";
import csses from "./DevStatsView.module.scss";
import { Ditto, type ILFWCallback, type IWorldCallbacks, type LFW } from "./LFW";
import { useCallbacks } from "./pages/network/useCallbacks";

export interface IDevStatsViewProps {
  lfw?: LFW | null;
}
interface IRollbackDevStats {
  depth: number;
  max_depth: number;
  confirmed: number;
  present: number;
  stalled: boolean;
  catching_up: boolean;
  rollbacks: number;
  peak_depth: number;
  mismatch: number;
  desyncs: number;
}
interface IRollbackDevDriver {
  dev_stats(): IRollbackDevStats;
  snapshot_stats(): { frames: { count: number }; mb: number };
}
interface IRenderStats {
  render_calls?: number;
  render_batches?: number;
  render_entities_shown?: number;
  render_cost_ui?: number;
  render_cost_bg?: number;
  render_cost_ent?: number;
}
function get_rollback_driver(): IRollbackDevDriver | undefined {
  return (window as unknown as { rollbackDriver?: IRollbackDevDriver }).rollbackDriver;
}
function set_inner_text<E extends HTMLElement>(ref: RefObject<E | null>, text: string) {
  if (ref.current) ref.current.innerText = text;
}
export function DevStatsView(props: IDevStatsViewProps) {
  const { lfw } = props;
  const ref_fps = useRef<HTMLSpanElement>(null);
  const ref_ups = useRef<HTMLSpanElement>(null);
  const ref_ent = useRef<HTMLSpanElement>(null);
  const ref_buf = useRef<HTMLSpanElement>(null);
  const ref_pair = useRef<HTMLSpanElement>(null);
  const ref_cost = useRef<HTMLSpanElement>(null);
  const ref_coll = useRef<HTMLSpanElement>(null);
  const ref_rnd = useRef<HTMLSpanElement>(null);
  const ref_call = useRef<HTMLSpanElement>(null);
  const ref_ui = useRef<HTMLSpanElement>(null);
  const ref_bg = useRef<HTMLSpanElement>(null);
  const ref_ent_rnd = useRef<HTMLSpanElement>(null);
  const ref_span = useRef<HTMLSpanElement>(null);
  const ref_rtt = useRef<HTMLSpanElement>(null);
  const ref_k = useRef<HTMLSpanElement>(null);
  const ref_rb = useRef<HTMLSpanElement>(null);
  const ref_snap = useRef<HTMLSpanElement>(null);
  const ref_rb_row = useRef<HTMLDivElement>(null);
  const ref_rb_rate = useRef({ at: 0, count: 0, rate: 0 });
  const ref_snap_at = useRef(0);
  const ref_loading = useRef<HTMLSpanElement>(null);
  const ref_tid = useRef<number>(0);
  const ref_tid2 = useRef<number>(0);

  const update_rollback_stats = () => {
    const row = ref_rb_row.current;
    const driver = get_rollback_driver();
    if (!row) return;
    if (!driver) {
      row.style.display = "none";
      return;
    }
    row.style.display = "";
    const s = driver.dev_stats();
    const now = performance.now();
    const rate = ref_rb_rate.current;
    if (now - rate.at >= 1000) {
      rate.rate = rate.at ? (s.rollbacks - rate.count) * 1000 / (now - rate.at) : 0;
      rate.at = now;
      rate.count = s.rollbacks;
    }
    const rb = ref_rb.current;
    if (rb) {
      const danger = s.stalled || s.depth >= s.max_depth;
      const warn = s.depth >= s.max_depth * 0.7;
      rb.style.color = danger ? "#ff5555" : warn ? "#ffd34c" : "#88ff88";
      set_inner_text(
        ref_rb,
        `RB D:${s.depth}/${s.max_depth} C:${s.confirmed} P:${s.present}` +
        ` RB/s:${rate.rate.toFixed(1)} PEAK:${s.peak_depth}` +
        (s.stalled ? " STALL" : "") +
        (s.catching_up ? " CATCHUP" : "") +
        (s.mismatch ? ` MIS:${s.mismatch}` : "") +
        (s.desyncs ? ` DES:${s.desyncs}` : "")
      );
    }
    if (now - ref_snap_at.current >= 1000) {
      ref_snap_at.current = now;
      const st = driver.snapshot_stats();
      set_inner_text(ref_snap, `SNAP ${st.frames.count}f ${st.mb}MB`);
    }
  };


  useCallbacks(
    lfw?.world.callbacks,
    useMemo<IWorldCallbacks>(() => ({
      on_ups_update: (ups, _score, speed) => {
        set_inner_text(ref_ups, "UPS:" + ups.toFixed(0) + ` ×${speed!.toFixed(2)}`);
      },
      on_fps_update: (fps) => {
        set_inner_text(ref_fps, "FPS:" + fps.toFixed(0));
        const world = lfw?.world;
        if (!world) return;
        const { rtt, lead: k } = Ditto.Networking;
        set_inner_text(ref_ent, "ENT:" + (world.entities.length + world.ghosts.length));
        set_inner_text(ref_buf, "BUF:" + world.buffs.size);
        set_inner_text(ref_cost, "COST:" + (world.ticker?.cost ?? 0).toFixed(2) + "ms");
        set_inner_text(ref_pair, "PAIR:" + world.pairs_compared);
        set_inner_text(ref_coll, "COLL:" + world.collision_store.size);
        const rs = world.renderer as IRenderStats;
        set_inner_text(ref_rnd, "RND:" + world.render_cost.toFixed(2) + "ms");
        set_inner_text(ref_call, "CALL:" + (rs.render_calls ?? 0) + " B:" + (rs.render_batches ?? 0));
        set_inner_text(ref_ui, "UI:" + (rs.render_cost_ui ?? 0).toFixed(2));
        set_inner_text(ref_bg, "BG:" + (rs.render_cost_bg ?? 0).toFixed(2));
        set_inner_text(ref_ent_rnd, "ENT:" + (rs.render_cost_ent ?? 0).toFixed(2) + " " + (rs.render_entities_shown ?? 0));
        set_inner_text(ref_span, "SPAN:" + (world.ticker?.span ?? 1).toFixed(2));
        set_inner_text(ref_rtt, "RTT:" + (rtt ? rtt + "ms" : "--"));
        set_inner_text(ref_k, "K:" + (k ?? "--"));
        update_rollback_stats();
      }
    }), [lfw])
  )
  useCallbacks(
    lfw?.callbacks,
    useMemo<ILFWCallback>(() => ({
      on_progress: (content, progress) => {
        const el = ref_loading.current;
        if (el) {
          el.style.display = '';
          el.innerText = `${content}, ${progress}%`;
          el.style.transition = ''
          el.style.opacity = '1'
        }
        window.clearTimeout(ref_tid.current);
        window.clearTimeout(ref_tid2.current);
        ref_tid.current = window.setTimeout(() => {
          if (el) {
            el.style.transition = 'opacity 150ms'
            el.style.opacity = '0'
          }
          ref_tid2.current = window.setTimeout(() => {
            if (el) el.style.display = 'none'
          }, 150)
        }, 1000)
      }
    }), [])
  )
  return (
    <div className={csses.dev_stats_view}>
      <div className={csses.dev_stats_view_counts}>
        <span ref={ref_fps} />
        <span ref={ref_span} />
        <span ref={ref_ups} />
      </div>
      <div className={csses.dev_stats_view_counts}>
        <span ref={ref_ent} />
        <span ref={ref_buf} />
        <span ref={ref_cost} />
        <span ref={ref_pair} />
      </div>
      <div className={csses.dev_stats_view_counts}>
        <span ref={ref_rnd} />
        <span ref={ref_rtt} />
        <span ref={ref_k} />
        <span ref={ref_coll} />
      </div>
      <div className={csses.dev_stats_view_counts}>
        <span ref={ref_call} />
        <span ref={ref_ui} />
        <span ref={ref_bg} />
        <span ref={ref_ent_rnd} />
      </div>
      <div ref={ref_rb_row} className={classNames(csses.dev_stats_view_counts, csses.dev_stats_view_rb)}>
        <span ref={ref_rb} />
        <span ref={ref_snap} />
      </div>
      <span ref={ref_loading} className={csses.dev_stats_view_loading} />
    </div>
  );
}