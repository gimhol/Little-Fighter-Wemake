import type { LFW, World } from "..";
import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";

export abstract class WorldSystem<NumKey extends string = string, StringKey extends string = string> {
  static readonly TAGS: Readonly<string | string[]> = "UIComponent"
  static get TAG(): string {
    const { TAGS } = this;
    return typeof TAGS === 'string' ? TAGS : (TAGS[0] ?? '');
  }
  readonly lfw: LFW;
  readonly world: World;
  readonly nums: Map<NumKey, number> = new Map();
  readonly strs: Map<StringKey, string> = new Map();
  constructor(world: World) {
    this.world = world;
    this.lfw = world.lfw;
  }
  num(key: NumKey, fallback: number): number;
  num(key: NumKey): number | undefined;
  num(key: NumKey, fallback?: number): number | undefined {
    return this.nums.get(key) ?? fallback;
  }
  set_num(key: NumKey, value?: number | undefined): void {
    if (typeof value !== 'number')
      this.nums.delete(key);
    else
      this.nums.set(key, value)
  }
  del_num(key: NumKey) {
    this.nums.delete(key);
  }

  str(key: StringKey, fallback: string): string;
  str(key: StringKey): string | undefined;
  str(key: StringKey, fallback?: string): string | undefined {
    return this.strs.get(key) ?? fallback;
  }
  set_str(key: StringKey, value?: string | null): void {
    if (typeof value !== 'string')
      this.strs.delete(key);
    else
      this.strs.set(key, value)
  }
  del_str(key: StringKey): void {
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
    r.str_num_map(this.nums);
    r.str_str_map(this.strs);
  }
  abstract update(dt: number): void;
}
