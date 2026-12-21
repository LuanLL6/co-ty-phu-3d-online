import test from 'node:test';
import assert from 'node:assert/strict';
import { DUEL_BOARD_SPACES, DUEL_COLOR_GROUPS, MAX_TRAPS_PER_PLAYER } from '../server/duelData.js';
import { DuelGame, DUEL_PHASES } from '../server/duelEngine.js';

function createDuelGame(options = {}) {
  const g = new DuelGame({ rng: () => 0.35, ...options });
  g.addPlayer({ id: 'p1', name: 'An' });
  g.addPlayer({ id: 'p2', name: 'Bình' });
  assert.equal(g.startGame().ok, true);
  return g;
}

test('duel board has 20 spaces and 6 valid color pairs', () => {
  assert.equal(DUEL_BOARD_SPACES.length, 20);
  for (let i = 0; i < 20; i += 1) assert.equal(DUEL_BOARD_SPACES[i].id, i);
  const grouped = Object.values(DUEL_COLOR_GROUPS).flatMap((grp) => grp.spaces);
  assert.equal(grouped.length, 12);
});

test('number card deck refills after 5/6 cards so last card is never 100% predictable', () => {
  const g = createDuelGame();
  const p1 = g.getPlayer('p1');
  const p2 = g.getPlayer('p2');

  const moves1 = [1, 2, 3, 4, 5];
  const moves2 = [2, 3, 4, 5, 6];
  for (let i = 0; i < 5; i += 1) {
    g.phase = DUEL_PHASES.CHOOSE_CARD;
    g.pendingMoveChoices = {};
    g.pickMoveCard('p1', moves1[i]);
    g.pickMoveCard('p2', moves2[i]);
  }
  assert.equal(p1.hand.length, 6);
  assert.equal(p1.usedCards.length, 0);
  assert.equal(p2.hand.length, 6);
});

test('matching cards trigger head-on collision swap (and same-space knockback)', () => {
  const g = createDuelGame();
  const p1 = g.getPlayer('p1');
  const p2 = g.getPlayer('p2');

  // Same starting space (0) -> knockback to 19
  g.pickMoveCard('p1', 3);
  g.pickMoveCard('p2', 3);
  assert.equal(p1.position, 19);
  assert.equal(p2.position, 19);

  // Different positions -> swap!
  p1.position = 2;
  p2.position = 10;
  g.phase = DUEL_PHASES.CHOOSE_CARD;
  g.pendingMoveChoices = {};
  g.pickMoveCard('p1', 4);
  g.pickMoveCard('p2', 4);
  assert.equal(p1.position, 10);
  assert.equal(p2.position, 2);
});

test('anti-cheat getStateFor hides trap info and unrevealed choices from opponent', () => {
  const g = createDuelGame();
  // p1 places trap on space 1
  g.properties[1] = { ownerId: 'p1', houses: 1, isTrap: true, trapType: 'steal' };
  // p1 locks card 5
  g.pickMoveCard('p1', 5);

  const s1 = g.getStateFor('p1');
  const s2 = g.getStateFor('p2');

  assert.equal(s1.properties[1].isTrap, true);
  assert.equal(s1.properties[1].trapType, 'steal');
  assert.equal(s2.properties[1].isTrap, false);
  assert.equal(s2.properties[1].trapType, null);
  assert.equal(s2.properties[1].houses, 1); // looks identical to real house!

  const s2SelfP1View = s2.players.find((p) => p.id === 'p1');
  assert.equal(s2SelfP1View.myMoveChoice, null);
  assert.equal(s2SelfP1View.moveLocked, true);
  assert.equal(s2SelfP1View.hand, null);
});

test('trap house respects max 3 cap, triggers effect, and disappears after 1 use', () => {
  const g = createDuelGame();
  const p1 = g.getPlayer('p1');
  const p2 = g.getPlayer('p2');

  g.properties[1] = { ownerId: 'p1', houses: 1, isTrap: true, trapType: 'steal' };
  g.properties[2] = { ownerId: 'p1', houses: 1, isTrap: true, trapType: 'kick_go' };
  g.properties[4] = { ownerId: 'p1', houses: 1, isTrap: true, trapType: 'lock_max' };
  assert.equal(g.countTraps('p1'), MAX_TRAPS_PER_PLAYER);

  // Cannot build 4th trap
  g.phase = DUEL_PHASES.BUY_OR_BUILD;
  g.pendingBuy = { playerId: 'p1', spaceId: 6, mode: 'buy' };
  assert.ok(g.chooseBuyOrBuild('p1', 'trap', 'steal').error);

  // p2 triggers lock_max trap on space 4
  g.pendingBuy = null;
  g.resolutionQueue = [{ playerId: 'p2', spaceId: 4 }];
  g._advanceResolution();
  assert.equal(p2.lockedCard, 6);
  assert.equal(p2.lockTurns, 2);
  assert.equal(g.properties[4].isTrap, false);
  assert.equal(g.properties[4].houses, 0);

  // p2 triggers kick_go trap on space 2
  const cashBefore = p2.cash;
  g.resolutionQueue = [{ playerId: 'p2', spaceId: 2 }];
  g._advanceResolution();
  assert.equal(p2.position, 0);
  assert.equal(p2.cash, cashBefore - 400);
  assert.equal(g.properties[2].isTrap, false);

  // p2 triggers steal trap on space 1 (35% clamped 600..3500)
  p2.cash = 4000;
  const p1CashBefore = p1.cash;
  g.resolutionQueue = [{ playerId: 'p2', spaceId: 1 }];
  g._advanceResolution();
  assert.equal(p2.cash, 2600);
  assert.equal(p1.cash, p1CashBefore + 1400);
  assert.equal(g.properties[1].isTrap, false);
});

test('blind tax rewards exact guess with free stay + downgrade + gouge penalty, and punishes miss 1.5x', () => {
  const g = createDuelGame();
  const p1 = g.getPlayer('p1');
  const p2 = g.getPlayer('p2');

  // Real house level 2 on space 18 (Hà Nội, baseRent=1200, mult=1.8 -> 2160)
  g.properties[18] = { ownerId: 'p1', houses: 2, isTrap: false, trapType: null };
  g.resolutionQueue = [{ playerId: 'p2', spaceId: 18 }];
  g._advanceResolution();
  assert.equal(g.phase, DUEL_PHASES.BLIND_TAX);

  const p1Start = p1.cash;
  const p2Start = p2.cash;
  // Exact guess on 'gouge' -> free + downgrade to 1 + landlord pays gougePenalty
  g.pickBlindTax('p1', 'gouge');
  g.pickBlindTax('p2', 'gouge');
  assert.equal(g.properties[18].houses, 1);
  assert.ok(p2.cash > p2Start);
  assert.ok(p1.cash < p1Start);

  // Miss guess -> guest pays 1.5x of chosen tier
  g.resolutionQueue = [{ playerId: 'p2', spaceId: 18 }];
  g._advanceResolution();
  assert.equal(g.phase, DUEL_PHASES.BLIND_TAX);
  const p2BeforeMiss = p2.cash;
  g.pickBlindTax('p1', 'normal');
  g.pickBlindTax('p2', 'light');
  assert.equal(p2BeforeMiss - p2.cash, 1800); // 1200 * 1.0 * 1.5 = 1800
});

test('2-second skill check applies sabotage on hit and backfires on miss', () => {
  const g = createDuelGame();
  const p1 = g.getPlayer('p1');
  const p2 = g.getPlayer('p2');

  p1.sabotageCards = [{ uid: 't1', id: 'bomb' }, { uid: 't2', id: 'bomb' }];
  const p1Start = p1.cash;
  const p2Start = p2.cash;

  // Hit!
  const s1 = g.startSabotage('p1', 't1', null);
  assert.equal(s1.ok, true);
  assert.equal(g.phase, DUEL_PHASES.SKILL_CHECK);
  g.submitSkillCheck('p1', g.skillCheck.zoneStart + g.skillCheck.zoneWidth * 0.5);
  assert.equal(p2.cash, p2Start - 1200);
  assert.equal(p1.cash, p1Start);
  assert.equal(g.phase, DUEL_PHASES.CHOOSE_CARD);

  // Miss! (backfire)
  g.startSabotage('p1', 't2', null);
  g.submitSkillCheck('p1', -0.5);
  assert.equal(p1.cash, p1Start - 900);
  assert.equal(g.phase, DUEL_PHASES.CHOOSE_CARD);
});

test('game ends cleanly at maxRounds picking higher net worth winner', () => {
  const g = createDuelGame({ maxRounds: 8 });
  const p1 = g.getPlayer('p1');
  const p2 = g.getPlayer('p2');
  p1.cash = 15000;
  p2.cash = 8000;
  g.turnNumber = 8;
  g._startNextRoundOrEnd();
  assert.equal(g.phase, DUEL_PHASES.GAME_OVER);
  assert.equal(g.winnerId, 'p1');
});
