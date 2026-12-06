export function wrap_text(
  text: string,
  max_width: number,
  measure: (text: string) => number,
): string[] {
  if (!(max_width > 0) || !text) return [text];
  const out: string[] = [];
  let line = "";
  for (const ch of text) {
    const next = line + ch;
    if (line && measure(next) > max_width) {
      const space = line.lastIndexOf(" ");
      if (space > 0) {
        out.push(line.slice(0, space));
        line = line.slice(space + 1) + ch;
      } else {
        out.push(line);
        line = ch;
      }
    } else {
      line = next;
    }
  }
  out.push(line);
  return out;
}
