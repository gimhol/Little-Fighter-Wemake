import type { ILFWCallback } from "../../ILFWCallback";
import { STORY_SAVE_SLOT_COUNT } from "../../StorySaveManager";
import type { UINode } from "../UINode";
import { LabelButton } from "./LabelButton";
import { story_save_slot_label } from "./StorySaveText";
import { UIComponent } from "./UIComponent";

export class StorySaveSlotsLogic extends UIComponent {
  static override readonly TAGS: string[] = ["StorySaveSlotsLogic"];
  protected _title?: UINode | null;
  protected _hint?: UINode | null;
  protected _back?: UINode | null;
  protected _slots: UINode[] = [];
  protected _labels: (LabelButton | undefined)[] = [];
  protected _busy = false;
  protected _callbacks: ILFWCallback = {
    on_broadcast: (message) => {
      if (this.lfw.ui !== this.node) return;
      if (this._busy) return;
      if (!message.startsWith("story_save_slot_")) return;
      const slot = Number(message.substring("story_save_slot_".length));
      if (!Number.isInteger(slot) || slot < 0 || slot >= STORY_SAVE_SLOT_COUNT) return;
      if (this.lfw.story_saves.slot_mode === "new") {
        this.lfw.story_saves.prepare_new(slot);
        this.node.layer?.push({ id: "story_mode_prepare_page" });
        return;
      }
      void this.load_slot(slot);
    },
  };

  override on_start(): void {
    super.on_start?.();
    this._title = this.node.search_node("story_save_slots_title");
    this._hint = this.node.search_node("story_save_slots_hint");
    this._back = this.node.search_node("btn_story_save_slots_back");
    this._slots = [];
    this._labels = [];
    for (let i = 0; i < STORY_SAVE_SLOT_COUNT; i++) {
      const node = this.node.search_node(`story_save_slot_${i}`);
      if (!node) continue;
      this._slots[i] = node;
      this._labels[i] = node.search_component(LabelButton);
    }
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

  protected async refresh(): Promise<void> {
    this._busy = true;
    const mode = this.lfw.story_saves.slot_mode;
    const saves = await this.lfw.story_saves.load_all();
    if (this.lfw.ui !== this.node) {
      this._busy = false;
      return;
    }
    this._title?.set_text(mode === "new" ? "story.save.new_title" : "story.save.load_title");
    this._hint?.set_text(mode === "new" ? "story.save.new_hint" : "story.save.load_hint");
    for (let i = 0; i < STORY_SAVE_SLOT_COUNT; i++) {
      const node = this._slots[i];
      if (!node) continue;
      const save = saves[i];
      this._labels[i]?.set_text(story_save_slot_label(this.lfw, i, save, mode));
      node.set_opacity(mode === "load" && !save ? 0.45 : 1);
    }
    // FIXME: WTF ?? -Gim
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    if (this.lfw.ui !== this.node) {
      this._busy = false;
      return;
    }
    for (let i = 0; i < STORY_SAVE_SLOT_COUNT; i++) {
      const node = this._slots[i];
      if (!node) continue;
      node.set_disabled(mode === "load" && !saves[i]);
    }
    const focused = this.node.focused_node;
    if (!focused || focused.disabled) {
      const target = this._slots.find((v) => v && !v.disabled) ?? this._back;
      if (target && !target.disabled) target.focused = true;
    }
    this._busy = false;
  }

  protected async load_slot(slot: number): Promise<void> {
    if (this._busy) return;
    this._busy = true;
    this._hint?.set_text("story.save.loading");
    const loaded = await this.lfw.story_saves.resume(slot);
    if (!loaded) {
      this._busy = false;
      if (this.lfw.ui === this.node) {
        this._hint?.set_text("story.save.load_failed");
      }
      return;
    }
    this._busy = false;
  }
}
