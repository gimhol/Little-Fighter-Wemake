import type { IStagePhaseInfo } from "../defines";
import type { IDialogInfo } from "../defines/IDialogInfo";
import type { Stage } from "./Stage";

export interface IDialogState {
  index: number;
  list: IDialogInfo[];
}
export interface IReadonlyDialogState {
  readonly index: number;
  readonly list: Readonly<IDialogInfo[]>
}
export interface IStageCallbacks {
  on_phase_changed?(
    stage: Stage,
    curr: IStagePhaseInfo | undefined,
    prev: IStagePhaseInfo | undefined,
  ): void;

  on_stage_finish?(stage: Stage): void;
  on_chapter_finish?(stage: Stage): void;
  /** 即将开始切关等待，delay 为距离调用 goto_next_stage 的剩余帧数。 */
  on_before_goto_next_stage?(stage: Stage, delay: number): void;
  on_dialogs_changed?(
    curr: IReadonlyDialogState,
    prev: IReadonlyDialogState,
    stage: Stage
  ): void;
}
