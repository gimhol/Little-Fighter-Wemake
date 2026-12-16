import { BallController } from "@/LFW/controller/BallController";
import { EMPTY_FRAME_INFO, type IFrameInfo } from "@/LFW/defines";
import type { Entity } from "@/LFW/entity/Entity";
import { ByteReader } from "@/LFW/utils/ByteReader";
import { ByteWriter } from "@/LFW/utils/ByteWriter";

const frame = { id: "5", uid: 12345 } as unknown as IFrameInfo;
const target = { id: 7 } as unknown as Entity;

function make_ctrl(): BallController {
  const players = new Map();
  const datas = {
    frame_num: (_d: unknown, f: IFrameInfo) => (f === frame ? 0 : f === EMPTY_FRAME_INFO ? -1 : -1),
    frame_at: (_d: unknown, i: number) => (i === 0 ? frame : undefined),
    frame_by_uid: (uid: number) => (uid === frame.uid ? frame : undefined),
  };
  const world = { find_entity: (id: number) => (id === 7 ? target : undefined) };
  const entity = { id: 1, data: {}, lfw: { players, datas }, world } as unknown as Entity;
  return new BallController("p1", entity);
}

describe("BallController: 字节快照", () => {
  test("write / read 往返", () => {
    const a = make_ctrl();
    a.chasing = target;
    a.chase_x = 1.5;
    a.chase_y = -2;
    a.chase_z = 3;
    a.frame = frame;
    a.gave_up = true;
    a.dir_x = 0.5;
    a.dir_y = 0;
    a.dir_z = -0.5;
    a.leave_dir = -1;

    const view = new DataView(new ArrayBuffer(2048));
    const w = new ByteWriter(view);
    a.write(w);

    const b = make_ctrl();
    const r = new ByteReader(view);
    b.read(r);
    expect(r.off).toBe(w.off);
    expect(b.chasing).toBe(target);
    expect(b.chase_x).toBe(1.5);
    expect(b.chase_y).toBe(-2);
    expect(b.chase_z).toBe(3);
    expect(b.frame).toBe(frame);
    expect(b.gave_up).toBe(true);
    expect(b.dir_x).toBe(0.5);
    expect(b.dir_y).toBe(0);
    expect(b.dir_z).toBe(-0.5);
    expect(b.leave_dir).toBe(-1);
  });

  test("空 chasing / EMPTY 帧往返", () => {
    const a = make_ctrl();
    const view = new DataView(new ArrayBuffer(2048));
    const w = new ByteWriter(view);
    a.write(w);

    const b = make_ctrl();
    b.chasing = target;
    b.frame = frame;
    const r = new ByteReader(view);
    b.read(r);
    expect(r.off).toBe(w.off);
    expect(b.chasing).toBeNull();
    expect(b.frame).toBe(EMPTY_FRAME_INFO);
    expect(b.gave_up).toBe(false);
  });
});
