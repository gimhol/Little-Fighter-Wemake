/* eslint-disable @typescript-eslint/no-explicit-any */
import { Vector2 } from 'three';
import { Ditto } from '../LFW/ditto/Instance';
import { Camera } from '../LFW/Camera';
import { Defines } from '../LFW/defines/defines';

jest.mock('../LFW', () => ({
  Ditto: jest.requireActual('../LFW/ditto/Instance').Ditto,
}));

function make_world(over: any = {}): any {
  return {
    view_w: 800,
    view_h: 450,
    dataset: { atom_time: 1 },
    bg: {
      zoom_x: 1,
      zoom_y: 1,
      height: 450,
      content_left: null,
      content_right: null,
      data: { dataset: {} },
      ...(over.bg ?? {}),
    },
    stage: { cam_l: 0, cam_r: 4400, far: -2720, near: -90, ...(over.stage ?? {}) },
    ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'bg' && k !== 'stage')),
  };
}

function make_camera(over: any = {}): Camera {
  return new Camera(make_world(over) as any);
}

beforeAll(() => {
  Ditto.setup({ Vector2: Vector2 as any } as any);
});

describe('背景 zoom 与相机可见世界尺寸', () => {
  test('zoom=1：可见世界宽高等于视口', () => {
    const cam = make_camera();
    expect(cam.w).toBe(800);
    expect(cam.h).toBe(450);
    expect(cam.world_w).toBe(800);
    expect(cam.world_h).toBe(450);
  });

  test('足球场 zoom=0.5：一屏装两倍世界', () => {
    const cam = make_camera({ bg: { zoom_x: 0.5, zoom_y: 0.5, height: 4400 } });
    expect(cam.w).toBe(800);
    expect(cam.world_w).toBe(1600);
    expect(cam.world_h).toBe(900);
  });

  test('八角笼 zoom=2：一屏装一半世界', () => {
    const cam = make_camera({ bg: { zoom_x: 2, zoom_y: 2, height: 450 } });
    expect(cam.world_w).toBe(400);
    expect(cam.world_h).toBe(225);
  });
});

describe('相机纵向居中（世界单位）', () => {
  test('短场景在可见世界里上下居中', () => {
    const cam = make_camera({ bg: { zoom_x: 0.5, zoom_y: 0.5, height: 550 } });
    expect(cam.center_y).toBe(-175);
  });

  test('场景比可见区域高时不居中', () => {
    const cam = make_camera({ bg: { zoom_x: 0.5, zoom_y: 0.5, height: 4400 } });
    expect(cam.center_y).toBe(0);
  });

  test('zoom=1 行为不变', () => {
    expect(make_camera().center_y).toBe(0);
    expect(make_camera({ bg: { height: 300 } }).center_y).toBe(-75);
  });
});

describe('相机横向夹取与居中', () => {
  test('zoom=0.5 时不能滚出地图（可见世界 1600）', () => {
    const cam = make_camera({ bg: { zoom_x: 0.5, zoom_y: 0.5, height: 4400 } });
    cam.jump_x(99999);
    cam.update();
    expect(cam.position.x).toBe(4400 - 1600);
  });

  test('zoom=1 时夹取行为不变', () => {
    const cam = make_camera();
    cam.jump_x(99999);
    cam.update();
    expect(cam.position.x).toBe(4400 - 800);
  });

  test('窄地图按世界宽度居中（zoom=2）', () => {
    const cam = make_camera({
      bg: { zoom_x: 2, zoom_y: 2, height: 450, content_left: 0, content_right: 400 },
      stage: { cam_l: 0, cam_r: 300, far: -160, near: -40 },
    });
    expect(cam.center_x).toBe((0 + 300 - 400) / 2);
    expect(cam.scroll_x).toBe(0);
  });

  test('宽地图不居中（足球场）', () => {
    const cam = make_camera({
      bg: { zoom_x: 0.5, zoom_y: 0.5, height: 4400, content_left: 0, content_right: 2200 },
    });
    expect(cam.center_x).toBeNull();
    expect(cam.scroll_x).toBe(cam.position.x);
  });
});

describe('足球场（zoom=0.5）跟随取景', () => {
  test('跟随目标把角色放到画面中央，而不是左下角', () => {
    const cam = make_camera({ bg: { zoom_x: 0.5, zoom_y: 0.5, height: 4400 } });
    const fighter = { x: 2200, y: 0, z: -1400 };
    cam.jump_x(fighter.x - cam.world_w / 2);
    cam.jump_y(-0.5 * fighter.z - cam.world_h / 2);
    cam.update();

    const zoom = 0.5;
    const screen_x = (fighter.x - cam.position.x) * zoom;
    const rendered_y = fighter.y - fighter.z / 2;
    const screen_y_from_bottom = (rendered_y - cam.position.y) * zoom;
    expect(screen_x).toBeCloseTo(800 / 2, 6);
    expect(screen_y_from_bottom).toBeCloseTo(450 / 2, 6);
  });
});

describe('VOID_BG', () => {
  test('空场景贴屏幕底部，不因 zoom 被上移', () => {
    const base = Defines.VOID_BG.base;
    const cam = make_camera({
      bg: { zoom_x: 0.5, zoom_y: 0.5, height: base.height ?? 0 },
    });
    expect(cam.center_y).toBe(0);
  });
});

describe('纵向夹取', () => {
  test('场景高度不足一屏时相机 y 归零', () => {
    const cam = make_camera({ bg: { zoom_x: 0.5, zoom_y: 0.5, height: 550 } });
    cam.jump_y(999);
    cam.update();
    expect(cam.position.y).toBe(0);
  });

  test('高地图纵向范围按可见世界高换算', () => {
    const cam = make_camera({
      bg: { zoom_x: 0.5, zoom_y: 0.5, height: 4400 },
      stage: { far: -1e9 },
    });
    cam.dest(0, 999999);
    cam.update();
    expect(cam.destination.y).toBe(4400 - 900);

    const cam_1x = make_camera({ bg: { height: 4400 }, stage: { far: -1e9 } });
    cam_1x.dest(0, 999999);
    cam_1x.update();
    expect(cam_1x.destination.y).toBe(4400 - 450);
  });
});
