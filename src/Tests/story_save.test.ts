import type { LFW } from "../LFW";
import { Ditto } from "../LFW/ditto";
import { StorySaveManager, STORY_SAVE_VERSION, type IStorySaveData } from "../LFW/StorySaveManager";

(Ditto as unknown as { warn(...args: unknown[]): unknown }).warn = () => { };

function create_manager() {
  const storage = new Map<string, string>();
  const lfw = {
    save_string: async (key: string, value: string) => {
      storage.set(key, value);
    },
    load_string: async (key: string) => storage.get(key),
  } as unknown as LFW;
  return { storage, manager: new StorySaveManager(lfw) };
}

function make_save(slot: number, stage_id: string, updated_at: number): IStorySaveData {
  return {
    version: STORY_SAVE_VERSION,
    slot,
    stage_id,
    phase_idx: 1,
    fighter_id: "8",
    x: 600,
    z: -90,
    facing: 1,
    hp: 500,
    hp_max: 500,
    hp_r: 500,
    mp: 500,
    mp_max: 500,
    progress: {
      phases: [["room_a", 2]],
      cutscenes: ["room_a:0"],
    },
    updated_at,
  };
}

describe("story save manager", () => {
  it("writes and loads a save slot", async () => {
    const { manager } = create_manager();
    const written = await manager.write(0, make_save(0, "room_b", 0));
    expect(written).toBe(true);
    const loaded = await manager.load(0);
    expect(loaded?.slot).toBe(0);
    expect(loaded?.stage_id).toBe("room_b");
    expect(loaded?.fighter_id).toBe("8");
    expect(loaded?.progress.phases).toEqual([["room_a", 2]]);
    expect(loaded?.progress.cutscenes).toEqual(["room_a:0"]);
  });

  it("returns the newest valid save", async () => {
    const { storage, manager } = create_manager();
    storage.set(StorySaveManager.slot_key(0), JSON.stringify(make_save(0, "room_a", 100)));
    storage.set(StorySaveManager.slot_key(1), JSON.stringify(make_save(1, "room_b", 200)));
    const latest = await manager.latest();
    expect(latest?.slot).toBe(1);
    expect(latest?.stage_id).toBe("room_b");
  });

  it("ignores malformed saves", async () => {
    const { storage, manager } = create_manager();
    storage.set(StorySaveManager.slot_key(0), "{bad");
    expect(await manager.load(0)).toBeUndefined();
    const { manager: manager_without_slots } = create_manager();
    expect(await manager_without_slots.latest()).toBeUndefined();
  });

  it("tracks the selected new-game slot", () => {
    const { manager } = create_manager();
    manager.prepare_new(2);
    manager.begin_new();
    expect(manager.active_slot).toBe(2);
  });
});
