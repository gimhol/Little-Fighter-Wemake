import { GK, type IStageEntryInfo, type IStageExitInfo, type TStageExitSide } from "../../defines";
import { StageHudLogic } from "./StageHudLogic";

export class StoryMapLogic extends StageHudLogic {
  static override readonly TAGS: string[] = ["StoryMapLogic"];

  protected override on_update(_dt: number): void {
    this.check_map_exit();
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
    this.lfw.goto_stage(target.id || exit.to, side, exit, phase);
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
    this.lfw.goto_stage(target.id || entry.to, undefined, spawn, phase);
  }
}
