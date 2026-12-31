import type { IPropsMeta } from "../../defines";
import { WeaponRainSystem } from "../../system/WeaponRainSystem";
import { UIComponent } from "./UIComponent";

export interface IWeaponRainProps {
  oids?: string;
  groups?: string;
  chance?: number;
  interval?: number;
  power?: number;
  limit?: number;
}
/**
 * 武器雨配置入口。
 * 模拟与同步由 {@link WeaponRainSystem} 负责，这里只负责页面生命周期和参数同步。
 */
export class WeaponRain extends UIComponent<IWeaponRainProps> {
  static override readonly TAGS: string[] = ["WeaponRain"];
  static override readonly PROPS: IPropsMeta<IWeaponRainProps> = {
    oids: { type: String, nullable: true },
    groups: { type: String, nullable: true },
    chance: { type: Number, nullable: true },
    interval: { type: Number, nullable: true },
    power: { type: Number, nullable: true },
    limit: { type: Number, nullable: true },
  };
  protected get system(): WeaponRainSystem | undefined {
    return this.world.get_system(WeaponRainSystem);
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
    if (this.system) this.system.enabled = false;
  }
  override on_stop(): void {
    super.on_stop?.();
    const system = this.system;
    if (!system) return;
    system.reset();
  }
  /** 把当前 props 写入世界系统并启用武器雨。 */
  apply_props(): void {
    const system = this.system;
    if (!system) return;
    const { oids, groups, chance, interval, power, limit } = this.props;
    system.oids = oids;
    system.groups = groups;
    system.chance = chance;
    system.interval = interval;
    system.power = power;
    system.limit = limit;
    system.enabled = true;
  }
}
