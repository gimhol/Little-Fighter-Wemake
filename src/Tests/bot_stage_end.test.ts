import { BotState_StageEnd } from "@/LFW/bot/state/BotState_StageEnd";
import { BotState_Following } from "@/LFW/bot/state/BotState_Following";
import { BSE } from "@/LFW/defines/BotStateEnum";
import { AGK, GK, StateEnum, UNSET_NUMBER } from "@/LFW/defines";

function setup(state: StateEnum, options: {
  x?: number,
  z?: number,
  goingto_x?: number,
  goingto_z?: number,
  following?: { x: number, z: number },
  in_goto_range?: boolean,
  should_run?: -1 | 0 | 1,
  hp_drink?: object,
} = {}) {
  const calls: string[] = [];
  const ctrl = {
    entity: {
      hp: 100,
      hp_max: 100,
      state,
      x: options.x ?? 0,
      z: options.z ?? 0,
      facing: 1,
      holding: undefined,
      blockers: { size: 0 },
    },
    goingto_x: options.goingto_x ?? UNSET_NUMBER,
    goingto_z: options.goingto_z ?? UNSET_NUMBER,
    following: options.following,
    world: {
      stage: {
        is_stage_finish: true,
        is_chapter_finish: false,
      },
    },
    hp_drinks: { get: () => options.hp_drink },
    is_enter_goto_range: () => options.in_goto_range ?? false,
    should_run: () => options.should_run ?? 0,
    walk_toward: (tx: number, tz: number, deadzone: number) => {
      calls.push(`walk:${tx},${tz},${deadzone}`);
      return ctrl;
    },
    keys_up: (keys: GK[]) => {
      calls.push(`up:${keys.join(",")}`);
      return ctrl;
    },
    key_down: (key: GK) => {
      calls.push(`down:${key}`);
      return ctrl;
    },
    dbh: (key: GK) => {
      calls.push(`dbh:${key}`);
      return ctrl;
    },
  };
  return { calls, ctrl };
}

test("StageEnd 未奔跑时双击右方向触发奔跑", () => {
  const { calls, ctrl } = setup(StateEnum.Standing);
  new BotState_StageEnd(ctrl as never).update();
  expect(calls[0]).toBe(`up:${AGK.join(",")}`);
  expect(calls).toContain(`dbh:${GK.R}`);
});

test("StageEnd 已在奔跑时不会再双击右方向", () => {
  const { calls, ctrl } = setup(StateEnum.Running);
  new BotState_StageEnd(ctrl as never).update();
  expect(calls).toEqual([]);
});

test("StageEnd 有 goingto_x 目标时进入 Following", () => {
  const { calls, ctrl } = setup(StateEnum.Standing, {
    x: 300,
    z: 0,
    goingto_x: 100,
    goingto_z: 0,
  });
  expect(new BotState_StageEnd(ctrl as never).update()).toBe(BSE.Following);
  expect(calls).toEqual([]);
});

test("StageEnd 有 following 目标时进入 Following", () => {
  const { calls, ctrl } = setup(StateEnum.Standing, {
    x: 300,
    z: 0,
    following: { x: 100, z: 0 },
  });
  expect(new BotState_StageEnd(ctrl as never).update()).toBe(BSE.Following);
  expect(calls).toEqual([]);
});

test("StageEnd 到达 goingto_x 目标范围后停下", () => {
  const { calls, ctrl } = setup(StateEnum.Standing, {
    x: 300,
    z: 0,
    goingto_x: 320,
    goingto_z: 0,
    in_goto_range: true,
  });
  new BotState_StageEnd(ctrl as never).update();
  expect(calls).toEqual([`up:${AGK.join(",")}`]);
  expect(calls).not.toContain(`dbh:${GK.R}`);
});

function setupFollowing(in_range: boolean) {
  const calls: string[] = [];
  const ctrl = {
    entity: {
      hp: 100,
      hp_max: 100,
      state: StateEnum.Standing,
      x: 300,
      z: 0,
      facing: 1,
      holding: undefined,
      frame: { state: StateEnum.Standing, bdy: [] },
      blockers: { size: 0 },
    },
    world: {
      stage: {
        is_stage_finish: true,
        is_chapter_finish: false,
      },
    },
    goingto_x: 100,
    goingto_z: 0,
    is_enter_goto_range: () => in_range,
    should_run: () => 0,
    walk_toward: (tx: number, tz: number, deadzone: number) => {
      calls.push(`walk:${tx},${tz},${deadzone}`);
      return ctrl;
    },
    dbh: () => ctrl,
    click: () => ctrl,
    _false: () => false,
    desire: () => 100,
    dataset: { jump_desire: 0 },
  };
  return { calls, ctrl };
}

test("Following 在关卡结束时仍会朝 goingto 目标移动", () => {
  const { calls, ctrl } = setupFollowing(false);
  expect(new BotState_Following(ctrl as never).update()).toBeUndefined();
  expect(calls).toContain("walk:100,0,10");
});

test("Following 在关卡结束到达目标后回到 StageEnd", () => {
  const { ctrl } = setupFollowing(true);
  expect(new BotState_Following(ctrl as never).update()).toBe(BSE.StageEnd);
});
