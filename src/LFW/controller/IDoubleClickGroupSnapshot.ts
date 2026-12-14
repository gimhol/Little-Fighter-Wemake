import type { IDoubleClickSnapshot } from "./IDoubleClickSnapshot";
import type { IDoubleClickData } from "./IDoubleClickData";

export interface IDoubleClickGroupSnapshot {
  L: IDoubleClickSnapshot<IDoubleClickData>;
  R: IDoubleClickSnapshot<IDoubleClickData>;
  U: IDoubleClickSnapshot<IDoubleClickData>;
  D: IDoubleClickSnapshot<IDoubleClickData>;
  d: IDoubleClickSnapshot<IDoubleClickData>;
  j: IDoubleClickSnapshot<IDoubleClickData>;
  a: IDoubleClickSnapshot<IDoubleClickData>;
}
