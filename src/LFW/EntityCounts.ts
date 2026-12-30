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
  readonly section: number = 300
  constructor(section: number) { this.section = section }

  section_at(x: number): number { return round(x / this.section) }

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
    const section = round(x / this.section);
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
    const bucket = this._bucket_at(round(x / this.section));
    if (!bucket) return 0;
    const count = bucket.teams.get(team) ?? 0;
    return reverse ? bucket.total - count : count;
  }

  total(x: number): number {
    return this._bucket_at(round(x / this.section))?.total ?? 0;
  }

  /** 区段内某队的优势程度，取整到 [-100, 100]：100 全是己方，0 均势，-100 全是其他人 */
  advantage(x: number, team: number): number {
    const bucket = this._bucket_at(round(x / this.section));
    if (!bucket || bucket.total === 0) return 0;
    return round((((bucket.teams.get(team) ?? 0) * 2 - bucket.total) / bucket.total) * 100);
  }

  threat(x: number, team: number): number {
    const bucket = this._bucket_at(round(x / this.section));
    if (!bucket || bucket.total === 0) return 0;
    const mine = bucket.teams.get(team) ?? 0;
    return round(((bucket.total - mine) / bucket.total) * 100);
  }

  /** 左、中、右三个区段合并后的优势程度，范围 [-100, 100] */
  advantage3(x: number, team: number): number {
    const center = round(x / this.section);
    let total = 0;
    let mine = 0;
    for (let section = center - 1; section <= center + 1; section++) {
      const bucket = this._buckets.get(section);
      if (!bucket) continue;
      total += bucket.total;
      mine += bucket.teams.get(team) ?? 0;
    }
    if (total === 0) return 0;
    return round(((mine * 2 - total) / total) * 100);
  }

  /**
   * 当前区段 + 距离目标更近的相邻区段 的优势程度
   *
   * @param exclude_x 需要排除的一个己方单位所在位置（例如 Bot 自己）
   */
  advantage2(x: number, team: number, target_x: number, exclude_x?: number): number {
    const center = round(x / this.section);
    const direction = target_x >= center * this.section ? 1 : -1;
    const exclude_section = exclude_x === undefined
      ? NaN
      : round(exclude_x / this.section);
    let total = 0;
    let mine = 0;
    for (const section of [center, center + direction]) {
      const bucket = this._buckets.get(section);
      if (!bucket) continue;
      const bucket_mine = bucket.teams.get(team) ?? 0;
      if (section === exclude_section && bucket_mine > 0) {
        total += bucket.total - 1;
        mine += bucket_mine - 1;
      } else {
        total += bucket.total;
        mine += bucket_mine;
      }
    }
    if (total === 0) return 0;
    return round(((mine * 2 - total) / total) * 100);
  }

  /** 当前区段 + 面朝方向相邻区段的优势程度，facing 为正向右、为负向左 */
  advantage_front(x: number, team: number, facing: number): number {
    return this.f1(x, team, facing);
  }

  private _forward(x: number, team: number, facing: number, span: number): number {
    const center = round(x / this.section);
    const direction = facing >= 0 ? 1 : -1;
    let total = 0;
    let mine = 0;
    for (let i = 0; i <= span; i++) {
      const section = center + direction * i;
      const bucket = this._buckets.get(section);
      if (!bucket) continue;
      total += bucket.total;
      mine += bucket.teams.get(team) ?? 0;
    }
    if (total === 0) return 0;
    return round(((mine * 2 - total) / total) * 100);
  }

  /** 当前区段 + 前方 1 段 */
  f1(x: number, team: number, facing: number): number {
    return this._forward(x, team, facing, 1);
  }
  /** 当前区段 + 前方 1~2 段 */
  f2(x: number, team: number, facing: number): number {
    return this._forward(x, team, facing, 2);
  }
  /** 当前区段 + 前方 1~3 段 */
  f3(x: number, team: number, facing: number): number {
    return this._forward(x, team, facing, 3);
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
