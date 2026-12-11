import { WSlot, type IWorldSnapshot } from "@/LFW/rollback/IWorldSnapshot";
import { hash_world_parts, type IWorldHash } from "@/LFW/rollback/state_hash";
import { estimate_snapshot_breakdown, estimate_snapshot_size, snapshot_report as build_snapshot_report } from "./snapshot_size";
import { MsgEnum, type IBotEvent, type IRespTick, type TRejoinTick } from "@/Net";
import type { IRespKeyTick } from "@/Net/IMsg_KeyTick";
import { LFWNetworkDriver } from "./LFWNetworkDriver";

const TAG = 'RollbackNetworkDriver';

interface IFrameInput {
  cmds: string[];
  bot_events: IBotEvent[];
}

interface IPendingFrame {
  frame: number;
  cmds: string[];
}

function same_cmds(a: readonly string[], b: readonly string[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export class RollbackNetworkDriver extends LFWNetworkDriver {
  static readonly SNAPSHOT_WINDOW = 32;
  static readonly MAX_PIPELINE = 16;
  static readonly CATCHUP_MAX_STEPS = 64;
  static readonly CATCHUP_BUDGET_MS = 8;

  readonly input_delay: number;

  override debugging = false;
  self_check = true;

  protected _confirmed = -1;
  protected _frame = 0;
  protected _present = 0;
  protected readonly _inputs = new Map<number, IFrameInput>();
  protected readonly _local = new Map<number, string[]>();
  protected readonly _simulated = new Map<number, string[]>();
  protected readonly _snapshots = new Map<number, IWorldSnapshot>();
  protected readonly _hashes = new Map<number, number>();
  protected readonly _final_hashes = new Map<number, IWorldHash>();
  protected readonly _peer_hashes = new Map<number, Map<string, IWorldHash>>();
  protected _last_final?: { frame: number; parts: IWorldHash };
  protected _reported_frame = -1;
  protected _desyncs = 0;
  protected _mismatch = 0;
  protected readonly _pool: IWorldSnapshot[] = [];
  protected _dirty = -1;
  protected _predictive = true;
  protected _starved = true;
  protected _stall_warned = false;
  protected _rollbacks = 0;
  protected _peak_depth = 0;
  protected _pending?: IPendingFrame;
  protected _catching_up = false;
  protected _catchup_until = -1;

  constructor(input_delay: number = 2) {
    super();
    this.input_delay = Math.max(1, Math.floor(input_delay));
    this.debugging = false;
    if (typeof window !== 'undefined')
      (window as unknown as { rollbackDriver?: RollbackNetworkDriver }).rollbackDriver = this;
  }

  get lead(): number { return this.input_delay }

  override get rejoin_seq(): number { return this._confirmed + 1 }

  get stats(): { confirmed: number; frame: number; present: number; predicted: boolean; catching_up: boolean; mismatch: number; desyncs: number } {
    return {
      confirmed: this._confirmed,
      frame: this._frame,
      present: this._present,
      predicted: this._predictive,
      catching_up: this._catching_up,
      mismatch: this._mismatch,
      desyncs: this._desyncs,
    };
  }

  dev_stats() {
    return {
      depth: Math.max(0, this._present - this._confirmed),
      max_depth: Math.max(2, RollbackNetworkDriver.MAX_PIPELINE - this.input_delay - 1),
      confirmed: this._confirmed,
      present: this._present,
      stalled: !this._predictive || this._starved,
      catching_up: this._catching_up,
      rollbacks: this._rollbacks,
      peak_depth: this._peak_depth,
      mismatch: this._mismatch,
      desyncs: this._desyncs,
    };
  }

  snapshot_stats(breakdown = false) {
    const frames = Array.from(this._snapshots.keys()).sort((a, b) => a - b);
    const total_seen = new WeakSet<object>();
    const per_frame: { frame: number; bytes: number; entities: number; buffs: number }[] = [];
    let bytes = 0;
    let entities = 0;
    let buffs = 0;
    for (const frame of frames) {
      const snap = this._snapshots.get(frame)!;
      bytes += estimate_snapshot_size(snap, total_seen);
      entities += snap.entities.length;
      buffs += snap.buffs.length;
      per_frame.push({
        frame,
        bytes: estimate_snapshot_size(snap),
        entities: snap.entities.length,
        buffs: snap.buffs.length,
      });
    }
    const latest = frames.length ? this._snapshots.get(frames[frames.length - 1]) : void 0;
    return {
      frames: {
        from: frames[0] ?? -1,
        to: frames[frames.length - 1] ?? -1,
        count: frames.length,
      },
      confirmed: this._confirmed,
      frame: this._frame,
      present: this._present,
      predicted: this._predictive,
      entities,
      buffs,
      bytes,
      mb: Math.round(bytes / 1048576 * 100) / 100,
      per_frame,
      breakdown: breakdown && latest ? estimate_snapshot_breakdown(latest) : void 0,
    };
  }

  dump_snapshot(frame?: number, pretty = false): string | undefined {
    const frames = Array.from(this._snapshots.keys());
    const target = frame ?? (frames.length ? Math.max(...frames) : void 0);
    if (target === void 0) return void 0;
    const snap = this._snapshots.get(target);
    if (!snap) return void 0;
    const seen = new WeakSet<object>();
    return JSON.stringify(snap, (_key, value) => {
      if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
      if (typeof value !== 'object' || value === null) return value;
      if (ArrayBuffer.isView(value)) return Array.from(value as unknown as ArrayLike<number>);
      if (seen.has(value)) return '[Circular]';
      seen.add(value);
      if (Array.isArray(value)) return value;
      const proto = Object.getPrototypeOf(value);
      if (proto === Object.prototype || proto === null) return value;
      const ctor = (value as { constructor?: { name?: string } }).constructor?.name;
      return `[${ctor ?? 'Object'}]`;
    }, pretty ? 2 : 0);
  }

  snapshot_report(frame?: number) {
    const frames = Array.from(this._snapshots.keys()).sort((a, b) => a - b);
    const target = frame ?? (frames.length ? frames[frames.length - 1] : void 0);
    if (target === void 0) return void 0;
    const snap = this._snapshots.get(target);
    if (!snap) return void 0;
    return build_snapshot_report(snap);
  }

  protected override on_start(): void {
    this._confirmed = -1;
    this._frame = 0;
    this._present = 0;
    this._dirty = -1;
    this._predictive = true;
    this._starved = true;
    this._inputs.clear();
    this._local.clear();
    this._simulated.clear();
    this._snapshots.clear();
    this._pool.length = 0;
    this._hashes.clear();
    this._final_hashes.clear();
    this._peer_hashes.clear();
    this._last_final = void 0;
    this._reported_frame = -1;
    this._desyncs = 0;
    this._mismatch = 0;
    this._pending = void 0;
    this._catching_up = false;
    this._catchup_until = -1;
    for (let seq = 0; seq < this.input_delay; seq++) this._local.set(seq, []);
    this.set_catchup(0);
    for (let seq = 1; seq < this.input_delay; seq++) this.send_input(seq, []);
    this.lfw?.world.sleep();
  }

  begin_rejoin(resps: TRejoinTick[], next_seq: number): void {
    const { lfw } = this;
    if (!lfw || this._failed) return;
    void next_seq;
    this._suspended = false;
    for (const resp of resps) this._ingest(resp as unknown as IRespTick);
    this._resend_future_inputs();
    for (let seq = this._confirmed + 1; seq <= this._confirmed + this.input_delay; seq++) {
      if (this._inputs.has(seq) || this._local.has(seq)) continue;
      this.send_input(seq, []);
    }
    this._starved = this._confirmed < 0;
    this._stall_warned = false;
    if (this._starved) return;
    this._catchup_until = this._confirmed + 1;
    this._catching_up = this._catchup_until > this._frame;
    if (!this._catching_up) this._catchup_until = -1;
    lfw.world.awake();
  }

  protected on_tick_data(resp: IRespTick | IRespKeyTick): void {
    this._ingest(resp);
    if (this._failed) return;
    if (this._confirmed < 0) return;
    if (this._starved) {
      this._starved = false;
      this._stall_warned = false;
      this._resend_future_inputs();
      this.lfw?.world.awake();
    }
  }

  protected _resend_future_inputs(): void {
    const from = this._confirmed + 1;
    const to = this._present + this.input_delay;
    for (let seq = from; seq <= to; seq++) {
      const cmds = this._local.get(seq);
      if (!cmds) continue;
      this.send_input(seq, cmds);
    }
  }

  protected _ingest(resp: IRespTick | IRespKeyTick): void {
    const seq = resp.seq;
    if (typeof seq !== 'number') return;
    if (this._inputs.has(seq)) return;
    const cmds: string[] = [];
    for (const req of resp.reqs ?? []) {
      const list = req.cmds;
      if (!list?.length) continue;
      for (let i = 0; i < list.length; i++) cmds.push(list[i]);
    }
    this._inputs.set(seq, { cmds, bot_events: resp.bot_events ?? [] });
    while (this._inputs.has(this._confirmed + 1)) this._confirmed++;

    const me = this.conn?.client?.id;
    for (const req of resp.reqs ?? []) {
      const cid = req.client_id;
      const hf = req._hf;
      const hash = req._h;
      if (!cid || cid === me) continue;
      if (typeof hf !== 'number' || typeof hash !== 'number') continue;
      const mine = this._final_hashes.get(hf);
      if (mine !== void 0) {
        if (mine.all !== hash) this._report_desync(hf, cid, mine, {
          all: hash,
          rng: req._hr ?? 0,
          entities: req._he ?? 0,
          world: req._hw ?? 0,
        });
        continue;
      }
      let peers = this._peer_hashes.get(hf);
      if (!peers) this._peer_hashes.set(hf, peers = new Map());
      peers.set(cid, {
        all: hash,
        rng: req._hr ?? 0,
        entities: req._he ?? 0,
        world: req._hw ?? 0,
      });
    }

    if (seq < this._frame) {
      const used = this._simulated.get(seq);
      if (used && !same_cmds(used, cmds)) {
        if (this._dirty < 0 || seq < this._dirty) this._dirty = seq;
      }
    }
  }

  protected _capture_local_input(target_frame: number): void {
    const { lfw, conn } = this;
    if (!lfw || !conn) return;
    if (this._catching_up && target_frame < this._confirmed) return;
    const me = conn.client;
    const seq = target_frame + this.input_delay;
    if (this._local.has(seq)) return;
    const cmds = lfw.cmds.map(cmd => (me?.id ? `${cmd} --i=${me.id}` : cmd));
    lfw.cmds.length = 0;
    this._local.set(seq, cmds);
    const report = this._next_report();
    this.send_input(seq, cmds, report);
  }

  protected send_input(seq: number, cmds: string[], report?: { frame: number; parts: IWorldHash }): void {
    if (!report)
      return this.conn?.send_nowait(MsgEnum.Tick, { seq, cmds });
    const { frame, parts } = report;
    this.conn?.send_nowait(MsgEnum.Tick, {
      seq,
      cmds,
      _hf: frame,
      _h: parts.all,
      _hr: parts.rng,
      _he: parts.entities,
      _hw: parts.world,
    });
  }

  protected _next_report(): { frame: number; parts: IWorldHash } | undefined {
    const last = this._last_final;
    if (!last || last.frame <= this._reported_frame) return void 0;
    this._reported_frame = last.frame;
    return last;
  }

  protected _frame_input(frame: number): { cmds: string[]; bot_events: IBotEvent[] } {
    const input = this._inputs.get(frame);
    if (input) return input;
    return { cmds: this._local.get(frame) ?? [], bot_events: [] };
  }

  protected _capture_snapshot(frame: number): void {
    const { lfw } = this;
    if (!lfw || !this._predictive) return;
    const reuse = this._pool.pop();
    const snap = lfw.world.capture_snapshot(frame, reuse);
    this._snapshots.set(frame, snap);
    if (!snap.nums[WSlot.SAFE]) {
      console.warn(
        `[${TAG}] snapshot unsafe at frame ${frame}` +
        ` (stage="${lfw.world.stage.id}"), suspend prediction`
      );
      this._suspend(frame);
    }
  }

  protected _drop_snapshots_from(frame: number): void {
    for (const [k, v] of this._snapshots) {
      if (k < frame) continue;
      this._snapshots.delete(k);
      this._pool.push(v);
    }
  }

  protected _trim_snapshots(): void {
    const min = this._frame - RollbackNetworkDriver.SNAPSHOT_WINDOW;
    for (const [k, v] of this._snapshots) {
      if (k >= min) continue;
      this._snapshots.delete(k);
      this._pool.push(v);
    }
    for (const k of this._hashes.keys()) {
      if (k >= min) continue;
      this._hashes.delete(k);
    }
    const input_min = this._frame - RollbackNetworkDriver.SNAPSHOT_WINDOW * 4;
    for (const k of this._inputs.keys()) if (k < input_min) this._inputs.delete(k);
    for (const k of this._simulated.keys()) if (k < input_min) this._simulated.delete(k);
    for (const k of this._local.keys()) if (k < input_min) this._local.delete(k);
    for (const k of this._final_hashes.keys()) if (k < input_min) this._final_hashes.delete(k);
    for (const k of this._peer_hashes.keys()) if (k < input_min) this._peer_hashes.delete(k);
  }

  protected _drop_hashes_from(frame: number): void {
    for (const k of this._hashes.keys()) if (k >= frame) this._hashes.delete(k);
    for (const k of this._final_hashes.keys()) if (k >= frame) this._final_hashes.delete(k);
    if (!this._last_final || this._last_final.frame < frame) return;
    this._last_final = void 0;
    for (const [k, parts] of this._final_hashes) {
      if (!this._last_final || k > this._last_final.frame)
        this._last_final = { frame: k, parts };
    }
    this._reported_frame = this._last_final?.frame ?? -1;
  }

  protected _rollback_to(frame: number): boolean {
    const { lfw } = this;
    if (!lfw) return false;
    const snap = this._snapshots.get(frame);
    if (!snap) {
      this._fail(`missing snapshot for frame ${frame}`);
      return false;
    }
    if (!lfw.world.restore_snapshot(snap)) {
      this._fail(`restore failed at frame ${frame}`);
      return false;
    }
    this._drop_snapshots_from(frame);
    this._frame = frame;
    this._rollbacks++;
    this._drop_hashes_from(frame);
    for (const [k] of this._simulated) if (k >= frame) this._simulated.delete(k);
    return true;
  }

  protected _apply_dirty(): boolean {
    const from = this._dirty;
    if (from < 0 || from >= this._frame) return true;
    this._dirty = -1;
    return this._rollback_to(from);
  }

  protected _replay_backlog(): void {
    if (!this._apply_dirty()) return;
    if (!this._predictive) return;
    const t0 = performance.now();
    for (let n = 0; n < RollbackNetworkDriver.CATCHUP_MAX_STEPS; n++) {
      if (this._frame >= this._catchup_until) break;
      const frame = this._frame;
      const capture = frame >= this._catchup_until - RollbackNetworkDriver.SNAPSHOT_WINDOW;
      this._step_frame(frame, capture);
      if (!this._predictive || this._failed) return;
      this._frame = frame + 1;
      if (performance.now() - t0 >= RollbackNetworkDriver.CATCHUP_BUDGET_MS) break;
    }
    if (this._frame >= this._catchup_until) {
      this._catching_up = false;
      this._catchup_until = -1;
    }
    this._present = this._frame;
  }

  protected _step_frame(frame: number, capture = true): void {
    const { lfw } = this;
    if (!lfw) return;
    const { world } = lfw;
    if (capture) {
      if (!this._snapshots.has(frame)) this._capture_snapshot(frame);
    } else if (world.stage.is_stage_finish || world.stage.is_chapter_finish) {
      this._suspend(frame);
      return;
    }
    if (!this._predictive) return;
    const input = this._frame_input(frame);
    if (input.bot_events.length)
      this.apply_bot_events({ seq: frame, bot_events: input.bot_events } as IRespTick);
    const cmds = input.cmds;
    this._simulated.set(frame, cmds);
    lfw.cmds.length = 0;
    for (let i = 0; i < cmds.length; i++) lfw.cmds.push(cmds[i]);
    world.replaying = true;
    try {
      world.step();
    } finally {
      world.replaying = false;
      lfw.cmds.length = 0;
    }
    if (this.self_check) this._record_hash(frame);
  }

  protected _record_hash(frame: number): void {
    const { lfw } = this;
    if (!lfw) return;
    const parts = hash_world_parts(lfw.world);
    const hash = parts.all;
    const prev = this._hashes.get(frame);
    if (prev !== void 0 && prev !== hash) {
      this._mismatch++;
      console.error(
        `[${TAG}] replay mismatch at frame ${frame}: ${prev} -> ${hash}` +
        ` (snapshot incomplete or nondeterministic simulation)`
      );
    }
    this._hashes.set(frame, hash);
    if (!this._inputs.has(frame)) return;

    this._final_hashes.set(frame, parts);
    if (!this._last_final || frame > this._last_final.frame)
      this._last_final = { frame, parts };
    const peers = this._peer_hashes.get(frame);
    if (!peers) return;
    for (const [cid, theirs] of peers)
      if (theirs.all !== hash) this._report_desync(frame, cid, parts, theirs);
    this._peer_hashes.delete(frame);
  }

  protected _report_desync(frame: number, client_id: string, mine: IWorldHash, theirs: IWorldHash): void {
    this._desyncs++;
    if (this._desyncs > 10 && this._desyncs % 60) return;
    const diff: string[] = [];
    if (mine.rng !== theirs.rng) diff.push(`rng(${mine.rng}/${theirs.rng})`);
    if (mine.entities !== theirs.entities) diff.push(`entities(${mine.entities}/${theirs.entities})`);
    if (mine.world !== theirs.world) diff.push(`world(${mine.world}/${theirs.world})`);
    console.error(
      `[${TAG}] state mismatch at frame ${frame} peer(${client_id}):` +
      ` ${diff.length ? diff.join(" ") : `all(${mine.all}/${theirs.all})`}`
    );
  }

  protected _suspend(frame: number): void {
    if (!this._predictive) return;
    this._predictive = false;
    this._dirty = -1;
    for (const [, v] of this._snapshots) this._pool.push(v);
    this._snapshots.clear();
    this._pool.length = 0;
    this._hashes.clear();
    this._frame = frame;
    this._present = frame;
    this._pending = void 0;
    this._starved = true;
    this.lfw?.world.sleep();
  }

  protected _fail(reason: string): void {
    if (this._failed) return;
    this._failed = true;
    this._catching_up = false;
    this._catchup_until = -1;
    console.error(`[${TAG}] ${reason}`);
    this.dump_snapshots();
    this.lfw?.world.sleep();
  }

  protected _try_resume(): void {
    const { lfw } = this;
    if (!lfw || this._predictive || this._failed) return;
    const snap = lfw.world.capture_snapshot(this._frame, this._pool.pop());
    if (!snap.nums[WSlot.SAFE]) {
      this._pool.push(snap);
      return;
    }
    this._snapshots.set(this._frame, snap);
    this._predictive = true;
    this._present = this._frame;
    this._dirty = -1;
    this._starved = false;
  }

  before_update = () => {
    const { lfw } = this;
    if (!lfw) return;
    if (this._suspended) return lfw.world.sleep();
    if (this._failed) return lfw.world.sleep();
    if (this._confirmed < 0) {
      this._starved = true;
      return lfw.world.sleep();
    }
    if (!this._predictive) return this._before_update_unpredicted();

    if (this._catching_up) {
      this._replay_backlog();
      if (this._failed) return lfw.world.sleep();
      if (!this._predictive) return;
    }

    this._present++;
    const target = this._present - 1;
    const depth = this._present - this._confirmed;
    if (depth > this._peak_depth) this._peak_depth = depth;

    const max_depth = Math.max(
      2,
      RollbackNetworkDriver.MAX_PIPELINE - this.input_delay - 1,
    );
    if (target - this._confirmed > max_depth) {
      if (!this._stall_warned) {
        this._stall_warned = true;
        console.warn(
          `[${TAG}] prediction stalled: frame=${target}` +
          ` confirmed=${this._confirmed} depth=${max_depth}`
        );
      }
      this._present--;
      this._starved = true;
      return lfw.world.sleep();
    }

    this._capture_local_input(target);

    if (!this._apply_dirty()) return;

    while (this._frame < target && this._predictive) {
      const frame = this._frame;
      this._step_frame(frame);
      if (!this._predictive) return;
      this._frame = frame + 1;
    }
    if (!this._predictive) return;

    if (!this._snapshots.has(target)) this._capture_snapshot(target);
    if (!this._predictive) return;
    const input = this._frame_input(target);
    if (input.bot_events.length)
      this.apply_bot_events({ seq: target, bot_events: input.bot_events } as IRespTick);
    this._pending = { frame: target, cmds: input.cmds };
    lfw.cmds.length = 0;
    for (let i = 0; i < input.cmds.length; i++) lfw.cmds.push(input.cmds[i]);
  };

  after_update = () => {
    const { lfw } = this;
    if (!lfw) return;
    const pending = this._pending;
    this._pending = void 0;
    if (!pending) {
      if (!this._predictive) this._try_resume();
      return;
    }
    this._simulated.set(pending.frame, pending.cmds);
    this._frame = pending.frame + 1;
    if (this.self_check) this._record_hash(pending.frame);
    if (!this._predictive) {
      this._try_resume();
      return;
    }
    this._capture_snapshot(this._frame);
    this._trim_snapshots();
  };

  protected _before_update_unpredicted(): void {
    const { lfw } = this;
    if (!lfw) return;
    const frame = this._frame;
    const input = this._inputs.get(frame);
    if (!input) {
      this._starved = true;
      return lfw.world.sleep();
    }
    this._present = frame + 1;
    this._capture_local_input(frame);
    if (input.bot_events.length)
      this.apply_bot_events({ seq: frame, bot_events: input.bot_events } as IRespTick);
    this._pending = { frame, cmds: input.cmds };
    lfw.cmds.length = 0;
    for (let i = 0; i < input.cmds.length; i++) lfw.cmds.push(input.cmds[i]);
  }
}
