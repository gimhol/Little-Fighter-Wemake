import { CMD } from "../defines/CMD";
import type { IEntityData } from "../defines/IEntityData";
import { EntityGroup } from "../defines/EntityGroup";
import { FID } from "../defines/FrameId";
import { SE } from "../defines/StateEnum";
import { TE } from "../defines/TeamEnum";
import type { Entity } from "../entity/Entity";
import { set_team } from "../entity/entity_helper";
import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";
import { SystemBase } from "./SystemBase";

const SPAWN_DELAY = 5000;

export class LittleFunnyAutoGameSystem extends SystemBase {
  static override readonly TAGS = "LittleFunnyAutoGameSystem";

  protected _timer = 0;
  protected _spawned = false;
  protected _lr = 0;
  protected _ox = 1;
  protected readonly _boss_ids: [number, number] = [0, 0];
  protected readonly _soldier_ids: [number[], number[]] = [[], []];
  protected readonly _data_pool: string[] = [];

  /** 重置计时与队伍，并启用自动对战。 */
  start(): void {
    this.enable();
  }

  protected override on_enable(): void {
    this.reset();
    this.world.paused = false;
    this.lfw.change_bg("");
    this.lfw.push_cmd(CMD.LOCK_CAM, "0");
  }

  protected override on_disable(): void {
    this.reset();
    this.world.clear();
    this.lfw.push_cmd(CMD.LOCK_CAM);
  }

  override reset(): void {
    super.reset();
    this._timer = 0;
    this._spawned = false;
    this._lr = 0;
    this._ox = 1;
    this._boss_ids[0] = 0;
    this._boss_ids[1] = 0;
    this._soldier_ids[0].length = 0;
    this._soldier_ids[1].length = 0;
    this._data_pool.length = 0;
  }

  override update(dt: number): void {
    if (!this.enabled) return;
    if (this.world.paused) return;

    if (!this._spawned) {
      this._timer += dt;
      if (this._timer < SPAWN_DELAY) return;
      this._timer = SPAWN_DELAY;
      this._spawned = true;
      this._spawn_bosses();
      return;
    }

    this._reconcile();
  }

  protected _spawn_bosses(): void {
    this._boss_ids[0] = this._add_random_fighter(0, TE.Team_1)?.id ?? 0;
    this._boss_ids[1] = this._add_random_fighter(1, TE.Team_2)?.id ?? 0;
    this._handle_soldiers();
  }

  protected _reconcile(): void {
    let changed = false;

    for (let i = 0; i < 2; i++) {
      const boss_id = this._boss_ids[i];
      if (!boss_id || this._find_alive(boss_id)) continue;

      this._boss_ids[i] = 0;
      this._lr = (this._lr + 1) % 2;
      const team = i === 0 ? TE.Team_1 : TE.Team_2;
      this._boss_ids[i] = this._add_random_fighter(this._lr, team)?.id ?? 0;
      changed = true;
    }

    for (let i = 0; i < 2; i++) {
      const ids = this._soldier_ids[i];
      const alive = ids.filter(id => !!this._find_alive(id));
      if (alive.length === ids.length) continue;
      ids.length = 0;
      ids.push(...alive);
      changed = true;
    }

    if (changed) this._handle_soldiers();
  }

  protected _handle_soldiers(): void {
    const boss1 = this._find_alive(this._boss_ids[0]);
    const boss2 = this._find_alive(this._boss_ids[1]);
    if (!boss1 || !boss2) return;

    const ce1 = (boss1.data.base.ce ?? 1) - 1;
    const ce2 = (boss2.data.base.ce ?? 1) - 1;
    const soldiers1 = this._soldier_ids[0];
    const soldiers2 = this._soldier_ids[1];
    const freeguys: Entity[] = [];

    while (soldiers1.length > ce2) {
      const freeguy = this._find_alive(soldiers1.pop() ?? 0);
      if (freeguy) freeguys.push(freeguy);
    }
    while (soldiers2.length > ce1) {
      const freeguy = this._find_alive(soldiers2.pop() ?? 0);
      if (freeguy) freeguys.push(freeguy);
    }

    while (soldiers1.length < ce2) {
      this.lfw.mt.mark = "lfag_3000_1";
      const reused = freeguys.pop();
      let newguy: Entity | undefined = reused;
      if (!newguy) {
        const lr = this._lr = (this._lr + 1) % 2;
        const data = this.lfw.mt.pick(
          this.lfw.datas.get_fighters_of_group(EntityGroup._3000)
        );
        newguy = this._add_random_fighter(lr, TE.Team_1, data);
      }
      if (!newguy) break;
      if (newguy.team !== TE.Team_1) {
        this.world.etc(newguy.x, newguy.y, newguy.z, "6");
        set_team(newguy, TE.Team_1);
      }
      soldiers1.push(newguy.id);
    }

    while (soldiers2.length < ce1) {
      this.lfw.mt.mark = "lfag_3000_2";
      const reused = freeguys.pop();
      let newguy: Entity | undefined = reused;
      if (!newguy) {
        const lr = this._lr = (this._lr + 1) % 2;
        const data = this.lfw.mt.pick(
          this.lfw.datas.get_fighters_of_group(EntityGroup._3000)
        );
        newguy = this._add_random_fighter(lr, TE.Team_2, data);
      }
      if (!newguy) break;
      if (newguy.team !== TE.Team_2) {
        this.world.etc(newguy.x, newguy.y, newguy.z, "6");
        set_team(newguy, TE.Team_2);
      }
      soldiers2.push(newguy.id);
    }

    for (const guy of freeguys) set_team(guy, TE.Team_3);
  }

  protected _find_alive(id: number): Entity | undefined {
    if (!id) return;
    const entity = this.world.find_entity(id);
    if (!entity || !entity.mounted || entity.hp <= 0) return;
    if (entity.frame.id === FID.Gone || entity.state === SE.Gone) return;
    return entity;
  }

  protected _add_random_fighter(
    lr: number,
    team: 1 | 2,
    data?: IEntityData,
  ): Entity | undefined {
    if (!data) {
      if (!this._data_pool.length) {
        for (const item of this.lfw.datas.fighters) this._data_pool.push(item.id);
      }
      this.lfw.mt.mark = "lfag_random_fighter";
      const id = this.lfw.mt.take(this._data_pool);
      data = id ? this.lfw.datas.find_fighter(id) : undefined;
    }
    if (!data) return;

    const fighter = this.lfw.factory.create_entity_with_bot("", this.world, data);
    if (!fighter) return;

    set_team(fighter, team);
    const facing = fighter.facing = lr ? -1 : 1;
    const x = (this._ox = (this._ox + 1) % 2) * -facing;
    fighter.set_position(lr * this.world.bg.width + x);
    fighter.reset_hp(150 * (data.base.ce ?? 1));
    fighter.stat_bar = 0;
    fighter.wakeup_invuln = 1;
    fighter.blinking = 64;
    fighter.invulnerable = 64;
    fighter.dead_gone = 1;
    fighter.name_visible = 0;
    fighter.enter_frame_by_id("running_0");
    fighter.attach();
    fighter.greyscale = 0.3;
    fighter.mix_color = 0x364791;
    fighter.mix_strength = 0.3;
    fighter.outline_width = 1;
    fighter.outline_alpha = 1;
    fighter.outline_color = 0x131c47;
    return fighter;
  }

  override write(w: ByteWriter): void {
    super.write(w);
    w.f64(this._timer);
    w.bool(this._spawned);
    w.u8(this._lr);
    w.u8(this._ox);
    w.f64(this._boss_ids[0]);
    w.f64(this._boss_ids[1]);
    for (const ids of this._soldier_ids) {
      w.u32(ids.length);
      for (const id of ids) w.f64(id);
    }
    w.str_arr(this._data_pool);
  }

  override read(r: ByteReader): void {
    super.read(r);
    this._timer = r.f64();
    this._spawned = r.bool();
    this._lr = r.u8();
    this._ox = r.u8();
    this._boss_ids[0] = r.f64();
    this._boss_ids[1] = r.f64();
    for (const ids of this._soldier_ids) {
      ids.length = 0;
      const count = r.u32();
      for (let i = 0; i < count; i++) ids.push(r.f64());
    }
    this._data_pool.length = 0;
    r.str_arr(this._data_pool);
  }
}
