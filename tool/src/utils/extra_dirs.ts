/**
 * Accept the legacy single extra_data path as well as an ordered list of
 * directories. Empty entries are ignored and duplicate directories collapse
 * so a layer is never copied twice.
 */
export function normalize_extra_dirs(...values: unknown[]): string[] {
  const ret: string[] = [];
  const seen = new Set<string>();
  const visit = (value: unknown): void => {
    if (value == null || value === "") return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (typeof value !== "string") return;
    const dir = value.trim();
    if (!dir || seen.has(dir)) return;
    seen.add(dir);
    ret.push(dir);
  };
  for (const value of values) visit(value);
  return ret;
}
