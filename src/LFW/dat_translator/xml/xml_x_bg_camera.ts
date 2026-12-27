import { bg_camera_info_fields, bg_camera_info_new, type IBgCameraInfo } from "../../defines";
import type { IXML, IXMLElement } from "../../ditto";
import { reorder_fields } from "../../fields";
import { delete_undefined } from "./delete_undefined";

function read_vec3(el: IXMLElement, name: string): [number, number, number] | undefined {
  const values = el.get_num_arr(name);
  if (!values || values.length < 3 || values.slice(0, 3).some((v) => !Number.isFinite(v))) return void 0;
  return [values[0], values[1], values[2]];
}

export function xml_2_bg_camera(el: IXMLElement): IBgCameraInfo {
  const ret = bg_camera_info_new();
  ret.type = "perspective";
  ret.fov = el.get_num("fov") ?? ret.fov;
  ret.near = el.get_num("near") ?? ret.near;
  ret.far = el.get_num("far") ?? ret.far;
  ret.position = read_vec3(el, "position") ?? ret.position;
  ret.target = read_vec3(el, "target") ?? ret.target;
  ret.follow = el.get_bool("follow", ret.follow);
  ret.follow_max_z = el.get_num("follow_max_z") ?? ret.follow_max_z;
  ret.entity_scale = el.get_num("entity_scale") ?? ret.entity_scale;
  delete_undefined(ret);
  reorder_fields(ret, bg_camera_info_fields);
  return ret;
}

export function xml_x_bg_camera(xml: IXML, c: IBgCameraInfo, tag = "camera"): IXMLElement {
  const el = xml.create(tag);
  el.set_attr("type", c.type);
  el.set_attr("fov", c.fov);
  el.set_attr("near", c.near);
  el.set_attr("far", c.far);
  if (c.position) el.set_arr_attr_soft("position", c.position);
  if (c.target) el.set_arr_attr_soft("target", c.target);
  if (c.follow) el.set_attr("follow", "1");
  el.set_attr("follow_max_z", c.follow_max_z);
  el.set_attr("entity_scale", c.entity_scale);
  return el;
}
