import type { ByteReader } from "../utils/ByteReader";
import type { ByteWriter } from "../utils/ByteWriter";

export interface IValBagState {
  cur: number[];
  taken: number | undefined;
}

export class ValBagStore {
  private readonly states = new Map<object, IValBagState>();

  get(key: object): IValBagState {
    let state = this.states.get(key);
    if (!state) {
      state = { cur: [], taken: void 0 };
      this.states.set(key, state);
    }
    return state;
  }

  write(w: ByteWriter): void {
    w.u32(this.states.size);
    for (const state of this.states.values()) {
      w.u32(state.cur.length);
      for (const value of state.cur) w.f64(value);
      if (state.taken === void 0) {
        w.bool(false);
      } else {
        w.bool(true);
        w.f64(state.taken);
      }
    }
  }

  read(r: ByteReader): void {
    const states = Array.from(this.states.values());
    const n = r.u32();
    for (let i = 0; i < n; i++) {
      const state = states[i];
      const cur_n = r.u32();
      const cur: number[] | undefined = state ? new Array(cur_n) : void 0;
      for (let j = 0; j < cur_n; j++) {
        const value = r.f64();
        if (cur) cur[j] = value;
      }
      const taken = r.bool() ? r.f64() : void 0;
      if (state && cur) {
        state.cur = cur;
        state.taken = taken;
      }
    }
    for (let i = n; i < states.length; i++) {
      states[i].cur = [];
      states[i].taken = void 0;
    }
  }
}
