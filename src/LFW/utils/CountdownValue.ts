import type { ByteReader } from './ByteReader';
import type { ByteWriter } from './ByteWriter';
import { clamp_add } from './math';

export class CountdownValue {
  public max: number = 0;
  public value: number = 0;

  reset(): void {
    this.value = 0;
  }
  update(dt: number, enabled: boolean = true): void {
    if (!enabled || this.value <= 0) return;
    this.value = clamp_add(this.value, -dt, 0, this.max);
  }
  write(w: ByteWriter): void {
    w.f64(this.value);
    w.f64(this.max);
  }
  read(r: ByteReader): void {
    this.value = r.f64();
    this.max = r.f64();
  }
}
