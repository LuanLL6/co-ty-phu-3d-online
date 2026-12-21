import * as THREE from 'three';
import { cloneModel, cloneAnimatedCharacter } from './assets3d.js';

function makeSignSprite(text, bgColor = '#4d1926', textColor = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 72;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 56, 28);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.font = '800 30px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 37);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.6, 0.74, 1);
  sprite.renderOrder = 14;
  return sprite;
}

// 4 Rich Corner 3D Landmarks built from REAL CC0 Kenney GLB models + festive accents
export function buildCornerLandmarks(gridToWorld, mode = 'classic') {
  const isDuel = mode === 'duel20';
  const group = new THREE.Group();
  group.name = 'corner_landmarks';
  const animated = { sirenPivot: null, balloons: [] };

  // --- SPACE 0: XUẤT PHÁT (Gate + lanterns + glossy floating balloons) ---
  {
    const g = new THREE.Group();
    const pos = gridToWorld(11.25, 11.25);
    g.position.set(pos.x, 0.52, pos.z);
    g.rotation.y = Math.PI * 0.25;

    const gate = cloneModel('corner-gate', 1.62);
    if (gate) g.add(gate);

    const lanternL = cloneModel('lantern', 0.52);
    if (lanternL) { lanternL.position.set(-0.72, 0, 0.42); g.add(lanternL); }
    const lanternR = cloneModel('lantern', 0.52);
    if (lanternR) { lanternR.position.set(0.72, 0, 0.42); g.add(lanternR); }

    [0xf43f5e, 0xfacc15, 0x38bdf8].forEach((col, i) => {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 16, 12),
        new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.16, clearcoat: 0.9 }),
      );
      b.position.set(-0.62 + i * 0.62, 2.05 + (i === 1 ? 0.2 : 0), (i - 1) * 0.2);
      g.add(b);
      animated.balloons.push({ mesh: b, baseY: b.position.y, phase: i * 1.4 });
    });

    const sign = makeSignSprite('XUẤT PHÁT', '#b91c1c', '#fef3c7');
    sign.position.set(0, 2.75, 0);
    g.add(sign);
    group.add(g);
  }

  // --- SPACE 10: NHÀ TÙ (Kenney commercial stone building) ---
  {
    const g = new THREE.Group();
    const pos = gridToWorld(0.75, 11.25);
    g.position.set(pos.x, 0.52, pos.z);
    g.rotation.y = Math.PI * 0.25;

    const jail = cloneModel('corner-jail', 1.42);
    if (jail) g.add(jail);

    const sign = makeSignSprite(isDuel ? 'CHỢ ĐEN' : 'NHÀ TÙ', isDuel ? '#6d28d9' : '#334155', '#f8fafc');
    sign.position.set(0, 2.25, 0);
    g.add(sign);
    group.add(g);
  }

  // --- SPACE 20: LỄ HỘI (Kenney fountain + Vietnamese 2-tier red pagoda roof + lanterns) ---
  {
    const g = new THREE.Group();
    const pos = gridToWorld(0.75, 0.75);
    g.position.set(pos.x, 0.52, pos.z);

    const fountain = cloneModel('corner-fountain', 0.7);
    if (fountain) g.add(fountain);

    const roofMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.88, roughness: 0.22 });
    const tier1 = new THREE.Mesh(new THREE.ConeGeometry(1.12, 0.62, 4), roofMat);
    tier1.position.y = 1.48; tier1.rotation.y = Math.PI * 0.25; tier1.castShadow = true;
    const tier2 = new THREE.Mesh(new THREE.ConeGeometry(0.74, 0.52, 4), roofMat);
    tier2.position.y = 1.96; tier2.rotation.y = Math.PI * 0.25; tier2.castShadow = true;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), goldMat);
    finial.position.y = 2.28;
    g.add(tier1, tier2, finial);

    [[-0.68, 0.68], [0.68, 0.68], [-0.68, -0.68], [0.68, -0.68]].forEach(([lx, lz]) => {
      const l = cloneModel('lantern', 0.48);
      if (l) { l.position.set(lx, 0, lz); g.add(l); }
    });

    const sign = makeSignSprite('LỄ HỘI', '#d97706', '#fffbeb');
    sign.position.set(0, 2.9, 0);
    g.add(sign);
    group.add(g);
  }

  // --- SPACE 30: VÀO TÙ! (Kenney skyscraper tower + rotating red/blue police siren!) ---
  {
    const g = new THREE.Group();
    const pos = gridToWorld(11.25, 0.75);
    g.position.set(pos.x, 0.52, pos.z);
    g.rotation.y = -Math.PI * 0.25;

    const tower = cloneModel('corner-tower', 2.45);
    if (tower) g.add(tower);

    const siren = new THREE.Group();
    siren.position.y = 2.65;
    const redOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1111, emissiveIntensity: 2.0 }),
    );
    redOrb.position.x = -0.22;
    const blueOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x2288ff, emissive: 0x1166ff, emissiveIntensity: 2.0 }),
    );
    blueOrb.position.x = 0.22;
    siren.add(redOrb, blueOrb);
    g.add(siren);
    animated.sirenPivot = siren;

    const sign = makeSignSprite(isDuel ? 'THUẾ NÓNG' : 'VÀO TÙ!', isDuel ? '#b91c1c' : '#0369a1', '#f0f9ff');
    sign.position.set(0, 3.25, 0);
    g.add(sign);
    group.add(g);
  }

  return { group, animated };
}

// Signature 3D headgear matching the 6 Nano Banana Chibi portraits!
function buildSignatureHeadgear(tokenId) {
  const hat = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.2 });

  if (tokenId === 'non-la') {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.56, 0.34, 20),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.72 }),
    );
    cone.castShadow = true;
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 8, 16), new THREE.MeshStandardMaterial({ color: 0xe11d48 }));
    ribbon.rotation.x = Math.PI / 2;
    ribbon.position.y = -0.14;
    hat.add(cone, ribbon);
    hat.position.y = 1.62;
  } else if (tokenId === 'xe-may') {
    const earMat = new THREE.MeshStandardMaterial({ color: 0xd946ef, emissive: 0xa21caf, emissiveIntensity: 0.9, roughness: 0.25 });
    const e1 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 4), earMat); e1.position.set(-0.22, 0.06, 0); e1.rotation.z = 0.28;
    const e2 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 4), earMat); e2.position.set(0.22, 0.06, 0); e2.rotation.z = -0.28;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 8, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.8 }));
    hat.add(band, e1, e2);
    hat.position.y = 1.38;
  } else if (tokenId === 'thuyen-rong') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.36 }),
    );
    cap.castShadow = true;
    const spotMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    [[-0.24, 0.28, 0.2], [0.22, 0.32, 0.16], [0, 0.44, -0.14]].forEach(([x, y, z]) => {
      const sp = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), spotMat);
      sp.position.set(x, y, z);
      hat.add(sp);
    });
    hat.add(cap);
    hat.position.y = 1.32;
  } else if (tokenId === 'meo-tai-loc') {
    const earMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.45 });
    const e1 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 4), earMat); e1.position.set(-0.22, 0.08, 0); e1.rotation.z = 0.28;
    const e2 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 4), earMat); e2.position.set(0.22, 0.08, 0); e2.rotation.z = -0.28;
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), goldMat);
    bell.position.set(0, -0.58, 0.3);
    hat.add(e1, e2, bell);
    hat.position.y = 1.48;
  } else if (tokenId === 'nha-cao-tang') {
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.38 });
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), petalMat);
      p.scale.set(0.8, 0.5, 1.4);
      p.position.set(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28);
      p.rotation.y = -a + Math.PI / 2;
      hat.add(p);
    }
    hat.position.y = 1.54;
  } else {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.16, 12), goldMat);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshPhysicalMaterial({ color: 0xef4444, roughness: 0.1, clearcoat: 1 }));
    gem.position.set(0, 0.05, 0.25);
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 6), goldMat);
      spike.position.set(Math.cos(a) * 0.22, 0.16, Math.sin(a) * 0.22);
      hat.add(spike);
    }
    hat.add(band, gem);
    hat.position.y = 1.54;
  }
  return hat;
}

// Real Rigged & Animated Kenney 3D Characters with colored pedestal, signature hat & active spotlight beam!
export function createChibiMesh(tokenId, playerColor = '#e11d48') {
  const root = new THREE.Group();
  root.userData.tokenId = tokenId;

  const pedMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(playerColor),
    roughness: 0.24,
    clearcoat: 0.85,
  });
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.68, 0.16, 24), pedMat);
  pedestal.position.y = 0.08;
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  root.add(pedestal);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.74, 0.065, 8, 28),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.65, roughness: 0.2,
    }),
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.09;
  halo.visible = false;
  root.add(halo);
  root.userData.halo = halo;

  // Soft translucent golden spotlight beam on the active player!
  const beamGeo = new THREE.CylinderGeometry(0.32, 0.78, 3.6, 20, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe066, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 1.85;
  beam.visible = false;
  root.add(beam);
  root.userData.beam = beam;

  const bodyWrap = new THREE.Group();
  bodyWrap.position.y = 0.16;
  root.add(bodyWrap);
  root.userData.bodyWrap = bodyWrap;

  const animChar = cloneAnimatedCharacter(tokenId, 1.55);
  if (animChar) {
    bodyWrap.add(animChar.root);
    root.userData.animEntry = animChar;
  } else {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.35, 16), pedMat);
    cone.position.y = 0.68;
    cone.castShadow = true;
    bodyWrap.add(cone);
  }

  // Attach unmistakable 3D signature hat matching the player's Chibi portrait!
  bodyWrap.add(buildSignatureHeadgear(tokenId));

  return root;
}

const HOUSE_KEYS = ['house-a', 'house-b', 'house-c'];
const HOTEL_KEYS = ['hotel-a', 'hotel-b'];

export function createHouseMesh(variant = 0) {
  const key = HOUSE_KEYS[variant % HOUSE_KEYS.length];
  const model = cloneModel(key, 0.78);
  if (model) return model;
  const g = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), new THREE.MeshStandardMaterial({ color: 0x16a34a }));
  g.position.y = 0.175;
  return g;
}

export function createHotelMesh(variant = 0) {
  const key = HOTEL_KEYS[variant % HOTEL_KEYS.length];
  const model = cloneModel(key, 1.55);
  if (model) return model;
  const g = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.1, 0.55), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
  g.position.y = 0.55;
  return g;
}

// 4 Real 3D Treasure Chests + Stacked Kenney Gold Coins at the tabletop corners
export class GoldPilesManager3D {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'gold_piles_3d';
    this.slots = [
      new THREE.Vector3(-13.8, 0.0, -5.2),
      new THREE.Vector3(-5.2, 0.0, -13.8),
      new THREE.Vector3(5.2, 0.0, 13.8),
      new THREE.Vector3(13.8, 0.0, 5.2),
    ];
    this.piles = this.slots.map((pos) => {
      const g = new THREE.Group();
      g.position.copy(pos);
      this.group.add(g);
      return g;
    });
    this.lastRows = [-1, -1, -1, -1];
  }

  update(players = []) {
    this.piles.forEach((pile, idx) => {
      const p = players[idx];
      const rows = !p || p.bankrupt ? 0 : p.cash >= 20000 ? 5 : p.cash >= 12000 ? 4 : p.cash >= 6000 ? 3 : p.cash > 0 ? 2 : 0;
      if (this.lastRows[idx] === rows) return;
      this.lastRows[idx] = rows;
      while (pile.children.length > 0) pile.remove(pile.children[0]);
      if (rows === 0) return;

      const chest = cloneModel('chest', 1.28);
      if (chest) {
        chest.rotation.y = idx * (Math.PI * 0.5) + 0.35;
        pile.add(chest);
      }

      const coinPositions = [
        [-0.95, 0.35], [-0.45, 0.85], [0.85, 0.45], [0.65, -0.75], [-0.85, -0.55],
      ];
      coinPositions.slice(0, rows).forEach(([cx, cz], i) => {
        const coin = cloneModel('coin-gold', 0.44);
        if (coin) {
          coin.position.set(cx, 0, cz);
          coin.rotation.y = i * 0.9;
          pile.add(coin);
        }
      });
    });
  }
}
