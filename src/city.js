import * as THREE from 'three';
import { ATMOS, shared, propMaterial } from './glsl.js';
import { Builder, rng } from './builder.js';
import { buildSigns } from './signs.js';
import { RIVER_HALF, MOUTH_Z, BRIDGE_Z, TOWER, WHEEL, riverX, riverAngle } from './path.js';

const BLOCK = 38;

// ---------- 建築：一個 InstancedMesh，窗戶全部在 shader 裡算 ----------
const buildingMaterial = (on = { value: 1 }) => new THREE.ShaderMaterial({
  uniforms: { uTime: shared.uTime, uOn: on },
  vertexShader: /* glsl */ `
    attribute vec3 iSize; attribute vec4 iStyle; attribute vec4 iTrim;
    varying vec3 vP,vW,vRd; flat varying vec3 vN,vNl,vSize; flat varying vec4 vStyle,vTrim;
    void main(){
      vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);
      vP=position*iSize; vSize=iSize; vStyle=iStyle; vTrim=iTrim; vNl=normal; vW=w.xyz;
      vN=normalize(mat3(instanceMatrix)*(normal/(iSize*iSize)));
      vec3 d=w.xyz-cameraPosition;
      vRd=vec3(dot(d,instanceMatrix[0].xyz)/iSize.x,d.y,dot(d,instanceMatrix[2].xyz)/iSize.z);
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader: ATMOS + /* glsl */ `
    uniform float uOn;
    varying vec3 vP,vW,vRd; flat varying vec3 vN,vNl,vSize; flat varying vec4 vStyle,vTrim; // style: seed, 亮燈率, 色溫, 類型
    float box(vec2 p,vec2 lo,vec2 hi,vec2 fw){ vec2 a=smoothstep(lo-fw,lo+fw,p)*(1.-smoothstep(hi-fw,hi+fw,p)); return a.x*a.y; }
    void main(){
      float seed=vStyle.x, type=vStyle.w; vec3 n=normalize(vN);
      vec3 base=mix(vec3(.10,.10,.13),vec3(.20,.155,.135),hash1(seed+3.));
      if(type>.5&&type<1.5) base=vec3(.055,.065,.09);
      vec3 amb=vec3(.04,.055,.14)*(.5+.5*n.y)+vec3(.07,.035,.08)*max(dot(n,normalize(vec3(.3,.1,-.9))),0.);
      float on=smoothstep(0.,14.,uOn*430.-vW.y);
      vec3 c;
      if(vNl.y>.5){
        vec2 e=vSize.xz*.5-abs(vP.xz); float rim=step(min(e.x,e.y),.5);
        c=base*amb*(1.2+rim*1.4)*(.8+.3*hash2(floor(vP.xz*.7)));
      } else {
        float side=abs(vNl.x)>.5?1.:0.;
        float u=side>.5?vP.z:vP.x, wid=side>.5?vSize.z:vSize.x, v=vP.y;
        float cols=max(1.,floor(wid/(type<1.?3.1:type<2.?1.9:4.2)));
        float cw=wid/cols, fh=type<2.?3.4:3.9;
        vec2 g=vec2((u/wid+.5)*cols,v/fh), id=floor(g), f=g-id, fw=max(fwidth(vec2((u/wid+.5)*cols,v/fh)),vec2(1e-4));
        float faceId=side*2.+step(0.,vNl.x+vNl.z);
        vec3 key=vec3(id.x+faceId*41.,id.y,floor(seed*13.));
        float h=hash3(key), h2=hash3(key+17.7), h3=hash3(key+41.1), h4=hash3(key+73.3);
        float prob=vStyle.y;
        if(type>=1.) prob*=.35+1.3*step(.42,hash2(vec2(id.y+faceId*0.,floor(seed*13.)))); // 辦公樓整層亮
        float lit=step(h,prob);
        if(h2>.982) lit*=step(.38,hash1(floor(uTime*(1.5+h3*5.))+h*91.));               // 少數窗戶閃爍
        else if(h2>.95) lit=step(.5,fract(uTime*.035+h3))*step(h,.8);                    // 有人回家、關燈
        vec2 m=type<1.?vec2(.22,.30):type<2.?vec2(.035,.13):vec2(.08,.30);
        vec2 hi=type<1.?vec2(.78,.80):type<2.?vec2(.965,.97):vec2(.92,.86);
        float win=box(f,m,hi,fw);
        float far=smoothstep(.4,1.2,max(fw.x,fw.y)), near=1.-smoothstep(.03,.12,max(fw.x,fw.y));
        vec3 warm=mix(vec3(1.,.47,.15),vec3(1.,.72,.38),h3), cool=mix(vec3(.80,.90,1.),vec3(.42,.66,1.),h3);
        vec3 col=mix(warm,cool,step(vStyle.z,h4));
        float power=.20+1.5*pow(h3,2.2);
        float room=mix(.7,1.12,f.y);
        if(near>0.&&lit>.5){
          // 室內視差：把每扇窗後面當成一個小房間來投射視線
          vec3 rd=normalize(vRd); float rn=max(-dot(rd,vNl),.02), ru=side>.5?rd.z:rd.x, rv=rd.y;
          vec2 o=vec2(f.x*cw,f.y*fh); float D=3.2+h2*2.;
          float tu=((ru>0.?cw:0.)-o.x)/(abs(ru)<1e-3?1e-3:ru), tv=((rv>0.?fh:0.)-o.y)/(abs(rv)<1e-3?1e-3:rv), tb=D/rn;
          float t=min(tb,min(tu,tv)); vec3 q=vec3(o+vec2(ru,rv)*t,rn*t);
          float s=t==tb?.95:(t==tu?.68:(rv>0.?1.15:.42));
          if(t==tb){ float fx=floor(q.x*1.3+h*9.); s*=1.-.6*step(q.y,.5+1.5*hash2(vec2(fx,h*50.)))*step(.35,hash2(vec2(fx,h2*50.))); }
          vec2 lampP=vec2(cw*.5,D*.45); s*=.55+1.1*exp(-dot(q.xz-lampP,q.xz-lampP)*.35);
          if(rv>0.&&t==tv) s+=1.6*exp(-dot(q.xz-lampP,q.xz-lampP)*9.);
          room=mix(room,s,near);
        }
        // 窗簾、窗框
        float curtain=step(.62,h2)*step(f.x,.36+.25*h)*.8;
        room*=1.-curtain*(.45+.2*sin(f.x*90.)*near);
        float mull=type<1.?1.-smoothstep(.012,.012+fw.x,abs(f.x-.5)):1.-smoothstep(.02,.02+fw.y,abs(f.y-.42));
        room*=1.-mull*.75*(1.-far);
        vec3 light=col*mix(lit*win*power*room,prob*(type<1.?.13:.22),far);
        // 外牆：磁磚、樓板線、水漬
        float tile=mix(.92+.16*hash2(floor(vec2(u*2.,v*4.))+seed),1.,smoothstep(.1,.6,fw.x));
        float stain=.75+.35*hash2(vec2(floor(u*1.7),floor(seed*7.)))*smoothstep(0.,1.,f.y+.3);
        vec3 wall=base*tile*stain;
        float slab=1.-smoothstep(.045,.045+fw.y,abs(f.y-.03));
        wall*=1.+slab*.7*(1.-far);
        vec3 st=vec3(1.5,.70,.24)*exp(-max(vW.y-2.,0.)/7.)*.80;
        c=wall*(amb+st)*(1.-win*.7);
        if(type<1.&&far<.9){
          float bay=step(.45,hash2(vec2(id.x+faceId*41.,floor(seed*13.))));
          float rail=box(f,vec2(.10,.05),vec2(.90,.30),fw)*bay;                         // 陽台欄杆
          float bars=smoothstep(.25,.4,abs(fract(f.x*14.)-.5)*2.);
          c+=wall*(amb+st)*rail*mix(.5,bars,near)*1.6; light*=1.-rail*.85*mix(1.,bars,near);
          float ac=box(f,vec2(.80,.42),vec2(.965,.62),fw)*step(.5,h4);                   // 冷氣機
          c=mix(c,vec3(.34,.34,.36)*(amb+st*.7)*(.7+.5*step(.5,fract(f.y*30.))),ac*(1.-far));
        }
        if(type>=1.){ // 玻璃帷幕反映天空
          float fr=pow(1.-clamp(-dot(normalize(vRd),vNl),0.,1.),3.);
          vec3 rr=reflect(normalize(vW-cameraPosition),n);
          c+=win*(hazeColor(rr)*.45+vec3(.02,.03,.07))*(.25+fr)*(.7+.5*h3);
        }
        c+=light*on;
        // 一樓店面
        if(vW.y<6.2&&vStyle.y>0.&&seed<900.){
          float sy=vW.y-1.7, sx=u/wid*max(1.,floor(wid/5.)), si=floor(sx+50.), sf=fract(sx+50.);
          float a=hash3(vec3(si,faceId,floor(seed*13.))), b2=hash3(vec3(si,faceId+5.,floor(seed*13.)));
          vec2 sw=vec2(fwidth(u/wid*max(1.,floor(wid/5.))),fwidth(vW.y))+1e-4;
          float open=step(.30,a);
          float glass=box(vec2(sf,sy),vec2(.06,.25),vec2(.94,2.75),sw);
          float shelf=.55+.45*step(.35,hash2(vec2(floor(sf*9.),floor(sy*2.4))+si));
          float sign=box(vec2(sf,sy),vec2(.03,3.0),vec2(.97,3.85),sw);
          vec3 sc=b2<.25?vec3(1.3,.16,.10):b2<.45?vec3(.12,.75,.55):b2<.62?vec3(.15,.45,1.4):b2<.85?vec3(1.3,.75,.25):vec3(1.2,.3,.9);
          vec3 shop=wall*(amb+st);
          shop=mix(shop,mix(vec3(.05,.05,.06)*(.7+.5*step(.5,fract(sy*5.))),mix(vec3(1.,.62,.28),vec3(.85,.95,1.),step(.7,b2))*shelf*.95,open),glass);
          shop=mix(shop,sc*(.35+.55*open)*(1.-.55*step(.45,hash2(floor(vec2(sf*22.,sy*6.))+si*3.))*step(.2,sf)*step(sf,.8)),sign);
          c=mix(c,shop,1.-smoothstep(4.05,4.2,sy));
        }
        float edge=wid*.5-abs(u);
        float aw=max(fwidth(u),.02), bw=max(fwidth(v),.02);
        float corner=1.-smoothstep(.20,.20+aw,edge), top=1.-smoothstep(.42,.42+bw,vSize.y-v);
        if(vTrim.w>1.5) c+=vTrim.rgb*max(corner,top)*on;
        else if(vTrim.w>.5) c+=vTrim.rgb*top*on;
        if(seed>=900.) c+=vec3(1.,.55,.2)*.20*on*(1.-win)*(.35+.65*exp(-fract(v/61.)*3.)); // 85 大樓泛光照明
      }
      gl_FragColor=vec4(applyFog(c,vW),1.);
    }`,
});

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
  const R = rng(807), B = new Buildings(), signs = [], tanks = [];
  const style = (h) => {
    const type = h > 45 ? (R() < 0.6 ? 1 : 2) : R() < 0.78 ? 0 : 2;
    const trim = R() < (h > 45 ? 0.4 : 0.1) ? [...TRIMS[Math.floor(R() * TRIMS.length)], R() < 0.4 ? 2 : 1] : [0, 0, 0, 0];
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
        tower(riverX(zc) + off * Math.cos(a), zc - off * Math.sin(a), d, h, w, a);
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
    if (Math.abs(x - TOWER.x) < 72 && Math.abs(z - TOWER.z) < 62) continue;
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
  scene.add(buildSigns(signs));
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
  uniforms: { uTime: shared.uTime }, side: THREE.DoubleSide,
  vertexShader: `attribute vec3 aBank; varying vec3 vW,vB; void main(){ vW=position; vB=aBank; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
  fragmentShader: ATMOS + /* glsl */ `
    varying vec3 vW,vB; // vB: 離岸距離, 沿岸座標, 是否為牆面
    void main(){
      float lamp=mod(vB.y,14.)-7.;
      vec3 c;
      if(vB.z>.5){
        float stone=.75+.25*hash2(floor(vec2(vB.y/1.6+step(1.,mod(vW.y*2.,2.))*.5,vW.y*2.)));
        c=vec3(.05,.06,.12)*.5*stone+vec3(.55,.26,.08)*stone*.5*exp(-lamp*lamp/14.)*smoothstep(-1.,1.8,vW.y);
        float led=smoothstep(.13,.06,abs(vW.y-1.45));
        vec3 lc=mix(vec3(.08,.55,1.5),vec3(.75,.22,1.4),.5+.5*sin(vB.y*.018+uTime*.35));
        c+=lc*led*.85+lc*.055*smoothstep(-1.,1.4,vW.y);
      } else {
        vec2 tq=vec2(vB.x+step(1.,mod(vB.y,2.))*.5,vB.y); float tw=max(fwidth(tq.x),fwidth(tq.y)); vec2 tf=abs(fract(tq)-.5); float tile=(.78+.3*hash2(floor(tq)))*(1.-.35*smoothstep(.46,.49,max(tf.x,tf.y))*(1.-smoothstep(.05,.3,tw)));
        tile=mix(tile,.9,smoothstep(.3,1.,tw));
        c=vec3(.012,.014,.032)*tile;
        float walk=1.-smoothstep(12.,15.,vB.x);
        c+=vec3(1.,.48,.16)*tile*walk*(.62*exp(-(lamp*lamp+pow(vB.x-3.,2.))/16.)+.05);
        // 街道：街廓邊界的暖色車道光
        vec2 g=vW.xz/38.; vec2 e=abs(fract(g)-.5); e=(.5-e)*38.;
        float city=smoothstep(34.,60.,vB.x);
        vec2 road=1.-smoothstep(3.5,7.5,e);
        vec2 dots=.35+.65*smoothstep(.35,.0,abs(fract(vW.zx/19.)-.5));
        c+=vec3(1.,.46,.15)*city*(road.x*dots.x+road.y*dots.y)*.42;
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

// ---------- 路燈與行道樹 ----------
export function buildStreet(scene, points) {
  const R = rng(21), mat = propMaterial();
  const lampB = new Builder(), iron = { color: [0.16, 0.16, 0.2] };
  lampB.rod([0, 0, 0], [0, 6.2, 0], 0.09, iron).rod([0, 6.2, 0], [1.5, 6.7, 0], 0.06, iron)
    .box(0.95, 0.16, 0.36, 1.6, 6.66, 0, { glow: [7, 3.5, 1.25] });
  const treeB = new Builder();
  treeB.rod([0, 0, 0], [0.1, 2.4, 0], 0.17, { color: [0.2, 0.14, 0.1] }).rod([0.1, 2.3, 0], [0.9, 3.8, 0.3], 0.09, { color: [0.2, 0.14, 0.1] }).rod([0.1, 2.3, 0], [-0.8, 3.7, -0.3], 0.09, { color: [0.2, 0.14, 0.1] });
  for (const [x, y, z, r] of [[0, 4.6, 0, 1.6], [1.2, 4.2, 0.6, 1.15], [-1.2, 4.1, -0.5, 1.2], [0.3, 4.1, -1.2, 1.05], [-0.4, 4.3, 1.2, 1.1], [0.4, 5.7, 0.2, 1.05]]) {
    const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position; // 葉叢：把頂點推亂
    for (let k = 0; k < p.count; k++) { const q = 0.84 + 0.32 * Math.abs(Math.sin(p.getX(k) * 7.1 + p.getY(k) * 9.7 + p.getZ(k) * 8.3)); p.setXYZ(k, p.getX(k) * q, p.getY(k) * q * 0.85, p.getZ(k) * q); }
    treeB.add(g, { color: [0.13 + R() * 0.08, 0.24 + R() * 0.09, 0.12], pos: [x, y, z] });
  }
  const lamps = [], trees = [];
  const M = (x, y, z, yaw, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s));
  const halo = [1.25, 0.56, 0.17];
  for (const side of [-1, 1]) {
    for (let z = 84 + 7 - 14; z > MOUTH_Z + 6; z -= 14) {
      if (Math.abs(z - BRIDGE_Z) < 9) continue;
      const a = riverAngle(z), o = side * (RIVER_HALF + 1.6), c = Math.cos(a), s = Math.sin(a);
      const x = riverX(z) + o * c, zz = z - o * s;
      lamps.push(M(x, 1.7, zz, side > 0 ? a + Math.PI : a)); // 燈臂伸向河面
      points.add([x - side * 1.6 * c, 8.35, zz + side * 1.6 * s], halo, 7.5);
      const o2 = side * (RIVER_HALF + 9 + R() * 2), z2 = z - 7 + R() * 2;
      if (R() < 0.85) trees.push(M(riverX(z2) + o2, 1.7, z2, R() * 6, 0.8 + R() * 0.6));
    }
    for (let x = RIVER_HALF + 12; x < 620; x += 18) {
      lamps.push(M(side * x, 1.7, MOUTH_Z + 3, Math.PI / 2));
      points.add([side * x, 8.35, MOUTH_Z + 1.4], halo, 7.5);
      if (R() < 0.5) trees.push(M(side * x + 8, 1.7, MOUTH_Z + 9, R() * 6, 0.9 + R() * 0.6));
    }
  }
  const inst = (b, list) => {
    const m = new THREE.InstancedMesh(b.geometry(), mat, list.length);
    list.forEach((x, i) => m.setMatrixAt(i, x)); m.frustumCulled = false; scene.add(m);
  };
  inst(lampB, lamps); inst(treeB, trees);

  // 河堤欄杆、長椅、行人、燈串
  const rail = new Builder(), posts = [], benches = [], people = [], bulbs = [];
  const at = (side, z, o) => { const a = riverAngle(z), k = side * (RIVER_HALF + o); return [riverX(z) + k * Math.cos(a), z - k * Math.sin(a), a]; };
  const steel = { color: [0.4, 0.42, 0.5] };
  for (const side of [-1, 1]) {
    for (let z = 74; z > MOUTH_Z + 6; z -= 6) {
      if (Math.abs(z - 3 - BRIDGE_Z) < 10) continue;
      const [x0, z0] = at(side, z, 0.35), [x1, z1] = at(side, z - 6, 0.35);
      for (const y of [2.1, 2.45, 2.85]) rail.rod([x0, y, z0], [x1, y, z1], y > 2.8 ? 0.05 : 0.022, steel);
      for (let k = 0; k < 3; k++) { const [x, zz, a] = at(side, z - k * 2, 0.35); posts.push(M(x, 1.7, zz, a)); }
    }
    for (let z = 70; z > MOUTH_Z + 12; z -= 14) {
      if (Math.abs(z - BRIDGE_Z) < 12) continue;
      const [x, zz, a] = at(side, z, 5.6); if (R() < 0.7) benches.push(M(x, 1.7, zz, side > 0 ? a + Math.PI : a));
      for (let k = 0, n = Math.floor(R() * 3.2); k < n; k++) { const [px, pz] = at(side, z + R() * 12, 1 + R() * 7); people.push(M(px, 1.7, pz, R() * 6.28, 0.92 + R() * 0.14)); }
      if (z > -430) for (let k = 0; k < 11; k++) { const q = k / 11, [bx, bz] = at(side, z + 7 - q * 14, 1.6); bulbs.push(M(bx, 7.9 - Math.sin(q * Math.PI) * 1.5, bz, 0)); }
    }
  }
  scene.add(rail.mesh(mat));
  inst(new Builder().box(0.07, 1.15, 0.07, 0, 0.57, 0, steel), posts);
  inst(new Builder().box(0.5, 0.08, 1.8, 0, 0.46, 0, { color: [0.45, 0.3, 0.2] }).box(0.07, 0.45, 1.8, -0.26, 0.75, 0, { color: [0.45, 0.3, 0.2] }).box(0.4, 0.45, 0.08, 0, 0.22, 0.7).box(0.4, 0.45, 0.08, 0, 0.22, -0.7), benches);
  inst(new Builder().add(new THREE.OctahedronGeometry(0.1, 0), { glow: [4.2, 2.1, 0.7] }), bulbs);
  const kinds = [[0.5, 0.2, 0.16], [0.18, 0.24, 0.42], [0.5, 0.46, 0.4], [0.2, 0.32, 0.26]];
  kinds.forEach((shirt, k) => {
    const pb = new Builder(), dark = { color: [0.08, 0.09, 0.14] };
    pb.rod([-0.1, 0, 0.1], [-0.09, 0.82, 0], 0.075, dark).rod([0.1, 0, -0.12], [0.09, 0.82, 0], 0.075, dark)
      .add(new THREE.CylinderGeometry(0.2, 0.15, 0.62, 7), { color: shirt, pos: [0, 1.12, 0] })
      .rod([-0.24, 1.38, 0], [-0.27, 0.82, 0.1], 0.05, { color: shirt }).rod([0.24, 1.38, 0], [0.27, 0.82, -0.08], 0.05, { color: shirt })
      .add(new THREE.IcosahedronGeometry(0.125, 1), { color: [0.55, 0.4, 0.32], pos: [0, 1.6, 0] }).add(new THREE.IcosahedronGeometry(0.135, 1), { color: [0.05, 0.04, 0.05], pos: [0, 1.65, -0.03] });
    inst(pb, people.filter((_, i) => i % 4 === k));
  });

  // 車流
  for (let i = 0; i < 70; i++) {
    const dir = i % 2 ? 1 : -1, z = MOUTH_Z + 15 + dir * 2;
    const col = dir > 0 ? [1.6, 1.25, 0.8] : [1.7, 0.12, 0.06];
    points.add([dir > 0 ? -700 : 700, 2.7, z], col, 2.4, [dir * 1400, 0, 0, 0.009 + (i % 5) * 0.0007 + i * 1e-5]);
  }
}
