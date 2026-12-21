import {
  BOARD_SPACES,
  COLOR_GROUPS,
  RAILROAD_SPACES,
  RAILROAD_RENT,
  UTILITY_SPACES,
  CHANCE_CARDS,
  COMMUNITY_CARDS,
  TOKENS,
  formatMoney,
} from './boardData.js';

export const PHASES = {
  LOBBY: 'LOBBY',
  WAIT_ROLL: 'WAIT_ROLL',
  BUY_OR_AUCTION: 'BUY_OR_AUCTION',
  AUCTION: 'AUCTION',
  DEBT_RESOLUTION: 'DEBT_RESOLUTION',
  TURN_END: 'TURN_END',
  GAME_OVER: 'GAME_OVER',
};

export const JAIL_SPACE = 10;
export const JAIL_BAIL = 500;
export const GO_SALARY = 2000;
export const BANK_MAX_HOUSES = 32;
export const BANK_MAX_HOTELS = 12;
export const AUCTION_DURATION_MS = 12000;
export const AUCTION_MIN_BID = 100;

export function unmortgageCost(price) {
  // 55% rounded to nearest 10K
  return Math.round((price * 0.55) / 10) * 10;
}

export class MonopolyGame {
  constructor(options = {}) {
    this.rng = options.rng || Math.random;
    this.now = options.now || (() => Date.now());
    this.settings = {
      startingCash: options.startingCash ?? 15000,
      auctionsEnabled: options.auctionsEnabled ?? true,
      freeParkingJackpot: options.freeParkingJackpot ?? false,
      botSpeed: options.botSpeed ?? 1,
    };

    this.phase = PHASES.LOBBY;
    this.players = [];
    this.properties = {}; // spaceId -> { ownerId, houses (0..5), mortgaged }
    this.currentPlayerIndex = 0;
    this.turnNumber = 1;
    this.consecutiveDoubles = 0;
    this.lastDice = [1, 1];
    this.hasRolledThisTurn = false;
    this.freeParkingPot = 0;
    this.bankHouses = BANK_MAX_HOUSES;
    this.bankHotels = BANK_MAX_HOTELS;

    this.chanceDeck = [];
    this.communityDeck = [];
    this.pendingBuySpaceId = null;
    this.auction = null;
    this.debt = null; // { playerId, creditorId ('bank' or playerId), amount, reason, resumePhase }
    this.trades = []; // pending trades
    this.tradeSeq = 1;
    this.winnerId = null;
    this.lastCard = null;

    this.eventSeq = 0;
    this.recentEvents = [];
    this.logs = [];
    this._resetDecks();
  }

  _resetDecks() {
    this.chanceDeck = this._shuffle(CHANCE_CARDS.map((c) => ({ ...c })));
    this.communityDeck = this._shuffle(COMMUNITY_CARDS.map((c) => ({ ...c })));
  }

  _shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  _emit(type, payload = {}) {
    this.eventSeq += 1;
    const ev = { id: this.eventSeq, type, ts: this.now(), ...payload };
    this.recentEvents.push(ev);
    if (this.recentEvents.length > 60) {
      this.recentEvents.shift();
    }
    return ev;
  }

  _log(message, kind = 'info', playerId = null) {
    this.logs.push({
      id: `${this.eventSeq}-${this.logs.length}`,
      message,
      kind,
      playerId,
      ts: this.now(),
    });
    if (this.logs.length > 100) {
      this.logs.shift();
    }
  }

  addPlayer({ id, name, token, isBot = false, personality = 'balanced' }) {
    if (this.phase !== PHASES.LOBBY) {
      return { error: 'Ván đấu đã bắt đầu.' };
    }
    if (this.players.length >= 4) {
      return { error: 'Phòng đã đủ 4 người chơi.' };
    }
    if (this.players.some((p) => p.id === id)) {
      return { error: 'Người chơi đã ở trong phòng.' };
    }
    const usedTokens = new Set(this.players.map((p) => p.token));
    const chosenTokenObj =
      TOKENS.find((t) => t.id === token && !usedTokens.has(t.id)) ||
      TOKENS.find((t) => !usedTokens.has(t.id)) ||
      TOKENS[0];

    const player = {
      id,
      name: (name || 'Người chơi').trim().slice(0, 18),
      token: chosenTokenObj.id,
      emoji: chosenTokenObj.emoji,
      color: chosenTokenObj.color,
      isBot,
      personality,
      cash: this.settings.startingCash,
      position: 0,
      inJail: false,
      jailTurns: 0,
      jailCards: 0,
      bankrupt: false,
      connected: true,
      netWorthPeak: this.settings.startingCash,
    };
    this.players.push(player);
    this._log(`${player.emoji} ${player.name} đã vào phòng.`, 'join', player.id);
    return { ok: true, player };
  }

  removePlayer(playerId) {
    if (this.phase !== PHASES.LOBBY) return { error: 'Không thể xoá người chơi khi đang đấu.' };
    const idx = this.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return { error: 'Không tìm thấy người chơi.' };
    const [removed] = this.players.splice(idx, 1);
    this._log(`${removed.name} đã rời phòng.`, 'info', playerId);
    return { ok: true };
  }

  updateSettings(patch = {}) {
    if (this.phase !== PHASES.LOBBY) return { error: 'Chỉ chỉnh luật trước khi bắt đầu.' };
    if (patch.startingCash && [10000, 15000, 20000, 25000].includes(Number(patch.startingCash))) {
      this.settings.startingCash = Number(patch.startingCash);
    }
    if (typeof patch.auctionsEnabled === 'boolean') {
      this.settings.auctionsEnabled = patch.auctionsEnabled;
    }
    if (typeof patch.freeParkingJackpot === 'boolean') {
      this.settings.freeParkingJackpot = patch.freeParkingJackpot;
    }
    if (patch.botSpeed && [1, 2].includes(Number(patch.botSpeed))) {
      this.settings.botSpeed = Number(patch.botSpeed);
    }
    return { ok: true, settings: this.settings };
  }

  startGame() {
    if (this.phase !== PHASES.LOBBY) return { error: 'Ván đấu đã bắt đầu.' };
    if (this.players.length < 2) return { error: 'Cần ít nhất 2 người chơi (hoặc Bot AI) để bắt đầu.' };

    this.properties = {};
    for (const sp of BOARD_SPACES) {
      if (sp.type === 'property' || sp.type === 'railroad' || sp.type === 'utility') {
        this.properties[sp.id] = { ownerId: null, houses: 0, mortgaged: false };
      }
    }
    for (const p of this.players) {
      p.cash = this.settings.startingCash;
      p.position = 0;
      p.inJail = false;
      p.jailTurns = 0;
      p.jailCards = 0;
      p.bankrupt = false;
      p.netWorthPeak = this.settings.startingCash;
    }
    this.bankHouses = BANK_MAX_HOUSES;
    this.bankHotels = BANK_MAX_HOTELS;
    this.freeParkingPot = 0;
    this.currentPlayerIndex = 0;
    this.turnNumber = 1;
    this.consecutiveDoubles = 0;
    this.hasRolledThisTurn = false;
    this.pendingBuySpaceId = null;
    this.auction = null;
    this.debt = null;
    this.trades = [];
    this.winnerId = null;
    this.lastCard = null;
    this._resetDecks();
    this.phase = PHASES.WAIT_ROLL;

    const first = this.getCurrentPlayer();
    this._emit('GAME_STARTED', { startingPlayerId: first.id });
    this._log(`Bắt đầu ván đấu! Lượt đầu tiên của ${first.emoji} ${first.name}.`, 'turn', first.id);
    return { ok: true };
  }

  getPlayer(playerId) {
    return this.players.find((p) => p.id === playerId) || null;
  }

  getCurrentPlayer() {
    return this.players[this.currentPlayerIndex] || null;
  }

  getActivePlayers() {
    return this.players.filter((p) => !p.bankrupt);
  }

  _assertCurrentTurn(playerId) {
    const cur = this.getCurrentPlayer();
    if (!cur || cur.id !== playerId || cur.bankrupt) {
      return { error: 'Chưa tới lượt của bạn.' };
    }
    return { player: cur };
  }

  _rollTwoDice(forcedDice) {
    if (Array.isArray(forcedDice) && forcedDice.length === 2) {
      return [Number(forcedDice[0]), Number(forcedDice[1])];
    }
    return [
      Math.floor(this.rng() * 6) + 1,
      Math.floor(this.rng() * 6) + 1,
    ];
  }

  hasFullGroup(playerId, groupKey) {
    const grp = COLOR_GROUPS[groupKey];
    if (!grp) return false;
    return grp.spaces.every((sid) => this.properties[sid]?.ownerId === playerId);
  }

  isGroupMortgaged(groupKey) {
    const grp = COLOR_GROUPS[groupKey];
    if (!grp) return false;
    return grp.spaces.some((sid) => this.properties[sid]?.mortgaged);
  }

  groupHouseCounts(groupKey) {
    const grp = COLOR_GROUPS[groupKey];
    if (!grp) return [];
    return grp.spaces.map((sid) => this.properties[sid]?.houses || 0);
  }

  countOwnedRailroads(playerId) {
    return RAILROAD_SPACES.filter((sid) => this.properties[sid]?.ownerId === playerId).length;
  }

  countOwnedUtilities(playerId) {
    return UTILITY_SPACES.filter((sid) => this.properties[sid]?.ownerId === playerId).length;
  }

  calculateRent(spaceId, diceTotal = 0, options = {}) {
    const sp = BOARD_SPACES[spaceId];
    const prop = this.properties[spaceId];
    if (!sp || !prop || !prop.ownerId || prop.mortgaged) return 0;

    if (sp.type === 'property') {
      if (prop.houses === 0) {
        const base = sp.rent[0];
        return this.hasFullGroup(prop.ownerId, sp.group) ? base * 2 : base;
      }
      return sp.rent[prop.houses];
    }
    if (sp.type === 'railroad') {
      const count = this.countOwnedRailroads(prop.ownerId);
      const mult = options.railroadMultiplier || 1;
      return RAILROAD_RENT[count] * mult;
    }
    if (sp.type === 'utility') {
      if (options.forceUtilityTenX) {
        return diceTotal * 100;
      }
      const count = this.countOwnedUtilities(prop.ownerId);
      return count >= 2 ? diceTotal * 100 : diceTotal * 40;
    }
    return 0;
  }

  computeNetWorth(playerId) {
    const p = this.getPlayer(playerId);
    if (!p || p.bankrupt) return 0;
    let total = p.cash;
    for (const [sidStr, prop] of Object.entries(this.properties)) {
      if (prop.ownerId === playerId) {
        const sp = BOARD_SPACES[Number(sidStr)];
        total += prop.mortgaged ? Math.floor(sp.price / 2) : sp.price;
        if (sp.houseCost && prop.houses > 0) {
          total += prop.houses * sp.houseCost;
        }
      }
    }
    return total;
  }

  _updateCash(player, delta, reason = '', emitPos = null) {
    player.cash += delta;
    const nw = this.computeNetWorth(player.id);
    if (nw > player.netWorthPeak) player.netWorthPeak = nw;
    this._emit('MONEY_CHANGE', {
      playerId: player.id,
      delta,
      newCash: player.cash,
      reason,
      spaceId: emitPos ?? player.position,
    });
  }

  _charge(player, amount, creditorId, reason, resumePhase) {
    if (amount <= 0) return true;
    if (player.cash >= amount) {
      this._updateCash(player, -amount, reason);
      if (creditorId === 'bank') {
        if (this.settings.freeParkingJackpot && reason.includes('Thuế')) {
          this.freeParkingPot += amount;
        }
      } else {
        const creditor = this.getPlayer(creditorId);
        if (creditor && !creditor.bankrupt) {
          this._updateCash(creditor, amount, reason);
        }
      }
      return true;
    }
    // Insufficient cash -> enter DEBT_RESOLUTION
    this.debt = {
      playerId: player.id,
      creditorId,
      amount,
      reason,
      resumePhase,
    };
    this.phase = PHASES.DEBT_RESOLUTION;
    const targetName = creditorId === 'bank' ? 'Ngân hàng' : (this.getPlayer(creditorId)?.name || 'người chơi');
    this._log(
      `${player.emoji} ${player.name} thiếu tiền trả ${formatMoney(amount)} cho ${targetName} (${reason})! Hãy bán nhà/thế chấp/giao dịch hoặc phá sản.`,
      'warn',
      player.id,
    );
    this._emit('DEBT_STARTED', { playerId: player.id, amount, creditorId, reason });
    return false;
  }

  _sendToJail(player, reason = 'Vào tù!') {
    const from = player.position;
    player.position = JAIL_SPACE;
    player.inJail = true;
    player.jailTurns = 0;
    this.consecutiveDoubles = 0;
    this.pendingBuySpaceId = null;
    this._emit('JAILED', { playerId: player.id, from, to: JAIL_SPACE, reason });
    this._log(`${player.emoji} ${player.name} bị đưa vào Tù (${reason})`, 'jail', player.id);
    this.phase = PHASES.TURN_END;
  }

  _advancePhaseAfterAction() {
    if (this.phase === PHASES.GAME_OVER || this.phase === PHASES.DEBT_RESOLUTION || this.phase === PHASES.AUCTION) {
      return;
    }
    const cur = this.getCurrentPlayer();
    if (!cur || cur.bankrupt) {
      this._advanceTurnInternal();
      return;
    }
    if (!cur.inJail && this.consecutiveDoubles > 0) {
      this.hasRolledThisTurn = false;
      this.phase = PHASES.WAIT_ROLL;
      this._log(`${cur.emoji} ${cur.name} tung đôi! Được tung thêm lượt nữa.`, 'dice', cur.id);
    } else {
      this.phase = PHASES.TURN_END;
    }
  }

  payJailBail(playerId) {
    const chk = this._assertCurrentTurn(playerId);
    if (chk.error) return chk;
    const { player } = chk;
    if (this.phase !== PHASES.WAIT_ROLL || !player.inJail) {
      return { error: 'Hiện không ở trong Tù hoặc không thể đóng bảo lãnh lúc này.' };
    }
    if (player.cash < JAIL_BAIL) {
      return { error: `Cần ${formatMoney(JAIL_BAIL)} để nộp bảo lãnh ra Tù.` };
    }
    this._updateCash(player, -JAIL_BAIL, 'Bảo lãnh ra Tù');
    player.inJail = false;
    player.jailTurns = 0;
    this._log(`${player.emoji} ${player.name} đã đóng ${formatMoney(JAIL_BAIL)} bảo lãnh ra Tù.`, 'jail', player.id);
    this._emit('JAIL_FREED', { playerId: player.id, method: 'bail' });
    return { ok: true };
  }

  useJailCard(playerId) {
    const chk = this._assertCurrentTurn(playerId);
    if (chk.error) return chk;
    const { player } = chk;
    if (this.phase !== PHASES.WAIT_ROLL || !player.inJail) {
      return { error: 'Hiện không ở trong Tù.' };
    }
    if (player.jailCards <= 0) {
      return { error: 'Bạn không có Thẻ Miễn Phí Ra Tù.' };
    }
    player.jailCards -= 1;
    player.inJail = false;
    player.jailTurns = 0;
    this._log(`${player.emoji} ${player.name} dùng Thẻ Miễn Phí Ra Tù!`, 'jail', player.id);
    this._emit('JAIL_FREED', { playerId: player.id, method: 'card' });
    return { ok: true };
  }

  rollDice(playerId, forcedDice = null) {
    const chk = this._assertCurrentTurn(playerId);
    if (chk.error) return chk;
    const { player } = chk;
    if (this.phase !== PHASES.WAIT_ROLL) {
      return { error: 'Không thể tung xúc xắc lúc này.' };
    }

    const [d1, d2] = this._rollTwoDice(forcedDice);
    const total = d1 + d2;
    const isDouble = d1 === d2;
    this.lastDice = [d1, d2];
    this.hasRolledThisTurn = true;

    this._emit('DICE_ROLLED', { playerId: player.id, dice: [d1, d2], total, isDouble });
    this._log(`${player.emoji} ${player.name} tung được ${d1} + ${d2} = ${total}${isDouble ? ' (ĐÔI!)' : ''}.`, 'dice', player.id);

    // Handle Jail
    if (player.inJail) {
      if (isDouble) {
        player.inJail = false;
        player.jailTurns = 0;
        this.consecutiveDoubles = 0; // doubles used to escape do not grant extra roll
        this._log(`${player.emoji} ${player.name} tung đôi thoát Tù!`, 'jail', player.id);
        this._emit('JAIL_FREED', { playerId: player.id, method: 'double' });
        this._movePlayerBy(player, total, false);
        return { ok: true, dice: [d1, d2], total, isDouble };
      }
      player.jailTurns += 1;
      if (player.jailTurns >= 3) {
        // Must pay 500K bail and move
        player.inJail = false;
        player.jailTurns = 0;
        this._log(`${player.emoji} ${player.name} hết 3 lượt trong Tù, bắt buộc đóng ${formatMoney(JAIL_BAIL)}.`, 'jail', player.id);
        const paid = this._charge(player, JAIL_BAIL, 'bank', 'Bảo lãnh bắt buộc ra Tù', PHASES.TURN_END);
        if (!paid) {
          // Remember pending move after paying forced bail
          this.debt.afterPayMove = total;
          return { ok: true, dice: [d1, d2], total, isDouble, debt: true };
        }
        this._emit('JAIL_FREED', { playerId: player.id, method: 'forced_bail' });
        this._movePlayerBy(player, total, false);
        return { ok: true, dice: [d1, d2], total, isDouble };
      }
      this._log(`${player.emoji} ${player.name} chưa ra Tù (lần thử ${player.jailTurns}/3).`, 'jail', player.id);
      this.phase = PHASES.TURN_END;
      return { ok: true, dice: [d1, d2], total, isDouble };
    }

    // Not in jail
    if (isDouble) {
      this.consecutiveDoubles += 1;
      if (this.consecutiveDoubles >= 3) {
        this._sendToJail(player, 'Tung đôi 3 lần liên tiếp!');
        return { ok: true, dice: [d1, d2], total, isDouble, jailed: true };
      }
    } else {
      this.consecutiveDoubles = 0;
    }

    this._movePlayerBy(player, total, true);
    return { ok: true, dice: [d1, d2], total, isDouble };
  }

  _movePlayerBy(player, steps, allowDoubleExtra = true) {
    const from = player.position;
    const raw = from + steps;
    const to = ((raw % 40) + 40) % 40;
    const passedGo = steps > 0 && raw >= 40;
    player.position = to;

    this._emit('MOVED', { playerId: player.id, from, to, steps, passedGo });
    if (passedGo) {
      this._updateCash(player, GO_SALARY, 'Qua ô BẮT ĐẦU', 0);
      this._log(`${player.emoji} ${player.name} đi qua BẮT ĐẦU, nhận lương ${formatMoney(GO_SALARY)}!`, 'money', player.id);
    }
    if (!allowDoubleExtra) {
      this.consecutiveDoubles = 0;
    }
    this._resolveLanding(player, to, this.lastDice[0] + this.lastDice[1], {});
  }

  _movePlayerTo(player, targetSpace, collectGo = true, options = {}) {
    const from = player.position;
    const passedGo = collectGo && targetSpace <= from && targetSpace !== from;
    player.position = targetSpace;
    const steps = (targetSpace - from + 40) % 40;

    this._emit('MOVED', { playerId: player.id, from, to: targetSpace, steps, passedGo });
    if (passedGo || (collectGo && targetSpace === 0 && from !== 0)) {
      this._updateCash(player, GO_SALARY, 'Qua ô BẮT ĐẦU', 0);
      this._log(`${player.emoji} ${player.name} qua BẮT ĐẦU, nhận ${formatMoney(GO_SALARY)}!`, 'money', player.id);
    }
    this._resolveLanding(player, targetSpace, this.lastDice[0] + this.lastDice[1], options);
  }

  _resolveLanding(player, spaceId, diceTotal, options = {}) {
    const sp = BOARD_SPACES[spaceId];
    if (!sp) return;

    if (sp.type === 'go' || sp.type === 'jail') {
      this._advancePhaseAfterAction();
      return;
    }

    if (sp.type === 'free_parking') {
      if (this.settings.freeParkingJackpot && this.freeParkingPot > 0) {
        const pot = this.freeParkingPot;
        this.freeParkingPot = 0;
        this._updateCash(player, pot, 'Trúng hũ Đỗ Xe Miễn Phí');
        this._log(`${player.emoji} ${player.name} ẵm trọn hũ Đỗ Xe ${formatMoney(pot)}!`, 'money', player.id);
      }
      this._advancePhaseAfterAction();
      return;
    }

    if (sp.type === 'go_to_jail') {
      this._sendToJail(player, 'Dừng tại ô Vào Tù!');
      return;
    }

    if (sp.type === 'tax') {
      const paid = this._charge(player, sp.amount, 'bank', sp.name, this._postActionResumePhase());
      if (paid) {
        this._log(`${player.emoji} ${player.name} nộp ${sp.name}: ${formatMoney(sp.amount)}.`, 'money', player.id);
        this._advancePhaseAfterAction();
      }
      return;
    }

    if (sp.type === 'chance' || sp.type === 'community') {
      this._drawCard(player, sp.type);
      return;
    }

    // Property, railroad, utility
    const prop = this.properties[spaceId];
    if (!prop.ownerId) {
      this.pendingBuySpaceId = spaceId;
      this.phase = PHASES.BUY_OR_AUCTION;
      this._log(`${player.emoji} ${player.name} dừng tại ${sp.name} (${formatMoney(sp.price)}). Mua hoặc đấu giá?`, 'info', player.id);
      return;
    }

    if (prop.ownerId === player.id) {
      this._log(`${player.emoji} ${player.name} về lại đất của mình: ${sp.name}.`, 'info', player.id);
      this._advancePhaseAfterAction();
      return;
    }

    if (prop.mortgaged) {
      this._log(`${sp.name} đang thế chấp — ${player.name} không phải trả tiền thuê.`, 'info', player.id);
      this._advancePhaseAfterAction();
      return;
    }

    const rent = this.calculateRent(spaceId, diceTotal, options);
    const owner = this.getPlayer(prop.ownerId);
    const paid = this._charge(player, rent, owner.id, `Tiền thuê ${sp.name}`, this._postActionResumePhase());
    if (paid) {
      this._log(`${player.emoji} ${player.name} trả ${formatMoney(rent)} tiền thuê ${sp.name} cho ${owner.emoji} ${owner.name}.`, 'rent', player.id);
      this._advancePhaseAfterAction();
    }
  }

  _postActionResumePhase() {
    const cur = this.getCurrentPlayer();
    if (cur && !cur.inJail && this.consecutiveDoubles > 0) return PHASES.WAIT_ROLL;
    return PHASES.TURN_END;
  }

  _drawCard(player, deckType) {
    const deck = deckType === 'chance' ? this.chanceDeck : this.communityDeck;
    if (deck.length === 0) {
      const source = deckType === 'chance' ? CHANCE_CARDS : COMMUNITY_CARDS;
      deck.push(...this._shuffle(source.map((c) => ({ ...c }))));
    }
    const card = deck.shift();
    this.lastCard = { deckType, ...card, playerId: player.id, ts: this.now() };
    this._emit('CARD_DRAWN', { playerId: player.id, deckType, card });
    this._log(`${player.emoji} ${player.name} rút thẻ ${deckType === 'chance' ? 'Cơ Hội' : 'Khí Vận'}: "${card.text}"`, 'card', player.id);

    switch (card.type) {
      case 'move_to':
        this._movePlayerTo(player, card.target, Boolean(card.collectGo));
        break;
      case 'move_rel':
        this._movePlayerBy(player, card.delta, true);
        break;
      case 'nearest_railroad': {
        const cur = player.position;
        const nextRr = RAILROAD_SPACES.find((r) => r > cur) ?? RAILROAD_SPACES[0];
        this._movePlayerTo(player, nextRr, true, { railroadMultiplier: card.rentMultiplier || 2 });
        break;
      }
      case 'nearest_utility': {
        const cur = player.position;
        const nextU = UTILITY_SPACES.find((u) => u > cur) ?? UTILITY_SPACES[0];
        this._movePlayerTo(player, nextU, true, { forceUtilityTenX: true });
        break;
      }
      case 'go_to_jail':
        this._sendToJail(player, deckType === 'chance' ? 'Thẻ Cơ Hội' : 'Thẻ Khí Vận');
        break;
      case 'jail_card':
        player.jailCards += 1;
        this._advancePhaseAfterAction();
        break;
      case 'collect':
        this._updateCash(player, card.amount, deckType === 'chance' ? 'Thẻ Cơ Hội' : 'Thẻ Khí Vận');
        this._advancePhaseAfterAction();
        break;
      case 'pay': {
        const paid = this._charge(player, card.amount, 'bank', deckType === 'chance' ? 'Thẻ Cơ Hội' : 'Thẻ Khí Vận', this._postActionResumePhase());
        if (paid) this._advancePhaseAfterAction();
        break;
      }
      case 'collect_all': {
        let total = 0;
        for (const other of this.getActivePlayers()) {
          if (other.id === player.id) continue;
          const transfer = Math.min(other.cash, card.amount);
          this._updateCash(other, -transfer, 'Mừng sinh nhật');
          total += transfer;
        }
        this._updateCash(player, total, 'Thu từ mọi người chơi');
        this._advancePhaseAfterAction();
        break;
      }
      case 'pay_all': {
        const others = this.getActivePlayers().filter((o) => o.id !== player.id);
        const total = others.length * card.amount;
        if (player.cash >= total) {
          for (const other of others) {
            this._updateCash(other, card.amount, 'Liên hoan');
          }
          this._updateCash(player, -total, 'Trả mọi người chơi');
          this._advancePhaseAfterAction();
        } else {
          this.debt = {
            playerId: player.id,
            creditorId: 'bank',
            amount: total,
            reason: 'Chi phí mời cả bàn',
            resumePhase: this._postActionResumePhase(),
          };
          this.phase = PHASES.DEBT_RESOLUTION;
        }
        break;
      }
      case 'repairs': {
        let houses = 0;
        let hotels = 0;
        for (const prop of Object.values(this.properties)) {
          if (prop.ownerId === player.id) {
            if (prop.houses === 5) hotels += 1;
            else houses += prop.houses;
          }
        }
        const cost = houses * card.house + hotels * card.hotel;
        if (cost === 0) {
          this._advancePhaseAfterAction();
        } else {
          const paid = this._charge(player, cost, 'bank', 'Sửa chữa nhà cửa', this._postActionResumePhase());
          if (paid) this._advancePhaseAfterAction();
        }
        break;
      }
      default:
        this._advancePhaseAfterAction();
    }
  }

  buyProperty(playerId) {
    const chk = this._assertCurrentTurn(playerId);
    if (chk.error) return chk;
    const { player } = chk;
    if (this.phase !== PHASES.BUY_OR_AUCTION || this.pendingBuySpaceId === null) {
      return { error: 'Hiện không có ô đất nào chờ mua.' };
    }
    const spaceId = this.pendingBuySpaceId;
    const sp = BOARD_SPACES[spaceId];
    const prop = this.properties[spaceId];
    if (prop.ownerId) return { error: 'Ô đất này đã có chủ.' };
    if (player.cash < sp.price) return { error: `Không đủ tiền! Cần ${formatMoney(sp.price)}.` };

    this._updateCash(player, -sp.price, `Mua ${sp.name}`, spaceId);
    prop.ownerId = player.id;
    prop.mortgaged = false;
    this.pendingBuySpaceId = null;

    const completedMonopoly = sp.group ? this.hasFullGroup(player.id, sp.group) : false;
    this._emit('BOUGHT', { playerId: player.id, spaceId, price: sp.price, completedMonopoly });
    this._log(
      `${player.emoji} ${player.name} đã mua ${sp.name} với giá ${formatMoney(sp.price)}${completedMonopoly ? ' — HOÀN THÀNH BỘ MÀU!' : '!'}`,
      'buy',
      player.id,
    );
    this._advancePhaseAfterAction();
    return { ok: true, spaceId, completedMonopoly };
  }

  declineProperty(playerId) {
    const chk = this._assertCurrentTurn(playerId);
    if (chk.error) return chk;
    if (this.phase !== PHASES.BUY_OR_AUCTION || this.pendingBuySpaceId === null) {
      return { error: 'Hiện không có ô đất nào chờ xử lý.' };
    }
    const spaceId = this.pendingBuySpaceId;
    const sp = BOARD_SPACES[spaceId];
    this.pendingBuySpaceId = null;

    if (!this.settings.auctionsEnabled) {
      this._log(`${chk.player.emoji} ${chk.player.name} bỏ qua không mua ${sp.name}.`, 'info', playerId);
      this._advancePhaseAfterAction();
      return { ok: true, auction: false };
    }

    const activeIds = this.getActivePlayers().map((p) => p.id);
    this.auction = {
      spaceId,
      highestBid: 0,
      highestBidderId: null,
      passedIds: [],
      eligibleIds: activeIds,
      endsAt: this.now() + AUCTION_DURATION_MS,
    };
    this.phase = PHASES.AUCTION;
    this._emit('AUCTION_STARTED', { spaceId, endsAt: this.auction.endsAt });
    this._log(`Bắt đầu ĐẤU GIÁ ${sp.name}! Giá khởi điểm ${formatMoney(AUCTION_MIN_BID)}.`, 'auction', playerId);
    return { ok: true, auction: true, spaceId };
  }

  placeBid(playerId, amount) {
    if (this.phase !== PHASES.AUCTION || !this.auction) {
      return { error: 'Hiện không có phiên đấu giá nào.' };
    }
    const player = this.getPlayer(playerId);
    if (!player || player.bankrupt) return { error: 'Không thể tham gia đấu giá.' };
    if (this.auction.passedIds.includes(playerId)) {
      return { error: 'Bạn đã bỏ cuộc trong phiên đấu giá này.' };
    }
    const bid = Math.floor(Number(amount));
    const minNeeded = this.auction.highestBid === 0 ? AUCTION_MIN_BID : this.auction.highestBid + 100;
    if (!Number.isFinite(bid) || bid < minNeeded) {
      return { error: `Giá đấu tối thiểu phải từ ${formatMoney(minNeeded)}.` };
    }
    if (bid > player.cash) {
      return { error: 'Bạn không đủ tiền mặt để đấu giá mức này.' };
    }

    this.auction.highestBid = bid;
    this.auction.highestBidderId = playerId;
    this.auction.endsAt = this.now() + AUCTION_DURATION_MS;
    const sp = BOARD_SPACES[this.auction.spaceId];
    this._emit('AUCTION_BID', { playerId, spaceId: this.auction.spaceId, amount: bid, endsAt: this.auction.endsAt });
    this._log(`${player.emoji} ${player.name} trả giá ${formatMoney(bid)} cho ${sp.name}!`, 'auction', playerId);

    // If all other eligible players have passed, finalize immediately
    const remaining = this.auction.eligibleIds.filter((id) => !this.auction.passedIds.includes(id));
    if (remaining.length <= 1) {
      this.finalizeAuction();
    }
    return { ok: true, bid };
  }

  passAuction(playerId) {
    if (this.phase !== PHASES.AUCTION || !this.auction) {
      return { error: 'Hiện không có phiên đấu giá nào.' };
    }
    const player = this.getPlayer(playerId);
    if (!player || player.bankrupt) return { error: 'Không hợp lệ.' };
    if (!this.auction.passedIds.includes(playerId)) {
      this.auction.passedIds.push(playerId);
      this._log(`${player.emoji} ${player.name} bỏ cuộc đấu giá.`, 'auction', playerId);
    }

    const remaining = this.auction.eligibleIds.filter((id) => !this.auction.passedIds.includes(id));
    if (remaining.length === 0 || (remaining.length === 1 && this.auction.highestBidderId === remaining[0])) {
      this.finalizeAuction();
    }
    return { ok: true };
  }

  finalizeAuction() {
    if (this.phase !== PHASES.AUCTION || !this.auction) return { error: 'Không có đấu giá đang diễn ra.' };
    const { spaceId, highestBid, highestBidderId } = this.auction;
    const sp = BOARD_SPACES[spaceId];
    this.auction = null;

    if (highestBidderId) {
      const winner = this.getPlayer(highestBidderId);
      if (winner && !winner.bankrupt && winner.cash >= highestBid) {
        this._updateCash(winner, -highestBid, `Thắng đấu giá ${sp.name}`, spaceId);
        this.properties[spaceId].ownerId = winner.id;
        this.properties[spaceId].mortgaged = false;
        const completedMonopoly = sp.group ? this.hasFullGroup(winner.id, sp.group) : false;
        this._emit('AUCTION_WON', { playerId: winner.id, spaceId, amount: highestBid, completedMonopoly });
        this._log(`${winner.emoji} ${winner.name} thắng đấu giá ${sp.name} với giá ${formatMoney(highestBid)}!`, 'auction', winner.id);
      }
    } else {
      this._log(`Không ai mua ${sp.name} trong phiên đấu giá.`, 'auction');
      this._emit('AUCTION_WON', { playerId: null, spaceId, amount: 0 });
    }

    this.phase = PHASES.TURN_END;
    this._advancePhaseAfterAction();
    return { ok: true, spaceId, winnerId: highestBidderId, amount: highestBid };
  }

  canBuildHouse(playerId, spaceId) {
    const player = this.getPlayer(playerId);
    const sp = BOARD_SPACES[spaceId];
    const prop = this.properties[spaceId];
    if (!player || player.bankrupt || !sp || sp.type !== 'property' || !prop) {
      return { ok: false, reason: 'Ô này không thể xây nhà.' };
    }
    if (prop.ownerId !== playerId) return { ok: false, reason: 'Bạn không sở hữu ô đất này.' };
    if (!this.hasFullGroup(playerId, sp.group)) return { ok: false, reason: 'Cần sở hữu đủ bộ màu mới được xây nhà.' };
    if (this.isGroupMortgaged(sp.group)) return { ok: false, reason: 'Không thể xây khi trong bộ màu có đất đang thế chấp.' };
    if (prop.houses >= 5) return { ok: false, reason: 'Đã đạt mức Khách Sạn tối đa.' };
    if (player.cash < sp.houseCost) return { ok: false, reason: `Không đủ ${formatMoney(sp.houseCost)}.` };

    const counts = this.groupHouseCounts(sp.group);
    const minHouses = Math.min(...counts);
    if (prop.houses > minHouses) {
      return { ok: false, reason: 'Phải xây đều các ô trong cùng bộ màu.' };
    }
    if (prop.houses < 4 && this.bankHouses <= 0) {
      return { ok: false, reason: 'Ngân hàng đã hết nhà để bán.' };
    }
    if (prop.houses === 4 && this.bankHotels <= 0) {
      return { ok: false, reason: 'Ngân hàng đã hết khách sạn để bán.' };
    }
    return { ok: true };
  }

  buildHouse(playerId, spaceId) {
    if (this.phase === PHASES.LOBBY || this.phase === PHASES.GAME_OVER || this.phase === PHASES.AUCTION) {
      return { error: 'Không thể xây nhà trong lúc này.' };
    }
    const chk = this.canBuildHouse(playerId, spaceId);
    if (!chk.ok) return { error: chk.reason };

    const player = this.getPlayer(playerId);
    const sp = BOARD_SPACES[spaceId];
    const prop = this.properties[spaceId];
    this._updateCash(player, -sp.houseCost, `Xây trên ${sp.name}`, spaceId);

    if (prop.houses === 4) {
      prop.houses = 5;
      this.bankHotels -= 1;
      this.bankHouses += 4;
    } else {
      prop.houses += 1;
      this.bankHouses -= 1;
    }
    const label = prop.houses === 5 ? 'Khách Sạn' : `Nhà cấp ${prop.houses}`;
    this._emit('BUILT', { playerId, spaceId, houses: prop.houses });
    this._log(`${player.emoji} ${player.name} xây ${label} tại ${sp.name} (-${formatMoney(sp.houseCost)}).`, 'build', playerId);
    return { ok: true, houses: prop.houses };
  }

  canSellHouse(playerId, spaceId) {
    const player = this.getPlayer(playerId);
    const sp = BOARD_SPACES[spaceId];
    const prop = this.properties[spaceId];
    if (!player || player.bankrupt || !sp || sp.type !== 'property' || !prop) {
      return { ok: false, reason: 'Ô này không có nhà.' };
    }
    if (prop.ownerId !== playerId) return { ok: false, reason: 'Bạn không sở hữu ô đất này.' };
    if (prop.houses <= 0) return { ok: false, reason: 'Chưa có nhà để bán.' };

    const counts = this.groupHouseCounts(sp.group);
    const maxHouses = Math.max(...counts);
    if (prop.houses < maxHouses) {
      return { ok: false, reason: 'Phải bán đều từ ô cao nhất trong bộ màu.' };
    }
    if (prop.houses === 5 && this.bankHouses < 4) {
      return { ok: false, reason: 'Ngân hàng không đủ 4 nhà để đổi lại từ khách sạn.' };
    }
    return { ok: true };
  }

  sellHouse(playerId, spaceId) {
    const chk = this.canSellHouse(playerId, spaceId);
    if (!chk.ok) return { error: chk.reason };

    const player = this.getPlayer(playerId);
    const sp = BOARD_SPACES[spaceId];
    const prop = this.properties[spaceId];
    const refund = Math.floor(sp.houseCost / 2);

    if (prop.houses === 5) {
      prop.houses = 4;
      this.bankHotels += 1;
      this.bankHouses -= 4;
    } else {
      prop.houses -= 1;
      this.bankHouses += 1;
    }
    this._updateCash(player, refund, `Bán nhà ${sp.name}`, spaceId);
    this._log(`${player.emoji} ${player.name} bán 1 nhà tại ${sp.name} (+${formatMoney(refund)}).`, 'build', playerId);
    this._checkDebtAutoSettle(playerId);
    return { ok: true, houses: prop.houses, refund };
  }

  mortgageProperty(playerId, spaceId) {
    const player = this.getPlayer(playerId);
    const sp = BOARD_SPACES[spaceId];
    const prop = this.properties[spaceId];
    if (!player || player.bankrupt || !sp || !prop || prop.ownerId !== playerId) {
      return { error: 'Bạn không sở hữu ô đất này.' };
    }
    if (prop.mortgaged) return { error: 'Đất đã được thế chấp.' };
    if (sp.type === 'property' && this.groupHouseCounts(sp.group).some((h) => h > 0)) {
      return { error: 'Phải bán hết nhà trong bộ màu trước khi thế chấp.' };
    }
    const payout = Math.floor(sp.price / 2);
    prop.mortgaged = true;
    this._updateCash(player, payout, `Thế chấp ${sp.name}`, spaceId);
    this._log(`${player.emoji} ${player.name} thế chấp ${sp.name} nhận ${formatMoney(payout)}.`, 'money', playerId);
    this._checkDebtAutoSettle(playerId);
    return { ok: true, payout };
  }

  unmortgageProperty(playerId, spaceId) {
    const player = this.getPlayer(playerId);
    const sp = BOARD_SPACES[spaceId];
    const prop = this.properties[spaceId];
    if (!player || player.bankrupt || !sp || !prop || prop.ownerId !== playerId) {
      return { error: 'Bạn không sở hữu ô đất này.' };
    }
    if (!prop.mortgaged) return { error: 'Đất chưa bị thế chấp.' };
    const cost = unmortgageCost(sp.price);
    if (player.cash < cost) return { error: `Cần ${formatMoney(cost)} để chuộc đất.` };

    prop.mortgaged = false;
    this._updateCash(player, -cost, `Chuộc ${sp.name}`, spaceId);
    this._log(`${player.emoji} ${player.name} chuộc lại ${sp.name} (-${formatMoney(cost)}).`, 'money', playerId);
    return { ok: true, cost };
  }

  _checkDebtAutoSettle(playerId) {
    if (this.phase === PHASES.DEBT_RESOLUTION && this.debt && this.debt.playerId === playerId) {
      const player = this.getPlayer(playerId);
      if (player && player.cash >= this.debt.amount) {
        this.resolveDebt(playerId);
      }
    }
  }

  resolveDebt(playerId) {
    if (this.phase !== PHASES.DEBT_RESOLUTION || !this.debt || this.debt.playerId !== playerId) {
      return { error: 'Hiện bạn không có khoản nợ cần xử lý.' };
    }
    const player = this.getPlayer(playerId);
    if (player.cash < this.debt.amount) {
      return { error: `Cần thêm ${formatMoney(this.debt.amount - player.cash)} nữa để trả nợ.` };
    }
    const { creditorId, amount, reason, resumePhase, afterPayMove } = this.debt;
    this.debt = null;
    this._updateCash(player, -amount, reason);
    if (creditorId === 'bank') {
      if (this.settings.freeParkingJackpot && reason.includes('Thuế')) {
        this.freeParkingPot += amount;
      }
    } else {
      const creditor = this.getPlayer(creditorId);
      if (creditor && !creditor.bankrupt) {
        this._updateCash(creditor, amount, reason);
      }
    }
    this._log(`${player.emoji} ${player.name} đã xoay đủ tiền và trả nợ ${formatMoney(amount)}!`, 'money', playerId);
    if (afterPayMove) {
      this.phase = PHASES.TURN_END;
      this._emit('JAIL_FREED', { playerId: player.id, method: 'forced_bail' });
      this._movePlayerBy(player, afterPayMove, false);
    } else {
      this.phase = resumePhase || PHASES.TURN_END;
      if (this.phase === PHASES.WAIT_ROLL && !player.inJail && this.consecutiveDoubles > 0) {
        this.hasRolledThisTurn = false;
      }
    }
    return { ok: true };
  }

  declareBankruptcy(playerId) {
    const player = this.getPlayer(playerId);
    if (!player || player.bankrupt) return { error: 'Không hợp lệ.' };
    const creditorId = (this.debt && this.debt.playerId === playerId) ? this.debt.creditorId : 'bank';
    const creditor = creditorId !== 'bank' ? this.getPlayer(creditorId) : null;

    player.bankrupt = true;
    const cashLeft = Math.max(0, player.cash);
    player.cash = 0;

    if (creditor && !creditor.bankrupt) {
      if (cashLeft > 0) this._updateCash(creditor, cashLeft, `Thừa kế từ ${player.name}`);
      creditor.jailCards += player.jailCards;
    }
    player.jailCards = 0;

    for (const [sidStr, prop] of Object.entries(this.properties)) {
      if (prop.ownerId === playerId) {
        const sp = BOARD_SPACES[Number(sidStr)];
        if (sp.type === 'property' && prop.houses > 0) {
          if (prop.houses === 5) this.bankHotels += 1;
          else this.bankHouses += prop.houses;
          prop.houses = 0;
        }
        if (creditor && !creditor.bankrupt) {
          prop.ownerId = creditor.id;
        } else {
          prop.ownerId = null;
          prop.mortgaged = false;
        }
      }
    }

    // Cancel trades involving bankrupt player
    this.trades = this.trades.filter((t) => t.fromId !== playerId && t.toId !== playerId);

    this._emit('BANKRUPT', { playerId, creditorId });
    this._log(
      `${player.emoji} ${player.name} đã PHÁ SẢN${creditor ? ` (tài sản chuyển cho ${creditor.name})` : ''}!`,
      'bankrupt',
      playerId,
    );

    if (this.debt && this.debt.playerId === playerId) {
      this.debt = null;
    }

    const alive = this.getActivePlayers();
    if (alive.length === 1) {
      this.winnerId = alive[0].id;
      this.phase = PHASES.GAME_OVER;
      this._emit('GAME_OVER', { winnerId: this.winnerId });
      this._log(`CHÚC MỪNG ${alive[0].emoji} ${alive[0].name} ĐÃ CHIẾN THẮNG!`, 'win', alive[0].id);
      return { ok: true, gameOver: true, winnerId: this.winnerId };
    }

    if (this.getCurrentPlayer()?.id === playerId) {
      this._advanceTurnInternal();
    }
    return { ok: true };
  }

  proposeTrade(fromId, toId, offer = {}) {
    if (this.phase === PHASES.LOBBY || this.phase === PHASES.GAME_OVER) {
      return { error: 'Không thể giao dịch lúc này.' };
    }
    const from = this.getPlayer(fromId);
    const to = this.getPlayer(toId);
    if (!from || !to || from.bankrupt || to.bankrupt || fromId === toId) {
      return { error: 'Người nhận giao dịch không hợp lệ.' };
    }
    const trade = {
      id: `tr_${this.tradeSeq++}`,
      fromId,
      toId,
      giveCash: Math.max(0, Math.floor(Number(offer.giveCash) || 0)),
      receiveCash: Math.max(0, Math.floor(Number(offer.receiveCash) || 0)),
      giveProperties: Array.isArray(offer.giveProperties) ? offer.giveProperties.map(Number) : [],
      receiveProperties: Array.isArray(offer.receiveProperties) ? offer.receiveProperties.map(Number) : [],
      giveJailCards: Math.max(0, Math.floor(Number(offer.giveJailCards) || 0)),
      receiveJailCards: Math.max(0, Math.floor(Number(offer.receiveJailCards) || 0)),
      createdAt: this.now(),
    };
    const valid = this._validateTrade(trade);
    if (valid.error) return valid;

    this.trades.push(trade);
    this._emit('TRADE_PROPOSED', { trade });
    this._log(`${from.emoji} ${from.name} gửi đề nghị giao dịch tới ${to.emoji} ${to.name}.`, 'trade', fromId);
    return { ok: true, trade };
  }

  _validateTrade(trade) {
    const from = this.getPlayer(trade.fromId);
    const to = this.getPlayer(trade.toId);
    if (!from || !to || from.bankrupt || to.bankrupt) return { error: 'Người chơi không còn hợp lệ.' };
    if (from.cash < trade.giveCash) return { error: `${from.name} không đủ tiền mặt.` };
    if (to.cash < trade.receiveCash) return { error: `${to.name} không đủ tiền mặt.` };
    if (from.jailCards < trade.giveJailCards) return { error: `${from.name} không đủ Thẻ Ra Tù.` };
    if (to.jailCards < trade.receiveJailCards) return { error: `${to.name} không đủ Thẻ Ra Tù.` };

    for (const sid of trade.giveProperties) {
      const sp = BOARD_SPACES[sid];
      const prop = this.properties[sid];
      if (!sp || !prop || prop.ownerId !== from.id) return { error: `${from.name} không sở hữu ${sp?.name || sid}.` };
      if (sp.type === 'property' && this.groupHouseCounts(sp.group).some((h) => h > 0)) {
        return { error: `Phải bán hết nhà trong bộ màu của ${sp.name} trước khi giao dịch.` };
      }
    }
    for (const sid of trade.receiveProperties) {
      const sp = BOARD_SPACES[sid];
      const prop = this.properties[sid];
      if (!sp || !prop || prop.ownerId !== to.id) return { error: `${to.name} không sở hữu ${sp?.name || sid}.` };
      if (sp.type === 'property' && this.groupHouseCounts(sp.group).some((h) => h > 0)) {
        return { error: `Phải bán hết nhà trong bộ màu của ${sp.name} trước khi giao dịch.` };
      }
    }
    return { ok: true };
  }

  respondTrade(playerId, tradeId, accept) {
    const idx = this.trades.findIndex((t) => t.id === tradeId);
    if (idx === -1) return { error: 'Đề nghị giao dịch không còn tồn tại.' };
    const trade = this.trades[idx];
    if (trade.toId !== playerId && !(trade.fromId === playerId && !accept)) {
      return { error: 'Bạn không có quyền phản hồi giao dịch này.' };
    }
    this.trades.splice(idx, 1);

    const from = this.getPlayer(trade.fromId);
    const to = this.getPlayer(trade.toId);
    if (!accept) {
      this._log(`${to?.name || 'Người chơi'} đã từ chối giao dịch với ${from?.name || ''}.`, 'trade', playerId);
      this._emit('TRADE_RESOLVED', { tradeId, accepted: false });
      return { ok: true, accepted: false };
    }

    const valid = this._validateTrade(trade);
    if (valid.error) return valid;

    if (trade.giveCash > 0) {
      this._updateCash(from, -trade.giveCash, 'Giao dịch');
      this._updateCash(to, trade.giveCash, 'Giao dịch');
    }
    if (trade.receiveCash > 0) {
      this._updateCash(to, -trade.receiveCash, 'Giao dịch');
      this._updateCash(from, trade.receiveCash, 'Giao dịch');
    }
    for (const sid of trade.giveProperties) {
      this.properties[sid].ownerId = to.id;
    }
    for (const sid of trade.receiveProperties) {
      this.properties[sid].ownerId = from.id;
    }
    from.jailCards = from.jailCards - trade.giveJailCards + trade.receiveJailCards;
    to.jailCards = to.jailCards - trade.receiveJailCards + trade.giveJailCards;

    this._emit('TRADE_RESOLVED', { tradeId, accepted: true });
    this._log(`Giao dịch thành công giữa ${from.emoji} ${from.name} và ${to.emoji} ${to.name}!`, 'trade', to.id);
    this._checkDebtAutoSettle(from.id);
    this._checkDebtAutoSettle(to.id);
    return { ok: true, accepted: true };
  }

  endTurn(playerId) {
    const chk = this._assertCurrentTurn(playerId);
    if (chk.error) return chk;
    if (this.phase !== PHASES.TURN_END) {
      return { error: 'Chưa thể kết thúc lượt lúc này.' };
    }
    this._advanceTurnInternal();
    return { ok: true };
  }

  _advanceTurnInternal() {
    const len = this.players.length;
    if (len === 0) return;
    let next = (this.currentPlayerIndex + 1) % len;
    let guard = 0;
    while (this.players[next].bankrupt && guard < len) {
      next = (next + 1) % len;
      guard += 1;
    }
    if (next <= this.currentPlayerIndex) {
      this.turnNumber += 1;
    }
    this.currentPlayerIndex = next;
    this.consecutiveDoubles = 0;
    this.hasRolledThisTurn = false;
    this.pendingBuySpaceId = null;
    this.phase = PHASES.WAIT_ROLL;

    const cur = this.getCurrentPlayer();
    this._emit('TURN_CHANGED', { playerId: cur.id, turnNumber: this.turnNumber });
    this._log(`Lượt của ${cur.emoji} ${cur.name}`, 'turn', cur.id);
  }

  getState() {
    return {
      phase: this.phase,
      settings: this.settings,
      players: this.players.map((p) => ({
        ...p,
        netWorth: this.computeNetWorth(p.id),
      })),
      properties: this.properties,
      currentPlayerId: this.getCurrentPlayer()?.id || null,
      turnNumber: this.turnNumber,
      consecutiveDoubles: this.consecutiveDoubles,
      lastDice: this.lastDice,
      freeParkingPot: this.freeParkingPot,
      bankHouses: this.bankHouses,
      bankHotels: this.bankHotels,
      pendingBuySpaceId: this.pendingBuySpaceId,
      auction: this.auction ? { ...this.auction } : null,
      debt: this.debt ? { ...this.debt } : null,
      trades: this.trades.map((t) => ({ ...t })),
      winnerId: this.winnerId,
      lastCard: this.lastCard,
      eventSeq: this.eventSeq,
      recentEvents: this.recentEvents.slice(-20),
      logs: this.logs.slice(-50),
    };
  }
}
