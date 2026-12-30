/* Erzeugt beispiel-export.json mit erfundenen Daten: node beispiel/erzeuge-beispiel.js [Jahr] */
const fs = require('fs');
const path = require('path');
const year = Number(process.argv[2]) || new Date().getFullYear();
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (list) => list[Math.floor(rnd() * list.length)];

const decks = [
  ['Alex', 'Sturmflug', 'Inniaz, the Gale Force', null, 'WU'],
  ['Alex', 'Grabgeflüster', 'Muldrotha, the Gravetide', null, 'UBG'],
  ['Alex', 'Doppelt hält besser', 'Tymna the Weaver', 'Thrasios, Triton Hero', 'WUBG'],
  ['Alex', 'Alles brennt', 'Krenko, Mob Boss', null, 'R'],
  ['Kim', 'Zahnrad', 'Urza, Lord High Artificer', null, 'U'],
  ['Robin', 'Rudel', 'Ghalta, Primal Hunger', null, 'G'],
  ['Sascha', 'Blutmond', 'Edgar Markov', null, 'WBR'],
].map(([ownerName, name, commanderName, secondCommanderName, colorIdentity]) => ({ ownerName, name, commanderName, secondCommanderName, colorIdentity }));
const weighted = [0, 0, 0, 0, 1, 1, 2, 3];
const games = [];
for (let i = 0; i < 64; i++) {
  const date = `${year - (i < 4 ? 1 : 0)}-${String(1 + Math.floor(rnd() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}T19:30:00.000`;
  const names = ['Alex', ...['Kim', 'Robin', 'Sascha'].filter(() => rnd() < 0.8)];
  if (names.length === 1) names.push('Kim');
  const live = rnd() < 0.7;
  const winner = Math.floor(rnd() * names.length);
  const participants = names.map((playerName, n) => {
    const deck = playerName === 'Alex' ? decks[pick(weighted)] : decks.find((d) => d.ownerName === playerName);
    const low = n === winner ? 2 + Math.floor(rnd() * 35) : 0;
    return {
      playerName, deckName: deck.name, deckOwnerName: null, commanderName: deck.commanderName,
      secondCommanderName: deck.secondCommanderName, colorIdentity: deck.colorIdentity,
      isWinner: n === winner, placement: n === winner ? 1 : 2, startingLife: 40, minLifeReached: live ? low : null,
    };
  });
  games.push({
    playedAt: date, mode: 'commander', groupName: rnd() < 0.7 ? 'Donnerstagsrunde' : null, entryMode: live ? 'live' : 'manual',
    durationSeconds: live ? 2400 + Math.floor(rnd() * 7000) : null, isDraw: false, participants,
    commanderDamageTotals: live && winner === 0 && rnd() < 0.4 ? [{ receiverIndex: 1, sourceIndex: 0, commanderSlot: 'primary', amount: 23 }] : [],
  });
}
const players = ['Alex', 'Kim', 'Robin', 'Sascha', 'Toni'].map((name) => ({ name, archived: false }));
const bundle = { schemaVersion: 1, exportedAt: `${year}-12-30T12:00:00.000`, players, decks, groups: [], games };
fs.writeFileSync(path.join(__dirname, 'beispiel-export.json'), JSON.stringify(bundle, null, 1));
