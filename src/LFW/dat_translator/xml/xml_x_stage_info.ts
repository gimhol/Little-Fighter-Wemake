import { stage_info_fields, stage_info_new, type IStageEntryInfo, type IStageExitInfo, type IStageExits, type IStageInfo, type IStageNpcInfo } from "../../defines/IStageInfo";
import type { IXML } from "../../ditto";
import type { IXMLElement } from "../../ditto/xml/IXMLElement";
import { reorder_fields } from "../../fields";
import { delete_undefined } from "./delete_undefined";
import { xml_2_non_empty, xml_x_non_empty } from "./xml_x_non_empty";
import { xml_2_dialog_info, xml_x_dialog_info } from "./xml_x_dialog_info";
import { xml_2_stage_phase_info, xml_x_stage_phase_info } from "./xml_x_stage_phase_info";
export { xml_2_stage_phase_info as xml_to_stage_phase_info };

export function xml_2_stage_info(el: IXMLElement): IStageInfo {
  const ret = stage_info_new();
  ret.id               /**/ = el.get_str("id", ret.id)
  ret.name             /**/ = el.get_str("name", ret.name)
  ret.bg               /**/ = el.get_str("bg", ret.bg)
  ret.exits            /**/ = xml_2_stage_exits(el)
  ret.npcs             /**/ = xml_2_stage_npcs(el)
  ret.phases           /**/ = xml_2_non_empty(el, "phase", xml_2_stage_phase_info) ?? []
  ret.chapter          /**/ = el.get_str("chapter", ret.chapter)
  ret.next             /**/ = el.get_str("next", ret.next)
  ret.cond_end         /**/ = el.get_str("cond_end", ret.cond_end)
  ret.act_of_goto_next /**/ = el.get_str("act_of_goto_next", ret.act_of_goto_next)
  ret.is_starting      /**/ = el.get_bool("is_starting", ret.is_starting)
  ret.starting_name    /**/ = el.get_str("starting_name", ret.starting_name)
  ret.title            /**/ = el.get_str("title", ret.title)
  ret.group            /**/ = el.get_str_arr("group", ret.group)
  delete_undefined(ret);
  reorder_fields(ret, stage_info_fields);
  return ret;
}

export function xml_x_stage_info(xml: IXML, s: IStageInfo, tag: string): IXMLElement {
  const el = xml.create(tag);
  el.set_attr("id", s.id);
  el.set_attr("bg", s.bg);
  el.set_attr("name", s.name);
  el.set_attr("chapter", s.chapter);
  el.set_attr("next", s.next);
  el.set_attr("cond_end", s.cond_end);
  el.set_attr("act_of_goto_next", s.act_of_goto_next);
  el.set_attr("is_starting", s.is_starting);
  el.set_attr("starting_name", s.starting_name);
  el.set_attr("title", s.title);
  el.set_attr("group", s.group);
  for (const side of ["left", "right"] as const) {
    const exit = s.exits?.[side];
    if (!exit) continue;
    const node = xml.create("exit");
    node.set_attr("side", side);
    node.set_attr("to", exit.to);
    node.set_attr("x", exit.x);
    node.set_attr("z", exit.z);
    node.set_attr("facing", exit.facing);
    el.insert(node);
  }
  for (const entry of s.exits?.entries ?? []) {
    const node = xml.create("entry");
    node.set_attr("to", entry.to);
    node.set_attr("x", entry.x);
    node.set_attr("range_x", entry.range_x);
    node.set_attr("z", entry.z);
    node.set_attr("range_z", entry.range_z);
    node.set_attr("key", entry.key);
    node.set_attr("spawn_x", entry.spawn_x);
    node.set_attr("spawn_z", entry.spawn_z);
    node.set_attr("facing", entry.facing);
    el.insert(node);
  }
  for (const npc of s.npcs ?? []) {
    const node = xml.create("npc");
    node.set_attr("id", npc.id);
    node.set_attr("name", npc.name);
    node.set_attr("x", npc.x);
    node.set_attr("z", npc.z);
    node.set_attr("facing", npc.facing);
    node.set_attr("range_x", npc.range_x);
    node.set_attr("range_z", npc.range_z);
    node.set_attr("key", npc.key);
    for (const dialog of npc.dialogs ?? []) {
      node.insert(xml_x_dialog_info(xml, dialog, "dialog"));
    }
    el.insert(node);
  }
  xml_x_non_empty(xml, s.phases, 'phase', xml_x_stage_phase_info, el);
  return el;
}

function xml_2_stage_exits(el: IXMLElement): IStageExits | undefined {
  const exits: IStageExits = {};
  for (const node of el.children_by_tag("exit")) {
    const side = node.get_str("side");
    const to = node.get_str("to");
    if ((side !== "left" && side !== "right") || !to) continue;
    const exit: IStageExitInfo = { to };
    exit.x /**/ = node.get_num("x");
    exit.z /**/ = node.get_num("z");
    exit.facing /**/ = node.get_num("facing");
    exits[side] = exit;
  }
  const entries: IStageEntryInfo[] = [];
  for (const node of el.children_by_tag("entry")) {
    const to = node.get_str("to");
    const x = node.get_num("x");
    if (!to || x === undefined) continue;
    const entry: IStageEntryInfo = { to, x };
    entry.range_x /**/ = node.get_num("range_x");
    entry.z /**/ = node.get_num("z");
    entry.range_z /**/ = node.get_num("range_z");
    entry.key /**/ = node.get_str("key") as IStageEntryInfo["key"];
    entry.spawn_x /**/ = node.get_num("spawn_x");
    entry.spawn_z /**/ = node.get_num("spawn_z");
    entry.facing /**/ = node.get_num("facing");
    entries.push(entry);
  }
  if (entries.length) exits.entries = entries;
  return Object.keys(exits).length ? exits : undefined;
}

function xml_2_stage_npcs(el: IXMLElement): IStageNpcInfo[] | undefined {
  const npcs: IStageNpcInfo[] = [];
  for (const node of el.children_by_tag("npc")) {
    const id = node.get_str("id");
    const x = node.get_num("x");
    if (!id || x === undefined) continue;
    const npc: IStageNpcInfo = { id, x };
    npc.name /**/ = node.get_str("name");
    npc.z /**/ = node.get_num("z");
    npc.facing /**/ = node.get_num("facing");
    npc.range_x /**/ = node.get_num("range_x");
    npc.range_z /**/ = node.get_num("range_z");
    npc.key /**/ = node.get_str("key") as IStageNpcInfo["key"];
    const dialogs = node.children_by_tag("dialog").map(xml_2_dialog_info);
    if (dialogs.length) npc.dialogs = dialogs;
    npcs.push(npc);
  }
  return npcs.length ? npcs : undefined;
}

export function xml_to_stage_info_list(el: IXMLElement): IStageInfo[] {
  if (el.tag === "stages") {
    return el.children_by_tag("stage").map(xml_2_stage_info);
  }
  // fallback: 直接就是 <stage> 元素
  if (el.tag === "stage") {
    return [xml_2_stage_info(el)];
  }
  return [];
}
