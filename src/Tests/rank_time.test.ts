import { rank_time_text } from '../LFW/ui/component/rank_time';

/** 本地时区的某个时刻（与 rank_time_text 的本地格式化口径一致） */
const at = (y: number, m: number, d: number, h: number, mi: number, s: number) =>
  new Date(y, m - 1, d, h, mi, s).getTime();

describe('rank_time_text', () => {
  it('显示完整的年月日 时分秒', () => {
    expect(rank_time_text(at(2026, 12, 2, 21, 35, 8))).toBe('2026-12-02 21:35:08');
    expect(rank_time_text(at(2025, 9, 17, 14, 4, 0))).toBe('2025-09-17 14:04:00');
    expect(rank_time_text(at(2026, 1, 9, 8, 5, 59))).toBe('2026-01-09 08:05:59');
  });

  it('没有时间（B站榜单）时留空', () => {
    expect(rank_time_text(undefined)).toBe('');
    expect(rank_time_text(0)).toBe('');
    expect(rank_time_text(NaN)).toBe('');
    expect(rank_time_text(-1)).toBe('');
  });
});
