import { CMD } from "@/LFW/defines/CMD";
import { CtrlDevice } from "@/LFW/defines/CtrlDevice";
import type { LFW } from "../LFW";
import { Callbacks } from "../LFW/base/Callbacks";
import type { NoEmitCallbacks } from "../LFW/base/NoEmitCallbacks";
import type { IKeyboard } from "../LFW/ditto/keyboard/IKeyboard";
import type { IKeyboardCallback } from "../LFW/ditto/keyboard/IKeyboardCallback";
import type { IKeyEvent } from "../LFW/ditto/keyboard/IKeyEvent";
import { is_editing_element } from "../Utils/is_editing_element";

class __KeyEvent implements IKeyEvent {
  readonly times: number;
  readonly key: string;
  readonly native: KeyboardEvent | undefined;
  readonly pressed: boolean;
  readonly force: number;
  readonly device_type: 'keyboard' | 'controller' | 'touch';
  constructor(
    key: string,
    pressed: boolean,
    device_type: 'keyboard' | 'controller' | 'touch',
    times: number = 0,
    force: number = 1,
    e: KeyboardEvent | undefined = void 0
  ) {
    this.key = key;
    this.device_type = device_type;
    this.pressed = pressed;
    this.times = times;
    this.force = force;
    this.native = e;

  }
  stopImmediatePropagation = () => this.native?.stopImmediatePropagation();
  stopPropagation = () => this.native?.stopPropagation();
  preventDefault = () => this.native?.preventDefault();
  interrupt = () => {
    this.stopImmediatePropagation()
    this.stopPropagation()
    this.preventDefault()
  }
}
export type __IKeyboardCallback = IKeyboardCallback
export class __Keyboard implements IKeyboard {
  static TAG = '__Keyboard';
  enabled: boolean = true;
  protected _callback = new Callbacks<__IKeyboardCallback>();
  protected _times_map = new Map<string, number>();
  protected lfw: LFW;
  protected _axe_dead_zone = 0.12;
  protected _axe_live_zone = 0.22;
  get callback(): NoEmitCallbacks<__IKeyboardCallback> {
    return this._callback;
  }
  protected _on_key_down = (e: KeyboardEvent) => {
    if (!this.enabled) return;
    if (is_editing_element(e.target)) return;
    const key_code = e.key?.toLowerCase() || "";
    if (key_code === "tab") e.preventDefault();
    this.key_down(key_code, 'keyboard', e)
  };

  protected _on_key_up = (e: KeyboardEvent) => {
    if (!this.enabled) return;
    const key_code = e.key?.toLowerCase() || "";
    if (is_editing_element(e.target) && !this._times_map.has(key_code)) return;
    this.key_up(key_code, 'keyboard', e)
  };

  protected _on_focus_in = (e: FocusEvent) => {
    if (!is_editing_element(e.target)) return;
    this.release_all_keys();
  };
  release_all_keys() {
    if (!this._times_map.size) return;
    for (const key_code of [...this._times_map.keys()])
      this.key_up(key_code, 'keyboard');
  }
  key_down(key_code: string, gamepad: 'controller' | 'keyboard' | 'touch', e?: KeyboardEvent, force: number = 1) {
    const times = this._times_map.get(key_code) ?? -1;
    this._times_map.set(key_code, times + 1);
    this._callback.call("on_key_down", new __KeyEvent(key_code, true, gamepad, times + 1, force, e));
  };
  key_up(key_code: string, gamepad: 'controller' | 'keyboard' | 'touch', e?: KeyboardEvent) {
    this._times_map.delete(key_code);
    this._callback.call("on_key_up", new __KeyEvent(key_code, false, gamepad, 0, 0, e));
  };
  key_force(key_code: string, gamepad: 'controller' | 'keyboard' | 'touch', force: number) {
    const times = this._times_map.get(key_code);
    if (times === undefined) return;
    this._callback.call("on_key_force", new __KeyEvent(key_code, true, gamepad, times, force));
  };
  protected gamepads: (Gamepad | null)[] = [];
  protected gamepad_timer?: ReturnType<typeof setInterval>;
  protected gamepad_buttons = new Map<string, 0 | 1>();
  protected gamepad_button_forces = new Map<string, number>();

  constructor(lfw: LFW) {
    this.lfw = lfw;
    window.addEventListener("keydown", this._on_key_down);
    window.addEventListener("keyup", this._on_key_up);
    window.addEventListener("focusin", this._on_focus_in);
    this.gamepad_timer = setInterval(this.scan_gamepad_buttons.bind(this), 1000 / 60)
  }

  protected is_gamepad_in_use(index: number): boolean {
    const device = CtrlDevice.Gamepad_1 + index;
    if (device > CtrlDevice.Gamepad_4) return false;
    const prefix = `${index + 1}: `;
    for (const [, player] of this.lfw.players) {
      if (!player.mine) continue;
      if (player.ctrl === device) return true;
      if (Object.values(player.keys).some((key) => key?.startsWith(prefix))) return true;
    }
    return false;
  }

  private is_gp_btn_pressed(index: number, key: GPBtnCode, dpad: number = 0): boolean {
    return this.gamepad_buttons.get(`${index + 1}: ${GPBtnName[key]}${dpad}`) === 1;
  }

  private axis_state(index: number, key: GPBtnCode, value: number): 0 | 1 {
    if (value <= this._axe_dead_zone) return 0;
    if (value >= this._axe_live_zone) return 1;
    return this.is_gp_btn_pressed(index, key, 1) ? 1 : 0;
  }

  private axis_force(value: number): number {
    if (value <= this._axe_dead_zone) return 0;
    return Math.min(1, (value - this._axe_dead_zone) / (1 - this._axe_dead_zone));
  }
  protected scan_gamepad_buttons() {
    const gamepads = this.gamepads = navigator.getGamepads()
    if (!gamepads?.length) return;

    for (let i = 0; i < gamepads.length; i++) {
      const gamepad = gamepads[i];
      if (!gamepad) continue;
      const { buttons, index } = gamepad;
      if (buttons?.length) for (let i = 0; i < buttons.length; i++) {
        const btn = buttons[i];
        const btn_code = i as GPBtnCode
        const pressed = btn.pressed || btn.touched || btn.value >= 0.3;
        const force = pressed ? Math.min(1, btn.value > 0 ? btn.value : 1) : 0;
        const changed = this.update_gp_btn(index, btn_code, pressed ? 1 : 0, 0, force)
        if (!changed) continue;
        if (!pressed) continue;
        switch (btn_code) {
          case GPBtnCode.Start: if (this.is_gamepad_in_use(index)) this.lfw.push_cmd(CMD.F1); break;
          case GPBtnCode.Back: if (this.is_gamepad_in_use(index)) this.lfw.push_cmd(CMD.F4); break;
        }
      }

      const [ax, ay] = gamepad.axes || [0, 0];
      const right = this.axis_state(index, GPBtnCode.Right, ax);
      const left = this.axis_state(index, GPBtnCode.Left, -ax);
      const down = this.axis_state(index, GPBtnCode.Down, ay);
      const up = this.axis_state(index, GPBtnCode.Up, -ay);
      this.update_gp_btn(index, GPBtnCode.Right, right, 1, right ? this.axis_force(ax) : 0)
      this.update_gp_btn(index, GPBtnCode.Left, left, 1, left ? this.axis_force(-ax) : 0)
      this.update_gp_btn(index, GPBtnCode.Down, down, 1, down ? this.axis_force(ay) : 0)
      this.update_gp_btn(index, GPBtnCode.Up, up, 1, up ? this.axis_force(-ay) : 0)
    }
  }
  update_gp_btn(index: number, key: GPBtnCode, pressed: 0 | 1, dpad: number = 0, force: number = 1): boolean {
    const btn_name = GPBtnName[key]
    const key_code = `${index + 1}: ${btn_name}`;
    const id = key_code + dpad;
    const last_force = this.gamepad_button_forces.get(id) ?? 0;
    if (this.gamepad_buttons.get(id) === pressed) {
      if (pressed && Math.abs(last_force - force) > 0.01) {
        this.gamepad_button_forces.set(id, force);
        this.key_force(key_code, 'controller', force);
      }
      return false;
    }
    this.gamepad_buttons.set(id, pressed);
    this.gamepad_button_forces.set(id, pressed ? force : 0);
    if (pressed)
      this.key_down(key_code, 'controller', undefined, force)
    else
      this.key_up(key_code, 'controller');
    return true;
  }
  dispose() {
    window.removeEventListener("keydown", this._on_key_down);
    window.removeEventListener("keyup", this._on_key_up);
    window.removeEventListener("focusin", this._on_focus_in);
    this._callback.clear()
    clearInterval(this.gamepad_timer)
  }
}

enum GPBtnCode {
  A = 0,
  B = 1,
  X = 2,
  Y = 3,
  LB = 4,
  RB = 5,
  LT = 6,
  RT = 7,
  Back = 8,
  Start = 9,
  LS = 10,
  RS = 11,
  Up = 12,
  Down = 13,
  Left = 14,
  Right = 15,
}
const GPBtnName: Record<GPBtnCode, string> = {
  [GPBtnCode.A]: 'A',
  [GPBtnCode.B]: 'B',
  [GPBtnCode.X]: 'X',
  [GPBtnCode.Y]: 'Y',
  [GPBtnCode.LB]: 'LB',
  [GPBtnCode.RB]: 'RB',
  [GPBtnCode.LT]: 'LT',
  [GPBtnCode.RT]: 'RT',
  [GPBtnCode.Back]: 'Back',
  [GPBtnCode.Start]: 'Start',
  [GPBtnCode.LS]: 'LS',
  [GPBtnCode.RS]: 'RS',
  [GPBtnCode.Up]: 'Up',
  [GPBtnCode.Down]: 'Down',
  [GPBtnCode.Left]: 'Left',
  [GPBtnCode.Right]: 'Right',
}