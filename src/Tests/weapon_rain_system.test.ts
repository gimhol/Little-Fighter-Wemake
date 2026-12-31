jest.mock("@/LFW/ui/component/UIComponent", () => ({
  UIComponent: class {
    node: any;
    _props: any;
    props_holder: any = { raw: {} };
    get props() { return this._props ?? this.props_holder.raw; }
    get world() { return this.node.lfw.world; }
    warn() { }
    on_start() { }
    on_resume() { }
    on_pause() { }
    on_stop() { }
  },
}));

import { EntityGroup } from "@/LFW/defines";
import { Factory } from "@/LFW/Factory";
import { regist_systems } from "@/LFW/system/_";
import { SystemBase } from "@/LFW/system/SystemBase";
import { WeaponRainSystem } from "@/LFW/system/WeaponRainSystem";
import { SystemConfig } from "@/LFW/ui/component/SystemConfig";
import { WeaponRain } from "@/LFW/ui/component/WeaponRain";
import { ByteReader } from "@/LFW/utils/ByteReader";
import { ByteWriter } from "@/LFW/utils/ByteWriter";
import { World } from "@/LFW/World";

interface FakeWorldOptions {
  paused?: boolean;
  replaying?: boolean;
  weaponRainDisabled?: boolean;
  x?: number;
  weaponCount?: number;
  dataset?: { weapon_rain_groups?: string; weapon_rain_oids?: string };
}

function make_world(options: FakeWorldOptions = {}) {
  const entity = { set_position: jest.fn() };
  const range = jest.fn((min: number, _max: number) => min);
  const datas = { find_weapon: jest.fn((oid: string) => ({ id: oid })) };
  const weapons = {
    add: jest.fn(() => [entity]),
    add_random: jest.fn(() => [entity]),
  };
  const lfw = {
    mt: { mark: "", range },
    datas,
    weapons,
    world: undefined as any,
  };
  const world = {
    lfw,
    paused: options.paused ?? false,
    replaying: options.replaying ?? false,
    stage: { weapon_rain_disabled: options.weaponRainDisabled ?? false },
    bg: {
      data: {
        dataset: {
          weapon_rain_groups: "",
          weapon_rain_oids: "",
          ...options.dataset,
        },
      },
    },
    random_weapon_x: jest.fn(() => options.x ?? 123),
    weapon_section_at: jest.fn((x: number) => Math.round(x / 750)),
    weapon_count: jest.fn(() => options.weaponCount ?? 0),
    get_system(target: string | (abstract new (world: World) => unknown)) {
      if (typeof target === "string") {
        return this.systems.find(
          system => (system as { constructor: { TAG?: string } }).constructor.TAG === target
        );
      }
      return this.systems.find(system => system instanceof target);
    },
    systems: [] as unknown[],
  };
  lfw.world = world;
  return { world, lfw, entity, datas, weapons, range };
}

function make_system(options: FakeWorldOptions = {}) {
  const fakes = make_world(options);
  const system = new WeaponRainSystem(fakes.world as unknown as World);
  fakes.world.systems.push(system);
  return { ...fakes, system };
}

function enable_default(system: WeaponRainSystem) {
  system.groups = EntityGroup.VsWeapon;
  system.chance = 1;
  system.limit = 3;
  system.enabled = true;
}

describe("WeaponRainSystem", () => {
  test("未启用时不推进计时也不掉落", () => {
    const { system } = make_system();
    system.chance = 1;
    system.limit = 3;
    system.enabled = false;
    system.update(10000);
    expect((system as any).timer.value).toBe(0);
  });

  test("按 interval 触发，回放期间同样推进模拟", () => {
    const { system, world, weapons, datas, entity } = make_system({ replaying: true });
    enable_default(system);
    system.interval = 100;
    world.replaying = true;

    system.update(99);
    expect(weapons.add_random).not.toHaveBeenCalled();

    system.update(1);
    expect(datas.find_weapon).not.toHaveBeenCalled();
    expect(weapons.add_random).toHaveBeenCalledWith(1, true, EntityGroup.VsWeapon);
    expect(entity.set_position).toHaveBeenCalledWith(123);
    expect(system.last_section).toBe(0);
  });

  test("暂停或关卡禁用时不推进", () => {
    const paused = make_system({ paused: true });
    enable_default(paused.system);
    paused.system.interval = 100;
    paused.system.update(100);
    expect(paused.weapons.add_random).not.toHaveBeenCalled();
    expect((paused.system as any).timer.value).toBe(0);

    const disabled = make_system({ weaponRainDisabled: true });
    enable_default(disabled.system);
    disabled.system.interval = 100;
    disabled.system.update(100);
    expect(disabled.weapons.add_random).not.toHaveBeenCalled();
  });

  test("背景 dataset 的分组覆盖系统配置，空字符串不覆盖", () => {
    const empty = make_system({ dataset: { weapon_rain_groups: "" } });
    enable_default(empty.system);
    empty.system.groups = EntityGroup.StageWeapon;
    empty.system.interval = 100;
    empty.system.update(100);
    expect(empty.weapons.add_random).toHaveBeenCalledWith(1, true, EntityGroup.StageWeapon);

    const mapped = make_system({ dataset: { weapon_rain_groups: "MapWeapon" } });
    enable_default(mapped.system);
    mapped.system.groups = EntityGroup.StageWeapon;
    mapped.system.interval = 100;
    mapped.system.update(100);
    expect(mapped.weapons.add_random).toHaveBeenCalledWith(1, true, "MapWeapon");
  });

  test("显式 oids 按顺序缓存并用于掉落", () => {
    const { system, weapons, datas, entity } = make_system();
    enable_default(system);
    system.oids = "good, also";
    system.interval = 100;
    system.update(100);

    expect(datas.find_weapon).toHaveBeenCalledWith("good");
    expect(datas.find_weapon).toHaveBeenCalledWith("also");
    expect(weapons.add).toHaveBeenCalledWith("good", 1);
    expect(entity.set_position).toHaveBeenCalledWith(123);
    expect((system as any)._oids).toEqual(["good", "also"]);
  });

  test("reset 恢复默认计时、清理配置并停用", () => {
    const { system } = make_system();
    enable_default(system);
    system.interval = 100;
    system.update(40);
    system.reset();

    expect(system.enabled).toBe(false);
    expect(system.groups).toBeUndefined();
    expect(system.chance).toBeUndefined();
    expect(system.interval).toBeUndefined();
    expect((system as any).timer.value).toBe(0);
    expect((system as any).timer.max).toBe(1200);
  });

  test("write / read 完整还原状态并覆盖旧数据", () => {
    const a = make_system();
    enable_default(a.system);
    a.system.oids = "good,also";
    a.system.groups = EntityGroup.StageWeapon;
    a.system.chance = 0.5;
    a.system.interval = 800;
    a.system.power = 2;
    a.system.limit = 1;
    a.system.update(800);
    a.system.update(300);

    const view = new DataView(new ArrayBuffer(1 << 16));
    const writer = new ByteWriter(view);
    a.system.write(writer);
    const bytes = new Uint8Array(view.buffer, 0, writer.off);

    const b = make_system();
    b.system.oids = "stale";
    b.system.groups = "WrongGroup";
    b.system.chance = 99;
    b.system.power = 9;
    b.system.limit = 8;
    b.system.last_section = 9;
    b.system.interval = 50;
    b.system.enabled = true;
    (b.system as any)._oids.push("stale");
    (b.system as any)._warned_oids.add("stale");

    b.system.read(new ByteReader(new DataView(bytes.buffer.slice(0)), 0, bytes.length));

    expect(b.system.oids).toBe("good,also");
    expect(b.system.groups).toBe(EntityGroup.StageWeapon);
    expect(b.system.chance).toBe(0.5);
    expect(b.system.interval).toBe(800);
    expect(b.system.power).toBe(2);
    expect(b.system.limit).toBe(1);
    expect(b.system.last_section).toBe(0);
    expect(b.system.using_oids).toBe("good,also");
    expect((b.system as any).timer.value).toBe(300);
    expect((b.system as any).timer.max).toBe(800);
    expect((b.system as any)._oids).toEqual(["good", "also"]);
    expect((b.system as any)._warned_oids.size).toBe(0);

    const view2 = new DataView(new ArrayBuffer(1 << 16));
    const writer2 = new ByteWriter(view2);
    b.system.write(writer2);
    expect(new Uint8Array(view2.buffer, 0, writer2.off)).toEqual(bytes);
  });
});

describe("WeaponRainSystem 接入", () => {
  beforeAll(() => {
    regist_systems();
  });

  test("每种具体系统只创建一个实例，不实例化抽象基类", () => {
    const world = { lfw: {} } as unknown as World;
    const systems = new Factory().create_systems(world);
    const rains = systems.filter(system => system instanceof WeaponRainSystem);
    expect(rains).toHaveLength(1);
    expect(rains[0].world).toBe(world);
    expect(systems.some(system => system.constructor === SystemBase)).toBe(false);
    expect(Factory.systems.get("WeaponRainSystem")).toBe(WeaponRainSystem);
  });

  test("SystemBase 默认停用，启用后可运行，reset 后重新停用", () => {
    let updates = 0;
    class TestSystem extends SystemBase {
      static override readonly TAGS = "TestSystem";
      override update(): void { updates++; }
    }
    const world = Object.create(World.prototype) as World;
    const system = new TestSystem(world);
    expect(system.enabled).toBe(false);
    (world as any).systems = [system];
    (world as any).dataset = { atom_time: 1 };

    (world as any).update_systems();
    expect(updates).toBe(0);

    system.enabled = true;
    (world as any).update_systems();
    expect(updates).toBe(1);

    system.reset();
    expect(system.enabled).toBe(false);
  });

  test("SystemConfig 按 TAG 配置目标系统并负责启停和重置", () => {
    const { system, world } = make_system();
    const raw = {
      system: WeaponRainSystem.TAG,
      config: {
        groups: EntityGroup.StageWeapon,
        chance: 0.5,
        interval: 200,
      },
    };
    const editor: any = new (SystemConfig as any)();
    editor.node = { lfw: { world } };
    editor.props_holder = { raw };
    const set_num = jest.spyOn(system, "set_num");
    const set_str = jest.spyOn(system, "set_str");
    expect(editor.update).toBeUndefined();
    expect(editor.system_tag).toBe(WeaponRainSystem.TAG);

    editor.on_start();
    expect(system.enabled).toBe(true);
    expect(system.groups).toBe(EntityGroup.StageWeapon);
    expect(system.chance).toBe(0.5);
    expect(system.interval).toBe(200);
    expect((system as any).timer.max).toBe(200);
    expect(set_num).toHaveBeenCalledWith("chance", 0.5);
    expect(set_num).toHaveBeenCalledWith("interval", 200);
    expect(set_str).toHaveBeenCalledWith("groups", EntityGroup.StageWeapon);

    editor.props.config = { ...editor.props.config, groups: EntityGroup.VsWeapon };
    editor.apply_props();
    expect(system.groups).toBe(EntityGroup.VsWeapon);

    editor.props.enabled = false;
    editor.apply_props();
    expect(system.enabled).toBe(false);
    editor.props.enabled = true;
    editor.apply_props();
    expect(system.enabled).toBe(true);

    editor.props.config = { ...editor.props.config, power: true as any };
    editor.apply_props();
    expect(system.power).toBeUndefined();
    expect(system.enabled).toBe(true);

    editor.on_pause();
    expect(system.enabled).toBe(false);

    editor.on_resume();
    expect(system.enabled).toBe(true);

    editor.on_stop();
    expect(system.enabled).toBe(false);
    expect(system.groups).toBeUndefined();
    expect(system.interval).toBeUndefined();
  });

  test("废弃的 WeaponRain 组件仍通过 SystemConfig 兼容旧 UI 数据", () => {
    const { system, world } = make_system();
    const raw = { groups: EntityGroup.StageWeapon, chance: 0.25 };
    const component: any = new (WeaponRain as any)();
    component.node = { lfw: { world } };
    component._props = raw;
    component.props_holder = { raw };
    expect(component).toBeInstanceOf(SystemConfig);
    expect(component.system_tag).toBe(WeaponRainSystem.TAG);

    component.on_start();
    expect(system.enabled).toBe(true);
    expect(system.groups).toBe(EntityGroup.StageWeapon);
    expect(system.chance).toBe(0.25);

    component.props.config = { ...component.props.config, groups: EntityGroup.VsWeapon };
    component.apply_props();
    expect(system.groups).toBe(EntityGroup.VsWeapon);
    expect(system.chance).toBe(0.25);

    component.on_stop();
    expect(system.enabled).toBe(false);
  });

  test("SystemConfig 目标系统不存在时不做任何事", () => {
    const { system, world } = make_system();
    const raw = { system: "NotExistsSystem", config: { chance: 1 } };
    const editor: any = new (SystemConfig as any)();
    editor.node = { lfw: { world } };
    editor.props_holder = { raw };
    expect(editor.system_tag).toBe("NotExistsSystem");
    expect(() => editor.on_start()).not.toThrow();
    expect(system.chance).toBeUndefined();
  });
});
