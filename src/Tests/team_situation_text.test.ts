jest.mock("@/LFW", () => ({
  LFW: class LFW { },
}));

import { TeamSituationText } from "@/LFW/ui/component/TeamSituationText";

const situation = (overrides: Partial<{ alives: number; hp: number; reserve: number }> = {}) => ({
  team: 0,
  hp_max: 100,
  hp_r: 100,
  alives: 2,
  hp: 120,
  reserve: 1,
  ...overrides,
});

function create_component(args: string[] = []) {
  const situations = new Map<number, ReturnType<typeof situation>>();
  const world = {
    stage: { team: -10 },
    team_situations: { get: (team: number) => situations.get(team) },
    callbacks: { add: jest.fn(), del: jest.fn() },
  };
  const node = {
    lfw: { world },
    style: { fill_style: "" },
    set_text: jest.fn(),
  };
  const info = {
    id: "team_situation",
    name: "team_situation",
    cls: "TeamSituationText",
    enabled: true,
    args,
    props: {},
    properties: {},
  };
  const component = new TeamSituationText(
    node as never,
    "TeamSituationText",
    info as never,
  );
  return { component, node, world, situations };
}

describe("TeamSituationText", () => {
  test("无参数时显示当前关卡队伍，并订阅关卡切换", () => {
    const { component, node, world, situations } = create_component();
    situations.set(-10, situation());
    component.on_start();

    expect(node.set_text).toHaveBeenCalledWith("Man: 2 HP: 120 Reserve: 1");
    expect(world.callbacks.add).toHaveBeenCalledWith(component);

    world.stage = { team: -20 } as never;
    situations.set(-20, situation({ alives: 1, hp: 30, reserve: 0 }));
    component.on_stage_change(world.stage as never);
    expect(node.set_text).toHaveBeenLastCalledWith("Man: 1 HP: 30");

    component.on_stop();
    expect(world.callbacks.del).toHaveBeenCalledWith(component);
  });

  test("指定队伍时固定显示该队伍，不订阅关卡切换", () => {
    const { component, node, world, situations } = create_component(["1"]);
    situations.set(1, situation({ alives: 4, hp: 400, reserve: 2 }));
    component.on_start();

    expect(node.set_text).toHaveBeenCalledWith("Man: 4 HP: 400 Reserve: 2");
    expect(world.callbacks.add).not.toHaveBeenCalled();

    component.on_stop();
    expect(world.callbacks.del).not.toHaveBeenCalled();
  });

  test("队伍人数为 0 且没有余命时也会刷新文本", () => {
    const { component, node, situations } = create_component();
    situations.set(-10, situation({ alives: 0, hp: 0, reserve: 0 }));
    component.on_start();

    expect(node.set_text).toHaveBeenCalledWith("Man: 0 HP: 0");
  });

  test("队伍暂无数据时显示 0，不保留旧文本", () => {
    const { component, node } = create_component();
    component.on_start();

    expect(node.set_text).toHaveBeenCalledWith("Man: 0 HP: 0");
  });
});
