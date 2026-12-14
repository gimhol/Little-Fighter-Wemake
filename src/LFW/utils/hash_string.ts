const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

export function hash_string(s: string): number {
  let h = FNV_OFFSET;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), FNV_PRIME);
  return h >>> 0;
}
