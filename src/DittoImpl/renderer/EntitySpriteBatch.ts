import type { BufferGeometry, Camera, Material, Mesh, Object3D, Scene, Texture, WebGLRenderer } from "../_t";
import { DynamicDrawUsage, InstancedInterleavedBuffer, InstancedMesh, InterleavedBufferAttribute, Matrix4, ShaderMaterial, Vector4 } from "../_t";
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

const INSTANCE_STRIDE = 36;

class SpriteBatchSlot {
  readonly material: ShaderMaterial;
  mesh!: InstancedMesh;
  capacity: number = 0;
  /** 变换矩阵和所有每实例属性打包在一个交错缓冲里，每批只上传一次 */
  data!: InstancedInterleavedBuffer;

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
    const depth_write = !this.world_renderer.is_3d_camera;
    for (let i = 0; i < this._slots.length; i++) {
      const slot = this._slots[i];
      if (!slot.mesh) continue;
      const material = slot.mesh.material;
      if (Array.isArray(material)) {
        for (let j = 0; j < material.length; j++) material[j].depthWrite = depth_write;
      } else {
        material.depthWrite = depth_write;
      }
    }
    if (!this.world_renderer.is_3d_camera) renderer.clearDepth();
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

  protected _make_geometry(capacity: number): { geometry: BufferGeometry; data: InstancedInterleavedBuffer } {
    const geometry = this._base_geo.clone();
    const data = new InstancedInterleavedBuffer(new Float32Array(capacity * INSTANCE_STRIDE), INSTANCE_STRIDE, 1);
    data.setUsage(DynamicDrawUsage);
    geometry.setAttribute("aM0", new InterleavedBufferAttribute(data, 4, 0));
    geometry.setAttribute("aM1", new InterleavedBufferAttribute(data, 4, 4));
    geometry.setAttribute("aM2", new InterleavedBufferAttribute(data, 4, 8));
    geometry.setAttribute("aM3", new InterleavedBufferAttribute(data, 4, 12));
    geometry.setAttribute("aClip", new InterleavedBufferAttribute(data, 4, 16));
    geometry.setAttribute("aTexScale", new InterleavedBufferAttribute(data, 4, 20));
    geometry.setAttribute("aOutline", new InterleavedBufferAttribute(data, 4, 24));
    geometry.setAttribute("aParams", new InterleavedBufferAttribute(data, 4, 28));
    geometry.setAttribute("aMixFlip", new InterleavedBufferAttribute(data, 4, 32));
    return { geometry, data };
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

    const { geometry, data } = this._make_geometry(capacity);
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
    slot.data = data;
  }

  protected _write_batch(slot: SpriteBatchSlot, unit: ISpriteUnit, count: number): void {
    const data = slot.data.array as Float32Array;

    for (let i = 0; i < count; i++) {
      const item = this._items[unit.start + i];
      const mesh = item.obj as Mesh;
      const mat = item.outline!;
      const u = mat.uniforms;
      const o = i * INSTANCE_STRIDE;

      this._m4.copy(mesh.matrixWorld).premultiply(this._world_inv);
      this._m4.toArray(data, o);

      data[o + 16] = u.x.value as number;
      data[o + 17] = u.y.value as number;
      data[o + 18] = u.w.value as number;
      data[o + 19] = u.h.value as number;

      data[o + 20] = u.tw.value as number;
      data[o + 21] = u.th.value as number;
      data[o + 22] = u.tsw.value as number;
      data[o + 23] = u.tsh.value as number;

      const oc = u.outlineColor.value;
      data[o + 24] = oc.r;
      data[o + 25] = oc.g;
      data[o + 26] = oc.b;
      data[o + 27] = u.outlineAlpha.value as number;

      data[o + 28] = u.outlineWidth.value as number;
      data[o + 29] = u.gray.value as number;
      data[o + 30] = u.opacity.value as number;
      data[o + 31] = u.mixStength.value as number;

      const mc = u.mixColor.value;
      data[o + 32] = mc.r;
      data[o + 33] = mc.g;
      data[o + 34] = mc.b;
      data[o + 35] = u.flipX.value as number;
    }

    slot.mesh.count = count;
    slot.data.clearUpdateRanges();
    slot.data.addUpdateRange(0, count * INSTANCE_STRIDE);
    slot.data.needsUpdate = true;
    slot.material.uniforms.tex.value = unit.texture;
  }
}
