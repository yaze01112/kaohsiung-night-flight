import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { ATMOS, LIGHT, uni } from './glsl.js';
import { rng } from './builder.js';

// 由風浪頻譜（Phillips 型）反傅立葉合成的無縫水波斜率圖，RG = 斜率（均方根 1）
function waveSlopes(N = 256) {
  const R = rng(5), re = [new Float32Array(N * N), new Float32Array(N * N)], im = [new Float32Array(N * N), new Float32Array(N * N)];
  const gauss = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.28318 * R());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const kx = x < N / 2 ? x : x - N, ky = y < N / 2 ? y : y - N, k = Math.hypot(kx, ky), i = y * N + x;
    if (k < 1 || k > 72) continue;
    const dir = 0.35 + 0.65 * ((kx * 0.45 + ky * 0.89) / k) ** 2, A = dir * Math.exp(-3 / (k * k)) / k ** 2.35 * Math.exp(-((k / 62) ** 2));
    const a = gauss() * A, b = gauss() * A;
    re[0][i] = -b * kx; im[0][i] = a * kx; re[1][i] = -b * ky; im[1][i] = a * ky; // 微分 = 乘 ik
  }
  const fft = (r, m, off, st) => { // 原地反 FFT
    for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const p = off + i * st, q = off + j * st; let t = r[p]; r[p] = r[q]; r[q] = t; t = m[p]; m[p] = m[q]; m[q] = t; } }
    for (let len = 2; len <= N; len <<= 1) { const g = 2 * Math.PI / len; for (let k = 0; k < len / 2; k++) { const c = Math.cos(g * k), s = Math.sin(g * k); for (let i = k; i < N; i += len) { const p = off + i * st, q = p + (len / 2) * st, x = r[q] * c - m[q] * s, y = r[q] * s + m[q] * c; r[q] = r[p] - x; m[q] = m[p] - y; r[p] += x; m[p] += y; } } }
  };
  const out = new Uint16Array(N * N * 4), H = THREE.DataUtils.toHalfFloat;
  for (let c = 0; c < 2; c++) {
    for (let y = 0; y < N; y++) fft(re[c], im[c], y * N, 1);
    for (let x = 0; x < N; x++) fft(re[c], im[c], x, N);
    let v = 0; for (const q of re[c]) v += q * q; v = 1 / Math.sqrt(v / (N * N));
    for (let i = 0; i < N * N; i++) out[i * 4 + c] = H(Math.max(-5, Math.min(5, re[c][i] * v)));
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.anisotropy = 8;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export function buildWater(scene) {
  const water = new Reflector(new THREE.PlaneGeometry(6000, 6000), {
    textureWidth: 960, textureHeight: 540, multisample: 0, clipBias: 0.001,
    shader: {
      name: 'NightWater',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tN: { value: null }, uTan: { value: new THREE.Vector2(1, 1) }, uTaps: { value: 12 }, uH: { value: 1080 }, ...uni() },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv=textureMatrix*vec4(position,1.); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: ATMOS + LIGHT + /* glsl */ `
        uniform sampler2D tDiffuse,tN; uniform vec2 uTan; uniform float uTaps,uH; varying vec4 vUv; varying vec3 vW;
        // 一層波：tile 為重複尺寸(公尺)、a 為斜率均方根；太細而看不清的波轉成「粗糙度」var
        vec2 layer(vec2 p, float tile, float a, vec2 drift, float foot, inout float var){
          float seen=1.-smoothstep(.12,.75,foot/tile*14.);
          var+=a*a*(1.-seen*seen);
          return texture2D(tN,p/tile+uTime*drift/tile).xy*a*seen;
        }
        void main(){
          vec3 V=cameraPosition-vW; float d=length(V); V/=d;
          vec2 vh=normalize(V.xz), p=vW.xz;
          float foot=d*2.*uTan.y/uH/sqrt(max(V.y,.004));                       // 像素在水面上的等效大小
          float gust=texture2D(tN,p/210.+uTime*vec2(.0016,.0022)).x+texture2D(tN,p.yx/73.-uTime*vec2(.002,.003)).y*.7;
          float wind=mix(.50,1.45,smoothstep(-1.4,1.6,gust));                    // 一陣一陣的風，水面有鏡面也有碎波
          float var=.00003; vec2 s=vec2(0.);
          s+=layer(p,46.,.0200,vec2(.5,1.1),foot,var);
          s+=layer(p.yx+7.,17.,.0330*wind,vec2(-.45,.75),foot,var);
          s+=layer(p+3.,6.1,.0400*wind,vec2(.40,.52),foot,var);
          s+=layer(p.yx,2.3,.0360*wind,vec2(-.27,.36),foot,var);
          s+=layer(p,.83,.0230*wind,vec2(.17,-.21),foot,var);
          float along=dot(s,vh), across=dot(s,vec2(-vh.y,vh.x));
          vec2 uv=vUv.xy/vUv.w;
          float j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))+uTime*37.7);
          float high=smoothstep(35.,110.,cameraPosition.y), sig=sqrt(var)*mix(1.,.62,high), el=V.y; // 高空俯看時收斂散射，天際線倒影才成形
          vec3 r=vec3(0.); float w=0.;
          for(int i=0;i<16;i++){
            if(float(i)>=uTaps) break;
            float k=((float(i)+j)/uTaps-.5)*2., g=exp(-k*k*2.2);
            float e=abs(el+2.*(along+k*sig*2.1))-el;                            // 反射方向的仰角變化；低於水面就折回
            float x=2.*(across+sig*.8*sin(k*37.+j*6.))*(el+.02);
            vec2 q=uv+vec2(x/(2.*uTan.x),-e/(2.*uTan.y));
            vec3 c=min(texture2D(tDiffuse,clamp(q,vec2(.002),vec2(.998))).rgb,vec3(14.));
            float below=smoothstep(.03,-.06,q.y);
            if(below>0.) c=mix(c,skyColor(normalize(vec3(-V.x,el+e,-V.z)),4.),below); // 倒影超出畫面時改用天空
            r+=c*g; w+=g;
          }
          r/=w;
          float ct=sqrt(pow(max(el+along,0.),2.)+var*1.5);
          float F=.02+.98*pow(1.-min(ct,1.),5.);
          float shore=24.-abs(vW.x-riverX(vW.z)); float river=step(${'-604.'},vW.z);
          vec3 body=vec3(.0022,.0075,.0098)+vec3(.030,.017,.006)*exp(-max(shore,0.)*.35)*river; // 水體色，近岸被路燈打亮
          vec3 c=body*(1.-F)+r*mix(F,1.,.05+.33*high)*(1.12+1.3*high);
          // 路燈直接在碎波上的閃光
          vec3 n=normalize(vec3(s.x,1.,s.y)), dif=vec3(0.), sp=vec3(0.);
          if(d<90.) streetLight(vW,n,V,.012,dif,sp);
          c+=sp*.05*smoothstep(90.,30.,d);
          float f=fogAmount(vW);
          gl_FragColor=vec4(mix(c,hazeColor(-V)*.85,f*.8),1.);
        }`,
    },
  });
  water.material.uniforms.tN.value = waveSlopes();
  for (const [k, u] of Object.entries(uni())) water.material.uniforms[k] = u; // Reflector 會複製 uniforms，這裡接回共用的
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0, -900);
  water.frustumCulled = false;
  scene.add(water);
  return water;
}
