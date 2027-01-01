import type { IPropsMeta } from "../../defines";
import type { SystemBase } from "../../system/SystemBase";
import { UIComponent } from "./UIComponent";

export interface ISystemConfigProps {
  /** 目标系统的 TAG。 */
  system?: string;
  /** 是否启用目标系统，默认 true。 */
  enabled?: boolean;
  /** 系统配置，值仅支持 number / string，分别通过 set_num / set_str 写入目标系统。 */
  config?: Record<string, string | number | undefined>;
}

export class SystemConfig extends UIComponent<ISystemConfigProps> {
  static override readonly TAGS: string[] = ["SystemConfig"];
  static override readonly PROPS: IPropsMeta = {
    system: String,
    enabled: Boolean,
    config: Object,
  };
  get system_tag(): string | undefined {
    const tag = this.props_holder.raw.system;
    return typeof tag === "string" && tag ? tag : undefined;
  }
  get system(): SystemBase | undefined {
    const tag = this.system_tag;
    return tag ? this.world.get_system(tag) : undefined;
  }
  protected get config(): Record<string, unknown> {
    const config = this.props_holder.raw.config;
    if (!config || typeof config !== "object" || Array.isArray(config)) return {};
    return config as Record<string, unknown>;
  }
  override on_start(): void {
    super.on_start?.();
    this.apply_props();
  }
  override on_resume(): void {
    super.on_resume?.();
    this.apply_props();
  }
  override on_pause(): void {
    super.on_pause?.();
    this.set_target_enabled(false);
  }
  override on_stop(): void {
    super.on_stop?.();
    const system = this.system;
    if (!system) return;
    system.disable();
    system.reset();
  }
  apply_props(): void {
    const system = this.system;
    if (!system) return;
    const raw = this.props_holder.raw;
    for (const [key, value] of Object.entries(this.config)) {
      if (typeof value === "number") system.set_num(key, value);
      else if (typeof value === "string") system.set_str(key, value);
    }
    this.set_target_enabled(raw.enabled !== false);
  }
  protected set_target_enabled(enabled: boolean): void {
    if (enabled) this.system?.enable();
    else this.system?.disable();
  }
}
