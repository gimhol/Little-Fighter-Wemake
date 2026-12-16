import { ByteReader } from "@/LFW/utils/ByteReader";
import { ByteWriter } from "@/LFW/utils/ByteWriter";
import { DataIndex } from "@/LFW/loader/DataIndex";
import { entity_data_uid } from "@/LFW/defines/IEntityData";
import { Randoming } from "@/LFW/helper/Randoming";
import { Stage } from "@/LFW/stage/Stage";
import { Item } from "@/LFW/stage/Item";
import {
  EntityEnum,
  type IBgData,
  type IDialogInfo,
  type IEntityData,
  type IStageInfo,
  type IStageObjectInfo,
  type IStagePhaseInfo,
} from "@/LFW/defines";

function make_fixture() {
  const index = new DataIndex();
  const data_a = {
    uid: entity_data_uid("data_a"),
    id: "data_a",
    type: EntityEnum.Fighter,
    base: {},
    frames: {},
  } as unknown as IEntityData;
  index.add(data_a);

  const group = Randoming.create("grp", [data_a]);
  const dialog = { i18n: "hello" } as unknown as IDialogInfo;
  const info_a = { id: "data_a" } as unknown as IStageObjectInfo;
  const info_b = { id: "grp" } as unknown as IStageObjectInfo;
  const phase = {
    objects: [info_a, info_b],
    dialogs: [dialog],
  } as unknown as IStagePhaseInfo;
  const stage_data = {
    id: "stage_x",
    bg: "bg_x",
    phases: [phase],
  } as unknown as IStageInfo;
  const bg_data = {
    id: "bg_x",
    layers: [],
    base: { name: "bg", left: 0, right: 100, near: 0, far: 0, height: 10 },
  } as unknown as IBgData;

  const datas = {
    find: (id: string) => (id === data_a.id ? data_a : undefined),
    data_num: (d: IEntityData) => index.num_of(d),
    data_at: (n: number) => index.at(n),
    get_randoming_by_group: (_group: string) => group,
    backgrounds: [bg_data],
    stages: [stage_data],
  };

  const entity_map = new Map<number, any>();
  const world: any = {
    lfw: null,
    bg: { data: { id: "none" }, dispose() {} },
    stage: undefined,
    replaying: false,
    find_entity: (id: number) => entity_map.get(id),
  };
  const lfw: any = {
    datas,
    world,
    new_team: 1,
    mt: undefined,
  };
  world.lfw = lfw;

  return {
    stage_data,
    world,
    lfw,
    data_a,
    phase,
    dialog,
    info_a,
    info_b,
    group,
    entity_map,
  };
}

describe("Stage / Item codec", () => {
  test("Stage 往返", () => {
    const fx = make_fixture();
    const quit = { run: () => false };
    (fx.phase as any).__end_testers = [quit, quit];
    (fx.dialog as any).__end_testers = [quit, quit];
    const stage_a = new Stage(fx.world, fx.stage_data);
    const stage_b = new Stage(fx.world, fx.stage_data);

    const entity = { id: 5, callbacks: { add() {}, del() {} } };
    fx.entity_map.set(5, entity);
    const item_a = new Item(stage_a, fx.phase, fx.info_a);
    item_a.times = 3;
    item_a.end_delay.value = 4;
    item_a.objects.add(entity as never);
    item_a.release();
    stage_a.items.add(item_a);
    const item_b = new Item(stage_a, fx.phase, fx.info_b);
    item_b.end_delay.value = 2;
    stage_a.items.add(item_b);

    const A = stage_a as any;
    A._is_stage_finish = true;
    A._is_chapter_finish = true;
    A._phase_idx = 0;
    A._phase = fx.phase;
    stage_a.phase_time = 4.5;
    stage_a.dialog_time = 2.5;
    stage_a.push_dialogs([fx.dialog]);
    stage_a.phase_end_tester.reset((fx.phase as any).__end_testers);
    stage_a.phase_end_tester.index = 1;
    stage_a.dialog_end_tester.index = 1;
    stage_a.team = 42;
    stage_a.fsm.time = 7;
    stage_a.player_l = -1;
    stage_a.player_r = 2;
    stage_a.cam_l = -3;
    stage_a.cam_r = 4;
    stage_a.enemy_l = -5;
    stage_a.enemy_r = 6;
    stage_a.drink_l = -7;
    stage_a.drink_r = 8;

    const view = new DataView(new ArrayBuffer(4096));
    const writer = new ByteWriter(view);
    stage_a.write(writer);
    const reader = new ByteReader(view);
    expect(stage_b.read(reader)).toBe(true);
    expect(reader.off).toBe(writer.off);
    expect(stage_b.items.size).toBe(2);
    expect(stage_b.phase_time).toBe(4.5);
    expect((stage_b as any)._is_stage_finish).toBe(true);
    expect(stage_b.team).toBe(42);
    expect(stage_b.phase_end_tester.index).toBe(1);
    expect(stage_b.dialog_end_tester.index).toBe(1);

    const view2 = new DataView(new ArrayBuffer(4096));
    const writer2 = new ByteWriter(view2);
    stage_b.write(writer2);
    expect(new Uint8Array(view2.buffer, 0, writer2.off)).toEqual(
      new Uint8Array(view.buffer, 0, writer.off),
    );
  });
});
