import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const PIP_LAYOUT = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.26, 0.26], [0.5, 0.5], [0.74, 0.74]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
  6: [[0.28, 0.23], [0.72, 0.23], [0.28, 0.5], [0.72, 0.5], [0.28, 0.77], [0.72, 0.77]],
};

function makeFaceTexture(val) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Ivory glossy die background
  const g = ctx.createRadialGradient(128, 110, 12, 128, 128, 170);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#ede3dc');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle recessed rim
  ctx.strokeStyle = 'rgba(130, 95, 85, 0.22)';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 236);

  const pips = PIP_LAYOUT[val] || PIP_LAYOUT[1];
  const r = val === 1 ? 30 : 21;
  pips.forEach(([px, py]) => {
    const x = px * 256;
    const y = py * 256;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.arc(x, y + 3, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = val === 1 ? '#dc2626' : '#4a1724';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Inner specular highlight
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Target Euler rotation so face value `val` points straight UP (+Y)
// BoxGeometry face order: +x(0), -x(1), +y(2), -y(3), +z(4), -z(5)
// Mapped values: +x=2, -x=5, +y=1, -y=6, +z=3, -z=4
const FACE_VALUES = [2, 5, 1, 6, 3, 4];
const UP_ROTATIONS = {
  1: new THREE.Euler(0, 0, 0),
  6: new THREE.Euler(Math.PI, 0, 0),
  3: new THREE.Euler(-Math.PI / 2, 0, 0),
  4: new THREE.Euler(Math.PI / 2, 0, 0),
  2: new THREE.Euler(0, 0, Math.PI / 2),
  5: new THREE.Euler(0, 0, -Math.PI / 2),
};

export class Dice3D {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'dice3d_group';

    const geo = new RoundedBoxGeometry(1.18, 1.18, 1.18, 4, 0.2);
    const mats = FACE_VALUES.map((val) =>
      new THREE.MeshStandardMaterial({
        map: makeFaceTexture(val),
        roughness: 0.24,
        metalness: 0.04,
      }),
    );

    this.dice = [0, 1].map((idx) => {
      const m = new THREE.Mesh(geo, mats);
      m.castShadow = true;
      m.receiveShadow = true;
      // Rest over open Indochina plain so Cầu Rồng & Landmark 81 stay 100% clear!
      m.position.set(idx === 0 ? -3.1 : -1.4, 1.25, idx === 0 ? 0.8 : 2.1);
      m.rotation.copy(UP_ROTATIONS[1]);
      this.group.add(m);
      return m;
    });

    this.restY = 1.25;
    this.restOffsets = [[-3.1, 0.8], [-1.4, 2.1]];
    this.anim = null;
  }

  setFaces(d1, d2) {
    const vals = [d1, d2];
    this.dice.forEach((mesh, i) => {
      const r = UP_ROTATIONS[vals[i]] || UP_ROTATIONS[1];
      mesh.rotation.set(r.x, r.y, r.z);
      const [rx, rz] = this.restOffsets[i];
      mesh.position.set(rx, this.restY, rz);
    });
  }

  roll(d1, d2, onBounce) {
    const startRot = this.dice.map((m) => m.rotation.clone());
    const targetRot = [d1, d2].map((v, i) => {
      const base = UP_ROTATIONS[v] || UP_ROTATIONS[1];
      const yawJitter = (i === 0 ? -0.18 : 0.22) + (Math.random() - 0.5) * 0.25;
      return new THREE.Euler(
        base.x + Math.PI * 4,
        base.y + yawJitter + Math.PI * 2,
        base.z + Math.PI * 2,
      );
    });

    this.anim = {
      elapsed: 0,
      duration: 0.92,
      startRot,
      targetRot,
      bounce1Done: false,
      bounce2Done: false,
      onBounce,
      finalVals: [d1, d2],
    };
  }

  update(dt, time) {
    if (!this.anim) {
      // Gentle resting hover pulse so dice read cleanly over Biển Đông
      this.dice[0].position.y = this.restY + Math.sin(time * 1.8) * 0.04;
      this.dice[1].position.y = this.restY + Math.sin(time * 1.8 + 0.8) * 0.04;
      return;
    }

    this.anim.elapsed += dt;
    const t = Math.min(1, this.anim.elapsed / this.anim.duration);

    // Parabolic multi-bounce height curve
    let h = 0;
    if (t < 0.55) {
      const u = t / 0.55;
      h = Math.sin(u * Math.PI) * 3.8;
    } else if (t < 0.82) {
      if (!this.anim.bounce1Done) {
        this.anim.bounce1Done = true;
        this.anim.onBounce?.(0.32);
      }
      const u = (t - 0.55) / 0.27;
      h = Math.sin(u * Math.PI) * 1.45;
    } else {
      if (!this.anim.bounce2Done) {
        this.anim.bounce2Done = true;
        this.anim.onBounce?.(0.14);
      }
      const u = (t - 0.82) / 0.18;
      h = Math.sin(u * Math.PI) * 0.48;
    }

    const easeRot = 1 - Math.pow(1 - t, 3);
    this.dice.forEach((m, i) => {
      const sr = this.anim.startRot[i];
      const tr = this.anim.targetRot[i];
      m.rotation.set(
        sr.x + (tr.x - sr.x) * easeRot,
        sr.y + (tr.y - sr.y) * easeRot,
        sr.z + (tr.z - sr.z) * easeRot,
      );
      const [rx, rz] = this.restOffsets[i];
      const spreadX = rx + (1 - easeRot) * (i === 0 ? -1.1 : 1.1);
      const spreadZ = rz + Math.sin(t * Math.PI) * (i === 0 ? 0.9 : -0.7);
      m.position.set(spreadX, this.restY + h, spreadZ);
    });

    if (t >= 1) {
      this.setFaces(this.anim.finalVals[0], this.anim.finalVals[1]);
      this.anim = null;
    }
  }
}
