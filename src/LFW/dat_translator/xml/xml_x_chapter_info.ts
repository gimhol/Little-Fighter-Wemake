import { chapter_info_fields, chapter_info_new, type IChapterInfo } from "../../defines/IChapterInfo";
import type { IXML, IXMLElement } from "../../ditto/xml";
import { reorder_fields } from "../../fields";
import { delete_undefined } from "./delete_undefined";
import { xml_2_non_empty, xml_x_non_empty } from "./xml_x_non_empty";
import { xml_2_stage_info, xml_x_stage_info } from "./xml_x_stage_info";

export function xml_2_chapter_info(el: IXMLElement): IChapterInfo {
  const ret = chapter_info_new();
  ret.id     /**/ = el.get_str("id", ret.id)
  ret.name   /**/ = el.get_str("name", ret.name)
  ret.desc   /**/ = el.get_str("desc", ret.desc)
  ret.stages /**/ = xml_2_non_empty(el, "stage", xml_2_stage_info) ?? []
  delete_undefined(ret);
  reorder_fields(ret, chapter_info_fields);
  return ret;
}

export function xml_x_chapter_info(xml: IXML, c: IChapterInfo, tag: string): IXMLElement {
  const el = xml.create(tag);
  el.set_attr("id", c.id);
  el.set_attr("name", c.name);
  el.set_attr("desc", c.desc);
  xml_x_non_empty(xml, c.stages, 'stage', xml_x_stage_info, el);
  return el;
}

export function xml_to_chapter_info_list(el: IXMLElement): IChapterInfo[] {
  if (el.tag === "chapters") {
    return el.children_by_tag("chapter").map(xml_2_chapter_info);
  }
  // fallback: 直接就是 <chapter> 元素
  if (el.tag === "chapter") {
    return [xml_2_chapter_info(el)];
  }
  return [];
}
