import type {
  IActorData,
  IDirectorData,
  IDirectorGroupData,
  TActionData,
  TTimelineEntryData,
} from "../defines/IDirectorData";
import type { IDirectorIndex } from "../defines/IDirectorIndex";

function to_team_number(v: unknown): number {
  return Number(v);
}

function normalize_values(values?: Record<string, unknown>): void {
  if (!values || !("team" in values)) return;
  const raw = values.team;
  values.team = Array.isArray(raw) ? raw.map(to_team_number) : to_team_number(raw);
}

function normalize_actions(actions?: TActionData[]): void {
  if (!actions) return;
  for (const action of actions) {
    if (action.op === "set") normalize_values(action.values);
    else if (action.op === "cycle" && action.property === "team")
      action.values = action.values.map(to_team_number);
  }
}

function normalize_entries(entries?: TTimelineEntryData[]): void {
  if (!entries) return;
  for (const entry of entries) {
    if ("actions" in entry) normalize_actions(entry.actions);
    if ("entries" in entry) normalize_entries(entry.entries);
  }
}

function normalize_director(data: IDirectorData): IDirectorData {
  for (const actor of data.actors ?? []) normalize_values(actor.values);
  normalize_actions(data.setup);
  normalize_entries(data.timeline?.entries);
  return data;
}

export function to_director_list(raw: unknown): IDirectorData[] {
  if (!raw || typeof raw !== "object") return [];
  if (Array.isArray(raw))
    return raw.filter(is_director).map(normalize_director);
  const directors = (raw as { directors?: unknown }).directors;
  if (Array.isArray(directors))
    return directors.filter(is_director).map(normalize_director);
  return is_director(raw) ? [normalize_director(raw)] : [];
}

function is_director(raw: unknown): raw is IDirectorData {
  return !!raw && typeof raw === "object" && typeof (raw as { name?: unknown }).name === "string";
}

export function make_director_group(
  index: IDirectorIndex,
  raw: unknown,
  file: string = index.file,
): IDirectorGroupData {
  const name = index.name ?? (raw as { name?: unknown } | null)?.name;
  const ret: IDirectorGroupData = { id: index.id, file, directors: to_director_list(raw) };
  if (typeof name === "string" && name) ret.name = name;
  return ret;
}
