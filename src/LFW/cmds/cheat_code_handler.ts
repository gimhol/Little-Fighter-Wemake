import { is_cheat_type } from "../defines/CheatType";
import { Defines } from "../defines/defines";
import type { CMDS } from "./CMDS";

export const cheat_code_handler = (ctx: CMDS) => {
  const cmd = ctx.str(0);
  if (!is_cheat_type(cmd)) return;
  const prev = ctx.world.dataset[cmd];
  const enabled = ctx.num(1) ? 1 : 0;
  if (prev == enabled) return;
  const { lfw, dataset } = ctx.world;
  lfw.cheat_applying = true;
  try {
    dataset[cmd] = enabled;
  } finally {
    lfw.cheat_applying = false;
  }
  const cheat = Defines.CheatInfos.get(cmd)
  if (!cheat) return;
  if (cheat.sound) lfw.sounds.play_with_load(cheat.sound);
  lfw.callbacks.call("on_cheat_changed", cmd, !!enabled);
}
