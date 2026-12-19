import { cook_cpoint } from "../LFW/dat_translator/cook_cpoint";
import type { ICpoint, IFrameInfo } from "../LFW/defines";

function cook(raw: ICpoint): ICpoint {
  cook_cpoint(raw, {} as IFrameInfo);
  return raw;
}

describe("cook_cpoint", () => {
  test("decrease 保留原符号", () => {
    const cases: Array<[number, number]> = [
      [7, 7],
      [-7, -7],
      [3, 3],
      [10, 10],
    ];
    for (const [raw, expected] of cases) {
      expect(cook({ kind: 1, decrease: raw }).decrease).toBe(expected);
    }
  });

  test("正 injury 才写入硬直标记，负 injury 不写", () => {
    const pos = cook({ kind: 1, injury: 15 });
    expect(pos.injury).toBe(15);
    expect(pos.shaking).toBe(6);
    expect(pos.motionless).toBe(4);

    const neg = cook({ kind: 1, injury: -20 });
    expect(neg.injury).toBe(20);
    expect(neg.shaking).toBeUndefined();
    expect(neg.motionless).toBeUndefined();
  });
});
