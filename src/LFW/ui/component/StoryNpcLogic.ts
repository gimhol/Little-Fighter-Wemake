import { GK, StateEnum, TeamEnum, type IDialogInfo, type IStageNpcInfo, type IStagePhaseInfo } from "../../defines";
import type { BaseController } from "../../controller/BaseController";
import { Ditto } from "../../ditto/Instance";
import type { Entity } from "../../entity/Entity";
import { set_team } from "../../entity/entity_helper";
import type { Stage } from "../../stage/Stage";
import type { UINode } from "../UINode";
import { UIComponent } from "./UIComponent";

interface INpcRuntime {
  info: IStageNpcInfo;
  entity: Entity;
  name: string;
}

interface ITalkState {
  stage: Stage;
  phase: IStagePhaseInfo;
  phase_world_pause: number | undefined;
  npc: INpcRuntime;
  controllers: { ctrl: BaseController; disabled: boolean }[];
  last_attack_time: number;
}

export class StoryNpcLogic extends UIComponent {
  static override readonly TAGS: string[] = ["StoryNpcLogic"];
  private _stage?: Stage;
  private _npcs: INpcRuntime[] = [];
  private _talk?: ITalkState;
  private _prompt?: UINode | null;
  private _prompt_target?: INpcRuntime;

  override on_start(): void {
    super.on_start?.();
    this._prompt = this.node.search_node("npc_talk_prompt");
  }

  override update(_dt: number): void {
    const stage = this.world.stage;
    if (stage !== this._stage) {
      this.finish_talk();
      this._stage = stage;
      this._npcs = [];
      if (stage.id) this.spawn_npcs(stage);
    }
    this.update_prompt();
    if (this._talk) {
      this.update_talk();
      return;
    }
    if (!stage.id || this.world.paused || this.world.replaying) return;
    if (stage.world_pause || stage.dialog || stage.control_disabled) return;
    this.try_talk();
  }

  override on_stop(): void {
    this.finish_talk();
    this._prompt = null;
    super.on_stop?.();
  }

  protected spawn_npcs(stage: Stage): void {
    for (const info of stage.data.npcs ?? []) {
      const data = this.lfw.datas.find_fighter(info.id);
      if (!data) {
        Ditto.warn(`[${StoryNpcLogic.TAG}] NPC fighter data not found: ${info.id}`);
        continue;
      }
      const entity = this.lfw.factory.create_entity(this.world, data);
      if (!entity) continue;
      const z = info.z ?? stage.near;
      const x = this.world.terrain.standable_x(info.x, z, stage.left, stage.right);
      const y = this.world.terrain.y(this.world.terrain.segment(x, z), x, z);
      set_team(entity, TeamEnum.Independent);
      entity.invulnerable = 1e9;
      entity.set_position(x, y, z);
      entity.attach();
      if (info.facing === 1 || info.facing === -1) entity.facing = info.facing;
      entity.enter_frame_by_id("0");
      const name = this.lfw.t(info.name ?? data.base.name ?? "");
      entity.name = name;
      entity.name_visible = 0;
      this._npcs.push({ info, entity, name });
    }
  }

  protected player_can_talk(entity: Entity): boolean {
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

  protected in_range(npc: INpcRuntime, entity: Entity): boolean {
    const range_x = npc.info.range_x ?? 80;
    const range_z = npc.info.range_z ?? 60;
    return Math.abs(entity.x - npc.entity.x) <= range_x
      && Math.abs(entity.z - npc.entity.z) <= range_z;
  }

  protected find_nearest_npc(entity: Entity): INpcRuntime | undefined {
    let found: INpcRuntime | undefined;
    let best = Infinity;
    for (const npc of this._npcs) {
      if (!this.in_range(npc, entity)) continue;
      const distance = Math.abs(entity.x - npc.entity.x) + Math.abs(entity.z - npc.entity.z);
      if (distance >= best) continue;
      best = distance;
      found = npc;
    }
    return found;
  }

  protected update_prompt(): void {
    const stage = this.world.stage;
    let target: INpcRuntime | undefined;
    if (
      !this._talk
      && !this.world.paused
      && !this.world.replaying
      && !stage.world_pause
      && !stage.dialog
      && !stage.control_disabled
    ) {
      const entity = this.world.puppets.values().next().value;
      if (entity && this.player_can_talk(entity)) {
        const npc = this.find_nearest_npc(entity);
        if (npc?.info.dialogs?.length) target = npc;
      }
    }
    if (target === this._prompt_target) return;
    this._prompt_target = target;
    if (!this._prompt) return;
    if (!target) {
      this._prompt.set_visible(false);
      return;
    }
    this._prompt.set_text(this.lfw.t("npc.talk_hint", target.name));
    this._prompt.set_visible(true);
  }

  protected try_talk(): void {
    for (const entity of this.world.puppets.values()) {
      if (!this.player_can_talk(entity)) continue;
      const npc = this.find_nearest_npc(entity);
      if (!npc) continue;
      const lines = this.build_lines(npc);
      if (!lines.length) continue;
      const key = npc.info.key ?? GK.a;
      if (!entity.ctrl.is_start(key)) continue;
      this.start_talk(npc, lines, entity);
      return;
    }
  }

  protected build_lines(npc: INpcRuntime): IDialogInfo[] {
    return (npc.info.dialogs ?? [])
      .filter((v) => !!v.i18n)
      .map((v) => ({
        ...v,
        fighter: v.fighter ?? npc.info.id,
        speaker: v.speaker ?? npc.info.name,
      }));
  }

  protected start_talk(npc: INpcRuntime, lines: IDialogInfo[], entity: Entity): void {
    const stage = this.world.stage;
    const phase = stage.phase;
    if (!phase) return;
    const controllers: ITalkState["controllers"] = [];
    for (const puppet of this.world.puppets.values()) {
      const ctrl = puppet.ctrl;
      controllers.push({ ctrl, disabled: ctrl.disabled });
      ctrl.disabled = true;
      ctrl.queue.length = 0;
      ctrl.keys.reset();
    }
    this._prompt?.set_visible(false);
    this._prompt_target = undefined;
    const dx = npc.entity.x - entity.x;
    if (dx) entity.facing = dx > 0 ? 1 : -1;
    entity.vx = 0;
    entity.vy = 0;
    entity.vz = 0;
    entity.enter_frame_by_id("0");
    const ndx = entity.x - npc.entity.x;
    if (ndx) npc.entity.facing = ndx > 0 ? 1 : -1;
    this._talk = {
      stage,
      phase,
      phase_world_pause: phase.world_pause,
      npc,
      controllers,
      last_attack_time: this.lfw.keys[GK.a].time,
    };
    phase.world_pause = 1;
    stage.push_dialogs(lines);
  }

  protected update_talk(): void {
    const talk = this._talk;
    if (!talk) return;
    const stage = this.world.stage;
    if (stage !== talk.stage) {
      this.finish_talk();
      return;
    }
    if (this.world.paused) {
      talk.last_attack_time = this.lfw.keys[GK.a].time;
      return;
    }
    const time = this.lfw.keys[GK.a].time;
    if (time === talk.last_attack_time) return;
    talk.last_attack_time = time;
    if (!stage.dialog) {
      this.finish_talk();
      return;
    }
    stage.next_dialog();
    if (!stage.dialog) this.finish_talk();
  }

  protected finish_talk(): void {
    const talk = this._talk;
    if (!talk) return;
    this._talk = undefined;
    if (this.world.stage === talk.stage) talk.stage.clear_dialogs();
    talk.phase.world_pause = talk.phase_world_pause;
    for (const item of talk.controllers) {
      item.ctrl.queue.length = 0;
      item.ctrl.keys.reset();
      item.ctrl.disabled = item.disabled;
    }
    this.update_prompt();
  }
}
