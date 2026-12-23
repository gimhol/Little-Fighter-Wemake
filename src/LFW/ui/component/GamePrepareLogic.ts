import { Defines, Difficulty, FacingFlag, GameMode, is_survival_rank_mode, SurvivalRankOids, TeamEnum } from "../../defines";
import type { IPropsMeta } from "../../defines/ISchema";
import { Ditto } from "../../ditto";
import { as_key_role, set_team } from "../../entity/entity_helper";
import type { ILFWCallback } from "../../ILFWCallback";
import { WorldDataset } from "../../WorldDataset";
import { BackgroundSwitcher } from "./BackgroundSwitcher";
import { CharMenuLogic } from "./CharMenu/CharMenuLogic";
import { CharMenuState } from "./CharMenu/CharMenuState";
import { SlotState } from "./CharMenu/SlotState";
import { SlotStep } from "./CharMenu/SlotStep";
import { Picture } from "./Picture";
import { StageSwitcher } from "./StageSwitcher";
import { UIComponent } from "./UIComponent";
import { story_hero } from "../../StoryHero";
export interface IGamePrepareLogicProps {
  stage_switcher: StageSwitcher | null,
  bg_switcher: BackgroundSwitcher | null,
  game_mode: string | null,
  players: number | null,
}
const GAME_MODE_VS = "vs_mode"
const GAME_MODE_STAGE = "stage_mode"
const GAME_MODE_STORY = "story_mode"
const GAME_MODE_SURVIVAL = "survival"
/** 未选角色时的背景大头像 */
const DEFAULT_BG_FACE = 'sprite/MENU_BACK0.png'
const hp_map = {
  [Difficulty.Easy]: 2500,
  [Difficulty.Normal]: 1000,
  [Difficulty.Difficult]: 500,
  [Difficulty.Crazy]: 500
};
const mp_map = {
  [Difficulty.Easy]: 2500,
  [Difficulty.Normal]: 1000,
  [Difficulty.Difficult]: 500,
  [Difficulty.Crazy]: 500
}

export class GamePrepareLogic extends UIComponent<IGamePrepareLogicProps> {
  static override readonly TAGS: string[] = ["GamePrepareLogic"];
  static override readonly PROPS: IPropsMeta<IGamePrepareLogicProps> = {
    stage_switcher: StageSwitcher,
    bg_switcher: BackgroundSwitcher,
    game_mode: String,
    players: Number,
  }

  get player_count(): number { return this.props.players ?? 1 }

  protected get story_stage() {
    for (const story of this.lfw.datas.stories) {
      for (const chapter of story.chapters ?? []) {
        const stages = chapter.stages ?? [];
        const stage = stages.find(v => v.is_starting) ?? stages[0];
        if (stage) return stage;
      }
    }
    return undefined;
  }

  protected get story_hero_data() {
    const stage = this.story_stage;
    return stage ? story_hero(this.lfw, stage.id) : undefined;
  }

  get game_mode(): GameMode {
    switch (this.props.game_mode) {
      case GAME_MODE_SURVIVAL:
        return this.player_count >= 2 ? GameMode.SurvivalRank2P : GameMode.SurvivalRank1P
      case GAME_MODE_STAGE:
        return GameMode.Stage
      case GAME_MODE_STORY:
        return GameMode.Story
      case GAME_MODE_VS:
        return GameMode.Vs
      default:
        return GameMode.Vs
    }
  }

  override on_start(): void {
    super.on_start?.();
    this.lfw.callbacks.add(this._lf2_callbacks)
  }
  override on_resume(): void {
    this.lfw.game_mode = this.game_mode
    const background_row = this.node.search_node("background_row");
    const stage_row = this.node.search_node("stage_row");
    const char_menu_logic = this.node.search_component(CharMenuLogic)
    if (is_survival_rank_mode(this.game_mode)) {
      background_row?.set_visible(false).set_disabled(true);
      stage_row?.set_visible(false).set_disabled(true);
      if (char_menu_logic) {
        char_menu_logic.teams = [TeamEnum.Team_1]
        char_menu_logic.min_player = this.player_count;
        char_menu_logic.max_player = this.player_count;
        char_menu_logic.oids = [...SurvivalRankOids];
      }
    } else if (this.game_mode === GameMode.Stage) {
      stage_row?.set_visible(true).set_disabled(false);
      background_row?.set_visible(false).set_disabled(true);
      if (char_menu_logic) char_menu_logic.teams = [TeamEnum.Team_1]
      if (char_menu_logic) char_menu_logic.min_player = 1;
    } else if (this.game_mode === GameMode.Story) {
      stage_row?.set_visible(false).set_disabled(true);
      background_row?.set_visible(false).set_disabled(true);
      if (char_menu_logic) char_menu_logic.teams = [TeamEnum.Team_1]
      if (char_menu_logic) {
        char_menu_logic.min_player = 1;
        char_menu_logic.max_player = 1;
        this.prepare_story_hero(char_menu_logic);
      }
    } else {
      background_row?.set_visible(true).set_disabled(false);
      stage_row?.set_visible(false).set_disabled(true);
      if (char_menu_logic) char_menu_logic.min_player = 2;
    }
    // 背景大头像/随机问号：跟随选角（未选默认 Julian）
    this.refresh_selection_face()
  }

  protected prepare_story_hero(char_menu_logic: CharMenuLogic): void {
    const hero = this.story_hero_data;
    if (!hero) return;
    const player = this.lfw.player("1");
    char_menu_logic.oids = [hero.id];
    char_menu_logic.players.clear();
    char_menu_logic.prev_players.clear();
    char_menu_logic.players.set(player, new SlotState({
      fighter: hero,
      random: false,
      step: SlotStep.Ready,
      team: TeamEnum.Team_1,
    }));
    for (const id of ["btn_reset_all", "btn_update_random", "hints", "countdown_text"]) {
      const node = this.node.search_node(id);
      if (!node) continue;
      node.set_visible(false);
      node.set_disabled(true);
    }
    for (const id of ["players_row_2", "player_layout_1", "player_layout_2", "player_layout_3"]) {
      this.node.search_node(id)?.set_visible(false);
    }
    char_menu_logic.update_slots();
    char_menu_logic.fsm.use(CharMenuState.GameSetting);
    const fight = this.node.search_node("btn_fight");
    if (fight) fight.focused = true;
  }

  /** 每帧跟随选角刷新背景大头像/随机问号（无变化时零开销） */
  override update(dt: number): void {
    super.update?.(dt)
    if (is_survival_rank_mode(this.game_mode))
      this.refresh_selection_face()
  }

  /** 背景大头像 + 随机“?”：随机/未选 → Julian 背景；明确选中 → 角色 bg_face；随机态在选人框显示问号 */
  protected refresh_selection_face(): void {
    const char_menu_logic = this.node.search_component(CharMenuLogic)
    if (!char_menu_logic) return
    const count = Math.max(1, this.player_count)
    const slots = Array.from(char_menu_logic.players.values())
    const counting = !!this.node.search_node('countdown_text')?.visible
    for (let i = 0; i < count; i++) {
      const slot = slots[i]
      const random = !!slot?.random
      // 随机状态不泄露抽到的角色 → 背景回退 Julian
      const bg_face = !random ? slot?.fighter?.base?.bg_face : undefined
      const next = bg_face || DEFAULT_BG_FACE
      if (next !== this._bg_face_cur[i]) {
        this._bg_face_cur[i] = next
        const face_node = this.node.search_node(i === 0 ? 'survival_bg_face' : 'survival_bg_face_r')
        face_node?.search_component(Picture)?.set_src(next)
      }
      // 随机“?”占位（固定 RFACE 图）：仅 random 且未倒计时时显示
      const mark = char_menu_logic.slots[i]?.head?.node.find_child('random_head')
      if (!mark) continue
      const show_mark = random && !counting
      if (show_mark !== this._random_mark_visible[i]) {
        this._random_mark_visible[i] = show_mark
        mark.set_visible(show_mark)
      }
      if (show_mark && !this._random_src_done[i]) {
        this._random_src_done[i] = true
        mark.search_component(Picture)?.set_src(Defines.BuiltIn_Imgs.RFACE)
      }
      if (!show_mark) this._random_src_done[i] = false
    }
  }

  /** 当前应用到的背景大头像（避免每帧重复 set_src；按槽位） */
  protected _bg_face_cur: string[] = []
  /** 随机“?”占位的可见状态与是否已 set_src（按槽位） */
  protected _random_mark_visible: boolean[] = []
  protected _random_src_done: boolean[] = []

  /** 生存排行：把 world dataset 重置为默认值（包括困难难度） */
  protected reset_world_dataset(): void {
    const ds = this.world.dataset
    Object.assign(ds, new WorldDataset().dump_dataset())
    ds.playrate = 1
  }

  /** 单人固定设置模式（生存排行）：角色就绪倒计时结束后直接开始，不弹设置菜单 */
  get auto_start_when_ready(): boolean {
    return is_survival_rank_mode(this.game_mode)
  }

  protected _lf2_callbacks: ILFWCallback = {
    on_broadcast: (message) => {
      if (message === 'start_game') return this.start_game();
    }
  }
  override on_stop(): void {
    if (this.game_mode === GameMode.Story) this.lfw.story_saves.cancel_new()
    this.lfw.change_stage('')
    this.lfw.change_bg('')
    this.lfw.callbacks.del(this._lf2_callbacks)
  }
  start_game() {
    const char_menu_logic = this.node.search_component(CharMenuLogic)
    if (!char_menu_logic) return;
    for (const [, slot_info] of char_menu_logic.players) {
      if (slot_info.fighter) continue;
      Ditto.warn(`[${GamePrepareLogic.TAG}::start_game] fighter data missing, start canceled`);
      return;
    }

    const { bg_switcher, stage_switcher } = this.props
    const game_mode = this.game_mode
    const story_hero_data = game_mode === GameMode.Story ? this.story_hero_data : undefined;
    const is_survival_rank = is_survival_rank_mode(game_mode)
    if (is_survival_rank) this.reset_world_dataset()
    const survival_stage = is_survival_rank
      ? (this.lfw.datas.stages.find(v => v.chapter === 'survival' && v.is_starting)
        ?? this.lfw.datas.stages.find(v => v.id === '50'))
      : undefined
    const story_stage = game_mode === GameMode.Story ? this.story_stage : undefined
    if (game_mode === GameMode.Story && !story_stage) {
      Ditto.warn(`[${GamePrepareLogic.TAG}::start_game] story data missing, start canceled`);
      return;
    }
    if (game_mode === GameMode.Story) this.lfw.story_progress.clear();
    if (survival_stage) {
      const bdt = this.lfw.datas.backgrounds.find(v => v.id === survival_stage.bg)
      this.lfw.change_bg(bdt?.id ?? '')
    } else if (story_stage) {
      this.lfw.change_bg(story_stage.bg ?? "");
    } else if (stage_switcher?.node.visible && !stage_switcher.node.disabled)
      this.lfw.change_bg(stage_switcher.stage.bg ?? "");
    else if (bg_switcher?.node.visible && !bg_switcher.node.disabled)
      this.lfw.change_bg(bg_switcher.background.id);

    const { far, near, left, right } = this.lfw.world.bg;
    const is_stage_mode = game_mode === GameMode.Stage || game_mode === GameMode.Story || is_survival_rank
    const is_vs_mode = game_mode === GameMode.Vs

    this.lfw.game_mode = game_mode
    this.lfw.mt.mark = 'gpl_start_game_cam_x';
    const cam_w = Math.min(Math.max(0, right - left), Defines.CLASSIC_SCREEN_WIDTH)
    const cam_x = is_stage_mode ? 0 : this.lfw.mt.range(left, Math.max(left, right - cam_w))

    for (const [player, slot_info] of char_menu_logic.players) {
      const { is_com } = player;
      const fighter_data = story_hero_data ?? slot_info.fighter;
      if (!fighter_data) {
        Ditto.warn(`[${GamePrepareLogic.TAG}::start_game] failed to create fighter. figher data: ${fighter_data}`);
        continue;
      }
      const fighter = is_com ?
        this.lfw.factory.create_entity_with_bot(player.id, this.world, fighter_data) :
        this.lfw.factory.create_entity_with_player(player.id, this.world, fighter_data)
      if (!fighter) {
        Ditto.warn(`[${GamePrepareLogic.TAG}::start_game] failed to create fighter. figher data: ${fighter_data}`);
        continue;
      }
      set_team(fighter, slot_info.team || this.lfw.new_team);
      fighter.stat_bar = 0;
      fighter.facing = is_stage_mode ?
        FacingFlag.Right :
        this.lfw.mt.pick([FacingFlag.Left, FacingFlag.Right])!;
      fighter.name_visible = 1
      as_key_role(fighter, true);
      const xx1 = is_stage_mode ? 40 : 1 * cam_w / 3;
      const xx2 = is_stage_mode ? 80 : 2 * cam_w / 3;
      if (is_survival_rank) {
        fighter.reset_hp(2000);
        fighter.reset_mp(1000);
      } else if (is_stage_mode) {
        const { difficulty } = this.world.dataset
        fighter.reset_hp(hp_map[difficulty] ?? 500);
        fighter.reset_mp(mp_map[difficulty] ?? 500);
      }
      this.lfw.mt.mark = 'gpl_fighter_x';
      const raw_x = this.lfw.mt.range(xx1, xx2) + cam_x;
      this.lfw.mt.mark = 'gpl_fighter_z';
      const z = this.lfw.mt.range(far, near)
      const x = this.world.terrain.standable_x(raw_x, z, xx1 + cam_x, xx2 + cam_x)
      const seg = this.world.terrain.segment(x, z)
      const y = this.world.terrain.y(seg, x, z);
      fighter.set_position(x, y, z);
      fighter.blinking = this.world.dataset.begin_blink_time;
      fighter.invulnerable = this.world.dataset.begin_blink_time;
      if (is_vs_mode) fighter.mp = (fighter.mp_max * 2 / 5)
      fighter.attach();
    }

    if (is_survival_rank) {
      this.lfw.change_stage(survival_stage?.id ?? '50');
      this.node.layer?.push({ id: "stage_mode_page" });
    } else if (game_mode === GameMode.Story) {
      this.lfw.story_saves.begin_new();
      this.lfw.change_stage(story_stage?.id ?? "");
      this.node.layer?.push({ id: "story_mode_page" });
    } else if (is_stage_mode) {
      if (stage_switcher)
        this.lfw.change_stage(stage_switcher.stage.id ?? "");
      this.node.layer?.push({ id: "stage_mode_page" });
    } else {
      this.node.layer?.push({ id: "vs_mode_page" });
    }
    this.world.camera.jump_x(cam_x);
  }
}
