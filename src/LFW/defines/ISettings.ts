import { fields, int, str } from "../fields";

/**
 * 客户端本地设置
 *
 * 不属于世界状态，联机时不同步，也不会被房主覆盖。
 */
export interface ISettings {
  /**
   * 渲染帧率
   *
   * @type {number}
   */
  sync_render: number;

  /**
   * 渲染分辨率宽
   *
   * 0 = 跟随画布显示尺寸
   */
  render_w: number;

  /**
   * 渲染分辨率高
   *
   * 0 = 跟随画布显示尺寸
   */
  render_h: number;

  /**
   * 逻辑视口宽
   */
  screen_w: number;

  /**
   * 逻辑视口高
   */
  screen_h: number;

  /** 队伍描边开关 */
  outline_enabled: number;

  /** 是否显示 Bot 角色下方的名字 */
  bot_name_visible: number;

  /** 是否显示角色下方的余命数（xN） */
  reserve_visible: number;

  /** 实体指示器开关（按位） */
  entity_flags: number;

  /** 背景指示器开关（按位） */
  bg_flags: number;

  touchpad_player: string;
  touchpad_type: number;
}

export const settings_fields = fields<ISettings>({
  sync_render: int("渲染帧率"),
  render_w: int("渲染分辨率宽", "渲染像素宽；0 = 跟随画布显示尺寸", { min: 0, max: 16384 }),
  render_h: int("渲染分辨率高", "渲染像素高；0 = 跟随画布显示尺寸", { min: 0, max: 16384 }),
  screen_w: int("逻辑视口宽"),
  screen_h: int("逻辑视口高"),
  outline_enabled: int("队伍描边", "", { min: 0, max: 1 }),
  bot_name_visible: int("Bot 名字显示", "", { min: 0, max: 1 }),
  reserve_visible: int("余命数显示", "", { min: 0, max: 1 }),
  entity_flags: int("实体指示器"),
  bg_flags: int("背景指示器", "", { min: 0, max: 3 }),
  touchpad_player: str("touchpad_player"),
  touchpad_type: int("touchpad_type"),
});
