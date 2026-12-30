import { EntityEnum } from "@/LFW/defines";
import { Stage } from "@/LFW/stage/Stage";

function setup(botX: number) {
  const stage = Object.create(Stage.prototype) as Stage;
  Object.assign(stage, {
    _is_stage_finish: true,
    _is_chapter_finish: false,
    cam_r: 500,
    lfw: { players: new Set() },
    world: {
      entities: [{
        data: { type: EntityEnum.Fighter },
        hp: 10,
        x: botX,
        ctrl: { player_id: "bot", __is_bot_ctrl__: true },
      }]
    },
  });
  return stage;
}

test("Bot 未到达右侧时不能进入下一关", () => {
  expect(setup(400).should_goto_next_stage).toBe(false);
});

test("Bot 到达右侧后才能进入下一关", () => {
  expect(setup(500).should_goto_next_stage).toBe(true);
});
