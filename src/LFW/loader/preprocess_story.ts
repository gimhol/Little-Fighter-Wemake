import { delete_undefined } from "../dat_translator";
import { story_info_fields, type IStoryInfo } from "../defines";
import { reorder_fields } from "../fields";
import { preprocess_chapter } from "./preprocess_chapter";

export function preprocess_story(v: IStoryInfo): IStoryInfo {
  if (Array.isArray(v.chapters)) {
    for (let i = 0; i < v.chapters.length; i++) {
      v.chapters[i] = preprocess_chapter(v.chapters[i]);
    }
  }
  delete_undefined(v);
  reorder_fields(v, story_info_fields);
  return v;
}
preprocess_story.TAG = "preprocess_story"
