import type { IEntityData, IStoryInfo } from "./defines";
import type { LFW } from "./LFW";

function find_story(stories: readonly IStoryInfo[], stage_id?: string): IStoryInfo | undefined {
  if (stage_id) {
    for (const story of stories) {
      for (const chapter of story.chapters ?? []) {
        if (chapter.stages?.some((stage) => stage.id === stage_id)) return story;
      }
    }
  }
  return stories.find((story) => story.chapters?.some((chapter) =>
    chapter.stages?.some((stage) => stage.is_starting)
  )) ?? stories[0];
}

export function story_hero_id(lfw: LFW, stage_id?: string): string | undefined {
  const stories = lfw.datas?.stories ?? [];
  return find_story(stories, stage_id)?.hero_id;
}

export function story_hero(lfw: LFW, stage_id?: string): IEntityData | undefined {
  const hero_id = story_hero_id(lfw, stage_id);
  return hero_id ? lfw.datas.find_fighter(hero_id) : undefined;
}
