import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";
export interface ISimUIComponent {
  readonly sim_id: string;
  update_sim(dt: number): void;
  write_sim(w: ByteWriter): void;
  read_sim(r: ByteReader): void;
}



