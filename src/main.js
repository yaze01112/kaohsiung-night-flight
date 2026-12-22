import * as THREE from 'three';
import '@fontsource/jost/latin-300.css';
import '@fontsource/jost/latin-400.css';
import '@fontsource/noto-serif-tc/500.css';
import './style.css';
import { DURATION, applyCamera, focusAt, blurAt } from './path.js';
import { shared, makeSky, pointMaterial } from './glsl.js';
import { PointCloud } from './builder.js';
import { buildCity, buildGround, buildStreet } from './city.js';
import { buildBridge, buildMusicCenter, buildTower85, buildShips, buildFarShore, buildWheel, buildMountains } from './landmarks.js';
import { buildWater } from './water.js';
import { buildPost, titleTexture } from './post.js';
import { createUI } from './ui.js';

const canvas = document.querySelector('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 4200);
const prevCam = camera.clone();

const points = new PointCloud();
scene.add(makeSky());
buildGround(scene);
buildCity(scene, points);
buildStreet(scene, points);
buildBridge(scene, points);
const at = points.p.length;
const music = buildMusicCenter(scene, points);
for (let i = at; i < points.p.length; i += 3) { points.p[i] += music.x; points.p[i + 2] += music.z; } // 本地 → 世界座標
const lightTower = buildTower85(scene, points);
const spinWheel = buildWheel(scene, points);
buildMountains(scene);
buildFarShore(scene, points);
const moveShips = buildShips(scene);
scene.add(points.mesh(pointMaterial()));
const water = buildWater(scene);
const { composer, lens, bloom, grade } = buildPost(renderer, scene, camera);
titleTexture().then((t) => { grade.uniforms.tTitle.value = t; });

// ---------- 尺寸與自動畫質 ----------
const MAX_PIXELS = 1920 * 1080;
let quality = 1, locked = null;
function resize() {
  let w = locked ? locked[0] : canvas.clientWidth || innerWidth, h = locked ? locked[1] : canvas.clientHeight || innerHeight;
  const dpr = locked ? 1 : Math.min(devicePixelRatio, 1.5, Math.sqrt(MAX_PIXELS / (w * h))) * quality;
  w = Math.max(2, Math.round(w * dpr)); h = Math.max(2, Math.round(h * dpr));
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  composer.setPixelRatio(1); composer.setSize(w, h);
  water.getRenderTarget().setSize(Math.round(w / 2), Math.round(h / 2));
  camera.aspect = prevCam.aspect = w / h;
  grade.uniforms.uAspect.value = w / h;
}
addEventListener('resize', resize);

const ss = THREE.MathUtils.smoothstep;
const SHUTTER = 1 / 64;
function render(t, hold = 0) {
  shared.uTime.value = t + hold;
  applyCamera(prevCam, Math.max(0, t - SHUTTER)); applyCamera(camera, t);
  shared.uPointScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  lens.setPrevCamera(prevCam);
  lens.mat.uniforms.uFocus.value = focusAt(t);
  lens.mat.uniforms.uCoc.value = blurAt(t);
  const u = grade.uniforms;
  u.uTime.value = t + hold; u.uFade.value = ss(t, 0, 1.6);
  u.uT1.value = ss(t, 36, 38.2); u.uT2.value = ss(t, 37, 39);
  moveShips(t + hold); spinWheel(t + hold); lightTower(t, t + hold);
  renderer.info.reset();
  composer.render(1 / 60);
}

// ---------- 播放 ----------
const player = { t: 0, playing: true, hold: 0, duration: DURATION };
player.lock = (size) => { locked = size; canvas.classList.toggle('locked', !!size); resize(); };
const ui = createUI(player, canvas);

let last = performance.now(), acc = 0, frames = 0;
function loop(now) {
  const raw = (now - last) / 1000, dt = Math.min(raw, player.recording ? 1 : 0.1); last = now;
  if (player.playing) {
    player.t += dt;
    if (player.t >= DURATION) { player.t = DURATION; player.playing = false; player.ended = true; }
  } else if (player.ended) player.hold += dt; // 片尾鏡頭停住，水面與燈光仍在動
  if (player.t < DURATION) { player.hold = 0; player.ended = false; } else player.ended = true;
  render(player.t, player.hold);
  ui.update();
  // 自動畫質：連續低於 45fps 就降解析度
  if (!locked && raw < 0.25 && document.visibilityState === 'visible') {
    acc += raw; frames++;
    if (acc > 1.5) {
      player.fps = frames / acc; acc = frames = 0;
      if (player.fps < 45 && quality > 0.55) { quality = Math.max(0.55, quality * 0.85); resize(); }
    }
  }
}
resize();
renderer.compile(scene, camera);
renderer.setAnimationLoop(loop);

if (import.meta.env.DEV) window.flight = { player, render, renderer, scene, camera, bloom, lens, get quality() { return quality; } };
