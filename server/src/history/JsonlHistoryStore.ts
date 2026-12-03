import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { IConnectionHistoryStore } from './IConnectionHistoryStore';
import type { IConnectionRecord } from './types';

export const DEFAULT_CONNECTIONS_FILE = 'connections.jsonl';

function is_record(value: unknown): value is IConnectionRecord {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<IConnectionRecord>;
  return typeof v.rid === 'string'
    && typeof v.client_id === 'string'
    && typeof v.connected_at === 'number'
    && Number.isFinite(v.connected_at);
}

export class JsonlHistoryStore implements IConnectionHistoryStore {
  readonly kind = 'jsonl';
  readonly path: string;

  constructor(path: string) {
    this.path = resolve(path);
  }

  async init(): Promise<void> {
    try {
      const dir = dirname(this.path);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      console.log(`[History] JSONL: ${this.path}`);
    } catch (error) {
      console.error(`[History] JSONL 目录不可写，连接历史将无法持久化: ${this.path}`, error);
    }
  }

  async load(limit: number): Promise<IConnectionRecord[]> {
    if (!existsSync(this.path)) return [];
    const by_rid = new Map<string, IConnectionRecord>();
    for (const line of readFileSync(this.path, 'utf8').split('\n')) {
      const raw = line.trim();
      if (!raw) continue;
      try {
        const value: unknown = JSON.parse(raw);
        if (is_record(value)) by_rid.set(value.rid, value);
      } catch {
        continue;
      }
    }
    const all = Array.from(by_rid.values()).sort((a, b) => a.connected_at - b.connected_at);
    const max = Math.max(1, Math.floor(limit));
    return all.slice(Math.max(0, all.length - max));
  }

  async save(record: IConnectionRecord): Promise<void> {
    appendFileSync(this.path, `${JSON.stringify(record)}\n`, { encoding: 'utf8', mode: 0o600 });
  }

  async replace_all(records: IConnectionRecord[]): Promise<void> {
    const all = [...records].sort((a, b) => a.connected_at - b.connected_at);
    const text = all.length ? `${all.map(v => JSON.stringify(v)).join('\n')}\n` : '';
    const tmp = `${this.path}.tmp`;
    writeFileSync(tmp, text, { encoding: 'utf8', mode: 0o600 });
    renameSync(tmp, this.path);
  }

  async close(): Promise<void> {}
}
