export class StoryProgress {
  protected readonly _phases = new Map<string, number>();
  protected readonly _cutscenes = new Set<string>();

  get_phase(stage_id: string): number | undefined {
    return this._phases.get(stage_id);
  }

  set_phase(stage_id: string, phase_idx: number): void {
    this._phases.set(stage_id, phase_idx);
  }

  is_cutscene_seen(stage_id: string, phase_idx: number): boolean {
    return this._cutscenes.has(`${stage_id}:${phase_idx}`);
  }

  mark_cutscene_seen(stage_id: string, phase_idx: number): void {
    this._cutscenes.add(`${stage_id}:${phase_idx}`);
  }

  clear(): void {
    this._phases.clear();
    this._cutscenes.clear();
  }
}
