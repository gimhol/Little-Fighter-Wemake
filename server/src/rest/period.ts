/**
 * 排行周期（日 / 周 / 月）的自然窗口。
 *
 * 以 `_day` / `_week` / `_month` 结尾的排行类型（如 `survival_day`）按自然窗口滚动：
 * 榜单只统计 `date >= 窗口起点` 的记录，窗口外的旧记录不再上榜、并在写入时被清掉。
 * `_all` 以及其它不以周期后缀结尾的类型（如 `story`）不受窗口限制。
 *
 * 时区决定「几点换天 / 几号换月 / 周几换周」，默认 Asia/Shanghai，可用
 * `ranks.timezone` / `RANKS_TIMEZONE` 配置；周一律从周一开始。
 */

export type TRankPeriod = 'all' | 'month' | 'week' | 'day';

export const PERIOD_SUFFIXES = ['_all', '_month', '_week', '_day'] as const;

export const DEFAULT_RANK_TIMEZONE = 'Asia/Shanghai';

/** 从排行类型取周期；不以周期后缀结尾（或只有后缀）时返回 undefined */
export function period_of(type: string): TRankPeriod | undefined {
  // B站旁路记录（type 含 bili）不是榜单，只是「昵称 → 角色」的查询表：
  // 按周期清掉会让旧玩家的角色信息查不到，所以不参与滚动
  if (type.includes('bili')) return void 0;
  for (const suffix of PERIOD_SUFFIXES) {
    if (!type.endsWith(suffix)) continue;
    const base = type.slice(0, -suffix.length);
    if (!base) return void 0;
    return suffix.slice(1) as TRankPeriod;
  }
  return void 0;
}

const formatter_cache = new Map<string, Intl.DateTimeFormat>();

function formatter_of(timezone: string): Intl.DateTimeFormat {
  let formatter = formatter_cache.get(timezone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatter_cache.set(timezone, formatter);
  }
  return formatter;
}

interface ILocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** 某个时刻在指定时区里的本地日期时间 */
function local_parts(at: number, timezone: string): ILocalParts {
  const parts = formatter_of(timezone).formatToParts(new Date(at));
  const pick = (type: string): number => {
    const value = parts.find(v => v.type === type)?.value;
    return Number(value ?? NaN);
  };
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    // 部分引擎在 hour12:false 下会把午夜输出成 24，归一到 0
    hour: pick('hour') % 24,
    minute: pick('minute'),
    second: pick('second'),
  };
}

/** 该时刻在指定时区的 UTC 偏移（毫秒，东八区为 +28800000） */
function timezone_offset(at: number, timezone: string): number {
  const local = local_parts(at, timezone);
  const as_utc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
  return as_utc - Math.floor(at / 1000) * 1000;
}

/** 指定时区里「某年某月某日 00:00:00」对应的 UTC 毫秒时间戳 */
function zoned_day_start(year: number, month: number, day: number, timezone: string): number {
  const guess = Date.UTC(year, month - 1, day);
  // 先把本地时间当 UTC 估一个偏移，再用该时刻的偏移修正一次（跨夏令时也能收敛）
  let at = guess - timezone_offset(guess, timezone);
  at = guess - timezone_offset(at, timezone);
  return at;
}

/** 周期窗口起点（UTC 毫秒）；`all` 返回 0，表示不限窗口 */
export function period_start(
  period: TRankPeriod,
  at: number = Date.now(),
  timezone: string = DEFAULT_RANK_TIMEZONE,
): number {
  if (period === 'all') return 0;
  const local = local_parts(at, timezone);
  if (period === 'day') return zoned_day_start(local.year, local.month, local.day, timezone);
  if (period === 'month') return zoned_day_start(local.year, local.month, 1, timezone);
  // 周：取本周一（0=周日）
  const weekday = new Date(Date.UTC(local.year, local.month - 1, local.day)).getUTCDay();
  const monday = new Date(Date.UTC(local.year, local.month - 1, local.day) - ((weekday + 6) % 7) * 86400000);
  return zoned_day_start(monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate(), timezone);
}

/** 排行类型的窗口起点（UTC 毫秒）；非周期类型返回 0 */
export function window_start_of(
  type: string,
  at: number = Date.now(),
  timezone: string = DEFAULT_RANK_TIMEZONE,
): number {
  const period = period_of(type);
  return period ? period_start(period, at, timezone) : 0;
}

/** 校验时区名，非法或缺省时回退到默认时区 */
export function normalize_timezone(value?: string): string {
  const timezone = value?.trim();
  if (!timezone) return DEFAULT_RANK_TIMEZONE;
  try {
    formatter_of(timezone);
    return timezone;
  } catch {
    console.warn(`[Rank] 未知时区 ${timezone}，回退到 ${DEFAULT_RANK_TIMEZONE}`);
    return DEFAULT_RANK_TIMEZONE;
  }
}
