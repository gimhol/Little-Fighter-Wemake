import fs from "fs/promises";
import { exec_cmd_capture } from "./exec_cmd";
import { find_real_cmd } from "./find_real_cmd";

/**
 * 音频源探针结果。
 *
 * 目的是让转码参数“跟着源走”：有损源按与源持平封顶，PCM 源按带宽×声道给预算，
 * 而不是所有文件统一套一组码率。
 */
export interface IAudioProbe {
  /** ffmpeg 的编码器名，如 `pcm_s16le` / `wmav2` / `mp3` */
  codec: string;
  /** 有损编码（wma/mp3/aac…）；有损源只能“持平”，不能再往上加码率 */
  lossy: boolean;
  sampleRate: number;
  channels: number;
  /** PCM 位深；有损源通常为空 */
  bits?: number;
  /** 秒 */
  duration: number;
  /** 有损源的实际码率（kbps） */
  sourceKbps?: number;
  /** 源文件字节数 */
  size: number;
  /** 探针来源，排查用 */
  from: "wav-header" | "ffmpeg";
}

/** 无损/未压缩的编码器名，其余视为有损 */
const LOSSLESS_CODEC = /^(pcm_|flac|alac|wavpack|ape|tta|truehd|mlp)/;

const probe_cache = new Map<string, Promise<IAudioProbe>>();

/**
 * 探测音频源参数（带缓存）。
 *
 * - `.wav` 直接读 RIFF 头，不起进程；
 * - 其它交给 `ffmpeg -i`（项目只随包发 ffmpeg，没有 ffprobe）。
 *
 * @param file 源文件路径
 * @param ffmpeg_cmd 已解析好的 ffmpeg 路径；不传则自行查找
 */
export function probe_audio(file: string, ffmpeg_cmd?: string): Promise<IAudioProbe> {
  const key = `${file}|${ffmpeg_cmd ?? ""}`;
  let ret = probe_cache.get(key);
  if (!ret) {
    ret = probe(file, ffmpeg_cmd).catch((e) => {
      probe_cache.delete(key);
      throw e;
    });
    probe_cache.set(key, ret);
  }
  return ret;
}

async function probe(file: string, ffmpeg_cmd?: string): Promise<IAudioProbe> {
  const { size } = await fs.stat(file);
  if (/\.wave?$/i.test(file)) {
    const wav = await probe_wav(file, size).catch(() => null);
    if (wav) return wav;
  }
  const cmd = ffmpeg_cmd || find_real_cmd("ffmpeg");
  if (!cmd)
    throw new Error(`[probe_audio] ffmpeg 不可用，无法探测非 wav 音源：${file}`);
  const text = await exec_cmd_capture(cmd, "-hide_banner", "-i", file);
  return parse_ffmpeg_probe(text, size, file);
}

async function probe_wav(file: string, size: number): Promise<IAudioProbe | null> {
  const buf = await fs.readFile(file);
  if (buf.length < 44) return null;
  if (buf.toString("ascii", 0, 4) !== "RIFF") return null;
  if (buf.toString("ascii", 8, 12) !== "WAVE") return null;

  let off = 12;
  let fmt: { tag: number; channels: number; sampleRate: number; bits: number } | null = null;
  let data_len = 0;
  while (off + 8 <= buf.length) {
    const id = buf.toString("ascii", off, off + 4);
    const chunk = buf.readUInt32LE(off + 4);
    const body = off + 8;
    if (id === "fmt ") {
      let tag = buf.readUInt16LE(body);
      const channels = buf.readUInt16LE(body + 2);
      const sampleRate = buf.readUInt32LE(body + 4);
      const bits = buf.readUInt16LE(body + 14);
      // WAVE_FORMAT_EXTENSIBLE：子格式 GUID 的前两个字节才是真实 format tag
      if (tag === 0xfffe && chunk >= 40 && body + 26 <= buf.length)
        tag = buf.readUInt16LE(body + 24);
      fmt = { tag, channels, sampleRate, bits };
    } else if (id === "data") {
      data_len = chunk;
      // 有些老文件的 data size 写错（偏大或为 0），以实际剩余字节兜底
      if (!data_len || body + data_len > buf.length)
        data_len = Math.max(0, buf.length - body);
    }
    if (chunk < 0) break;
    off = body + chunk + (chunk & 1);
  }

  if (!fmt || !fmt.sampleRate || !fmt.channels) return null;
  const bytes_per_sample = Math.max(1, Math.round(fmt.bits / 8));
  const byte_rate = fmt.sampleRate * fmt.channels * bytes_per_sample;
  if (!byte_rate) return null;

  const lossy = !(fmt.tag === 1 || fmt.tag === 3 || fmt.tag === 6 || fmt.tag === 7);
  return {
    codec: fmt.tag === 1 ? `pcm_s${fmt.bits}le` : `wav_tag_${fmt.tag}`,
    lossy,
    sampleRate: fmt.sampleRate,
    channels: fmt.channels,
    bits: fmt.bits,
    duration: data_len / byte_rate,
    sourceKbps: lossy ? (byte_rate * 8) / 1000 : void 0,
    size,
    from: "wav-header",
  };
}

function parse_ffmpeg_probe(text: string, size: number, file: string): IAudioProbe {
  const dur = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(text);
  if (!dur)
    throw new Error(`[probe_audio] 解析失败（没有 Duration）：${file}\n${text.slice(0, 500)}`);
  const duration = Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]);

  const line = text.split(/\r?\n/).find((v) => v.includes("Audio:")) ?? "";
  const codec = /Audio:\s*([A-Za-z0-9_]+)/.exec(line)?.[1] ?? "unknown";
  const sampleRate = Number(/(\d+)\s*Hz/.exec(line)?.[1] ?? 0);
  const channels = /\bmono\b/.test(line)
    ? 1
    : /\bstereo\b/.test(line)
      ? 2
      : Number(/(\d+)\s*channels?/.exec(line)?.[1] ?? 0) || 2;
  const kbps = Number(/(\d+)\s*kb\/s/.exec(line)?.[1] ?? 0);
  const lossy = !LOSSLESS_CODEC.test(codec);

  return {
    codec,
    lossy,
    sampleRate,
    channels,
    duration,
    sourceKbps: lossy && kbps ? kbps : void 0,
    size,
    from: "ffmpeg",
  };
}
