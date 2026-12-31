import { encodeUTF8 } from "./utf8";

export class ByteWriter {
  constructor(
    readonly view: DataView,
    public off: number = 0,
    readonly limit: number = view.byteLength,
  ) { }

  private _need(n: number): void {
    if (this.off + n > this.limit)
      throw new RangeError(`[ByteWriter] overflow: ${this.off + n} > ${this.limit}`);
  }

  u8(v: number): void { this._need(1); this.view.setUint8(this.off, v); this.off += 1; }
  i8(v: number): void { this._need(1); this.view.setInt8(this.off, v); this.off += 1; }
  u16(v: number): void { this._need(2); this.view.setUint16(this.off, v); this.off += 2; }
  i16(v: number): void { this._need(2); this.view.setInt16(this.off, v); this.off += 2; }
  u32(v: number): void { this._need(4); this.view.setUint32(this.off, v); this.off += 4; }
  i32(v: number): void { this._need(4); this.view.setInt32(this.off, v); this.off += 4; }
  f32(v: number): void { this._need(4); this.view.setFloat32(this.off, v); this.off += 4; }
  f64(v: number): void { this._need(8); this.view.setFloat64(this.off, v); this.off += 8; }
  bool(v: boolean): void { this.u8(v ? 1 : 0); }
  u32_arr(v: number[]): void { this.u32(v.length); for (const i of v) this.u32(i); }
  u32_set(v: Set<number>): void { this.u32(v.size); for (const id of v) this.u32(id); }

  bytes(src: Uint8Array): void {
    this._need(src.length);
    for (let i = 0; i < src.length; i++) this.view.setUint8(this.off + i, src[i]);
    this.off += src.length;
  }

  str(s: string): void {
    const bytes = encodeUTF8(s);
    if (bytes.length > 0xffff) throw new RangeError("[ByteWriter] string too long");
    this.u16(bytes.length);
    this.bytes(bytes);
  }
  str_arr(s: string[]): void {
    this.u32(s.length);
    for (let i = 0; i < s.length; i++) {
      this.str(s[i]);
    }
  }
  str_set(s: Set<string>): void {
    this.u32(s.size);
    for (const i of s) {
      this.str(i);
    }
  }
  reserve(n: number): number {
    this._need(n);
    const pos = this.off;
    this.off += n;
    return pos;
  }

  patch_u32(pos: number, v: number): void {
    this.view.setUint32(pos, v);
  }

  ascii(s: string) {
    this.u32(s.length);
    for (let i = 0; i < s.length; i++)
      this.u8(s.charCodeAt(i));
  }

  str_num_map(m: Map<string, number>): void {
    this.u32(m.size)
    for (const [k, v] of m) {
      this.str(k);
      this.f64(v);
    }
  }

  str_str_map(m: Map<string, string>): void {
    this.u32(m.size)
    for (const [k, v] of m) {
      this.str(k);
      this.str(v);
    }
  }
}
