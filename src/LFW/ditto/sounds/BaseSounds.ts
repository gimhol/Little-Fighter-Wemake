import { Callbacks } from "../../base/Callbacks";
import type { NoEmitCallbacks } from "../../base/NoEmitCallbacks";
import type { LFW } from "../../LFW";
import type { ISounds } from "./ISounds";
import type { ISoundsCallback } from "./ISoundsCallback";

export class BaseSounds implements ISounds {
  readonly lfw: LFW;
  private _origins: { [x in string]?: string } = {};
  get is_random(): boolean { return false };
  set is_random(v: boolean) { };
  constructor(lfw: LFW) {
    this.lfw = lfw;
  }
  protected _callbacks = new Callbacks<ISoundsCallback>();
  get callbacks(): NoEmitCallbacks<ISoundsCallback> {
    return this._callbacks;
  }
  bgm_volume(): number {
    return 0;
  }
  set_bgm_volume(v: number): void { void v; }
  sound_volume(): number {
    return 0;
  }
  set_sound_volume(v: number): void { void v; }
  bgm_muted(): boolean {
    return true;
  }
  set_bgm_muted(v: boolean): void { void v; }
  sound_muted(): boolean {
    return true;
  }
  set_sound_muted(v: boolean): void { void v; }
  muted(): boolean {
    return true;
  }
  set_muted(v: boolean): void { void v; }
  volume(): number {
    return 0;
  }
  set_volume(v: number): void { void v; }

  has(name: string): boolean {
    void name;
    return false;
  }
  stop_bgm(): void { }
  bgm(): string | null {
    return null;
  }
  play_bgm(name: string): () => void {
    void name;
    return () => void 0;
  }
  load(name: string, src: string): Promise<unknown> {
    void name;
    void src;
    return Promise.reject(new Error(BaseSounds.name));
  }
  play(name: string, x?: number, y?: number, z?: number): string {
    void name;
    void x;
    void y;
    void z;
    return "";
  }
  stop(id: string): void {
    void id;
  }
  dispose(): void {
    this._callbacks.clear()
  }
  async play_with_load(
    src: string,
    x?: number,
    y?: number,
    z?: number,
  ): Promise<string> {


    do {
      if (!this.has(src)) {
        // 不存在，加载便是
        await this.load(src, src);
        break;
      }
      const { file, origin } = this.lfw.zips.find([src], false).at(0) || {}
      
      // 非本地存在资源，说明来自网络，不必重载
      // 判断是否来源是否产生了变化
      if (!file || !origin || this.get_origin(src) === origin) break;

      // 可能后面又有新数据包加载覆盖了，重新加载之
      this.unload(src)

      await this.load(src, src);
    // eslint-disable-next-line no-constant-condition
    } while (0)
      
    return this.play(src, x, y, z);
  }

  play_preset(t: string, x?: number, y?: number, z?: number): void {
    switch (t) {
      case "cancel":
      case "end":
      case "join":
      case "ok":
      case "pass":
        this.play_with_load(`data/m_${t}.wav.mp3`, x, y, z);
        break;
      default:
        this.play_with_load(t, x, y, z);
        break;
    }
  }
  set_origin(name: string, origin: string): void {
    this._origins[name] = origin;
  }
  get_origin(name: string): string | undefined {
    return this._origins[name];
  }
  unload(name: string): void {
    void name;
  }
}
