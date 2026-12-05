import { type IFrameInfo } from "../defines";
import { bdy_info_fields, type IBdyInfo } from "../defines/IBdyInfo";
import { reorder_fields } from "../fields";
import { set_bdy_kind } from "./set_bdy_kind";
import { take } from "./take";

export function cook_bdy(bdy: Partial<IBdyInfo>, frame: IFrameInfo): void {
  void frame;
  if (!bdy) return;
  const kind = Number(take(bdy, "kind"));
  set_bdy_kind(bdy, kind);
  reorder_fields(bdy, bdy_info_fields)
}
