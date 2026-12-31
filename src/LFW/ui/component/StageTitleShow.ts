import { Delay } from "../../animation";
import { Easing } from "../../animation/Easing";
import { Sequence } from "../../animation/Sequence";
import { UIComponent } from "./UIComponent";

export class StageTitleShow extends UIComponent {
  static override readonly TAGS: string[] = ["StageTitleShow"];
  private _title: string = '';
  private _opactiy: Sequence = new Sequence(
    new Easing(0, 1).set_duration(500),
    new Delay(1).set_duration(1500),
    new Easing(1, 0).set_duration(500),
  );
  override on_start(): void {
    super.on_start?.();
    this._title = '';
  }
  override update(dt: number): void {
    this._opactiy.update(dt);
    this.node.opacity = this._opactiy.value;
    const { stage } = this.world;
    const title = stage.is_chapter_finish ? "STAGE CLEAR!" : (this.world.stage.data.title ?? this.world.stage.bg.name ?? "")
    if (title !== this._title) {
      this.node.set_text(this._title = title);
      this._opactiy.start(false);
    }
  }
}