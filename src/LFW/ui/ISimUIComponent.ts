import type { ByteWriter } from "../utils/ByteWriter";
import type { ByteReader } from "../utils/ByteReader";
export interface ISimUIComponent {
  readonly sim_id: string;
  update_sim(dt: number): void;
  to_sim_snapshot(): unknown;
  read_sim_snapshot(snapshot: unknown): void;
  write_sim(w: ByteWriter): void;
  read_sim(r: ByteReader): void;
}
