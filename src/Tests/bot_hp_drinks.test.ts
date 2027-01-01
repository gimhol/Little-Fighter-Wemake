import { BotController } from "@/LFW/bot/BotController";
import { BotBehavior } from "@/LFW/bot/BotController";
import { BSE, Defines, Difficulty, GK, StateEnum, WT } from "@/LFW/defines";
import { EntityCounts } from "@/LFW/EntityCounts";
import { EntitySections } from "@/LFW/EntitySections";
import type { Entity } from "@/LFW/entity/Entity";

function make(at: { id: number, x: number, healable?: boolean, mp?: boolean }) {
  return {
    id: at.id,
    x: at.x,
    z: 0,
    drink: { hp_h_empty: !at.healable, mp_h_empty: !at.mp }
  } as unknown as Entity;
}

function setup() {
  const lfw = {
    players: new Map(),
    mt: { mark: "", range: (a: number) => a },
    drinks: null as unknown as EntitySections,
  };
  const world = {
    lfw,
    stage: {
      id: Defines.VOID_STAGE.id,
      player_l: 0, player_r: 1000, near: 0, far: 100
    },
    puppets: new Map(),
    dataset: { difficulty: Difficulty.Difficult },
    fighter_counts: new EntityCounts(200),
    alive_players_count_by_team: new Map(),
  };
  const me = {
    id: 1,
    x: 300,
    z: 0,
    hp: 100,
    hp_r: 300,
    hp_max: 400,
    mp: 0,
    mp_max: 300,
    lfw,
    world,
  } as unknown as Entity;
  const ctrl = new BotController("", me);
  lfw.drinks = new EntitySections(lfw as never);
  return { ctrl, me, lfw };
}

test("hp_drinks 存左右最近的可补血饮料", () => {
  const { ctrl, me, lfw } = setup();
  const beer = make({ id: 2, x: 250, healable: false });
  const left = make({ id: 3, x: 200, healable: true });
  const right = make({ id: 4, x: 350, healable: true });
  lfw.drinks.add(beer);
  lfw.drinks.add(left);
  lfw.drinks.add(right);

  ctrl.update_hp_drinks();
  expect(ctrl.hp_drinks.targets).toHaveLength(2);
  expect(ctrl.hp_drinks.targets).toContain(left);
  expect(ctrl.hp_drinks.targets).toContain(right);
  expect(ctrl.hp_drinks.targets).not.toContain(beer);
});

test("所有状态统一按 4/5 血量上限筛选补血饮料", () => {
  for (const state of [BSE.Idle, BSE.StageEnd, BSE.Picking]) {
    const { ctrl, me, lfw } = setup();
    ctrl.fsm.use(state);
    const drink = make({ id: 2, x: 200, healable: true });
    lfw.drinks.add(drink);
    (me as unknown as { hp: number }).hp = 320;
    (me as unknown as { hp_r: number }).hp_r = 400;
    ctrl.update_hp_drinks();
    expect(ctrl.hp_drinks.targets).toHaveLength(0);
    (me as unknown as { hp: number }).hp = 319;
    ctrl.update_hp_drinks();
    expect(ctrl.hp_drinks.targets).toContain(drink);
  }
});

test("仅一边有符合条件的饮料时 hp_drinks 只存一个", () => {
  const { ctrl, lfw } = setup();
  const beer = make({ id: 2, x: 250, healable: false });
  const right = make({ id: 3, x: 350, healable: true });
  lfw.drinks.add(beer);
  lfw.drinks.add(right);

  ctrl.update_hp_drinks();
  expect(ctrl.hp_drinks.targets).toHaveLength(1);
  expect(ctrl.hp_drinks.targets[0]).toBe(right);
});

test("可补充MP达到300时 mp_drinks 存左右最近的可补蓝饮料", () => {
  const { ctrl, me, lfw } = setup();
  const empty = make({ id: 2, x: 250 });
  const left = make({ id: 3, x: 200, mp: true });
  const right = make({ id: 4, x: 350, mp: true });
  lfw.drinks.add(empty);
  lfw.drinks.add(left);
  lfw.drinks.add(right);

  ctrl.update_mp_drinks();
  expect(ctrl.mp_drinks.targets).toHaveLength(2);
  expect(ctrl.mp_drinks.targets).toContain(left);
  expect(ctrl.mp_drinks.targets).toContain(right);
  expect(ctrl.mp_drinks.targets).not.toContain(empty);

  (me as unknown as { mp: number }).mp = 1;
  ctrl.update_mp_drinks();
  expect(ctrl.mp_drinks.targets).toHaveLength(0);
});

test("补血饮料不会进入 mp_drinks", () => {
  const { ctrl, lfw } = setup();
  const milk = make({ id: 2, x: 200, healable: true, mp: true });
  lfw.drinks.add(milk);
  ctrl.update_mp_drinks();
  expect(ctrl.mp_drinks.targets).toHaveLength(0);
});

test("Easy/Normal 难度不拾取饮料", () => {
  for (const difficulty of [Difficulty.Easy, Difficulty.Normal]) {
    const { ctrl, lfw } = setup();
    ctrl.difficulty = difficulty;
    lfw.drinks.add(make({ id: 2, x: 200, healable: true, mp: true }));
    ctrl.update_hp_drinks();
    ctrl.update_mp_drinks();
    expect(ctrl.hp_drinks.targets).toHaveLength(0);
    expect(ctrl.mp_drinks.targets).toHaveLength(0);
  }
});

test("同队有存活人类玩家时，只在跟随/前往目标 150 内才拾取饮料", () => {
  for (const state of [BSE.Idle, BSE.StageEnd]) {
    const { ctrl, me, lfw } = setup();
    ctrl.fsm.use(state);
    const drink = make({ id: 2, x: 200, healable: true });
    lfw.drinks.add(drink);
    (ctrl.world.stage as { id: string, team?: number }).id = "stage";
    (ctrl.world.stage as { id: string, team?: number }).team = 1;
    (ctrl.world.stage as { is_stage_finish?: boolean }).is_stage_finish = true;
    (ctrl.world.stage as { is_chapter_finish?: boolean }).is_chapter_finish = false;
    (me as unknown as { team: number }).team = 0;
    (ctrl.world as unknown as { alive_players_count_by_team: Map<number, number> })
      .alive_players_count_by_team = new Map([[0, 1]]);
    ctrl.behavior = BotBehavior.Move;
    ctrl.update_hp_drinks();
    expect(ctrl.should_pick_drink(drink)).toBe(false);
    expect(ctrl.hp_drinks.targets).toHaveLength(0);
    ctrl.goingto_x = 300;
    expect(ctrl.should_pick_drink(drink)).toBe(true);
    ctrl.update_hp_drinks();
    expect(ctrl.hp_drinks.targets).toContain(drink);
    ctrl.goingto_x = 400;
    expect(ctrl.should_pick_drink(drink)).toBe(false);
    ctrl.following = { x: 250 } as never;
    expect(ctrl.should_pick_drink(drink)).toBe(true);
  }
});

test("Stay 指定地点附近有饮料时，即使 Bot 当前较远也允许拾取", () => {
  const { ctrl, me, lfw } = setup();
  ctrl.fsm.use(BSE.StageEnd);
  const drink = make({ id: 2, x: 500, healable: true });
  lfw.drinks.add(drink);
  (ctrl.world.stage as { id: string, team?: number }).id = "stage";
  (ctrl.world.stage as { id: string, team?: number }).team = 1;
  (ctrl.world.stage as { is_stage_finish?: boolean }).is_stage_finish = true;
  (ctrl.world.stage as { is_chapter_finish?: boolean }).is_chapter_finish = false;
  (me as unknown as { team: number }).team = 0;
  (ctrl.world as unknown as { alive_players_count_by_team: Map<number, number> })
    .alive_players_count_by_team = new Map([[0, 1]]);
  ctrl.behavior = BotBehavior.Stay;
  ctrl.goingto_x = 520;
  ctrl.goingto_z = 0;
  (me as unknown as { x: number }).x = 100;
  expect(ctrl.should_pick_drink(drink)).toBe(true);
  ctrl.update_hp_drinks();
  expect(ctrl.hp_drinks.targets).toContain(drink);
  (me as unknown as { x: number }).x = 500;
  ctrl.goingto_x = 900;
  expect(ctrl.should_pick_drink(drink)).toBe(false);
});

test("已被持有时饮料不会进入 hp_drinks", () => {
  const { ctrl, lfw } = setup();
  const drink = make({ id: 2, x: 200, healable: true });
  (drink as unknown as { bearer: object }).bearer = {};
  lfw.drinks.add(drink);
  ctrl.update_hp_drinks();
  expect(ctrl.hp_drinks.targets).toHaveLength(0);
});

test("血量达到上限 4/5 时不拾取补血饮料", () => {
  const { ctrl, me, lfw } = setup();
  const drink = make({ id: 2, x: 200, healable: true });
  lfw.drinks.add(drink);
  (ctrl.world.stage as { id: string, team?: number }).id = "stage";
  (ctrl.world.stage as { id: string, team?: number }).team = 1;
  (me as unknown as { team: number }).team = 1;
  ctrl.behavior = BotBehavior.Stay;
  (me as unknown as { hp: number; hp_max: number; hp_r: number })
    .hp_max = 400;
  (me as unknown as { hp: number }).hp = 320;
  (me as unknown as { hp_r: number }).hp_r = 400;
  expect(ctrl.should_pick_drink(drink)).toBe(false);
  (me as unknown as { hp: number }).hp = 319;
  expect(ctrl.should_pick_drink(drink)).toBe(true);
});

test("StageEnd 不满血时不受 4/5 和可补血量 200 限制", () => {
  const { ctrl, me, lfw } = setup();
  ctrl.fsm.use(BSE.StageEnd);
  const drink = make({ id: 2, x: 200, healable: true });
  lfw.drinks.add(drink);
  (ctrl.world.stage as { id: string, team?: number, is_stage_finish?: boolean, is_chapter_finish?: boolean })
    .id = "stage";
  (ctrl.world.stage as { team?: number }).team = 1;
  (ctrl.world.stage as { is_stage_finish?: boolean }).is_stage_finish = true;
  (ctrl.world.stage as { is_chapter_finish?: boolean }).is_chapter_finish = false;
  (me as unknown as { team: number }).team = 0;
  (ctrl.world as unknown as { alive_players_count_by_team: Map<number, number> })
    .alive_players_count_by_team = new Map();
  (me as unknown as { hp: number; hp_max: number; hp_r: number }).hp_max = 400;
  (me as unknown as { hp: number }).hp = 350;
  (me as unknown as { hp_r: number }).hp_r = 400;
  ctrl.update_hp_drinks();
  expect(ctrl.hp_drinks.targets).toContain(drink);
});

test("正面敌人按饮料方向、距离和 Z 轴过滤饮料", () => {
  const { ctrl, lfw } = setup();
  const drink = make({ id: 2, x: 200, z: 0 } as never) as unknown as Entity;
  (drink as unknown as { z: number }).z = 0;
  lfw.drinks.add(drink);
  const set_enemy = (x: number, z: number) => {
    (ctrl as unknown as { chasings: { get(): unknown } }).chasings = {
      get: () => ({ x, z })
    };
  };
  set_enemy(100, 0);
  expect(ctrl.should_pick_drink(drink)).toBe(false);
  set_enemy(100, 100);
  expect(ctrl.should_pick_drink(drink)).toBe(true);
  set_enemy(400, 0);
  expect(ctrl.should_pick_drink(drink)).toBe(true);
});

test("满血时 hp_drinks 为空", () => {
  const { ctrl, me, lfw } = setup();
  ctrl.fsm.use(BSE.StageEnd);
  lfw.drinks.add(make({ id: 2, x: 200, healable: true }));
  (ctrl.world.stage as { id: string, team?: number }).id = "stage";
  (ctrl.world.stage as { id: string, team?: number }).team = 1;
  (me as unknown as { team: number }).team = 0;
  (ctrl.world as unknown as { alive_players_count_by_team: Map<number, number> })
    .alive_players_count_by_team = new Map();
  (me as unknown as { hp: number; hp_max: number; hp_r: number }).hp_max = 400;
  (me as unknown as { hp: number }).hp = 400;
  (me as unknown as { hp_r: number }).hp_r = 400;
  ctrl.update_hp_drinks();
  expect(ctrl.hp_drinks.targets).toHaveLength(0);
});

test("FSM 不在 Drinking 时，持有已满的饮料也会触发 drop", () => {
  const { ctrl, me } = setup();
  Object.assign(me, {
    state: StateEnum.Standing,
    hp: 400,
    hp_r: 400,
    holding: {
      base_type: WT.Drink,
      drink: {
        hp_h_empty: false,
        hp_r_empty: true,
        mp_h_empty: true,
      },
    },
  });
  expect(ctrl.fsm.state?.key).not.toBe(BSE.Drinking);
  const handled = (ctrl as unknown as { _handle_drop_drink(): boolean })
    ._handle_drop_drink();
  expect(handled).toBe(true);
  expect(ctrl.queue.some(([, key]) => key === GK.s)).toBe(true);
});

test("FSM 不在 Drinking 且实体处于 Drink 状态时先取消饮用", () => {
  const { ctrl, me } = setup();
  Object.assign(me, {
    state: StateEnum.Drink,
    hp: 400,
    hp_r: 400,
    holding: {
      base_type: WT.Drink,
      drink: {
        hp_h_empty: false,
        hp_r_empty: true,
        mp_h_empty: true,
      },
    },
  });
  const handled = (ctrl as unknown as { _handle_drop_drink(): boolean })
    ._handle_drop_drink();
  expect(handled).toBe(true);
  expect(ctrl.queue.some(([, key]) => key === GK.d)).toBe(true);
  expect(ctrl.queue.some(([, key]) => key === GK.s)).toBe(false);
});
