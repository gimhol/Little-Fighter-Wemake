import { cos, round } from '../../utils/math/base';
import { UNSET_NUMBER } from "../../defines";
import { CMD } from "../../defines/CMD";
import type { Entity } from "../../entity";
import { set_team } from "../../entity/entity_helper";
import { UIComponent } from "./UIComponent";
/**
 * 按键的相机控制
 *
 * @export
 * @class CameraCtrl
 * @extends {UIComponent}
 */
export class CameraCtrl extends UIComponent {
  static override readonly TAGS: string[] = ["CameraCtrl"];
  auto: boolean = true;
  candidates?: () => Entity[];
  private _staring?: Entity;
  get staring() {
    return this._staring;
  }
  set staring(v) {
    if (v == this._staring) return;
    if (this._staring) {
      this._staring.outline_width = 1;
      set_team(this._staring, this._staring.team);
    }
    this._staring = v;
    if (this._staring) {
      if (this._staring.outline_color === UNSET_NUMBER)
        this._staring.outline_color = 0xff0000;
    }
  }
  override update(dt: number): void {
    const { LR, UD } = this;
    if (!this.keys.j.is_end()) {
      this.auto = true
      const lr = this.take_lr_edge();
      if (lr) this.focus_lr(lr);
      const ud = this.take_ud_edge();
      if (ud) this.focus_ud(ud);
    } else if (!this.keys.d.is_end()) {
      this.lfw.push_cmd(CMD.DIST_CAM)
      this.staring = void 0;
      this.auto = true
    } else if (LR || UD) {
      this.auto = false
      let { camera: { x, y } } = this.world;
      x += 5 * dt * LR;
      y += 5 * dt * UD;
      this.lfw.push_cmd(CMD.DIST_CAM, `${x},${y}`)
    }
    if (this._staring) {
      this._staring.outline_width = round((cos(this.world.lifetime * this.world.dataset.atom_time) + 1) * 2);

    }
    if (this.staring && (this.staring.hp <= 0 || !this.staring.mounted))
      this.focus_lr(1)

    if (this.auto && this.staring) {
      const { world_w: cam_w, world_h: cam_h } = this.world.camera
      const cam_x = this.staring.x - cam_w / 2
      const cam_y = -0.5 * round(this.staring.z) - cam_h / 2
      this.lfw.push_cmd(CMD.DIST_CAM, `${cam_x},${cam_y}`)
    }
  }
  override on_stop(): void {
    this.lfw.push_cmd(CMD.DIST_CAM)
    if (this._staring) {
      this._staring.outline_width = 1;
      set_team(this._staring, this._staring.team);
    }
  }

  focus_lr(direction: number) {
    const fighters = (this.candidates?.() ?? this.lfw.fighters.all).filter(v => v.hp > 0)
    fighters.sort((a, b) => a.x - b.x);
    if (!this.staring) {
      this.staring = fighters.at(direction < 0 ? fighters.length - 1 : 0)
    } else {
      const idx = fighters.indexOf(this.staring!)
      const len = fighters.length
      this.staring = fighters.at((idx + len + direction) % len)
    }
    this.auto = !!this.staring;
  }
  focus_ud(direction: number) {
    const fighters = this.lfw.fighters.all.filter(v => v.hp > 0)
    fighters.sort((a, b) => a.z - b.z);
    if (!this.staring) {
      this.staring = fighters.at(direction < 0 ? fighters.length - 1 : 0)
    } else {
      const idx = fighters.indexOf(this.staring!)
      const len = fighters.length
      this.staring = fighters.at((idx + len + direction) % len)
    }
    this.auto = !!this.staring;
  }
}
