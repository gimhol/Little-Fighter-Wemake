import { GameMode } from "../../defines";
import { Ditto } from "../../ditto";
import { STORY_SAVE_VERSION, type IStorySaveData } from "../../StorySaveManager";
import { UIComponent } from "./UIComponent";

const SAVE_DELAY = 400;

export class StorySaveLogic extends UIComponent {
  static override readonly TAGS: string[] = ["StorySaveLogic"];
  protected _signature?: string;
  protected _wait = 0;
  protected _dirty = false;
  protected _saving = false;

  override update(dt: number): void {
    if (this.lfw.game_mode !== GameMode.Story) return;
    if (this.lfw.story_saves.active_slot === undefined) return;
    const signature = this.signature();
    if (!signature) return;
    if (signature !== this._signature) {
      this._signature = signature;
      this._wait = 0;
      this._dirty = true;
    }
    if (!this._dirty || this._saving) return;
    this._wait += dt;
    if (this._wait < SAVE_DELAY) return;
    this.save();
  }

  protected signature(): string {
    const stage = this.world.stage;
    if (!stage.id) return "";
    const progress = this.lfw.story_progress.serialize();
    return `${stage.id}:${stage.phase_idx}|${JSON.stringify(progress)}`;
  }

  protected capture(): IStorySaveData | undefined {
    const stage = this.world.stage;
    if (!stage.id) return;
    const player = this.world.puppets.values().next().value;
    if (!player || player.hp <= 0) return;
    return {
      version: STORY_SAVE_VERSION,
      slot: 0,
      stage_id: stage.id,
      phase_idx: stage.phase_idx,
      fighter_id: `${player.data.id}`,
      x: player.x,
      z: player.z,
      facing: player.facing,
      difficulty: this.world.dataset.difficulty,
      hp: player.hp,
      hp_max: player.hp_max,
      hp_r: player.hp_r,
      mp: player.mp,
      mp_max: player.mp_max,
      progress: this.lfw.story_progress.serialize(),
      updated_at: Date.now(),
    };
  }

  protected save(): void {
    const slot = this.lfw.story_saves.active_slot;
    if (slot === undefined) return;
    const data = this.capture();
    if (!data) {
      this._dirty = false;
      this._wait = 0;
      return;
    }
    const signature = this.signature();
    this._dirty = false;
    this._wait = 0;
    this._saving = true;
    this.lfw.story_saves.write(slot, data)
      .catch((e) => Ditto.warn(`[${StorySaveLogic.TAG}] failed to save story progress`, e))
      .finally(() => {
        this._saving = false;
        if (this.signature() !== signature || this.lfw.story_saves.active_slot !== slot) {
          this._dirty = true;
          this._wait = 0;
        }
      });
  }

  async save_now(): Promise<boolean> {
    const slot = this.lfw.story_saves.active_slot;
    if (slot === undefined) return false;
    const data = this.capture();
    if (!data) return false;
    const signature = this.signature();
    const saved = await this.lfw.story_saves.write(slot, data);
    if (!saved) return false;
    this._signature = signature;
    this._dirty = false;
    this._wait = 0;
    return true;
  }
}
