import { frames } from "@/LFW/dat_translator/bots/frames";

test("standings 包含部分角色的第 5 帧站立动画", () => {
  expect(frames.standings).toEqual(["0", "1", "2", "3", "4"]);
});
