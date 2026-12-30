import { ActionType, EntityEnum, StateEnum } from "@/LFW/defines";
import { Entity } from "@/LFW/entity/Entity";
import { preprocess_frame } from "@/LFW/loader/preprocess_frame";

test("INextFrame 通过 actions 触发丢弃手持武器", () => {
  let dropped = 0;
  const velocity: number[] = [];
  const entity = Object.create(Entity.prototype) as Entity;
  Object.assign(entity, {
    lfw: { players: new Map() },
    world: {
      dataset: {
        infinity_mp: true,
      }
    },
    facing: 1,
    frame: { id: "0" },
    drop_holding: () => { dropped++; },
    holding: {
      lfw: { mt: { mark: "", range: () => 0 } },
      set_velocity: (vx: number, vy: number, vz: number) => {
        velocity.push(vx, vy, vz);
      },
    },
  });
  entity.handle_next_frame_result({
    frame: undefined,
    which: { actions: [{ type: ActionType.DROP }] },
  });
  expect(dropped).toBe(1);
  expect(velocity).toEqual([0, 6, 0]);
});

test("cook 数据阶段只为允许的 states 注入 s 键丢弃映射", () => {
  const allowed = [
    StateEnum.Standing,
    StateEnum.Walking,
    StateEnum.Running,
    StateEnum.Jump,
    StateEnum.Dash,
    StateEnum.Rowing,
  ];
  for (const state of allowed) {
    const frame = preprocess_frame({
      lfw: { sounds: { load: () => { } } },
      data: { type: EntityEnum.Fighter, id: "test" },
      jobs: [],
      frame: { id: "0", state, wait: 1, next: { id: "0" } },
    } as never);
    expect(frame.hit?.s).toMatchObject({
      actions: [{ type: ActionType.DROP }]
    });
  }
  for (const state of [StateEnum.Attacking, StateEnum.Defend, StateEnum.Lying]) {
    const frame = preprocess_frame({
      lfw: { sounds: { load: () => { } } },
      data: { type: EntityEnum.Fighter, id: "test" },
      jobs: [],
      frame: { id: "0", state, wait: 1, next: { id: "0" } },
    } as never);
    expect(frame.hit?.s).toBeUndefined();
  }
});
