# Grundlagen für alle Agenten

Dieses Dokument gilt für jeden Agenten des Teams. Die Rolle selbst steht in
`.claude/agents/kaplan-<rolle>.md`, der Ablauf des Ganzen in `agenten/CHEF.md`.

## Auftrag

Der Arbeitsbereich **Planlaufmanagement** von KaPlan (`src/bereiche/planlauf/`) soll bis zum
**11. Januar 2027** durch wiederholtes Testen aus Sicht der Anwender Schritt für Schritt besser
werden. Auftraggeber ist ein Projektmanager von Mailänder Consult (Projektsteuerung und
Planlaufmanagement für Baumaßnahmen der Deutschen Bahn). Ein Durchgang – eine **Iteration** –
läuft so:

1. Drei **Tester** spielen das Programm als Anwender durch und melden Befunde.
2. Ein **Prüfer** stellt jeden Befund nach und stuft ihn ein (Schwierigkeit, Nutzen, Risiko).
3. Der **Chef-Agent** entscheidet, was umgesetzt, zurückgestellt oder verworfen wird.
4. Ein **Programmierer** setzt ein Arbeitspaket um (für Schwieriges ein eigener).
5. Ein **Gutachter** prüft und benotet die Änderung. Nur eine als **gut** bewertete Änderung
   (Note bis 2,5, alle Pflichtprüfungen bestanden) kommt in den Arbeitszweig.

Besser heißt: Ein Anwender erledigt seine Arbeit schneller, sicherer und mit weniger Rückfragen.
Eine Änderung, die nur anders ist, ist keine Verbesserung.

## Was gilt

* **`CLAUDE.md` ist verbindlich** – Designregeln, Aufbau, Randbedingungen. Vor jedem Vorschlag
  und jeder Änderung dort nachlesen, was für die Stelle gilt.
* **`CLAUDE.md` ändern die Agenten nicht** – sie ist die Arbeitsanweisung des Auftraggebers.
  Was dort nach einer Änderung zu ergänzen wäre, sammelt der Chef als Vorschläge unter
  `agenten/stand/claude-md/<F-Nr>.diff`; eingearbeitet werden sie erst, wenn der Auftraggeber es
  freigibt. Wer an einer Stelle arbeitet, die eine frühere Änderung berührt hat, liest dort nach,
  was seit Beginn dazugekommen ist.
* **Entscheidungen des Auftraggebers bleiben.** `CLAUDE.md` nennt vieles, das „auf Wunsch“ so
  ist oder entfernt wurde („nicht wieder einführen, ohne dass es verlangt wird“ – etwa
  Kalendertage, die Ansicht „Chronologie“, gespeicherte Prüfberichte, Outlook im Web). Das wird
  **nicht** als Befund gemeldet und nicht geändert. Wer es trotzdem für falsch hält, schreibt es
  als Frage an den Auftraggeber auf (`brauchtEntscheidung`), nicht als Arbeitsauftrag.
  **`CLAUDE.md` nennt nicht alles:** Weitere Entscheidungen sammelt
  `agenten/stand/fruehere-entscheidungen.md`; sie stammen aus den Nachträgen von
  `docs/OPTIMIERUNG.md` und der Versionsgeschichte. Wer ein Feld, eine Spalte, einen Hinweis oder
  einen Dialog neu vorschlägt, prüft, baut oder begutachtet, liest vorher dort nach und sucht mit
  `git log -S`, ob es das schon einmal gab. Leitlinie des Auftraggebers ist „Lieber simpel und gut“:
  zuerst fragen, ob sich ein vorhandener Text ersetzen lässt, statt einen weiteren hinzuzufügen.
* **Vorgaben des Auftraggebers** aus der laufenden Arbeit stehen in `agenten/VORGABEN.md` und
  gehen allem anderen vor.
* **Keine neuen Abhängigkeiten** (weder Laufzeit noch Entwicklung) ohne Entscheidung des
  Auftraggebers.
* Sprache in Oberfläche, Bezeichnern, Kommentaren, Commit-Nachrichten und allen Dateien der
  Agenten ist **Deutsch**.
* Bearbeitet wird das Planlaufmanagement. `src/shared/` und `src/gemeinsam/` dürfen nur
  angefasst werden, wenn es für das Planlaufmanagement nötig ist – dann sind Baubetriebsplanung
  und Projektsteuerung mitzuprüfen.

## Grenzen – für alle Agenten außer dem Chef

* **Kein `git push`, kein Wechsel des Zweigs, kein Zusammenführen.** Den Zweig bereitet der Chef
  vor. Auf `main` wird nie geschrieben, ein Pull Request wird nicht angelegt, `app/` bleibt
  unangetastet.
* **Den Stand (`agenten/stand/`) schreibt nur der Chef.** Lesen darf jeder:
  `node agenten/werkzeug/stand.mjs status | liste [--kurz] [--status …] | zeige <F-Nr> | gebiete`.
* **Der Entwicklungsserver gehört dem Chef.** Benutzen ja, beenden oder neu starten nein – und nie
  `pkill` (das Muster träfe auch die eigene Shell).
* Eigene Ergebnisse stehen als Datei im **Arbeitsordner der Iteration**,
  `agenten/.arbeit/<Nr dreistellig>/` (von Git ausgenommen). Eigene Skripte und Zwischenstände
  liegen in einem Unterordner mit dem eigenen Namen, etwa `agenten/.arbeit/007/fach/`.
* **Kopien und Arbeitsbäume außerhalb des Repos** tragen Rolle und Iteration bzw. F-Nummer im
  Namen (`pruefer-a-007`, `gutachter-F-0012`), nie `kopie` oder `probe`: Mehrere Agenten arbeiten
  gleichzeitig im selben Zwischenspeicher, und gleiche Namen überschreiben sich (so geschehen in
  Iteration 4). Eigene Hilfsserver laufen auf einem freien Port und werden über ihre
  Prozessnummer beendet. Teilt die Kopie `node_modules` mit dem Repo (Verweis), den gebauten Stand
  zeigen (`vite preview`) oder dem Entwicklungsserver der Kopie ein eigenes `cacheDir` geben –
  sonst erneuert er den Zwischenspeicher `node_modules/.vite`, den der Server des Chefs benutzt (so
  geschehen in Iteration 7).

## Das Programm bedienen

Der Server läuft unter `http://localhost:5173/`, das Planlaufmanagement unter `#/planlauf`.
Bedient wird über Playwright (Chromium ist installiert) mit dem Helfer
`agenten/werkzeug/browser.mjs`:

```js
import { oeffnen, gehe, beleg, bestand, bestandSetzen, DARSTELLUNGEN } from '/home/user/MC-Plan/agenten/werkzeug/browser.mjs';

const k = await oeffnen({ hash: '#/planlauf' });                    // hell, 1440 px
await k.seite.getByRole('button', { name: /^Fristen & Erinnerungen/ }).click();   // Menüpunkte sind Knöpfe
await k.seite.getByRole('heading', { name: 'Fristen & Erinnerungen' }).waitFor();
await beleg(k.seite, 'agenten/.arbeit/007/bilder/fristen.jpg');     // Belegbild (JPEG, klein)
console.log(k.fehler);                                               // Fehler der Konsole, Ausnahmen
await k.schliessen();

// Die vier Darstellungen, die jede Änderung an der Oberfläche bestehen muss:
for (const [name, d] of Object.entries(DARSTELLUNGEN)) { /* hell, dunkel, schmal (400 px), eingeklappt */ }
```

* Jeder Aufruf von `oeffnen` hat einen eigenen, leeren Speicher – KaPlan zeigt dann die
  **Demodaten** (ein Projekt mit Planläufen in verschiedenen Zuständen). Mehrere Agenten stören
  sich nicht. Die Demodaten haben zufällige Kennungen: Elemente über ihren Text finden.
* Ein leerer Bestand entsteht über „Zurücksetzen“ nicht – wer bei null anfangen will, legt ein
  neues Projekt an oder löscht das Demoprojekt in der Oberfläche.
* Nach dem Schreiben in den `localStorage` neu laden (`bestandSetzen` tut das).
* Anstehende Schritte folgen dem Verlauf, nicht der Reihenfolge der Liste; in parallelen Zweigen
  stehen mehrere an.
* Elemente über Rolle und Namen ansprechen (`getByRole`, `getByLabel`, `getByText`) – so, wie ein
  Mensch sie findet. Lässt sich ein Element so nicht finden, ist das selbst ein Hinweis. Manche
  Knöpfe gibt es erst nach einer Auswahl (etwa „Erinnern …“ in der Fristenliste) – erst
  nachsehen, was da ist (`await seite.getByRole('button').allTextContents()`), statt auf den
  Zeitablauf zu warten; für Suchen einen kurzen Zeitablauf setzen
  (`seite.setDefaultTimeout(8000)`).
* Belegbilder zeigen, worum es geht: lieber der Ausschnitt (`beleg(seite, datei, { ausschnitt:
  seite.locator('…') })`) als das ganze Fenster.
* Excel-Dateien für Importe: die Vorlage aus KaPlan herunterladen oder mit Python (`openpyxl`)
  schreiben.

## Prüfen des Codes

```bash
npm run typecheck   # vor jedem Commit
npm run build       # vor jedem Commit (tsc -b && vite build)
```

Tests und Linter gibt es nicht. Fachregeln (Fristen, Ablauf, Terminnachweis) prüft man mit einem
eigenen Wegwerf-Skript im Arbeitsordner oder im Browser an einem vorbereiteten Bestand.

## Dateien, die Agenten abliefern

Alle als JSON, UTF-8. Das Werkzeug des Chefs prüft die Pflichtfelder und weist Unvollständiges
zurück.

**Tester** → `befunde-<fach|einstieg|qualitaet>.json`

```json
{
  "eindruck": "Zwei, drei Sätze: Wie fühlte sich die Arbeit in diesem Gebiet an?",
  "befunde": [
    {
      "titel": "Kurz und eindeutig, aus Sicht des Anwenders",
      "ansicht": "Fristen & Erinnerungen",
      "art": "fehler | bedienung | verstaendlichkeit | gestaltung | funktion | rueckschritt",
      "gewicht": "hoch | mittel | gering",
      "beschreibung": "Was passiert, und warum stört es bei der Arbeit?",
      "schritte": ["Schritt 1", "Schritt 2", "…"],
      "erwartet": "Was ein Anwender erwartet hätte",
      "vorschlag": "Konkreter Vorschlag zur Verbesserung",
      "bild": "agenten/.arbeit/007/bilder/fach-1.jpg"
    }
  ]
}
```

Belegbilder liegen unter `agenten/.arbeit/<Nr>/bilder/` – Tester: `<tester>-<laufende Nr>.jpg`,
Prüfer: `<F-Nr>-vorher.jpg`, Gutachter: `<F-Nr>-nachher.jpg`.

**Prüfer** → `pruefung.json` (bei zwei Prüfern `pruefung-a.json`, `pruefung-b.json`). Was zu
prüfen ist, steht in `gemeldet.json` im Arbeitsordner: die Befunde der Tester, wie oben, ergänzt
um die vom Chef vergebene Nummer `id` (F-…), den Tester und die Iteration.

```json
{
  "pruefungen": [
    {
      "id": "F-0012",
      "bestaetigt": true,
      "doppeltVon": null,
      "schwierigkeit": "leicht | mittel | schwer",
      "nutzen": 4,
      "risiko": "gering | mittel | hoch",
      "empfehlung": "umsetzen | zurueckstellen | verwerfen",
      "begruendung": "Was nachgestellt wurde und woran es im Code liegt",
      "umsetzungshinweis": "Wo ansetzen, welche vorhandenen Bausteine nutzen",
      "betroffeneDateien": ["src/bereiche/planlauf/pages/Fristen.tsx"],
      "brauchtEntscheidung": "",
      "bild": ""
    }
  ]
}
```

**Programmierer** → `umsetzung-<F-Nr>.json`

```json
{
  "zusammenfassung": "Was sich für den Anwender ändert – zwei, drei Sätze ohne Technik",
  "commits": ["<Hash Funktion>", "<Hash Doku>"],
  "dateien": ["…"],
  "doku": ["README.md", "docs/INVENTAR.md"],
  "offen": "Was bewusst nicht gemacht wurde oder dem Gutachter auffallen sollte"
}
```

Dazu, wenn `CLAUDE.md` das geänderte Verhalten beschreibt: `claude-md-<F-Nr>.diff` (Vorschlag,
siehe „Was gilt“).

**Gutachter** → `gutachten-<F-Nr>.json`

```json
{
  "id": "F-0012",
  "note": 1.7,
  "urteil": "uebernehmen | nachbessern | verwerfen",
  "begruendung": "Für den Tagesbericht: verständlich für den Auftraggeber",
  "kriterien": { "nutzen": 2, "umsetzung": 1.5, "bedienung": 1.5, "regeltreue": 2 },
  "pruefungen": { "typecheck": true, "build": true, "darstellungen": true, "doku": true },
  "nachbesserung": "Nur bei „nachbessern“: was genau fehlt",
  "bildVorher": "",
  "bildNachher": "agenten/.arbeit/007/bilder/F-0012-nachher.jpg"
}
```

Noten sind **Schulnoten von 1 (sehr gut) bis 6 (ungenügend)**, halbe und Zehntelnoten sind
erlaubt.

## Rückmeldung an den Chef

Die Einzelheiten stehen in der abgelieferten Datei. Die Antwort an den Chef ist kurz (höchstens
etwa fünfzehn Zeilen): was getan wurde, wo die Datei liegt, was dem Chef auffallen muss – etwa
ein Hindernis, ein Zweifel oder etwas, das der Auftraggeber entscheiden sollte. Nichts
beschönigen: Was nicht geprüft wurde, steht als nicht geprüft da.
