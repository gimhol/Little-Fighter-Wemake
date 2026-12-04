import { Defines } from '../LFW/defines/defines';

describe('渲染分辨率预设', () => {
  it('按像素总量升序排列，自动档排最前', () => {
    const presets = Defines.RENDER_RESOLUTION_PRESETS;
    const areas = presets.map(v => v.w * v.h);
    expect(areas).toEqual([...areas].sort((a, b) => a - b));
    expect(presets[0]!.w).toBe(0);
    expect(presets[0]!.h).toBe(0);
  });

  it('按宽高仍能查到正确的下标', () => {
    const presets = Defines.RENDER_RESOLUTION_PRESETS;
    presets.forEach((preset, index) => {
      expect(Defines.render_resolution_index(preset.w, preset.h)).toBe(index);
    });
  });

  it('剔除超过设备像素的预设，自动档始终保留', () => {
    const presets = Defines.render_resolution_presets_within(1920, 1080);
    expect(presets[0]).toMatchObject({ w: 0, h: 0 });
    expect(presets.some(v => v.w === 1920 && v.h === 1080)).toBe(true);
    expect(presets.some(v => v.w === 1600 && v.h === 1200)).toBe(false);
    expect(presets.some(v => v.w === 3176 && v.h === 1800)).toBe(false);
    for (const preset of presets) {
      if (!preset.w || !preset.h) continue;
      expect(preset.w).toBeLessThanOrEqual(1920);
      expect(preset.h).toBeLessThanOrEqual(1080);
    }
  });

  it('没有设备尺寸时保留全部预设', () => {
    expect(Defines.render_resolution_presets_within(0, 0))
      .toEqual(Defines.RENDER_RESOLUTION_PRESETS);
  });
});
