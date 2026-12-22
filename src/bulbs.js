// 燈串燈泡：離焦時散成光圈，移動時沿速度方向拉長（自帶景深與動態模糊，才能貼著鏡頭掃過）
import * as THREE from 'three';
import { ATMOS, uni } from './glsl.js';

export const lensUniforms = { uFocusB: { value: 60 }, uPrevVP: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2(1920, 1080) }, uLensA: { value: 0.075 } };

export function bulbMesh(list) { // [x, y, z, r, g, b, 半徑]
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => [b[0], b[1], b[2], b[6] ?? 0.05])), 4));
  g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => [b[3], b[4], b[5]])), 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: uni(lensUniforms), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: ATMOS + /* glsl */ `
      attribute vec4 iP; attribute vec3 iC; uniform float uFocusB,uLensA; uniform mat4 uPrevVP; uniform vec2 uRes; varying vec2 vQ; varying vec3 vC; varying float vL,vR,vK;
      void main(){
        vec4 w=modelMatrix*vec4(iP.xyz,1.); w.x+=sin(uTime*1.6+w.z*.8+w.x)*.02*max(9.-w.y,0.)*.4; vec4 c=projectionMatrix*viewMatrix*w, p=uPrevVP*w;
        float z=c.w; if(z<.12){ gl_Position=vec4(2.,2.,2.,1.); return; }
        vec2 s=c.xy/z*.5*uRes, v=p.w>.1?s-p.xy/p.w*.5*uRes:vec2(0.); float l=length(v), ml=uRes.y*.10; v*=min(1.,ml/max(l,.001)); l=min(l,ml);
        float phys=iP.w*projectionMatrix[1][1]*.5*uRes.y/z, coc=uLensA*uRes.y*abs(1./z-1./uFocusB), r=max(max(phys,coc),1.2);
        vec2 d=l>.01?v/l:vec2(1.,0.), n=vec2(-d.y,d.x); float ex=r+l*.5+1.5, ey=r+1.5;
        vec2 o=d*position.x*ex+n*position.y*ey; vQ=vec2(position.x*ex,position.y*ey); vL=l*.5; vR=r; vK=smoothstep(3.,9.,coc);
        float area=(phys*phys+.4*min(1.,4900./(z*z)))/(r*r+r*l*.64); // 能量守恆：越散越暗
        vC=iC*(1.-fogAmount(w.xyz)*.8)*max(area*4.2,.004)*(.7+.6*fract(iP.x*7.31+iP.y*3.17+iP.z*1.7))*smoothstep(.12,.5,z)*(.86+.14*sin(uTime*2.+iP.x*9.+iP.y*5.)); vC=min(vC,iC*.9);
        gl_Position=vec4(((s-v*.5)+o)/(.5*uRes)*z,c.z,z);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying vec3 vC; varying float vL,vR,vK;
      void main(){ float q=length(vec2(max(abs(vQ.x)-vL,0.),vQ.y)), e=1.-smoothstep(vR-1.2-.04*vR,vR+.6,q); if(e<=0.) discard;
        float ring=mix(1.,.72+.55*smoothstep(.55,.95,q/vR),vK); float tail=mix(1.,1.-smoothstep(vL*.35,vL+vR,abs(vQ.x)),clamp(vL/vR*.6,0.,.85)), core=exp(-q*q/(vR*vR)*5.); gl_FragColor=vec4(vC*e*ring*tail*(.75+core*1.5*(1.-vK*.6)),1.); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 6;
  return m;
}
