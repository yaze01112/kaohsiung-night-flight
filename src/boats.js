// 愛河上的船：愛之船（遊船）與舢舨。船頭朝 +x，水線在 y=0
import * as THREE from 'three';
import { Builder, PointCloud, rng } from './builder.js';
import { ATMOS, uni, propMaterial, pointMaterial } from './glsl.js';
import { riverX, riverAngle, RIVER_HALF } from './path.js';

// 由多個橫斷面放樣出的船殼（平滑法線）
export function hullGeometry(L, W, H, draft = 0.4, { sheer = 0.35, bow = 2.2, stern = 0.82, flare = 0.78 } = {}) {
  const NS = 28, NP = 12, pos = [], idx = [];
  for (let i = 0; i <= NS; i++) {
    const u = i / NS, x = (u - 0.5) * L, f = 1 - Math.pow(Math.max(0, (u - 0.45) / 0.55), bow), a = Math.min(1, stern + (1 - stern) * u * 5);
    const hw = (W / 2) * Math.max(0.015, Math.sqrt(Math.max(0, f)) * a), top = H + sheer * Math.pow(Math.max(0, u - 0.35) / 0.65, 2) + 0.06 * (1 - u), rake = Math.pow(Math.max(0, u - 0.6) / 0.4, 2) * 0.7;
    for (let j = 0; j <= NP; j++) {
      const k = (j / NP) * 2 - 1, s = Math.sign(k), q = Math.abs(k); // 左舷頂 → 龍骨 → 右舷頂
      const y = -draft + (top + draft) * Math.pow(q, 1.7), w = hw * Math.pow(q, 0.42) * (flare + (1 - flare) * Math.max(0, y) / top);
      pos.push(x + rake * (y / top), y, s * w);
    }
  }
  const n = NP + 1;
  for (let i = 0; i < NS; i++) for (let j = 0; j < NP; j++) { const a = i * n + j, b = a + n; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const st = pos.length / 3; pos.push(-L / 2, H * 0.4, 0); for (let j = 0; j < NP; j++) idx.push(st, j, j + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function nameplate(text, bg, fg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128); g.fillStyle = fg; g.font = '900 88px "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  [...text].forEach((ch, i) => g.fillText(ch, 256 + (i - (text.length - 1) / 2) * 130, 68));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.ShaderMaterial({ uniforms: uni({ tA: { value: t } }), vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: ATMOS + `uniform sampler2D tA; varying vec2 vUv; varying vec3 vW; void main(){ gl_FragColor=vec4(applyFog(texture2D(tA,vUv).rgb*1.5,vW),1.); }` });
}

export function tourBoat(seed) {
  const b = new Builder(), R = rng(seed), L = 13.6, W = 3.7, H = 1.05, deck = 0.72, roof = 3.05;
  const white = { color: [0.72, 0.72, 0.70] }, wood = { color: [0.34, 0.20, 0.11] }, chrome = { color: [0.62, 0.63, 0.66] }, navy = { color: [0.05, 0.10, 0.24] };
  const lit = (c, k = 0.42) => ({ color: c, glow: [c[0] * k * 1.5, c[1] * k, c[2] * k * 0.55] }); // 艙內被暖燈照亮的物件
  b.add(hullGeometry(L, W, H), { ...white, smooth: true });
  b.add(hullGeometry(L * 1.004, W * 1.012, 0.42, 0.42, { sheer: 0.16 }), { ...navy, smooth: true });
  b.box(L * 0.80, 0.05, W * 0.86, -L * 0.075, deck, 0, lit([0.40, 0.26, 0.15], 0.35));
  b.add(new THREE.CylinderGeometry(W * 0.42, W * 0.42, 0.05, 20, 1, false, 0, Math.PI).scale(1, 1, 1), { ...lit([0.40, 0.26, 0.15], 0.2), pos: [L * 0.325, deck + 0.02, 0] });
  // 舷緣木條、碰墊、水線燈
  for (const s of [-1, 1]) {
    let p = null;
    for (let i = 0; i <= 26; i++) {
      const u = i / 26, f = 1 - Math.pow(Math.max(0, (u - 0.45) / 0.55), 2.2), hw = (W / 2) * Math.sqrt(Math.max(0.0004, f)) * Math.min(1, 0.82 + 0.9 * u), top = H + 0.35 * Math.pow(Math.max(0, u - 0.35) / 0.65, 2) + 0.06 * (1 - u), rk = Math.pow(Math.max(0, u - 0.6) / 0.4, 2) * 0.7;
      const q = [(u - 0.5) * L + rk, top, s * hw];
      if (p) { b.rod(p, q, 0.05, wood); if (i < 20) b.rod([p[0], p[1] - 0.42, p[2] * 0.985], [q[0], q[1] - 0.42, q[2] * 0.985], 0.018, { glow: [0.35, 1.0, 2.0] }); }
      if (u > 0.62 && u < 0.99) { // 船頭欄杆
        const t = [q[0], q[1] + 0.85, q[2] * 0.97]; b.rod(q, t, 0.018, chrome);
        if (b._t && b._t[3] === s) { b.rod(b._t.slice(0, 3), t, 0.026, chrome); b.rod([b._t[0], b._t[1] - 0.42, b._t[2]], [t[0], t[1] - 0.42, t[2]], 0.012, chrome); }
        b._t = [...t, s];
      }
      p = q;
    }
    b._t = null;
    for (let i = 0; i < 5; i++) b.add(new THREE.CapsuleGeometry(0.1, 0.34, 4, 10), { color: [0.06, 0.06, 0.07], smooth: true, pos: [-5 + i * 2.1, 0.72, s * (W / 2 + 0.07)] });
    // 立柱、側欄、窗下板
    const x0 = -6.1, x1 = 2.5, z = s * (W / 2 - 0.18);
    for (let i = 0; i <= 6; i++) { const x = x0 + ((x1 - x0) * i) / 6; b.rod([x, 1.05, z], [x * 0.985 + 0.04, roof, z * 0.94], 0.032, white); }
    b.box(x1 - x0, 0.45, 0.05, (x0 + x1) / 2, 1.28, z, lit([0.62, 0.62, 0.60], 0.10)); b.rod([x0, 1.72, z], [x1, 1.72, z], 0.026, wood);
    for (let i = 0; i <= 24; i++) b.rod([x0 + ((x1 - x0) * i) / 24, 1.5, z], [x0 + ((x1 - x0) * i) / 24, 1.72, z], 0.009, chrome);
    // 屋簷燈串（垂墜弧線）與簷燈條
    for (let i = 0; i < 34; i++) { const u = i / 33, x = x0 - 0.4 + u * (x1 - x0 + 0.9), sag = 0.16 * Math.abs(Math.sin(u * Math.PI * 6)); b.add(new THREE.OctahedronGeometry(0.036, 1), { glow: [4.6, 2.4, 0.9], pos: [x, roof - 0.02 - sag, s * (W / 2 + 0.04)] }); }
    b.box(x1 - x0, 0.03, 0.05, (x0 + x1) / 2, roof - 0.04, s * (W / 2 - 0.45), { glow: [1.5, 0.86, 0.4] });
  }
  // 弧形頂棚
  const cv = new THREE.CylinderGeometry(4.6, 4.6, 9.6, 28, 1, true, -0.44, 0.88).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
  cv.computeBoundingBox(); const bb = cv.boundingBox; cv.translate(-1.75, roof - bb.min.y, 0);
  b.add(cv, { color: [0.55, 0.12, 0.09], smooth: true }); b.box(9.6, 0.04, W * 0.98, -1.75, roof, 0, lit([0.62, 0.52, 0.40], 0.22));
  for (const s of [-1, 1]) b.box(9.7, 0.2, 0.05, -1.75, roof + 0.06, s * (W / 2 - 0.02), { color: [0.50, 0.10, 0.07], glow: [0.10, 0.02, 0.012] });
  for (let x = -5.6; x < 2.4; x += 1.6) { b.box(0.05, 0.06, W, x, roof - 0.05, 0, lit([0.45, 0.28, 0.16], 0.5)); b.add(new THREE.SphereGeometry(0.13, 12, 9), { color: [0.7, 0.2, 0.1], glow: [2.6, 0.62, 0.20], smooth: true, pos: [x + 0.8, roof - 0.32, 0] }); } // 紅燈籠
  // 桅杆與斜拉燈串
  b.rod([2.9, 1.2, 0], [2.9, 5.0, 0], 0.035, white);
  for (const [ex, ey, ez] of [[6.9, 2.4, 0], [-6.4, 3.6, 1.2], [-6.4, 3.6, -1.2]]) for (let i = 0; i <= 20; i++) { const u = i / 20, y = 5 + (ey - 5) * u - Math.sin(u * Math.PI) * 0.45; b.add(new THREE.OctahedronGeometry(0.032, 1), { glow: [4.8, 2.7, 1.1], pos: [2.9 + (ex - 2.9) * u, y, ez * u] }); }
  // 駕駛台、座椅、乘客
  b.box(0.7, 0.85, 1.1, 2.9, 1.15, 0, lit([0.5, 0.34, 0.2], 0.15)).box(0.05, 0.6, 1.5, 3.2, 1.9, 0, { color: [0.10, 0.13, 0.17] });
  const shirts = [[0.60, 0.20, 0.16], [0.18, 0.30, 0.50], [0.62, 0.55, 0.42], [0.24, 0.42, 0.34], [0.62, 0.62, 0.62], [0.48, 0.30, 0.46]];
  for (let r = 0; r < 7; r++) for (const s of [-1, 1]) {
    const x = -5.6 + r * 1.12, z = s * 0.98;
    b.box(0.42, 0.07, 1.25, x, deck + 0.46, z, lit([0.36, 0.22, 0.13])).box(0.06, 0.5, 1.25, x - 0.22, deck + 0.74, z, lit([0.36, 0.22, 0.13])).box(0.3, 0.42, 0.06, x, deck + 0.22, z, lit([0.2, 0.2, 0.2], 0.2));
    for (const dz of [-0.32, 0.32]) if (R() < 0.62) {
      const c = shirts[Math.floor(R() * 6)], turn = (R() - 0.5) * 0.3;
      b.add(new THREE.CapsuleGeometry(0.17, 0.30, 4, 10).scale(0.8, 1, 1.1), { ...lit(c, 0.35), smooth: true, pos: [x, deck + 0.82, z + dz], rot: [0, turn, -0.06] })
        .add(new THREE.SphereGeometry(0.105, 12, 10).scale(1, 1.15, 0.9), { ...lit([0.50, 0.34, 0.25], 0.4), smooth: true, pos: [x + 0.04, deck + 1.30, z + dz] })
        .add(new THREE.SphereGeometry(0.115, 10, 8, 0, 6.3, 0, 1.7), { color: [0.03, 0.025, 0.02], smooth: true, pos: [x + 0.01, deck + 1.325, z + dz] })
        .add(new THREE.CapsuleGeometry(0.07, 0.3, 3, 8), { color: [0.08, 0.09, 0.13], smooth: true, pos: [x + 0.22, deck + 0.52, z + dz], rot: [0, 0, 1.5] });
    }
  }
  for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.25, 0.065, 8, 20), { color: [0.62, 0.13, 0.07], smooth: true, pos: [2.0, 1.32, s * (W / 2 - 0.10)] });
  const G = new THREE.Group(), pc = new PointCloud(), mat = nameplate('愛之船', '#8c1410', '#ffe9c0');
  G.add(b.mesh(propMaterial()));
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.46), mat); p.position.set(-2.2, 1.29, s * (W / 2 - 0.14)); p.rotation.y = s > 0 ? 0 : Math.PI; G.add(p); }
  for (let x = -5; x < 3; x += 2.6) pc.add([x, roof - 0.35, 0], [0.22, 0.10, 0.035], 3.4);
  pc.add([2.9, 5.05, 0], [0.7, 0.65, 0.55], 1.2); pc.add([6.9, 1.7, -0.3], [0.1, 1.4, 0.4], 0.9); pc.add([6.9, 1.7, 0.3], [1.6, 0.1, 0.05], 0.9);
  G.add(pc.mesh(pointMaterial()));
  return G;
}

export function sampan(seed) { // 繫在岸邊的舢舨，蓋著帆布
  const b = new Builder(), R = rng(seed), L = 6.2, W = 1.75, c = [[0.10, 0.26, 0.36], [0.36, 0.12, 0.08], [0.14, 0.28, 0.20]][seed % 3];
  b.add(hullGeometry(L, W, 0.62, 0.25, { sheer: 0.42, bow: 2.6 }), { color: c, smooth: true }).box(L * 0.72, 0.04, W * 0.72, -0.4, 0.36, 0, { color: [0.26, 0.17, 0.10] });
  for (const x of [-1.9, -0.5, 0.9]) b.box(0.26, 0.05, W * 0.82, x, 0.56, 0, { color: [0.32, 0.21, 0.13] });
  if (R() < 0.6) b.add(new THREE.CylinderGeometry(0.72, 0.72, 2.6, 16, 1, true, -1.2, 2.4).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), { color: [0.16, 0.24, 0.30], smooth: true, pos: [-0.8, 0.5, 0] });
  b.box(0.34, 0.55, 0.3, -L / 2 - 0.05, 0.72, 0, { color: [0.12, 0.12, 0.13] }).rod([-L / 2, 0.9, 0], [-L / 2 + 0.7, 1.0, 0.1], 0.02, { color: [0.2, 0.2, 0.2] });
  for (let i = 0; i < 3; i++) b.add(new THREE.TorusGeometry(0.17, 0.06, 7, 14), { color: [0.04, 0.04, 0.04], smooth: true, pos: [-1.6 + i * 1.5, 0.42, W / 2 + 0.05] });
  b.rod([L / 2 + 0.2, 0.95, 0], [L / 2 + 0.8, 1.9, 1.2], 0.014, { color: [0.4, 0.36, 0.28] });
  return b.mesh(propMaterial());
}

const wake = () => new THREE.ShaderMaterial({ // 船尾 V 形波紋
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: uni(),
  vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: ATMOS + `varying vec2 vUv; varying vec3 vW; void main(){ float x=1.-vUv.x,y=abs(vUv.y-.5)*2.,w=.10+x*.8;
    float arm=exp(-pow((y-w)/.06,2.)), mid=exp(-pow(y/(.10+x*.2),2.))*.5*exp(-x*3.), r=.5+.5*sin(x*70.-uTime*3.+y*9.);
    gl_FragColor=vec4(vec3(.10,.085,.08)*(arm*r+mid)*exp(-x*2.8)*smoothstep(0.,.05,x)*(1.-fogAmount(vW)),1.); }`,
});

export function buildRiverBoats(scene) {
  // [離河心 x, z(在 t0 時), 速度(沿 z), t0]：第一艘在愛河段與鏡頭近距離交會
  const defs = [[8.2, -58, 1.6, 6.6], [-13.5, -196, -1.3, 10], [11.5, -352, 1.5, 14]];
  const mat = wake(), boats = defs.map(([off, z, v, t0], i) => {
    const m = tourBoat(11 + i * 7), k = new THREE.Mesh(new THREE.PlaneGeometry(24, 11).rotateX(-Math.PI / 2).translate(-16, 0.05, 0), mat); k.renderOrder = 2; m.add(k); scene.add(m); return { m, off, z, v, t0, i };
  });
  [[18, 1], [-39, -1], [-92, 1], [-131, -1], [-205, 1], [-262, -1], [-292, 1], [-388, 1], [-506, -1]].forEach(([z, s], i) => { const m = sampan(i + 2); m.position.set(riverX(z) + s * (RIVER_HALF - 1.5), 0, z); m.rotation.y = Math.PI / 2 + riverAngle(z); scene.add(m); boats.push({ m, still: true, i }); });
  return (t) => {
    for (const b of boats) {
      if (!b.still) { const z = b.z + b.v * (t - b.t0); b.m.position.x = riverX(z) + b.off; b.m.position.z = z; b.m.rotation.y = (b.v > 0 ? -Math.PI / 2 : Math.PI / 2) + riverAngle(z); }
      b.m.position.y = 0.035 * Math.sin(t * 1.1 + b.i * 2); b.m.rotation.x = 0.018 * Math.sin(t * 0.9 + b.i); b.m.rotation.z = 0.008 * Math.sin(t * 0.7 + b.i);
    }
  };
}
