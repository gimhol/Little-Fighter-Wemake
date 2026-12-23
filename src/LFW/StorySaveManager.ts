import { GameMode, TeamEnum, type Difficulty } from "./defines";
import { Ditto } from "./ditto";
import { as_key_role, set_team } from "./entity/entity_helper";
import type { LFW } from "./LFW";
import type { IStoryProgressData } from "./StoryProgress";
import type { IStageExitInfo } from "./defines/IStageInfo";
import { story_hero } from "./StoryHero";

export const STORY_SAVE_VERSION = 1;
export const STORY_SAVE_SLOT_COUNT = 4;
export type StorySlotMode = "new" | "load";

export interface IStorySaveData {
  version: number;
  slot: number;
  stage_id: string;
  phase_idx: number;
  fighter_id: string;
  x?: number;
  z?: number;
  facing?: number;
  difficulty?: number;
  hp?: number;
  hp_max?: number;
  hp_r?: number;
  mp?: number;
  mp_max?: number;
  progress: IStoryProgressData;
  updated_at: number;
}

const NUMERIC_KEYS = ["x", "z", "facing", "difficulty", "hp", "hp_max", "hp_r", "mp", "mp_max"] as const;

function finite_number(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function normalize_progress(raw: unknown): IStoryProgressData {
  const ret: IStoryProgressData = { phases: [], cutscenes: [] };
  if (!raw || typeof raw !== "object") return ret;
  const data = raw as Partial<IStoryProgressData>;
  if (Array.isArray(data.phases)) {
    for (const item of data.phases) {
      if (!Array.isArray(item)) continue;
      const stage_id = item[0];
      const phase_idx = item[1];
      if (typeof stage_id === "string" && typeof phase_idx === "number" && Number.isFinite(phase_idx)) {
        ret.phases.push([stage_id, phase_idx]);
      }
    }
  }
  if (Array.isArray(data.cutscenes)) {
    for (const item of data.cutscenes) {
      if (typeof item === "string") ret.cutscenes.push(item);
    }
  }
  return ret;
}

function clamp_number(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class StorySaveManager {
  static slot_key(slot: number): string {
    return `story_save_${slot}`;
  }

  protected _active_slot?: number;
  protected _pending_new_slot?: number;
  protected _slot_mode: StorySlotMode = "new";
  protected _write_chains = new Map<number, Promise<boolean>>();

  constructor(readonly lfw: LFW) { }

  get active_slot(): number | undefined {
    return this._active_slot;
  }

  get slot_mode(): StorySlotMode {
    return this._slot_mode;
  }

  set slot_mode(value: StorySlotMode) {
    this._slot_mode = value;
  }

  prepare_new(slot: number): void {
    this._pending_new_slot = slot;
  }

  cancel_new(): void {
    this._pending_new_slot = undefined;
  }

  begin_new(): void {
    const slot = this._pending_new_slot;
    this._pending_new_slot = undefined;
    this._active_slot = slot;
    if (slot === undefined) {
      Ditto.warn(`[${StorySaveManager.name}] story started without a save slot`);
    }
  }

  async load(slot: number): Promise<IStorySaveData | undefined> {
    if (!Number.isInteger(slot) || slot < 0 || slot >= STORY_SAVE_SLOT_COUNT) return;
    const raw = await this.lfw.load_string(StorySaveManager.slot_key(slot));
    if (!raw) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      Ditto.warn(`[${StorySaveManager.name}] failed to parse save slot ${slot}`, e);
      return;
    }
    if (!parsed || typeof parsed !== "object") return;
    const data = parsed as Partial<IStorySaveData>;
    if (data.version !== STORY_SAVE_VERSION) return;
    if (typeof data.stage_id !== "string" || !data.stage_id) return;
    if (typeof data.fighter_id !== "string" || !data.fighter_id) return;
    const phase_idx = finite_number(data.phase_idx);
    if (phase_idx === undefined) return;
    const ret: IStorySaveData = {
      version: STORY_SAVE_VERSION,
      slot,
      stage_id: data.stage_id,
      phase_idx: Math.max(0, Math.floor(phase_idx)),
      fighter_id: data.fighter_id,
      progress: normalize_progress(data.progress),
      updated_at: finite_number(data.updated_at) ?? 0,
    };
    for (const key of NUMERIC_KEYS) {
      const value = finite_number(data[key]);
      if (value !== undefined) ret[key] = value;
    }
    return ret;
  }

  async load_all(): Promise<(IStorySaveData | undefined)[]> {
    return Promise.all(
      Array.from({ length: STORY_SAVE_SLOT_COUNT }, (_, slot) => this.load(slot))
    );
  }

  async latest(): Promise<IStorySaveData | undefined> {
    let ret: IStorySaveData | undefined;
    for (const item of await this.load_all()) {
      if (!item) continue;
      if (!ret || item.updated_at > ret.updated_at) ret = item;
    }
    return ret;
  }

  write(slot: number, data: IStorySaveData): Promise<boolean> {
    if (!Number.isInteger(slot) || slot < 0 || slot >= STORY_SAVE_SLOT_COUNT) return Promise.resolve(false);
    if (!data.stage_id || !data.fighter_id) return Promise.resolve(false);
    const prev = this._write_chains.get(slot) ?? Promise.resolve(true);
    const next = prev.catch(() => false).then(() => this.write_now(slot, data));
    this._write_chains.set(slot, next);
    next.finally(() => {
      if (this._write_chains.get(slot) === next) this._write_chains.delete(slot);
    }).catch(() => false);
    return next;
  }

  protected async write_now(slot: number, data: IStorySaveData): Promise<boolean> {
    const record: IStorySaveData = {
      version: STORY_SAVE_VERSION,
      slot,
      stage_id: data.stage_id,
      phase_idx: Math.max(0, Math.floor(data.phase_idx)),
      fighter_id: data.fighter_id,
      progress: normalize_progress(data.progress),
      updated_at: Date.now(),
    };
    for (const key of NUMERIC_KEYS) {
      const value = finite_number(data[key]);
      if (value !== undefined) record[key] = value;
    }
    try {
      await this.lfw.save_string(StorySaveManager.slot_key(slot), JSON.stringify(record));
      return true;
    } catch (e) {
      Ditto.warn(`[${StorySaveManager.name}] failed to write save slot ${slot}`, e);
      return false;
    }
  }

  async resume(slot: number): Promise<boolean> {
    const data = await this.load(slot);
    if (!data) return false;
    const prev_active = this._active_slot;
    this._active_slot = slot;
    this._pending_new_slot = undefined;
    if (!this.start(data)) {
      this._active_slot = prev_active;
      return false;
    }
    return true;
  }

  protected start(data: IStorySaveData): boolean {
    const lfw = this.lfw;
    const stage = lfw.datas.stages?.find((v) => v.id === data.stage_id);
    if (!stage) {
      Ditto.warn(`[${StorySaveManager.name}] story save points to a missing stage: ${data.stage_id}`);
      return false;
    }
    const fighter_data = story_hero(lfw, data.stage_id) ?? lfw.datas.find_fighter(data.fighter_id);
    if (!fighter_data) {
      Ditto.warn(`[${StorySaveManager.name}] story save points to a missing fighter: ${data.fighter_id}`);
      return false;
    }
    const world = lfw.world;
    lfw.game_mode = GameMode.Story;
    lfw.story_progress.deserialize(data.progress);
    lfw.story_progress.set_phase(data.stage_id, data.phase_idx);
    const difficulty = finite_number(data.difficulty);
    if (difficulty !== undefined) world.dataset.difficulty = difficulty as Difficulty;

    const player = lfw.player("1");
    const fighter = lfw.factory.create_entity_with_player(player.id, world, fighter_data);
    if (!fighter) return false;
    set_team(fighter, TeamEnum.Team_1);
    fighter.stat_bar = 0;
    as_key_role(fighter, true);
    const saved_hp_max = finite_number(data.hp_max);
    const saved_hp = finite_number(data.hp);
    const saved_hp_r = finite_number(data.hp_r);
    const hp_max = Math.max(1, saved_hp_max ?? world.dataset.hp_max);
    const hp = clamp_number(saved_hp ?? hp_max, 1, hp_max);
    const hp_r = clamp_number(saved_hp_r ?? hp, 0, hp_max);
    fighter.reset_hp(hp_max, hp_r, hp);
    const saved_mp_max = finite_number(data.mp_max);
    const saved_mp = finite_number(data.mp);
    const mp_max = Math.max(0, saved_mp_max ?? world.dataset.mp_max);
    const mp = clamp_number(saved_mp ?? mp_max, 0, mp_max);
    fighter.reset_mp(mp_max, mp);
    const facing = data.facing === -1 ? -1 : 1;
    fighter.facing = facing;
    const x = finite_number(data.x);
    const z = finite_number(data.z);
    fighter.set_position(x ?? 0, null, z ?? 0);
    fighter.blinking = world.dataset.begin_blink_time;
    fighter.invulnerable = world.dataset.begin_blink_time;
    fighter.attach();

    const exit: IStageExitInfo = {
      to: data.stage_id,
      x,
      z,
      facing,
    };
    lfw.goto_stage(data.stage_id, undefined, exit, data.phase_idx);
    lfw.layers.push_page({ id: "story_mode_page" }, 0);
    return true;
  }
}
