import type { IZip } from './ditto/zip/IZip';
import type { LFW, SurvivalRankBoardData } from "./LFW";
import type { PlayerInfo } from "./PlayerInfo";
import type { UIComponent } from "./ui/component/UIComponent";
import type { ICookedUIInfo } from "./loader/ui/ICookedUIInfo";
import type { UINode } from "./ui/UINode";
import type { ISettings } from './defines/ISettings';

export interface ILFWCallback {
  on_ui_changed?(
    layout: UINode | undefined,
    prev_layout: UINode | undefined,
  ): void;

  on_loading_start?(): void;
  on_loading_end?(): void;
  on_loading_failed?(reason: any): void;

  on_progress?(content: string, progress: number, size?: number): void;

  on_bgms_loaded?(names: string[]): void;
  on_bgms_clear?(): void;

  on_player_infos_changed?(player_infos: PlayerInfo[]): void;
  on_cheat_changed?(cheat_name: string, enabled: boolean): void;

  on_stage_pass?(): void;
  on_enter_next_stage?(): void;

  on_dispose?(): void;
  on_ui_loaded?(ui_infos: ICookedUIInfo[]): void;
  on_prel_loaded?(lfw: LFW): void;

  on_lang_changed?(lang: string, prev: string, lfw: LFW): void;

  on_broadcast?(message: string, lfw: LFW): void;

  /** 外部(宿主 App)下发新的生存排行数据（值变化时触发） */
  on_survival_rank_changed?(data: SurvivalRankBoardData | null, lfw: LFW): void;

  on_zips_changed?(zips: IZip[]): void;

  on_component_broadcast?(component: UIComponent, message: string): void;

  on_extra_zips_changed?(lfw: LFW): void;

  controller_detected?(p: PlayerInfo): void;
  keyboard_detected?(p: PlayerInfo): void;

  on_settings_change?<T extends keyof ISettings>(
    key: T,
    value: ISettings[T],
    prev: ISettings[T],
    lfw: LFW
  ): void;
}
