export function scene_center_y(cam_h: number, scene_h: number): number {
  if (!(cam_h > 0) || !(scene_h > 0)) return 0;
  if (!Number.isFinite(cam_h) || !Number.isFinite(scene_h)) return 0;
  return scene_h < cam_h ? (scene_h - cam_h) / 2 : 0;
}
