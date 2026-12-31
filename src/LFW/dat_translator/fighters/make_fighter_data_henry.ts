import type { IEntityData } from "../../defines";
import { edit_next_frame } from "../edit_next_frame";

/**
 *
 * @todo
 * @export
 * @param {IEntityData} data
 * @return {IEntityData}
 */
export function make_fighter_data_henry(data: IEntityData): IEntityData {
  data.base.bg_face ??= "sprite/MENU_BACK8.png";
  for (const frame of Object.values(data.frames)) {
    // 重击键触发的 super_punch 消耗 100 MP
    edit_next_frame(frame.hit?.h, (nf) => {
      if (nf.id === "70") nf.mp = 100;
    });
  }
  return data;
}
