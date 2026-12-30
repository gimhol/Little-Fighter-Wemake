import { Factory } from "../Factory";
import type { LFW } from "../LFW";
import { BotController } from "../bot/BotController";
import { BallController } from "../controller/BallController";
import { xml_2_data_lists } from "../dat_translator/xml/xml_to_data_lists";
import { xml_2_bg_data, xml_x_bg_data } from "../dat_translator/xml/xml_x_bg_data";
import { xml_to_directors } from "../dat_translator/xml/xml_x_director";
import { xml_2_entity_data, xml_x_entity_data } from "../dat_translator/xml/xml_x_entity_data";
import { xml_to_stage_info_list } from "../dat_translator/xml/xml_x_stage_info";
import { xml_to_story_info_list } from "../dat_translator/xml/xml_x_story_info";
import type { IFrameInfo, IOpointInfo } from "../defines";
import {
  entity_data_uid,
  type IBgData,
  type IBotData,
  type IDataLists,
  type IDirectorGroupData,
  type IEntityData,
  type IMoveListData,
  type IStageInfo,
  type IStoryInfo,
} from "../defines";
import { EntityEnum as EE } from "../defines/EntityEnum";
import { Defines as D } from "../defines/defines";
import { Ditto } from "../ditto";
import {
  is_ball_data,
  is_fighter_data,
  is_weapon_data
} from "../entity/type_check";
import { Randoming } from "../helper/Randoming";
import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";
import { format_reason } from "../utils/format_reason";
import { is_str } from "../utils/type_check";
import { DataIndex } from "./DataIndex";
import type { IEntityDataContext } from "./IEntityDataContext";
import { check_stage_info } from "./check_stage_info";
import { check_story_info } from "./check_story_info";
import { make_director_group } from "./normalize_directors";
import { preprocess_bg_data } from "./preprocess_bg_data";
import { preprocess_bot_data } from "./preprocess_bot_data";
import { preprocess_entity_data } from "./preprocess_entity_data";
import { preprocess_stage } from "./preprocess_stage";
import { preprocess_story } from "./preprocess_story";
interface IDataListMap {
  background: IBgData[];
  bots: IBotData[];
  moves: IMoveListData[];
  objects: IEntityData[];
  [EE.Entity]: IEntityData[];
  [EE.Fighter]: IEntityData[];
  [EE.Weapon]: IEntityData[];
  [EE.Ball]: IEntityData[]
}
export class DatMgr {
  static readonly TAG: string = "DatMgr";
  readonly lfw: LFW;
  private _generation = 0;
  private _datas: IDataListMap = {
    background: [D.VOID_BG],
    objects: [],
    bots: [],
    moves: [],
    [EE.Entity]: [],
    [EE.Fighter]: [],
    [EE.Weapon]: [],
    [EE.Ball]: []
  }
  private _data_map = new Map<string, IEntityData>();
  private _alias_map = new Map<string, IEntityData>();
  private _stages: IStageInfo[] = [];
  private _stories: IStoryInfo[] = [];
  private _bot_map = new Map<string, IBotData>();
  private _moves_map = new Map<string, IMoveListData>();
  private _directors: IDirectorGroupData[] = [];
  private _randomings = new Map<string, Randoming<IEntityData>>();
  private _index = new DataIndex();
  private _bg_randomings = new Map<string, Randoming<IBgData>>();
  private _bg_datas = new Map<string, IBgData>();

  constructor(lfw: LFW) {
    this.lfw = lfw;
    this._reset();
  }

  private _reset(): void {
    this._generation++;
    this._datas.background.length = 1
    this._datas.background[0] = D.VOID_BG;
    this._datas.objects.length = 0
    this._datas.bots.length = 0
    this._datas.moves.length = 0
    this._datas[EE.Entity].length = 0
    this._datas[EE.Fighter].length = 0
    this._datas[EE.Weapon].length = 0
    this._datas[EE.Ball].length = 0
    this._data_map.clear();
    this._alias_map.clear();
    this._stages.length = 1;
    this._stages[0] = D.VOID_STAGE;
    this._stories.length = 0
    this._bot_map.clear();
    this._moves_map.clear();
    this._directors.length = 0
    this._randomings.clear();
    this._index.reset();
    this._bg_randomings.clear();
    this._bg_datas.clear();
  }

  private _check_cancelled(gen: number): void {
    if (gen !== this._generation) throw new Error("cancelled");
  }

  private async _preprocess_entity_data(data: IEntityData, jobs: Promise<unknown>[] = []): Promise<IEntityData> {
    if (!Number.isInteger(data.uid)) data.uid = entity_data_uid(data.id);
    if (is_ball_data(data))
      Factory.register_ctrl(data.id, BallController);
    else if (is_weapon_data(data))
      Factory.register_ctrl(data.id, BallController);
    else if (is_fighter_data(data))
      Factory.register_ctrl(data.id, BotController);
    data.base.bot = data.base.bot ?? this._bot_map.get(data.id ?? data.base.bot_id);
    const ctx: IEntityDataContext = { lfw: this.lfw, data, jobs, errors: [] };
    return preprocess_entity_data(ctx).then(r => r as IEntityData);
  }

  private _add_alias_entity(alias: string, data: IEntityData) {
    const prev = this._alias_map.get(alias)
    if (prev) {
      Ditto.warn(
        DatMgr.TAG + "::_add_alias_entity",
        "alias duplicated, old data will be overwritten!",
        "old data:", prev,
        "new data:", data,
      );
    }
    this._alias_map.set(alias, data);
  }

  private _add_entity(id: string, data: IEntityData) {
    const prev = this._data_map.get(id)
    if (prev) {
      Ditto.warn(
        DatMgr.TAG + "::_add_entity",
        "id duplicated, old data will be overwritten!",
        "old data:", prev,
        "new data:", data,
      );
    }
    this._data_map.set(id, data);
    this._index.add(data);
    const list = this._datas[data.type]
    const idx = list.findIndex(v => v.id === data.id)
    if (idx < 0) list.push(data); else list[idx] = data;

    {
      const list = this._datas.objects;
      const idx = list.findIndex(v => v.id === data.id)
      if (idx < 0) list.push(data); else list[idx] = data;
    }

    Object.defineProperty(data, 'xml', {
      configurable: true,
      get: function () { return xml_x_entity_data(Ditto.XML, this) }
    })
    Object.defineProperty(data, 'xml_roundtrip', {
      configurable: true,
      get: function () { return xml_2_entity_data(this.xml) }
    })
    Object.defineProperty(data, 'xml_roundtrip_ok', {
      configurable: true,
      get: function () {
        return JSON.stringify(this.xml_roundtrip) === JSON.stringify(this)
      }
    })
  }

  private _add_bg(data: IBgData) {
    const list = this._datas[data.type];
    const prev = this._bg_datas.get(data.id);
    if (prev) {
      // 背景数据里没有 file 字段（文件名在索引项上），只能拿名字 + 层数当指纹。
      const fp = (v: IBgData) => `"${v.base?.name ?? ""}" (${v.layers?.length ?? 0} layers)`;
      Ditto.warn(
        DatMgr.TAG + "::_add_bg",
        "id duplicated, old data will be overwritten!",
        `key: ${data.id}, old: ${fp(prev)}, new: ${fp(data)}, same data: ${JSON.stringify(prev) === JSON.stringify(data) ? "yes" : "no"}`,
      );
    }
    this._bg_datas.set(data.id, data);
    const idx = list.findIndex(v => v.id === data.id);
    if (idx < 0) list.push(data); else list[idx] = data;
    data.base.group?.forEach(v => this._bg_randomings.delete(v));

    Object.defineProperty(data, 'xml', {
      configurable: true,
      get: function () { return xml_x_bg_data(Ditto.XML, this) }
    })
    Object.defineProperty(data, 'xml_roundtrip', {
      configurable: true,
      get: function () { return xml_2_bg_data(this.xml) }
    })
    Object.defineProperty(data, 'xml_roundtrip_ok', {
      configurable: true,
      get: function () {
        return JSON.stringify(this.xml_roundtrip) === JSON.stringify(this)
      }
    })
  }

  private async _solve_index_files(gen: number, index_files: string[]): Promise<IDataLists> {
    this._check_cancelled(gen);
    const data: IDataLists = { objects: [], backgrounds: [], stages: [], bots: [], moves: [], stories: [], directors: [] }
    for (const file of index_files) {
      this._check_cancelled(gen);

      let partial: Partial<IDataLists>;
      const f = file.toLowerCase()
      if (f.endsWith(".xml")) {
        const { data: el } = await this.lfw.resources.import_xml(file, true)
        this._check_cancelled(gen);
        partial = xml_2_data_lists(el);
      } else if (f.endsWith(".json") || f.endsWith(".json5")) {
        const { data: result } = await this.lfw.resources.import_json<Partial<IDataLists>>(file, true)
        partial = result
      } else {
        Ditto.warn(`UNSUPPORTED DAT INDEX FILE, SKIPPED: ${file}`)
        continue;
      }
      this._check_cancelled(gen);
      const { objects = [], backgrounds = [], stages = [], bots = [], moves = [], stories = [], directors = [] } = partial;
      data.objects.push(...objects)
      data.backgrounds.push(...backgrounds)
      data.stages.push(...stages)
      data.bots.push(...bots)
      data.moves!.push(...moves)
      data.stories!.push(...stories)
      data.directors!.push(...directors)
    }
    return data;
  }

  async load(index_files: string[]): Promise<void> {
    const gen = this._generation;
    const data = await this._solve_index_files(gen, index_files);
    this._check_cancelled(gen);
    const total = data.bots.length
      + (data.moves?.length ?? 0)
      + (data.stories?.length ?? 0)
      + (data.directors?.length ?? 0)
      + data.objects.length
      + data.backgrounds.length
      + data.stages.length;
    let loaded = 0;
    const report = (file: string) => this.lfw.emit_progress(`${file}`, total ? Math.floor((loaded * 100) / total) : 0);
    for (const { id, file, skipped } of data.bots) {
      loaded++;
      if (skipped) continue;
      report(file);
      const raw = await this.lfw.resources.import_json<IBotData>(file, true)
        .then(r => {
          return r.data
        }).catch(() => {
          Ditto.warn(`FAILED TO LOAD BOT DATA: ${file}`);
          return undefined
        });
      this._check_cancelled(gen);

      if (!raw) continue;
      const bot_data = preprocess_bot_data(raw);
      this._bot_map.set(id, bot_data);
      if (id != file) this._bot_map.set(file, bot_data);
      if (id != bot_data.id) this._bot_map.set(bot_data.id, bot_data);
      this._datas.bots.push(bot_data)
    }

    for (const { id, file, skipped } of data.moves ?? []) {
      loaded++;
      if (skipped) continue;
      report(file);
      const raw = await this.lfw.resources.import_json<IMoveListData>(file, true)
        .then(r => r.data)
        .catch(() => {
          Ditto.warn(`FAILED TO LOAD MOVE LIST DATA: ${file}`);
          return undefined
        });
      this._check_cancelled(gen);
      if (!raw) continue;
      if (raw.team != null) raw.team = Number(raw.team);
      for (const entity of raw.entities ?? [])
        if (entity.team != null) entity.team = Number(entity.team);
      this._moves_map.set(id, raw);
      if (id != file) this._moves_map.set(file, raw);
      if (raw.oid && raw.oid != id) this._moves_map.set(raw.oid, raw);
      this._datas.moves.push(raw)
    }

    for (const { id, file, alias, skipped } of data.objects) {
      loaded++;
      if (skipped) continue;
      this._check_cancelled(gen);
      try {
        report(file);
        const raw = file.endsWith(".obj.xml") || file.endsWith(".xml")
          ? xml_2_entity_data((await this.lfw.resources.import_xml(file, true)).data)
          : await this.lfw.resources.import_json<IEntityData>(file, true).then(r => r.data);
        const cooked = await this._preprocess_entity_data(raw);
        this._check_cancelled(gen);
        this._add_entity(id, cooked);
        if (id != file) this._add_entity(file, cooked);
        if (id != cooked.id) this._add_entity(cooked.id, cooked);
        if (alias) this._add_alias_entity(alias, cooked)
      } catch (e) {
        this._check_cancelled(gen);
        throw new Error(`fail to load obj: ${file}, reason: ${format_reason(e)}`)
      }
    }
    for (const { file, skipped } of data.backgrounds) {
      loaded++;
      if (skipped) continue;
      this._check_cancelled(gen);
      try {
        report(file);
        const raw: IBgData = file.endsWith(".bg.xml")
          ? xml_2_bg_data((await this.lfw.resources.import_xml(file, true)).data)
          : await this.lfw.resources.import_json(file, true).then(r => r.data);
        const cooked = await preprocess_bg_data({ lfw: this.lfw, data: raw });
        this._check_cancelled(gen);
        this._add_bg(cooked)
      } catch (e) {
        this._check_cancelled(gen);
        throw new Error(`fail to load bg: ${file}, reason: ${format_reason(e)}`)
      }
    }
    const stages: IStageInfo[] = []
    for (const stage_file of data.stages) {
      loaded++;
      if (stage_file.skipped) continue;
      report(stage_file.file);
      const stage_datas = stage_file.file.endsWith(".xml") || stage_file.file.endsWith(".stage.xml")
        ? xml_to_stage_info_list((await this.lfw.resources.import_xml(stage_file.file, true)).data)
        : await this.lfw.resources.import_json<IStageInfo[]>(stage_file.file, true)
          .then(r => r.data)
          .catch(() => { Ditto.warn(`FAILED TO LOAD STATE: ${stage_file.file}`); return [] as IStageInfo[] });
      this._check_cancelled(gen);
      for (const stage of stage_datas) {
        stages.push(preprocess_stage(stage))
      }
    }

    for (const story_file of data.stories ?? []) {
      loaded++;
      if (story_file.skipped) continue;
      report(story_file.file);
      try {
        const raw = story_file.file.endsWith(".xml")
          ? xml_to_story_info_list((await this.lfw.resources.import_xml(story_file.file, true)).data)
          : await this.lfw.resources.import_json<IStoryInfo | IStoryInfo[]>(story_file.file, true).then(r => r.data);
        const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
        if (!list.length) {
          Ditto.warn(`FAILED TO LOAD STORY: ${story_file.file}`);
          continue;
        }
        this._check_cancelled(gen);
        for (const story of list) {
          preprocess_story(story);
          check_story_info(story);
          this._stories.push(story);
          for (const chapter of story.chapters ?? []) {
            for (const stage of chapter.stages ?? []) {
              if (stage) stages.push(stage);
            }
          }
        }
      } catch (e) {
        this._check_cancelled(gen);
        Ditto.warn(`FAILED TO LOAD STORY: ${story_file.file}`, e);
      }
    }

    if (!this._stages.length)
      this._stages.unshift(D.VOID_STAGE)
    for (const stage of stages) {
      const idx = this._stages.findIndex(v => v.id === stage.id);
      check_stage_info(stage)
      if (idx < 0) this._stages.push(stage);
      this._stages[idx] = stage;
    }

    for (const director_index of data.directors ?? []) {
      loaded++;
      if (director_index.skipped) continue;
      report(director_index.file);
      try {
        const raw = director_index.file.endsWith(".xml")
          ? xml_to_directors((await this.lfw.resources.import_xml(director_index.file, true)).data)
          : await this.lfw.resources.import_json(director_index.file, true).then(r => r.data);
        this._check_cancelled(gen);
        this._directors.push(make_director_group(director_index, raw));
      } catch (e) {
        this._check_cancelled(gen);
        Ditto.warn(`FAILED TO LOAD DIRECTOR DATA: ${director_index.file}`, e);
      }
    }
  }

  dispose(): void {
    this._reset();
  }

  clear(): void {
    this._reset();
  }
  get data_index(): DataIndex {
    return this._index;
  }
  data_at(num: number): IEntityData | undefined {
    return this._index.at(num);
  }
  frame_by_uid(uid: number): IFrameInfo | undefined {
    return this._index.frame_by_uid(uid);
  }
  opoint_num(opoint: IOpointInfo): number {
    return this._index.opoint_num(opoint);
  }
  opoint_at(num: number): IOpointInfo | undefined {
    return this._index.opoint_at(num);
  }
  register_opoint(opoint: IOpointInfo): number {
    return this._index.register_opoint(opoint);
  }
  get bots(): IBotData[] {
    return this._datas.bots
  }
  get moves(): IMoveListData[] {
    return this._datas.moves
  }
  get objects(): IEntityData[] {
    return this._datas.objects;
  }
  get fighters(): IEntityData[] {
    return this._datas[EE.Fighter];
  }
  get weapons(): IEntityData[] {
    return this._datas[EE.Weapon];
  }
  get balls(): IEntityData[] {
    return this._datas[EE.Ball];
  }
  get entities(): IEntityData[] {
    return this._datas[EE.Entity];
  }
  get backgrounds() {
    return this._datas.background;
  }
  get stages(): IStageInfo[] {
    return this._stages;
  }
  get stories(): IStoryInfo[] {
    return this._stories;
  }
  get directors(): IDirectorGroupData[] {
    return this._directors;
  }
  find_director(id: string): IDirectorGroupData | undefined {
    return this._directors.find(v => v.id === id || v.file === id);
  }

  find(id: string): IEntityData | undefined {
    return this._alias_map.get(id) ?? this._data_map.get(id);
  }
  find_bot(id: string): IBotData | undefined {
    return this._bot_map.get(id)
  }
  find_moves(id: string): IMoveListData | undefined {
    return this._moves_map.get(id)
  }
  get_randoming_by_group(group: string) {
    let ret = this._randomings.get(group);
    if (ret) return ret
    const objects = this.get_objects_of_group(group);
    this._randomings.set(
      group,
      ret = new Randoming('dat_${group}_randoming', objects, this.lfw.mt)
    );
    return ret
  }

  find_weapon(id: string): IEntityData | undefined;
  find_weapon(predicate: IFindPredicate<IEntityData>): IEntityData | undefined;
  find_weapon(
    arg_0: string | IFindPredicate<IEntityData>,
  ): IEntityData | undefined {
    return is_str(arg_0)
      ? this.weapons.find((v) => v.id === arg_0)
      : this.weapons.find(arg_0);
  }

  find_entity(id: string): IEntityData | undefined;
  find_entity(predicate: IFindPredicate<IEntityData>): IEntityData | undefined;
  find_entity(
    arg_0: string | IFindPredicate<IEntityData>,
  ): IEntityData | undefined {
    return is_str(arg_0)
      ? this.entities.find((v) => v.id === arg_0)
      : this.entities.find(arg_0);
  }

  find_object(id: string): IEntityData | undefined;
  find_object(predicate: IFindPredicate<IEntityData>): IEntityData | undefined;
  find_object(
    arg_0: string | IFindPredicate<IEntityData>,
  ): IEntityData | undefined {
    return is_str(arg_0)
      ? this.objects.find((v) => v.id === arg_0)
      : this.objects.find(arg_0);
  }

  find_fighter(id: string): IEntityData | undefined;
  find_fighter(
    predicate: IFindPredicate<IEntityData>,
  ): IEntityData | undefined;
  find_fighter(
    arg_0: string | IFindPredicate<IEntityData>,
  ): IEntityData | undefined {
    return is_str(arg_0)
      ? this.fighters.find((v) => v.id === arg_0)
      : this.fighters.find(arg_0);
  }

  find_background(id: string): IBgData | undefined;
  find_background(predicate: IFindPredicate<IBgData>): IBgData | undefined;
  find_background(
    arg_0: string | IFindPredicate<IBgData>,
  ): IBgData | undefined {
    return is_str(arg_0)
      ? this.backgrounds.find((v) => v.id === arg_0)
      : this.backgrounds.find(arg_0);
  }
  get_objects_of_group(group: string): IEntityData[] {
    return this.objects.filter(
      (v) => v.base.group && v.base.group.indexOf(group) >= 0,
    );
  }
  get_fighters_of_group(group: string): IEntityData[] {
    return this.fighters.filter(
      (v) => v.base.group && v.base.group.indexOf(group) >= 0,
    );
  }
  get_weapons_of_group(group: string): IEntityData[] {
    return this.weapons.filter(
      (v) => v.base.group && v.base.group.indexOf(group) >= 0,
    );
  }
  get_fighters_not_in_group(group: string): IEntityData[] {
    return this.fighters.filter(
      (v) => !v.base.group || v.base.group.indexOf(group) < 0,
    );
  }

  get_backgrouds_of_group(group: string): IBgData[] {
    return this.backgrounds.filter(a => a.base.group?.some(b => b === group));
  }

  get_bg_randoming_of_group(groups: string[]) {
    const key = groups.join()
    let ret = this._bg_randomings.get(key);
    if (ret) return ret;
    const bg_set = new Set<IBgData>();
    for (const group of groups) {
      for (const bg of this.get_backgrouds_of_group(group)) {
        bg_set.add(bg)
      }
    }
    const pool = Array.from(bg_set)
    ret = new Randoming(`bg_${groups.join('_')}_randoming`, pool, this.lfw.mt)
    this._bg_randomings.set(key, ret);
    return ret
  }
  /** @deprecated 我突然觉得这玩意不该由DatMgr负责... */
  get_random_bg(groups: string[]) {
    return this.get_bg_randoming_of_group(groups).get();
  }

  write_randomings(w: ByteWriter): void {
    const obj = this._randomings;
    const bg = this._bg_randomings;
    w.u32(obj.size + bg.size);
    for (const [key, pool] of obj) {
      w.u8(0);
      w.str(key);
      pool.write(w);
    }
    for (const [key, pool] of bg) {
      w.u8(1);
      w.str(key);
      pool.write(w);
    }
  }

  read_randomings(r: ByteReader): void {
    const n = r.u32();
    const obj_keys = new Set<string>();
    const bg_keys = new Set<string>();
    for (let i = 0; i < n; i++) {
      const kind = r.u8();
      const key = r.str();
      if (kind === 1) bg_keys.add(key);
      else obj_keys.add(key);
      const pool =
        kind === 1
          ? this._bg_randomings.get(key)
          : this._randomings.get(key);
      if (pool) pool.read(r);
      else Randoming.skip(r);
    }
    for (const key of [...this._randomings.keys()]) {
      if (!obj_keys.has(key)) this._randomings.delete(key);
    }
    for (const key of [...this._bg_randomings.keys()]) {
      if (!bg_keys.has(key)) this._bg_randomings.delete(key);
    }
  }
}
interface IFindPredicate<T> {
  (value: T, index: number, obj: T[]): unknown;
}
