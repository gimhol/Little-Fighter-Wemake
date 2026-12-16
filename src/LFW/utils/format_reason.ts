function is_record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function url_of(value: unknown): string | undefined {
  if (!is_record(value)) return;
  if (typeof value.url === "string" && value.url) return value.url;
  const config = value.config;
  if (is_record(config) && typeof config.url === "string" && config.url) return config.url;
  return;
}

function describe(value: unknown, seen: Set<object> = new Set()): string | undefined {
  if (value == null) return;
  if (typeof value === "string") return value;
  if (typeof value !== "object") return String(value);
  if (seen.has(value)) return;
  seen.add(value);

  if (value instanceof Error) {
    const base = value.message || value.name;
    const url = url_of(value);
    if (url && !base.includes(url)) return `${base} (${url})`;
    return base || value.name;
  }

  const rec = value as Record<string, unknown>;
  const type = typeof rec.type === "string" ? rec.type : "";
  const target = is_record(rec.target) ? rec.target : undefined;
  const src = target
    ? [target.currentSrc, target.src, target.href].find(
      (v): v is string => typeof v === "string" && !!v
    )
    : undefined;
  const message = typeof rec.message === "string" ? rec.message : "";
  const nested = rec.error;
  const is_event =
    (typeof Event !== "undefined" && value instanceof Event) ||
    (!!type && (!!target || typeof rec.preventDefault === "function"));
  const details: string[] = [];
  if (type) details.push(`type=${type}`);
  if (src) details.push(`src=${src}`);
  if (message && !details.some(v => v.includes(message))) details.push(message);
  if (nested && nested !== value) {
    const nested_text = describe(nested, seen);
    if (nested_text) details.push(nested_text);
  }
  if (details.length) return `${is_event ? "Event" : "Object"}(${details.join(", ")})`;

  try {
    const json = JSON.stringify(value);
    if (json && json !== "{}") return json;
  } catch {
    // ignore circular structures
  }
  return;
}

/**
 * 把 Error / Event / ImportError 等转换成可读字符串。
 *
 * - Error 有 `config.url` 时附上 URL
 * - Event 输出 `Event(type=..., src=...)`，避免出现 `[object Event]`
 * - ImportError 按 `url_err_pair_list` 展开为多条原因
 */
export function format_reason(reason: unknown): string {
  const texts: string[] = [];
  const push = (value: unknown, fallback_url?: string) => {
    const text = describe(value);
    if (!text) return;
    const full = fallback_url && !text.includes(fallback_url)
      ? `${text} (${fallback_url})`
      : text;
    if (!texts.includes(full)) texts.push(full);
  };

  const pairs = is_record(reason) ? reason.url_err_pair_list : void 0;
  if (Array.isArray(pairs) && pairs.length) {
    for (const pair of pairs) {
      if (!Array.isArray(pair)) continue;
      const [url, error] = pair;
      push(error, typeof url === "string" ? url : undefined);
    }
  } else {
    push(reason);
  }

  if (!texts.length) push(reason);
  return texts.join("; ") || "unknown error";
}
