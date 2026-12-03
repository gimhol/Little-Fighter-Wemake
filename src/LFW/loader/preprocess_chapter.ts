import { delete_undefined } from "../dat_translator";
import { chapter_info_fields, type IChapterInfo } from "../defines";
import { reorder_fields } from "../fields";
import { preprocess_stage } from "./preprocess_stage";

export function preprocess_chapter(v: IChapterInfo): IChapterInfo {
  if (Array.isArray(v.stages)) {
    for (let i = 0; i < v.stages.length; i++) {
      v.stages[i] = preprocess_stage(v.stages[i]);
    }
  }
  delete_undefined(v);
  reorder_fields(v, chapter_info_fields);
  return v;
}
preprocess_chapter.TAG = "preprocess_chapter"
