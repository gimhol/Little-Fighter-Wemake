export const WpointKind = {
  None   /**/: 0,
  Bearer /**/: 1,
  Holded /**/: 2,
  Drop   /**/: 3,
} as const;
export const WPK = WpointKind;
export type WpointKind = (typeof WPK)[keyof typeof WPK];
export type WPK = WpointKind;
export const WpointKindNames: Record<WPK, string> = {
  [WPK.None]   /**/: "None",
  [WPK.Bearer] /**/: "Bearer",
  [WPK.Holded] /**/: "Holded",
  [WPK.Drop]   /**/: "Drop",
};
export const WpointKindDescriptions: Record<WPK, string> = {
  [WPK.None]   /**/: "None",
  [WPK.Bearer] /**/: "Bearer",
  [WPK.Holded] /**/: "Holded",
  [WPK.Drop]   /**/: "Drop",
};
export const AllWpointKinds: WPK[] = [
  WPK.None,
  WPK.Bearer,
  WPK.Holded,
  WPK.Drop,
]
export function wpoint_kind_name(v: unknown): string {
  return WpointKindNames[v as WPK] || `unknown_` + v;
}
export function wpoint_kind_desc(v: unknown): string {
  return WpointKindDescriptions[v as WPK] || `unknown_` + v;
}
export function wpoint_kind_full_name(v: unknown): string {
  return `WpointKind.${wpoint_kind_name(v)}`
}