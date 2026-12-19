import type { IAction_NextFrame, IAction_SetProp, IAction_Sound } from "../defines";
import type { ActionType } from "../defines/actions/ActionType";
import type { IAction_Broadcast } from "../defines/actions/IAction_Broadcast";
import type { IAction_BrokenDefend } from "../defines/actions/IAction_BrokenDefend";
import type { IAction_Buff } from "../defines/actions/IAction_Buff";
import type { IAction_Defend } from "../defines/actions/IAction_Defend";
import type { IAction_Error } from "../defines/actions/IAction_Error";
import type { IAction_Fusion } from "../defines/actions/IAction_Fusion";
import type { IAction_Parallel } from "../defines/actions/IAction_Parallel";
import type { IAction_ReboundVX } from "../defines/actions/IAction_ReboundVX";
import type { IAction_SetFacing } from "../defines/actions/IAction_SetFacing";
import type { IAction_SetVelocity } from "../defines/actions/IAction_SetVelocity";
import type { IAction_StealValue } from "../defines/actions/IAction_StealValue";
import type { IAction_TurnFace } from "../defines/actions/IAction_TurnFace";
import type { IAction_TurnTeam } from "../defines/actions/IAction_TurnTeam";
import type { IAction_TransformToCatching } from "../defines/actions/IAction_TransformToCatching";


type IActionPayloadBase = {
  [K in ActionType]: unknown;
};

interface IActionPayload extends IActionPayloadBase {
  [ActionType.SOUND]: IAction_Sound;
  [ActionType.NEXT_FRAME]: IAction_Defend | IAction_BrokenDefend | IAction_NextFrame;
  [ActionType.SET_PROP]: IAction_SetProp;
  [ActionType.DEFEND]: IAction_Defend;
  [ActionType.BROKEN_DEFEND]: IAction_BrokenDefend;
  [ActionType.SET_VELOCITY]: IAction_SetVelocity;
  [ActionType.SET_FACING]: IAction_SetFacing;
  [ActionType.PARALLEL]: IAction_Parallel;
  [ActionType.REBOUND_VX]: IAction_ReboundVX;
  [ActionType.TURN_FACE]: IAction_TurnFace;
  [ActionType.TURN_TEAM]: IAction_TurnTeam;
  [ActionType.TRANSFORM_TO_CATCHING]: IAction_TransformToCatching;
  [ActionType.FUSION]: IAction_Fusion;
  [ActionType.BROADCAST]: IAction_Broadcast;
  [ActionType.VALUE_STEAL]: IAction_StealValue;
  [ActionType.BUFF]: IAction_Buff;
  [ActionType.ERROR]: IAction_Error;
}

export type IActionHandler<T> = {
  [K in ActionType]: (action: IActionPayload[K], target: T) => any;
};
