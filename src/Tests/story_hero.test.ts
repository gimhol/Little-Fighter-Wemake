import type { IEntityData, IStoryInfo } from "../LFW/defines";
import type { LFW } from "../LFW";
import { story_hero, story_hero_id } from "../LFW/StoryHero";

const hero = { id: "11", type: 8 } as IEntityData;
const stories: IStoryInfo[] = [
  { id: "other", chapters: [{ stages: [{ id: "other_start", is_starting: true }] }] },
  { id: "main", hero_id: "11", chapters: [{ stages: [{ id: "main_start", is_starting: true }] }] },
];
const lfw = {
  datas: {
    stories,
    find_fighter: (id: string) => id === "11" ? hero : undefined,
  },
} as unknown as LFW;

describe("story hero", () => {
  it("resolves the designated hero for the stage story", () => {
    expect(story_hero_id(lfw, "main_start")).toBe("11");
    expect(story_hero(lfw, "main_start")).toBe(hero);
  });

  it("keeps stories without a designated hero configurable", () => {
    expect(story_hero_id(lfw, "other_start")).toBeUndefined();
  });
});
