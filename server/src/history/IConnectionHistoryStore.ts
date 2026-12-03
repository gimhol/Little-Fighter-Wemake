import type { IConnectionRecord } from './types';

export interface IConnectionHistoryStore {
  readonly kind: string;
  init(): Promise<void>;
  load(limit: number): Promise<IConnectionRecord[]>;
  save(record: IConnectionRecord): Promise<void>;
  replace_all(records: IConnectionRecord[]): Promise<void>;
  close(): Promise<void>;
}
