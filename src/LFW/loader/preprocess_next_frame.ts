import { Expression } from "../base/Expression";
import type { INextFrame, TNextFrame } from "../defines";
import { ActionType } from "../defines/actions/ActionType";
import type { IValGetterGetter } from "../defines/IExpression";
import type { LFW } from "../LFW";
import { get_val_getter_from_entity } from "./get_val_from_entity";
import { preprocess_action } from "./preprocess_action";


export function preprocess_next_frame(nf: INextFrame, lfw?: LFW, jobs?: Promise<unknown>[], get_val_getter?: IValGetterGetter<any>): INextFrame;
export function preprocess_next_frame(nf: INextFrame[], lfw?: LFW, jobs?: Promise<unknown>[], get_val_getter?: IValGetterGetter<any>): INextFrame[];
export function preprocess_next_frame(nf: TNextFrame, lfw?: LFW, jobs?: Promise<unknown>[], get_val_getter?: IValGetterGetter<any>): TNextFrame;
export function preprocess_next_frame(
  nf: TNextFrame,
  lfw?: LFW,
  jobs?: Promise<unknown>[],
  get_val_getter: IValGetterGetter<any> = get_val_getter_from_entity,
): TNextFrame {
  if (Array.isArray(nf))
    return nf.map(i => preprocess_next_frame(i, lfw, jobs, get_val_getter))
  if (typeof nf.expression === "string")
    nf.__judger = new Expression(nf.expression, get_val_getter);
  if (nf.actions?.length) {
    if (lfw && jobs)
      nf.actions = nf.actions.map(a => preprocess_action(lfw, a, jobs, get_val_getter));
    else
      nf.actions = nf.actions.map(a => {
        a.type = a.type.toUpperCase() as ActionType;
        a.tester = a.test ? new Expression(a.test, get_val_getter) : void 0;
        return a;
      });
  }
  return nf;
}
preprocess_next_frame.Tag = 'preprocess_next_frame'


