// 85 大樓：雙腿、鏤空、逐段退縮的主塔與分叉塔頂。石材肋柱＋反光玻璃帷幕，投光燈從每一層退縮往上洗
import * as THREE from 'three';
import { ATMOS, LIGHT, uni, propMaterial, pointMaterial } from './glsl.js';
import { Builder, PointCloud, rng } from './builder.js';
import { ROOM } from './lattice.js';
import { TOWER, MOUTH_Z, LAMP_H } from './path.js';
import { instances, M4 } from './lod.js';
import { paste } from './detail.js';
import { crowd } from './city.js';

const material = (on) => new THREE.ShaderMaterial({
  uniforms: uni({ uOn: on }), defines: { FLATWALL: 1, ROOM_OFF: '.34' },
  vertexShader: `attribute vec4 aF; attribute float aP; varying vec4 vF; varying float vP; varying vec3 vN,vW; void main(){ vF=aF; vP=aP; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: ATMOS + LIGHT + ROOM + /* glsl */ `
    uniform float uOn; varying vec4 vF; varying float vP; varying vec3 vN,vW; // vF：牆面座標 u、牆寬、段底、段頂
    void main(){
      vec3 n=normalize(vN), v=normalize(cameraPosition-vW); float px=length(fwidth(vW));
      float lit=smoothstep(0.,14.,uOn*430.-vW.y), up=vW.y-vF.z, down=vF.w-vW.y;
      float flood=exp(-max(up,0.)/10.)*1.45+exp(-max(up,0.)/34.)*.22; vec3 warm=vec3(1.,.66,.36);
      vec3 stone=vec3(.44,.355,.30)*(.88+.24*hash2(floor(vec2(vF.x/1.5,vW.y/.8))*(1.-step(.5,px))));
      vec3 dif=ambientLight(vW,n)+vec3(.030,.034,.060)*(.5+.5*n.y)+warm*flood*lit*.62;
      vec3 c;
      if(vP>1.5) c=stone*.5*(ambientLight(vW,n)+warm*.22*lit);                         // 退縮平台
      else if(vP>.5) c=stone*dif;                                                     // 肋柱、簷口
      else {
        float N=max(1.,floor(vF.y/6.+.5)), bay=(vF.x/vF.y+.5)*N, bx=fract(bay)*vF.y/N, bw=vF.y/N;   // 每 6 公尺一跨
        float fy=(vW.y-1.7)/4., fl=floor(fy), y=fract(fy)*4.;
        float mod4=abs(fract(bx/bw*4.)-.5)*bw/4.*2., mu=1.-smoothstep(.06,.06+px*1.2,bw/4.-mod4);     // 窗框
        float sp=1.-smoothstep(1.05,1.05+px*1.3,y), louv=1.-smoothstep(4.0,4.2,down);
        vec2 pane=vec2(floor(bay)*4.+floor(bx/bw*4.),fl);
        vec3 pn=normalize(n+(vec3(hash2(pane),hash2(pane+7.3),hash2(pane+3.1))-.5)*.030);              // 每片玻璃角度略有不同，倒影才會碎開
        vec3 r=reflect(-v,pn); float fr=.20+.70*pow(1.-max(dot(n,v),0.),4.);
        vec3 refl=envColor(r,.03)*vec3(.80,1.02,1.08)*2.4+warm*.05*exp(-pow((r.y+.02)/.10,2.))*(.4+.6*hash2(floor(vec2(atan(r.z,r.x)*26.,r.y*30.))));
        vec3 g=room(vW,-v,n,4.,9.,2.8)*lit*(1.-fr)*mix(vec3(1.05,.92,.74),vec3(.78,.98,1.0),step(.74,hash2(vec2(floor(bay),fl+3.))));
        float blind=step(.62,hash2(pane+11.7))*smoothstep(1.05+2.9*hash2(pane+5.1),1.25+2.9*hash2(pane+5.1),y); g*=1.-.62*blind;
        vec3 glass=g+refl*fr+vec3(.004,.010,.011);
        c=mix(glass,vec3(.050,.060,.062)*(dif*1.4)+refl*fr*.7,sp); c=mix(c,vec3(.10,.095,.09)*dif,mu*.85);
        c=mix(c,stone*.45*dif*(.5+.5*step(.5,fract(vW.y*1.6))),louv);
        c+=warm*flood*lit*.018;
      }
      gl_FragColor=vec4(applyFog(c+envColor(reflect(-v,n),.5)*.03,vW),1.);
    }`,
});

export function buildTower85(scene, points) {
  const on = { value: 0 }, gain = { value: 0 }, yaw = 0.14, R = rng(85), pos = [], nor = [], fa = [], part = [];
  const b = new Builder(), gold = { glow: [1.5, 0.90, 0.40] }, champ = { color: [0.62, 0.54, 0.44], glow: [0.10, 0.056, 0.022] }, metal = { color: [0.62, 0.60, 0.58] };
  const quad = (P, n, F, k) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...P[i]); nor.push(...n); fa.push(...F[i]); part.push(k); } };
  const box = (x, y, z, w, h, d, y0, y1, ry = 0) => { // 石材小量體
    const c = Math.cos(ry), s = Math.sin(ry), at = (a, q, e) => [x + a * w / 2 * c + e * d / 2 * s, y + q * h / 2, z - a * w / 2 * s + e * d / 2 * c], F = [0, 1, y0, y1], FF = [F, F, F, F];
    for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const A = nx ? [nx, -nx] : [-nz, nz], P = A.map((k) => (nx ? [nx, k] : [k, nz])); quad([at(P[0][0], -1, P[0][1]), at(P[1][0], -1, P[1][1]), at(P[1][0], 1, P[1][1]), at(P[0][0], 1, P[0][1])], [nx * c + nz * s, 0, -nx * s + nz * c], FF, 1); }
    quad([at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1)], [0, 1, 0], FF, 1); quad([at(-1, -1, -1), at(1, -1, -1), at(1, -1, 1), at(-1, -1, 1)], [0, -1, 0], FF, 1);
  };
  // 一段樓體：缺角的矩形平面，由下往上微微收分，外側長出石材肋柱
  const seg = (cx, cz, w0, d0, w1, d1, y0, y1, { notch = 2.2, ribs = true, trim = true, base = y0 } = {}) => {
    const ring = (w, d) => { const a = w / 2, e = d / 2, q = notch; return [[-a + q, e], [a - q, e], [a - q, e - q], [a, e - q], [a, -e + q], [a - q, -e + q], [a - q, -e], [-a + q, -e], [-a + q, -e + q], [-a, -e + q], [-a, e - q], [-a + q, e - q]]; };
    const A = ring(w0, d0), B = ring(w1, d1), n = A.length;
    for (let i = 0; i < n; i++) {
      const p = A[i], q = A[(i + 1) % n], r = B[(i + 1) % n], s = B[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.05) continue;
      const nx = (q[1] - p[1]) / L * -1, nz = (q[0] - p[0]) / L, N = [-(p[1] - q[1]) / L * -1 * -1, 0, nz]; N[0] = -(q[1] - p[1]) / L; void nx;
      const W = (a, y) => [cx + a[0], y, cz + a[1]], F = (u, y) => [u, L, base, y1];
      quad([W(p, y0), W(q, y0), W(r, y1), W(s, y1)], N, [F(-L / 2, y0), F(L / 2, y0), F(L / 2, y1), F(-L / 2, y1)], L < 3 ? 1 : 0);
      if (ribs && L > 5) { const m = Math.max(1, Math.floor(L / 6 + 0.5)); for (let k = 0; k <= m; k++) { const f = k / m, g = (a, c, h) => [a[0] + (c[0] - a[0]) * f + N[0] * 0.25, h, a[1] + (c[1] - a[1]) * f + N[2] * 0.25], lo = g(p, q, y0), hi = g(s, r, y1); box(cx + (lo[0] + hi[0]) / 2, (y0 + y1) / 2 + 0.4, cz + (lo[2] + hi[2]) / 2, 0.62, y1 - y0 + 0.8, 0.8, base, y1); } }
    }
    const top = B.map((p) => [cx + p[0], y1, cz + p[1]]), F = [0, 1, y0, y1]; // 頂板與女兒牆
    for (let i = 0; i < n; i++) quad([[cx, y1, cz], top[i], top[(i + 1) % n], top[(i + 1) % n]], [0, 1, 0], [F, F, F, F], 2);
    if (trim) for (const [x, z, sx, sz] of [[0, d1 / 2, w1 - notch * 2, 0.8], [0, -d1 / 2, w1 - notch * 2, 0.8], [w1 / 2, 0, 0.8, d1 - notch * 2], [-w1 / 2, 0, 0.8, d1 - notch * 2]]) {
      box(cx + x, y1 + 0.5, cz + z, sx + 0.4, 1.5, sz + 0.4, base, y1); b.box(sx + 0.1, 0.16, sz + 0.55, cx + x, y1 - 0.45, cz + z, gold);
    }
  };
  // 裙樓
  seg(0, 0, 104, 66, 104, 66, 1.7, 17.7, { notch: 5 }); seg(0, 0, 90, 54, 90, 54, 17.7, 25.7, { notch: 4 });
  for (let x = -46; x <= 46; x += 7.67) { b.box(1.3, 11, 1.3, x, 7.2, -35.4, champ); b.box(4.6, 7.4, 0.2, x + 3.8, 5.6, -33.3, { glow: [0.95, 0.60, 0.29] }); }
  b.box(98, 1.0, 5, 0, 13.0, -35.6, champ).box(98, 0.14, 0.14, 0, 12.4, -38.1, gold);
  for (const k of [-1, 1]) { // 雙腿：三段退縮，頂端以階梯狀托座靠向中央
    seg(k * 24.5, 0, 26, 39, 25.6, 38.6, 25.7, 61.7); seg(k * 24.2, 0, 24.4, 37, 24, 36.6, 61.7, 101.7); seg(k * 24, 0, 23, 35.4, 23, 35.4, 101.7, 141.7);
    for (let i = 0; i < 5; i++) seg(k * (11 - i * 1.15), 0, 3.4 + i * 2.3, 31, 3.4 + i * 2.3, 31, 121.7 + i * 4, 125.7 + i * 4, { notch: 0.4, ribs: false, trim: false, base: 119 });
    seg(k * 23, 0, 21, 31, 19, 29, 165.7, 181.7); seg(k * 21, 0, 13, 25, 11, 22, 181.7, 193.7); // 肩部
  }
  seg(0, 0, 71, 37, 70, 36, 141.7, 165.7, { notch: 3 });
  // 中央主塔：越往上越細
  seg(0, 0, 34, 34, 33.2, 33.2, 165.7, 205.7, { notch: 3 }); seg(0, 0, 31, 31, 30.2, 30.2, 205.7, 241.7, { notch: 3 }); seg(0, 0, 28, 28, 27.2, 27.2, 241.7, 273.7, { notch: 3 });
  seg(0, 0, 24.4, 24.4, 23.4, 23.4, 273.7, 297.7, { notch: 2.6 }); seg(0, 0, 20.6, 20.6, 19.4, 19.4, 297.7, 313.7, { notch: 2.4 });
  for (const z of [-1, 1]) for (const y of [167, 207, 243, 275]) for (const x of [-1, 1]) b.box(0.18, y < 200 ? 37 : y < 240 ? 33 : y < 270 ? 29 : 21, 0.18, x * (y < 200 ? 2.9 : y < 240 ? 2.6 : y < 270 ? 2.4 : 2.1), y + (y < 200 ? 18 : y < 240 ? 16.5 : y < 270 ? 14.5 : 10.5), z * (y < 200 ? 17.7 : y < 240 ? 16.2 : y < 270 ? 14.7 : 12.9), gold); // 主塔中軸燈線
  // 分叉塔頂：兩片往外斜的尖翼夾住中央塔尖
  const wing = (k) => {
    const O = [[4.6, 313.7], [10.2, 313.7], [10.8, 334], [9.9, 352.5], [8.8, 345], [6.6, 328]], q = O.length, Zt = (y) => 8.4 - (y - 313.7) * 0.145, P = O.map(([x, y]) => [k * x, y]);
    const g = []; for (let i = 0; i < q; i++) { const a = P[i], c = P[(i + 1) % q], za = Zt(a[1]), zc = Zt(c[1]), f = [[a[0], a[1], za], [c[0], c[1], zc], [c[0], c[1], -zc], [a[0], a[1], -za]]; const o = k > 0 ? [0, 3, 2, 0, 2, 1] : [0, 2, 3, 0, 1, 2]; for (const j of o) g.push(...f[j]); }
    for (const s of [-1, 1]) for (let i = 1; i < q - 1; i++) { const t = [P[0], P[i], P[i + 1]].map((p) => [p[0], p[1], s * Zt(p[1])]); const o = s * k > 0 ? [0, 1, 2] : [0, 2, 1]; for (const j of o) g.push(...t[j]); }
    b.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(g, 3)), { color: [0.60, 0.55, 0.50], glow: [0.17, 0.095, 0.038] });
    for (const s of [-1, 1]) { for (let i = 1; i < 4; i++) b.rod([P[i][0], P[i][1], s * (Zt(P[i][1]) + 0.1)], [P[i + 1][0], P[i + 1][1], s * (Zt(P[i + 1][1]) + 0.1)], 0.20, gold); for (let y = 318; y < 344; y += 3.2) b.box(3.2 - (y - 318) * 0.07, 1.5, 0.12, k * (8.2 + (y - 318) * 0.055), y, s * (Zt(y) + 0.02), { color: [0.05, 0.06, 0.06], glow: [0.62, 0.38, 0.17] }); }
    b.rod([k * 9.9, 351, 0], [k * 9.9, 362, 0], 0.16, metal);
  };
  wing(1); wing(-1);
  b.add(new THREE.CylinderGeometry(3.4, 5.2, 15, 12), { color: [0.55, 0.52, 0.48], glow: [0.30, 0.17, 0.07], pos: [0, 321, 0] }).add(new THREE.CylinderGeometry(1.5, 3.0, 12, 12), { ...metal, glow: [0.20, 0.11, 0.045], pos: [0, 334.5, 0] })
    .add(new THREE.CylinderGeometry(0.32, 1.1, 24, 10), { ...metal, glow: [0.10, 0.06, 0.03], pos: [0, 352.5, 0] }).rod([0, 364, 0], [0, 379, 0], 0.14, metal);
  for (const [y, r] of [[314.4, 6.2], [328.6, 3.7], [340.6, 1.9], [349, 1.5], [356, 1.2]]) b.add(new THREE.TorusGeometry(r, 0.17, 6, 28).rotateX(Math.PI / 2), { ...gold, pos: [0, y, 0] });

  const g = new THREE.BufferGeometry(), F32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', F32(pos, 3)); g.setAttribute('normal', F32(nor, 3)); g.setAttribute('aF', F32(fa, 4)); g.setAttribute('aP', F32(part, 1));
  for (const m of [new THREE.Mesh(g, material(on)), b.mesh(propMaterial(on))]) { m.position.copy(TOWER); m.position.y = 0; m.rotation.y = yaw; if (m.geometry === g) m.material.side = THREE.DoubleSide; m.frustumCulled = false; scene.add(m); }

  // 塔前軸線廣場：兩排路燈與行道樹一路通到水邊
  const lamps = [], trees = [], people = [], plaza = new Builder();
  for (let z = MOUTH_Z + 22; z < TOWER.z - 40; z += 13) for (const s of [-1, 1]) {
    lamps.push(M4(TOWER.x + s * 21, 1.7, z, 0, 1.45)); points.add([TOWER.x + s * 21, LAMP_H, z], [1.0, 0.48, 0.17], 3.4);
    for (const o of [29, 40, 51]) trees.push(M4(TOWER.x + s * o + R() * 2, 1.6, z + 6 + R() * 2, R() * 6, 0.9 + R() * 0.5));
    plaza.box(0.5, 0.25, 8, TOWER.x + s * 17, 1.85, z + 5, { color: [0.3, 0.3, 0.3], glow: [0.30, 0.17, 0.07] });
  }
  plaza.box(46, 0.12, 128, TOWER.x, 1.72, TOWER.z - 102, { color: [0.24, 0.21, 0.19], glow: [0.040, 0.020, 0.008] });
  for (let i = 0; i < 70; i++) people.push(M4(TOWER.x - 18 + R() * 36, 1.7, MOUTH_Z + 8 + R() * 120, R() * 6.28));
  scene.add(plaza.mesh(propMaterial()));
  paste(scene, 'lamp', lamps, { far: 420 }); paste(scene, 'treeFar', trees, { far: 620 }); crowd(scene, people, { far: 240, detail: true, low: false });
  instances(scene, new Builder().add(new THREE.CylinderGeometry(0.17, 0.11, 0.42, 6), { glow: [5.2, 2.9, 1.25], pos: [0, 3.36, 0] }).geometry(), propMaterial(), lamps);

  // 警示燈與塔頂光暈
  const c = Math.cos(yaw), s = Math.sin(yaw), W = (x, z) => [TOWER.x + x * c + z * s, TOWER.z - x * s + z * c], local = new PointCloud();
  points.add([TOWER.x, 379.5, TOWER.z], [3.2, 0.16, 0.1], 9, [0, 0, 0, -2.2]);
  for (const k of [-1, 1]) { const [x, z] = W(k * 9.9, 0); points.add([x, 362.5, z], [2.6, 0.2, 0.1], 6, [0, 0, 0, -1.7]); }
  local.add([TOWER.x, 326, TOWER.z - 12], [0.16, 0.088, 0.034], 90); local.add([TOWER.x, 24, TOWER.z - 40], [0.16, 0.08, 0.03], 90);
  scene.add(local.mesh(pointMaterial(gain)));
  // 塔頂探照燈：緩慢掃動的淡光柱
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uGain: gain },
    vertexShader: `varying vec2 vUv; varying vec3 vN,vV; void main(){ vUv=uv; vec4 p=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-p.xyz); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform float uGain; varying vec2 vUv; varying vec3 vN,vV; void main(){ float e=pow(abs(dot(normalize(vN),normalize(vV))),2.5); float k=1.-vUv.y; gl_FragColor=vec4(vec3(1.,.74,.46)*e*exp(-k*3.4)*smoothstep(0.,.03,k)*.10*uGain,1.); }`,
  });
  const beams = [-1, 1].map((k) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 17, 420, 28, 1, true).translate(0, -210, 0).rotateX(Math.PI), beamMat); q.position.set(TOWER.x + k * 5, 330, TOWER.z); q.renderOrder = 6; scene.add(q); return q; });
  return (t, w) => { // 由下往上逐層點燈，鏡頭跟著仰起
    on.value = THREE.MathUtils.smoothstep(t, 28.6, 33) * 1.02; gain.value = THREE.MathUtils.smoothstep(t, 32, 34);
    beams.forEach((q, i) => { q.visible = gain.value > 0; q.rotation.z = (i ? -1 : 1) * (0.34 + 0.16 * Math.sin(w * 0.32 + i)); q.rotation.x = 0.18 * Math.sin(w * 0.27 + i * 2); });
  };
}
