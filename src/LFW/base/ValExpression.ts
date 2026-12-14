import type { Entity } from "../entity/Entity";
import type { LFW } from "../LFW";
import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";
import { round } from "../utils";

export type IValGetterFn = (e: Entity) => number;

export interface IValExpressionOptions {
  tag?: string;
  vars?: Record<string, IValGetterFn>;
  lfw?: LFW;
}

export interface IValBagState {
  cur: number[];
  taken: number | undefined;
}

const bag_exprs = new WeakMap<LFW, Set<ValExpression>>();
let bag_expr_seq = 0;

const DEFAULT_VARS: Record<string, IValGetterFn> = {
  w: (e) => e.frame.width,
  h: (e) => e.frame.height,
  cx: (e) => e.frame.centerx,
  cy: (e) => e.frame.centery,
};

const is_digit = (c: string | undefined): boolean => !!c && c >= "0" && c <= "9";

const FLIP_VALUES: number[] = [-1, 1];

const is_ident_char = (c: string | undefined): boolean =>
  !!c && (
    (c >= "a" && c <= "z") ||
    (c >= "A" && c <= "Z") ||
    (c >= "0" && c <= "9") ||
    c === "_"
  );

class ValExpressionError extends Error {
  constructor(message: string, readonly index: number) {
    super(message);
  }
}

class ValExpressionParser {
  private index = 0;
  private readonly vars: Record<string, IValGetterFn>;
  constructor(
    private readonly text: string,
    private readonly tag: string,
    vars?: Record<string, IValGetterFn>,
    private readonly bag_states: IValBagState[] = [],
  ) {
    this.vars = vars ? { ...DEFAULT_VARS, ...vars } : DEFAULT_VARS;
  }
  private fail(message: string): never {
    throw new ValExpressionError(message, this.index);
  }
  parse(): IValGetterFn {
    if (!this.text) this.fail("empty expression");
    const v = this.parse_expr();
    if (this.index < this.text.length)
      this.fail(`unexpected '${this.text.slice(this.index)}'`);
    return v;
  }
  private parse_expr(): IValGetterFn {
    let ret = this.parse_term();
    for (; ;) {
      const op = this.text[this.index];
      if (op !== "+" && op !== "-") return ret;
      ++this.index;
      const right = this.parse_term();
      const l = ret, r = right;
      ret = op === "+" ? (e) => l(e) + r(e) : (e) => l(e) - r(e);
    }
  }
  private parse_term(): IValGetterFn {
    let ret = this.parse_unary();
    for (; ;) {
      const op = this.text[this.index];
      if (op !== "*" && op !== "/") return ret;
      ++this.index;
      const right = this.parse_unary();
      const l = ret, r = right;
      ret = op === "*" ? (e) => l(e) * r(e) : (e) => l(e) / r(e);
    }
  }
  private parse_unary(): IValGetterFn {
    if (this.text[this.index] !== "-") return this.parse_primary();
    ++this.index;
    const v = this.parse_unary();
    return (e) => -v(e);
  }
  private parse_primary(): IValGetterFn {
    const c = this.text[this.index];
    if (c === void 0) this.fail("unexpected end of expression");
    if (c === "(") {
      ++this.index;
      const v = this.parse_expr();
      if (this.text[this.index] !== ")") this.fail("missing ')'");
      ++this.index;
      return v;
    }
    if (is_digit(c) || c === ".") return this.parse_number();
    if (is_ident_char(c)) return this.parse_ident();
    this.fail(`unexpected character '${c}'`);
  }
  private parse_number(): IValGetterFn {
    const start = this.index;
    while (is_digit(this.text[this.index])) ++this.index;
    if (this.text[this.index] === ".") {
      ++this.index;
      while (is_digit(this.text[this.index])) ++this.index;
    }
    const raw = this.text.slice(start, this.index);
    const value = Number(raw);
    if (!Number.isFinite(value)) this.fail(`bad number '${raw}'`);
    return () => value;
  }
  private parse_ident(): IValGetterFn {
    const start = this.index;
    while (is_ident_char(this.text[this.index])) ++this.index;
    const name = this.text.slice(start, this.index);
    if (this.text[this.index] !== "(") {
      const v = this.vars[name];
      if (!v) this.fail(`unknown identifier '${name}'`);
      return v;
    }
    ++this.index;
    const args: IValGetterFn[] = [];
    if (this.text[this.index] !== ")") {
      args.push(this.parse_expr());
      while (this.text[this.index] === ",") {
        ++this.index;
        args.push(this.parse_expr());
      }
    }
    if (this.text[this.index] !== ")") this.fail(`missing ')' for '${name}(...'`);
    ++this.index;
    return this.parse_call(name, args);
  }
  private parse_call(name: string, args: IValGetterFn[]): IValGetterFn {
    const tag = this.tag;
    switch (name) {
      case "rand": {
        if (args.length !== 2) this.fail(`'rand' expects 2 arguments, got ${args.length}`);
        const a = args[0]!, b = args[1]!;
        return (e) => {
          e.lfw.mt.mark = tag;
          return e.lfw.mt.range(a(e), b(e));
        };
      }
      case "pick": {
        if (!args.length) this.fail(`'pick' expects at least 1 argument`);
        const scratch: number[] = new Array(args.length);
        return (e) => {
          for (let i = 0; i < args.length; ++i) scratch[i] = args[i]!(e);
          e.lfw.mt.mark = tag;
          return e.lfw.mt.pick(scratch)!;
        };
      }
      case "bag": {
        if (!args.length) this.fail(`'bag' expects at least 1 argument`);
        const scratch: number[] = new Array(args.length);
        const state: IValBagState = { cur: [], taken: void 0 };
        this.bag_states.push(state);
        return (e) => {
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
      }
      case "flip": {
        if (args.length) this.fail(`'flip' expects no arguments`);
        return (e) => {
          e.lfw.mt.mark = tag;
          return e.lfw.mt.pick(FLIP_VALUES)!;
        };
      }
      case "round": {
        if (args.length !== 1) this.fail(`'round' expects 1 argument, got ${args.length}`);
        const a = args[0]!;
        return (e) => round(a(e));
      }
    }
    return this.fail(`unknown function '${name}'`);
  }
}

export class ValExpression {
  readonly text: string;
  readonly tag: string;
  readonly err?: string;
  readonly bag_id: number = 0;
  readonly bag_states: IValBagState[] = [];
  private readonly _get: IValGetterFn;
  constructor(source: string, options?: IValExpressionOptions) {
    this.tag = options?.tag ?? "val_expr";
    const text = this.text = (source ?? "").replace(/\s/g, "");
    let get: IValGetterFn = () => 0;
    try {
      get = new ValExpressionParser(
        text,
        this.tag,
        options?.vars,
        this.bag_states,
      ).parse();
    } catch (e) {
      const err = e as ValExpressionError;
      this.err = `[ValExpression] ${this.tag}: ${err.message} @${err.index} in "${text}"`;
    }
    this._get = get;
    if (!this.err && options?.lfw && this.bag_states.length) {
      this.bag_id = ++bag_expr_seq;
      let exprs = bag_exprs.get(options.lfw);
      if (!exprs) bag_exprs.set(options.lfw, exprs = new Set());
      exprs.add(this);
    }
  }
  get(e: Entity): number {
    return this._get(e);
  }
}

export function write_val_bag_states(w: ByteWriter, lfw: LFW): void {
  const owned = bag_exprs.get(lfw);
  if (!owned?.size) {
    w.u32(0);
    return;
  }
  w.u32(owned.size);
  for (const expr of owned) {
    w.u32(expr.bag_id);
    w.u32(expr.bag_states.length);
    for (const state of expr.bag_states) {
      w.u32(state.cur.length);
      for (const value of state.cur) w.f64(value);
      if (state.taken === void 0) {
        w.bool(false);
      } else {
        w.bool(true);
        w.f64(state.taken);
      }
    }
  }
}

export function read_val_bag_states(r: ByteReader, lfw: LFW): void {
  const owned = bag_exprs.get(lfw);
  const by_id = new Map<number, ValExpression>();
  if (owned) {
    for (const expr of owned) by_id.set(expr.bag_id, expr);
  }
  const seen = new Set<number>();
  const n = r.u32();
  for (let i = 0; i < n; i++) {
    const id = r.u32();
    const state_n = r.u32();
    const expr = by_id.get(id);
    if (expr) seen.add(id);
    for (let j = 0; j < state_n; j++) {
      const cur_n = r.u32();
      const cur: number[] = new Array(cur_n);
      for (let k = 0; k < cur_n; k++) cur[k] = r.f64();
      const taken = r.bool() ? r.f64() : void 0;
      if (expr && j < expr.bag_states.length) {
        expr.bag_states[j].cur = cur;
        expr.bag_states[j].taken = taken;
      }
    }
    if (expr) {
      for (let j = state_n; j < expr.bag_states.length; j++) {
        expr.bag_states[j].cur = [];
        expr.bag_states[j].taken = void 0;
      }
    }
  }
  if (!owned?.size) return;
  for (const expr of owned) {
    if (seen.has(expr.bag_id)) continue;
    for (const state of expr.bag_states) {
      state.cur = [];
      state.taken = void 0;
    }
  }
}
