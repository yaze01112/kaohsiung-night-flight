// 拱橋：箱形拱肋、吊索、鋼樑橋腹、欄杆與垂掛燈串。橋的本地座標：x 橫跨河面，z 沿河
import * as THREE from 'three';
import { propMaterial } from './glsl.js';
import { Builder } from './builder.js';
import { bulbMesh } from './bulbs.js';
import { BRIDGE_Z, RIVER_HALF, riverX, riverAngle } from './path.js';

const L = 66, H = 20, DECK = 8.6, W = 6.2;
const arch = (u, s) => [u * L / 2, DECK + 0.4 + H * (1 - u * u), s * W * (1 - 0.24 * (1 - u * u))];
const deckY = (x) => DECK - 6.2 * THREE.MathUtils.smoothstep(Math.abs(x), 46, 128); // 兩端引道緩降到路面

export function buildBridge(scene, points) {
  const conc = new Builder(), b = new Builder(), bulbs = [];
  const steel = { color: [0.50, 0.51, 0.55] }, dark = { color: [0.20, 0.20, 0.22] }, cc = { color: [0.60, 0.58, 0.55] }, warm = [3.4, 1.75, 0.62];
  // 沿 AB 方向的方管
  const bar = (to, A, B, w, h, o, up = [0, 1, 0]) => {
    const a = new THREE.Vector3(...A), c = new THREE.Vector3(...B), d = c.clone().sub(a), len = d.length(), z = d.normalize(), x = new THREE.Vector3(...up).cross(z).normalize(), y = z.clone().cross(x);
    const g = new THREE.BoxGeometry(w, h, len + 0.02).applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z)); to.add(g, { ...o, pos: a.add(c).multiplyScalar(0.5).toArray() });
  };
  // 橋面板與引道
  for (let x = -128; x < 128; x += 4) { const y0 = deckY(x), y1 = deckY(x + 4); bar(conc, [x, y0, 0], [x + 4, y1, 0], 13.2, 0.42, cc); for (const s of [-1, 1]) { bar(conc, [x, y0 + 0.02, s * 6.75], [x + 4, y1 + 0.02, s * 6.75], 0.42, 0.85, cc); bar(b, [x, y0 - 0.1, s * 6.985], [x + 4, y1 - 0.1, s * 6.985], 0.03, 0.05, { glow: [1.7, 0.86, 0.30] }); } }
  for (const x of [-112, -96, -80, -64, 64, 80, 96, 112]) for (const z of [-4, 4]) conc.box(1.1, deckY(x) - 1.6, 1.1, x, 1.6 + (deckY(x) - 1.6) / 2 - 0.2, z, cc);
  // 橋腹：工字縱樑、橫隔梁、斜撐、管線
  for (const z of [-5.2, -2.6, 0, 2.6, 5.2]) { b.box(100, 0.62, 0.05, 0, DECK - 0.55, z, steel).box(100, 0.05, 0.42, 0, DECK - 0.86, z, steel); }
  for (let x = -48; x <= 48; x += 3) {
    b.box(0.05, 0.5, 11.6, x, DECK - 0.5, 0, steel).box(0.28, 0.04, 11.6, x, DECK - 0.76, 0, steel);
    if ((x / 3) % 2 === 0) for (const z of [-3.9, 3.9]) { b.rod([x, DECK - 0.72, z - 1.3], [x + 3, DECK - 0.72, z + 1.3], 0.035, steel); b.rod([x, DECK - 0.72, z + 1.3], [x + 3, DECK - 0.72, z - 1.3], 0.035, steel); }
  }
  for (const z of [-1.5, -1.2, 1.35]) b.rod([-50, DECK - 0.98, z], [50, DECK - 0.98, z], 0.07, dark);
  // 橋墩：墩帽、墩身、水位痕、護舷木
  for (const s of [-1, 1]) {
    const x = s * (RIVER_HALF + 3.6);
    conc.box(2.6, 1.0, 13.4, x, DECK - 1.42, 0, cc).box(3.4, 0.5, 13.8, x, 1.9, 0, cc);
    for (const z of [-4.6, 0, 4.6]) { conc.add(new THREE.CylinderGeometry(0.95, 1.05, 5.4, 24), { ...cc, smooth: true, pos: [x, 4.6, z] }); b.add(new THREE.CylinderGeometry(0.12, 0.16, 0.22, 10), { ...dark, glow: [2.6, 1.4, 0.55], pos: [x - s * 1.45, 2.3, z] }); }
  }
  // 拱肋（箱形斷面＋蓋板＋加勁肋）、吊索
  for (const s of [-1, 1]) {
    const N = 36;
    for (let i = 0; i < N; i++) {
      const p = arch((i / N) * 2 - 1, s), q = arch(((i + 1) / N) * 2 - 1, s), o = (v, dy, dz) => [v[0], v[1] + dy, v[2] + dz];
      bar(b, p, q, 0.72, 0.95, steel, [0, 0, 1]); bar(b, o(p, 0.5, 0), o(q, 0.5, 0), 0.92, 0.05, steel, [0, 0, 1]); bar(b, o(p, -0.5, 0), o(q, -0.5, 0), 0.92, 0.05, steel, [0, 0, 1]);
      bar(b, p, [p[0] + 0.05, p[1] + 0.02, p[2]], 1.0, 1.12, steel);
      bar(b, o(p, -0.30, s * 0.50), o(q, -0.30, s * 0.50), 0.05, 0.05, { glow: [1.7, 1.55, 1.7], fx: 1 });
      if (i > 2 && i < N - 2 && i % 2 === 0) { // 吊索一對＋上下錨座
        for (const dx of [-0.09, 0.09]) b.rod([p[0] + dx, DECK + 0.4, s * (W + 0.05)], [p[0] + dx, p[1] - 0.5, p[2]], 0.028, { color: [0.72, 0.72, 0.74] });
        b.box(0.34, 0.36, 0.14, p[0], DECK + 0.55, s * (W + 0.05), steel).box(0.34, 0.3, 0.14, p[0], p[1] - 0.6, p[2], steel);
        b.box(0.12, 0.05, 0.12, p[0] + 0.3, DECK + 0.42, s * (W + 0.05), { glow: [2.2, 1.2, 0.5] });
      }
      const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.62, (p[2] + q[2]) / 2]; bulbs.push([m[0], m[1], m[2], 1.4, 1.15, 0.8, 0.05]);
    }
    // 人行道欄杆：直立格柵＋木扶手
    const z = s * 6.75;
    for (let x = -56; x <= 56; x += 0.28) b.box(0.02, 0.92, 0.02, x, deckY(x) + 0.94, z, dark);
    for (let x = -56; x <= 56; x += 2.24) b.box(0.08, 1.12, 0.08, x, deckY(x) + 0.98, z, dark);
    for (let x = -56; x < 56; x += 4) { bar(b, [x, deckY(x) + 1.5, z], [x + 4, deckY(x + 4) + 1.5, z], 0.10, 0.06, { color: [0.46, 0.29, 0.17] }); bar(b, [x, deckY(x) + 0.55, z], [x + 4, deckY(x + 4) + 0.55, z], 0.035, 0.035, dark); bar(b, [x, deckY(x) + 1.42, z - s * 0.03], [x + 4, deckY(x + 4) + 1.42, z - s * 0.03], 0.02, 0.02, { glow: [1.5, 0.80, 0.30] }); }
    // 欄杆外側的弧形燈串
    for (let k = -14; k < 14; k++) for (let i = 0; i < 12; i++) { const u = i / 12, x = (k + u) * 3.4; bulbs.push([x, DECK + 0.15 - Math.sin(u * Math.PI) * 0.75, s * 7.12, ...warm, 0.04]); }
    // 橋上路燈
    for (const x of [-45, -27, -9, 9, 27, 45]) { b.rod([x, deckY(x), s * 5.6], [x, deckY(x) + 5, s * 5.6], 0.06, dark).box(0.18, 0.08, 1.0, x, deckY(x) + 5, s * 5.2, { ...dark, glow: [3.2, 1.75, 0.7] }); points.add([riverX(BRIDGE_Z) + x, deckY(x) + 4.9, BRIDGE_Z + s * 5.2], [0.8, 0.38, 0.13], 4.5); }
  }
  // 兩道拱之間的橫撐
  for (let i = -3; i <= 3; i++) bar(b, arch(i * 0.17, -1), arch(i * 0.17, 1), 0.42, 0.42, steel);
  for (let i = -3; i < 3; i++) for (const s of [-1, 1]) b.rod(arch(i * 0.17, s), arch((i + 1) * 0.17, -s), 0.09, steel);
  // 橋腹垂掛燈串：中間留出一條剛好讓鏡頭穿過的通道，燈泡從兩側與頭頂掃過
  const wire = { color: [0.12, 0.11, 0.10] };
  [7.2, 2.4, -2.4, -7.2].forEach((z, r) => {
    for (let k = -11; k <= 11; k++) {
      const x = k * 1.8 + (r % 2) * 0.9, a = Math.abs(x), top = DECK - 0.9, low = a < 1.15 ? 4.75 + 0.25 * Math.sin(k * 3 + r) : 4.3 - 1.25 * Math.exp(-((a - 2.6) ** 2) / 5) + 0.45 * Math.sin(k * 1.7 + r * 2);
      b.rod([x, low, z], [x, top, z], 0.005, wire);
      for (let y = low; y < top; y += 0.52) bulbs.push([x, y, z, ...warm, 0.032]);
    }
  });
  // 橋前後：從橋腹拉向兩岸燈柱的斜燈串
  for (const dir of [-1, 1]) for (const s of [-1, 1]) for (let q = 0; q < 4; q++) {
    const A = [s * (1.7 + q * 2.3), DECK - 0.9, dir * 7.2], B = [s * (RIVER_HALF + 1.6), 6.4, dir * (20 + q * 9)]; let p = null;
    for (let i = 0; i <= 44; i++) { const u = i / 44, v = [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u - Math.sin(u * Math.PI) * 1.7, A[2] + (B[2] - A[2]) * u]; if (p) b.rod(p, v, 0.007, wire); p = v; bulbs.push([...v, ...warm, 0.04]); }
  }
  const lights = [[0, 5.5, 0, 7], [-13, 5.6, 0, 9], [13, 5.6, 0, 9], [-24, 3.4, 0, 9], [24, 3.4, 0, 9], [0, 12, 0, 9], [-25, 13, 0, 30], [25, 13, 0, 30], [0, 24, 0, 34]].map(([x, y, z, i]) => { const a = riverAngle(BRIDGE_Z); return [riverX(BRIDGE_Z) + x * Math.cos(a) + z * Math.sin(a), y, BRIDGE_Z - x * Math.sin(a) + z * Math.cos(a), i]; });
  const G = new THREE.Group();
  G.add(b.mesh(propMaterial(undefined, { lights })), conc.mesh(propMaterial(undefined, { lights, tex: true })), bulbMesh(bulbs));
  G.position.set(riverX(BRIDGE_Z), 0, BRIDGE_Z); G.rotation.y = riverAngle(BRIDGE_Z);
  scene.add(G);
  for (let i = 0; i < 16; i++) {
    const d = i % 2 ? 1 : -1;
    points.add([riverX(BRIDGE_Z) - d * 46, 9.7, BRIDGE_Z + d * 2.5], d > 0 ? [1.4, 1.1, 0.7] : [1.5, 0.10, 0.05], 1.8, [d * 92, 0, 0, 0.12 + i * 0.0021]);
  }
}
