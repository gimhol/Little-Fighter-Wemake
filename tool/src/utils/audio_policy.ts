import type { IAudioProbe } from "./probe_audio";

/**
 * 音频转码策略版本。
 *
 * 改动本文件里任何决策（阈值、档位、参数）时**必须** +1：
 * 它会被 `make_tool_salt()` 算进构建缓存盐，否则旧产物不会重新生成。
 */
export const AUDIO_POLICY_VERSION = 1;

export type TAudioKind = "bgm" | "sfx";

export interface IAudioTarget {
  kind: TAudioKind;
  codec: string;
  kbps: number;
  sampleRate: number;
  channels: number;
  /** 决策依据，写进构建日志 */
  reason: string;
}

/** MP3（MPEG-1/2/2.5 Layer III）支持的采样率 */
const MP3_SAMPLE_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];

/** 按路径判断用途：`bgm/` 下的是背景音乐，其余都按音效处理 */
export function get_audio_kind(src_path: string): TAudioKind {
  const p = src_path.replace(/\\/g, "/").toLowerCase();
  return /(^|\/)bgm\//.test(p) ? "bgm" : "sfx";
}

/**
 * 吸附到最近的 MP3 支持采样率。
 *
 * `-ar` 是重采样（时长与音高都保持原样），所以 20200/22000 这类“改过头的采样率”
 * 吸附到 22050 是安全的；不吸附会因为 MP3 不支持该采样率而被迫上采样到 44100。
 */
export function nearest_sample_rate(sample_rate: number): number {
  if (!(sample_rate > 0)) return 44100;
  let best = MP3_SAMPLE_RATES[0];
  for (const rate of MP3_SAMPLE_RATES)
    if (Math.abs(rate - sample_rate) < Math.abs(best - sample_rate)) best = rate;
  return best;
}

/** PCM 源的目标码率：按带宽与声道给预算 */
export function pcm_target_kbps(sample_rate: number, channels: number): number {
  const per_channel =
    sample_rate <= 12000 ? 32 :
      sample_rate <= 24000 ? 48 :
        sample_rate <= 32000 ? 56 : 64;
  return channels >= 2 ? Math.min(192, per_channel * 2) : per_channel;
}

/**
 * 决定转码目标参数。
 *
 * 原则：**码率不超过源的信息量**。
 * - 有损源（wma/mp3/aac…）：与源持平，不再放大（源 64k → 目标 64k）；
 * - PCM 源：由采样率与声道数推定（22.05k 单声道 → 48k，44.1k 单声道 → 64k）。
 */
export function choose_audio_target(probe: IAudioProbe, kind: TAudioKind): IAudioTarget {
  const sampleRate = nearest_sample_rate(probe.sampleRate);
  const channels = probe.channels >= 2 ? 2 : 1;

  if (probe.lossy) {
    const src = Math.round(probe.sourceKbps ?? 0);
    const kbps = Math.min(160, Math.max(48, src || 64));
    return {
      kind,
      codec: "libmp3lame",
      kbps,
      sampleRate,
      channels,
      reason: `有损源 ${src || "?"}k/${probe.codec} → 与源持平 ${kbps}k`,
    };
  }

  const kbps = pcm_target_kbps(sampleRate, channels);
  return {
    kind,
    codec: "libmp3lame",
    kbps,
    sampleRate,
    channels,
    reason: `PCM ${probe.sampleRate}Hz/${probe.bits ?? "?"}bit/${channels}ch → ${sampleRate}Hz/${kbps}k`,
  };
}

/**
 * 目标参数 → ffmpeg 参数。
 *
 * 确定性相关：
 * - `-map_metadata -1` + `-id3v2_version 0`：不写元数据/ID3（音效还能省掉每个约 220B 的头）；
 * - `-fflags +bitexact`：同版本 ffmpeg 产出字节稳定，避免 md5 每次构建都变。
 */
export function target_to_ffmpeg_args(target: IAudioTarget): string[] {
  return [
    "-map_metadata", "-1",
    "-fflags", "+bitexact",
    "-c:a", target.codec,
    "-b:a", `${target.kbps}k`,
    "-ar", `${target.sampleRate}`,
    "-ac", `${target.channels}`,
    "-id3v2_version", "0",
  ];
}
