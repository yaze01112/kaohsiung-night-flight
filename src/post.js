import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { ATMOS, LIGHT, uni, shared, LAMP_OFF, LAMP_Y } from './glsl.js';

const FS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

// 體積光霧：沿著視線一步步累積路燈在水氣中的散射光（低解析度，之後再放大）
const FogShader = {
  depthTest: false, depthWrite: false,
  vertexShader: FS,
  fragmentShader: ATMOS + LIGHT + /* glsl */ `
    uniform sampler2D tD,tNoise; uniform mat4 uInv; uniform vec3 uCam; uniform float uSteps; uniform vec4 uGlow[4]; uniform vec3 uGlowC[4]; varying vec2 vUv;
    vec3 scatter(vec3 L, vec3 rd, float I){ float d2=dot(L,L), w=max(0.,1.-d2/1600.), mu=dot(L*inversesqrt(d2),rd); return LAMPC*I*w*w/(d2+1.5)*(.55+1.5*pow(max(mu,0.),6.)); }
    void main(){
      float dep=texture2D(tD,vUv).r; vec4 w=uInv*vec4(vec3(vUv,dep)*2.-1.,1.); w/=w.w;
      vec3 ro=uCam, rd=w.xyz-ro; float far=length(rd); rd/=far; far=min(far,240.);
      float j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))+uTime*7.3);
      vec3 sum=vec3(0.); float prev=0.;
      for(int i=0;i<20;i++){
        if(float(i)>=uSteps) break;
        float k=(float(i)+j)/uSteps, t=far*k*k, dt=t-prev; prev=t; vec3 p=ro+rd*t; // 近處步伐小、遠處大
        if(p.y<0.) break;
        float n=texture2D(tNoise,p.xz/70.+vec2(p.y*.02,uTime*.004)).x*.5+texture2D(tNoise,p.zx/23.+vec2(uTime*.01,p.y*.05)).y*.5;
        float dens=exp(-p.y/11.)*(.75+.38*n); vec3 l=vec3(0.);
        if(p.z>-615.&&p.z<100.){
          float c=riverX(p.z), kk=floor((77.-p.z)/14.+.5);
          for(int s=-1;s<=1;s+=2) for(int m=0;m<=1;m++){
            float z=77.-14.*(kk+float(m)*(77.-p.z>kk*14.?1.:-1.));
            l+=scatter(vec3(riverX(z)+float(s)*${LAMP_OFF.toFixed(2)},${LAMP_Y.toFixed(2)},z)-p,rd,16.*lampOn(z));
          }
        }
        l+=vec3(.0105,.0066,.0052)*exp(-p.y/16.);                                  // 整體城市散射
        for(int m=0;m<4;m++){ vec3 L=uGlow[m].xyz-p; float r=uGlow[m].w; l+=uGlowC[m]/(1.+dot(L,L)/(r*r)); }
        sum+=l*dens*dt;
      }
      gl_FragColor=vec4(sum*.0062,1.);
    }`,
};

// 畫場景、算體積光霧，並在同一個 pass 做「鏡頭動態模糊 + 景深」。
// 前一格的相機直接由路徑算出，因此暫停、拖曳、錄影的模糊都正確。
class CameraLensPass extends Pass {
  constructor(scene, camera) {
    super();
    this.scene = scene; this.camera = camera; this.prevVP = new THREE.Matrix4(); this._vp = new THREE.Matrix4();
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.fogRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.fogDiv = 3; this.size = [4, 4];
    this.fog = new THREE.ShaderMaterial({ ...FogShader, uniforms: uni({
      tD: { value: this.rt.depthTexture }, tNoise: { value: null }, uInv: { value: new THREE.Matrix4() }, uSteps: { value: 16 }, uCam: { value: new THREE.Vector3() },
      uGlow: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -9999, 0, 1)) }, uGlowC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
    }) });
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tC: { value: this.rt.texture }, tD: { value: this.rt.depthTexture }, tV: { value: this.fogRT.texture }, uInv: { value: new THREE.Matrix4() }, uPrev: { value: this.prevVP }, uTaps: { value: 16 }, uTime: shared.uTime,
        uNF: { value: new THREE.Vector2() }, uFocus: { value: 60 }, uCoc: { value: 1 }, uMotion: { value: 1 }, uAspect: { value: 1.78 }, uVpx: { value: new THREE.Vector2() },
      },
      vertexShader: FS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tC,tD,tV; uniform mat4 uInv,uPrev; uniform vec2 uNF,uVpx; uniform float uFocus,uCoc,uMotion,uAspect,uTaps,uTime; varying vec2 vUv;
        float lin(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
        float coc(float z){ float c=(z-uFocus)/z; return (c>0.?smoothstep(.15,1.,c)*.85:min(-c*.4,1.2))*uCoc; }
        void main(){
          float d=texture2D(tD,vUv).r, z=lin(d);
          vec4 w=uInv*vec4(vec3(vUv,d)*2.-1.,1.); w/=w.w;
          vec4 p=uPrev*vec4(w.xyz,1.);
          vec2 vel=p.w>.01?(vUv-(p.xy/p.w*.5+.5))*uMotion:vec2(0.);
          float l=length(vel); vel*=min(1.,.045/max(l,1e-5));
          float c0=coc(z), j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))+uTime*37.7);
          vec3 s=vec3(0.); float n=0.;
          for(int i=0;i<16;i++){
            if(float(i)>=uTaps) break;
            float k=(float(i)+j)/uTaps; float a=float(i)*2.39996+j*6.283;
            vec2 o=vec2(cos(a)/uAspect,sin(a))*sqrt(k)*c0*.0042;
            vec2 q=vUv+vel*(k-.5)+o;
            float zz=lin(texture2D(tD,q).r);
            float g=zz<z*.85?clamp(coc(zz)/max(c0,.001),.12,1.)+min(l*40.,.6):1.; // 避免清楚的前景滲進模糊的背景
            s+=min(texture2D(tC,q).rgb,vec3(14.))*g; n+=g;
          }
          vec3 fog=vec3(0.); float fn=0.;
          for(int i=0;i<8;i++){ float a=float(i)*2.39996+j*6.283; vec2 q=vUv+vec2(cos(a),sin(a))*sqrt((float(i)+.5)/8.)*2.4*uVpx;
            float zz=lin(texture2D(tD,q).r), g=.02+exp(-abs(zz-z)/(z*.12+.5)); fog+=texture2D(tV,q).rgb*g; fn+=g; }
          gl_FragColor=vec4(s/n+fog/fn,1.);
        }`,
    });
    this.quad = new FullScreenQuad(this.mat); this.fogQuad = new FullScreenQuad(this.fog);
  }
  setSize(w, h) {
    this.size = [w, h]; this.rt.setSize(w, h); this.mat.uniforms.uAspect.value = w / h;
    const a = Math.max(2, Math.round(w / this.fogDiv)), b = Math.max(2, Math.round(h / this.fogDiv));
    this.fogRT.setSize(a, b); this.mat.uniforms.uVpx.value.set(1 / a, 1 / b);
  }
  setQuality({ msaa, taps, fogSteps, fogDiv }) {
    if (this.rt.samples !== msaa) { this.rt.dispose(); this.rt.samples = msaa; }
    this.mat.uniforms.uTaps.value = taps; this.fog.uniforms.uSteps.value = fogSteps; this.fogDiv = fogDiv;
  }
  setGlow(i, [x, y, z], r, c) { this.fog.uniforms.uGlow.value[i].set(x, y, z, r); this.fog.uniforms.uGlowC.value[i].set(...c); }
  setPrevCamera(cam) { this.prevVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); }
  render(renderer, writeBuffer) {
    const u = this.mat.uniforms, c = this.camera;
    u.uNF.value.set(c.near, c.far);
    u.uInv.value.copy(this._vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)).invert();
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(this.scene, c);
    this.fog.uniforms.uInv.value.copy(u.uInv.value); this.fog.uniforms.uCam.value.copy(c.position);
    renderer.setRenderTarget(this.fogRT); this.fogQuad.render(renderer);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

// 調色、暗角、顆粒與片尾字（畫在 canvas 內，錄影才會錄到）
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, tTitle: { value: null }, uTime: { value: 0 }, uAspect: { value: 1.78 }, uFade: { value: 1 }, uT1: { value: 0 }, uT2: { value: 0 } },
  vertexShader: FS,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse,tTitle; uniform float uTime,uAspect,uFade,uT1,uT2; varying vec2 vUv;
    float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    void main(){
      vec2 c=vUv-.5; float r=dot(c,c);
      vec2 ca=c*r*.0026;
      vec3 col=vec3(texture2D(tDiffuse,vUv+ca).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-ca).b);
      float l=dot(col,vec3(.2126,.7152,.0722));
      col=mix(vec3(l),col,1.10);
      col+=vec3(-.004,.002,.020)*(1.-smoothstep(0.,.35,l));      // 陰影偏藍
      col*=mix(vec3(1.),vec3(1.05,1.,.93),smoothstep(.35,.95,l)); // 高光偏暖
      col*=1.-smoothstep(.12,.62,r)*.62;
      float k=max(1.,1.7778/uAspect); vec2 q=vec2(c.x*uAspect/1.7778*k,(c.y+.37)*k-.37); // 直式螢幕時字仍留在下方
      vec4 t=texture2D(tTitle,(q-vec2(0.,(1.-uT1)*-.012))+.5), t2=texture2D(tTitle,(q-vec2(0.,(1.-uT2)*-.012))+.5);
      float shade=exp(-pow(q.y+.385,2.)*34.)*exp(-q.x*q.x*3.5);
      col*=1.-shade*.50*uT1;
      col=mix(col,vec3(1.,.955,.89),clamp(t.r*uT1+t2.g*uT2,0.,1.));
      col+=(h(gl_FragCoord.xy+fract(uTime)*917.)-.5)*.020;
      gl_FragColor=vec4(col*uFade,1.);
    }`,
};

export async function titleTexture() {
  await Promise.all([document.fonts.load('300 200px "Jost"', 'KAOHSIUNG'), document.fonts.load('500 90px "Noto Serif TC"', '高雄')]).catch(() => {});
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1152;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 1152);
  g.textBaseline = 'alphabetic'; g.globalCompositeOperation = 'lighter';
  // 每個字自行排距，避免 letterSpacing 造成視覺偏移
  const line = (text, font, color, y, gap) => {
    g.font = font; g.fillStyle = color;
    const w = [...text].map((ch) => g.measureText(ch).width), total = w.reduce((a, b) => a + b, 0) + gap * (text.length - 1);
    let x = 1024 - total / 2; [...text].forEach((ch, i) => { g.fillText(ch, x, y); x += w[i] + gap; });
  };
  line('KAOHSIUNG', '300 124px "Jost", "Segoe UI Light", sans-serif', '#f00', 984, 40);
  line('高雄', '500 62px "Noto Serif TC", "Microsoft JhengHei", serif', '#0f0', 1066, 62);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
  return t;
}

export function buildPost(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  const lens = new CameraLensPass(scene, camera);
  lens.needsSwap = true;
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.55, 0.85);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(lens); composer.addPass(bloom); composer.addPass(new OutputPass()); composer.addPass(grade);
  return { composer, lens, bloom, grade };
}
