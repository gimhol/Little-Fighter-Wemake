import { UNSET_NUMBER } from './defines';
import { abs, clamp, max, min, pow, round, scene_center_y, sign } from './utils';
import type { ByteReader } from './utils/ByteReader';
import type { ByteWriter } from './utils/ByteWriter';
import type { World } from './World';

export class Camera {
  readonly world: World;
  locked_x: number = UNSET_NUMBER;
  locked_y: number = UNSET_NUMBER;
  dested_x: number = UNSET_NUMBER;
  dested_y: number = UNSET_NUMBER;
  x: number = 0;
  y: number = 0;
  target_x: number = 0;
  target_y: number = 0;
  vx: number = 0;
  vy: number = 0;
  zoom: number = 1;
  view_offset_x: number = 0;
  view_offset_y: number = 0;
  view_offset_z: number = 0;
  view_target_x: number = 0;
  view_target_y: number = 0;
  view_target_z: number = 0;

  get w(): number { return this.world.lfw.settings.screen_w / this.zoom }
  get h(): number { return this.world.lfw.settings.screen_h / this.zoom }
  get world_w(): number { return this.w / (this.world.bg?.zoom_x || 1) }
  get world_h(): number { return this.h / (this.world.bg?.zoom_y || 1) }
  get center_y(): number { return scene_center_y(this.world_h, this.world.bg?.height ?? 0) }
  get view_y(): number { return this.y + this.center_y }
  get center_x(): number | null {
    const zoom_x = this.world.bg?.zoom_x || 1;
    const content_l = this.world.bg?.content_left != null ? this.world.bg.content_left / zoom_x : null;
    const content_r = this.world.bg?.content_right != null ? this.world.bg.content_right / zoom_x : null;
    if (content_l == null || content_r == null) return null;
    const map_l = Math.min(this.world.stage.cam_l, content_l);
    const map_r = Math.max(this.world.stage.cam_r, content_r);
    const world_w = this.world_w;
    if (map_r - map_l >= world_w) return null;
    return (map_l + map_r - world_w) / 2;
  }
  get scroll_x(): number { return this.center_x != null ? 0 : this.x }

  constructor(world: World) {
    this.world = world;
  }
  reset() {
    this.jump_x(0);
    this.jump_y(0);
    this.locked_x = this.locked_y = UNSET_NUMBER;
    this.dested_x = this.dested_y = UNSET_NUMBER;
    this.view_offset_x = this.view_offset_y = this.view_offset_z = 0;
    this.view_target_x = this.view_target_y = this.view_target_z = 0;
  }
  jump_x(x: number) {
    this.vx = 0;
    this.x = this.target_x = x;
  }
  set_view_offset(x: number = this.view_target_x, y: number = this.view_target_y, z: number = this.view_target_z): this {
    this.view_target_x = x;
    this.view_target_y = y;
    this.view_target_z = z;
    return this;
  }
  jump_y(y: number) {
    this.vy = 0;
    this.y = this.target_y = y;
  }
  undest() {
    this.dested_x = this.dested_y = UNSET_NUMBER;
  }
  dest(x: number, y: number) {
    this.dested_x = x;
    this.dested_y = y;
  }
  unlock() {
    this.locked_x = this.locked_y = UNSET_NUMBER;
  }
  lock(x: number, y: number) {
    this.locked_x = x;
    this.locked_y = y;
  }
  update() {
    this.update_view_offset();
    if (this.locked_x !== UNSET_NUMBER) {
      this.jump_x(this.locked_x);
      this.jump_y(this.locked_y);
      return;
    }
    const { stage, bg, dataset: { atom_time } } = this.world;
    const cam_w = this.world_w;
    const cam_h = this.world_h;
    do {
      const { cam_l, cam_r } = stage;
      const centered_x = this.center_x;
      if (centered_x != null) {
        this.vx = 0;
        this.x = this.target_x = centered_x;
        break;
      }
      const min_cam_x = cam_l;
      const max_cam_x = max(min_cam_x, cam_r - cam_w);
      const max_vx_ratio = 50;
      const acc_x_ratio = 1;
      this.target_x = clamp(this.dested_x === UNSET_NUMBER ? this.target_x : this.dested_x, min_cam_x, max_cam_x);
      if (this.x < min_cam_x || this.x > max_cam_x) {
        this.vx = 0;
        this.x = clamp(this.x, min_cam_x, max_cam_x);
        break;
      }
      if (round(this.x) == round(this.target_x)) break;

      const acc_x = min(
        atom_time * acc_x_ratio,
        atom_time * 0.7 * (acc_x_ratio * abs(this.x - this.target_x)) / cam_w
      );
      const direction_x = this.x > this.target_x ? -1 : 1;
      const max_vx = direction_x * max_vx_ratio * acc_x;
      if (sign(this.vx) !== direction_x)
        this.vx = 0;
      if (abs(this.vx) < abs(max_vx))
        this.vx += acc_x * direction_x;

      else
        this.vx = max_vx;
      if (direction_x < 0)
        this.x = max(this.target_x, this.x + this.vx);

      else
        this.x = min(this.target_x, this.x + this.vx);
    } while (0);

    do {
      const { height } = bg;
      if (height <= cam_h) {
        this.y = this.target_y = 0;
        break;
      }
      const { far } = this.world.stage;
      const max_vy_ratio = 50;
      const acc_y_ratio = 1;
      const cam_y = this.dested_y === UNSET_NUMBER ? this.target_y : this.dested_y;
      // 高地图：纵向可移动范围 = 世界高度 - 可见高度（世界比屏幕高多少，就能往上移多少）；
      // 普通/老地图：沿用 -0.5*far（经典数据里 far 承载了纵向范围），保持原行为
      const follow_y = (bg.data.dataset?.cam_y_follow ?? 0) > 0;
      const cam_max_y = follow_y
        ? max(0, height - cam_h)
        : min(-0.5 * far, height - cam_h);
      this.target_y = clamp(cam_y, 0, cam_max_y);
      const acc_y = min(
        atom_time * acc_y_ratio,
        atom_time * 0.7 * (acc_y_ratio * abs(this.y - this.target_y)) / cam_h
      );
      if (round(this.y) == round(this.target_y)) break;
      const direction_y = this.y > this.target_y ? -1 : 1;
      const max_vy = direction_y * max_vy_ratio * acc_y;
      if (sign(this.vy) !== direction_y)
        this.vy = 0;
      if (abs(this.vy) < abs(max_vy))
        this.vy += acc_y * direction_y;

      else
        this.vy = max_vy;
      if (direction_y < 0)
        this.y = max(this.target_y, this.y + this.vy);
      else
        this.y = min(this.target_y, this.y + this.vy);
    } while (0);
  }

  protected update_view_offset(): void {
    const dx = this.view_target_x - this.view_offset_x;
    const dy = this.view_target_y - this.view_offset_y;
    const dz = this.view_target_z - this.view_offset_z;
    if (!dx && !dy && !dz) return;
    if (abs(dx) + abs(dy) + abs(dz) < 0.01) {
      this.view_offset_x = this.view_target_x;
      this.view_offset_y = this.view_target_y;
      this.view_offset_z = this.view_target_z;
      return;
    }
    const k = 1 - pow(0.9, this.world.dataset.atom_time);
    this.view_offset_x += dx * k;
    this.view_offset_y += dy * k;
    this.view_offset_z += dz * k;
  }

  write(w: ByteWriter): void {
    const bg = this.world.bg;
    w.f64(this.x);
    w.f64(this.y);
    w.f64(this.target_x);
    w.f64(this.target_y);
    w.f64(this.vx);
    w.f64(this.vy);
    w.f64(this.locked_x);
    w.f64(this.locked_y);
    w.f64(this.dested_x);
    w.f64(this.dested_y);
    w.f64(bg?.content_left ?? UNSET_NUMBER);
    w.f64(bg?.content_right ?? UNSET_NUMBER);
  }

  read(r: ByteReader): void {
    this.x = r.f64();
    this.y = r.f64();
    this.target_x = r.f64();
    this.target_y = r.f64();
    this.vx = r.f64();
    this.vy = r.f64();
    this.locked_x = r.f64();
    this.locked_y = r.f64();
    this.dested_x = r.f64();
    this.dested_y = r.f64();
    const content_left = r.f64();
    const content_right = r.f64();
    const bg = this.world.bg;
    if (bg) {
      bg.content_left = content_left === UNSET_NUMBER ? null : content_left;
      bg.content_right = content_right === UNSET_NUMBER ? null : content_right;
    }
  }

}
