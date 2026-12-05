export function take_number(v: unknown, k: unknown): number | undefined;
export function take_number<T>(v: unknown, k: unknown, or: T): number | T;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function take_number<T>(v: any, k: any, or?: T): number | T | undefined {
  if (!v) return or;
  const ret = typeof v[k] === "number" ? v[k] : or;
  delete v[k];
  return ret;
}
