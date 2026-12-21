import type { BaseController } from "../../controller/BaseController";
import { is_human_ctrl } from "../../entity/type_check";
import type { ILFWCallback } from "../../ILFWCallback";
import type { UINode } from "../UINode";
import { StorySaveLogic } from "./StorySaveLogic";
import { UIComponent } from "./UIComponent";

interface IPauseInput {
  ctrl: BaseController;
  disabled: boolean;
}

export class StoryPauseLogic extends UIComponent {
  static override readonly TAGS: string[] = ["StoryPauseLogic"];
  protected _menu?: UINode | null;
  protected _ending?: UINode | null;
  protected _resume?: UINode | null;
  protected _status?: UINode | null;
  protected _was_paused = false;
  protected _busy = false;
  protected _resume_pending = false;
  protected _inputs: IPauseInput[] = [];
  protected _callbacks: ILFWCallback = {
    on_broadcast: (message) => {
      if (this.lfw.ui !== this.node) return;
      if (this._busy || this._resume_pending) return;
      if (!this.world.paused) return;
      if (message === "story_pause_resume") this.resume();
      else if (message === "story_pause_exit") void this.exit_to_title();
    },
  };

  override on_start(): void {
    super.on_start?.();
    this._menu = this.node.search_node("story_pause_menu");
    this._ending = this.node.search_node("story_ending_menu");
    this._resume = this.node.search_node("btn_story_pause_resume");
    this._status = this.node.search_node("story_pause_status");
    this.lfw.callbacks.add(this._callbacks);
  }

  override on_stop(): void {
    this.lfw.callbacks.del(this._callbacks);
    this._restore_inputs();
    super.on_stop?.();
  }

  override update(_dt: number): void {
    if (this._resume_pending) {
      this._resume_pending = false;
      this.finish_resume();
      return;
    }
    const paused = this.world.paused && !this._ending?.visible;
    if (paused === this._was_paused) return;
    this._was_paused = paused;
    this._menu?.set_visible(paused);
    if (paused) {
      this._busy = false;
      this._capture_inputs();
      this._status?.set_i18n("story.pause.hint");
      if (this._resume) this._resume.focused = true;
    } else {
      this._clear_menu_focus();
      this._restore_inputs();
    }
  }

  protected _capture_inputs(): void {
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

  protected _restore_inputs(): void {
    for (const item of this._inputs) {
      item.ctrl.queue.length = 0;
      item.ctrl.keys.reset();
      item.ctrl.disabled = item.disabled;
    }
    this._inputs = [];
  }

  protected _clear_menu_focus(): void {
    const menu = this._menu;
    if (!menu) return;
    const focused = this.node.focused_node;
    if (focused && menu.contains(focused)) this.node.focused_node = undefined;
  }

  protected resume(): void {
    if (!this.world.paused) return;
    this._resume_pending = true;
  }

  protected finish_resume(): void {
    this._restore_inputs();
    this._clear_menu_focus();
    this._menu?.set_visible(false);
    this._was_paused = false;
    this._busy = false;
    this.world.paused = false;
  }

  protected async exit_to_title(): Promise<void> {
    this._busy = true;
    this._status?.set_i18n("story.pause.saving");
    const save = this.node.search_component(StorySaveLogic);
    let saved = false;
    if (save) {
      try {
        saved = await save.save_now();
      } catch (e) {
        saved = false;
      }
    }
    if (!saved) {
      this._busy = false;
      if (this.lfw.ui === this.node) this._status?.set_i18n("story.pause.save_failed");
      return;
    }
    if (this.lfw.ui !== this.node) {
      this._busy = false;
      return;
    }
    this.return_to_title();
  }

  protected return_to_title(): void {
    this._restore_inputs();
    this._clear_menu_focus();
    this._menu?.set_visible(false);
    this._was_paused = false;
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
