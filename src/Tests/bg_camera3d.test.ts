import { PerspectiveCamera, Vector3 } from "three";
import { XMLElement } from "../DittoImpl/xml/XMLElement";
import {
  BG_CAMERA3D_DEFAULT_FAR,
  BG_CAMERA3D_DEFAULT_FOV,
  BG_CAMERA3D_DEFAULT_NEAR,
  BG_CAMERA3D_DEFAULT_POSITION,
  BG_CAMERA3D_DEFAULT_TARGET,
  bg_camera3d_entity_scale,
  bg_camera3d_legacy_center,
  bg_entity_local_position,
  configure_bg_camera3d,
  configure_bg_follow_camera3d,
} from "../DittoImpl/renderer/BgCamera3D";
import { xml_2_bg_camera, xml_x_bg_camera } from "../LFW/dat_translator/xml/xml_x_bg_camera";

class FakeAttributes {
  readonly list: { name: string; value: string }[];
  constructor(values: Record<string, string>) {
    this.list = Object.entries(values).map(([name, value]) => ({ name, value }));
  }
  get length(): number { return this.list.length; }
  item(i: number): { name: string; value: string } | null { return this.list[i] ?? null; }
}
class FakeNode {
  readonly tagName: string;
  readonly attributes: FakeAttributes;
  readonly children: FakeNode[] = [];
  constructor(tag: string, values: Record<string, string> = {}) {
    this.tagName = tag;
    this.attributes = new FakeAttributes(values);
  }
  getAttribute(name: string): string | null {
    for (let i = 0; i < this.attributes.length; i++) {
      const a = this.attributes.item(i);
      if (a?.name === name) return a.value;
    }
    return null;
  }
  setAttribute(name: string, value: string): void {
    const a = this.attributes.list.find((v) => v.name === name);
    if (a) a.value = value;
    else this.attributes.list.push({ name, value });
  }
  removeAttribute(name: string): void {
    const i = this.attributes.list.findIndex((v) => v.name === name);
    if (i >= 0) this.attributes.list.splice(i, 1);
  }
}
function element(tag: string, values: Record<string, string> = {}): XMLElement {
  return new XMLElement(new FakeNode(tag, values) as unknown as Element);
}
const fakeXml = { create: (tag: string) => element(tag) };

describe("背景 3D 透视相机配置", () => {
  test("XML 解析并序列化 perspective 相机参数", () => {
    const info = xml_2_bg_camera(element("camera", {
      type: "perspective",
      fov: "64",
      near: "0.1",
      far: "900",
      position: "0,27,31",
      target: "0,5,-12",
      entity_scale: "0.08",
    }));
    expect(info).toEqual({
      type: "perspective",
      fov: 64,
      near: 0.1,
      far: 900,
      position: [0, 27, 31],
      target: [0, 5, -12],
      entity_scale: 0.08,
    });
    const out = xml_x_bg_camera(fakeXml as never, info, "camera");
    expect(xml_2_bg_camera(out)).toEqual(info);
  });

  test("缺省属性回退为 perspective 默认值", () => {
    expect(xml_2_bg_camera(element("camera"))).toEqual({ type: "perspective" });
  });

  test("XML 保留跟随相机参数", () => {
    const info = xml_2_bg_camera(element("camera", {
      type: "perspective",
      fov: "64",
      position: "0,6.430781,24",
      target: "0,0,0",
      follow: "1",
      follow_max_z: "34",
      entity_scale: "0.08",
    }));
    expect(info.follow).toBe(true);
    expect(info.follow_max_z).toBe(34);
    const out = xml_x_bg_camera(fakeXml as never, info, "camera");
    expect(xml_2_bg_camera(out)).toEqual(info);
  });

  test("使用真实透视相机对准目标，不再应用旧版 y-z/2 投影", () => {
    const cam = new PerspectiveCamera();
    configure_bg_camera3d(cam, {
      type: "perspective", fov: 64, near: 0.1, far: 900,
      position: [0, 27, 31], target: [0, 5, -12],
    }, 807 / 450);
    expect(cam.isPerspectiveCamera).toBe(true);
    expect(cam.fov).toBe(64);
    expect(cam.near).toBe(0.1);
    expect(cam.far).toBe(900);
    expect(cam.aspect).toBeCloseTo(807 / 450, 8);
    expect(cam.position.toArray()).toEqual([0, 27, 31]);
    const expectedDir = new Vector3(0, 5, -12).sub(new Vector3(0, 27, 31)).normalize();
    const actualDir = cam.getWorldDirection(new Vector3());
    expect(actualDir.distanceTo(expectedDir)).toBeLessThan(1e-6);
    // Projection matrix must be finite and perspective (different scales on Z terms).
    expect(cam.projectionMatrix.elements.every(Number.isFinite)).toBe(true);
    expect(cam.projectionMatrix.elements[15]).toBe(0);
  });

  test("非法参数回退到安全默认值", () => {
    const cam = new PerspectiveCamera();
    configure_bg_camera3d(cam, {
      fov: 0, near: -1, far: -5,
      position: [0, 0] as unknown as [number, number, number],
      target: [NaN, 0, 0],
    }, -2);
    expect(cam.fov).toBe(BG_CAMERA3D_DEFAULT_FOV);
    expect(cam.near).toBe(BG_CAMERA3D_DEFAULT_NEAR);
    expect(cam.far).toBe(BG_CAMERA3D_DEFAULT_FAR);
    expect(cam.aspect).toBe(1);
    expect(cam.position.toArray()).toEqual([...BG_CAMERA3D_DEFAULT_POSITION]);
    const dir = cam.getWorldDirection(new Vector3());
    const expected = new Vector3(...BG_CAMERA3D_DEFAULT_TARGET).sub(new Vector3(...BG_CAMERA3D_DEFAULT_POSITION)).normalize();
    expect(dir.distanceTo(expected)).toBeLessThan(1e-6);
  });

  test("3D 相机启用时逻辑坐标保持一致，渲染时位置与尺寸统一乘 entity_scale", () => {
    // Gameplay x/y/z remains in the same logical units as hitboxes, speeds and gravity.
    expect(bg_entity_local_position(12.5, 2.4, -8, true, 0.024)).toEqual([12.5, 2.4, -8]);
    const world = bg_entity_local_position(12.5, 2.4, -8, true, 0.024).map((v) => v * 0.024);
    expect(world[0]).toBeCloseTo(0.3, 10);
    expect(world[1]).toBeCloseTo(0.0576, 10);
    expect(world[2]).toBeCloseTo(-0.192, 10);
    expect(79 * 0.024).toBeCloseTo(1.896, 10);
    // Legacy path remains untouched.
    expect(bg_entity_local_position(12.5, 2.4, -8, false, 1)).toEqual([12.5, 6.4, -8]);
    expect(bg_camera3d_entity_scale(undefined)).toBe(1);
    expect(bg_camera3d_entity_scale({ entity_scale: 0.024 })).toBe(0.024);
    expect(bg_camera3d_entity_scale({ entity_scale: 0 })).toBe(1);
  });

  test("透视跟随读取旧相机视口中心与 demo 目标坐标", () => {
    expect(bg_camera3d_legacy_center(789.5, 911, -215, 450)).toEqual([1245, -20]);
    expect(bg_camera3d_legacy_center(300, 911, 100, 450)).toEqual([755.5, -650]);
  });

  test("跟随相机围绕角色平均点取景并保持20度俯角", () => {
    const info = {
      type: "perspective" as const,
      fov: 64,
      near: 0.1,
      far: 900,
      position: [0, 5.823524, 16] as [number, number, number],
      target: [0, 0, 0] as [number, number, number],
      follow: true,
      follow_max_z: 40,
    };
    const cam = new PerspectiveCamera();
    configure_bg_follow_camera3d(cam, info, 807 / 450, [-9.3, 0, -1.88], { x: 5.4, z: 10 });
    expect(cam.position.x).toBeCloseTo(-9.3, 8);
    expect(cam.position.z).toBeCloseTo(14.12, 8);
    expect(cam.position.y).toBeCloseTo(5.823524, 5);
    const direction = cam.getWorldDirection(new Vector3());
    expect(direction.x).toBeCloseTo(0, 8);
    expect(Math.asin(-direction.y) * 180 / Math.PI).toBeCloseTo(20, 5);

    configure_bg_follow_camera3d(cam, info, 807 / 450, [0, 0, -20], { x: 0, z: 60 });
    expect(cam.position.z - (-20)).toBeCloseTo(40, 8);
    expect(cam.position.y).toBeCloseTo(40 * Math.tan(20 * Math.PI / 180), 5);
    expect(Math.asin(-cam.getWorldDirection(new Vector3()).y) * 180 / Math.PI).toBeCloseTo(20, 5);

    configure_bg_follow_camera3d(cam, info, 807 / 450, [5, 0, 24], { x: 0, z: 0 });
    expect(cam.position.x).toBeCloseTo(5, 8);
    expect(cam.position.z).toBeCloseTo(40, 8);
    expect(cam.position.y).toBeCloseTo(16 * Math.tan(20 * Math.PI / 180), 5);
    expect(Math.asin(-cam.getWorldDirection(new Vector3()).y) * 180 / Math.PI).toBeCloseTo(20, 5);
  });
});
