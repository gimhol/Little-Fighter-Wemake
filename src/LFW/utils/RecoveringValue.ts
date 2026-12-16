import type { ByteReader } from './ByteReader';
import type { ByteWriter } from './ByteWriter';
import { clamp_add } from './math';
import { Times } from './Times';


export class RecoveringValue {
  public max: number = 0;
  public value: number = 0;
  public delta: number = 0;
  private times = new Times();
  get ticks() { return this.times.max }
  set ticks(v: number) { this.times.max = v }
  reset(): void {
    this.times.reborn();
    this.value = 0;
  }
  update(dt: number): void {
    if (this.value >= this.max) return;
    if (!this.times.add(dt)) return;
    this.value = clamp_add(this.value, this.delta, 0, this.max);
  }
  write(w: ByteWriter): void {
    w.f64(this.value);
    w.f64(this.max);
    w.f64(this.delta);
    this.times.write(w);
  }
  read(r: ByteReader): void {
    this.value = r.f64();
    this.max = r.f64();
    this.delta = r.f64();
    this.times.read(r);
  }
}
