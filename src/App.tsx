/* eslint-disable react-hooks/exhaustive-deps */
import { useLFW } from "@/hooks/useLFW";
import { useShortcut } from "@/hooks/useShortcut";
import classNames from "classnames";
import device from "current-device";
import qs from "qs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router";
import { DomAdapter } from "splittings-dom/dist/es/splittings-dom";
import "splittings-dom/dist/es/splittings-dom.css";
import { Workspaces } from "splittings/dist/es/splittings";
import { AnyIdea } from "./AnyIdea";
import csses from "./App.module.scss";
import { BgScrollerView } from "./BgScrollerView";
import { Button } from "./Component/Buttons/Button";
import { StatusButton } from "./Component/Buttons/StatusButton";
import { ToggleButton } from "./Component/Buttons/ToggleButton";
import { ToggleImgButton, type IToggleImgProps } from "./Component/Buttons/ToggleImgButton";
import Combine from "./Component/Combine";
import { InputNumber } from "./Component/Input";
import Select from "./Component/Select";
import Show from "./Component/Show";
import Titled from "./Component/Titled";
import { VerticalSlider } from "./Component/VerticalSlider";
import { DanmuPanel } from "./DanmuPanel";
import { DevStatsView } from "./DevStatsView";
import type { __Pointings} from "./DittoImpl";
import { md5 } from "./DittoImpl";
import { BG_INDICATINGS, ENTITY_INDICATINGS } from "./DittoImpl/renderer/INDICATINGS";
import type { WorldRenderer } from "./DittoImpl/renderer/WorldRenderer";
import EditorView from "./EditorView";
import GamePad from "./GamePad";
import { Difficulty, type ISettings, type IWorldDataset, LFW, Settings, WorldDataset } from "./LFW";
import { CheatEnum, CtrlDevice } from "./LFW/defines";
import { CMD } from "./LFW/defines/CMD";
import { Defines } from "./LFW/defines/defines";
import { Ditto, type IZip } from "./LFW/ditto";
import type { IUIInfo } from "./LFW/ui/IUIInfo.dat";
import { range } from "./LFW/utils/math/range";
import { Loading } from "./LoadingImg";
import { Log } from "./Log";
import { NetSettings } from "./NetSettings";
import * as Paths from "./Paths";
import { PlayerRow } from "./PlayerRow";
import SettingsRows from "./SettingsRows";
import { download } from "./Utils/download";
import { ewents } from "./Utils/ewents";
import { open_file } from "./Utils/open_file";
import img_btn_0_3 from "./assets/btn_0_3.png";
import img_btn_0_4 from "./assets/btn_0_4.png";
import img_btn_1_0 from "./assets/btn_1_0.png";
import img_btn_1_1 from "./assets/btn_1_1.png";
import img_btn_1_2 from "./assets/btn_1_2.png";
import img_btn_1_3 from "./assets/btn_1_3.png";
import img_btn_1_4 from "./assets/btn_1_4.png";
import img_btn_2_0 from "./assets/btn_2_0.png";
import img_btn_2_1 from "./assets/btn_2_1.png";
import img_btn_2_2 from "./assets/btn_2_2.png";
import img_btn_2_3 from "./assets/btn_2_3.png";
import img_btn_2_4 from "./assets/btn_2_4.png";
import img_btn_3_0 from "./assets/btn_3_0.png";
import img_btn_3_1 from "./assets/btn_3_1.png";
import img_btn_3_2 from "./assets/btn_3_2.png";
import img_btn_3_3 from "./assets/btn_3_3.png";
import img_btn_4_3 from "./assets/btn_4_3.png";
import { install_danmu_bridge_if_requested } from "./danmu_bridge";
import { install_chat_hotkey } from "./Net/chat_hotkey";
import { load_desktop_mods } from "./desktop_mods";
import { useForage } from "./hooks/useForage";
import i18n, { react_lang_code } from "./i18n";
import "./init";
import { install_mock_danmu_if_requested } from "./mock_danmu";
import { DatViewer } from "./pages/dat_viewer/DatViewer";
import { useWorkspaces } from "./pages/dat_viewer/useWorkspaces";
import { useCallbacks } from "./pages/network/useCallbacks";
import { fetch_survival_rank, init_survival_rank } from "./survival_rank";
import { is_toy_env } from "./toy_sdk";

type render_size_mode = "fixed" | "fill" | "cover" | "contain"
type debug_ui_pos = "left" | "right" | "top" | "bottom"
type showing_panel = "world_tuning" | "stage" | "bg" | "weapon" | "bot" | "player" | ""

function TopButton(props: IToggleImgProps) {
  return (
    <ToggleImgButton
      {...props}
      tabIndex={-1}
      onMouseDown={(e) => {
        props.onMouseDown?.(e);
        e.preventDefault();
      }}
      onFocus={(e) => {
        props.onFocus?.(e);
        e.currentTarget.blur();
      }}
      onKeyDown={(e) => {
        props.onKeyDown?.(e);
        if (e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    />
  );
}

const load_files = async (lfw: LFW, files: File[]) => {
  const zips: IZip[] = []
  const set = new Set(LFW.ZIPS.map(v => typeof v === 'string' ? v : v.name))
  for (const file of files) {
    const zip = await Ditto.Zip.read_file(file).catch(e => {
      Ditto.warn('' + e)
      return null
    })
    if (!zip) continue;
    if (set.has(zip.name)) continue;
    zips.push(zip);
  }
  if (!zips.length) return;


  // Is it stupid? -Gim
  if (lfw.ui?.id === 'entry' || lfw.ui?.id === 'launch' || lfw.ui?.id === 'init') {
    LFW.ZIPS = [...LFW.ZIPS, ...zips]
  } else if (lfw.ui?.id?.toLowerCase().indexOf('loading') == -1) {
    LFW.ZIPS = [...LFW.ZIPS, ...zips]
    lfw.load(...zips)
    lfw.layers.set_page({ id: 'loading' }, 0)
  }
}

const ele_root = document.firstElementChild;
const low_device = ['mobile', 'tablet'].some(v => ele_root?.classList.contains(v))
const init_app_state = () => ({
  show_stats: false,
  show_bg_scroll: false,
  showing_panel: "" as showing_panel,
  dev_ui_open: false,
  cheat_1: false,
  cheat_2: false,
  cheat_3: false,
  muted: false,
  bgm_muted: false,
  sound_muted: false,
  volume: 0.3,
  bgm_volume: 0.5,
  sound_volume: 1,
  render_size_mode: 'contain' as render_size_mode,
  render_fixed_scale: 1,
  custom_render_fixed_scale: 1,
  v_align: document.firstElementChild?.classList.contains("portrait") ? 0.3 : 0.5,
  h_align: 0.5,
  custom_h_align: 0.5,
  custom_v_align: 0.5,
  dev_ui_pos: 'bottom' as debug_ui_pos,
  touchpad: '',
  touchpad_enabled: !!low_device,
  sync_render: low_device ? 1 : 1,
  UPS: low_device ? 30 : 60,
})
const init_world_dataset = (): IWorldDataset => {
  const ret = new WorldDataset(true).dump_dataset();
  ret.UPS = low_device ? 30 : 60;
  ret.atom_time = low_device ? 2 : 1;
  ret.double_click_interval = low_device ? 15 : 30;
  ret.key_hit_duration = low_device ? 5 : 10;
  ret.bg_flags = 0;
  ret.entity_flags = 0;
  return ret;
}
const init_world_settings = (): ISettings => new Settings(true).dump_settings()
const world_dataset_version = md5(JSON.stringify(init_world_dataset()))
const world_settings_version = md5(JSON.stringify(init_world_settings()))
const app_state_version = '2'


const is_mobile_container = navigator.userAgent.includes('lfw-mobile-container')
const can_hover_volume_popup = !!window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches

/** 是否运行在 B站 App 内（Toy SDK 生效）的手机/平板容器：
 * 用 current-device 按 UA 判定设备（手机/平板算移动平台），桌面/网页端不算。 */
const is_toy_mobile_now = () =>
  is_toy_env() && (device.mobile() || device.tablet())

function App() {
  const l = useLocation()
  const nav = useNavigate()
  const { params } = useMemo(() => {
    const outer = qs.parse(window.location.search.substring(1))
    const sobj = qs.parse(l.search.substring(1))
    const hobj = qs.parse(l.hash.substring(1))
    const qi = l.hash.indexOf('?')
    const hsobj = qi >= 1 ? qs.parse(l.hash.substring(qi + 1)) : {}
    return { sobj, hobj, params: { ...outer, ...sobj, ...hobj, ...hsobj } }
  }, [l])

  const [fullscreen] = useState(() => new Ditto.FullScreen());
  const [lfw, set_lfw] = useState<LFW | undefined>()
  const [ele_game_canvas, set_ele_game_canvas] = useState<HTMLCanvasElement | null>(null)
  // const [ele_game_overlay, set_ele_game_overlay] = useState<HTMLElement | null>(null)
  const [ele_root, set_ele_root] = useState<HTMLDivElement | null>(null)
  const [[workspace, , game_cell, pannel_cell], set_workspace] = useState<
    [Workspaces | null, DomAdapter | null, HTMLElement | null, HTMLElement | null]
  >([null, null, null, null])

  const [loading, set_loading] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [loaded, set_loaded] = useState(false);
  const [paused, _set_paused] = useState(false);
  const [bg_id, _set_bg_id] = useState(Defines.VOID_BG.id);
  const [dat_viewer_open, set_dat_viewer_open] = useState(false);
  const [editor_open, set_editor_open] = useState(false);
  const [idea_open, set_idea_open] = useState(false);

  const [app_state, set_app_state, app_state_ready] = useForage({
    key: 'app_state', version: app_state_version, init: init_app_state,
    preprocess: v => {
      if (v.show_stats === void 0) v.show_stats = !!(v as any).show_fps;
      v.cheat_1 = false;
      v.cheat_2 = false;
      v.cheat_3 = false;
      return v;
    }
  })
  const ref_show_stats = useRef(app_state.show_stats);
  ref_show_stats.current = app_state.show_stats;
  const [world_dataset, set_world_dataset, world_dataset_ready] = useForage({
    key: 'world_dataset',
    version: world_dataset_version,
    init: init_world_dataset,
    preprocess: v => {
      v.playrate = 1;
      v.GIM_INK = 0;
      v.LF2_NET = 0;
      v.HERO_FT = 0;
      v.difficulty = Difficulty.Difficult;
      v.bg_flags = 0;
      v.entity_flags = 0;
      // 只支持 30/60 UPS, 老档(90/120)与旧的速率补丁字段一并归一
      if (v.UPS !== 30 && v.UPS !== 60) v.UPS = 60;
      v.atom_time = v.UPS === 30 ? 2 : 1;
      v.wait_offset = 0;
      v.fvy_f = -0.5;
      v.double_click_interval = v.UPS === 30 ? 15 : 30;
      v.key_hit_duration = v.UPS === 30 ? 5 : 10;
      return v;
    }
  })
  const [world_settings, set_world_settings, world_settings_ready] = useForage({
    key: 'world_settings',
    version: world_settings_version,
    init: init_world_settings,
  })

  const [is_maximised, set_is_maximised] = useState(false);
  const [is_fullscreen, _set_is_fullscreen] = useState(false);
  const [toy_mobile] = useState(is_toy_mobile_now);
  const [net_settings_open, set_net_settings_open] = useState(false);
  const show_volume_popup = can_hover_volume_popup && !is_mobile_container && !toy_mobile;
  /** 网页浮层打开时屏蔽游戏快捷键（Esc 等交给浮层自己处理） */
  const overlay_open = idea_open || net_settings_open || dat_viewer_open || editor_open;
  const { entity_flags, bg_flags } = world_dataset;

  const aspect_override = useMemo(() => Defines.parse_aspect(params.aspect), [params.aspect]);
  const desired_viewport = useMemo(() => {
    if (aspect_override) return Defines.viewport_from_aspect(aspect_override);
    const w = Number(world_dataset.screen_w);
    const h = Number(world_dataset.screen_h);
    if (Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0) return { w, h };
    return { w: Defines.SAFE_SCREEN_WIDTH, h: Defines.SAFE_SCREEN_HEIGHT };
  }, [aspect_override, world_dataset.screen_w, world_dataset.screen_h]);
  const [viewport, set_viewport] = useState(desired_viewport);
  const auto_resolution = Number(world_settings.render_w) === 0 && Number(world_settings.render_h) === 0;
  const fill_window = auto_resolution && !aspect_override;

  // 桌面客户端的模组目录：必须在 LFW 实例（下面的 useLFW）创建前读完，所以先拦一下启动
  const [mods_ready, set_mods_ready] = useState(false);
  useEffect(() => {
    let alive = true;
    load_desktop_mods().catch(e => console.warn(e)).finally(() => {
      if (alive) set_mods_ready(true);
    });
    return () => { alive = false };
  }, []);

  useEffect(() => {
    if (!lfw) return;
    lfw.world.dataset.entity_flags = entity_flags;
  }, [entity_flags]);

  useEffect(() => {
    if (!lfw) return;
    lfw.world.dataset.bg_flags = bg_flags;
  }, [bg_flags]);

  const [fast_forward, set_fast_forward] = useState(false);
  useEffect(() => {
    if (!lfw) return;
    lfw.world.dataset.playrate = fast_forward ? 100 : 1;
  }, [fast_forward]);

  const toggle_fullscreen = useCallback(() => {
    if (fullscreen.is_fullscreen) fullscreen.exit();
    else fullscreen.enter(document.body.parentElement!);
  }, [fullscreen]);

  const [ui_id, _set_ui] = useState<string | undefined>(void 0);
  const [uis, set_uis] = useState<Readonly<IUIInfo>[]>([
    { id: "", name: "无页面" },
  ]);

  useCallbacks(fullscreen?.callbacks, {
    onChange: (e) => _set_is_fullscreen(!!e),
  }, [])

  useCallbacks(lfw?.callbacks, {
    on_broadcast: (message, lfw) => {
      switch (message) {
        case 'network_game':
          lfw.layers.open_modal({ id: 'network_modal' }, 0)
          break;
        case 'select_extra_data':
        case 'select_mods':
          open_file({ accept: '.zip', multiple: true }).then(async (files) => {
            if (!files.length) return;
            load_files(lfw, files)
          });
          break;
        case 'custom_game':
          nav(Paths.Paths.custom_game)
          break;
        case 'any_idea':
          set_idea_open(true)
          break;
        case 'rank_request':
          // 生存排行准备页请求数据：宿主拉取后“下发”，UI 值变化时自动更新
          fetch_survival_rank(lfw, lfw.survival_rank_period)
          break;
        case 'stats_visible_set:1':
        case 'stats_visible_set:0':
          set_app_state(d => { d.show_stats = message.endsWith('1') })
          break;
        case 'stats_visible_get':
          lfw.broadcast('stats_visible:' + (ref_show_stats.current ? 1 : 0))
          break;
      }
    },
    on_ui_loaded: (ui) => {
      const layout_data_list = ui.map((l) => ({
        id: l.id,
        name: l.name,
      }));
      layout_data_list.unshift({ id: "", name: "无页面" });
      set_uis(layout_data_list);
      if (layout_data_list.length > 1)
        _set_ui((v) => v || layout_data_list[1].id);
    },
    on_ui_changed: (v) => _set_ui(v?.id ?? ""),
    on_loading_start: () => set_loading(true),
    on_loading_end: () => {
      set_loaded(true);
      set_loading(false);
    },
    on_cheat_changed: (cheat_name, enabled) => {
      switch (cheat_name) {
        case CheatEnum.LF2_NET:
          set_app_state(d => { d.cheat_1 = enabled })
          break;
        case CheatEnum.HERO_FT:
          set_app_state(d => { d.cheat_2 = enabled })
          break;
        case CheatEnum.GIM_INK:
          set_app_state(d => {
            d.cheat_3 = d.dev_ui_open = d.show_stats = enabled
          })
          break;
      }
    },
    on_prel_loaded: (lfw) => {
      const { page } = params
      if (typeof page === 'string') lfw.layers.set_page({ id: page }, 0)
    },
    on_lang_changed: (lang, _prev, lfw) => {
      window.runtime?.SetLang?.(lang);
      i18n.changeLanguage(react_lang_code(lfw.canonical_lang(lang)));
    },
  })

  useEffect(() => {
    lfw?.broadcast('stats_visible:' + (app_state.show_stats ? 1 : 0))
  }, [lfw, app_state.show_stats])

  useEffect(() => {
    if (lfw) {
      install_mock_danmu_if_requested(lfw)
      install_danmu_bridge_if_requested(lfw)
      install_chat_hotkey(lfw)
    }
  }, [lfw])

  useEffect(() => {
    if (typeof params.lang === 'string' && params.lang) {
      i18n.changeLanguage(params.lang)
    }
  }, [params.lang])

  useCallbacks(lfw?.world.callbacks, {
    on_stage_change: (s) => _set_bg_id(s.bg.id),
    on_pause_change: (v) => _set_paused(v),
    on_dataset_change: (key, value, _prev, world) => {
      if (key === 'screen_w' || key === 'screen_h')
        set_viewport({ w: world.view_w, h: world.view_h });
      if (aspect_override && (key === 'screen_w' || key === 'screen_h')) return;
      set_world_dataset(d => { d[key] = value })
    },
    on_settings_change: (key, value) => {
      if (aspect_override && (key === 'render_w' || key === 'render_h')) return;
      set_world_settings(d => { d[key] = value })
    },
  })

  useCallbacks(lfw?.sounds.callbacks, {
    on_muted_changed: v => set_app_state(d => { d.muted = v }),
    on_bgm_muted_changed: v => set_app_state(d => { d.bgm_muted = v }),
    on_sound_muted_changed: v => set_app_state(d => { d.sound_muted = v }),
    on_volume_changed: v => set_app_state(d => { d.volume = v }),
    on_bgm_volume_changed: v => set_app_state(d => { d.bgm_volume = v }),
    on_sound_volume_changed: v => set_app_state(d => { d.sound_volume = v }),
  })

  useLFW({
    enabled: app_state_ready && world_dataset_ready && world_settings_ready && mods_ready,
    recreate_key: params,
    debug: params.dev == '1',
    zips: [LFW.ZIPS[0]],
    screen_w: desired_viewport.w,
    screen_h: desired_viewport.h,
    setup: (lfw) => {
      let lang = params.lang;
      if (typeof lang !== 'string') lang = navigator.language.toLowerCase()
      else lang = lang.toLowerCase()

      lfw.toy_env = is_toy_env()
      init_survival_rank(lfw)
      if (
        location.pathname.endsWith('demo') ||
        location.pathname.endsWith('demo/') ||
        location.search.indexOf('demo=0') > 0 ||
        location.hash.indexOf('demo=0') > 0
      ) {
        lfw.first_page = 'init_demo'
      }
      lfw.lang = lang;

      function print_ui_tree(node = LFW.ui) {
        console.group('id: ' + node?.id + ', name: ' + node?.name);
        console.log("node:      ", node);
        if (node?.components.length)
          console.log("components:", Array.from(node?.components));
        if (node?.children.length)
          for (const child of node.children)
            print_ui_tree(child)
        console.groupEnd();
      };

      Object.defineProperty(window, 'ui_tree', {
        get() { print_ui_tree() },
        configurable: true
      })

      set_lfw(lfw)
      lfw.sounds.set_volume(app_state.volume);
      lfw.sounds.set_bgm_muted(app_state.bgm_muted);
      lfw.sounds.set_bgm_volume(app_state.bgm_volume);
      lfw.sounds.set_sound_muted(app_state.sound_muted);
      lfw.sounds.set_sound_volume(app_state.sound_volume);
      Object.assign(lfw.world.dataset, world_dataset);
      Object.assign(lfw.world.settings, world_settings);
      // 视口以建实例时传入的尺寸为准（`?aspect=` 覆盖 / 存档值），并让 UI 居中于安全区
      lfw.world.dataset.screen_w = desired_viewport.w;
      lfw.world.dataset.screen_h = desired_viewport.h;
      if (aspect_override) {
        const { render_w, render_h } = lfw.world.settings;
        const view_aspect = desired_viewport.w / desired_viewport.h;
        if (render_w > 0 && render_h > 0 &&
          Math.abs(render_w / render_h - view_aspect) / view_aspect > 0.01) {
          lfw.world.settings.render_w = 0;
          lfw.world.settings.render_h = 0;
        }
      }
      {
        const max_w = lfw.world.max_render_w;
        const max_h = lfw.world.max_render_h;
        const { render_w, render_h } = lfw.world.settings;
        if (max_w > 0 && max_h > 0 && render_w > 0 && render_h > 0 &&
          (render_w > max_w || render_h > max_h)) {
          lfw.world.settings.render_w = 0;
          lfw.world.settings.render_h = 0;
        }
      }
      set_viewport(desired_viewport);
      _set_bg_id(lfw.world.stage.bg.id);
      const on_touchstart = () => set_app_state(d => {
        d.touchpad_enabled = true;
        d.touchpad = d.touchpad || Array.from(lfw.players.keys())[0]
      })
      window.addEventListener("touchstart", on_touchstart);
      const del_lf2_callback = lfw.callbacks.add({
        controller_detected: ({ id }) => set_app_state(draft => {
          if (draft.touchpad === id)
            draft.touchpad_enabled = false
        }),
        keyboard_detected: ({ id }) => set_app_state(draft => {
          if (draft.touchpad === id)
            draft.touchpad_enabled = false
        }),
      })
      for (const [id, player] of lfw.players) {
        player.callbacks.add({
          on_ctrl_changed(value) {
            set_app_state(draft => {
              if (value === CtrlDevice.TouchScreen && draft.touchpad !== id) {
                draft.touchpad_enabled = true
                draft.touchpad = id
              } else if (value !== CtrlDevice.TouchScreen && draft.touchpad === id) {
                draft.touchpad_enabled = false
                draft.touchpad = ''
              }

            })
          },
        })
      }
      _set_is_fullscreen(!!fullscreen.target);
      _set_paused(lfw.world.paused);

      const visibilitychange = () => lfw.sounds.set_muted(document.hidden)
      const blur = () => lfw.sounds.set_muted(true)
      const focus = () => lfw.sounds.set_muted(false)
      document.addEventListener('visibilitychange', visibilitychange);
      window.addEventListener('blur', blur);
      window.addEventListener('focus', focus);
      lfw.sounds.set_muted(!document.hasFocus() || document.hidden);

      // 游戏内页面跳转也上报访问：游戏内换页不改浏览器地址，
      // 把当前最上层可见 UI（页面/弹窗/设置页、聊天浮层等覆盖层）的 id 作为 page 字段随 visit 上报
      const report_page_visit = () => ewents.submit_visit(lfw.layers.ui?.id)
      const del_page_visit = lfw.layers.callback.add({
        on_set: report_page_visit,
        on_push: report_page_visit,
        on_pop: report_page_visit,
        on_modal_open: report_page_visit,
        on_modal_close: report_page_visit,
      })

      return () => {
        window.removeEventListener("touchstart", on_touchstart)
        document.removeEventListener('visibilitychange', visibilitychange);
        window.removeEventListener('blur', blur);
        window.removeEventListener('focus', focus);
        del_page_visit();
        del_lf2_callback();
      };
    },
  })

  const on_click_load_local_zip = () => {
    if (!lfw) return;
    open_file({ accept: ".zip" })
      .then((v) => Ditto.Zip.read_file(v[0]))
      .then((v) => lfw.load(v))
      .catch((e) => Log.print("App -> on_click_load_local_zip", e));
  };

  const on_click_download_zip = () => {
    download('data.zip.json?time=' + Date.now())
    download('data.zip?time=' + Date.now())
    download('prel.zip.json?time=' + Date.now())
    download('prel.zip?time=' + Date.now())
  };

  const on_click_load_builtin = async () => {
    if (!lfw) return;
    lfw
      .load(...LFW.ZIPS)
      .catch((e) => Log.print("App -> on_click_load_builtin", e));
  };

  useEffect(() => {
    const ele = ele_game_canvas;
    const contaner = ele?.parentElement
    if (!ele || !contaner) return;
    const scale: number = app_state.render_fixed_scale || app_state.custom_render_fixed_scale;
    const screen_w = viewport.w;
    const screen_h = viewport.h;
    const on_resize = () => {
      const { width, height } = contaner.getBoundingClientRect()
      const win_w = Math.max(Math.floor(width), document.documentElement.clientWidth);
      const win_h = Math.max(Math.floor(height), document.documentElement.clientHeight);
      if (fill_window) {
        Object.assign(ele.style, {
          width: win_w + "px",
          height: win_h + "px",
          left: "0px",
          top: "0px",
        })
        return;
      }
      let view_w = win_w;
      let view_h = win_h;
      const s_1 = screen_w / screen_h;
      const s_2 = win_w / win_h;
      switch (app_state.render_size_mode) {
        case "fill":
          // eslint-disable-next-line react-hooks/immutability
          ele.style.width = win_w + "px";
          ele.style.height = win_h + "px";
          break;
        case "cover":
          if (s_1 > s_2) {
            ele.style.height = win_h + "px";
            ele.style.width = (view_w = win_h * s_1) + "px";
          } else {
            ele.style.width = win_w + "px";
            ele.style.height = (view_h = win_w / s_1) + "px";
          }
          break;
        case "contain":
          if (s_1 > s_2) {
            ele.style.width = win_w + "px";
            ele.style.height = (view_h = win_w / s_1) + "px";
          } else {
            ele.style.height = win_h + "px";
            ele.style.width = (view_w = win_h * s_1) + "px";
          }
          break;
        case "fixed":
        default:
          ele.style.width = (view_w = scale * screen_w) + "px";
          ele.style.height = (view_h = scale * screen_h) + "px";
          break;
      }
      const h_align_ = view_w < win_w
        ? 0.5
        : app_state.h_align < -1 ? app_state.custom_h_align : app_state.h_align;
      const v_align_ = app_state.v_align < -1 ? app_state.custom_v_align : app_state.v_align;
      ele.style.left = Math.floor((win_w - view_w) * h_align_) + "px";
      ele.style.top = Math.floor((win_h - view_h) * v_align_) + "px";
    };

    window.addEventListener("resize", on_resize);
    on_resize();

    const resize_ob = new ResizeObserver(on_resize)
    if (game_cell) resize_ob.observe(game_cell)

    return () => {
      window.removeEventListener("resize", on_resize)
      resize_ob.disconnect()
    };
  }, [
    game_cell,
    app_state.render_size_mode,
    app_state.render_fixed_scale,
    app_state.custom_render_fixed_scale,
    app_state.v_align,
    app_state.h_align,
    app_state.custom_h_align,
    app_state.custom_v_align,
    viewport.w,
    viewport.h,
    fill_window,
    ele_game_canvas
  ]);

  useEffect(() => {
    if (!fill_window) return;
    const el = ele_game_canvas?.parentElement ?? game_cell;
    if (!el) return;
    const sync = () => {
      const { width, height } = el.getBoundingClientRect();
      const w = Math.floor(width);
      const h = Math.floor(height);
      if (!(w > 0) || !(h > 0)) return;
      const next = Defines.viewport_from_aspect(w / h);
      if (next.w === viewport.w && next.h === viewport.h) return;
      if (lfw) {
        lfw.world.dataset.screen_w = next.w;
        lfw.world.dataset.screen_h = next.h;
      } else {
        set_world_dataset(d => {
          d.screen_w = next.w;
          d.screen_h = next.h;
        });
      }
      set_viewport(next);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    window.addEventListener("resize", sync);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", sync);
    };
  }, [fill_window, ele_game_canvas, game_cell, lfw, viewport.w, viewport.h]);

  const player_infos = lfw?.players;
  const players = useMemo(() => {
    if (!player_infos) return [];
    return Array.from(player_infos.values());
  }, [player_infos]);

  const touch_pad_player_items = useMemo(
    () => [
      { value: "", label: "触控: 关闭" },
      ...players.map((v) => ({ value: v.id, label: "触控: 玩家" + v.id })),
    ],
    [players],
  );

  useShortcut("Escape", overlay_open, () => lfw?.push_cmd(CMD.F4));
  useShortcut("F8", overlay_open, () => lfw?.push_cmd(CMD.F8));
  useShortcut("F9", overlay_open, () => lfw?.push_cmd(CMD.F9));
  useShortcut("F10", overlay_open, () => lfw?.push_cmd(CMD.F10));
  useShortcut("F11", overlay_open, () => toggle_fullscreen());
  useShortcut("ctrl+F1", overlay_open, () => lfw?.is_cheat(CheatEnum.GIM_INK) && set_app_state(d => { d.dev_ui_open = !d.dev_ui_open }));
  useShortcut("ctrl+F3", overlay_open, () => lfw?.is_cheat(CheatEnum.GIM_INK) && set_app_state(d => {
    d.show_stats = !d.show_stats;
  }));
  useEffect(() => {
    const ele = ele_game_canvas;
    if (!ele) return;
    if (ui_id) {
      // eslint-disable-next-line react-hooks/immutability
      ele.style.transition = "opacity 1000ms";
      ele.style.opacity = "1";
    } else {
      ele.style.opacity = "0";
    }
    ele.style.cursor = ui_id ? "none" : "";
  }, [ui_id, ele_game_canvas]);

  useEffect(() => {
    if (!lfw) return;
    (lfw.pointings as __Pointings).set_element(ele_game_canvas);
    (lfw.world.renderer as WorldRenderer).set_canvas(ele_game_canvas);
  }, [lfw, ele_game_canvas])

  useWorkspaces({ container: ele_root })

  useEffect(() => {
    if (!ele_root) return;
    const adpater = new DomAdapter(ele_root)
    const workspace = new Workspaces(adpater)
    const game_slot = workspace.root;

    workspace.on_leaves_changed = () => {
      for (const leaf of workspace.leaves) {
        const cell = workspace.adapter.get_cell(leaf)
        if (!cell || cell.children.length) continue;
        if (!cell.parentElement) workspace.adapter.container.appendChild(cell)
      }
      const pannel_slot = workspace.find("panel")
      set_workspace([
        workspace,
        adpater,
        adpater.get_cell(game_slot) ?? null,
        pannel_slot ? adpater.get_cell(pannel_slot) || null : null
      ])
    }
    workspace.confirm()
    return () => {
      workspace.on_leaves_changed = void 0
      workspace.root.release()
      workspace.release()
    }
  }, [ele_root])

  useEffect(() => {
    if (!workspace) return;
    workspace.del("panel");
    if (app_state.dev_ui_open) {
      switch (app_state.dev_ui_pos) {
        case "left": workspace.add("slot_1", app_state.dev_ui_pos, { id: "panel" }); break;
        case "right": workspace.add("slot_1", app_state.dev_ui_pos, { id: "panel" }); break;
        case "top": workspace.add("slot_1", "up", { id: "panel" }); break;
        case "bottom": workspace.add("slot_1", "down", { id: "panel" }); break;
      }
      // eslint-disable-next-line react-hooks/immutability
      workspace.root.keep = true
    }
    workspace.confirm()
  }, [workspace, app_state.dev_ui_pos, app_state.dev_ui_open])


  const on_drop = async (e: React.DragEvent) => {
    if (!lfw) return;
    const { items } = e.dataTransfer;
    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const file = items[i].getAsFile()
      if (!file) continue;
      files.push(file);
    }
    load_files(lfw, files);
  }
  const game_cell_view = game_cell ? createPortal(
    <div className={csses.game_contiainer}>
      <canvas
        ref={set_ele_game_canvas}
        tabIndex={-1}
        className={csses.game_canvas}
        width={794}
        height={450}
        draggable={false}
        onContextMenu={e => { e.preventDefault(); e.stopPropagation(); }}
        onContextMenuCapture={e => { e.preventDefault(); e.stopPropagation(); }}
        onDragOver={e => { if (lfw?.ui?.id === 'entry') e.preventDefault() }}
        onDrop={on_drop}
      />
      <div className={classNames(csses.game_overlay, { [csses.gone]: !app_state.show_stats })} >
        {app_state.show_stats && <DevStatsView lfw={lfw} />}
        {app_state.show_bg_scroll && <BgScrollerView lfw={lfw} />}
      </div>
      <DanmuPanel lfw={lfw} />
      <GamePad
        id='game_pad'
        player_id={app_state.touchpad}
        enabled={!!app_state.touchpad && app_state.touchpad_enabled}
        lfw={lfw}
        container={() => ele_game_canvas?.parentElement} />
      <Loading loading={!ui_id} big className={csses.loading_img} />
      <div className={classNames(csses.top_bar, { [csses.toy_bar_shift]: toy_mobile })}>
        {/* 只有桌面壳（Electron/Wails，暴露 window.runtime）需要无边框窗口拖拽；
            浏览器/扩展/B站 Toy 里这层没有任何用处，只会挡住画面顶部的按钮。 */}
        {Ditto.IsDesktop && <div className={csses.wails_drag} />}
        <Show show={lfw?.is_cheat(CheatEnum.GIM_INK)}>
          <TopButton
            checked={app_state.dev_ui_open}
            onClick={() => set_app_state(d => { d.dev_ui_open = !d.dev_ui_open })}
            src={[img_btn_1_2, img_btn_1_3]} />
        </Show>
        <Show show={ui_id && (lfw?.layers.bottom?.pages.length ?? 0) > 1}>
          <TopButton
            onClick={() => lfw?.push_cmd(CMD.F4)}
            src={[img_btn_2_3]} />
        </Show>
        <div className={csses.volume_hover}>
          <TopButton
            checked={app_state.bgm_muted}
            onClick={() => lfw?.sounds?.set_bgm_muted(!app_state.bgm_muted)}
            src={[img_btn_2_0, img_btn_3_0]} />
          {show_volume_popup && (
            <div className={csses.volume_popup}>
              <div className={csses.volume_popup_inner}>
                <VerticalSlider
                  value={app_state.bgm_volume}
                  onChange={(v) => {
                    lfw?.sounds?.set_bgm_volume(v)
                    if (v > 0 && app_state.bgm_muted) lfw?.sounds?.set_bgm_muted(false)
                  }} />
              </div>
            </div>
          )}
        </div>
        <div className={csses.volume_hover}>
          <TopButton
            checked={app_state.sound_muted}
            onClick={() => lfw?.sounds?.set_sound_muted(!app_state.sound_muted)}
            src={[img_btn_0_3, img_btn_1_0]} />
          {show_volume_popup && (
            <div className={csses.volume_popup}>
              <div className={csses.volume_popup_inner}>
                <VerticalSlider
                  value={app_state.sound_volume}
                  onChange={(v) => {
                    lfw?.sounds?.set_sound_volume(v)
                    if (v > 0 && app_state.sound_muted) lfw?.sounds?.set_sound_muted(false)
                  }} />
              </div>
            </div>
          )}
        </div>

        <Show show={bg_id !== Defines.VOID_BG.id && ui_id !== "settings"}>
          <TopButton
            checked={paused}
            onClick={() => lfw?.push_cmd(CMD.F1)}
            src={[img_btn_2_1, img_btn_2_2]} />
        </Show>
        <Show show={bg_id !== Defines.VOID_BG.id && ui_id !== "settings" && window.first_page == 'init_demo'}>
          <TopButton
            checked={lfw?.world.dataset.playrate != 1}
            onClick={() => lfw?.push_cmd(CMD.F5)}
            src={[img_btn_4_3, img_btn_4_3]} />
        </Show>
        <TopButton
          onClick={() => {
            if (!lfw) return;
            // 联机中（有活连接）：打开 DOM 设置浮层，不改动 LFW 页面栈、不暂停世界
            if (Ditto.Networking.opened) {
              set_net_settings_open(v => !v);
              return;
            }
            // 联机弹窗有活连接：设置页只叠在它上面，且不暂停世界，避免影响对局
            const has_network_modal = lfw.layers.has_modal('network_modal');
            if (!has_network_modal) lfw.push_cmd(CMD.F2);
            if (lfw.ui?.id == 'settings') {
              lfw.ui.layer?.pop();
            } else if (lfw.ui?.id === 'network_modal') {
              lfw.layers.push_page({ id: "settings" }, 1);
            } else {
              lfw.layers.set_page({ id: "settings" }, 1);
            }
          }}
          src={[img_btn_1_1, img_btn_1_1]}
        />
        <Show show={!is_mobile_container && !toy_mobile && window.first_page != 'init_demo'}>
          <TopButton
            checked={is_fullscreen}
            onClick={() => toggle_fullscreen()}
            src={[img_btn_3_1, img_btn_3_2]} />
        </Show>
        <Show show={!is_fullscreen && window.runtime?.WindowMinimise}>
          <TopButton
            onClick={() => window.runtime?.WindowMinimise?.()}
            src={[img_btn_0_4, img_btn_0_4]} />
        </Show>
        <Show show={!is_fullscreen && window.runtime?.WindowToggleMaximise}>
          <TopButton
            checked={is_maximised}
            onClick={async () => {
              const f = await window.runtime?.WindowIsFullscreen?.()
              if (f) return fullscreen.exit();
              const m = await window.runtime?.WindowIsMaximised?.()
              set_is_maximised(!m)
              window.runtime?.WindowToggleMaximise?.()
            }}
            src={[img_btn_1_4, img_btn_2_4]} />
        </Show>
        <Show show={
          !is_fullscreen &&
          window.runtime?.Quit
        }>
          <TopButton
            checked={is_fullscreen}
            onClick={() => window.runtime?.Quit?.()}
            src={[img_btn_3_3, img_btn_3_3]} />
        </Show>
      </div>
    </div>, game_cell, null) : null

  const pannel_cell_view = pannel_cell ? createPortal(
    <div className={classNames(csses.debug_ui, csses["debug_ui_" + app_state.dev_ui_pos])}>
      <div className={csses.settings_row}>
        <Button onClick={on_click_download_zip}>下载数据包</Button>
        <Button onClick={on_click_load_local_zip} disabled={loading}>
          加载数据包
        </Button>
        <Button onClick={on_click_load_builtin} disabled={loading}>
          加载内置数据
        </Button>
        <Button onClick={() => set_dat_viewer_open(true)}>查看dat文件</Button>
        <Button onClick={() => set_editor_open(true)}>查看数据包</Button>
        <Button onClick={() => nav({ pathname: Paths.Paths.previewer, search: l.search })}>预览器</Button>
        <Select
          options={["top", "bottom", "left", "right"] as const}
          parse={(v) => [v, "位置：" + v]}
          value={app_state.dev_ui_pos}
          onChange={v => set_app_state(d => { d.dev_ui_pos = v! })}
        />
        <Button
          style={{ marginLeft: "auto" }}
          onClick={() => set_app_state(d => { d.dev_ui_open = false })}
        >
          ✕
        </Button>
      </div>
      <div className={csses.settings_row}>
        <Combine>
          <ToggleButton
            onChange={(v) => lfw?.sounds.set_muted(v)}
            value={app_state.muted} >
            <>音量</>
            <>静音</>
          </ToggleButton>
          <Show show={!app_state.muted}>
            <InputNumber
              precision={0}
              min={0}
              max={100}
              step={1}
              value={Math.ceil(app_state.volume * 100)}
              onChange={(e) =>
                lfw?.sounds.set_volume(e! / 100)
              }
            />
          </Show>
          <ToggleButton
            onChange={(v) => lfw?.sounds.set_bgm_muted(v)}
            value={app_state.bgm_muted}>
            <>音乐</>
            <>音乐(已禁用)</>
          </ToggleButton>
          <Show show={!app_state.bgm_muted}>
            <InputNumber
              precision={0}
              min={0}
              max={100}
              step={1}
              value={Math.ceil(app_state.bgm_volume * 100)}
              onChange={(e) =>
                lfw?.sounds.set_bgm_volume(e! / 100)
              }
            />
          </Show>
          <ToggleButton
            onChange={(v) => lfw?.sounds.set_sound_muted(v)}
            value={app_state.sound_muted}>
            <>音效</>
            <>音效(已禁用)</>
          </ToggleButton>
          <Show show={!app_state.sound_muted}>
            <InputNumber
              precision={0}
              min={0}
              max={100}
              step={1}
              value={Math.ceil(app_state.sound_volume * 100)}
              onChange={(e) =>
                lfw?.sounds.set_sound_volume(e! / 100)
              }
            />
          </Show>
        </Combine>
      </div>
      <div className={csses.settings_row}>
        <Select
          placeholder="页面"
          value={ui_id}
          onChange={v => lfw?.layers.set_page({ id: v }, 0)}
          options={uis}
          parse={(o) => [o.id!, o.name]}
        />
        <Titled float_label="显示模式">
          <Select
            value={app_state.render_size_mode}
            onChange={(e) => set_app_state(d => { d.render_size_mode = e! })}
            placeholder="显示模式"
            parse={i => [i, i]}
            options={["fixed", "fill", "cover", "contain"] as const}
          />
        </Titled>
        <Show show={app_state.render_size_mode === "fixed"}>
          <Titled float_label="缩放">
            <Combine>
              <Select
                value={app_state.render_fixed_scale}
                onChange={(e) => set_app_state(d => { d.render_fixed_scale = e! })}
                options={range(0, 4, 0.5)}
                parse={(i) => [i, "✕" + (i || "?")]}
              />
              <Show show={!app_state.render_fixed_scale}>
                <InputNumber
                  precision={2}
                  min={0}
                  step={app_state.custom_render_fixed_scale <= 0.5 ? 0.1 : 0.5}
                  value={app_state.custom_render_fixed_scale}
                  onChange={(e) => set_app_state(d => { d.custom_render_fixed_scale = e! })}
                />
              </Show>
            </Combine>
          </Titled>
        </Show>
        <Show show={app_state.render_size_mode !== "fill"}>
          <Titled float_label="对齐">
            <Combine>
              <Select
                value={app_state.v_align}
                onChange={(e) => set_app_state(d => { d.v_align = e! })}
                options={[-2, 0, 0.5, 1]}
                parse={(v, idx) => [
                  v, v <= -1 ? "?" : ["上", "中", "下"][idx - 1],
                ]}
              />
              <Show show={app_state.v_align < 0}>
                <InputNumber
                  precision={2}
                  min={-1}
                  max={2}
                  step={0.1}
                  value={app_state.custom_v_align}
                  onChange={(e) => set_app_state(d => { d.custom_v_align = e! })}
                />
              </Show>
              <Select
                value={app_state.h_align}
                onChange={(e) => set_app_state(d => { d.h_align = e! })}
                options={[-2, 0, 0.5, 1]}
                parse={(v, idx) => [
                  v,
                  v <= -1 ? "?" : ["左", "中", "右"][idx - 1],
                ]}
              />
              <Show show={app_state.h_align < 0}>
                <InputNumber
                  precision={2}
                  min={-1}
                  max={2}
                  step={0.1}
                  value={app_state.custom_h_align}
                  onChange={(e) => set_app_state(d => { d.custom_h_align = e! })}
                />
              </Show>
            </Combine>
          </Titled>
        </Show>
      </div>
      <div className={csses.settings_row}>
        <Combine>
          <ToggleButton
            value={paused}
            onClick={() => lfw?.push_cmd(CMD.F1)}>
            <>游戏暂停</>
            <>游戏暂停✓</>
          </ToggleButton>
          <Button onClick={() => lfw?.push_cmd(CMD.F2)}>
            更新一帧
          </Button>
          <ToggleButton
            value={fast_forward}
            onClick={() => set_fast_forward(!fast_forward)}
          >
            <>不限速度</>
            <>不限速度✓</>
          </ToggleButton>
        </Combine>
        <Combine>
          {
            Object.keys(ENTITY_INDICATINGS).map(k => {
              const num = ENTITY_INDICATINGS[k as keyof typeof ENTITY_INDICATINGS]
              return (
                <ToggleButton
                  key={k}
                  value={!!(entity_flags & num)}
                  onClick={() => set_world_dataset(v => {
                    v.entity_flags = toggle_bit(v.entity_flags, num)
                  })}>
                  <>{k}</>
                  <>{k}✓</>
                </ToggleButton>
              )
            })
          }
        </Combine>

        <Combine>
          {
            Object.keys(BG_INDICATINGS).map(k => {
              const num = BG_INDICATINGS[k as keyof typeof BG_INDICATINGS]
              return (
                <ToggleButton
                  key={k}
                  value={!!(bg_flags & num)}
                  onClick={() => set_world_dataset(v => {
                    v.bg_flags = toggle_bit(v.bg_flags, num)
                  })}>
                  <>{k}</>
                  <>{k}✓</>
                </ToggleButton>
              )
            })
          }
        </Combine>
        <Combine>
          <ToggleButton
            title="ctrl+F3"
            value={app_state.show_stats}
            onChange={v => set_app_state(d => { d.show_stats = v })}>
            <>FPS</>
            <>FPS ✓</>
          </ToggleButton>
          <ToggleButton
            title="ctrl+F4"
            value={app_state.show_bg_scroll}
            onChange={v => set_app_state(d => { d.show_bg_scroll = v })}>
            <>BG_SCROLLER</>
            <>BG_SCROLLER ✓</>
          </ToggleButton>
          <ToggleButton
            onClick={toggle_fullscreen}
            value={fullscreen.is_fullscreen}
          >
            <>全屏</>
            <>全屏 ✓</>
          </ToggleButton>
        </Combine>
      </div>
      <div className={csses.settings_row}>
        <Combine>
          <ToggleButton
            onChange={() =>
              set_app_state(d => { d.showing_panel = (d.showing_panel === "stage" ? "" : "stage") })
            }
            value={app_state.showing_panel === "stage"}
          >
            <>关卡面板</>
            <>关卡面板✓</>
          </ToggleButton>
          <ToggleButton
            onChange={() =>
              set_app_state(d => { d.showing_panel = (d.showing_panel === "bg" ? "" : "bg") })
            }
            value={app_state.showing_panel === "bg"}
          >
            <>背景面板</>
            <>背景面板✓</>
          </ToggleButton>
          <ToggleButton
            onChange={() =>
              set_app_state(d => { d.showing_panel = (d.showing_panel === "weapon" ? "" : "weapon") })
            }
            value={app_state.showing_panel === "weapon"}
          >
            <>武器面板</>
            <>武器面板✓</>
          </ToggleButton>
          <ToggleButton
            onChange={() =>
              set_app_state(d => { d.showing_panel = (d.showing_panel === "bot" ? "" : "bot") })
            }
            value={app_state.showing_panel === "bot"}
          >
            <>Bot面板</>
            <>Bot面板✓</>
          </ToggleButton>
          <ToggleButton
            onChange={() =>
              set_app_state(d => { d.showing_panel = (d.showing_panel === "player" ? "" : "player") })
            }
            value={app_state.showing_panel === "player"}
          >
            <>玩家面板</>
            <>玩家面板✓</>
          </ToggleButton>
          <ToggleButton
            onChange={() =>
              set_app_state(d => { d.showing_panel = (d.showing_panel === "world_tuning" ? "" : "world_tuning") })
            }
            value={app_state.showing_panel === "world_tuning"}>
            <>世界微调</>
            <>世界微调✓</>
          </ToggleButton>
        </Combine>
        <Combine>
          <StatusButton
            value={app_state.touchpad}
            items={touch_pad_player_items}
            parse={i => [i.value, i.label]}
            onChange={(v) => set_app_state(d => { d.touchpad = v! })} />
          <ToggleButton
            onChange={() => lfw?.set_cheat(CheatEnum.LF2_NET)}
            value={app_state.cheat_1}>
            <>LF2_NET</>
            <>LF2_NET✓</>
          </ToggleButton>
          <ToggleButton
            onChange={() => lfw?.set_cheat(CheatEnum.HERO_FT)}
            value={app_state.cheat_2}>
            <>HERO_FT</>
            <>HERO_FT✓</>
          </ToggleButton>
          <ToggleButton
            onChange={() => lfw?.set_cheat(CheatEnum.GIM_INK)}
            value={app_state.cheat_3}>
            <>GIM_INK</>
            <>GIM_INK✓</>
          </ToggleButton>
        </Combine>
      </div>
      <Show show={app_state.showing_panel === "player"}>
        {players.map((info, idx) => (
          <PlayerRow
            key={idx}
            lfw={lfw!}
            info={info}
            touch_pad_on={app_state.touchpad === info.id}
            on_click_toggle_touch_pad={() => {
              const is_me = app_state.touchpad === info.id;
              set_app_state(draft => { draft.touchpad = is_me ? "" : info.id })
            }}
          />
        ))}
      </Show>
      <SettingsRows
        lfw={lfw}
        show_stage_settings={app_state.showing_panel === "stage"}
        show_bg_settings={app_state.showing_panel === "bg"}
        show_weapon_settings={app_state.showing_panel === "weapon"}
        show_bot_settings={app_state.showing_panel === "bot"}
        show_world_tuning={app_state.showing_panel === "world_tuning"}
      />
    </div >, pannel_cell, null) : null

  return (
    <>
      <div className={csses.app} ref={set_ele_root} />
      {game_cell_view}
      {pannel_cell_view}
      <DatViewer open={dat_viewer_open} onClose={() => set_dat_viewer_open(false)} />
      <EditorView
        open={editor_open}
        onClose={() => set_editor_open(false)}
        style={{ background: 'black', position: 'fixed', left: 0, top: 0, right: 0, bottom: 0, zIndex: 1 }}
        lfw={lfw} />
      {net_settings_open && lfw && (
        <NetSettings lfw={lfw} on_close={() => set_net_settings_open(false)} />
      )}
      {idea_open && (
        <AnyIdea lfw={lfw} page={ui_id} on_close={() => set_idea_open(false)} />
      )}
    </>
  );
}
function toggle_bit(v: number, b: number): number {
  return v & b ? v ^ b : v | b
}
export default App;
