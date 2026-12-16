/**
 * 生成示例 3D 地图「Crystal Sanctum」的模型（glb）与背景数据。
 *
 * 用法：node scripts/gen-crystal-sanctum.mjs
 * 产物：lf2s/origin/extra_data/bg/crystal_sanctum/
 *   - crystal_sanctum.glb      场景主体（含 Idle 动画）
 *   - crystal_sanctum_fg.glb   前景层（配合 depth 使用）
 *   - crystal_sanctum.bg.xml   背景数据
 *   - crystal_sanctum.index.json5
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// GLTFExporter 在 Node 里用 FileReader 把 Blob 转成 ArrayBuffer，浏览器才有；这里给个最小实现
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class {
    result = null;
    onloadend = null;
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        this.onloadend?.();
      });
    }
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../lf2s/origin/extra_data/bg/crystal_sanctum");
const MAP_W = 1800;
const MAP_H = 450;
/** 逻辑地面高度。画面里的地面点渲染在 (x, GROUND_Y - z/2, z)，和角色脚底一致。 */
const GROUND_Y = 130;
/** 地板模型从近处延伸到远处（视觉范围），用于把 Z 轴地面画出来 */
const FLOOR_NEAR = 85;
const FLOOR_FAR = -190;
/** 地板最远端（地平线）在画面上的 Y 坐标 */
const HORIZON_Y = GROUND_Y - FLOOR_FAR / 2;
/** 可行动作深度（地形/边界先按简单平地占位，地形细节后面再说） */
const PLAY_NEAR = 40;
const PLAY_FAR = -120;

// ---------------------------------------------------------------- 工具

let seed = 20261216;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
function rand_range(a, b) {
  return a + (b - a) * rand();
}

/** 转成逐面法线，让晶体/岩石的棱角更硬朗 */
function faceted(geo) {
  const out = geo.index ? geo.toNonIndexed() : geo;
  out.computeVertexNormals();
  return out;
}

function standard(color, roughness = 0.8, metalness = 0.1) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function glow(color, emissive, roughness = 0.35, metalness = 0.3) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: 1,
    roughness,
    metalness,
  });
}
function basic(color) {
  return new THREE.MeshBasicMaterial({ color });
}

const MAT = {
  rock: standard(0x070c1a, 0.96, 0.02),
  stoneDeep: standard(0x111a33, 0.9, 0.08),
  stone: standard(0x1a2748, 0.86, 0.12),
  stoneMid: standard(0x283c68, 0.8, 0.18),
  stoneLight: standard(0x3d588f, 0.72, 0.26),
  trim: standard(0x6c8bc6, 0.5, 0.45),
  goldMat: standard(0x8d6322, 0.45, 0.55),
  metal: standard(0x1b2338, 0.4, 0.7),
  cyan: glow(0x0a3546, 0x25d9ff, 0.3, 0.35),
  cyanDim: glow(0x082a3b, 0x168fb6, 0.4, 0.35),
  cyanBright: basic(0x72f4ff),
  magenta: glow(0x33102f, 0xff5bd6, 0.3, 0.35),
  magentaBright: basic(0xff86e3),
  gold: glow(0x4c310b, 0xffb443, 0.35, 0.45),
  goldBright: basic(0xffdd91),
  warm: glow(0x4a1c06, 0xff8a2a, 0.35, 0.4),
  crystalFar: standard(0x0c1733, 0.72, 0.2),
  crystalCore: glow(0x0a3e55, 0x9bf8ff, 0.18, 0.2),
  windowCyan: basic(0x155f7a),
  windowGold: basic(0x9c641d),
  windowMagenta: basic(0x74206f),
  floorTiles: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.14 }),
  floorLane: glow(0x0a2f3f, 0x167f9a, 0.5, 0.24),
  floorSeam: standard(0x3c5f8f, 0.7, 0.2),
};

function add(group, mesh, x, y, z, rx = 0, ry = 0, rz = 0, name) {
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  if (name) mesh.name = name;
  group.add(mesh);
  return mesh;
}
function box(group, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, name) {
  return add(group, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z, rx, ry, rz, name);
}
function cylinder(group, rt, rb, h, mat, x, y, z, seg = 16, rx = 0, ry = 0, rz = 0, name) {
  return add(group, new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat), x, y, z, rx, ry, rz, name);
}
function torus(group, radius, tube, mat, x, y, z, arc = Math.PI * 2, radial = 10, tubular = 48, rx = 0, ry = 0, rz = 0, name) {
  return add(group, new THREE.Mesh(new THREE.TorusGeometry(radius, tube, radial, tubular, arc), mat), x, y, z, rx, ry, rz, name);
}
function crystal(group, radius, height, mat, x, y, z, rx = 0, ry = 0, rz = 0, name) {
  // ConeGeometry 的尖端朝上；底面在下方，方便把晶体“种”在地面/台座上
  const geo = faceted(new THREE.ConeGeometry(radius, height, 6, 1, false));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y + height / 2, z);
  mesh.rotation.set(rx, ry, rz);
  if (name) mesh.name = name;
  group.add(mesh);
  return mesh;
}
function gem(group, size, mat, x, y, z, scaleY = 1, name, rotY = 0) {
  const geo = faceted(new THREE.OctahedronGeometry(size, 0));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(1, scaleY, 1);
  return add(group, mesh, x, y, z, 0, rotY, 0, name);
}

/**
 * 把静态网格按材质合并。
 *
 * 整个场景如果逐个 mesh 绘制会有 400+ draw call；合并后静态部分只剩每种材质一个 mesh，
 * 只有需要做动画的 PortalRunes / CoreCrystal 组保持原样。
 */
function mergeStaticMeshes(scene) {
  scene.updateMatrixWorld(true);
  const animated_roots = new Set();
  scene.traverse((obj) => {
    if (obj.name === "PortalRunes" || obj.name === "CoreCrystal") animated_roots.add(obj);
  });
  const in_animated = (obj) => {
    for (let p = obj; p; p = p.parent) if (animated_roots.has(p)) return true;
    return false;
  };
  const buckets = new Map();
  const removal = [];
  scene.traverse((obj) => {
    if (!obj.isMesh || in_animated(obj)) return;
    const material = obj.material;
    if (!material || Array.isArray(material) || material.vertexColors || material.transparent) return;
    let geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    geo.applyMatrix4(obj.matrixWorld);
    // 没有贴图，UV 不需要；统一删掉避免合并时属性不一致
    if (geo.getAttribute("uv")) geo.deleteAttribute("uv");
    let list = buckets.get(material);
    if (!list) { list = []; buckets.set(material, list); }
    list.push(geo);
    removal.push(obj);
  });
  for (const mesh of removal) mesh.removeFromParent();
  for (const [material, geometries] of buckets) {
    const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = "merged_static";
    scene.add(mesh);
  }
}

// ---------------------------------------------------------------- 材质做旧用的共享辅助

function addStarfield(scene) {
  const starMats = [
    basic(0xffffff),
    basic(0x9fe9ff),
    basic(0xffd9f2),
    basic(0xffe7b0),
  ];
  const geo = faceted(new THREE.OctahedronGeometry(1, 0));
  for (let i = 0; i < 150; i++) {
    const s = rand_range(0.7, 2.2);
    const m = new THREE.Mesh(geo, starMats[(rand() * starMats.length) | 0]);
    m.position.set(rand_range(-150, 1950), rand_range(210, 540), rand_range(-552, -530));
    m.scale.set(s, s * rand_range(0.8, 1.5), s);
    scene.add(m);
  }
  for (const [x, y, s, mat] of [
    [330, 408, 4.5, starMats[1]],
    [610, 432, 3.2, starMats[0]],
    [1290, 425, 3.4, starMats[2]],
    [1540, 400, 5.0, starMats[3]],
    [1660, 438, 2.8, starMats[0]],
  ]) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, -529);
    m.scale.set(s, s * 2.2, s);
    scene.add(m);
  }
}

function addSky(scene) {
  const geo = new THREE.PlaneGeometry(2500, 740, 1, 16);
  const pos = geo.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const bottom = new THREE.Color(0x301d59);
  const horizon = new THREE.Color(0x132452);
  const high = new THREE.Color(0x06112c);
  const top = new THREE.Color(0x02050f);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp((pos.getY(i) + 370) / 740, 0, 1);
    if (t < 0.42) c.lerpColors(bottom, horizon, t / 0.42);
    else if (t < 0.76) c.lerpColors(horizon, high, (t - 0.42) / 0.34);
    else c.lerpColors(high, top, (t - 0.76) / 0.24);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  sky.position.set(MAP_W / 2, 195, -565);
  sky.name = "SkyGradient";
  scene.add(sky);
}

function addDistantSpires(scene) {
  const positions = [
    [-40, 200, 210, -475], [110, 178, 160, -495], [280, 202, 150, -470],
    [450, 172, 178, -500], [640, 198, 168, -480], [780, 168, 140, -505],
    [1030, 168, 150, -500], [1160, 208, 195, -485], [1340, 178, 158, -470],
    [1520, 160, 142, -495], [1690, 212, 185, -475], [1850, 180, 198, -485],
  ];
  for (let i = 0; i < positions.length; i++) {
    const [x, y, h, z] = positions[i];
    crystal(scene, rand_range(24, 38), h, MAT.crystalFar, x, y, z, 0, rand() * Math.PI, 0);
    if (i % 2 === 0) {
      gem(scene, 6, i % 4 === 0 ? MAT.cyanDim : MAT.magenta, x, y + h - 26, z + 2, 1.8);
    }
  }
}

function addPortal(scene, animations) {
  const cx = 900;
  const cy = HORIZON_Y + 82;

  // 门后的石壁（也把后方天空遮住，形成完整的“建筑”轮廓）
  box(scene, 560, 180, 30, MAT.stoneDeep, cx, HORIZON_Y + 90, -370);
  box(scene, 600, 12, 38, MAT.stoneMid, cx, HORIZON_Y + 186, -370);
  box(scene, 576, 7, 14, MAT.goldMat, cx, HORIZON_Y + 174, -348);
  box(scene, 22, 170, 16, MAT.stone, 646, HORIZON_Y + 85, -351);
  box(scene, 22, 170, 16, MAT.stone, 1154, HORIZON_Y + 85, -351);
  box(scene, 7, 90, 8, MAT.cyanDim, 700, HORIZON_Y + 95, -351);
  box(scene, 7, 90, 8, MAT.cyanDim, 1100, HORIZON_Y + 95, -351);

  // 放射状渐变的传送门内芯
  {
    const geo = new THREE.CircleGeometry(56, 64);
    const pos = geo.getAttribute("position");
    const color = new Float32Array(pos.count * 3);
    const inner = new THREE.Color(0xb8fbff);
    const mid = new THREE.Color(0x38bfe8);
    const outer = new THREE.Color(0x0a254f);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const d = Math.min(1, Math.hypot(pos.getX(i), pos.getY(i)) / 56);
      if (d < 0.55) c.lerpColors(inner, mid, d / 0.55);
      else c.lerpColors(mid, outer, (d - 0.55) / 0.45);
      color[i * 3] = c.r;
      color[i * 3 + 1] = c.g;
      color[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
    const disc = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
    disc.position.set(cx, cy, -352);
    disc.name = "PortalDisc";
    scene.add(disc);
  }

  // 门框：粗石环 + 细金属/发光内环
  torus(scene, 67, 15, MAT.stoneLight, cx, cy, -322, Math.PI * 2, 12, 64);
  torus(scene, 83, 2.5, MAT.trim, cx, cy, -318, Math.PI * 2, 8, 64);
  torus(scene, 53, 4, MAT.cyanBright, cx, cy, -306, Math.PI * 2, 8, 56);
  torus(scene, 38, 2, MAT.gold, cx, cy, -304, Math.PI * 2, 8, 48);

  // 旋转的符文环
  const runes = new THREE.Group();
  runes.name = "PortalRunes";
  runes.position.set(cx, cy, -298);
  scene.add(runes);
  torus(runes, 61, 2.2, MAT.cyanBright, 0, 0, 0, Math.PI * 2, 6, 56);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = 61;
    const mat = i % 4 === 0 ? MAT.gold : i % 4 === 2 ? MAT.magenta : MAT.cyan;
    gem(runes, i % 4 === 0 ? 8 : 5.5, mat, Math.cos(a) * r, Math.sin(a) * r, 2, 1.5, undefined, a);
  }

  // 漂浮的核心水晶：绕 Y 轴自转 + 上下浮动
  const core = new THREE.Group();
  core.name = "CoreCrystal";
  core.position.set(cx, cy, -246);
  scene.add(core);
  gem(core, 21, MAT.crystalCore, 0, 0, 0, 1.55);
  gem(core, 7, MAT.cyan, 29, 0, 0, 1.4);
  gem(core, 5.5, MAT.magenta, -14, 21, 14, 1.5);
  gem(core, 6, MAT.gold, -14, -20, -14, 1.5);
  gem(core, 4, MAT.cyanBright, 12, -24, 20, 1.3);

  // 动画：整体无缝循环（时长 8 秒）
  const times = [0, 2, 4, 6, 8];
  const qs = [0, 1, 2, 3, 4].map((i) => {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i / 4) * Math.PI * 2);
    return [q.x, q.y, q.z, q.w];
  });
  const coreSpin = new THREE.QuaternionKeyframeTrack("CoreCrystal.quaternion", times, qs.flat());
  const coreBob = new THREE.VectorKeyframeTrack(
    "CoreCrystal.position",
    [0, 2, 4, 6, 8],
    [cx, cy, -246, cx, cy + 8, -246, cx, cy, -246, cx, cy - 6, -246, cx, cy, -246],
  );
  const runeTimes = [0, 2, 4, 6, 8];
  const runeQuats = [0, 1, 2, 3, 4].map((i) => {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (i / 4) * Math.PI * 2);
    return [q.x, q.y, q.z, q.w];
  });
  const runeSpin = new THREE.QuaternionKeyframeTrack("PortalRunes.quaternion", runeTimes, runeQuats.flat());
  animations.push(new THREE.AnimationClip("Idle", 8, [coreSpin, coreBob, runeSpin]));

  // 传送门脚下的矮台（在地板远端地平线上方露出一条边，作为门与地面的过渡）
  box(scene, 440, 14, 46, MAT.stoneMid, cx, HORIZON_Y + 7, -216);
  box(scene, 400, 3, 3, MAT.gold, cx, HORIZON_Y + 11, -192.5);
  box(scene, 16, 8, 3, MAT.cyanBright, cx, HORIZON_Y + 8, -192);
}

function addPortalPillar(scene, x) {
  const z = -208;
  const y0 = HORIZON_Y;
  box(scene, 78, 14, 76, MAT.stoneDeep, x, y0 + 7, z);
  box(scene, 62, 10, 60, MAT.stoneMid, x, y0 + 19, z);
  cylinder(scene, 16, 20, 104, MAT.stoneMid, x, y0 + 76, z, 18);
  cylinder(scene, 18, 18, 9, MAT.goldMat, x, y0 + 34, z, 18);
  cylinder(scene, 18, 18, 7, MAT.cyanDim, x, y0 + 94, z, 18);
  box(scene, 76, 14, 72, MAT.stoneMid, x, y0 + 120, z);
  box(scene, 62, 8, 58, MAT.stoneLight, x, y0 + 128, z);
  gem(scene, 9, MAT.gold, x, y0 + 135, z, 1.4);
}

function addSideWing(scene, mirror) {
  const X = mirror ? 1800 : 0;
  const dir = mirror ? -1 : 1;
  const cx = X + dir * 300;
  const y0 = HORIZON_Y;
  box(scene, 620, 125, 24, MAT.stoneDeep, cx, y0 + 62.5, -352);
  box(scene, 650, 14, 34, MAT.stoneMid, cx, y0 + 129, -352);
  box(scene, 632, 5, 14, MAT.goldMat, cx, y0 + 137, -336);

  const wallCs = [40, 170, 300, 430, 560].map((v) => X + dir * v);
  for (const x of wallCs) box(scene, 26, 112, 12, MAT.stone, x, y0 + 61, -338);

  const windowMat = [MAT.windowCyan, MAT.windowGold, MAT.windowCyan, MAT.windowMagenta];
  const windowXs = [105, 235, 365, 495];
  for (let i = 0; i < windowXs.length; i++) {
    const x = X + dir * windowXs[i];
    box(scene, 44, 84, 3, windowMat[i], x, y0 + 55, -339);
    box(scene, 54, 7, 6, MAT.stoneMid, x, y0 + 103, -338);
    box(scene, 54, 7, 6, MAT.stoneMid, x, y0 + 8, -338);
    gem(scene, 5.5, i % 2 ? MAT.gold : MAT.cyan, x, y0 + 55, -334, 1.8);
  }

  const colXs = [60, 200, 340, 480].map((v) => X + dir * v);
  for (const x of colXs) {
    box(scene, 52, 12, 52, MAT.stone, x, y0 + 6, -228);
    cylinder(scene, 15, 20, 92, MAT.stoneMid, x, y0 + 58, -228, 16);
    box(scene, 56, 14, 56, MAT.stoneMid, x, y0 + 105, -228);
    box(scene, 50, 8, 50, MAT.stoneLight, x, y0 + 112, -228);
    cylinder(scene, 18, 18, 6, MAT.cyanDim, x, y0 + 76, -228, 16);
    cylinder(scene, 22, 22, 5, MAT.goldMat, x, y0 + 18, -228, 16);
    gem(scene, 7, MAT.gold, x, y0 + 120, -228, 1.4);
  }

  for (const centerX of [130, 270, 410]) {
    const x = X + dir * centerX;
    torus(scene, 60, 7, MAT.stoneMid, x, y0 + 112, -228, Math.PI, 8, 24, 0, 0, 0);
    gem(scene, 5, MAT.cyan, x, y0 + 163, -222, 1.8);
  }

  // 墙顶的几簇发光晶体
  for (const [vx, h, mat] of [[20, 52, MAT.cyanDim], [140, 34, MAT.magenta], [570, 42, MAT.cyanDim]]) {
    const x = X + dir * vx;
    crystal(scene, 9, h, mat, x, y0 + 125, -330, 0, rand() * Math.PI, 0);
  }
}

/** 把一组四边形（每项 { points:[A,B,C,D], color? }）转成一个 BufferGeometry/Mesh */
function makeQuadMesh(quads, material, withColor = false, name) {
  const positions = [];
  const colors = [];
  for (const q of quads) {
    const [a, b, c, d] = q.points;
    for (const p of [a, b, c, a, c, d]) {
      positions.push(p.x, p.y, p.z);
      if (withColor) colors.push(q.color.r, q.color.g, q.color.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  if (withColor) geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  if (name) mesh.name = name;
  return mesh;
}

function addFloor(scene) {
  const cx = 900;
  const ROWS = 30;
  const COLS = 18;
  // 透视感：地面向远处收窄。每个点都满足 y = GROUND_Y - z/2，
  // 所以角色站在任意 z 上脚底都能踩到地板。
  const rowZ = (t) => FLOOR_NEAR - (FLOOR_NEAR - FLOOR_FAR) * Math.pow(t, 0.7);
  const halfW = (t) => 950 + 300 * Math.pow(1 - t, 1.35);
  const point = (u, t, dy = 0) => {
    const z = rowZ(t);
    return { x: cx + halfW(t) * u, y: GROUND_Y - z / 2 + dy, z };
  };
  const quad = (u0, u1, tNear, tFar, dy = 0) => [
    point(u0, tFar, dy), point(u0, tNear, dy), point(u1, tNear, dy), point(u1, tFar, dy),
  ];

  // 整张连续地板：顶点色从近处偏亮的石板蓝渐变到远处的深蓝，避免一块块的拼接感
  const positions = [];
  const colors = [];
  const nearBase = new THREE.Color(0x2b4470);
  const farBase = new THREE.Color(0x101c38);
  const laneBase = new THREE.Color(0x1b5f78);
  const colorAt = (u, t) => {
    const c = new THREE.Color().lerpColors(nearBase, farBase, Math.pow(t, 0.85));
    const laneMix = Math.exp(-Math.pow(u / 0.16, 2)) * 0.42;
    c.lerp(laneBase, laneMix);
    c.multiplyScalar(0.92 - Math.abs(u) * 0.10);
    return c;
  };
  for (let i = 0; i < ROWS; i++) {
    const t0 = i / ROWS;
    const t1 = (i + 1) / ROWS;
    for (let j = 0; j < COLS; j++) {
      const u0 = -1 + (2 * j) / COLS;
      const u1 = -1 + (2 * (j + 1)) / COLS;
      const A = point(u0, t1), B = point(u0, t0), C = point(u1, t0), D = point(u1, t1);
      const cA = colorAt(u0, t1), cB = colorAt(u0, t0), cC = colorAt(u1, t0), cD = colorAt(u1, t1);
      for (const [p, c] of [[A, cA], [B, cB], [C, cC], [A, cA], [C, cC], [D, cD]]) {
        positions.push(p.x, p.y, p.z);
        colors.push(c.r, c.g, c.b);
      }
    }
  }
  const floorGeo = new THREE.BufferGeometry();
  floorGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  floorGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  floorGeo.computeVertexNormals();
  const floorMesh = new THREE.Mesh(floorGeo, MAT.floorTiles);
  floorMesh.name = "FloorSurface";
  scene.add(floorMesh);

  // 一条连续的中央通道（不再由许多小方块拼成），向传送门方向收拢
  const LANE_HALF = 0.075;
  const laneU0 = -LANE_HALF;
  const laneU1 = LANE_HALF;
  scene.add(makeQuadMesh([{ points: quad(laneU0, laneU1, 0, 1, 0.6) }], MAT.floorLane, false, "FloorLane"));

  // 中央通道两侧的金属边线 + 3 条横向符文带
  const borders = [];
  const SEGS = 28;
  for (let k = 0; k < SEGS; k++) {
    const t0 = k / SEGS;
    const t1 = (k + 1) / SEGS;
    for (const u of [laneU0, laneU1]) {
      borders.push({ points: quad(u - 0.0045, u + 0.0045, t0, t1, 1.1) });
    }
  }
  scene.add(makeQuadMesh(borders, MAT.gold, false, "FloorLaneBorders"));
  const bands = [];
  for (const t of [0.2, 0.5, 0.8]) {
    bands.push({ points: quad(laneU0 + 0.013, laneU1 - 0.013, t - 0.0045, t + 0.0045, 1.2) });
  }
  scene.add(makeQuadMesh(bands, MAT.cyanBright, false, "FloorRuneBands"));
  // 通道正中一条细亮线
  scene.add(makeQuadMesh([
    { points: quad(-0.006, 0.006, 0, 1, 1.2) },
  ], MAT.cyanDim, false, "FloorCenterLine"));
  // 两侧向远处收拢的浅色嵌线：即使相机移到左右两端，地板也有 Z 向透视提示
  const seams = [];
  for (const u of [-0.82, -0.58, -0.34, 0.34, 0.58, 0.82]) {
    seams.push({ points: quad(u - 0.004, u + 0.004, 0, 1, 0.5) });
  }
  scene.add(makeQuadMesh(seams, MAT.floorSeam, false, "FloorSeamLines"));

  // 地板近端的正面：让地板看起来有厚度，也遮住镜头最下方的空处
  const frontY = GROUND_Y - FLOOR_NEAR / 2;
  box(scene, 2200, frontY + 40, 12, MAT.stoneDeep, 900, (frontY - 40) / 2, 79);
  box(scene, 2140, 8, 17, MAT.stoneMid, 900, frontY - 6, 79);
  box(scene, 2100, 4, 3, MAT.gold, 900, frontY - 22, 86);
  box(scene, 2040, 3, 3, MAT.cyanDim, 900, frontY - 36, 86);
  for (const x of [200, 500, 800, 1100, 1400, 1700]) {
    box(scene, 18, 66, 6, MAT.stoneMid, x, 30, 86);
    box(scene, 6, 10, 4, MAT.gold, x, 80, 86.5);
  }
}

function addFloatingDebris(scene) {
  const items = [
    [520, 335, -260, 28, 16, 20, MAT.stoneMid, 0.3, 0.4, 0.2],
    [590, 266, -244, 20, 24, 18, MAT.stone, -0.2, 0.6, 0.3],
    [750, 374, -264, 16, 12, 14, MAT.stoneMid, 0.4, -0.3, 0.2],
    [1050, 367, -260, 22, 14, 18, MAT.stoneMid, -0.3, 0.4, 0.2],
    [1210, 272, -242, 24, 30, 20, MAT.stone, 0.2, -0.5, 0.3],
    [1310, 334, -266, 30, 18, 22, MAT.stoneMid, -0.2, 0.5, 0.25],
  ];
  for (const [x, y, z, w, h, d, mat, rx, ry, rz] of items) {
    box(scene, w, h, d, mat, x, y, z, rx, ry, rz);
    if (rand() > 0.4) gem(scene, rand_range(4, 8), rand() > 0.5 ? MAT.cyan : MAT.gold, x + rand_range(-8, 8), y + h / 2 + 8, z + 6, 1.8);
  }
  // 漂浮的小晶体
  for (const [x, y, z, s, mat] of [
    [490, 300, -252, 7, MAT.magenta], [700, 350, -246, 5.5, MAT.cyan], [1110, 345, -250, 6, MAT.gold],
    [1280, 295, -252, 8, MAT.magenta], [840, 392, -258, 4.5, MAT.gold], [980, 396, -258, 5, MAT.cyan],
  ]) {
    gem(scene, s, mat, x, y, z, 2.0, undefined, rand() * Math.PI);
  }
}

function buildMainScene() {
  const scene = new THREE.Scene();
  scene.name = "CrystalSanctum";
  const animations = [];
  addSky(scene);
  addStarfield(scene);
  addDistantSpires(scene);
  addFloor(scene);
  addSideWing(scene, false);
  addSideWing(scene, true);
  addPortal(scene, animations);
  addPortalPillar(scene, 660);
  addPortalPillar(scene, 1140);
  addFloatingDebris(scene);
  addForegroundProps(scene);
  mergeStaticMeshes(scene);
  return { scene, animations };
}

// ---------------------------------------------------------------- 前景层

function addForegroundPillar(scene, x) {
  box(scene, 96, 26, 82, MAT.stoneDeep, x, 13, 45);
  box(scene, 62, 378, 56, MAT.stone, x, 215, 45);
  box(scene, 88, 22, 76, MAT.stoneMid, x, 414, 45);
  box(scene, 80, 10, 70, MAT.stoneLight, x, 430, 45);
  box(scene, 64, 6, 60, MAT.goldMat, x, 32, 45);
  for (const y of [150, 205, 260, 315]) {
    box(scene, 16, 34, 2, MAT.cyanBright, x, y, 73.5);
    box(scene, 34, 3, 2, MAT.cyanBright, x, y, 73.6);
  }
  cylinder(scene, 22, 22, 8, MAT.cyanDim, x, 376, 45, 16);
  gem(scene, 15, MAT.gold, x, 442, 45, 1.4);
}

/** 近景石柱、护栏、晶体和吊灯，和主体一起合并进同一个 glb 场景 */
function addForegroundProps(scene) {
  // 放在地图左右两端当边框；相机左右平移时不会挡在玩法区中央
  addForegroundPillar(scene, 40);
  addForegroundPillar(scene, 1760);

  // 底部护栏（在角色脚下方，不遮挡身体）
  box(scene, 650, 12, 38, MAT.stoneDeep, 900, 8, 50);
  box(scene, 620, 16, 32, MAT.stone, 900, 58, 50);
  box(scene, 600, 3, 2, MAT.cyanBright, 900, 65.5, 67);
  for (let x = 600; x <= 1200; x += 60) {
    box(scene, 16, 50, 20, MAT.stoneMid, x, 33, 50);
    if (x % 120 === 0) box(scene, 8, 8, 2, MAT.gold, x, 33, 61);
  }

  // 近景晶体簇（和地板一起由深度缓冲决定前后关系）
  const clusters = [
    [632, 58, 52, 34, "cyan"], [672, 60, 48, 26, "magenta"],
    [1168, 58, 52, 36, "cyan"], [1210, 60, 48, 24, "gold"],
    [900, 56, 54, 34, "cyan"],
  ];
  for (const [x, y, z, h, color] of clusters) {
    const m = color === "cyan" ? MAT.cyan : color === "gold" ? MAT.gold : MAT.magenta;
    crystal(scene, h * 0.22, h, m, x, y, z, 0, rand() * Math.PI, 0);
    crystal(scene, h * 0.14, h * 0.65, m, x - 16, y, z - 4, 0, rand() * Math.PI, 0.25);
    crystal(scene, h * 0.12, h * 0.5, m, x + 14, y, z - 2, 0, rand() * Math.PI, -0.3);
    gem(scene, 4, color === "gold" ? MAT.goldBright : color === "cyan" ? MAT.cyanBright : MAT.magentaBright, x, y + h + 10, z, 1.6);
  }

  // 顶部吊链 + 灯笼
  for (const x of [690, 1110]) {
    for (let i = 0; i < 6; i++) {
      box(scene, 5, 15, 5, MAT.metal, x, 452 - i * 13, 47, 0, 0, i % 2 ? 0.35 : -0.35);
    }
    torus(scene, 11, 2, MAT.goldMat, x, 364, 47);
    gem(scene, 12, MAT.warm, x, 364, 47, 1.5);
    gem(scene, 5, MAT.goldBright, x, 364, 47, 1.4);
  }
}

// ---------------------------------------------------------------- 导出

async function exportGlb(scene, animations, file) {
  const exporter = new GLTFExporter();
  const data = await exporter.parseAsync(scene, { binary: true, animations });
  await fs.writeFile(file, Buffer.from(data));
  const count = (() => {
    let n = 0;
    scene.traverse(() => n++);
    return n;
  })();
  console.log(`wrote ${path.relative(process.cwd(), file)} (${data.byteLength} bytes, ${count} nodes)`);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const { scene: mainScene, animations } = buildMainScene();
  await exportGlb(mainScene, animations, path.join(OUT_DIR, "crystal_sanctum.glb"));
  // 示例只用单个模型；清掉旧版本为 depth 分层生成的前景 glb
  await fs.rm(path.join(OUT_DIR, "crystal_sanctum_fg.glb"), { force: true });

  const bgXml = `<?xml version="1.0" encoding="UTF-8"?>
<!--
  3D 地图示例：Crystal Sanctum / 水晶圣所
  整张地图就是下面这一个 glb（由 scripts/gen-crystal-sanctum.mjs 程序化生成），没有拆层。
  - 模型内含：带透视的 Z 轴地板（从远处地平线铺到近处）+ 传送门/回廊/星空/近景石柱吊灯
  - 需要和角色做前后遮挡的地图可以再给 layer 设置 depth，本示例不拆层
  - 地形先按一块平地占位，地面高度 ${GROUND_Y}（地形细节后续再调）
-->
<background id="crystal_sanctum"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:noNamespaceSchemaLocation="https://raw.githubusercontent.com/gimhol/little-fighter-2-WEMAKE/main/.vscode/schema/bg.xsd">
  <base name="Crystal Sanctum" shadow="bg/sys/bc/s.png" group="hidden"
    bound="0,${MAP_W},${PLAY_FAR},${PLAY_NEAR}" height="${MAP_H}" shadowsize="37,9"/>
  <layer model="bg/crystal_sanctum/crystal_sanctum.glb" x="0" y="0" z="0" anim="Idle" anim_loop="1"/>
  <terrain type="0" name="sanctum_floor" x1="0" x2="${MAP_W}" z1="${PLAY_FAR}" z2="${PLAY_NEAR}" h1="${GROUND_Y}" h2="${GROUND_Y}"/>
</background>
`;
  await fs.writeFile(path.join(OUT_DIR, "crystal_sanctum.bg.xml"), bgXml);
  await fs.writeFile(
    path.join(OUT_DIR, "crystal_sanctum.index.json5"),
    JSON.stringify({ backgrounds: [{ id: "crystal_sanctum", type: "bg", file: "bg/crystal_sanctum/crystal_sanctum.bg.xml" }] }, null, 2) + "\n",
    "utf8",
  );
  console.log("wrote background data");
}

await main();
