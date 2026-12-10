import { CMD } from "../defines/CMD";
import { team_of } from "../defines/TeamEnum";
import { is_fighter } from "../entity";
import { CMDS } from "./CMDS";

const help = `Usage: KILL <entity_id> ... | KILL --team=<team>

Kill entities, sets hp to 0 (triggers death flow) / 击杀实体（hp=0，触发死亡流程）

Options:
  --team=<team>   kill all fighters of a team / 击杀该队全部 fighter`;

CMDS.register(CMD.KILL, help, (ctx) => {
  const team = ctx.str_arg('--team');
  if (team) {
    const team_id = team_of(team);
    for (const e of ctx.world.entities)
      if (is_fighter(e) && e.team === team_id) e.hp = 0;
    return;
  }
  for (const token of ctx.words.slice(1)) {
    if (!token || token.startsWith('--')) continue;
    const id = Number(token);
    if (!Number.isFinite(id)) continue;
    const e = ctx.world.find_entity(id);
    if (!e) continue;
    e.hp = 0;
  }
})
