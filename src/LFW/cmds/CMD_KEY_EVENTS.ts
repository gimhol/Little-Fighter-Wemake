import { CMD, type GK } from "../defines";
import { Ditto } from "../ditto/Instance";
import { is_human_ctrl } from "../entity/type_check";
import { LFWKeyEvent } from "../ui/LFWKeyEvent";
import { CMDS } from "./CMDS";

const help = `Usage: KEY_EVENT --p=<player_id> --s=<0|1|2> --c=<key_code> --n=<game_key> [--f=<0..1>]

Replay one local keyboard event: 
the UI layers see it first 
(from the top layer down, the first enabled one takes it; pages declaring no key input are skipped), 
then every mounted key state gets it, 
and finally it reaches the given player's human controller 
(skipped while the stage disables control) 

重放一次本地键盘事件：先自顶向下派发给 UI 层
（第一个未禁用的层生效，不接收按键的页跳过），
再派发给所有已挂载的按键状态，
最后交给该玩家的真人控制器
（关卡禁用操作时跳过）

Options:
  --p    player id (required) / 玩家 id（必填）
  --s    1 = pressed, 2 = update force, anything else is a release / 1 为按下，2 为更新力度，其余值算抬起
  --c    lowercase "KeyboardEvent.key", e.g. "a" / "arrowleft" (required) / 键名，取 "KeyboardEvent.key" 并小写（必填）
  --n    game key, one of L/R/U/D/a/j/d/s/h (required) / 游戏键名，L/R/U/D/a/j/d/s/h 之一（必填）
  --f    force, 0..1 (default 1 when pressed) / 力度，0~1，按下时默认 1
  --i sender client id`;

export function resolve_player_id(from: string | undefined, player_id: string): string {
  return from ? `${from}#${player_id}` : player_id;
}

CMDS.register(CMD.KEY_EVENT, help, (c) => {
  const pid      /**/ = c.str_arg('--p')
  const from     /**/ = c.str_arg('--i')
  const state    /**/ = c.num_arg('--s')
  const key_code /**/ = c.str_arg('--c')
  const key_name /**/ = c.str_arg('--n')

  if (typeof pid != 'string') {
    return Ditto.warn(`KEY_EVENT failed, '--p' player id must be a string, got: ${c.cmd}`)
  }
  if (typeof key_code != 'string') {
    return Ditto.warn(`KEY_EVENT failed, '--c' key code must be a string, got: ${c.cmd}`)
  }
  if (typeof key_name != 'string') {
    return Ditto.warn(`KEY_EVENT failed, '--n' game key must be a string, got: ${c.cmd}`)
  }
  const pressed = state == 1;
  const raw_force = c.num_arg('--f');
  const force = Number.isFinite(raw_force)
    ? Math.min(1, Math.max(0, raw_force!))
    : (pressed ? 1 : 0);
  const { lfw: { layers, world, mounted_keys } } = c.world
  const e = new LFWKeyEvent(resolve_player_id(from, pid), pressed, key_name as GK, key_code, force)
  const gk = e.game_key;

  if (state == 2) {
    if (world.stage.control_disabled) return;
    for (let i = 0; i < mounted_keys.length; i++) {
      mounted_keys[i][gk].set_force(force);
    }
    const fighter = world.puppets.get(e.player)
    if (!fighter || !is_human_ctrl(fighter.ctrl)) return;
    fighter.ctrl.set_force(e.game_key, force);
    return;
  }

  for (let i = layers.length - 1; i >= 0; i--) {
    const ui = layers.at(i)?.ui;
    if (!ui || ui.disabled || ui.ignore_key) continue;
    if (e.pressed) ui.on_key_down(e)
    else ui.on_key_up(e)
    break;
  }

  for (let i = 0; i < mounted_keys.length; i++) {
    const ks = mounted_keys[i];
    if (e.pressed) {
      ks[gk].hit(void 0, force);
    } else {
      ks[gk].end();
    }
  }

  // WTF.
  if (world.stage.control_disabled) return;
  const fighter = world.puppets.get(e.player)
  if (!fighter) return;
  const { ctrl } = fighter
  if (!is_human_ctrl(ctrl)) return;

  if (e.pressed) ctrl.start_with_force(force, gk)
  else ctrl.end(gk)
})
