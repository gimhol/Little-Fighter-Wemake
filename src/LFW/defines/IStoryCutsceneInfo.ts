import type { IDialogInfo } from "./IDialogInfo";

export type TStoryCutsceneActorType = "object" | "objects" | "player" | "players";

export interface IStoryCutsceneActor {
  type: TStoryCutsceneActorType;
  id?: string;
  index?: number;
}

export interface IStoryCutsceneWait {
  type: "wait";
  duration: number;
  until_grounded?: string;
  timeout?: number;
}

export interface IStoryCutsceneHide {
  type: "hide";
  actor: string;
}

export interface IStoryCutscenePlace {
  type: "place";
  actor: string;
  x?: number;
  y?: number;
  z?: number;
  height?: number;
  facing?: number;
  frame?: string;
  visible?: boolean;
  motionless?: number;
  invulnerable?: number;
  name_visible?: number;
  velocity_x?: number;
  velocity_y?: number;
  velocity_z?: number;
}

export interface IStoryCutsceneMove {
  type: "move";
  actor: string;
  x?: number;
  y?: number;
  z?: number;
  speed?: number;
  duration?: number;
  frame?: string;
  stop_frame?: string;
}

export interface IStoryCutsceneCamera {
  type: "camera";
  center_x?: number;
  center_actor?: string;
  unlock?: boolean;
}

export interface IStoryCutsceneFrame {
  type: "frame";
  actor: string;
  frame: string;
}

export interface IStoryCutsceneDialog {
  type: "dialog";
  dialogs: IDialogInfo[];
}

export interface IStoryCutsceneBg {
  type: "bg";
  bg: string;
}

export type IStoryCutsceneStep =
  | IStoryCutsceneWait
  | IStoryCutsceneHide
  | IStoryCutscenePlace
  | IStoryCutsceneMove
  | IStoryCutsceneCamera
  | IStoryCutsceneFrame
  | IStoryCutsceneDialog
  | IStoryCutsceneBg;

export interface IStoryCutsceneInfo {
  next_phase?: number;
  cinematic?: boolean;
  actors?: Record<string, IStoryCutsceneActor>;
  steps?: IStoryCutsceneStep[];
}
