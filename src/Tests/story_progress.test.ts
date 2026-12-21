import { StoryProgress } from "../LFW/StoryProgress";

describe("story progress", () => {
  it("remembers map phases and seen cutscenes", () => {
    const progress = new StoryProgress();
    expect(progress.get_phase("room_a")).toBeUndefined();
    expect(progress.is_cutscene_seen("room_a", 0)).toBe(false);

    progress.set_phase("room_a", 2);
    progress.mark_cutscene_seen("room_a", 0);

    expect(progress.get_phase("room_a")).toBe(2);
    expect(progress.is_cutscene_seen("room_a", 0)).toBe(true);
    expect(progress.is_cutscene_seen("room_a", 1)).toBe(false);

    progress.clear();
    expect(progress.get_phase("room_a")).toBeUndefined();
    expect(progress.is_cutscene_seen("room_a", 0)).toBe(false);
  });

  it("round-trips saves", () => {
    const progress = new StoryProgress();
    progress.set_phase("room_a", 2);
    progress.mark_cutscene_seen("room_a", 0);
    progress.mark_cutscene_seen("room_b", 1);
    const data = progress.serialize();

    const restored = new StoryProgress();
    restored.deserialize(data);

    expect(restored.get_phase("room_a")).toBe(2);
    expect(restored.is_cutscene_seen("room_a", 0)).toBe(true);
    expect(restored.is_cutscene_seen("room_b", 1)).toBe(true);
    expect(restored.is_cutscene_seen("room_a", 1)).toBe(false);
  });
});
