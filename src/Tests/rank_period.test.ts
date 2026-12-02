import {
  period_of,
  period_start,
  window_start_of,
  DEFAULT_RANK_TIMEZONE,
  PERIOD_SUFFIXES,
} from '../../server/src/rest/period';
import { rank_period_bucket } from '../rank_period';

/** 东八区的某个时刻 */
const at = (text: string) => Date.parse(text);

describe('period_of', () => {
  it('识别日 / 周 / 月 / 全榜后缀', () => {
    expect(period_of('survival_all')).toBe('all');
    expect(period_of('survival_month')).toBe('month');
    expect(period_of('survival_week')).toBe('week');
    expect(period_of('survival_day')).toBe('day');
    expect(period_of('survival_2p_month')).toBe('month');
  });

  it('B站旁路记录不参与周期滚动', () => {
    expect(period_of('survival_bili_all')).toBeUndefined();
    expect(period_of('survival_bili_day')).toBeUndefined();
    expect(period_of('survival_bili_2p_week')).toBeUndefined();
  });

  it('非周期类型返回 undefined', () => {
    expect(period_of('story')).toBeUndefined();
    expect(period_of('survival')).toBeUndefined();
    expect(period_of('_day')).toBeUndefined();
  });

  it('后缀表与周期一一对应', () => {
    expect(PERIOD_SUFFIXES.map(v => v.slice(1))).toEqual(['all', 'month', 'week', 'day']);
  });
});

describe('period_start', () => {
  it('全榜不限窗口', () => {
    expect(period_start('all', at('2026-12-02T13:00:00+08:00'))).toBe(0);
  });

  it('日榜从当天 0 点开始（东八区）', () => {
    expect(period_start('day', at('2026-12-02T13:00:00+08:00'))).toBe(at('2026-12-02T00:00:00+08:00'));
    expect(period_start('day', at('2026-12-02T00:00:00+08:00'))).toBe(at('2026-12-02T00:00:00+08:00'));
    // 跨零点：前一天 23:59:59 仍属于前一天
    expect(period_start('day', at('2026-12-02T23:59:59+08:00'))).toBe(at('2026-12-02T00:00:00+08:00'));
  });

  it('月榜从当月 1 号 0 点开始', () => {
    expect(period_start('month', at('2026-12-02T13:00:00+08:00'))).toBe(at('2026-12-01T00:00:00+08:00'));
    expect(period_start('month', at('2027-01-31T23:00:00+08:00'))).toBe(at('2027-01-01T00:00:00+08:00'));
  });

  it('周榜从周一 0 点开始（周日属于上一周）', () => {
    // 2026-12-02 是周三
    expect(period_start('week', at('2026-12-02T13:00:00+08:00'))).toBe(at('2026-11-30T00:00:00+08:00'));
    // 2026-12-06 是周日，仍属于 11-30 那一周
    expect(period_start('week', at('2026-12-06T20:00:00+08:00'))).toBe(at('2026-11-30T00:00:00+08:00'));
    // 2026-12-07 是周一，进入新的一周
    expect(period_start('week', at('2026-12-07T00:30:00+08:00'))).toBe(at('2026-12-07T00:00:00+08:00'));
  });

  it('按指定时区换天', () => {
    const time = at('2026-12-02T13:00:00+08:00'); // = 05:00Z
    expect(period_start('day', time, 'UTC')).toBe(Date.parse('2026-12-02T00:00:00Z'));
    // 东八区 2026-12-02 07:00 = UTC 2026-12-01 23:00 → UTC 时区还在 12-01
    const early = at('2026-12-02T07:00:00+08:00');
    expect(period_start('day', early, 'UTC')).toBe(Date.parse('2026-12-01T00:00:00Z'));
    expect(period_start('day', early, DEFAULT_RANK_TIMEZONE)).toBe(at('2026-12-02T00:00:00+08:00'));
  });
});

describe('window_start_of', () => {
  it('周期类型按后缀取窗口，其它类型为 0', () => {
    const time = at('2026-12-02T13:00:00+08:00');
    expect(window_start_of('survival_day', time)).toBe(at('2026-12-02T00:00:00+08:00'));
    expect(window_start_of('survival_2p_week', time)).toBe(at('2026-11-30T00:00:00+08:00'));
    expect(window_start_of('survival_all', time)).toBe(0);
    expect(window_start_of('survival_bili_day', time)).toBe(0);
    expect(window_start_of('story', time)).toBe(0);
  });
});

describe('rank_period_bucket（客户端去重用的周期桶）', () => {
  it('日 / 月 / 周（周一开头）', () => {
    // 本地时间 2026-12-02 13:00（周三）
    const wed = new Date(2026, 11, 2, 13, 0, 0);
    expect(rank_period_bucket('all', wed)).toBe('');
    expect(rank_period_bucket('day', wed)).toBe('2026-12-02');
    expect(rank_period_bucket('month', wed)).toBe('2026-12');
    expect(rank_period_bucket('week', wed)).toBe('2026-11-30');
  });

  it('周日仍属于上一周，周一进入新的一周', () => {
    expect(rank_period_bucket('week', new Date(2026, 11, 6, 20, 0, 0))).toBe('2026-11-30');
    expect(rank_period_bucket('week', new Date(2026, 11, 7, 0, 30, 0))).toBe('2026-12-07');
  });

  it('跨月 / 跨年', () => {
    expect(rank_period_bucket('month', new Date(2027, 0, 1, 0, 0, 0))).toBe('2027-01');
    expect(rank_period_bucket('day', new Date(2026, 11, 31, 23, 59, 0))).toBe('2026-12-31');
    expect(rank_period_bucket('week', new Date(2027, 0, 1, 9, 0, 0))).toBe('2026-12-28');
  });
});
