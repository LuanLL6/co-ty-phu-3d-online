import * as THREE from 'three';
import { getTexture, cloneModel } from './assets3d.js';

export const BOARD_SIZE = 22;
export const GRID_UNITS = 12;
export const CORNER_UNITS = 1.5;
export const SIDE_UNITS = (GRID_UNITS - CORNER_UNITS * 2) / 9; // 1.0
const UNIT_TO_WORLD = BOARD_SIZE / GRID_UNITS;

export function gridToWorld(u, v) {
  return {
    x: (u - GRID_UNITS * 0.5) * UNIT_TO_WORLD,
    z: (v - GRID_UNITS * 0.5) * UNIT_TO_WORLD,
  };
}

export function getSpaceRect(id, totalSpaces = 40) {
  if (totalSpaces === 20) {
    const cornerU = 1.8;
    const sideU = (GRID_UNITS - cornerU * 2) / 4; // 2.1
    if (id === 0) return { u: GRID_UNITS - cornerU, v: GRID_UNITS - cornerU, w: cornerU, h: cornerU, side: 'corner', rot: 0, cornerU };
    if (id >= 1 && id <= 4) {
      return { u: GRID_UNITS - cornerU - id * sideU, v: GRID_UNITS - cornerU, w: sideU, h: cornerU, side: 'bl', rot: 0, cornerU };
    }
    if (id === 5) return { u: 0, v: GRID_UNITS - cornerU, w: cornerU, h: cornerU, side: 'corner', rot: 0, cornerU };
    if (id >= 6 && id <= 9) {
      const k = id - 5;
      return { u: 0, v: GRID_UNITS - cornerU - k * sideU, w: cornerU, h: sideU, side: 'tl', rot: Math.PI / 2, cornerU };
    }
    if (id === 10) return { u: 0, v: 0, w: cornerU, h: cornerU, side: 'corner', rot: 0, cornerU };
    if (id >= 11 && id <= 14) {
      const k = id - 10;
      return { u: cornerU + (k - 1) * sideU, v: 0, w: sideU, h: cornerU, side: 'tr', rot: Math.PI, cornerU };
    }
    if (id === 15) return { u: GRID_UNITS - cornerU, v: 0, w: cornerU, h: cornerU, side: 'corner', rot: 0, cornerU };
    const k = id - 15;
    return { u: GRID_UNITS - cornerU, v: cornerU + (k - 1) * sideU, w: cornerU, h: sideU, side: 'br', rot: -Math.PI / 2, cornerU };
  }

  if (id === 0) return { u: GRID_UNITS - CORNER_UNITS, v: GRID_UNITS - CORNER_UNITS, w: CORNER_UNITS, h: CORNER_UNITS, side: 'corner', rot: 0, cornerU: CORNER_UNITS };
  if (id >= 1 && id <= 9) {
    return { u: GRID_UNITS - CORNER_UNITS - id * SIDE_UNITS, v: GRID_UNITS - CORNER_UNITS, w: SIDE_UNITS, h: CORNER_UNITS, side: 'bl', rot: 0, cornerU: CORNER_UNITS };
  }
  if (id === 10) return { u: 0, v: GRID_UNITS - CORNER_UNITS, w: CORNER_UNITS, h: CORNER_UNITS, side: 'corner', rot: 0, cornerU: CORNER_UNITS };
  if (id >= 11 && id <= 19) {
    const k = id - 10;
    return { u: 0, v: GRID_UNITS - CORNER_UNITS - k * SIDE_UNITS, w: CORNER_UNITS, h: SIDE_UNITS, side: 'tl', rot: Math.PI / 2, cornerU: CORNER_UNITS };
  }
  if (id === 20) return { u: 0, v: 0, w: CORNER_UNITS, h: CORNER_UNITS, side: 'corner', rot: 0, cornerU: CORNER_UNITS };
  if (id >= 21 && id <= 29) {
    const k = id - 20;
    return { u: CORNER_UNITS + (k - 1) * SIDE_UNITS, v: 0, w: SIDE_UNITS, h: CORNER_UNITS, side: 'tr', rot: Math.PI, cornerU: CORNER_UNITS };
  }
  if (id === 30) return { u: GRID_UNITS - CORNER_UNITS, v: 0, w: CORNER_UNITS, h: CORNER_UNITS, side: 'corner', rot: 0, cornerU: CORNER_UNITS };
  const k = id - 30;
  return { u: GRID_UNITS - CORNER_UNITS, v: CORNER_UNITS + (k - 1) * SIDE_UNITS, w: CORNER_UNITS, h: SIDE_UNITS, side: 'br', rot: -Math.PI / 2, cornerU: CORNER_UNITS };
}

function fmtShort(amountK) {
  const abs = Math.abs(Math.round(amountK));
  if (abs === 0) return '0K';
  if (abs >= 1000) {
    const tr = abs / 1000;
    const str = Number.isInteger(tr)
      ? `${tr}`
      : tr.toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${str}tr`;
  }
  return `${abs}K`;
}

// Theme classification for Vietnamese city tiles
const MOUNTAIN_IDS = new Set([1, 3, 14, 24]);
const SEA_IDS = new Set([6, 8, 19, 21, 23, 26, 27, 31, 32]);
const CITY_IDS = new Set([34, 37, 39]);

function drawThemeEmblem(ctx, id, color) {
  ctx.save();
  ctx.globalAlpha = 0.08;
  if (MOUNTAIN_IDS.has(id)) {
    // Misty twin mountain peaks + pine silhouette
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-210, 80); ctx.lineTo(-90, -110); ctx.lineTo(30, 80); ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-40, 80); ctx.lineTo(95, -140); ctx.lineTo(220, 80); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(62, -88); ctx.lineTo(95, -140); ctx.lineTo(128, -88); ctx.closePath();
    ctx.fill();
  } else if (SEA_IDS.has(id)) {
    // Golden sun + turquoise sea wave arcs
    ctx.fillStyle = '#f59e0b';
    ctx.globalAlpha = 0.26;
    ctx.beginPath(); ctx.arc(0, -68, 72, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0284c7';
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    [-10, 38].forEach((wy) => {
      ctx.beginPath();
      ctx.moveTo(-185, wy);
      ctx.quadraticCurveTo(-92, wy - 36, 0, wy);
      ctx.quadraticCurveTo(92, wy + 36, 185, wy);
      ctx.stroke();
    });
  } else if (CITY_IDS.has(id)) {
    // Stylized city skyline + golden star
    ctx.fillStyle = color;
    ctx.fillRect(-155, -15, 58, 95);
    ctx.fillRect(-85, -85, 68, 165);
    ctx.fillRect(-5, -142, 62, 222);
    ctx.fillRect(68, -50, 56, 130);
    ctx.fillRect(132, 0, 42, 80);
  } else {
    // Heritage pagoda / lantern arc
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-155, -18); ctx.lineTo(0, -118); ctx.lineTo(155, -18); ctx.closePath();
    ctx.fill();
    ctx.fillRect(-115, -18, 230, 26);
    ctx.fillRect(-95, 8, 30, 72);
    ctx.fillRect(-15, 8, 30, 72);
    ctx.fillRect(65, 8, 30, 72);
  }
  ctx.restore();
}

function drawSunburst(ctx, W, H, rayColor) {
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.fillStyle = rayColor;
  const rays = 14;
  for (let i = 0; i < rays; i += 1) {
    ctx.save();
    ctx.rotate((i / rays) * Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-42, -520);
    ctx.lineTo(42, -520);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function tintHex(hex, whiteMix = 0.82) {
  const clean = (hex || '#888888').replace('#', '');
  const num = parseInt(clean, 16);
  const r = Math.round(((num >> 16) & 255) * (1 - whiteMix) + 255 * whiteMix);
  const g = Math.round(((num >> 8) & 255) * (1 - whiteMix) + 255 * whiteMix);
  const b = Math.round((num & 255) * (1 - whiteMix) + 255 * whiteMix);
  return `rgb(${r},${g},${b})`;
}

// High-res 512x768 illustrated tile textures with EXACT camera-aligned upright text on ALL 4 sides!
// From default 3/4 camera (+X,+Y,+Z):
//   bl (rot=0):   +u is screen-LEFT/UP -> WAIT: text is readable upright when flipContent = false!
//   tl (rot=+PI/2): local +X points toward +Z? Let's verify exact right/down vectors:
//     After mesh.rotation.y = rot:
//       local X axis (text L->R) = (cos(rot), 0, -sin(rot))
//       local Z axis (text T->B) = (sin(rot), 0, cos(rot))
//     Screen RIGHT = (+1, 0, -1)/sqrt2, Screen DOWN = (+1, 0, +1)/sqrt2:
//       bl (rot=0):    L->R dot R > 0, T->B dot D > 0  => flip = false, bar at TOP
//       tl (rot=+PI/2): L->R=(0,0,-1) dot R > 0, T->B=(1,0,0) dot D > 0 => flip = false, bar at BOTTOM (Wait: check inward!)
//       tr (rot=PI):   L->R=(-1,0,0) dot R < 0, T->B=(0,0,-1) dot D < 0 => flip = TRUE, bar at TOP
//       br (rot=-PI/2): L->R=(0,0,1) dot R < 0, T->B=(-1,0,0) dot D < 0 => flip = TRUE, bar at BOTTOM
function drawFittedLine(ctx, text, y, maxW, maxPx, minPx = 56, strokeColor = null, strokeW = 0) {
  let px = maxPx;
  while (px > minPx) {
    ctx.font = `900 ${px}px "Be Vietnam Pro", system-ui, sans-serif`;
    if (ctx.measureText(text).width <= maxW) break;
    px -= 4;
  }
  ctx.font = `900 ${px}px "Be Vietnam Pro", system-ui, sans-serif`;
  if (strokeColor && strokeW > 0) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = strokeColor;
    ctx.strokeText(text, 0, y);
  }
  ctx.fillText(text, 0, y);
}

function drawTileCanvas(sp, colorGroups, propState, ownerColor, side, totalSpaces = 40) {
  const step = totalSpaces / 4;
  const isCorner = sp.id % step === 0;
  const isDuel = totalSpaces === 20;
  const c = document.createElement('canvas');
  c.width = isCorner ? 512 : isDuel ? 800 : 768;
  c.height = isCorner ? 512 : isDuel ? 680 : 1024;
  const ctx = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  const sf = W / 512; // uniform scale factor for special tiles

  if (isCorner) {
    const cornerIdx = Math.floor(sp.id / step);
    const cg = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.7);
    if (cornerIdx === 0) { cg.addColorStop(0, '#fff9db'); cg.addColorStop(1, '#fbd369'); }
    else if (cornerIdx === 1) { cg.addColorStop(0, isDuel ? '#f3e8ff' : '#f1f5f9'); cg.addColorStop(1, isDuel ? '#a855f7' : '#cbd5e1'); }
    else if (cornerIdx === 2) { cg.addColorStop(0, '#fff0f5'); cg.addColorStop(1, '#f7b4c8'); }
    else { cg.addColorStop(0, isDuel ? '#fee2e2' : '#e0f2fe'); cg.addColorStop(1, isDuel ? '#ef4444' : '#9bd0f5'); }
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, W - 22, H - 22);
    return c;
  }

  // Exact inward-facing edge and camera-upright flip
  const barAtBottom = side === 'tl' || side === 'br';
  const flipContent = side === 'tr' || side === 'br';

  const grp = sp.group ? colorGroups[sp.group] : null;
  const grpHex = grp ? grp.color : '#64748b';

  // Rich thematic full-bleed card backgrounds for special tiles; PURE WHITE for cities!
  if (sp.type === 'chance') {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#ef4444'); bg.addColorStop(1, '#991b1b');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    drawSunburst(ctx, W, H, 'rgba(253, 224, 71, 0.16)');
  } else if (sp.type === 'community') {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#fbbf24'); bg.addColorStop(1, '#b45309');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    drawSunburst(ctx, W, H, 'rgba(255, 255, 255, 0.16)');
  } else if (sp.type === 'sabotage_draw' || sp.type === 'sabotage_shop') {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#7c3aed'); bg.addColorStop(1, '#2e1065');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    drawSunburst(ctx, W, H, 'rgba(250, 204, 21, 0.14)');
  } else if (sp.type === 'mystery') {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#10b981'); bg.addColorStop(1, '#064e3b');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    drawSunburst(ctx, W, H, 'rgba(167, 243, 208, 0.18)');
  } else if (sp.type === 'railroad') {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1e3a8a'); bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  } else if (sp.type === 'utility') {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    if (sp.id === 12) { bg.addColorStop(0, '#fef08a'); bg.addColorStop(1, '#fbbf24'); }
    else { bg.addColorStop(0, '#bae6fd'); bg.addColorStop(1, '#38bdf8'); }
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  } else if (sp.type === 'tax') {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#be123c'); bg.addColorStop(1, '#4c0519');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  } else if (propState?.mortgaged) {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, W, H);
  } else {
    // Pure crisp white for ultra-clean readability (zero watermark clutter!)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
  }

  // Crisp subtle border (colored strongly when owned)
  ctx.strokeStyle = ownerColor || (sp.type === 'property' ? '#cbd5e1' : 'rgba(255,255,255,0.72)');
  ctx.lineWidth = ownerColor ? Math.round(32 * sf) : Math.round(12 * sf);
  ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, W - ctx.lineWidth, H - ctx.lineWidth);

  // Property glossy color-group header band (always facing INWARD toward the map!)
  let hasBar = false;
  const barH = isDuel ? 88 : 118;
  const barPad = Math.round(16 * sf);
  if (sp.type === 'property' && grp) {
    hasBar = true;
    const barY = barAtBottom ? H - (barH + barPad) : barPad;
    ctx.fillStyle = grpHex;
    ctx.beginPath();
    ctx.roundRect(barPad, barY, W - barPad * 2, barH, Math.round(18 * sf));
    ctx.fill();
    // Subtle specular highlight
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.beginPath();
    ctx.roundRect(barPad + 12, barY + 8, W - barPad * 2 - 24, Math.round(barH * 0.28), 10);
    ctx.fill();
  }

  // Content area centered away from the color bar
  const contentCY = hasBar
    ? (barAtBottom ? (H - barH - barPad) * 0.50 : barH + barPad + (H - barH - barPad) * 0.50)
    : H * 0.5;
  const maxTextW = W - Math.round(52 * sf);
  ctx.save();
  ctx.translate(W / 2, contentCY);
  if (flipContent) ctx.rotate(Math.PI);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (sp.type === 'chance') {
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(0, -82 * sf, 120 * sf, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 10 * sf; ctx.stroke();
    ctx.fillStyle = '#b91c1c';
    ctx.font = `900 ${Math.round(170 * sf)}px "Be Vietnam Pro", system-ui, sans-serif`;
    ctx.fillText('?', 0, -76 * sf);
    ctx.fillStyle = '#fef08a';
    drawFittedLine(ctx, 'CƠ HỘI', 148 * sf, maxTextW, Math.round(112 * sf), Math.round(68 * sf), '#7f1d1d', 12 * sf);
  } else if (sp.type === 'community') {
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath(); ctx.arc(0, -82 * sf, 120 * sf, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 10 * sf; ctx.stroke();
    ctx.fillStyle = '#92400e';
    ctx.font = `900 ${Math.round(112 * sf)}px "Be Vietnam Pro", system-ui, sans-serif`;
    ctx.fillText('XU', 0, -78 * sf);
    ctx.fillStyle = '#ffffff';
    drawFittedLine(ctx, 'KHÍ VẬN', 148 * sf, maxTextW, Math.round(108 * sf), Math.round(66 * sf), '#78350f', 12 * sf);
  } else if (sp.type === 'sabotage_draw' || sp.type === 'sabotage_shop') {
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(0, -82 * sf, 118 * sf, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 10 * sf; ctx.stroke();
    ctx.font = `${Math.round(128 * sf)}px system-ui, sans-serif`;
    ctx.fillText('💣', 0, -76 * sf);
    ctx.fillStyle = '#fef08a';
    const lbl = sp.type === 'sabotage_shop' ? 'CHỢ ĐEN' : 'KHO THẺ';
    drawFittedLine(ctx, lbl, 140 * sf, maxTextW, Math.round(114 * sf), Math.round(68 * sf), '#1e1b4b', 12 * sf);
  } else if (sp.type === 'mystery') {
    ctx.fillStyle = '#ecfdf5';
    ctx.beginPath(); ctx.arc(0, -82 * sf, 118 * sf, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#047857'; ctx.lineWidth = 10 * sf; ctx.stroke();
    ctx.font = `${Math.round(128 * sf)}px system-ui, sans-serif`;
    ctx.fillText('✨', 0, -76 * sf);
    ctx.fillStyle = '#ecfdf5';
    drawFittedLine(ctx, 'BÍ ẨN', 140 * sf, maxTextW, Math.round(122 * sf), Math.round(74 * sf), '#064e3b', 12 * sf);
  } else if (sp.type === 'tax') {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.arc(0, -118 * sf, 108 * sf, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 9 * sf; ctx.stroke();
    ctx.fillStyle = '#991b1b';
    ctx.font = `900 ${Math.round(92 * sf)}px "Be Vietnam Pro", system-ui, sans-serif`;
    ctx.fillText('10%', 0, -114 * sf);
    ctx.fillStyle = '#ffffff';
    drawFittedLine(ctx, 'THUẾ', 54 * sf, maxTextW, Math.round(108 * sf), Math.round(68 * sf), '#4c0519', 12 * sf);
    const pillW = Math.min(maxTextW - 8, Math.round(350 * sf));
    const pillH = Math.round(122 * sf);
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.roundRect(-pillW / 2, 114 * sf, pillW, pillH, pillH / 2); ctx.fill();
    ctx.fillStyle = '#4c0519';
    drawFittedLine(ctx, fmtShort(sp.amount), 114 * sf + pillH / 2 + 2, pillW - 36, Math.round(100 * sf), Math.round(60 * sf));
  } else if (sp.type === 'railroad') {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.arc(0, -142 * sf, 104 * sf, 0, Math.PI * 2); ctx.fill();
    ctx.font = `${Math.round(120 * sf)}px system-ui, sans-serif`;
    ctx.fillText('🚂', 0, -138 * sf);
    ctx.fillStyle = '#ffffff';
    drawFittedLine(ctx, (sp.shortName || sp.name).toUpperCase(), 38 * sf, maxTextW, Math.round(104 * sf), Math.round(60 * sf), '#0f172a', 12 * sf);
    const pillW = Math.min(maxTextW - 8, Math.round(340 * sf));
    const pillH = Math.round(118 * sf);
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.roundRect(-pillW / 2, 118 * sf, pillW, pillH, pillH / 2); ctx.fill();
    ctx.fillStyle = '#0f172a';
    drawFittedLine(ctx, fmtShort(sp.price), 118 * sf + pillH / 2 + 2, pillW - 32, Math.round(96 * sf), Math.round(60 * sf));
  } else if (sp.type === 'utility') {
    // HIGH-CONTRAST DARK NAVY TEXT on light yellow/sky backgrounds (never white-on-yellow!)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, -142 * sf, 104 * sf, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 6 * sf; ctx.stroke();
    ctx.font = `${Math.round(120 * sf)}px system-ui, sans-serif`;
    ctx.fillText(sp.id === 12 ? '⚡' : '💧', 0, -138 * sf);
    ctx.fillStyle = '#0f172a';
    drawFittedLine(ctx, (sp.shortName || sp.name).toUpperCase(), 38 * sf, maxTextW, Math.round(96 * sf), Math.round(58 * sf));
    const pillW = Math.min(maxTextW - 8, Math.round(340 * sf));
    const pillH = Math.round(118 * sf);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.roundRect(-pillW / 2, 118 * sf, pillW, pillH, pillH / 2); ctx.fill();
    ctx.fillStyle = '#fde047';
    drawFittedLine(ctx, fmtShort(sp.price), 118 * sf + pillH / 2 + 2, pillW - 32, Math.round(96 * sf), Math.round(60 * sf));
  } else {
    // ULTRA-CLEAN CLASSIC CITY TILE: Pure white, crisp black name, bold crimson price (no heavy box, no blurry stroke!)
    const label = (sp.shortName || sp.name).toUpperCase();
    const words = label.split(' ');
    ctx.fillStyle = '#020617';
    if (words.length >= 2 && label.length > 6) {
      const l1 = words.slice(0, -1).join(' ');
      const l2 = words[words.length - 1];
      const topY = isDuel ? -160 : -220;
      const gap = isDuel ? 132 : 162;
      drawFittedLine(ctx, l1, topY, maxTextW, isDuel ? 144 : 158, 76);
      drawFittedLine(ctx, l2, topY + gap, maxTextW, isDuel ? 144 : 158, 76);
    } else {
      drawFittedLine(ctx, label, isDuel ? -95 : -130, maxTextW, isDuel ? 168 : 178, 84);
    }

    // Crisp crimson price text directly on white (+40% bigger & cleaner!)
    ctx.fillStyle = '#b91c1c';
    drawFittedLine(ctx, fmtShort(sp.price), isDuel ? 148 : 225, maxTextW, isDuel ? 144 : 152, 80);
  }

  ctx.restore();

  // Secret trap badge visible ONLY to the trap owner (server strips isTrap for opponent!)
  if (propState?.isTrap) {
    ctx.save();
    ctx.translate(W * 0.5, barAtBottom ? 66 : H - 66);
    if (flipContent) ctx.rotate(Math.PI);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.roundRect(-146, -42, 292, 84, 42); ctx.fill();
    ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 8; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '900 44px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('💣 BẪY MẬT', 0, 3);
    ctx.restore();
  }

  if (propState?.mortgaged) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-0.32);
    ctx.fillStyle = 'rgba(185, 28, 28, 0.94)';
    ctx.beginPath(); ctx.roundRect(-220, -68, 440, 136, 26); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '900 72px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('THẾ CHẤP', 0, 4);
    ctx.restore();
  }
  return c;
}

// Pre-composite vietnam-map.jpg rotated -45° on a 1024x1024 offscreen canvas
// so Vietnam's S-curve stands UPRIGHT vertically from LỄ HỘI (North/top) to XUẤT PHÁT (South/bottom)!
function createUprightVietnamMapTexture(srcTex, maxAnisotropy) {
  if (!srcTex || !srcTex.image) return srcTex;
  const img = srcTex.image;
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#409fc4';
  ctx.fillRect(0, 0, S, S);

  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.rotate(-Math.PI / 4);
  const scale = 1.44;
  ctx.drawImage(img, (-S * scale) / 2, (-S * scale) / 2, S * scale, S * scale);
  ctx.restore();

  const edge = ctx.createRadialGradient(S / 2, S / 2, S * 0.34, S / 2, S / 2, S * 0.66);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(18, 66, 98, 0.20)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, S, S);

  const outTex = new THREE.CanvasTexture(c);
  outTex.colorSpace = THREE.SRGBColorSpace;
  outTex.anisotropy = Math.min(8, maxAnisotropy);
  return outTex;
}

function makeMapLabelSprite(text, scaleW = 2.4, fontColor = '#083a5e', bgHalo = 'rgba(255,255,255,0.92)') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 68;
  const ctx = c.getContext('2d');
  ctx.font = '800 34px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = bgHalo;
  ctx.lineJoin = 'round';
  ctx.strokeText(text, 128, 34);
  ctx.fillStyle = fontColor;
  ctx.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scaleW, scaleW * (68 / 256), 1);
  sp.renderOrder = 12;
  return sp;
}

function createWaterShimmerShader() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        float diag = (vUv.x - vUv.y) * 0.5 + 0.5;
        float seaMask = smoothstep(0.46, 0.62, diag);
        float w1 = sin(vUv.x * 36.0 + uTime * 2.0) * cos(vUv.y * 30.0 - uTime * 1.6);
        float w2 = sin((vUv.x - vUv.y) * 26.0 + uTime * 2.4);
        float glint = smoothstep(0.72, 0.99, w1 * 0.55 + w2 * 0.45);
        gl_FragColor = vec4(1.0, 0.99, 0.92, glint * 0.32 * seaMask);
      }
    `,
  });
}

function buildVietnamMiniLandmarks() {
  const g = new THREE.Group();
  g.name = 'vietnam_mini_landmarks';

  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.88, roughness: 0.22 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, metalness: 0.35, roughness: 0.14, clearcoat: 1.0 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c806a, roughness: 0.86 });
  const greenTop = new THREE.MeshStandardMaterial({ color: 0x3fa35d, roughness: 0.72 });

  // 1. HÀ NỘI — Miniature Tháp Rùa
  {
    const hn = new THREE.Group();
    hn.position.set(-2.35, 0.5, -2.55);
    const lake = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.65, 0.06, 20),
      new THREE.MeshStandardMaterial({ color: 0x2ec4b6, roughness: 0.28 }),
    );
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
    tower.position.y = 0.24; tower.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.34, 4), redMat);
    roof.position.y = 0.6; roof.rotation.y = Math.PI * 0.25; roof.castShadow = true;
    const spire = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), goldMat);
    spire.position.y = 0.82;
    hn.add(lake, tower, roof, spire);
    g.add(hn);
  }

  // 2. VỊNH HẠ LONG — Limestone Karst Islets
  {
    const hl = new THREE.Group();
    hl.position.set(0.25, 0.5, -2.65);
    [
      [0, 0, 0.28, 0.88], [0.46, 0.22, 0.22, 0.65], [-0.42, 0.32, 0.24, 0.72],
      [0.25, -0.45, 0.2, 0.55], [-0.32, -0.35, 0.18, 0.48],
    ].forEach(([ix, iz, rad, h]) => {
      const rock = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.65, rad, h, 7), rockMat);
      rock.position.set(ix, h * 0.5, iz); rock.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.72, 0.25, 7), greenTop);
      cap.position.set(ix, h + 0.08, iz);
      hl.add(rock, cap);
    });
    g.add(hl);
  }

  // 3. ĐÀ NẴNG — Miniature Golden Cầu Rồng
  {
    const dn = new THREE.Group();
    dn.position.set(1.05, 0.52, -0.55);
    dn.rotation.y = -Math.PI * 0.22;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.08, 8, 24, Math.PI), goldMat);
    arch.scale.set(1.4, 0.72, 1); arch.castShadow = true;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.09, 0.26), new THREE.MeshStandardMaterial({ color: 0xfde047, metalness: 0.75, roughness: 0.25 }));
    deck.position.y = 0.06;
    dn.add(arch, deck);
    g.add(dn);
  }

  // 4. TP.HCM — Miniature Glowing Landmark 81
  {
    const sg = new THREE.Group();
    sg.position.set(2.35, 0.5, 2.95);
    [
      [0, 0, 0.42, 0.75], [0.22, 0, 0.28, 1.05], [-0.22, 0, 0.28, 1.2],
      [0, 0.22, 0.28, 1.45], [0, -0.18, 0.26, 1.65], [0, 0, 0.2, 2.05],
    ].forEach(([px, pz, w, h]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), glassMat);
      m.position.set(px, h * 0.5, pz); m.castShadow = true;
      sg.add(m);
    });
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.65, 6), goldMat);
    antenna.position.y = 2.35; sg.add(antenna);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfffaeb, emissive: 0xfacc15, emissiveIntensity: 2.0 }),
    );
    beacon.position.y = 2.68; sg.add(beacon);
    g.add(sg);
  }

  // 5. Rotating Lighthouse Beacon on Biển Đông
  const lighthousePivot = new THREE.Group();
  {
    const lh = new THREE.Group();
    lh.position.set(4.55, 0.5, 0.95);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.72, 10), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    base.position.y = 0.36;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.22, 10), redMat);
    stripe.position.y = 0.38;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0xfff3bf, emissive: 0xfacc15, emissiveIntensity: 1.9 }));
    top.position.y = 0.82;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 10), redMat);
    roof.position.y = 1.02;

    lighthousePivot.position.y = 0.82;
    const beamGeo = new THREE.ConeGeometry(0.55, 2.6, 12, 1, true);
    beamGeo.rotateZ(-Math.PI / 2);
    beamGeo.translate(1.3, 0, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff3b0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
    });
    lighthousePivot.add(new THREE.Mesh(beamGeo, beamMat));
    lh.add(base, stripe, top, roof, lighthousePivot);
    g.add(lh);
  }

  // 6. Animated Passenger Airplane cruising above Vietnam
  const plane = new THREE.Group();
  {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.15 });
    const fuse = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.72, 6, 12), bodyMat);
    fuse.rotation.x = Math.PI / 2; fuse.castShadow = true;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.04, 0.22), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.3 }));
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.16), redMat);
    tail.position.set(0, 0.02, -0.38);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.18), goldMat);
    fin.position.set(0, 0.14, -0.38);
    plane.add(fuse, wing, tail, fin);
    plane.position.set(0, 3.8, 0);
    g.add(plane);
  }

  // 7. Fluffy Stylized Drifting 3D Clouds (centered over map so they NEVER block tile text!)
  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0.72 });
  [[-1.6, 4.9, -1.2], [1.8, 5.1, -2.0], [0.6, 4.7, 1.9]].forEach(([cx, cy, cz], i) => {
    const cl = new THREE.Group();
    [[0, 0, 0, 0.48], [-0.38, -0.06, 0.08, 0.34], [0.38, -0.05, -0.06, 0.36]].forEach(([ox, oy, oz, r]) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
      s.position.set(ox, oy, oz);
      cl.add(s);
    });
    cl.position.set(cx, cy, cz);
    g.add(cl);
    clouds.push({ mesh: cl, baseX: cx, baseZ: cz, phase: i * 2.2 });
  });

  return { group: g, lighthousePivot, plane, clouds };
}

export function buildBoard3D(board, colorGroups, maxAnisotropy = 4) {
  const group = new THREE.Group();
  group.name = 'board3d_root';

  // --- Festive Tabletop Pedestal ---
  const tableTex = getTexture('tabletop-backdrop');
  const tableMat = tableTex
    ? new THREE.MeshStandardMaterial({ map: tableTex, roughness: 0.78, metalness: 0.06 })
    : new THREE.MeshStandardMaterial({ color: 0xc98b9d, roughness: 0.85, metalness: 0.05 });

  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(26, 25, 1.2, 64), tableMat);
  tableTop.position.y = -0.62;
  tableTop.receiveShadow = true;
  group.add(tableTop);

  const trimRing = new THREE.Mesh(
    new THREE.TorusGeometry(25.8, 0.55, 12, 64),
    new THREE.MeshStandardMaterial({ color: 0x611c2d, roughness: 0.72 }),
  );
  trimRing.rotation.x = Math.PI / 2;
  trimRing.position.y = -0.08;
  group.add(trimRing);

  // Porcelain & Champagne-Gold 3D Board Slab
  const baseSlab = new THREE.Mesh(
    new THREE.BoxGeometry(BOARD_SIZE + 0.55, 0.44, BOARD_SIZE + 0.55),
    new THREE.MeshStandardMaterial({ color: 0xebf2f7, roughness: 0.32, metalness: 0.08 }),
  );
  baseSlab.position.y = 0.2;
  baseSlab.receiveShadow = true;
  baseSlab.castShadow = true;
  group.add(baseSlab);

  const goldRim = new THREE.Mesh(
    new THREE.BoxGeometry(BOARD_SIZE + 0.85, 0.16, BOARD_SIZE + 0.85),
    new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 0.88, roughness: 0.22 }),
  );
  goldRim.position.y = 0.08;
  group.add(goldRim);

  // --- 40 High-Res Illustrated 3D Tile Meshes + 3D Molded Curbs & Micro-Props ---
  const tileMeshes = [];
  const tileRecords = [];
  const specialSpinners = [];
  const tileSideMat = new THREE.MeshStandardMaterial({ color: 0xd0dde8, roughness: 0.48 });

  const totalSpaces = board.length || 40;
  const isDuel = totalSpaces === 20;
  const cornerU = isDuel ? 1.8 : CORNER_UNITS;

  board.forEach((sp) => {
    const r = getSpaceRect(sp.id, totalSpaces);
    const cw = r.w * UNIT_TO_WORLD - 0.06;
    const ch = r.h * UNIT_TO_WORLD - 0.06;
    const center = gridToWorld(r.u + r.w * 0.5, r.v + r.h * 0.5);

    const isSideRotated = r.side === 'tl' || r.side === 'br';
    const texW = isSideRotated ? ch : cw;
    const texH = isSideRotated ? cw : ch;

    const canvas = drawTileCanvas(sp, colorGroups, null, null, r.side, totalSpaces);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(16, maxAnisotropy);

    const topMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: tex,
      emissiveIntensity: 0.24,
      roughness: 0.62,
      metalness: 0.0,
    });
    const geo = new THREE.BoxGeometry(texW, 0.12, texH);
    const mesh = new THREE.Mesh(geo, [
      tileSideMat, tileSideMat,
      topMat, tileSideMat,
      tileSideMat, tileSideMat,
    ]);
    mesh.position.set(center.x, 0.47, center.z);
    mesh.rotation.y = r.rot;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    mesh.userData.spaceId = sp.id;
    group.add(mesh);

    // REAL 3D RAISED COLOR CURB along inward edge of every city property!
    if (sp.type === 'property' && sp.group) {
      const grp = colorGroups[sp.group];
      const curbMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(grp ? grp.color : '#888'),
        roughness: 0.28,
        clearcoat: 0.7,
      });
      const curb = new THREE.Mesh(new THREE.BoxGeometry(texW * 0.92, 0.09, 0.24), curbMat);
      const inwardOffset = isDuel ? 1.38 : 1.15;
      curb.position.set(
        center.x + (r.side === 'tl' ? inwardOffset : r.side === 'br' ? -inwardOffset : 0),
        0.56,
        center.z + (r.side === 'bl' ? -inwardOffset : r.side === 'tr' ? inwardOffset : 0),
      );
      curb.rotation.y = r.rot;
      curb.castShadow = true;
      curb.receiveShadow = true;
      group.add(curb);
    }

    // 3D Micro-Props along the outer edge of special tiles (never covers text!)
    const outerDist = isDuel ? 1.44 : 1.24;
    const outerX = center.x + (r.side === 'tl' ? -outerDist : r.side === 'br' ? outerDist : 0);
    const outerZ = center.z + (r.side === 'tr' ? -outerDist : r.side === 'bl' ? outerDist : 0);

    if (sp.type === 'community') {
      const coin = cloneModel('coin-gold', 0.34);
      if (coin) {
        coin.position.set(outerX, 0.6, outerZ);
        group.add(coin);
        specialSpinners.push({ mesh: coin, baseY: 0.6, speed: 2.2, phase: sp.id });
      }
    } else if (sp.type === 'chance' || sp.type === 'mystery') {
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18),
        new THREE.MeshStandardMaterial({
          color: sp.type === 'mystery' ? 0x34d399 : 0xfacc15,
          emissive: sp.type === 'mystery' ? 0x059669 : 0xf59e0b,
          emissiveIntensity: 0.85, metalness: 0.8, roughness: 0.18,
        }),
      );
      gem.position.set(outerX, 0.78, outerZ);
      group.add(gem);
      specialSpinners.push({ mesh: gem, baseY: 0.78, speed: 2.6, phase: sp.id });
    } else if (sp.type === 'sabotage_draw' || sp.type === 'sabotage_shop') {
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22),
        new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x7c3aed, emissiveIntensity: 1.0, roughness: 0.2 }),
      );
      orb.position.set(outerX, 0.82, outerZ);
      group.add(orb);
      specialSpinners.push({ mesh: orb, baseY: 0.82, speed: 2.4, phase: sp.id });
    } else if (sp.type === 'utility') {
      const orbCol = sp.id === 12 ? 0xfbbf24 : 0x38bdf8;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 12, 10),
        new THREE.MeshStandardMaterial({ color: orbCol, emissive: orbCol, emissiveIntensity: 0.9, roughness: 0.2 }),
      );
      orb.position.set(outerX, 0.72, outerZ);
      group.add(orb);
      specialSpinners.push({ mesh: orb, baseY: 0.72, speed: 1.8, phase: sp.id });
    } else if (sp.type === 'railroad') {
      const lamp = cloneModel('lantern', 0.42);
      if (lamp) {
        lamp.position.set(outerX, 0.52, outerZ);
        group.add(lamp);
      }
    }

    // Owner glowing highlight frame underneath tile edge
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(texW + 0.09, 0.06, texH + 0.09),
      new THREE.MeshStandardMaterial({
        color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.55, transparent: true, opacity: 0,
      }),
    );
    frame.position.set(center.x, 0.43, center.z);
    frame.rotation.y = r.rot;
    group.add(frame);

    // 3D Owner marker gem on the outer corner edge of purchased tiles
    const ownerGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.2 }),
    );
    ownerGem.visible = false;
    ownerGem.position.set(outerX, 0.88, outerZ);
    group.add(ownerGem);

    tileMeshes.push(mesh);
    tileRecords[sp.id] = {
      sp, r, mesh, topMat, tex, frame, frameMat: frame.material, ownerGem,
      baseY: 0.47, lastKey: '',
    };
  });

  // --- UPRIGHT Studio-Illustrated Vietnam Map Centerpiece + 3D Landmarks ---
  const mapSize = (GRID_UNITS - cornerU * 2) * UNIT_TO_WORLD + 0.08;
  const rawMapTex = getTexture('vietnam-map');
  const uprightMapTex = createUprightVietnamMapTexture(rawMapTex, maxAnisotropy);
  const mapMat = uprightMapTex
    ? new THREE.MeshStandardMaterial({ map: uprightMapTex, roughness: 0.56, metalness: 0.04 })
    : new THREE.MeshStandardMaterial({ color: 0x52b0d8, roughness: 0.6 });

  const mapMesh = new THREE.Mesh(new THREE.PlaneGeometry(mapSize, mapSize), mapMat);
  mapMesh.rotation.x = -Math.PI / 2;
  mapMesh.position.y = 0.49;
  mapMesh.receiveShadow = true;
  group.add(mapMesh);

  const shimmerMat = createWaterShimmerShader();
  const shimmerMesh = new THREE.Mesh(new THREE.PlaneGeometry(mapSize, mapSize), shimmerMat);
  shimmerMesh.rotation.x = -Math.PI / 2;
  shimmerMesh.position.y = 0.505;
  group.add(shimmerMesh);

  const mini = buildVietnamMiniLandmarks();
  group.add(mini.group);

  // Real Kenney 3D wooden boats bobbing on Biển Đông
  const boats = [];
  [[2.4, -3.2, 0.45], [4.9, -0.6, -0.6], [4.6, 2.8, 1.0]].forEach(([bx, bz, rot], idx) => {
    const boat = cloneModel('boat', 0.5);
    if (boat) {
      boat.position.set(bx, 0.51, bz);
      boat.rotation.y = rot;
      group.add(boat);
      boats.push({ mesh: boat, baseY: 0.51, phase: idx * 2.1 });
    }
  });

  // Real Kenney 3D sovereignty flags + crisp labels for Hoàng Sa & Trường Sa
  const hsFlag = cloneModel('flag', 0.95);
  if (hsFlag) { hsFlag.position.set(2.9, 0.5, -2.5); group.add(hsFlag); }
  const tsFlag = cloneModel('flag', 0.95);
  if (tsFlag) { tsFlag.position.set(4.5, 0.5, 0.4); group.add(tsFlag); }

  const hsLbl = makeMapLabelSprite('Hoàng Sa', 2.25);
  hsLbl.position.set(2.9, 1.65, -2.5);
  group.add(hsLbl);

  const tsLbl = makeMapLabelSprite('Trường Sa', 2.3);
  tsLbl.position.set(4.8, 1.65, 0.8);
  group.add(tsLbl);

  const bdLbl = makeMapLabelSprite('Biển Đông', 2.9, '#ffffff', 'rgba(8, 58, 94, 0.72)');
  bdLbl.position.set(2.5, 1.08, -1.6);
  group.add(bdLbl);

  // --- Rich Festive 3D Diorama Ring around the Board ---
  const ringSpots = [
    [-14.2, -11.5], [-14.8, -6.5], [-14.2, 6.2], [-13.8, 12.2],
    [-9.5, -14.2], [-3.5, -14.8], [3.5, -14.8], [9.5, -14.2],
    [14.2, -11.5], [14.8, -5.5], [14.5, 6.5], [13.5, 12.0],
    [-9.8, 14.2], [-4.0, 14.8], [4.0, 14.8], [9.8, 14.2],
  ];
  ringSpots.forEach(([tx, tz], i) => {
    const t = cloneModel('tree-festive', 2.3 + (i % 3) * 0.45);
    if (t) {
      t.position.set(tx, -0.02, tz);
      t.rotation.y = (i * 1.1) % (Math.PI * 2);
      group.add(t);
    }
  });

  [[-12.2, -13.5, 0.6], [12.2, -13.5, -0.6]].forEach(([cx, cz, rot]) => {
    const cab = cloneModel('cabin-snow', 2.15);
    if (cab) { cab.position.set(cx, -0.02, cz); cab.rotation.y = rot; group.add(cab); }
  });
  [[-12.6, 8.8, 0.8], [12.8, -8.5, -0.9]].forEach(([sx, sz, rot]) => {
    const sm = cloneModel('snowman', 1.38);
    if (sm) { sm.position.set(sx, -0.02, sz); sm.rotation.y = rot; group.add(sm); }
  });

  const bulbGeo = new THREE.SphereGeometry(0.15, 10, 8);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3bf, emissive: 0xffc940, emissiveIntensity: 1.35, roughness: 0.25,
  });
  for (let i = 0; i < 40; i += 1) {
    const a = (i / 40) * Math.PI * 2;
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(Math.cos(a) * 19.2, 0.35 + Math.abs(Math.sin(a * 8)) * 0.22, Math.sin(a) * 19.2);
    group.add(bulb);
  }

  let hoveredId = null;
  let previewId = null;

  function updateProperties(properties = {}, players = []) {
    Object.entries(properties).forEach(([sidStr, prop]) => {
      const id = Number(sidStr);
      const rec = tileRecords[id];
      if (!rec) return;
      const owner = prop.ownerId ? players.find((p) => p.id === prop.ownerId) : null;
      const ownerColor = owner ? owner.color : null;
      const key = `${ownerColor || ''}|${prop.mortgaged ? 1 : 0}|${prop.isTrap ? 1 : 0}`;
      if (rec.lastKey === key) return;
      rec.lastKey = key;

      if (ownerColor) {
        rec.frameMat.color.set(ownerColor);
        rec.frameMat.emissive.set(ownerColor);
        rec.frameMat.opacity = 0.9;
        rec.ownerGem.visible = true;
        rec.ownerGem.material.color.set(ownerColor);
        rec.ownerGem.material.emissive.set(ownerColor);
      } else {
        rec.frameMat.opacity = 0;
        rec.ownerGem.visible = false;
      }

      const newCanvas = drawTileCanvas(rec.sp, colorGroups, prop, ownerColor, rec.r.side, totalSpaces);
      rec.tex.image = newCanvas;
      rec.tex.needsUpdate = true;
    });
  }

  function setHover(spaceId) {
    hoveredId = spaceId;
  }

  function setPreview(spaceId) {
    previewId = spaceId;
  }

  function updateFrame(time, dt) {
    shimmerMat.uniforms.uTime.value = time;

    boats.forEach((b) => {
      b.mesh.position.y = b.baseY + Math.sin(time * 2.0 + b.phase) * 0.035;
      b.mesh.rotation.z = Math.sin(time * 1.6 + b.phase) * 0.06;
    });

    specialSpinners.forEach((s) => {
      s.mesh.rotation.y += dt * s.speed;
      s.mesh.position.y = s.baseY + Math.sin(time * 2.5 + s.phase) * 0.06;
    });

    mini.lighthousePivot.rotation.y += dt * 1.35;

    const pa = time * 0.36;
    const px = Math.cos(pa) * 4.4;
    const pz = Math.sin(pa) * 4.8;
    mini.plane.position.set(px, 3.8 + Math.sin(time * 1.5) * 0.12, pz);
    const nx = Math.cos(pa + 0.05) * 4.4;
    const nz = Math.sin(pa + 0.05) * 4.8;
    mini.plane.rotation.y = Math.atan2(nx - px, nz - pz);
    mini.plane.rotation.z = 0.22;

    mini.clouds.forEach((cl) => {
      cl.mesh.position.x = cl.baseX + Math.sin(time * 0.22 + cl.phase) * 0.45;
      cl.mesh.position.z = cl.baseZ + Math.cos(time * 0.18 + cl.phase) * 0.35;
    });

    const smoothT = 1 - Math.exp(-14 * dt);
    tileRecords.forEach((rec, id) => {
      const targetY = (id === hoveredId || id === previewId) ? rec.baseY + 0.22 : rec.baseY;
      rec.mesh.position.y += (targetY - rec.mesh.position.y) * smoothT;
      if (rec.ownerGem.visible) {
        rec.ownerGem.rotation.y += dt * 2.1;
      }
    });
  }

  function getSpaceWorldPos(spaceId) {
    const r = getSpaceRect(spaceId, totalSpaces);
    const pt = gridToWorld(r.u + r.w * 0.5, r.v + r.h * 0.5);
    return new THREE.Vector3(pt.x, 0.55, pt.z);
  }

  return {
    group,
    tileMeshes,
    updateProperties,
    setHover,
    setPreview,
    updateFrame,
    getSpaceWorldPos,
    getSpaceRect: (id) => getSpaceRect(id, totalSpaces),
    gridToWorld,
  };
}
