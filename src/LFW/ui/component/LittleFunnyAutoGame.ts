import { LittleFunnyAutoGameSystem } from "../../system/LittleFunnyAutoGameSystem";
import { SystemConfig } from "./SystemConfig";

/**
 * @deprecated 请使用 {@link SystemConfig}，通过 system="LittleFunnyAutoGameSystem" 配置自动对战。
 *
 * 保留该组件仅用于兼容旧 UI 数据。
 */
export class LittleFunnyAutoGame extends SystemConfig {
  static override TAGS: string[] = ["LittleFunnyAutoGame"];
  override get system_tag(): string {
    return LittleFunnyAutoGameSystem.TAG;
  }
}
