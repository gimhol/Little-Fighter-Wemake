import { join } from 'node:path';
import { DEFAULT_CONNECTIONS_FILE, JsonlHistoryStore } from './JsonlHistoryStore';
import type { IConnectionHistoryStore } from './IConnectionHistoryStore';
import { MysqlHistoryStore } from './MysqlHistoryStore';
import { DEFAULT_SQLITE_FILE, SqliteHistoryStore } from './SqliteHistoryStore';
import type { IHistoryStoreOptions } from './types';

export interface ICreateHistoryStoreOptions extends IHistoryStoreOptions {
  legacy_path?: string;
}

function error_text(error: unknown): string {
  return error instanceof Error ? error.message : `${error}`;
}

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
