import { CMD } from "../defines/CMD";
import { CMDS } from "./CMDS";

const help = `Usage: DESPAWN <entity_id> ...

Remove entities directly by id / 按 id 直接移除实体`;

CMDS.register(CMD.DESPAWN, help, (c) => {
  for (const token of c.words.slice(1)) {
    if (!token || token.startsWith('--')) continue;
    const id = Number(token);
    if (!Number.isFinite(id)) continue;
    const e = c.world.find_entity(id);
    if (!e) continue;
    c.world.del_entity(e)
  }
})
