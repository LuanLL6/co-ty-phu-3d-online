import crypto from 'node:crypto';
import { TOKENS, formatMoney } from './boardData.js';
import {
  DUEL_BOARD_SPACES,
  DUEL_COLOR_GROUPS,
  TRAP_TYPES,
  TAX_TIERS,
  SABOTAGE_CARDS,
  SABOTAGE_POOL,
  MAX_TRAPS_PER_PLAYER,
  MAX_SABOTAGE_HAND,
  HOUSE_RENT_MULTS,
  MOVE_DECK,
} from './duelData.js';

export const DUEL_PHASES = {
  LOBBY: 'LOBBY',
  CHOOSE_CARD: 'CHOOSE_CARD',
  SKILL_CHECK: 'SKILL_CHECK',
  BUY_OR_BUILD: 'BUY_OR_BUILD',
  BLIND_TAX: 'BLIND_TAX',
  GAME_OVER: 'GAME_OVER',
};

const TOTAL_SPACES = DUEL_BOARD_SPACES.length; // 20
const GO_SALARY = 1500;
const BLIND_TAX_DURATION_MS = 5500;
const SKILL_LEAD_IN_MS = 500;
const SKILL_DURATION_MS = 2000;
const SKILL_TOTAL_MS = SKILL_LEAD_IN_MS + SKILL_DURATION_MS + 500; // 3000ms server grace

function round10(n) {
  return Math.round(n / 10) * 10;
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export class DuelGame {
  constructor(options = {}) {
    this.mode = 'duel20';
    this.maxPlayers = 2;
    this.rng = options.rng || Math.random;
    this.settings = {
      startingCash: Number(options.startingCash) || 10000,
      maxRounds: clamp(Number(options.maxRounds) || 16, 8, 30),
      botSpeed: Number(options.botSpeed) === 2 ? 2 : 1,
      auctionsEnabled: false,
      freeParkingJackpot: false,
    };

    this.phase = DUEL_PHASES.LOBBY;
    this.players = [];
    this.properties = {}; // spaceId -> { ownerId, houses, isTrap, trapType }
    this.turnNumber = 1;
    this.currentPlayerIndex = 0;

    this.pendingMoveChoices = {}; // playerId -> cardNum (hidden until both pick)
    this.resolutionQueue = [];    // [{ playerId, spaceId }]
    this.pendingBuy = null;       // { playerId, spaceId, mode: 'buy'|'upgrade' }
    this.blindTax = null;         // { spaceId, guestId, landlordId, baseRent, endsAt, choices: {} }
    this.skillCheck = null;       // { playerId, targetId, cardId, targetSpaceId, zoneStart, zoneWidth, leadInMs, durationMs, endsAt }

    this.winnerId = null;
    this.winReason = null;
    this.logs = [];
    this.recentEvents = [];
    this.eventSeq = 0;
    this._uidSeq = 1;
  }

  _initProperties() {
    this.properties = {};
    for (const sp of DUEL_BOARD_SPACES) {
      if (sp.type === 'property') {
        this.properties[sp.id] = {
          ownerId: null,
          houses: 0,
          isTrap: false,
          trapType: null,
        };
      }
    }
  }

  _log(message, kind = 'info') {
    this.logs.push({ id: this.logs.length + 1, message, kind, ts: Date.now() });
    if (this.logs.length > 80) this.logs.shift();
  }

  _emit(type, payload = {}) {
    this.eventSeq += 1;
    this.recentEvents.push({ id: this.eventSeq, type, ts: Date.now(), ...payload });
    if (this.recentEvents.length > 35) this.recentEvents.shift();
  }

  _nextCardUid() {
    this._uidSeq += 1;
    return `sc_${this._uidSeq}_${crypto.randomBytes(2).toString('hex')}`;
  }

  getPlayer(id) {
    return this.players.find((p) => p.id === id) || null;
  }

  getOpponent(id) {
    return this.players.find((p) => p.id !== id) || null;
  }

  getCurrentPlayer() {
    if (this.phase === DUEL_PHASES.BUY_OR_BUILD && this.pendingBuy) {
      return this.getPlayer(this.pendingBuy.playerId);
    }
    if (this.phase === DUEL_PHASES.SKILL_CHECK && this.skillCheck) {
      return this.getPlayer(this.skillCheck.playerId);
    }
    return this.players[this.currentPlayerIndex] || this.players[0] || null;
  }

  addPlayer({ id, name, token, isBot = false, personality = 'balanced' }) {
    if (this.phase !== DUEL_PHASES.LOBBY) {
      return { error: 'Ván đấu đã bắt đầu.' };
    }
    if (this.players.length >= this.maxPlayers) {
      return { error: 'Phòng Đấu Trí 1v1 chỉ tối đa 2 người chơi.' };
    }
    const usedTokens = new Set(this.players.map((p) => p.token));
    const chosenToken = token && !usedTokens.has(token)
      ? TOKENS.find((t) => t.id === token) || TOKENS.find((t) => !usedTokens.has(t.id))
      : TOKENS.find((t) => !usedTokens.has(t.id)) || TOKENS[0];

    const player = {
      id,
      name: String(name || 'Chiến thần').slice(0, 18),
      token: chosenToken.id,
      emoji: chosenToken.emoji,
      color: this.players.length === 0 ? '#E11D48' : '#2563EB',
      isBot: Boolean(isBot),
      personality,
      connected: true,
      cash: this.settings.startingCash,
      position: 0,
      bankrupt: false,
      hand: [...MOVE_DECK],
      usedCards: [],
      lockedCard: null,
      lockTurns: 0,
      sabotageCards: [],
    };
    this.players.push(player);
    return { ok: true, player };
  }

  removePlayer(id) {
    const idx = this.players.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    this.players.splice(idx, 1);
    return true;
  }

  updateSettings(settings = {}) {
    if (this.phase !== DUEL_PHASES.LOBBY) return { error: 'Không thể đổi cài đặt khi đang chơi.' };
    if (settings.startingCash) this.settings.startingCash = clamp(Number(settings.startingCash) || 10000, 6000, 20000);
    if (settings.maxRounds) this.settings.maxRounds = clamp(Number(settings.maxRounds) || 16, 8, 30);
    if (settings.botSpeed) this.settings.botSpeed = Number(settings.botSpeed) === 2 ? 2 : 1;
    return { ok: true };
  }

  startGame() {
    if (this.players.length !== 2) {
      return { error: 'Chế độ Đấu Trí 1v1 cần đúng 2 người chơi.' };
    }
    this._initProperties();
    this.turnNumber = 1;
    this.currentPlayerIndex = 0;
    this.pendingMoveChoices = {};
    this.resolutionQueue = [];
    this.pendingBuy = null;
    this.blindTax = null;
    this.skillCheck = null;
    this.winnerId = null;
    this.winReason = null;
    this.logs = [];
    this.recentEvents = [];
    this.eventSeq = 0;

    for (const p of this.players) {
      p.cash = this.settings.startingCash;
      p.position = 0;
      p.bankrupt = false;
      p.hand = [...MOVE_DECK];
      p.usedCards = [];
      p.lockedCard = null;
      p.lockTurns = 0;
      // Start with 1 free random sabotage card so players can taste Skill Check early!
      p.sabotageCards = [];
      this._grantSabotageCard(p, null, true);
    }

    this.phase = DUEL_PHASES.CHOOSE_CARD;
    this._log(`Trận Đấu Trí 1v1 (20 ô · ${this.settings.maxRounds} vòng) bắt đầu! Mỗi người nhận vốn ${formatMoney(this.settings.startingCash)} và 1 thẻ phá hoại.`, 'system');
    this._emit('DUEL_STARTED', { maxRounds: this.settings.maxRounds });
    return { ok: true };
  }

  _grantSabotageCard(player, forcedCardId = null, silent = false) {
    if (player.sabotageCards.length >= MAX_SABOTAGE_HAND) {
      if (!silent) {
        player.cash += 400;
        this._emit('MONEY_CHANGE', { playerId: player.id, spaceId: player.position, delta: 400, reason: 'Túi thẻ đầy' });
        this._log(`${player.name} đã đầy 3 thẻ phá hoại, nhận thay 400K.`, 'money');
      }
      return null;
    }
    const cid = forcedCardId && SABOTAGE_CARDS[forcedCardId]
      ? forcedCardId
      : SABOTAGE_POOL[Math.floor(this.rng() * SABOTAGE_POOL.length)];
    const card = { uid: this._nextCardUid(), id: cid };
    player.sabotageCards.push(card);
    if (!silent) {
      this._log(`${player.name} nhận thẻ ${SABOTAGE_CARDS[cid].icon} ${SABOTAGE_CARDS[cid].name}!`, 'card');
      this._emit('DUEL_CARD_GAINED', { playerId: player.id, cardId: cid });
    }
    return card;
  }

  countTraps(playerId) {
    return Object.values(this.properties).filter((pr) => pr.ownerId === playerId && pr.isTrap).length;
  }

  calculateRent(spaceId) {
    const sp = DUEL_BOARD_SPACES[spaceId];
    const prop = this.properties[spaceId];
    if (!sp || sp.type !== 'property' || !prop || !prop.ownerId || prop.isTrap) return 0;
    const mult = HOUSE_RENT_MULTS[clamp(prop.houses || 0, 0, HOUSE_RENT_MULTS.length - 1)];
    return round10(sp.baseRent * mult);
  }

  computeNetWorth(player) {
    let total = player.cash;
    for (const [sidStr, prop] of Object.entries(this.properties)) {
      if (prop.ownerId !== player.id) continue;
      const sp = DUEL_BOARD_SPACES[Number(sidStr)];
      if (!sp) continue;
      total += prop.isTrap ? sp.trapCost : sp.price + Math.max(0, (prop.houses || 0) - 1) * sp.houseCost;
    }
    return total;
  }

  _checkGameOverByCash() {
    const [p1, p2] = this.players;
    if (!p1 || !p2) return false;
    if (p1.cash < 0 && p2.cash < 0) {
      p1.bankrupt = true;
      p2.bankrupt = true;
      const w = this.computeNetWorth(p1) >= this.computeNetWorth(p2) ? p1 : p2;
      return this._finishGame(w.id, 'Cả hai phá sản — xét tổng tài sản!');
    }
    if (p1.cash < 0) {
      p1.bankrupt = true;
      return this._finishGame(p2.id, `${p1.name} đã phá sản!`);
    }
    if (p2.cash < 0) {
      p2.bankrupt = true;
      return this._finishGame(p1.id, `${p2.name} đã phá sản!`);
    }
    return false;
  }

  _finishGame(winnerId, reason) {
    this.phase = DUEL_PHASES.GAME_OVER;
    this.winnerId = winnerId;
    this.winReason = reason;
    this.resolutionQueue = [];
    this.pendingBuy = null;
    this.blindTax = null;
    this.skillCheck = null;
    const w = this.getPlayer(winnerId);
    this._log(`🏆 ${w?.name || 'Người chơi'} chiến thắng! (${reason})`, 'win');
    this._emit('GAME_OVER', { winnerId, reason });
    return true;
  }

  _startNextRoundOrEnd() {
    if (this._checkGameOverByCash()) return;
    if (this.turnNumber >= this.settings.maxRounds) {
      const [p1, p2] = this.players;
      const n1 = this.computeNetWorth(p1);
      const n2 = this.computeNetWorth(p2);
      const winner = n1 === n2 ? (p1.cash >= p2.cash ? p1 : p2) : (n1 > n2 ? p1 : p2);
      this._finishGame(winner.id, `Hết ${this.settings.maxRounds} vòng — ${winner.name} giàu hơn!`);
      return;
    }
    this.turnNumber += 1;
    this.pendingMoveChoices = {};
    this.resolutionQueue = [];
    this.pendingBuy = null;
    this.blindTax = null;
    this.skillCheck = null;
    this.phase = DUEL_PHASES.CHOOSE_CARD;
    this._log(`— Vòng ${this.turnNumber}/${this.settings.maxRounds}: Chọn bài số 1–6! —`, 'system');
  }

  // ===== MECHANIC 1: SIMULTANEOUS NUMBER CARDS (1-6) =====
  pickMoveCard(playerId, cardNum) {
    if (this.phase !== DUEL_PHASES.CHOOSE_CARD) return { error: 'Hiện chưa phải pha chọn bài bước đi.' };
    const player = this.getPlayer(playerId);
    if (!player) return { error: 'Không tìm thấy người chơi.' };
    if (this.pendingMoveChoices[playerId] !== undefined) return { error: 'Bạn đã chốt lá bài cho vòng này.' };
    const num = Number(cardNum);
    if (!player.hand.includes(num)) return { error: 'Lá bài không có trong tay.' };
    if (player.lockedCard === num) return { error: `Lá số ${num} đang bị khóa!` };

    this.pendingMoveChoices[playerId] = num;
    this._emit('DUEL_MOVE_LOCKED', { playerId });

    const [p1, p2] = this.players;
    if (this.pendingMoveChoices[p1.id] !== undefined && this.pendingMoveChoices[p2.id] !== undefined) {
      this._resolveMoveReveal();
    }
    return { ok: true };
  }

  _consumeCard(player, num) {
    player.hand = player.hand.filter((c) => c !== num);
    player.usedCards.push(num);
    // Refill when 5/6 cards are used so the last card is NEVER 100% predictable!
    if (player.hand.length <= 1) {
      player.hand = [...MOVE_DECK];
      player.usedCards = [];
      this._log(`🔄 ${player.name} hồi lại đủ bộ bài số 1–6!`, 'system');
    }
    if (player.lockTurns > 0) {
      player.lockTurns -= 1;
      if (player.lockTurns === 0) {
        player.lockedCard = null;
      }
    }
  }

  _resolveMoveReveal() {
    const [p1, p2] = this.players;
    const c1 = this.pendingMoveChoices[p1.id];
    const c2 = this.pendingMoveChoices[p2.id];
    this.pendingMoveChoices = {};

    this._consumeCard(p1, c1);
    this._consumeCard(p2, c2);

    const collided = c1 === c2;
    this._emit('DUEL_CARDS_REVEALED', {
      choices: { [p1.id]: c1, [p2.id]: c2 },
      collided,
    });

    if (collided) {
      const pos1 = p1.position;
      const pos2 = p2.position;
      if (pos1 !== pos2) {
        p1.position = pos2;
        p2.position = pos1;
        this._log(`💥 ĐỤNG ĐẦU! Cả hai cùng ra lá ${c1} → ĐỔI VỊ TRÍ (${pos1} ↔ ${pos2})!`, 'alert');
        this._emit('DUEL_COLLISION_SWAP', {
          card: c1,
          sameSpace: false,
          swaps: [
            { playerId: p1.id, from: pos1, to: pos2 },
            { playerId: p2.id, from: pos2, to: pos1 },
          ],
        });
        this.resolutionQueue = [
          { playerId: p1.id, spaceId: p1.position },
          { playerId: p2.id, spaceId: p2.position },
        ];
        this._advanceResolution();
      } else {
        const backPos = (pos1 + TOTAL_SPACES - 1) % TOTAL_SPACES;
        p1.position = backPos;
        p2.position = backPos;
        this._grantSabotageCard(p1, null, false);
        this._grantSabotageCard(p2, null, false);
        this._log(`💥 ĐỤNG ĐẦU CÙNG Ô! Cả hai cùng ra lá ${c1} → văng lùi 1 ô & mỗi người nhận 1 thẻ phá hoại!`, 'alert');
        this._emit('DUEL_COLLISION_SWAP', {
          card: c1,
          sameSpace: true,
          swaps: [
            { playerId: p1.id, from: pos1, to: backPos },
            { playerId: p2.id, from: pos2, to: backPos },
          ],
        });
        this._startNextRoundOrEnd();
      }
      return;
    }

    // Move both players simultaneously
    const movePlayer = (p, steps) => {
      const from = p.position;
      const raw = from + steps;
      const passedGo = raw >= TOTAL_SPACES;
      const to = raw % TOTAL_SPACES;
      p.position = to;
      this._emit('MOVED', { playerId: p.id, from, to, steps, totalSpaces: TOTAL_SPACES });
      if (passedGo) {
        p.cash += GO_SALARY;
        this._emit('MONEY_CHANGE', { playerId: p.id, spaceId: to, delta: GO_SALARY, reason: 'Qua XUẤT PHÁT' });
        this._log(`${p.name} đi qua XUẤT PHÁT, nhận +${formatMoney(GO_SALARY)}!`, 'money');
      }
    };

    movePlayer(p1, c1);
    movePlayer(p2, c2);
    this._log(`🃏 Lật bài: ${p1.name} đi ${c1} bước (${DUEL_BOARD_SPACES[p1.position].shortName}), ${p2.name} đi ${c2} bước (${DUEL_BOARD_SPACES[p2.position].shortName}).`, 'info');

    // Smaller card resolves first (reward for conservative play)
    const order = c1 <= c2 ? [p1, p2] : [p2, p1];
    this.resolutionQueue = order.map((p) => ({ playerId: p.id, spaceId: p.position }));
    this._advanceResolution();
  }

  _advanceResolution() {
    if (this._checkGameOverByCash()) return;

    while (this.resolutionQueue.length > 0) {
      const item = this.resolutionQueue.shift();
      const player = this.getPlayer(item.playerId);
      const sp = DUEL_BOARD_SPACES[item.spaceId];
      if (!player || !sp) continue;

      if (sp.type === 'go') {
        continue;
      }
      if (sp.type === 'festival') {
        player.cash += sp.bonus;
        this._emit('MONEY_CHANGE', { playerId: player.id, spaceId: sp.id, delta: sp.bonus, reason: 'Lễ Hội' });
        this._log(`🎉 ${player.name} ghé Lễ Hội, nhận thưởng +${formatMoney(sp.bonus)}!`, 'money');
        continue;
      }
      if (sp.type === 'sabotage_draw' || sp.type === 'sabotage_shop') {
        this._grantSabotageCard(player);
        continue;
      }
      if (sp.type === 'mystery') {
        const roll = Math.floor(this.rng() * 3);
        if (roll === 0) {
          player.cash += 700;
          this._emit('MONEY_CHANGE', { playerId: player.id, spaceId: sp.id, delta: 700, reason: 'Ô Bí Ẩn' });
          this._log(`✨ Ô Bí Ẩn: ${player.name} nhặt được +700K!`, 'money');
        } else if (roll === 1) {
          this._grantSabotageCard(player);
        } else {
          player.cash -= 500;
          this._emit('MONEY_CHANGE', { playerId: player.id, spaceId: sp.id, delta: -500, reason: 'Ô Bí Ẩn' });
          this._log(`😅 Ô Bí Ẩn: ${player.name} đánh rơi -500K!`, 'alert');
          if (this._checkGameOverByCash()) return;
        }
        continue;
      }
      if (sp.type === 'tax') {
        player.cash -= sp.amount;
        this._emit('MONEY_CHANGE', { playerId: player.id, spaceId: sp.id, delta: -sp.amount, reason: sp.name });
        this._log(`🧾 ${player.name} đóng ${sp.name} -${formatMoney(sp.amount)}.`, 'money');
        if (sp.grantCard) this._grantSabotageCard(player);
        if (this._checkGameOverByCash()) return;
        continue;
      }

      if (sp.type === 'property') {
        const prop = this.properties[sp.id];
        if (!prop.ownerId) {
          if (player.cash >= Math.min(sp.price, sp.trapCost)) {
            this.phase = DUEL_PHASES.BUY_OR_BUILD;
            this.pendingBuy = { playerId: player.id, spaceId: sp.id, mode: 'buy' };
            return;
          }
          continue;
        }
        if (prop.ownerId === player.id) {
          if (!prop.isTrap && prop.houses < 3 && player.cash >= sp.houseCost) {
            this.phase = DUEL_PHASES.BUY_OR_BUILD;
            this.pendingBuy = { playerId: player.id, spaceId: sp.id, mode: 'upgrade' };
            return;
          }
          continue;
        }

        // Enemy property! Check TRAP first (Mechanic 2)
        const landlord = this.getPlayer(prop.ownerId);
        if (prop.isTrap) {
          this._triggerTrap(player, landlord, sp, prop);
          if (this._checkGameOverByCash()) return;
          continue;
        }

        // Real enemy property -> BLIND TAX (Mechanic 3)
        const baseRent = this.calculateRent(sp.id);
        this.phase = DUEL_PHASES.BLIND_TAX;
        this.blindTax = {
          spaceId: sp.id,
          guestId: player.id,
          landlordId: landlord.id,
          baseRent,
          endsAt: Date.now() + BLIND_TAX_DURATION_MS,
          choices: {},
        };
        this._emit('DUEL_TAX_STARTED', { spaceId: sp.id, guestId: player.id, landlordId: landlord.id, baseRent });
        return;
      }
    }

    this._startNextRoundOrEnd();
  }

  // ===== MECHANIC 2: REAL HOUSE vs TRAP HOUSE =====
  chooseBuyOrBuild(playerId, action, trapType = 'steal') {
    if (this.phase !== DUEL_PHASES.BUY_OR_BUILD || !this.pendingBuy) {
      return { error: 'Hiện không ở pha mua/xây nhà.' };
    }
    if (this.pendingBuy.playerId !== playerId) {
      return { error: 'Chưa đến lượt quyết định của bạn.' };
    }
    const player = this.getPlayer(playerId);
    const sp = DUEL_BOARD_SPACES[this.pendingBuy.spaceId];
    const prop = this.properties[sp.id];
    const mode = this.pendingBuy.mode;

    if (action === 'skip') {
      this.pendingBuy = null;
      this._advanceResolution();
      return { ok: true };
    }

    if (mode === 'buy') {
      if (action === 'real') {
        if (player.cash < sp.price) return { error: 'Không đủ tiền mua Nhà Thật.' };
        player.cash -= sp.price;
        prop.ownerId = player.id;
        prop.houses = 1;
        prop.isTrap = false;
        prop.trapType = null;
        this._emit('MONEY_CHANGE', { playerId: player.id, spaceId: sp.id, delta: -sp.price, reason: `Mua ${sp.shortName}` });
        this._emit('BOUGHT', { playerId: player.id, spaceId: sp.id, price: sp.price, isTrap: false });
        this._log(`🏠 ${player.name} xây nhà trên ${sp.shortName} (-${formatMoney(sp.price)}).`, 'buy');
      } else if (action === 'trap') {
        if (this.countTraps(player.id) >= MAX_TRAPS_PER_PLAYER) {
          return { error: `Mỗi người tối đa ${MAX_TRAPS_PER_PLAYER} Nhà Bẫy cùng lúc!` };
        }
        if (player.cash < sp.trapCost) return { error: 'Không đủ tiền đặt Nhà Bẫy.' };
        const chosenTrap = TRAP_TYPES[trapType] ? trapType : 'steal';
        player.cash -= sp.trapCost;
        prop.ownerId = player.id;
        prop.houses = 1; // looks IDENTICAL to a real house for the opponent!
        prop.isTrap = true;
        prop.trapType = chosenTrap;
        this._emit('MONEY_CHANGE', { playerId: player.id, spaceId: sp.id, delta: -sp.trapCost, reason: `Mua ${sp.shortName}` });
        // Do NOT broadcast isTrap / trapType in public event!
        this._emit('BOUGHT', { playerId: player.id, spaceId: sp.id, price: sp.trapCost });
        this._log(`🏠 ${player.name} xây nhà trên ${sp.shortName}.`, 'buy');
      } else {
        return { error: 'Lựa chọn không hợp lệ.' };
      }
    } else if (mode === 'upgrade') {
      if (action !== 'upgrade') return { error: 'Chỉ có thể nâng cấp hoặc bỏ qua.' };
      if (prop.houses >= 3) return { error: 'Nhà đã đạt cấp tối đa (3).' };
      if (player.cash < sp.houseCost) return { error: 'Không đủ tiền nâng cấp nhà.' };
      player.cash -= sp.houseCost;
      prop.houses += 1;
      this._emit('MONEY_CHANGE', { playerId: player.id, spaceId: sp.id, delta: -sp.houseCost, reason: `Nâng cấp ${sp.shortName}` });
      this._emit('BUILT', { playerId: player.id, spaceId: sp.id, houses: prop.houses });
      this._log(`🏗️ ${player.name} nâng cấp ${sp.shortName} lên cấp ${prop.houses}!`, 'buy');
    }

    this.pendingBuy = null;
    this._advanceResolution();
    return { ok: true };
  }

  _triggerTrap(victim, owner, sp, prop) {
    const trapId = prop.trapType || 'steal';
    const meta = TRAP_TYPES[trapId] || TRAP_TYPES.steal;
    let detail = '';
    let amount = 0;

    if (trapId === 'steal') {
      amount = clamp(round10(Math.max(0, victim.cash) * 0.35), 600, 3500);
      victim.cash -= amount;
      owner.cash += amount;
      detail = `Bị hút ${formatMoney(amount)} về túi ${owner.name}!`;
      this._emit('MONEY_CHANGE', { playerId: victim.id, spaceId: sp.id, delta: -amount, reason: meta.name });
      this._emit('MONEY_CHANGE', { playerId: owner.id, spaceId: sp.id, delta: amount, reason: meta.name });
    } else if (trapId === 'kick_go') {
      amount = 400;
      victim.cash -= amount;
      victim.position = 0;
      detail = `Bị sút bay về XUẤT PHÁT (không lương) & phạt ${formatMoney(amount)}!`;
      this._emit('MONEY_CHANGE', { playerId: victim.id, spaceId: 0, delta: -amount, reason: meta.name });
      this._emit('JAILED', { playerId: victim.id, to: 0 });
    } else if (trapId === 'lock_max') {
      const candidates = victim.hand.length > 0 ? victim.hand : MOVE_DECK;
      const maxCard = Math.max(...candidates);
      victim.lockedCard = maxCard;
      victim.lockTurns = 2;
      detail = `Bị khóa lá bài số ${maxCard} trong 2 lượt!`;
    }

    // One-use trap disappears after triggering!
    prop.isTrap = false;
    prop.trapType = null;
    prop.houses = 0;

    this._log(`💣 BẪY NỔ tại ${sp.shortName}! ${victim.name} dính ${meta.icon} ${meta.name}: ${detail}`, 'alert');
    this._emit('DUEL_TRAP_TRIGGERED', {
      spaceId: sp.id,
      trapType: trapId,
      trapName: meta.name,
      icon: meta.icon,
      victimId: victim.id,
      ownerId: owner.id,
      amount,
      detail,
    });
  }

  // ===== MECHANIC 3: BLIND TAX GUESS (5s) =====
  pickBlindTax(playerId, tier) {
    if (this.phase !== DUEL_PHASES.BLIND_TAX || !this.blindTax) {
      return { error: 'Hiện không có pha Bắt Bài Mù.' };
    }
    if (!TAX_TIERS[tier]) return { error: 'Mức thuế không hợp lệ.' };
    if (playerId !== this.blindTax.guestId && playerId !== this.blindTax.landlordId) {
      return { error: 'Bạn không tham gia pha này.' };
    }
    if (this.blindTax.choices[playerId]) return { error: 'Bạn đã chốt lựa chọn.' };

    this.blindTax.choices[playerId] = tier;
    this._emit('DUEL_TAX_LOCKED', { playerId });

    if (this.blindTax.choices[this.blindTax.guestId] && this.blindTax.choices[this.blindTax.landlordId]) {
      this._resolveBlindTax();
    }
    return { ok: true };
  }

  finalizeBlindTaxTimeout() {
    if (this.phase !== DUEL_PHASES.BLIND_TAX || !this.blindTax) return false;
    if (!this.blindTax.choices[this.blindTax.guestId]) {
      this.blindTax.choices[this.blindTax.guestId] = 'normal';
    }
    if (!this.blindTax.choices[this.blindTax.landlordId]) {
      this.blindTax.choices[this.blindTax.landlordId] = 'normal';
    }
    this._resolveBlindTax();
    return true;
  }

  _resolveBlindTax() {
    const bt = this.blindTax;
    const sp = DUEL_BOARD_SPACES[bt.spaceId];
    const prop = this.properties[bt.spaceId];
    const guest = this.getPlayer(bt.guestId);
    const landlord = this.getPlayer(bt.landlordId);
    const guestTier = bt.choices[guest.id] || 'normal';
    const landlordTier = bt.choices[landlord.id] || 'normal';
    const baseRent = bt.baseRent;
    const tierAmount = round10(baseRent * TAX_TIERS[landlordTier].mult);

    const guessedRight = guestTier === landlordTier;
    let paid = 0;
    let downgraded = false;
    let gougePenalty = 0;

    if (guessedRight) {
      if (prop.houses > 0) {
        prop.houses -= 1;
        downgraded = true;
      }
      if (landlordTier === 'gouge') {
        gougePenalty = Math.max(300, round10(baseRent * 0.5));
        landlord.cash -= gougePenalty;
        guest.cash += gougePenalty;
        this._emit('MONEY_CHANGE', { playerId: landlord.id, spaceId: sp.id, delta: -gougePenalty, reason: 'Phạt chặt chém' });
        this._emit('MONEY_CHANGE', { playerId: guest.id, spaceId: sp.id, delta: gougePenalty, reason: 'Bắt bài chặt chém' });
      }
      this._log(
        `🎯 BẮT BÀI TRÚNG! ${guest.name} đoán đúng "${TAX_TIERS[landlordTier].label}" tại ${sp.shortName} → MIỄN PHÍ${downgraded ? ', hạ 1 cấp nhà' : ''}${gougePenalty ? `, chủ đất đền ${formatMoney(gougePenalty)}` : ''}!`,
        'win',
      );
    } else {
      paid = round10(tierAmount * 1.5);
      guest.cash -= paid;
      landlord.cash += paid;
      this._emit('MONEY_CHANGE', { playerId: guest.id, spaceId: sp.id, delta: -paid, reason: `Thuế ${sp.shortName}` });
      this._emit('MONEY_CHANGE', { playerId: landlord.id, spaceId: sp.id, delta: paid, reason: `Thuế ${sp.shortName}` });
      this._log(
        `😵 ĐOÁN TRƯỢT tại ${sp.shortName}! Chủ chọn "${TAX_TIERS[landlordTier].label}", khách đoán "${TAX_TIERS[guestTier].label}" → trả 1,5x = ${formatMoney(paid)}!`,
        'alert',
      );
    }

    this._emit('DUEL_TAX_RESOLVED', {
      spaceId: sp.id,
      guestId: guest.id,
      landlordId: landlord.id,
      guestTier,
      landlordTier,
      guessedRight,
      paid,
      downgraded,
      gougePenalty,
    });

    this.blindTax = null;
    this._advanceResolution();
  }

  // ===== MECHANIC 4: 2-SECOND SKILL CHECK SABOTAGE =====
  getValidTargets(playerId, cardId) {
    const opp = this.getOpponent(playerId);
    if (!opp) return [];
    const card = SABOTAGE_CARDS[cardId];
    if (!card || !card.needsTarget) return [];
    return Object.entries(this.properties)
      .filter(([, pr]) => pr.ownerId === opp.id && (card.needsTarget === 'enemy_property' || pr.houses < 3))
      .map(([sid]) => Number(sid));
  }

  startSabotage(playerId, cardUid, targetSpaceId = null) {
    if (this.phase !== DUEL_PHASES.CHOOSE_CARD) {
      return { error: 'Chỉ dùng thẻ phá hoại trong pha chọn bài.' };
    }
    if (this.pendingMoveChoices[playerId] !== undefined) {
      return { error: 'Hãy dùng thẻ phá hoại trước khi chốt bài bước đi!' };
    }
    const player = this.getPlayer(playerId);
    const opp = this.getOpponent(playerId);
    if (!player || !opp) return { error: 'Không tìm thấy người chơi.' };

    const idx = player.sabotageCards.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return { error: 'Không tìm thấy thẻ phá hoại.' };
    const cardEntry = player.sabotageCards[idx];
    const meta = SABOTAGE_CARDS[cardEntry.id];
    let resolvedTarget = null;

    if (meta.needsTarget) {
      const valid = this.getValidTargets(playerId, cardEntry.id);
      if (valid.length === 0) return { error: 'Đối thủ chưa có ô đất hợp lệ làm mục tiêu!' };
      const tId = Number(targetSpaceId);
      resolvedTarget = valid.includes(tId) ? tId : valid[0];
    }

    // Consume card
    player.sabotageCards.splice(idx, 1);

    // Random green zone placed in [0.16, 0.84 - zoneWidth]
    const zoneWidth = meta.zoneWidth;
    const minStart = 0.16;
    const maxStart = Math.max(minStart, 0.86 - zoneWidth);
    const zoneStart = minStart + this.rng() * (maxStart - minStart);

    this.phase = DUEL_PHASES.SKILL_CHECK;
    this.skillCheck = {
      playerId,
      targetId: opp.id,
      cardId: meta.id,
      targetSpaceId: resolvedTarget,
      zoneStart: Number(zoneStart.toFixed(3)),
      zoneWidth,
      leadInMs: SKILL_LEAD_IN_MS,
      durationMs: SKILL_DURATION_MS,
      endsAt: Date.now() + SKILL_TOTAL_MS,
    };
    this._emit('DUEL_SKILL_STARTED', {
      playerId,
      cardId: meta.id,
      targetSpaceId: resolvedTarget,
    });
    return { ok: true, skillCheck: this.skillCheck };
  }

  submitSkillCheck(playerId, position) {
    if (this.phase !== DUEL_PHASES.SKILL_CHECK || !this.skillCheck) {
      return { error: 'Không có Skill Check đang diễn ra.' };
    }
    if (this.skillCheck.playerId !== playerId) {
      return { error: 'Không phải lượt bấm nhịp của bạn.' };
    }
    const pos = Number(position);
    this._resolveSkillCheck(Number.isFinite(pos) ? pos : -1);
    return { ok: true };
  }

  finalizeSkillCheckTimeout() {
    if (this.phase !== DUEL_PHASES.SKILL_CHECK || !this.skillCheck) return false;
    this._resolveSkillCheck(-1);
    return true;
  }

  _resolveSkillCheck(position) {
    const sc = this.skillCheck;
    const meta = SABOTAGE_CARDS[sc.cardId];
    const actor = this.getPlayer(sc.playerId);
    const target = this.getPlayer(sc.targetId);
    const hit = position >= sc.zoneStart && position <= sc.zoneStart + sc.zoneWidth;
    let detail = '';

    if (hit) {
      if (sc.cardId === 'bomb') {
        target.cash -= meta.damage;
        detail = `Nổ két ${target.name} mất ${formatMoney(meta.damage)}!`;
        this._emit('MONEY_CHANGE', { playerId: target.id, spaceId: target.position, delta: -meta.damage, reason: meta.name });
      } else if (sc.cardId === 'demolish' && sc.targetSpaceId !== null) {
        const sp = DUEL_BOARD_SPACES[sc.targetSpaceId];
        const prop = this.properties[sc.targetSpaceId];
        if (prop.isTrap) {
          prop.isTrap = false;
          prop.trapType = null;
          prop.houses = 0;
          detail = `Phá tan Nhà Bẫy của ${target.name} tại ${sp.shortName}!`;
        } else if (prop.houses > 0) {
          prop.houses -= 1;
          detail = `Hạ 1 cấp nhà tại ${sp.shortName} (còn cấp ${prop.houses})!`;
        } else {
          target.cash -= 600;
          detail = `${sp.shortName} chưa có nhà → phạt ${target.name} -600K!`;
          this._emit('MONEY_CHANGE', { playerId: target.id, spaceId: sp.id, delta: -600, reason: meta.name });
        }
      } else if (sc.cardId === 'steal_land' && sc.targetSpaceId !== null) {
        const sp = DUEL_BOARD_SPACES[sc.targetSpaceId];
        const prop = this.properties[sc.targetSpaceId];
        prop.ownerId = actor.id;
        prop.isTrap = false;
        prop.trapType = null;
        detail = `Cướp thành công ô ${sp.shortName} từ ${target.name}!`;
      }
      this._log(`⚡ SKILL CHECK TRÚNG! ${actor.name} dùng ${meta.icon} ${meta.name}: ${detail}`, 'win');
    } else {
      const pen = meta.backfirePenalty;
      actor.cash -= pen;
      if (sc.cardId === 'steal_land') {
        target.cash += pen;
        this._emit('MONEY_CHANGE', { playerId: target.id, spaceId: target.position, delta: pen, reason: 'Phản đòn' });
      }
      detail = `Gậy ông đập lưng ông! ${actor.name} tự mất ${formatMoney(pen)}!`;
      this._emit('MONEY_CHANGE', { playerId: actor.id, spaceId: actor.position, delta: -pen, reason: 'Trượt Skill Check' });
      this._log(`💥 TRƯỢT SKILL CHECK! ${meta.icon} ${meta.name}: ${detail}`, 'alert');
    }

    this._emit('DUEL_SKILL_RESOLVED', {
      playerId: actor.id,
      cardId: meta.id,
      targetSpaceId: sc.targetSpaceId,
      hit,
      position,
      detail,
    });

    this.skillCheck = null;
    if (this._checkGameOverByCash()) return;
    this.phase = DUEL_PHASES.CHOOSE_CARD;
  }

  // ===== ANTI-CHEAT PER-VIEWER STATE =====
  getStateFor(viewerId) {
    const safeProps = {};
    for (const [sidStr, pr] of Object.entries(this.properties)) {
      const isOwner = viewerId && pr.ownerId === viewerId;
      safeProps[sidStr] = {
        ownerId: pr.ownerId,
        houses: pr.houses,
        // STRICT ANTI-CHEAT: opponent NEVER receives isTrap / trapType!
        isTrap: isOwner ? Boolean(pr.isTrap) : false,
        trapType: isOwner && pr.isTrap ? pr.trapType : null,
      };
    }

    const safePlayers = this.players.map((p) => {
      const isSelf = viewerId && p.id === viewerId;
      return {
        id: p.id,
        name: p.name,
        token: p.token,
        emoji: p.emoji,
        color: p.color,
        isBot: p.isBot,
        connected: p.connected,
        cash: p.cash,
        position: p.position,
        bankrupt: p.bankrupt,
        netWorth: this.computeNetWorth(p),
        handCount: p.hand.length,
        usedCards: [...p.usedCards],
        lockedCard: p.lockedCard,
        lockTurns: p.lockTurns,
        sabotageCount: p.sabotageCards.length,
        moveLocked: this.pendingMoveChoices[p.id] !== undefined,
        trapCount: isSelf ? this.countTraps(p.id) : null,
        hand: isSelf ? [...p.hand] : null,
        sabotageCards: isSelf ? p.sabotageCards.map((c) => ({ ...c })) : null,
        myMoveChoice: isSelf ? (this.pendingMoveChoices[p.id] ?? null) : null,
      };
    });

    const cur = this.getCurrentPlayer();
    const safeBlindTax = this.blindTax
      ? {
          spaceId: this.blindTax.spaceId,
          guestId: this.blindTax.guestId,
          landlordId: this.blindTax.landlordId,
          baseRent: this.blindTax.baseRent,
          endsAt: this.blindTax.endsAt,
          myChoice: viewerId ? (this.blindTax.choices[viewerId] || null) : null,
          guestLocked: Boolean(this.blindTax.choices[this.blindTax.guestId]),
          landlordLocked: Boolean(this.blindTax.choices[this.blindTax.landlordId]),
        }
      : null;

    const safeSkillCheck = this.skillCheck
      ? {
          playerId: this.skillCheck.playerId,
          targetId: this.skillCheck.targetId,
          cardId: this.skillCheck.cardId,
          targetSpaceId: this.skillCheck.targetSpaceId,
          zoneStart: this.skillCheck.zoneStart,
          zoneWidth: this.skillCheck.zoneWidth,
          leadInMs: this.skillCheck.leadInMs,
          durationMs: this.skillCheck.durationMs,
          endsAt: this.skillCheck.endsAt,
        }
      : null;

    return {
      mode: this.mode,
      phase: this.phase,
      settings: { ...this.settings },
      turnNumber: this.turnNumber,
      maxRounds: this.settings.maxRounds,
      currentPlayerId: cur ? cur.id : null,
      pendingBuy: this.pendingBuy ? { ...this.pendingBuy } : null,
      blindTax: safeBlindTax,
      skillCheck: safeSkillCheck,
      players: safePlayers,
      properties: safeProps,
      winnerId: this.winnerId,
      winReason: this.winReason,
      logs: this.logs.slice(-40),
      recentEvents: this.recentEvents.slice(-25),
      eventSeq: this.eventSeq,
      // Compatibility fields for shared HUD helpers
      lastDice: [1, 1],
      bankHouses: 0,
      bankHotels: 0,
      freeParkingPot: 0,
      trades: [],
    };
  }

  getState() {
    return this.getStateFor(null);
  }
}

export { DUEL_BOARD_SPACES, DUEL_COLOR_GROUPS };
