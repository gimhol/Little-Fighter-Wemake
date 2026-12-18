import { round_float as rf } from './utils';
import type { ByteReader } from './utils/ByteReader';
import type { ByteWriter } from './utils/ByteWriter';
export interface ITeamMember {
  team: number;
  hp_max: number;
  hp_r: number;
  hp: number;
  reserve: number;
}
export interface ITeamSituation {
  team: number;
  hp_max: number;
  hp_r: number;
  hp: number;
  reserve: number;
  alives: number;
}
export class TeamSituation implements ITeamSituation {
  team: number = 0;
  hp_max: number = 0;
  hp_r: number = 0;
  hp: number = 0;
  reserve: number = 0;

  alives: number = 0;

  static write(w: ByteWriter, v: TeamSituation): void {
    v.write(w);
  }
  static read(w: ByteReader, v: TeamSituation): void {
    v.read(w);
  }
  static read2(w: ByteReader): TeamSituation {
    const v = new TeamSituation();
    v.read(w);
    return v;
  }
  static create(o: ITeamSituation): TeamSituation {
    return new TeamSituation().copy(o)
  }
  copy(o: Partial<ITeamSituation>): this {
    if (typeof o.team == 'number') this.team = o.team;
    if (typeof o.hp_max == 'number') this.hp_max = o.hp_max;
    if (typeof o.hp_r == 'number') this.hp_r = o.hp_r;
    if (typeof o.hp == 'number') this.hp = o.hp;
    if (typeof o.alives == 'number') this.alives = o.alives;
    if (typeof o.reserve == 'number') this.reserve = o.reserve;
    return this;
  }
  add(e: ITeamMember): void {
    const { hp, hp_max, hp_r, reserve } = e;
    this.hp_max = rf(this.hp_max + hp_max);
    this.hp_r = rf(this.hp_r + hp_r);
    this.hp = rf(this.hp + hp);
    this.reserve = rf(this.reserve + reserve);
    if (rf(hp) > 0) this.alives += 1;
  }
  write(w: ByteWriter): void {
    w.f64(this.team);
    w.f64(this.hp_max);
    w.f64(this.hp_r);
    w.f64(this.hp);
    w.f64(this.alives);
    w.f64(this.reserve);
  }
  read(r: ByteReader): void {
    this.team = r.f64();
    this.hp_max = r.f64();
    this.hp_r = r.f64();
    this.hp = r.f64();
    this.alives = r.f64();
    this.reserve = r.f64();
  }

}
