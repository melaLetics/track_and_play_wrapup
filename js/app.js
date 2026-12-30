(function () {
  'use strict';
  const app = document.getElementById('app');
  const { parseExport, listPlayers, computeWrapUp, ExportError } = window.TapStats;

  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  const MANA = { W: '#f7f1dd', U: '#2196f3', B: '#8a7f8f', R: '#e53935', G: '#43a047' };
  const MANA_NAMES = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün' };

  // ?vorschau öffnet die Seite auch außerhalb des Dezembers, ?vorschau&jahr=2026 für ein bestimmtes Jahr.
  const params = new URLSearchParams(location.search);
  const now = new Date();
  const preview = params.has('vorschau');
  const year = (preview && Number(params.get('jahr'))) || now.getFullYear();

  // Inhalte aus dem Export landen ausschließlich als Text im DOM, nie als HTML.
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') node.className = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (v === true) node.setAttribute(k, '');
      else if (v !== false && v !== null && v !== undefined) node.setAttribute(k, v);
    }
    node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
    return node;
  }

  const number = (n) => n.toLocaleString('de-DE');
  const percent = (x) => Math.round(x * 100) + ' %';
  const plural = (n, one, many) => number(n) + ' ' + (n === 1 ? one : many);
  const games = (n) => plural(n, 'Partie', 'Partien');
  const day = (d) => d.getDate() + '. ' + MONTHS[d.getMonth()];
  function duration(seconds) {
    const min = Math.round(seconds / 60);
    if (min >= 600) return number(Math.round(min / 60)) + ' Stunden';
    const h = Math.floor(min / 60), m = min % 60;
    if (h === 0) return m + ' Min.';
    return m === 0 ? h + ' Std.' : h + ' Std. ' + m + ' Min.';
  }
  const pips = (colors) => el('span', { class: 'pips', role: 'img', 'aria-label': [...colors].map((c) => MANA_NAMES[c]).join(', ') || 'Farblos' },
    (colors ? [...colors] : ['C']).map((c) => el('i', { class: 'pip pip-' + c })));

  function show(...nodes) { app.replaceChildren(...nodes); window.scrollTo(0, 0); }

  function page(...content) {
    return el('main', { class: 'page' },
      el('header', { class: 'brand' }, el('img', { src: 'assets/icon.png', alt: '', width: 44, height: 44 }), 'TAP – Track & Play'),
      content,
      el('footer', { class: 'legal' }, 'Inoffizielles Fan-Projekt. Magic: The Gathering gehört Wizards of the Coast; das Projekt wird von Wizards weder unterstützt noch geprüft.'));
  }

  // ---------- Geschlossen / Start ----------
  function showClosed() {
    const next = window.TapConfig.openMonths[0];
    show(page(
      el('h1', {}, 'Dein ', el('span', { class: 'nowrap' }, 'Magic-Jahr'), ' läuft noch'),
      el('p', { class: 'lead' }, 'Der Rückblick öffnet im ' + MONTHS[next - 1] + '. Bis dahin zählt jede Partie, die du in TAP erfasst.'),
      el('a', { class: 'button', href: window.TapConfig.appUrl }, 'Mehr über TAP')));
  }

  function showStart(message) {
    const input = el('input', { type: 'file', id: 'file', accept: '.json,application/json', class: 'visually-hidden' });
    const error = el('p', { class: 'error', role: 'alert' }, message || '');
    const drop = el('label', { class: 'drop', for: 'file' },
      el('strong', {}, 'Export auswählen'), el('span', {}, 'JSON-Datei antippen oder hierher ziehen'));

    async function load(file) {
      if (!file) return;
      error.textContent = '';
      try {
        const data = parseExport(await file.text());
        showNames(data);
      } catch (e) {
        if (!(e instanceof ExportError)) console.error(e);
        error.textContent = e instanceof ExportError ? e.message : 'Die Datei konnte nicht gelesen werden. Erstelle in der App einen neuen Export und versuche es noch einmal.';
        input.value = '';
      }
    }
    input.addEventListener('change', () => load(input.files[0]));
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); load(e.dataTransfer.files[0]); });

    show(page(
      el('h1', {}, 'Dein ', el('span', { class: 'nowrap' }, 'Magic-Jahr'), ' ' + year),
      el('p', { class: 'lead' }, 'Lade deinen TAP-Export hoch und sieh, welcher Commander dein Jahr geprägt hat.'),
      input, drop, error,
      el('ol', { class: 'steps' },
        el('li', {}, 'Öffne in TAP „Daten exportieren“.'),
        el('li', {}, 'Wähle mindestens Partien und Decks aus und speichere die Datei.'),
        el('li', {}, 'Wähle die Datei hier aus.')),
      el('p', { class: 'note' }, 'Deine Daten bleiben auf deinem Gerät. Die Datei wird nur in deinem Browser gelesen und nirgendwo gespeichert.')));
  }

  // ---------- Namensauswahl ----------
  function showNames(data) {
    const players = listPlayers(data, year);
    if (!players.some((p) => p.games > 0)) {
      showStart('In diesem Export gibt es keine Partien aus ' + year + ' mit bekannten Spielern. Prüfe den Zeitraum, den du beim Exportieren gewählt hast.');
      return;
    }
    const list = el('ul', { class: 'names' });
    const hint = el('p', { class: 'note', 'aria-live': 'polite' });
    const search = el('input', { type: 'text', id: 'name', autocomplete: 'off', placeholder: 'Name eingeben oder unten auswählen' });

    function update() {
      const query = search.value.trim().toLocaleLowerCase('de');
      const hits = players.filter((p) => p.name.toLocaleLowerCase('de').includes(query));
      hint.textContent = hits.length ? '' : '„' + search.value.trim() + '“ steht nicht im Export. Das sind alle Namen, die darin vorkommen:';
      list.replaceChildren(...(hits.length ? hits : players).map((p) => el('li', {},
        el('button', { type: 'button', class: 'name', disabled: p.games === 0, onclick: () => showStory(computeWrapUp(data, p.name, year), data) },
          el('span', {}, p.name), el('small', {}, p.games ? games(p.games) : 'keine Partie ' + year)))));
    }
    search.addEventListener('input', update);
    search.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const query = search.value.trim().toLocaleLowerCase('de');
      const exact = players.find((p) => p.games && p.name.toLocaleLowerCase('de') === query);
      if (exact) showStory(computeWrapUp(data, exact.name, year), data);
    });
    update();
    show(page(
      el('h1', {}, 'Wer bist du?'),
      el('p', { class: 'lead' }, 'Wähle deinen Namen, so wie er in TAP steht.'),
      el('label', { for: 'name', class: 'field' }, 'Dein Name'), search, hint, list,
      el('button', { type: 'button', class: 'button quiet', onclick: () => showStart() }, 'Andere Datei wählen')));
  }

  // ---------- Karten ----------
  function buildCards(s) {
    const cards = [];
    const card = (label, ...content) => cards.push(el('section', { class: 'card', 'aria-label': label }, content));
    const kicker = (t) => el('p', { class: 'kicker' }, t);
    const big = (t) => el('p', { class: 'big' }, t);
    const title = (t) => el('h2', { class: String(t).length > 26 ? 'title long' : 'title' }, t);
    const text = (...t) => el('p', { class: 'text' }, t);

    card('Partien', kicker(s.player + ', dein Jahr ' + year), big(number(s.games)),
      title(s.games === 1 ? 'Partie gespielt' : 'Partien gespielt'),
      text('An ' + plural(s.playDays, 'Tag', 'Tagen') + ' saßest du am Tisch.',
        s.totalSeconds > 0 && (s.timedGames === s.games
          ? ' Gesamte Spielzeit: ' + duration(s.totalSeconds)
          : ' Spielzeit in ' + games(s.timedGames) + ' mit Zeitmessung: ' + duration(s.totalSeconds))));

    if (s.commanders.length) {
      const [first, ...rest] = s.commanders;
      card('Lieblingscommander', kicker('Dein Lieblingscommander'), title(first.name), pips(first.colors),
        text(games(first.games) + ', davon ' + number(first.wins) + ' gewonnen.'),
        rest.length > 0 && el('ol', { class: 'ranking', start: 2 }, rest.map((c) => el('li', {}, el('span', {}, c.name), el('small', {}, games(c.games))))));
    }

    card('Siege', kicker('Deine Siegquote'), big(percent(s.winRate)),
      text(number(s.wins) + ' von ' + games(s.games) + ' gewonnen.',
        s.draws > 0 && ' Wie in der App zählen ' + (s.draws === 1 ? 'dabei 1 Unentschieden' : 'dabei ' + s.draws + ' Unentschieden') + ' mit.'),
      s.streak && s.streak.length > 1 && text('Deine längste Serie: ' + s.streak.length + ' Siege in Folge, vom ' + day(s.streak.from) + ' bis ' + day(s.streak.to) + '.'));

    if (s.topDeck) {
      const same = s.bestDeck && s.bestDeck.name === s.topDeck.name && s.bestDeck.borrowedFrom === s.topDeck.borrowedFrom;
      const from = (d) => (d.borrowedFrom ? ' (geliehen von ' + d.borrowedFrom + ')' : '');
      card('Decks', kicker('Dein meistgespieltes Deck'), title(s.topDeck.name), pips(s.topDeck.colors),
        text(games(s.topDeck.games) + from(s.topDeck) + '. Insgesamt hast du ' + plural(s.deckCount, 'Deck', 'verschiedene Decks') + ' gespielt.'),
        s.bestDeck && text(same
          ? 'Es war auch dein erfolgreichstes: ' + percent(s.bestDeck.winRate) + ' Siegquote.'
          : 'Am erfolgreichsten war ' + s.bestDeck.name + from(s.bestDeck) + ' mit ' + percent(s.bestDeck.winRate) + ' Siegquote in ' + games(s.bestDeck.games) + '.'));
    }

    if (s.identities.length) {
      const id = s.identities[0];
      card('Farben', kicker('Deine Farben'), title(id.name), pips(id.colors),
        text('Diese Kombination hast du ' + (id.games === 1 ? 'einmal' : number(id.games) + '-mal') + ' gespielt.'),
        el('ul', { class: 'bars' }, s.colorShare.map((c) => {
          const share = c.games / s.colorGames;
          return el('li', {}, el('span', {}, MANA_NAMES[c.color]),
            el('progress', { class: 'bar-' + c.color, max: 1, value: share, 'aria-label': MANA_NAMES[c.color] }), el('small', {}, percent(share)));
        })),
        el('p', { class: 'small' }, 'Anteil der Partien, in denen dein Deck die Farbe enthielt.'));
    }

    const maxMonth = Math.max(...s.months);
    card('Aktivität', kicker('Dein stärkster Monat'), title(MONTHS[s.topMonth]),
      text(games(s.months[s.topMonth]) + ' in einem Monat. Dein häufigster Spieltag war ' + WEEKDAYS[s.topWeekday] + '.'),
      el('ul', { class: 'months' }, s.months.map((n, i) => el('li', { class: i === s.topMonth ? 'top' : '', 'aria-label': MONTHS[i] + ': ' + games(n) },
        el('small', { 'aria-hidden': 'true' }, n || ''),
        el('div', { class: 'column h' + Math.round((n / maxMonth) * 20), 'aria-hidden': 'true' }),
        el('span', { 'aria-hidden': 'true' }, MONTHS[i][0])))));

    if (s.companions.length) {
      const [first, ...rest] = s.companions;
      card('Mitspieler', kicker('Am häufigsten am Tisch mit'), title(first.name),
        text(games(first.games) + ' zusammen.', s.companionCount > 1 && ' Insgesamt saßen ' + s.companionCount + ' bekannte Mitspieler mit dir am Tisch.'),
        rest.length > 0 && el('ol', { class: 'ranking', start: 2 }, rest.map((c) => el('li', {}, el('span', {}, c.name), el('small', {}, games(c.games))))),
        s.topGroup && text('Deine Stammgruppe: ' + s.topGroup.name + ' mit ' + games(s.topGroup.games) + '.'));
    }

    const moments = [
      s.comeback && ['Größtes Comeback', 'Gewonnen mit nur ' + s.comeback.life + ' Leben',
        'Am ' + day(s.comeback.date) + (s.comeback.commander ? ' mit ' + s.comeback.commander : '') + '.'],
      s.longestGame && ['Längste Partie', duration(s.longestGame.seconds),
        'Am ' + day(s.longestGame.date) + ', ' + (s.longestGame.draw ? 'unentschieden' : s.longestGame.won ? 'gewonnen' : 'verloren') + '.'],
      s.commanderKills > 0 && ['Commander-Schaden', plural(s.commanderKills, 'Gegner', 'Gegner') + ' ausgeschaltet',
        'Mit 21 oder mehr Schaden durch einen Commander.'],
    ].filter(Boolean);
    // Ein negativer Tiefststand wäre als "nur -3 Leben" unverständlich.
    if (s.comeback && s.comeback.life <= 0) moments[0][1] = 'Gewonnen trotz ' + s.comeback.life + ' Leben';
    if (moments.length) {
      card('Momente', kicker('Deine Momente'), el('dl', { class: 'moments' },
        moments.map(([label, value, note]) => el('div', {}, el('dt', {}, label), el('dd', {}, el('strong', {}, value), el('span', {}, note))))));
    }
    return cards;
  }

  function summary(s) {
    const c = s.commanders[0];
    const top = c || s.topDeck;
    const hero = top
      ? { label: c ? 'Lieblingscommander' : 'Meistgespieltes Deck', value: top.name, note: games(top.games) + ', ' + percent(top.winRate) + ' Siegquote' }
      : { label: 'Gespielt', value: games(s.games), note: percent(s.winRate) + ' Siegquote' };
    const facts = [
      { label: 'Partien', value: number(s.games) },
      { label: 'Siegquote', value: percent(s.winRate) },
      s.identities[0] && { label: 'Farben', value: s.identities[0].name },
      s.streak && { label: 'Längste Siegesserie', value: number(s.streak.length) },
      { label: 'Stärkster Monat', value: MONTHS[s.topMonth] },
      s.totalSeconds > 0 ? { label: 'Erfasste Spielzeit', value: duration(s.totalSeconds) } : { label: 'Verschiedene Decks', value: number(s.deckCount) },
    ].filter(Boolean);
    const colors = [...((top && top.colors) || '')].map((x) => MANA[x]);
    // Mitspielernamen kommen bewusst nicht aufs Bild, weil es geteilt wird.
    return { title: 'Magic-Jahr ' + year, player: s.player, hero, facts, colors: colors.length ? colors : ['#d9a441'] };
  }

  function shareCard(s, restart) {
    const status = el('p', { class: 'small', role: 'status' }, 'Bild wird erstellt …');
    const img = el('img', { class: 'poster', alt: 'Zusammenfassung deines Magic-Jahres ' + year });
    const shareBtn = el('button', { type: 'button', class: 'button', hidden: true }, 'Teilen');
    const saveBtn = el('button', { type: 'button', class: 'button quiet', hidden: true }, 'Bild speichern');
    const node = el('section', { class: 'card share', 'aria-label': 'Teilen' }, img, status,
      el('div', { class: 'actions' }, shareBtn, saveBtn, el('button', { type: 'button', class: 'button quiet', onclick: restart }, 'Anderen Namen wählen')));

    let url = null;
    window.TapShare.render(summary(s)).then((blob) => {
      const file = new File([blob], 'tap-rueckblick-' + year + '.png', { type: 'image/png' });
      url = URL.createObjectURL(blob);
      img.src = url;
      status.textContent = '';
      saveBtn.hidden = false;
      saveBtn.addEventListener('click', () => { window.TapShare.download(file); status.textContent = 'Bild gespeichert.'; });
      if (window.TapShare.canShare(file)) {
        shareBtn.hidden = false;
        shareBtn.addEventListener('click', async () => {
          try { await navigator.share({ files: [file], title: 'Mein Magic-Jahr ' + year }); } catch (e) {
            if (e.name !== 'AbortError') status.textContent = 'Teilen hat nicht geklappt. Speichere das Bild und teile es von dort.';
          }
        });
      }
    }).catch((e) => { console.error(e); status.textContent = 'Das Bild konnte nicht erstellt werden. Lade die Seite neu und versuche es noch einmal.'; });
    return { node, dispose: () => url && URL.revokeObjectURL(url) };
  }

  // ---------- Story ----------
  function showStory(s, data) {
    let index = 0;
    function leave() { document.removeEventListener('keydown', onKey); share.dispose(); showNames(data); }
    const share = shareCard(s, leave);
    const cards = [...buildCards(s), share.node];
    const steps = cards.map(() => el('i', {}));
    const stage = el('div', { class: 'stage', 'aria-live': 'polite' });
    const back = el('button', { type: 'button', class: 'nav', onclick: () => go(index - 1) }, 'Zurück');
    const next = el('button', { type: 'button', class: 'nav primary', onclick: () => go(index + 1) }, 'Weiter');
    const theme = (s.commanders[0] || s.topDeck || { colors: '' }).colors;

    function go(i) {
      if (i < 0 || i >= cards.length) return;
      index = i;
      stage.replaceChildren(cards[i]);
      stage.scrollTop = 0;
      steps.forEach((x, n) => { x.className = n <= i ? 'done' : ''; });
      back.disabled = i === 0;
      next.disabled = i === cards.length - 1;
    }
    function onKey(e) {
      if (e.key === 'ArrowRight') go(index + 1);
      if (e.key === 'ArrowLeft') go(index - 1);
    }
    document.addEventListener('keydown', onKey);
    let start = null;
    stage.addEventListener('touchstart', (e) => { start = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start[0], dy = e.changedTouches[0].clientY - start[1];
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(index + (dx < 0 ? 1 : -1));
    });
    show(el('main', { class: 'story' },
      el('div', { class: 'glow', 'aria-hidden': 'true' }, (theme ? [...theme] : ['C']).map((c) => el('i', { class: 'pip-' + c }))),
      el('div', { class: 'progress', 'aria-hidden': 'true' }, steps), stage, el('nav', { 'aria-label': 'Karten' }, back, next)));
    go(0);
  }

  document.title = 'TAP Jahresrückblick ' + year;
  if (preview || window.TapConfig.openMonths.includes(now.getMonth() + 1)) showStart();
  else showClosed();
})();
