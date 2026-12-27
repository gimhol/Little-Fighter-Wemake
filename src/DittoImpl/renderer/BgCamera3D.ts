import type { IBgCameraInfo } from "@/LFW/defines/IBgCameraInfo";
import type { PerspectiveCamera } from "../_t";

export const BG_CAMERA3D_DEFAULT_FOV = 55;
export const BG_CAMERA3D_DEFAULT_NEAR = 0.1;
export const BG_CAMERA3D_DEFAULT_FAR = 2000;
export const BG_CAMERA3D_DEFAULT_POSITION: readonly [number, number, number] = [0, 50, 100];
export const BG_CAMERA3D_DEFAULT_TARGET: readonly [number, number, number] = [0, 0, 0];
export const BG_CAMERA3D_DEFAULT_ENTITY_SCALE = 1;

function valid_vec3(v: readonly number[] | undefined): v is [number, number, number] {
  return !!v && v.length >= 3 && v.slice(0, 3).every((n) => Number.isFinite(n));
}

export function configure_bg_camera3d(
  camera: PerspectiveCamera,
  info: Readonly<IBgCameraInfo>,
  aspect: number,
): PerspectiveCamera {
  const fov = Number.isFinite(info.fov) && info.fov! > 0
    ? Math.min(179, Math.max(1, info.fov!))
    : BG_CAMERA3D_DEFAULT_FOV;
  const near = Number.isFinite(info.near) && info.near! > 0
    ? info.near!
    : BG_CAMERA3D_DEFAULT_NEAR;
  const far = Number.isFinite(info.far) && info.far! > near
    ? info.far!
    : Math.max(near + 1, BG_CAMERA3D_DEFAULT_FAR);
  const position = valid_vec3(info.position) ? info.position : BG_CAMERA3D_DEFAULT_POSITION;
  const target = valid_vec3(info.target) ? info.target : BG_CAMERA3D_DEFAULT_TARGET;
  camera.fov = fov;
  camera.near = near;
  camera.far = far;
  camera.aspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  camera.up.set(0, 1, 0);
  camera.position.set(position[0], position[1], position[2]);
  camera.lookAt(target[0], target[1], target[2]);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera;
}

export function configure_bg_follow_camera3d(
  camera: PerspectiveCamera,
  info: Readonly<IBgCameraInfo>,
  aspect: number,
  focus: readonly [number, number, number],
  spread: Readonly<{ x: number; z: number }>,
): PerspectiveCamera {
  configure_bg_camera3d(camera, info, aspect);
  const position = valid_vec3(info.position) ? info.position : BG_CAMERA3D_DEFAULT_POSITION;
  const target = valid_vec3(info.target) ? info.target : BG_CAMERA3D_DEFAULT_TARGET;
  const base_distance = position[2] - target[2];
  const base_height = position[1] - target[1];
  if (!(base_distance > 0) || !(base_height > 0) || !valid_vec3(focus)) return camera;
  const slope = base_height / base_distance;
  const spread_x = Number.isFinite(spread.x) && spread.x > 0 ? spread.x : 0;
  const spread_z = Number.isFinite(spread.z) && spread.z > 0 ? spread.z : 0;
  const half_width_per_meter = Math.tan(camera.fov * Math.PI / 360) * camera.aspect;
  const wanted_distance = Math.max(
    base_distance,
    spread_z / 2 + 10,
    (spread_x / 2 + 8) / Math.max(half_width_per_meter, 0.0001),
  );
  const max_z = Number.isFinite(info.follow_max_z) ? info.follow_max_z! : Infinity;
  const available_distance = Math.max(1, max_z - focus[2]);
  const distance = Math.min(wanted_distance, available_distance);
  camera.position.set(
    focus[0] + position[0] - target[0],
    focus[1] + distance * slope,
    focus[2] + distance,
  );
  camera.up.set(0, 1, 0);
  camera.lookAt(focus[0], focus[1], focus[2]);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera;
}

export function bg_camera3d_entity_scale(info: Readonly<IBgCameraInfo> | undefined): number {
  const scale = info?.entity_scale;
  return Number.isFinite(scale) && scale! > 0 ? scale! : BG_CAMERA3D_DEFAULT_ENTITY_SCALE;
}

export function bg_camera3d_legacy_center(
  view_x: number,
  view_w: number,
  target_y: number,
  view_h: number,
): [number, number] {
  return [view_x + view_w / 2, -2 * (target_y + view_h / 2)];
}

export function bg_entity_local_position(
  x: number, y: number, z: number,
  is_3d_camera: boolean,
  entity_scale: number,
): [number, number, number] {
  void entity_scale;
  if (!is_3d_camera) return [x, y - z / 2, z];
  return [x, y, z];
}
