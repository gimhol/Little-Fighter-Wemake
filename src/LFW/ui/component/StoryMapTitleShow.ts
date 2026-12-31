import { Delay, Easing, Sequence } from "../../animation";
import type { Stage } from "../../stage/Stage";
import { UIComponent } from "./UIComponent";

export class StoryMapTitleShow extends UIComponent {
  static override readonly TAGS: string[] = ["StoryMapTitleShow"];
  private _opacity: Sequence = new Sequence(
    new Easing(0, 1).set_duration(500),
    new Delay(1).set_duration(1500),
    new Easing(1, 0).set_duration(500),
  );

  on_stage_change(stage: Stage): void {
    if (this.lfw.story_progress.get_phase(stage.id) !== undefined) {
      this._opacity.end().calc();
      this.node.set_text('');
      this.node.set_opacity(0);
      return;
    }
    this.node.set_i18n(stage.data.title ?? stage.bg.name ?? "");
    this._opacity.start(false);
  }

  override on_start(): void {
    super.on_start?.();
    this.world.callbacks.add(this);
    this.on_stage_change(this.world.stage);
  }

  override on_stop(): void {
    super.on_stop?.();
    this.world.callbacks.del(this);
  }

  override update(dt: number): void {
    this._opacity.update(dt);
    this.node.opacity = this._opacity.value;
  }
}
