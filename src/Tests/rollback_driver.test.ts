jest.mock("@/pages/network/LFWNetworkDriver", () => {
  class FakeDriver {
    debugging = true;
    self_check = false;
    conn: unknown = null;
    lfw: any = null;
    resp: unknown = null;
    _failed = false;
    _suspended = false;
    _snapshot1: unknown;
    _snapshot2: unknown;
    _datas: unknown;
    _randoms: unknown;
    _objects: unknown;
    _events: unknown;
    _suspicious: unknown;
    set_catchup(n: number) {
      if (this.lfw) this.lfw.world.extra_steps = n;
    }
    apply_bot_events() { }
    dump_snapshots() { }
    on_tick(resp: any) {
      if (this._failed) return;
      if (typeof resp?.seq !== "number") return;
      (this as any).on_tick_data?.(resp);
    }
  }
  return { LFWNetworkDriver: FakeDriver };
});

import { RollbackNetworkDriver } from "@/pages/network/RollbackNetworkDriver";
import { WSlot, W_NUM_SLOTS } from "@/LFW/rollback/IWorldSnapshot";
import { MsgEnum, type IRespTick } from "@/Net";
import type { LFW } from "@/LFW/LFW";
import type { Connection } from "@/pages/network/Connection";

interface IFakeWorld {
  extra_steps: number;
  replaying: boolean;
  stage: { id: string };
  sleeps: number;
  wakes: number;
  steps: number;
  steps_while_replaying: number;
  restore_calls: number[];
  sleep(): void;
  awake(): void;
  step(): void;
  capture_snapshot(frame: number, out?: unknown): any;
  restore_snapshot(snap: any): boolean;
}

function make_world(): IFakeWorld {
  const world: IFakeWorld = {
    extra_steps: 0,
    replaying: false,
    stage: { id: "" },
    sleeps: 0,
    wakes: 0,
    steps: 0,
    steps_while_replaying: 0,
    restore_calls: [],
    sleep() { this.sleeps++; },
    awake() { this.wakes++; },
    step() {
      this.steps++;
      if (this.replaying) this.steps_while_replaying++;
    },
    capture_snapshot(frame: number) {
      const nums = new Array<number>(W_NUM_SLOTS).fill(0);
      nums[WSlot.FRAME] = frame;
      nums[WSlot.SAFE] = 1;
      return { nums, safe: true };
    },
    restore_snapshot(snap: any) {
      this.restore_calls.push(snap.nums[WSlot.FRAME]);
      return true;
    },
  };
  return world;
}

function make_driver(world: IFakeWorld) {
  const driver = new RollbackNetworkDriver(2);
  driver.self_check = false;
  const lfw = {
    world,
    cmds: [] as string[],
    keyboard: {},
    pointings: {},
    layers: { reset_page() { } },
    reset_game_time() { },
    mt: { debugging: false, reset() { } },
  };
  const sent: { seq: number; cmds: string[] }[] = [];
  const conn = {
    client: { id: "me" },
    send_nowait(_type: unknown, msg: { seq: number; cmds?: string[] }) {
      sent.push({ seq: msg.seq, cmds: msg.cmds ?? [] });
    },
  };
  driver.lfw = lfw as unknown as LFW;
  driver.conn = conn as unknown as Connection;
  (driver as unknown as { on_start(): void }).on_start();
  return { driver, lfw, sent };
}

function tick(driver: RollbackNetworkDriver) {
  driver.before_update();
  driver.after_update();
}

function frame_resp(seq: number, cmds: string[] = []): IRespTick {
  return {
    type: MsgEnum.Tick,
    seq,
    reqs: [{ type: MsgEnum.Tick, is_req: true, pid: "", client_id: "me", cmds }],
    is_resp: true,
    pid: "",
  };
}

describe("RollbackNetworkDriver", () => {
  test("第 0 帧确认前保持休眠", () => {
    const world = make_world();
    const { driver } = make_driver(world);
    driver.before_update();
    expect(world.sleeps).toBeGreaterThan(0);
  });

  test("持续送入输入时按每 tick 一帧推进，不 sleep", () => {
    const world = make_world();
    const { driver } = make_driver(world);
    for (let seq = 0; seq < 8; seq++) driver.on_tick(frame_resp(seq));
    const sleeps_before = world.sleeps;
    for (let i = 0; i < 6; i++) tick(driver);
    expect(world.sleeps).toBe(sleeps_before);
    expect(driver.stats.frame).toBe(6);
    expect(driver.stats.confirmed).toBe(7);
  });

  test("缺远端输入时先预测，权威输入到达后回滚重演", () => {
    const world = make_world();
    const { driver } = make_driver(world);

    driver.on_tick(frame_resp(0));
    driver.on_tick(frame_resp(1));
    world.sleeps = 0;
    tick(driver);
    tick(driver);
    tick(driver);
    tick(driver);
    expect(driver.stats.frame).toBe(4);
    expect(world.restore_calls.length).toBe(0);

    driver.on_tick(frame_resp(2, ["KEY_EVENT --p=2 --s=1 --c=a --n=a"]));
    driver.on_tick(frame_resp(3));
    tick(driver);

    expect(world.restore_calls).toEqual([2]);
    expect(world.steps_while_replaying).toBe(2);
    expect(driver.stats.frame).toBe(5);
    expect(driver.stats.present).toBe(5);
  });

  test("预测深度超过窗口时暂停等待", () => {
    const world = make_world();
    const { driver } = make_driver(world);
    driver.on_tick(frame_resp(0));
    const limit = RollbackNetworkDriver.SNAPSHOT_WINDOW;
    for (let i = 0; i <= limit + 2; i++) tick(driver);
    expect(world.sleeps).toBeGreaterThan(0);
    expect(driver.stats.frame).toBeLessThanOrEqual(limit + 1);
  });

  test("本地输入提前 lead 帧上报，且每帧只上报一次", () => {
    const world = make_world();
    const { driver, sent } = make_driver(world);
    driver.on_tick(frame_resp(0));
    tick(driver);
    tick(driver);
    const seqs = sent.map(v => v.seq);
    expect(seqs).toContain(2);
    expect(seqs).toContain(3);
    expect(seqs.filter(v => v === 2).length).toBe(1);
    expect(seqs.filter(v => v === 3).length).toBe(1);
  });

  test("快照不安全（闯关模式）时降级为等待权威输入", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => { });
    const world = make_world();
    world.capture_snapshot = (frame: number) => {
      const nums = new Array<number>(W_NUM_SLOTS).fill(0);
      nums[WSlot.FRAME] = frame;
      nums[WSlot.SAFE] = 0;
      return { nums, strs: [] };
    };
    const { driver } = make_driver(world);
    driver.on_tick(frame_resp(0));
    driver.on_tick(frame_resp(1));

    tick(driver);
    expect(driver.stats.predicted).toBe(false);
    expect(world.sleeps).toBeGreaterThan(0);
    expect(driver.stats.frame).toBe(0);

    driver.on_tick(frame_resp(2));
    tick(driver);
    expect(driver.stats.frame).toBe(1);
    warn.mockRestore();
  });

  test("快照重新安全后自动恢复预测", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => { });
    const world = make_world();
    let safe = false;
    world.capture_snapshot = (frame: number) => {
      const nums = new Array<number>(W_NUM_SLOTS).fill(0);
      nums[WSlot.FRAME] = frame;
      nums[WSlot.SAFE] = safe ? 1 : 0;
      return { nums, strs: [] };
    };
    const { driver } = make_driver(world);
    driver.on_tick(frame_resp(0));
    driver.on_tick(frame_resp(1));

    tick(driver);
    expect(driver.stats.predicted).toBe(false);

    safe = true;
    driver.on_tick(frame_resp(2));
    tick(driver);
    expect(driver.stats.predicted).toBe(true);
    expect(driver.stats.frame).toBe(1);

    tick(driver);
    tick(driver);
    expect(driver.stats.frame).toBe(3);
    warn.mockRestore();
  });

  test("归队后一次 update 批量重演积压帧，追平即停止", () => {
    const world = make_world();
    const { driver, sent } = make_driver(world);
    for (let seq = 0; seq < 6; seq++) driver.on_tick(frame_resp(seq));
    for (let i = 0; i < 4; i++) tick(driver);
    expect(driver.stats.frame).toBe(4);
    expect(driver.stats.catching_up).toBe(false);

    driver.begin_rejoin(
      Array.from({ length: 20 }, (_, i) => frame_resp(6 + i)),
      26,
    );
    expect(driver.stats.confirmed).toBe(25);
    expect(driver.stats.catching_up).toBe(true);
    expect(sent.filter(v => v.seq === 26 || v.seq === 27).map(v => v.cmds)).toEqual([[], []]);

    tick(driver);
    expect(driver.stats.catching_up).toBe(false);
    expect(driver.stats.frame).toBe(27);
    expect(sent[sent.length - 1].seq).toBe(28);
  });

  test("积压超过单次预算时分批追，且不回发过期输入", () => {
    const world = make_world();
    const { driver, sent } = make_driver(world);
    for (let seq = 0; seq < 6; seq++) driver.on_tick(frame_resp(seq));
    for (let i = 0; i < 4; i++) tick(driver);

    driver.begin_rejoin(
      Array.from({ length: 100 }, (_, i) => frame_resp(6 + i)),
      106,
    );
    expect(driver.stats.confirmed).toBe(105);

    const before = sent.length;
    tick(driver);
    expect(driver.stats.catching_up).toBe(true);
    expect(driver.stats.frame).toBe(69);
    expect(sent.length).toBe(before);

    tick(driver);
    expect(driver.stats.catching_up).toBe(false);
    expect(driver.stats.frame).toBe(107);
    expect(sent[sent.length - 1].seq).toBe(108);
  });

  test("快进不逐帧存快照，只保留窗口尾部", () => {
    const world = make_world();
    const { driver } = make_driver(world);
    for (let seq = 0; seq < 6; seq++) driver.on_tick(frame_resp(seq));
    for (let i = 0; i < 4; i++) tick(driver);

    driver.begin_rejoin(
      Array.from({ length: 100 }, (_, i) => frame_resp(6 + i)),
      106,
    );
    tick(driver);
    tick(driver);
    expect(driver.stats.catching_up).toBe(false);

    const snapshots = (driver as unknown as { _snapshots: Map<number, unknown> })._snapshots;
    expect(snapshots.size).toBeGreaterThan(0);
    expect(snapshots.size).toBeLessThanOrEqual(RollbackNetworkDriver.SNAPSHOT_WINDOW + 2);
    expect(Math.min(...snapshots.keys())).toBeGreaterThanOrEqual(
      driver.stats.frame - RollbackNetworkDriver.SNAPSHOT_WINDOW,
    );
  });

  test("追帧目标钉在归队时的 confirmed，不被新到的 tick 带跑", () => {
    const world = make_world();
    const { driver, sent } = make_driver(world);
    for (let seq = 0; seq < 6; seq++) driver.on_tick(frame_resp(seq));
    for (let i = 0; i < 4; i++) tick(driver);

    driver.begin_rejoin(
      Array.from({ length: 20 }, (_, i) => frame_resp(6 + i)),
      26,
    );
    expect(driver.stats.confirmed).toBe(25);

    driver.on_tick(frame_resp(26));
    driver.on_tick(frame_resp(27));
    expect(driver.stats.confirmed).toBe(27);

    tick(driver);
    expect(driver.stats.catching_up).toBe(false);
    expect(driver.stats.frame).toBe(27);
    expect(sent[sent.length - 1].seq).toBe(28);
  });

  test("回滚后换成权威输入的重演不算 replay mismatch", () => {
    const world = make_world();
    const hashable = world as unknown as {
      entities: unknown[];
      ghosts: unknown[];
      buffs: Map<unknown, unknown>;
      game_time: number;
      lfw?: { cmds: string[] };
    };
    Object.assign(hashable, {
      entities: [],
      ghosts: [],
      buffs: new Map(),
      game_time: 0,
    });
    world.step = () => { hashable.game_time += hashable.lfw?.cmds.length ? 1 : 0; };

    const { driver, lfw } = make_driver(world);
    hashable.lfw = lfw;
    driver.self_check = true;

    for (const seq of [0, 1, 3, 4]) driver.on_tick(frame_resp(seq));
    for (let i = 0; i < 5; i++) tick(driver);

    driver.on_tick(frame_resp(2, ["KEY_EVENT --p=1 --s=1 --c=a --n=a"]));
    tick(driver);

    expect(world.restore_calls.length).toBeGreaterThan(0);
    expect(driver.stats.mismatch).toBe(0);
  });

  test("回滚清理失效的 final hash，避免旧 hash 触发假 desync", () => {
    const world = make_world();
    const { driver } = make_driver(world);
    for (let seq = 0; seq < 6; seq++) driver.on_tick(frame_resp(seq));
    for (let i = 0; i < 4; i++) tick(driver);

    const inner = driver as any;
    const frame = Math.min(...inner._snapshots.keys());
    const parts = { all: 1, rng: 1, entities: 1, world: 1 };
    inner._hashes.set(frame, 1);
    inner._final_hashes.set(frame, parts);
    inner._final_hashes.set(frame + 1, parts);
    inner._last_final = { frame: frame + 1, parts };
    inner._reported_frame = frame + 1;

    expect(inner._rollback_to(frame)).toBe(true);
    expect(inner._hashes.has(frame)).toBe(false);
    expect(inner._final_hashes.has(frame)).toBe(false);
    expect(inner._final_hashes.has(frame + 1)).toBe(false);
    expect(inner._last_final?.frame ?? -1).toBeLessThan(frame);
    expect(inner._reported_frame).toBeLessThan(frame);
  });
});
