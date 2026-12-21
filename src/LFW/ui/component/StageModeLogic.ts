import { FSM } from "../../base/FSM";
import { GameKey, is_survival_rank_mode, type IStagePhaseInfo } from "../../defines";
import type { Stage } from "../../stage";
import type { IUIKeyEvent } from "../IUIKeyEvent";
import type { UINode } from "../UINode";
import type { GameModeFSMState } from "./GameModeFSMState";
import { GameModeFSMState_BeforeEnd, GameModeFSMState_End, GameModeFSMState_Running } from "./GameModeFSMState";
import { ModeState } from "./ModeState";
import { StageHudLogic } from "./StageHudLogic";

export class StageModeLogic extends StageHudLogic {
  static override readonly TAGS: string[] = ["StageModeLogic"];
  readonly fsm = new FSM<ModeState, GameModeFSMState>().add(
    new GameModeFSMState_Running(this),
    new GameModeFSMState_BeforeEnd(this),
    new GameModeFSMState_End(this)
  )
  protected rank_hint_cheat?: UINode | null;
  protected rank_hint_mods?: UINode | null;

  protected override on_component_start(): void {
    this.rank_hint_cheat = this.node.search_node("survival_rank_hint_cheat");
    this.rank_hint_mods = this.node.search_node("survival_rank_hint_mods");
    this.fsm.use(ModeState.Running);
    if (
      is_survival_rank_mode(this.lfw.game_mode) &&
      !this.lfw.survival_rank_invalid &&
      this.world.stage.data.chapter === 'survival' &&
      this.lfw.on_survival_rank_phase
    ) {
      this.lfw.on_survival_rank_phase(this.world.stage.phase_idx)
    }
  }

  protected override on_phase_changed(
    stage: Stage,
    curr: IStagePhaseInfo | undefined,
    prev: IStagePhaseInfo | undefined,
  ): void {
    if (
      is_survival_rank_mode(this.lfw.game_mode) &&
      !this.lfw.survival_rank_invalid &&
      stage.data.chapter === 'survival' &&
      this.lfw.on_survival_rank_phase
    ) {
      this.lfw.on_survival_rank_phase(stage.phase_idx)
    }
    super.on_phase_changed(stage, curr, prev);
  }

  protected override on_request_next_stage(stage: Stage): void {
    this.debug('on_requrie_goto_next_stage', stage);
    this.start_transition(() => {
      this.lfw.goto_next_stage();
      this.fsm.use(ModeState.Running);
    });
  }

  override update(dt: number): void {
    if (is_survival_rank_mode(this.lfw.game_mode)) {
      this.rank_hint_cheat?.set_visible(this.lfw.survival_rank_cheated)
      this.rank_hint_mods?.set_visible(this.lfw.survival_rank_modded)
    }
    super.update(dt);
  }

  protected override on_update(dt: number): void {
    this.fsm.update(dt);
  }

  override on_key_down(e: IUIKeyEvent): void {
    switch (e.game_key) {
      case GameKey.a:
      case GameKey.j: {
        if (
          this.fsm.state?.key === ModeState.End &&
          this.fsm.state_time > 1000
        ) {
          if (this.world.stage.is_chapter_finish) {
            if (this.world.stage.data.next) {
              this.lfw.goto_next_stage();
              this.fsm.use(ModeState.Running)
            } else {
              this.node.pop_page({ min_pages: 1 })
            }
          } else {
            this.node.pop_page({ min_pages: 1 })
          }
        }
        break;
      }
    }
  }
}
