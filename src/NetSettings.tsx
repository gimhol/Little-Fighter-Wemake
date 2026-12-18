import classNames from "classnames";
import { Fragment, useEffect, useRef, useState } from "react";
import { Ditto, type LFW } from "./LFW";
import type { PlayerInfo } from "./LFW/PlayerInfo";
import { CtrlDevice } from "./LFW/defines/CtrlDevice";
import { GameKey } from "./LFW/defines/GameKey";
import { SyncRenderEnum } from "./LFW/defines/SyncRenderEnum";
import { Defines } from "./LFW/defines/defines";
import { NICKNAME_MAX_LENGTH } from "./LFW/ditto/networking/nickname";
import { useNickname } from "./pages/network/nickname_store";
import csses from "./NetSettings.module.scss";

const PLAYER_IDS = ["1", "2", "3", "4"];
const TOUCHPAD_MODE_ITEMS = [
  "touchpad_mode_off",
  "touchpad_mode_joystick",
  "touchpad_mode_button",
];
const TOUCHPAD_MODE_VALUES = [0, 2, 1];
const KEY_ROWS: GameKey[] = [GameKey.U, GameKey.D, GameKey.L, GameKey.R, GameKey.a, GameKey.j, GameKey.d];
const KEY_I18N: Record<GameKey, string> = {
  [GameKey.U]: "ctrl_settings.key_up",
  [GameKey.D]: "ctrl_settings.key_down",
  [GameKey.L]: "ctrl_settings.key_left",
  [GameKey.R]: "ctrl_settings.key_right",
  [GameKey.a]: "ctrl_settings.key_attack",
  [GameKey.j]: "ctrl_settings.key_jump",
  [GameKey.d]: "ctrl_settings.key_defend",
};

const CTRL_ICON_PATHS = [
  "sprite/CS6.png",
  "sprite/CS2.png",
  "sprite/CS3.png",
  "sprite/CS4.png",
  "sprite/CS5.png",
];
const CTRL_DEVICE_COUNT = CtrlDevice.Gamepad_4 + 1;
const RENDER_RATE_OPTIONS = [
  SyncRenderEnum.Half,
  SyncRenderEnum.Sync,
  SyncRenderEnum.FPS_60,
  SyncRenderEnum.FPS_120,
  SyncRenderEnum.Unlimited,
];
const RENDER_RATE_ITEMS = ["sync_1", "sync_2", "sync_3", "sync_4", "sync_0"];
const LANG_CODES = ["", "zh-hans", "zh-hant", "de", "es", "fr", "hu", "it", "ja", "ko", "nl", "pl", "pt", "ro", "ru"];
const LANG_ITEMS = LANG_CODES.map((v) => (v ? `lang.${v}` : "lang.en"));

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

function set_sync_render(lfw: LFW, v: SyncRenderEnum) {
  lfw.world.settings.sync_render = v;
}

function step_render_resolution(lfw: LFW, current: number, dir: -1 | 1) {
  const list = Defines.render_resolution_presets_within(
    lfw.world.max_render_w,
    lfw.world.max_render_h,
  );
  const next = list[(current + dir + list.length) % list.length];
  lfw.world.apply_render_resolution(next.w, next.h);
}

function toggle_team_outline(lfw: LFW) {
  const { settings } = lfw.world;
  settings.outline_enabled = settings.outline_enabled ? 0 : 1;
}

function toggle_bot_name_visible(lfw: LFW) {
  const { settings } = lfw.world;
  settings.bot_name_visible = settings.bot_name_visible ? 0 : 1;
}

function toggle_reserve_visible(lfw: LFW) {
  const { settings } = lfw.world;
  settings.reserve_visible = settings.reserve_visible ? 0 : 1;
}

function HSlider(props: { value: number; onChange(v: number): void }) {
  const { value, onChange } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, set_dragging] = useState(false);
  const value_from_x = (client_x: number) => {
    const el = ref.current;
    if (!el) return value;
    const r = el.getBoundingClientRect();
    return r.width > 0 ? clamp((client_x - r.x) / r.width, 0, 1) : value;
  };
  const pct = Math.round(clamp(value, 0, 1) * 100);
  return (
    <div
      ref={ref}
      className={classNames(csses.slider, { [csses.dragging]: dragging })}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        set_dragging(true);
        onChange(value_from_x(e.clientX));
      }}
      onPointerMove={(e) => { if (dragging) onChange(value_from_x(e.clientX)); }}
      onPointerUp={() => set_dragging(false)}
      onPointerCancel={() => set_dragging(false)}
      onLostPointerCapture={() => set_dragging(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className={csses.slider_handle} style={{ left: `clamp(22px, ${pct}%, calc(100% - 22px))` }}>{pct}</div>
    </div>
  );
}

function key_text(player: PlayerInfo | undefined, gk: GameKey, second: boolean): string {
  if (!player) return "None";
  const source = second ? player.second_keys : player.keys;
  const kc = source[gk]?.toUpperCase();
  return Defines.SHORT_KEY_CODES[kc] || kc || "None";
}

export function NetSettings(props: { lfw: LFW; on_close(): void }) {
  const { lfw, on_close } = props;
  const [tab, set_tab] = useState<"ctrl" | "misc">("ctrl");
  const [editing, set_editing] = useState<{ pid: string; key: GameKey; second: boolean }>();
  const [ctrl_icons, set_ctrl_icons] = useState<string[]>([]);
  const [stats_visible, set_stats_visible] = useState(false);
  const [, force_update] = useState(0);
  const [nickname, set_nickname] = useNickname();

  useEffect(() => {
    const bump = () => force_update((v) => v + 1);
    const handler = {
      on_key_changed: bump,
      on_second_key_changed: bump,
      on_name_changed: bump,
      on_ctrl_changed: bump,
    };
    const watched: PlayerInfo[] = [];
    for (const pid of PLAYER_IDS) {
      const player = lfw.players.get(pid);
      if (!player) continue;
      watched.push(player);
      player.callbacks.add(handler);
    }
    return () => {
      for (const player of watched) player.callbacks.del(handler);
    };
  }, [lfw]);

  useEffect(() => {
    const bump = () => force_update((v) => v + 1);
    const sounds_handler = {
      on_volume_changed: bump,
      on_bgm_volume_changed: bump,
      on_sound_volume_changed: bump,
      on_bgm_muted_changed: bump,
      on_sound_muted_changed: bump,
    };
    const world_handler = { on_dataset_change: bump, on_settings_change: bump };
    const lfw_handler = {
      on_lang_changed: bump,
      on_broadcast: (msg: string) => {
        if (msg === "stats_visible:1") set_stats_visible(true);
        else if (msg === "stats_visible:0") set_stats_visible(false);
      },
    };
    lfw.sounds.callbacks.add(sounds_handler);
    lfw.world.callbacks.add(world_handler);
    lfw.callbacks.add(lfw_handler);
    lfw.broadcast("stats_visible_get");
    return () => {
      lfw.sounds.callbacks.del(sounds_handler);
      lfw.world.callbacks.del(world_handler);
      lfw.callbacks.del(lfw_handler);
    };
  }, [lfw]);

  useEffect(() => {
    if (!editing) return;
    const { pid, key, second } = editing;
    const on_key_down = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      e.preventDefault();
      e.stopPropagation();
      const k = e.key?.toLowerCase();
      if (k && k !== "escape") {
        const player = lfw.players.get(pid);
        if (player) {
          if (second) player.set_second_key(key, k, true);
          else player.set_key(key, k, true);
          player.save();
        }
      }
      set_editing(void 0);
    };
    const on_pointer_down = (e: PointerEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest(`[data-cell="${pid}:${key}:${second ? 1 : 0}"]`)) return;
      set_editing(void 0);
    };
    window.addEventListener("keydown", on_key_down, true);
    window.addEventListener("pointerdown", on_pointer_down, true);
    return () => {
      window.removeEventListener("keydown", on_key_down, true);
      window.removeEventListener("pointerdown", on_pointer_down, true);
    };
  }, [editing, lfw]);

  useEffect(() => {
    let alive = true;
    Promise.all(
      CTRL_ICON_PATHS.map((path) =>
        lfw.resources.import_resource(path, false).then((r) => r.data).catch(() => "")
      )
    ).then((urls) => { if (alive) set_ctrl_icons(urls); });
    return () => { alive = false; };
  }, [lfw]);

  const cycle_ctrl = (pid: string, dir: -1 | 1) => {
    const player = lfw.players.get(pid);
    if (!player) return;
    const ctrl = (((player.ctrl + dir) % CTRL_DEVICE_COUNT) + CTRL_DEVICE_COUNT) % CTRL_DEVICE_COUNT as CtrlDevice;
    player.set_ctrl(ctrl, true).save();
  };
  const step_touchpad_mode = (dir: -1 | 1) => {
    const settings = lfw.world.settings;
    const index = Math.max(0, TOUCHPAD_MODE_VALUES.indexOf(settings.touchpad_type));
    const next = (index + dir + TOUCHPAD_MODE_VALUES.length) % TOUCHPAD_MODE_VALUES.length;
    const mode = TOUCHPAD_MODE_VALUES[next];
    settings.touchpad_type = mode;
    if (mode && (!settings.touchpad_player || !lfw.players.has(settings.touchpad_player))) {
      const first = lfw.players.keys().next().value;
      if (first) settings.touchpad_player = first;
    }
  };
  const step_touchpad_player = (dir: -1 | 1) => {
    const settings = lfw.world.settings;
    const index = Math.max(0, PLAYER_IDS.indexOf(settings.touchpad_player));
    const next = (index + dir + PLAYER_IDS.length) % PLAYER_IDS.length;
    settings.touchpad_player = PLAYER_IDS[next];
  };

  const lang_index = Math.max(0, LANG_CODES.indexOf(lfw.canonical_lang()));
  const touchpad_mode_index = Math.max(0, TOUCHPAD_MODE_VALUES.indexOf(lfw.world.settings.touchpad_type));
  const touchpad_player_index = Math.max(0, PLAYER_IDS.indexOf(lfw.world.settings.touchpad_player));
  const render_index = Math.max(0, RENDER_RATE_OPTIONS.indexOf(lfw.world.settings.sync_render));
  const resolution_presets = Defines.render_resolution_presets_within(
    lfw.world.max_render_w,
    lfw.world.max_render_h,
  );
  const resolution_index = Math.max(0, resolution_presets.findIndex(
    (v) => v.w === lfw.world.settings.render_w && v.h === lfw.world.settings.render_h,
  ));
  const conn = Ditto.Networking;
  const owner = !conn.room || conn.room.owner?.id === conn.client?.id;

  const step_lang = (dir: -1 | 1) =>
    lfw.set_lang(LANG_CODES[(lang_index + dir + LANG_CODES.length) % LANG_CODES.length]);
  const step_render = (dir: -1 | 1) => {
    set_sync_render(
      lfw,
      RENDER_RATE_OPTIONS[(render_index + dir + RENDER_RATE_OPTIONS.length) % RENDER_RATE_OPTIONS.length]
    );
  };
  const step_resolution = (dir: -1 | 1) => {
    step_render_resolution(lfw, resolution_index, dir);
  };

  const render_key_rows = (second: boolean) => KEY_ROWS.map((gk) => (
    <Fragment key={`${second ? "second" : "primary"}:${gk}`}>
      <div className={csses.label}>{lfw.t(KEY_I18N[gk])}</div>
      {PLAYER_IDS.map((pid) => {
        const player = lfw.players.get(pid);
        const text = key_text(player, gk, second);
        const is_editing = editing?.pid === pid && editing?.key === gk && editing?.second === second;
        return (
          <div
            key={pid}
            data-cell={`${pid}:${gk}:${second ? 1 : 0}`}
            className={classNames(csses.cell, {
              [csses.editing]: is_editing,
              [csses.empty]: text === "None",
            })}
            onClick={() =>
              set_editing((cur) =>
                cur?.pid === pid && cur?.key === gk && cur?.second === second
                  ? void 0
                  : { pid, key: gk, second }
              )
            }
          >
            <span className={csses.cell_text}>{text}</span>
            {text !== "None" ? (
              <button
                type="button"
                className={csses.clear}
                aria-label="clear"
                onClick={(e) => {
                  e.stopPropagation();
                  const player = lfw.players.get(pid);
                  if (!player) return;
                  if (second) player.set_second_key(gk, "", true);
                  else player.set_key(gk, "", true);
                  player.save();
                  set_editing(void 0);
                }}
              >
                ×
              </button>
            ) : null}
          </div>
        );
      })}
    </Fragment>
  ));

  return (
    <div className={csses.mask} onClick={on_close}>
      <div className={csses.panel} onClick={(e) => e.stopPropagation()}>
        <div className={csses.tabs}>
          <button
            className={classNames(csses.tab, { [csses.active]: tab === "ctrl" })}
            onClick={() => { set_tab("ctrl"); set_editing(void 0); }}
          >
            {lfw.t("ctrl_settings")}
          </button>
          <button
            className={classNames(csses.tab, { [csses.active]: tab === "misc" })}
            onClick={() => { set_tab("misc"); set_editing(void 0); }}
          >
            {lfw.t("misc_settings")}
          </button>
          <button className={csses.close} onClick={on_close}>✕</button>
        </div>
        {tab === "ctrl" && (
        <div className={csses.grid}>
          <div />
          {PLAYER_IDS.map((pid) => {
            const player = lfw.players.get(pid);
            return (
              <input
                key={pid}
                className={classNames(csses.name_input, csses.player_name_input)}
                defaultValue={player?.name ?? pid}
                maxLength={10}
                onBlur={(e) => lfw.players.get(pid)?.set_name(e.target.value, true).save()}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") e.currentTarget.blur();
                  else if (e.key === "Escape") {
                    e.currentTarget.value = lfw.players.get(pid)?.name ?? pid;
                    e.currentTarget.blur();
                  }
                }}
                onKeyUp={(e) => e.stopPropagation()}
              />
            );
          })}
          <div className={csses.label} />
          {PLAYER_IDS.map((pid) => {
            const player = lfw.players.get(pid);
            const ctrl = player?.ctrl ?? CtrlDevice.Keyboard;
            const icon = ctrl_icons[ctrl];
            return (
              <div
                key={pid}
                className={csses.ctrl_cell}
                onClick={() => cycle_ctrl(pid, 1)}
                onContextMenu={(e) => { e.preventDefault(); cycle_ctrl(pid, -1); }}
              >
                {icon ? <img className={csses.ctrl_icon} src={icon} draggable={false} /> : null}
              </div>
            );
          })}
          <div className={csses.section_label}>{lfw.t("ctrl_settings.key_primary")}</div>
          {render_key_rows(false)}
          <div className={csses.section_label}>{lfw.t("ctrl_settings.key_second")}</div>
          {render_key_rows(true)}
        </div>
        )}
        {tab === "misc" && (
        <>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("nickname")}</div>
            <input
              className={classNames(csses.name_input, csses.misc_input)}
              value={nickname}
              maxLength={NICKNAME_MAX_LENGTH}
              onChange={(e) => set_nickname(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              onKeyUp={(e) => e.stopPropagation()}
            />
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("language")}</div>
            <div className={csses.switcher}>
              <button className={csses.arrow} onClick={() => step_lang(-1)}>◀</button>
              <div className={csses.switcher_label}>{lfw.t(LANG_ITEMS[lang_index])}</div>
              <button className={csses.arrow} onClick={() => step_lang(1)}>▶</button>
            </div>
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("touchpad_mode")}</div>
            <div className={csses.switcher}>
              <button className={csses.arrow} onClick={() => step_touchpad_mode(-1)}>◀</button>
              <div className={csses.switcher_label}>
                {lfw.t(TOUCHPAD_MODE_ITEMS[touchpad_mode_index])}
              </div>
              <button className={csses.arrow} onClick={() => step_touchpad_mode(1)}>▶</button>
            </div>
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("touchpad_player")}</div>
            <div className={csses.switcher}>
              <button className={csses.arrow} onClick={() => step_touchpad_player(-1)}>◀</button>
              <div className={csses.switcher_label}>
                {PLAYER_IDS[touchpad_player_index]}P
              </div>
              <button className={csses.arrow} onClick={() => step_touchpad_player(1)}>▶</button>
            </div>
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("main_volume")}</div>
            <HSlider value={lfw.sounds.volume()} onChange={(v) => lfw.sounds.set_volume(v)} />
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("bgm")}</div>
            <div className={csses.toggle_cell} onClick={() => lfw.sounds.set_bgm_muted(!lfw.sounds.bgm_muted())}>
              {lfw.t(lfw.sounds.bgm_muted() ? "disable" : "enable")}
            </div>
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("bgm_volume")}</div>
            <HSlider value={lfw.sounds.bgm_volume()} onChange={(v) => lfw.sounds.set_bgm_volume(v)} />
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("sfx")}</div>
            <div className={csses.toggle_cell} onClick={() => lfw.sounds.set_sound_muted(!lfw.sounds.sound_muted())}>
              {lfw.t(lfw.sounds.sound_muted() ? "disable" : "enable")}
            </div>
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("sfx_volume")}</div>
            <HSlider value={lfw.sounds.sound_volume()} onChange={(v) => lfw.sounds.set_sound_volume(v)} />
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("team_outline")}</div>
            <div
              className={csses.toggle_cell}
              onClick={() => toggle_team_outline(lfw)}
            >
              {lfw.t(lfw.world.settings.outline_enabled ? "enable" : "disable")}
            </div>
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("bot_name_visible")}</div>
            <div
              className={csses.toggle_cell}
              onClick={() => toggle_bot_name_visible(lfw)}
            >
              {lfw.t(lfw.world.settings.bot_name_visible ? "enable" : "disable")}
            </div>
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("reserve_visible")}</div>
            <div
              className={csses.toggle_cell}
              onClick={() => toggle_reserve_visible(lfw)}
            >
              {lfw.t(lfw.world.settings.reserve_visible ? "enable" : "disable")}
            </div>
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("render_fps")}</div>
            <div className={csses.switcher}>
              <button className={csses.arrow} onClick={() => step_render(-1)}>◀</button>
              <div className={csses.switcher_label}>{lfw.t(RENDER_RATE_ITEMS[render_index])}</div>
              <button className={csses.arrow} onClick={() => step_render(1)}>▶</button>
            </div>
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("render_resolution")}</div>
            <div className={csses.switcher}>
              <button className={csses.arrow} onClick={() => step_resolution(-1)}>◀</button>
              <div className={csses.switcher_label}>
                {lfw.t(resolution_presets[resolution_index].label)}
              </div>
              <button className={csses.arrow} onClick={() => step_resolution(1)}>▶</button>
            </div>
          </div>
          <div className={csses.misc_row}>
            <div className={csses.misc_label}>{lfw.t("stats_visible")}</div>
            <div
              className={csses.toggle_cell}
              onClick={() => lfw.broadcast("stats_visible_set:" + (stats_visible ? 0 : 1))}
            >
              {lfw.t(stats_visible ? "enable" : "disable")}
            </div>
          </div>
        </>
        )}
      </div>
    </div>
  );
}
