import type { IStoryInfo } from "../../defines/IStoryInfo";
import type { IXML } from "../../ditto/xml";
import { xml_x_story_info } from "./xml_x_story_info";

/**
 * 序列化故事信息列表为 XML（<stories> 包裹多个 <story>）
 */
export function xml_from_story_info(xml: IXML, stories: IStoryInfo[]): string {
  const root = xml.create("stories");
  for (const s of stories) {
    root.insert(xml_x_story_info(xml, s, 'story'));
  }
  return root.stringify();
}
