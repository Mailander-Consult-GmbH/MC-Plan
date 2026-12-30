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
| N-04 | Gutachter F-0003 | fristen | Nach „Übernehmen“ bzw. „Zurücknehmen“ im Dialog „Soll vorgeben“ liegt der Tastaturfokus auf der Seite, weil die Aktionsleiste der Auswahl verschwindet. | F-0039 |
| N-05 | Gutachter F-0003 | fristen | „Soll vorgeben“: Ein Tippfehler weit in die Zukunft (2207 statt 2027) bleibt ohne Hinweis. | F-0039 |
| N-06 | Gutachter F-0003 | fristen | „Soll vorgeben“: Am gesperrten „Übernehmen“ (Termin vor heute, Kästchen nicht gesetzt) steht kein Grund. | F-0039 |
| N-07 | Programmierer F-0007 | planliste | „Planlauf starten“ im Eintrag eines vorhandenen Plans meldet „Eintrag angelegt und Planlauf gestartet …“, obwohl kein Eintrag angelegt wurde. | F-0040 |
| N-08 | Gutachter F-0007 | planliste | Die leere Planliste zeigt „Neuer Eintrag“ zweimal als Hauptknopf (Kopf und Leerzustand). | offen |
| N-09 | Gutachter F-0007 | querschnitt | Nach einem Wechsel des Reiters über eine Kachel oder einen Knopf (`gotoTab`) liegt der Tastaturfokus auf keinem Element; bis „Neuer Eintrag“ sind es dann sieben Tabs. | F-0042 |
| N-10 | Programmierer F-0008 | querschnitt | Die Beschriftungen von `Field` sind nicht mit ihrem Eingabefeld verknüpft (ein Klick auf die Beschriftung setzt den Fokus nicht, Vorleseprogramme nennen das Feld nicht beim Namen). | F-0041 |
| N-11 | Programmierer F-0008 | planliste | Die Kurzmeldung überdeckt im Eintragsdialog kurz den Knopf „Abbrechen“. | offen |
| N-12 | Gutachter F-0008 | planliste | Hinweis auf ein unbekanntes Gewerk erscheint beim Tippen erst nach 0,7 s: Wer sofort „Anlegen und Planlauf starten“ klickt, legt ohne Hinweis an; in Paketdialog und Sammelaktion rücken Feld und Hauptknopf beim Erscheinen (Klick kann danebengehen); steht der Hinweis, wird er Vorleseprogrammen je Zeichen neu angesagt. Anregung: sofort zeigen, sobald die Eingabe kein Anfang eines Gewerks des Projekts mehr ist, nur bei einem Anfang warten. | F-0038 |
| N-13 | Gutachter F-0008 | planliste | Bei vielen Gewerken ist der Hinweis sehr lang (29 Gewerke: 20 Zeilen im Eintragsdialog); der Satz zur Folge steht dann ganz am Ende. | F-0038 |
| N-14 | Gutachter F-0008 | planliste | Sammelaktion „Gewerk/Planungsphase …“: Platzhalter „unterschiedlich – bleibt“ auch dann, wenn alle gewählten Einträge leer sind. | offen |
| N-15 | Gutachter F-0008 | planliste | Nach dem Anlegen mit unbekanntem Gewerk nennt die Kurzmeldung das Gewerk nicht; „Lücken der Zuständigkeit“ bietet dafür weiter „Funktion anlegen …“ an. | offen |
| N-16 | Gutachter F-0008 | – (Code) | Kopfkommentar von `PlanDialog` in `pages/projekt/Plaene.tsx` nennt bei „bleiben stehen (`fertig`)“ das Eingang Soll noch nicht – beim nächsten Paket an dieser Datei mitnehmen (Auftrag an den Programmierer, kein Fall für die Tester). | F-0040 |
| N-17 | Programmierer F-0004 | fristen | Fristenliste, gestapelte Ansicht bis 640 px: Es gibt kein „Alle angezeigten Schritte auswählen“, weil der Tabellenkopf ausgeblendet ist. | offen |
| N-18 | Programmierer F-0004 | fristen | Zu N-04 nachgestellt (`agenten/.arbeit/001/prog-F-0004/n01-soll-fokus.mjs`): Nach „Soll vorgeben …“ → „Übernehmen“ mit der Tastatur fällt der Fokus auf die Seite. | F-0039 |
| N-19 | Gutachter F-0004 | planlaeufe | **Wichtig (Daten):** Der Dialog „Schritte erledigen“ (Reiter „Planläufe“ und jetzt auch Fristenliste) sperrt ein eingetipptes Ist-Datum in der Zukunft nicht – er zeigt nur „Das Ist-Datum liegt in der Zukunft.“ und speichert es (im Test Ist 05.01.2027 im Bestand). Der einzelne Haken weist das ab. Stelle: `components/SammelErledigen.tsx`, wirkt auf beide Aufrufer. | F-0037 |
| N-20 | Testerin Qualität (It. 2) | e-mail | Ein Wechsel der Vorlage im E-Mail-Dialog verwirft bearbeiteten Betreff und Text ohne Rückfrage (so dokumentiert). | offen |
| N-21 | Testerin Qualität (It. 2) | e-mail | Dialog „Erinnern“: Der Untertitel „2 Personen · 3 anstehende Schritte“ zählt den Schritt ohne Person mit. | offen |
| N-22 | Prüfer C (It. 2), zu F-0032 | e-mail | Teil B von F-0032 (Weg zurück): „Erinnern“ wählt die fest gewählte Vorlage der Übergabe-Regel vor, wenn am Schritt im laufenden Durchlauf noch keine E-Mail vermerkt und er nicht überfällig ist (kleine Funktion in `domain/mailRegeln.ts`, Vorgänger wie `ausloeserVon`). Eigener Auftrag nach Teil A. | offen |
| N-23 | Prüfer A (It. 2), zu F-0022 | planlauf | Leichter Text-Teil von F-0022: Am ersatzlos abgebrochenen Planlauf (roter Hinweis) und im Eintragsdialog sagen, wie es weitergeht (neuer Index von vorn oder Lauf löschen) – unabhängig von Frage E-006. | offen |
| N-24 | Prüfer C (It. 2), zu F-0031 | terminnachweis | Der PDF-Dialog des Terminnachweises nennt das Kapitel „Versandte Erinnerungen“ (`Terminnachweis.tsx`), KaPlan kennt nur vorbereitete E-Mails. | offen |
| N-25 | Prüfer C (It. 2) | – (Stand) | Die Vorschläge zu CLAUDE.md `F-0008.diff` (Warten des Gewerk-Hinweises) und `F-0003.diff` (Aufzählung der Soll-Hinweise) passen nach F-0038 bzw. F-0039 nicht mehr – die Programmierer dieser Pakete legen ihren Vorschlag so ab, dass er die früheren berichtigt (Auftrag an den Programmierer). | offen |
| N-26 | Prüfer A (It. 2), zu F-0024 | planlaeufe | Reiter „Planläufe“: Die Auswahl zählt Zeilen („3 ausgewählt“), nicht Planläufe – nur das Wort angleichen („… Einträge ausgewählt“); der Knopf „Schritte erledigen“ lässt sich auch drücken, wenn alles ausgelassen wird. | erledigt mit F-0037/F-0024 |
| N-27 | Programmierer F-0037, vom Gutachter bestätigt | planlauf | „Schritt anpassen“: Das Feld „Eingang“ hat keine Obergrenze (ein Eingang in der Zukunft lässt sich speichern). | offen |
| N-28 | Programmierer F-0037, vom Gutachter bestätigt | planlaeufe | Sammeldialog „Schritte erledigen“: Bei geleertem Ist-Datum ist der Hauptknopf gesperrt, ohne dass ein Hinweis sagt, warum. | offen |
| N-29 | Gutachter F-0037 | planlaeufe | Reiter „Planläufe“: Die Karte zählt „Einträge“ auf zwei Arten – die Auswahlleiste zählt mitlaufende Pläne mit („5 Einträge ausgewählt“), Kartenkopf („3 von 7 Einträgen“) und Paketzeile („3 laufende Einträge“) nicht. | offen |
| N-30 | Gutachter F-0037 | planlaeufe | Nach „Schritte erledigen“ bleibt die Auswahl im Reiter „Planläufe“ stehen, in der Fristenliste wird sie aufgehoben. | offen |
| N-31 | Gutachter F-0037 | planlauf | „Schritt anpassen“: Ein Ist nach heute meldet nur die Kurzmeldung, das Feld ist nicht markiert; verglichen wird das Datum als Text (fünfstelliges Jahr fiele durch, Chromium lässt es wegen `max` nicht tippen). | offen |
| N-32 | Programmierer F-0019 | planlauf | Nach „Schritt einfügen“ heißt es „2 Schritte weichen … ab“ (der Vorgänger zählt mit), ohne zu sagen, welche. | offen |
| N-33 | Programmierer F-0019 | planlauf | „Schritt anpassen“ nennt den Schritt nicht im Titel, nur im Feld „Bezeichnung“. | offen |
| N-34 | Gutachter F-0019 (zu N-32) | planlauf | „Schritt einfügen“ kennzeichnet auch nur umgehängte Schritte als Abweichung – bei „am Ende von „Fachprüfung““ nennt der Kopf dann „Prüfung der Nachreichung“, die niemand angefasst hat. Ohne Kennzeichen „eingefügt“ nicht zu trennen; gehört zur Frage E-004. | wartet auf E-004 |
| N-35 | Gutachter F-0019 | planlauf | Die Überschrift „Nicht im aktuellen Verlauf – werden bei anderer Entscheidung durchlaufen:“ führt in einer Nacharbeitsschleife den ganzen Rest des Ablaufs; „bei anderer Entscheidung“ trifft dann nicht (vorher schon so). | offen |
| N-36 | Programmierer F-0025 | planliste-import | Dialog „Spalten zuordnen“ bei 400 px: Die Auswahl ist schmal, die Tabelle rollt quer (vorher schon); der geschlossene Eintrag zeigt nur „Datum Ausgabe (n…“. | offen |
| N-37 | Chef (It. 2) | – (Ablauf) | Vorher-Bilder der Tester heißen `<tester>-<n>.jpg` (Feld `bild` am Befund), nicht `F-xxxx-vorher.jpg` – im Auftrag an Programmierer und Gutachter den Pfad aus dem Befund nennen. | Ablauf angepasst |
| N-38 | Gutachter F-0025 | planliste-import | Senkrecht verbundene Zellen „Gewerk“/„Eingang Soll“: Nur die erste Zeile des Blocks bekommt den Wert, ohne Hinweis (Umfeld F-0026/F-0027). | offen |
| N-39 | Gutachter F-0025 | planliste-import | Beim Rollen der Vorschau scheinen Zeilen in einem etwa 20 px hohen Streifen über der stehenden Kopfzeile durch. | offen |
| N-40 | Gutachter F-0025 | planliste-import | Übernehmen schreibt je Zeile einzeln – 135 Einträge brauchen 3,6 s. | offen |
| N-41 | Gutachter F-0025 | planliste-import | Die Abschlussmeldung des Imports nennt nicht übernommene (abgewählte) Zeilen nicht. | offen |
| N-42 | Gutachter F-0025 | – (Querschnitt) | Gesperrtes Kästchen in `label.checkbox` (`global.css`): Die Beschriftung ist nicht gedämpft, im dunklen Schema kaum von einem freien zu unterscheiden – betrifft auch `Plaene.tsx` und den Workflow-Editor der Baubetriebsplanung (gemeinsamer Baustein, über das Planlaufmanagement hinaus). | offen |
| N-43 | Gutachter F-0025 | planliste-import | Ein angekündigter Plan ohne Index, der später mit Index a kommt, gilt im Import als neuer Index: Der laufende Planlauf wird abgebrochen, ein neuer gestartet (`zeileAbgleichen`, vorher schon so). | offen |
| N-44 | Gutachter F-0025 | planliste-import | Rest von F-0025: „Summe \| n Pläne“ genau in den Spalten Plan-Nr. und Titel bleibt mit Hinweis vorgewählt; abgewählt bleiben echte Pläne nur mit Plan-Nr. und – ohne Nummer – mit genau zwei Zellen. Dass auch vorgewählte Zeilen fraglich sind, sagt ohne Umschalter nur die Zählzeile, nicht die Leiste. | offen (Entscheidung des Chefs, im Tagesbericht nennen) |
