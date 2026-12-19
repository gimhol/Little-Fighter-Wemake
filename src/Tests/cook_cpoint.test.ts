import { cook_cpoint } from "../LFW/dat_translator/cook_cpoint";
import { CondMaker } from "../LFW/dat_translator/CondMaker";
import { ActionTarget, ActionType, Defines, EntityVal, type ICpoint, type IFrameInfo } from "../LFW/defines";

function cook(raw: ICpoint): ICpoint {
  cook_cpoint(raw, {} as IFrameInfo);
  return raw;
}

describe("cook_cpoint", () => {
  test("decrease 生成时取绝对值，松手标记单独生成", () => {
    const positive = cook({ kind: 1, decrease: 7 });
    expect(positive.decrease).toBe(7);
    expect(positive.releasable).toBeUndefined();

    const negative = cook({ kind: 1, decrease: -7 });
    expect(negative.decrease).toBe(7);
    expect(negative.releasable).toBe(true);

    expect(cook({ kind: 1, decrease: 3 }).decrease).toBe(3);
    expect(cook({ kind: 1, decrease: 10 }).decrease).toBe(10);
  });

  test("正 injury 才写入硬直标记，负 injury 不写", () => {
    const pos = cook({ kind: 1, injury: 15 });
    expect(pos.injury).toBe(15);
    expect(pos.shaking).toBe(6);
    expect(pos.motionless).toBe(4);

    const neg = cook({ kind: 1, injury: -20 });
    expect(neg.injury).toBe(20);
    expect(neg.shaking).toBeUndefined();
    expect(neg.motionless).toBeUndefined();
  });

  test("throwinjury 负值转为 action，生成数据不再保留 throwinjury", () => {
    const gone = cook({ kind: 1, throwinjury: -2 });
    expect(gone.throwinjury).toBeUndefined();
    expect(gone.actions).toEqual([{
      type: ActionType.NEXT_FRAME,
      data: { ...Defines.NEXT_FRAME_GONE, target: ActionTarget.Attacker },
    }]);

    const transform = cook({ kind: 1, throwinjury: -1 });
    expect(transform.throwinjury).toBeUndefined();
    expect(transform.actions).toEqual([{
      type: ActionType.TRANSFORM,
      test: new CondMaker<EntityVal>()
        .add(EntityVal.IsSurvialRankMode, "!=", 1)
        .or(EntityVal.CatchingIsBoss, "!=", 1)
        .done(),
      data: { target: ActionTarget.Attacker, source: ActionTarget.Victim, release: 1 },
    }]);
  });

  test("正 throwinjury 保持为数值", () => {
    const pos = cook({ kind: 1, throwinjury: 30 });
    expect(pos.throwinjury).toBe(30);
    expect(pos.actions).toBeUndefined();
  });
});
