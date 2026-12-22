// 鏡頭路徑：CatmullRomCurve3 決定「走哪裡」，時間關鍵格決定「多快」。
// 全部預先算成 120Hz 的表，所以任何時間點都可重現，拖曳時間軸與錄影結果一致。
import * as THREE from 'three';

export const DURATION = 40;
export const RIVER_HALF = 24;
export const LAMP_H = 6.55;
export const MOUTH_Z = -604;
export const BRIDGE_Z = -440;
export const TOWER = new THREE.Vector3(-190, 0, -430);
export const WHEEL = new THREE.Vector3(-560, 0, -560);

const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const riverX = (z) => 26 * Math.sin(z / 118) * sstep(-610, -470, z);
export const riverAngle = (z) => Math.atan((riverX(z + 1) - riverX(z - 1)) / 2);

const WAYPOINTS = [
  // [相對河心 x, y, z]
  [0, 3.0, 60], [2, 2.3, 10], [-2, 1.35, -45], [-4, 1.15, -100], [1, 1.35, -165],
  [6, 2.6, -245], [2, 4.0, -320], [-1, 3.6, -385], [0, 3.1, BRIDGE_Z], [1, 3.6, -495],
  [4, 5.0, -550], [2, 7.0, -610], [-14, 9.5, -665], [-25, 12, -715], [-29, 16, -765], [-46, 19, -822],
  [-96, 13, -848], [-154, 7, -806], [-190, 4.6, -728], [-222, 7, -704], [-248, 20, -760], [-258, 48, -880], [-268, 82, -1020], [-284, 108, -1150], [-292, 116, -1200],
].map(([dx, y, z]) => new THREE.Vector3(riverX(z) + dx, y, z));

export const curve = new THREE.CatmullRomCurve3(WAYPOINTS, false, 'centripetal');
curve.arcLengthDivisions = 1500;

// 單調三次內插（Fritsch–Carlson）：平滑且不會倒退
function track(keys) {
  const n = keys.length;
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (t > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], s = (t - keys[i][0]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * keys[i][1] + (s3 - 2 * s2 + s) * h * m[i]
      + (-2 * s3 + 3 * s2) * keys[i + 1][1] + (s3 - s2) * h * m[i + 1];
  };
}

const lens = curve.getLengths(1500 * 1), uAt = (i) => { const n = WAYPOINTS.length - 1, k = (i / n) * 1500, f = Math.floor(k); return (lens[f] + ((lens[f + 1] ?? lens[f]) - lens[f]) * (k - f)) / lens[1500]; }; // 第 i 個路徑點
const uAtZ = (z) => {
  let lo = 0, hi = uAt(16); // z 沿路徑單調遞減
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (curve.getPointAt(mid).z > z) lo = mid; else hi = mid;
  }
  return lo;
};

// 節奏：悠緩起步 → 河段加速 → 穿橋最快 → 出海放慢 → 拉升 → 收尾幾乎懸停
const progress = track([
  [0, uAtZ(55)], [5, uAtZ(-22)], [10, uAtZ(-150)], [13.5, uAtZ(-285)], [16, uAtZ(-432)],
  [18, uAtZ(-536)], [20, uAtZ(-606)], [22, uAtZ(-659)], [24, uAtZ(-703)], [26, uAtZ(-746)], [27.8, uAt(16)], [29.2, uAt(17)], [30.3, uAt(18)], [31.6, uAt(19)], [32.8, uAt(20)],
  [34, uAt(21)], [35.4, uAt(22)], [37, uAt(23)], [38.7, uAt(24)], [40, 1],
]);

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ahead = (t, dt, y) => { const p = curve.getPointAt(progress(t + dt)); p.y = y; return p; };
const lookKeys = [];
for (let t = 0; t <= 18; t += 1) lookKeys.push([t, ahead(t, 1.6, t < 11 ? 2.6 - 1.5 * sstep(1, 5, t) + 3 * sstep(8.5, 11, t) : t > 13 && t < 16 ? 7 : 5.5)]);
lookKeys.push(
  [20, V(-60, 14, -690)], [22, V(-72, 20, -725)], [24, V(-78, 26, -738)], [25.5, V(-82, 26, -748)],
  [27, V(-110, 28, -745)], [28.4, V(-160, 34, -700)], [29.8, V(-190, 58, -520)], [31, V(TOWER.x, 100, TOWER.z)], [32.2, V(TOWER.x, 172, TOWER.z)], [33.2, V(TOWER.x, 186, TOWER.z)],
  [35, V(TOWER.x, 160, TOWER.z)], [37, V(TOWER.x, 120, TOWER.z)], [40, V(TOWER.x, 100, TOWER.z)],
);

const HZ = 120, N = DURATION * HZ + 1, F = 7; // x y z yaw pitch roll fov
const table = new Float32Array(N * F);
(function build() {
  const yawK = [], pitchK = [];
  let prev = 0;
  for (const [t, target] of lookKeys) {
    const d = target.clone().sub(curve.getPointAt(progress(t)));
    let yaw = Math.atan2(-d.x, -d.z);
    while (yaw - prev > Math.PI) yaw -= 2 * Math.PI;
    while (yaw - prev < -Math.PI) yaw += 2 * Math.PI;
    prev = yaw;
    yawK.push([t, yaw]);
    pitchK.push([t, Math.atan2(d.y, Math.hypot(d.x, d.z))]);
  }
  const yawT = track(yawK), pitchT = track(pitchK);
  const fovT = track([[0, 54], [5, 46], [8.5, 47], [11, 56], [16, 64], [20, 60], [24, 50], [26, 52], [28.5, 56], [31.5, 58], [33.2, 57], [36, 54], [40, 47]]);
  const shakeT = track([[0, 0.75], [10, 0.9], [16, 1.7], [20, 1], [30, 0.6], [36, 0.28], [40, 0.16]]);
  // 慣性：視線以高斯視窗平均，略帶延遲
  const smooth = (f, t, lag) => {
    let s = 0, w = 0;
    for (let k = -6; k <= 6; k++) { const g = Math.exp(-k * k / 12); s += g * f(t - lag + k * 0.14); w += g; }
    return s / w;
  };
  for (let i = 0; i < N; i++) {
    const t = i / HZ, p = curve.getPointAt(progress(t)), a = shakeT(t);
    const yaw = smooth(yawT, t, 0.18), rate = (smooth(yawT, t + 0.15, 0) - smooth(yawT, t - 0.25, 0)) / 0.4;
    const s = Math.sin;
    table.set([
      p.x + a * (0.10 * s(t * 1.7) + 0.05 * s(t * 3.9 + 1.2)),
      p.y + a * (0.09 * s(t * 2.1 + 0.6) + 0.035 * s(t * 5.3)),
      p.z,
      yaw + a * (0.0045 * s(t * 2.3 + 2) + 0.002 * s(t * 6.1) + 0.0007 * s(t * 17.3)),
      smooth(pitchT, t, 0.12) + a * (0.004 * s(t * 1.9) + 0.0018 * s(t * 7.3 + 1) + 0.0007 * s(t * 19.1)),
      THREE.MathUtils.clamp(rate * 0.42, -0.24, 0.24) + a * (0.006 * s(t * 1.3 + 0.4) + 0.002 * s(t * 4.7)),
      fovT(t),
    ], i * F);
  }
})();

const e = new THREE.Euler(0, 0, 0, 'YXZ');
export function applyCamera(camera, t) {
  const x = THREE.MathUtils.clamp(t, 0, DURATION) * HZ;
  const i = Math.min(N - 2, Math.floor(x)), f = x - i, a = i * F, b = a + F;
  const g = (k) => table[a + k] + (table[b + k] - table[a + k]) * f;
  camera.position.set(g(0), g(1), g(2));
  e.set(g(4), g(3), g(5));
  camera.quaternion.setFromEuler(e);
  camera.fov = g(6);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

export const focusAt = track([[0, 70], [5.6, 34], [6.8, 40], [9, 90], [12, 60], [15, 40], [16.4, 50], [17.4, 80], [20, 90], [22, 74], [24, 60], [26, 56], [28.5, 170], [31, 320], [35, 520], [40, 760]]);
export const blurAt = track([[0, 0.16], [6, 0.30], [9, 0.18], [16, 0.4], [24, 0.6], [30, 0.3], [32, 0.14], [36, 0.14], [40, 0.12]]);
