import { UIComponent } from "./UIComponent";

export class StageTitleText extends UIComponent {
  static override readonly TAGS: string[] = ["StageTitleText"];
  private _title: string = '';

  override on_start(): void {
    super.on_start?.();
    this._title = '';
  }
  override update(dt: number): void {
    super.update?.(dt);
    const { stage } = this.world;
    const title = stage.phase?.title ?? stage.title ?? '';
    if (this._title != title) {
      this.node.set_text(this._title = title);
    }
  }
}
