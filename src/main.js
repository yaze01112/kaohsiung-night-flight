import * as THREE from 'three';
import '@fontsource/jost/latin-300.css';
import '@fontsource/jost/latin-400.css';
import '@fontsource/noto-serif-tc/500.css';
import './style.css';
import { DURATION, applyCamera, focusAt, blurAt, riverX, BRIDGE_Z } from './path.js';
import { shared, makeSky, pointMaterial } from './glsl.js';
import { PointCloud } from './builder.js';
import { buildCity, buildGround, buildStreet } from './city.js';
import { buildBridge } from './bridge.js';
import { lensUniforms } from './bulbs.js';
import { buildMusicCenter } from './music.js';
import { buildTower85 } from './tower85.js';
import { buildShips, buildFarShore, buildWheel, buildMountains } from './landmarks.js';
import { buildRiverBoats } from './boats.js';
import { buildWater } from './water.js';
import { buildPost, titleTexture } from './post.js';
import { createUI } from './ui.js';
import { loadAssets } from './assets.js';
import { updateLOD, DETAIL_LAYER } from './lod.js';

const canvas = document.querySelector('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 4200);
camera.layers.enable(DETAIL_LAYER);
const prevCam = camera.clone();

const load = document.querySelector('#load');
try {
  await Promise.all([loadAssets(renderer, (p) => load.style.setProperty('--p', `${Math.round(p * 100)}%`)), document.fonts.ready]);
} catch (e) {
  load.dataset.error = '素材載入失敗，請檢查網路後重新整理。'; throw e;
}
const points = new PointCloud();
scene.add(makeSky());
buildGround(scene);
buildCity(scene, points);
buildStreet(scene, points);
buildBridge(scene, points);
const moveMusic = buildMusicCenter(scene, points);
const lightTower = buildTower85(scene, points);
const spinWheel = buildWheel(scene, points);
buildMountains(scene);
buildFarShore(scene, points);
const moveShips = buildShips(scene), moveBoats = buildRiverBoats(scene);
scene.add(points.mesh(pointMaterial()));
const water = buildWater(scene);
const { composer, lens, bloom, grade } = buildPost(renderer, scene, camera);
lens.fog.uniforms.tNoise.value = water.material.uniforms.tN.value;
lens.setGlow(0, [riverX(BRIDGE_Z), 6, BRIDGE_Z], 9, [0.045, 0.023, 0.009]);
lens.setGlow(1, [-62, 14, -738], 16, [0.010, 0.010, 0.030]); lens.setGlow(2, [-58, 6, -692], 11, [0.032, 0.017, 0.007]);
lens.setGlow(3, [-190, 322, -430], 26, [0.011, 0.0062, 0.0025]);
titleTexture().then((t) => { grade.uniforms.tTitle.value = t; });

// ---------- 尺寸與畫質 ----------
const TIERS = [
  { name: '低', pixels: 960 * 540, msaa: 2, taps: 7, fogSteps: 6, fogDiv: 4, water: 5, mirror: 0.4 },
  { name: '中', pixels: 1440 * 810, msaa: 2, taps: 11, fogSteps: 10, fogDiv: 4, water: 8, mirror: 0.5 },
  { name: '高', pixels: 1920 * 1080, msaa: 4, taps: 16, fogSteps: 16, fogDiv: 3, water: 12, mirror: 0.6 },
];
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
const saved = (() => { try { return localStorage.getItem('quality'); } catch { return null; } })();
let mode = ['auto', '0', '1', '2'].includes(saved) ? saved : 'auto', auto = phone ? 0 : 2, scale = 1, locked = null;
const tier = () => (locked ? 2 : mode === 'auto' ? auto : +mode);
function resize() {
  const q = TIERS[tier()];
  let w = locked ? locked[0] : canvas.clientWidth || innerWidth, h = locked ? locked[1] : canvas.clientHeight || innerHeight;
  const dpr = locked ? 1 : Math.min(devicePixelRatio, 1.5, Math.sqrt(q.pixels / (w * h))) * (mode === 'auto' ? scale : 1);
  w = Math.max(2, Math.round(w * dpr)); h = Math.max(2, Math.round(h * dpr));
  shared.uQ.value = tier();
  lens.setQuality(q);
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  composer.setPixelRatio(1); composer.setSize(w, h);
  water.getRenderTarget().setSize(Math.round(w * q.mirror), Math.round(h * q.mirror));
  water.material.uniforms.uTaps.value = q.water; water.material.uniforms.uH.value = h;
  camera.aspect = prevCam.aspect = w / h;
  grade.uniforms.uAspect.value = w / h; lensUniforms.uRes.value.set(w, h);
}
addEventListener('resize', resize);

const ss = THREE.MathUtils.smoothstep;
const SHUTTER = 1 / 64;
function render(t, hold = 0) {
  shared.uTime.value = t + hold;
  applyCamera(prevCam, Math.max(0, t - SHUTTER)); applyCamera(camera, t);
  shared.uPointScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  updateLOD(camera.position, tier());
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); water.material.uniforms.uTan.value.set(tan * camera.aspect, tan);
  lens.setPrevCamera(prevCam);
  lensUniforms.uPrevVP.value.copy(lens.prevVP); lensUniforms.uFocusB.value = focusAt(t);
  lens.mat.uniforms.uFocus.value = focusAt(t);
  lens.mat.uniforms.uCoc.value = blurAt(t);
  const u = grade.uniforms;
  u.uTime.value = t + hold; u.uFade.value = ss(t, 0, 1.6);
  u.uT1.value = ss(t, 36, 38.2); u.uT2.value = ss(t, 37, 39);
  moveShips(t + hold); moveBoats(t + hold); moveMusic(t + hold); spinWheel(t + hold); lightTower(t, t + hold);
  renderer.info.reset();
  composer.render(1 / 60);
}

// ---------- 播放 ----------
const player = { t: 0, playing: true, hold: 0, duration: DURATION };
player.lock = (size) => { locked = size; canvas.classList.toggle('locked', !!size); resize(); };
player.quality = { get mode() { return mode; }, get now() { return TIERS[tier()].name; }, set(m) { mode = m; auto = phone ? 0 : 2; scale = 1; acc = frames = 0; try { localStorage.setItem('quality', m); } catch { /* 無痕模式 */ } resize(); } };

let last = performance.now(), acc = 0, frames = 0;
const ui = createUI(player, canvas);
function loop(now) {
  const raw = (now - last) / 1000, dt = Math.min(raw, player.recording ? 1 : 0.1); last = now;
  if (player.playing) {
    player.t += dt;
    if (player.t >= DURATION) { player.t = DURATION; player.playing = false; player.ended = true; }
  } else if (player.ended) player.hold += dt; // 片尾鏡頭停住，水面與燈光仍在動
  if (player.t < DURATION) { player.hold = 0; player.ended = false; } else player.ended = true;
  render(player.t, player.hold);
  ui.update();
  // 自動畫質：連續低於 45fps 就降一級，已是最低級再降解析度
  if (!locked && raw < 0.25 && document.visibilityState === 'visible') {
    acc += raw; frames++;
    if (acc > 1.5) {
      player.fps = frames / acc; acc = frames = 0;
      if (mode === 'auto' && player.playing && player.fps < 45) {
        if (auto > 0) { auto--; resize(); } else if (scale > 0.6) { scale *= 0.85; resize(); }
      }
    }
  }
}
resize();
render(0); // 先畫一格把著色器與貼圖送進顯示卡，開播才不會卡
load.remove(); last = performance.now();
renderer.setAnimationLoop(loop);

if (import.meta.env.DEV) window.flight = { player, render, renderer, scene, camera, bloom, lens, water, shared, tier, resize };
