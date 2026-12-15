import type {
  IValExpressionOptions,
  IValFunction,
  IValGetterFn,
} from "./IValExpressionOptions";
import { is_digit, is_ident_char } from "./helper";
import { ValExpressionError } from "./ValExpressionError";

export class ValExpression<T> {
  readonly text: string;
  readonly tag: string;
  readonly err?: string;
  private readonly _get: IValGetterFn<T>;
  private readonly vars: Record<string, IValGetterFn<T>>;
  private readonly functions?: ReadonlyMap<string, IValFunction<T>>;
  private index = 0;
  private error?: ValExpressionError;
  constructor(source: string, options?: IValExpressionOptions<T>) {
    this.tag = options?.tag ?? "val_expr";
    const text = this.text = (source ?? "").replace(/\s/g, "");
    this.vars = options?.vars ?? {};
    this.functions = options?.functions;
    const get = this.parse();
    if (get) {
      this._get = get;
    } else {
      this._get = () => 0;
      const err = this.error;
      this.err = err
        ? `[ValExpression] ${this.tag}: ${err.message} @${err.index} in "${text}"`
        : `[ValExpression] ${this.tag}: parse failed in "${text}"`;
    }
  }
  get(target: T): number {
    return this._get(target);
  }
  private fail(message: string): undefined {
    if (!this.error) this.error = new ValExpressionError(message, this.index);
    return void 0;
  }
  private parse(): IValGetterFn<T> | undefined {
    if (!this.text) {
      this.fail("empty expression");
      return;
    }
    const v = this.parse_expr();
    if (!v) return;
    if (this.index < this.text.length) {
      this.fail(`unexpected '${this.text.slice(this.index)}'`);
      return;
    }
    return v;
  }
  private parse_expr(): IValGetterFn<T> | undefined {
    let ret = this.parse_term();
    if (!ret) return;
    for (; ;) {
      const op = this.text[this.index];
      if (op !== "+" && op !== "-") return ret;
      ++this.index;
      const right = this.parse_term();
      if (!right) return;
      const l: IValGetterFn<T> = ret, r: IValGetterFn<T> = right;
      ret = op === "+" ? (t) => l(t) + r(t) : (t) => l(t) - r(t);
    }
  }
  private parse_term(): IValGetterFn<T> | undefined {
    let ret = this.parse_unary();
    if (!ret) return;
    for (; ;) {
      const op = this.text[this.index];
      if (op !== "*" && op !== "/") return ret;
      ++this.index;
      const right = this.parse_unary();
      if (!right) return;
      const l: IValGetterFn<T> = ret, r: IValGetterFn<T> = right;
      ret = op === "*" ? (t) => l(t) * r(t) : (t) => l(t) / r(t);
    }
  }
  private parse_unary(): IValGetterFn<T> | undefined {
    if (this.text[this.index] !== "-") return this.parse_primary();
    ++this.index;
    const v = this.parse_unary();
    if (!v) return;
    return (t) => -v(t);
  }
  private parse_primary(): IValGetterFn<T> | undefined {
    const c = this.text[this.index];
    if (c === void 0) return this.fail("unexpected end of expression");
    if (c === "(") {
      ++this.index;
      const v = this.parse_expr();
      if (!v) return;
      if (this.text[this.index] !== ")") return this.fail("missing ')'");
      ++this.index;
      return v;
    }
    if (is_digit(c) || c === ".") return this.parse_number();
    if (is_ident_char(c)) return this.parse_ident();
    return this.fail(`unexpected character '${c}'`);
  }
  private parse_number(): IValGetterFn<T> | undefined {
    const start = this.index;
    while (is_digit(this.text[this.index])) ++this.index;
    if (this.text[this.index] === ".") {
      ++this.index;
      while (is_digit(this.text[this.index])) ++this.index;
    }
    const raw = this.text.slice(start, this.index);
    const value = Number(raw);
    if (!Number.isFinite(value)) return this.fail(`bad number '${raw}'`);
    return () => value;
  }
  private parse_ident(): IValGetterFn<T> | undefined {
    const start = this.index;
    while (is_ident_char(this.text[this.index])) ++this.index;
    const name = this.text.slice(start, this.index);
    if (this.text[this.index] !== "(") {
      const v = this.vars[name];
      if (!v) return this.fail(`unknown identifier '${name}'`);
      return v;
    }
    ++this.index;
    const args: IValGetterFn<T>[] = [];
    if (this.text[this.index] !== ")") {
      const first = this.parse_expr();
      if (!first) return;
      args.push(first);
      while (this.text[this.index] === ",") {
        ++this.index;
        const arg = this.parse_expr();
        if (!arg) return;
        args.push(arg);
      }
    }
    if (this.text[this.index] !== ")") return this.fail(`missing ')' for '${name}(...'`);
    ++this.index;
    return this.parse_call(name, args);
  }
  private parse_call(name: string, args: IValGetterFn<T>[]): IValGetterFn<T> | undefined {
    const make = this.functions?.get(name);
    if (!make) return this.fail(`unknown function '${name}'`);
    const result = make(args, this.tag);
    if (typeof result === "string") return this.fail(result);
    return result;
  }
}
