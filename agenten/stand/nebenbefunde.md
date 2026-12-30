# Nebenbefunde – Beobachtungen außerhalb der Arbeitspakete

Was Programmierer und Gutachter nebenbei sehen, ist noch kein Befund: Niemand hat es eigens
nachgestellt und eingestuft. Der Chef gibt die offenen Punkte dem Tester mit, dessen Gebiet sie
betreffen; meldet er sie als Befund, laufen sie den üblichen Weg (Prüfer, Entscheidung, Paket).
Erledigtes bekommt die F-Nummer oder den Vermerk „nicht bestätigt“.

| Nr. | Von | Gebiet | Beobachtung | Stand |
| --- | --- | --- | --- | --- |
| N-01 | Gutachter F-0014 | planliste | 400 px: Nach der Rückkehr aus einem Planlauf rollt die Tabelle der Planliste seitlich an den Anfang; der fokussierte Öffner der Zeile steht dann außerhalb des Fensters. | offen |
| N-02 | Gutachter F-0014 | planlaeufe | Reiter „Planläufe“: Die Sortierung übersteht eine Suche ohne Treffer nur nach einer Rückkehr aus einem Planlauf, sonst nicht – uneinheitlich. | offen |
| N-03 | Gutachter F-0014 | fristen | Fristenliste, „Gliedern nach Projekt“: Der Gruppenkopf führt ins Projekt; von dort zurück beginnt die Liste mit der Vorgabe (kein Planlauf davor). | offen |
| N-04 | Gutachter F-0003 | fristen | Nach „Übernehmen“ bzw. „Zurücknehmen“ im Dialog „Soll vorgeben“ liegt der Tastaturfokus auf der Seite, weil die Aktionsleiste der Auswahl verschwindet. | offen |
| N-05 | Gutachter F-0003 | fristen | „Soll vorgeben“: Ein Tippfehler weit in die Zukunft (2207 statt 2027) bleibt ohne Hinweis. | offen |
| N-06 | Gutachter F-0003 | fristen | „Soll vorgeben“: Am gesperrten „Übernehmen“ (Termin vor heute, Kästchen nicht gesetzt) steht kein Grund. | offen |
| N-07 | Programmierer F-0007 | planliste | „Planlauf starten“ im Eintrag eines vorhandenen Plans meldet „Eintrag angelegt und Planlauf gestartet …“, obwohl kein Eintrag angelegt wurde. | offen |
| N-08 | Gutachter F-0007 | planliste | Die leere Planliste zeigt „Neuer Eintrag“ zweimal als Hauptknopf (Kopf und Leerzustand). | offen |
| N-09 | Gutachter F-0007 | querschnitt | Nach einem Wechsel des Reiters über eine Kachel oder einen Knopf (`gotoTab`) liegt der Tastaturfokus auf keinem Element; bis „Neuer Eintrag“ sind es dann sieben Tabs. | offen |
