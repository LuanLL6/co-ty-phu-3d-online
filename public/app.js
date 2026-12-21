import { MonopolyScene3D } from './scene3d/scene3d.js';
import { DuelUI } from './duelUI.js';

const STORAGE_KEY = 'cotyphu_vn_session_v1';
const CORNER_SLOTS = ['corner-tl', 'corner-tr', 'corner-bl', 'corner-br'];

let ws = null;
let classicBoard = [];
let classicColorGroups = {};
let duelBoard = [];
let duelColorGroups = {};
let duelMeta = {};
let board = [];
let colorGroups = {};
let tokens = [];
let selectedToken = 'non-la';
let selectedMode = 'classic';
let duelUI = null;

let myPlayerId = null;
let myRoomCode = null;
let myPlayerToken = null;
let roomMeta = null;
let gameState = null;
let chatList = [];

let lastEventId = 0;
let lastSeenChatCount = 0;
let unreadChat = 0;
let reduceMotion = false;
let auctionTickTimer = null;
let matchStartTs = null;
let matchTimerInterval = null;
let confettiParticles = [];
let confettiRaf = null;
let scene3d = null;

const $ = (id) => document.getElementById(id);

function fmt(amountK) {
  const sign = amountK < 0 ? '-' : '';
  const abs = Math.abs(Math.round(amountK));
  if (abs === 0) return '0K';
  if (abs >= 1000) {
    const tr = abs / 1000;
    const str = Number.isInteger(tr)
      ? `${tr}`
      : tr.toFixed(2).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
    return `${sign}${str}tr`;
  }
  return `${sign}${abs}K`;
}

function showToast(msg, kind = 'info') {
  const container = $('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function send(msg) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function saveSession() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      name: $('player-name').value.trim(),
      token: selectedToken,
      roomCode: myRoomCode,
      playerToken: myPlayerToken,
    }));
  } catch {}
}

function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function switchScreen(name) {
  $('lobby-screen').classList.toggle('hidden', name !== 'lobby');
  $('waiting-screen').classList.toggle('hidden', name !== 'waiting');
  $('game-screen').classList.toggle('hidden', name !== 'game');
  if (name === 'game') {
    ensureScene3D();
    requestAnimationFrame(() => scene3d?.resize());
    startMatchTimer();
  } else {
    stopMatchTimer();
  }
}

function startMatchTimer() {
  if (!matchStartTs) matchStartTs = Date.now();
  if (matchTimerInterval) return;
  const tick = () => {
    const sec = Math.max(0, Math.floor((Date.now() - matchStartTs) / 1000));
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    const el = $('match-timer');
    if (el) el.textContent = `${mm}:${ss}`;
  };
  tick();
  matchTimerInterval = setInterval(tick, 1000);
}

function stopMatchTimer() {
  matchStartTs = null;
  if (matchTimerInterval) {
    clearInterval(matchTimerInterval);
    matchTimerInterval = null;
  }
}

let lastHoveredSpaceId = null;

function handleTileHover(spaceId, clientX, clientY) {
  const tip = $('tile-tooltip');
  if (!tip) return;
  if (spaceId === null || !board[spaceId]) {
    tip.classList.add('hidden');
    lastHoveredSpaceId = null;
    return;
  }
  const x = Math.min(window.innerWidth - 175, clientX + 14);
  const y = Math.min(window.innerHeight - 95, Math.max(12, clientY - 12));
  tip.style.transform = `translate3d(${x}px, ${y}px, 0)`;

  if (lastHoveredSpaceId !== spaceId) {
    lastHoveredSpaceId = spaceId;
    const sp = board[spaceId];
    const prop = gameState?.properties?.[spaceId];
    const owner = prop?.ownerId ? gameState.players.find((p) => p.id === prop.ownerId) : null;
    const grp = sp.group ? colorGroups[sp.group] : null;
    const barColor = grp ? grp.color : sp.type === 'railroad' ? '#334155' : sp.type === 'utility' ? '#0284c7' : '#d97706';

    let meta = '';
    if (sp.price) {
      const rentTxt = sp.type === 'property' ? ` · Thuê: ${fmt(sp.rent[prop?.houses || 0])}` : '';
      meta = `Giá: ${fmt(sp.price)}${rentTxt}`;
    } else if (sp.amount) {
      meta = `Thuế: ${fmt(sp.amount)}`;
    } else {
      meta = sp.type === 'go' ? 'Qua nhận +2tr' : sp.type === 'chance' ? 'Rút thẻ Cơ Hội' : sp.type === 'community' ? 'Rút thẻ Khí Vận' : 'Ô đặc biệt';
    }
    const houseTxt = prop?.houses === 5 ? ' · 🏨 KS' : prop?.houses > 0 ? ` · 🏠×${prop.houses}` : '';
    const mortTxt = prop?.mortgaged ? ' · THẾ CHẤP' : '';
    tip.innerHTML = `
      <div class="tt-bar" style="background:${barColor}"></div>
      <div class="tt-name">${escapeHtml(sp.name)}</div>
      <div class="tt-meta">${meta}</div>
      ${owner ? `<div class="tt-owner">Chủ: ${owner.emoji} ${escapeHtml(owner.name)}${houseTxt}${mortTxt}</div>` : (sp.price ? '<div class="tt-owner">Chưa có chủ — bấm xem Sổ Đỏ</div>' : '')}
    `;
  }
  tip.classList.remove('hidden');
}

function ensureScene3D() {
  if (scene3d) return;
  const canvas = $('board-canvas');
  if (!canvas) return;
  scene3d = new MonopolyScene3D(canvas, {
    onTileClick: (spaceId) => openDeedModal(spaceId),
    onTileHover: handleTileHover,
  });
  if (board.length > 0) scene3d.setMetadata(board, colorGroups, roomMeta?.mode || 'classic');
  if (gameState) {
    scene3d.setState(gameState);
    if (gameState.lastDice) scene3d.setDiceFaces(gameState.lastDice[0], gameState.lastDice[1]);
  }
  scene3d.setReduceMotion(reduceMotion);
}

function connectWS() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${proto}//${location.host}`);

  ws.addEventListener('open', () => {
    // Auto-rejoin active room after brief Wi-Fi/4G drop
    if (myRoomCode && myPlayerToken) {
      const saved = loadSession();
      send({
        type: 'join_room',
        roomCode: myRoomCode,
        name: saved.name || getPlayerName(),
        token: selectedToken,
        playerToken: myPlayerToken,
      });
      return;
    }
    const urlRoom = new URLSearchParams(location.search).get('room');
    if (urlRoom) {
      const code = urlRoom.toUpperCase();
      $('join-code').value = code;
      showToast(`Đã nhận mã phòng ${code} — nhập tên rồi bấm Vào phòng!`, 'info');
    }
    refreshRooms();
  });

  ws.addEventListener('message', (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    handleServerMessage(msg);
  });

  ws.addEventListener('close', () => {
    setTimeout(() => {
      if (!ws || ws.readyState === WebSocket.CLOSED) connectWS();
    }, 2000);
  });
}

function handleServerMessage(msg) {
  switch (msg.type) {
    case 'welcome':
      classicBoard = msg.board || [];
      classicColorGroups = msg.colorGroups || {};
      duelBoard = msg.duelBoard || [];
      duelColorGroups = msg.duelColorGroups || {};
      duelMeta = msg.duelMeta || {};
      board = classicBoard;
      colorGroups = classicColorGroups;
      tokens = msg.tokens;
      renderTokenPicker();
      scene3d?.setMetadata(board, colorGroups, 'classic');
      break;

    case 'joined':
      myRoomCode = msg.roomCode;
      myPlayerId = msg.playerId;
      myPlayerToken = msg.playerToken;
      lastEventId = 0;
      lastSeenChatCount = 0;
      unreadChat = 0;
      saveSession();
      history.replaceState(null, '', `?room=${encodeURIComponent(myRoomCode)}`);
      break;

    case 'left':
      myRoomCode = null;
      myPlayerId = null;
      roomMeta = null;
      gameState = null;
      lastEventId = 0;
      hideModal('auction-modal');
      hideModal('gameover-modal');
      $('assets-drawer').classList.add('hidden');
      $('chat-drawer').classList.add('hidden');
      history.replaceState(null, '', location.pathname);
      switchScreen('lobby');
      refreshRooms();
      break;

    case 'room_state': {
      roomMeta = msg.room;
      gameState = msg.state;
      chatList = msg.chat || [];
      const isDuel = roomMeta?.mode === 'duel20';
      if (isDuel && duelBoard.length > 0) {
        board = duelBoard;
        colorGroups = duelColorGroups;
      } else if (!isDuel && classicBoard.length > 0) {
        board = classicBoard;
        colorGroups = classicColorGroups;
      }
      scene3d?.setMetadata(board, colorGroups, roomMeta?.mode || 'classic');
      onStateUpdate();
      break;
    }

    case 'emote':
      showEmoteOnPlayer(msg.playerId, msg.emoji);
      break;

    case 'error':
      showToast(msg.message || 'Có lỗi xảy ra.', 'error');
      break;

    default:
      break;
  }
}

function renderTokenPicker() {
  const wrap = $('token-picker');
  const source = tokens.length > 0
    ? tokens
    : Object.entries(window.ChibiAssets?.DEFS || {}).map(([id, def]) => ({ id, label: def.name }));
  wrap.innerHTML = '';
  source.forEach((t) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `token-opt ${t.id === selectedToken ? 'selected' : ''}`;
    const svg = window.ChibiAssets ? window.ChibiAssets.getChibiSvg(t.id) : t.emoji;
    const label = window.ChibiAssets?.DEFS?.[t.id]?.name || t.label;
    btn.innerHTML = `${svg}<span class="t-label">${label}</span>`;
    btn.addEventListener('click', () => {
      selectedToken = t.id;
      wrap.querySelectorAll('.token-opt').forEach((el) => el.classList.remove('selected'));
      btn.classList.add('selected');
      saveSession();
    });
    wrap.appendChild(btn);
  });
}

async function refreshRooms() {
  const listEl = $('room-list');
  try {
    const res = await fetch('/api/rooms');
    const data = await res.json();
    if (!data.rooms || data.rooms.length === 0) {
      listEl.innerHTML = '<div class="empty-state">Chưa có phòng công khai nào. Hãy tạo phòng mới!</div>';
      return;
    }
    listEl.innerHTML = '';
    data.rooms.forEach((r) => {
      const div = document.createElement('div');
      div.className = 'room-item';
      div.innerHTML = `
        <div class="room-item-info">
          <strong>${r.mode === 'duel20' ? '🧠 Đấu Trí' : '🎲 Kinh Điển'} · ${r.code} · ${escapeHtml(r.hostName)}</strong>
          <small>${r.playerCount}/${r.maxPlayers} người · Vốn ${fmt(r.startingCash)}</small>
        </div>
        <button class="btn btn-plum btn-sm">Vào</button>
      `;
      div.querySelector('button').addEventListener('click', () => joinRoom(r.code));
      listEl.appendChild(div);
    });
  } catch {
    listEl.innerHTML = '<div class="empty-state">Không tải được danh sách phòng.</div>';
  }
}

function getPlayerName() {
  return ($('player-name').value || '').trim() || `Tỷ Phú ${Math.floor(Math.random() * 90 + 10)}`;
}

function createRoom() {
  const name = getPlayerName();
  $('player-name').value = name;
  saveSession();
  const isDuel = selectedMode === 'duel20';
  send({
    type: 'create_room',
    mode: selectedMode,
    name,
    token: selectedToken,
    isPublic: $('setting-public').checked,
    settings: isDuel
      ? {
          startingCash: Number($('setting-duel-cash').value),
          maxRounds: Number($('setting-duel-rounds').value),
          botSpeed: Number($('setting-bot-speed').value),
        }
      : {
          startingCash: Number($('setting-cash').value),
          auctionsEnabled: $('setting-auction').checked,
          freeParkingJackpot: $('setting-jackpot').checked,
          botSpeed: Number($('setting-bot-speed').value),
        },
  });
}

function joinRoom(codeInput) {
  const code = (codeInput || $('join-code').value || '').trim().toUpperCase();
  if (code.length < 4) return showToast('Vui lòng nhập mã phòng hợp lệ.', 'error');
  const name = getPlayerName();
  $('player-name').value = name;
  saveSession();
  const saved = loadSession();
  send({
    type: 'join_room',
    roomCode: code,
    name,
    token: selectedToken,
    playerToken: saved.roomCode === code ? saved.playerToken : undefined,
  });
}

function copyInviteLink() {
  if (!myRoomCode) return;
  const url = `${location.origin}${location.pathname}?room=${myRoomCode}`;
  navigator.clipboard?.writeText(url).then(
    () => showToast(`Đã chép link mời phòng ${myRoomCode}!`, 'success'),
    () => showToast(`Mã phòng: ${myRoomCode}`, 'info'),
  );
}

function onStateUpdate() {
  if (!gameState) return;
  if (gameState.phase === 'LOBBY') {
    duelUI?.hideAll();
    switchScreen('waiting');
    renderWaitingRoom();
    return;
  }

  switchScreen('game');
  scene3d?.setState(gameState);
  renderTopPills();
  renderCornerHUDs();
  const isDuel = gameState.mode === 'duel20';
  $('btn-open-trade').classList.toggle('hidden', isDuel);
  updateHelpContent(isDuel);
  if (isDuel) {
    duelUI?.render(gameState);
  } else {
    duelUI?.hideAll();
    renderActionBar();
  }
  renderMyProperties();
  renderPendingTrades();
  renderLogsAndChat();
  updateDockBadges();
  processNewEvents();
  if (!isDuel) renderAuctionModal();
  else hideModal('auction-modal');
  renderGameOverModal();
}

function updateHelpContent(isDuel) {
  const titleEl = $('help-title');
  const listEl = $('help-list');
  if (!titleEl || !listEl) return;
  if (isDuel) {
    titleEl.textContent = 'Luật chơi Đấu Trí 1v1 (20 ô)';
    listEl.innerHTML = `
      <li><strong>1. Bài Số Đấu Trí (1–6):</strong> Hai người chọn bài úp mặt và lật cùng lúc (hồi bộ sau 5/6 lá). Trùng số → <strong>Đụng đầu đổi vị trí!</strong></li>
      <li><strong>2. Nhà Thật / Nhà Bẫy:</strong> Nhà Bẫy rẻ hơn nhưng bên ngoài giống hệt nhà thật (tối đa 3 bẫy): Hút 35% tiền, Sút về Xuất Phát, hoặc Khóa lá lớn nhất.</li>
      <li><strong>3. Thuế Bắt Bài Mù (5s):</strong> Đoán trúng mức thuế chủ đất chọn → <strong>Miễn phí &amp; hạ 1 cấp nhà chủ</strong>. Đoán trượt → trả <strong>1,5x</strong>.</li>
      <li><strong>4. Skill Check 2 giây:</strong> Dùng thẻ phá hoại (Phá nhà, Bom, Cướp đất) và bấm <strong>Space</strong> trúng vùng xanh — trượt sẽ bị phản đòn!</li>
      <li><strong>Thắng cuộc:</strong> Đối thủ phá sản, hoặc tổng tài sản cao nhất khi hết số vòng đấu.</li>
    `;
  } else {
    titleEl.textContent = 'Luật chơi Cờ Tỷ Phú Việt Nam 3D (40 ô)';
    listEl.innerHTML = `
      <li><strong>Điều khiển 3D:</strong> Kéo chuột để xoay bàn cờ 360°, lăn chuột để zoom. Bấm <strong>🎥</strong> để đổi góc nhìn nhanh.</li>
      <li><strong>Qua ô XUẤT PHÁT:</strong> Nhận lương 2tr VNĐ.</li>
      <li><strong>Tung đôi:</strong> Đi thêm lượt; 3 đôi liên tiếp → Vào Tù.</li>
      <li><strong>Bộ màu (Monopoly):</strong> Đủ bộ màu → thuê đất trống <strong>x2</strong> và xây Nhà / Khách Sạn 3D.</li>
      <li><strong>Đấu giá:</strong> Không mua đất trống → cả bàn đấu giá trực tiếp (12 giây).</li>
      <li><strong>Sổ Đỏ:</strong> Bấm trực tiếp vào bất kỳ ô đất 3D nào để xem thông tin chi tiết.</li>
    `;
  }
}

function renderWaitingRoom() {
  $('wait-room-code').textContent = roomMeta.code;
  const slots = $('waiting-slots');
  slots.innerHTML = '';
  const isHost = roomMeta.hostId === myPlayerId;

  const isDuel = roomMeta?.mode === 'duel20';
  const maxP = isDuel ? 2 : 4;
  for (let i = 0; i < maxP; i += 1) {
    const p = gameState.players[i];
    const div = document.createElement('div');
    if (p) {
      const chibi = window.ChibiAssets ? window.ChibiAssets.getChibiSvg(p.token) : p.emoji;
      div.className = 'slot-card';
      div.innerHTML = `
        <div class="slot-left">
          <div class="slot-avatar">${chibi}</div>
          <div>
            <div class="slot-name">${escapeHtml(p.name)}</div>
            <div class="slot-tag">${p.id === roomMeta.hostId ? '👑 Chủ phòng' : p.isBot ? '🤖 Bot AI' : 'Người chơi'}</div>
          </div>
        </div>
        ${isHost && p.isBot ? `<button class="btn btn-ghost btn-sm" data-rm="${p.id}">Xoá</button>` : ''}
      `;
      const rmBtn = div.querySelector('[data-rm]');
      if (rmBtn) rmBtn.addEventListener('click', () => send({ type: 'remove_bot', botId: p.id }));
    } else {
      div.className = 'slot-card empty';
      div.textContent = `Chỗ trống #${i + 1}`;
    }
    slots.appendChild(div);
  }

  const s = gameState.settings;
  $('waiting-settings-summary').innerHTML = isDuel
    ? `
      <span class="chip">🧠 Chế độ: Đấu Trí 1v1 (20 ô)</span>
      <span class="chip">💰 Vốn: ${fmt(s.startingCash)}</span>
      <span class="chip">🔁 Số vòng: ${s.maxRounds}</span>
      <span class="chip">🤖 Bot: x${s.botSpeed}</span>
    `
    : `
      <span class="chip">💰 Vốn: ${fmt(s.startingCash)}</span>
      <span class="chip">🔨 Đấu giá: ${s.auctionsEnabled ? 'Bật' : 'Tắt'}</span>
      <span class="chip">🎊 Hũ Lễ Hội: ${s.freeParkingJackpot ? 'Bật' : 'Tắt'}</span>
      <span class="chip">🤖 Bot: x${s.botSpeed}</span>
    `;

  $('btn-add-bot').disabled = !isHost || gameState.players.length >= maxP;
  $('btn-start-game').disabled = !isHost || gameState.players.length < 2;
  $('waiting-hint').textContent = isHost
    ? (gameState.players.length < 2 ? (isDuel ? 'Thêm 1 Bot AI hoặc gửi mã phòng cho bạn để Đấu Trí 1v1!' : 'Thêm Bot AI (tối đa 4 người!) hoặc chờ bạn bè vào để bắt đầu.') : 'Sẵn sàng! Nhấn Bắt Đầu Ván Đấu 3D.')
    : 'Đang chờ chủ phòng bắt đầu ván đấu...';
}

function renderTopPills() {
  const isDuel = gameState.mode === 'duel20';
  $('game-room-code').textContent = roomMeta.code;
  $('turn-badge').textContent = isDuel
    ? `Vòng ${gameState.turnNumber}/${gameState.maxRounds || 16}`
    : `Vòng ${gameState.turnNumber}`;
  $('bank-houses').textContent = gameState.bankHouses;
  $('bank-hotels').textContent = gameState.bankHotels;

  const showJackpot = !isDuel && gameState.settings.freeParkingJackpot;
  $('jackpot-box').classList.toggle('hidden', !showJackpot);
  $('jackpot-amount').textContent = fmt(gameState.freeParkingPot);

  if (isDuel) {
    $('turn-pill-avatar').textContent = '🧠';
    const phaseMap = {
      CHOOSE_CARD: 'Chọn bài số 1–6',
      BUY_OR_BUILD: 'Xây Nhà Thật / Bẫy',
      BLIND_TAX: 'Thuế Bắt Bài Mù!',
      SKILL_CHECK: 'Skill Check 2s!',
      GAME_OVER: 'Trận đấu kết thúc!',
    };
    $('turn-pill-text').textContent = phaseMap[gameState.phase] || 'Đấu Trí 1v1';
    return;
  }

  const cur = gameState.players.find((p) => p.id === gameState.currentPlayerId);
  $('turn-pill-avatar').textContent = cur?.emoji || '🎲';
  $('turn-pill-text').textContent = gameState.phase === 'GAME_OVER'
    ? 'Ván đấu kết thúc!'
    : cur?.id === myPlayerId
      ? 'Lượt của bạn'
      : `${cur?.name || '...'} tới lượt`;
}

function renderCornerHUDs() {
  CORNER_SLOTS.forEach((slotId, idx) => {
    const el = $(slotId);
    const p = gameState.players[idx];
    if (!p) {
      el.innerHTML = '';
      el.className = `corner-hud ${slotId} empty`;
      return;
    }
    const isActive = p.id === gameState.currentPlayerId && !p.bankrupt;
    const isMe = p.id === myPlayerId;
    const ownedProps = Object.values(gameState.properties).filter((pr) => pr.ownerId === p.id);
    const houseCount = ownedProps.reduce((sum, pr) => sum + (pr.houses || 0), 0);

    el.className = `corner-hud ${slotId} ${isActive ? 'active' : ''} ${p.bankrupt ? 'bankrupt' : ''}`;
    el.dataset.playerId = p.id;

    const chibiSvg = window.ChibiAssets ? window.ChibiAssets.getChibiSvg(p.token) : p.emoji;
    const goldSvg = window.ChibiAssets ? window.ChibiAssets.getGoldStackSvg(p.bankrupt ? 0 : p.cash) : '';

    const isDuel = gameState.mode === 'duel20';
    const subTxt = isDuel
      ? `${ownedProps.length} đất · ${p.handCount ?? 6} lá · 💣×${p.sabotageCount ?? 0}${p.moveLocked ? ' · ✓' : ''}`
      : `${ownedProps.length} đất · ${houseCount} nhà${p.jailCards > 0 ? ` · 🎫×${p.jailCards}` : ''}`;

    el.innerHTML = `
      <div class="ch-info">
        <div class="ch-name-row">
          <span class="ch-dot" style="background:${p.color}"></span>
          <span>${escapeHtml(p.name)}</span>
          ${isMe ? '<span class="ch-tag">Bạn</span>' : ''}
          ${p.isBot ? '<span class="ch-tag ai">AI</span>' : ''}
          ${p.inJail ? '<span class="ch-tag jail">Tù</span>' : ''}
        </div>
        <div class="ch-cash">${p.bankrupt ? 'Phá sản' : fmt(p.cash)}</div>
        <div class="ch-sub">${subTxt}</div>
      </div>
      <div class="ch-stage">
        <div class="ch-chibi">${chibiSvg}</div>
        <div class="ch-gold">${goldSvg}</div>
      </div>
    `;
  });
}

function processNewEvents() {
  const events = gameState.recentEvents || [];
  if (lastEventId === 0) {
    lastEventId = gameState.eventSeq || 0;
    return;
  }
  const fresh = events.filter((e) => e.id > lastEventId);
  if (gameState.mode === 'duel20') duelUI?.handleEvents(fresh);
  fresh.forEach((ev) => {
    lastEventId = Math.max(lastEventId, ev.id);
    if (ev.type === 'DICE_ROLLED') {
      window.soundFX.dice();
      scene3d?.rollDice(ev.dice[0], ev.dice[1], () => window.soundFX.bounce());
    } else if (ev.type === 'MOVED') {
      scene3d?.animateMove(ev.playerId, ev.from, ev.to, ev.steps);
      if (!reduceMotion) {
        const steps = Math.min(ev.steps, 12);
        for (let i = 0; i < steps; i += 1) {
          setTimeout(() => window.soundFX.hop(), i * 160);
        }
      }
    } else if (ev.type === 'DUEL_COLLISION_SWAP') {
      scene3d?.animateSwap(ev.swaps);
    } else if (ev.type === 'DUEL_TRAP_TRIGGERED') {
      scene3d?.playTrapExplosion(ev.spaceId);
    } else if (ev.type === 'MONEY_CHANGE') {
      scene3d?.addMoneyPopup(ev.spaceId, ev.delta);
      if (ev.playerId === myPlayerId) window.soundFX.cash(ev.delta > 0);
    } else if (ev.type === 'BOUGHT') {
      window.soundFX.buy();
      if (scene3d?.boardAPI) scene3d.spawnShockwave(scene3d.boardAPI.getSpaceWorldPos(ev.spaceId), 0x22c55e);
      if (ev.completedMonopoly) launchConfetti();
    } else if (ev.type === 'BUILT') {
      window.soundFX.build();
      if (ev.houses === 5) launchConfetti();
    } else if (ev.type === 'CARD_DRAWN') {
      window.soundFX.card();
      openCardModal(ev.deckType, ev.card, ev.playerId);
    } else if (ev.type === 'JAILED') {
      scene3d?.snapToken(ev.playerId, ev.to);
      window.soundFX.jail();
    } else if (ev.type === 'AUCTION_BID') {
      window.soundFX.bid();
    } else if (ev.type === 'AUCTION_WON') {
      window.soundFX.gavel();
      if (ev.completedMonopoly) launchConfetti();
    } else if (ev.type === 'GAME_OVER') {
      window.soundFX.win();
      launchConfetti();
    }
  });
}

function renderActionBar() {
  const bar = $('action-bar');
  const statusEl = $('status-banner');
  bar.innerHTML = '';

  const cur = gameState.players.find((p) => p.id === gameState.currentPlayerId);
  const isMyTurn = cur && cur.id === myPlayerId;
  const me = gameState.players.find((p) => p.id === myPlayerId);

  const setStatus = (txt) => {
    statusEl.textContent = txt || '';
    statusEl.classList.toggle('hidden', !txt);
  };

  if (gameState.phase === 'GAME_OVER') {
    setStatus('Ván đấu đã kết thúc!');
    return;
  }

  if (gameState.phase === 'DEBT_RESOLUTION' && gameState.debt) {
    const debtor = gameState.players.find((p) => p.id === gameState.debt.playerId);
    if (debtor?.id === myPlayerId) {
      const missing = Math.max(0, gameState.debt.amount - me.cash);
      setStatus(missing > 0 ? `Thiếu ${fmt(missing)} (${gameState.debt.reason})` : 'Đã đủ tiền trả nợ!');
      bar.appendChild(makeBtn(missing > 0 ? 'Mở tài sản' : `Trả nợ ${fmt(gameState.debt.amount)}`, 'btn-plum', () => {
        if (missing > 0) $('assets-drawer').classList.remove('hidden');
        else send({ type: 'resolve_debt' });
      }));
      bar.appendChild(makeBtn('Phá sản', 'btn-danger btn-sm', () => {
        if (confirm('Bạn chắc chắn muốn tuyên bố phá sản?')) send({ type: 'declare_bankruptcy' });
      }));
    } else {
      setStatus(`${debtor?.name || ''} đang xoay tiền trả nợ...`);
    }
    return;
  }

  if (gameState.phase === 'AUCTION' && gameState.auction) {
    const sp = board[gameState.auction.spaceId];
    setStatus(`Đang đấu giá ${sp?.name || ''}...`);
    return;
  }

  if (!isMyTurn) {
    setStatus(`${cur?.name || '...'} đang suy nghĩ...`);
    return;
  }

  if (gameState.phase === 'WAIT_ROLL') {
    setStatus(gameState.consecutiveDoubles > 0 ? 'Tung đôi! Đi thêm lượt nữa' : '');
    if (me.inJail) {
      setStatus(`Đang ở Tù (${me.jailTurns}/3)`);
      bar.appendChild(makeBtn('🎲 Tung đôi ra Tù', 'btn-plum btn-lg', () => send({ type: 'roll_dice' })));
      if (me.cash >= 500) bar.appendChild(makeBtn('💸 Bảo lãnh 500K', 'btn-gold btn-sm', () => send({ type: 'pay_bail' })));
      if (me.jailCards > 0) bar.appendChild(makeBtn('🎫 Dùng Thẻ', 'btn-info btn-sm', () => send({ type: 'use_jail_card' })));
    } else {
      bar.appendChild(makeBtn('🎲 Đổ xúc xắc', 'btn-plum btn-lg', () => send({ type: 'roll_dice' })));
    }
    return;
  }

  if (gameState.phase === 'BUY_OR_AUCTION' && gameState.pendingBuySpaceId !== null) {
    const sp = board[gameState.pendingBuySpaceId];
    setStatus(`${sp.name} · ${fmt(sp.price)}`);
    const buyBtn = makeBtn(`💰 Mua ${fmt(sp.price)}`, 'btn-plum', () => send({ type: 'buy_property' }));
    buyBtn.disabled = me.cash < sp.price;
    bar.appendChild(buyBtn);
    bar.appendChild(makeBtn(gameState.settings.auctionsEnabled ? '🔨 Đấu giá' : 'Bỏ qua', 'btn-gold', () => send({ type: 'decline_property' })));
    return;
  }

  if (gameState.phase === 'TURN_END') {
    setStatus('');
    bar.appendChild(makeBtn('Kết thúc lượt →', 'btn-plum btn-lg', () => send({ type: 'end_turn' })));
  }
}

function makeBtn(label, cls, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `btn ${cls}`;
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function renderMyProperties() {
  const wrap = $('my-properties-list');
  const mine = Object.entries(gameState.properties)
    .filter(([, pr]) => pr.ownerId === myPlayerId)
    .map(([sid, pr]) => ({ sp: board[Number(sid)], pr }))
    .filter((x) => x.sp);

  if (mine.length === 0) {
    wrap.innerHTML = '<div class="empty-state">Bạn chưa sở hữu ô đất nào.</div>';
    return;
  }

  const groups = {};
  mine.forEach((item) => {
    const key = item.sp.group || item.sp.type;
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  });

  wrap.innerHTML = '';
  Object.entries(groups).forEach(([key, items]) => {
    const grpMeta = colorGroups[key];
    const bg = grpMeta ? grpMeta.color : key === 'railroad' ? '#334155' : '#0284c7';
    const fg = grpMeta ? grpMeta.textColor : '#fff';
    const label = grpMeta ? `Nhóm ${grpMeta.name}` : key === 'railroad' ? 'Ga Tàu' : 'Điện / Nước';
    const hasFull = grpMeta && grpMeta.spaces.every((sid) => gameState.properties[sid]?.ownerId === myPlayerId);

    const box = document.createElement('div');
    box.className = 'prop-group-box';
    box.innerHTML = `<div class="prop-group-head" style="background:${bg};color:${fg}"><span>${label}</span><span>${hasFull ? '★ Đủ bộ' : `${items.length}/${grpMeta ? grpMeta.spaces.length : key === 'railroad' ? 4 : 2}`}</span></div>`;

    items.forEach(({ sp, pr }) => {
      const row = document.createElement('div');
      row.className = 'prop-row';
      const houseBadge = pr.houses === 5 ? '🏨' : pr.houses > 0 ? `🏠×${pr.houses}` : '';
      const mortBadge = pr.mortgaged ? ' (TC)' : '';

      row.innerHTML = `<span class="prop-row-name">${sp.shortName || sp.name} ${houseBadge}${mortBadge}</span><div class="prop-row-actions"></div>`;
      row.querySelector('.prop-row-name').addEventListener('click', () => openDeedModal(sp.id));
      const act = row.querySelector('.prop-row-actions');

      if (sp.type === 'property' && hasFull && !pr.mortgaged) {
        const bld = document.createElement('button');
        bld.className = 'mini-act'; bld.textContent = '+🏠'; bld.title = `Xây nhà (${fmt(sp.houseCost)})`;
        bld.addEventListener('click', () => send({ type: 'build_house', spaceId: sp.id }));
        act.appendChild(bld);

        if (pr.houses > 0) {
          const sell = document.createElement('button');
          sell.className = 'mini-act warn'; sell.textContent = '-🏠'; sell.title = `Bán nhà (+${fmt(sp.houseCost / 2)})`;
          sell.addEventListener('click', () => send({ type: 'sell_house', spaceId: sp.id }));
          act.appendChild(sell);
        }
      }

      if (!pr.mortgaged && pr.houses === 0) {
        const m = document.createElement('button');
        m.className = 'mini-act warn'; m.textContent = 'TC'; m.title = `Thế chấp (+${fmt(sp.price / 2)})`;
        m.addEventListener('click', () => send({ type: 'mortgage', spaceId: sp.id }));
        act.appendChild(m);
      } else if (pr.mortgaged) {
        const cost = Math.round((sp.price * 0.55) / 10) * 10;
        const u = document.createElement('button');
        u.className = 'mini-act'; u.textContent = 'Chuộc'; u.title = `Chuộc đất (-${fmt(cost)})`;
        u.addEventListener('click', () => send({ type: 'unmortgage', spaceId: sp.id }));
        act.appendChild(u);
      }
      box.appendChild(row);
    });
    wrap.appendChild(box);
  });
}

function renderPendingTrades() {
  const box = $('pending-trades-box');
  const mine = (gameState.trades || []).filter((t) => t.toId === myPlayerId || t.fromId === myPlayerId);
  if (mine.length === 0) { box.innerHTML = ''; return; }
  box.innerHTML = '';
  mine.forEach((tr) => {
    const from = gameState.players.find((p) => p.id === tr.fromId);
    const to = gameState.players.find((p) => p.id === tr.toId);
    const giveNames = tr.giveProperties.map((s) => board[s]?.shortName).filter(Boolean).join(', ');
    const recvNames = tr.receiveProperties.map((s) => board[s]?.shortName).filter(Boolean).join(', ');
    const isRecipient = tr.toId === myPlayerId;

    const card = document.createElement('div');
    card.className = 'trade-offer-card';
    card.innerHTML = `
      <strong>${isRecipient ? `${escapeHtml(from?.name)} mời giao dịch` : `Đang chờ ${escapeHtml(to?.name)}`}</strong>
      <div>Đưa: ${tr.giveCash ? fmt(tr.giveCash) : ''}${giveNames ? ` ${giveNames}` : ''}</div>
      <div>Nhận: ${tr.receiveCash ? fmt(tr.receiveCash) : ''}${recvNames ? ` ${recvNames}` : ''}</div>
      <div class="to-actions"></div>
    `;
    const actions = card.querySelector('.to-actions');
    if (isRecipient) {
      actions.appendChild(makeBtn('Đồng ý', 'btn-primary btn-sm', () => send({ type: 'respond_trade', tradeId: tr.id, accept: true })));
      actions.appendChild(makeBtn('Từ chối', 'btn-danger btn-sm', () => send({ type: 'respond_trade', tradeId: tr.id, accept: false })));
    } else {
      actions.appendChild(makeBtn('Hủy', 'btn-ghost btn-sm', () => send({ type: 'respond_trade', tradeId: tr.id, accept: false })));
    }
    box.appendChild(card);
  });
}

function renderLogsAndChat() {
  const logEl = $('game-log');
  const items = [];
  (gameState.logs || []).slice(-35).forEach((l) => {
    items.push({ ts: l.ts, html: `<div class="log-entry ${l.kind}">${escapeHtml(l.message)}</div>` });
  });
  chatList.slice(-20).forEach((c) => {
    items.push({
      ts: c.ts,
      html: `<div class="log-entry chat-msg"><strong style="color:${c.color}">${c.emoji} ${escapeHtml(c.name)}:</strong> ${escapeHtml(c.text)}</div>`,
    });
  });
  items.sort((a, b) => a.ts - b.ts);
  logEl.innerHTML = items.map((i) => i.html).join('');
  logEl.scrollTop = logEl.scrollHeight;

  const chatOpen = !$('chat-drawer').classList.contains('hidden');
  if (chatOpen) {
    lastSeenChatCount = chatList.length;
    unreadChat = 0;
  } else if (chatList.length > lastSeenChatCount) {
    unreadChat += chatList.length - lastSeenChatCount;
    lastSeenChatCount = chatList.length;
  }
}

function updateDockBadges() {
  const pendingTradeCount = (gameState.trades || []).filter((t) => t.toId === myPlayerId).length;
  const assetsBadge = $('assets-badge');
  assetsBadge.textContent = pendingTradeCount;
  assetsBadge.classList.toggle('hidden', pendingTradeCount === 0);

  const chatBadge = $('chat-badge');
  chatBadge.textContent = unreadChat;
  chatBadge.classList.toggle('hidden', unreadChat === 0);
}

function showEmoteOnPlayer(playerId, emoji) {
  const card = document.querySelector(`.corner-hud[data-player-id="${playerId}"] .ch-info`);
  if (!card) return;
  const el = document.createElement('div');
  el.className = 'emote-float';
  el.textContent = emoji;
  card.appendChild(el);
  setTimeout(() => el.remove(), 1650);
}

function showModal(id) { $(id).classList.remove('hidden'); }
function hideModal(id) { $(id).classList.add('hidden'); }

function openDeedModal(spaceId) {
  const sp = board[spaceId];
  if (!sp) return;
  const prop = gameState?.properties?.[spaceId];
  const owner = prop?.ownerId ? gameState.players.find((p) => p.id === prop.ownerId) : null;

  if (sp.type !== 'property' && sp.type !== 'railroad' && sp.type !== 'utility') {
    $('deed-content').innerHTML = `
      <div class="deed-banner" style="background:#4d1926;color:#fef3c7">
        <small>Ô ĐẶC BIỆT</small>
        <h3>${sp.name}</h3>
      </div>
      <p style="font-size:13px;text-align:center;color:#5b3f47;margin-top:8px">
        ${sp.type === 'go' ? 'Đi qua hoặc dừng lại nhận lương 2tr VNĐ.' :
          sp.type === 'tax' ? `Nộp thuế ${fmt(sp.amount)} cho Ngân hàng.` :
          sp.type === 'jail' ? 'Thăm tù miễn phí, hoặc ở tù nếu bị bắt.' :
          sp.type === 'go_to_jail' ? 'Di chuyển thẳng vào Nhà Tù, không nhận lương qua XUẤT PHÁT.' :
          sp.type === 'chance' ? 'Rút 1 thẻ Cơ Hội ngẫu nhiên.' :
          sp.type === 'community' ? 'Rút 1 thẻ Khí Vận ngẫu nhiên.' :
          'Ô Lễ Hội — Nghỉ ngơi miễn phí (hoặc nhận hũ nếu bật luật)!'}
      </p>
    `;
    return showModal('deed-modal');
  }

  const grp = sp.group ? colorGroups[sp.group] : null;
  const bg = grp ? grp.color : sp.type === 'railroad' ? '#334155' : '#0284c7';
  const fg = grp ? grp.textColor : '#fff';

  let rowsHtml = '';
  if (sp.type === 'property') {
    rowsHtml = `
      <tr><td>Thuê đất trống</td><td>${fmt(sp.rent[0])}</td></tr>
      <tr><td>Thuê đủ bộ màu (x2)</td><td>${fmt(sp.rent[0] * 2)}</td></tr>
      <tr><td>1 Nhà</td><td>${fmt(sp.rent[1])}</td></tr>
      <tr><td>2 Nhà</td><td>${fmt(sp.rent[2])}</td></tr>
      <tr><td>3 Nhà</td><td>${fmt(sp.rent[3])}</td></tr>
      <tr><td>4 Nhà</td><td>${fmt(sp.rent[4])}</td></tr>
      <tr><td>Khách Sạn</td><td>${fmt(sp.rent[5])}</td></tr>
      <tr><td>Chi phí xây 1 nhà</td><td>${fmt(sp.houseCost)}</td></tr>
    `;
  } else if (sp.type === 'railroad') {
    rowsHtml = `<tr><td>1 Ga</td><td>250K</td></tr><tr><td>2 Ga</td><td>500K</td></tr><tr><td>3 Ga</td><td>1tr</td></tr><tr><td>4 Ga</td><td>2tr</td></tr>`;
  } else {
    rowsHtml = `<tr><td>1 Công ty</td><td>40K × Xúc xắc</td></tr><tr><td>2 Công ty</td><td>100K × Xúc xắc</td></tr>`;
  }

  $('deed-content').innerHTML = `
    <div class="deed-banner" style="background:${bg};color:${fg}">
      <small>SỔ ĐỎ · ${grp ? `NHÓM ${grp.name.toUpperCase()}` : sp.type === 'railroad' ? 'GA TÀU' : 'CÔNG TY'}</small>
      <h3>${sp.name}</h3>
    </div>
    <table class="deed-table">
      <tr><td>Giá mua gốc</td><td>${fmt(sp.price)}</td></tr>
      ${rowsHtml}
      <tr><td>Giá trị thế chấp</td><td>${fmt(Math.floor(sp.price / 2))}</td></tr>
      <tr><td>Chủ sở hữu</td><td>${owner ? `${owner.emoji} ${escapeHtml(owner.name)}` : 'Chưa có chủ'}</td></tr>
    </table>
  `;
  showModal('deed-modal');
}

function openCardModal(deckType, card, playerId) {
  const p = gameState.players.find((pl) => pl.id === playerId);
  if (playerId !== myPlayerId) {
    const deckName = deckType === 'chance' ? 'Cơ Hội' : 'Khí Vận';
    showToast(`${deckType === 'chance' ? '🧧' : '💰'} ${p?.name || 'Đối thủ'} (${deckName}): ${card.text}`, 'info');
    return;
  }
  const badge = $('card-reveal-badge');
  badge.textContent = deckType === 'chance' ? `CƠ HỘI · ${p?.name || ''}` : `KHÍ VẬN · ${p?.name || ''}`;
  badge.className = `card-reveal-badge ${deckType === 'community' ? 'community' : ''}`;
  $('card-reveal-icon').textContent = deckType === 'chance' ? '🧧' : '💰';
  $('card-reveal-text').textContent = card.text;
  showModal('card-modal');
}

function renderAuctionModal() {
  if (auctionTickTimer) { clearInterval(auctionTickTimer); auctionTickTimer = null; }
  if (gameState.phase !== 'AUCTION' || !gameState.auction) { hideModal('auction-modal'); return; }
  const auc = gameState.auction;
  const sp = board[auc.spaceId];
  const bidder = gameState.players.find((p) => p.id === auc.highestBidderId);
  const me = gameState.players.find((p) => p.id === myPlayerId);
  const passed = auc.passedIds.includes(myPlayerId);

  $('auction-space-name').textContent = sp?.name || '';
  $('auction-space-meta').textContent = `Giá gốc: ${fmt(sp?.price || 0)}`;
  $('auction-high-bid').textContent = fmt(auc.highestBid);
  $('auction-high-bidder').textContent = bidder ? `Cao nhất: ${bidder.emoji} ${bidder.name}` : 'Chưa có ai trả giá (tối thiểu 100K)';

  const ctrl = $('auction-controls');
  ctrl.innerHTML = '';
  if (!me || me.bankrupt || passed) {
    ctrl.innerHTML = `<span class="muted-hint">Bạn đã bỏ cuộc phiên đấu giá này.</span>`;
  } else {
    const base = auc.highestBid === 0 ? 100 : auc.highestBid + 100;
    [base, base + 400, base + 900].forEach((amt, idx) => {
      const label = idx === 0 ? `Trả ${fmt(amt)}` : `+${idx === 1 ? '500K' : '1tr'} (${fmt(amt)})`;
      const b = makeBtn(label, 'btn-plum btn-sm', () => send({ type: 'place_bid', amount: amt }));
      b.disabled = me.cash < amt;
      ctrl.appendChild(b);
    });
    ctrl.appendChild(makeBtn('Bỏ cuộc', 'btn-danger btn-sm', () => send({ type: 'pass_auction' })));
  }

  const updateTimer = () => {
    const left = Math.max(0, auc.endsAt - Date.now());
    $('auction-timer-text').textContent = `${Math.ceil(left / 1000)}s`;
    $('auction-progress-bar').style.width = `${Math.min(100, (left / 12000) * 100)}%`;
  };
  updateTimer();
  auctionTickTimer = setInterval(updateTimer, 200);
  showModal('auction-modal');
}

function openTradeModal() {
  if (!gameState) return;
  const others = gameState.players.filter((p) => p.id !== myPlayerId && !p.bankrupt);
  if (others.length === 0) return showToast('Không còn người chơi nào để giao dịch.', 'error');
  const sel = $('trade-target');
  sel.innerHTML = others.map((p) => `<option value="${p.id}">${p.emoji} ${escapeHtml(p.name)} (${fmt(p.cash)})</option>`).join('');
  $('trade-give-cash').value = 0;
  $('trade-recv-cash').value = 0;
  $('trade-give-jail').value = 0;
  $('trade-recv-jail').value = 0;
  populateTradeProps();
  showModal('trade-modal');
}

function populateTradeProps() {
  const targetId = $('trade-target').value;
  const buildList = (ownerId, elId, name) => {
    const wrap = $(elId);
    const list = Object.entries(gameState.properties)
      .filter(([, pr]) => pr.ownerId === ownerId && pr.houses === 0)
      .map(([sid]) => board[Number(sid)])
      .filter(Boolean);
    wrap.innerHTML = list.length === 0
      ? '<small style="color:#6e4f58">Không có đất trống</small>'
      : list.map((sp) => `<label class="trade-prop-item"><input type="checkbox" name="${name}" value="${sp.id}" /> ${sp.name} (${fmt(sp.price)})</label>`).join('');
  };
  buildList(myPlayerId, 'trade-give-props', 'giveProp');
  buildList(targetId, 'trade-recv-props', 'recvProp');
}

function submitTrade() {
  const toId = $('trade-target').value;
  const giveProperties = [...document.querySelectorAll('input[name="giveProp"]:checked')].map((el) => Number(el.value));
  const receiveProperties = [...document.querySelectorAll('input[name="recvProp"]:checked')].map((el) => Number(el.value));
  send({
    type: 'propose_trade',
    toId,
    offer: {
      giveCash: Number($('trade-give-cash').value) || 0,
      receiveCash: Number($('trade-recv-cash').value) || 0,
      giveJailCards: Number($('trade-give-jail').value) || 0,
      receiveJailCards: Number($('trade-recv-jail').value) || 0,
      giveProperties,
      receiveProperties,
    },
  });
  hideModal('trade-modal');
}

function renderGameOverModal() {
  if (gameState.phase !== 'GAME_OVER') { hideModal('gameover-modal'); return; }
  const winner = gameState.players.find((p) => p.id === gameState.winnerId);
  $('winner-title').textContent = winner ? `${winner.emoji} ${winner.name} chiến thắng!` : 'Ván đấu kết thúc!';
  const ranked = gameState.players.slice().sort((a, b) => (a.bankrupt - b.bankrupt) || (b.netWorth - a.netWorth));
  $('rankings-list').innerHTML = ranked.map((p, idx) => `
    <div class="rank-row ${idx === 0 ? 'winner' : ''}">
      <span>#${idx + 1} ${p.emoji} ${escapeHtml(p.name)}</span>
      <span>${p.bankrupt ? 'Phá sản' : `Tổng TS: ${fmt(p.netWorth)}`}</span>
    </div>
  `).join('');
  $('btn-play-again').classList.toggle('hidden', roomMeta.hostId !== myPlayerId);
  showModal('gameover-modal');
}

function launchConfetti() {
  if (reduceMotion) return;
  const canvas = $('confetti-canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const colors = ['#facc15', '#f472b6', '#e11d48', '#22c55e', '#38bdf8', '#a855f7'];
  for (let i = 0; i < 85; i += 1) {
    confettiParticles.push({
      x: Math.random() * canvas.width, y: -10 - Math.random() * 120,
      vx: (Math.random() - 0.5) * 4, vy: 2.5 + Math.random() * 4.5,
      size: 6 + Math.random() * 6, color: colors[i % colors.length],
      rot: Math.random() * 360, vr: (Math.random() - 0.5) * 10,
    });
  }
  if (confettiRaf) return;
  const tick = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    confettiParticles = confettiParticles.filter((pt) => pt.y < canvas.height + 20);
    confettiParticles.forEach((pt) => {
      pt.x += pt.vx; pt.y += pt.vy; pt.rot += pt.vr;
      ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate((pt.rot * Math.PI) / 180);
      ctx.fillStyle = pt.color; ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.65); ctx.restore();
    });
    if (confettiParticles.length > 0) confettiRaf = requestAnimationFrame(tick);
    else confettiRaf = null;
  };
  confettiRaf = requestAnimationFrame(tick);
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function toggleDrawer(id) {
  const el = $(id);
  const willOpen = el.classList.contains('hidden');
  el.classList.toggle('hidden', !willOpen);
  if (id === 'chat-drawer' && willOpen) {
    lastSeenChatCount = chatList.length;
    unreadChat = 0;
    updateDockBadges();
    const logEl = $('game-log');
    logEl.scrollTop = logEl.scrollHeight;
  }
}

function init() {
  const saved = loadSession();
  if (saved.name) $('player-name').value = saved.name;
  if (saved.token) selectedToken = saved.token;

  $('btn-create-room').addEventListener('click', createRoom);
  $('btn-join-room').addEventListener('click', () => joinRoom());
  $('btn-refresh-rooms').addEventListener('click', refreshRooms);
  $('btn-copy-link').addEventListener('click', copyInviteLink);
  $('btn-game-copy-link').addEventListener('click', copyInviteLink);
  $('btn-add-bot').addEventListener('click', () => send({ type: 'add_bot' }));
  $('btn-start-game').addEventListener('click', () => send({ type: 'start_game' }));
  $('btn-wait-leave').addEventListener('click', () => send({ type: 'leave_room' }));
  $('btn-leave-game').addEventListener('click', () => {
    if (confirm('Rời khỏi ván đấu này?')) send({ type: 'leave_room' });
  });
  $('btn-play-again').addEventListener('click', () => send({ type: 'restart_game' }));
  $('btn-gameover-lobby').addEventListener('click', () => send({ type: 'leave_room' }));

  $('btn-cycle-camera').addEventListener('click', () => {
    if (!scene3d) return;
    const res = scene3d.cycleCamera();
    showToast(`🎥 Góc nhìn: ${res.label}`, 'info');
  });
  const toggleMinimalHud = () => {
    const on = document.body.classList.toggle('hud-minimal');
    $('btn-toggle-hud')?.classList.toggle('muted', on);
    showToast(on ? '👁️ Đã ẩn thông tin nổi (bấm H để hiện lại)' : '👁️ Đã hiện lại thông tin nổi', 'info');
  };
  $('btn-toggle-hud')?.addEventListener('click', toggleMinimalHud);
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'h' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      if (!$('game-screen').classList.contains('hidden')) toggleMinimalHud();
    }
  });
  $('btn-toggle-quality').addEventListener('click', (e) => {
    if (!scene3d) return;
    const next = scene3d.quality === 'high' ? 'low' : 'high';
    scene3d.setQuality(next);
    e.currentTarget.classList.toggle('muted', next === 'low');
    showToast(next === 'high' ? '⚡ Chất lượng 3D: Cao (Bloom)' : '⚡ Chất lượng 3D: Tiết kiệm', 'info');
  });
  $('btn-toggle-music').addEventListener('click', (e) => {
    const on = window.soundFX.toggleMusic();
    e.currentTarget.classList.toggle('muted', !on);
    showToast(on ? '🎵 Đã bật nhạc nền ngũ cung' : '🎵 Đã tắt nhạc nền', 'info');
  });
  $('btn-toggle-sound').addEventListener('click', (e) => {
    window.soundFX.setMuted(!window.soundFX.muted);
    e.currentTarget.textContent = window.soundFX.muted ? '🔇' : '🔊';
    e.currentTarget.classList.toggle('muted', window.soundFX.muted);
  });
  $('btn-toggle-motion').addEventListener('click', (e) => {
    reduceMotion = !reduceMotion;
    document.body.classList.toggle('reduce-motion', reduceMotion);
    e.currentTarget.classList.toggle('muted', reduceMotion);
    scene3d?.setReduceMotion(reduceMotion);
  });
  $('btn-open-assets').addEventListener('click', () => toggleDrawer('assets-drawer'));
  $('btn-open-chat').addEventListener('click', () => toggleDrawer('chat-drawer'));
  $('btn-open-help').addEventListener('click', () => showModal('help-modal'));
  $('btn-open-trade').addEventListener('click', openTradeModal);
  $('btn-drawer-trade').addEventListener('click', openTradeModal);
  $('trade-target').addEventListener('change', populateTradeProps);
  $('btn-submit-trade').addEventListener('click', submitTrade);

  document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => $(btn.dataset.closeDrawer).classList.add('hidden'));
  });
  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => hideModal(el.dataset.close));
  });
  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', () => {
      const modal = bd.closest('.modal');
      if (modal && modal.id !== 'auction-modal' && modal.id !== 'gameover-modal') {
        modal.classList.add('hidden');
      }
    });
  });

  document.querySelectorAll('.emote-btn').forEach((btn) => {
    btn.addEventListener('click', () => send({ type: 'emote', emoji: btn.dataset.emote }));
  });

  $('chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('chat-input');
    const text = input.value.trim();
    if (!text) return;
    send({ type: 'chat', text });
    input.value = '';
  });

  document.querySelectorAll('.mode-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMode = btn.dataset.mode === 'duel20' ? 'duel20' : 'classic';
      document.querySelectorAll('.mode-opt').forEach((el) => el.classList.toggle('selected', el === btn));
      $('classic-settings-group').classList.toggle('hidden', selectedMode !== 'classic');
      $('duel-settings-group').classList.toggle('hidden', selectedMode !== 'duel20');
      $('btn-create-room').textContent = selectedMode === 'duel20'
        ? '🧠 Tạo Phòng Đấu Trí 1v1'
        : '🎲 Tạo Phòng 3D Online';
    });
  });

  duelUI = new DuelUI({
    overlayRoot: $('duel-overlay-root'),
    actionBar: $('action-bar'),
    statusBanner: $('status-banner'),
    send,
    fmt,
    getBoard: () => board,
    getMeta: () => duelMeta,
    getMeId: () => myPlayerId,
    onHoverSpace: (spaceId) => scene3d?.highlightSpace(spaceId),
  });

  renderTokenPicker();
  connectWS();
}

init();
