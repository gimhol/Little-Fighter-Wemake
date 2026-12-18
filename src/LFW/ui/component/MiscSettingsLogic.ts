import { SyncRenderEnum } from "../../defines/SyncRenderEnum";
import { Defines } from "../../defines/defines";
import type { ISoundsCallback } from "../../ditto/sounds/ISoundsCallback";
import type { ILFWCallback } from "../../ILFWCallback";
import type { IWorldCallbacks } from "../../IWorldCallbacks";
import { round_float } from "../../utils/math/round_float";
import { ArrowSwitcher } from "./Slider/ArrowSwitcher";
import { SliderHandle } from "./Slider/SliderHandle";
import { UIComponent } from "./UIComponent";
const render_rate_options = [
  SyncRenderEnum.Half,
  SyncRenderEnum.Sync,
  SyncRenderEnum.FPS_60,
  SyncRenderEnum.FPS_120,
  SyncRenderEnum.Unlimited
]
/** 语言行选项顺序，须与 language_row 的 items 一致（'' 表示英文 base） */
const lang_codes = ["", "zh-hans", "zh-hant", "de", "es", "fr", "hu", "it", "ja", "ko", "nl", "pl", "pt", "ro", "ru"]
/** 触控方式行选项顺序，须与 touchpad_mode_row 的 items 一致：关闭 / 摇杆式 / 按钮式 */
const touchpad_mode_values = [0, 2, 1];
/** 触控玩家行选项顺序，须与 touchpad_player_row 的 items 一致 */
const touchpad_player_ids = ["1", "2", "3", "4"];
export class MiscSettingsLogic extends UIComponent {
  static override readonly TAGS: string[] = ["MiscSettingsLogic"];
  protected _anys: { [x in string]?: any } = {}
  get bgm_toggle(): SliderHandle | undefined    /**/ { return this._anys.a ||= this.node.search_node("bgm_toggle_row")?.search_component(SliderHandle) }
  get bgm_volume(): SliderHandle | undefined    /**/ { return this._anys.b ||= this.node.search_node("bgm_volume_row")?.search_component(SliderHandle) }
  get sfx_toggle(): SliderHandle | undefined    /**/ { return this._anys.c ||= this.node.search_node("sfx_toggle_row")?.search_component(SliderHandle) }
  get sfx_volume(): SliderHandle | undefined    /**/ { return this._anys.d ||= this.node.search_node("sfx_volume_row")?.search_component(SliderHandle) }
  get team_outline(): SliderHandle | undefined  /**/ { return this._anys.e ||= this.node.search_node("team_outline_row")?.search_component(SliderHandle) }
  get render_rate(): ArrowSwitcher | undefined  /**/ { return this._anys.f ||= this.node.search_node("render_rate_row")?.search_component(ArrowSwitcher) }
  get main_volume(): SliderHandle | undefined   /**/ { return this._anys.g ||= this.node.search_node("main_volume_row")?.search_component(SliderHandle) }
  get ups(): SliderHandle | undefined           /**/ { return this._anys.h ||= this.node.search_node("ups_row")?.search_component(SliderHandle) }
  get lang_row(): ArrowSwitcher | undefined    /**/ { return this._anys.i ||= this.node.search_node("language_row")?.search_component(ArrowSwitcher) }
  get stats_visible(): SliderHandle | undefined /**/ { return this._anys.j ||= this.node.search_node("stats_visible_row")?.search_component(SliderHandle) }
  get render_resolution(): ArrowSwitcher | undefined /**/ { return this._anys.k ||= this.node.search_node("render_resolution_row")?.search_component(ArrowSwitcher) }
  get bot_name_visible(): SliderHandle | undefined /**/ { return this._anys.l ||= this.node.search_node("bot_name_visible_row")?.search_component(SliderHandle) }
  get reserve_visible(): SliderHandle | undefined /**/ { return this._anys.m ||= this.node.search_node("reserve_visible_row")?.search_component(SliderHandle) }
  get touchpad_mode(): ArrowSwitcher | undefined /**/ { return this._anys.n ||= this.node.search_node("touchpad_mode_row")?.search_component(ArrowSwitcher) }
  get touchpad_player(): ArrowSwitcher | undefined /**/ { return this._anys.o ||= this.node.search_node("touchpad_player_row")?.search_component(ArrowSwitcher) }


  cbs: ISoundsCallback = {
    on_volume_changed: (volume) => this.main_volume?.set_factor(volume),
    on_bgm_volume_changed: (volume) => this.bgm_volume?.set_factor(volume),
    on_sound_volume_changed: (volume) => this.sfx_volume?.set_factor(volume),
    on_bgm_muted_changed: (muted) => this.bgm_toggle?.set_value(muted ? 0 : 1),
    on_sound_muted_changed: (muted) => this.sfx_toggle?.set_value(muted ? 0 : 1),
  }
  cbs2: IWorldCallbacks = {
    on_settings_change: (key, value) => {
      if (key === 'sync_render') this.render_rate?.set_value(render_rate_options.indexOf(value as SyncRenderEnum))
      else if (key === 'render_w' || key === 'render_h') this.sync_render_resolution();
      else if (key === 'touchpad_type') this.sync_touchpad_mode();
      else if (key === 'touchpad_player') this.sync_touchpad_player();
    },
  }
  cbs3: ILFWCallback = {
    on_broadcast: (message) => {
      if (message === "stats_visible:1") this.stats_visible?.set_value(1);
      else if (message === "stats_visible:0") this.stats_visible?.set_value(0);
    },
  }
  override on_start(): void {
    this.lfw.sounds.callbacks.add(this.cbs)
    this.lfw.world.callbacks.add(this.cbs2)
    this.lfw.callbacks.add(this.cbs3)
    this.render_resolution?.set_items(this.resolution_presets().map(v => v.label));
    this.main_volume?.on_value_changed((_, s) => {
      this.lfw.sounds.set_volume(s.factor)
      this.lfw.sounds.play_preset('cancel')
    })
    this.bgm_toggle?.on_value_changed((v) => {
      this.lfw.sounds.set_bgm_muted(!v)
      this.lfw.sounds.play_preset(!v ? 'cancel' : 'ok')
    })
    this.bgm_volume?.on_value_changed((_, s) => {
      this.lfw.sounds.set_bgm_volume(s.factor)
      this.lfw.sounds.play_preset('cancel')
    })
    this.sfx_toggle?.on_value_changed((v) => {
      this.lfw.sounds.set_sound_muted(!v)
      this.lfw.sounds.play_preset(!v ? 'cancel' : 'ok')
    })
    this.sfx_volume?.on_value_changed((_, s) => {
      this.lfw.sounds.set_sound_volume(s.factor)
      this.lfw.sounds.play_preset('cancel')
    })
    this.team_outline?.on_value_changed((v) => {
      this.world.settings.outline_enabled = v;
      this.lfw.sounds.play_preset(v ? 'ok' : 'cancel')
    })
    this.render_rate?.on_value_changed((v) => {
      this.world.settings.sync_render = render_rate_options[v];
      this.lfw.sounds.play_preset('ok')
    })
    const ups_arr = [30, 60]
    const atom_time_arr = ups_arr.map(v => round_float(60 / v))
    const double_click_interval_arr = ups_arr.map(v => 30 * v / 60)
    const key_hit_duration_arr = ups_arr.map(v => 10 * v / 60)
    this.ups?.on_value_changed((v) => {
      this.world.dataset.UPS = ups_arr[v];
      this.world.dataset.atom_time = atom_time_arr[v];
      this.world.dataset.wait_offset = 0;
      this.world.dataset.fvy_f = -0.5;
      this.world.dataset.double_click_interval = double_click_interval_arr[v];
      this.world.dataset.key_hit_duration = key_hit_duration_arr[v];
      this.lfw.sounds.play_preset('ok')
    })
    this.lang_row?.on_value_changed((v) => {
      this.lfw.set_lang(lang_codes[v]);
      this.lfw.sounds.play_preset('ok')
    })
    this.stats_visible?.on_value_changed((v) => {
      this.lfw.broadcast("stats_visible_set:" + (v ? 1 : 0))
      this.lfw.sounds.play_preset(v ? 'ok' : 'cancel')
    })
    this.bot_name_visible?.on_value_changed((v) => {
      this.world.settings.bot_name_visible = v;
      this.lfw.sounds.play_preset(v ? 'ok' : 'cancel')
    })
    this.reserve_visible?.on_value_changed((v) => {
      this.world.settings.reserve_visible = v;
      this.lfw.sounds.play_preset(v ? 'ok' : 'cancel')
    })
    this.touchpad_mode?.on_value_changed((v) => {
      const mode = touchpad_mode_values[v] ?? 0;
      this.world.settings.touchpad_type = mode;
      if (
        mode &&
        (!this.world.settings.touchpad_player ||
          !this.lfw.players.has(this.world.settings.touchpad_player))
      ) {
        const first = this.lfw.players.keys().next().value;
        if (first) this.world.settings.touchpad_player = first;
      }
      this.lfw.sounds.play_preset(mode ? 'ok' : 'cancel')
    })
    this.touchpad_player?.on_value_changed((v) => {
      const id = touchpad_player_ids[v];
      if (!id) return;
      this.world.settings.touchpad_player = id;
      this.lfw.sounds.play_preset('ok')
    })
    this.render_resolution?.on_value_changed((v) => {
      const presets = this.resolution_presets();
      const preset = presets[v] ?? presets[0];
      this.world.apply_render_resolution(preset.w, preset.h);
      this.lfw.layers?.resize_follow_screen();
      this.node.search_node('settings_frame')?.invalidate_flex();
      this.lfw.sounds.play_preset('ok')
    })
  }

  override on_resume(): void {
    this.lfw.broadcast("stats_visible_get");
    this.main_volume?.set_factor(this.lfw.sounds.volume())
    this.bgm_toggle?.set_value(this.lfw.sounds.bgm_muted() ? 0 : 1)
    this.bgm_volume?.set_factor(this.lfw.sounds.bgm_volume())
    this.sfx_volume?.set_factor(this.lfw.sounds.sound_volume())
    this.sfx_toggle?.set_value(this.lfw.sounds.sound_muted() ? 0 : 1)
    this.team_outline?.set_factor(this.world.settings.outline_enabled)
    this.bot_name_visible?.set_value(this.world.settings.bot_name_visible)
    this.reserve_visible?.set_value(this.world.settings.reserve_visible)
    this.render_rate?.set_value(render_rate_options.indexOf(this.world.settings.sync_render));
    const ups_arr = [30, 60]
    const ups_idx = ups_arr.indexOf(this.world.dataset.UPS)
    this.ups?.set_value(ups_idx < 0 ? 1 : ups_idx);
    const cur_lang = this.lfw.canonical_lang();
    this.lang_row?.set_value(lang_codes.indexOf(cur_lang));
    this.sync_touchpad_mode();
    this.sync_touchpad_player();
    this.sync_render_resolution();
  }

  protected resolution_presets() {
    return Defines.render_resolution_presets_within(
      this.world.max_render_w,
      this.world.max_render_h,
    );
  }

  protected sync_render_resolution(): void {
    const { render_w, render_h } = this.world.settings;
    const idx = this.resolution_presets()
      .findIndex(v => v.w === render_w && v.h === render_h);
    this.render_resolution?.set_value(idx < 0 ? 0 : idx);
  }
  protected sync_touchpad_mode(): void {
    const idx = touchpad_mode_values.indexOf(this.world.settings.touchpad_type);
    this.touchpad_mode?.set_value(idx < 0 ? 0 : idx);
  }
  protected sync_touchpad_player(): void {
    const idx = touchpad_player_ids.indexOf(this.world.settings.touchpad_player);
    this.touchpad_player?.set_value(idx < 0 ? 0 : idx);
  }
  override on_stop(): void {
    this.lfw.sounds.callbacks.del(this.cbs)
    this.lfw.world.callbacks.del(this.cbs2)
    this.lfw.callbacks.del(this.cbs3)
  }
}
