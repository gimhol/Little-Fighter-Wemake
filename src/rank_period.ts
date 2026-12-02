/**
 * 排行周期桶：日 / 周 / 月按本地时区的自然窗口算（周一为一周开始）。
 *
 * 桶变了就说明进了新周期，客户端记录的「本周期已提交的最高分」随之作废。
 * 服务端按 `Asia/Shanghai` 计算窗口（可配置）：玩家基本都在东八区，
 * 跨时区最坏只是换榜时间点不同，不会把成绩算进别的周期。
 */

export type TRankPeriodName = 'all' | 'month' | 'week' | 'day';

const pad2 = (n: number) => `${n}`.padStart(2, '0');

/** 当前所在的周期桶；全榜没有桶（返回空串） */
export function rank_period_bucket(period: TRankPeriodName, at: Date = new Date()): string {
  if (period === 'all') return '';
  const y = at.getFullYear();
  const m = at.getMonth() + 1;
  const d = at.getDate();
  if (period === 'month') return `${y}-${pad2(m)}`;
  if (period === 'day') return `${y}-${pad2(m)}-${pad2(d)}`;
  const monday = new Date(y, m - 1, d - ((at.getDay() + 6) % 7));
  return `${monday.getFullYear()}-${pad2(monday.getMonth() + 1)}-${pad2(monday.getDate())}`;
}
