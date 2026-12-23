export enum TeamEnum {
  Independent = 0,
  Team_1 = 1,
  Team_2 = 2,
  Team_3 = 3,
  Team_4 = 4,
  Team_5 = 5,
  Team_6 = 6,
  Team_7 = 7,
  Team_8 = 8
}
export const TeamEnumDescriptions: Record<TeamEnum, string> = {
  [TeamEnum.Independent]: "",
  [TeamEnum.Team_1]: "",
  [TeamEnum.Team_2]: "",
  [TeamEnum.Team_3]: "",
  [TeamEnum.Team_4]: "",
  [TeamEnum.Team_5]: "",
  [TeamEnum.Team_6]: "",
  [TeamEnum.Team_7]: "",
  [TeamEnum.Team_8]: "",
}
export const is_independent = (team: number) => team <= 0;
export const T_E = TeamEnum;
export type T_E = TeamEnum;
export const TE = TeamEnum;
export type TE = TeamEnum;

export interface ITeamInfo {
  i18n: string;
  txt_color: string;
  txt_outline_color: string;
  outline_color?: number;
}
export interface ITeamInfoMap {
  [TE.Independent]: ITeamInfo;
  [TE.Team_1]: ITeamInfo;
  [TE.Team_2]: ITeamInfo;
  [TE.Team_3]: ITeamInfo;
  [TE.Team_4]: ITeamInfo;
  [x: string | number]: ITeamInfo | undefined;
}
export const TeamInfoMap: ITeamInfoMap = {
  [TE.Independent]: {
    i18n: "Independent",
    txt_color: "#ffffff",
    txt_outline_color: "#000000",
  },
  [TE.Team_1]: {
    i18n: "Team_1",
    txt_color: "#4f9bff",
    txt_outline_color: "#001e46",
    outline_color: 0x4f9bff,
  },
  [TE.Team_2]: {
    i18n: "Team_2",
    txt_color: "#ff4f4f",
    txt_outline_color: "#460000",
    outline_color: 0xff4f4f,
  },
  [TE.Team_3]: {
    i18n: "Team_3",
    txt_color: "#3cad0f",
    txt_outline_color: "#154103",
    outline_color: 0x3cad0f,
  },
  [TE.Team_4]: {
    i18n: "Team_4",
    txt_color: "#ffd34c",
    txt_outline_color: "#573100",
    outline_color: 0xffd34c,
  },
  [TE.Team_5]: {
    i18n: "Team_5",
    txt_color: "#ff00bf",
    txt_outline_color: "#2b0020",
    outline_color: 0xff5cd6,
  },
  [TE.Team_6]: {
    i18n: "Team_6",
    txt_color: "#00ffff",
    txt_outline_color: "#003131",
    outline_color: 0x00ffff,
  },
  [TE.Team_7]: {
    i18n: "Team_7",
    txt_color: "#000000",
    txt_outline_color: "#ff0000",
    outline_color: 0x300000,
  },
  [TE.Team_8]: {
    i18n: "Team_8",
    txt_color: "#000000",
    txt_outline_color: "#ffffff",
    outline_color: 0xffffff,
  },
};


export function get_team_info(team: number, fallback: ITeamInfo = TeamInfoMap[TE.Independent]): ITeamInfo {
  return TeamInfoMap[team] ?? fallback;
}
export function get_team_outline_color(team: number): string {
  return get_team_info(team).txt_outline_color;
}
export function get_team_text_color(team: number): string {
  return get_team_info(team).txt_color;
}
