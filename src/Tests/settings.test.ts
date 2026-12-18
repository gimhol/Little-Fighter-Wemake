import { Settings } from "../LFW/Settings";
import { SyncRenderEnum } from "../LFW/defines/SyncRenderEnum";
import { Defines } from "../LFW/defines/defines";

describe("Settings", () => {
  test("默认值", () => {
    const settings = new Settings();
    expect(settings.sync_render).toBe(SyncRenderEnum.FPS_60);
    expect(settings.render_w).toBeGreaterThan(0);
    expect(settings.render_h).toBeGreaterThan(0);
    expect(settings.bot_name_visible).toBe(1);
    expect(settings.reserve_visible).toBe(1);
  });

  test("修改触发回调并带上前后值", () => {
    const settings = new Settings();
    const calls: [string, unknown, unknown][] = [];
    settings.on_settings_change = (key, curr, prev) => calls.push([key, curr, prev]);
    settings.sync_render = SyncRenderEnum.Unlimited;
    settings.render_w = 0;
    expect(calls).toEqual([
      ["sync_render", SyncRenderEnum.Unlimited, SyncRenderEnum.FPS_60],
      ["render_w", 0, Defines.DEFAULT_RENDER_RESOLUTION.w],
    ]);
  });

  test("dump_settings 只包含设置字段", () => {
    const settings = new Settings(true);
    settings.render_w = 0;
    expect(settings.dump()).toEqual({
      render_h: settings.render_h,
      render_w: 0,
      sync_render: SyncRenderEnum.FPS_60,
      screen_w: settings.screen_w,
      screen_h: settings.screen_h,
      outline_enabled: 1,
      bot_name_visible: 1,
      reserve_visible: 1,
      entity_flags: 0,
      bg_flags: 0,
      touchpad_player: "",
      touchpad_type: 0,
    });
  });
});
