export interface IBaseZipInfo {
  title: string;
  version: number;
  description: string;
  author: string;
}
export interface IGameZipInfo extends IBaseZipInfo {
  type: "FULL";
  paths: string[];
}
export interface IPrelZipInfo extends IBaseZipInfo {
  type: "PREL";
}
export interface IDataZipInfo extends IBaseZipInfo {
  type: "DATA";
}
export type IAnyZipInfo = IGameZipInfo | IPrelZipInfo | IDataZipInfo;

export const GAME_ZIP_INFO: Readonly<IGameZipInfo> = {
  type: "FULL",
  version: 0,
  title: "Legacy Flame War Origin Full Game",
  description: "Legacy Flame War Origin Full Game Zip",
  author: "Gim",
  paths: ["prel.zip.json", "data.zip.json"],
}