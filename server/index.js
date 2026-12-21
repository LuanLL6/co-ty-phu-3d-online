import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { BOARD_SPACES, COLOR_GROUPS, TOKENS, BOT_NAMES, formatMoney } from './boardData.js';
import { DUEL_BOARD_SPACES, DUEL_COLOR_GROUPS, TRAP_TYPES, TAX_TIERS, SABOTAGE_CARDS } from './duelData.js';
import { MonopolyGame, PHASES } from './gameEngine.js';
import { DuelGame, DUEL_PHASES } from './duelEngine.js';
import { runBotStep } from './botAI.js';
import { runDuelBotStep } from './duelBotAI.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const THREE_DIR = path.resolve(__dirname, '../node_modules/three');
const PORT = Number(process.env.PORT || 3456);

const app = express();
app.set('trust proxy', 1);
app.use(express.json());
app.use('/vendor/three', express.static(THREE_DIR, { maxAge: '7d' }));
app.use(express.static(PUBLIC_DIR, {
  setHeaders: (res, filePath) => {
    const normalized = filePath.replace(/\\/g, '/');
    if (normalized.includes('/assets/')) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    } else if (/\.(html|js|css)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  },
}));

const rooms = new Map(); // code -> Room
const clients = new WeakMap(); // ws -> { roomCode, playerId, token }

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[crypto.randomInt(chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function makeRoom(hostWs, { name, token, isPublic = true, mode = 'classic', settings = {} }) {
  const code = generateRoomCode();
  const gameMode = mode === 'duel20' ? 'duel20' : 'classic';
  const game = gameMode === 'duel20' ? new DuelGame(settings) : new MonopolyGame(settings);
  const playerId = `p_${crypto.randomBytes(4).toString('hex')}`;
  const playerToken = crypto.randomBytes(12).toString('hex');
  game.addPlayer({ id: playerId, name: name || 'Chủ phòng', token });

  const room = {
    code,
    mode: gameMode,
    hostId: playerId,
    isPublic: Boolean(isPublic),
    game,
    sockets: new Map([[playerId, hostWs]]),
    tokens: new Map([[playerToken, playerId]]),
    chat: [],
    createdAt: Date.now(),
    botTimer: null,
    auctionTimer: null,
    phaseTimer: null,
    destroyed: false,
  };
  rooms.set(code, room);
  clients.set(hostWs, { roomCode: code, playerId, token: playerToken });
  return { room, playerId, playerToken };
}

function getRoomSummary(room) {
  return {
    code: room.code,
    mode: room.mode,
    hostName: room.game.getPlayer(room.hostId)?.name || 'Chủ phòng',
    playerCount: room.game.players.length,
    maxPlayers: room.mode === 'duel20' ? 2 : 4,
    phase: room.game.phase,
    startingCash: room.game.settings.startingCash,
    createdAt: room.createdAt,
  };
}

function sendJson(ws, payload) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room) {
  const chatSlice = room.chat.slice(-40);
  const roomMeta = {
    code: room.code,
    mode: room.mode,
    hostId: room.hostId,
    isPublic: room.isPublic,
    maxPlayers: room.mode === 'duel20' ? 2 : 4,
  };
  for (const [playerId, ws] of room.sockets.entries()) {
    const state = typeof room.game.getStateFor === 'function'
      ? room.game.getStateFor(playerId)
      : room.game.getState();
    sendJson(ws, {
      type: 'room_state',
      room: roomMeta,
      state,
      chat: chatSlice,
    });
  }
  scheduleAutomation(room);
}

function scheduleAutomation(room) {
  if (room.destroyed) return;

  // Clear timers
  if (room.auctionTimer) {
    clearTimeout(room.auctionTimer);
    room.auctionTimer = null;
  }
  if (room.phaseTimer) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
  }
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }

  if (room.mode === 'duel20') {
    const g = room.game;
    if (g.phase === DUEL_PHASES.LOBBY || g.phase === DUEL_PHASES.GAME_OVER) return;

    if (g.phase === DUEL_PHASES.BLIND_TAX && g.blindTax) {
      const msLeft = Math.max(50, g.blindTax.endsAt - Date.now() + 80);
      room.phaseTimer = setTimeout(() => {
        if (room.destroyed) return;
        if (g.finalizeBlindTaxTimeout()) broadcastRoom(room);
      }, msLeft);
    } else if (g.phase === DUEL_PHASES.SKILL_CHECK && g.skillCheck) {
      const msLeft = Math.max(50, g.skillCheck.endsAt - Date.now() + 80);
      room.phaseTimer = setTimeout(() => {
        if (room.destroyed) return;
        if (g.finalizeSkillCheckTimeout()) broadcastRoom(room);
      }, msLeft);
    }

    const needsBot =
      (g.phase === DUEL_PHASES.CHOOSE_CARD && g.players.some((p) => p.isBot && g.pendingMoveChoices[p.id] === undefined)) ||
      (g.phase === DUEL_PHASES.BUY_OR_BUILD && g.pendingBuy && g.getPlayer(g.pendingBuy.playerId)?.isBot) ||
      (g.phase === DUEL_PHASES.BLIND_TAX && g.blindTax && [g.blindTax.guestId, g.blindTax.landlordId].some((id) => g.getPlayer(id)?.isBot && !g.blindTax.choices[id])) ||
      (g.phase === DUEL_PHASES.SKILL_CHECK && g.skillCheck && g.getPlayer(g.skillCheck.playerId)?.isBot);

    if (needsBot) {
      const baseDelay = g.phase === DUEL_PHASES.SKILL_CHECK ? 1100 : g.settings.botSpeed === 2 ? 380 : 720;
      room.botTimer = setTimeout(() => {
        if (room.destroyed) return;
        if (runDuelBotStep(g)) broadcastRoom(room);
      }, baseDelay);
    }
    return;
  }

  // Classic 40-space auction countdown expiry watcher
  if (room.game.phase === PHASES.AUCTION && room.game.auction) {
    const msLeft = Math.max(50, room.game.auction.endsAt - Date.now() + 80);
    room.auctionTimer = setTimeout(() => {
      if (room.destroyed) return;
      if (room.game.phase === PHASES.AUCTION && room.game.auction && Date.now() >= room.game.auction.endsAt) {
        room.game.finalizeAuction();
        broadcastRoom(room);
      }
    }, msLeft);
  }

  if (room.game.phase === PHASES.LOBBY || room.game.phase === PHASES.GAME_OVER) return;

  const delay = room.game.settings.botSpeed === 2 ? 420 : 850;
  const needsBot =
    room.game.getCurrentPlayer()?.isBot ||
    room.game.trades.some((t) => room.game.getPlayer(t.toId)?.isBot) ||
    (room.game.phase === PHASES.AUCTION &&
      room.game.auction &&
      room.game.auction.eligibleIds.some(
        (id) =>
          !room.game.auction.passedIds.includes(id) &&
          id !== room.game.auction.highestBidderId &&
          room.game.getPlayer(id)?.isBot,
      ));

  if (needsBot) {
    room.botTimer = setTimeout(() => {
      if (room.destroyed) return;
      const acted = runBotStep(room.game);
      if (acted) {
        broadcastRoom(room);
      }
    }, delay);
  }
}

function cleanupRoomIfEmpty(room) {
  const hasConnectedHuman = room.game.players.some((p) => !p.isBot && p.connected);
  if (!hasConnectedHuman) {
    if (room.game.phase === PHASES.LOBBY || room.sockets.size === 0) {
      room.destroyed = true;
      if (room.botTimer) clearTimeout(room.botTimer);
      if (room.auctionTimer) clearTimeout(room.auctionTimer);
      if (room.phaseTimer) clearTimeout(room.phaseTimer);
      rooms.delete(room.code);
    }
  }
}

function ensureHost(room) {
  const host = room.game.getPlayer(room.hostId);
  if (!host || host.isBot || !host.connected) {
    const nextHuman = room.game.players.find((p) => !p.isBot && p.connected) || room.game.players.find((p) => !p.isBot);
    if (nextHuman) room.hostId = nextHuman.id;
  }
}

// REST APIs
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size, uptime: process.uptime() });
});

app.get('/api/board', (_req, res) => {
  res.json({ spaces: BOARD_SPACES, colorGroups: COLOR_GROUPS, tokens: TOKENS });
});

app.get('/api/rooms', (_req, res) => {
  const list = [];
  for (const room of rooms.values()) {
    const cap = room.mode === 'duel20' ? 2 : 4;
    if (room.isPublic && room.game.phase === PHASES.LOBBY && room.game.players.length < cap) {
      list.push(getRoomSummary(room));
    }
  }
  list.sort((a, b) => b.createdAt - a.createdAt);
  res.json({ rooms: list });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Keep WebSocket connections alive through cloud proxies (Cloudflare, Render, Railway)
const heartbeatInterval = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 25000);

wss.on('close', () => {
  clearInterval(heartbeatInterval);
});

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });
  sendJson(ws, {
    type: 'welcome',
    board: BOARD_SPACES,
    colorGroups: COLOR_GROUPS,
    duelBoard: DUEL_BOARD_SPACES,
    duelColorGroups: DUEL_COLOR_GROUPS,
    duelMeta: {
      trapTypes: TRAP_TYPES,
      taxTiers: TAX_TIERS,
      sabotageCards: SABOTAGE_CARDS,
    },
    tokens: TOKENS,
  });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return sendJson(ws, { type: 'error', message: 'Dữ liệu không hợp lệ.' });
    }

    const session = clients.get(ws);

    try {
      switch (msg.type) {
        case 'create_room': {
          const { room, playerId, playerToken } = makeRoom(ws, {
            name: msg.name,
            token: msg.token,
            isPublic: msg.isPublic !== false,
            mode: msg.mode,
            settings: msg.settings || {},
          });
          sendJson(ws, { type: 'joined', roomCode: room.code, playerId, playerToken, mode: room.mode });
          broadcastRoom(room);
          break;
        }

        case 'join_room': {
          const code = String(msg.roomCode || '').trim().toUpperCase();
          const room = rooms.get(code);
          if (!room) return sendJson(ws, { type: 'error', message: `Không tìm thấy phòng ${code}.` });

          // Reconnect with saved token
          if (msg.playerToken && room.tokens.has(msg.playerToken)) {
            const pid = room.tokens.get(msg.playerToken);
            const existing = room.game.getPlayer(pid);
            if (existing) {
              existing.connected = true;
              room.sockets.set(pid, ws);
              clients.set(ws, { roomCode: room.code, playerId: pid, token: msg.playerToken });
              sendJson(ws, { type: 'joined', roomCode: room.code, playerId: pid, playerToken: msg.playerToken });
              broadcastRoom(room);
              return;
            }
          }

          if (room.game.phase !== PHASES.LOBBY) {
            return sendJson(ws, { type: 'error', message: 'Ván đấu trong phòng này đã bắt đầu.' });
          }
          const playerId = `p_${crypto.randomBytes(4).toString('hex')}`;
          const playerToken = crypto.randomBytes(12).toString('hex');
          const res = room.game.addPlayer({ id: playerId, name: msg.name || 'Người chơi', token: msg.token });
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });

          room.sockets.set(playerId, ws);
          room.tokens.set(playerToken, playerId);
          clients.set(ws, { roomCode: room.code, playerId, token: playerToken });
          sendJson(ws, { type: 'joined', roomCode: room.code, playerId, playerToken });
          broadcastRoom(room);
          break;
        }

        case 'leave_room': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (room) {
            room.sockets.delete(session.playerId);
            const p = room.game.getPlayer(session.playerId);
            if (room.game.phase === PHASES.LOBBY) {
              room.game.removePlayer(session.playerId);
              room.tokens.delete(session.token);
            } else if (p) {
              p.connected = false;
            }
            ensureHost(room);
            cleanupRoomIfEmpty(room);
            if (!room.destroyed) broadcastRoom(room);
          }
          clients.delete(ws);
          sendJson(ws, { type: 'left' });
          break;
        }

        case 'add_bot': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room || room.hostId !== session.playerId) return sendJson(ws, { type: 'error', message: 'Chỉ chủ phòng mới thêm được Bot.' });
          const cap = room.mode === 'duel20' ? 2 : 4;
          if (room.game.players.length >= cap) return sendJson(ws, { type: 'error', message: `Phòng đã đủ ${cap} người.` });
          const usedNames = new Set(room.game.players.map((p) => p.name));
          const preset = BOT_NAMES.find((b) => !usedNames.has(b.name)) || BOT_NAMES[0];
          const botId = `bot_${crypto.randomBytes(3).toString('hex')}`;
          const res = room.game.addPlayer({ id: botId, name: preset.name, isBot: true, personality: preset.personality });
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'remove_bot': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room || room.hostId !== session.playerId) return;
          const target = room.game.getPlayer(msg.botId);
          if (target && target.isBot) {
            room.game.removePlayer(target.id);
            broadcastRoom(room);
          }
          break;
        }

        case 'update_settings': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room || room.hostId !== session.playerId) return;
          const res = room.game.updateSettings(msg.settings || {});
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'start_game': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room || room.hostId !== session.playerId) return sendJson(ws, { type: 'error', message: 'Chỉ chủ phòng mới bắt đầu được.' });
          const res = room.game.startGame();
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'restart_game': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room || room.hostId !== session.playerId) return;
          if (room.game.phase !== PHASES.GAME_OVER) return;
          room.game.phase = PHASES.LOBBY;
          const res = room.game.startGame();
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'roll_dice': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.rollDice(session.playerId);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'pay_bail': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.payJailBail(session.playerId);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'use_jail_card': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.useJailCard(session.playerId);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'buy_property': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.buyProperty(session.playerId);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'decline_property': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.declineProperty(session.playerId);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'place_bid': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.placeBid(session.playerId, msg.amount);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'pass_auction': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.passAuction(session.playerId);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'build_house': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.buildHouse(session.playerId, Number(msg.spaceId));
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'sell_house': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.sellHouse(session.playerId, Number(msg.spaceId));
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'mortgage': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.mortgageProperty(session.playerId, Number(msg.spaceId));
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'unmortgage': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.unmortgageProperty(session.playerId, Number(msg.spaceId));
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'propose_trade': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.proposeTrade(session.playerId, msg.toId, msg.offer);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'respond_trade': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.respondTrade(session.playerId, msg.tradeId, Boolean(msg.accept));
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'resolve_debt': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.resolveDebt(session.playerId);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'declare_bankruptcy': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.declareBankruptcy(session.playerId);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'end_turn': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const res = room.game.endTurn(session.playerId);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        // ===== DUEL 1v1 (20 SPACES) EVENTS =====
        case 'duel_pick_card': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room || room.mode !== 'duel20') return;
          const res = room.game.pickMoveCard(session.playerId, Number(msg.card));
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'duel_buy_or_build': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room || room.mode !== 'duel20') return;
          const res = room.game.chooseBuyOrBuild(session.playerId, msg.action, msg.trapType);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'duel_pick_tax': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room || room.mode !== 'duel20') return;
          const res = room.game.pickBlindTax(session.playerId, msg.tier);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'duel_start_sabotage': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room || room.mode !== 'duel20') return;
          const res = room.game.startSabotage(session.playerId, msg.cardUid, msg.targetSpaceId);
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'duel_skill_result': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room || room.mode !== 'duel20') return;
          const res = room.game.submitSkillCheck(session.playerId, Number(msg.position));
          if (res.error) return sendJson(ws, { type: 'error', message: res.error });
          broadcastRoom(room);
          break;
        }

        case 'chat': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const text = String(msg.text || '').trim().slice(0, 140);
          if (!text) return;
          const p = room.game.getPlayer(session.playerId);
          room.chat.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            playerId: session.playerId,
            name: p?.name || 'Người chơi',
            emoji: p?.emoji || '🎲',
            color: p?.color || '#2563EB',
            text,
            ts: Date.now(),
          });
          if (room.chat.length > 60) room.chat.shift();
          broadcastRoom(room);
          break;
        }

        case 'emote': {
          if (!session) return;
          const room = rooms.get(session.roomCode);
          if (!room) return;
          const allowed = new Set(['😂', '🔥', '💸', '😭', '🏠', '👏', '😱', '🎲']);
          const emoji = allowed.has(msg.emoji) ? msg.emoji : '🎲';
          for (const sock of room.sockets.values()) {
            sendJson(sock, { type: 'emote', playerId: session.playerId, emoji, ts: Date.now() });
          }
          break;
        }

        default:
          break;
      }
    } catch (err) {
      console.error('WS error:', err);
      sendJson(ws, { type: 'error', message: 'Lỗi máy chủ khi xử lý thao tác.' });
    }
  });

  ws.on('close', () => {
    const session = clients.get(ws);
    if (!session) return;
    const room = rooms.get(session.roomCode);
    if (room) {
      if (room.sockets.get(session.playerId) === ws) {
        room.sockets.delete(session.playerId);
        const p = room.game.getPlayer(session.playerId);
        if (room.game.phase === PHASES.LOBBY) {
          room.game.removePlayer(session.playerId);
          room.tokens.delete(session.token);
        } else if (p) {
          p.connected = false;
        }
        ensureHost(room);
        cleanupRoomIfEmpty(room);
        if (!room.destroyed) broadcastRoom(room);
      }
    }
    clients.delete(ws);
  });
});

function getLanAddresses() {
  const results = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        results.push(net.address);
      }
    }
  }
  return results;
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🎲 Cờ Tỷ Phú Việt Nam Online đã khởi động!`);
  console.log(`   Local:   http://localhost:${PORT}`);
  for (const ip of getLanAddresses()) {
    console.log(`   Mạng LAN: http://${ip}:${PORT}`);
  }
  console.log(`   Health:  http://localhost:${PORT}/api/health\n`);
});

export { app, server, formatMoney };
