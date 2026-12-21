import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const MODEL_PATHS = {
  'char-non-la': '/assets/models/mini-characters/char-non-la.glb',
  'char-xe-may': '/assets/models/mini-characters/char-xe-may.glb',
  'char-thuyen-rong': '/assets/models/mini-characters/char-thuyen-rong.glb',
  'char-meo-tai-loc': '/assets/models/mini-characters/char-meo-tai-loc.glb',
  'char-nha-cao-tang': '/assets/models/mini-characters/char-nha-cao-tang.glb',
  'char-vuong-mien': '/assets/models/mini-characters/char-vuong-mien.glb',
  'house-a': '/assets/models/city-suburban/house-a.glb',
  'house-b': '/assets/models/city-suburban/house-b.glb',
  'house-c': '/assets/models/city-suburban/house-c.glb',
  'hotel-a': '/assets/models/city-commercial/hotel-a.glb',
  'hotel-b': '/assets/models/city-commercial/hotel-b.glb',
  'corner-jail': '/assets/models/city-commercial/corner-jail.glb',
  'corner-tower': '/assets/models/city-commercial/corner-tower.glb',
  'corner-fountain': '/assets/models/fantasy-town/corner-fountain.glb',
  'corner-gate': '/assets/models/fantasy-town/corner-gate.glb',
  'tree-festive': '/assets/models/holiday/tree-festive.glb',
  'cabin-snow': '/assets/models/holiday/cabin-snow.glb',
  'snowman': '/assets/models/holiday/snowman.glb',
  'lantern': '/assets/models/holiday/lantern.glb',
  'lights-colored': '/assets/models/holiday/lights-colored.glb',
  'coin-gold': '/assets/models/platformer/coin-gold.glb',
  'chest': '/assets/models/platformer/chest.glb',
  'flag': '/assets/models/platformer/flag.glb',
  'boat': '/assets/models/pirate/boat.glb',
};

const TEXTURE_PATHS = {
  'vietnam-map': '/assets/textures/vietnam-map.jpg',
  'tabletop-backdrop': '/assets/textures/tabletop-backdrop.jpg',
};

const gltfLoader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

const modelCache = new Map(); // key -> { scene, animations }
const texCache = new Map();   // key -> Texture
let preloadPromise = null;

function enableShadowsAndColorSpace(root) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!m) return;
        if (m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
          m.map.colorSpace = THREE.SRGBColorSpace;
        }
        if (m.metalness > 0.7 && m.roughness < 0.25) {
          m.envMapIntensity = 1.1;
        }
      });
    }
  });
}

function normalizeToHeight(obj, targetHeight) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const scale = size.y > 0.0001 ? targetHeight / size.y : 1;

  const wrapper = new THREE.Group();
  obj.scale.setScalar(scale);
  obj.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  wrapper.add(obj);
  return wrapper;
}

export function preloadGameAssets(maxAnisotropy = 4) {
  if (preloadPromise) return preloadPromise;

  const modelTasks = Object.entries(MODEL_PATHS).map(async ([key, url]) => {
    try {
      const gltf = await gltfLoader.loadAsync(url);
      enableShadowsAndColorSpace(gltf.scene);
      modelCache.set(key, {
        scene: gltf.scene,
        animations: gltf.animations || [],
      });
    } catch (err) {
      console.warn(`[assets3d] Failed to load model ${key}:`, err?.message || err);
    }
  });

  const texTasks = Object.entries(TEXTURE_PATHS).map(async ([key, url]) => {
    try {
      const tex = await texLoader.loadAsync(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, maxAnisotropy);
      texCache.set(key, tex);
    } catch (err) {
      console.warn(`[assets3d] Failed to load texture ${key}:`, err?.message || err);
    }
  });

  preloadPromise = Promise.allSettled([...modelTasks, ...texTasks]).then(() => ({
    models: modelCache.size,
    textures: texCache.size,
  }));
  return preloadPromise;
}

export function getTexture(key) {
  return texCache.get(key) || null;
}

export function hasModel(key) {
  return modelCache.has(key);
}

export function cloneModel(key, targetHeight = 1.0) {
  const rec = modelCache.get(key);
  if (!rec) return null;
  const cloned = rec.scene.clone(true);
  enableShadowsAndColorSpace(cloned);
  return normalizeToHeight(cloned, targetHeight);
}

// Always use SkeletonUtils.clone for rigged/skinned characters so clones never share one skeleton!
export function cloneAnimatedCharacter(tokenId, targetHeight = 1.65) {
  const key = `char-${tokenId}`;
  const rec = modelCache.get(key) || modelCache.get('char-non-la');
  if (!rec) return null;

  const cloned = cloneSkinned(rec.scene);
  enableShadowsAndColorSpace(cloned);
  const root = normalizeToHeight(cloned, targetHeight);

  const mixer = new THREE.AnimationMixer(cloned);
  const actions = {};
  rec.animations.forEach((clip) => {
    const cleanName = clip.name.toLowerCase();
    actions[cleanName] = mixer.clipAction(clip);
  });

  // Auto-play idle clip if present
  const idleKey = Object.keys(actions).find((n) => n.includes('idle')) || Object.keys(actions)[0];
  if (idleKey && actions[idleKey]) {
    actions[idleKey].play();
  }

  return { root, mixer, actions, currentActionName: idleKey || null };
}

export function playCharacterAnim(entry, keyword) {
  if (!entry || !entry.actions) return;
  const keys = Object.keys(entry.actions);
  if (keys.length === 0) return;
  const match = keys.find((n) => n.includes(keyword)) || keys[0];
  if (!match || entry.currentActionName === match) return;

  const prev = entry.currentActionName ? entry.actions[entry.currentActionName] : null;
  const next = entry.actions[match];
  next.reset().play();
  if (prev && prev !== next) {
    prev.crossFadeTo(next, 0.18, false);
  }
  entry.currentActionName = match;
}
