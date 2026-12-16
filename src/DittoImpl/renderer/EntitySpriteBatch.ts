import type { BufferGeometry, Camera, Material, Mesh, Object3D, Scene, Texture, WebGLRenderer } from "../_t";
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, ShaderMaterial, Vector4 } from "../_t";
import type { EntityRenderer } from "./EntityRenderer";
import { get_static_plane_geometry } from "./GeometryKeeper";
import type { OutlineMaterial } from "./materials/OutlineMaterial";
import type { OutlineMesh } from "./meshs/OutlineMesh";
import { Shaders } from "./shader";
import type { WorldRenderer } from "./WorldRenderer";

interface ISpriteItem {
  obj: Object3D;
  outline: OutlineMaterial | null;
  texture: Texture | null;
  z: number;
  id: number;
  render_order: number;
}

interface ISpriteUnit {
  order: number;
  start: number;
  end: number;
  texture: Texture | null;
  batch: boolean;
}

class SpriteBatchSlot {
  readonly material: ShaderMaterial;
  mesh!: InstancedMesh;
  capacity: number = 0;
  clip!: InstancedBufferAttribute;
  tex_scale!: InstancedBufferAttribute;
  outline!: InstancedBufferAttribute;
  params!: InstancedBufferAttribute;
  mix_flip!: InstancedBufferAttribute;

  constructor(material: ShaderMaterial) {
    this.material = material;
  }
}

type RenderableLike = Object3D & {
  isMesh?: boolean;
  isLine?: boolean;
  isLine2?: boolean;
  isPoints?: boolean;
  isSprite?: boolean;
  material?: Material | Material[];
  geometry?: BufferGeometry;
};

/**
 * 2D 实体精灵的按贴图合批。
 *
 * 只接管实体主体精灵（OutlineMesh）；名字、血条、指示器、3D 模型等仍走原路径。
 * 透明绘制顺序保持与 Three.js 原排序一致：z 从远到近，z 相同按 object.id。
 * 同贴图且排序相邻的精灵合成一批，异贴图或非精灵透明对象会把批次切开。
 */
export class EntitySpriteBatch {
  readonly world_renderer: WorldRenderer;
  readonly enabled: boolean;
  protected readonly _base_geo: BufferGeometry;
  protected readonly _slots: SpriteBatchSlot[] = [];
  protected readonly _items: ISpriteItem[] = [];
  protected readonly _units: ISpriteUnit[] = [];
  protected readonly _candidates: OutlineMesh[] = [];
  protected readonly _candidate_set = new Set<Object3D>();
  protected readonly _proj_screen = new Matrix4();
  protected readonly _world_inv = new Matrix4();
  protected readonly _m4 = new Matrix4();
  protected readonly _v4 = new Vector4();

  constructor(world_renderer: WorldRenderer) {
    this.world_renderer = world_renderer;
    this._base_geo = get_static_plane_geometry(1, 1, 0.5, -0.5);
    let enabled = true;
    if (typeof location !== "undefined") {
      enabled = new URLSearchParams(location.search).get("entity_batch") !== "0";
    }
    this.enabled = enabled;
  }

  hide_all(): void {
    for (let i = 0; i < this._slots.length; i++) {
      this._slots[i].mesh.visible = false;
    }
  }

  dispose(): void {
    for (const slot of this._slots) {
      if (!slot.mesh) continue;
      slot.mesh.removeFromParent();
      slot.mesh.geometry.dispose();
      slot.mesh.dispose();
      slot.material.dispose();
    }
    this._slots.length = 0;
  }

  /**
   * 处理 [start, end) 这一段连续的非模型 entity 组。
   * 返回 true 表示已经完成绘制；false 表示没有可合批精灵，调用方走旧路径。
   */
  render(
    groups: EntityRenderer[][],
    start: number,
    end: number,
    renderer: WebGLRenderer,
    scene: Scene,
    camera: Camera,
  ): boolean {
    this._reset_collect();
    this.hide_all();

    // 1. 收集主体精灵。
    for (let gi = start; gi < end; gi++) {
      const group = groups[gi];
      for (let ei = 0; ei < group.length; ei++) {
        const er = group[ei];
        const meshes = er.main.render_meshes;
        for (let mi = 0; mi < meshes.length; mi++) {
          const mesh = meshes[mi];
          if (!mesh.visible) continue;
          const mat = mesh.material;
          if (!mat?.visible || !mat.texture) continue;
          if (!this._can_batch_material(mat)) continue;
          if (!this._visible_to_body(mesh, er.body)) continue;
          this._candidates.push(mesh);
          this._candidate_set.add(mesh);
        }
      }
    }
    if (!this._candidates.length) {
      this._reset_collect();
      return false;
    }

    // 2. 收集同一段里其余的可见透明对象，用于保持它们与精灵的相对顺序。
    for (let gi = start; gi < end; gi++) {
      const group = groups[gi];
      for (let ei = 0; ei < group.length; ei++) {
        const body = group[ei].body;
        for (let ci = 0; ci < body.children.length; ci++) {
          if (!this._collect_extras(body.children[ci])) {
            this._reset_collect();
            return false;
          }
        }
      }
    }

    // 3. 候选精灵 → item。
    for (let i = 0; i < this._candidates.length; i++) {
      const mesh = this._candidates[i];
      const mat = mesh.material;
      this._items.push({
        obj: mesh,
        outline: mat,
        texture: mat.texture ?? null,
        z: 0,
        id: mesh.id,
        render_order: mesh.renderOrder,
      });
    }

    // 4. 计算与 Three.js 相同的透明排序深度。
    camera.updateMatrixWorld();
    this._proj_screen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    for (let i = 0; i < this._items.length; i++) {
      const item = this._items[i];
      item.z = this._sort_z(item.obj);
    }
    this._items.sort(this._sort_transparent);

    // 5. 按排序结果切成“同贴图连续段”的批次；其它透明对象单独作为一个顺序单元。
    for (let i = 0; i < this._items.length; ) {
      const first = this._items[i];
      if (first.outline && first.texture) {
        let j = i + 1;
        while (j < this._items.length) {
          const next = this._items[j];
          if (!next.outline || next.texture !== first.texture) break;
          j++;
        }
        this._units.push({
          order: this._units.length,
          start: i,
          end: j,
          texture: first.texture,
          batch: true,
        });
        i = j;
      } else {
        this._units.push({
          order: this._units.length,
          start: i,
          end: i + 1,
          texture: null,
          batch: false,
        });
        i++;
      }
    }

    const world_node = this.world_renderer.world_node;
    this._world_inv.copy(world_node.matrixWorld).invert();

    // 6. 隐藏原始精灵，按顺序单元写批次或改透明对象的 renderOrder。
    for (let i = 0; i < this._items.length; i++) {
      const item = this._items[i];
      if (!item.outline) continue;
      item.obj.visible = false;
    }

    let slot_index = 0;
    for (let ui = 0; ui < this._units.length; ui++) {
      const unit = this._units[ui];
      if (unit.batch) {
        const count = unit.end - unit.start;
        let slot = this._slots[slot_index];
        if (!slot) {
          slot = new SpriteBatchSlot(this._make_material());
          this._slots.push(slot);
        }
        this._ensure_capacity(slot, count);
        this._write_batch(slot, unit, count);
        slot.mesh.visible = true;
        slot.mesh.renderOrder = unit.order;
        slot_index++;
      } else {
        const item = this._items[unit.start];
        item.obj.renderOrder = unit.order;
      }
    }
    this.world_renderer.render_batches += slot_index;

    // 7. 露出 body 并绘制。这里和旧路径一样是一次合并 pass。
    for (let gi = start; gi < end; gi++) {
      const group = groups[gi];
      for (let ei = 0; ei < group.length; ei++) group[ei].body.visible = true;
    }
    renderer.clearDepth();
    renderer.render(scene, camera);

    // 8. 恢复原状。
    this.hide_all();
    for (let i = 0; i < this._items.length; i++) {
      const item = this._items[i];
      if (item.outline) {
        item.obj.visible = true;
      } else {
        item.obj.renderOrder = item.render_order;
      }
    }
    for (let gi = start; gi < end; gi++) {
      const group = groups[gi];
      for (let ei = 0; ei < group.length; ei++) group[ei].body.visible = false;
    }
    this._reset_collect();
    return true;
  }

  protected _reset_collect(): void {
    this._items.length = 0;
    this._units.length = 0;
    this._candidates.length = 0;
    this._candidate_set.clear();
  }

  /** 只接管实体精灵默认会用到的参数；如果带了 UI 专用特性则让该网格走旧 shader */
  protected _can_batch_material(mat: OutlineMaterial): boolean {
    if (!mat.transparent) return false;
    const u = mat.uniforms;
    if (u.cover.value !== false) return false;
    if ((u.coverStength.value as number) !== 0) return false;
    if ((u.bgAlpha.value as number) !== 0) return false;
    if ((u.fgAlpha.value as number) !== 0) return false;
    if ((u.clipEnabled.value as number) !== 0) return false;
    if (u.keepout.value !== true) return false;
    if ((u.flipY.value as number) !== 1) return false;
    if ((u.scaleX.value as number) !== 1) return false;
    if ((u.scaleY.value as number) !== 1) return false;
    if ((u.scaleZ.value as number) !== 1) return false;
    if ((u.deburrMin.value as number) !== 0.75) return false;
    if ((u.deburrMax.value as number) !== 0.95) return false;
    if ((u.deburrJudge.value as number) !== 0.75) return false;
    return true;
  }

  protected _visible_to_body(obj: Object3D, body: Object3D): boolean {
    let cur: Object3D | null = obj;
    while (cur && cur !== body) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return cur === body;
  }

  /** 递归收集非主体精灵的透明对象；遇到多材质等无法排序的情况回退旧路径 */
  protected _collect_extras(node: Object3D): boolean {
    if (!node.visible) return true;
    if (!this._candidate_set.has(node)) {
      const like = node as RenderableLike;
      if (like.isMesh || like.isLine || like.isLine2 || like.isPoints || like.isSprite) {
        const material = like.material;
        if (Array.isArray(material)) return false;
        if (material?.visible && material.transparent) {
          this._items.push({
            obj: node,
            outline: null,
            texture: null,
            z: 0,
            id: node.id,
            render_order: node.renderOrder,
          });
        }
      }
    }
    const children = node.children;
    for (let i = 0; i < children.length; i++) {
      if (!this._collect_extras(children[i])) return false;
    }
    return true;
  }

  protected _sort_z(obj: Object3D): number {
    const like = obj as RenderableLike;
    const geometry = like.geometry;
    if (like.isSprite || !geometry) {
      this._v4.setFromMatrixPosition(obj.matrixWorld);
    } else {
      if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
      const center = geometry.boundingSphere?.center;
      if (center) {
        this._v4.set(center.x, center.y, center.z, 1).applyMatrix4(obj.matrixWorld);
      } else {
        this._v4.setFromMatrixPosition(obj.matrixWorld);
      }
    }
    this._v4.applyMatrix4(this._proj_screen);
    return this._v4.z;
  }

  protected readonly _sort_transparent = (a: ISpriteItem, b: ISpriteItem): number => {
    if (a.render_order !== b.render_order) return a.render_order - b.render_order;
    if (a.z !== b.z) return b.z - a.z;
    return a.id - b.id;
  };

  protected _make_material(): ShaderMaterial {
    return new ShaderMaterial({
      uniforms: { tex: { value: undefined } },
      vertexShader: Shaders.Vertex.SpriteBatch,
      fragmentShader: Shaders.Fragment.SpriteBatch,
      transparent: true,
    });
  }

  protected _make_geometry(capacity: number): BufferGeometry {
    const geometry = this._base_geo.clone();
    const clip = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    const texScale = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    const outline = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    const params = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    const mixFlip = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    clip.setUsage(DynamicDrawUsage);
    texScale.setUsage(DynamicDrawUsage);
    outline.setUsage(DynamicDrawUsage);
    params.setUsage(DynamicDrawUsage);
    mixFlip.setUsage(DynamicDrawUsage);
    geometry.setAttribute("aClip", clip);
    geometry.setAttribute("aTexScale", texScale);
    geometry.setAttribute("aOutline", outline);
    geometry.setAttribute("aParams", params);
    geometry.setAttribute("aMixFlip", mixFlip);
    return geometry;
  }

  protected _ensure_capacity(slot: SpriteBatchSlot, need: number): void {
    if (slot.capacity >= need) return;
    let capacity = 16;
    while (capacity < need) capacity *= 2;

    if (slot.mesh) {
      slot.mesh.removeFromParent();
      slot.mesh.geometry.dispose();
      slot.mesh.dispose();
    }

    const geometry = this._make_geometry(capacity);
    const mesh = new InstancedMesh(geometry, slot.material, capacity);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.name = "EntitySpriteBatch";
    this.world_renderer.world_node.add(mesh);
    mesh.updateMatrixWorld(true);

    slot.mesh = mesh;
    slot.capacity = capacity;
    slot.clip = geometry.getAttribute("aClip") as InstancedBufferAttribute;
    slot.tex_scale = geometry.getAttribute("aTexScale") as InstancedBufferAttribute;
    slot.outline = geometry.getAttribute("aOutline") as InstancedBufferAttribute;
    slot.params = geometry.getAttribute("aParams") as InstancedBufferAttribute;
    slot.mix_flip = geometry.getAttribute("aMixFlip") as InstancedBufferAttribute;
  }

  protected _write_batch(slot: SpriteBatchSlot, unit: ISpriteUnit, count: number): void {
    const matrices = slot.mesh.instanceMatrix.array as Float32Array;
    const clips = slot.clip.array as Float32Array;
    const texScales = slot.tex_scale.array as Float32Array;
    const outlines = slot.outline.array as Float32Array;
    const params = slot.params.array as Float32Array;
    const mixFlips = slot.mix_flip.array as Float32Array;

    for (let i = 0; i < count; i++) {
      const item = this._items[unit.start + i];
      const mesh = item.obj as Mesh;
      const mat = item.outline!;
      const u = mat.uniforms;
      const o = i * 4;

      this._m4.copy(mesh.matrixWorld).premultiply(this._world_inv);
      this._m4.toArray(matrices, i * 16);

      clips[o] = u.x.value as number;
      clips[o + 1] = u.y.value as number;
      clips[o + 2] = u.w.value as number;
      clips[o + 3] = u.h.value as number;

      texScales[o] = u.tw.value as number;
      texScales[o + 1] = u.th.value as number;
      texScales[o + 2] = u.tsw.value as number;
      texScales[o + 3] = u.tsh.value as number;

      const oc = u.outlineColor.value;
      outlines[o] = oc.r;
      outlines[o + 1] = oc.g;
      outlines[o + 2] = oc.b;
      outlines[o + 3] = u.outlineAlpha.value as number;

      params[o] = u.outlineWidth.value as number;
      params[o + 1] = u.gray.value as number;
      params[o + 2] = u.opacity.value as number;
      params[o + 3] = u.mixStength.value as number;

      const mc = u.mixColor.value;
      mixFlips[o] = mc.r;
      mixFlips[o + 1] = mc.g;
      mixFlips[o + 2] = mc.b;
      mixFlips[o + 3] = u.flipX.value as number;
    }

    slot.mesh.count = count;
    slot.mesh.instanceMatrix.needsUpdate = true;
    slot.clip.needsUpdate = true;
    slot.tex_scale.needsUpdate = true;
    slot.outline.needsUpdate = true;
    slot.params.needsUpdate = true;
    slot.mix_flip.needsUpdate = true;
    slot.material.uniforms.tex.value = unit.texture;
  }
}
