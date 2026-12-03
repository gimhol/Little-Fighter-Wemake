import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import json5 from 'json5';

type TComponentInfo = string | { cls?: string; properties?: Record<string, string> };

interface IUINode {
  id?: string;
  visible?: boolean;
  template?: string;
  size?: string;
  flex?: string;
  color?: string;
  i18n?: string;
  values?: Record<string, unknown>;
  items?: IUINode[];
  component?: TComponentInfo[];
  templates?: Record<string, IUINode>;
  alignment?: { right?: string; bottom?: string; offset?: { r?: number; b?: number } };
}

const UI_DIR = join(__dirname, '..', '..', 'lf2s', 'origin', 'prel_data', 'ui');
const read = (file: string): IUINode => json5.parse(readFileSync(join(UI_DIR, file), 'utf8')) as IUINode;

const has_class = (node: IUINode | undefined, cls: string): boolean =>
  (node?.component ?? []).some(v => typeof v === 'object' && v.cls === cls);

const has_component_text = (node: IUINode | undefined, text: string): boolean =>
  (node?.component ?? []).some(v => v === text);

const component_info = (node: IUINode | undefined, index = 0) => {
  const info = node?.component?.[index];
  return typeof info === 'object' ? info : undefined;
};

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
    const props = component_info(page)?.properties ?? {};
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

  it('每个键位行同时提供主按键与第二按键（7 行都用 key_edit_cell）', () => {
    const cell = ctrl.templates?.key_edit_cell;
    expect(cell).toBeTruthy();
    expect((cell?.items ?? []).some(v => has_class(v, 'PlayerKeyClear'))).toBe(true);
    expect((cell?.items ?? []).map(v => v.size)).toEqual(['88, 26', '18, 26', '88, 26', '18, 26']);

    const secondary_edit = (cell?.items ?? []).find(v =>
      v.values?.is_second_key === true && (v.items ?? []).some(n => has_class(n, 'PlayerKeyEdit'))
    );
    expect(secondary_edit).toBeTruthy();
    expect(secondary_edit?.size).toBe('88, 26');

    const secondary_clear = (cell?.items ?? []).find(v =>
      v.values?.is_second_key === true && has_class(v, 'PlayerKeyClear')
    );
    expect(secondary_clear).toBeTruthy();
    expect(secondary_clear?.size).toBe('18, 26');

    const clear = (cell?.items ?? []).find(v => has_class(v, 'PlayerKeyClear'));
    expect(clear?.color).toBeUndefined();

    const key_rows = collect(ctrl.templates?.player_set).filter(v => v.template === 'key_edit_cell');
    expect(key_rows.length).toBe(7);
  });

  it('键位表上方标注主按键 / 第二按键', () => {
    const labels = collect(ctrl.templates?.player_set)
      .filter(v => v.i18n === 'ctrl_settings.key_primary' || v.i18n === 'ctrl_settings.key_second')
      .map(v => v.i18n);
    expect(labels).toEqual(['ctrl_settings.key_primary', 'ctrl_settings.key_second']);
  });

  it('每个玩家页底部有「重置」按钮（4 页共用 player_set 模板）', () => {
    const items = ctrl.templates?.player_set?.items ?? [];
    const reset = items.find(v => collect(v).some(n => has_class(n, 'PlayerKeyReset')));
    expect(reset).toBeTruthy();

    const btn = collect(reset!).find(n => has_class(n, 'PlayerKeyReset'));
    expect(btn?.template).toBe('builtin_data/launch/main_text_button.ui.json');
    expect(btn?.values?.text).toBe('ctrl_settings.reset');

    expect(items.indexOf(reset!)).toBe(items.length - 1);
  });

  it('顶栏可聚焦：整栏加入上下导航分组，栏内是 6 个按钮', () => {
    const props = component_info(page)?.properties ?? {};
    expect(props.top_bar).toBe('settings_top_bar');

    const bar = collect(page).find(v => v.id === 'settings_top_bar');
    expect(bar).toBeTruthy();
    expect(bar?.size).toBe('700, 26');
    expect(bar?.flex).toContain('justify:center');
    expect(has_component_text(bar, 'Reachable(misc_settings)')).toBe(true);
    expect(has_class(bar, 'FocusBehavior')).toBe(true);
    expect((bar?.items ?? []).map(v => v.id)).toEqual([
      'btn_exit_settings',
      'btn_misc_settings',
      'btn_ctrl_settings_1p',
      'btn_ctrl_settings_2p',
      'btn_ctrl_settings_3p',
      'btn_ctrl_settings_4p',
    ]);
  });

  it('GitHub 项目地址对齐视窗右下角（不是居中设计框的右下角）', () => {
    const links = collect(page).filter(v => v.i18n === 'goto_github_url');
    expect(links.length).toBe(2);
    for (const link of links) {
      expect(link.alignment).toEqual({ right: 'right', bottom: 'bottom', offset: { r: -10, b: -10 } });
    }
    expect((page.items ?? []).some(v => v.i18n === 'goto_github_url')).toBe(true);
    const design = collect(page).find(v => v.id === '__design');
    expect((design?.items ?? []).some(v => v.i18n === 'goto_github_url')).toBe(false);
  });
});
