export class ScreenWakeLock {
  protected _sentinel: WakeLockSentinel | null = null;
  protected _want = false;
  protected _listening = false;

  get supported(): boolean {
    return typeof navigator !== "undefined" && !!navigator.wakeLock;
  }

  get active(): boolean {
    return !!this._sentinel && !this._sentinel.released;
  }

  async enable(): Promise<boolean> {
    this._want = true;
    this._listen();
    return this._acquire();
  }

  async disable(): Promise<void> {
    this._want = false;
    this._unlisten();
    await this._release();
  }

  /** 用户交互后重试（部分浏览器要求 user activation 才给锁） */
  retry = (): void => {
    if (this._want && !this.active) void this._acquire();
  };

  protected _listen(): void {
    if (this._listening || typeof document === "undefined") return;
    this._listening = true;
    document.addEventListener("visibilitychange", this._on_visibility);
  }

  protected _unlisten(): void {
    if (!this._listening || typeof document === "undefined") return;
    this._listening = false;
    document.removeEventListener("visibilitychange", this._on_visibility);
  }

  protected _on_visibility = (): void => {
    if (this._want && document.visibilityState === "visible") void this._acquire();
  };

  protected async _acquire(): Promise<boolean> {
    if (!this._want || !this.supported) return false;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return false;
    if (this.active) return true;
    try {
      const sentinel = await navigator.wakeLock.request("screen");
      sentinel.addEventListener("release", () => {
        if (this._sentinel === sentinel) this._sentinel = null;
      });
      this._sentinel = sentinel;
      return true;
    } catch {
      this._sentinel = null;
      return false;
    }
  }

  protected async _release(): Promise<void> {
    const sentinel = this._sentinel;
    this._sentinel = null;
    try {
      await sentinel?.release();
    } catch {
      /* 已被系统释放 */
    }
  }
}

export const screen_wake_lock = new ScreenWakeLock();
