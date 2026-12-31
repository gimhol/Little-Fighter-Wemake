import { type Entity, Ditto } from "..";
import { EntityGroup } from "../defines";
import { Times, floor, max, pow } from "../utils";
import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";
import { WorldSystem } from "./WorldSystem";

const DEFAULT_CHANCE = 0.08;
const DEFAULT_INTERVAL = 1200;
const DEFAULT_POWER = 1.5;
const DEFAULT_LIMIT = 3;
const ROLL_SCALE = 20000;

export class WeaponRainSystem extends WorldSystem {
  static override readonly TAGS = "WeaponRainSystem";

  get oids() { return this.str('oids') }
  set oids(v) { this.set_str('oids', v) }

  get groups() { return this.str('groups') }
  set groups(v) { this.set_str('groups', v) }

  get chance() { return this.num('chance') }
  set chance(v) { this.set_num('chance', v) }

  get power() { return this.num('power') }
  set power(v) { this.set_num('power', v) }

  get limit() { return this.num('limit') }
  set limit(v) { this.set_num('limit', v) }

  get last_section() { return this.num('last_section') }
  set last_section(v) { this.set_num('last_section', v) }

  get using_oids() { return this.str('using_oids') }
  set using_oids(v) { this.set_str('using_oids', v) }

  protected timer = new Times(0, DEFAULT_INTERVAL);
  protected readonly _oids: string[] = [];
  protected readonly _warned_oids = new Set<string>();

  override reset(): void {
    super.reset();
    this.timer.reborn().set_range(0, DEFAULT_INTERVAL);
    this._oids.length = 0;
    this._warned_oids.clear();
  }

  protected map_groups(): string | undefined {
    const v = this.world.bg.data.dataset?.weapon_rain_groups;
    return v ? v : void 0;
  }

  protected try_drop_weapon(): void {
    const { world } = this;
    const groups = this.map_groups() ?? this.groups ?? EntityGroup.VsWeapon;
    const chance = this.chance ?? DEFAULT_CHANCE;
    const power = this.power ?? DEFAULT_POWER;
    const { mt } = this.lfw;
    const limit = this.limit ?? DEFAULT_LIMIT;
    mt.mark = 'weapon_rain_range';
    const x = world.random_weapon_x(this.last_section);
    this.last_section = world.weapon_section_at(x);
    const count = world.weapon_count(x);
    mt.mark = 'weapon_rain_chance';
    const left = limit > 0 ? max(0, 1 - count / limit) : 0;
    const threshold = floor(chance * pow(left, power) * ROLL_SCALE);
    if (mt.range(0, ROLL_SCALE) >= threshold) return;
    const entity = this.drop_weapon(groups);
    if (!entity) return;
    entity.set_position(x);
  }

  protected drop_weapon(groups: string): Entity | undefined {
    const datas = this.resolve_oid_datas();

    if (datas.length) {
      const { mt, weapons } = this.lfw;
      mt.mark = 'weapon_rain_oids';
      return weapons.add(datas[mt.range(0, datas.length)], 1)[0];
    }

    return this.lfw.weapons.add_random(1, true, groups)[0];
  }

  protected resolve_oid_datas(): string[] {
    const oids = this.map_oids();
    if (this.using_oids === oids) return this._oids;

    this.using_oids = oids;
    const { datas } = this.lfw;
    const ret = this._oids;
    ret.length = 0;

    if (!oids) return ret;

    for (const raw of oids.split(',')) {
      const oid = raw.trim();
      if (!oid) continue;
      const data = datas.find_weapon(oid);
      if (data) ret.push(oid);
      if (data) continue;

      if (!this._warned_oids.has(oid)) {
        this._warned_oids.add(oid);
        Ditto.warn(`[${WeaponRainSystem.name}] oid not found: ${oid}`);
      }
    }
    return ret;
  }

  protected map_oids(): string | undefined {
    return this.oids ?? this.world.bg.data.dataset?.weapon_rain_oids;
  }

  override update(dt: number): void {
    if (this.world.replaying) return;
    if (this.world.paused) return;
    if (this.world.stage.weapon_rain_disabled) return;
    if (!this.timer.add(dt)) return;
    this.try_drop_weapon();
  }

  override write(w: ByteWriter): void {
    super.write(w);
    this.timer.write(w);
    w.str_arr(this._oids);
    w.str_set(this._warned_oids);
  }
  
  override read(r: ByteReader): void {
    super.read(r);
    this.timer.read(r);
    r.str_arr(this._oids);
    r.str_set(this._warned_oids);
  }
}
