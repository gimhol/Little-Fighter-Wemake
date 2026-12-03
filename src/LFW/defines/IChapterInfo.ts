import { todo, fields, str } from "../fields";
import { make_schema } from "../utils/schema";
import { Schema_IStageInfo, type IStageInfo } from "./IStageInfo";

/**
 * 章信息
 *
 * 一个章节包含若干关卡。`IStageInfo.chapter` 的值与本类型的 `id` 对应。
 */
export interface IChapterInfo {
  /**
   * 章ID
   *
   * @type {string}
   * @memberof IChapterInfo
   */
  id?: string;

  /**
   * 章名称
   *
   * @type {string}
   * @memberof IChapterInfo
   */
  name?: string;

  /**
   * 章描述
   *
   * @type {string}
   * @memberof IChapterInfo
   */
  desc?: string;

  /**
   * 章内关卡列表
   *
   * @type {IStageInfo[]}
   * @memberof IChapterInfo
   */
  stages?: IStageInfo[];
}

/**
 * 创建一个空的章信息
 */
export function chapter_info_new(): IChapterInfo {
  return {}
}

export const chapter_info_fields = fields<IChapterInfo>({
  id: str('章ID'),
  name: str('章名称'),
  desc: str('章描述'),
  stages: todo('关卡列表', { array: true }),
});

export const Schema_IChapterInfo = make_schema<IChapterInfo>({
  key: "IChapterInfo",
  type: "object",
  properties: {
    id: { type: 'string', nullable: true },
    name: { type: 'string', nullable: true },
    desc: { type: 'string', nullable: true },
    stages: { type: 'array', items: Schema_IStageInfo, nullable: true },
  },
});
