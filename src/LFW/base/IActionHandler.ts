import type { IAction_NextFrame, IAction_SetProp, IAction_Sound } from "../defines";
import type { ActionType as AT } from "../defines/actions/ActionType";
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
import type { IAction_Transform } from "../defines/actions/IAction_Transform";
import type { IAction_Spawn } from "../defines/actions/IAction_Spawn";
import type { IAction_Drop } from "../defines/actions/IAction_Drop";


type IActionPayloadBase = {
  [K in AT]: unknown;
};

interface IActionPayload extends IActionPayloadBase {
  [AT.SOUND]: IAction_Sound;
  [AT.NEXT_FRAME]: IAction_Defend | IAction_BrokenDefend | IAction_NextFrame;
  [AT.SET_PROP]: IAction_SetProp;
  [AT.DEFEND]: IAction_Defend;
  [AT.BROKEN_DEFEND]: IAction_BrokenDefend;
  [AT.SET_VELOCITY]: IAction_SetVelocity;
  [AT.SET_FACING]: IAction_SetFacing;
  [AT.PARALLEL]: IAction_Parallel;
  [AT.REBOUND_VX]: IAction_ReboundVX;
  [AT.TURN_FACE]: IAction_TurnFace;
  [AT.TURN_TEAM]: IAction_TurnTeam;
  [AT.TRANSFORM]: IAction_Transform;
  [AT.FUSION]: IAction_Fusion;
  [AT.BROADCAST]: IAction_Broadcast;
  [AT.VALUE_STEAL]: IAction_StealValue;
  [AT.BUFF]: IAction_Buff;
  [AT.ERROR]: IAction_Error;
  [AT.SPAWN]: IAction_Spawn;
  [AT.DROP]: IAction_Drop;
}

export type IActionHandler<T> = {
  [K in AT]: (action: IActionPayload[K], target: T) => any;
};
