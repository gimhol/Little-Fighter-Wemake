import type { Buff } from "../buff/Buff";
import { create_ctrl_from_snapshot } from "../controller/create_ctrl_from_snapshot";
import type { Entity } from "../entity/Entity";
import { NSlot, NUM_SLOTS, STR_SLOTS } from "../entity/EntitySnapshot";
import type { World } from "../World";
import type {
  IBuffRecordSnapshot,
  IEntityRecordSnapshot,
  IWorldSnapshot
} from "./IWorldSnapshot";
import { W_NUM_SLOTS, W_STR_SLOTS } from "./IWorldSnapshot";

function new_entity_record(): IEntityRecordSnapshot {
  return {
    nums: new Array<number>(NUM_SLOTS).fill(0),
    strs: new Array<string>(STR_SLOTS).fill(''),
    aux: null as never,
    copies: [],
    emitters: [],
    fuse_bys: [],
  };
}

export function create_empty_world_snapshot(): IWorldSnapshot {
  return {
    nums: new Array<number>(W_NUM_SLOTS).fill(0),
    strs: new Array<string>(W_STR_SLOTS).fill(''),
    dataset: null as never,
    entities: [],
    ghosts: [],
    buffs: [],
    alive_players_count_by_team: [],
    team_situations: [],
    alive_teams: [],
    ground_weapon_counts: [],
    summary: { entities: [], teams: [] },
    stage: null as never,
    collisions: [],
    player_fighters: [],
    cmds: [],
    sim_uis: [],
    randomings: [],
  };
}

export function capture_entities(
  out: IEntityRecordSnapshot[],
  list: readonly Entity[],
): void {
  while (out.length < list.length) out.push(new_entity_record());
  out.length = list.length;
  for (let i = 0; i < list.length; i++) {
    const rec = out[i];
    const e = list[i];
    e.to_snapshot(rec.nums, 0, rec.strs, 0);
    e.to_list_snapshot(rec.copies, rec.emitters, rec.fuse_bys);
    rec.aux = e.to_aux_snapshot();
  }
}

export function capture_buffs(out: IBuffRecordSnapshot[], buffs: ReadonlyMap<string, Buff>): void {
  out.length = 0;
  for (const [id, buff] of buffs) {
    out.push({ kind: buff.kind, id, snapshot: buff.to_snapshot() });
  }
}

export function restore_entities(world: World, snap: IWorldSnapshot): void {
  const lfw = world.lfw;
  const records = [...snap.entities, ...snap.ghosts];
  const wanted = new Set<number>();
  for (const r of records) wanted.add(r.nums[NSlot.ID]);

  const live = [...world.entities, ...world.ghosts];
  const live_by_id = new Map<number, Entity>();
  for (const e of live) live_by_id.set(e.id, e);

  for (const e of live) {
    if (wanted.has(e.id)) continue;
    world.entity_map.delete(e.id);
    world.renderer.del_entity(e);
    if (world.puppets.get(e.ctrl.player_id) === e)
      world.puppets.delete(e.ctrl.player_id);
    e.detach_for_rollback();
    lfw.factory.recycle_entity(e);
  }

  world.entities.length = 0;
  world.ghosts.length = 0;
  world.entity_map.clear();
  world.puppets.clear();
  world.puppet_teams.clear();
  world.clear_step_caches();

  const by_id = new Map<number, Entity>();
  for (const r of records) {
    const id = r.nums[NSlot.ID];
    if (!id || by_id.has(id)) continue;
    let e = live_by_id.get(id);
    if (!e) {
      const data = lfw.datas.data_at(r.nums[NSlot.DATA]);
      if (!data) continue;
      e = lfw.factory.create_entity(world, data);
      if (!e) continue;
    }
    if (!e.mounted) e.mount_for_rollback();
    e.read_snapshot(r.nums, 0, r.strs, 0);
    by_id.set(id, e);
  }

  world.entities.length = 0;
  world.ghosts.length = 0;
  world.entity_map.clear();
  for (const r of snap.entities) {
    const e = by_id.get(r.nums[NSlot.ID]);
    if (e) world.entities.push(e);
  }
  for (const r of snap.ghosts) {
    const e = by_id.get(r.nums[NSlot.ID]);
    if (e) world.ghosts.push(e);
  }
  for (const e of world.entities) world.entity_map.set(e.id, e);
  for (const e of world.ghosts) world.entity_map.set(e.id, e);

  world.restore_collisions(snap.collisions);

  for (const [pid, eid] of snap.player_fighters) {
    const e = by_id.get(eid);
    if (!e) continue;
    world.bind_player_fighter(pid, e, false);
  }

  for (const r of records) {
    const e = by_id.get(r.nums[NSlot.ID]);
    if (!e) continue;
    e.read_snapshot(r.nums, 0, r.strs, 0);
    e.read_list_snapshot(r.copies, r.emitters, r.fuse_bys);
    e.read_aux_snapshot(r.aux);
  }

  for (const r of records) {
    const e = by_id.get(r.nums[NSlot.ID]);
    if (!e) continue;
    const s = r.aux.ctrl;
    const curr = e.ctrl;
    if (curr && curr.kind === s.kind && curr.player_id === s.player_id) {
      curr.read_snapshot(s);
      continue;
    }
    if (curr) lfw.factory.release_ctrl(curr);
    e.adopt_ctrl(create_ctrl_from_snapshot(lfw.factory, e, s));
  }
}

export function create_buff_instances(
  world: World,
  snap: IWorldSnapshot,
): { rec: IBuffRecordSnapshot; buff: Buff }[] {
  const ret: { rec: IBuffRecordSnapshot; buff: Buff }[] = [];
  for (const rec of snap.buffs) {
    const buff = world.lfw.factory.create_buff(rec.kind, world.lfw, rec.id);
    if (buff) ret.push({ rec, buff });
  }
  return ret;
}

export function apply_buffs(
  world: World,
  instances: { rec: IBuffRecordSnapshot; buff: Buff }[],
): void {
  for (const e of world.entity_map.values()) e.buffs.clear();
  world.buffs.clear();
  world.clear_dead_buffs();
  for (const { rec, buff } of instances) {
    buff.mount();
    buff.read_snapshot(rec.snapshot);
    for (const vid of rec.snapshot.victims) {
      const victim = world.find_entity(vid);
      if (victim) victim.buffs.set(buff.id, buff);
    }
  }
}
