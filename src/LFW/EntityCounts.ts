import { round } from "./utils/math/base";
import type { ByteReader } from "./utils/ByteReader";
import type { ByteWriter } from "./utils/ByteWriter";

interface Bucket {
  total: number;
  teams: Map<number, number>;
}
/** 
 * NOTE:
 *    计划给bot做区段敌我优劣势的参考 
 *    可是如何与“欲望值”做不同程度的换算呢？
 *      - Gim
 */
export class EntityCounts {
  private readonly _buckets = new Map<number, Bucket>();
  private _last_section = NaN;
  private _last_bucket?: Bucket;
  private readonly _section: number = 300
  constructor(section: number) { this._section = section }

  clear(): void {
    this._buckets.clear();
    this._last_section = NaN;
    this._last_bucket = undefined;
  }

  private _bucket_at(section: number): Bucket | undefined {
    if (section !== this._last_section) {
      this._last_section = section;
      this._last_bucket = this._buckets.get(section);
    }
    return this._last_bucket;
  }

  add(x: number, team: number = 0): void {
    const section = round(x / this._section);
    let bucket = this._bucket_at(section);
    if (!bucket) {
      bucket = { total: 0, teams: new Map() };
      this._buckets.set(section, bucket);
      this._last_bucket = bucket;
    }
    bucket.total += 1;
    bucket.teams.set(team, (bucket.teams.get(team) ?? 0) + 1);
  }

  count(x: number, team: number, reverse: boolean = false): number {
    const bucket = this._bucket_at(round(x / this._section));
    if (!bucket) return 0;
    const count = bucket.teams.get(team) ?? 0;
    return reverse ? bucket.total - count : count;
  }

  total(x: number): number {
    return this._bucket_at(round(x / this._section))?.total ?? 0;
  }

  /** 区段内某队的优势程度，取整到 [-100, 100]：100 全是己方，0 均势，-100 全是其他人 */
  advantage(x: number, team: number): number {
    const bucket = this._bucket_at(round(x / this._section));
    if (!bucket || bucket.total === 0) return 0;
    return round((((bucket.teams.get(team) ?? 0) * 2 - bucket.total) / bucket.total) * 100);
  }

  write(w: ByteWriter): void {
    w.u32(this._buckets.size);
    for (const [section, bucket] of this._buckets) {
      w.f64(section);
      w.f64(bucket.total);
    }
  }

  read(r: ByteReader): void {
    this.clear();
    const n = r.u32();
    for (let i = 0; i < n; i++) {
      const section = r.f64();
      const total = r.f64();
      this._buckets.set(section, { total, teams: new Map([[0, total]]) });
    }
  }
}
