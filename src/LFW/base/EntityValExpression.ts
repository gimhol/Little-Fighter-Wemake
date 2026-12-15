import type { Entity } from "../entity/Entity";
import {
  ValExpression as BaseValExpression,
  type IValFunction,
  type IValGetterFn,
} from "./ValExpression";

export interface IEntityValExpressionOptions {
  tag?: string;
}

const ENTITY_VAL_VARS: Record<string, IValGetterFn<Entity>> = {
  w: (e) => e.frame.width,
  h: (e) => e.frame.height,
  cx: (e) => e.frame.centerx,
  cy: (e) => e.frame.centery,
};

const FLIP_VALUES = [-1, 1];

const ENTITY_VAL_FUNCTIONS = new Map<string, IValFunction<Entity>>();

ENTITY_VAL_FUNCTIONS.set("rand", (args, tag) => {
  if (args.length !== 2) return `'rand' expects 2 arguments, got ${args.length}`;
  const a = args[0]!, b = args[1]!;
  return (e) => {
    e.lfw.mt.mark = tag;
    return e.lfw.mt.range(a(e), b(e));
  };
});

ENTITY_VAL_FUNCTIONS.set("pick", (args, tag) => {
  if (!args.length) return "'pick' expects at least 1 argument";
  const scratch: number[] = new Array(args.length);
  return (e) => {
    for (let i = 0; i < args.length; ++i) scratch[i] = args[i]!(e);
    e.lfw.mt.mark = tag;
    return e.lfw.mt.pick(scratch)!;
  };
});

ENTITY_VAL_FUNCTIONS.set("bag", (args, tag) => {
  if (!args.length) return "'bag' expects at least 1 argument";
  const scratch: number[] = new Array(args.length);
  const state_key = {};
  return (e) => {
    const state = e.world.val_bags.get(state_key);
    for (let i = 0; i < args.length; ++i) scratch[i] = args[i]!(e);
    if (!state.cur.length) {
      state.cur = args.length > 1
        ? scratch.filter((v) => v !== state.taken)
        : scratch.slice();
      if (!state.cur.length) state.cur = scratch.slice();
    }
    e.lfw.mt.mark = tag;
    const idx = e.lfw.mt.range(0, state.cur.length);
    state.taken = state.cur.splice(idx, 1)[0];
    return state.taken!;
  };
});

ENTITY_VAL_FUNCTIONS.set("flip", (args, tag) => {
  if (args.length) return "'flip' expects no arguments";
  return (e) => {
    e.lfw.mt.mark = tag;
    return e.lfw.mt.pick(FLIP_VALUES)!;
  };
});

ENTITY_VAL_FUNCTIONS.set("round", (args) => {
  if (args.length !== 1) return `'round' expects 1 argument, got ${args.length}`;
  const a = args[0]!;
  return (e) => Math.round(a(e));
});

export class EntityValExpression extends BaseValExpression<Entity> {
  constructor(source: string, options?: IEntityValExpressionOptions) {
    super(source, {
      tag: options?.tag,
      vars: ENTITY_VAL_VARS,
      functions: ENTITY_VAL_FUNCTIONS,
    });
  }
}
