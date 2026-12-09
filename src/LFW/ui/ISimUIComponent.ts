export interface ISimUIComponent {
  readonly sim_id: string;
  update_sim(dt: number): void;
  to_sim_snapshot(): unknown;
  read_sim_snapshot(snapshot: unknown): void;
}
