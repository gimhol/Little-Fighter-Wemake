import { SeqKeys } from "@/LFW/controller/SeqKeys";
import { ByteReader } from "@/LFW/utils/ByteReader";
import { ByteWriter } from "@/LFW/utils/ByteWriter";

const SEQ_BYTES = 2;

function make(keys: string): SeqKeys<{ etc: string }> {
  return new SeqKeys<{ etc: string }>(keys, { etc: "0" });
}

describe("SeqKeys: 字节快照", () => {
  test("write / read 往返", () => {
    const a = make("djdj");
    a.idx = 3;
    a.hit = 1;

    const view = new DataView(new ArrayBuffer(SEQ_BYTES));
    const w = new ByteWriter(view);
    a.write(w);
    expect(w.off).toBe(SEQ_BYTES);
    expect(view.getUint8(0)).toBe(3);
    expect(view.getUint8(1)).toBe(1);

    const b = make("djdj");
    const r = new ByteReader(view);
    b.read(r);
    expect(r.off).toBe(SEQ_BYTES);
    expect(b.idx).toBe(3);
    expect(b.hit).toBe(1);
    expect(b.keys).toBe("djdj");
  });

  test("多个 SeqKeys 首尾相接", () => {
    const list = [make("djdj"), make("dddd"), make("dada"), make("djjj")];
    list.forEach((s, i) => {
      s.idx = i;
      s.hit = i % 2;
    });

    const view = new DataView(new ArrayBuffer(list.length * SEQ_BYTES));
    const w = new ByteWriter(view);
    for (const s of list) s.write(w);
    expect(w.off).toBe(list.length * SEQ_BYTES);

    const dst = [make("djdj"), make("dddd"), make("dada"), make("djjj")];
    const r = new ByteReader(view);
    for (const s of dst) s.read(r);
    expect(r.off).toBe(list.length * SEQ_BYTES);

    expect(dst.map((s) => s.idx)).toEqual(list.map((s) => s.idx));
    expect(dst.map((s) => s.hit)).toEqual(list.map((s) => s.hit));
  });
});
