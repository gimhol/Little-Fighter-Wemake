import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import json5 from 'json5';
import parse_xml, { type XmlParserElementNode } from 'xml-parser-xo';
import type { IXMLElement } from '../LFW/ditto/xml/IXMLElement';
import { xml_to_ui_info } from '../LFW/ui/xml_to_ui_info';

type TComponentInfo = string | { cls?: string; args?: string[]; properties?: Record<string, string> };

interface IUINode {
  id?: string;
  visible?: boolean;
  template?: string;
  px?: boolean;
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

class TestXmlElement {
  constructor(
    private readonly node: XmlParserElementNode,
    private readonly _parent?: TestXmlElement,
  ) { }
  get tag(): string { return this.node.name; }
  get parent(): TestXmlElement | undefined { return this._parent; }
  get children(): TestXmlElement[] {
    return (this.node.children ?? [])
      .filter((c): c is XmlParserElementNode => c.type === 'Element')
      .map(c => new TestXmlElement(c, this));
  }
  get attrs(): { name: string; value: string }[] {
    return Object.entries(this.node.attributes ?? {}).map(([name, value]) => ({ name, value }));
  }
  get text(): string {
    return (this.node.children ?? [])
      .filter(c => c.type === 'Text' || c.type === 'CDATA')
      .map(c => (c as { content: string }).content)
      .join('');
  }
  attr(name: string): string | undefined { return this.node.attributes?.[name]; }
  as_object(or?: object): object | undefined {
    const ret: Record<string, unknown> = {};
    for (const { name, value } of this.attrs) ret[name] = value;
    for (const child of this.children) {
      const key = child.attr('name');
      if (key) ret[key] = value_of(child);
    }
    return Object.keys(ret).length ? ret : or;
  }
  action_str(): string {
    const name = this.attr('action') || this.attr('name');
    if (!name) return this.text;
    const args = this.attr('args');
    return args ? `${name}(${args})` : `${name}()`;
  }
}

function value_of(el: TestXmlElement): unknown {
  const text = el.text.trim();
  switch (el.tag) {
    case 'number': return Number(text);
    case 'boolean': return text === 'true' || text === '1';
    case 'string': return text;
    case 'style': {
      const ret: Record<string, string> = {};
      for (const { name, value } of el.attrs) if (name !== 'name') ret[name] = value;
      return ret;
    }
    default: return el.as_object({});
  }
}

const read_xml = (file: string): IUINode => {
  const root = parse_xml(readFileSync(join(UI_DIR, file), 'utf8')).root;
  const info = xml_to_ui_info(new TestXmlElement(root) as unknown as IXMLElement);
  return info as unknown as IUINode;
};

const has_class = (node: IUINode | undefined, cls: string): boolean =>
  (node?.component ?? []).some(v => typeof v === 'object' && v.cls === cls);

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
  const page = read_xml('settings_page.ui.xml');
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

  it('顶栏可聚焦：整栏加入上下导航分组，栏内是 7 个按钮', () => {
    const props = component_info(page)?.properties ?? {};
    expect(props.top_bar).toBe('settings_top_bar');

    const bar = collect(page).find(v => v.id === 'settings_top_bar');
    expect(bar).toBeTruthy();
    expect(bar?.flex).toContain('justify:center');
    expect(bar?.flex).toContain('basis:28');
    expect(has_class(bar, 'Reachable')).toBe(true);
    expect(has_class(bar, 'FocusBehavior')).toBe(true);
    expect((bar?.items ?? []).map(v => v.id)).toEqual([
      'btn_exit_settings',
      'btn_misc_settings',
      'btn_ctrl_settings_1p',
      'btn_ctrl_settings_2p',
      'btn_ctrl_settings_3p',
      'btn_ctrl_settings_4p',
      'btn_change_log',
    ]);
  });

  it('设置列表把滚动条轨道交给 ScrollView 整体控制', () => {
    const misc = read_xml('settings_misc.ui.xml');
    const scroll = component_info(collect(misc).find(v => v.id === 'settings_view'));
    expect(scroll?.properties?.scrollbar_track).toBe('settings_scrollbar');
    const track = collect(misc).find(v => v.id === 'settings_scrollbar');
    expect(track?.items?.some(v => v.id === 'scroll_thumb')).toBe(true);
  });

  it('帧率行使用箭头切换', () => {
    const misc = read_xml('settings_misc.ui.xml');
    const row = collect(misc).find(v => v.id === 'render_rate_row');
    expect(row?.template).toBe('ui/arrow_switcher_row.ui.xml');
    expect(row?.values?.items).toBe('sync_1,sync_2,sync_3,sync_4,sync_0');
  });

  it('GitHub 项目地址封装为模板并对齐视窗右下角', () => {
    const link = read_xml('github_link.ui.xml');
    expect(link.px).toBe(true);
    expect(link.alignment).toEqual({ right: 'right', bottom: 'bottom', offset: { l: 0, r: -10, t: 0, b: -10 } });
    expect(collect(link).filter(v => v.i18n === 'goto_github_url').length).toBe(2);
    expect((page.items ?? []).some(v => v.template === 'ui/github_link.ui.xml')).toBe(true);
    const frame = collect(page).find(v => v.id === 'settings_frame');
    expect(frame?.flex).toContain('direction:column');
    const body = collect(page).find(v => v.id === 'settings_body');
    expect(body?.flex).toContain('grow:1');
  });
});
