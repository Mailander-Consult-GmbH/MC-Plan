# Nebenbefunde – Beobachtungen außerhalb der Arbeitspakete

Was Programmierer und Gutachter nebenbei sehen, ist noch kein Befund: Niemand hat es eigens
nachgestellt und eingestuft. Der Chef meldet die wichtigsten offenen Punkte je Iteration als
Befunde der Quelle „team“ (`befunde-team.json`, siehe `agenten/CHEF.md`, Schritt 2); der Prüfer
stellt sie nach und stuft sie ein. In der Spalte „Stand“ steht dann die F-Nummer.

| Nr. | Von | Gebiet | Beobachtung | Stand |
| --- | --- | --- | --- | --- |
| N-01 | Gutachter F-0014 | planliste | 400 px: Nach der Rückkehr aus einem Planlauf rollt die Tabelle der Planliste seitlich an den Anfang; der fokussierte Öffner der Zeile steht dann außerhalb des Fensters. | offen |
| N-02 | Gutachter F-0014 | planlaeufe | Reiter „Planläufe“: Die Sortierung übersteht eine Suche ohne Treffer nur nach einer Rückkehr aus einem Planlauf, sonst nicht – uneinheitlich. | offen |
| N-03 | Gutachter F-0014 | fristen | Fristenliste, „Gliedern nach Projekt“: Der Gruppenkopf führt ins Projekt; von dort zurück beginnt die Liste mit der Vorgabe (kein Planlauf davor). | offen |
| N-04 | Gutachter F-0003 | fristen | Nach „Übernehmen“ bzw. „Zurücknehmen“ im Dialog „Soll vorgeben“ liegt der Tastaturfokus auf der Seite, weil die Aktionsleiste der Auswahl verschwindet. | gemeldet (It. 2, Team 3) |
| N-05 | Gutachter F-0003 | fristen | „Soll vorgeben“: Ein Tippfehler weit in die Zukunft (2207 statt 2027) bleibt ohne Hinweis. | gemeldet (It. 2, Team 3) |
| N-06 | Gutachter F-0003 | fristen | „Soll vorgeben“: Am gesperrten „Übernehmen“ (Termin vor heute, Kästchen nicht gesetzt) steht kein Grund. | gemeldet (It. 2, Team 3) |
| N-07 | Programmierer F-0007 | planliste | „Planlauf starten“ im Eintrag eines vorhandenen Plans meldet „Eintrag angelegt und Planlauf gestartet …“, obwohl kein Eintrag angelegt wurde. | gemeldet (It. 2, Team 4) |
| N-08 | Gutachter F-0007 | planliste | Die leere Planliste zeigt „Neuer Eintrag“ zweimal als Hauptknopf (Kopf und Leerzustand). | offen |
| N-09 | Gutachter F-0007 | querschnitt | Nach einem Wechsel des Reiters über eine Kachel oder einen Knopf (`gotoTab`) liegt der Tastaturfokus auf keinem Element; bis „Neuer Eintrag“ sind es dann sieben Tabs. | gemeldet (It. 2, Team 6) |
| N-10 | Programmierer F-0008 | querschnitt | Die Beschriftungen von `Field` sind nicht mit ihrem Eingabefeld verknüpft (ein Klick auf die Beschriftung setzt den Fokus nicht, Vorleseprogramme nennen das Feld nicht beim Namen). | gemeldet (It. 2, Team 5) |
| N-11 | Programmierer F-0008 | planliste | Die Kurzmeldung überdeckt im Eintragsdialog kurz den Knopf „Abbrechen“. | offen |
| N-12 | Gutachter F-0008 | planliste | Hinweis auf ein unbekanntes Gewerk erscheint beim Tippen erst nach 0,7 s: Wer sofort „Anlegen und Planlauf starten“ klickt, legt ohne Hinweis an; in Paketdialog und Sammelaktion rücken Feld und Hauptknopf beim Erscheinen (Klick kann danebengehen); steht der Hinweis, wird er Vorleseprogrammen je Zeichen neu angesagt. Anregung: sofort zeigen, sobald die Eingabe kein Anfang eines Gewerks des Projekts mehr ist, nur bei einem Anfang warten. | gemeldet (It. 2, Team 2) |
| N-13 | Gutachter F-0008 | planliste | Bei vielen Gewerken ist der Hinweis sehr lang (29 Gewerke: 20 Zeilen im Eintragsdialog); der Satz zur Folge steht dann ganz am Ende. | gemeldet (It. 2, Team 2) |
| N-14 | Gutachter F-0008 | planliste | Sammelaktion „Gewerk/Planungsphase …“: Platzhalter „unterschiedlich – bleibt“ auch dann, wenn alle gewählten Einträge leer sind. | offen |
| N-15 | Gutachter F-0008 | planliste | Nach dem Anlegen mit unbekanntem Gewerk nennt die Kurzmeldung das Gewerk nicht; „Lücken der Zuständigkeit“ bietet dafür weiter „Funktion anlegen …“ an. | offen |
| N-16 | Gutachter F-0008 | – (Code) | Kopfkommentar von `PlanDialog` in `pages/projekt/Plaene.tsx` nennt bei „bleiben stehen (`fertig`)“ das Eingang Soll noch nicht – beim nächsten Paket an dieser Datei mitnehmen (Auftrag an den Programmierer, kein Fall für die Tester). | gemeldet (It. 2, Team 4) |
| N-17 | Programmierer F-0004 | fristen | Fristenliste, gestapelte Ansicht bis 640 px: Es gibt kein „Alle angezeigten Schritte auswählen“, weil der Tabellenkopf ausgeblendet ist. | offen |
| N-18 | Programmierer F-0004 | fristen | Zu N-04 nachgestellt (`agenten/.arbeit/001/prog-F-0004/n01-soll-fokus.mjs`): Nach „Soll vorgeben …“ → „Übernehmen“ mit der Tastatur fällt der Fokus auf die Seite. | gemeldet (It. 2, Team 3) |
| N-19 | Gutachter F-0004 | planlaeufe | **Wichtig (Daten):** Der Dialog „Schritte erledigen“ (Reiter „Planläufe“ und jetzt auch Fristenliste) sperrt ein eingetipptes Ist-Datum in der Zukunft nicht – er zeigt nur „Das Ist-Datum liegt in der Zukunft.“ und speichert es (im Test Ist 05.01.2027 im Bestand). Der einzelne Haken weist das ab. Stelle: `components/SammelErledigen.tsx`, wirkt auf beide Aufrufer. | gemeldet (It. 2, Team 1) |
