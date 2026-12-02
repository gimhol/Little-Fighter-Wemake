import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SuggestionMgr } from '../../server/src/rest/SuggestionMgr';

/** 管理页删除建议依赖 SuggestionMgr.remove：按 id 删一条、重复删返回 0、坏行不丢 */
const temp_dir = () => mkdtempSync(join(tmpdir(), 'lfj-suggestion-'));

describe('SuggestionMgr 删除建议', () => {
  let dir = '';
  let file = '';
  let mgr: SuggestionMgr;

  beforeEach(() => {
    dir = temp_dir();
    file = join(dir, 'suggestions.jsonl');
    mgr = new SuggestionMgr({ path: file, rate_per_ip: 1000 });
  });

  afterEach(() => {
    try { rmSync(dir, { recursive: true, force: true }) } catch { /* 文件可能仍被占用 */ }
  });

  it('按 id 删除一条，其余保留', () => {
    const a = mgr.add({ text: '建议 A' });
    const b = mgr.add({ text: '建议 B' });
    expect(mgr.remove(a.id)).toBe(1);

    const list = mgr.list(50);
    expect(list.total).toBe(1);
    expect(list.suggestions[0]?.id).toBe(b.id);
    // 重复删同一个 id 返回 0（不报错）
    expect(mgr.remove(a.id)).toBe(0);
  });

  it('解析失败的行原样保留', () => {
    const a = mgr.add({ text: '建议 A' });
    const b = mgr.add({ text: '建议 B' });
    appendFileSync(file, '{坏行\n', 'utf8');

    expect(mgr.remove(b.id)).toBe(1);
    const text = readFileSync(file, 'utf8');
    expect(text).toContain('{坏行');
    expect(text).toContain(a.id);
    expect(text).not.toContain(b.id);
  });

  it('文件不存在或 id 为空时返回 0', () => {
    expect(mgr.remove('s_nope')).toBe(0);

    const a = mgr.add({ text: '建议 A' });
    expect(mgr.remove('')).toBe(0);
    expect(mgr.remove([])).toBe(0);
    expect(mgr.list(10).total).toBe(1);
    expect(mgr.list(10).suggestions[0]?.id).toBe(a.id);
  });
});
