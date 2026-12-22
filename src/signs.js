import * as THREE from 'three';
import { ATMOS, shared } from './glsl.js';

// 直式中文招牌：文字用 canvas 畫成一張 8×2 的圖集
const WORDS = [
  ['海產粥', '#c81e12', '#fff3d8'], ['木瓜牛奶', '#f07a12', '#fff6e0'], ['港都旅社', '#12349c', '#e8f4ff'], ['咖啡', '#3b1c0c', '#ffd48a'],
  ['鹽埕茶行', '#0c5c3a', '#ffeeb8'], ['中藥行', '#f4e8c8', '#b01810'], ['唱片行', '#6a1290', '#ffd8ff'], ['酒場', '#a80c14', '#ffe2a8'],
  ['理髮廳', '#e8f0ff', '#1438a8'], ['牙醫', '#0c7ca0', '#ffffff'], ['麵食館', '#f2b01c', '#8a1008'], ['照相館', '#101828', '#7ce0ff'],
  ['冰果室', '#18a0a8', '#fffbe0'], ['書局', '#e8e0d0', '#184030'], ['鴨肉飯', '#d8380c', '#fff0c0'], ['卡拉OK', '#c0147c', '#fff0fa'],
];

function atlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
  const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  WORDS.forEach(([text, bg, fg], i) => {
    const x = (i % 8) * 128, y = Math.floor(i / 8) * 512;
    g.fillStyle = bg; g.fillRect(x, y, 128, 512);
    g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(x + 9, y + 9, 110, 494);
    const ch = text === '卡拉OK' ? ['卡', '拉', 'O', 'K'] : [...text], step = 480 / ch.length;
    g.fillStyle = fg; g.font = `900 ${Math.min(100, step * 0.86)}px "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif`;
    ch.forEach((t, k) => g.fillText(t, x + 64, y + 18 + step * (k + 0.5)));
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function buildSigns(list) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, tA: { value: atlas() } },
    vertexShader: `attribute float iSlot; varying vec2 vUv; varying vec3 vW; flat varying float vF,vS; void main(){
      vF=abs(normal.z); vS=iSlot; vUv=(uv+vec2(mod(iSlot,8.),1.-floor(iSlot/8.)))/vec2(8.,2.);
      vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: ATMOS + `uniform sampler2D tA; varying vec2 vUv; varying vec3 vW; flat varying float vF,vS; void main(){
      vec3 c=vF>.5?texture2D(tA,vUv).rgb*1.15:vec3(.05,.05,.07);
      float id=floor(vW.z*.1)+vS; if(hash1(id)>.9) c*=.55+.45*step(.25,hash1(floor(uTime*9.)+id));
      gl_FragColor=vec4(applyFog(c,vW),1.); }`,
  });
  const g = new THREE.BoxGeometry(1, 1, 1), m = new THREE.InstancedMesh(g, mat, list.length);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  g.setAttribute('iSlot', new THREE.InstancedBufferAttribute(new Float32Array(list.map((s) => s.slot)), 1));
  list.forEach((s, i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(s.x, s.y, s.z), q.setFromAxisAngle(Y, s.yaw), new THREE.Vector3(1.35, s.h, 0.28))));
  m.frustumCulled = false;
  return m;
}
