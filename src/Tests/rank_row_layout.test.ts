import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import json5 from 'json5';

/**
 * 生存排行准备页的榜单行布局。
 *
 * `SurvivalRankBoard.render_rank_rows_text` 按 `row.children` 的下标取单元格
 * （0=名次、1=名字、2=角色、3=层数、4=提交时间），所以这里锁住列的顺序和边界，
 * 避免以后改布局时把时间列挪错位置或超出所在行。单人和双人两份页面都要改。
 */
interface IUINode {
  id?: string;
  pos?: string;
  size?: string;
  component?: { cls?: string }[];
  items?: IUINode[];
}

const ROW_FILES = ['survival_prepare_page.ui.json5', 'survival_prepare_page_2p.ui.json5'];
const UI_DIR = join(__dirname, '..', '..', 'lf2s', 'origin', 'prel_data', 'ui');

function find_node(node: IUINode | undefined, id: string): IUINode | undefined {
  if (!node) return void 0;
  if (node.id === id) return node;
  for (const child of node.items ?? []) {
    const hit = find_node(child, id);
    if (hit) return hit;
  }
  return void 0;
}

function pair(text: string | undefined): [number, number] {
  const [a, b] = `${text ?? ''}`.split(',').map(v => Number(v.trim()));
  return [Number.isFinite(a) ? a! : 0, Number.isFinite(b) ? b! : 0];
}

describe.each(ROW_FILES)('%s 的榜单行', file => {
  const root = json5.parse(readFileSync(join(UI_DIR, file), 'utf8')) as IUINode;
  const row = find_node(root, 'rank_row');

  it('存在排行行', () => {
    expect(row).toBeTruthy();
  });

  it('榜单块由 SurvivalRankBoard 组件驱动', () => {
    const board = find_node(root, 'board_frame');
    expect((board?.component ?? []).map(v => v.cls)).toContain('SurvivalRankBoard');
  });

  it('列的顺序与 render_rank_rows_text 的下标一致（最后一列是提交时间）', () => {
    expect((row?.items ?? []).map(v => v.id)).toEqual([
      'rank_row_rank',
      'rank_row_name',
      'rank_row_fighter',
      'rank_row_score',
      'rank_row_time',
    ]);
  });

  it('所有列都不超出行的宽度', () => {
    const [row_width] = pair(row?.size);
    for (const cell of row?.items ?? []) {
      const [x] = pair(cell.pos);
      const [w] = pair(cell.size);
      expect(x + w).toBeLessThanOrEqual(row_width);
    }
  });
});
