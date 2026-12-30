# TAP Jahresrückblick

Rückblick auf das eigene Magic-Jahr aus dem Datenexport der App TAP (Track & Play). Statische Seite aus HTML, CSS und JavaScript, ohne Build-Schritt und ohne Server.

Ablauf: Export (JSON) auswählen, eigenen Namen aus dem Export wählen, durch die Karten blättern, Zusammenfassung als Bild teilen oder speichern.

## Lokal ansehen

`index.html` im Browser öffnen und `beispiel/beispiel-export.json` auswählen (erfundene Daten, Name „Alex“).

## Öffnungszeit und Jahr

Die Seite ist nur im Dezember offen und wertet immer das laufende Jahr aus. Entscheidend ist das Datum auf dem Gerät der Besucher. Die Monate stehen in `js/config.js`.

Zum Testen außerhalb des Dezembers:

- `index.html?vorschau`
- `index.html?vorschau&jahr=2026`

Die Sperre ist keine Zugangskontrolle: Wer den Parameter kennt, kommt auch vorher auf die Seite.

## Veröffentlichen

1. Auf GitHub ein leeres öffentliches Repository `track_and_play_wrapup` anlegen.
2. In diesem Ordner:

   ```
   git init -b main
   git add .
   git commit -m "Jahresrückblick"
   git remote add origin https://github.com/melaLetics/track_and_play_wrapup.git
   git push -u origin main
   ```

3. Im Repository unter Settings > Pages als Quelle „Deploy from a branch“, Branch `main`, Ordner `/ (root)` wählen.

## Datenschutz

Die Datei wird nur im Browser gelesen. Die Content-Security-Policy in `index.html` (`connect-src 'none'`) verbietet der Seite Datenabrufe per Skript. Schriften liegen im Projekt, es wird nichts von Drittanbietern geladen. Auf dem Teilen-Bild stehen keine Namen von Mitspielern.

## Aufbau

- `js/stats.js`: Auswertung, ohne DOM. Passt zu `ExportBundle` mit `schemaVersion` 1 (`export_bundle.dart` in der App)
- `js/app.js`: Oberfläche und Karten
- `js/share.js`: Bild zum Teilen
- `js/config.js`: Öffnungsmonate
- `tests/`: `node --test tests/stats.test.js`

Siege zählen wie in der App: Ein Unentschieden ist dort bei allen Teilnehmern als Sieg eingetragen und fließt so in Siegquote und Serie ein.
