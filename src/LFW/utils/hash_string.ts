const FNV_OFFSET = 0x811c9dc5;
const FNV_OFFSET_2 = 0x9e3779b9;
const FNV_PRIME = 0x01000193;

function fnv1a(s: string, offset: number): number {
  let h = offset;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), FNV_PRIME);
  return h >>> 0;
}
export function hash_string(s: string): number {
  return fnv1a(s, FNV_OFFSET);
}
export function hash_string_53(s: string): number {
  const hi = fnv1a(s, FNV_OFFSET);
  const lo = fnv1a(s, FNV_OFFSET_2);
  return hi * 0x200000 + (lo & 0x1fffff);
}
