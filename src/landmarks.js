import * as THREE from 'three';
import { ATMOS, uni, propMaterial, pointMaterial } from './glsl.js';
import { Builder, PointCloud, rng } from './builder.js';
import { Buildings } from './city.js';
import { hullGeometry, tourBoat } from './boats.js';
import { TOWER, WHEEL } from './path.js';

// ---------- 85 大樓：雙腿、中央主塔、頂部分叉 ----------
export function buildTower85(scene, points) {
  const on = { value: 0 }, gain = { value: 0 }, local = new PointCloud();
  const B = new Buildings(), yaw = 0.14, c = Math.cos(yaw), s = Math.sin(yaw);
  const W = (x, z) => [TOWER.x + x * c + z * s, TOWER.z - x * s + z * c];
  const gold = [2.3, 1.35, 0.5];
  const add = (x, z, w, h, d, y, o = {}) => { const [X, Z] = W(x, z); B.add(X, Z, w, h, d, { y, yaw, seed: 985.5, lit: 0.62, warm: 0.7, type: 1, ...o }); };
  add(0, 0, 100, 15, 62, 1.7, { type: 2, lit: 0.8, trim: [...gold, 1] });
  for (const k of [-1, 1]) {
    add(k * 24, 0, 23, 122, 34, 16.7, { seed: 920 + k, trim: [1.4, 0.8, 0.3, 2] });
    add(k * 21, 0, 17, 24, 30, 160, { seed: 930 + k, trim: [...gold, 1] });
  }
  add(0, 0, 71, 21, 35, 138.7, { lit: 0.75, trim: [...gold, 1] });
  add(0, 0, 32, 112, 32, 159.7, { trim: [1.4, 0.8, 0.3, 2] });
  add(0, 0, 25, 34, 26, 271.7, { trim: [...gold, 2] });
  for (const k of [-1, 1]) { // 分叉
    add(k * 9, 0, 6.4, 30, 17, 305.7, { lit: 0.8, trim: [...gold, 2] });
    add(k * 9.6, 0, 3.6, 17, 10, 335.7, { lit: 0.9, trim: [...gold, 2] });
  }
  scene.add(B.mesh(on));

  const b = new Builder(), glow = { glow: [3.0, 1.7, 0.6] };
  b.rod([0, 305, 0], [0, 332, 0], 1.3, { color: [0.6, 0.55, 0.5], glow: [0.9, 0.5, 0.2] });
  b.rod([0, 332, 0], [0, 378, 0], 0.45, { color: [0.6, 0.6, 0.65], glow: [0.8, 0.5, 0.25] });
  for (const k of [-1, 1]) b.rod([k * 9.6, 352, 0], [k * 9.6, 361, 0], 0.4, glow);
  b.box(12, 1, 18, 0, 306.2, 0, glow);
  for (const z of [-16.4, 16.4]) b.box(1.0, 108, 0.5, 0, 214, z, { glow: [1.5, 0.85, 0.3] });
  // 立面細節：垂直肋、機械層、斜撐
  const rib = { color: [0.42, 0.38, 0.36] };
  for (const z of [-1, 1]) {
    for (const x of [-12, -8, -4, 4, 8, 12]) b.box(0.5, 111, 0.7, x, 215, z * 16.2, rib);
    for (const k of [-1, 1]) for (const x of [-7, -2.5, 2.5, 7]) b.box(0.5, 121, 0.7, k * 24 + x, 77, z * 17.2, rib);
    for (const y of [139, 160, 184, 228, 271]) b.box(y < 165 ? 72 : y < 190 ? 60 : 34, 0.8, 1, 0, y, z * 17.6, { color: [0.3, 0.27, 0.26], glow: [0.9, 0.5, 0.18] });
    b.rod([-12.5, 124, z * 14], [0, 138, z * 14], 0.9, rib); b.rod([12.5, 124, z * 14], [0, 138, z * 14], 0.9, rib);
  }
  for (let k = 0; k < 6; k++) b.box(5 - k * 0.6, 0.5, 5 - k * 0.6, 0, 308 + k * 4.4, 0, { color: [0.5, 0.45, 0.4], glow: [1.4, 0.8, 0.3] });
  const m = b.mesh(propMaterial(on));
  m.position.copy(TOWER); m.rotation.y = yaw; scene.add(m);
  points.add([TOWER.x, 379, TOWER.z], [3.2, 0.16, 0.1], 13, [0, 0, 0, -2.2]);
  for (const k of [-1, 1]) { const [x, z] = W(k * 9.6, 0); points.add([x, 361, z], [2.6, 0.2, 0.1], 8, [0, 0, 0, -1.7]); }
  local.add([TOWER.x, 318, TOWER.z - 12], [0.42, 0.23, 0.08], 95);
  local.add([TOWER.x, 24, TOWER.z - 34], [0.40, 0.2, 0.07], 90);
  scene.add(local.mesh(pointMaterial(gain)));

  // 塔頂探照燈：緩慢掃動的淡光柱
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uGain: gain },
    vertexShader: `varying vec2 vUv; varying vec3 vN,vV; void main(){ vUv=uv; vec4 p=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-p.xyz); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform float uGain; varying vec2 vUv; varying vec3 vN,vV; void main(){ float e=pow(abs(dot(normalize(vN),normalize(vV))),2.5); float k=1.-vUv.y; gl_FragColor=vec4(vec3(1.,.72,.42)*e*exp(-k*3.2)*smoothstep(0.,.03,k)*.16*uGain,1.); }`,
  });
  const beams = [-1, 1].map((k) => {
    const g = new THREE.CylinderGeometry(0.8, 17, 420, 28, 1, true).translate(0, -210, 0).rotateX(Math.PI);
    const b2 = new THREE.Mesh(g, beamMat); b2.position.set(TOWER.x + k * 6, 322, TOWER.z); b2.renderOrder = 6; scene.add(b2); return b2;
  });
  return (t, w) => { // 30 秒起由下往上逐層點燈
    on.value = THREE.MathUtils.smoothstep(t, 30.2, 34.2) * 1.02;
    gain.value = THREE.MathUtils.smoothstep(t, 33.4, 35.2);
    beams.forEach((q, i) => { q.visible = gain.value > 0; q.rotation.z = (i ? -1 : 1) * (0.34 + 0.16 * Math.sin(w * 0.32 + i)); q.rotation.x = 0.18 * Math.sin(w * 0.27 + i * 2); });
  };
}

// ---------- 船 ----------
function boat({ L, W, H, decks, hull, strip, windows, bulbs = 0, cargo = false }, seed) {
  const R = rng(seed), b = new Builder();
  b.add(hullGeometry(L, W, H, 0.6, { sheer: H * 0.3, bow: 2.6 }), { color: hull, smooth: true }).add(hullGeometry(L * 1.002, W * 1.008, H * 0.22, 0.6, { sheer: 0.1, bow: 2.6 }), { color: [0.20, 0.05, 0.04], smooth: true }).box(L * 0.78, 0.2, W * 0.9, -L * 0.08, H - 0.45, 0, { color: [0.3, 0.24, 0.2] });
  b.box(L * 0.74, 0.14, 0.12, -L * 0.1, H - 0.7, W / 2 + 0.05, { glow: strip }).box(L * 0.74, 0.14, 0.12, -L * 0.1, H - 0.7, -W / 2 - 0.05, { glow: strip });
  let y = H - 0.4;
  if (cargo) {
    const C = [[0.5, 0.14, 0.08], [0.1, 0.22, 0.42], [0.5, 0.34, 0.1], [0.12, 0.32, 0.25]];
    for (let x = -L * 0.22; x < L * 0.36; x += 7) for (let k = 0, n = 1 + Math.floor(R() * 4); k < n; k++) b.box(6.4, 2.6, W * 0.82, x, y + 1.3 + k * 2.7, 0, { color: C[Math.floor(R() * 4)] });
  }
  for (let k = 0; k < decks; k++) {
    const dl = cargo ? L * 0.1 : L * (0.70 - k * 0.055), dx = cargo ? -L * 0.36 : -L * (0.05 + k * 0.022), dw = W * (0.86 - k * 0.045), h = 2.5;
    b.box(dl, h, dw, dx, y + h / 2, 0, { color: [0.62, 0.62, 0.68] });
    const n = Math.max(2, Math.floor(dl / 1.9));
    for (let i = 0; i < n; i++) if (R() < 0.86) for (const z of [-1, 1])
      b.box(dl / n * 0.62, 1.05, 0.08, dx - dl / 2 + (i + 0.5) * dl / n, y + 1.4, z * (dw / 2 + 0.03), { glow: windows.map((v) => v * (0.5 + R() * 0.8)) });
    b.box(dl + 0.8, 0.14, dw + 0.7, dx, y + h, 0, { color: [0.5, 0.5, 0.56], glow: k === decks - 1 ? [0.1, 0.06, 0.03] : [0, 0, 0] });
    if (!cargo) { // 甲板欄杆與駕駛艙斜窗
      const rw = dw / 2 + 0.3, n2 = Math.floor(dl / 1.6);
      for (const z of [-1, 1]) { b.box(dl + 0.7, 0.04, 0.04, dx, y + h + 0.75, z * rw, { color: [0.6, 0.6, 0.66] }); for (let i = 0; i <= n2; i++) b.box(0.04, 0.75, 0.04, dx - dl / 2 + i * dl / n2, y + h + 0.38, z * rw, { color: [0.6, 0.6, 0.66] }); }
      for (let i = 0, m2 = Math.max(2, Math.floor(dw / 1.4)); i < m2; i++) b.box(0.08, 1, dw / m2 * 0.75, dx + dl / 2 + 0.04, y + 1.45, (i + 0.5) / m2 * dw - dw / 2, { glow: windows.map((v) => v * 0.7) });
    }
    y += h + 0.1;
  }
  if (!cargo && L > 15) { // 煙囪、救生艇、舷窗
    const fx = -L * 0.2;
    b.add(new THREE.CylinderGeometry(W * 0.10, W * 0.13, 2.8, 9), { pos: [fx, y + 1.3, 0], color: [0.55, 0.14, 0.1] }).add(new THREE.CylinderGeometry(W * 0.105, W * 0.108, 0.5, 9), { pos: [fx, y + 2.1, 0], color: [0.7, 0.7, 0.72] });
    for (let i = 0; i < Math.floor(L / 9); i++) for (const z of [-1, 1]) b.box(3, 0.8, 0.9, -L * 0.28 + i * 6, H + 2.9, z * (W * 0.47), { color: [0.7, 0.3, 0.1] });
    for (let i = 0; i < L / 2.6; i++) if (R() < 0.7) for (const z of [-1, 1]) b.box(0.42, 0.42, 0.06, -L * 0.42 + i * 1.9, H * 0.42, z * (W / 2 + 0.02), { glow: [1.2, 0.7, 0.3] });
  }
  const mx = cargo ? -L * 0.36 : -L * 0.08, top = y + 1.5 + L * 0.1;
  b.rod([mx, y, 0], [mx, top, 0], 0.1, { color: [0.5, 0.5, 0.55] });
  const lights = [[mx, top, 0]];
  if (bulbs) for (const [ex, ey] of [[L * 0.46, H + 0.6], [-L * 0.48, H + 0.8]]) for (let i = 0; i <= bulbs; i++) { // 燈串
    const k = i / bulbs, x = mx + (ex - mx) * k, yy = top + (ey - top) * k - Math.sin(k * Math.PI) * L * 0.035;
    b.add(new THREE.OctahedronGeometry(0.13, 0), { pos: [x, yy, 0], glow: [4, 2, 0.7] });
  }
  const m = b.mesh(propMaterial());
  m.userData.lights = lights;
  return m;
}

export function buildShips(scene) {
  const warm = [2.2, 1.2, 0.45], white = [1.6, 1.6, 1.45];
  const love = { tour: true, L: 13 };
  const ferry = { L: 34, W: 9, H: 3.2, decks: 3, hull: [0.16, 0.3, 0.42], strip: [2.0, 0.9, 0.25], windows: warm, bulbs: 22 };
  const cruise = { L: 48, W: 11, H: 4, decks: 4, hull: [0.55, 0.55, 0.62], strip: [1.5, 0.4, 1.7], windows: white, bulbs: 30 };
  const tug = { L: 17, W: 6, H: 2.4, decks: 2, hull: [0.45, 0.13, 0.08], strip: [2.0, 0.7, 0.2], windows: warm };
  const cargo = { L: 150, W: 22, H: 9, decks: 6, hull: [0.10, 0.14, 0.24], strip: [0.8, 0.5, 0.25], windows: warm, cargo: true };
  // [樣式, x, z, 航向, 速度 m/s]
  const defs = [
    [ferry, 88, -800, Math.PI * 0.93, 3.6],
    [cruise, -392, -800, Math.PI, 2.0],
    [tug, -120, -880, 0.25, 2.0],
    [love, -201, -830, 0, 6],
    [cargo, 160, -1240, Math.PI, 2.6],
    [ferry, -500, -735, Math.PI * 0.55, 1.6],
  ];
  // 船尾 V 形波紋
  const wakeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: uni(),
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: ATMOS + `varying vec2 vUv; varying vec3 vW; void main(){ float x=1.-vUv.x,y=abs(vUv.y-.5)*2.,w=.12+x*.8;
      float arm=exp(-pow((y-w)/.075,2.)), mid=exp(-pow(y/(.10+x*.25),2.))*.6*exp(-x*3.);
      float r=.55+.45*sin(x*60.-uTime*3.+y*9.); float n=.6+.4*hash2(floor(vW.xz*2.));
      gl_FragColor=vec4(vec3(.16,.17,.24)*(arm*r+mid)*n*exp(-x*2.6)*smoothstep(0.,.04,x)*(1.-fogAmount(vW)),1.); }`,
  });
  const ships = defs.map(([o, x, z, a, v], i) => { const m = o.tour ? tourBoat(i + 3) : boat(o, i + 3); m.rotation.y = a; scene.add(m);
    if (v > 0) { const k = new THREE.Mesh(new THREE.PlaneGeometry(o.L * 2.4, o.L * 1.1).rotateX(-Math.PI / 2).translate(-o.L * 1.5, 0.06, 0), wakeMat); k.renderOrder = 2; m.add(k); }
    return { m, x, z, a, v, L: o.L, i }; });
  return (t) => {
    for (const s of ships) {
      const d = s.v * (t - 20 * (s.z < -600 ? 1 : 0)), bob = Math.min(1, 14 / s.L);
      s.m.position.set(s.x + Math.cos(s.a) * d, 0.12 * bob * Math.sin(t * 0.9 + s.i), s.z - Math.sin(s.a) * d);
      s.m.rotation.x = 0.022 * bob * Math.sin(t * 0.8 + s.i * 2);
      s.m.rotation.z = 0.012 * bob * Math.sin(t * 0.65 + s.i);
    }
  };
}

// ---------- 對岸：貨櫃起重機與山影 ----------
export function buildFarShore(scene, points) {
  const b = new Builder(), R = rng(9), st = { color: [0.42, 0.22, 0.16] };
  b.box(3400, 3, 400, 0, 0.2, -1960, { color: [0.12, 0.12, 0.16] });
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 62, z = -1745, up = i % 3 === 0;
    for (const dx of [-9, 9]) for (const dz of [-9, 9]) b.box(1.8, 44, 1.8, x + dx, 22, z + dz, st);
    b.box(20, 2.4, 20, x, 44, z, st); b.rod([x, 44, z], [x, 66, z], 1, st);
    if (up) b.rod([x, 46, z + 9], [x, 92, z + 34], 1.4, st); else b.box(3, 2.4, 92, x, 46, z + 26, st);
    points.add([x, up ? 93 : 68, up ? z + 34 : z], [2.4, 0.12, 0.08], 8, [0, 0, 0, -(1.5 + R())]);
    points.add([x, 42, z + 10], [2.2, 1.3, 0.55], 26);
  }
  for (let i = 0; i < 130; i++) points.add([-1500 + i * 23 + R() * 12, 5 + R() * 5, -1758], [1.5, 0.7 + R() * 0.3, 0.25], 12 + R() * 8);
  for (let i = 0; i < 16; i++) b.add(new THREE.ConeGeometry(190 + R() * 150, 90 + R() * 110, 7), { color: [0.10, 0.10, 0.18], pos: [-1700 + i * 230, 30, -2350 - R() * 200], rot: [0, R() * 6, 0] });
  // 港內航標
  for (const [x, z, c] of [[70, -690, [0.1, 2.2, 0.6]], [-10, -960, [2.4, 0.2, 0.1]], [120, -900, [0.1, 2.2, 0.6]]]) {
    b.add(new THREE.ConeGeometry(1.1, 3.4, 6), { pos: [x, 1.6, z], color: [0.4, 0.4, 0.4] });
    points.add([x, 3.8, z], c, 7, [0, 0, 0, -3]);
  }
  const m = b.mesh(propMaterial()); m.frustumCulled = false; scene.add(m);
}

// ---------- 夢時代式摩天輪 ----------
export function buildWheel(scene, points) {
  const b = new Builder(), r = 44, cy = 74, st = { color: [0.5, 0.5, 0.58] };
  b.box(110, 26, 40, 0, 14, 12, { color: [0.16, 0.15, 0.2] });
  for (let y = 5; y < 26; y += 5) b.box(108, 0.5, 0.3, 0, y, -8.2, { glow: [0.9, 0.42, 0.14] });
  for (const z of [-4, 4]) for (const s of [-1, 1]) b.rod([s * 22, 27, z * 2], [0, cy, z], 1.1, st);
  const wheel = new Builder(), N = 36;
  for (const z of [-2.6, 2.6]) for (let i = 0; i < N; i++) {
    const p = (k, q) => [Math.cos(k / N * 6.28319) * q, Math.sin(k / N * 6.28319) * q, z];
    wheel.rod(p(i, r), p(i + 1, r), 0.42, { glow: [1.5, 1.5, 1.5], fx: 1 }).rod(p(i, r * 0.72), p(i + 1, r * 0.72), 0.2, { glow: [0.8, 0.8, 0.8], fx: 1 });
    if (i % 2 === 0) wheel.rod(p(i, 2), p(i, r), 0.16, { glow: [0.75, 0.75, 0.75], fx: 1 });
  }
  for (let i = 0; i < N; i += 2) wheel.add(new THREE.IcosahedronGeometry(1.9, 1), { pos: [Math.cos(i / N * 6.28319) * (r + 1), Math.sin(i / N * 6.28319) * (r + 1), 0], color: [0.6, 0.6, 0.7], glow: [0.7, 0.4, 0.16] });
  const G = new THREE.Group(), w = wheel.mesh(propMaterial());
  G.position.copy(WHEEL); G.rotation.y = -0.12; w.position.y = cy; G.add(b.mesh(propMaterial()), w); scene.add(G);
  points.add([WHEEL.x, cy, WHEEL.z - 8], [0.16, 0.12, 0.34], 120);
  return (t) => { w.rotation.z = t * 0.045; };
}

// ---------- 城市後方的山影 ----------
export function buildMountains(scene) {
  const pos = [], N = 90;
  for (const [z, h, y0] of [[1900, 230, 1], [2300, 330, 4]]) {
    const H = (i) => { const u = i / N * 6.283; return h * (0.42 + 0.22 * Math.sin(u * 1.3 + y0) + 0.16 * Math.sin(u * 3.1 + y0 * 2) + 0.08 * Math.sin(u * 7.7) + 0.05 * Math.sin(u * 17.0 + y0)); };
    for (let i = 0; i < N; i++) { const x0 = -3200 + i * 70, x1 = x0 + 70; pos.push(x0, 0, z, x1, H(i + 1), z + 90, x0, H(i), z + 90, x0, 0, z, x1, 0, z, x1, H(i + 1), z + 90); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: uni(),
    vertexShader: `varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: ATMOS + `varying vec3 vW; void main(){ vec3 h=hazeColor(normalize(vW-cameraPosition)); gl_FragColor=vec4(mix(h*.95,h*vec3(.42,.46,.62),smoothstep(10.,190.,vW.y)),1.); }`,
  }));
  m.frustumCulled = false; scene.add(m);
}
