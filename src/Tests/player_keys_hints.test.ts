import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import json5 from 'json5';

type TComponent = string | { cls?: string; props?: Record<string, unknown> };

interface IUINode {
  component?: TComponent[];
  items?: IUINode[];
  templates?: Record<string, IUINode>;
}

const FILE = join(
  __dirname, '..', '..',
  'lf2s', 'origin', 'prel_data', 'ui', 'player_keys_hints.ui.json5'
);
const root = json5.parse(readFileSync(FILE, 'utf8')) as IUINode;

function collect(node: IUINode, out: IUINode[] = []): IUINode[] {
  out.push(node);
  for (const item of node.items ?? []) collect(item, out);
  for (const template of Object.values(node.templates ?? {})) collect(template, out);
  return out;
}

describe('player_keys_hints 按键提示数据', () => {
  const components = collect(root).flatMap(node => node.component ?? []);

  it('所有 PlayerKeyText 都用 props.key_name 传键名', () => {
    const hits = components.filter(c =>
      typeof c === 'string' ? c.startsWith('PlayerKeyText') : c.cls === 'PlayerKeyText'
    );
    expect(hits.length).toBe(7);
    for (const hit of hits) {
      expect(typeof hit).toBe('object');
      if (typeof hit === 'string') continue;
      expect(hit.props?.key_name).toBeTruthy();
      expect(hit.props?.show_second).toBe(true);
    }
  });

  it('不再使用 PlayerKeyText(...) 的位置参数写法', () => {
    const texts = components.filter((c): c is string => typeof c === 'string');
    expect(texts.some(c => c.startsWith('PlayerKeyText('))).toBe(false);
  });
});
