import { BotMaker } from "@/LFW/dat_translator/bots/BotMaker";
import "@/LFW/dat_translator/bots";
import { preprocess_bot_data } from "@/LFW/loader/preprocess_bot_data";

test("内置 bot 的旧 eray 保持原引用，eray_id 正常解析", () => {
  expect(BotMaker.makers.size).toBeGreaterThan(0);

  let old_erays = 0;
  let registered_erays = 0;
  for (const make of BotMaker.makers.values()) {
    const raw = make().bot;
    const old = new Map<string, unknown>();
    for (const [id, action] of Object.entries(raw.actions)) {
      if (!action) continue;
      if (action.eray) old.set(id, action.eray);
      if (action.eray_id) expect(raw.erays?.[action.eray_id]).toBeDefined();
    }

    const data = preprocess_bot_data(raw);
    for (const [id, action] of Object.entries(data.actions)) {
      if (!action) continue;
      if (old.has(id)) {
        expect(action.eray).toBe(old.get(id));
        old_erays++;
      }
      if (action.eray_id) {
        expect(action.eray).toBe(data.erays?.[action.eray_id]);
        registered_erays++;
      }
    }
  }

  expect(old_erays).toBeGreaterThan(0);
  expect(registered_erays).toBeGreaterThan(0);
});
