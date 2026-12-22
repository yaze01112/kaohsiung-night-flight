// 外部素材：KTX2 貼圖與 meshopt 壓縮的 GLB（來源與授權見 CREDITS.md）
import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const BASE = `${import.meta.env.BASE_URL}assets/`;
const REPEAT = ['tileA_c', 'tileA_n', 'tileB_c', 'tileB_n', 'conc_c', 'conc_n', 'pave_c', 'pave_n', 'stone_c', 'stone_n', 'shut_c', 'office_e', 'home_e', 'home_c'];

export const tex = {};   // 名稱 → { value: 貼圖 }，可直接當 uniform 用
export const props = {}; // 名稱 → [{ geometry, map, normalMap, armMap }]
for (const n of [...REPEAT, 'sky']) tex[n] = { value: null };

export async function loadAssets(renderer, onProgress) {
  const ktx = new KTX2Loader().detectSupport(renderer);
  const gltf = new GLTFLoader().setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder);
  let done = 0; const total = REPEAT.length + 2, tick = (x) => { onProgress(++done / total); return x; };
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const load = async (n) => {
    const t = tick(await ktx.loadAsync(`${BASE}${n}.ktx2`));
    t.wrapS = THREE.RepeatWrapping; t.wrapT = n === 'sky' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.anisotropy = aniso; t.needsUpdate = true; tex[n].value = t;
  };
  const model = async () => {
    const g = tick(await gltf.loadAsync(`${BASE}props.glb`));
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const name = o.parent.isScene || o.parent === g.scene ? o.name : o.parent.name, src = o.geometry, geo = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv']) { // 量化過的屬性還原成浮點數，之後才能直接套矩陣
        const a = src.attributes[k], f = new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
        geo.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
      }
      geo.setIndex(src.index); geo.applyMatrix4(o.matrixWorld);
      const m = o.material;
      for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 4;
      (props[name] ||= []).push({ geometry: geo, map: m.map, normalMap: m.normalMap, armMap: m.roughnessMap });
    });
  };
  await Promise.all([...REPEAT, 'sky'].map(load).concat(model()));
  ktx.dispose();
}
