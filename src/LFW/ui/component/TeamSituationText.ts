import { get_team_text_color } from "../../base/get_team_text_color";
import { TeamEnum } from "../../defines/TeamEnum";
import type { Stage } from "../../stage";
import { floor, max } from '../../utils/math/base';
import { UIComponent } from "./UIComponent";

export class TeamSituationText extends UIComponent {
  static override readonly TAGS: string[] = ["TeamSituationText"]

  private _team: number | null = null;
  private _dynamic_team = false;
  /** 队伍色随数据变化；字号、描边等静态样式在 UI 文件里 */
  private _team_color: string = 'white';
  private _text: string = ' ';
  private _color?: string;
  override on_start(): void {
    super.on_start?.();
    this._team = this.num(0);
    this._dynamic_team = this._team === null;
    if (this._team !== null) {
      this.set_team(this._team)
    } else {
      this.world.callbacks.add(this)
      this.on_stage_change(this.world.stage)
    }
  }
  override on_stop(): void {
    if (this._dynamic_team) {
      this.world.callbacks.del(this)
      this._dynamic_team = false;
    }
  }
  set_team(team: number) {
    this._team = team;
    this._team_color = get_team_text_color(team, get_team_text_color(TeamEnum.Team_2))
    this.rr();
  }
  on_stage_change(curr: Stage) {
    this.set_team(curr.team)
  }

  override on_resume(): void {
    this.rr();
  }

  override update(dt: number): void {
    void dt;
    if (this.world.game_time % 30 === 0) this.rr();
  }

  private rr() {
    if (this._team === null) return;
    const situation = this.world.team_situations.get(this._team);
    const alives = situation?.alives ?? 0;
    const hp = situation?.hp ?? 0;
    const reserve = situation?.reserve ?? 0;
    let text = `Man: ${alives} HP: ${max(0, floor(hp))}`;
    if (reserve) text += ` Reserve: ${reserve}`;
    if (this._text == text && this._color === this._team_color) return;
    this._text = text;
    this._color = this._team_color;
    this.node.style.fill_style = this._team_color;
    this.node.set_text(text);
  }
}
