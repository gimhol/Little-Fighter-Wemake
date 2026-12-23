/* eslint-disable @typescript-eslint/no-explicit-any */

jest.mock("../LFW", () => ({
  LFW: class LFW {
    static readonly ZIPS: string[] = [];
  },
}));

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import json5 from 'json5';
import parse_xml, { type XmlParserElementNode } from 'xml-parser-xo';
import { Vector3 } from 'three';
import { Ditto } from '../LFW/ditto/Instance';
import type { IXMLElement } from '../LFW/ditto/xml/IXMLElement';
import { Defines } from '../LFW/defines/defines';
import { UINodeBuilder } from '../LFW/ui/UINodeBuilder';
import { cook_ui_info } from '../LFW/ui/cook_ui_info';
import { xml_to_ui_info } from '../LFW/ui/xml_to_ui_info';
import type { UINode } from '../LFW/ui/UINode';

const ROOT = join(__dirname, '..', '..');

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

function ui_info(file: string) {
  const root = parse_xml(readFileSync(file, 'utf8')).root;
  return xml_to_ui_info(new TestXmlElement(root) as unknown as IXMLElement);
}

beforeAll(() => {
  Ditto.setup({
    Vector3: Vector3 as any,
    UINodeRenderer: class { } as any,
    MD5: () => 'x',
    warn: () => { },
  } as any);
});

function file_of(path: string): string {
  if (path.startsWith('builtin_data/')) return join(ROOT, 'public', path);
  if (path.startsWith('ui/')) return join(ROOT, 'lf2s', 'origin', 'prel_data', path);
  return join(ROOT, path);
}

function make_lfw(): any {
  return {
    dev: false,
    t: (k: string) => k,
    resources: {
      import_json: async (path: string) => ({ data: json5.parse(readFileSync(file_of(path), 'utf8')) }),
      import_xml: async (path: string) => ({ data: new TestXmlElement(parse_xml(readFileSync(file_of(path), 'utf8')).root) }),
    },
    images: {
      measure_text: (text: string) => ({ text, w: Math.max(1, text.length * 8), h: 16, scale: 1 }),
      load_img: async () => ({ w: 794, h: 450, scale: 1 }),
      pin: () => { },
    },
    factory: { create_components: () => [] },
    settings: { screen_w: 794, screen_h: 450 },
    viewport: { px_scale_x: 1, px_scale_y: 1, dp_scale_x: 1, dp_scale_y: 1 },
  };
}

function find(node: UINode, id: string): UINode | undefined {
  if ((node.id as string) === id) return node;
  for (const child of node.children) {
    const hit = find(child, id);
    if (hit) return hit;
  }
  return void 0;
}

async function build(view_w: number, view_h: number, sx: number, sy: number): Promise<UINode> {
  const lfw = make_lfw();
  lfw.settings.screen_w = view_w;
  lfw.settings.screen_h = view_h;
  lfw.viewport.px_scale_x = sx;
  lfw.viewport.px_scale_y = sy;
  const raw = ui_info(join(ROOT, 'lf2s/origin/prel_data/ui/settings_page.ui.xml'));
  const info = await cook_ui_info(lfw, raw);
  const root = UINodeBuilder.create(lfw, info);
  root.resize(view_w, view_h);
  root.move_to(0, 0, root.z);
  for (let i = 0; i < 12; i++) root.update(16);
  return root;
}

interface ICase {
  name: string;
  view: { w: number; h: number };
  scale: { x: number; y: number };
}

function cases(): ICase[] {
  const ret: ICase[] = [];
  for (const preset of Defines.RENDER_RESOLUTION_PRESETS) {
    if (!preset.w || !preset.h) continue;
    const view = Defines.resolution_viewport(preset.w, preset.h)!;
    ret.push({ name: `${preset.w}x${preset.h}`, view, scale: { x: preset.w / view.w, y: preset.h / view.h } });
  }
  for (const [name, w, h] of [
    ['auto@794x450', 794, 450],
    ['auto@1280x720', 1280, 720],
    ['auto@1920x1080', 1920, 1080],
  ] as const) {
    const view = Defines.viewport_from_aspect(w / h);
    ret.push({ name, view, scale: { x: w / view.w, y: h / view.h } });
  }
  return ret;
}

test('视口尺寸变化后重新布局', async () => {
  const root = await build(886, 450, 1, 1);
  const lfw = (root as unknown as { lfw: { settings: Record<string, number> } }).lfw;
  lfw.settings.screen_w = 794;
  lfw.settings.screen_h = 596;
  root.resize(794, 596);
  for (let i = 0; i < 12; i++) root.update(16);

  const frame = find(root, 'settings_frame')!;
  const body = find(root, 'settings_body')!;
  const view = find(root, 'settings_view')!;
  const list = find(root, 'settings_list')!;
  const scrollbar = find(root, 'settings_scrollbar')!;
  expect(frame.w).toBeCloseTo(750, 0);
  expect(frame.h).toBeCloseTo(596, 0);
  expect(body.geo.right).toBeLessThanOrEqual(frame.geo.right + 1);
  expect(scrollbar.geo.right).toBeLessThanOrEqual(frame.geo.right + 1);
  expect(view.h).toBeCloseTo(body.h, 0);
  expect(list.w).toBeCloseTo(view.w, 0);
  expect(list.h).toBeGreaterThan(view.h);
});

test('设置页在各渲染分辨率下都放得下', async () => {
  for (const c of cases()) {
    const root = await build(c.view.w, c.view.h, c.scale.x, c.scale.y);
    const frame = find(root, 'settings_frame')!;
    const body = find(root, 'settings_body')!;
    const viewNode = find(root, 'settings_view')!;
    const list = find(root, 'settings_list')!;
    const top = find(root, 'settings_top_bar')!;

    expect(frame.w).toBeCloseTo(Math.min(c.view.w, 750 / c.scale.x), 0);
    expect(frame.h).toBeCloseTo(c.view.h, 0);
    expect(viewNode.h).toBeCloseTo(body.h, 0);
    expect(list.w).toBeCloseTo(viewNode.w, 0);
    expect(top.w).toBeLessThanOrEqual(body.w + 1);
    expect(body.y + body.h).toBeLessThanOrEqual(frame.y + frame.h + 1);
    expect(top.y).toBeGreaterThanOrEqual(frame.y - 1);

    for (const row of list.children) {
      expect(row.geo.left).toBeGreaterThanOrEqual(viewNode.geo.left - 1);
      expect(row.geo.right).toBeLessThanOrEqual(viewNode.geo.right + 1);
    }

    const sb = find(root, 'settings_scrollbar')!;
    expect(sb.w).toBeGreaterThan(0);

    if (list.h <= viewNode.h + 1) {
      for (const row of list.children) {
        expect(row.geo.top).toBeGreaterThanOrEqual(viewNode.geo.top - 1);
        expect(row.geo.bottom).toBeLessThanOrEqual(viewNode.geo.bottom + 1);
      }
    } else {
      const first = list.children[0];
      expect(first.geo.top).toBeGreaterThanOrEqual(viewNode.geo.top - 1);
    }

    const github = find(root, 'github_link')!;
    expect(github.geo.right).toBeLessThanOrEqual(c.view.w + 1);
    expect(github.geo.bottom).toBeLessThanOrEqual(c.view.h + 1);
    expect(github.geo.top).toBeGreaterThanOrEqual(body.geo.bottom - 1);

    const misc = find(root, 'misc_settings_node')!;
    const ctrl = find(root, 'ctrl_settings_node')!;
    misc.set_visible(false);
    ctrl.set_visible(true);
    for (let i = 0; i < 4; i++) root.update(16);
    const player = find(root, 'ctrl_player_1p')!;
    expect(player.geo.bottom).toBeLessThanOrEqual(body.geo.bottom + 1);
    expect(player.geo.left).toBeGreaterThanOrEqual(body.geo.left - 1);
    expect(player.geo.right).toBeLessThanOrEqual(body.geo.right + 1);
  }
});
