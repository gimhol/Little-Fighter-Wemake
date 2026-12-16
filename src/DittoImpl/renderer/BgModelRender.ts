import type { Layer } from "@/LFW/bg/Layer";
import { bg_layer_model_path } from "@/LFW/defines/IBgLayerInfo";
import { Ditto } from "@/LFW/ditto";
import { clone as clone_skeleton } from "three/addons/utils/SkeletonUtils.js";
import * as T from "../_t";
import { ModelCache, type IModelCacheEntry } from "./ModelCache";
import type { IBgLayerView } from "./IBgLayerView";
import type { BgRender } from "./BgRender";
import { resolve_bg_model_path, select_bg_model_clip } from "./bg_model_util";

interface IBaseMaterialState {
  opacity: number;
  transparent: boolean;
  depthWrite: boolean;
}

interface IModelInstance {
  anchor: T.Group;
  root: T.Object3D | null;
  mixer: T.AnimationMixer | null;
  materials: T.Material[];
  base_materials: Map<T.Material, IBaseMaterialState>;
  last_opacity: number;
}

/** 复制模型材质，避免修改 ModelCache 中共享的模板材质（透明度需要逐层独立） */
function clone_instance_materials(root: T.Object3D): {
  materials: T.Material[];
  base_materials: Map<T.Material, IBaseMaterialState>;
} {
  const cloned = new Map<T.Material, T.Material>();
  const materials: T.Material[] = [];
  const base_materials = new Map<T.Material, IBaseMaterialState>();
  const clone_one = (src: T.Material): T.Material => {
    let dst = cloned.get(src);
    if (!dst) {
      dst = src.clone();
      cloned.set(src, dst);
      materials.push(dst);
      base_materials.set(dst, {
        opacity: src.opacity,
        transparent: src.transparent,
        depthWrite: src.depthWrite,
      });
    }
    return dst;
  };
  root.traverse((obj) => {
    const mesh = obj as T.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    if (Array.isArray(mesh.material)) mesh.material = mesh.material.map(clone_one);
    else mesh.material = clone_one(mesh.material);
  });
  return { materials, base_materials };
}

/**
 * 背景 3D 模型层。
 *
 * 一个 BgModelRender 对应背景数据中的一条 `<layer>`（loop 产生的副本也在这里展开），
 * 每个副本独立克隆模型（共享几何与贴图），以便各自播放动画、应用变换与透明度。
 */
export class BgModelRender implements IBgLayerView {
  readonly bg_render: BgRender;
  readonly layer: Layer;
  readonly layers: readonly Layer[];
  readonly node = new T.Group();
  protected readonly instances: IModelInstance[] = [];
  protected readonly path: string;
  protected readonly exact: boolean;
  protected readonly raw_path: string;
  protected readonly anim_name: string | undefined;
  protected readonly anim_loop: boolean;
  protected readonly anim_speed: number;
  protected readonly anim_reverse: boolean;
  protected retained = false;
  protected disposed = false;
  protected loaded = false;

  get depth(): number | null {
    return this.layer.info.depth ?? null;
  }

  constructor(bg_render: BgRender, layers: readonly Layer[]) {
    this.bg_render = bg_render;
    this.layers = [...layers];
    this.layer = this.layers[0];
    const info = this.layer.info;
    const name = info.name ?? info.id ?? "unnamed";
    this.node.name = `bg model layer ${name}`;
    this.node.visible = false;

    const raw = bg_layer_model_path(info) ?? "";
    this.raw_path = raw;
    const resolved = resolve_bg_model_path(raw);
    this.path = resolved.path;
    this.exact = resolved.exact;
    const anim = info.anim?.trim();
    this.anim_name = anim || void 0;
    this.anim_loop = info.anim_loop === void 0 ? true : !!info.anim_loop;
    this.anim_speed = info.anim_speed ?? 1;
    this.anim_reverse = !!info.anim_reverse;

    for (const layer of this.layers) this.add_instance(layer);
    void this.load();
  }

  protected add_instance(layer: Layer): IModelInstance {
    const { info } = layer;
    const anchor = new T.Group();
    anchor.name = `bg model instance:${info.name ?? info.id ?? "unnamed"}`;
    anchor.position.set(info.x ?? 0, info.y ?? 0, info.z ?? 0);
    anchor.scale.set(info.scale?.x ?? 1, info.scale?.y ?? 1, info.scale?.z ?? 1);
    anchor.rotation.set(info.rotation?.x ?? 0, info.rotation?.y ?? 0, info.rotation?.z ?? 0);
    anchor.visible = false;
    this.node.add(anchor);
    const instance: IModelInstance = {
      anchor,
      root: null,
      mixer: null,
      materials: [],
      base_materials: new Map(),
      last_opacity: NaN,
    };
    this.instances.push(instance);
    return instance;
  }

  protected async load(): Promise<void> {
    if (!this.path) return;
    const lfw = this.bg_render.world.lfw;
    try {
      const entry = await ModelCache.instance.get(lfw, this.path, this.exact);
      if (this.disposed) return;
      ModelCache.instance.retain(this.path);
      this.retained = true;

      const clip = select_bg_model_clip(this.anim_name, entry.animations);
      if (this.anim_name && !clip && entry.animations.length) {
        Ditto.warn(`[BgModelRender] 模型 "${this.path}" 中找不到动画片段 "${this.anim_name}"`);
      }
      for (const instance of this.instances) {
        this.attach_instance(instance, entry, clip);
      }
      this.loaded = true;
    } catch (e) {
      Ditto.warn(`[BgModelRender] 3D 模型加载失败: ${this.raw_path}`, e);
      ModelCache.instance.invalidate(this.path);
    }
  }

  protected attach_instance(
    instance: IModelInstance,
    entry: IModelCacheEntry,
    clip: T.AnimationClip | undefined,
  ): void {
    const root = clone_skeleton(entry.root);
    const { materials, base_materials } = clone_instance_materials(root);
    instance.root = root;
    instance.materials = materials;
    instance.base_materials = base_materials;
    instance.anchor.add(root);

    if (clip) {
      const mixer = new T.AnimationMixer(root);
      const action = mixer.clipAction(clip);
      action.setLoop(this.anim_loop ? T.LoopRepeat : T.LoopOnce, this.anim_loop ? Infinity : 1);
      action.clampWhenFinished = !this.anim_loop;
      const speed = Math.abs(this.anim_speed);
      action.timeScale = this.anim_reverse ? -speed : speed;
      if (this.anim_reverse) action.time = clip.duration;
      action.play();
      instance.mixer = mixer;
    }
  }

  render(dt: number): void {
    if (this.disposed) return;
    const seconds = Math.max(dt, 0) / 1000;
    let any_visible = false;
    for (let i = 0; i < this.instances.length; i++) {
      const instance = this.instances[i];
      const layer = this.layers[i];
      const opacity = layer.info.opacity ?? 1;
      const visible = this.loaded && layer.visible && opacity > 0;
      instance.anchor.visible = visible;
      if (visible) any_visible = true;

      instance.mixer?.update(seconds);
      if (instance.materials.length && instance.last_opacity !== opacity) {
        instance.last_opacity = opacity;
        for (const material of instance.materials) {
          const base = instance.base_materials.get(material);
          if (!base) continue;
          const next_opacity = base.opacity * opacity;
          if (material.opacity !== next_opacity) material.opacity = next_opacity;
          const next_transparent = base.transparent || opacity < 1;
          const next_depth_write = base.depthWrite && opacity >= 1;
          if (material.transparent !== next_transparent || material.depthWrite !== next_depth_write) {
            material.transparent = next_transparent;
            material.depthWrite = next_depth_write;
            material.needsUpdate = true;
          }
        }
      }
    }
    this.node.visible = any_visible;
  }

  set_indicator_visible(_v: boolean): void {
    // 模型层没有矩形边框可画；模型加载失败时也不应臆造框。
  }

  release(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.node.visible = false;
    for (const instance of this.instances) {
      instance.mixer?.stopAllAction();
      instance.mixer = null;
      instance.root?.removeFromParent();
      instance.root = null;
      for (const material of instance.materials) material.dispose();
      instance.materials = [];
      instance.base_materials.clear();
      instance.anchor.removeFromParent();
    }
    this.instances.length = 0;
    this.node.removeFromParent();
    this.node.clear();
    if (this.retained) {
      this.retained = false;
      ModelCache.instance.release(this.path);
    }
  }
}
