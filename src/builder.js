import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 可重現的亂數，每次重新整理城市都一樣
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const BLACK = [0, 0, 0];
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1);

// 把許多小幾何體合成單一 mesh，壓低 draw call
export class Builder {
  constructor() { this.parts = []; }
  add(geo, { color = [0.5, 0.5, 0.55], glow = BLACK, fx = 0, smooth = false, pos = [0, 0, 0], rot = [0, 0, 0] } = {}) {
    if (smooth && geo.index && !geo.attributes.normal) geo.computeVertexNormals();
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && !(smooth && k === 'normal')) g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), _q.setFromEuler(_e.set(...rot)), _s));
    if (!smooth) g.computeVertexNormals();
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3), e = new Float32Array(n * 3), f = new Float32Array(n).fill(fx);
    for (let i = 0; i < n; i++) { c.set(color, i * 3); e.set(glow, i * 3); }
    g.setAttribute('aColor', new THREE.BufferAttribute(c, 3));
    g.setAttribute('aGlow', new THREE.BufferAttribute(e, 3));
    g.setAttribute('aFx', new THREE.BufferAttribute(f, 1));
    this.parts.push(g);
    return this;
  }
  box(w, h, d, x, y, z, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), { ...o, pos: [x, y, z] }); }
  // 兩點之間的細桿
  rod(a, b, r, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
    const g = new THREE.CylinderGeometry(r, r, d.length(), 5, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.add(g, { ...o, pos: A.add(B).multiplyScalar(0.5).toArray() });
  }
  geometry() { return mergeGeometries(this.parts); }
  mesh(mat) { return new THREE.Mesh(this.geometry(), mat); }
}

export class PointCloud {
  constructor() { this.p = []; this.c = []; this.s = []; this.m = []; }
  add(pos, color, size, move = [0, 0, 0, 0]) { this.p.push(...pos); this.c.push(...color); this.s.push(size); this.m.push(...move); }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    const A = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', A(this.p, 3)); g.setAttribute('aColor', A(this.c, 3));
    g.setAttribute('aSize', A(this.s, 1)); g.setAttribute('aMove', A(this.m, 4));
    const m = new THREE.Points(g, mat); m.frustumCulled = false; m.renderOrder = 5;
    return m;
  }
}
