import type { LFW } from "../../LFW";
import { story_hero } from "../../StoryHero";
import type { IStorySaveData, StorySlotMode } from "../../StorySaveManager";

function pad2(value: number): string {
  return `${value}`.padStart(2, "0");
}

export function story_save_time(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} `
    + `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function story_save_slot_title(lfw: LFW, save: IStorySaveData): string {
  const slot = lfw.t("story.save.slot", [`${save.slot + 1}`]);
  const stage = lfw.datas.stages.find((v) => v.id === save.stage_id);
  const title = lfw.t(stage?.title ?? stage?.name ?? save.stage_id);
  let ret = `${slot} · ${title}`;
  if (stage?.next === "end" && save.phase_idx >= (stage.phases?.length ?? 0)) {
    ret += ` · ${lfw.t("story.save.completed")}`;
  }
  return ret;
}

export function story_save_slot_label(
  lfw: LFW,
  slot: number,
  save: IStorySaveData | undefined,
  mode: StorySlotMode,
): string {
  const slot_text = lfw.t("story.save.slot", [`${slot + 1}`]);
  if (!save) return `${slot_text} · ${lfw.t("story.save.empty")}`;
  const stage = lfw.datas.stages.find((v) => v.id === save.stage_id);
  const title = lfw.t(stage?.title ?? stage?.name ?? save.stage_id);
  const fighter = story_hero(lfw, save.stage_id) ?? lfw.datas.find_fighter(save.fighter_id);
  const fighter_name = lfw.t(fighter?.base.name ?? save.fighter_id);
  const time = story_save_time(save.updated_at);
  let ret = `${slot_text} · ${title} · ${fighter_name} · ${time}`;
  if (stage?.next === "end" && save.phase_idx >= (stage.phases?.length ?? 0)) {
    ret += ` · ${lfw.t("story.save.completed")}`;
  }
  if (mode === "new") ret += ` · ${lfw.t("story.save.overwrite")}`;
  return ret;
}
