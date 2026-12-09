import type { IReq, IResp } from './_Base';
import type { MsgEnum } from './MsgEnum';
export interface IKeyEvent {
  client_id?: string;
  player_id?: string;
  game_key?: string;
  pressed?: boolean;
}
export interface IBotEvent {
  client_id?: string;
  to_bot?: boolean;
}
export interface IReqTick extends IReq<MsgEnum.Tick> {
  client_id?: string;
  client_name?: string;
  seq?: number;
  cmds?: string[];
  events?: IKeyEvent[];
  /** 状态摘要：用权威输入算完 `_hf` 帧之后的世界状态 */
  _h?: number;
  /** 分项摘要：随机数位置 */
  _hr?: number;
  /** 分项摘要：实体 */
  _he?: number;
  /** 分项摘要：世界标量 */
  _hw?: number;
  /** `_h` 描述的帧号 */
  _hf?: number;
  _d?: string;
  _r?: string;
  _p?: string;
  _a?: string;
  _s?: string;
}
export interface IRespTick extends IResp<MsgEnum.Tick> {
  seq?: number;
  reqs?: IReqTick[];
  bot_events?: IBotEvent[];
}
