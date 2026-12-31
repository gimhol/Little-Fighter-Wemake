import type { IPropsMeta } from "../../defines";
import { WeaponRainSystem } from "../../system/WeaponRainSystem";
import { SystemConfig, type ISystemConfigProps } from "./SystemConfig";

export interface IWeaponRainProps extends ISystemConfigProps {
  oids?: string;
  groups?: string;
  chance?: number;
  interval?: number;
  power?: number;
  limit?: number;
}
/**
 * @deprecated 请使用 {@link SystemConfig}，通过 system="WeaponRainSystem" 配置武器雨。
 *
 * 保留该组件仅用于兼容旧 UI 数据。
 */
export class WeaponRain extends SystemConfig {
  static override readonly TAGS: string[] = ["WeaponRain"];
  static override readonly PROPS: IPropsMeta = {
    oids: { type: String, nullable: true },
    groups: { type: String, nullable: true },
    chance: { type: Number, nullable: true },
    interval: { type: Number, nullable: true },
    power: { type: Number, nullable: true },
    limit: { type: Number, nullable: true },
  };
  override get props(): IWeaponRainProps {
    return super.props as IWeaponRainProps;
  }
  override get system_tag(): string {
    return WeaponRainSystem.TAG;
  }
  protected override get config_values(): Record<string, unknown> {
    const { oids, groups, chance, interval, power, limit } = this.props;
    return {
      oids,
      groups,
      chance,
      interval,
      power,
      limit,
      ...this.props_holder.raw.config,
    };
  }
}
