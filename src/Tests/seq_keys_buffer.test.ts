import { SeqKeys } from "@/LFW/controller/SeqKeys";

function make(keys: string): SeqKeys<{ etc: string }> {
  return new SeqKeys<{ etc: string }>(keys, { etc: "0" });
}

describe("SeqKeys: 字节快照", () => {
  test("write / read 往返", () => {
    const a = make("djdj");
    a.idx = 3;
    a.hit = 1;

    const view = new DataView(new ArrayBuffer(SeqKeys.BYTES));
    expect(a.write(view, 0)).toBe(SeqKeys.BYTES);
    expect(view.getUint8(0)).toBe(3);
    expect(view.getUint8(1)).toBe(1);

    const b = make("djdj");
    expect(b.read(view, 0)).toBe(SeqKeys.BYTES);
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

    const view = new DataView(new ArrayBuffer(list.length * SeqKeys.BYTES));
    let at = 0;
    for (const s of list) at += s.write(view, at);
    expect(at).toBe(list.length * SeqKeys.BYTES);

    const dst = [make("djdj"), make("dddd"), make("dada"), make("djjj")];
    at = 0;
    for (const s of dst) at += s.read(view, at);
    expect(at).toBe(list.length * SeqKeys.BYTES);

    expect(dst.map((s) => s.idx)).toEqual(list.map((s) => s.idx));
    expect(dst.map((s) => s.hit)).toEqual(list.map((s) => s.hit));
  });
});
