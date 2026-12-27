import { stat } from "fs/promises";
import path from "path";
import { copy_dir } from "./copy_dir";
import { warn } from "./log";

export interface IExtraDirsCopyResult {
  /** Number of files copied from all extra_data layers. */
  files: number;
  /** Relative paths present in more than one layer (a later layer wins). */
  overrides: string[];
  used_dirs: string[];
  skipped_dirs: string[];
}

/**
 * Copy one or more extra_data directories into the generated data directory.
 *
 * Layers are merged in listed order: files that exist only in an earlier layer
 * are kept, and when several layers contain the same relative path the LAST
 * one wins (an overlay). This also lets a small project-specific extra_data
 * override selected assets from the shared extra_data.
 */
export async function copy_extra_dirs(
  src_dirs: readonly string[],
  dst_dir_path: string,
): Promise<IExtraDirsCopyResult> {
  const owners = new Map<string, string>();
  const overrides: string[] = [];
  const used_dirs: string[] = [];
  const skipped_dirs: string[] = [];
  let files = 0;

  for (const src_dir_path of src_dirs) {
    const info = await stat(src_dir_path).catch((e: NodeJS.ErrnoException) => {
      if (e.code === "ENOENT" || e.code === "ENOTDIR") return undefined;
      throw e;
    });
    if (!info?.isDirectory()) {
      skipped_dirs.push(src_dir_path);
      warn(`Extra data directory not found, skipped: "${src_dir_path}"`);
      continue;
    }
    used_dirs.push(src_dir_path);
    await copy_dir(src_dir_path, dst_dir_path, (src_path, dst_path) => {
      files++;
      const rel = path.relative(dst_dir_path, dst_path).replace(/\\/g, "/");
      const prev = owners.get(rel);
      if (prev && path.resolve(prev) !== path.resolve(src_path)) {
        overrides.push(rel);
        warn(`Extra data override: "${rel}" from "${src_dir_path}" replaces "${prev}"`);
      }
      owners.set(rel, src_path);
    });
  }
  return { files, overrides, used_dirs, skipped_dirs };
}
