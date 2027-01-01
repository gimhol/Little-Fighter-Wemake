import { EntityEnum } from "@/LFW/defines";
import { BotState_StageEnd } from "@/LFW/bot/state/BotState_StageEnd";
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

test("切关坐标默认为地图最右侧，可覆盖；章节结束不需要坐标", () => {
  const stage = setup(500);
  stage.right = 800;
  expect(stage.goto_next_x).toBe(800);
  stage.goto_next_x = 600;
  expect(stage.goto_next_x).toBe(600);
  expect(stage.should_goto_next_stage).toBe(false);
  (stage as any)._goto_next_x = 450;
  expect(stage.should_goto_next_stage).toBe(true);
  (stage as any)._is_chapter_finish = true;
  expect(stage.goto_next_x).toBeUndefined();
  expect(stage.should_goto_next_stage).toBe(false);
});

test("Bot 进入切关坐标范围后即可进入下一关", () => {
  expect(setup(430).should_goto_next_stage).toBe(true);
  expect(setup(420).should_goto_next_stage).toBe(false);
});

test("Bot 进入 StageEnd 时不覆盖控制器原有目标", () => {
  const come = jest.fn();
  const keys_up = jest.fn();
  const following = { x: 320, z: 0 };
  const ctrl = {
    following,
    goingto_x: 640,
    world: { stage: { goto_next_x: 640 } },
    entity: { y: 12, z: 34 },
    come,
    keys_up,
  };
  const state = new BotState_StageEnd(ctrl as never);
  state.enter();
  expect(keys_up).toHaveBeenCalled();
  expect(come).not.toHaveBeenCalled();
  expect(ctrl.following).toBe(following);
  expect(ctrl.goingto_x).toBe(640);
});
