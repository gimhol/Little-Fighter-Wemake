import { Callbacks } from "@/LFW/base/Callbacks";
import { Defines, type IBgData, type IStageInfo } from "@/LFW/defines";
import { Stage } from "@/LFW/stage/Stage";
import { World } from "@/LFW/World";

function make_bg(id: string): IBgData {
  return {
    type: "background",
    id,
    layers: [],
    base: {
      name: id,
      left: 0,
      right: 100,
      far: 0,
      near: 0,
      height: 100,
      group: [],
    },
  };
}

function make_stage(id: string, bg: string, next?: string): IStageInfo {
  return { id, name: id, bg, next, phases: [] };
}

function make_world() {
  const bg_a = make_bg("bg_a");
  const bg_b = make_bg("bg_b");
  const backgrounds = [bg_a, bg_b];
  const stages = [
    make_stage("s_a", bg_a.id, "s_b"),
    make_stage("s_b", bg_b.id),
  ];
  const background_map = new Map(backgrounds.map(v => [v.id, v]));
  let team_counter = 0;

  const world = Object.create(World.prototype) as any;
  const lfw: any = {
    world,
    datas: {
      backgrounds,
      stages,
      find_background: (id: string) => background_map.get(id),
      get_random_bg: () => bg_a,
    },
    get new_team() { return ++team_counter; },
  };
  const bg = {
    data: bg_a,
    id: bg_a.id,
    layers: [],
    left: 0,
    right: 100,
    near: 0,
    far: 0,
    width: 100,
    depth: 0,
    height: 100,
    mid_x: 50,
    mid_z: 0,
    dispose() { },
    reset(data: IBgData) {
      this.data = data;
      this.id = data.id;
      this.layers = [];
    },
  };
  world.lfw = lfw;
  world.callbacks = new Callbacks();
  world.entities = [];
  world.ghosts = [];
  world.puppets = new Map();
  world.bg = bg;
  Object.defineProperty(world, "terrain", {
    configurable: true,
    writable: true,
    value: { reset() { } },
  });
  world._stage = new Stage(world, stages[0]);
  return { world, bg };
}

describe("World Stage 实例复用", () => {
  test("关卡完成后由 Stage 自己计时并调用 goto_next_stage", () => {
    const { world } = make_world();
    const stage = world.stage as Stage;
    const goto_next_stage = jest.fn();
    world.lfw.goto_next_stage = goto_next_stage;
    const before = jest.fn();
    stage.callbacks.on("on_before_goto_next_stage", before);
    stage.next_stage_delay = 3;
    (stage as any)._is_stage_finish = true;

    stage.update();
    expect(goto_next_stage).not.toHaveBeenCalled();

    stage.update();
    expect(stage.waiting_next_stage).toBe(true);
    expect(before).toHaveBeenCalledWith(stage, 3);
    expect(goto_next_stage).not.toHaveBeenCalled();

    stage.update();
    expect(goto_next_stage).not.toHaveBeenCalled();

    stage.update();
    expect(goto_next_stage).toHaveBeenCalledTimes(1);
    expect(stage.waiting_next_stage).toBe(false);
  });

  test("change_stage / change_bg 不替换 Stage，并通过 revision 通知切换", () => {
    const { world, bg } = make_world();
    const stage = world.stage as Stage;
    const events: { stage: Stage; prev: Stage; id: string }[] = [];
    world.callbacks.on("on_stage_change", (curr: Stage, prev: Stage) => {
      events.push({ stage: curr, prev, id: curr.id });
    });
    const revision = stage.revision;

    world.change_stage("s_b");
    expect(world.stage).toBe(stage);
    expect(stage.id).toBe("s_b");
    expect(stage.revision).toBe(revision + 1);
    expect(bg.data.id).toBe("bg_b");
    expect(events.at(-1)).toEqual({ stage, prev: stage, id: "s_b" });
    for (let i = 0; i < events.length; i++) expect(events[i].stage).toBe(stage);

    world.change_stage("s_b");
    expect(stage.revision).toBe(revision + 1);

    world.change_bg("bg_a");
    expect(world.stage).toBe(stage);
    expect(stage.id).toBe(Defines.VOID_STAGE.id);
    expect(bg.data.id).toBe("bg_a");
    expect(stage.revision).toBe(revision + 2);

    world.change_bg("bg_a");
    expect(stage.revision).toBe(revision + 2);
  });
});
