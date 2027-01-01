# Frühere Entscheidungen des Auftraggebers zum Planlaufmanagement

Nachschlageliste für Tester, Prüfer, Programmierer und Gutachter, zusammengestellt am 01.01.2027 aus
`docs/OPTIMIERUNG.md`, `CLAUDE.md`, README, Inventar und der Versionsgeschichte. Sie ergänzt
`CLAUDE.md`, ersetzt sie nicht. Ob ein Satz in einer Commit-Nachricht der Wunsch des Auftraggebers
war oder nur die Umsetzung, ist nicht immer zu trennen; im Zweifel fragen statt bauen.

Achtung bei den Kennungen: „F-1 … F-19“ der Stellungnahme sind nicht „F-0001 …“ der Agenten, „E-1 bis
E-5“ vom 10.12.2026 nicht „E-001 …“. Alle „☐“-Punkte der Hauptliste in `docs/OPTIMIERUNG.md` sind
unentschieden. „OPT“ = `docs/OPTIMIERUNG.md`.

### Zurückgebaut oder abgelehnt – nicht wieder einbauen

| Was | Kennung, Fundstelle |
| --- | --- |
| Terminspalten, Knopf „Spalten“, Kachel „Pläne mit Verzug ggü. Basis“ in der Planlaufliste | N-2, R-48 · `af0fad1`, OPT Z. 167–176 |
| „Verzug im Projekt“ – Verzug nur je Planlauf im Terminnachweis | N-3, G-7c · `a053c3c` |
| „… Schritte ohne Person“ in der Planlaufliste, Zusätze der Meldungen | N-4 · `633838c` |
| Vermerke, Wiedervorlage, Grund und Bericht-Nr. der Nacharbeit | N-5 · `1ebfa5a` |
| „Auswahl aus Liste …“, Vorbelegung von „Schritte erledigen …“ | N-9 · `050aa0c` |
| „im Projekt nicht besetzt“ im Workflow-Editor | R-18 · `fc4fa23` |
| Prüfung der Plancodierung gegen das Schema, Filter und Excel dazu | R-38, R-39 · `fc91ef7` |
| „Auf Wunsch von“ beim Soll von Hand | R-25 · `77166ee` |
| Kalendertage, Wahl der Zählweise | G-4c · `c7d678e`, `CLAUDE.md` |
| Hinweisleiste und Protokollzeile nach einer Umstellung | 09.12. · `d01d155`, `3ec54dd` |
| Umschalter „Markierte \| Alle“ | U-2, R-10 · OPT Z. 102–108 |
| Kästchen „Nur Zeilen mit Hinweis“ im Planlisten-Import | OP-1 · `7cc6d2f` |
| Ansicht „Chronologie“, Zusatzzeilen in der Kopfkarte | 11.12. · `c000cff` |
| Eingang je Schritt in der Schrittliste | 11.12. · `a9aff4c` |
| „Maßnahmen“/Bemerkung und „Ende voraussichtlich“ in der Kurzfassung | 11.12. · `9c16270` |
| „Bemerkung“ in der Langfassung | `afd5b92` |
| Prüfbericht speichern, ans Erledigen koppeln, „Weitergabe an“, Protokolleintrag | 11.12. · `ced2978`, `4d5a43e` |
| Projektstatus im Planlaufmanagement | GF-5 · `706e55c` |
| Outlook im Web, formatierter Text, .eml | G-2b · `af35b5e`, `0caa549`, `CLAUDE.md` |
| Projektübergreifende Erinnerungen | R-26, R-27 · `7112c85` |
| Grußformel und `{{absender}}` in den Vorlagen | G-2e · `7112c85` |
| Ansicht aller oder unbesetzter Funktionen im Projekt | 27.11. · `56cd9b1`, `cbb0f29` |
| Eigene Pflichtenheft-Vorlagen | 27.11. · `a2975fa` |
| Station auf Deckblatt und Anlagen | 27.11. · `069e225` |
| Zusatzangaben in den Vorlagenlisten (nur Name und Schaltflächen) | 16.11. · `561e9d2` |
| Farbmodus für Rot-Grün-Sehschwäche | 16.11. · `0701c86` |
| Kennzahlen auf den Projektkacheln | 06.11. · `b5f5f08` |
| Beschreibungstexte auf der Startseite | 09.11. · `266080b` |
| Schrittart „Sonstiges“ | 26.10. · `77adfa0` |
| Betriebsruhe oder Feiertage automatisch in vorhandene Projekte | G-7g · OPT, `CLAUDE.md` |
| Nummern ohne bekannten Inhalt: FE-2, FE-5, FE-10, OP-3, -5, -7, -9, -16 bis -19, -21 bis -29, -31, -32, -34 bis -37, NF-5, -6, -8 bis -12, GF-1; später: RB-2, OP-38, NF-13 | 10.12. · OPT, „Nicht eingearbeitet“ |

### Festgelegt – so soll es sein

| Was | Kennung, Fundstelle |
| --- | --- |
| Leitlinie „Lieber simpel und gut“ | 10.12. · OPT |
| Der Haken erledigt nie stillschweigend, fragt nach Antwort und Tag | F-1, A-2 · `efdd99d` |
| Nicht an sich selbst erinnern; „Versandmail …“ am eigenen Versandschritt | F-10 · `14fab30`, OP-4 |
| Ohne Regel keine E-Mail; vorbereitete Versandmail nicht doppelt vorschlagen | `e82f89f`, OP-6 |
| „Soll vorgeben …“: ein Datum für alle, ohne Vorschau, ohne Frage nach der Seite | NF-1 · `84247f3` |
| Basisplan ab Eingang Soll, spätere Änderung ist ein Posten | FE-20, VF-1 · `922b7c6` |
| Herausgelöster Plan rechnet ab seinem eigenen Eingang Soll | GF-7 · `a7bfe5e` |
| „Kalender geändert“ zählt zum Auftraggeber (löst R-42 ab) | OP-2, FE-16, GF-4 · `a53e003` |
| Erledigte Schritte behalten ihr Soll | R-43 · `9da176c` |
| Nacharbeit: vier Seiten, Vorgabe Planer | OP-30 · `a53e003` |
| „Workflow ändern …“ startet neu, Verzug im Nachweis zuordnen | VF-2, FE-1, FE-15 |
| Neuer Index nach ersatzlosem Abbruch, der abgebrochene bleibt | OP-15 · `07af284` |
| Neuer Index ohne Personen von Hand; neue Ausgabe nimmt Pläne mit | R-33 · `7835236`; R-4 · `23db6b5` |
| Import: Neustart, älterer Index, höchster Index gilt; Änderungen zuerst | R-15 bis R-17 · `3c0f35c`; OP-1 |
| „Zurück“ führt zur Herkunft. Der Zusatz „Filter werden nicht wiederhergestellt“ beschrieb den damaligen Umfang und gilt seit F-0014 nicht mehr | R-20 · `a354403` |
| Dialoge mit Eingaben schließen nicht durch Klick daneben | FE-7 · `8acd11e` |
| Überall „Demnächst fällig“ | RB-3 · `8909e73` |
| Excel-Kurzfassung nach Vorlage, Abschnitte am Ende | 20.10. · `49d0011` |
| Terminmatrix nur Excel, nur aktuelle Läufe | NF-14 · `918bb4f` |
| Termine und Freigabe-Nr. in der Kurzfassung nur auf Wahl | R-66 · `49463b4`; NF-2 · `c29fb5e` |
| Langfassung: je Plan eine Seite | `f2c8814` |
| Chronik zeigt Übernommenes nur einmal | N-16, FE-19 · `4746147` |
| Freigabedatum ist reine Angabe | 15.12. · `4066189` |
| Übersprungene Schritte grau, Tag des Prüfberichts, „Bemerkung“ statt „Maßnahmen“ | 17.12. · `3bceafa` |
| Pflichtenheft: Änderungsindex ohne Kapitelnummern, Prüfliste nach Wirkung, keine Ausgabe ohne Eintrag | RB-1, FE-6 · `5cee3ec`; OP-8 · `e08a0c1`; FE-14 |
| Projektcode leer, kein fremdes Beispiel | R-7, F-13 · `3043466` |
| Geänderte Vorlagentexte nur in neuen Pflichtenheften | FE-13, GF-6a, NF-7 |
| Kontaktdaten unter „Angemeldet als“, markierte Projekte | FE-8 · `2f1d10e` |
| Projektnummer über dem Namen | 03.12. · `0386bc9` |
| Terminnachweis als PDF mit Kapitelwahl | A-42 · `3efc6b2` |

### Von der Umsetzung entschieden, dem Anwender vorzulegen

| Was | Kennung, Fundstelle |
| --- | --- |
| Wieder bündeln lässt das Eingang Soll des Verzeichnisses stehen (siehe E-016) | E-1 · `c441505`, OPT |
| Ausgabedialog sperrt bei Änderungen ohne gewählten Eintrag | E-2 |
| Kontaktfelder nur im Planlaufmanagement | E-3 |
| Fokus bleibt in der Prüfliste | E-4 |
| Leerzustand des Terminrechners nennt den Zielschritt | E-5 |
| Verlegter Basisplan rechnet mit den heutigen freien Tagen | A-2 (Offen bleibt) · OPT |
