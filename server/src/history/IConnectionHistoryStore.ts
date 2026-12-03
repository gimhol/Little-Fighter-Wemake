import type { IConnectionRecord } from './types';

/**
 * 连接历史持久层。
 *
 * 协调器只通过这个接口读写：JSONL、SQLite、MySQL 等实现可以互换。
 * 写入按 `rid` upsert（同一条连接的多份快照只保留最后一份）。
 */
export interface IConnectionHistoryStore {
  /** 存储类型，用于日志与排障：jsonl / sqlite / mysql */
  readonly kind: string;
  /** 建立连接/建表/准备目录；失败由工厂捕获并回退 JSONL */
  init(): Promise<void>;
  /** 读回最近 `limit` 条记录，按 connected_at 升序 */
  load(limit: number): Promise<IConnectionRecord[]>;
  /** 写入一份快照（按 rid 覆盖旧快照） */
  save(record: IConnectionRecord): Promise<void>;
  /** 用当前完整记录集替换存储（压缩 / 裁剪） */
  replace_all(records: IConnectionRecord[]): Promise<void>;
  /** 关闭连接/文件句柄 */
  close(): Promise<void>;
}
