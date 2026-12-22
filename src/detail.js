// 近景構件：窗框、鐵窗、陽台、雨遮、冷氣機、鐵皮加蓋。只裝在河岸第一排，遠了自動不畫
import * as THREE from 'three';
import { Builder } from './builder.js';
import { propMaterial, pbrMaterial } from './glsl.js';
import { props } from './assets.js';
import { instances, M4 } from './lod.js';

const alu = { color: [0.42, 0.44, 0.47] }, dark = { color: [0.07, 0.075, 0.09] }, steel = { color: [0.55, 0.56, 0.6] };

// 每個單元以一格窗為準：寬 3.3、高 3.4、原點在窗格左右中央的樓板高度，+z 朝外
function unitFrame() {
  const b = new Builder(), w = 1.85, y0 = 1.02, y1 = 2.72;
  for (const s of [-1, 1]) b.box(0.07, y1 - y0, 0.12, s * w / 2, (y0 + y1) / 2, 0.05, alu);
  b.box(w + 0.07, 0.07, 0.12, 0, y1, 0.05, alu).box(w + 0.07, 0.07, 0.12, 0, y0, 0.05, alu).box(0.06, y1 - y0, 0.09, 0.02, (y0 + y1) / 2, 0.04, alu);
  b.box(w + 0.3, 0.09, 0.26, 0, y0 - 0.08, 0.12, { color: [0.5, 0.49, 0.47] });
  return b.geometry();
}
function unitCage() { // 鐵窗
  const b = new Builder(), w = 2.15, y0 = 0.86, y1 = 2.86, D = 0.62, r = 0.014, o = { color: [0.34, 0.35, 0.37] };
  for (let i = 0; i <= 13; i++) b.box(r * 2, y1 - y0, r * 2, -w / 2 + (w * i) / 13, (y0 + y1) / 2, D, o);
  for (const s of [-1, 1]) for (let i = 1; i < 4; i++) b.box(r * 2, y1 - y0, r * 2, s * w / 2, (y0 + y1) / 2, (D * i) / 4, o);
  for (const y of [y0, y0 + 0.55, y0 + 1.25, y1]) { b.box(w, 0.035, 0.035, 0, y, D, o); for (const s of [-1, 1]) b.box(0.035, 0.035, D, s * w / 2, y, D / 2, o); }
  b.box(w, 0.03, D, 0, y0 + 0.02, D / 2, { color: [0.2, 0.2, 0.21] });
  b.add(new THREE.BoxGeometry(w + 0.2, 0.03, D + 0.25), { color: [0.32, 0.42, 0.40], pos: [0, y1 + 0.13, D / 2 + 0.05], rot: [0.2, 0, 0] });
  b.box(0.32, 0.26, 0.24, -0.62, y0 + 0.17, D - 0.2, { color: [0.36, 0.17, 0.11] }).add(new THREE.IcosahedronGeometry(0.24, 1), { color: [0.10, 0.20, 0.07], pos: [-0.62, y0 + 0.46, D - 0.2] });
  return b.geometry();
}
function unitAwning() { // 雨遮
  const b = new Builder();
  b.add(new THREE.BoxGeometry(2.4, 0.03, 0.85), { color: [0.20, 0.33, 0.30], pos: [0, 2.92, 0.4], rot: [0.32, 0, 0] });
  for (const s of [-1, 0, 1]) b.rod([s * 1.1, 2.75, 0.02], [s * 1.1, 2.82, 0.78], 0.015, steel);
  return b.geometry();
}
function unitBalcony(k) {
  const b = new Builder(), w = 3.05, D = 1.05, wall = { color: [0.40, 0.37, 0.33] };
  b.box(w, 0.16, D, 0, 0.02, D / 2, wall);
  if (k) { // 矮牆
    b.box(w, 0.92, 0.1, 0, 0.55, D - 0.05, { color: [0.52, 0.47, 0.42] });
    for (const s of [-1, 1]) b.box(0.1, 0.92, D, s * (w / 2 - 0.05), 0.55, D / 2, { color: [0.52, 0.47, 0.42] });
    b.box(w + 0.06, 0.05, 0.18, 0, 1.03, D - 0.05, steel);
  } else {
    for (let i = 0; i <= 18; i++) b.box(0.022, 0.95, 0.022, -w / 2 + 0.03 + ((w - 0.06) * i) / 18, 0.56, D - 0.04, dark);
    for (const s of [-1, 1]) { for (let i = 1; i < 6; i++) b.box(0.022, 0.95, 0.022, s * (w / 2 - 0.03), 0.56, (D * i) / 6, dark); b.box(0.05, 0.05, D, s * (w / 2 - 0.03), 1.06, D / 2, dark); }
    b.box(w, 0.05, 0.05, 0, 1.06, D - 0.04, dark);
  }
  b.box(w - 0.3, 0.025, 0.025, 0, 2.5, D - 0.3, steel); // 曬衣桿
  const shirts = [[0.62, 0.62, 0.66], [0.16, 0.22, 0.42], [0.55, 0.20, 0.16], [0.66, 0.58, 0.40], [0.22, 0.36, 0.34]];
  for (let i = 0; i < 5; i++) if ((i + k) % 3) b.box(0.42, 0.62 + 0.1 * (i % 2), 0.03, -1.1 + i * 0.52, 2.12, D - 0.3, { color: shirts[(i + k * 2) % 5] });
  for (let i = 0; i < 3; i++) b.box(0.26, 0.26, 0.26, -1.2 + i * 0.42, 0.24, 0.25, { color: [0.34, 0.16, 0.1] }).add(new THREE.IcosahedronGeometry(0.26, 1), { color: [0.09, 0.19, 0.07], pos: [-1.2 + i * 0.42, 0.62, 0.25] });
  return b.geometry();
}

// 貼上 GLB 模型；沒有法線貼圖的部件是樹葉（鏤空、雙面、透光）
const paste = (scene, name, list, opt) => { for (const p of props[name]) instances(scene, p.geometry, pbrMaterial(p, { leaf: !p.normalMap }), list, opt); };
export { paste };

// facades: { x, z, yaw（牆面朝外方向）, width, height, seed }
export function buildFacadeDetails(scene, facades, R) {
  const L = { frame: [], cage: [], awning: [], balA: [], balB: [], ac: [], ac2: [] };
  for (const f of facades) {
    const cols = Math.max(1, Math.floor(f.width / 3.1)), cw = f.width / cols, floors = Math.floor((f.height - 0.8) / 3.4), sx = cw / 3.3;
    const kind = Array.from({ length: cols }, () => R()), tx = Math.cos(f.yaw), tz = -Math.sin(f.yaw);
    for (let j = 2; j < floors; j++) for (let i = 0; i < cols; i++) {
      const u = (i + 0.5) * cw - f.width / 2, x = f.x + tx * u, z = f.z + tz * u, y = 1.7 + j * 3.4;
      const m = (dy = 0, s = sx) => M4(x, y + dy, z, f.yaw, s, 1, 1);
      if (kind[i] < 0.30 && !f.plain) (kind[i] < 0.15 ? L.balA : L.balB).push(m());
      else {
        const r = R(); L.frame.push(m());
        if (r < 0.34) L.cage.push(m()); else if (r < 0.60) L.awning.push(m());
      }
      if (R() < 0.42) { const a = cw * 0.40, n = [Math.sin(f.yaw), Math.cos(f.yaw)]; (R() < 0.6 ? L.ac : L.ac2).push(M4(x + tx * a + n[0] * 0.28, y + 0.55, z + tz * a + n[1] * 0.28, f.yaw, 0.95)); }
    }
  }
  const mat = propMaterial(), o = { far: 210, low: false }, d = { ...o, detail: true };
  instances(scene, unitFrame(), mat, L.frame, d); instances(scene, unitCage(), mat, L.cage, { ...d, far: 170 }); instances(scene, unitAwning(), mat, L.awning, o);
  instances(scene, unitBalcony(0), mat, L.balA, { ...o, far: 260 }); instances(scene, unitBalcony(1), mat, L.balB, { ...o, far: 260 });
  paste(scene, 'aircon', L.ac, { ...d, far: 120 }); paste(scene, 'aircon2', L.ac2, { ...d, far: 120 });
}
