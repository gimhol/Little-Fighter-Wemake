import fs from "fs";
import path from "path";
import JSON5 from "json5";
import { xml_2_stage_phase_info, xml_x_stage_phase_info } from "../LFW/dat_translator/xml/xml_x_stage_phase_info";
import { xml_2_stage_info, xml_x_stage_info } from "../LFW/dat_translator/xml/xml_x_stage_info";
import type { IStageInfo } from "../LFW/defines/IStageInfo";
import type { IStagePhaseInfo } from "../LFW/defines/IStagePhaseInfo";
import type { IStoryInfo } from "../LFW/defines/IStoryInfo";
import type { IXMLElement } from "../LFW/ditto/xml/IXMLElement";
import { check_story_info } from "../LFW/loader/check_story_info";
import { preprocess_story } from "../LFW/loader/preprocess_story";

class FakeElement {
  readonly tag: string;
  readonly children: FakeElement[] = [];
  readonly attrs: { name: string; value: string }[] = [];

  constructor(tag: string) { this.tag = tag; }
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
    return raw == null || raw === "" ? or : Number(raw);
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
  child_by_tag(tag: string): FakeElement | undefined {
    return this.children.find(v => v.tag === tag);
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

describe("story scene data", () => {
  it("loads chapter 1 scene 1 with the van cutscene", () => {
    const file = path.resolve(process.cwd(), "lf2s/origin/extra_data/data/main.story.json5");
    const story = JSON5.parse(fs.readFileSync(file, "utf8")) as IStoryInfo;
    const processed = preprocess_story(story);
    expect(check_story_info(processed)).toBe(true);
    expect(processed.id).toBe("main_story");
    const chapter = processed.chapters?.[0];
    expect(chapter?.id).toBe("chapter_1");
    expect(chapter?.name).toBe("第一章");
    const stage = chapter?.stages?.[0];
    expect(stage?.id).toBe("story_1_1");
    expect(stage?.title).toBe("story.chapter_1_scene_1");
    const phases = stage?.phases ?? [];
    expect(phases).toHaveLength(2);
    expect(phases[0]?.control_disabled).toBe(1);
    expect(phases[0]?.objects?.[0]?.id).toEqual(["story_van"]);
    const cutscene = phases[0]?.cutscene;
    expect(cutscene?.actors?.van).toEqual({ type: "object", id: "story_van" });
    expect(cutscene?.actors?.hero).toEqual({ type: "player" });
    const move = cutscene?.steps?.find((step) => step.type === "move");
    const place = cutscene?.steps?.find((step) => step.type === "place");
    const dialog = cutscene?.steps?.find((step) => step.type === "dialog");
    expect(phases[0]?.objects?.[0]?.x).toBeLessThan(-150);
    expect(move?.x).toBeGreaterThan(300);
    expect(place?.x).toBeGreaterThan(move?.x ?? 0);
    expect(dialog?.dialogs.length).toBeGreaterThanOrEqual(2);
    expect(dialog?.dialogs.some((line) => line.actor === "hero")).toBe(true);
    const enemies = phases[1]?.objects ?? [];
    expect(enemies.length).toBeGreaterThanOrEqual(2);
    expect(enemies.some(v => v.id?.[0] === "30" && v.x! < 440)).toBe(true);
    expect(enemies.some(v => v.id?.[0] === "30" && v.x! > 440)).toBe(true);
  });

  it("round-trips the cutscene through stage-phase XML", () => {
    const phase: IStagePhaseInfo = {
      bg: "bg_3",
      control_disabled: 1,
      cutscene: {
        next_phase: 1,
        cinematic: true,
        actors: {
          van: { type: "object", id: "story_van" },
          hero: { type: "player" },
        },
        steps: [
          { type: "hide", actor: "hero" },
          { type: "camera", center_x: 440 },
          { type: "move", actor: "van", x: 440, speed: 220, frame: "drive", stop_frame: "idle" },
          { type: "wait", duration: 600 },
          {
            type: "place",
            actor: "hero",
            x: 600,
            z: -90,
            height: 36,
            facing: 1,
            frame: "air",
            visible: true,
          },
          { type: "wait", duration: 800, until_grounded: "hero", timeout: 800 },
          {
            type: "dialog",
            dialogs: [
              {
                actor: "hero",
                i18n: "story.chapter_1_scene_1.dialog_0",
                end_test: ["press_attack==1||cur_dialog_time>150"],
              },
              {
                fighter: "30",
                i18n: "story.chapter_1_scene_1.dialog_1",
                end_test: ["press_attack==1||cur_dialog_time>150"],
              },
            ],
          },
          { type: "frame", actor: "hero", frame: "default" },
          { type: "bg", bg: "bg_4" },
        ],
      },
    };
    const el = xml_x_stage_phase_info(xml as never, phase, "phase") as unknown as FakeElement;
    const parsed = xml_2_stage_phase_info(el.to_element());
    expect(parsed.bg).toBe("bg_3");
    expect(parsed.cutscene).toEqual(phase.cutscene);
  });

  it("round-trips map exits through stage XML", () => {
    const stage: IStageInfo = {
      id: "room_a",
      bg: "bg_2",
      exits: {
        left: { to: "room_0", x: 180, z: -90, facing: 1 },
        right: { to: "room_b", x: 200 },
        entries: [
          {
            to: "gym",
            x: 900,
            range_x: 120,
            z: -120,
            range_z: 40,
            key: "U",
            spawn_x: 420,
            spawn_z: -90,
            facing: -1,
          },
        ],
      },
      npcs: [
        {
          id: "sera",
          name: "npc.traveler",
          x: 1310,
          z: -95,
          facing: -1,
          range_x: 90,
          range_z: 70,
          dialogs: [
            { i18n: "npc.traveler.dialog_0", speaker: "npc.traveler" },
            { i18n: "npc.traveler.dialog_1", fighter: "sera" },
          ],
        },
      ],
    };
    const el = xml_x_stage_info(xml as never, stage, "stage") as unknown as FakeElement;
    const parsed = xml_2_stage_info(el.to_element());
    expect(parsed.exits).toEqual(stage.exits);
  });
});
