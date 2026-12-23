import type { IChapterInfo } from "../LFW/defines/IChapterInfo";
import type { IStoryInfo } from "../LFW/defines/IStoryInfo";
import type { IXMLElement } from "../LFW/ditto/xml/IXMLElement";
import { check_chapter_info } from "../LFW/loader/check_chapter_info";
import { check_story_info } from "../LFW/loader/check_story_info";
import {
  xml_2_chapter_info,
  xml_to_chapter_info_list,
  xml_x_chapter_info,
} from "../LFW/dat_translator/xml/xml_x_chapter_info";
import {
  xml_2_story_info,
  xml_to_story_info_list,
  xml_x_story_info,
} from "../LFW/dat_translator/xml/xml_x_story_info";

class FakeElement {
  readonly tag: string;
  readonly children: FakeElement[] = [];
  readonly attrs: { name: string; value: string }[] = [];

  constructor(tag: string) {
    this.tag = tag;
  }
  attr(name: string): string | undefined {
    return this.attrs.find(v => v.name === name)?.value;
  }
  set_attr(name: string, value: unknown): void {
    const i = this.attrs.findIndex(v => v.name === name);
    if (value === void 0 || value === null) {
      if (i >= 0) this.attrs.splice(i, 1);
      return;
    }
    const text = Array.isArray(value) ? value.join(",") : String(value);
    if (i >= 0) this.attrs[i] = { name, value: text };
    else this.attrs.push({ name, value: text });
  }
  get_str(name: string, or?: string): string | undefined {
    return this.attr(name) ?? or;
  }
  get_num(name: string, or?: number): number | undefined {
    const raw = this.attr(name);
    return raw == null ? or : Number(raw);
  }
  get_bool(name: string, or?: boolean): boolean | undefined {
    const raw = this.attr(name);
    return raw == null ? or : raw === "true" || raw === "1";
  }
  get_str_arr(name: string, or?: string[]): string[] | undefined {
    const raw = this.attr(name);
    return raw == null ? or : raw.split(",");
  }
  insert(child?: FakeElement): void {
    if (child) this.children.push(child);
  }
  children_by_tag(tag: string): FakeElement[] {
    return this.children.filter(v => v.tag === tag);
  }
  to_element(): IXMLElement {
    return this as unknown as IXMLElement;
  }
}

const xml = {
  create: (tag: string) => new FakeElement(tag),
};

const stage = {
  id: "1",
  bg: "bg_2",
  name: "1-1",
  phases: [{ desc: "phase 1" }],
};

const chapter: IChapterInfo = {
  id: "chapter_1",
  name: "Chapter 1",
  desc: "first chapter",
  stages: [stage],
};

const story: IStoryInfo = {
  id: "story_1",
  name: "Story 1",
  desc: "first story",
  hero_id: "11",
  chapters: [chapter],
};

describe("chapter xml", () => {
  it("round-trips chapter data through XML", () => {
    const el = xml_x_chapter_info(xml as never, chapter, "chapter");
    expect(xml_2_chapter_info(el)).toEqual(chapter);
  });

  it("parses a <chapters> wrapper and a single <chapter>", () => {
    const root = new FakeElement("chapters");
    root.insert(xml_x_chapter_info(xml as never, chapter, "chapter") as unknown as FakeElement);
    expect(xml_to_chapter_info_list(root.to_element())).toEqual([chapter]);

    const single = xml_x_chapter_info(xml as never, chapter, "chapter");
    expect(xml_to_chapter_info_list(single)).toEqual([chapter]);
  });

  it("rejects invalid chapter data", () => {
    const errors: string[] = [];
    expect(check_chapter_info({ id: 1 } as never, errors)).toBe(false);
    expect(errors.length).toBeGreaterThan(0);
  });

  it("validates nested stage data", () => {
    expect(check_chapter_info(chapter)).toBe(true);
    const errors: string[] = [];
    expect(check_chapter_info({ stages: [{ phases: "nope" }] } as never, errors)).toBe(false);
    expect(errors.length).toBeGreaterThan(0);
  });
});

describe("story xml", () => {
  it("round-trips story data through XML", () => {
    const el = xml_x_story_info(xml as never, story, "story");
    expect(xml_2_story_info(el)).toEqual(story);
  });

  it("parses a <stories> wrapper and a single <story>", () => {
    const root = new FakeElement("stories");
    root.insert(xml_x_story_info(xml as never, story, "story") as unknown as FakeElement);
    expect(xml_to_story_info_list(root.to_element())).toEqual([story]);

    const single = xml_x_story_info(xml as never, story, "story");
    expect(xml_to_story_info_list(single)).toEqual([story]);
  });

  it("validates nested chapter and stage data", () => {
    expect(check_story_info(story)).toBe(true);
    const errors: string[] = [];
    expect(check_story_info({ chapters: [{ stages: [{ phases: "nope" }] }] } as never, errors)).toBe(false);
    expect(errors.length).toBeGreaterThan(0);
  });
});
