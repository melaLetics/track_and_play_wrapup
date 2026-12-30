const test = require('node:test');
const assert = require('node:assert/strict');
const { parseExport, listPlayers, computeWrapUp } = require('../js/stats.js');

const me = (o) => ({ playerName: 'Mia', deckName: 'D1', commanderName: 'C1', colorIdentity: 'WU', isWinner: false, startingLife: 40, ...o });
const game = (playedAt, mine, extra, others = [{ playerName: 'Ben' }]) => ({ playedAt, participants: [me(mine), ...others], ...extra });
const wrap = (games, extra) => computeWrapUp({ games, ...extra }, 'Mia', 2026);

test('nur Partien des Jahres zählen, auch an den Jahresgrenzen', () => {
  const s = wrap([game('2025-12-31T23:59:59.000'), game('2026-01-01T00:00:00.000'), game('2026-12-31T23:59:59.000'), game('2027-01-01T00:00:00.000')]);
  assert.equal(s.games, 2);
});

test('Lieblingscommander: meiste Partien, bei Gleichstand mehr Siege', () => {
  const s = wrap([game('2026-01-01T10:00', {}), game('2026-01-02T10:00', { commanderName: 'C2', isWinner: true })]);
  assert.equal(s.commanders[0].name, 'C2');
});

test('Partner-Commander zählen unabhängig von der Reihenfolge als ein Paar', () => {
  const s = wrap([game('2026-01-01T10:00', { commanderName: 'A', secondCommanderName: 'B' }), game('2026-01-02T10:00', { commanderName: 'B', secondCommanderName: 'A' })]);
  assert.deepEqual(s.commanders.map((c) => [c.name, c.games]), [['A & B', 2]]);
});

test('Commander aus der Deck-Liste, wenn er in der Partie fehlt', () => {
  const s = wrap([game('2026-01-01T10:00', { commanderName: undefined })], { decks: [{ ownerName: 'Mia', name: 'D1', commanderName: 'Alt' }] });
  assert.equal(s.commanders[0].name, 'Alt');
});

test('gleichnamiges geliehenes Deck ist ein eigenes Deck', () => {
  const s = wrap([game('2026-01-01T10:00', {}), game('2026-01-02T10:00', { deckOwnerName: 'Ben' })]);
  assert.equal(s.deckCount, 2);
});

test('längste Siegesserie wird chronologisch bestimmt', () => {
  const s = wrap([game('2026-03-01T10:00', { isWinner: true }), game('2026-01-01T10:00', { isWinner: true }), game('2026-02-01T10:00', {}), game('2026-04-01T10:00', { isWinner: true })]);
  assert.equal(s.streak.length, 2);
  assert.equal(s.streak.from.getMonth(), 2);
});

test('Comeback ab 25 % der Startlebenspunkte, nur bei Sieg und ohne Unentschieden', () => {
  const s = wrap([
    game('2026-01-01T10:00', { isWinner: true, minLifeReached: 10 }),
    game('2026-01-02T10:00', { isWinner: true, minLifeReached: 11 }),
    game('2026-01-03T10:00', { isWinner: false, minLifeReached: 1 }),
    game('2026-01-04T10:00', { isWinner: true, minLifeReached: 2 }, { isDraw: true }),
  ]);
  assert.equal(s.comeback.life, 10);
  assert.equal(s.comeback.count, 1);
});

test('Commander-Kills: ab 21, je Gegner einmal, nur eigener Schaden', () => {
  const d = (sourceIndex, receiverIndex, amount) => ({ sourceIndex, receiverIndex, amount });
  const s = wrap([game('2026-01-01T10:00', {}, { commanderDamageTotals: [d(0, 1, 21), d(0, 1, 25), d(0, 2, 20), d(1, 0, 30)] })]);
  assert.equal(s.commanderKills, 1);
});

test('Partie ohne Deck gilt nicht als farblos', () => {
  const s = wrap([game('2026-01-01T10:00', { deckName: null, commanderName: null, colorIdentity: '' })]);
  assert.deepEqual(s.identities, []);
  assert.deepEqual(s.commanders, []);
});

test('Namensliste enthält alle, sortiert nach Partien im Jahr', () => {
  const list = listPlayers({ players: [{ name: 'Zoe' }], games: [game('2026-01-01T10:00', {}), game('2025-01-01T10:00', {}, {}, [{ playerName: 'Alt' }, { anonymousLabel: 'Gast' }])] }, 2026);
  assert.deepEqual(list, [{ name: 'Ben', games: 1 }, { name: 'Mia', games: 1 }, { name: 'Alt', games: 0 }, { name: 'Zoe', games: 0 }]);
});

test('unbrauchbare Dateien werden mit Hinweis abgelehnt', () => {
  assert.throws(() => parseExport('kein json'), /kein lesbarer/);
  assert.throws(() => parseExport('{"a":1}'), /stammt nicht aus TAP/);
  assert.throws(() => parseExport('{"schemaVersion":2,"games":[1]}'), /neueren App-Version/);
  assert.throws(() => parseExport('{"schemaVersion":1,"games":[]}'), /keine Partien/);
});
