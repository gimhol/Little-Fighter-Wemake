import type { IExpression } from "../defines/IExpression";
import { min } from "../utils";
/** huh, huh and huh. -Gim */
export class Expressions<T> {
  list: IExpression<T>[] = [];
  index: number = 0;
  get is_first() { return this.index <= 0 }
  get is_last() { return this.index >= this.list.length - 1 }

  reset(list: IExpression<T>[]): void {
    this.index = 0;
    if (this.list === list) return;
    this.list.length = 0;
    if (list?.length) this.list.push(...list);
  }
  run(arg: T): boolean {
    const i = this.index;
    if (i < 0 || i >= this.list.length) return false
    return !!this.list[i].run(arg);
  }
  next(): void {
    this.index = min(this.index + 1, this.list.length - 1);
  }
  flow(arg: T): boolean {
    let pass = false
    do {
      const { is_last } = this;
      pass = this.run(arg)
      if (!pass || is_last) break;
      this.next();
    } while (1)
    return pass
  }
}
