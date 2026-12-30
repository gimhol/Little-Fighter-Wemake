import type { IAction_None as IAction_None } from "./IAction_None";
import type { IAction_Buff } from "./IAction_Buff";
import type { IAction_Broadcast } from "./IAction_Broadcast";
import type { IAction_BrokenDefend } from "./IAction_BrokenDefend";
import type { IAction_Defend } from "./IAction_Defend";
import type { IAction_Fusion } from "./IAction_Fusion";
import type { IAction_NextFrame } from "./IAction_NextFrame";
import type { IAction_ReboundVX } from "./IAction_ReboundVX";
import type { IAction_SetProp } from "./IAction_SetProp";
import type { IAction_SetVelocity } from "./IAction_SetVelocity";
import type { IAction_SetFacing } from "./IAction_SetFacing";
import type { IAction_Parallel } from "./IAction_Parallel";
import type { IAction_Sound } from "./IAction_Sound";
import type { IAction_StealValue } from "./IAction_StealValue";
import type { IAction_TurnFace } from "./IAction_TurnFace";
import type { IAction_TurnTeam } from "./IAction_TurnTeam";
import type { IAction_Transform } from "./IAction_Transform";
import type { IAction_Error } from "./IAction_Error";
import type { IAction_Spawn } from "./IAction_Spawn";
import type { IAction_Drop } from "./IAction_Drop";

export type TAction =
  IAction_Sound |
  IAction_NextFrame |
  IAction_SetProp |
  IAction_SetVelocity |
  IAction_SetFacing |
  IAction_Parallel |
  IAction_Defend |
  IAction_BrokenDefend |
  IAction_ReboundVX |
  IAction_TurnFace |
  IAction_TurnTeam |
  IAction_Transform |
  IAction_Fusion |
  IAction_Broadcast |
  IAction_StealValue |
  IAction_Buff |
  IAction_Error |
  IAction_Spawn |
  IAction_Drop |
  IAction_None;
