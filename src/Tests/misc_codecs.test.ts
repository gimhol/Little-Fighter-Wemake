import { ByteReader } from "@/LFW/utils/ByteReader";
import { ByteWriter } from "@/LFW/utils/ByteWriter";
import { Buff } from "@/LFW/buff/Buff";
import { Camera } from "@/LFW/Camera";
import { UNSET_NUMBER } from "@/LFW/defines";
import { DatMgr } from "@/LFW/loader/DatMgr";
import { Randoming } from "@/LFW/helper/Randoming";
import { MersenneTwister } from "@/LFW/utils/math/MersenneTwister";

class TestBuff extends Buff { }

describe("misc codecs", () => {

  test("MersenneTwister 往返", () => {
    const a = new MersenneTwister(123);
    a.mark = "rng_mark";
    const view = new DataView(new ArrayBuffer(8192));
    const writer = new ByteWriter(view);
    a.write(writer);
    const b = new MersenneTwister(1);
    const reader = new ByteReader(view);
    b.read(reader);
    expect(reader.off).toBe(writer.off);
    expect(b.pure()).toEqual(a.pure());
  });

  test("恢复期间 Buff.reset 不清理当前世界中的特效实体", () => {
    const world: Record<string, unknown> = {
      restoring: true,
      find_entity: () => undefined,
    };
    const buff = new TestBuff({ world } as never, "buff_id", "kind");
    const effect = { set_frame: jest.fn() };
    (buff as unknown as { _effects: Map<number, unknown> })._effects.set(1, effect);

    buff.reset("buff_id");
    expect(effect.set_frame).not.toHaveBeenCalled();

    world.restoring = false;
    buff.reset("buff_id");
    expect(effect.set_frame).toHaveBeenCalledTimes(1);
  });

  test("Camera 往返", () => {
    const bg = { content_left: -100, content_right: 200, zoom_x: 1, zoom_y: 1, height: 0 };
    const world = { bg } as never;
    const a = new Camera(world);
    a.x = 1;
    a.y = 2;
    a.target_x = 3;
    a.target_y = 4;
    a.vx = 5;
    a.vy = 6;
    a.lock(7, 8);
    a.dest(9, 10);
    bg.content_left = -50;
    bg.content_right = 60;

    const view = new DataView(new ArrayBuffer(1024));
    const writer = new ByteWriter(view);
    a.write(writer);
    const bg2 = { content_left: 0 as number | null, content_right: 0 as number | null };
    const b = new Camera({ bg: bg2 } as never);
    const reader = new ByteReader(view);
    b.read(reader);
    expect(reader.off).toBe(writer.off);
    expect([b.x, b.y, b.target_x, b.target_y, b.vx, b.vy]).toEqual([1, 2, 3, 4, 5, 6]);
    const B = b as unknown as { locked_x: number; locked_y: number; dested_x: number; dested_y: number };
    expect(B.locked_x).toBe(7);
    expect(B.locked_y).toBe(8);
    expect(B.dested_x).toBe(9);
    expect(B.dested_y).toBe(10);
    expect(bg2.content_left).toBe(-50);
    expect(bg2.content_right).toBe(60);

    const c = new Camera({ bg: { content_left: 0 as number | null, content_right: 0 as number | null } } as never);
    const view2 = new DataView(new ArrayBuffer(1024));
    const writer2 = new ByteWriter(view2);
    a.unlock();
    a.undest();
    a.write(writer2);
    c.read(new ByteReader(view2));
    expect(c.locked_x).toBe(UNSET_NUMBER);
    expect(c.dested_x).toBe(UNSET_NUMBER);
  });

  function make_mgr(
    obj: [string, Randoming<number>][],
    bg: [string, Randoming<number>][],
  ): DatMgr {
    const mgr = new DatMgr({} as never);
    (mgr as unknown as Record<string, unknown>)._randomings = new Map(obj);
    (mgr as unknown as Record<string, unknown>)._bg_randomings = new Map(bg);
    return mgr;
  }

  test("DatMgr randomings 往返（含未知池跳过）", () => {
    const k1 = Randoming.create("p1", [1, 2, 3]);
    const k2 = Randoming.create("p2", [4, 5, 6]);
    const k3 = Randoming.create("p3", [7, 8, 9]);
    const A = k2 as unknown as { cur: number[]; taken: number | null };
    A.cur = [5, 6];
    A.taken = 4;
    const a = make_mgr(
      [
        ["k1", k1],
        ["k2", k2],
      ],
      [["k3", k3]],
    );

    const view = new DataView(new ArrayBuffer(4096));
    const writer = new ByteWriter(view);
    (a as unknown as { write_randomings(w: ByteWriter): void }).write_randomings(writer);

    const k2b = Randoming.create("p2", [4, 5, 6]);
    const b = make_mgr(
      [["k2", k2b], ["extra", Randoming.create("extra", [1])]],
      [],
    );
    const reader = new ByteReader(view);
    (b as unknown as { read_randomings(r: ByteReader): void }).read_randomings(reader);
    expect(reader.off).toBe(writer.off);
    const B = k2b as unknown as { cur: number[]; taken: number | null };
    expect(B.cur).toEqual([5, 6]);
    expect(B.taken).toBe(4);
    expect((b as unknown as {
      _randomings: Map<string, unknown>;
    })._randomings.has("extra")).toBe(false);
  });

  test("DatMgr clear 会取消仍在进行的 load", async () => {
    let resolve_index!: (value: unknown) => void;
    const index_loaded = new Promise((resolve) => { resolve_index = resolve; });
    const lfw = {
      resources: { import_json: jest.fn(() => index_loaded) },
      emit_progress: jest.fn(),
    };
    const mgr = new DatMgr(lfw as never);
    const loading = mgr.load(["data.index.json5"]);
    mgr.clear();
    resolve_index({
      data: { objects: [], backgrounds: [], stages: [], bots: [], moves: [], stories: [], directors: [] },
    });
    await expect(loading).rejects.toThrow("cancelled");
    expect(mgr.objects).toEqual([]);
  });
});
