import { DUEL_BOARD_SPACES, MAX_TRAPS_PER_PLAYER, SABOTAGE_CARDS } from './duelData.js';
import { DUEL_PHASES } from './duelEngine.js';

function pickWeighted(items, rng) {
  const total = items.reduce((s, it) => s + it.w, 0);
  let r = rng() * total;
  for (const it of items) {
    r -= it.w;
    if (r <= 0) return it.v;
  }
  return items[0].v;
}

export function runDuelBotStep(game) {
  const rng = game.rng || Math.random;

  if (game.phase === DUEL_PHASES.SKILL_CHECK && game.skillCheck) {
    const actor = game.getPlayer(game.skillCheck.playerId);
    if (!actor || !actor.isBot) return false;
    const hitChance = actor.personality === 'aggressive' ? 0.72 : actor.personality === 'cautious' ? 0.65 : 0.68;
    const hit = rng() < hitChance;
    const pos = hit
      ? game.skillCheck.zoneStart + game.skillCheck.zoneWidth * 0.5
      : (game.skillCheck.zoneStart > 0.5 ? 0.1 : 0.92);
    game.submitSkillCheck(actor.id, pos);
    return true;
  }

  if (game.phase === DUEL_PHASES.BUY_OR_BUILD && game.pendingBuy) {
    const bot = game.getPlayer(game.pendingBuy.playerId);
    if (!bot || !bot.isBot) return false;
    const sp = DUEL_BOARD_SPACES[game.pendingBuy.spaceId];
    if (game.pendingBuy.mode === 'upgrade') {
      if (bot.cash >= sp.houseCost + 1200) {
        game.chooseBuyOrBuild(bot.id, 'upgrade');
      } else {
        game.chooseBuyOrBuild(bot.id, 'skip');
      }
      return true;
    }

    const canTrap = game.countTraps(bot.id) < MAX_TRAPS_PER_PLAYER && bot.cash >= sp.trapCost;
    const canReal = bot.cash >= sp.price;
    const trapProb = bot.personality === 'aggressive' ? 0.36 : bot.personality === 'cautious' ? 0.25 : 0.3;

    if (canTrap && (!canReal || rng() < trapProb)) {
      const trapChoices = ['steal', 'kick_go', 'lock_max'];
      const chosenTrap = trapChoices[Math.floor(rng() * trapChoices.length)];
      game.chooseBuyOrBuild(bot.id, 'trap', chosenTrap);
      return true;
    }
    if (canReal) {
      game.chooseBuyOrBuild(bot.id, 'real');
      return true;
    }
    game.chooseBuyOrBuild(bot.id, 'skip');
    return true;
  }

  if (game.phase === DUEL_PHASES.BLIND_TAX && game.blindTax) {
    const bt = game.blindTax;
    const participants = [bt.guestId, bt.landlordId];
    for (const pid of participants) {
      const p = game.getPlayer(pid);
      if (!p || !p.isBot || bt.choices[pid]) continue;
      const isLandlord = pid === bt.landlordId;
      let weights;
      if (isLandlord) {
        weights = p.personality === 'aggressive'
          ? [{ v: 'light', w: 2 }, { v: 'normal', w: 3 }, { v: 'gouge', w: 5 }]
          : p.personality === 'cautious'
            ? [{ v: 'light', w: 4 }, { v: 'normal', w: 4 }, { v: 'gouge', w: 2 }]
            : [{ v: 'light', w: 3 }, { v: 'normal', w: 4 }, { v: 'gouge', w: 3 }];
      } else {
        weights = [{ v: 'light', w: 3 }, { v: 'normal', w: 4 }, { v: 'gouge', w: 3 }];
      }
      game.pickBlindTax(pid, pickWeighted(weights, rng));
      return true;
    }
    return false;
  }

  if (game.phase === DUEL_PHASES.CHOOSE_CARD) {
    for (const bot of game.players) {
      if (!bot.isBot || game.pendingMoveChoices[bot.id] !== undefined) continue;

      // Occasionally use a sabotage card before locking move card
      if (bot.sabotageCards.length > 0 && rng() < 0.25) {
        for (const card of bot.sabotageCards) {
          const meta = SABOTAGE_CARDS[card.id];
          if (!meta.needsTarget) {
            const res = game.startSabotage(bot.id, card.uid, null);
            if (res.ok) return true;
          } else {
            const targets = game.getValidTargets(bot.id, card.id);
            if (targets.length > 0) {
              const target = targets[Math.floor(rng() * targets.length)];
              const res = game.startSabotage(bot.id, card.uid, target);
              if (res.ok) return true;
            }
          }
        }
      }

      const validCards = bot.hand.filter((c) => c !== bot.lockedCard);
      const choices = validCards.length > 0 ? validCards : bot.hand;
      let bestCard = choices[0];
      let bestScore = -9999;

      for (const card of choices) {
        const destId = (bot.position + card) % DUEL_BOARD_SPACES.length;
        const sp = DUEL_BOARD_SPACES[destId];
        const passedGo = bot.position + card >= DUEL_BOARD_SPACES.length;
        let score = passedGo ? 32 : 0;
        score += rng() * 14; // unpredictability!

        if (sp.type === 'festival') score += 30;
        else if (sp.type === 'sabotage_draw' || sp.type === 'sabotage_shop') score += 22;
        else if (sp.type === 'mystery') score += 10;
        else if (sp.type === 'tax') score -= 24;
        else if (sp.type === 'property') {
          const pr = game.properties[destId];
          if (!pr.ownerId) score += bot.cash >= sp.price ? 34 : 14;
          else if (pr.ownerId === bot.id) score += (!pr.isTrap && pr.houses < 3) ? 18 : 2;
          else score -= 18 + (pr.houses || 0) * 14;
        }

        if (score > bestScore) {
          bestScore = score;
          bestCard = card;
        }
      }

      game.pickMoveCard(bot.id, bestCard);
      return true;
    }
  }

  return false;
}
