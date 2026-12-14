import { is_independent } from "../defines/TeamEnum";
import type { Entity } from "./Entity";
import { Summary, type ISummarySnapshot } from "./Summary";
import { is_fighter } from "./type_check";
import type { ByteWriter } from "../utils/ByteWriter";
import type { ByteReader } from "../utils/ByteReader";

const EMPTY_SUMMARY: ISummarySnapshot = {
  id: '',
  damage_sum: 0,
  kill_sum: 0,
  picking_sum: 0,
  hp_lost: 0,
  mp_usage: 0,
};

export interface ISummaryMgrSnapshot {
  entities: [number, ISummarySnapshot][];
  teams: [number, ISummarySnapshot][];
}

export class SummaryMgr {
  protected _graves: Summary[] = [];
  protected _entities = new Map<number, Summary>();
  protected _teams = new Map<number, Summary>();
  public get_entity(id: number): Summary {
    let ret = this._entities.get(id);
    if (!ret) this._entities.set(id, ret = this.acquire(id));
    return ret;
  }
  public get_team(team: number): Summary {
    let ret = this._teams.get(team);
    if (!ret) this._teams.set(team, ret = this.acquire(team));
    return ret;
  }
  public clear(): void {
    for (const id of Array.from(this._entities.keys())) this.release_entity(id);
    for (const team of Array.from(this._teams.keys())) this.release_team(team);
  }
  public release_entity(id: number): void {
    const item = this._entities.get(id);
    if (!item) return;
    item.release();
    this._entities.delete(id);
    this._graves.push(item);
  }
  public release_team(team: number): void {
    const item = this._teams.get(team);
    if (!item) return;
    item.release();
    this._teams.delete(team);
    this._graves.push(item);
  }
  protected acquire(id: string | number): Summary {
    let ret = this._graves.pop();
    if (ret) ret.reset(id);
    else ret = new Summary(id);
    return ret;
  }
  add_damage_sum(a: Entity, value: number) {
    this.get_entity(a.id).damage_sum += value;
    if (is_independent(a.team)) this.get_team(a.team).damage_sum += value;
  }
  add_kill_sum(a: Entity, value: number = 1) {
    this.get_entity(a.id).kill_sum += value;
    if (is_independent(a.team)) this.get_team(a.team).kill_sum += value;
  }
  apply_damage(a: Entity, injury: number, v: Entity, prev_hp: number) {
    this.add_damage_sum(a, injury);

    if (is_fighter(v) && !v.emitters.length && v.hp <= 0 && prev_hp > 0)
      summary_mgr.add_kill_sum(a)
  }
  write(w: ByteWriter): void {
    w.u32(this._entities.size);
    for (const [id, item] of this._entities) {
      w.f64(id);
      item.write(w);
    }
    w.u32(this._teams.size);
    for (const [team, item] of this._teams) {
      w.f64(team);
      item.write(w);
    }
  }

  read(r: ByteReader): void {
    const entity_n = r.u32();
    const wanted_entities = new Map<number, Summary>();
    for (let i = 0; i < entity_n; i++) {
      const id = r.f64();
      const s = new Summary(id);
      s.read(r);
      wanted_entities.set(id, s);
    }
    const team_n = r.u32();
    const wanted_teams = new Map<number, Summary>();
    for (let i = 0; i < team_n; i++) {
      const team = r.f64();
      const s = new Summary(team);
      s.read(r);
      wanted_teams.set(team, s);
    }
    for (const [id, item] of this._entities) {
      const w = wanted_entities.get(id);
      if (w) item.copy_from(w);
      else item.reset("");
    }
    for (const [team, item] of this._teams) {
      const w = wanted_teams.get(team);
      if (w) item.copy_from(w);
      else item.reset("");
    }
    for (const [id, s] of wanted_entities) {
      if (this._entities.has(id)) continue;
      this.get_entity(id).copy_from(s);
    }
    for (const [team, s] of wanted_teams) {
      if (this._teams.has(team)) continue;
      this.get_team(team).copy_from(s);
    }
  }
  to_snapshot(): ISummaryMgrSnapshot {
    const entities: [number, ISummarySnapshot][] = [];
    for (const [id, item] of this._entities) entities.push([id, item.to_snapshot()]);
    const teams: [number, ISummarySnapshot][] = [];
    for (const [team, item] of this._teams) teams.push([team, item.to_snapshot()]);
    return { entities, teams };
  }
  read_snapshot(s: ISummaryMgrSnapshot): void {
    const wanted_entities = new Map(s.entities);
    for (const [id, item] of this._entities)
      item.read_snapshot(wanted_entities.get(id) ?? EMPTY_SUMMARY);
    const wanted_teams = new Map(s.teams);
    for (const [team, item] of this._teams)
      item.read_snapshot(wanted_teams.get(team) ?? EMPTY_SUMMARY);
    for (const [id, snapshot] of wanted_entities) {
      if (this._entities.has(id)) continue;
      this.get_entity(id).read_snapshot(snapshot);
    }
    for (const [team, snapshot] of wanted_teams) {
      if (this._teams.has(team)) continue;
      this.get_team(team).read_snapshot(snapshot);
    }
  }
}
export const summary_mgr: SummaryMgr = new SummaryMgr();
