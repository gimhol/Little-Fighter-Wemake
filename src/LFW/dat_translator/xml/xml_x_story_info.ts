import { story_info_fields, story_info_new, type IStoryInfo } from "../../defines/IStoryInfo";
import type { IXML, IXMLElement } from "../../ditto/xml";
import { reorder_fields } from "../../fields";
import { delete_undefined } from "./delete_undefined";
import { xml_2_non_empty, xml_x_non_empty } from "./xml_x_non_empty";
import { xml_2_chapter_info, xml_x_chapter_info } from "./xml_x_chapter_info";

export function xml_2_story_info(el: IXMLElement): IStoryInfo {
  const ret = story_info_new();
  ret.id     /**/ = el.get_str("id", ret.id)
  ret.name   /**/ = el.get_str("name", ret.name)
  ret.desc   /**/ = el.get_str("desc", ret.desc)
  ret.hero_id /**/ = el.get_str("hero_id", ret.hero_id)
  ret.chapters /**/ = xml_2_non_empty(el, "chapter", xml_2_chapter_info) ?? []
  delete_undefined(ret);
  reorder_fields(ret, story_info_fields);
  return ret;
}

export function xml_x_story_info(xml: IXML, s: IStoryInfo, tag: string): IXMLElement {
  const el = xml.create(tag);
  el.set_attr("id", s.id);
  el.set_attr("name", s.name);
  el.set_attr("desc", s.desc);
  el.set_attr("hero_id", s.hero_id);
  xml_x_non_empty(xml, s.chapters, 'chapter', xml_x_chapter_info, el);
  return el;
}

export function xml_to_story_info_list(el: IXMLElement): IStoryInfo[] {
  if (el.tag === "stories") {
    return el.children_by_tag("story").map(xml_2_story_info);
  }
  // fallback: 直接就是 <story> 元素
  if (el.tag === "story") {
    return [xml_2_story_info(el)];
  }
  return [];
}
