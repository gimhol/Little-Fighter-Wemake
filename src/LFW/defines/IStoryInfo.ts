import { todo, fields, str } from "../fields";
import { make_schema } from "../utils/schema";
import { Schema_IChapterInfo, type IChapterInfo } from "./IChapterInfo";

/**
 * 故事信息
 *
 * 一个故事包含若干章；每章包含若干关卡。
 */
export interface IStoryInfo {
  /**
   * 故事ID
   *
   * @type {string}
   * @memberof IStoryInfo
   */
  id?: string;

  /**
   * 故事名称
   *
   * @type {string}
   * @memberof IStoryInfo
   */
  name?: string;

  /**
   * 故事描述
   *
   * @type {string}
   * @memberof IStoryInfo
   */
  desc?: string;

  /**
   * 故事指定的主角角色 ID
   *
   * @type {string}
   * @memberof IStoryInfo
   */
  hero_id?: string;

  /**
   * 故事内的章节列表
   *
   * @type {IChapterInfo[]}
   * @memberof IStoryInfo
   */
  chapters?: IChapterInfo[];
}

/**
 * 创建一个空的故事信息
 */
export function story_info_new(): IStoryInfo {
  return {}
}

export const story_info_fields = fields<IStoryInfo>({
  id: str('故事ID'),
  name: str('故事名称'),
  desc: str('故事描述'),
  hero_id: str('主角角色ID'),
  chapters: todo('章节列表', { array: true }),
});

export const Schema_IStoryInfo = make_schema<IStoryInfo>({
  key: "IStoryInfo",
  type: "object",
  properties: {
    id: { type: 'string', nullable: true },
    name: { type: 'string', nullable: true },
    desc: { type: 'string', nullable: true },
    hero_id: { type: 'string', nullable: true },
    chapters: { type: 'array', items: Schema_IChapterInfo, nullable: true },
  },
});
