import type { BaseController } from "../../controller/BaseController";
import { is_human_ctrl } from "../../entity/type_check";
import type { ILFWCallback } from "../../ILFWCallback";
import type { UINode } from "../UINode";
import { StorySaveLogic } from "./StorySaveLogic";
import { UIComponent } from "./UIComponent";

interface IEndingInput {
  ctrl: BaseController;
  disabled: boolean;
}

export class StoryEndingLogic extends UIComponent {
  static override readonly TAGS: string[] = ["StoryEndingLogic"];
  protected _menu?: UINode | null;
  protected _title_button?: UINode | null;
  protected _shown = false;
  protected _busy = false;
  protected _inputs: IEndingInput[] = [];
  protected _callbacks: ILFWCallback = {
    on_broadcast: (message) => {
      if (this.lfw.ui !== this.node) return;
      if (this._busy) return;
      if (message === "story_ending_title") void this.return_to_title();
      else if (message === "story_ending_explore") this.continue_exploring();
    },
  };

  override on_start(): void {
    super.on_start?.();
    this._menu = this.node.search_node("story_ending_menu");
    this._title_button = this.node.search_node("btn_story_ending_title");
    this.lfw.callbacks.add(this._callbacks);
  }

  override on_stop(): void {
    this.lfw.callbacks.del(this._callbacks);
    this.restore_inputs();
    super.on_stop?.();
  }

  override update(_dt: number): void {
    if (this._shown) return;
    if (this.world.paused) return;
    const stage = this.world.stage;
    if (stage.data.next !== "end" || !stage.is_chapter_finish) return;
    this.show();
  }

  protected show(): void {
    this._shown = true;
    this.capture_inputs();
    this._menu?.set_visible(true);
    if (this._title_button) this._title_button.focused = true;
    void this.save_now();
  }

  protected capture_inputs(): void {
    this._inputs = [];
    for (const puppet of this.world.puppets.values()) {
      const ctrl = puppet?.ctrl;
      if (!ctrl || !is_human_ctrl(ctrl)) continue;
      this._inputs.push({ ctrl, disabled: ctrl.disabled });
      ctrl.disabled = true;
      ctrl.queue.length = 0;
      ctrl.keys.reset();
    }
  }

  protected restore_inputs(): void {
    for (const item of this._inputs) {
      item.ctrl.queue.length = 0;
      item.ctrl.keys.reset();
      item.ctrl.disabled = item.disabled;
    }
    this._inputs = [];
  }

  protected clear_focus(): void {
    const menu = this._menu;
    if (!menu) return;
    const focused = this.node.focused_node;
    if (focused && menu.contains(focused)) this.node.focused_node = undefined;
  }

  protected async save_now(): Promise<boolean> {
    const save = this.node.search_component(StorySaveLogic);
    if (!save) return false;
    try {
      return await save.save_now();
    } catch (e) {
      return false;
    }
  }

  protected continue_exploring(): void {
    this._menu?.set_visible(false);
    this.clear_focus();
    this.restore_inputs();
    this.world.paused = false;
  }

  protected async return_to_title(): Promise<void> {
    this._busy = true;
    await this.save_now();
    if (this.lfw.ui !== this.node) {
      this._busy = false;
      return;
    }
    this.leave_to_title();
  }

  protected leave_to_title(): void {
    this.restore_inputs();
    this.clear_focus();
    this._menu?.set_visible(false);
    this.world.paused = false;
    const layer = this.node.layer;
    if (!layer) return;
    const has_target = layer.pages.some((v) => v.id === "story_save_menu_page" || v.id === "main_page");
    if (has_target) {
      layer.pop({
        min_pages: 1,
        until: (v) => v.id === "story_save_menu_page" || v.id === "main_page",
      });
    } else {
      layer.set({ id: "main_page" });
    }
  }
}
