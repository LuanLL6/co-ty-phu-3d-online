import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const CAMERA_PRESETS = {
  overview: {
    label: 'Toàn cảnh 3/4',
    pos: new THREE.Vector3(19.8, 34.5, 19.8),
    target: new THREE.Vector3(0, 0.2, 0),
  },
  auto: {
    label: 'Theo dõi tự động',
    pos: new THREE.Vector3(17.5, 29.5, 17.5),
    target: new THREE.Vector3(0, 0.2, 0),
  },
  topdown: {
    label: 'Nhìn từ trên cao',
    pos: new THREE.Vector3(0.01, 48.0, 5.0),
    target: new THREE.Vector3(0, 0, 0.2),
  },
};

const PRESET_ORDER = ['overview', 'auto', 'topdown'];

function getScaledOverviewPos(basePos, aspect) {
  // Automatically pull back on narrower/square viewports so ALL 4 corners always fit!
  const factor = Math.max(1.0, 1.32 / Math.max(0.65, aspect));
  return basePos.clone().multiplyScalar(factor);
}

export class CameraRig3D {
  constructor(camera, domElement) {
    this.camera = camera;
    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.enablePan = false;
    this.controls.minPolarAngle = 0.16;
    this.controls.maxPolarAngle = Math.PI * 0.44; // Never dip below tabletop
    this.controls.minDistance = 12;
    this.controls.maxDistance = 58;
    this.controls.target.copy(CAMERA_PRESETS.overview.target);

    this.mode = 'overview';
    this.userInteracted = false;
    this.basePos = getScaledOverviewPos(CAMERA_PRESETS.overview.pos, camera.aspect);
    this.baseTarget = CAMERA_PRESETS.overview.target.clone();
    this.desiredPos = null;
    this.desiredTarget = null;
    this.focusTarget = null;
    this.focusUntil = 0;

    // Trauma-based screen shake (per game-feel skill)
    this.trauma = 0;
    this.shakeDecay = 1.65;
    this.shakeTime = 0;
    this.shakeOffset = new THREE.Vector3();
    this.reduceMotion = false;

    this.camera.position.copy(this.basePos);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.userInteracted = true;
      this.desiredPos = null;
      this.desiredTarget = null;
    });
  }

  fitAspect(aspect, force = false) {
    if (this.userInteracted && !force) return;
    const preset = CAMERA_PRESETS[this.mode] || CAMERA_PRESETS.overview;
    const scaled = getScaledOverviewPos(preset.pos, aspect);
    this.basePos.copy(scaled);
    if (force || !this.userInteracted) {
      this.camera.position.copy(scaled);
      this.controls.target.copy(preset.target);
      this.controls.update();
    }
  }

  setReduceMotion(val) {
    this.reduceMotion = Boolean(val);
    if (this.reduceMotion) {
      this.trauma = 0;
      this.shakeOffset.set(0, 0, 0);
    }
  }

  setMode(mode) {
    const key = CAMERA_PRESETS[mode] ? mode : 'overview';
    this.mode = key;
    this.userInteracted = false;
    const preset = CAMERA_PRESETS[key];
    this.desiredPos = getScaledOverviewPos(preset.pos, this.camera.aspect);
    this.desiredTarget = preset.target.clone();
    this.focusTarget = null;
    return preset;
  }

  cycleMode() {
    const idx = PRESET_ORDER.indexOf(this.mode);
    const next = PRESET_ORDER[(idx + 1) % PRESET_ORDER.length];
    return { mode: next, ...this.setMode(next) };
  }

  focusTemporarily(worldPos, durationSec = 2.0) {
    if (this.mode !== 'auto' || this.reduceMotion) return;
    this.focusTarget = worldPos.clone();
    this.focusUntil = performance.now() + durationSec * 1000;
  }

  addTrauma(amount) {
    if (this.reduceMotion) return;
    this.trauma = Math.min(1.0, this.trauma + Math.max(0, amount));
  }

  update(dt) {
    // Frame-rate-independent exponential smoothing: 1 - exp(-rate * dt)
    const smoothT = 1 - Math.exp(-5.0 * dt);

    if (this.desiredPos && this.desiredTarget) {
      this.camera.position.lerp(this.desiredPos, smoothT);
      this.controls.target.lerp(this.desiredTarget, smoothT);
      if (
        this.camera.position.distanceTo(this.desiredPos) < 0.08 &&
        this.controls.target.distanceTo(this.desiredTarget) < 0.08
      ) {
        this.desiredPos = null;
        this.desiredTarget = null;
      }
    } else if (this.mode === 'auto' && this.focusTarget) {
      if (performance.now() < this.focusUntil) {
        const goalTarget = this.focusTarget.clone().multiplyScalar(0.38);
        this.controls.target.lerp(goalTarget, smoothT);
      } else {
        this.controls.target.lerp(CAMERA_PRESETS.auto.target, smoothT * 0.7);
        if (this.controls.target.distanceTo(CAMERA_PRESETS.auto.target) < 0.08) {
          this.focusTarget = null;
        }
      }
    }

    // Remove previous frame shake offset before OrbitControls reads camera position
    this.camera.position.sub(this.shakeOffset);
    this.controls.update();

    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - this.shakeDecay * dt);
      const amt = this.trauma * this.trauma * 0.65;
      this.shakeTime += dt * 36;
      this.shakeOffset.set(
        Math.sin(this.shakeTime * 1.7) * amt,
        Math.sin(this.shakeTime * 2.3) * amt * 0.6,
        Math.cos(this.shakeTime * 1.3) * amt,
      );
      this.camera.position.add(this.shakeOffset);
    } else {
      this.shakeOffset.set(0, 0, 0);
    }
  }
}
