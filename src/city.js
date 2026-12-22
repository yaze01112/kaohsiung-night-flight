import * as THREE from 'three';
import { ATMOS, LIGHT, uni, propMaterial, LAMP_OFF, LAMP_Y } from './glsl.js';
import { tex } from './assets.js';
import { buildingMaterial } from './facade.js';
import { buildFacadeDetails, paste } from './detail.js';
import { instances, M4 } from './lod.js';
import { Builder, rng } from './builder.js';
import { buildSigns } from './signs.js';
import { RIVER_HALF, MOUTH_Z, BRIDGE_Z, TOWER, WHEEL, riverX, riverAngle } from './path.js';

const BLOCK = 38;

export class Buildings {
  constructor() { this.list = []; }
  add(x, z, w, h, d, { y = 1.7, yaw = 0, seed = 0, lit = 0.4, warm = 0.75, type = 0, trim = [0, 0, 0, 0] } = {}) {
    this.list.push({ x, y, z, w, h, d, yaw, s: [seed, lit, warm, type], trim });
  }
  mesh(on) {
    const n = this.list.length;
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const size = new Float32Array(n * 3), style = new Float32Array(n * 4), trim = new Float32Array(n * 4);
    const mesh = new THREE.InstancedMesh(g, buildingMaterial(on), n);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    this.list.forEach((b, i) => {
      M.compose(new THREE.Vector3(b.x, b.y, b.z), q.setFromAxisAngle(Y, b.yaw), new THREE.Vector3(b.w, b.h, b.d));
      mesh.setMatrixAt(i, M);
      size.set([b.w, b.h, b.d], i * 3); style.set(b.s, i * 4); trim.set(b.trim, i * 4);
    });
    g.setAttribute('iSize', new THREE.InstancedBufferAttribute(size, 3));
    g.setAttribute('iStyle', new THREE.InstancedBufferAttribute(style, 4));
    g.setAttribute('iTrim', new THREE.InstancedBufferAttribute(trim, 4));
    mesh.frustumCulled = false;
    return mesh;
  }
}

const TRIMS = [[0.25, 0.75, 2.2], [1.9, 0.45, 1.3], [2.2, 1.0, 0.3], [0.4, 1.7, 1.5], [1.1, 0.5, 2.2]];

export function buildCity(scene, points) {
  const R = rng(807), B = new Buildings(), signs = [], tanks = [], facades = [], roof = new Builder();
  const style = (h) => {
    const type = h > 45 ? (R() < 0.6 ? 1 : 2) : R() < 0.78 ? 0 : 2;
    const trim = R() < (h > 45 ? 0.3 : 0.06) ? [...TRIMS[Math.floor(R() * TRIMS.length)], R() < 0.4 ? 2 : 1] : [0, 0, 0, 0];
    return { seed: R() * 100, lit: 0.22 + R() * 0.34, warm: type === 0 ? 0.82 : 0.45 + R() * 0.35, type, trim };
  };
  const tower = (x, z, w, h, d, yaw = 0) => {
    const o = { ...style(h), yaw };
    if (h > 40 && R() < 0.65) { // 退縮式高樓
      const k = 0.5 + R() * 0.25, h1 = h * k, s = 0.68 + R() * 0.16;
      B.add(x, z, w, h1, d, { ...o, trim: [0, 0, 0, 0] });
      B.add(x, z, w * s, h - h1, d * s, { ...o, y: 1.7 + h1 });
    } else {
      B.add(x, z, w, h, d, o);
      if (R() < 0.6) B.add(x + (R() - 0.5) * w * 0.4, z + (R() - 0.5) * d * 0.4, w * 0.3, 3 + R() * 3, d * 0.3, { ...o, y: 1.7 + h, lit: 0, trim: [0, 0, 0, 0] }); // 樓梯間
      if (z < 80 && z > MOUTH_Z && h < 45) for (let k = 0, n = Math.floor(R() * 4); k < n; k++) tanks.push([x + (R() - 0.5) * w * 0.7, 1.7 + h, z + (R() - 0.5) * d * 0.7, 0.8 + R() * 0.5]);
    }
    if (h > 62) points.add([x, h + 4, z], [2.4, 0.12, 0.08], 5, [0, 0, 0, -(1.6 + R())]);
    return o;
  };

  // 河岸第一排：沿著河彎排列，越往出海口越高
  for (const side of [-1, 1]) {
    let z = 80;
    while (z > MOUTH_Z + 22) {
      const w = 13 + R() * 12, d = 14 + R() * 8, zc = z - w / 2;
      const k = THREE.MathUtils.smoothstep(-zc, 60, 560);
      const h = 9 + R() * 13 + k * (22 + R() * 46);
      if (Math.abs(zc - BRIDGE_Z) > 20) {
        const a = riverAngle(zc), off = side * (RIVER_HALF + 19 + d / 2 + R() * 3);
        const bx = riverX(zc) + off * Math.cos(a), bz = zc - off * Math.sin(a), o = tower(bx, bz, d, h, w, a);
        const wall = (lx, lz) => [bx + lx * Math.cos(a) + lz * Math.sin(a), bz - lx * Math.sin(a) + lz * Math.cos(a)]; // 建築本地 → 世界
        if (o.type === 0) {
          const [fx, fz] = wall(-side * d / 2, 0), [gx, gz] = wall(0, w / 2);
          facades.push({ x: fx, z: fz, yaw: a - side * Math.PI / 2, width: w, height: h }, { x: gx, z: gz, yaw: a, width: d, height: h, plain: true });
          if (h < 30 && R() < 0.75) { // 屋頂鐵皮加蓋
            const [rx, rz] = wall(side * d * 0.12, 0), rh = 2.6;
            roof.add(new THREE.BoxGeometry(d * 0.62, rh, w * 0.8), { color: [0.20, 0.27, 0.27], pos: [rx, 1.7 + h + rh / 2, rz], rot: [0, a, 0] })
              .add(new THREE.BoxGeometry(d * 0.72, 0.1, w * 0.9), { color: R() < 0.5 ? [0.30, 0.10, 0.08] : [0.10, 0.24, 0.22], pos: [rx, 1.7 + h + rh + 0.12, rz], rot: [0, a, 0.07 * side] });
            const [wx, wz] = wall(-side * d * 0.192, 0); if (R() < 0.6) roof.add(new THREE.BoxGeometry(0.06, 1.2, w * 0.3), { glow: [1.1, 0.72, 0.36], pos: [wx, 1.7 + h + 1.4, wz], rot: [0, a, 0] });
          }
          for (const [px, pz, sx, sz] of [[-d / 2, 0, 0.18, w], [d / 2, 0, 0.18, w], [0, w / 2, d, 0.18], [0, -w / 2, d, 0.18]]) { const [qx, qz] = wall(px, pz); roof.add(new THREE.BoxGeometry(sx, 1.0, sz), { color: [0.36, 0.34, 0.32], pos: [qx, 1.7 + h + 0.5, qz], rot: [0, a, 0] }); }
          if (R() < 0.7) { const [ax, az] = wall((R() - 0.5) * d * 0.7, (R() - 0.5) * w * 0.7), k = 3 + R() * 3; roof.rod([ax, 1.7 + h, az], [ax, 1.7 + h + k, az], 0.03, { color: [0.4, 0.4, 0.42] }); for (let q = 0; q < 5; q++) roof.box(0.9 - q * 0.12, 0.025, 0.025, ax, 1.7 + h + k - 0.15 - q * 0.2, az, { color: [0.4, 0.4, 0.42] }); }
        }
        for (let k = 0, n = Math.floor(R() * 3.4); k < n; k++) { // 直式招牌
          const sh = Math.min(h - 5, 4.5 + R() * 5), so = off - side * (d / 2 + 0.85), dz = (R() - 0.5) * w * 0.85;
          if (sh > 3) signs.push({ x: riverX(zc) + so * Math.cos(a) + dz * Math.sin(a), y: 6.6 + R() * Math.max(0, Math.min(h - sh - 5, 9)) + sh / 2, z: zc - so * Math.sin(a) + dz * Math.cos(a), yaw: a, h: sh, slot: Math.floor(R() * 16) });
        }
      }
      z -= w + 1.5 + R() * 6;
    }
  }
  // 後方街廓
  for (let gx = -20; gx <= 17; gx++) for (let gz = -15; gz <= 8; gz++) {
    const x = (gx + 0.5) * BLOCK, z = (gz + 0.5) * BLOCK;
    if (z < MOUTH_Z + 24) continue;
    const fromRiver = Math.abs(x - riverX(z)) - RIVER_HALF;
    if (fromRiver < 62) continue;
    if (Math.abs(z - BRIDGE_Z) < 14 && fromRiver < 130) continue; // 拱橋引道
    if (Math.abs(x - TOWER.x) < 72 && Math.abs(z - TOWER.z) < 62) continue;
    if (Math.abs(x - TOWER.x) < 66 && z < TOWER.z) continue; // 塔前軸線廣場
    if (Math.abs(x - WHEEL.x) < 66 && z < -500) continue;
    const dT = Math.hypot((x - TOWER.x) / 210, (z - TOWER.z) / 170);
    if (z > 60 && R() < 0.35) continue;
    if (R() < 0.06) continue;
    let h = 13 + R() * 24 + 78 * Math.exp(-dT * dT) * (0.35 + R() * 0.95);
    if (R() < 0.07) h += 45 + R() * 40;
    if (z < MOUTH_Z + 90) h = Math.min(h, 34 + R() * 36);
    if (Math.abs(x - TOWER.x) < 95 && z < TOWER.z) h = Math.min(h, 16 + R() * 20); // 讓 85 大樓的基座露出來
    const w = 17 + R() * 9, d = 17 + R() * 9;
    tower(x + (R() - 0.5) * 3, z + (R() - 0.5) * 3, w, h, d);
  }
  // 更遠的市區：只求密度與天際線起伏
  for (let i = 0; i < 620; i++) {
    const x = -1700 + R() * 3000, z = -560 + R() * R() * 1500;
    if (z < 345 && x > -790 && x < 680) continue;
    if (Math.abs(x - riverX(z)) < 60) continue;
    B.add(x, z, 18 + R() * 16, 10 + R() * 24 + (R() < 0.12 ? 30 + R() * 60 : 0), 18 + R() * 16, { ...style(30), type: R() < 0.6 ? 0 : 2 });
  }
  // 旗津一側的遠岸
  for (let i = 0; i < 90; i++) {
    B.add(-1500 + i * 34 + R() * 14, -1790 - R() * 120, 16 + R() * 16, 7 + R() * R() * 44, 16, { ...style(20), lit: 0.4 });
  }
  scene.add(B.mesh());
  scene.add(buildSigns(signs)); { const m = roof.mesh(propMaterial()); m.frustumCulled = false; scene.add(m); }
  buildFacadeDetails(scene, facades, rng(64));
  const tb = new Builder(); // 不鏽鋼水塔
  tb.add(new THREE.CylinderGeometry(1, 1, 1.9, 10), { color: [0.62, 0.64, 0.7], pos: [0, 1.7, 0] }).add(new THREE.ConeGeometry(1, 0.4, 10), { color: [0.7, 0.72, 0.78], pos: [0, 2.85, 0] });
  for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) tb.box(0.1, 0.9, 0.1, x, 0.4, z);
  const tm = new THREE.InstancedMesh(tb.geometry(), propMaterial(), tanks.length);
  tanks.forEach(([x, y, z, k], i) => tm.setMatrixAt(i, new THREE.Matrix4().makeScale(k, k, k).setPosition(x, y, z)));
  tm.frustumCulled = false; scene.add(tm);
  return B.list.length;
}

// ---------- 地面、步道、河堤 ----------
const groundMaterial = () => new THREE.ShaderMaterial({
  uniforms: uni({ tP: tex.pave_c, tPn: tex.pave_n, tS: tex.stone_c, tSn: tex.stone_n, tK: tex.conc_c }), side: THREE.DoubleSide,
  vertexShader: `attribute vec3 aBank; varying vec3 vW,vB; void main(){ vW=position; vB=aBank; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
  fragmentShader: ATMOS + LIGHT + /* glsl */ `
    uniform sampler2D tP,tPn,tS,tSn,tK; varying vec3 vW,vB; // vB: 離岸距離, 沿岸座標, 是否為牆面
    void main(){
      vec3 v=normalize(cameraPosition-vW), c, dif, spec=vec3(0.);
      if(vB.z>.5){ // 石砌河堤：近水面潮濕、長青苔
        vec2 q=vec2(vB.y,vW.y)/2.6; vec3 alb=pow(texture2D(tS,q).rgb*vec3(4.6,5.8,7.6),vec3(1.7))*(.6+.8*hash2(floor(vec2(vB.y/.62,vW.y/.45)))), nm=texture2D(tSn,q).rgb;
        vec3 T=normalize(dFdx(vW)*dFdy(vB.y)-dFdy(vW)*dFdx(vB.y)+1e-6), fn=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(fn,v)<0.) fn=-fn;
        vec3 n=normalize(fn+vec3(0.,1.,0.)*(nm.g*2.-1.)*1.6+cross(vec3(0.,1.,0.),fn)*(nm.r*2.-1.)*1.6);
        float wet=1.-smoothstep(.15,.75,vW.y+.25*texture2D(tK,q*.7).g);
        alb=mix(alb,vec3(.035,.050,.022),wet*.75);
        dif=ambientLight(vW,n)*.7; streetLight(vW+vec3(0.,.0,0.),n,v,mix(.6,.12,wet),dif,spec);
        dif+=LAMPC*.24*smoothstep(-.2,1.7,vW.y);                                 // 對岸燈光照過來
        c=alb*dif+spec*(.1+.5*wet)+envColor(reflect(-v,n),.3)*wet*.12;
        c=mix(c,vec3(.34,.33,.31)*(dif*1.1),smoothstep(1.50,1.52,vW.y));          // 壓頂石
        float led=smoothstep(.055,.02,abs(vW.y-1.44));                            // 河岸線燈
        vec3 lc=mix(vec3(.05,.42,1.15),vec3(.35,.20,1.1),.5+.5*sin(vB.y*.012+uTime*.25));
        c+=lc*led*.8+alb*lc*1.1*exp(-max(1.44-vW.y,0.)*2.6)*step(vW.y,1.5);
      } else {
        vec2 q=vW.xz/2.6; vec3 alb=texture2D(tP,q).rgb*1.05, nm=texture2D(tPn,q).rgb; float d=distance(vW,cameraPosition);
        float puddle=smoothstep(.30,.46,texture2D(tK,vW.xz/19.).g)*.0+smoothstep(.52,.30,texture2D(tK,vW.zx/23.).g)*.55; // 剛下過雨，局部積水
        float flatK=smoothstep(40.,140.,d); vec3 n=normalize(vec3((nm.r*2.-1.)*.7,1.,-(nm.g*2.-1.)*.7)*vec3(1.-puddle*.9,1.,1.-puddle*.9)*vec3(1.-flatK,1.,1.-flatK));
        dif=ambientLight(vW,n); float rough=mix(clamp(nm.b,.35,.9),.06,puddle); streetLight(vW,n,v,rough,dif,spec);
        float walk=1.-smoothstep(14.,18.,vB.x);
        // 店面溢出的光
        float shop=exp(-abs(vB.x-18.)/4.5)*(.35+.65*hash1(floor(vB.y/4.6)))*step(vB.x,30.); dif+=vec3(1.,.70,.40)*shop*.42;
        alb*=mix(1.,.55,puddle);
        c=alb*dif+spec*mix(.12,.8,puddle)+envColor(reflect(-v,n),rough)*(.03+.9*pow(1.-max(v.y,0.),5.))*mix(.25,1.,puddle);
        // 街廓邊界的車道：柏油與暖色路燈
        vec2 e=(.5-abs(abs(fract(vW.xz/38.)-.5)))*38.;
        float city=smoothstep(34.,60.,vB.x); vec2 road=1.-smoothstep(2.2,8.5,e), rk=floor(vW.xz/38.+.5), dots=mix(vec2(.55),.35+.65*exp(-pow((fract(vW.zx/19.)-.5)*5.,vec2(2.))),1.-smoothstep(300.,800.,d)); dots*=vec2(.35+.9*hash1(rk.x*3.7),.35+.9*hash1(rk.y*5.1+2.)); // 每條路亮度不同
        c=mix(c,vec3(.010,.011,.018),city*.8)+vec3(1.,.46,.15)*city*max(road.x*dots.x,road.y*dots.y)*.34;
      }
      gl_FragColor=vec4(applyFog(c,vW),1.);
    }`,
});

export function buildGround(scene) {
  const pos = [], bank = [], idx = [];
  const Y = 1.7, FAR = 2400;
  const push = (x, y, z, a, b, w) => { pos.push(x, y, z); bank.push(a, b, w); return pos.length / 3 - 1; };
  const quad = (a, b, c, d) => idx.push(a, b, c, b, d, c);
  const off = [0, 3, 8, 15, 34, 60, FAR];
  for (const side of [-1, 1]) {
    let prev = null, prevW = null;
    for (let z = 1100; z >= MOUTH_Z - 0.01; z -= 6) {
      const x0 = riverX(z) + side * RIVER_HALF;
      const row = off.map((o) => push(x0 + side * o, Y, z, o, z, 0));
      const wall = [push(x0, Y, z, 0, z, 1), push(x0, -1.5, z, 0, z, 1)];
      if (prev) {
        for (let i = 0; i < off.length - 1; i++) quad(prev[i], prev[i + 1], row[i], row[i + 1]);
        quad(prevW[0], prevW[1], wall[0], wall[1]);
      }
      prev = row; prevW = wall;
    }
    // 港邊岸壁
    const zq = MOUTH_Z + (1100 - MOUTH_Z) % 6;
    const a = side * RIVER_HALF, b = side * FAR;
    quad(push(a, Y, zq, 0, a, 1), push(a, -1.5, zq, 0, a, 1), push(b, Y, zq, 0, b, 1), push(b, -1.5, zq, 0, b, 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aBank', new THREE.Float32BufferAttribute(bank, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, groundMaterial());
  m.frustumCulled = false;
  scene.add(m);
}

// ---------- 路燈、行道樹、欄杆、長椅、行人 ----------
export function buildStreet(scene, points) {
  const R = rng(21), mat = propMaterial(), lamps = [], trees = [], boxes = [], rings = [], chairs = [], tables = [];
  const halo = [1.15, 0.54, 0.18];
  const at = (side, z, o) => { const a = riverAngle(z), k = side * (RIVER_HALF + o); return [riverX(z) + k * Math.cos(a), z - k * Math.sin(a), a]; };
  const lampAt = (x, z, yaw) => { lamps.push(M4(x, 1.7, z, yaw, 1.45)); points.add([x, LAMP_Y, z], halo, 3.4); };
  for (const side of [-1, 1]) {
    for (let z = 77; z > MOUTH_Z + 6; z -= 14) {
      if (Math.abs(z - BRIDGE_Z) < 9) continue;
      lampAt(riverX(z) + side * LAMP_OFF, z, riverAngle(z) + Math.PI / 2);
      const [tx, tz] = at(side, z - 7 + R() * 2, 9.5 + R() * 2);
      if (R() < 0.8) { const s = 0.85 + R() * 0.5; trees.push(M4(tx, 1.6, tz, R() * 6.28, s, s * (0.9 + R() * 0.2), s)); }
      if (R() < 0.3) { const [x, zz, a] = at(side, z + 2.2, 2.2); boxes.push(M4(x, 1.7, zz, a + side * -Math.PI / 2, 1.05)); }
      if (R() < 0.55) { const [x, zz, a] = at(side, z - 4, 0.24); rings.push(M4(x, 2.42, zz, a - side * Math.PI / 2, 0.85)); }
    }
    for (let x = 36; x < 620; x += 18) {
      lampAt(side * x, MOUTH_Z + 3, 0);
      if (R() < 0.5) trees.push(M4(side * x + 8, 1.6, MOUTH_Z + 10, R() * 6, 0.9 + R() * 0.4));
    }
  }
  paste(scene, 'lamp', lamps, { far: 420 });
  const glass = new Builder().add(new THREE.CylinderGeometry(0.17, 0.11, 0.42, 6), { glow: [5.2, 2.9, 1.25], pos: [0, 3.36, 0] }).geometry();
  instances(scene, glass, mat, lamps);
  paste(scene, 'tree', trees, { far: 130 });
  paste(scene, 'treeFar', trees, { near: 130, far: 620 });
  paste(scene, 'box', boxes, { far: 160, detail: true, low: false }); paste(scene, 'lifebuoy', rings, { far: 140 });

  const rail = new Builder(), posts = [], benches = [], people = [], bulbs = [];
  const iron = { color: [0.30, 0.31, 0.34] };
  for (const side of [-1, 1]) {
    for (let z = 74; z > MOUTH_Z + 6; z -= 3) {
      if (Math.abs(z - 1.5 - BRIDGE_Z) < 10) continue;
      const [x0, z0] = at(side, z, 0.35), [x1, z1, a] = at(side, z - 3, 0.35);
      for (const y of [1.95, 2.2, 2.45, 2.68]) rail.rod([x0, y, z0], [x1, y, z1], 0.013, iron); // 不鏽鋼索
      rail.rod([x0, 2.92, z0], [x1, 2.92, z1], 0.038, { color: [0.55, 0.38, 0.24] });
      posts.push(M4(x0, 1.7, z0, a), M4((x0 + x1) / 2, 1.7, (z0 + z1) / 2, a));
    }
    for (let z = 70; z > MOUTH_Z + 12; z -= 14) {
      if (Math.abs(z - BRIDGE_Z) < 12) continue;
      const [x, zz, a] = at(side, z, 4.6); if (R() < 0.75) benches.push(M4(x, 1.7, zz, a - side * Math.PI / 2, 1.05));
      for (let k = 0, n = Math.floor(R() * 3.4); k < n; k++) { const [px, pz] = at(side, z + R() * 12, 1 + R() * 7); people.push(M4(px, 1.7, pz, R() * 6.28, 0.94 + R() * 0.12)); }
      if (R() < 0.45) for (let k = 0; k < 3; k++) { // 河岸咖啡座
        const [cx, cz] = at(side, z - 3 - k * 2.6, 12.8); tables.push(M4(cx, 1.7, cz));
        for (let q = 0; q < 3; q++) { const g = q * 2.1 + R(); chairs.push(M4(cx + Math.sin(g) * 0.75, 1.7, cz + Math.cos(g) * 0.75, g + Math.PI + (R() - 0.5) * 0.6)); if (R() < 0.35) people.push(M4(cx + Math.sin(g) * 1.3, 1.7, cz + Math.cos(g) * 1.3, g + Math.PI)); }
      }
      if (z > -430) for (let k = 0, prevB; k < 15; k++) { const q = k / 15, [bx, bz] = at(side, z + 7 - q * 14, 1.6); bulbs.push(M4(bx, 6.1 - Math.sin(q * Math.PI) * 1.0, bz)); if (k) rail.rod(prevB, [bx, 6.1 - Math.sin(q * Math.PI) * 1.0, bz], 0.008, iron); prevB = [bx, 6.1 - Math.sin(q * Math.PI) * 1.0, bz]; }
    }
  }
  const rm = rail.mesh(mat); rm.frustumCulled = false; scene.add(rm);
  const near = { far: 170, detail: true, low: false };
  instances(scene, new Builder().box(0.06, 1.24, 0.045, 0, 0.61, 0, iron).box(0.16, 0.02, 0.14, 0, 0.01, 0, iron).geometry(), mat, posts, { far: 260 });
  paste(scene, 'bench', benches, { ...near, low: true }); paste(scene, 'chair', chairs, near);
  instances(scene, new Builder().add(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 16), { color: [0.45, 0.44, 0.42], pos: [0, 0.72, 0] }).rod([0, 0, 0], [0, 0.72, 0], 0.03, iron).add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), { glow: [3.2, 1.5, 0.5], pos: [0, 0.8, 0] }).geometry(), mat, tables, near);
  instances(scene, new Builder().add(new THREE.OctahedronGeometry(0.055, 1), { glow: [6.5, 3.4, 1.25] }).geometry(), mat, bulbs, { far: 330 });

  crowd(scene, people, near);

  // 車流
  for (let i = 0; i < 70; i++) {
    const dir = i % 2 ? 1 : -1, z = MOUTH_Z + 15 + dir * 2;
    const col = dir > 0 ? [1.6, 1.25, 0.8] : [1.7, 0.12, 0.06];
    points.add([dir > 0 ? -700 : 700, 2.7, z], col, 2.4, [dir * 1400, 0, 0, 0.009 + (i % 5) * 0.0007 + i * 1e-5]);
  }
}

// ---------- 行人 ----------
export function crowd(scene, people, near) {
  const mat = propMaterial();
  const kinds = [[0.42, 0.16, 0.13], [0.13, 0.18, 0.33], [0.46, 0.42, 0.36], [0.14, 0.24, 0.20]], cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 8);
  kinds.forEach((shirt, k) => { // 行人：膠囊體組成，走路與站立兩種姿勢
    const b = new Builder(), pants = { color: k % 2 ? [0.06, 0.07, 0.11] : [0.16, 0.14, 0.12] }, skin = { color: [0.46, 0.31, 0.23] }, top = { color: shirt }, st = k % 2 ? 0.30 : 0.05;
    for (const s of [-1, 1]) {
      b.add(cap(0.068, 0.34), { ...pants, pos: [s * 0.085, 0.66, s * st * 0.32], rot: [-s * st, 0, 0] }).add(cap(0.05, 0.36), { ...pants, pos: [s * 0.085, 0.27, s * st * 0.75 - 0.03], rot: [-s * st * 0.6 + 0.1, 0, 0] })
        .add(new THREE.BoxGeometry(0.09, 0.07, 0.25), { color: [0.5, 0.5, 0.5], pos: [s * 0.085, 0.045, s * st * 0.95 + 0.03] })
        .add(cap(0.042, 0.24), { ...top, pos: [s * 0.215, 1.24, -s * st * 0.25], rot: [s * st * 0.9, 0, s * 0.12] }).add(cap(0.034, 0.22), { ...skin, pos: [s * 0.24, 0.97, -s * st * 0.35 + 0.05], rot: [s * st * 0.9 - 0.35, 0, s * 0.06] });
    }
    b.add(new THREE.CapsuleGeometry(0.15, 0.30, 4, 10).scale(1.12, 1, 0.72), { ...top, pos: [0, 1.18, 0] }).add(new THREE.CapsuleGeometry(0.13, 0.08, 4, 10).scale(1.1, 1, 0.8), { ...pants, pos: [0, 0.91, 0] })
      .add(cap(0.045, 0.06), { ...skin, pos: [0, 1.48, 0] }).add(new THREE.SphereGeometry(0.1, 12, 10).scale(0.88, 1.15, 1), { ...skin, pos: [0, 1.62, 0.01] })
      .add(new THREE.SphereGeometry(0.112, 12, 8, 0, 6.3, 0, k > 1 ? 1.9 : 1.45).scale(0.95, 1.15, 1.04), { color: [0.025, 0.02, 0.02], pos: [0, 1.635, -0.015] });
    if (k === 2) b.add(new THREE.BoxGeometry(0.26, 0.36, 0.13), { color: [0.12, 0.2, 0.24], pos: [0, 1.22, -0.17] });
    instances(scene, b.geometry(), mat, people.filter((_, i) => i % 4 === k), near);
  });
}
