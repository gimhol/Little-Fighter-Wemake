import { decodeUTF8 } from "./utf8";

export class ByteReader {
  constructor(
    readonly view: DataView,
    public off: number = 0,
    readonly limit: number = view.byteLength,
  ) { }

  private _need(n: number): void {
    if (this.off + n > this.limit)
      throw new RangeError(`[ByteReader] overflow: ${this.off + n} > ${this.limit}`);
  }

  u8(): number { this._need(1); const v = this.view.getUint8(this.off); this.off += 1; return v; }
  i8(): number { this._need(1); const v = this.view.getInt8(this.off); this.off += 1; return v; }
  u16(): number { this._need(2); const v = this.view.getUint16(this.off); this.off += 2; return v; }
  i16(): number { this._need(2); const v = this.view.getInt16(this.off); this.off += 2; return v; }
  u32(): number { this._need(4); const v = this.view.getUint32(this.off); this.off += 4; return v; }
  i32(): number { this._need(4); const v = this.view.getInt32(this.off); this.off += 4; return v; }
  f32(): number { this._need(4); const v = this.view.getFloat32(this.off); this.off += 4; return v; }
  f64(): number { this._need(8); const v = this.view.getFloat64(this.off); this.off += 8; return v; }
  bool(): boolean { return this.u8() !== 0; }
  u32_arr(o: number[]): void {
    const l = o.length = this.u32();
    for (let i = 0; i < l; i++)
      o[i] = this.u32();
  }
  u32_set(o: Set<number>): void {
    o.clear();
    const l = this.u32();
    for (let i = 0; i < l; i++)
      o.add(this.u32());
  }
  bytes(n: number): Uint8Array {
    this._need(n);
    const ret = new Uint8Array(n);
    for (let i = 0; i < n; i++) ret[i] = this.view.getUint8(this.off + i);
    this.off += n;
    return ret;
  }

  str(): string {
    const len = this.u16();
    this._need(len);
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = this.view.getUint8(this.off + i);
    this.off += len;
    return decodeUTF8(bytes);
  }

  str_arr(o: string[] = []): string[] {
    const l = this.u32();
    for (let i = 0; i < l; i++) {
      o.push(this.str());
    }
    return o;
  }
  str_set(o: Set<string> = new Set()): Set<string> {
    const l = this.u32();
    for (let i = 0; i < l; i++) {
      o.add(this.str());
    }
    return o;
  }
  skip(n: number): void {
    this._need(n);
    this.off += n;
  }

  get remaining(): number {
    return this.limit - this.off;
  }

  get eof(): boolean {
    return this.off >= this.limit;
  }

  ascii(): string {
    let s = '';
    const l = this.u32();
    for (let i = 0; i < l; i++)
      s += String.fromCharCode(this.u8());
    return s;
  }

  str_num_map(o: Map<string, number> = new Map()): Map<string, number> {
    const l = this.u32()
    for (let i = 0; i < l; i++) {
      o.set(this.str(), this.f64())
    }
    return o;
  }

  str_str_map(o: Map<string, string> = new Map()): Map<string, string> {
    const l = this.u32()
    for (let i = 0; i < l; i++) {
      o.set(this.str(), this.str())
    }
    return o;
  }
}
