// 近／中／遠 LOD：同一種構件依河道分段成多個 InstancedMesh，離鏡頭太遠就整段不畫或換成簡化版
import * as THREE from 'three';

export const DETAIL_LAYER = 1; // 只給主鏡頭看的小東西，不進水面倒影
const items = [], CHUNK = 56;

export function instances(scene, geometry, material, matrices, { near = 0, far = 1e9, detail = false, low = true } = {}) {
  const groups = new Map();
  for (const m of matrices) { const k = far > 1e8 ? 0 : `${Math.floor(m.elements[14] / CHUNK)},${Math.floor(m.elements[12] / 120)}`; (groups.get(k) || groups.set(k, []).get(k)).push(m); }
  for (const list of groups.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length), c = new THREE.Vector3();
    list.forEach((m, i) => { mesh.setMatrixAt(i, m); c.x += m.elements[12]; c.y += m.elements[13]; c.z += m.elements[14]; });
    c.multiplyScalar(1 / list.length); mesh.computeBoundingSphere();
    if (far > 1e8) mesh.frustumCulled = false;
    if (detail) mesh.layers.set(DETAIL_LAYER);
    scene.add(mesh); items.push({ mesh, c, near, far, low });
  }
}

export function updateLOD(cam, q) { // q：0 低、1 中、2 高
  const k = [0.45, 0.75, 1][q];
  for (const o of items) {
    const d = o.c.distanceTo(cam);
    o.mesh.visible = d >= o.near * k && d < o.far * k && (q > 0 || o.low);
  }
}

const _q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
export const M4 = (x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromAxisAngle(Y, yaw), new THREE.Vector3(sx, sy, sz));
