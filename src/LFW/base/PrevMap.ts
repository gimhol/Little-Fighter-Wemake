import type { ByteWriter } from "../utils/ByteWriter";
import type { ByteReader } from "../utils/ByteReader";
export class ReadonlyPrevSet<V> {
  protected _a = new Set<V>();
  get size() { return this._a.size; }
  get curr(): ReadonlySet<V> { return this._a; }
  has(v: V): boolean {
    return this._a.has(v);
  }
}
export class PrevSet<V> extends ReadonlyPrevSet<V> {
  private _b = new Set<V>();
  private _c = new Set<V>();
  begin(): this {
    this._c = this._b;
    this._c.clear();
    return this;
  }
  has_draft(v: V): boolean {
    return this._c.has(v);
  }
  add(v: V): this {
    this._c.add(v);
    return this;
  }
  commit(): this {
    this._b = this._a;
    this._a = this._c;
    return this;
  }

  write(w: ByteWriter, write_value: (w: ByteWriter, v: V) => void): void {
    w.u32(this._a.size);
    for (const v of this._a) write_value(w, v);
  }

  read(r: ByteReader, read_value: (r: ByteReader) => V): void {
    const n = r.u32();
    const a = new Set<V>();
    for (let i = 0; i < n; i++) a.add(read_value(r));
    this._a = a;
    this._b = new Set();
    this._c = new Set();
  }
  to_snapshot(): V[] {
    return [...this._a];
  }
  read_snapshot(values: readonly V[]): void {
    this._a = new Set(values);
    this._b = new Set();
    this._c = new Set();
  }
}

export class ReadonlyPrevMap<K, V> {
  protected _a = new Map<K, V>();
  get size() { return this._a.size; }
  get curr(): ReadonlyMap<K, V> { return this._a; }
  get(k: K): V | undefined;
  get(k: K, fallback: V): V;
  get(k: K, fallback?: V): V | undefined {
    return this._a.get(k) ?? fallback;
  }

  has(k: K): boolean {
    return this._a.has(k);
  }
}
export class PrevMap<K, V> extends ReadonlyPrevMap<K, V> {
  private _b = new Map<K, V>();
  private _c = new Map<K, V>();

  begin(): this {
    this._c = this._b;
    this._c.clear();
    return this;
  }

  draft(k: K): V | undefined;
  draft(k: K, fallback: V): V;
  draft(k: K, fallback?: V): V | undefined {
    return this._c.get(k) ?? fallback;
  }

  set(k: K, v: V): this {
    this._c.set(k, v);
    return this;
  }
  commit(): this {
    this._b = this._a;
    this._a = this._c;
    return this;
  }

  write(
    w: ByteWriter,
    write_key: (w: ByteWriter, k: K) => void,
    write_value: (w: ByteWriter, v: V) => void,
  ): void {
    w.u32(this._a.size);
    for (const [k, v] of this._a) {
      write_key(w, k);
      write_value(w, v);
    }
  }

  read(
    r: ByteReader,
    read_key: (r: ByteReader) => K,
    read_value: (r: ByteReader) => V,
  ): void {
    const n = r.u32();
    const a = new Map<K, V>();
    for (let i = 0; i < n; i++) a.set(read_key(r), read_value(r));
    this._a = a;
    this._b = new Map();
    this._c = new Map();
  }
  to_snapshot(): [K, V][] {
    return [...this._a];
  }
  read_snapshot(entries: readonly (readonly [K, V])[]): void {
    this._a = new Map(entries);
    this._b = new Map();
    this._c = new Map();
  }
}