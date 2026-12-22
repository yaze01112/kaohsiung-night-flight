// 高雄流行音樂中心：高低雙塔、波浪棚大廳、鯨魚群與海濱廣場（世界座標）
import * as THREE from 'three';
import { propMaterial } from './glsl.js';
import { Builder, rng } from './builder.js';
import { MOUTH_Z, LAMP_H } from './path.js';
import { instances, M4 } from './lod.js';
import { paste } from './detail.js';
import { crowd } from './city.js';
import { tourBoat } from './boats.js';
import { latticeGeometry, skinGeometry, latticeMaterial, skinMaterial } from './lattice.js';

const X0 = -147, X1 = -43, Z0 = -792, Z1 = MOUTH_Z, Y = 1.8;

// 圓角六角斷面的塔身：腰部外鼓、往上收、整體傾斜，塔頂斜切
const towerS = (cx, cz, H, r0, lean, twist, U) => (u, v) => {
  const k = Math.max(0, v) / H, th = (u / U) * Math.PI * 2 + twist * k, m = ((((u / U) * 6) % 1) + 1) % 1 - 0.5, hex = 0.866 / Math.cos((m * Math.PI) / 3);
  const r = r0 * (0.72 + 0.42 * Math.sin(k * 2.5 + 0.25) - 0.28 * k) * (hex * 0.62 + 0.38), c = Math.cos(th), s = Math.sin(th);
  return [cx + c * r + lean[0] * k * k, Y + v + Math.pow(k, 5) * c * r * 0.55, cz + s * r * 0.86 + lean[1] * k * k];
};
const RU = 94, RV = 46, RX = -143, RZ = -721;
const roofY = (u, v) => { const q = Math.abs((v / RV) * 2 - 1); return 12.4 + 3.1 * Math.sin((u / RU) * 9.6 + 0.6 + v * 0.045) + 5.2 * Math.pow(u / RU, 2) - 3.4 * Math.pow(q, 2.6) + 2.2 * Math.pow(Math.max(0, (u - 70) / 24), 2); };

export function buildMusicCenter(scene, points) {
  const A = 3.5, lat = latticeMaterial(A), add = (g, m) => { const k = new THREE.Mesh(g, m); scene.add(k); return k; };
  const b = new Builder(), R = rng(5);
  for (const [cx, cz, H, r0, lean, tw, n] of [[-75, -738, 74, 15, [9, -5], 0.5, 24], [-109, -746, 55, 12.5, [-8, -4], -0.45, 20]]) {
    const U = n * A, S = towerS(cx, cz, H, r0, lean, tw, U);
    add(latticeGeometry(S, U, H, A, { wrap: true, flip: true, depth: 0.75, width: 0.30 }), latticeMaterial(A, n)); add(skinGeometry(S, U, H, n * 6, 40, true), skinMaterial(A, 0, n));
    const top = []; for (let i = 0; i < 48; i++) top.push(S((i / 48) * U, H - 1.2)); // 塔頂平台、女兒牆燈與機房
    const o = top.reduce((q, p) => q.map((x, i) => x + p[i] / 48), [0, 0, 0]), pos = [];
    top.forEach((p, i) => pos.push(...o, ...top[(i + 1) % 48], ...p));
    b.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), { color: [0.2, 0.2, 0.22], glow: [0.03, 0.03, 0.06] });
    for (let i = 0; i < 48; i++) b.rod(S((i / 48) * U, H), S(((i + 1) / 48) * U, H), 0.17, { color: [0.7, 0.7, 0.72], glow: [0.9, 1.0, 1.35] });
    b.rod([o[0], o[1], o[2]], [o[0], o[1] + 9, o[2]], 0.12, { color: [0.6, 0.6, 0.6] }); points.add([o[0], o[1] + 9.2, o[2]], [2.4, 0.12, 0.08], 4, [0, 0, 0, -2]);
    for (let i = 0; i < 36; i++) { const p = S((i / 36) * U, 0); b.box(0.5, 0.16, 0.5, p[0] + (p[0] - cx) * 0.10, Y + 0.08, p[2] + (p[2] - cz) * 0.10, { color: [0.2, 0.2, 0.22], glow: [0.35, 0.55, 1.25] }); } // 塔基投光燈
  }
  // 波浪棚：蜂巢屋面、木格柵棚底、厚邊與簷燈
  const S = (u, v) => [RX + u, roofY(u, v), RZ + v];
  add(latticeGeometry(S, RU, RV, A, { flip: true, depth: 0.5, width: 0.26 }), lat); add(skinGeometry(S, RU, RV, 70, 30, true), skinMaterial(A, 1));
  const edge = []; for (let i = 0; i <= 60; i++) edge.push([(i / 60) * RU, RV]); for (let i = 1; i <= 30; i++) edge.push([RU, RV * (1 - i / 30)]); for (let i = 1; i <= 60; i++) edge.push([RU * (1 - i / 60), 0]); for (let i = 1; i <= 30; i++) edge.push([0, (i / 30) * RV]);
  for (let i = 0; i < edge.length - 1; i++) { const p = S(...edge[i]), q = S(...edge[i + 1]); b.rod([p[0], p[1] + 0.1, p[2]], [q[0], q[1] + 0.1, q[2]], 0.42, { color: [0.72, 0.72, 0.74] }); b.rod([p[0], p[1] - 0.36, p[2]], [q[0], q[1] - 0.36, q[2]], 0.07, { glow: [1.9, 1.05, 0.42] }); }
  // 大廳玻璃帷幕（貼著棚底起伏）
  const wall = [], wuv = [], wn = [], I = 4;
  const run = (u0, v0, u1, v1, n) => { const L = Math.hypot(u1 - u0, v1 - v0), N = Math.round(L); for (let i = 0; i < N; i++) { const P = (k) => { const u = u0 + ((u1 - u0) * k) / N, v = v0 + ((v1 - v0) * k) / N; return [RX + u, roofY(u, v) - 0.3, RZ + v, (k * L) / N]; }, p = P(i), q = P(i + 1);
    for (const [e, y] of [[p, Y], [q, Y], [p, 0], [q, Y], [q, 0], [p, 0]]) { wall.push(e[0], y || e[1], e[2]); wuv.push(e[3], 0); wn.push(...n); } } };
  run(I, RV - I, RU - I, RV - I, [0, 0, 1]); run(RU - I, RV - I, RU - I, I, [1, 0, 0]); run(RU - I, I, I, I, [0, 0, -1]); run(I, I, I, RV - I, [-1, 0, 0]);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)); wg.setAttribute('normal', new THREE.Float32BufferAttribute(wn, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2)); add(wg, skinMaterial(A, 2));
  for (let u = 8; u < RU; u += 12) for (const v of [1.6, RV - 1.6]) { const y = roofY(u, v); b.rod([RX + u, Y, RZ + v], [RX + u - 1.4, y, RZ + v], 0.2, { color: [0.72, 0.72, 0.74] }).rod([RX + u, Y, RZ + v], [RX + u + 1.8, roofY(u + 1.8, v), RZ + v], 0.16, { color: [0.72, 0.72, 0.74] }); }
  // 鯨魚群：岸邊五座圓背小屋
  const wl = latticeMaterial(1.6), ws = skinMaterial(1.6, 1);
  for (let i = 0; i < 5; i++) {
    const L = 17, W = 10, cx = -135 + i * 18.6, cz = -777 + Math.sin(i * 1.7) * 3, a = 0.35 + R() * 0.3, c = Math.cos(a), s = Math.sin(a);
    const D = (u, v) => { const p = (u / L) * 2 - 1, q = (v / W) * 2 - 1, h = 5.6 * Math.pow(Math.max(0, 1 - Math.abs(p + 0.15 * (1 - p * p)) ** 2.6), 0.55) * Math.pow(Math.max(0, 1 - q * q), 0.5), x = (p * L) / 2, z = ((q * W) / 2) * (1 - 0.35 * p * p); return [cx + x * c + z * s, Y - 0.1 + h, cz - x * s + z * c]; };
    add(latticeGeometry(D, L, W, 1.6, { flip: true, depth: 0.22, width: 0.12 }), wl); add(skinGeometry(D, L, W, 34, 20, true), ws);
  }

  // 廣場：鋪面、岸壁、階梯、欄杆
  const deck = new Builder(), cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2, w = X1 - X0, d = Z1 - Z0;
  deck.box(w, 3.6, d + 4, cx, 0, cz + 2, { color: [0.40, 0.39, 0.40] }).box(w + 0.5, 0.35, 0.5, cx, 1.72, Z0, { color: [0.5, 0.5, 0.5] });
  for (const x of [X0, X1]) deck.box(0.5, 0.35, d, x, 1.72, cz, { color: [0.5, 0.5, 0.5] });
  for (let k = 0; k < 4; k++) deck.box(74 - k * 3, 0.17, 1.2, -97, Y + 0.08 + k * 0.17, -725.5 + k * 1.1, { color: [0.45, 0.43, 0.42] });
  const led = { glow: [0.22, 0.62, 1.45] }, iron = { color: [0.30, 0.31, 0.34] }, wood = { color: [0.5, 0.34, 0.21] };
  b.box(0.08, 0.10, d, X1 + 0.29, 1.35, cz, led).box(w, 0.10, 0.08, cx, 1.35, Z0 - 0.29, led);
  for (let z = -790; z < -726; z += 8) b.box(92, 0.03, 0.07, cx, Y + 0.01, z, { glow: [0.42, 0.24, 0.10] });
  for (let z = Z0 + 1; z < Z1 - 4; z += 5) b.box(0.4, 0.45, 0.4, X1 - 0.6, Y + 0.2, z, { color: [0.10, 0.10, 0.11] }); // 繫船柱
  const posts = [];
  for (let z = Z0 + 1.2; z < Z1 - 2; z += 1.5) posts.push(M4(X1 - 1.4, Y, z, Math.PI / 2)); for (let x = X0 + 1.4; x < X1 - 1; x += 1.5) posts.push(M4(x, Y, Z0 + 1.2));
  for (const y of [0.25, 0.5, 0.75, 0.98]) b.box(0.025, 0.025, d - 4, X1 - 1.4, Y + y, cz - 1, iron).box(w - 3, 0.025, 0.025, cx, Y + y, Z0 + 1.2, iron);
  b.box(0.08, 0.05, d - 4, X1 - 1.4, Y + 1.24, cz - 1, wood).box(w - 3, 0.05, 0.08, cx, Y + 1.24, Z0 + 1.2, wood);

  // 路燈、行道樹、長椅、救生圈、人群
  const lamps = [], trees = [], benches = [], rings = [], people = [];
  const lamp = (x, z, yaw) => { lamps.push(M4(x, Y, z, yaw, 1.45)); points.add([x, LAMP_H, z], [1.0, 0.48, 0.17], 3); };
  for (let z = -786; z < -612; z += 13) { lamp(X1 - 3.4, z, Math.PI / 2); if (z < -626) trees.push(M4(X1 - 7.5 - R() * 2, Y - 0.1, z + 6.5, R() * 6, 0.8 + R() * 0.4)); benches.push(M4(X1 - 5.5, Y, z + 4, -Math.PI / 2, 1.05)); if (R() < 0.6) rings.push(M4(X1 - 1.52, Y + 0.72, z + 7, -Math.PI / 2, 0.85)); }
  for (let x = X0 + 8; x < X1 - 10; x += 14) lamp(x, Z0 + 3.4, 0);
  for (let i = 0; i < 260; i++) { const x = X0 + 4 + R() * (w - 7), z = R() < 0.7 ? -770 + R() * 46 : -672 + R() * 58; if (Math.hypot(x + 75, z + 738) < 17 || Math.hypot(x + 109, z + 746) < 15) continue; people.push(M4(x, Y, z, R() * 6.28, 0.94 + R() * 0.12)); }
  for (let i = 0; i < 60; i++) people.push(M4(X1 - 2.2 - R() * 5, Y, -788 + R() * 170, R() * 6.28, 0.94 + R() * 0.12));
  paste(scene, 'lamp', lamps, { far: 420 });
  instances(scene, new Builder().add(new THREE.CylinderGeometry(0.17, 0.11, 0.42, 6), { glow: [5.2, 2.9, 1.25], pos: [0, 3.36, 0] }).geometry(), propMaterial(), lamps);
  paste(scene, 'tree', trees, { far: 120 }); paste(scene, 'treeFar', trees, { near: 120, far: 620 }); paste(scene, 'bench', benches, { far: 170 }); paste(scene, 'lifebuoy', rings, { far: 140 });
  instances(scene, new Builder().box(0.05, 1.22, 0.05, 0, 0.61, 0, iron).geometry(), propMaterial(), posts, { far: 260 });
  crowd(scene, people, { far: 200, detail: true, low: false });

  // 塔身藍紫光、大廳暖光與近處路燈打在廣場上
  const spill = [[-57, 8, -735, 70, 0.35, 0.30, 1.1], [-84, 8, -759, 70, 0.45, 0.2, 1.0], [-116, 8, -765, 60, 0.3, 0.35, 1.0], [-68, 6, -668, 130, 1, 0.56, 0.24], [-105, 6, -668, 130, 1, 0.56, 0.24], [-47, 7, -698, 90, 1, 0.56, 0.24], [-90, 6, -725, 60, 1, 0.56, 0.24]];
    add(b.geometry(), propMaterial(undefined, { lights: spill })); add(deck.geometry(), propMaterial(undefined, { lights: spill, tex: 'pave' }));
  const moored = [[X1 + 3.4, -652, 3], [X1 + 3.4, -768, 8]].map(([x, z, s]) => { const m = tourBoat(s); m.position.set(x, 0, z); m.rotation.y = Math.PI / 2; scene.add(m); return m; });
  return (t) => moored.forEach((m, i) => { m.position.y = 0.04 * Math.sin(t + i * 2); m.rotation.x = 0.02 * Math.sin(t * 0.8 + i); });
}
