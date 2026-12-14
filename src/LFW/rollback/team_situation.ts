import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";
import type { ITeamSituation } from "../World";

export function team_situation_write(w: ByteWriter, s: ITeamSituation): void {
  w.f64(s.team);
  w.f64(s.hp_max);
  w.f64(s.hp_r);
  w.f64(s.hp);
  w.f64(s.alives);
  w.f64(s.reserve);
}

export function team_situation_read(r: ByteReader): ITeamSituation {
  return {
    team: r.f64(),
    hp_max: r.f64(),
    hp_r: r.f64(),
    hp: r.f64(),
    alives: r.f64(),
    reserve: r.f64(),
  };
}
