import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { ATMOS, shared } from './glsl.js';

// 可無縫拼接的水波法線圖（正弦波疊加，整數頻率）
function waveNormals(N = 256) {
  const waves = [];
  for (let i = 0; i < 46; i++) {
    const a = Math.sin(i * 127.1) * 43758.5453, r1 = a - Math.floor(a), b = Math.sin(i * 311.7) * 24634.63, r2 = b - Math.floor(b);
    const k = 2 + Math.pow(i / 46, 1.5) * 26, th = r1 * Math.PI * 2;
    const kx = Math.round(Math.cos(th) * k), ky = Math.round(Math.sin(th) * k), m = Math.hypot(kx, ky) || 1;
    waves.push([kx, ky, r2 * 6.283, 1 / Math.pow(m, 0.45)]);
  }
  const g = new Float32Array(N * N * 2); let max = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let dx = 0, dy = 0;
    for (const [kx, ky, p, A] of waves) { const c = Math.cos(((kx * x + ky * y) / N) * 6.28318 + p) * A, m = Math.hypot(kx, ky) || 1; dx += c * kx / m; dy += c * ky / m; }
    const i = (y * N + x) * 2; g[i] = dx; g[i + 1] = dy; max = Math.max(max, Math.abs(dx), Math.abs(dy));
  }
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { d[i * 4] = (g[i * 2] / max * 0.5 + 0.5) * 255; d[i * 4 + 1] = (g[i * 2 + 1] / max * 0.5 + 0.5) * 255; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.anisotropy = 4;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export function buildWater(scene) {
  const water = new Reflector(new THREE.PlaneGeometry(6000, 6000), {
    textureWidth: 960, textureHeight: 540, multisample: 0, clipBias: 0.001,
    shader: {
      name: 'NightWater',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tN: { value: null }, uTime: { value: 0 } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv=textureMatrix*vec4(position,1.); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: ATMOS + /* glsl */ `
        uniform sampler2D tDiffuse,tN; varying vec4 vUv; varying vec3 vW;
        vec2 slope(vec2 p){
          vec2 a=texture2D(tN,p*.027+uTime*vec2(.006,.013)).xy;
          vec2 b=texture2D(tN,p*.083+uTime*vec2(-.019,.027)).yx;
          vec2 c=texture2D(tN,p.yx*.23+uTime*vec2(.045,-.034)).xy;
          vec2 e=texture2D(tN,p*.61+uTime*vec2(-.07,.09)).xy;
          vec2 h=texture2D(tN,p.yx*1.7+uTime*vec2(.13,.11)).xy;
          return (a-.5)*.40+(b-.5)*.60+(c-.5)*.75+(e-.5)*.75+(h-.5)*.45;
        }
        void main(){
          vec3 V=cameraPosition-vW; float d=length(V); V/=d;
          vec2 vh=normalize(V.xz), s=slope(vW.xz);
          float calm=mix(1.,.55,smoothstep(150.,900.,d));
          float along=dot(s,vh)*calm, across=dot(s,vec2(-vh.y,vh.x))*calm;
          vec2 uv=vUv.xy/vUv.w;
          // 掠射角下垂直方向拉得遠比水平長，燈影因此成為長條
          float graze=clamp(V.y*2.,.10,1.);
          vec2 off=vec2(across*.040*(.4+graze), along*.17);
          float j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          vec3 r=vec3(0.); float w=0.;
          for(int i=0;i<11;i++){
            float k=(float(i)+j-5.5)/5.5, g=exp(-k*k*1.8);
            vec2 q=uv+off*(1.+k*.55)+vec2(k*across*.010,k*.115);
            r+=min(texture2D(tDiffuse,clamp(q,.002,.998)).rgb,vec3(9.))*g; w+=g;
          }
          r/=w;
          float F=.03+.97*pow(1.-clamp(V.y+along*.25,0.,1.),4.);
          F=mix(.26,1.,F);
          vec3 c=vec3(.003,.010,.024)+r*F*1.05;
          // 波光：波面剛好把天光與燈光折向鏡頭
          float gl=pow(clamp(.5+along*1.9,0.,1.),9.);
          c+=(r*1.1+vec3(.010,.014,.034))*gl*smoothstep(4.,16.,d)*(1.-smoothstep(60.,420.,d));
          float f=fogAmount(vW);
          gl_FragColor=vec4(mix(c,hazeColor(-V)*.8,f*.75),1.);
        }`,
    },
  });
  water.material.uniforms.tN.value = waveNormals();
  water.material.uniforms.uTime = shared.uTime;
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0, -900);
  water.frustumCulled = false;
  scene.add(water);
  return water;
}
