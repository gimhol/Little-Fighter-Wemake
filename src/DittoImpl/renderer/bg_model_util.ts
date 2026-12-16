import type { AnimationClip } from "../_t";

/** 解析 `!`（精确）/ `?`（模糊）路径前缀 */
export function resolve_bg_model_path(raw: string): { path: string; exact: boolean } {
  let path = raw.trim();
  let exact = true;
  if (path.startsWith("!")) path = path.slice(1);
  else if (path.startsWith("?")) {
    path = path.slice(1);
    exact = false;
  }
  return { path, exact };
}

/** 选择要播放的片段；`"*"` 表示第一个片段 */
export function select_bg_model_clip(
  anim: string | undefined,
  clips: readonly AnimationClip[],
): AnimationClip | undefined {
  const name = anim?.trim();
  if (!name || !clips.length) return void 0;
  if (name === "*") return clips[0];
  return clips.find((clip) => clip.name === name);
}
