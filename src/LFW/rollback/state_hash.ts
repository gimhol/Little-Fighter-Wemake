import type { World } from "../World";

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

function mix_i32(h: number, n: number): number {
  h ^= n | 0;
  return Math.imul(h, FNV_PRIME) >>> 0;
}

function mix_str(h: number, s: string): number {
  for (let i = 0; i < s.length; i++) h = mix_i32(h, s.charCodeAt(i));
  return h;
}

function q(v: number): number {
  return Number.isFinite(v) ? Math.round(v * 64) | 0 : 0x7fffffff;
}

export interface IWorldHash {
  all: number;
  rng: number;
  entities: number;
  world: number;
}

export function hash_world_parts(world: World): IWorldHash {
  let rng = FNV_OFFSET;
  const mt = world.lfw.mt;
  rng = mix_i32(rng, mt.index);
  rng = mix_i32(rng, mt.times);
  rng = mix_i32(rng, mt.seed);

  let entities = FNV_OFFSET;
  entities = mix_i32(entities, world.entities.length);
  entities = mix_i32(entities, world.ghosts.length);
  for (const e of world.entities) {
    entities = mix_str(entities, e.id);
    entities = mix_str(entities, e.data.id);
    entities = mix_str(entities, e.frame.id);
    entities = mix_i32(entities, q(e.position.x));
    entities = mix_i32(entities, q(e.position.y));
    entities = mix_i32(entities, q(e.position.z));
    entities = mix_i32(entities, q(e.velocity.x));
    entities = mix_i32(entities, q(e.velocity.y));
    entities = mix_i32(entities, q(e.velocity.z));
    entities = mix_i32(entities, q(e.hp));
    entities = mix_i32(entities, q(e.mp));
    entities = mix_i32(entities, q(e.wait));
    entities = mix_i32(entities, q(e.lifetime));
    entities = mix_i32(entities, e.facing);
    entities = mix_str(entities, e.ctrl.ctrl_kind);
    entities = mix_i32(entities, e.ctrl.keys.L.time);
    entities = mix_i32(entities, e.ctrl.keys.R.time);
    entities = mix_i32(entities, e.ctrl.time);
  }

  let w = FNV_OFFSET;
  w = mix_i32(w, world.game_time);
  w = mix_i32(w, q(world.alive_players_count));
  w = mix_i32(w, world.buffs.size);
  for (const [id, buff] of world.buffs) {
    w = mix_str(w, id);
    w = mix_i32(w, q(buff.lifetime));
    w = mix_i32(w, buff.victims.length);
  }
  const stage = world.stage;
  w = mix_i32(w, stage.phase_idx);
  w = mix_i32(w, q(stage.phase_time));
  w = mix_i32(w, q(stage.time));

  let all = FNV_OFFSET;
  all = mix_i32(all, rng);
  all = mix_i32(all, entities);
  all = mix_i32(all, w);
  return { all, rng, entities, world: w };
}

export function hash_world(world: World): number {
  return hash_world_parts(world).all;
}
