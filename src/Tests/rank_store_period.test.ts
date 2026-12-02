import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { RankMgr } from '../../server/src/rest/RankMgr';
import { SqliteRankMgr } from '../../server/src/rest/SqliteRankMgr';
import type { IRankSubmit } from '../../server/src/rest/IRankStore';

const TZ = 'Asia/Shanghai';
const DAY = 86400000;
const OLD = Date.now() - 40 * DAY;

const submission = (type: string, score: number): IRankSubmit => ({
  type,
  name: 'gim',
  score,
  uid: 'u1234567',
  group: 'Louis',
  extra: { fighter: 'Louis', player: 'gim' },
});

function temp_dir(): string {
  return mkdtempSync(join(tmpdir(), 'lfj-ranks-'));
}

function cleanup(dir: string, ...stores: unknown[]) {
  for (const store of stores) {
    const close = (store as { close?: () => void } | undefined)?.close;
    try { close?.call(store) } catch { /* 已被关闭 */ }
  }
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* Windows 上数据库文件可能仍被占用 */ }
}

describe('RankMgr 周期窗口', () => {
  let dir = '';
  let store: RankMgr;

  beforeEach(() => {
    dir = temp_dir();
    // 模拟老数据：全榜有 40 天前的 30 关，日榜也被同步写了一份（旧逻辑不会过期）
    writeFileSync(join(dir, 'ranks.json'), JSON.stringify({
      version: 1,
      scores: {
        survival_all: [{ type: 'survival_all', name: 'gim', score: 30, date: OLD, uid: 'u1234567', group: 'Louis', extra: { fighter: 'Louis' } }],
        survival_day: [{ type: 'survival_day', name: 'gim', score: 30, date: OLD, uid: 'u1234567', group: 'Louis', extra: { fighter: 'Louis' } }],
      },
    }));
    store = new RankMgr(join(dir, 'ranks.json'), { timezone: TZ });
  });

  afterEach(() => cleanup(dir, store));

  it('周期榜不统计窗口外的旧记录', () => {
    expect(store.scores('survival_day', 10).total).toBe(0);
    expect(store.scores('survival_all', 10).total).toBe(1);
    expect(store.find('survival_day', { uid: 'u1234567' })).toBeUndefined();
  });

  it('当天成绩低于历史最高分时，仍能顶掉过期的日榜记录', () => {
    store.submit(submission('survival_all', 12));
    expect(store.scores('survival_day', 10).scores[0]?.score).toBe(12);
    expect(store.scores('survival_month', 10).scores[0]?.score).toBe(12);
    expect(store.scores('survival_week', 10).scores[0]?.score).toBe(12);
    // 全榜保留历史最高分
    expect(store.scores('survival_all', 10).scores[0]?.score).toBe(30);
    expect(store.find('survival_day', { uid: 'u1234567' })?.rank).toBe(1);
  });

  it('同一窗口内只保留最高分，低分不会覆盖', () => {
    store.submit(submission('survival_all', 12));
    store.submit(submission('survival_all', 9));
    expect(store.scores('survival_day', 10).scores[0]?.score).toBe(12);
    store.submit(submission('survival_all', 15));
    expect(store.scores('survival_day', 10).scores[0]?.score).toBe(15);
    expect(store.scores('survival_all', 10).scores[0]?.score).toBe(30);
  });

  it('非周期类型不受窗口限制', () => {
    store.submit({ ...submission('story', 7) });
    expect(store.scores('story', 10).total).toBe(1);
  });
});

describe('SqliteRankMgr 周期窗口', () => {
  let dir = '';
  let store: SqliteRankMgr;

  const open = (file: string) => new DatabaseSync(file);

  beforeEach(() => {
    dir = temp_dir();
    const file = join(dir, 'ranks.sqlite');
    store = new SqliteRankMgr(file, { timezone: TZ });
    const db = open(file);
    db.prepare(`INSERT INTO scores (type, owner, name, score, date, uid, extra, owner_group)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run('survival_all', 'uid:u1234567:Louis', 'gim', 30, OLD, 'u1234567', JSON.stringify({ fighter: 'Louis' }), 'Louis');
  });

  afterEach(() => cleanup(dir));

  it('周期榜不统计窗口外的旧记录', () => {
    expect(store.scores('survival_day', 10).total).toBe(0);
    expect(store.scores('survival_all', 10).total).toBe(1);
    expect(store.find('survival_day', { uid: 'u1234567' })).toBeUndefined();
  });

  it('当天成绩低于历史最高分时，仍能顶掉过期的日榜记录', () => {
    store.submit(submission('survival_all', 12));
    expect(store.scores('survival_day', 10).scores[0]?.score).toBe(12);
    expect(store.scores('survival_month', 10).scores[0]?.score).toBe(12);
    expect(store.scores('survival_week', 10).scores[0]?.score).toBe(12);
    expect(store.scores('survival_all', 10).scores[0]?.score).toBe(30);
    expect(store.find('survival_day', { uid: 'u1234567' })?.rank).toBe(1);
  });

  it('同一窗口内只保留最高分，低分不会覆盖', () => {
    store.submit(submission('survival_all', 12));
    store.submit(submission('survival_all', 9));
    expect(store.scores('survival_day', 10).scores[0]?.score).toBe(12);
    store.submit(submission('survival_all', 15));
    expect(store.scores('survival_day', 10).scores[0]?.score).toBe(15);
    expect(store.scores('survival_all', 10).scores[0]?.score).toBe(30);
  });
});
