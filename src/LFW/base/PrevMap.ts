export class ReadonlyPrevMap<K, V> {
  protected _a = new Map<K, V>();
  get(k: K): V | undefined;
  get(k: K, fallback: V): V;
  get(k: K, fallback?: V): V | undefined {
    return this._a.get(k) ?? fallback;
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
}