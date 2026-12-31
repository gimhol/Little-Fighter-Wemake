import type { LFW, World } from "..";
import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";

export abstract class SystemBase {
  static readonly TAGS: Readonly<string | string[]> = "SystemBase"
  static get TAG(): string {
    const { TAGS } = this;
    return typeof TAGS === 'string' ? TAGS : (TAGS[0] ?? '');
  }
  readonly lfw: LFW;
  readonly world: World;
  readonly nums: Map<string, number> = new Map();
  readonly strs: Map<string, string> = new Map();

  constructor(world: World) {
    this.world = world;
    this.lfw = world.lfw;
  }
  num(key: string): number | undefined;
  num(key: string, fallback: number): number;
  num(key: string, fallback?: number): number | undefined {
    return this.nums.get(key) ?? fallback;
  }
  set_num(key: string, value?: number | undefined): void {
    if (typeof value !== 'number')
      this.nums.delete(key);
    else
      this.nums.set(key, value)
  }
  del_num(key: string) {
    this.nums.delete(key);
  }

  str(key: string): string | undefined;
  str(key: string, fallback: string): string;
  str(key: string, fallback?: string): string | undefined {
    return this.strs.get(key) ?? fallback;
  }
  set_str(key: string, value?: string | null): void {
    if (typeof value !== 'string')
      this.strs.delete(key);
    else
      this.strs.set(key, value)
  }
  del_str(key: string): void {
    this.strs.delete(key);
  }

  reset(): void {
    this.nums.clear();
    this.strs.clear();
  }
  write(w: ByteWriter): void {
    w.str_num_map(this.nums);
    w.str_str_map(this.strs);
  }
  read(r: ByteReader): void {
    this.nums.clear();
    this.strs.clear();
    r.str_num_map(this.nums);
    r.str_str_map(this.strs);
  }
  abstract update(dt: number): void;
}
