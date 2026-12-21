import { BOARD_SPACES, COLOR_GROUPS } from './boardData.js';
import { PHASES, JAIL_BAIL, AUCTION_MIN_BID, unmortgageCost } from './gameEngine.js';

const RESERVE_BY_PERSONALITY = {
  aggressive: 1500,
  balanced: 2500,
  cautious: 4000,
};

function getReserve(bot) {
  return RESERVE_BY_PERSONALITY[bot.personality] ?? 2500;
}

function wouldCompleteMonopoly(game, playerId, spaceId) {
  const sp = BOARD_SPACES[spaceId];
  if (!sp || sp.type !== 'property') return false;
  const grp = COLOR_GROUPS[sp.group];
  if (!grp) return false;
  const ownedOther = grp.spaces.filter(
    (sid) => sid !== spaceId && game.properties[sid]?.ownerId === playerId,
  ).length;
  return ownedOther === grp.spaces.length - 1;
}

function countGroupOwnedBy(game, playerId, groupKey) {
  const grp = COLOR_GROUPS[groupKey];
  if (!grp) return 0;
  return grp.spaces.filter((sid) => game.properties[sid]?.ownerId === playerId).length;
}

/**
 * Computes and executes ONE action for the current bot (or any bot in an auction/trade).
 * Returns true if an action was executed, false otherwise.
 */
export function runBotStep(game) {
  if (game.phase === PHASES.LOBBY || game.phase === PHASES.GAME_OVER) return false;

  // 1. Handle any pending trade addressed to a bot
  for (const trade of game.trades) {
    const to = game.getPlayer(trade.toId);
    if (to && to.isBot && !to.bankrupt) {
      const accept = evaluateTradeForBot(game, to, trade);
      game.respondTrade(to.id, trade.id, accept);
      return true;
    }
  }

  // 2. Handle active auction
  if (game.phase === PHASES.AUCTION && game.auction) {
    const { spaceId, highestBid, highestBidderId, passedIds, eligibleIds } = game.auction;
    const sp = BOARD_SPACES[spaceId];
    for (const pid of eligibleIds) {
      if (passedIds.includes(pid) || pid === highestBidderId) continue;
      const bot = game.getPlayer(pid);
      if (!bot || !bot.isBot || bot.bankrupt) continue;

      const completes = wouldCompleteMonopoly(game, bot.id, spaceId);
      const factor = completes ? 1.45 : (bot.personality === 'aggressive' ? 1.1 : bot.personality === 'cautious' ? 0.85 : 0.98);
      const maxPrice = Math.min(Math.floor(sp.price * factor), Math.max(0, bot.cash - 500));
      const nextBid = highestBid === 0 ? AUCTION_MIN_BID : highestBid + 100;

      if (nextBid <= maxPrice && nextBid <= bot.cash) {
        game.placeBid(bot.id, nextBid);
      } else {
        game.passAuction(bot.id);
      }
      return true;
    }
    return false;
  }

  // 3. Current turn bot
  const cur = game.getCurrentPlayer();
  if (!cur || !cur.isBot || cur.bankrupt) return false;

  if (game.phase === PHASES.DEBT_RESOLUTION && game.debt && game.debt.playerId === cur.id) {
    return solveDebtStep(game, cur);
  }

  if (game.phase === PHASES.WAIT_ROLL) {
    if (cur.inJail) {
      if (cur.jailCards > 0) {
        game.useJailCard(cur.id);
        return true;
      }
      const unownedLeft = Object.values(game.properties).filter((p) => !p.ownerId).length;
      if (unownedLeft > 10 && cur.cash >= JAIL_BAIL + getReserve(cur)) {
        game.payJailBail(cur.id);
        return true;
      }
    }
    game.rollDice(cur.id);
    return true;
  }

  if (game.phase === PHASES.BUY_OR_AUCTION && game.pendingBuySpaceId !== null) {
    const sid = game.pendingBuySpaceId;
    const sp = BOARD_SPACES[sid];
    const completes = wouldCompleteMonopoly(game, cur.id, sid);
    const reserve = completes ? 300 : getReserve(cur) * 0.4;
    if (cur.cash >= sp.price && (cur.cash - sp.price >= reserve || completes)) {
      game.buyProperty(cur.id);
    } else {
      game.declineProperty(cur.id);
    }
    return true;
  }

  if (game.phase === PHASES.TURN_END) {
    // Opportunity to build houses evenly or unmortgage before ending turn
    if (tryBuildHouseForBot(game, cur)) return true;
    if (tryUnmortgageForBot(game, cur)) return true;
    game.endTurn(cur.id);
    return true;
  }

  return false;
}

function tryBuildHouseForBot(game, bot) {
  const reserve = getReserve(bot);
  const candidates = [];
  for (const [sidStr, prop] of Object.entries(game.properties)) {
    const sid = Number(sidStr);
    const sp = BOARD_SPACES[sid];
    if (prop.ownerId === bot.id && sp.type === 'property' && game.canBuildHouse(bot.id, sid).ok) {
      if (bot.cash - sp.houseCost >= reserve) {
        candidates.push({ sid, sp, houses: prop.houses });
      }
    }
  }
  if (candidates.length === 0) return false;
  candidates.sort((a, b) => a.houses - b.houses || b.sp.price - a.sp.price);
  game.buildHouse(bot.id, candidates[0].sid);
  return true;
}

function tryUnmortgageForBot(game, bot) {
  const reserve = getReserve(bot);
  for (const [sidStr, prop] of Object.entries(game.properties)) {
    const sid = Number(sidStr);
    const sp = BOARD_SPACES[sid];
    if (prop.ownerId === bot.id && prop.mortgaged) {
      const cost = unmortgageCost(sp.price);
      if (bot.cash - cost >= reserve) {
        game.unmortgageProperty(bot.id, sid);
        return true;
      }
    }
  }
  return false;
}

function solveDebtStep(game, bot) {
  if (bot.cash >= game.debt.amount) {
    game.resolveDebt(bot.id);
    return true;
  }
  // 1. Mortgage non-monopoly unmortgaged properties first
  for (const [sidStr, prop] of Object.entries(game.properties)) {
    const sid = Number(sidStr);
    const sp = BOARD_SPACES[sid];
    if (prop.ownerId === bot.id && !prop.mortgaged) {
      const inMonopoly = sp.group && game.hasFullGroup(bot.id, sp.group);
      if (!inMonopoly && (!sp.group || game.groupHouseCounts(sp.group).every((h) => h === 0))) {
        const res = game.mortgageProperty(bot.id, sid);
        if (res.ok) return true;
      }
    }
  }
  // 2. Sell houses evenly
  for (const [sidStr, prop] of Object.entries(game.properties)) {
    const sid = Number(sidStr);
    if (prop.ownerId === bot.id && prop.houses > 0 && game.canSellHouse(bot.id, sid).ok) {
      const res = game.sellHouse(bot.id, sid);
      if (res.ok) return true;
    }
  }
  // 3. Mortgage any remaining property
  for (const [sidStr, prop] of Object.entries(game.properties)) {
    const sid = Number(sidStr);
    if (prop.ownerId === bot.id && !prop.mortgaged) {
      const res = game.mortgageProperty(bot.id, sid);
      if (res.ok) return true;
    }
  }
  // 4. Cannot raise enough -> bankrupt
  game.declareBankruptcy(bot.id);
  return true;
}

function evaluateTradeForBot(game, bot, trade) {
  const valueOf = (cash, props, cards, receiverId) => {
    let val = cash + cards * 400;
    for (const sid of props) {
      const sp = BOARD_SPACES[sid];
      const prop = game.properties[sid];
      let pVal = prop.mortgaged ? sp.price * 0.45 : sp.price;
      if (sp.group) {
        if (wouldCompleteMonopoly(game, receiverId, sid)) pVal *= 1.5;
        else if (countGroupOwnedBy(game, receiverId, sp.group) > 0) pVal *= 1.2;
      }
      val += pVal;
    }
    return val;
  };
  const gain = valueOf(trade.giveCash, trade.giveProperties, trade.giveJailCards, bot.id);
  const loss = valueOf(trade.receiveCash, trade.receiveProperties, trade.receiveJailCards, trade.fromId);
  return gain >= loss * 1.15;
}
