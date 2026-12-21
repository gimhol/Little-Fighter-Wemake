import type { ILFWCallback } from "../../ILFWCallback";
import type { UINode } from "../UINode";
import { story_save_slot_title } from "./StorySaveText";
import { UIComponent } from "./UIComponent";

export class StorySaveMenuLogic extends UIComponent {
  static override readonly TAGS: string[] = ["StorySaveMenuLogic"];
  protected _btn_new?: UINode | null;
  protected _btn_continue?: UINode | null;
  protected _latest_text?: UINode | null;
  protected _busy = false;
  protected _callbacks: ILFWCallback = {
    on_broadcast: (message) => {
      if (this.lfw.ui !== this.node) return;
      switch (message) {
        case "story_save_new":
          this.open_slots("new");
          break;
        case "story_save_load":
          this.open_slots("load");
          break;
        case "story_save_continue":
          void this.continue_game();
          break;
      }
    },
  };

  override on_start(): void {
    super.on_start?.();
    this._btn_new = this.node.search_node("btn_story_save_new");
    this._btn_continue = this.node.search_node("btn_story_save_continue");
    this._latest_text = this.node.search_node("story_save_latest");
    this.lfw.callbacks.add(this._callbacks);
  }

  override on_resume(): void {
    super.on_resume?.();
    this._busy = false;
    void this.refresh();
  }

  override on_stop(): void {
    this.lfw.callbacks.del(this._callbacks);
    super.on_stop?.();
  }

  protected open_slots(mode: "new" | "load"): void {
    if (this._busy) return;
    this.lfw.story_saves.slot_mode = mode;
    this.node.layer?.push({ id: "story_save_slots_page" });
  }

  protected async refresh(): Promise<void> {
    const latest = await this.lfw.story_saves.latest();
    if (this.lfw.ui !== this.node) return;
    const can_continue = !!latest;
    this._btn_continue?.set_disabled(!can_continue);
    this._btn_continue?.set_opacity(can_continue ? 1 : 0.45);
    this._latest_text?.set_text(
      can_continue && latest
        ? this.lfw.t("story.save.latest", story_save_slot_title(this.lfw, latest))
        : this.lfw.t("story.save.no_save")
    );
    if (!this.node.focused_node) {
      const target = can_continue ? this._btn_continue : this._btn_new;
      if (target && !target.disabled) target.focused = true;
    }
  }

  protected async continue_game(): Promise<void> {
    if (this._busy) return;
    this._busy = true;
    const latest = await this.lfw.story_saves.latest();
    if (this.lfw.ui !== this.node) return;
    if (!latest) {
      this._busy = false;
      await this.refresh();
      return;
    }
    this._latest_text?.set_text(this.lfw.t("story.save.loading"));
    const loaded = await this.lfw.story_saves.resume(latest.slot);
    if (!loaded) {
      this._busy = false;
      if (this.lfw.ui === this.node) {
        this._latest_text?.set_text(this.lfw.t("story.save.load_failed"));
      }
      return;
    }
    this._busy = false;
  }
}
