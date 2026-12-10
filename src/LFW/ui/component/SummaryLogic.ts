import type { ISummaryCallbacks } from "../../entity/Summary";
import { summary_mgr } from "../../entity/SummaryMgr";
import type { Entity} from "../../entity";
import { type IEntityCallbacks, is_fighter, is_fighter_data } from "../../entity";
import type { IEntityData } from "../../defines";
import type { IWorldCallbacks } from "../../IWorldCallbacks";
import { max } from '../../utils/math/base';
import { Times } from '../../utils/Times';
import type { IFighterSumInfo, IPlayerSumInfo } from "./IFighterSumInfo";
import type { ITeamSumInfo } from "./ITeamSumInfo";
import { make_fighter_sum } from "./make_fighter_sum";
import { make_player_sum } from "./make_player_sum";
import { make_team_sum_info } from "./make_team_sum_info";
import { UIComponent } from "./UIComponent";
/** 感觉不如改成World::step里统计算了 */
export class SummaryLogic extends UIComponent {
  static override readonly TAGS: string[] = ["SummaryLogic"];
  readonly fighters = new Map<string, IFighterSumInfo>();
  readonly players = new Map<string, IPlayerSumInfo>();
  readonly teams = new Map<number, ITeamSumInfo>();
  readonly losing_teams = new Set<ITeamSumInfo>();

  team_sum(team: number): ITeamSumInfo {
    let ret = this.teams.get(team)
    if (!ret) this.teams.set(team, ret = make_team_sum_info(team))
    return ret;
  }
  fighter_sum(entity: Entity): IFighterSumInfo {
    let ret = this.fighters.get(entity.data.id)
    if (!ret) this.fighters.set(entity.data.id, ret = make_fighter_sum(entity.data))
    return ret;
  }
  player_sum(entity: Entity): IFighterSumInfo {
    let ret = this.players.get(entity.ctrl.player_id)
    if (!ret) this.players.set(entity.ctrl.player_id, ret = make_player_sum(entity))
    return ret;
  }
  private _world_cb: IWorldCallbacks = {
    on_entities_added: entities => this.on_entities_added(entities),
    on_entities_removed: entities => this.on_entities_removed(entities),
    on_entity_changed: (e, prev_data) => this.on_entity_changed(e, prev_data),
  };
  private _fighter_cb: IEntityCallbacks = {
    on_dead: (e) => {
      const team_sum = this.team_sum(e.team);
      team_sum.deads++;
      team_sum.lives--;
      team_sum.latest_dead_time = this.node.lifetime;
      if (team_sum.deads === team_sum.spawns)
        this.losing_teams.add(team_sum)
      this.fighter_sum(e).deads++;
      this.player_sum(e).deads++;
    },
    on_hp_changed: (e, value, prev) => {
      const team_sum = this.team_sum(e.team);
      team_sum.hp += max(value, 0) - prev;
      if (prev <= 0 && value > 0) {
        // 复活
        team_sum.deads--;
        this.fighter_sum(e).deads--;
        this.player_sum(e).deads--;
        team_sum.lives++;
      }
    },
    on_mp_changed: (e, value, prev) => {
      if (prev > value) {
        const diif = prev - value
        this.team_sum(e.team).mp_usage += diif;
        this.fighter_sum(e).mp_usage += diif;
        this.player_sum(e).mp_usage += diif;
      }
    },
    on_reserve_changed: (e, value, prev) => {
      this.team_sum(e.team).reserve += value - prev;
    },
  };
  private _summary_cb_map = new Map<number, ISummaryCallbacks>();
  on_entities_added(entities: readonly Entity[]) {
    for (const e of entities)
      if (is_fighter(e)) this.add_fighter(e);
  }
  on_entities_removed(entities: readonly Entity[]) {
    for (const e of entities)
      if (is_fighter(e)) this.del_fighter(e);
  }
  on_entity_changed(e: Entity, prev_data: IEntityData) {
    const was_fighter = is_fighter_data(prev_data);
    const is_fighter_now = is_fighter(e);
    if (!was_fighter && is_fighter_now) this.add_fighter(e);
    else if (was_fighter && !is_fighter_now) this.del_fighter(e);
  }
  add_fighter(e: Entity) {
    const team_sum = this.team_sum(e.team)
    team_sum.hp += e.hp;
    team_sum.reserve += e.reserve;
    team_sum.lives++
    e.callbacks.add(this._fighter_cb);

    if (!e.emitters.length) { // 忽略分身计数
      team_sum.spawns++;
      this.losing_teams.delete(team_sum);
      this.fighter_sum(e).spawns++;
      this.player_sum(e).spawns++;
      const cbs: ISummaryCallbacks = {
        on_damage_sum_changed: (value, prev) => {
          this.team_sum(e.team).damages += value - prev;
          this.fighter_sum(e).damages += value - prev;
          this.player_sum(e).damages += value - prev;
        },
        on_kill_sum_changed: (value, prev) => {
          this.team_sum(e.team).kills += value - prev;
          this.fighter_sum(e).kills += value - prev;
          this.player_sum(e).kills += value - prev;
        },
        on_picking_sum_changed: (value, prev) => {
          this.team_sum(e.team).pickings += value - prev;
          this.fighter_sum(e).pickings += value - prev;
          this.player_sum(e).pickings += value - prev;
        }
      }
      this._summary_cb_map.set(e.id, cbs)
      summary_mgr.get_entity(e.id).callbacks.add(cbs)
    }
  }
  del_fighter(e: Entity) {
    e.callbacks.del(this._fighter_cb);
    const cbs = this._summary_cb_map.get(e.id);
    if (cbs) {
      summary_mgr.get_entity(e.id).callbacks.del(cbs)
      this._summary_cb_map.delete(e.id)
    }
  }
  override on_start(): void {
    super.on_start?.();
    for (const e of this.world.entities) {
      if (is_fighter(e)) {
        this.add_fighter(e)
      }
    }
    this.world.callbacks.add(this._world_cb);
  }
  override on_stop(): void {
    super.on_stop?.();
    this.world.callbacks.del(this._world_cb);
  }
  private _refresh_timer = new Times(0, 300)
  private _temps: ITeamSumInfo[] = []
  override update(dt: number): void {
    super.update?.(dt);

    if (this.losing_teams.size) {
      for (const losing_team of this.losing_teams) {
        const is_waiting = this.node.lifetime - losing_team.latest_dead_time < 180;
        if (is_waiting) continue;
        losing_team.loses++;
        this._temps.push(losing_team);
      }
    }
    if (this._temps.length) {
      this._temps.forEach(i => this.losing_teams.delete(i))
      this._temps.length = 0;
    }

    if (this._refresh_timer.add()) {
      // NOTE: 计算逻辑似乎有BUG. 故此处每N帧重新计算一些数据
      for (const [, t] of this.teams) {
        t.reserve = 0;
        t.lives = 0;
        t.hp = 0;
      }
      for (const [, f] of this.fighters) f.hp_lost = 0;
      for (const [, p] of this.players) p.hp_lost = 0;
      for (const e of this.world.entities) {
        if (!is_fighter(e)) continue;
        const t = this.team_sum(e.team)
        t.hp += e.hp
        t.reserve += e.reserve
        const hp_lost = summary_mgr.get_entity(e.id).hp_lost
        this.fighter_sum(e).hp_lost += hp_lost
        this.player_sum(e).hp_lost += hp_lost
        if (e.hp > 0) t.lives += 1;
      }
      for (const [team, t] of this.teams) {
        t.hp_lost = summary_mgr.get_team(team).hp_lost;
      }
    }
  }
}
