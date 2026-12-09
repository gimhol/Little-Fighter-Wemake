import { Ditto } from '.';
import { type IVector2, type IVector2Like } from './defines';
import type { ICameraSnapshot } from './rollback/IWorldSnapshot';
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
  get center_y(): number { return scene_center_y(this.h, this.world.bg?.height ?? 0) }
  get view_y(): number { return this.position.y + this.center_y }
  get center_x(): number | null {
    const content_l = this.world.bg?.content_left;
    const content_r = this.world.bg?.content_right;
    if (content_l == null || content_r == null) return null;
    const map_l = Math.min(this.world.stage.cam_l, content_l);
    const map_r = Math.max(this.world.stage.cam_r, content_r);
    if (map_r - map_l >= this.w) return null;
    return (map_l + map_r - this.w) / 2;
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
    const cam_w = this.w;
    const cam_h = this.h;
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

  to_snapshot(): ICameraSnapshot {
    const bg = this.world.bg;
    return {
      bg_id: bg?.data.id ?? '',
      px: this.position.x,
      py: this.position.y,
      dx: this.destination.x,
      dy: this.destination.y,
      vx: this.velocity.x,
      vy: this.velocity.y,
      locked: this._locked ? [this._locked.x, this._locked.y] : null,
      dested: this._dested ? [this._dested.x, this._dested.y] : null,
      content_left: bg?.content_left ?? null,
      content_right: bg?.content_right ?? null,
    };
  }

  read_snapshot(s: ICameraSnapshot): void {
    this.position.x = s.px;
    this.position.y = s.py;
    this.destination.x = s.dx;
    this.destination.y = s.dy;
    this.velocity.x = s.vx;
    this.velocity.y = s.vy;
    this._locked = s.locked ? Ditto.vec2(s.locked[0], s.locked[1]) : null;
    this._dested = s.dested ? Ditto.vec2(s.dested[0], s.dested[1]) : null;
    const bg = this.world.bg;
    if (bg) {
      bg.content_left = s.content_left;
      bg.content_right = s.content_right;
    }
  }
}
