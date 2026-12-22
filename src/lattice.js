// 蜂巢鋼構：沿任意曲面鋪設有厚度的六角框（白色烤漆、LED 藏在內側），後方是看得進室內的玻璃
import * as THREE from 'three';
import { ATMOS, LIGHT, uni } from './glsl.js';

const LED = /* glsl */ `
  uniform float uP; // 繞塔一圈的格數，顏色才接得起來
  vec4 hexCell(vec2 p){ const vec2 r=vec2(1.,1.7320508); vec2 h=r*.5,a=mod(p,r)-h,b=mod(p-h,r)-h; vec2 g=dot(a,a)<dot(b,b)?a:b; vec2 q=abs(g); return vec4(.5-max(dot(q,r*.5),q.x),length(g),p-g); }
  vec3 ledColor(vec2 c){ // 主調冷藍紫，偶爾掃過一道暖光
    float q=c.x*6.28318/uP, w=.5+.5*sin(c.y*.20+q-uTime*.75), s=.5+.5*sin(q*2.-c.y*.11+uTime*.42);
    vec3 k=mix(vec3(.05,.42,1.35),vec3(.42,.16,1.30),smoothstep(.15,.75,w)); k=mix(k,vec3(1.25,.20,.62),smoothstep(.62,1.,s)*.75);
    float sweep=exp(-pow(fract(c.y*.028-uTime*.085)*7.-1.2,2.));
    return (k*(.40+.75*w)*(1.-.6*sweep)+vec3(1.25,.62,.20)*sweep*.55)*.62;
  }`;

export const ROOM = /* glsl */ `
    vec3 room(vec3 p, vec3 rd, vec3 n, float H, float D, float gain){ // 視差室內：樓板、天花燈列、背牆、柱
      #ifdef FLATWALL
        float qa=atan(n.z,n.x);
      #else
        float qa=floor(atan(n.z,n.x)/.2617994+.5)*.2617994;
      #endif
      vec3 nh=vec3(cos(qa),0.,sin(qa)), T=vec3(nh.z,0.,-nh.x); float y=p.y-1.7, fl=floor(y/H); y-=fl*H;
      float slab=smoothstep(H-.62,H-.56,y); float dn=max(dot(rd,-nh),.06), ty=rd.y>0.?(H-.6-min(y,H-.61))/rd.y:-y/min(rd.y,-1e-4), tb=D/dn, t=min(ty,tb);
      float s=dot(p,T)+dot(rd,T)*t, z=dn*t, h=y+rd.y*t, seg=floor(s/7.), r=hash2(vec2(seg,fl*3.+floor(T.x*4.))), r2=hash1(r*91.7);
      vec3 tone=mix(vec3(1.,.60,.27),vec3(.92,.86,.74),step(.72,r2)); float on=step(ROOM_OFF,r)*(.35+.65*r2)*gain;
      vec3 c;
      if(ty<tb&&rd.y>0.){ float a=smoothstep(.10,.05,abs(fract(z/1.7)-.5)*1.7)*step(.16,abs(fract(s/2.4)-.5)); c=tone*(.10+2.0*a); }
      else if(ty<tb) c=tone*(.10+.10*smoothstep(3.,.0,z))*(.8+.2*step(.5,fract(s*.4)));
      else { float col=smoothstep(.34,.30,abs(fract(s/7.)-.5)*7.*.35); c=tone*(.20+.30*h/H)*(.55+.45*hash2(floor(vec2(s/1.75,fl))))*(1.-.65*col); c*=1.-.8*step(h,.95+.3*hash1(floor(s/.8)))*step(.55,hash1(floor(s/.8)+fl)); }
      return mix(c*on+vec3(.006,.007,.011),vec3(.020,.021,.027),slab);
    }
`;

export const latticeMaterial = (a, period = 24) => new THREE.ShaderMaterial({
  uniforms: uni({ uA: { value: a }, uP: { value: period } }), side: THREE.DoubleSide,
  vertexShader: `attribute vec2 aC; attribute vec2 aK; varying vec2 vC,vK; varying vec3 vN,vW; void main(){ vC=aC; vK=aK; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: ATMOS + LIGHT + LED + /* glsl */ `
    uniform float uA; varying vec2 vC,vK; varying vec3 vN,vW;
    void main(){
      vec3 n=normalize(vN), v=normalize(cameraPosition-vW); if(dot(n,v)<0.) n=-n;
      vec3 dif=ambientLight(vW,n), spec=vec3(0.); streetLight(vW,n,v,.35,dif,spec);
      vec3 led=ledColor(vC/uA); vec2 K=clamp(vK,0.,1.); float side=1.-K.y, d=K.x;
      vec3 c=vec3(.70,.71,.74)*(dif*1.5+vec3(.02,.026,.045));
      c+=led*side*(.06+1.05*exp(-d*4.2)+2.6*smoothstep(.07,.0,abs(d-.09)));       // 側面：靠玻璃處的 LED 線條與洗牆光
      c+=led*K.y*.07;                                                            // 正面只有反光
      c+=min(spec*.15,vec3(.5))+envColor(reflect(-v,n),.35)*(.05+.5*pow(1.-max(dot(n,v),0.),5.));
      gl_FragColor=vec4(applyFog(c,vW),1.);
    }`,
});

export const skinMaterial = (a, mode, period = 24) => new THREE.ShaderMaterial({ // mode：0 塔樓玻璃、1 屋頂板、2 大廳帷幕
  uniforms: uni({ uA: { value: a }, uP: { value: period } }), side: THREE.DoubleSide, defines: { MODE: mode, ROOM_OFF: mode === 2 ? '.10' : '.30' },
  vertexShader: `varying vec2 vUv; varying vec3 vN,vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: ATMOS + LED + /* glsl */ `
    uniform float uA; varying vec2 vUv; varying vec3 vN,vW;
    ${ROOM}
    void main(){
      vec3 v=normalize(cameraPosition-vW), n=normalize(vN); bool back=dot(n,v)<0.; if(back) n=-n;
      vec3 c; float fr=.045+.75*pow(1.-max(dot(n,v),0.),4.);
      #if MODE==2
        c=room(vW,-v,n,5.6,13.,1.35);
        float fw=fwidth(vUv.x), mu=smoothstep(.07+fw,.07,abs(fract(vUv.x/2.)-.5)*0.+abs(mod(vUv.x+1.,2.)-1.)), mh=smoothstep(.05+fw,.05,abs(mod(vW.y-1.7+1.4,2.8)-1.4));
        c=mix(c,vec3(.05,.05,.058),max(mu,mh*.8)); c+=envColor(reflect(-v,n),.05)*fr*(1.-mu);
      #else
        vec4 h=hexCell(vUv/uA); float e=h.x*uA, r=hash2(floor(h.zw*2.+.5)); vec3 led=ledColor(h.zw);
        #if MODE==0
          float lum=step(r,.30); vec3 g=room(vW,-v,n,4.2,8.,.95);
          g+=envColor(reflect(-v,n),.04)*fr*1.2+led*(.42*exp(-e*2.4)+.03);
          float dots=mix(1.,.55+.45*smoothstep(.10,.16,length(fract(vUv*4.)-.5)*.5),1.-smoothstep(.04,.12,fwidth(vUv.x)));
          vec3 f=led*(.12+.85*exp(-e*1.5)+.20*r)*dots+envColor(reflect(-v,n),.4)*fr*.6;   // 穿孔發光板
          c=mix(g,f,lum);
        #else
          if(back){ // 棚底：木格柵天花，被大廳燈光打亮
            float sl=mix(.75,.45+.55*smoothstep(.12,.2,abs(fract(vUv.y*2.2)-.5)),1.-smoothstep(.1,.35,fwidth(vUv.y)*2.2));
            c=vec3(.62,.34,.15)*sl*(.50+.35*sin(vUv.x*.35))*.55;
          } else { float sk=step(r,.40); c=mix(vec3(.030,.034,.050)+led*(.05+.55*exp(-e*1.9)),led*(.14+.55*exp(-e*1.0)),sk)+envColor(reflect(-v,n),.3)*(.08+fr); }
        #endif
      #endif
      gl_FragColor=vec4(applyFog(c,vW),1.);
    }`,
});

// S(u, v) → [x, y, z]，u、v 以公尺計；wrap：u 方向首尾相接
function normalAt(S, u, v, flip) {
  const e = 0.35, a = S(u - e, v), b = S(u + e, v), c = S(u, v - e), d = S(u, v + e);
  const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - c[0], d[1] - c[1], d[2] - c[2])).normalize();
  return flip ? n.negate() : n;
}

export function latticeGeometry(S, U, V, a, { depth = 0.6, width = 0.26, wrap = false, flip = false } = {}) {
  const R = a / Math.sqrt(3), pos = [], nor = [], cu = [], ck = [], seen = new Set();
  const cu2 = Math.round(U / a), cv = Math.ceil(V / (1.5 * R)) + 1, clampV = (v) => Math.min(V, Math.max(0, v)), clampU = (u) => (wrap ? u : Math.min(U, Math.max(0, u)));
  const quad = (P, n, C, K) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(P[i].x, P[i].y, P[i].z); nor.push(n.x, n.y, n.z); cu.push(...C[i]); ck.push(...K[i]); } };
  for (let j = -1; j <= cv; j++) for (let i = wrap ? 0 : -1; i < cu2 + (wrap ? 0 : 2); i++) {
    const cx = i * a + (((j % 2) + 2) % 2) * a * 0.5, cy = j * 1.5 * R;
    for (let k = 0; k < 6; k++) {
      const p = [0, 1].map((q) => { const t = ((k + q) * Math.PI) / 3; return [clampU(cx + R * Math.sin(t)), clampV(cy + R * Math.cos(t))]; });
      if (Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) < 0.05) continue;
      let mx = (p[0][0] + p[1][0]) / 2; if (wrap) mx = ((mx % U) + U) % U;
      const key = `${Math.round(mx * 8) % Math.round(U * 8)},${Math.round((p[0][1] + p[1][1]) * 4)}`; if (seen.has(key)) continue; seen.add(key);
      const A = new THREE.Vector3(...S(...p[0])), B = new THREE.Vector3(...S(...p[1])), nA = normalAt(S, ...p[0], flip), nB = normalAt(S, ...p[1], flip), dir = B.clone().sub(A).normalize();
      const tA = nA.clone().cross(dir).normalize(), tB = nB.clone().cross(dir).normalize();
      const at = (P, n, t, s, d) => P.clone().addScaledVector(n, d).addScaledVector(t, s);
      const w = width / 2, c = Math.min(0.05, w * 0.4), C = [p[0], p[1], p[1], p[0]], nm = nA.clone().add(nB).normalize(), tm = tA.clone().add(tB).normalize();
      quad([at(A, nA, tA, -w + c, depth), at(B, nB, tB, -w + c, depth), at(B, nB, tB, w - c, depth), at(A, nA, tA, w - c, depth)], nm, C, [[1, 1], [1, 1], [1, 1], [1, 1]]);
      for (const s of [-1, 1]) {
        quad([at(A, nA, tA, s * w, depth - c), at(B, nB, tB, s * w, depth - c), at(B, nB, tB, s * (w - c), depth), at(A, nA, tA, s * (w - c), depth)], nm.clone().addScaledVector(tm, s).normalize(), C, [[1, 0.7], [1, 0.7], [1, 1], [1, 1]]);
        quad([at(A, nA, tA, s * w * 1.15, -0.05), at(B, nB, tB, s * w * 1.15, -0.05), at(B, nB, tB, s * w, depth - c), at(A, nA, tA, s * w, depth - c)], tm.clone().multiplyScalar(s), C, [[0, 0], [0, 0], [1, 0], [1, 0]]);
      }
    }
  }
  const g = new THREE.BufferGeometry(), F = (x, n) => new THREE.Float32BufferAttribute(x, n);
  g.setAttribute('position', F(pos, 3)); g.setAttribute('normal', F(nor, 3)); g.setAttribute('aC', F(cu, 2)); g.setAttribute('aK', F(ck, 2));
  return g;
}

export function skinGeometry(S, U, V, nu, nv, flip = false) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = (i / nu) * U, v = (j / nv) * V, n = normalAt(S, u, v, flip); pos.push(...S(u, v)); nor.push(n.x, n.y, n.z); uv.push(u, v); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
