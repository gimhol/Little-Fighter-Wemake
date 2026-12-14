import type { TControllerKind } from "./IControllerSnapshot";

export const CTRL_KINDS: readonly TControllerKind[] = [
  "invalid",
  "local",
  "ball",
  "bot",
];

export function ctrl_kind_code(kind: TControllerKind): number {
  const idx = CTRL_KINDS.indexOf(kind);
  return idx < 0 ? 0 : idx;
}

export function ctrl_kind_of(code: number): TControllerKind {
  return CTRL_KINDS[code] ?? "invalid";
}
