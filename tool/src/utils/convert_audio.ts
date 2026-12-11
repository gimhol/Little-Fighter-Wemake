import fs from "fs/promises";
import { _conf, conf } from "../conf";
import { whoami } from "../show_main_usage";
import {
  AUDIO_POLICY_VERSION,
  choose_audio_target,
  get_audio_kind,
  target_to_ffmpeg_args,
  type IAudioTarget,
  type TAudioKind,
} from "./audio_policy";
import { exec_cmd } from "./exec_cmd";
import { find_real_cmd } from "./find_real_cmd";
import { info, warn } from "./log";
import { probe_audio } from "./probe_audio";
import { tool_md5 } from "./tool_identity";

export let is_ffmpeg_tried = false;
let is_ffmpeg_logged = false;

function get_dst_path(
  out_dir: string,
  src_dir: string,
  src_path: string,
): string {
  return src_path.replace(src_dir, out_dir) + ".mp3";
}

export function print_ffmpeg_hints() {
  const { FFMPEG_CMD, FFMPEG_OPTS } = _conf ?? {};
  if (!is_ffmpeg_tried || FFMPEG_CMD && find_real_cmd(FFMPEG_CMD)) return;
  const hints = `
================== ffmpeg not found ==================
FFMPEG_OPTS = '${FFMPEG_OPTS}'
FFMPEG_CMD = '${FFMPEG_CMD}'

All audio files will not be converted to MP3. 

However, you can convert them to MP3 in your own way.

Then you need to put it into output zip file yourself.

To download ffmpeg: https://ffmpeg.org/download.html

'${whoami}' currently only supports MP3.

`.trim();
  console.log('\n')
  warn(hints)
}

/**
 * 解析 ffmpeg 命令。
 *
 * - `FFMPEG_CMD` 为空字符串：明确不使用 ffmpeg（跳过转换，保留旧行为）
 * - `FFMPEG_CMD` 有值但找不到：直接报错中止（避免静默产出没有音频的数据包）
 */
export function resolve_ffmpeg(): string {
  is_ffmpeg_tried = true;
  const { FFMPEG_CMD } = conf();
  if (!FFMPEG_CMD) return "";
  const real_cmd = find_real_cmd(FFMPEG_CMD);
  if (!real_cmd) {
    print_ffmpeg_hints();
    throw new Error(
      `找不到音频转换命令：FFMPEG_CMD = '${FFMPEG_CMD}'。\n` +
        `继续执行只会生成没有音频的数据包，已中止。\n` +
        `请安装 ffmpeg，或用 --ffmpeg <路径> 指定；确实不需要转换时，把 FFMPEG_CMD 显式设为空字符串。`,
    );
  }
  return real_cmd;
}

/** 单个文件的转码记录，供构建结束时汇总 */
export interface IAudioConvertRecord {
  src: string;
  dst: string;
  kind: TAudioKind;
  /** 动态策略选出的目标参数；强制指定 FFMPEG_OPTS* 时为空 */
  target?: IAudioTarget;
  before: number;
  after: number;
}

const records: IAudioConvertRecord[] = [];

/** 本次构建的转码记录（只读快照） */
export function audio_convert_records(): readonly IAudioConvertRecord[] {
  return records;
}

function kb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)}KB`;
}

/**
 * 打印音频转码汇总。
 *
 * 改策略后看这张表就知道影响面：数量 → 档位 → 字节数。
 */
export function print_audio_summary(): void {
  if (!records.length) return;
  const before = records.reduce((a, r) => a + r.before, 0);
  const after = records.reduce((a, r) => a + r.after, 0);
  const ratio = before ? ((after / before) * 100).toFixed(0) : "0";

  const buckets = new Map<string, { n: number; bytes: number }>();
  for (const r of records) {
    const key = r.target
      ? `${r.kind} ${r.target.sampleRate}Hz/${r.target.channels}ch/${r.target.kbps}k`
      : `${r.kind} 强制 FFMPEG_OPTS`;
    const b = buckets.get(key) ?? { n: 0, bytes: 0 };
    b.n++;
    b.bytes += r.after;
    buckets.set(key, b);
  }

  info(
    `[audio] 转码汇总（本次实际转码，缓存命中的未计入）：${records.length} 个文件，` +
      `${kb(before)} → ${kb(after)}（${ratio}%）`,
  );
  for (const [key, b] of [...buckets].sort((a, b2) => b2[1].bytes - a[1].bytes))
    info(`[audio]   ${key.padEnd(34)} × ${String(b.n).padStart(3)}  ${kb(b.bytes)}`);
}

/** 取该文件应使用的强制参数（全局 > 按类别 > 空=走动态策略） */
function forced_opts(kind: TAudioKind): string {
  const c = conf();
  const by_kind = (kind === "bgm" ? c.FFMPEG_OPTS_BGM : c.FFMPEG_OPTS_SFX) ?? "";
  const global = c.FFMPEG_OPTS ?? "";
  return (by_kind || global).trim();
}

async function convert_audio_impl(dst_path: string, src_path: string): Promise<void> {
  const real_cmd = resolve_ffmpeg();
  if (!real_cmd) return;
  if (!is_ffmpeg_logged) {
    is_ffmpeg_logged = true;
    info("Use ffmpeg:", real_cmd, "md5: " + await tool_md5(real_cmd));
  }

  const kind = get_audio_kind(src_path);
  const forced = forced_opts(kind);
  let target: IAudioTarget | undefined;
  let args: string[];

  if (forced) {
    args = forced.split(/\s+/).filter(Boolean);
  } else {
    const probe = await probe_audio(src_path, real_cmd);
    target = choose_audio_target(probe, kind);
    args = target_to_ffmpeg_args(target);

    // 兜底提示：源已经很短/很小的时候，按目标码率算出来可能并不比源小
    const estimated = (probe.duration * target.kbps * 1000) / 8;
    if (probe.size > 0 && estimated >= probe.size)
      warn(
        `[audio] 转码后可能不会变小：${src_path}（源 ${kb(probe.size)}，预估 ${kb(estimated)}）`,
      );
  }

  const before = await fs.stat(src_path).then((s) => s.size).catch(() => 0);
  await fs.rm(dst_path, { recursive: true, force: true }).catch(() => void 0);
  info("Convert audio", src_path, "=>\n    " + dst_path);
  if (target) info(`[audio]   ${target.reason}`);

  await exec_cmd(real_cmd, "-hide_banner", "-loglevel", "error", "-y", "-i", src_path, ...args, dst_path);

  const after = await fs.stat(dst_path).then((s) => s.size).catch(() => 0);
  if (!after) {
    throw new Error(
      `[audio] 转码没有产出文件：${src_path}\n` +
        `  ffmpeg: ${real_cmd}\n  参数: ${args.join(" ")}`,
    );
  }

  records.push({ src: src_path, dst: dst_path, kind, target, before, after });
  info(`[audio]   ${kb(before)} -> ${kb(after)}`);
}

export const convert_audio = Object.assign(convert_audio_impl, { get_dst_path });

/**
 * 音频专用的缓存盐。
 *
 * 只有音频的缓存条目会带上它，所以改音频策略/参数时只有音频重新转码，
 * 不会牵连图片与 dat 的全量重建。
 */
export function audio_cache_extra(): string {
  const c = conf();
  return [
    `audio-policy-v${AUDIO_POLICY_VERSION}`,
    c.FFMPEG_OPTS ?? "",
    c.FFMPEG_OPTS_BGM ?? "",
    c.FFMPEG_OPTS_SFX ?? "",
  ].join(";");
}
