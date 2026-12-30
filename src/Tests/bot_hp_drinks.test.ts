import { BotController } from "@/LFW/bot/BotController";
import { BotBehavior } from "@/LFW/bot/BotController";
import { BSE, Defines, Difficulty } from "@/LFW/defines";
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

test("可补充血量达到200时 hp_drinks 存左右最近的可补血饮料", () => {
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

  (me as unknown as { hp_r: number }).hp_r = 299;
  ctrl.fsm.use(BSE.Chasing);
  ctrl.update_hp_drinks();
  expect(ctrl.hp_drinks.targets).toHaveLength(0);
});

test("Idle 和 StageEnd 状态下可补血量非0即可选取补血饮料", () => {
  for (const state of [BSE.Idle, BSE.StageEnd]) {
    const { ctrl, me, lfw } = setup();
    ctrl.fsm.use(state);
    (me as unknown as { hp_r: number }).hp_r = 101;
    const drink = make({ id: 2, x: 200, healable: true });
    lfw.drinks.add(drink);
    ctrl.update_hp_drinks();
    expect(ctrl.hp_drinks.targets).toContain(drink);
  }
});

test("直接进入 Picking 时不足 200 不选取补血饮料", () => {
  const { ctrl, me, lfw } = setup();
  (me as unknown as { hp_r: number }).hp_r = 101;
  const drink = make({ id: 2, x: 200, healable: true });
  lfw.drinks.add(drink);
  ctrl.fsm.use(BSE.Picking);
  ctrl.update_hp_drinks();
  expect(ctrl.hp_drinks.targets).toHaveLength(0);
});

test("Idle 选中后进入 Picking 会保留低可补血量目标，避免震荡", () => {
  const { ctrl, me, lfw } = setup();
  (me as unknown as { hp_r: number }).hp_r = 101;
  const drink = make({ id: 2, x: 200, healable: true });
  lfw.drinks.add(drink);
  ctrl.update_hp_drinks();
  expect(ctrl.hp_drinks.targets).toContain(drink);
  ctrl.fsm.use(BSE.Picking);
  ctrl.update_hp_drinks();
  expect(ctrl.hp_drinks.targets).toContain(drink);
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

test("同队有玩家时只有 Stay 且距离 100 内才拾取饮料", () => {
  for (const state of [BSE.Idle, BSE.StageEnd]) {
    const { ctrl, me, lfw } = setup();
    ctrl.fsm.use(state);
    const drink = make({ id: 2, x: 200, healable: true });
    lfw.drinks.add(drink);
    (ctrl.world.stage as { id: string, team?: number }).id = "stage";
    (ctrl.world.stage as { id: string, team?: number }).team = 1;
    (me as unknown as { team: number }).team = 0;
    (ctrl.world as unknown as { alive_players_count_by_team: Map<number, number> })
      .alive_players_count_by_team = new Map([[0, 1]]);
    ctrl.behavior = BotBehavior.Move;
    ctrl.update_hp_drinks();
    expect(ctrl.should_pick_drink(drink)).toBe(false);
    expect(ctrl.hp_drinks.targets).toHaveLength(0);
    ctrl.behavior = BotBehavior.Stay;
    expect(ctrl.should_pick_drink(drink)).toBe(true);
    ctrl.update_hp_drinks();
    expect(ctrl.hp_drinks.targets).toContain(drink);
    (me as unknown as { x: number }).x = 50;
    expect(ctrl.should_pick_drink(drink)).toBe(false);
  }
});

test("Stay 指定地点附近有饮料时，即使 Bot 当前较远也允许拾取", () => {
  const { ctrl, me, lfw } = setup();
  ctrl.fsm.use(BSE.StageEnd);
  const drink = make({ id: 2, x: 500, healable: true });
  lfw.drinks.add(drink);
  (ctrl.world.stage as { id: string, team?: number }).id = "stage";
  (ctrl.world.stage as { id: string, team?: number }).team = 1;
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
});

test("已被持有时饮料不会进入 hp_drinks", () => {
  const { ctrl, lfw } = setup();
  const drink = make({ id: 2, x: 200, healable: true });
  (drink as unknown as { bearer: object }).bearer = {};
  lfw.drinks.add(drink);
  ctrl.update_hp_drinks();
  expect(ctrl.hp_drinks.targets).toHaveLength(0);
});
