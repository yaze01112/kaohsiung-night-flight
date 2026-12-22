import * as THREE from 'three';
import { ATMOS, shared, propMaterial, pointMaterial } from './glsl.js';
import { Builder, PointCloud, rng } from './builder.js';
import { Buildings } from './city.js';
import { BRIDGE_Z, MOUTH_Z, MUSIC, TOWER, WHEEL, RIVER_HALF, riverX, riverAngle } from './path.js';

// ---------- 拱橋 ----------
export function buildBridge(scene, points) {
  const b = new Builder(), steel = { color: [0.5, 0.52, 0.62] }, L = 66, H = 21;
  b.box(L + 40, 1.3, 13, 0, 8.6, 0, { color: [0.36, 0.36, 0.42] });
  for (let x = -L / 2; x <= L / 2; x += 6) b.box(0.6, 0.9, 12.4, x, 7.6, 0, { color: [0.4, 0.36, 0.36] });
  for (const s of [-1, 1]) {
    const z = s * 6.2;
    b.box(L + 40, 0.18, 0.22, 0, 8.25, z + s * 0.4, { glow: [2.6, 1.1, 0.3] });
    b.box(L + 40, 0.1, 0.1, 0, 10.4, z, steel);
    for (let i = 0; i < 26; i++) { // 拱肋
      const f = (k) => { const u = k / 26 * 2 - 1; return [u * L / 2, 9 + H * (1 - u * u), z * (1 - 0.25 * (1 - u * u))]; };
      const p = f(i), q = f(i + 1);
      b.rod(p, q, 0.55, steel);
      const up = (v) => [v[0], v[1] + 0.35, v[2] + s * 0.5];
      b.rod(up(p), up(q), 0.16, { glow: [1.5, 1.5, 1.5], fx: 1 });
      if (i > 1 && i % 2 === 0) b.rod([p[0], 9, z], p, 0.07, { color: [0.7, 0.7, 0.8], glow: [0.05, 0.04, 0.09] });
    }
  }
  for (const u of [-0.45, -0.15, 0.15, 0.45]) { const y = 9 + H * (1 - u * u), w = 6.2 * (1 - 0.25 * (1 - u * u)); b.rod([u * L / 2, y, -w], [u * L / 2, y, w], 0.3, steel); }
  for (const x of [-RIVER_HALF - 4, RIVER_HALF + 4]) b.box(4, 9, 11, x, 3.6, 0, { color: [0.42, 0.4, 0.44] });
  // 橋面側板、縱樑、欄杆柱、橋墩線腳
  for (const s of [-1, 1]) {
    for (let x = -52; x <= 52; x += 2) b.box(0.07, 1.2, 0.07, x, 9.8, s * 6.2, steel);
    for (const y of [9.6, 10.0]) b.box(L + 40, 0.05, 0.05, 0, y, s * 6.2, steel);
    for (let x = -51; x <= 51; x += 3) b.box(0.12, 0.95, 0.16, x, 8.75, s * 6.55, { color: [0.26, 0.26, 0.32] });
    for (let x = -46; x <= 46; x += 23) { b.rod([x, 9, s * 5.7], [x, 14.5, s * 5.7], 0.08, steel); b.box(0.3, 0.12, 1.1, x, 14.5, s * 5.2, { glow: [5, 2.6, 1] }); points.add([riverX(BRIDGE_Z) + x, 14.3, BRIDGE_Z + s * 5.2], [1.1, 0.5, 0.16], 7); }
    for (const px of [-RIVER_HALF - 4, RIVER_HALF + 4]) for (const y of [2.4, 4.2, 6]) b.box(4.2, 0.12, 11.2, px, y, 0, { color: [0.24, 0.23, 0.28] });
  }
  for (const z of [-4, -1.4, 1.4, 4]) b.box(L + 20, 0.7, 0.3, 0, 7.65, z, { color: [0.3, 0.27, 0.28] });
  for (let i = 0; i < 6; i++) { // 兩道拱之間的 X 形橫撐
    const f = (u, s) => [u * L / 2, 9 + H * (1 - u * u), s * 6.2 * (1 - 0.25 * (1 - u * u))], a = -0.6 + i * 0.2, c = a + 0.2;
    b.rod(f(a, -1), f(c, 1), 0.13, steel); b.rod(f(a, 1), f(c, -1), 0.13, steel);
  }
  // 橋腹投射燈：穿越時從頭頂掠過
  for (let x = -20; x <= 20; x += 8) b.box(0.5, 0.1, 8, x, 7.1, 0, { glow: [2.4, 1.05, 0.34] });
  const m = b.mesh(propMaterial());
  m.position.set(riverX(BRIDGE_Z), 0, BRIDGE_Z); m.rotation.y = riverAngle(BRIDGE_Z);
  scene.add(m);
  for (let i = 0; i < 16; i++) {
    const d = i % 2 ? 1 : -1;
    points.add([riverX(BRIDGE_Z) - d * 150, 10.4, BRIDGE_Z + d * 2.5], d > 0 ? [1.6, 1.25, 0.8] : [1.7, 0.12, 0.06], 2.2, [d * 300, 0, 0, 0.05 + i * 0.0011]);
  }
}

// ---------- 流行音樂中心：兩座蜂巢塔、波浪屋頂、鯨魚群 ----------
const hexMaterial = () => new THREE.ShaderMaterial({
  uniforms: { uTime: shared.uTime }, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vUv; varying vec3 vN,vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: ATMOS + /* glsl */ `
    varying vec2 vUv; varying vec3 vN,vW;
    vec4 hex(vec2 p){ const vec2 r=vec2(1.,1.7320508); vec2 h=r*.5,a=mod(p,r)-h,b=mod(p-h,r)-h; vec2 g=dot(a,a)<dot(b,b)?a:b; vec2 q=abs(g); return vec4(.5-max(dot(q,r*.5),q.x),length(g),p-g); }
    vec3 pal(float t){ vec3 c=mix(vec3(.05,.65,1.5),vec3(.85,.16,1.35),smoothstep(0.,.45,t)); c=mix(c,vec3(1.7,.30,.45),smoothstep(.4,.72,t)); return mix(c,vec3(1.7,.85,.22),smoothstep(.72,1.,t)); }
    void main(){
      vec4 h=hex(vUv); float fw=max(fwidth(vUv.x),fwidth(vUv.y));
      float panel=smoothstep(.045-fw,.045+fw,h.x), inner=smoothstep(.12-fw,.12+fw,h.x);
      float rnd=hash2(floor(h.zw*2.+.5));
      float wave=.5+.5*sin(h.w*.28+h.z*.16-uTime*1.15);
      float beat=pow(.5+.5*sin(h.w*.55-uTime*2.4+rnd*1.5),3.);
      float on=.30+.55*wave+.9*beat*step(.35,rnd);
      vec3 col=pal(clamp(wave*.75+rnd*.2+.05,0.,1.));
      float sub=smoothstep(.0,.06+fw,abs(fract(vUv.y*4.)-.5)); // 面板內的百葉細線
      float nearF=1.-smoothstep(.02,.09,fw);
      vec3 V=normalize(cameraPosition-vW), n=normalize(vN); if(dot(n,V)<0.) n=-n;
      float dead=step(rnd,.10);
      vec3 c=col*on*.50*mix(.40,1.15,smoothstep(.5,.0,h.y))*mix(1.,.72+.28*sub,nearF)*mix(.62,1.,inner)*panel*(1.-dead*.85);
      c+=vec3(.02,.024,.045)*(1.-panel);                                             // 骨架
      c+=hazeColor(reflect(-V,n))*pow(1.-max(dot(n,V),0.),3.)*1.2*panel;               // 玻璃反光
      c+=vec3(.012,.016,.035)*(.6+.4*n.y);
      gl_FragColor=vec4(applyFog(c,vW),1.);
    }`,
});

function hexTower(height, r0, lean, twist, cell) {
  // 六角斷面放樣：腰身外鼓、往上收、整體傾斜
  const S = 6, N = 16, pos = [], uv = [], ring = [];
  for (let j = 0; j <= N; j++) {
    const k = j / N, r = r0 * (0.72 + 0.42 * Math.sin(k * 2.5 + 0.25) - 0.28 * k), a0 = twist * k, row = [];
    for (let i = 0; i <= S; i++) {
      const a = a0 + (i / S) * Math.PI * 2;
      row.push([Math.cos(a) * r + lean[0] * k * k, k * height + (j === N ? Math.cos(a) * r * 0.45 : 0), Math.sin(a) * r * 0.8 + lean[1] * k * k]);
    }
    ring.push(row);
  }
  const u = (i) => Math.round((r0 * 6.4) / cell / 2) * 2 * i / S; // 六角格繞一圈接得起來
  for (let j = 0; j < N; j++) for (let i = 0; i < S; i++) {
    const A = [ring[j][i], u(i), j], B = [ring[j][i + 1], u(i + 1), j], C = [ring[j + 1][i], u(i), j + 1], D = [ring[j + 1][i + 1], u(i + 1), j + 1];
    for (const [p, uu, jj] of [A, C, B, B, C, D]) { pos.push(...p); uv.push(uu, (jj / N) * height / cell); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.userData.ring = ring;
  return g;
}

function waveRoof(w, d, cell) {
  const NX = 44, NZ = 10, pos = [], uv = [];
  const f = (i, j) => {
    const x = (i / NX - 0.5) * w, z = (j / NZ - 0.5) * d, k = i / NX;
    const arch = 1 - Math.pow(Math.abs(j / NZ - 0.5) * 2, 2.4);
    const y = 3 + arch * (8 + 5.5 * Math.sin(k * 9.4 + 0.5) + 7 * k) * Math.pow(Math.sin(Math.PI * Math.min(1, k * 0.97 + 0.03)), 0.45);
    return [[x, y, z], [x / cell, z / cell]];
  };
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++)
    for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) { const [p, t] = f(i + a, j + b); pos.push(...p); uv.push(...t); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export function buildMusicCenter(scene, points) {
  const G = new THREE.Group(), hex = hexMaterial();
  G.position.copy(MUSIC);
  const zShore = MOUTH_Z - MUSIC.z; // 岸邊在本地座標的 z
  const b = new Builder(), stone = { color: [0.4, 0.38, 0.42] }, zEnd = -62;
  const len = zShore - zEnd + 6, zc = (zShore + zEnd) / 2 + 3;
  b.box(104, 3.4, len, 0, 0.1, zc, stone);
  const led = { glow: [0.25, 0.75, 1.7] };
  b.box(104.4, 0.16, 0.2, 0, 1.3, zEnd - 0.1, led);
  for (const s of [-1, 1]) b.box(0.2, 0.16, len, s * 52.1, 1.3, zc, led);
  // 玻璃大廳：立柱、樓板、室內光與人影
  const R = rng(5);
  b.box(64, 0.3, 18, -4, 5.1, 34, { color: [0.3, 0.3, 0.34] }).box(66, 0.5, 20, -4, 8.3, 34, { color: [0.16, 0.16, 0.2] });
  for (let x = -36; x < 28; x += 4) for (const y of [3.4, 6.7]) { const k = 0.14 + R() * 0.4; b.box(3.7, 3, 0.1, x + 2, y, 24.2, { color: [0, 0, 0], glow: [k, k * 0.5, k * 0.18] }).box(3.7, 3, 0.1, x + 2, y, 43.8, { color: [0, 0, 0], glow: [k, k * 0.5, k * 0.18] }); }
  for (let z = 25; z < 43; z += 3) for (const x of [-37, 29]) b.box(0.1, 6, 2.7, x, 5, z + 1.5, { color: [0, 0, 0], glow: [0.5, 0.26, 0.09] });
  for (let x = -36; x <= 28; x += 4) for (const z of [23.9, 44.1]) b.box(0.22, 6.6, 0.3, x, 5.05, z, { color: [0.2, 0.2, 0.25] });
  // 廣場鋪面燈線、階梯、行人
  for (let x = -44; x <= 44; x += 8) b.box(0.10, 0.04, 82, x, 1.82, -19, { glow: [0.22, 0.13, 0.06] });
  for (let k = 0; k < 4; k++) b.box(70 - k * 3, 0.28, 1.2, -4, 1.9 + k * 0.26, 18 + k * 1.2, { color: [0.45, 0.42, 0.42], glow: k === 0 ? [0.1, 0.05, 0.02] : [0, 0, 0] });
  for (let i = 0; i < 90; i++) {
    const x = -47 + R() * 94, z = -58 + R() * 72; if (Math.hypot(x - 20, z + 8) < 17 || Math.hypot(x + 14, z + 14) < 15) continue;
    const col = [[0.5, 0.2, 0.16], [0.2, 0.26, 0.45], [0.5, 0.46, 0.4]][i % 3];
    b.box(0.34, 0.8, 0.24, x, 2.2, z, { color: [0.08, 0.09, 0.14] }).box(0.44, 0.65, 0.28, x, 2.92, z, { color: col }).add(new THREE.OctahedronGeometry(0.16, 0), { pos: [x, 3.42, z], color: [0.5, 0.38, 0.3] });
  }
  for (const s of [-1, 1]) for (let z = -58; z < zShore - 3; z += 2) b.box(0.06, 1.1, 0.06, s * 51.4, 2.35, z);
  for (let x = -51; x <= 51; x += 2) b.box(0.06, 1.1, 0.06, x, 2.35, zEnd + 0.7);
  for (const y of [2.4, 2.9]) { b.box(103, 0.05, 0.05, 0, y, zEnd + 0.7); for (const s of [-1, 1]) b.box(0.05, 0.05, len, s * 51.4, y, zc); }
  // 棕櫚
  const palm = (x, z) => {
    const h = 5.5 + R() * 2.5, lx = (R() - 0.5) * 0.9; b.rod([x, 1.8, z], [x + lx, 1.8 + h, z], 0.15, { color: [0.3, 0.23, 0.17] });
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28 + R(), c = Math.cos(a), d = Math.sin(a), y = 1.8 + h;
      b.rod([x + lx, y, z], [x + lx + c * 1.3, y + 0.45, z + d * 1.3], 0.13, { color: [0.14, 0.28, 0.13] }).rod([x + lx + c * 1.3, y + 0.45, z + d * 1.3], [x + lx + c * 2.7, y - 0.55, z + d * 2.7], 0.09, { color: [0.16, 0.3, 0.13] }); }
  };
  for (let z = -50; z < 100; z += 13) { palm(46.5, z); palm(-46.5, z + 5); }
  for (let x = -48; x <= 48; x += 12) { b.rod([x, 1.8, zEnd + 3], [x, 5, zEnd + 3], 0.08); points.add([x, 5.2, zEnd + 3], [1.3, 0.6, 0.2], 5); }
  for (let z = zEnd + 14; z < zShore; z += 13) for (const s of [-1, 1]) { b.rod([s * 49, 1.8, z], [s * 49, 5, z], 0.08); points.add([s * 49, 5.2, z], [1.3, 0.6, 0.2], 5); }

  const t1 = new THREE.Mesh(hexTower(74, 15, [9, -5], 0.5, 2.7), hex); t1.position.set(20, 1.8, -8);
  const t2 = new THREE.Mesh(hexTower(55, 12.5, [-8, -4], -0.45, 2.7), hex); t2.position.set(-14, 1.8, -14);
  // 稜線燈條：把六角斷面的折面勾出來
  for (const t of [t1, t2]) {
    const ring = t.geometry.userData.ring, o = t.position;
    const P = (p, k = 1) => [o.x + p[0] * k, o.y + p[1], o.z + p[2] * k];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 16; j++) b.rod(P(ring[j][i]), P(ring[j + 1][i]), 0.16, { color: [0.5, 0.5, 0.6], glow: [0.55, 0.7, 1.1] });
    for (let i = 0; i < 6; i++) b.rod(P(ring[16][i]), P(ring[16][i + 1]), 0.28, { glow: [1.6, 1.3, 1.5] });
    const top = new THREE.BufferGeometry().setFromPoints([...Array(4).keys()].flatMap((i) => [ring[16][0], ring[16][i + 2], ring[16][i + 1]].map((p) => new THREE.Vector3(...P(p)))));
    b.add(top, { color: [0.12, 0.12, 0.18] });
  }
  const roof = new THREE.Mesh(waveRoof(86, 36, 3), hex); roof.position.set(-4, 4, 34);
  G.add(t1, t2, roof, b.mesh(propMaterial()));
  // 鯨魚群：岸邊五座圓背小屋
  for (let i = 0; i < 5; i++) {
    const w = new THREE.Mesh(waveRoof(15, 9, 1.7), hex);
    w.scale.set(1, 0.42, 1); w.position.set(-40 + i * 19, 0.6, -47 + Math.sin(i * 1.7) * 3); w.rotation.y = 0.35 + R() * 0.3;
    G.add(w);
  }
  // 塔底光暈與塔頂警示
  points.add([20, 12, -8], [0.35, 0.16, 0.6], 70); points.add([-14, 10, -14], [0.1, 0.28, 0.6], 60);
  points.add([29, 84, -13], [2.4, 0.12, 0.08], 5, [0, 0, 0, -2]);
  scene.add(G);
  return G.position;
}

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
  const s = new THREE.Shape(); // 俯視船形，船頭朝 +x
  s.moveTo(-L / 2, -W / 2); s.lineTo(L * 0.28, -W / 2); s.quadraticCurveTo(L * 0.42, -W * 0.4, L / 2, 0);
  s.quadraticCurveTo(L * 0.42, W * 0.4, L * 0.28, W / 2); s.lineTo(-L / 2, W / 2);
  b.add(new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false, curveSegments: 3 }), { color: hull, rot: [-Math.PI / 2, 0, 0], pos: [0, -0.4, 0] });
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
  const love = { L: 13, W: 3.8, H: 1.5, decks: 1, hull: [0.5, 0.5, 0.55], strip: [0.3, 1.0, 2.2], windows: warm, bulbs: 12 };
  const ferry = { L: 34, W: 9, H: 3.2, decks: 3, hull: [0.16, 0.3, 0.42], strip: [2.0, 0.9, 0.25], windows: warm, bulbs: 22 };
  const cruise = { L: 48, W: 11, H: 4, decks: 4, hull: [0.55, 0.55, 0.62], strip: [1.5, 0.4, 1.7], windows: white, bulbs: 30 };
  const tug = { L: 17, W: 6, H: 2.4, decks: 2, hull: [0.45, 0.13, 0.08], strip: [2.0, 0.7, 0.2], windows: warm };
  const cargo = { L: 150, W: 22, H: 9, decks: 6, hull: [0.10, 0.14, 0.24], strip: [0.8, 0.5, 0.25], windows: warm, cargo: true };
  // [樣式, x, z, 航向, 速度 m/s]
  const defs = [
    [love, riverX(-150) - 13, -150, -Math.PI / 2, 1.6],
    [love, riverX(-330) + 13, -330, Math.PI / 2, 1.8],
    [ferry, 88, -800, Math.PI * 0.93, 3.6],
    [cruise, -392, -800, Math.PI, 2.0],
    [tug, -120, -880, 0.25, 2.0],
    [love, -201, -830, 0, 6],
    [cargo, 160, -1240, Math.PI, 2.6],
    [ferry, -500, -735, Math.PI * 0.55, 1.6],
  ];
  const sampan = { L: 7, W: 2.1, H: 1.0, decks: 0, hull: [0.36, 0.2, 0.12], strip: [0.5, 0.25, 0.08], windows: warm };
  for (const [z, s] of [[18, 1], [-34, -1], [-46, -1], [-96, 1], [-205, 1], [-262, -1], [-388, 1], [-506, -1]]) defs.push([sampan, riverX(z) + s * (RIVER_HALF - 1.9), z, Math.PI / 2 - riverAngle(z) * -1, 0]);
  // 船尾 V 形波紋
  const wakeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: ATMOS + `varying vec2 vUv; varying vec3 vW; void main(){ float x=1.-vUv.x,y=abs(vUv.y-.5)*2.,w=.12+x*.8;
      float arm=exp(-pow((y-w)/.075,2.)), mid=exp(-pow(y/(.10+x*.25),2.))*.6*exp(-x*3.);
      float r=.55+.45*sin(x*60.-uTime*3.+y*9.); float n=.6+.4*hash2(floor(vW.xz*2.));
      gl_FragColor=vec4(vec3(.16,.17,.24)*(arm*r+mid)*n*exp(-x*2.6)*smoothstep(0.,.04,x)*(1.-fogAmount(vW)),1.); }`,
  });
  const ships = defs.map(([o, x, z, a, v], i) => { const m = boat(o, i + 3); m.rotation.y = a; scene.add(m);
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
    side: THREE.DoubleSide, uniforms: { uTime: shared.uTime },
    vertexShader: `varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: ATMOS + `varying vec3 vW; void main(){ vec3 h=hazeColor(normalize(vW-cameraPosition)); gl_FragColor=vec4(mix(h*.95,h*vec3(.42,.46,.62),smoothstep(10.,190.,vW.y)),1.); }`,
  }));
  m.frustumCulled = false; scene.add(m);
}
