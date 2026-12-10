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

export function team_of(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') return raw;
  if (raw == null || raw === '') return TeamEnum.Independent;
  const n = Number(raw);
  if (Number.isInteger(n) && n >= TeamEnum.Team_1 && n <= TeamEnum.Team_8) return n;
  return TeamEnum.Independent;
}

export const T_E = TeamEnum;
export type T_E = TeamEnum;
export const TE = TeamEnum;
export type TE = TeamEnum;
