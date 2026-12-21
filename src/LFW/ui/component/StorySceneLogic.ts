import {
  FacingFlag,
  GameMode,
  type IStagePhaseInfo,
  type IStoryCutsceneActor,
  type IStoryCutsceneInfo,
  type IStoryCutscenePlace,
  type IStoryCutsceneStep,
} from "../../defines";
import type { Entity } from "../../entity/Entity";
import { clamp } from "../../utils";
import { UIComponent } from "./UIComponent";

const DEFAULT_SPEED = 200;
const DEFAULT_GROUND_WAIT_TIMEOUT = 800;
const HOLD_FOREVER = 1e9;
const CINEMATIC_HUD_IDS = [
  "__center",
  "story_team_text_l",
  "story_team_text_r",
  "story_prefix_text",
  "story_scene_title_text",
];
const CINEMATIC_BAR_IDS = ["cinematic_bar_top", "cinematic_bar_bottom"];

interface IMoveState {
  entity: Entity;
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
}

export class StorySceneLogic extends UIComponent {
  static override readonly TAGS: string[] = ["StorySceneLogic"];

  protected _running = false;
  protected _steps: IStoryCutsceneStep[] = [];
  protected _stepIndex = 0;
  protected _step_time = 0;
  protected _step_started = false;
  protected _moveActors: IMoveState[] = [];
  protected _moveDuration = 0;
  protected _waitGrounded: Entity[] = [];
  protected _key = "";
  protected _stageId = "";
  protected _phaseIdx = -1;
  protected _nextPhase?: number;
  protected _actors = new Map<string, Entity[]>();
  protected _actorNames = new Map<Entity, number>();
  protected _players = new Set<Entity>();
  protected _camera_locked = false;
  protected _cinematic_ui = false;
  protected _cinematic = false;

  override on_start(): void {
    super.on_start?.();
    this._reset();
  }

  override on_stop(): void {
    super.on_stop?.();
    this._restoreActors();
    this._reset();
  }

  protected _reset(): void {
    this._running = false;
    this._steps = [];
    this._stepIndex = 0;
    this._step_time = 0;
    this._step_started = false;
    this._moveActors = [];
    this._moveDuration = 0;
    this._waitGrounded = [];
    this._key = "";
    this._stageId = "";
    this._phaseIdx = -1;
    this._nextPhase = undefined;
    this._actors = new Map();
    this._actorNames = new Map();
    this._players = new Set();
    this._camera_locked = false;
    this._cinematic_ui = false;
    this._cinematic = false;
  }

  protected _unlock_camera(): void {
    if (!this._camera_locked) return;
    this._camera_locked = false;
    this.world.camera.unlock();
  }

  protected _set_cinematic_ui(active: boolean): void {
    if (this._cinematic_ui === active) return;
    this._cinematic_ui = active;
    const root = this.node.root;
    if (!root) return;
    for (const id of CINEMATIC_HUD_IDS) {
      root.search_node(id)?.set_visible(!active);
    }
    for (const id of CINEMATIC_BAR_IDS) {
      root.search_node(id)?.set_visible(active);
    }
  }

  protected _ground_y(x: number, z: number): number {
    const terrain = this.world.terrain;
    return terrain.y(terrain.segment(x, z), x, z);
  }

  protected _find_actor(def: IStoryCutsceneActor): Entity[] {
    if (def.type === "player") {
      const entity = Array.from(this.world.puppets.values())[def.index ?? 0];
      return entity ? [entity] : [];
    }
    if (def.type === "players") return Array.from(this.world.puppets.values());
    const entities = this.world.entities.filter((entity) => entity.data.id === def.id);
    if (def.type === "objects") return entities;
    const entity = entities[def.index ?? 0];
    return entity ? [entity] : [];
  }

  protected _resolve_actors(info: IStoryCutsceneInfo): void {
    this._actors.clear();
    this._actorNames.clear();
    this._players.clear();
    for (const [alias, def] of Object.entries(info.actors ?? {})) {
      const entities = this._find_actor(def);
      if (!entities.length) continue;
      this._actors.set(alias, entities);
      for (const entity of entities) {
        if (def.type === "player" || def.type === "players") this._players.add(entity);
        if (!this._actorNames.has(entity)) this._actorNames.set(entity, entity.name_visible);
      }
    }
  }

  protected _restoreActors(): void {
    for (const [entity, nameVisible] of this._actorNames) {
      entity.name_visible = nameVisible;
    }
    for (const entity of this._players) {
      entity.invisible = 0;
      entity.motionless = 0;
      entity.invulnerable = 60;
    }
    this._set_cinematic_ui(false);
    this._unlock_camera();
  }

  protected _apply_frame(entity: Entity, frame: string): void {
    let id: string | undefined = frame;
    if (frame === "air") id = entity.data.indexes?.in_the_skys?.[0] ?? entity.data.indexes?.default;
    else if (frame === "default") id = entity.data.indexes?.default;
    if (id) entity.enter_frame_by_id(id);
  }

  protected _place_actor(entity: Entity, step: IStoryCutscenePlace): void {
    const x = step.x ?? entity.x;
    const z = step.z ?? entity.z;
    const groundY = this._ground_y(x, z);
    const y = step.y ?? (step.height !== undefined ? groundY - step.height : groundY);
    if (step.visible === true) {
      entity.invisible = 0;
      entity.motionless = step.motionless ?? 0;
      entity.invulnerable = step.invulnerable ?? HOLD_FOREVER;
      if (step.name_visible !== undefined) entity.name_visible = step.name_visible;
      else if (!this._cinematic) entity.name_visible = 1;
    } else if (step.visible === false) {
      entity.invisible = HOLD_FOREVER;
      entity.motionless = step.motionless ?? HOLD_FOREVER;
      entity.invulnerable = step.invulnerable ?? HOLD_FOREVER;
      entity.name_visible = step.name_visible ?? 0;
    } else {
      if (step.motionless !== undefined) entity.motionless = step.motionless;
      if (step.invulnerable !== undefined) entity.invulnerable = step.invulnerable;
      if (step.name_visible !== undefined) entity.name_visible = step.name_visible;
    }
    if (step.facing === 1 || step.facing === -1) entity.facing = step.facing;
    entity.set_position(x, y, z);
    entity.set_velocity(step.velocity_x ?? 0, step.velocity_y ?? 0, step.velocity_z ?? 0);
    if (step.frame) this._apply_frame(entity, step.frame);
  }

  protected _execute_step(step: IStoryCutsceneStep): void {
    if (step.type === "hide") {
      for (const entity of this._actors.get(step.actor) ?? []) {
        entity.invisible = HOLD_FOREVER;
        entity.motionless = HOLD_FOREVER;
        entity.invulnerable = HOLD_FOREVER;
        entity.name_visible = 0;
      }
    } else if (step.type === "place") {
      for (const entity of this._actors.get(step.actor) ?? []) this._place_actor(entity, step);
    } else if (step.type === "frame") {
      for (const entity of this._actors.get(step.actor) ?? []) this._apply_frame(entity, step.frame);
    } else if (step.type === "camera") {
      const camera = this.world.camera;
      if (step.unlock) {
        camera.unlock();
        this._camera_locked = false;
        return;
      }
      let centerX = step.center_x;
      if (centerX === undefined && step.center_actor) {
        centerX = (this._actors.get(step.center_actor) ?? [])[0]?.x;
      }
      if (centerX === undefined) return;
      camera.lock(centerX - camera.world_w / 2, camera.y);
      this._camera_locked = true;
    } else if (step.type === "bg") {
      const stage = this.world.stage;
      if (stage.switch_bg(step.bg)) stage.refresh_phase_bounds();
    }
  }

  protected _is_timed(step: IStoryCutsceneStep): boolean {
    return step.type === "wait" || step.type === "move" || step.type === "dialog";
  }

  protected _start_timed(step: IStoryCutsceneStep): void {
    this._step_started = true;
    this._step_time = 0;
    this._moveActors = [];
    this._moveDuration = 0;
    this._waitGrounded = [];
    if (step.type === "wait") {
      this._waitGrounded = step.until_grounded
        ? [...(this._actors.get(step.until_grounded) ?? [])]
        : [];
      return;
    }
    if (step.type === "dialog") {
      const lines = (step.dialogs ?? []).map((line) => {
        if (!line.actor) return line;
        const entity = (this._actors.get(line.actor) ?? [])[0];
        return entity ? { ...line, fighter: entity.data.id } : line;
      });
      if (lines.length) this.world.stage.push_dialogs(lines);
      return;
    }
    if (step.type !== "move") return;
    const entities = this._actors.get(step.actor) ?? [];
    let distance = 0;
    for (const entity of entities) {
      const x0 = entity.x, y0 = entity.y, z0 = entity.z;
      const x1 = step.x ?? x0, y1 = step.y ?? y0, z1 = step.z ?? z0;
      this._moveActors.push({ entity, x0, y0, z0, x1, y1, z1 });
      distance = Math.max(distance, Math.hypot(x1 - x0, y1 - y0, z1 - z0));
    }
    if (step.frame) {
      for (const entity of entities) this._apply_frame(entity, step.frame);
    }
    const duration = step.duration ?? distance / Math.max(1, step.speed ?? DEFAULT_SPEED) * 1000;
    this._moveDuration = Math.max(0, duration);
  }

  protected _update_timed(step: IStoryCutsceneStep): boolean {
    if (step.type === "wait") {
      if (this._step_time < step.duration) return false;
      if (!this._waitGrounded.length) return true;
      return this._waitGrounded.every((entity) => entity.is_on_ground)
        || this._step_time >= step.duration + (step.timeout ?? DEFAULT_GROUND_WAIT_TIMEOUT);
    }
    if (step.type === "dialog") {
      return this.world.stage.dialog_cleared();
    }
    if (step.type === "move") {
      const ratio = this._moveDuration > 0
        ? clamp(this._step_time / this._moveDuration, 0, 1)
        : 1;
      for (const move of this._moveActors) {
        move.entity.set_position(
          move.x0 + (move.x1 - move.x0) * ratio,
          move.y0 + (move.y1 - move.y0) * ratio,
          move.z0 + (move.z1 - move.z0) * ratio,
        );
      }
      return ratio >= 1;
    }
    return true;
  }

  protected _complete_timed(step: IStoryCutsceneStep): void {
    if (step.type === "dialog") {
      this.world.stage.clear_dialogs();
      return;
    }
    if (step.type !== "move") return;
    for (const move of this._moveActors) {
      move.entity.set_position(move.x1, move.y1, move.z1);
      if (step.stop_frame) this._apply_frame(move.entity, step.stop_frame);
    }
  }

  protected _pump_steps(): void {
    while (this._running) {
      if (this._stepIndex >= this._steps.length) {
        this._finish();
        return;
      }
      const step = this._steps[this._stepIndex];
      if (this._is_timed(step)) {
        if (!this._step_started) this._start_timed(step);
        return;
      }
      this._execute_step(step);
      this._stepIndex++;
      this._step_started = false;
      this._step_time = 0;
    }
  }

  protected _begin(phase: IStagePhaseInfo): void {
    const cutscene = phase.cutscene!;
    const stage = this.world.stage;
    this._steps = cutscene.steps ?? [];
    this._stageId = stage.id;
    this._phaseIdx = stage.phase_idx;
    this._nextPhase = cutscene.next_phase ?? stage.phase_idx + 1;
    this._cinematic = cutscene.cinematic !== false;
    this._resolve_actors(cutscene);
    if (this._cinematic) {
      for (const entity of this._actorNames.keys()) entity.name_visible = 0;
      this._set_cinematic_ui(true);
    }
    this._running = true;
    this._pump_steps();
  }

  protected _finish(): void {
    const stage = this.world.stage;
    const next = this._nextPhase;
    const stageId = this._stageId;
    const phaseIdx = this._phaseIdx;
    const key = this._key;
    if (stage.id === stageId && stage.phase_idx === phaseIdx) {
      this.lfw.story_progress.mark_cutscene_seen(this._stageId, this._phaseIdx);
    }
    this._restoreActors();
    this._reset();
    this._key = key;
    if (stage.id !== stageId || stage.phase_idx !== phaseIdx) return;
    if (typeof next === "number" && next > phaseIdx) {
      stage.enter_phase(next);
    }
  }

  protected _try_begin(): void {
    if (this._running) return;
    if (this.lfw.game_mode !== GameMode.Story) return;
    const stage = this.world.stage;
    const phase = stage.phase;
    const cutscene = phase?.cutscene;
    if (!phase || !cutscene) return;
    const key = `${stage.id}:${stage.phase_idx}`;
    if (this._key === key) return;
    this._key = key;
    if (this.lfw.story_progress.is_cutscene_seen(stage.id, stage.phase_idx)) return;
    this._begin(phase);
  }

  override update(dt: number): void {
    if (!this._running) {
      this._try_begin();
      return;
    }
    const stage = this.world.stage;
    if (stage.id !== this._stageId || stage.phase_idx !== this._phaseIdx) {
      this._restoreActors();
      this._reset();
      return;
    }
    if (this._stepIndex >= this._steps.length) {
      this._finish();
      return;
    }
    const step = this._steps[this._stepIndex];
    if (!this._is_timed(step)) {
      this._pump_steps();
      return;
    }
    if (!this._step_started) this._start_timed(step);
    this._step_time += dt;
    if (!this._update_timed(step)) return;
    this._complete_timed(step);
    this._stepIndex++;
    this._step_started = false;
    this._step_time = 0;
    this._pump_steps();
  }
}
