/**
 * 榜单行显示的成绩时间：`YYYY-MM-DD HH:mm:ss`（年月日 + 时分秒）。
 *
 * 时间戳是服务端记录的绝对时间（UTC 毫秒），这里用 `Date` 的**本地 getter** 渲染，
 * 也就是玩家设备所在时区的当地时间——不做任何时区换算。
 * 没有时间（B站榜单接口不返回 `date`）时返回空串，调用方按空单元格处理。
 */
export function rank_time_text(date: number | undefined): string {
  const at = Number(date);
  if (!Number.isFinite(at) || at <= 0) return '';
  const value = new Date(at);
  if (Number.isNaN(value.getTime())) return '';
  const pad = (n: number) => `${n}`.padStart(2, '0');
  return [
    `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`,
    `${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`,
  ].join(' ');
}
