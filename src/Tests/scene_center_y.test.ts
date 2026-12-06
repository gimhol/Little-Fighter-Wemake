import { scene_center_y } from '../LFW/utils/math/scene_center_y';

describe('场景在相机矩形内纵向居中', () => {
  test('矩形比场景高时上下各留一半', () => {
    expect(scene_center_y(956, 450)).toBe(-253);
    expect(scene_center_y(600, 550)).toBe(-25);
    expect(scene_center_y(450, 450)).toBe(0);
  });

  test('场景不低于矩形时不偏移', () => {
    expect(scene_center_y(450, 550)).toBe(0);
    expect(scene_center_y(450, 956)).toBe(0);
  });

  test('无效尺寸不偏移', () => {
    expect(scene_center_y(0, 450)).toBe(0);
    expect(scene_center_y(956, 0)).toBe(0);
    expect(scene_center_y(-1, 450)).toBe(0);
    expect(scene_center_y(Number.NaN, 450)).toBe(0);
    expect(scene_center_y(956, Number.NaN)).toBe(0);
    expect(scene_center_y(Number.POSITIVE_INFINITY, 450)).toBe(0);
    expect(scene_center_y(956, Number.POSITIVE_INFINITY)).toBe(0);
  });
});
