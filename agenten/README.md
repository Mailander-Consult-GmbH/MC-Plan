# Die KaPlan-Agenten

Ein Team von Agenten verbessert bis zum **11. Januar 2027** den Arbeitsbereich
Planlaufmanagement – rund um die Uhr, in einem eigenen Zweig, mit täglichem Bericht. Dieser
Ordner enthält alles dazu; zum Programm selbst gehört er nicht (er geht nicht in den Build ein).

## Wer was tut

| Agent | Aufgabe | Stufe |
| --- | --- | --- |
| **Chef-Agent** (die Sitzung, in der die Agenten eingerichtet wurden) | überwacht, verteilt die Arbeit, entscheidet, führt zusammen, berichtet | – |
| **Tester Fachanwender** | spielt die tägliche Arbeit einer erfahrenen Planlaufmanagerin durch; rechnet Fristen und Verzug nach | extra hoch |
| **Tester Einsteiger** | benutzt das Programm ohne Vorwissen, richtet Projekte von Grund auf ein; meldet, wo man nicht weiterkommt | extra hoch |
| **Tester Qualität und Bedienbarkeit** | Randfälle, hell/dunkel/schmal/eingeklappt, Tastatur, Einheitlichkeit; sieht übernommene Änderungen nach | extra hoch |
| **Prüfer** | stellt jeden Befund nach, erkennt Doppeltes, stuft ein: leicht / mittel / schwer, Nutzen, Risiko | Standard |
| **Programmierer** | setzt leichte und mittlere Arbeitspakete um | Standard |
| **Programmierer für Schwieriges** | Fachregeln, Datenmodell, gemeinsame Bausteine | extra hoch |
| **Gutachter** | prüft und benotet jede Änderung; nur „gut“ (Note bis 2,5) wird übernommen | Standard |

Die Rollen stehen in `.claude/agents/kaplan-*.md`, die gemeinsamen Regeln in `GRUNDLAGEN.md`,
der Ablauf in `CHEF.md`.

## Ablauf einer Iteration

```
Tester (3, zugleich) → Prüfer → Chef entscheidet → Programmierer → Gutachter → übernommen
                                   │                                   │
                                   ├─ zurückgestellt (später / Frage)  ├─ nachbessern (höchstens 2×)
                                   └─ verworfen                        └─ verworfen
```

Jede Änderung entsteht auf einem eigenen Zweig und kommt erst nach dem Urteil des Gutachters in
den Arbeitszweig. Nach einer Iteration beginnt sofort die nächste, mit anderen Testgebieten
(`stand/gebiete.json`).

## Wo was liegt

| Ort | Inhalt |
| --- | --- |
| `berichte/<JJJJ-MM-TT>.html` | **Tagesbericht** – eine Datei, Bilder eingebettet; kommt täglich gegen 05:45 Uhr auch als Anhang in die Sitzung |
| `berichte/abschlussbericht.html` | Abschlussbericht am 11.01.2027 |
| `berichte/bilder/` | Belegbilder (vorher / nachher) der abgeschlossenen Änderungen |
| `stand/befunde.json` | alle Befunde mit Prüfung, Entscheidung, Umsetzung und Gutachten |
| `stand/tagebuch.json` | Iterationen, Störungen, Berichtszeiträume |
| `stand/fragen.json` | Entscheidungen, die die Agenten Ihnen vorlegen |
| `VORGABEN.md` | was Sie den Agenten vorgeben |
| `werkzeug/` | Werkzeuge der Agenten (Browser-Helfer, Stand, Bericht, Server) |

Arbeitszweig: **`claude/funny-cerf-7avq6p`**. Auf `main` wird nichts geschrieben, es gibt keinen
Pull Request, und der Workflow für GitHub Pages läuft auf diesem Zweig nicht – die
veröffentlichte Anwendung bleibt unberührt.

## Steuern

Schreiben Sie dem Chef-Agenten in der Sitzung, in normaler Sprache:

* **„Wie ist der Stand?“** – kurze Auskunft außerhalb des Tagesberichts.
* **„Schwerpunkt auf …“ / „… nicht anfassen“** – wird in `VORGABEN.md` eingetragen und gilt ab
  der nächsten Vergabe.
* **Antwort auf eine „Entscheidung für Sie“** aus dem Bericht – etwa „E-003: ja“.
* **„Pause“ / „Weiter“** – hält den Betrieb an bzw. setzt ihn fort.
* **„Stopp“** – beendet den Betrieb vorzeitig mit Abschlussbericht.
* **„F-0042 zurücknehmen“** – nimmt eine übernommene Änderung wieder heraus.

Die Agenten entscheiden selbstständig – außer bei neuen Abhängigkeiten, bei allem, was laut
`CLAUDE.md` auf Ihren Wunsch so ist, bei geänderten Fachregeln und außerhalb des
Planlaufmanagements. Das legen sie Ihnen im Tagesbericht vor.

## Ergebnisse übernehmen

Der Arbeitszweig enthält die Verbesserungen am Programm **und** diesen Ordner samt Berichten und
Bildern. Für die Übernahme nach `main` gibt es zwei Wege – beide erst auf Ihre Anweisung:

* **Alles ansehen:** den Zweig auf GitHub mit `main` vergleichen
  (`compare/main...claude/funny-cerf-7avq6p`) oder lokal auschecken und mit `npm run dev` starten.
* **Nur das Programm übernehmen (empfohlen):** der Chef-Agent legt auf Wunsch einen sauberen
  Zweig an, der nur die Änderungen am Programm und an der Dokumentation enthält – ohne
  `agenten/`, ohne Berichte und Bilder –, und bereitet daraus einen Pull Request vor. Einzelne
  Änderungen lassen sich dabei weglassen; jede ist ein eigener, benannter Schritt in der
  Historie („Übernommen: F-…“).

## Kosten und Grenzen

* Der Betrieb rund um die Uhr mit drei Testern und einem Programmierer auf „extra hoch“
  verbraucht viel Kontingent. Ist es erschöpft, steht der Betrieb, bis es wieder verfügbar ist –
  der Wächter (alle zwei Stunden) setzt dann fort; der Tagesbericht nennt die Standzeit.
* Tests und Linter hat KaPlan nicht. Geprüft wird über Typprüfung, Build und das Programm im
  Browser; Fachregeln rechnen Programmierer und Gutachter mit eigenen Skripten nach. Das ist
  gründlich, ersetzt aber nicht Ihren Blick vor der Übernahme nach `main`.
