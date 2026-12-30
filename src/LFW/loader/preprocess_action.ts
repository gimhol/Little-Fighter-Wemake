import { Expression } from "../base/Expression";
import type { TAction } from "../defines";
import type { IValGetterGetter } from "../defines/IExpression";
import { ActionType } from "../defines/actions/ActionType";
import type { LFW } from "../LFW";
import { is_non_blank_str } from "../utils";
import { get_val_geter_from_collision } from "./get_val_from_collision";
import { preprocess_next_frame } from "./preprocess_next_frame";

export function preprocess_action(
  lfw: LFW,
  action: TAction,
  jobs: Promise<unknown>[],
  get_val_getter: IValGetterGetter<any> = get_val_geter_from_collision,
): TAction {
  action.tester = action.test ? new Expression(
    action.test, get_val_getter
  ) : void 0
  action.type = action.type.toUpperCase() as ActionType;
  switch (action.type) {
    case ActionType.SOUND:
      for (const sound of action.data.path) {
        if (is_non_blank_str(sound) && !lfw.sounds.has(sound))
          jobs.push(lfw.sounds.load(sound, sound));
      }
      break;
    case ActionType.PARALLEL:
      if (action.data?.actions) {
        action.data.actions = action.data.actions.map(child => preprocess_action(lfw, child, jobs, get_val_getter));
      }
      break;
    case ActionType.NEXT_FRAME:
    case ActionType.DEFEND:
    case ActionType.BROKEN_DEFEND:
      preprocess_next_frame(action.data, lfw, jobs, get_val_getter);
      break;
  }
  return action;
}
preprocess_action.TAG = "preprocess_action";
