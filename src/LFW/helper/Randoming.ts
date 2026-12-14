import { MersenneTwister } from "../utils/math/MersenneTwister";
import type { ByteWriter } from "../utils/ByteWriter";
import type { ByteReader } from "../utils/ByteReader";
type NotEmptyArray<T> = [T, ...T[]]
export interface IRandomingSnapshot {
  name: string;
  cur: number[];
  taken: number | null;
}
export type TRandomingPoolKind = 'obj' | 'bg';
export class Randoming<T> {
  static mt = new MersenneTwister(Date.now())
  static create<T>(name: string, src: NotEmptyArray<T>, mt?: MersenneTwister, duplicate?: boolean): Randoming<T>;
  static create<T>(name: string, src: T[], mt?: MersenneTwister, duplicate?: boolean): Randoming<T | undefined>;
  static create<T>(name: string, src: T[], mt: MersenneTwister = Randoming.mt, duplicate: boolean = false): Randoming<T | undefined> {
    return new Randoming<T | undefined>(name, src, mt, duplicate)
  }

  readonly name: string;
  readonly mt: MersenneTwister;
  protected _src: Readonly<T[]>;
  protected cur: T[]
  protected taken: T | null = null;
  protected duplicate: boolean;
  get src() { return this._src }


  constructor(name: string, src: T[], mt: MersenneTwister = Randoming.mt, duplicate: boolean = false) {
    this.name = name;
    this.mt = mt
    this._src = src;
    this.cur = [...src];
    this.duplicate = duplicate;
  }
  set_src(src: Readonly<T[]>) {
    this._src = src;
    return this;
  }
  get(): T {
    if (this.duplicate) {
      this.taken = this.random_get()!
    } else {
      this.taken = this.random_take()!
    }
    return this.taken;
  }
  protected random_get(): T | undefined {
    const idx = this.random_in(0, this.src.length)
    return this.src[idx];
  }
  protected random_take(): T | undefined {
    if (!this.cur.length) {
      this.cur = this._src.length > 1 ? this._src.filter(v => v != this.taken) : [...this._src];
    }
    const idx = this.random_in(0, this.cur.length);
    return this.cur.splice(idx, 1)[0];
  }
  protected random_in(l: number, r: number) {
    this.mt.mark = this.name;
    return this.mt.range(l, r);
  }

  write(w: ByteWriter): void {
    w.str(this.name);
    const indices: number[] = [];
    for (const v of this.cur) {
      const i = this._src.indexOf(v);
      if (i >= 0) indices.push(i);
    }
    w.u32(indices.length);
    for (const i of indices) w.u32(i);
    const taken = this.taken == null ? -1 : this._src.indexOf(this.taken);
    w.i32(taken);
  }

  read(r: ByteReader): void {
    r.str();
    const cur_n = r.u32();
    this.cur = [];
    for (let i = 0; i < cur_n; i++) {
      const v = this._src[r.u32()];
      if (v !== void 0) this.cur.push(v);
    }
    const taken = r.i32();
    this.taken = taken < 0 ? null : (this._src[taken] ?? null);
  }
  static skip(r: ByteReader): void {
    r.str();
    const cur_n = r.u32();
    r.skip(cur_n * 4);
    r.i32();
  }

  to_snapshot(): IRandomingSnapshot {
    const cur: number[] = [];
    for (const v of this.cur) {
      const i = this._src.indexOf(v);
      if (i >= 0) cur.push(i);
    }
    const taken = this.taken == null ? -1 : this._src.indexOf(this.taken);
    return { name: this.name, cur, taken: taken >= 0 ? taken : null };
  }
  read_snapshot(s: IRandomingSnapshot): this {
    this.cur = [];
    for (const i of s.cur) {
      const v = this._src[i];
      if (v !== void 0) this.cur.push(v);
    }
    this.taken = s.taken == null ? null : (this._src[s.taken] ?? null);
    return this;
  }
}
