/* eslint-disable @typescript-eslint/no-explicit-any */
import { __Pointings } from "../DittoImpl/Pointings";
import { Viewport } from "../LFW/Viewport";

describe("__Pointings", () => {
  test("指针事件换算使用当前 viewport，不缓存旧尺寸", () => {
    const viewport = new Viewport().set_logical_size(800, 450);
    const pointings = new __Pointings({ viewport } as any);
    const wheel = () => ({
      type: "wheel",
      clientX: 0,
      clientY: 0,
      deltaX: 0,
      deltaY: 2,
      deltaMode: 2,
      offsetX: 0,
      offsetY: 0,
      button: 0,
    }) as any;

    const event1 = (pointings as any)._event(wheel());
    expect(event1.delta_y).toBe(900);

    viewport.set_logical_size(1200, 600);
    const event2 = (pointings as any)._event(wheel());
    expect(event2.delta_y).toBe(1200);
  });
});
