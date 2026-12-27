import { modern_sound_scale } from "../DittoImpl/sounds/Modern";

describe("Modern 音效增益", () => {
  test("3D 实体渲染比例不参与音量衰减", () => {
    expect(modern_sound_scale(true, 0.024)).toBe(1);
    expect(modern_sound_scale(false, 0.5)).toBe(0.5);
    expect(modern_sound_scale(false, 2)).toBe(2);
  });
});
