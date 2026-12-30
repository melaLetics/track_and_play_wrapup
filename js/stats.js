/* Auswertung eines TAP-Exports (ExportBundle, schemaVersion 1).
 * Reine Funktionen ohne DOM, damit sie sich mit Node testen lassen.
 * Zählweise wie in der App: "Sieg" ist isWinner. Unentschieden trägt die App
 * bei allen Teilnehmern als Sieg ein, sie zählen hier also ebenfalls so. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TapStats = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COMEBACK_THRESHOLD = 0.25; // wie comebackThresholdFraction in der App
  const COMMANDER_KILL_DAMAGE = 21;
  const MIN_GAMES_BEST_DECK = 3;

  const COLOR_NAMES = {
    '': 'Farblos', W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün',
    WU: 'Azorius', UB: 'Dimir', BR: 'Rakdos', RG: 'Gruul', WG: 'Selesnya',
    WB: 'Orzhov', UR: 'Izzet', BG: 'Golgari', WR: 'Boros', UG: 'Simic',
    WUG: 'Bant', WUB: 'Esper', UBR: 'Grixis', BRG: 'Jund', WRG: 'Naya',
    WBG: 'Abzan', WUR: 'Jeskai', UBG: 'Sultai', WBR: 'Mardu', URG: 'Temur',
    UBRG: 'Glint', WBRG: 'Dune', WURG: 'Ink', WUBG: 'Witch', WUBR: 'Yore',
    WUBRG: 'Fünffarbig',
  };

  class ExportError extends Error {}

  function normalizeColors(value) {
    const upper = String(value || '').toUpperCase();
    return [...'WUBRG'].filter((c) => upper.includes(c)).join('');
  }

  function parseExport(text) {
    let data;
    try {
      data = JSON.parse(String(text).replace(/^\uFEFF/, ''));
    } catch (_) {
      throw new ExportError('Diese Datei ist kein lesbarer TAP-Export. Wähle die JSON-Datei, die du in der App über „Daten exportieren“ erstellt hast.');
    }
    if (!data || typeof data !== 'object' || Array.isArray(data) || !('schemaVersion' in data || 'games' in data)) {
      throw new ExportError('Diese JSON-Datei stammt nicht aus TAP. Erstelle in der App über „Daten exportieren“ eine neue Datei.');
    }
    if ((data.schemaVersion || 1) > 1) {
      throw new ExportError('Dieser Export kommt aus einer neueren App-Version, die der Rückblick noch nicht lesen kann.');
    }
    if (!Array.isArray(data.games) || data.games.length === 0) {
      throw new ExportError('In diesem Export sind keine Partien enthalten. Wähle beim Exportieren in der App auch „Partien“ aus.');
    }
    return data;
  }

  const participantsOf = (game) => (Array.isArray(game.participants) ? game.participants : []);

  // playedAt ist Ortszeit ohne Zeitzone, new Date() liest das ebenfalls so.
  function gamesInYear(data, year) {
    return data.games
      .map((game) => ({ game, date: new Date(game.playedAt) }))
      .filter((x) => !Number.isNaN(x.date.getTime()) && x.date.getFullYear() === year)
      .sort((a, b) => a.date - b.date);
  }

  /** Alle Namen im Export mit ihrer Partienzahl im Jahr, häufigste zuerst. */
  function listPlayers(data, year) {
    const counts = new Map();
    const add = (name, n) => { if (name) counts.set(name, (counts.get(name) || 0) + n); };
    for (const p of Array.isArray(data.players) ? data.players : []) add(p && p.name, 0);
    for (const g of data.games) for (const p of participantsOf(g)) add(p.playerName, 0);
    for (const { game } of gamesInYear(data, year)) {
      for (const name of new Set(participantsOf(game).map((p) => p.playerName))) add(name, 1);
    }
    return [...counts].map(([name, games]) => ({ name, games }))
      .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name, 'de'));
  }

  /** Gruppiert nach Schlüssel; Rangfolge: Partien, dann Siege, dann zuletzt gespielt. */
  function rank(rows, keyOf, infoOf) {
    const map = new Map();
    for (const row of rows) {
      const key = keyOf(row);
      if (key === null || key === undefined) continue;
      if (!map.has(key)) map.set(key, { ...infoOf(row), games: 0, wins: 0, last: 0 });
      const e = map.get(key);
      e.games++;
      if (row.won) e.wins++;
      e.last = Math.max(e.last, +row.date);
    }
    return [...map.values()]
      .map((e) => ({ ...e, winRate: e.wins / e.games }))
      .sort((a, b) => b.games - a.games || b.wins - a.wins || b.last - a.last);
  }

  function maxIndex(list) {
    return list.reduce((best, v, i) => (v > list[best] ? i : best), 0);
  }

  function computeWrapUp(data, playerName, year) {
    const deckInfo = new Map();
    for (const d of Array.isArray(data.decks) ? data.decks : []) {
      deckInfo.set(JSON.stringify([d.ownerName, d.name]), d);
    }

    const rows = [];
    for (const { game, date } of gamesInYear(data, year)) {
      const participants = participantsOf(game);
      const index = participants.findIndex((p) => p.playerName === playerName);
      if (index < 0) continue;
      const me = participants[index];
      const owner = me.deckOwnerName || playerName;
      const deckKey = me.deckName ? JSON.stringify([owner, me.deckName]) : null;
      const deck = deckInfo.get(deckKey) || {};
      // Ältere Exporte führen den Commander nur in der Deck-Liste.
      const commander = me.commanderName || deck.commanderName || null;
      const partner = me.commanderName ? me.secondCommanderName : deck.secondCommanderName;
      rows.push({
        game, date, participants, index, me, deckKey,
        won: me.isWinner === true,
        draw: game.isDraw === true,
        colors: normalizeColors(me.colorIdentity || me.anonymousColorIdentity || deck.colorIdentity),
        commander: commander ? [commander, partner].filter(Boolean).sort().join(' & ') : null,
        seconds: game.durationSeconds > 0 ? game.durationSeconds : null,
      });
    }

    const result = { player: playerName, year, games: rows.length };
    if (rows.length === 0) return result;

    result.wins = rows.filter((r) => r.won).length;
    result.draws = rows.filter((r) => r.draw).length;
    result.winRate = result.wins / rows.length;

    const commanders = rank(rows, (r) => r.commander, (r) => ({ name: r.commander, colors: r.colors }));
    result.commanders = commanders.slice(0, 5);
    result.commanderCount = commanders.length;

    const decks = rank(rows, (r) => r.deckKey, (r) => ({
      name: r.me.deckName, commander: r.commander, colors: r.colors, borrowedFrom: r.me.deckOwnerName || null,
    }));
    result.deckCount = decks.length;
    result.topDeck = decks[0] || null;
    result.bestDeck = decks.filter((d) => d.games >= MIN_GAMES_BEST_DECK && d.wins > 0)
      .sort((a, b) => b.winRate - a.winRate || b.games - a.games)[0] || null;

    // Ohne verknüpftes Deck ist die Farbe unbekannt, nicht "farblos".
    const colorRows = rows.filter((r) => r.deckKey || r.colors);
    result.identities = rank(colorRows, (r) => r.colors, (r) => ({
      colors: r.colors, name: COLOR_NAMES[r.colors] || r.colors,
    })).slice(0, 3);
    result.colorGames = colorRows.length;
    result.colorShare = [...'WUBRG'].map((c) => ({
      color: c, games: colorRows.filter((r) => r.colors.includes(c)).length,
    }));

    let run = [];
    let longest = [];
    for (const r of rows) {
      run = r.won ? [...run, r] : [];
      if (run.length > longest.length) longest = run;
    }
    result.streak = longest.length
      ? { length: longest.length, from: longest[0].date, to: longest[longest.length - 1].date } : null;

    result.months = Array(12).fill(0);
    result.weekdays = Array(7).fill(0); // 0 = Sonntag, wie Date.getDay()
    for (const r of rows) { result.months[r.date.getMonth()]++; result.weekdays[r.date.getDay()]++; }
    result.topMonth = maxIndex(result.months);
    result.topWeekday = maxIndex(result.weekdays);
    result.playDays = new Set(rows.map((r) => r.date.toDateString())).size;

    const timed = rows.filter((r) => r.seconds);
    result.timedGames = timed.length;
    result.totalSeconds = timed.reduce((sum, r) => sum + r.seconds, 0);
    const long = timed.reduce((best, r) => (!best || r.seconds > best.seconds ? r : best), null);
    result.longestGame = long && {
      seconds: long.seconds, date: long.date, won: long.won, draw: long.draw, commander: long.commander,
    };

    const companions = rows.flatMap((r) => [...new Set(r.participants.map((p) => p.playerName))]
      .filter((n) => n && n !== playerName)
      .map((name) => ({ name, won: r.won, date: r.date })));
    const players = rank(companions, (r) => r.name, (r) => ({ name: r.name }));
    result.companions = players.slice(0, 3);
    result.companionCount = players.length;
    result.topGroup = rank(rows, (r) => r.game.groupName || null, (r) => ({ name: r.game.groupName }))[0] || null;

    const comebacks = rows.filter((r) => r.won && !r.draw && r.me.startingLife > 0
      && Number.isFinite(r.me.minLifeReached)
      && r.me.minLifeReached <= r.me.startingLife * COMEBACK_THRESHOLD);
    const best = comebacks.reduce((a, r) => (!a || r.me.minLifeReached < a.me.minLifeReached ? r : a), null);
    result.comeback = best && {
      life: best.me.minLifeReached, start: best.me.startingLife,
      date: best.date, commander: best.commander, count: comebacks.length,
    };

    // Je Gegner höchstens ein Kill, auch wenn beide Partner-Commander 21 erreichen.
    result.commanderKills = rows.reduce((sum, r) => {
      const hits = (Array.isArray(r.game.commanderDamageTotals) ? r.game.commanderDamageTotals : [])
        .filter((d) => d.sourceIndex === r.index && d.receiverIndex !== r.index && d.amount >= COMMANDER_KILL_DAMAGE);
      return sum + new Set(hits.map((d) => d.receiverIndex)).size;
    }, 0);
    return result;
  }

  return { ExportError, parseExport, listPlayers, computeWrapUp, normalizeColors, COLOR_NAMES };
});
