import { bool, fields, flt, str } from "../fields";

/** Background 3D camera configuration (optional `<camera>` child in bg data). */
export interface IBgCameraInfo {
  /** Reserved; the current implementation supports `"perspective"` (the default). */
  type?: "perspective";
  /** Vertical field of view in degrees. Defaults to 55. */
  fov?: number;
  near?: number;
  far?: number;
  /** Camera position in model/world units `[x, y, z]`. */
  position?: [number, number, number];
  /** Look-at target in model/world units `[x, y, z]`. */
  target?: [number, number, number];
  follow?: boolean;
  follow_max_z?: number;
  /**
   * Uniform conversion from logical gameplay units (same units as hitboxes,
   * speeds and gravity) to 3D render metres. world_node applies it to BOTH
   * sprite/effect geometry and entity positions, so rendered position becomes
   * `(x*scale, y*scale, z*scale)` while simulation maths stays unchanged.
   * Defaults to 1 (model authored in logical sprite units).
   */
  entity_scale?: number;
}

export function bg_camera_info_new(): IBgCameraInfo {
  return { type: "perspective" };
}

export const bg_camera_info_fields = fields<IBgCameraInfo>({
  type: str({ nullable: true, options: [{ value: "perspective" }] }),
  fov: flt({ nullable: true, min: 1, max: 179 }),
  near: flt({ nullable: true, min: 0.0001 }),
  far: flt({ nullable: true, min: 1 }),
  position: flt({ nullable: true, array: true }),
  target: flt({ nullable: true, array: true }),
  follow: bool({ nullable: true }),
  follow_max_z: flt({ nullable: true }),
  entity_scale: flt({ nullable: true, min: 0.0001 }),
});
