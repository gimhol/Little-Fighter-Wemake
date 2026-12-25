import { TerrainEnum, type ITerrainInfo } from "@/LFW/defines/ITerrainInfo";
import type { IBgData } from "@/LFW/defines/IBgData";
import * as T from "../_t";
import { apply_debug_line_resolution, make_debug_line_material, sync_debug_lines_resolution } from "./debug_line";
import type { WorldRenderer } from "./WorldRenderer";

const TERRAIN_COLORS: Record<number, number> = {
  [TerrainEnum.Flat]: 0x00ff88,
  [TerrainEnum.SlopeH]: 0xff8800,
  [TerrainEnum.SlopeV]: 0x4488ff,
};

export class TerrainIndicator {
  readonly world_renderer: WorldRenderer;
  protected bg_data: Readonly<IBgData> | null = null;
  protected groups: T.Object3D[] = [];
  protected _res_w = 0;
  protected _res_h = 0;
  visible: boolean = true;

  constructor(world_renderer: WorldRenderer) {
    this.world_renderer = world_renderer;
  }

  get overlay_node() {
    return this.world_renderer.overlay_node;
  }

  private _line_material(color: number, linewidth: number): T.LineMaterial {
    const mat = make_debug_line_material({ color, linewidth });
    const w = this.world_renderer.lfw.viewport.display_w;
    const h = this.world_renderer.lfw.viewport.display_h;
    this._res_w = w;
    this._res_h = h;
    apply_debug_line_resolution(mat, w, h);
    return mat;
  }

  private _sync_resolution(): void {
    const w = this.world_renderer.lfw.viewport.display_w;
    const h = this.world_renderer.lfw.viewport.display_h;
    if (this._res_w === w && this._res_h === h) return;
    this._res_w = w;
    this._res_h = h;
    for (const g of this.groups) sync_debug_lines_resolution(g, w, h);
  }

  set_visible(v: boolean): void {
    if (this.visible === v) return;
    this.visible = v;
    if (v) this.rebuild();
    else this.clear();
  }

  clear(): void {
    for (const g of this.groups) g.removeFromParent();
    this.groups.length = 0;
  }

  rebuild(): void {
    this.clear();
    const { world } = this.world_renderer;
    const data = this.bg_data = world.bg.data;
    if (!this.visible) return;

    const { terrain } = data;
    if (!terrain?.length) return;

    for (const seg of terrain) {
      const color = TERRAIN_COLORS[seg.type] ?? 0xffffff;

      const h11 = this._y(seg, seg.x1, seg.z1);
      const h21 = this._y(seg, seg.x2, seg.z1);
      const h22 = this._y(seg, seg.x2, seg.z2);
      const h12 = this._y(seg, seg.x1, seg.z2);

      // 游戏坐标 → Three.js: (gx, gy - gz/2, gz)
      const v = [
        seg.x1, h11 - seg.z1 / 2, seg.z1,
        seg.x2, h21 - seg.z1 / 2, seg.z1,
        seg.x2, h22 - seg.z2 / 2, seg.z2,
        seg.x1, h12 - seg.z2 / 2, seg.z2,
      ];

      // 填充面：两个三角形组成四边形
      const fill_geo = new T.BufferGeometry();
      fill_geo.setAttribute("position", new T.BufferAttribute(
        new Float32Array([
          v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8],
          v[0], v[1], v[2], v[6], v[7], v[8], v[9], v[10], v[11],
        ]), 3,
      ));
      fill_geo.computeBoundingSphere();
      const fill_mat = new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
        depthTest: false,
        side: T.DoubleSide,
      });
      const fill_mesh = new T.Mesh(fill_geo, fill_mat);
      fill_mesh.frustumCulled = false;
      fill_mesh.renderOrder = 1;

      // 轮廓线
      const line_geo = new T.LineGeometry();
      line_geo.setPositions([
        v[0], v[1], v[2], v[3], v[4], v[5],
        v[3], v[4], v[5], v[6], v[7], v[8],
        v[6], v[7], v[8], v[9], v[10], v[11],
        v[9], v[10], v[11], v[0], v[1], v[2],
      ]);
      const line = new T.Line2(line_geo, this._line_material(color, 4));

      // 高度线：从四角垂直到 y=0
      const hline_geo = new T.LineGeometry();
      hline_geo.setPositions([
        v[0], v[1], v[2], seg.x1, -seg.z1 / 2, seg.z1,
        v[3], v[4], v[5], seg.x2, -seg.z1 / 2, seg.z1,
        v[6], v[7], v[8], seg.x2, -seg.z2 / 2, seg.z2,
        v[9], v[10], v[11], seg.x1, -seg.z2 / 2, seg.z2,
      ]);
      const hline = new T.Line2(hline_geo, this._line_material(0xffffff, 1));

      const group = new T.Object3D();
      group.name = `TerrainIndicator:${seg.id ?? seg.name ?? 'unnamed'}`;
      group.add(fill_mesh);
      group.add(line);
      group.add(hline);
      this.overlay_node.add(group);
      this.groups.push(group);
    }
  }

  private _y(seg: Readonly<ITerrainInfo>, x: number, z: number): number {
    return this.world_renderer.world.terrain.y(seg, x, z);
  }

  render(): void {
    const { bg } = this.world_renderer.world;
    if (bg.data !== this.bg_data) {
      this.rebuild();
    } else {
      this._sync_resolution();
    }
  }

  release(): void {
    this.clear();
    this.bg_data = null;
  }
}
