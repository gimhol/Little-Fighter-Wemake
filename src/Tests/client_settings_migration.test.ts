import { WorldDataset } from "@/LFW/WorldDataset";
import { Settings } from "@/LFW/Settings";
import { settings_fields } from "@/LFW/defines/ISettings";

const CLIENT_FIELDS = ["screen_w", "screen_h", "outline_enabled", "bot_name_visible", "reserve_visible", "entity_flags", "bg_flags"] as const;

describe("客户端表现字段", () => {
  test("属于客户端设置", () => {
    const settings = new Settings(true) as unknown as Record<string, unknown>;
    for (const key of CLIENT_FIELDS) {
      expect(key in settings).toBe(true);
      expect(settings_fields.has(key)).toBe(true);
    }
  });

  test("不属于世界数据集（不同步、不入存档）", () => {
    const dataset = new WorldDataset(true).dump_dataset() as unknown as Record<string, unknown>;
    for (const key of CLIENT_FIELDS) {
      expect(key in dataset).toBe(false);
    }
  });
});
