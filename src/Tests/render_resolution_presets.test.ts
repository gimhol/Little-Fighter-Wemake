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
});
