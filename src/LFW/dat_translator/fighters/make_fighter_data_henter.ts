import { EntityGroup, type IEntityData } from "../../defines";
import { ensure } from "../../utils";
import { edit_next_frame } from "../edit_next_frame";

export function make_fighter_data_henter(data: IEntityData): IEntityData {
  data.base.group = ensure(data.base.group, EntityGroup._3000);
  // NOTE: 很奇怪hunter 的frame3有个opoint
  data.frames[3].opoint = void 0;
  for (const frame of Object.values(data.frames)) {
    // 重击键触发的 super_punch 消耗 100 MP
    edit_next_frame(frame.hit?.h, (nf) => {
      if (nf.id === "70") nf.mp = 100;
    });
  }
  return data;
}
