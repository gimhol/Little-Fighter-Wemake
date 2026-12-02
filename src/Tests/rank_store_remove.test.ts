import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RankMgr } from '../../server/src/rest/RankMgr';
import { SqliteRankMgr } from '../../server/src/rest/SqliteRankMgr';
import type { IRankStore, IRankSubmit } from '../../server/src/rest/IRankStore';

/**
 * 管理页「移除指定条目」依赖 store 的 remove：
 * - 优先按 uid 删（同一个 uid 的多个角色分组会一起清掉）；
 * - 没有 uid 的老记录按 name 删，带 group 时只删该分组，group 传空串只删「没有分组」的那条。
 */

const temp_dir = () => mkdtempSync(join(tmpdir(), 'lfj-remove-'));

const cleanup = (dir: string) => {
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* Windows 上数据库文件可能仍被占用 */ }
};

/** 用不在周期族里的类型，避免同步写日/周/月 */
const sub = (uid: string, name: string, group: string, score: number): IRankSubmit => ({
  type: 'story',
  name,
  uid,
  group,
  score,
  extra: { fighter: group },
});

function remove_cases(create_store: (dir: string) => IRankStore) {
  let dir = '';
  let store: IRankStore;

  beforeEach(() => {
    dir = temp_dir();
    store = create_store(dir);
  });

  afterEach(() => cleanup(dir));

  it('按 uid 删除：同一 uid 的多个分组一起清掉', () => {
    store.submit(sub('u1000001', 'gim', 'Louis', 10));
    store.submit(sub('u1000001', 'gim', 'Davis', 9));
    store.submit(sub('u2000002', 'bob', 'Louis', 8));
    expect(store.remove('story', { uid: 'u1000001' })).toBe(2);
    expect(store.scores('story', 10).total).toBe(1);
    expect(store.scores('story', 10).scores[0]?.name).toBe('bob');
  });

  it('按 name + group 只删指定分组', () => {
    store.submit(sub('u1000001', 'gim', 'Louis', 10));
    store.submit(sub('u1000001', 'gim', 'Davis', 9));
    expect(store.remove('story', { name: 'gim', group: 'Louis' })).toBe(1);
    expect(store.scores('story', 10).scores.map(v => v.group)).toEqual(['Davis']);
  });

  it('只给 name 时删掉该昵称的全部分组', () => {
    store.submit(sub('u1000001', 'gim', 'Louis', 10));
    store.submit(sub('u1000001', 'gim', 'Davis', 9));
    store.submit(sub('u2000002', 'bob', 'Louis', 8));
    expect(store.remove('story', { name: 'gim' })).toBe(2);
    expect(store.scores('story', 10).scores.map(v => v.name)).toEqual(['bob']);
  });

  it('group 传空串只删没有分组的记录', () => {
    store.submit(sub('u1000001', 'gim', '', 10));
    store.submit(sub('u1000001', 'gim', 'Louis', 9));
    expect(store.remove('story', { name: 'gim', group: '' })).toBe(1);
    expect(store.scores('story', 10).scores.map(v => v.group)).toEqual(['Louis']);
  });

  it('删除不存在的记录返回 0', () => {
    store.submit(sub('u1000001', 'gim', 'Louis', 10));
    expect(store.remove('story', { uid: 'u9999999' })).toBe(0);
    expect(store.remove('story', { name: 'nobody' })).toBe(0);
    expect(store.scores('story', 10).total).toBe(1);
  });
}

describe('RankMgr 移除条目', () => {
  remove_cases(dir => new RankMgr(join(dir, 'ranks.json')));
});

describe('SqliteRankMgr 移除条目', () => {
  remove_cases(dir => new SqliteRankMgr(join(dir, 'ranks.sqlite')));
});
