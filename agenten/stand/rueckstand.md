# Rückstand – Stand 01.01.2027 (Iteration 10)

Geprüft an einer Kopie des Arbeitszweigs (`a2c82ff`, also **vor** F-0105). Alle Befunde bestehen noch.
Zu lesen neben dem Umsetzungshinweis aus `node agenten/werkzeug/stand.mjs zeige F-…`.
Skripte, Entwürfe und Prototypen: `agenten/.arbeit/010/pruefer/`. F-0105 hat danach `EmailDialog.tsx`,
`PlanlaufDetail.tsx`, `Fristen.tsx` und die drei `App.tsx` geändert – Zeilennummern dort verschieben sich
um wenige Zeilen, inhaltlich berührt es keinen der Befunde.

## Reihenfolge

| | Paket | Schwierigkeit | Warum an dieser Stelle |
| --- | --- | --- | --- |
| 1 | F-0139 + F-0138 + F-0119 (a) | schwer, aber klein | Falsche Angaben bei Freigaben in Protokoll, Chronik und E-Mail; dieselben Stellen |
| 2 | F-0134, dann F-0135 | leicht, mittel | Größter Gewinn im Alltag bei kleinem Risiko; Prototyp läuft |
| 3 | F-0080 + F-0084 | schwer | Wer zur Sicherung greift, bekommt den Fehler zurück und merkt es nicht |
| 4 | F-0051 | **jetzt mittel** | Prototyp läuft, Bestand nach dem Import unverändert gleich |
| 5 | F-0123 + leichte Teile F-0090 + N-133 | mittel | Nach F-0051 – beide ändern den Funktionen-Import |
| 6 | F-0141 | mittel | Nach Paket 1 (gleiche Datei) |
| 7 | F-0086 (b), F-0132, F-0106 | mittel, mittel, leicht | Klein und unabhängig, als Füller neben jedem Paket möglich |
| 8 | F-0140 | mittel | Trifft nur eigene Regeln mit eigenen Vorlagen |

**Welches schwere Paket zuerst: F-0080 + F-0084.** Dort geht Arbeit verloren bzw. ein Fehler kommt still
zurück, und es betrifft alle drei Bereiche. F-0051 fehlt „nur“ eine Auskunft – und es ist kein schweres
Paket mehr (siehe unten), passt also zusätzlich in dieselbe Runde.

---

## F-0119 (a) – Antwort „Ja“ am übersprungenen Schritt

**Besteht:** ja (Bild `bilder/F-0119-vorher.jpg`): Protokoll „„BVB-Freigabe“ übersprungen (Ist 01.01.2027,
Antwort „Ja“ …)“, Chronik ebenso. Die Langfassung und die eingeklappte Zeile im Planlauf sind richtig.

**Hinweis stimmt**, Stellen heute: `domain/protokoll.ts` `abschlussText` (Z. 104 ff.) und Rücksprungzeile
(Z. 176); `domain/chronik.ts` `ausfuehrungText` (Z. 211–230); `components/Terminnachweis.tsx` Auslöser
(Z. 407, 1320), Excel-Spalte (Z. 922) und PDF-Spalte (Z. 1363); `pages/projekt/PlanlaufDetail.tsx`
„Frühere Durchläufe“ (Z. 1415) und der als gewählt gezeigte Antwort-Knopf; `domain/nachweis.ts` Z. 1079 und
1272 („Nacharbeit nach …“, „Block erneut durchlaufen …“). Neu seit dem Hinweis, durch F-0117: Zeilen 457
und 1335 in `Terminnachweis.tsx` („Ursache der Nacharbeit“) – dort geht es um eine ablehnende Antwort, sie
bleiben. `erprobung.diff` passt nicht mehr (F-0115 bis F-0117) – neu schreiben, nicht einspielen.

**Ergänzen:** Mit F-0139 fällt am übersprungenen Schritt auch die Nummer weg – deshalb ein Paket.
`ABSCHLUSS_ZEILE` in `chronik.ts` (Z. 252) braucht die Antwort nicht, alte Protokollzeilen werden weiter erkannt.

**Frühere Entscheidung:** keine. Ein Grund beim Überspringen (Teil b) bleibt draußen.

## F-0123 mit F-0090 (b, c, d) und N-133 – Spalten, die der Planlisten-Import nicht kennt

**Besteht:** ja. „Planname | Termin“ (k07): nur die graue Zeile „Nicht erkannte Spalten …“, „3 Einträge
übernehmen“ frei (`bilder/F-0123-vorher.jpg`). „Nummer | Plancodierung“ (k05): Plancodierung gilt als nicht
erkannt. Die Langfassung des Exports als Planliste: 105 Zeilen, „7 ändern“
(`bilder/F-0123-langfassung-vorher.jpg`).

**Hinweis stimmt.** Abgleich mit F-0121, F-0122, F-0124, F-0137 (alle seitdem übernommen):
* `PLAN_SPALTEN`, `funktionsSpalten` (`domain/importVorlagen.ts`), `blattVorwahl`, `importTabelle`
  (`domain/importTabelle.ts`) und `eigeneRegel` (`components/SpaltenZuordnen.tsx` Z. 184, 186, 210) sind
  unverändert. Der Teil von `009/pruefer-b/prototyp-gesamt.diff` für `importVorlagen.ts` passt noch, die für
  `PlaeneImport.tsx` und `planlisteImport.ts` nicht – von Hand.
* In `PlaeneImport.tsx` rufen nur noch zwei Stellen `spaltenZuordnen` (Z. 571 und 1238); dazu
  `zuordnen={planSpalten}` am Dialog „Spalten zuordnen“, der dort bisher keines bekommt.
* **Platz beachten:** Seit F-0122 und F-0124 stehen über der Vorschau schon bis zu drei Kästen (fehlende
  Pläne, Gewerk, Hinweise). Der neue Kasten ersetzt deshalb die graue Zeile, statt dazuzukommen: Fehlt
  „Titel“ oder „Eingang Soll“, stehen die nicht erkannten Spalten **nur** im orangen Kasten.
* Fehlende Pläne (F-0122) werden über die Codierung erkannt: Wird bei „Nummer | Plancodierung“ jetzt die
  richtige Spalte gelesen, ändert sich dort auch, was als fehlend gilt – ein Fall dafür in die Prüfung.

**Frühere Entscheidung:** nicht berührt. Es kommt kein Kästchen „Nur Zeilen mit Hinweisen“ zurück (OP-1).

## F-0080 mit F-0084 – „Alles ersetzen“ und Archivstand

**Besteht:** ja, in allen drei Bereichen: Nach dem Einspielen heißt das Projekt weiter „FALSCH“, die neue
Person hält die Funktion (10 Abweichungen von der Sicherung); ein archiviertes Projekt ist auf einem leeren
Gerät wieder aktiv.

**Prototyp auf den heutigen Stand gebracht und erprobt:** `pruefer/prototyp-F-0080-F-0084.diff` (rund 50
Zeilen). 0 Abweichungen, auch nach dem Neuladen; geteiltes Projekt behält den Stand des Registers;
Projektsteuerung und Baubetriebsplanung richtig; Archivstand nach „Zurücksetzen“ und auf leerem Gerät da.
Der alte Prototyp aus Iteration 5 passt nicht mehr.

**Am Hinweis zu ändern** – `ersetzt()` hat seit F-0079 einen **dritten Aufrufer**, „Gespeicherten Stand
übernehmen …“ (`store/store.tsx` Z. 610). Dort soll weiter das Register gelten (so begründet es der Kommentar).
Deshalb die neue Regel nicht an jedes `ersetzt()` hängen, sondern an eine Angabe:
`ersetzt({ archiviert })` nur aus `ersetzeDaten`; „Zurücksetzen“ und „Gespeicherten Stand übernehmen …“ rufen
`ersetzt()` ohne Angabe wie heute. In Baubetriebsplanung und Projektsteuerung ebenso.

**Weiter zu beachten:**
* `exportiereDaten` rufen inzwischen auch „Aktuellen Stand sichern“, zwei Hinweisleisten und die Sammellöschung der
  Planliste (`PlanlisteAktionen.tsx` Z. 1381) auf. Das Feld deshalb in `exportiereDaten` selbst schreiben,
  nicht beim Aufrufer.
* Ist das Register nicht lesbar, das Feld **weglassen** statt `[]` zu schreiben – sonst holte das Einspielen
  alles aus dem Archiv. Im Prototyp noch nicht berücksichtigt.
* Der Satz im Dialog zu geteilten Projekten **ersetzt** „Der gesamte jetzige Bestand in diesem Browser wird
  durch die Sicherung ersetzt.“ bzw. ergänzt ihn nur dann, wenn es ein geteiltes Projekt gibt. Der Dialog hat
  seit F-0079 schon bis zu drei Kästen – keinen vierten.

**Frühere Entscheidung:** „Archivstand allein im Register“ (CLAUDE.md) bleibt gewahrt. Frage E-015 (geteilte
Projekte) ist offen; das Paket setzt die Empfehlung um, die dem heutigen Verhalten entspricht – kein Warten nötig.

## F-0051 – Import der Funktionen wechselt Zuständige, ohne es zu sagen

**Besteht:** ja (`bilder/F-0051-vorher.jpg`): acht offene Schritte wechseln, einer davon steht an; gemeldet wird
nur „3 Zeilen übernommen, 2 Personen neu, 1 aktualisiert.“

**Der Umsetzungshinweis ist überholt – das Paket ist jetzt `mittel`.** Er verlangte, den Schreibweg in eine
reine Funktion zu übertragen. Seit F-0111 gibt es `inEinerAenderung` und `gesammeltAusfuehren`
(`store/store.tsx`): Die vorhandenen Schritte 1 bis 5 in `RollenImport.tsx` bleiben stehen und laufen
einmal echt und einmal als Probe. Erprobt in `pruefer/prototyp-F-0051.diff`:
1. `eintragen` bekommt die Store-Aktionen als Parameter und gibt die Teile der Meldung zurück.
2. Übernehmen: `inEinerAenderung((a) => eintragen(a))` – ein Speichern, und nach einem Fehler ist **nichts**
   geändert. Der Satz „ein Teil der Zeilen kann schon übernommen sein“ und der Kommentar an `uebernehmen`
   stimmen danach nicht mehr und werden kürzer.
3. Vorschau: dieselbe Funktion über `gesammeltAusfuehren` auf einer Probe, danach
   `zustaendigkeitenNachziehen` → `besetzungsWechsel` → `wechselZahlen` (in `useMemo`, unterhalb von
   `kopfDerTabelle`, sonst stürzt der Dialog ab).
4. Kästchen: neue Aktion `anstehendeSchritteBehalten(projectId)` als letzte der Sammlung; sie vergleicht mit dem
   Stand vor dem Import (`data`) und ruft `anstehendeBehalten`.

**Nachweis:** 14 Importdateien aus Iteration 4 durch alte und neue Fassung – Kontakte, Funktionen, Gewerke und
Schritte danach gleich, ebenso die Zahl der Protokollzeilen (`pruefer/rueck/f0051.mjs`). wechsel.xlsx: 8
Schritte, 1 anstehend, mit Haken 7; der „Eingang PLM“ bleibt bei Sabine Klein.

**Einfacher als im Hinweis:** Die Zahlen je Zeile weglassen. „ersetzt Sabine Klein in dieser Funktion“ bleibt,
dazu **ein** Kasten über der Tabelle mit dem Kästchen (Entwurf `pruefer/rueck/f0051-entwurf.jpg`; Einzahl
„1 laufendem Planlauf“ fehlt dort noch). Nennt er die Wechsel, zählt er die Zeilen „ersetzt …“ nicht noch einmal
unter „Zeilen mit Hinweisen“.

**Frühere Entscheidung:** N-4 („… Schritte ohne Person“, Zusätze der Meldungen) ist nicht berührt: Es geht um
einen Wechsel wie beim Besetzen von Hand, nicht um Lücken. Die Kurzmeldung deshalb nur um „8 offene Schritte
übergeben“ ergänzen, nicht mehr.

## F-0086 (b) – beendeter Planlauf ändert seinen Terminnachweis

**Besteht:** ja (`bilder/F-0086-vorher.jpg`): PLV-001 ersatzlos abgebrochen, Auftraggeber 2; Eingang Soll 14 Tage
später → Auftraggeber 12, Zeitgewinn 10.

**Hinweis stimmt vollständig.** `005/pruefer-a/probe-F-0086.diff` passt noch ohne Anpassung; mit dem Teil
`domain/bestand.ts` bleibt der Nachweis bei 2. **Nur diesen Teil nehmen** – der Teil `store.tsx` ist (a) und
wartet auf E-016. Sitz ist weiter `bestandAendern` (Z. 103). Die Erprobung deckt auch gebündelte und aufgeteilte
Läufe ab; im Programm nachgesehen habe ich heute nur den ersatzlosen Abbruch.

**Frühere Entscheidung:** passt zu R-43 („erledigte Schritte behalten ihr Soll“) und zu FE-20/VF-1; greift E-008
(freie Tage) und E-006 (Abbruch zurücknehmen) nicht vor – beide offen.

## F-0134, dann F-0135 – Suche und Filter

**Bestehen:** ja. „Planläufe“: „Tanaka“, „Sarikaya“, „Beck“ je 0 von 7, obwohl sie in der Zeile stehen
(`bilder/F-0134-vorher.jpg`); Planliste: „Index A“ 0 Treffer, keine Trefferzahl, kein Filter nach Gewerk oder Stand
(`bilder/F-0135-vorher.jpg`).

**Hinweise stimmen.** Der Prototyp (`009/pruefer-c/probe.diff`, Teile `Plaene.tsx` und `Uebersicht.tsx`) passt
ohne Anpassung und läuft auf dem heutigen Stand; zusammen mit F-0086 und F-0132 in
`pruefer/prototyp-rest-F-0086-F-0132-F-0134-F-0135.diff`. Die dort genannte Schwäche bleibt zu beheben
(Verzeichnis mit einzeln laufenden Plänen nicht unter „Nicht gestartet“).

**Ergänzen:**
* Unterzeile der Karte: Bei Suche oder Filter steht „28 von 169 Einträgen · Spaltenüberschrift klicken zum
  Sortieren“ **statt** der Zählung der Arten, nicht zusätzlich.
* `domain/uebersicht.ts` hat `wartetAufEingang` (Z. 417) – verwenden, nicht neu schreiben.
* Die Klasse `pl-fristen-filter` steht in `auswahl.css` auch in der Regel für 400 px und in `Fristen.tsx`, das
  F-0105 gerade geändert hat – erst danach umbenennen.

**Gab es schon einmal Filter in der Planliste?** Nach Gewerk oder Stand: nein. In der erreichbaren
Versionsgeschichte (ab 27.11.2026, der Klon ist flach) kannte die Planliste nur „Alle / Pläne /
Verzeichnisse“, seit dem 08.12. dazu „Codierung mehrfach vergeben“. Was mit R-38/R-39 wegfiel, war der Filter
samt Excel zur **Prüfung der Codierung gegen das Schema** – er verschwand mit der Prüfung
(`docs/OPTIMIERUNG.md`, Nachtrag 08.12.2026: „gemeldet werden nur mehrfach vergebene Codierungen“). N-2/R-48
betraf Termin**spalten** der Liste „Planläufe“, nicht Filter; deren Filter für Gewerk, Status und Zuständige blieben.
Der Commit `fc91ef7` selbst liegt nicht im Klon, ich stütze mich auf OPTIMIERUNG und die älteste vorhandene
Fassung. F-0135 widerspricht also nichts.

**Am Rande:** R-20 (Filter werden nach „Zurück“ nicht wiederhergestellt) gilt seit F-0014 nicht mehr; F-0135 folgt
dem heutigen Verhalten. Die Zeile in `fruehere-entscheidungen.md` sollte das sagen.

## F-0132 – eigene Kontaktdaten in Projekten ohne Stern

**Besteht:** ja: Stern aus, unter „Angemeldet als“ Telefon und E-Mail eingetragen → der Kontakt im Projekt bleibt leer.

**Hinweis stimmt.** Der Teil `domain/engine.ts` des Prototyps passt ohne Anpassung; danach kommen beide Angaben
an. Den Text `kontaktHinweis` (`App.tsx`, jetzt Z. 203 vor F-0105) ersetzen, keinen dazuschreiben. Punkt 2
(Prüfliste bei fremdem Kontakt) ist der einzige neue Satz – er erscheint nur nach „Alles ersetzen“ mit der
Sicherung einer Kollegin. Wer schlank bleiben will, lässt ihn weg; der Fehler ist auch ohne ihn behoben.

**Reihenfolge:** nicht gleichzeitig mit F-0080 prüfen – beide ändern, was nach „Alles ersetzen“ am eigenen
Kontakt steht. Nach dem zweiten Paket einmal gemeinsam nachsehen.

**Frühere Entscheidung:** keine. „Projekte mit Stern: dort ist die angemeldete Person zuständig“ bleibt.

## F-0106 – „Projekt löschen?“

**Besteht:** ja (`bilder/F-0106-vorher.jpg`), danach „Projekt gelöscht.“ ohne Namen.

**Hinweis stimmt**, `pages/projekt/Einstellungen.tsx` Z. 163–166, `archivierbar` ist dort schon bestimmt.
**Kürzen:** Projektvarianten und Pflichtenheft nicht aufzählen – Pläne, Planläufe (davon laufend) und Personen
genügen für die Entscheidung. Der Satz zum Archivieren steht auf derselben Seite eine Karte höher schon
ausführlich; im Dialog reicht er in der kurzen Form des Hinweises.

**Frühere Entscheidung:** keine. N-4 („Zusätze der Meldungen“) betraf Kurzmeldungen zu fehlenden Personen; der
Projektname in der Meldung ist kein solcher Zusatz.

---

## Nicht geprüft

* F-0123: nur der heutige Zustand, die Lösung habe ich nicht erneut erprobt.
* F-0119: Terminnachweis als PDF und Excel nur im Code.
* F-0080/F-0084: zwei Fenster, Personen mit Funktionen in zwei Gewerken, Sicherung aus früherer Fassung.
* Dunkles Schema und 400 px nur für F-0141; bei F-0135 gelten die Bilder aus Iteration 9.
