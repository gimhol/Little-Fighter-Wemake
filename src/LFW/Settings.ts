import { Defines } from './defines/defines';
import { type ISettings, settings_fields } from "./defines/ISettings";
import { SyncRenderEnum } from './defines/SyncRenderEnum';
import { make_private_properties } from "./utils/make_private_properties";

let _DEFAULT: Settings | null = null;
/**
 * 本地设置
 */
export class Settings implements ISettings {
  static readonly TAG: string = 'Settings';
  static get DEFAULT(): Settings { return _DEFAULT ??= new Settings(); }

  sync_render: number = SyncRenderEnum.FPS_60;
  render_w: number = Defines.DEFAULT_RENDER_RESOLUTION.w;
  render_h: number = Defines.DEFAULT_RENDER_RESOLUTION.h;
  screen_w: number = Defines.MODERN_SCREEN_WIDTH;
  screen_h: number = Defines.MODERN_SCREEN_HEIGHT;
  outline_enabled: number = 1;
  bot_name_visible: number = 1;
  reserve_visible: number = 1;
  entity_flags: number = 0;
  bg_flags: number = 0;
  touchpad_player: string = '';
  touchpad_type: number = 0;

  constructor(pure = false) {
    if (!pure) {
      make_private_properties(
        `${Settings.TAG}::constructor`,
        this,
        (key) => {
          return settings_fields.has(key as keyof ISettings)
        },
        (key, curr, prev) => {
          this.on_settings_change?.(key as keyof ISettings, curr, prev)
        }
      )
    }
  }
  on_settings_change?: (k: keyof ISettings, curr: ISettings[typeof k], prev: ISettings[typeof k]) => void;

  dump(): ISettings {
    const ret: ISettings = {
      sync_render: this.sync_render,
      render_w: this.render_w,
      render_h: this.render_h,
      screen_w: this.screen_w,
      screen_h: this.screen_h,
      outline_enabled: this.outline_enabled,
      bot_name_visible: this.bot_name_visible,
      reserve_visible: this.reserve_visible,
      entity_flags: this.entity_flags,
      bg_flags: this.bg_flags,
      touchpad_player: this.touchpad_player,
      touchpad_type: this.touchpad_type,
    }
    return ret;
  }
}
