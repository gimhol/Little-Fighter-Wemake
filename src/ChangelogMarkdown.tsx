import { Fragment, type ReactNode } from "react";

const INLINE_RE = /(\[[^\]]*\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`)/g;
const LINK_RE = /^\[([^\]]*)\]\(([^)]+)\)$/;
const BOLD_RE = /^\*\*([^*]+)\*\*$/;
const CODE_RE = /^`([^`]+)`$/;

function inline(text: string): ReactNode[] {
  const parts = text.split(INLINE_RE);
  const out: ReactNode[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    const link = LINK_RE.exec(part);
    if (link) {
      const href = link[2];
      const external = /^https?:\/\//i.test(href);
      out.push(
        <a
          key={i}
          href={href}
          target={external ? "_blank" : void 0}
          rel={external ? "noreferrer" : void 0}
        >
          {inline(link[1])}
        </a>,
      );
      continue;
    }
    const bold = BOLD_RE.exec(part);
    if (bold) {
      out.push(<strong key={i}>{inline(bold[1])}</strong>);
      continue;
    }
    const code = CODE_RE.exec(part);
    if (code) {
      out.push(<code key={i}>{code[1]}</code>);
      continue;
    }
    out.push(<Fragment key={i}>{part}</Fragment>);
  }
  return out;
}

export function ChangelogMarkdown({ source }: { source: string }) {
  const lines = source.replace(/<!--[\s\S]*?-->/g, "").replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let key = 0;
  let i = 0;
  while (i < lines.length) {
    const text = lines[i].trim();
    if (!text) {
      i++;
      continue;
    }
    if (/^by\s+/i.test(text)) {
      i++;
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(text);
    if (heading) {
      const level = heading[1].length;
      const content = inline(heading[2]);
      blocks.push(
        level === 1 ? <h1 key={key++}>{content}</h1>
          : level === 2 ? <h2 key={key++}>{content}</h2>
            : <h3 key={key++}>{content}</h3>,
      );
      i++;
      continue;
    }
    if (text.startsWith("- ")) {
      const items: ReactNode[] = [];
      while (i < lines.length && lines[i].trim().startsWith("- ")) {
        items.push(<li key={items.length}>{inline(lines[i].trim().slice(2))}</li>);
        i++;
      }
      blocks.push(<ul key={key++}>{items}</ul>);
      continue;
    }
    const paragraph: string[] = [];
    while (i < lines.length) {
      const next = lines[i].trim();
      if (!next || /^#{1,3}\s+/.test(next) || next.startsWith("- ")) break;
      paragraph.push(next);
      i++;
    }
    blocks.push(<p key={key++}>{inline(paragraph.join(" "))}</p>);
  }
  return <>{blocks}</>;
}
