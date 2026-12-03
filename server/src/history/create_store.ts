import { join } from 'node:path';
import { DEFAULT_CONNECTIONS_FILE, JsonlHistoryStore } from './JsonlHistoryStore';
import type { IConnectionHistoryStore } from './IConnectionHistoryStore';
import { MysqlHistoryStore } from './MysqlHistoryStore';
import { DEFAULT_SQLITE_FILE, SqliteHistoryStore } from './SqliteHistoryStore';
import type { IHistoryStoreOptions } from './types';

export interface ICreateHistoryStoreOptions extends IHistoryStoreOptions {
  /** 旧版 `history.path` / `HISTORY_FILE_PATH`，只在 JSONL 回退时使用 */
  legacy_path?: string;
}

function error_text(error: unknown): string {
  return error instanceof Error ? error.message : `${error}`;
}

/**
 * 按配置创建持久层。
 *
 * - `jsonl`（默认）：零依赖单文件，兼容旧配置
 * - `sqlite`：Node 内置 `node:sqlite`
 * - `mysql` / `mariadb`：通过 mysql2，驱动随发布包以 `mysql2.bundle.cjs` 分发
 *
 * SQLite / MySQL 初始化失败时打印原因并回退 JSONL，避免因为数据库故障导致联机服务起不来。
 */
export async function create_history_store(
  options: ICreateHistoryStoreOptions = {},
): Promise<IConnectionHistoryStore> {
  const type = `${options.type ?? 'jsonl'}`.trim().toLowerCase() || 'jsonl';
  const fallback_path = (type === 'jsonl' ? options.path?.trim() : void 0)
    || options.legacy_path?.trim()
    || join(process.cwd(), DEFAULT_CONNECTIONS_FILE);

  if (type === 'sqlite') {
    const path = options.path?.trim() || join(process.cwd(), DEFAULT_SQLITE_FILE);
    try {
      const store = new SqliteHistoryStore(path, options.table);
      await store.init();
      return store;
    } catch (error) {
      console.error(`[History] SQLite 不可用，回退 JSONL: ${error_text(error)}`);
    }
  } else if (type === 'mysql' || type === 'mariadb') {
    try {
      const store = new MysqlHistoryStore(options);
      await store.init();
      return store;
    } catch (error) {
      console.error(`[History] MySQL 不可用，回退 JSONL: ${error_text(error)}`);
    }
  } else if (type !== 'jsonl') {
    console.warn(`[History] 未知存储类型 "${type}"，使用 JSONL`);
  }

  const store = new JsonlHistoryStore(fallback_path);
  await store.init();
  return store;
}
