export const ThreatKind = {
  None: 0,
  ARest: 1,
  VRest: 2,
  CARest: 3,
  CVRest: 4,
  Avoid: 5,
} as const;
export type ThreatKind = (typeof ThreatKind)[keyof typeof ThreatKind];
export const ThreatKindNames: Record<ThreatKind, string> = {
  [ThreatKind.None]: "None",
  [ThreatKind.ARest]: "ARest",
  [ThreatKind.VRest]: "VRest",
  [ThreatKind.CARest]: "CARest",
  [ThreatKind.CVRest]: "CVRest",
  [ThreatKind.Avoid]: "Avoid",
};
export const ThreatKindDescs: Record<ThreatKind, string> = {
  [ThreatKind.None]: "None",
  [ThreatKind.ARest]: "ARest",
  [ThreatKind.VRest]: "VRest",
  [ThreatKind.CARest]: "CARest",
  [ThreatKind.CVRest]: "CVRest",
  [ThreatKind.Avoid]: "Avoid",
};
export const AllThreatKinds: ThreatKind[] = [
  ThreatKind.None,
  ThreatKind.ARest,
  ThreatKind.VRest,
  ThreatKind.CARest,
  ThreatKind.CVRest,
  ThreatKind.Avoid,
]
export function threat_kind_name(v: unknown): string {
  return ThreatKindNames[v as ThreatKind] || `unknown_` + v;
}
export function threat_kind_desc(v: unknown): string {
  return ThreatKindDescs[v as ThreatKind] || `unknown_` + v;
}
export function threat_kind_full_name(v: unknown): string {
  return `ThreatKind.${threat_kind_name(v)}`
}
