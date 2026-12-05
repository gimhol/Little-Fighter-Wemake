import { Ditto } from "../ditto";
export interface IDebugging {
  id?: string;
  __debugging?: boolean;
  debug(func: string, ...args: unknown[]): void
  warn(func: string, ...args: unknown[]): void
  log(func: string, ...args: unknown[]): void
}
export function make_debugging(obj: IDebugging) {
  const cls = Object.getPrototypeOf(obj).constructor;
  obj.debug = (func: string, ...args: unknown[]) => {
    if (!obj.__debugging) return;
    const { id } = obj;
    if (id)
      Ditto.debug(`[D]<${id}>[${cls.TAG}::${func}]`, ...args)
    else
      Ditto.debug(`[D][${cls.TAG}::${func}]`, ...args);
  };
  obj.warn = (func: string, ...args: unknown[]) => {
    const { id } = obj;
    if (id)
      Ditto.warn(`[W]<${id}>[${cls.TAG}::${func}]`, ...args)
    else
      Ditto.warn(`[W][${cls.TAG}::${func}]`, ...args);
  };
  obj.log = (func: string, ...args: unknown[]) => {
    const { id } = obj;
    if (id)
      Ditto.Log(`[I]<${id}>[${cls.TAG}::${func}]`, ...args)
    else
      Ditto.Log(`[I][${cls.TAG}::${func}]`, ...args);
  };
}
