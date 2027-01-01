import { FrameId, GK, StateEnum, type IStageEntryInfo, type IStageExitInfo, type TStageExitSide } from "../../defines";
import type { Entity } from "../../entity/Entity";
import { set_team } from "../../entity/entity_helper";
import { is_weapon } from "../../entity/type_check";
import { clamp } from "../../utils";
import type { UINode } from "../UINode";
import { StageHudLogic } from "./StageHudLogic";

const EDGE_HINT_RANGE = 84;
const TRAVEL_KEY_NAMES: Record<string, string> = {
  U: "up",
  D: "down",
  L: "left",
  R: "right",
};

interface IStoryWeaponSnapshot {
  data_id: string;
  frame_id: string;
  facing: 1 | -1;
  team: number;
  hp: number;
  hp_r: number;
  hp_max: number;
  offset_x: number;
  offset_z: number;
  holder_id?: string;
}

export class StoryMapLogic extends StageHudLogic {
  static override readonly TAGS: string[] = ["StoryMapLogic"];
  protected _travel_prompt_node?: UINode | null;
  protected _travel_prompt_text_node?: UINode | null;
  protected _travel_prompt_value?: string;

  protected override on_component_start(): void {
    this._travel_prompt_node = this.node.search_node("story_travel_prompt");
    this._travel_prompt_text_node = this.node.search_node("story_travel_prompt_text");
  }

  protected override on_update(_dt: number): void {
    this.check_map_exit();
    this.update_travel_prompt();
  }

  protected can_show_travel_hint(entity: Entity): boolean {
    if (!entity || entity.hp <= 0 || entity.invisible || !entity.is_on_ground) return false;
    switch (entity.state) {
      case StateEnum.Lying:
      case StateEnum.Injured:
      case StateEnum.Falling:
      case StateEnum.Caught:
      case StateEnum.Frozen:
      case StateEnum.Burning:
        return false;
      default:
        return true;
    }
  }

  protected travel_target_name(stage_id: string): string | undefined {
    const target = this.lfw.datas.stages?.find((v) => v.id === stage_id);
    if (!target) return;
    return this.lfw.t(target.title ?? target.name ?? stage_id) || stage_id;
  }

  protected travel_hint_text(): string | undefined {
    const stage = this.world.stage;
    const exits = stage.data.exits;
    if (!stage.id || !exits) return;
    if (this.world.paused || this.world.replaying || stage.world_pause) return;
    if (stage.dialog || stage.control_disabled || this.pending_transition) return;
    if (this.jalousie && (!this.jalousie.open || !this.jalousie.anim.done)) return;
    for (const entity of this.world.puppets.values()) {
      if (!this.can_show_travel_hint(entity)) continue;
      if (exits.left && entity.x <= stage.left + EDGE_HINT_RANGE) {
        const target = this.travel_target_name(exits.left.to);
        if (target) return this.lfw.t("story.travel.left", [target]);
      }
      if (exits.right && entity.x >= stage.right - EDGE_HINT_RANGE) {
        const target = this.travel_target_name(exits.right.to);
        if (target) return this.lfw.t("story.travel.right", [target]);
      }
      for (const entry of exits.entries ?? []) {
        if (entry.z !== undefined && Math.abs(entity.z - entry.z) > (entry.range_z ?? 60)) continue;
        if (Math.abs(entity.x - entry.x) > (entry.range_x ?? 32)) continue;
        const target = this.travel_target_name(entry.to);
        if (!target) continue;
        const key = entry.key ?? GK.U;
        const direction = TRAVEL_KEY_NAMES[`${key}`.toUpperCase()];
        if (direction) return this.lfw.t(`story.travel.${direction}`, [target]);
        return this.lfw.t("story.travel.press", [`${key}`, target]);
      }
    }
  }

  protected update_travel_prompt(): void {
    const text = this.travel_hint_text();
    if (text === this._travel_prompt_value) return;
    this._travel_prompt_value = text;
    if (!this._travel_prompt_node) return;
    if (!text) {
      this._travel_prompt_node.set_visible(false);
      return;
    }
    this._travel_prompt_text_node?.set_text(text);
    this._travel_prompt_node.set_visible(true);
  }

  protected capture_story_weapons(): IStoryWeaponSnapshot[] {
    const snapshots: IStoryWeaponSnapshot[] = [];
    const anchor = this.world.puppets.values().next().value;
    const add = (weapon: Entity, holder_id?: string): void => {
      if (!is_weapon(weapon) || weapon.frame.id === FrameId.Gone || weapon.state === StateEnum.Gone) return;
      snapshots.push({
        data_id: weapon.data.id,
        frame_id: weapon.frame.id,
        facing: weapon.facing,
        team: weapon.team,
        hp: weapon.hp,
        hp_r: weapon.hp_r,
        hp_max: weapon.hp_max,
        offset_x: anchor ? weapon.x - anchor.x : weapon.x,
        offset_z: anchor ? weapon.z - anchor.z : weapon.z,
        holder_id,
      });
    };
    for (const weapon of this.world.entities) {
      if (!is_weapon(weapon) || weapon.bearer || weapon.catcher) continue;
      const on_ground = weapon.is_on_ground
        || weapon.state === StateEnum.Weapon_OnGround
        || weapon.state === StateEnum.HeavyWeapon_OnGround
        || weapon.state === StateEnum.HeavyWeapon_JustOnGround;
      if (!on_ground) continue;
      add(weapon);
    }
    for (const [holder_id, holder] of this.world.puppets) {
      if (holder.holding) add(holder.holding, holder_id);
    }
    return snapshots;
  }

  protected create_story_weapon(snapshot: IStoryWeaponSnapshot): Entity | undefined {
    const data = this.lfw.datas.find_weapon(snapshot.data_id);
    if (!data) return;
    const weapon = this.lfw.factory.create_entity(this.world, data);
    if (!weapon) return;
    set_team(weapon, snapshot.team);
    weapon.reset_hp(snapshot.hp_max, snapshot.hp_r, snapshot.hp);
    weapon.facing = snapshot.facing;
    return weapon;
  }

  protected restore_story_weapons(snapshots: IStoryWeaponSnapshot[]): void {
    if (!snapshots.length) return;
    const stage = this.world.stage;
    const anchor = this.world.puppets.values().next().value;
    let left_slot = 0;
    let right_slot = 0;
    for (const snapshot of snapshots) {
      if (snapshot.holder_id !== undefined) {
        const holder = this.world.puppets.get(snapshot.holder_id);
        if (!holder || holder.holding) continue;
        const weapon = this.create_story_weapon(snapshot);
        if (!weapon) continue;
        weapon.set_position(holder.x, holder.y, holder.z);
        weapon.attach();
        weapon.enter_frame_by_id(snapshot.frame_id);
        weapon.facing = snapshot.facing;
        holder.pick(weapon);
        weapon.follow_bearer();
        continue;
      }
      const weapon = this.create_story_weapon(snapshot);
      if (!weapon) continue;
      const raw_x = (anchor?.x ?? stage.left) + snapshot.offset_x;
      const z = clamp((anchor?.z ?? stage.near) + snapshot.offset_z, stage.far + 8, stage.near - 8);
      let x = clamp(raw_x, stage.left + 16, stage.right - 16);
      if (raw_x < stage.left + 16) x = Math.min(stage.right - 16, stage.left + 16 + left_slot++ * 26);
      else if (raw_x > stage.right - 16) x = Math.max(stage.left + 16, stage.right - 16 - right_slot++ * 26);
      const sx = this.world.terrain.standable_x(x, z, stage.left, stage.right);
      const y = this.world.terrain.y(this.world.terrain.segment(sx, z), sx, z);
      weapon.set_position(sx, y, z);
      weapon.attach();
      weapon.enter_frame_by_id(weapon.data.indexes?.on_ground ?? snapshot.frame_id);
      weapon.facing = snapshot.facing;
    }
  }

  protected find_map_exit(): { side: TStageExitSide; exit: IStageExitInfo } | undefined {
    const stage = this.world.stage;
    const exits = stage.data.exits;
    if (stage.dialog || !exits) return;
    for (const entity of this.world.puppets.values()) {
      if (!entity || entity.hp <= 0 || entity.invisible || !entity.is_on_ground) continue;
      if (exits.left && !entity.ctrl.is_end(GK.L) && entity.x <= stage.left) {
        return { side: "left", exit: exits.left };
      }
      if (exits.right && !entity.ctrl.is_end(GK.R) && entity.x >= stage.right) {
        return { side: "right", exit: exits.right };
      }
    }
  }

  protected find_map_entry(): IStageEntryInfo | undefined {
    const stage = this.world.stage;
    const entries = stage.data.exits?.entries;
    if (stage.dialog || !entries) return;
    for (const entity of this.world.puppets.values()) {
      if (!entity || entity.hp <= 0 || entity.invisible || !entity.is_on_ground) continue;
      for (const entry of entries) {
        if (entry.z !== undefined && Math.abs(entity.z - entry.z) > (entry.range_z ?? 60)) continue;
        if (Math.abs(entity.x - entry.x) > (entry.range_x ?? 32)) continue;
        if (!entity.ctrl.is_start(entry.key ?? GK.U)) continue;
        return entry;
      }
    }
  }

  protected check_map_exit(): void {
    if (this.pending_transition || this.world.replaying || this.world.paused) return;
    if (this.jalousie && (!this.jalousie.open || !this.jalousie.anim.done)) return;
    const found = this.find_map_exit();
    if (found) {
      const target = this.lfw.datas.stages.find((v) => v.id === found.exit.to);
      if (!target) return;
      this.start_transition(() => this.enter_map(found.exit, found.side));
      return;
    }
    const entry = this.find_map_entry();
    if (!entry) return;
    const target = this.lfw.datas.stages.find((v) => v.id === entry.to);
    if (!target) return;
    this.start_transition(() => this.enter_map_entry(entry));
  }

  protected enter_map(exit: IStageExitInfo, side: TStageExitSide): void {
    const current = this.world.stage;
    if (current.id) this.lfw.story_progress.set_phase(current.id, current.phase_idx);
    const target = this.lfw.datas.stages.find((v) => v.id === exit.to);
    if (!target) return;
    const phase = target.id ? this.lfw.story_progress.get_phase(target.id) : undefined;
    const previous_stage = this.world.stage;
    const previous_revision = previous_stage.revision;
    const weapons = this.capture_story_weapons();
    this.lfw.goto_stage(target.id || exit.to, side, exit, phase);
    if (this.world.stage !== previous_stage || this.world.stage.revision !== previous_revision)
      this.restore_story_weapons(weapons);
  }

  protected enter_map_entry(entry: IStageEntryInfo): void {
    const current = this.world.stage;
    if (current.id) this.lfw.story_progress.set_phase(current.id, current.phase_idx);
    const target = this.lfw.datas.stages.find((v) => v.id === entry.to);
    if (!target) return;
    const phase = target.id ? this.lfw.story_progress.get_phase(target.id) : undefined;
    const spawn: IStageExitInfo = {
      to: entry.to,
      x: entry.spawn_x ?? entry.x,
      z: entry.spawn_z,
      facing: entry.facing,
    };
    const previous_stage = this.world.stage;
    const previous_revision = previous_stage.revision;
    const weapons = this.capture_story_weapons();
    this.lfw.goto_stage(target.id || entry.to, undefined, spawn, phase);
    if (this.world.stage !== previous_stage || this.world.stage.revision !== previous_revision)
      this.restore_story_weapons(weapons);
  }
}
