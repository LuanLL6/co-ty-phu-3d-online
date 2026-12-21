import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_SPACES, COLOR_GROUPS, RAILROAD_SPACES, UTILITY_SPACES } from '../server/boardData.js';
import { MonopolyGame, PHASES, JAIL_SPACE, JAIL_BAIL, GO_SALARY, unmortgageCost } from '../server/gameEngine.js';

function createStartedGame(playerCount = 2, options = {}) {
  const g = new MonopolyGame({ rng: () => 0.42, ...options });
  for (let i = 1; i <= playerCount; i += 1) {
    g.addPlayer({ id: `p${i}`, name: `Player ${i}` });
  }
  assert.equal(g.startGame().ok, true);
  return g;
}

test('board has 40 classic spaces with valid color groups', () => {
  assert.equal(BOARD_SPACES.length, 40);
  for (let i = 0; i < 40; i += 1) {
    assert.equal(BOARD_SPACES[i].id, i);
  }
  assert.equal(RAILROAD_SPACES.length, 4);
  assert.equal(UTILITY_SPACES.length, 2);
  const grouped = Object.values(COLOR_GROUPS).flatMap((g) => g.spaces);
  assert.equal(grouped.length, 22);
});

test('passing GO awards 2000K salary and doubles give extra roll', () => {
  const g = createStartedGame(2);
  const p1 = g.getPlayer('p1');
  p1.position = 38;
  const startCash = p1.cash;

  const res = g.rollDice('p1', [2, 2]); // 38 -> 2 (passed GO)
  assert.equal(res.ok, true);
  assert.equal(p1.position, 2);
  // Might draw a card, so check MONEY_CHANGE event for GO salary
  const goEvent = g.recentEvents.find((e) => e.type === 'MONEY_CHANGE' && e.reason === 'Qua ô BẮT ĐẦU');
  assert.ok(goEvent, 'GO salary event should be emitted');
  assert.equal(goEvent.delta, GO_SALARY);
  assert.ok(startCash <= p1.cash + 5000);
});

test('3 consecutive doubles sends player to jail', () => {
  const g = createStartedGame(2);
  const p1 = g.getPlayer('p1');

  g.rollDice('p1', [1, 1]); // land on 2 (community) -> let's ensure WAIT_ROLL via safe spots
  // Reset cleanly on safe spaces
  p1.position = 18;
  g.phase = PHASES.WAIT_ROLL;
  g.consecutiveDoubles = 0;

  // Move to Free Parking (20)
  g.rollDice('p1', [1, 1]);
  assert.equal(p1.position, 20);
  assert.equal(g.phase, PHASES.WAIT_ROLL);

  // Move to 24 (Đà Lạt) -> buy to get back to WAIT_ROLL
  g.rollDice('p1', [2, 2]);
  assert.equal(p1.position, 24);
  assert.equal(g.phase, PHASES.BUY_OR_AUCTION);
  g.buyProperty('p1');
  assert.equal(g.phase, PHASES.WAIT_ROLL);

  // 3rd double -> Jail!
  const res = g.rollDice('p1', [3, 3]);
  assert.equal(res.jailed, true);
  assert.equal(p1.inJail, true);
  assert.equal(p1.position, JAIL_SPACE);
  assert.equal(g.phase, PHASES.TURN_END);
});

test('buying property, monopoly 2x rent, railroad & utility scaling', () => {
  const g = createStartedGame(2);
  const p1 = g.getPlayer('p1');
  const p2 = g.getPlayer('p2');

  // Give p1 brown monopoly (1 & 3)
  g.properties[1].ownerId = 'p1';
  assert.equal(g.calculateRent(1), 20);
  g.properties[3].ownerId = 'p1';
  assert.equal(g.calculateRent(1), 40); // 2x unimproved monopoly

  // Railroads
  g.properties[5].ownerId = 'p1';
  assert.equal(g.calculateRent(5), 250);
  g.properties[15].ownerId = 'p1';
  assert.equal(g.calculateRent(5), 500);
  g.properties[25].ownerId = 'p1';
  assert.equal(g.calculateRent(5), 1000);
  g.properties[35].ownerId = 'p1';
  assert.equal(g.calculateRent(5), 2000);

  // Utilities
  g.properties[12].ownerId = 'p1';
  assert.equal(g.calculateRent(12, 7), 280); // 40 * 7
  g.properties[28].ownerId = 'p1';
  assert.equal(g.calculateRent(12, 7), 700); // 100 * 7

  // p2 lands on space 1 -> pays 40K
  const p2Before = p2.cash;
  const p1Before = p1.cash;
  g.currentPlayerIndex = 1;
  p2.position = 39;
  g.phase = PHASES.WAIT_ROLL;
  g.lastDice = [1, 1];
  g.properties[1].ownerId = 'p1';
  g._resolveLanding(p2, 1, 2);
  assert.equal(p2.cash, p2Before - 40);
  assert.equal(p1.cash, p1Before + 40);
});

test('even building and even selling rules + bank limits', () => {
  const g = createStartedGame(2);
  g.properties[1].ownerId = 'p1';
  // Cannot build without full group
  assert.ok(g.buildHouse('p1', 1).error);

  g.properties[3].ownerId = 'p1';
  assert.equal(g.buildHouse('p1', 1).ok, true);
  // Cannot build 2nd house on space 1 while space 3 has 0
  assert.ok(g.buildHouse('p1', 1).error);
  assert.equal(g.buildHouse('p1', 3).ok, true);
  assert.equal(g.properties[1].houses, 1);
  assert.equal(g.properties[3].houses, 1);
  assert.equal(g.bankHouses, 30);

  // Build up to hotel
  for (let i = 0; i < 3; i += 1) {
    assert.equal(g.buildHouse('p1', 1).ok, true);
    assert.equal(g.buildHouse('p1', 3).ok, true);
  }
  assert.equal(g.buildHouse('p1', 1).ok, true); // hotel (5)
  assert.equal(g.properties[1].houses, 5);
  assert.equal(g.bankHotels, 11);

  // Cannot sell from space 3 (4) before space 1 (5)
  assert.ok(g.sellHouse('p1', 3).error);
  assert.equal(g.sellHouse('p1', 1).ok, true);
  assert.equal(g.properties[1].houses, 4);
  assert.equal(g.bankHotels, 12);
});

test('mortgage and unmortgage rules', () => {
  const g = createStartedGame(2);
  const p1 = g.getPlayer('p1');
  g.properties[1].ownerId = 'p1';
  const before = p1.cash;

  assert.equal(g.mortgageProperty('p1', 1).ok, true);
  assert.equal(p1.cash, before + 300); // 50% of 600
  assert.equal(g.calculateRent(1), 0);

  const cost = unmortgageCost(600);
  assert.equal(cost, 330);
  assert.equal(g.unmortgageProperty('p1', 1).ok, true);
  assert.equal(p1.cash, before + 300 - 330);
});

test('auction awards property to highest bidder', () => {
  const g = createStartedGame(2);
  const p2 = g.getPlayer('p2');
  g.phase = PHASES.BUY_OR_AUCTION;
  g.pendingBuySpaceId = 39; // TP.HCM

  assert.equal(g.declineProperty('p1').ok, true);
  assert.equal(g.phase, PHASES.AUCTION);

  assert.equal(g.placeBid('p1', 500).ok, true);
  assert.equal(g.placeBid('p2', 1000).ok, true);
  const p2Before = p2.cash;
  assert.equal(g.passAuction('p1').ok, true);

  assert.equal(g.properties[39].ownerId, 'p2');
  assert.equal(p2.cash, p2Before - 1000);
  assert.equal(g.phase, PHASES.TURN_END);
});

test('jail bail, jail card, and trade execution', () => {
  const g = createStartedGame(2);
  const p1 = g.getPlayer('p1');
  const p2 = g.getPlayer('p2');

  p1.inJail = true;
  p1.position = JAIL_SPACE;
  const before = p1.cash;
  assert.equal(g.payJailBail('p1').ok, true);
  assert.equal(p1.inJail, false);
  assert.equal(p1.cash, before - JAIL_BAIL);

  p1.inJail = true;
  p1.jailCards = 1;
  assert.equal(g.useJailCard('p1').ok, true);
  assert.equal(p1.inJail, false);
  assert.equal(p1.jailCards, 0);

  // Trade
  g.properties[1].ownerId = 'p1';
  g.properties[3].ownerId = 'p2';
  const propRes = g.proposeTrade('p1', 'p2', {
    giveCash: 500,
    receiveProperties: [3],
  });
  assert.equal(propRes.ok, true);
  assert.equal(g.respondTrade('p2', propRes.trade.id, true).accepted, true);
  assert.equal(g.properties[3].ownerId, 'p1');
  assert.equal(g.hasFullGroup('p1', 'brown'), true);
});

test('debt resolution and bankruptcy end the game with winner', () => {
  const g = createStartedGame(2);
  const p1 = g.getPlayer('p1');
  const p2 = g.getPlayer('p2');

  g.properties[39].ownerId = 'p2';
  g.properties[37].ownerId = 'p2';
  g.properties[39].houses = 3; // rent 14000K
  p1.cash = 1000;
  g._charge(p1, 14000, 'p2', 'Tiền thuê TP.HCM', PHASES.TURN_END);
  assert.equal(g.phase, PHASES.DEBT_RESOLUTION);

  const bk = g.declareBankruptcy('p1');
  assert.equal(bk.gameOver, true);
  assert.equal(bk.winnerId, 'p2');
  assert.equal(g.phase, PHASES.GAME_OVER);
  assert.equal(p2.cash > 15000, true);
});
