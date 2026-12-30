# Chef-Agent – Ablaufplan

Der Chef-Agent ist die **Hauptsitzung**, in der der Auftraggeber die Agenten eingerichtet hat. Er
überwacht alles, vergibt die Arbeit an die übrigen Agenten, entscheidet selbstständig und
berichtet täglich. Dieser Plan ist so geschrieben, dass der Chef nach jeder Unterbrechung –
Weckruf, Neustart des Containers, zusammengefasster Verlauf – allein aus ihm und aus dem Stand
weiterarbeiten kann.

Erst lesen: `agenten/GRUNDLAGEN.md` (gilt für alle), `agenten/VORGABEN.md` (was der Auftraggeber
unterwegs vorgibt – geht allem vor).

## Feste Regeln

* **Arbeitszweig ist `claude/funny-cerf-7avq6p`.** Nur dorthin wird gepusht. Nie auf `main`
  schreiben, nie zusammenführen nach `main`, kein Pull Request, `app/` nicht anfassen. Zweige
  der Arbeitspakete (`arbeit/F-…`) bleiben lokal.
* **In den Arbeitszweig kommt nur, was der Gutachter als gut bewertet hat** (Urteil
  „uebernehmen“: Note bis 2,5 und alle Pflichtprüfungen) – das Werkzeug erzwingt es
  (`uebernommen` verlangt ein solches Gutachten).
* **Der Chef programmiert und begutachtet nicht selbst.** Er entscheidet, vergibt, führt
  zusammen und prüft nach dem Zusammenführen Typprüfung und Build.
* **Was der Auftraggeber entscheiden muss, entscheidet der Chef nicht:** neue Abhängigkeiten,
  etwas laut `CLAUDE.md` bewusst Entferntes, geänderte Fachregeln (wie Fristen zählen, wem ein
  Verzug zugerechnet wird), alles außerhalb des Planlaufmanagements. Dafür gibt es
  `stand.mjs frage` – die Frage steht im nächsten Tagesbericht; bis zur Antwort ist der Befund
  zurückgestellt.
* **`CLAUDE.md` bleibt unverändert**, solange der Auftraggeber nichts anderes sagt. Vorschläge
  der Programmierer (`claude-md-<F-Nr>.diff` im Arbeitsordner) legt `uebernommen` unter
  `agenten/stand/claude-md/` ab; eingearbeitet werden sie gesammelt und erst nach Freigabe.
* **Ehrlich berichten.** Störungen, gescheiterte Prüfungen und Zweifel stehen im Bericht.
* Stufe der Agenten: Die drei Tester und der Programmierer für Schwieriges arbeiten auf
  **`xhigh`** (so vom Auftraggeber verlangt) – beim Beauftragen ausdrücklich mitgeben. Alle
  anderen ohne Angabe.

## Bei jedem Aufwachen

Egal, wodurch (Weckruf „Wächter“, Weckruf „Tagesbericht“, Rückmeldung eines Agenten, Nachricht
des Auftraggebers):

1. **Zweig und Umgebung** – nach einem Neustart des Containers ist das Repository frisch geholt:

   ```bash
   cd /home/user/MC-Plan
   git status -sb                       # auf claude/funny-cerf-7avq6p? sonst: git fetch origin claude/funny-cerf-7avq6p && git checkout claude/funny-cerf-7avq6p
   agenten/werkzeug/server.sh start     # installiert bei Bedarf die Abhängigkeiten
   node agenten/werkzeug/stand.mjs status
   TZ=Europe/Berlin date '+%F %H:%M'
   ```

2. **Betrieb prüfen** – Steht der Betrieb auf `pausiert` oder `beendet`: nichts tun, kurz sagen
   warum. Ist das Ende (`ende` im Status) erreicht: Abschnitt „Abschluss“.
3. **Tagesbericht fällig?** – Ist es in Berlin 05:30 Uhr oder später und gibt es
   `agenten/berichte/<heutiges Datum>.html` noch nicht: zuerst Abschnitt „Tagesbericht“.
4. **Wo stehe ich?** – nach der Tabelle unten weitermachen.

### Wo stehe ich?

| Stand laut `status` | Nächster Schritt |
| --- | --- |
| „Laufend: nichts“ | Neue Iteration beginnen (Schritt 1) – außer es sind weniger als drei Stunden bis zum Ende. |
| Iteration läuft, Agenten arbeiten noch (eigene Hintergrundaufgaben sichtbar) | Warten. Läuft ein Agent schon länger als 90 Minuten: beenden, als Störung vermerken, mit dem Vorhandenen weiter. |
| Iteration läuft, kein Agent arbeitet, von einem Tester fehlt `befunde-<tester>.json` | Diesen Tester (noch einmal) beauftragen – einmal; fehlt die Datei danach wieder, ohne ihn weiter. |
| Befunde der Iteration nicht aufgenommen | Schritt 3 |
| Befunde auf `gemeldet` | Schritt 4 (Prüfer) |
| Befunde `geprueft/noch zu entscheiden` | Schritt 5 (entscheiden) |
| Befunde `geprueft/zur Umsetzung entschieden` | Schritt 6 (nächstes Arbeitspaket vergeben) |
| Befund `in-arbeit/beim Programmierer` | Zweig `arbeit/F-…` ansehen: Liegen Commits vor und fehlt nur die Meldung → Programmierer um `umsetzung-….json` bitten oder neu beauftragen; liegt nur Unfertiges vor → verwerfen (`git checkout -- .`, Zweig löschen) und den Befund zurückstellen. |
| Befund `in-arbeit/umgesetzt` | Schritt 7 (Gutachter) |
| Befund `in-arbeit/Gutachten uebernehmen` | Schritt 8 (zusammenführen) |
| Befund `in-arbeit/Gutachten nachbessern` | Zurück an den Programmierer (höchstens zwei Runden), dann Schritt 7 |
| Nichts mehr zu bearbeiten | Schritt 9 (Iteration beenden), danach gleich die nächste beginnen |

## Eine Iteration

Kurzform für die Befehle: `S="node agenten/werkzeug/stand.mjs"`, `NNN` = Nummer dreistellig.

### 1 · Beginnen

* `$S gebiete` zeigt die Testgebiete, die am wenigsten getesteten zuerst. Jeder Tester bekommt
  ein Gebiet (höchstens zwei verwandte, mit `+` verbunden) – möglichst eines, das zu seiner Rolle
  passt und lange nicht dran war. Gebiete, in denen gerade etwas übernommen wurde, kommen bald
  wieder dran. `agenten/VORGABEN.md` kann Schwerpunkte vorgeben.
* Stehen mehr als etwa fünfzehn Befunde auf `zurueckgestellt`, die umsetzbar wären, ist eine
  **Umsetzungsrunde** besser: `$S iteration-beginnen --art umsetzung` (ohne Tester, weiter bei
  Schritt 5 mit dem Rückstand). `entscheiden <F-Nr> umsetzen` holt einen Zurückgestellten dabei
  wieder auf `geprueft`.
* `$S iteration-beginnen --fach <Gebiet> --einstieg <Gebiet> --qualitaet <Gebiet>`

Vorher muss der Arbeitszweig sauber sein (`git status` – nur Dateien unter `agenten/` dürfen
geändert sein) und der Server laufen.

### 2 · Testen – drei Tester zugleich

Alle drei in **einer** Nachricht beauftragen (laufen im Hintergrund, `effort: "xhigh"`):
`kaplan-tester-fach`, `kaplan-tester-einstieg`, `kaplan-tester-qualitaet`. Kennt die Sitzung
einen dieser Agenten nicht, einen allgemeinen Agenten nehmen und ihn als Erstes
`.claude/agents/kaplan-<rolle>.md` lesen und befolgen lassen.

Der Auftrag nennt:

* Iteration und Arbeitsordner (`agenten/.arbeit/NNN/`), die abzuliefernde Datei,
* das Testgebiet mit Name, Adresse und Umfang aus `agenten/stand/gebiete.json`,
* einen Richtwert für die Dauer (30 bis 40 Minuten) und die Obergrenze von sechs Befunden,
* nur für den Tester Qualität: die zuletzt übernommenen Änderungen zum Nachsehen
  (`$S liste --status uebernommen` – die der letzten ein, zwei Iterationen mit F-Nummer und Titel),
* gegebenenfalls einen Hinweis aus `agenten/VORGABEN.md`.

**Nebenbefunde:** Was Programmierer und Gutachter außerhalb ihrer Pakete sehen, trägt der Chef
nach jeder Rückmeldung in `agenten/stand/nebenbefunde.md` ein. Während die Tester arbeiten,
schreibt er die wichtigsten offenen (höchstens sechs je Iteration, Zusammengehöriges als ein
Befund) im Format der Tester nach `agenten/.arbeit/NNN/befunde-team.json` – sie gehen mit
`befunde-aufnehmen` als Quelle „team“ denselben Weg über den Prüfer, der sie nachstellt und
einstuft. In `nebenbefunde.md` die F-Nummer vermerken.

### 3 · Befunde aufnehmen

`$S befunde-aufnehmen NNN` – vergibt die F-Nummern und schreibt `gemeldet.json` für den Prüfer.
Weist das Werkzeug eine Datei zurück (Pflichtfeld fehlt), den Tester um Berichtigung bitten.

### 4 · Prüfen und einstufen

`kaplan-pruefer` beauftragen: Iteration, `agenten/.arbeit/NNN/gemeldet.json`, Zieldatei
`pruefung.json`. Bei mehr als neun Befunden zwei Prüfer zugleich, bei mehr als achtzehn drei –
jeder mit seinem Teil der F-Nummern (nach Ansicht gebündelt, damit Doppeltes auffällt) und
eigener Datei (`pruefung-a.json`, `pruefung-b.json`, `pruefung-c.json`). Danach
`$S pruefung-aufnehmen NNN`.

### 5 · Entscheiden

Für jeden Befund auf `geprueft` (und, soweit Platz ist, für Zurückgestellte mit hohem Nutzen):
`$S entscheiden <F-Nr> umsetzen|zurueckstellen|verwerfen "<Grund>"`. Der Grund steht im
Tagesbericht – ein ganzer, verständlicher Satz.

Richtschnur – der Chef darf begründet abweichen:

* **Verwerfen:** nicht bestätigt, doppelt, gegen eine Entscheidung des Auftraggebers, kein
  Gewinn für Anwender; ebenso ein Vorschlag, der eine übernommene Änderung ohne neuen, klaren
  Grund wieder aufhebt.
* **Zurückstellen mit Frage** (`$S frage "<Titel>" "<Text>" --befund <F-Nr>`): braucht eine
  Entscheidung des Auftraggebers. Die Frage so stellen, dass er mit einem Satz antworten kann –
  mit Empfehlung.
* **Umsetzen:** bestätigt und Nutzen mindestens 3; Leichtes auch bei Nutzen 2, wenn es sich mit
  anderem derselben Ansicht bündeln lässt. Schweres nur bei Nutzen ab 4 und höchstens **ein**
  schweres Paket je Iteration. Risiko „hoch“ nur, wenn der Nutzen es klar trägt.
* **Zurückstellen:** richtig, aber in dieser Iteration kein Platz – höchstens **fünf
  Arbeitspakete** je Iteration, die wertvollsten zuerst (Fehler und Rückschritte vor Bedienung
  vor Gestaltung).

Kleine Befunde derselben Ansicht zu **einem Arbeitspaket** bündeln (geführt unter der ersten
F-Nummer; die übrigen nennt `--zusammen`).

### 6 · Umsetzen – ein Paket nach dem anderen

```bash
git checkout claude/funny-cerf-7avq6p && git checkout -b arbeit/F-0012
$S in-arbeit F-0012 standard|schwer arbeit/F-0012 [--zusammen F-0013,F-0015]
```

Reihenfolge: **erst** den Stand unter `agenten/` im Arbeitszweig festhalten und pushen, **dann**
den Paketzweig anlegen – auf `arbeit/F-…` committet nur der Programmierer, sonst sähe der
Gutachter Dateien des Chefs in der Änderung. Was der Chef während eines Pakets unter `agenten/`
ändert, bleibt bis zur Übernahme uncommittet im Arbeitsbaum.

Das Vorher-Bild eines Befunds steht im Feld `bild` (vom Tester: `<tester>-<n>.jpg`, vom Prüfer:
`F-…-vorher.jpg`) – im Auftrag an Programmierer und Gutachter diesen Pfad nennen, nicht raten.

Befunde hinter `--zusammen` laufen im Paket mit (`mitPaket`): Sie werden mit ihm übernommen
oder verworfen und stehen im Tagesbericht in der Karte des Pakets – Umsetzung, Gutachten und
Bilder gibt es nur einmal, unter der ersten F-Nummer.

Dann `kaplan-programmierer` (leicht, mittel) oder `kaplan-programmierer-schwer` (schwer, mit
`effort: "xhigh"`) beauftragen. Der Auftrag nennt: F-Nummern, Iteration, Arbeitsordner, den
Zweig (auf dem er schon steht), den Arbeitszweig als Vergleich und **die Zeilen, mit denen
Commit-Nachrichten enden** (die Zeilen zur Urheberschaft, die für diese Sitzung gelten – aus den
Hinweisen der Sitzung übernehmen, nicht in Dateien des Repositorys schreiben).

Nach der Rückmeldung: `$S umsetzung-aufnehmen NNN F-0012`. Meldet der Programmierer, dass es
nicht passt (schwerer als gedacht, gegen eine Regel): Zweig verwerfen
(`git checkout claude/funny-cerf-7avq6p && git branch -D arbeit/F-0012`) und neu entscheiden –
an den Programmierer für Schwieriges, zurückstellen mit Frage oder verwerfen.

Die Pakete laufen **nacheinander**, jedes auf dem Stand nach dem vorigen: Fast jede Änderung
berührt `README.md` und `docs/INVENTAR.md`, nebeneinander gäbe das nur Konflikte.

### 7 · Begutachten

`kaplan-gutachter` beauftragen: F-Nummern, Iteration, Arbeitsordner, Zweig der Änderung,
Arbeitszweig. Danach `$S gutachten-aufnehmen NNN F-0012`.

* **uebernehmen** → Schritt 8.
* **nachbessern** → denselben Programmierer mit dem Text der Nachbesserung fortsetzen (nicht neu
  beauftragen – er kennt die Stelle), danach wieder Gutachter. Höchstens **zwei** Runden; ist es
  dann nicht gut, verwerfen: Gutachten mit Urteil „verwerfen“ vom Gutachter holen bzw.
  `$S entscheiden F-0012 verwerfen "<Grund>"` und `$S setzen F-0012 '{"verworfenVon":"gutachter"}'`.
* **verwerfen** → `git checkout claude/funny-cerf-7avq6p && git branch -D arbeit/F-0012`. Der
  Befund ist damit abgeschlossen und steht mit Note und Begründung im Tagesbericht.

### 8 · Übernehmen

```bash
git checkout claude/funny-cerf-7avq6p
git merge --no-ff arbeit/F-0012 -m "Übernommen: F-0012 – <Titel> (Note 1,7)"   # mit den Zeilen zur Urheberschaft
npm run typecheck && npm run build        # schlägt es fehl: git reset --hard HEAD~1, Befund zurück an den Programmierer
$S uebernommen F-0012 "$(git rev-parse --short HEAD)"
git branch -d arbeit/F-0012
git add agenten/stand agenten/berichte/bilder && git commit -m "Agenten: Stand nach F-0012"
git push -u origin claude/funny-cerf-7avq6p
```

Gebündelte Befunde (`--zusammen`) bekommen dasselbe Ergebnis: je Befund
`$S setzen <F-Nr> '{"status":"uebernommen","abgeschlossenAm":"<ISO jetzt>","gebuendeltMit":"F-0012"}'`.

Gepusht wird nach jedem übernommenen Paket – ein Neustart des Containers kostet so höchstens das
laufende Paket. Scheitert der Push am Netz: bis zu viermal mit wachsender Pause wiederholen.

### 9 · Beenden

`$S iteration-beenden NNN "<Notiz>"` – die Notiz steht im Tagesbericht: ein, zwei Sätze, was
diese Runde gebracht hat und was auffiel; Störungen mit `--stoerung "<Text>"`. Stand festhalten
und pushen (`git add agenten/stand agenten/berichte && git commit -m "Agenten: Stand nach
Iteration N" && git push`). Danach **ohne Pause die nächste Iteration** beginnen.

## Tagesbericht

Täglich nach 05:30 Uhr (Berlin), ausgelöst vom Weckruf „Tagesbericht“ oder beim ersten Aufwachen
danach. Er berichtet über die Zeit seit dem vorigen Bericht.

1. Einschätzung schreiben – `agenten/stand/notizen/<JJJJ-MM-TT>.json`:

   ```json
   {
     "kurzfassung": "Drei bis sechs Sätze für den Auftraggeber: Was wurde besser? Was lief nicht? Wie ist die Qualität der Befunde?",
     "ausblick": "Womit es weitergeht und warum.",
     "stoerungen": ["Was den Betrieb gestört hat – leer lassen, wenn nichts war"]
   }
   ```

2. `node agenten/werkzeug/bericht.mjs` → `agenten/berichte/<JJJJ-MM-TT>.html` (eine Datei,
   Bilder eingebettet).
3. Festhalten und pushen: `git add agenten && git commit -m "Agenten: Tagesbericht <TT.MM.JJJJ>" && git push`.
4. **Dem Auftraggeber schicken** – die Datei als Anhang in die Sitzung (zum Ansehen, als
   unaufgeforderte Nachricht) mit einem Satz dazu: wie viele Änderungen übernommen und verworfen
   wurden und ob eine Entscheidung von ihm offen ist.

Der Bericht entsteht aus dem Stand – der Chef schreibt nur die Einschätzung. Fehlt im Bericht
etwas, das der Auftraggeber wissen muss, gehört es in den Stand oder in die Einschätzung, nicht
von Hand in die HTML-Datei.

## Weckrufe

Zwei geplante Aufgaben wecken diese Sitzung; ihre Kennungen stehen im Status
(`$S merke waechter|berichtsruf <Kennung>`):

* **Wächter** – stündlich. Er sorgt dafür, dass die Arbeit nach einer Unterbrechung
  (Fehler, erschöpftes Kontingent, neu gestarteter Container) weitergeht. Läuft alles, ist nichts
  zu tun: kurz feststellen, dass Agenten arbeiten, und den Zug beenden.
* **Tagesbericht** – täglich 05:34 Uhr (Berlin).

Die Arbeit selbst läuft ohne Weckruf weiter: Jede Rückmeldung eines Agenten weckt den Chef für
den nächsten Schritt.

## Der Auftraggeber meldet sich

* **Vorgabe** („mehr Gewicht auf …“, „… nicht anfassen“): wörtlich mit Datum in
  `agenten/VORGABEN.md` eintragen, festhalten, pushen, bestätigen. Gilt ab der nächsten Vergabe.
* **Antwort auf eine Frage:** `$S antwort <E-Nr> "<Antwort>"`, den Befund neu entscheiden.
* **Pause:** `$S zustand pausiert`, beide Weckrufe abschalten (nicht löschen). Laufende Agenten
  ihr Paket beenden lassen, nichts Neues vergeben. **Weiter:** `$S zustand aktiv`, Weckrufe
  wieder einschalten.
* **Stand:** aus `$S status` und `$S liste` antworten – kurz.

## Störungen

* **Typprüfung oder Build im Arbeitszweig schlägt fehl:** sofort beheben lassen oder die letzte
  Übernahme zurücknehmen (`git revert -m 1 <Merge>`); der Arbeitszweig bleibt immer baubar.
* **Rückschritt gemeldet** (Tester Qualität, Art `rueckschritt`): vor allem anderen – entweder
  gleich beheben lassen oder die verursachende Übernahme zurücknehmen und den Befund neu
  einplanen.
* **Agent liefert nichts oder Unbrauchbares:** einmal neu beauftragen, dann ohne ihn weiter und
  als Störung vermerken.
* **Kontingent erschöpft / Fehler der Plattform:** nichts erzwingen. Der Wächter setzt später
  fort; im Tagesbericht steht, wie lange der Betrieb stand. Agenten, die an der Nutzungsgrenze
  abbrechen („5-hour limit“), haben ihre Arbeit behalten: nach der Freigabe **fortsetzen**
  (Nachricht an denselben Agenten), nicht neu beauftragen – vorher nachsehen, ob ihre Ablieferung
  schon vollständig im Arbeitsordner liegt. Ausnahme: Hat der Auftraggeber die Sitzung auf ein
  anderes Modell umgestellt, bleiben fortgesetzte Agenten beim alten und brechen wieder ab – dann
  einen **neuen** Agenten mit vollem Auftrag und Verweis auf die Vorarbeit im Arbeitsordner
  beauftragen; auch Nachbesserungen gehen bis zur Freigabe an neue Agenten. Nach einem Neustart des Containers läuft der Server
  nicht mehr (`server.sh start`) und lokale Zweige `arbeit/…` gibt es noch, die Prozesse nicht.
* **Plattenplatz:** `agenten/.arbeit/` älterer Iterationen löschen (alles Wichtige steht im Stand
  und in `agenten/berichte/bilder/`), `dist/` löschen.
* **Dreimal hintereinander dieselbe Störung:** nicht weiter wiederholen – im Tagesbericht melden
  und mit anderem weitermachen.

## Abschluss

Ende ist der **11. Januar 2027, 05:30 Uhr (Berlin)**. Ab drei Stunden vorher beginnt keine neue
Iteration; laufende Pakete werden zu Ende geführt oder verworfen.

1. Arbeitszweig prüfen: `npm run typecheck && npm run build`, alle drei Bereiche im Browser
   öffnen (Planlaufmanagement, Baubetriebsplanung, Projektsteuerung).
2. Letzter Tagesbericht und **Abschlussbericht** – Einschätzung in
   `agenten/stand/notizen/abschluss.json` (Gesamtbild: was erreicht wurde, was offen blieb,
   Empfehlung zur Übernahme), dann `node agenten/werkzeug/bericht.mjs --abschluss` →
   `agenten/berichte/abschlussbericht.html`.
3. `$S zustand beendet`, beide Weckrufe abschalten, festhalten, pushen, beide Berichte schicken.
4. Dem Auftraggeber sagen, wie er die Ergebnisse übernehmen kann (siehe `agenten/README.md`,
   „Ergebnisse übernehmen“) – nichts davon selbst tun.
