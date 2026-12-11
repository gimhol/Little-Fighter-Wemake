import { conf } from "../conf";
import { file_md5_str } from "./file_md5_str";
import { find_real_cmd } from "./find_real_cmd";

const md5_cache = new Map<string, Promise<string>>();

/** 转换规则/产物格式变化时 +1，用于让构建缓存整体失效 */
const CONVERT_VERSION = 5;

export function tool_md5(path: string): Promise<string> {
  let ret = md5_cache.get(path);
  if (!ret) {
    ret = file_md5_str(path).catch(() => "");
    md5_cache.set(path, ret);
  }
  return ret;
}

export async function make_tool_salt(): Promise<string> {
  const { FFMPEG_CMD, MAGICK_CMD } = conf();
  const ffmpeg = FFMPEG_CMD ? find_real_cmd(FFMPEG_CMD) : "";
  const magick = MAGICK_CMD ? find_real_cmd(MAGICK_CMD) : "";
  const ffmpeg_md5 = ffmpeg ? await tool_md5(ffmpeg) : "";
  const magick_md5 = magick ? await tool_md5(magick) : "";
  // 注意：FFMPEG_OPTS* 与音频策略版本不再放这里（否则改音频参数会牵连图片/dat 重建），
  // 它们进 audio_cache_extra()，只让音频缓存失效。
  return [ffmpeg_md5, magick_md5, CONVERT_VERSION].join(";");
}
