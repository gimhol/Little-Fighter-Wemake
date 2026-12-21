export interface IStoryProgressData {
  phases: [string, number][];
  cutscenes: string[];
}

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

  serialize(): IStoryProgressData {
    return {
      phases: [...this._phases.entries()],
      cutscenes: [...this._cutscenes],
    };
  }

  deserialize(data?: Partial<IStoryProgressData>): void {
    this.clear();
    if (!data) return;
    for (const phase of data.phases ?? []) {
      if (!Array.isArray(phase)) continue;
      const [stage_id, phase_idx] = phase;
      if (typeof stage_id !== "string" || !Number.isFinite(phase_idx)) continue;
      this._phases.set(stage_id, phase_idx);
    }
    for (const key of data.cutscenes ?? []) {
      if (typeof key === "string") this._cutscenes.add(key);
    }
  }

  clear(): void {
    this._phases.clear();
    this._cutscenes.clear();
  }
}
