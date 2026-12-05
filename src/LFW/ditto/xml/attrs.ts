import type { IXMLElement } from './IXMLElement';

export function attrs_child_attr(el: IXMLElement, name: string): string | undefined {
  const children = el.children;
  for (let i = children.length - 1; i >= 0; --i) {
    const child = children[i];
    if (child.tag !== 'attrs') continue;
    const value = child.attr(name);
    if (value != null) return value;
  }
  return void 0;
}

export function append_attrs_child(el: IXMLElement, out: { name: string; value: string }[]): void {
  const children = el.children;
  for (let i = children.length - 1; i >= 0; --i) {
    const child = children[i];
    if (child.tag !== 'attrs') continue;
    for (const attr of child.attrs) {
      if (out.some(v => v.name === attr.name)) continue;
      out.push(attr);
    }
  }
}
