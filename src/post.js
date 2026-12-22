import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const FS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

// 畫場景並在同一個 pass 做「鏡頭動態模糊 + 景深」。
// 前一格的相機直接由路徑算出，因此暫停、拖曳、錄影的模糊都正確。
class CameraLensPass extends Pass {
  constructor(scene, camera) {
    super();
    this.scene = scene; this.camera = camera; this.prevVP = new THREE.Matrix4(); this._vp = new THREE.Matrix4();
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tC: { value: this.rt.texture }, tD: { value: this.rt.depthTexture }, uInv: { value: new THREE.Matrix4() }, uPrev: { value: this.prevVP },
        uNF: { value: new THREE.Vector2() }, uFocus: { value: 60 }, uCoc: { value: 1 }, uMotion: { value: 1 }, uAspect: { value: 1.78 },
      },
      vertexShader: FS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tC,tD; uniform mat4 uInv,uPrev; uniform vec2 uNF; uniform float uFocus,uCoc,uMotion,uAspect; varying vec2 vUv;
        float lin(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
        float coc(float z){ float c=(z-uFocus)/z; return (c>0.?smoothstep(.15,1.,c)*.85:min(-c*.4,1.2))*uCoc; }
        void main(){
          float d=texture2D(tD,vUv).r, z=lin(d);
          vec4 w=uInv*vec4(vec3(vUv,d)*2.-1.,1.); w/=w.w;
          vec4 p=uPrev*vec4(w.xyz,1.);
          vec2 vel=p.w>.01?(vUv-(p.xy/p.w*.5+.5))*uMotion:vec2(0.);
          float l=length(vel); vel*=min(1.,.045/max(l,1e-5));
          float c0=coc(z), j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          vec3 s=vec3(0.); float n=0.;
          for(int i=0;i<16;i++){
            float k=(float(i)+j)/16.; float a=float(i)*2.39996+j*6.283;
            vec2 o=vec2(cos(a)/uAspect,sin(a))*sqrt(k)*c0*.0042;
            vec2 q=vUv+vel*(k-.5)+o;
            float zz=lin(texture2D(tD,q).r);
            float g=zz<z*.85?clamp(coc(zz)/max(c0,.001),.12,1.)+min(l*40.,.6):1.; // 避免清楚的前景滲進模糊的背景
            s+=min(texture2D(tC,q).rgb,vec3(14.))*g; n+=g;
          }
          gl_FragColor=vec4(s/n,1.);
        }`,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  setSize(w, h) { this.rt.setSize(w, h); this.mat.uniforms.uAspect.value = w / h; }
  setPrevCamera(cam) { this.prevVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); }
  render(renderer, writeBuffer) {
    const u = this.mat.uniforms, c = this.camera;
    u.uNF.value.set(c.near, c.far);
    u.uInv.value.copy(this._vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)).invert();
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(this.scene, c);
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
      vec2 ca=c*r*.006;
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
