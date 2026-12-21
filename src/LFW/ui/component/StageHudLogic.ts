import { StageActions, type IStagePhaseInfo } from "../../defines";
import type { IWorldCallbacks } from "../../IWorldCallbacks";
import type { Stage } from "../../stage/Stage";
import type { IStageCallbacks } from "../../stage/IStageCallbacks";
import { ComponentsPlayer } from "./ComponentsPlayer";
import { FighterStatBar } from "./FighterStatBar";
import { Jalousie } from "./Jalousie";
import { UIComponent } from "./UIComponent";

export abstract class StageHudLogic extends UIComponent {
  jalousie?: Jalousie;
  gogogo?: ComponentsPlayer;
  gogogo_loop?: ComponentsPlayer;
  protected pending_transition?: () => void;
  protected world_callbacks: IWorldCallbacks = {
    on_stage_change: (stage, prev) => {
      prev.callbacks.del(this.stage_callbacks);
      stage.callbacks.add(this.stage_callbacks);
      this.pending_transition = undefined;
      this.stop_gogogo();
      if (this.jalousie) this.jalousie.open = true;
      this.on_stage_changed(stage, prev);
    }
  };
  protected stage_callbacks: IStageCallbacks = {
    on_phase_changed: (stage, curr, prev) => this.on_phase_changed(stage, curr, prev),
    on_requrie_goto_next_stage: (stage) => this.on_request_next_stage(stage)
  };

  protected on_stage_changed(_stage: Stage, _prev: Stage): void { }

  protected on_phase_changed(stage: Stage, curr: IStagePhaseInfo | undefined, prev: IStagePhaseInfo | undefined): void {
    this.debug('on_phase_changed', stage, curr, prev);
    if (stage.is_chapter_finish) return;
    if (!prev) this.stop_gogogo();
    const { on_end } = prev || {};
    const { on_start } = curr || {};
    if (on_end?.length) this.handle_stage_actions(on_end);
    if (on_start?.length) this.handle_stage_actions(on_start);
  }

  protected on_request_next_stage(_stage: Stage): void { }

  protected on_component_start(): void { }

  protected on_update(_dt: number): void { }

  protected stop_gogogo(): void {
    this.gogogo?.stop();
    this.gogogo?.node.set_visible(false);
    this.gogogo?.node.set_opacity(0);
    this.gogogo_loop?.stop();
    this.gogogo_loop?.node.set_visible(false);
    this.gogogo_loop?.node.set_opacity(0);
  }

  handle_stage_actions(actions: (string | StageActions)[]): void {
    for (const action of actions) {
      switch (action) {
        case StageActions.GoGoGoRight:
          this.gogogo?.start();
          this.gogogo?.node.set_visible(true);
          break;
        case StageActions.LoopGoGoGoRight:
          this.gogogo_loop?.start();
          this.gogogo_loop?.node.set_visible(true);
          break;
      }
    }
  }

  protected bind_stat_bars(): void {
    const stat_bars = this.node.search_components(FighterStatBar);
    let player_count = 0;
    for (const [, fighter] of this.world.puppets) {
      if (fighter) ++player_count;
    }
    for (let i = 0; i < stat_bars.length; i++) {
      const stat_bar = stat_bars[i];
      const enabled = player_count >= Number(stat_bar.node.id?.match(/p(\d)_stat/)?.[1]);
      stat_bar.node.visible = enabled;
      stat_bar.node.disabled = !enabled;
      if (enabled) continue;
      stat_bars.splice(i, 1);
      --i;
    }
    for (const [, fighter] of this.world.puppets) {
      if (!fighter) continue;
      const stat_bar = stat_bars.shift();
      if (!stat_bar) break;
      stat_bar.set_entity(fighter);
    }
  }

  protected start_transition(action: () => void): void {
    if (this.pending_transition) return;
    this.pending_transition = action;
    if (!this.jalousie) this.commit_transition();
    else this.jalousie.open = false;
  }

  protected commit_transition(): void {
    const action = this.pending_transition;
    if (!action) return;
    this.pending_transition = undefined;
    action();
    if (this.jalousie) this.jalousie.open = true;
  }

  protected update_pending_transition(): void {
    if (!this.pending_transition) return;
    if (!this.jalousie) {
      this.commit_transition();
      return;
    }
    if (this.jalousie.open || !this.jalousie.anim.done) return;
    this.commit_transition();
  }

  override on_start(): void {
    super.on_start?.();
    if (this.world.paused) this.world.paused = false;
    this.jalousie = this.node.search_component(Jalousie);
    this.gogogo = this.node.search_component(ComponentsPlayer, "play_gogogo");
    this.gogogo_loop = this.node.search_component(ComponentsPlayer, "play_gogogo_loop");
    this.bind_stat_bars();
    this.world.paused = false;
    this.world.dataset.playrate = 1;
    this.world.dataset.infinity_mp = 0;
    this.lfw.world.stage.callbacks.add(this.stage_callbacks);
    this.lfw.world.callbacks.add(this.world_callbacks);
    this.on_component_start();
  }

  override on_stop(): void {
    this.pending_transition = undefined;
    this.lfw.world.stage.callbacks.del(this.stage_callbacks);
    this.lfw.world.callbacks.del(this.world_callbacks);
    this.lfw.game_mode = undefined;
    this.world.clear();
    super.on_stop?.();
  }

  override update(dt: number): void {
    this.update_pending_transition();
    this.on_update(dt);
  }
}
