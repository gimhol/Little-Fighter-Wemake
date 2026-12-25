import type { World } from "../World";
import type { IBgData, IBgLayerInfo } from "../defines";
import { round } from "../utils";
import { Layer } from "./Layer";

export class Background {
  readonly world: World;

  public layers: Layer[] = [];
  public data: Readonly<IBgData>;
  public zoom_x: number = 1;
  public zoom_y: number = 1;
  public zoom_z: number = 1;
  public name: string = '';
  public id: string = '';
  public left: number = 0;
  public right: number = 0;
  public near: number = 0;
  public far: number = 0;
  public height: number = 0;
  public width: number = 0;
  public content_left: number | null = null;
  public content_right: number | null = null;
  public depth: number = 0;
  public mid_x: number = 0;
  public mid_z: number = 0;
  private _update_times = 0;

  constructor(world: World, data: Readonly<IBgData>) {
    this.world = world;
    this.data = data;
    this.reset(data);
  }
  
  reset(data: Readonly<IBgData>) {
    this._update_times = 0;
    this.data = data;
    this.content_left = null;
    this.content_right = null;
    this.id = this.data.id
    const info = this.data.base
    this.name = info.name ?? this.id;
    this.left = info.left ?? 0;
    this.right = info.right ?? 0;
    this.near = info.near ?? 0;
    this.far = info.far ?? 0;
    this.width = this.right - this.left;
    this.depth = this.near - this.far;
    this.height = info.height ?? 0;
    this.mid_x = round((this.right + this.left) / 2);
    this.mid_z = round((this.far + this.near) / 2);
    this.zoom_x = info.zoom_x ?? 1;
    this.zoom_y = info.zoom_y ?? 1;
    this.zoom_z = info.zoom_z ?? 1;

    this.flat_layer_infos();

    for (let i = 0; i < this._layer_infos.length; i++) {
      const info = this._layer_infos[i];
      const layer = this.layers[i];
      if (layer) 
        layer.reset(info);
      else 
        this.layers.push(new Layer(this, info))
    }
    this.layers.length = this._layer_infos.length
  }

  private _layer_infos: IBgLayerInfo[] = []
  private flat_layer_infos(): void {
    this._layer_infos.length = 0;
    const { layers } = this.data;
    if (!layers?.length) return;

    for (let i = 0; i < layers.length; i++) {
      const info = layers[i];
      const { loop = 0 } = info;
      if (loop <= 0) {
        info.layer_index = i;
        this._layer_infos.push(info);
        continue;
      }
      let { x } = info;
      const right = this.width + loop;
      let loop_index = 0;
      for (x -= loop; x < right; x += loop) {
        this._layer_infos.push({ ...info, layer_index: i, loop_index, x });
        loop_index++;
      }
    }
  }

  update() {
    this._update_times++;
    for (const layer of this.layers)
      layer.update(this._update_times);
  }

  dispose() {
    this.layers.length = 0;
    this._layer_infos.length = 0;
    this._update_times = 0;
    this.content_left = null;
    this.content_right = null;
  }
}
