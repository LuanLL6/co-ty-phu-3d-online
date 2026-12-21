import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CameraRig3D } from './camera3d.js';
import { buildBoard3D } from './board3d.js';
import { preloadGameAssets, playCharacterAnim } from './assets3d.js';
import {
  buildCornerLandmarks,
  createChibiMesh,
  createHouseMesh,
  createHotelMesh,
  GoldPilesManager3D,
} from './models3d.js';
import { Dice3D } from './dice3d.js';

function makePopupSprite(text, isNeg) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 72;
  const ctx = c.getContext('2d');
  ctx.fillStyle = isNeg ? '#dc2626' : '#0f9d58';
  ctx.beginPath();
  ctx.roundRect(16, 10, 224, 52, 26);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.font = '800 32px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 37);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.4, 0.68, 1);
  sp.renderOrder = 20;
  return sp;
}

function fmtShort(amountK) {
  const abs = Math.abs(Math.round(amountK));
  if (abs === 0) return '0K';
  if (abs >= 1000) {
    const tr = abs / 1000;
    return `${Number.isInteger(tr) ? tr : tr.toFixed(1).replace(/\.0$/, '').replace('.', ',')}tr`;
  }
  return `${abs}K`;
}

function createTwilightSkyDome() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#28102e') },
      uMid: { value: new THREE.Color('#6b2442') },
      uHorizon: { value: new THREE.Color('#e89992') },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vWorldDir;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      void main() {
        float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.32, 0.62, h));
        col = mix(col, uZenith, smoothstep(0.58, 0.92, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 20), mat);
  dome.renderOrder = -10;
  return dome;
}

export class MonopolyScene3D {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.onTileClick = opts.onTileClick || (() => {});
    this.onTileHover = opts.onTileHover || (() => {});
    this.quality = 'high';
    this.reduceMotion = false;
    this.boardData = [];
    this.colorGroups = {};
    this.state = null;

    // Renderer (per threejs-scene-setup + threejs-materials-lighting r187+ skills)
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // soft shadows in r182+

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x3a1428);
    this.scene.fog = new THREE.FogExp2(0x4b1d36, 0.0052);
    this.scene.add(createTwilightSkyDome());

    // IBL from RoomEnvironment via PMREMGenerator (zero external HDR file needed)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.3;
    room.dispose();
    pmrem.dispose();

    // Camera & OrbitControls rig (telephoto FOV=35 keeps far tiles crisp & readable!)
    this.camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.5, 160);
    this.cameraRig = new CameraRig3D(this.camera, canvas);

    // Balanced 3-Point Studio Lighting Rig (prevents blown-out white tiles)
    const hemi = new THREE.HemisphereLight(0xfff5f8, 0x6b3a4a, 0.55);
    this.scene.add(hemi);

    const keySun = new THREE.DirectionalLight(0xfff4e0, 1.55);
    keySun.position.set(14, 24, 16);
    keySun.castShadow = true;
    keySun.shadow.mapSize.set(2048, 2048);
    keySun.shadow.bias = -0.0004;
    keySun.shadow.normalBias = 0.03;
    const sc = keySun.shadow.camera;
    sc.near = 4;
    sc.far = 65;
    sc.left = -18;
    sc.right = 18;
    sc.top = 18;
    sc.bottom = -18;
    this.scene.add(keySun);

    const rim = new THREE.DirectionalLight(0x7cc8f5, 0.52);
    rim.position.set(-16, 10, -14);
    this.scene.add(rim);

    // Warm festive accent PointLights (no shadows = zero perf hit!)
    const pagodaGlow = new THREE.PointLight(0xffb74d, 10, 14, 1.6);
    pagodaGlow.position.set(-9.6, 3.0, -9.6);
    this.scene.add(pagodaGlow);
    const startGlow = new THREE.PointLight(0xffd54f, 8, 12, 1.6);
    startGlow.position.set(9.6, 2.8, 9.6);
    this.scene.add(startGlow);

    // Post-processing Composer: high threshold (1.35) so ONLY emissive lights bloom
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.09, // subtle crisp sparkle
      0.28, // tight radius
      1.35, // never blooms white tiles or cream terrain!
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // World Containers
    this.boardAPI = null;
    this.landmarksGroup = null;
    this.landmarkAnimated = null;
    this.mode = 'classic';
    this.dice = new Dice3D();
    this.scene.add(this.dice.group);

    this.goldPiles = new GoldPilesManager3D();
    this.scene.add(this.goldPiles.group);

    this.tokensGroup = new THREE.Group();
    this.scene.add(this.tokensGroup);
    this.tokenEntries = new Map(); // playerId -> { mesh, spaceId, anim }

    this.buildingsGroup = new THREE.Group();
    this.scene.add(this.buildingsGroup);
    this.buildingCounts = {}; // spaceId -> count

    this.particles = []; // { mesh, vx, vy, vz, life, maxLife }
    this.popups = [];    // { sprite, startY, life, maxLife }
    this.shockwaves = []; // { mesh, life, maxLife }

    // Ambient floating golden dust motes
    this._createAmbientMotes();

    // Raycaster & pointer click-vs-drag detection
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDownPos = { x: 0, y: 0 };

    // Timer (r183+ replacement for deprecated THREE.Clock)
    this.timer = new THREE.Timer();
    this.timer.connect(document);
    this.elapsed = 0;

    // Expose debug/probe hook for automated WebGL verification
    window.__scene3d = {
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      cameraRig: this.cameraRig,
    };

    this._bindEvents();
    this._startLoop();
  }

  _createAmbientMotes() {
    const dotCanvas = document.createElement('canvas');
    dotCanvas.width = 64;
    dotCanvas.height = 64;
    const dctx = dotCanvas.getContext('2d');
    const grad = dctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 244, 196, 1)');
    grad.addColorStop(0.45, 'rgba(255, 214, 112, 0.65)');
    grad.addColorStop(1, 'rgba(255, 214, 112, 0)');
    dctx.fillStyle = grad;
    dctx.fillRect(0, 0, 64, 64);
    const dotTex = new THREE.CanvasTexture(dotCanvas);
    dotTex.colorSpace = THREE.SRGBColorSpace;

    const count = 56;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const rad = 14 + Math.random() * 8;
      pos[i * 3] = Math.cos(a) * rad;
      pos[i * 3 + 1] = 2.0 + Math.random() * 7;
      pos[i * 3 + 2] = Math.sin(a) * rad;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: dotTex,
      color: 0xffdf85,
      size: 0.42,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.motes = new THREE.Points(geo, mat);
    this.scene.add(this.motes);
  }

  async setMetadata(board, colorGroups, mode = 'classic') {
    const targetMode = mode === 'duel20' ? 'duel20' : 'classic';
    if (this._loadingMeta) {
      this._pendingMeta = { board, colorGroups, mode: targetMode };
      return;
    }
    const needsRebuild = !this.boardAPI || this.mode !== targetMode || this.boardData.length !== (board?.length || 0);
    if (!needsRebuild) return;

    this._loadingMeta = true;
    this.mode = targetMode;
    this.boardData = board || [];
    this.colorGroups = colorGroups || {};
    this.dice.group.visible = targetMode !== 'duel20';

    // Load all 24 CC0 Kenney GLB models + studio Vietnam map & tabletop textures first!
    await preloadGameAssets(this.renderer.capabilities.getMaxAnisotropy());

    // Tear down previous board cleanly when switching modes
    if (this.boardAPI) {
      this.scene.remove(this.boardAPI.group);
      this.boardAPI = null;
    }
    if (this.landmarksGroup) {
      this.scene.remove(this.landmarksGroup);
      this.landmarksGroup = null;
    }
    this.tokensGroup.clear();
    this.tokenEntries.clear();
    this.buildingsGroup.clear();
    this.buildingCounts = {};

    this.boardAPI = buildBoard3D(
      this.boardData,
      this.colorGroups,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    this.scene.add(this.boardAPI.group);

    const lm = buildCornerLandmarks(this.boardAPI.gridToWorld, targetMode);
    this.landmarksGroup = lm.group;
    this.landmarkAnimated = lm.animated;
    this.scene.add(lm.group);
    this._loadingMeta = false;

    if (this._pendingMeta) {
      const next = this._pendingMeta;
      this._pendingMeta = null;
      return this.setMetadata(next.board, next.colorGroups, next.mode);
    }

    if (this.state) this.setState(this.state);
  }

  setState(state) {
    this.state = state;
    if (!this.boardAPI || !state) return;

    this.boardAPI.updateProperties(state.properties, state.players);
    this.goldPiles.update(state.players);
    this._syncTokens(state.players, state.currentPlayerId);
    this._syncBuildings(state.properties);
  }

  _syncTokens(players = [], currentPlayerId) {
    const aliveIds = new Set();
    players.forEach((p, idx) => {
      if (p.bankrupt) {
        const old = this.tokenEntries.get(p.id);
        if (old) {
          this.tokensGroup.remove(old.mesh);
          this.tokenEntries.delete(p.id);
        }
        return;
      }
      aliveIds.add(p.id);
      let entry = this.tokenEntries.get(p.id);
      if (!entry) {
        const mesh = createChibiMesh(p.token, p.color);
        const startPos = this.boardAPI.getSpaceWorldPos(p.position);
        mesh.position.copy(startPos);
        this.tokensGroup.add(mesh);
        entry = { mesh, spaceId: p.position, anim: null, slotIdx: idx };
        this.tokenEntries.set(p.id, entry);
      }
      if (!entry.anim) {
        entry.spaceId = p.position;
      }
      entry.mesh.userData.halo.visible = p.id === currentPlayerId;
      if (entry.mesh.userData.beam) entry.mesh.userData.beam.visible = p.id === currentPlayerId;
    });

    for (const [id, entry] of this.tokenEntries.entries()) {
      if (!aliveIds.has(id)) {
        this.tokensGroup.remove(entry.mesh);
        this.tokenEntries.delete(id);
      }
    }
    this._layoutRestingTokens();
  }

  _layoutRestingTokens() {
    if (!this.boardAPI) return;
    const bySpace = new Map();
    for (const [id, entry] of this.tokenEntries.entries()) {
      if (entry.anim) continue;
      if (!bySpace.has(entry.spaceId)) bySpace.set(entry.spaceId, []);
      bySpace.get(entry.spaceId).push({ id, entry });
    }
    for (const [sid, list] of bySpace.entries()) {
      const base = this.boardAPI.getSpaceWorldPos(sid);
      const offsets = list.length === 1
        ? [[0, 0]]
        : list.length === 2
          ? [[-0.55, -0.35], [0.55, 0.35]]
          : list.length === 3
            ? [[0, -0.58], [-0.62, 0.45], [0.62, 0.45]]
            : [[-0.58, -0.52], [0.58, -0.52], [-0.58, 0.52], [0.58, 0.52]];
      list.forEach(({ entry }, i) => {
        const [ox, oz] = offsets[i] || [0, 0];
        entry.mesh.position.x = base.x + ox;
        entry.mesh.position.z = base.z + oz;
      });
    }
  }

  _syncBuildings(properties = {}) {
    if (!this.boardAPI) return;
    Object.entries(properties).forEach(([sidStr, prop]) => {
      const sid = Number(sidStr);
      const count = prop.houses || 0;
      if (this.buildingCounts[sid] === count) return;
      this.buildingCounts[sid] = count;

      // Remove existing buildings for this space
      const toRemove = this.buildingsGroup.children.filter((c) => c.userData.spaceId === sid);
      toRemove.forEach((c) => this.buildingsGroup.remove(c));

      if (count <= 0) return;
      const r = this.boardAPI.getSpaceRect(sid);
      const wCenter = this.boardAPI.getSpaceWorldPos(sid);
      const inwardDist = 1.02;
      let bx = wCenter.x;
      let bz = wCenter.z;
      if (r.side === 'bl') bz -= inwardDist;
      else if (r.side === 'tr') bz += inwardDist;
      else if (r.side === 'tl') bx += inwardDist;
      else if (r.side === 'br') bx -= inwardDist;

      if (count === 5) {
        const hotel = createHotelMesh(sid);
        hotel.position.set(bx, 0.53, bz);
        hotel.rotation.y = r.rot;
        hotel.userData.spaceId = sid;
        this.buildingsGroup.add(hotel);
        this.spawnBurst(new THREE.Vector3(bx, 1.2, bz), 0xfacc15, 18);
      } else {
        const alongX = r.side === 'bl' || r.side === 'tr';
        for (let i = 0; i < count; i += 1) {
          const off = (i - (count - 1) / 2) * 0.48;
          const h = createHouseMesh(sid + i);
          h.position.set(bx + (alongX ? off : 0), 0.53, bz + (alongX ? 0 : off));
          h.rotation.y = r.rot;
          h.userData.spaceId = sid;
          this.buildingsGroup.add(h);
        }
        this.spawnBurst(new THREE.Vector3(bx, 0.85, bz), 0xffffff, 8);
      }
    });
  }

  rollDice(d1, d2, onBounce) {
    this.cameraRig.addTrauma(0.18);
    this.dice.roll(d1, d2, (strength) => {
      this.cameraRig.addTrauma(strength);
      onBounce?.();
    });
  }

  setDiceFaces(d1, d2) {
    this.dice.setFaces(d1, d2);
  }

  animateMove(playerId, from, to, steps) {
    const entry = this.tokenEntries.get(playerId);
    if (!entry || !this.boardAPI) return;
    if (this.reduceMotion || steps <= 0 || steps > 20) {
      entry.spaceId = to;
      entry.anim = null;
      this._layoutRestingTokens();
      return;
    }
    const clampedSteps = Math.min(steps, 14);
    entry.anim = {
      from,
      to,
      steps: clampedSteps,
      startTime: this.elapsed,
      stepSec: 0.16,
      lastIdx: 0,
    };
    playCharacterAnim(entry.mesh.userData.animEntry, 'walk');
    this.cameraRig.focusTemporarily(this.boardAPI.getSpaceWorldPos(to), clampedSteps * 0.18 + 0.8);
  }

  snapToken(playerId, spaceId) {
    const entry = this.tokenEntries.get(playerId);
    if (!entry) return;
    entry.spaceId = spaceId;
    entry.anim = null;
    this._layoutRestingTokens();
  }

  highlightSpace(spaceId) {
    this.boardAPI?.setPreview(spaceId);
  }

  animateSwap(swaps = []) {
    if (!this.boardAPI || !Array.isArray(swaps)) return;
    this.cameraRig.addTrauma(0.32);
    swaps.forEach(({ playerId, to }) => {
      const pos = this.boardAPI.getSpaceWorldPos(to);
      this.spawnShockwave(pos, 0xef4444);
      this.spawnBurst(pos, 0xfacc15, 14);
      this.snapToken(playerId, to);
    });
  }

  playTrapExplosion(spaceId) {
    if (!this.boardAPI) return;
    const pos = this.boardAPI.getSpaceWorldPos(spaceId);
    this.cameraRig.addTrauma(0.4);
    this.spawnShockwave(pos, 0xdc2626);
    this.spawnBurst(pos, 0xf97316, 22);
  }

  addMoneyPopup(spaceId, delta) {
    if (!delta || !this.boardAPI) return;
    const pos = this.boardAPI.getSpaceWorldPos(spaceId);
    const sp = makePopupSprite(`${delta > 0 ? '+' : '-'}${fmtShort(Math.abs(delta))}`, delta < 0);
    sp.position.set(pos.x, 2.35, pos.z);
    this.scene.add(sp);
    this.popups.push({ sprite: sp, startY: 2.35, life: 0, maxLife: 1.55 });
  }

  spawnBurst(pos, color = 0xfacc15, count = 12) {
    if (this.reduceMotion) return;
    const geo = new THREE.SphereGeometry(0.1, 6, 5);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i += 1) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 2.4;
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 1.8 + Math.random() * 2.4,
        vz: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
      });
    }
  }

  setQuality(mode) {
    this.quality = mode === 'low' ? 'low' : 'high';
    const dpr = this.quality === 'high' ? Math.min(window.devicePixelRatio || 1, 1.5) : 1.0;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.bloomPass.enabled = this.quality === 'high';
    return this.quality;
  }

  setReduceMotion(val) {
    this.reduceMotion = Boolean(val);
    this.cameraRig.setReduceMotion(this.reduceMotion);
  }

  cycleCamera() {
    return this.cameraRig.cycleMode();
  }

  spawnShockwave(pos, color = 0xfacc15) {
    if (this.reduceMotion) return;
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.7, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.58, pos.z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: 0, maxLife: 0.65 });
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.cameraRig.fitAspect(w / h, false);
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    this.canvas.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.boardAPI) return;
      this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.boardAPI.tileMeshes, false);
      if (hits.length > 0) {
        const sid = hits[0].object.userData.spaceId;
        this.boardAPI.setHover(sid);
        this.onTileHover(sid, e.clientX, e.clientY);
        this.canvas.style.cursor = 'pointer';
      } else {
        this.boardAPI.setHover(null);
        this.onTileHover(null, e.clientX, e.clientY);
        this.canvas.style.cursor = 'grab';
      }
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.boardAPI?.setHover(null);
      this.onTileHover(null, 0, 0);
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (!this.boardAPI) return;
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist > 6) return; // User was orbiting camera, not clicking a tile
      this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.boardAPI.tileMeshes, false);
      if (hits.length > 0) {
        this.onTileClick(hits[0].object.userData.spaceId);
      }
    });

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });
  }

  _startLoop() {
    this.renderer.setAnimationLoop(() => {
      this.timer.update();
      const dt = Math.min(Math.max(this.timer.getDelta(), 0), 0.1);
      this.elapsed += dt;

      if (this.boardAPI) this.boardAPI.updateFrame(this.elapsed, dt);
      this.dice.update(dt, this.elapsed);

      // Animate corner landmarks (rotating police siren + floating balloons)
      if (this.landmarkAnimated) {
        if (this.landmarkAnimated.sirenPivot) {
          this.landmarkAnimated.sirenPivot.rotation.y += dt * 7.5;
        }
        this.landmarkAnimated.balloons.forEach((b) => {
          b.mesh.position.y = b.baseY + Math.sin(this.elapsed * 2.2 + b.phase) * 0.14;
        });
      }

      // Animate drifting golden motes
      if (this.motes && !this.reduceMotion) {
        this.motes.rotation.y += dt * 0.03;
      }

      // Animate Chibi hops, skeletal AnimationMixer, & idle breathing bob
      for (const [, entry] of this.tokenEntries.entries()) {
        const animEntry = entry.mesh.userData.animEntry;
        if (animEntry?.mixer) animEntry.mixer.update(dt);

        const bw = entry.mesh.userData.bodyWrap;
        if (entry.anim) {
          const prog = (this.elapsed - entry.anim.startTime) / entry.anim.stepSec;
          if (prog >= entry.anim.steps) {
            entry.spaceId = entry.anim.to;
            entry.anim = null;
            entry.mesh.position.y = 0.55;
            if (bw) bw.scale.set(1, 1, 1);
            playCharacterAnim(animEntry, 'idle');
            this._layoutRestingTokens();
            this.spawnBurst(entry.mesh.position.clone(), 0xfff5d6, 7);
            this.spawnShockwave(entry.mesh.position.clone(), 0xfacc15);
          } else {
            const idx = Math.floor(prog);
            const frac = prog - idx;
            const totalSpaces = this.boardData.length || 40;
            const curS = (entry.anim.from + idx) % totalSpaces;
            const nextS = (entry.anim.from + Math.min(idx + 1, entry.anim.steps)) % totalSpaces;
            const p1 = this.boardAPI.getSpaceWorldPos(curS);
            const p2 = this.boardAPI.getSpaceWorldPos(nextS);
            entry.mesh.position.x = p1.x + (p2.x - p1.x) * frac;
            entry.mesh.position.z = p1.z + (p2.z - p1.z) * frac;
            entry.mesh.position.y = 0.55 + Math.sin(frac * Math.PI) * 1.15;
            // Face travel direction
            const dx = p2.x - p1.x;
            const dz = p2.z - p1.z;
            if (Math.hypot(dx, dz) > 0.01) {
              entry.mesh.rotation.y = Math.atan2(dx, dz);
            }
            // Squash & stretch
            if (bw) {
              const stretch = 1 + Math.sin(frac * Math.PI) * 0.16;
              bw.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
            }
          }
        } else {
          entry.mesh.position.y = 0.55;
          if (bw && !this.reduceMotion) {
            bw.position.y = 0.18 + Math.sin(this.elapsed * 2.6 + entry.slotIdx) * 0.03;
          }
        }
      }

      // Animate 3D particle bursts
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const pt = this.particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          this.scene.remove(pt.mesh);
          this.particles.splice(i, 1);
          continue;
        }
        pt.vy -= 7.5 * dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y += pt.vy * dt;
        pt.mesh.position.z += pt.vz * dt;
        const s = 1 - pt.life / pt.maxLife;
        pt.mesh.scale.setScalar(Math.max(0.01, s));
      }

      // Animate floating 3D money popups
      for (let i = this.popups.length - 1; i >= 0; i -= 1) {
        const pop = this.popups[i];
        pop.life += dt;
        if (pop.life >= pop.maxLife) {
          this.scene.remove(pop.sprite);
          pop.sprite.material.map.dispose();
          pop.sprite.material.dispose();
          this.popups.splice(i, 1);
          continue;
        }
        const t = pop.life / pop.maxLife;
        pop.sprite.position.y = pop.startY + t * 2.2;
        pop.sprite.material.opacity = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      }

      // Animate expanding 3D shockwave rings
      for (let i = this.shockwaves.length - 1; i >= 0; i -= 1) {
        const sw = this.shockwaves[i];
        sw.life += dt;
        if (sw.life >= sw.maxLife) {
          this.scene.remove(sw.mesh);
          sw.mesh.geometry.dispose();
          sw.mesh.material.dispose();
          this.shockwaves.splice(i, 1);
          continue;
        }
        const t = sw.life / sw.maxLife;
        sw.mesh.scale.setScalar(1 + t * 2.4);
        sw.mesh.material.opacity = (1 - t) * 0.85;
      }

      this.cameraRig.update(dt);
      if (this.quality === 'high') {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    });
  }

  destroy() {
    this.renderer.setAnimationLoop(null);
    this.timer.dispose();
    window.removeEventListener('resize', this._onResize);
  }
}
