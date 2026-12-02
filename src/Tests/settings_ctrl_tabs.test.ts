import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import json5 from 'json5';

/**
 * 控制设置拆成 1P / 2P / 3P / 4P 四个分页。
 *
 * SettingsLogic 按固定命名找节点（`btn_ctrl_settings_1p`… 与 `ctrl_player_1p`…），
 * 这里把两侧的命名和默认可见性锁住，避免以后改 ui.json5 时按钮或列对不上。
 */
interface IUINode {
  id?: string;
  visible?: boolean;
  template?: string;
  size?: string;
  i18n?: string;
  values?: Record<string, unknown>;
  items?: IUINode[];
  component?: { cls?: string; properties?: Record<string, string> }[];
  templates?: Record<string, IUINode>;
  alignment?: { right?: string; bottom?: string; offset?: { r?: number; b?: number } };
}

const UI_DIR = join(__dirname, '..', '..', 'lf2s', 'origin', 'prel_data', 'ui');
const read = (file: string): IUINode => json5.parse(readFileSync(join(UI_DIR, file), 'utf8')) as IUINode;

function collect(root: IUINode | undefined, out: IUINode[] = []): IUINode[] {
  if (!root) return out;
  out.push(root);
  for (const child of root.items ?? []) collect(child, out);
  return out;
}

const TABS = ['1p', '2p', '3p', '4p'] as const;

describe('控制设置分页', () => {
  const page = read('settings_page.ui.json5');
  const ctrl = read('settings_ctrl.ui.json5');

  it('设置页声明了 4 个控制设置按钮及对应属性', () => {
    const props = page.component?.[0]?.properties ?? {};
    const ids = collect(page).map(v => v.id);
    for (const tab of TABS) {
      const id = `btn_ctrl_settings_${tab}`;
      expect(props[id]).toBe(id);
      expect(ids).toContain(id);
    }
  });

  it('按钮文字是 1P / 2P / 3P / 4P', () => {
    const buttons = collect(page).filter(v => v.id?.startsWith('btn_ctrl_settings_'));
    const texts = TABS.map(tab => buttons.find(v => v.id === `btn_ctrl_settings_${tab}`)?.values?.text);
    expect(texts).toEqual(['1P', '2P', '3P', '4P']);
  });

  it('控制设置里有 4 列玩家数据，默认只显示 1P', () => {
    const columns = collect(ctrl).filter(v => v.id?.startsWith('ctrl_player_'));
    expect(columns.map(v => v.id)).toEqual(TABS.map(tab => `ctrl_player_${tab}`));
    expect(columns.filter(v => v.visible !== false).map(v => v.id)).toEqual(['ctrl_player_1p']);
  });

  it('每个键位行右侧都有清除按钮（7 行都用 key_edit_cell）', () => {
    const cell = ctrl.templates?.key_edit_cell;
    expect(cell).toBeTruthy();
    const components = (cell?.items ?? []).flatMap(v => v.component ?? []).map(v => v.cls);
    expect(components).toContain('PlayerKeyClear');
    // 键位格 + 清除按钮各自一块，避免点「×」时被键位格的点击拦截
    expect((cell?.items ?? []).map(v => v.size)).toEqual(['88, 26', '18, 26']);

    const key_rows = (ctrl.templates?.player_set?.items ?? []).filter(v => v.template === 'key_edit_cell');
    expect(key_rows.length).toBe(7);
  });

  it('每个玩家页底部有「重置」按钮（4 页共用 player_set 模板）', () => {
    const items = ctrl.templates?.player_set?.items ?? [];
    const reset = items.find(v => collect(v).some(n => (n.component ?? []).some(c => c.cls === 'PlayerKeyReset')));
    expect(reset).toBeTruthy();

    const btn = collect(reset!).find(n => (n.component ?? []).some(c => c.cls === 'PlayerKeyReset'));
    // 走和其它按钮一致的文字按钮模板，而不是黑底块
    expect(btn?.template).toBe('builtin_data/launch/main_text_button.ui.json');
    expect(btn?.values?.text).toBe('ctrl_settings.reset');

    // 重置行在 7 个键位行之后
    expect(items.indexOf(reset!)).toBe(items.length - 1);
  });

  it('GitHub 项目地址对齐视窗右下角（不是居中设计框的右下角）', () => {
    const links = collect(page).filter(v => v.i18n === 'goto_github_url');
    expect(links.length).toBe(2);
    for (const link of links) {
      expect(link.alignment).toEqual({ right: 'right', bottom: 'bottom', offset: { r: -10, b: -10 } });
    }
    // 挂在页面根节点上（父节点是跟随视窗的页面），不在 794x450 的设计框里
    expect((page.items ?? []).some(v => v.i18n === 'goto_github_url')).toBe(true);
    const design = collect(page).find(v => v.id === '__design');
    expect((design?.items ?? []).some(v => v.i18n === 'goto_github_url')).toBe(false);
  });
});
