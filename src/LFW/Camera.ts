import { Ditto } from '.';
import { UNSET_NUMBER, type IVector2, type IVector2Like } from './defines';
import { WSlot, WStrSlot } from './rollback/IWorldSnapshot';
import { abs, clamp, max, min, round, scene_center_y, sign } from './utils';
import type { World } from './World';

export class Camera {
  private _locked: IVector2 | null = null;
  private _dested: IVector2 | null = null;
  readonly world: World;
  readonly destination: IVector2;
  readonly position: IVector2;
  readonly velocity: IVector2;

  get locked(): Readonly<IVector2Like> | null { return this._locked }
  get dested(): Readonly<IVector2Like> | null { return this._dested }

  protected _zoom: number = 1;
  get zoom(): number { return this._zoom }
  set zoom(v: number) {
    if (!(v > 0) || !Number.isFinite(v)) v = 1;
    this._zoom = Math.min(Math.max(v, 0.25), 8);
  }

  get w(): number { return this.world.view_w / this._zoom }
  get h(): number { return this.world.view_h / this._zoom }
  get world_w(): number { return this.w / (this.world.bg?.zoom_x || 1) }
  get world_h(): number { return this.h / (this.world.bg?.zoom_y || 1) }
  get center_y(): number { return scene_center_y(this.world_h, this.world.bg?.height ?? 0) }
  get view_y(): number { return this.position.y + this.center_y }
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
  get scroll_x(): number { return this.center_x != null ? 0 : this.position.x }

  constructor(world: World) {
    this.world = world;
    this.destination = Ditto.vec2();
    this.position = Ditto.vec2();
    this.velocity = Ditto.vec2();
  }
  reset() {
    this.jump_x(0);
    this.jump_y(0);
    this._locked = null;
    this._dested = null;
  }
  jump_x(x: number) {
    this.velocity.x = 0;
    this.position.x = this.destination.x = x;
  }
  jump_y(y: number) {
    this.velocity.y = 0;
    this.position.y = this.destination.y = y;
  }
  undest() {
    this._dested = null;
  }
  dest(x: number, y: number) {
    this._dested = Ditto.vec2(x, y);
  }
  unlock() {
    this._locked = null;
  }
  lock(x: number, y: number) {
    this._locked = Ditto.vec2(x, y);
  }
  update() {
    if (this._locked) {
      this.jump_x(this._locked.x);
      this.jump_y(this._locked.y);
      return;
    }
    const { stage, bg, dataset: { atom_time } } = this.world;
    const cam_w = this.world_w;
    const cam_h = this.world_h;
    do {
      const { cam_l, cam_r } = stage;
      const centered_x = this.center_x;
      if (centered_x != null) {
        this.velocity.x = 0;
        this.position.x = this.destination.x = centered_x;
        break;
      }
      const min_cam_x = cam_l;
      const max_cam_x = max(min_cam_x, cam_r - cam_w);
      const max_vx_ratio = 50;
      const acc_x_ratio = 1;
      this.destination.x = clamp(this._dested?.x ?? this.destination.x, min_cam_x, max_cam_x);
      if (this.position.x < min_cam_x || this.position.x > max_cam_x) {
        this.velocity.x = 0;
        this.position.x = clamp(this.position.x, min_cam_x, max_cam_x);
        break;
      }
      if (round(this.position.x) == round(this.destination.x)) break;

      const acc_x = min(
        atom_time * acc_x_ratio,
        atom_time * 0.7 * (acc_x_ratio * abs(this.position.x - this.destination.x)) / cam_w
      );
      const direction_x = this.position.x > this.destination.x ? -1 : 1;
      const max_vx = direction_x * max_vx_ratio * acc_x;
      if (sign(this.velocity.x) !== direction_x)
        this.velocity.x = 0;
      if (abs(this.velocity.x) < abs(max_vx))
        this.velocity.x += acc_x * direction_x;

      else
        this.velocity.x = max_vx;
      if (direction_x < 0)
        this.position.x = max(this.destination.x, this.position.x + this.velocity.x);

      else
        this.position.x = min(this.destination.x, this.position.x + this.velocity.x);
    } while (0);

    do {
      const { height } = bg;
      if (height <= cam_h) {
        this.position.y = this.destination.y = 0;
        break;
      }
      const { far } = this.world.stage;
      const max_vy_ratio = 50;
      const acc_y_ratio = 1;
      const cam_y = this._dested?.y ?? this.destination.y;
      // 高地图：纵向可移动范围 = 世界高度 - 可见高度（世界比屏幕高多少，就能往上移多少）；
      // 普通/老地图：沿用 -0.5*far（经典数据里 far 承载了纵向范围），保持原行为
      const follow_y = (bg.data.dataset?.cam_y_follow ?? 0) > 0;
      const cam_max_y = follow_y
        ? max(0, height - cam_h)
        : min(-0.5 * far, height - cam_h);
      this.destination.y = clamp(cam_y, 0, cam_max_y);
      const acc_y = min(
        atom_time * acc_y_ratio,
        atom_time * 0.7 * (acc_y_ratio * abs(this.position.y - this.destination.y)) / cam_h
      );
      if (round(this.position.y) == round(this.destination.y)) break;
      const direction_y = this.position.y > this.destination.y ? -1 : 1;
      const max_vy = direction_y * max_vy_ratio * acc_y;
      if (sign(this.velocity.y) !== direction_y)
        this.velocity.y = 0;
      if (abs(this.velocity.y) < abs(max_vy))
        this.velocity.y += acc_y * direction_y;

      else
        this.velocity.y = max_vy;
      if (direction_y < 0)
        this.position.y = max(this.destination.y, this.position.y + this.velocity.y);
      else
        this.position.y = min(this.destination.y, this.position.y + this.velocity.y);
    } while (0);
  }

  write_nums(nums: number[], offset: number): void {
    const bg = this.world.bg;
    nums[offset] = this.position.x;
    nums[offset + 1] = this.position.y;
    nums[offset + 2] = this.destination.x;
    nums[offset + 3] = this.destination.y;
    nums[offset + 4] = this.velocity.x;
    nums[offset + 5] = this.velocity.y;
    nums[offset + 6] = this._locked?.x ?? 0;
    nums[offset + 7] = this._locked?.y ?? 0;
    nums[offset + 8] = this._locked ? 1 : 0;
    nums[offset + 9] = this._dested?.x ?? 0;
    nums[offset + 10] = this._dested?.y ?? 0;
    nums[offset + 11] = this._dested ? 1 : 0;
    nums[offset + 12] = bg?.content_left ?? UNSET_NUMBER;
    nums[offset + 13] = bg?.content_right ?? UNSET_NUMBER;
  }

  read_nums(nums: number[], offset: number): void {
    this.position.x = nums[offset];
    this.position.y = nums[offset + 1];
    this.destination.x = nums[offset + 2];
    this.destination.y = nums[offset + 3];
    this.velocity.x = nums[offset + 4];
    this.velocity.y = nums[offset + 5];
    if (nums[offset + 8]) {
      if (this._locked) {
        this._locked.x = nums[offset + 6];
        this._locked.y = nums[offset + 7];
      } else {
        this._locked = Ditto.vec2(nums[offset + 6], nums[offset + 7]);
      }
    } else {
      this._locked = null;
    }
    if (nums[offset + 11]) {
      if (this._dested) {
        this._dested.x = nums[offset + 9];
        this._dested.y = nums[offset + 10];
      } else {
        this._dested = Ditto.vec2(nums[offset + 9], nums[offset + 10]);
      }
    } else {
      this._dested = null;
    }
    const bg = this.world.bg;
    if (bg) {
      bg.content_left = nums[offset + 12] === UNSET_NUMBER ? null : nums[offset + 12];
      bg.content_right = nums[offset + 13] === UNSET_NUMBER ? null : nums[offset + 13];
    }
  }
}
