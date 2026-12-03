import type { IChapterInfo } from "../../defines/IChapterInfo";
import type { IXML } from "../../ditto/xml";
import { xml_x_chapter_info } from "./xml_x_chapter_info";

/**
 * 序列化章信息列表为 XML（<chapters> 包裹多个 <chapter>）
 */
export function xml_from_chapter_info(xml: IXML, chapters: IChapterInfo[]): string {
  const root = xml.create("chapters");
  for (const c of chapters) {
    root.insert(xml_x_chapter_info(xml, c, 'chapter'));
  }
  return root.stringify();
}
