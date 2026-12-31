import { Graves } from "./base/Graves";
import type { Buff } from "./buff/Buff";
import { CaseConverter } from "./CaseConverter";
import type { BaseController } from "./controller/BaseController";
import { LocalController } from "./controller/LocalController";
import type { IEntityData } from "./defines/IEntityData";
import { Ditto } from "./ditto/Instance";
import type { Entity } from "./entity/Entity";
import type { LFW } from "./LFW";
import type { States } from "./state/States";
import type { UIComponent } from "./ui/component/UIComponent";
import type { IComponentInfo } from "./ui/IComponentInfo";
import type { UINode } from "./ui/UINode";
import type { WorldSystem } from "./ui/WorldSystem";
import type { World } from "./World";

export type TCtrlFactory = (entity: Entity) => BaseController | undefined;
export interface IEntityCreators {
  (world: World, data: IEntityData, states?: States, make_ctrl?: TCtrlFactory): Entity | undefined
}
export interface ICtrlCreator {
  new(player_id: string, entity: Entity): BaseController;
}
export interface IBuffCreator {
  readonly KIND: string | number;
  readonly GROUPS: string[];
  new(...args: ConstructorParameters<typeof Buff>): Buff;
}
export type Key = string | number | symbol


export class Factory {
  static readonly TAG = `Factory`;
  readonly graves_maps = new Map<Key, Graves<Entity>>();
  readonly buff_graves_maps = new Map<Key, Graves<Buff>>();
  readonly ctrl_graves_maps = new Map<object, Graves<BaseController>>();
  static readonly entity_creators = new Map<Key, IEntityCreators>();
  static readonly ctrl_creators = new Map<Key, ICtrlCreator>();
  static readonly buff_creators = new Map<Key, IBuffCreator>();
  static readonly components = new Map<string, typeof UIComponent<unknown>>();
  private static readonly _loose_components = new Map<string, typeof UIComponent<unknown>>();

  static readonly systems = new Map<string, typeof WorldSystem>();
  private static readonly _loose_systems = new Map<string, typeof WorldSystem>();

  static readonly buff_groups = new Map<string, Set<string | number>>()
  static register_system(Cls: typeof WorldSystem): void {
    let { TAGS } = Cls;
    if (typeof TAGS == 'string')
      TAGS = [TAGS];
    if (!Array.isArray(TAGS))
      return;
    for (const name of TAGS) {
      if (typeof name !== 'string' || !name) continue;
      const loose = CaseConverter.flat(name);
      if (!loose) continue;
      const prev = Factory._loose_systems.get(loose);
      if (prev && prev !== Cls)
        Ditto.warn(`[${Factory.TAG}::register_component] loose name conflicts, ${name} -> ${loose}`)
      Factory._loose_systems.set(loose, Cls);
      if (this.systems.has(name))
        Ditto.warn(`[${Factory.TAG}::register_component] name already exists, ${name}`)
      Factory.systems.set(name, Cls);
    }

  }
  static register_component(Cls: typeof UIComponent<unknown>): void {
    let { TAGS } = Cls;
    if (typeof TAGS == 'string')
      TAGS = [TAGS];
    if (!Array.isArray(TAGS))
      return;
    for (const name of TAGS) {
      if (typeof name !== 'string' || !name) continue;
      const loose = CaseConverter.flat(name);
      if (!loose) continue;
      const prev = Factory._loose_components.get(loose);
      if (prev && prev !== Cls)
        Ditto.warn(`[${Factory.TAG}::register_component] loose name conflicts, ${name} -> ${loose}`)
      Factory._loose_components.set(loose, Cls);
      if (this.components.has(name))
        Ditto.warn(`[${Factory.TAG}::register_component] name already exists, ${name}`)
      Factory.components.set(name, Cls);
    }
  }
  static get_component(name: string): typeof UIComponent<unknown> | undefined {
    if (typeof name !== 'string' || !name) return void 0;
    return Factory.components.get(name)
      ?? Factory._loose_components.get(CaseConverter.flat(name));
  }
  static register_entity(type: Key, creator: IEntityCreators): void {
    if (Factory.entity_creators.has(type))
      Ditto.warn(`[${Factory.TAG}::register_entity] type already exists, ${type.toString()}`)
    Factory.entity_creators.set(type, creator);
  }
  static register_ctrl(oid: Key, creator: ICtrlCreator): void {
    if (Factory.ctrl_creators.has(oid))
      Ditto.warn(`[${Factory.TAG}::register_ctrl] oid already exists, ${oid.toString()}`)
    Factory.ctrl_creators.set(oid, creator);
  }
  static register_buff(creator: IBuffCreator): void {
    const { KIND, GROUPS } = creator;
    if (Factory.buff_creators.has(KIND))
      Ditto.warn(`[${Factory.TAG}::register_buff] kind already exists, ${KIND.toString()}`)
    for (const g of GROUPS) {
      let s = this.buff_groups.get(g);
      if (!s) this.buff_groups.set(g, s = new Set())
      s.add(KIND)
    }
    Factory.buff_creators.set(KIND, creator);
  }
  create_buff(kind: Key, lfw: LFW, id: string): Buff | undefined {
    const B = Factory.buff_creators.get(kind);
    if (!B) return void 0;
    const ret = this.buff_graves_maps.get(kind)?.take() ?? new B(lfw, id, B.KIND);
    ret.reset(id);
    ret.init();
    return ret;
  }
  recycle_buff(buff: Buff): this {
    let graves = this.buff_graves_maps.get(buff.kind);
    if (!graves) this.buff_graves_maps.set(buff.kind, graves = new Graves());
    graves.add(buff);
    return this;
  }
  recycle_entity(e: Entity): this {
    let graves = this.graves_maps.get(e.data.type);
    if (!graves) this.graves_maps.set(e.data.type, graves = new Graves());
    graves.add(e);
    return this;
  }
  acquire_entity(type: Key): Entity | undefined {
    return this.graves_maps.get(type)?.take()
  }
  create_entity_by_oid(world: World, oid: string, states?: States): Entity | undefined {
    const data = world.lfw.datas.find(oid);
    if (!data) Ditto.warn(`[create_entity_by_oid] "${oid}" data not found!`);
    if (!data) return void 0;
    const creator = Factory.entity_creators.get(data.type)
    if (!creator) Ditto.warn(`[create_entity_by_oid] creator not found! type: ${data.type}`);
    if (!creator) return void 0;
    const ret = creator(world, data, states);
    return ret;
  }
  create_entity(world: World, data: IEntityData, states?: States): Entity | undefined {
    return Factory.entity_creators.get(data.type)?.(world, data, states);
  }
  create_ctrl(oid: Key, player_id: string, entity: Entity): BaseController | undefined {
    const Cls = Factory.ctrl_creators.get(oid);
    if (!Cls) return void 0;
    return this.acquire_ctrl(Cls, player_id, entity);
  }
  acquire_ctrl<T extends BaseController>(Cls: new (player_id: string, entity: Entity) => T, player_id: string, entity: Entity): T {
    const ret = this.ctrl_graves_maps.get(Cls)?.take() as T | undefined;
    if (!ret) return new Cls(player_id, entity);
    ret.reset(player_id, entity);
    return ret;
  }
  release_ctrl(ctrl: BaseController | undefined): this {
    if (!ctrl) return this;
    let graves = this.ctrl_graves_maps.get(ctrl.constructor);
    if (!graves) this.ctrl_graves_maps.set(ctrl.constructor, graves = new Graves());
    graves.add(ctrl);
    return this;
  }
  create_entity_with_bot(player_id: string, world: World, data: IEntityData, states?: States): Entity | undefined {
    return Factory.entity_creators.get(data.type)?.(world, data, states, (e) => this.create_ctrl(data.id, player_id, e));
  }
  create_entity_with_player(player_id: string, world: World, data: IEntityData, states?: States): Entity | undefined {
    return Factory.entity_creators.get(data.type)?.(world, data, states, (e) => this.acquire_ctrl(LocalController, player_id, e));
  }
  create_components(layout: UINode, components: IComponentInfo[]): UIComponent[] {
    if (!components.length) return [];

    const ret: UIComponent[] = [];
    for (let idx = 0; idx < components.length; idx++) {
      const info = components[idx];

      const clz = Factory.get_component(info.cls);
      if (!clz) {
        Ditto.warn(`[${Factory.TAG}::create_components] Component not found! cls: ${info.cls}`, info);
        continue;
      }
      const id = info.id ?? `${info.cls}_${idx}`
      const name = info.name ?? id
      const rinfo: Required<IComponentInfo> = {
        id: id,
        name: name,
        cls: info.cls,
        args: info.args || [],
        enabled: info.enabled ?? true,
        properties: info.properties || {},
        props: info.props || {},
        weight: info.weight ?? 0
      }
      if (clz.SINGLETON) {
        const lfw = layout.lfw;
        let singleton = lfw.get_singleton(clz);
        if (!singleton) {
          singleton = new clz(lfw.host_node, rinfo.name, rinfo);
          singleton.init?.();
          lfw.adopt_singleton(clz, singleton);
          lfw.host_node.add_components(singleton);
          singleton.on_start?.();
        }
        layout.link_singleton(singleton);
        continue;
      }
      const component = new clz(layout, rinfo.name, rinfo)
      component.init?.()
      ret.push(component);
    }
    return ret;
  }
}
