# workshop-client

JavaScript-Client für die Workshop-Schnittstelle von Blaulichtplaner (Blaulichtplaner/app#1573). Eine Webseite bindet ein Script ein und bekommt die Liste der Durchführungen, die Detailansicht und das Anmeldeformular als Web Component `<blp-workshops>`.

## Einbindung

```html
<script type="module" src="https://api.blaulichtplaner.app/api/workshops/v1/client.js"></script>
<blp-workshops key="blp_pk_…" privacy-url="https://kurse.example.org/datenschutz"></blp-workshops>
```

| Attribut | |
|---|---|
| `key` | Webseiten-Schlüssel (Pflicht). Die Webseite muss beim Schlüssel als erlaubte Origin eingetragen sein. |
| `privacy-url` | Datenschutzerklärung der Webseite, wird bei der Einwilligung verlinkt (Pflicht). |
| `template` | zeigt nur Durchführungen mit diesem `templateCode`, mehrere durch Komma getrennt |
| `source` | Kennung der Webseite für die Anmeldung |
| `api` | andere Basis-URL, z. B. die Test-Umgebung `https://europe-west1-blaulichtplaner.cloudfunctions.net/workshopsApi-v1` |
| `hide-list-prices` | blendet die Preise in der Liste aus, sie stehen dann nur in der Detailansicht |

Webseiten können direkt auf einen Termin verlinken: `https://kurse.example.org/termine#workshop=<runId>`.

### Aussehen

Ohne Anpassung übernimmt der Client die Schrift der Webseite. Farben, Abstände und Radius lassen sich über CSS-Variablen anpassen:

```css
blp-workshops {
    --blp-font-family: "Source Sans 3", sans-serif;
    --blp-color-primary: #b00020;
    --blp-radius: 0;
}
```

| Variable | Standard |
|---|---|
| `--blp-font-family`, `--blp-heading-font-family` | Schrift der Webseite |
| `--blp-font-size` | `1rem` |
| `--blp-color-text`, `--blp-color-muted` | `#1f2328`, `#57606a` |
| `--blp-color-primary`, `--blp-color-primary-text`, `--blp-color-focus` | `#0b5cad`, `#ffffff`, Primärfarbe |
| `--blp-color-background`, `--blp-color-surface`, `--blp-color-border` | `transparent`, `#ffffff`, `#c9cfd6` |
| `--blp-color-error`, `--blp-color-success`, `--blp-color-warning` | `#b3261e`, `#1a7f37`, `#8a5300` |
| `--blp-color-success-background`, `--blp-color-warning-background`, `--blp-color-neutral-background` | helle Flächen der Kennzeichen |
| `--blp-color-booked-out`, `--blp-color-booked-out-background` | Kennzeichen „Ausgebucht“, Standard wie die neutralen Kennzeichen |
| `--blp-radius`, `--blp-spacing`, `--blp-max-width` | `0.5rem`, `1rem`, `60rem` |

Für weitergehende Anpassungen gibt es die Parts `root`, `list`, `card`, `badge`, `detail`, `info`, `registration`, `submit`, `dialog` und `empty` (`blp-workshops::part(card) { … }`).

## Entwicklung

```bash
npm install
```

```bash
npm run build
```

baut `dist/client.js` (eine Datei ohne Abhängigkeiten) und `dist/example.html`.

```bash
npm test
```

führt die Unit-Tests aus (Validierung, Aufbau der Anfrage, API-Aufrufe, Formatierung).

```bash
npm run test:browser
```

führt den Browser-Test (Playwright mit dem installierten Google Chrome) gegen den Emulator des App-Repos aus. Dafür müssen dort Firestore und Functions laufen, z. B. mit `launch_dev_emulator.sh`. Der Test legt eigene Daten mit Ids `e2e-wsclient…` an und löscht sie danach wieder, außerdem die Zähler `registration_*` des Rate Limits.

## Auslieferung

Der Client wird mit dem Hosting `blpapi` aus dem App-Repo ausgeliefert. Das Script baut und kopiert `client.js` und `example.html` nach `web-api/api/workshops/v1/` eines Checkouts des App-Repos:

```bash
npm run deploy:app -- ../app
```

Danach im App-Repo committen und mit `firebase deploy --only hosting:blpapi` ausliefern. Die Pfade sind versioniert (`v1/client.js`); inkompatible Änderungen bekommen einen neuen Pfad.

Die Beispielseite läuft gegen die Test-Umgebung (direkte Function-URL). Dafür braucht sie in `example/example.html` einen Test-Schlüssel aus der Dev-Umgebung, bei dem `https://api.blaulichtplaner.app` als Origin erlaubt ist.
