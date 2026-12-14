import { ByteWriter } from "@/LFW/utils/ByteWriter";
import { ByteReader } from "@/LFW/utils/ByteReader";

describe("ByteWriter/ByteReader", () => {
  test("u32_arr 长度前缀为 u32，超过 65535 个元素也能往返", () => {
    const arr = new Array<number>(70000);
    for (let i = 0; i < arr.length; i++) arr[i] = i;
    const view = new DataView(new ArrayBuffer(4 + arr.length * 4));
    new ByteWriter(view).u32_arr(arr);
    const out: number[] = [];
    new ByteReader(view).u32_arr(out);
    expect(out.length).toBe(arr.length);
    expect(out[0]).toBe(0);
    expect(out[69999]).toBe(69999);
  });

  test("u32_arr 空数组往返", () => {
    const view = new DataView(new ArrayBuffer(8));
    new ByteWriter(view).u32_arr([]);
    const out = [1, 2, 3];
    new ByteReader(view).u32_arr(out);
    expect(out).toEqual([]);
  });
});