# Inventar der Anwendung

Stand: Analyse des Quellcodes im Repository `Mailander-Consult-GmbH/MC-Plan`
(Zweig `main`). Es sind ausschließlich Sachverhalte
aufgeführt, die sich im Code belegen lassen; Dateipfade verweisen auf die
jeweilige Fundstelle.

## 1. Zweck der Anwendung

**KaPlan** besteht aus den Bereichen **Planlaufmanagement**,
**Baubetriebsplanung** und **Projektsteuerung**; die letzten beiden liegen als
erster Entwurf vor. Projekte und Projektbeteiligte teilen sie sich über das
gemeinsame Projektregister. Die Abschnitte 1 bis 6
beschreiben das Planlaufmanagement, Abschnitt 7 die Baubetriebsplanung,
Abschnitt 8 die Projektsteuerung, Abschnitt 9 das Projektregister,
Abschnitt 10 „Angemeldet als“. Die früheren Bereiche Leistungsnachweise und
Controlling sind entfernt (`ENTFERNTE_BEREICHE` in `src/shell/router.ts`).

Der Bereich verwaltet die Planläufe von Bauprojekten: Zu
jedem Plan bzw. Planverzeichnis wird ein Workflow (Prozesskette) gestartet,
dessen Schritte Soll-Termine, eine zuständige Funktion und eine Person tragen
(`src/bereiche/planlauf/domain/engine.ts`, `src/bereiche/planlauf/domain/types.ts`).
Ein Planverzeichnis durchläuft den Planlauf entweder **gebündelt** – das
Verzeichnis hat den Lauf, seine Pläne laufen mit – oder mit **Plänen einzeln**,
dann hat jeder Plan einen eigenen Lauf und das Verzeichnis ordnet nur
(`planlaufModus`; ohne Angabe gilt gebündelt). Einzelne Pläne eines
gebündelten Verzeichnisses lassen sich nachträglich herauslösen
(`eigenerLauf`), Pläne mit eigenem Lauf wieder bündeln (`planeBuendeln`) –
nicht, solange das Verzeichnis einen abgeschlossenen aktuellen Lauf führt
(`abgeschlossenerVerzeichnislauf` in `engine.ts`, die einzige Stelle für diese
Frage). Welcher Eintrag einen eigenen Lauf hat, entscheidet allein
`hatEigenenPlanlauf` in `types.ts`. Läuft zu einem Plan eines gebündelten
Verzeichnisses ein Planlauf, setzt `eigeneLaeufeNachziehen`
(`src/bereiche/planlauf/domain/bestand.ts`) `eigenerLauf` – nach jeder Änderung
(`bestandAendern`) und beim Laden bzw. Einspielen (`aufbereiten` in
`src/bereiche/planlauf/store/storage.ts`), ohne Protokolleintrag und ohne neues
`geaendertAm`; ein abgeschlossener Lauf setzt es nicht. Den Weg durch einen Workflow – samt
parallelen Blöcken, Ausstiegen und Rücksprüngen – bestimmt allein die
Ablaufverfolgung in `src/bereiche/planlauf/domain/ablauf.ts` (`nachfolger`,
`verfolgen`). Die Anwendung rechnet aus den Fristen je Schritt die
Soll-Termine ab dem tatsächlichen Eingang (`recalcSollDaten` in `engine.ts`;
ab wann die Nachfolger eines Schritts zählen, sagt allein `abschlussFuerNachfolger`
– sein Ist, mindestens sein Eingang, am ersten Schritt im ersten Durchlauf
allein das Ist),
überwacht sie mit einer Ampel (im Plan / fällig / überfällig), zeigt Fristen,
Verzug und Abstand zum Soll in Arbeitstagen mit ausgeschriebener
Einheit (`src/bereiche/planlauf/domain/zaehlweise.ts`), schätzt das Ende
eines Laufs (`prognose` in `src/bereiche/planlauf/domain/simulation.ts`), weist
den Verzug gegenüber dem Basisplan je Seite nach
(`terminnachweis` in `src/bereiche/planlauf/domain/nachweis.ts`) und bereitet
Erinnerungen als E-Mail für Outlook vor (`ampelFuerSchritt`,
`src/bereiche/planlauf/components/EmailDialog.tsx`). Sie läuft vollständig im
Browser: Der gesamte Bestand liegt in `localStorage`, ein Server wird nicht
angesprochen (`src/bereiche/planlauf/store/storage.ts`).

## 2. Routen und Seiten

Die Anwendung besteht aus drei getrennten Bereichen (`BereichId` in
`src/shell/bereiche.ts`). Die
erste Wegmarke der Adresse benennt den Bereich; die Shell (`src/shell/router.ts`)
wählt danach aus, welcher Bereich geladen wird: `#/` zeigt die Bereichsauswahl
(`src/shell/Start.tsx`: oben das Logo ohne Fläche dahinter (`KaPlanLogo` in `src/shared/logos.tsx` im Zustand `neutral` – drei Ebenen in Blautönen, „KaPlan“ ohne Unterzeile; in den Bereichen steht es mit deren Namen im Kopf der Menüleiste, die Ebene des Bereichs blau; die Farben sind die Tokens `--logo-aktiv` usw. in `src/shared/global.css`), darunter das
heutige Datum, die Begrüßung – „Guten Morgen“ von 5 bis 11 Uhr, „Guten Abend“ ab 18 Uhr, sonst
„Hallo“ (`gruss`), dahinter der Vorname aus „Angemeldet als“ (`vornameVon` in
`src/gemeinsam/benutzer.ts`; entfällt beim Vorgabenamen) – und „Bitte einen Bereich wählen.“,
dann drei Karten – Planlaufmanagement,
Baubetriebsplanung und Projektsteuerung, je mit
Symbol, Titel und Untertitel (`titel`, `untertitel`), ohne Beschreibungstext; die
letzten beiden mit dem Kennzeichen „Erster Entwurf“ aus `marke` in
`src/shell/bereiche.ts`; nebeneinander, unter 768 px untereinander
(`md:grid-cols-3` in `src/shell/Start.tsx`); am Fuß „Fassung vom …“ mit Bauzeit und – im
Build des Workflows – Commit, `fassungText` in `src/shared/pwa.ts`),
`#/planlauf/…` das Planlaufmanagement,
`#/baubetrieb/…` die Baubetriebsplanung (Abschnitt 7), `#/projektsteuerung/…`
die Projektsteuerung (Abschnitt 8). Innerhalb des Bereichs adressiert ein Hash-Router ohne
Bibliothek (`src/bereiche/planlauf/lib/router.ts`); unbekannte Adressen führen
auf die Übersicht. Adressen aus der Fassung ohne Bereiche (`#/dashboard`,
`#/projekt/<id>/<reiter>` …) werden beim Aufruf auf `#/planlauf/…` umgelenkt
und bleiben damit als Lesezeichen gültig. Adressen der entfernten Bereiche
(`#/leistungsnachweise/…`, `#/controlling/…`) lenkt `umgelenkterHash` in
`src/shell/router.ts` auf die Bereichsauswahl `#/` (`ENTFERNTE_BEREICHE`).

### 2.1 Hauptrouten

| Route | Seite | Aktionen |
| --- | --- | --- |
| `#/planlauf` bzw. `#/planlauf/dashboard` | Übersicht (`src/bereiche/planlauf/pages/Dashboard.tsx`) | `routeToHash` liefert für die Übersicht `#/planlauf`, die Adresse, unter der die Shell den Bereich öffnet; `#/planlauf/dashboard` bleibt gültig. Vier Kacheln: Laufende Planläufe, To-Dos (Planlaufmanagement), Überfällige Schritte, Demnächst fällig – alle vier führen per Klick oder Tastatur weiter: „Laufende Planläufe“ rollt zur Tabelle „Projekte“, „To-Dos (Planlaufmanagement)“ zur Karte „Meine To-Dos als Planlaufmanagement“ (die Adresse bleibt, der Fokus geht an die Überschrift der Karte, `zuAbschnitt` in `src/shared/fokus.ts` – sie trägt dabei `data-sprungziel`, und `src/shared/global.css` zeigt daran den Rahmen des Tastaturfokus auch nach einem Mausklick, bis sie den Fokus abgibt); die beiden letzten öffnen `#/planlauf/fristen/ueberfaellig` bzw. `#/planlauf/fristen/faellig` (`FristFilter` in `src/bereiche/planlauf/lib/router.ts`), also die Fristenliste über dieselben Projekte mit genau den gezählten Schritten. Tabelle „Meine To-Dos als Planlaufmanagement“ mit Schritt, Gewerk, Projekt, Soll-Termin (darunter der Abstand in Arbeitstagen, `relativText` in `zaehlweise.ts`), Status und Erledigt-Haken (`ErledigtButton`, siehe 2.4, Aufklappmenüs). Sie zeigt – wie die Kachel und der Zähler der Seitenleiste – genau die Schritte, die bei der eigenen Person liegen (`eigeneTodos` in `src/bereiche/planlauf/domain/engine.ts` über `anEigenePerson` in `src/bereiche/planlauf/domain/mailRegeln.ts`: eigener Kontakt, ohne Person die Funktion Planlaufmanagement – selbst übernommene ja, abgegebene nicht); eine Erinnerung an sich selbst gibt es dort nicht. An einem eigenen anstehenden Versandschritt (`eigenerVersandschritt`) steht „Versandmail …“ (Tooltip „Versandmail an die danach Zuständigen“), das `SammelErinnern` mit `art="versand"` für diesen Planlauf öffnet. Unter dem Status steht derselbe Vermerk wie in der Fristenliste (`EmailVermerk` in `src/bereiche/planlauf/components/common.tsx`): die letzte Erinnerung oder Mahnung, sonst die letzte andere E-Mail, etwa die vorbereitete „Versandmail“ mit dem Tag; der Tooltip nennt alle mit Zeitpunkt und Empfänger. Ist der Rahmen schmaler als 900 px, stehen die To-Dos als Karten (`.pl-listenrahmen`, siehe Fristenliste), ohne Ampelpunkt, mit Gewerk und Projekt; bis 640 px Fensterbreite, wo die Spalte „Projekt“ entfällt (`.col-optional`), steht die Projektnummer – ohne Nummer der Name – in der Unterzeile des To-Dos (`ProjektKurz`, siehe Fristenliste), sobald mehr als ein Projekt gezeigt wird. Tabelle „Projekte“ mit Anzahl Pläne/Verzeichnisse, laufenden Planläufen, demnächst fällig, überfällig, Fortschrittsbalken und „Projekt öffnen“; bis 640 px bleiben Projekt, „Demnächst fällig“ und „Überfällig“, ohne Querrollen (`.pl-projekttabelle` in `src/bereiche/planlauf/components/auswahl.css`) – die Zeile öffnet das Projekt. Angezeigt werden markierte Projekte; ohne Markierung alle (`sichtbareProjekte`), archivierte (Abschnitt 9) in keinem Fall – geordnet nach der Projektnummer (`nachProjektnummer` in `src/bereiche/planlauf/domain/markierung.ts`: Ziffern als Zahl, ohne Nummer zuletzt, bei gleicher Nummer nach dem Namen; ebenso Seitenleiste und Projektliste). Unterzeile der Kopfzeile (`kopfzeile` in `src/bereiche/planlauf/App.tsx`): „Alle Projekte auf einen Blick“, fehlt ein aktives Projekt ohne Stern „Die markierten Projekte auf einen Blick“. Unter den Kacheln steht eine Zeile, wenn in einem aktiven Projekt ohne Stern Schritte überfällig sind (`OhneSternHinweis` in `src/bereiche/planlauf/components/OhneSternHinweis.tsx`, gezählt von `ueberfaelligOhneStern` in `src/bereiche/planlauf/domain/markierung.ts` über `offeneFristen`): „Nicht enthalten: … Projekte ohne Stern mit … überfälligen Schritten (…).“ (einzeln „Projekt“, „überfälligen Schritt“; in der Klammer die Projektnummern, ohne Nummer der Name, höchstens drei, dann „…“ – `kurzeListe`) mit dem Knopf „Projekte öffnen“ (Projektliste); ohne Markierung fehlt nichts, dann steht sie nicht da, ebenso bei nur demnächst Fälligem. Ohne eigenen offenen Schritt zeigt die Karte der To-Dos „Nichts offen“ mit „Derzeit liegt kein Schritt bei Ihnen.“, fehlen Projekte ohne Stern „Nichts offen in den markierten Projekten“ mit „Dort liegt derzeit kein Schritt bei Ihnen.“. Ein von hier geöffneter Planlauf führt mit „Zurück“ wieder hierher (`von: 'dashboard'`, siehe 2.3). |
| `#/planlauf/fristen` bzw. `#/planlauf/fristen/<filter>` | Fristen & Erinnerungen (`src/bereiche/planlauf/pages/Fristen.tsx`) | Menüpunkt „Fristen & Erinnerungen“ direkt unter „Übersicht“ (siehe 2.4, Seitenleiste). Alle anstehenden Schritte der markierten Projekte, ohne Markierung aller, archivierte (Abschnitt 9) in keinem Fall (`sichtbareProjekte` aus `src/bereiche/planlauf/pages/Dashboard.tsx`) – bei parallelen Zweigen mehrere je Planlauf (`offeneFristen` in `engine.ts`). Unterzeile der Kopfzeile (`kopfzeile` in `src/bereiche/planlauf/App.tsx`): „Anstehende Prozessschritte der markierten Projekte“ bzw. „Anstehende Prozessschritte aller Projekte – keines ist markiert“. Unter „Alle“ und „Überfällig“ steht über der Liste dieselbe Zeile „Nicht enthalten: …“ wie in der Übersicht (`OhneSternHinweis`), wenn in einem aktiven Projekt ohne Stern etwas überfällig ist. Statusfilter Alle / Überfällig / „Demnächst fällig“ (unter 640 px kurz „Demnächst“, `max-sm:hidden`/`sm:hidden`) / Im Plan mit Zählern über das, was die übrigen Filter übrig lassen; über die Adresse vorwählbar (`<filter>` = `ueberfaellig`, `faellig`, `geplant`; `FristFilter`, `routeToHash`/`hashToRoute` in `src/bereiche/planlauf/lib/router.ts`; ohne bzw. mit unbekanntem Filter – auch dem früheren `wiedervorlage` – alle; `App.tsx` setzt die Seite mit `key` neu auf, wenn die Adresse den Filter ändert). „Gliedern nach“ „Dringlichkeit“ (Gruppen nach `AMPEL_LABEL` in `engine.ts`: „Überfällig“, „Demnächst fällig“, „Im Plan“, „Ohne Termin“), „Projekt“ (Gruppenzeile führt ins Projekt) oder „Person/Firma“ (eine Person über Projekte hinweg nach `personSchluessel` in `src/bereiche/planlauf/domain/empfaenger.ts`: gleiche E-Mail-Adresse und gleicher Name, ohne Vornamen auch gleiche Anrede, ohne Adresse Name und Firma – Personen mit gemeinsamer Adresse stehen einzeln da; ein Kontakt ohne Personennamen steht unter seiner Firma, ohne sie unter der Adresse, `personUndFirma`; zuletzt „Ohne zuständige Person“) – als flache, geschlüsselte Liste im `tbody`. Filterzeile (`.pl-filterzeile` in `src/bereiche/planlauf/components/auswahl.css`, auch in der Planliste) mit „Alle Projekte“ (nur bei mehreren Projekten), „Alle Funktionen“, „Alle Personen und Firmen“ (Personen, „… – alle Personen“ für eine Firma mit mehreren Personen, „Ohne zuständige Person“), „Alle Gewerke“ (das Gewerk eines Eintrags in der Schreibweise der Gewerkeliste, `gewerkWieInListe` – „lst“ steht unter „LST“), „Alle Seiten“ (`seiteFuerSchritt`, „Ohne Seite“) und „Zuletzt erinnert: egal“ („Noch nie erinnert“, „Seit über einer Woche nicht erinnert“, „Seit über zwei Wochen nicht erinnert“, „In der letzten Woche erinnert“ – nach `erinnerungenVon` in `email.ts`: Vermerke des laufenden Durchlaufs mit Anlass Erinnerung, Mahnung oder ohne Anlass aus Beständen vor Fassung 13), daneben „Filter zurücksetzen“. Suche über alles, was die Zeile zeigt: Schritt, Planlauf, Nummer und Titel des Eintrags, Projektnummer und Projekt, Funktion, Gewerk, Vor- und Nachname und Firma. Spalten: Auswahlkästchen, Ampel, „Schritt / Planlauf“ (mit Projektnummer, wenn nicht nach Projekt gegliedert – `ProjektKurz` in `src/bereiche/planlauf/components/common.tsx`: am Bindestrich nicht getrennt, ohne Nummer der Name, der umbricht, statt die Liste quer rollen zu lassen), „Funktion & Person“ (Seite als „Seite …“; ohne Funktion „ohne Funktion“, ohne Person „keine Person zugeordnet“), „Gewerk“, „Soll-Termin“ mit dem Abstand in Arbeitstagen (`relativText`) und, ist das Soll von Hand gesetzt (`sollManuell`), dem Kennzeichen „(von Hand)“ hinter dem Datum (Tooltip „Soll von Hand: …“ mit dem Grund bzw. „Soll von Hand gesetzt“; der Grund steht für Vorleseprogramme im Text), „Status“ und darunter (`EmailVermerk`) die letzte Erinnerung – „gemahnt“ bzw. „erinnert“ mit dem Tag, ab der zweiten gleicher Art mit deren Zahl –, ohne eine die letzte andere E-Mail mit ihrer Art (`emailArt`, etwa „Versandmail“) und dem Tag (auch die am Versandschritt davor vermerkte, `versandmailVermerke`), im Tooltip alle mit Zeitpunkt und Empfänger (Datum zweistellig, TT.MM.JJJJ), „Aktion“: „Erinnern“ (nicht an Schritten der eigenen Person, `anEigenePerson`; der E-Mail-Dialog bietet „Alle in einer E-Mail …“ an, siehe 2.4; verlässt die Zeile danach die gefilterte Liste, geht der Fokus an das nächste „Erinnern“, `fokusInListeHalten`; an einem eigenen Versandschritt stattdessen „Versandmail …“) und der Erledigt-Haken (`ErledigtButton`). Mehrfachauswahl („Alle angezeigten Schritte auswählen“, je Zeile „Auswählen: …“; gezählt werden nur angezeigte Zeilen): Aktionsleiste (`AuswahlLeiste`, siehe 2.4; „… ausgewählt“) mit „Erinnern …“ – `SammelErinnern` mit `schritte` (siehe 2.2, `uebersicht`) –, „Schritte erledigen …“ und „Soll vorgeben …“. „Erinnern …“ geht nur, wenn alle gewählten Schritte zu einem Projekt gehören und nicht alle bei der eigenen Person liegen (`anEigenePerson`); sonst ist der Knopf gesperrt, und unter den Knöpfen der Leiste steht „Erinnern und Erledigen gehen nur für Schritte eines Projekts – bitte nach Projekt filtern.“ bzw. – nachrangig – „Die gewählten Schritte liegen alle bei Ihnen – an sich selbst wird nicht erinnert.“ (`aria-describedby`). „Schritte erledigen …“ (Tooltip „Die gewählten Schritte in einem Zug erledigen – mit gemeinsamem oder je eigenem Ist-Datum“; kein Hauptknopf; bei Schritten mehrerer Projekte gesperrt mit demselben Hinweis – auf das Erledigen kann „E-Mail senden“ folgen) öffnet den Dialog „Schritte erledigen“ (`SammelErledigen` in `src/bereiche/planlauf/components/SammelErledigen.tsx`, siehe 2.2, `uebersicht`) mit `schritte`: Er führt nur die gewählten Schritte – die Unterzeile nennt die Zahl der Planläufe und „… gewählte Schritte“ (einer: „gewählter Schritt“) –; stehen in einem Lauf weitere Schritte parallel an, die nicht gewählt sind, nennt der Kopf des Laufs „… von … parallelen Schritten gewählt“, und sie bleiben offen; steht keiner der gewählten mehr an, heißt es „Von den gewählten Schritten steht keiner mehr an.“. Wurde mindestens ein Schritt vermerkt (`onErledigt`), ist die Auswahl der Liste aufgehoben – wurde alles ausgelassen, bleibt sie –, und der Tastaturfokus geht nach dem Schließen in die Liste zurück (`AuswahlLeiste`, siehe 2.4). „Soll vorgeben …“ (Tooltip „Soll-Termin der gewählten Schritte von Hand setzen oder verschieben“) öffnet den Dialog „Soll vorgeben“ (`SollVorgebenDialog` in `Fristen.tsx`, Unterzeile „… Schritte ausgewählt“) mit den Segmenten „Datum setzen“ und „Verschieben“ (`AenderungsartWahl` in `src/bereiche/planlauf/components/TerminAenderung.tsx`, dieselben Bausteine wie in „Eingang Soll …“ der Planliste): „Soll-Termin“ – ein Datum für alle – bzw. „Verschieben um Arbeitstage“ („Positiv: später, negativ: früher – gezählt mit den freien Tagen des Projekts.“, `VERSCHIEBEN_FELD`) – je Schritt ab seinem bisherigen Soll, auch einem von Hand, mit den freien Tagen seines Projekts; darunter „Der neue Termin ersetzt die gerechnete Frist; die folgenden Schritte rücken mit. Im Terminnachweis steht der Unterschied zur gerechneten Frist: Tage danach bei der Seite der zuständigen Funktion, Tage davor als Zeitgewinn. Verzug zählt ab dem neuen Termin.“, die Liste der Schritte „… mit bisherigem Soll:“ bzw., sobald eine Angabe dasteht, „… erhalten ein neues Soll:“ (einer: „erhält ein neues Soll:“) – Plan (`planVon`: Nummer, sonst Titel) · Schritt, bei Schritten mehrerer Projekte · Projektnummer, dann bisheriges Soll, „(von Hand)“, „→“ und neues Soll; höchstens sechs (`LISTE_GRENZE`), danach „… mehr“ mit der Zahl der übrigen (`DialogListe`) – und „Grund (freiwillig)“ („steht im Änderungsprotokoll und im Terminnachweis“, Platzhalter „z. B. Fristverlängerung vereinbart“), Knöpfe „Abbrechen“ und „Übernehmen“. Die neuen Termine liefert `sollStand` (`src/bereiche/planlauf/domain/bestand.ts`: nur offene Schritte aktueller, laufender Planläufe, alle vom Stand vor der Änderung aus – von zwei gewählten Schritten desselben Laufs hintereinander rückt auch der zweite nur einmal um diese Tage); gesetzt wird in einem `mutate` wie „Soll-Termin manuell vorgeben“ (`sollManuell`, `sollGrund`; Store `schritteSollVorgeben`, `sollVorgeben`), ohne Seite. Ist ein gewählter Schritt nicht mehr offen, etwa in einem anderen Fenster erledigt, steht unter der Liste „… der Auswahl ist nicht mehr offen und bleibt unverändert.“ (mehrere: „… sind nicht mehr offen und bleiben unverändert.“), ist es keiner mehr, „Von den gewählten Schritten ist keiner mehr offen.“. Warum „Übernehmen“ gesperrt ist, nennen sein Tooltip und nach der Eingabetaste im Feld die Kurzmeldung; eine Zahl, mit der sich nicht verschieben lässt, meldet der Dialog gleich unter dem Feld („Mit 0 Arbeitstagen bleibt jeder Termin, wie er ist.“, „Bitte eine ganze Zahl bis 999 angeben.“ – `tageFehler` in `TerminAenderung.tsx`). Neben dem Datumsfeld steht der Termin mit ausgeschriebenem Wochentag (`SollWochentag` in `src/bereiche/planlauf/components/SollHinweise.tsx`), unter dem Feld, was am Termin auffällt (`SollHinweise`, Texte aus `sollHinweise` ebenda; was auffällt, sagt `sollAuffaelligkeit` in `src/bereiche/planlauf/domain/zaehlweise.ts`, die freien Tage je Projekt des Schritts): „Der Termin liegt in der Vergangenheit – … damit sofort … überfällig.“ (mit den Arbeitstagen, bei verschiedenen Projekten „bis zu …“), „Der Termin liegt mehr als ein Jahr in der Zukunft – bitte das Jahr prüfen.“ (`weitVoraus`: später als derselbe Tag im nächsten Jahr), „… liegt der Termin vor dem Eingang.“ (davor „Bei … von … Schritten“, „Bei beiden Schritten“ bzw. „Bei allen … Schritten“; bei einem Schritt „Der Termin liegt vor dem Eingang des Schritts (…).“) und „Der Termin fällt auf einen … – kein Arbeitstag.“ (Samstag, Sonntag) bzw. „Der Termin fällt auf einen freien Tag des Projekts – kein Arbeitstag.“ – nur Hinweise, übernommen wird trotzdem. Beim Verschieben prüft `verschiebeHinweise` (ebenda) den neuen Termin jedes Schritts und fasst zusammen: „Der neue Termin liegt in der Vergangenheit – der Schritt ist damit … überfällig.“ (mehrere: „… liegt der neue Termin in der Vergangenheit – … damit bis zu … überfällig.“), „… mehr als ein Jahr in der Zukunft – bitte die Zahl der Arbeitstage prüfen.“ und „… liegt der neue Termin vor dem Eingang.“; ein Tag ohne Arbeit kommt dabei nicht heraus. Bei einem Termin vor heute erscheint das Kästchen „Soll-Termin in der Vergangenheit bestätigen“; bis es gesetzt ist, ist „Übernehmen“ gesperrt (eine andere Angabe braucht es erneut), mit dem Grund als Tooltip („Bitte den Soll-Termin in der Vergangenheit bestätigen.“; `aria-describedby` nennt das Kästchen). Nach „Übernehmen“ und „Zurücknehmen“ geht der Tastaturfokus wie nach „Schritte erledigen …“ in die Liste zurück, nach „Abbrechen“ an „Soll vorgeben …“. Solange der Browser ein unfertig getipptes Jahr meldet (`jahrPlausibel`), stehen weder Wochentag noch Hinweis da. Trägt einer der gewählten Schritte ein Soll von Hand, steht darüber „Was soll geschehen?“ mit „Soll-Termin vorgeben“ und „Soll von Hand zurücknehmen – wieder nach der Frist rechnen“; mit dem zweiten nennt der Dialog, wie viele der gewählten Schritte ein Soll von Hand haben („Das Soll wird danach wieder aus Eingang und Frist berechnet; ein angegebener Grund entfällt.“), und der Hauptknopf heißt „Zurücknehmen“ (Store `schritteSollZuruecknehmen`, `sollZuruecknehmen` in `bestand.ts`: ein `mutate`, an offenen Schritten aktueller, laufender Planläufe mit Soll von Hand entfallen `sollManuell`, `sollGrund` und `sollSeite` – wie beim Abwählen von „Soll-Termin manuell vorgeben“; das Änderungsprotokoll schreibt „Soll von „…“ wird wieder berechnet“). Meldungen „Bitte den Soll-Termin angeben.“, „Bitte das Jahr des Soll-Termins vollständig angeben.“, „Bitte die Zahl der Arbeitstage angeben.“, „Bitte den Soll-Termin in der Vergangenheit bestätigen.“ (Eingabetaste im Feld), „Soll von … Schritten auf … gesetzt.“, „Soll von … Schritten um … verschoben.“ (etwa „um 5 Arbeitstage nach hinten“, `verschiebungText` in `zaehlweise.ts`), „Soll von Hand an … zurückgenommen.“ bzw. „Nichts geändert.“. Leerzustände: „Nichts offen“ („In den angezeigten Projekten steht kein Prozessschritt an.“), je Statusfilter „Nichts überfällig“ („Kein anstehender Schritt hat sein Soll überschritten.“), „Nichts demnächst fällig“ („Kein anstehender Schritt ist demnächst fällig.“), „Nichts im Plan“ („Kein anstehender Schritt liegt vor seiner Vorlaufzeit „Demnächst fällig“.“), bei Filter oder Suche ohne Treffer „Kein Schritt gefunden“ („Für diese Filter gibt es keinen Treffer.“ bzw. „Für diese Suche gibt es keinen Treffer.“) mit „Filter zurücksetzen“. Fehlen aktive Projekte ohne Stern (`ohneStern` in `src/bereiche/planlauf/domain/markierung.ts`), gelten sie nur für die gezeigten: „In den markierten Projekten steht kein Prozessschritt an.“, „Nichts überfällig in den markierten Projekten“ („Kein anstehender Schritt hat dort sein Soll überschritten.“), „Nichts demnächst fällig in den markierten Projekten“ („Kein anstehender Schritt ist dort demnächst fällig.“), „Nichts im Plan in den markierten Projekten“ („Kein anstehender Schritt liegt dort vor seiner Vorlaufzeit „Demnächst fällig“.“), „Für diese Filter gibt es in den markierten Projekten keinen Treffer.“ bzw. „Für diese Suche gibt es in den markierten Projekten keinen Treffer.“ – stehen die gesuchten Wörter in Nummer und Name eines solchen Projekts, danach „… ist nicht markiert und steht deshalb nicht in dieser Liste.“ (mehrere „… sind nicht markiert und stehen deshalb nicht in dieser Liste.“). Gestapelt (bis 640 px) entfallen Ampel und Gewerk, das Kästchen steht oben rechts. Breiter entscheidet die Breite des Rahmens (`.pl-listenrahmen` am `.table-scroll`, Container-Abfrage in `src/bereiche/planlauf/components/auswahl.css`): Bis 899 px wird jede Zeile zu einer Karte in zwei Zeilen – Kästchen, Schritt, Funktion und Person, darunter Soll-Termin, Status und Aktion, ohne Ampel und Gewerk –, ab 900 px steht die Tabelle. In beiden Kartenformen bleibt vom Tabellenkopf das Kästchen für alle, mit dem sichtbaren Text „Alle angezeigten Schritte auswählen“ (`.pll-alle`). Nummer und Titel des Eintrags dürfen hinter einem Unterstrich umbrechen (`CodierungText` in `src/bereiche/planlauf/components/common.tsx`, auch in „Meine To-Dos als Planlaufmanagement“). |
| `#/planlauf/projekte` | Projekte (`src/bereiche/planlauf/pages/Projekte.tsx`) | Projektliste mit Suche über Name, Nummer, G-Nummer und Beschreibung (Suchfeld „Projekt, Plan, Nummer …“, `nachSuche`, siehe 2.4; ebenso für das Archiv). Trifft sie kein Projekt, sucht sie in Codierung und Titel der Pläne und Planverzeichnisse aller Projekte (nicht der Planpakete; ein „.pdf“ am Ende der Eingabe zählt nicht) und zeigt die Projekte, in denen etwas passt: Die Kachel nennt statt der Beschreibung ungekürzt den ersten Treffer (`eintragName`, `CodierungText`) und die Zahl der übrigen („+ … weitere“, bei einem „weiterer“), der Klick öffnet den Reiter „Planliste“ mit derselben Suche, ohne das „.pdf“ (`planlisteMitSuche` in `src/bereiche/planlauf/lib/listenZustand.ts`, siehe 2.3). Die Projekte stehen geordnet nach der Projektnummer (`nachProjektnummer`); Projekt anlegen (Dialog „Neues Projekt“ mit der Unterzeile „Grunddaten erfassen“; übernimmt alle projektübergreifenden Funktionen als Projektfunktionen und beginnt mit den gesetzlichen Feiertagen Baden-Württembergs des laufenden und der zwei folgenden Jahre, `vorgabeFeiertage` in `src/bereiche/planlauf/domain/feiertage.ts` – ebenso ein mit „Übernehmen in Planlaufmanagement“ angelegtes Projekt, `neuesProjekt` in `src/bereiche/planlauf/domain/register.ts`, und das Demoprojekt; Projektnummer und Name werden ohne Leerzeichen am Rand gespeichert; trägt ein anderes Projekt des Bereichs die eingegebene Nummer schon – verglichen ohne Leerzeichen am Rand und ohne Groß-/Kleinschreibung, das bearbeitete Projekt selbst zählt nicht, eine leere Nummer meldet nichts –, steht unter den Feldern der Hinweis „Die Projektnummer trägt schon „…““, bei einem archivierten mit „(im Archiv)“ (`useArchivierte`; von mehreren nennt er ein aktives zuerst), beim Anlegen mit „Beim Anlegen entsteht ein zweites Projekt mit derselben Nummer.“, im Dialog „Projekt bearbeiten“ mit „Beim Speichern tragen beide Projekte dieselbe Nummer.“ – anlegen und speichern bleibt möglich), bearbeiten, mit ★ markieren bzw. Markierung aufheben, Projekt öffnen. Neben der Suche steht „Mit Stern markierte Projekte erscheinen in Übersicht, Fristen & Erinnerungen und Seitenleiste.“ Der Stern der Kachel ist ein Schalter (`role="button"`, `aria-pressed`, `aria-label` „Projekt markieren“, Tooltip „Projekt markieren – erscheint in Übersicht, Fristen & Erinnerungen und Seitenleiste“ bzw. „Markierung aufheben“); er schaltet über `useSternUmschalten` (`src/bereiche/planlauf/components/useSternUmschalten.ts`): Nimmt man ihn weg und verschwindet dadurch Überfälliges, weil noch ein anderes aktives Projekt markiert ist, meldet eine Kurzmeldung „… nicht mehr markiert – … überfällige Schritte stehen nicht mehr in Übersicht und Fristen & Erinnerungen.“ (einer: „1 überfälliger Schritt steht“). Ob ein neues Projekt den Stern bekommt, sagt `neuesProjektMarkieren` (`src/bereiche/planlauf/domain/markierung.ts`): wenn kein anderes aktives Projekt da ist oder schon eines markiert ist; sonst wird er nach dem Anlegen wieder weggenommen (`toggleMarkiert`), damit auch dann der eigene Kontakt mit der Funktion Planlaufmanagement entsteht (`eigeneKontakteSichern`). „Projekt bearbeiten“ ändert den Stern nicht. Die Kachel nennt Projektnummer, Name, Beschreibung (falls vorhanden; abgeschnitten, ganz im Tooltip) und ★ – einen Projektstatus gibt es im Planlaufmanagement seit Fassung 21 nicht mehr (`ohneProjektstatus` in `src/bereiche/planlauf/store/storage.ts`; ein erledigtes Projekt wird archiviert) –, unten „Auch in“ mit den anderen Bereichen des Projekts; darunter „Archiv“ und „Projekte aus anderen Bereichen“ mit „Übernehmen in Planlaufmanagement“ (siehe 9.3). |
| `#/planlauf/ketten` | Workflows (`src/bereiche/planlauf/pages/Workflows.tsx`) | Oben der Hinweis „Ein Workflow legt die Schritte eines Planlaufs fest. Projektübergreifende Workflows sind in allen Projekten wählbar; für Abweichungen in einem Projekt passen Sie einen Workflow dort mit „Für dieses Projekt anpassen …“ als Projektvariante an. Einzelne Planläufe lassen sich beim Anlegen zusätzlich individuell anpassen.“ Karten unter „Projektübergreifende Workflows“ (Projektvarianten erscheinen nur im Reiter „Workflows“ ihres Projekts), je Karte Kennzeichen „Standard“, „Eigener Workflow“ oder „Projektvariante“, Zahlen und die Punktkette des Standardverlaufs (`AblaufVorschau` in `src/bereiche/planlauf/components/AblaufVorschau.tsx`; Dauer als „… im Standardverlauf“ in Arbeitstagen – im Projekt wie projektübergreifend, `tageEinheit` in `src/bereiche/planlauf/domain/zaehlweise.ts`; ebenso im Workflow-Editor: Kopf, Karten, Frist in den Schrittdetails, „Übersicht“ und Fußzeile „Fristen in Arbeitstagen“); „Neuer Workflow“, „Öffnen“, „Duplizieren“ (Name der Kopie mit „(Kopie)“, dann „(Kopie 2)“ …, der erste freie unter den übergreifenden bzw. den Varianten des Projekts, `nameDerKopie` in `src/bereiche/planlauf/components/workflowAuswahl.ts`; der zweite Klick eines Doppelklicks zählt nicht), „Drucken / PDF …“, Löschen. „Drucken / PDF …“ (an der Karte und im Kopf des Workflow-Editors, dort mit dem Stand im Editor – auch im individuellen Workflow eines Planlaufs, `AblaufVorschau.tsx`) öffnet den Dialog „Workflow drucken“ (`WorkflowDruckDialog` in `src/bereiche/planlauf/components/WorkflowDruck.tsx`): „Papierformat“ als `Segmented` „A4 quer“, „A3 quer“, „A2 quer“ – vorgewählt das kleinste gut lesbare aus A3 und A2 (`papierVorwahl` in `src/bereiche/planlauf/domain/workflowDruck.ts`: A3, wenn die Schrift im Ablaufbild dort `SCHRIFT_LESBAR_PT` erreicht, sonst A2; A4 nie) mit dem Hinweis „Das Ablaufbild wird auf eine Seite eingepasst. Vorgewählt ist das kleinste Format, auf dem es gut lesbar ist – A3, für große Workflows A2.“, Kästchen „Tabelle der Schritte anfügen“, die Zählweise („Fristen in Arbeitstagen (AT)“, `ZAEHLWEISE_TEXT`), bei Änderungen im Editor „Gedruckt wird der Stand im Editor – mit den noch nicht gespeicherten Änderungen.“, Knopf „Drucken / PDF“. Wird die Schrift der Schritte im Ablaufbild auf dem gewählten Format kleiner als 6 pt (`diagrammSchriftPt`, `SCHRIFT_LESBAR_PT`), der Hinweis „Auf … wird die Schrift im Ablaufbild dieses Workflows nur etwa … pt groß – kaum lesbar.“ mit „Gut lesbar ist sie ab ….“ Die Druckfassung baut `workflowDruckHtml` (`src/bereiche/planlauf/domain/workflowDruck.ts`): Kopf mit Name, Art (`art`: „Projektübergreifender Standard-Workflow“, „Projektübergreifender Workflow“, „Projektvariante · …“ bzw. „Individueller Workflow – nur für …“), Zählweise (`ZAEHLWEISE_TEXT`), Stand (`standText`: „Stand: mitgelieferte Fassung“, „Stand …“ mit dem Datum aus `geaendertAm`, „Stand: im Editor geändert, noch nicht gespeichert“) und „gedruckt am …“, Beschreibung, Ablaufdiagramm aus `ablaufDiagrammSvg` (Optionen `breiteMm`, `hoeheMm`, `massstabMax` – der größte Maßstab wächst mit der Seitenbreite –; Fristen in Arbeitstagen als „… AT“); `@page` mit den Seitenmaßen in mm. Mit Tabelle auf eigener Seite „Schritte und Fristen“ in der Reihenfolge `bildFolge` (`workflowGraph.ts`), Gruppen „Standardverlauf“, „Abweichungen“, „Nicht erreichbar“, Spalten „Nr.“, „Bezeichnung“, „Funktion“, „Frist“ (`fristMitEinheit`), „Nachweis“, „E-Mail-Regeln“ (nennt eine Regel eine gelöschte Vorlage, `vorlageFehlt`: „E-Mail (Vorlage fehlt)“), „Hinweis zum Schritt“, Zeile „Summe im Standardverlauf“; die Zeile einer Gruppe steht nie allein am Seitenende (`tr.gruppe` in `SCHRITT_TABELLE_STIL`, auch in der Anlage „Planläufe“ des Pflichtenhefts); gedruckt über `druckeHtml` mit `titelAlsDateiname` (Titel „Workflow …“, `workflowDruckTitel`). „Öffnen“ startet den Workflow-Editor (`src/bereiche/planlauf/components/WorkflowEditor.tsx`, Logik in `src/bereiche/planlauf/domain/workflowGraph.ts`): Spalten „Standardverlauf“ und „Abweichungen“ mit Karten von „Planlauf starten“ bis „Planlauf beenden“, „Rücksprung“-Kennzeichen, „+“ („Schritt hier einfügen“), „Schritt hinzufügen“, Rückgängig/Wiederholen (Strg+Z/Strg+Y; eine Wahl oder Eingabe, die nichts ändert, und im selben Feld Zurückgetipptes hinterlassen keinen Rückgängig-Schritt, `aendern`), „Übersicht“. Über einem projektübergreifenden Workflow der Hinweis „Projektübergreifender Workflow: Änderungen gelten für alle künftigen Planläufe aller Projekte; …“, bei einem mitgelieferten (`herkunft: 'standard'`) mit dem Zusatz „Bringt eine neue Fassung von KaPlan diesen Workflow verbessert mit, ersetzt sie ihn; haben Sie ihn geändert, bleibt Ihre Fassung als Kopie „… (eigene Fassung)“ erhalten.“ (`Workflows.tsx`; siehe Stammdatenfassung 8 unter 4.). Oben „Ablaufbild“ / „Schritte und Fristen“ (`Segmented`, Zustand `ansicht`): „Schritte und Fristen“ zeigt alle Schritte als Tabelle (`SchrittTabelle` in `WorkflowEditor.tsx`) in der Reihenfolge des Ablaufbilds (`bildFolge`), gegliedert in „Standardverlauf“, „Abweichungen“ und „Nicht erreichbar“ (`Gliederung.haupt`/`unerreichbar`), Spalten „Nr.“, „Bezeichnung“, „Funktion“, „Frist (…)“ mit der Einheit aus `tageEinheit` und „Nachweis“; Bezeichnung, Funktion, Frist und Nachweis direkt änderbar (dieselben Rückgängig-Schritte wie in den Schrittdetails; die Funktion über dasselbe Feld mit Suche wie dort, Beschriftung „Funktion von Schritt …“), Schritte im Block mit dem Namen von Block und Zweig unter der Bezeichnung (`lageText`), ein Hinweis zur Funktion unter dem Feld, „Nr.“ („Schritt … in den Schrittdetails öffnen“) wählt den Schritt; unter dem Standardverlauf „Summe im Standardverlauf“ (mit Blöcken „ – je Block der längste Zweig“, `dauerImStandardverlauf`). Beim Rollen steht die Kopfzeile am oberen Rand der Fläche (`--wf-rand-oben` in `src/bereiche/planlauf/components/workflowEditor.css`), solange die Tabelle nicht quer rollt. Fristfelder (`FristEingabe` in `src/bereiche/planlauf/components/FristEingabe.tsx`, auch in den Schrittdetails) dürfen beim Tippen leer sein, rechnen dann mit 0 und zeigen beim Verlassen „0“; höchstens drei Ziffern, gelesen bis zum Komma oder Punkt (`ganzeTage`: „2,5“ sind 2). „Schrittdetails“ je Schritt: Bezeichnung, Art (Aufgabe / Entscheidung), „Verantwortliche Funktion“ (Feld mit Suche `FunktionsAuswahl` aus `src/bereiche/planlauf/components/FunktionsAuswahl.tsx`, derselbe Baustein wie in „Person hinzufügen“, in allen drei Editoren: je Bezeichnung eine Zeile aus Prop `rollen` – aus `Workflows.tsx` das Planlaufmanagement, die projektübergreifenden Funktionen und die der Projekte, in einer Projektvariante nur die ihres Projekts; im Planlauf die für sein Gewerk, `funktionenFuerGewerk` –, nach Art gegliedert, mit den Gewerken, in denen es sie gibt – eines als Abzeichen, mehrere als Zeile –; gesucht wird über Bezeichnung, Gewerk, Art, Kürzel und gleichbedeutende Bezeichnungen (`FUNKTIONS_SYNONYME`); Pfeiltasten und Eingabetaste wählen, Escape schließt nur die Liste, der Editor lässt ein Escape bei offener Liste durch; jede Wahl ist ein eigener Rückgängig-Schritt; eintippen lässt sich keine Funktion – eine unbekannte Bezeichnung eines älteren Bestands steht weiter im Feld), Frist, „Nachweis bei Abschluss“, „Hinweis zum Schritt“ (Feld `beschreibung` des Schritts, „Arbeitsanweisung für diesen Schritt: Jeder neue Planlauf übernimmt sie als Bemerkung am Schritt.“; auf der Karte das Kennzeichen „Hinweis“, der Text im Tooltip; `bereinigen` kürzt ihn beim Speichern), „Weiter mit“ bzw. Antworten mit „→ Weiter mit“ und „Als Standardverlauf“ – in jeder dieser Auswahlen an zweiter Stelle „+ Neuer Schritt“: eine Aufgabe genau in diesem Übergang (`neuerSchrittNach` in `workflowGraph.ts`), danach gewählt, der Fokus in „Bezeichnung“; nach einer anderen als der ersten Antwort mit „führt zu Nacharbeit“, die weitergeht wie die erste oder nur den Planlauf bzw. Zweig beendet, führt sie zurück zur Entscheidung (kommt die erste Antwort selbst nicht ans Ende, bleibt es beim Ende), sonst zum bisherigen Ziel; Pfeil- und Bildtasten öffnen die Auswahl, statt zugeklappt schon zu wählen (`showPicker`) –, „E-Mails“ – die E-Mail-Regeln des Schritts (`MailRegel` in `src/bereiche/planlauf/domain/types.ts`, Felder `mails` am Schritt und an jeder Antwort; Logik in `src/bereiche/planlauf/domain/mailRegeln.ts`): über die Schaltfläche „E-Mail“ je Regel eine nummerierte Karte mit „Wann“ („Sobald der Schritt ansteht“, „Nach dem Erledigen“, bei Entscheidungen „Nach jeder Antwort“ und je Antwort „Bei Antwort „…““ – die Regel wandert dann an die Antwort, `regelZeitpunktSetzen`), „An“ (dasselbe Feld mit Suche, `FunktionsAuswahl` mit `feste`: oben „Nächste Zuständige“ und „Zuständige dieses Schritts“ – `MAIL_AN_FEST` in `WorkflowEditor.tsx` –, darunter die Funktionen außer dem Planlaufmanagement nach Art) und „Vorlage“ („Vorlage automatisch wählen“ oder eine E-Mail-Vorlage; nennt die Regel eine Vorlage, die es nicht mehr gibt, `vorlageFehlt` in `mailRegeln.ts`, steht dort „Vorlage fehlt – bitte wählen“, und der Satz der Regel sagt „E-Mail (Vorlage fehlt)“), Entfernen über „E-Mail entfernen“; ohne Regel schlägt der Schritt keine E-Mail vor. Darunter „Anliegen in der Versandmail“ (keins / Freigabe / Vorprüfung / Prüfung / Genehmigung, `ANLIEGEN_OPTIONEN` und Feld `versandAnliegen` in `src/bereiche/planlauf/domain/types.ts`; dieselbe Auswahl in „Schritt anpassen“ des Planlaufs, `PlanlaufDetail.tsx`). Karten mit Regeln tragen das Kennzeichen „E-Mail“ bzw. „… E-Mails“; die „Übersicht“ listet unter „E-Mails“ alle Regeln des Workflows als Satz (`regelSatz`), ein Klick wählt den Schritt, ohne Regeln steht dort „Dieser Workflow sieht keine E-Mails vor. Festgelegt werden sie je Schritt in den Schrittdetails unter „E-Mails“.“ Beim Speichern bringt `bereinigen` die Regeln in feste Form (`regelnBereinigen`). Ändert das Speichern eines vorhandenen Workflows seine E-Mail-Regeln (`regelnGeaendert`) und laufen Planläufe daraus mit anderen Regeln (`laeufeMitAnderenRegeln`), fragt die Seite „E-Mail-Regeln in laufende Planläufe übernehmen?“ („Übernehmen“ / „Nicht übernehmen“; Store `mailRegelnInLaeufeUebernehmen`, `mailRegelnUebernehmen`: Schritte gleicher Bezeichnung, Art und Funktion, Antworten gleichen Textes), „Im Standardverlauf“ früher/später („Früher im Ablauf“, „Später im Ablauf“, `imVerlaufVerschieben`: nur die Stelle unmittelbar davor im Standardverlauf führt danach zum bisherigen Nachfolger, Sprünge anderer Schritte zum verschobenen Schritt – Rücksprung, Nacharbeit – bleiben bei ihm), „Duplizieren“, „Entfernen“ (Verweise gehen an das Standardziel, `entfernen`; Schritte, die dabei oder bei „Aus dem Block lösen“ aus ihrem Zweig herausfallen, stehen hinter dem letzten Schritt außerhalb von Blöcken, nicht als Anschluss hinter einem Block am Listenende, und werden von `pruefen` als nie erreicht gemeldet – besteht der Workflow nur aus Blöcken, erscheint der Hinweis zum geänderten Anschluss). Hinweise in der Fußzeile aus `pruefen`; mit `FunktionsBestand` prüft sie auch die Funktionen, ohne das Speichern zu sperren: „Funktion „…“ gibt es nicht – meinten Sie „…“?“ (`aehnlicheBezeichnung`) bzw. „Funktion „…“ gibt es nicht – im Planlauf hätte der Schritt keine zuständige Person.“ (die Besetzung im Projekt prüft sie nicht). Ebenso meldet sie je Regel mit fehlender Vorlage „Schritt …: Die E-Mail-Regel „…“ nennt eine Vorlage, die es nicht mehr gibt – bitte eine Vorlage wählen.“ Derselbe Hinweis steht in den Schrittdetails unter der Funktion (`.wf-funktion-hinweis`) mit „„…“ übernehmen“ für den Vorschlag. Zum Ablauf meldet sie – je erreichbarem Schritt, ohne zu sperren – Antworten mit „führt zu Nacharbeit“, die den Planlauf bzw. ihren Zweig beenden – sofort oder nach weiteren Aufgaben, ohne den Standardverlauf wieder zu erreichen (`endeNachAufgaben` in `pruefen`; an einer Entscheidung und vor einem parallelen Block endet die Verfolgung ohne Hinweis) –, ab der zweiten Antwort solche, die auf einen späteren Schritt des Standardverlaufs führen (im Zweig auch seines Standardwegs; nicht, wenn eine Antwort eigene E-Mails hat und der Weg der der ersten ist), Entscheidungen, deren Antworten alle dasselbe Ziel haben (nicht, wenn eine Antwort eigene E-Mails hat), und Schleifen ohne Ausgang (`sackgassen`; Texte unter den Meldungen). Ohne Abweichungen steht in der Spalte „Keine Schritte abseits des Standardverlaufs. Schritte, die nur über eine andere Antwort erreicht werden, erscheinen hier – anlegen an der Antwort: „Weiter mit“ → „+ Neuer Schritt“.“ (nur in der breiten Ansicht). Wer mit Änderungen schließt, erhält „Änderungen verwerfen?“ („Verwerfen“ / „Weiter bearbeiten“) – ebenso bei „Zurück“, „Vorwärts“ und einer geänderten Adresse, die dabei stehen bleibt; beim Neuladen fragt der Browser (`useUngespeichert` in `src/shared/ungespeichert.ts`: `popstate` und `beforeunload`, nur solange es Änderungen gibt); hält der Dialog darunter ebenfalls Änderungen, fragt nur der Editor; was eine Änderung ist, sagt der Vergleich mit dem Stand beim Öffnen (`useAusgangsstand`) – zurückgenommene fragen nicht. „Schritt hinzufügen“ öffnet ein `AufklappMenue` („Aufgabe“, „Entscheidung“, „Parallele Zweige“ – hinter einem Schritt im Block mit „Nicht innerhalb eines parallelen Blocks – Blöcke lassen sich nicht schachteln“). Verschwindet mit den Schrittdetails das Element mit dem Tastaturfokus, geht er an die Karte bzw. die Nummer des Schritts (`data-schritt`), nach „Entfernen“ an die nächste, sonst die vorige, ohne Schritte an „Schritt hinzufügen“; nach „Duplizieren“ steht er in „Bezeichnung“ der Kopie, der Text ist markiert. Escape schließt zuerst die offene Liste einer Funktionsauswahl, den Dialog „Workflow drucken“ bzw. ein offenes Menü, dann die Schrittdetails, wenn sie als Blatt (bis 820 px) oder Schublade (bis 1279 px) über der Fläche liegen, erst danach den Editor. Parallele Blöcke: Containerkarte „Parallel · … Zweige“ mit „Weiter, wenn alle Zweige erledigt sind“, „Abweichungen im Zweig“ und „Ausstieg aus dem Block“; angelegt über „Schritt hinzufügen“ → „Parallele Zweige“ oder in den Schrittdetails „Parallel dazu ausführen“, gelöst über „Aus dem Block lösen“; Blöcke lassen sich nicht schachteln. Benennen im Abschnitt „Parallel“ der Schrittdetails mit „Name des Blocks“ und „Name des Zweigs“ (`blockBenennen`, `zweigBenennen` in `workflowGraph.ts`; Tippen zählt für Rückgängig als ein Schritt); ein Klick auf den Kopf der Containerkarte wählt den ersten Schritt des Blocks und fokussiert „Name des Blocks“. Ein benannter Block heißt „… · parallel, … Zweige“ (`blockTitel` in `ablauf.ts`), Zweigköpfe zeigen den Namen, sonst „Zweig …“ (`zweigTitel`). Die Namen stehen am Marker jedes Schritts (`name`, `zweigName` in `Parallel`, `src/bereiche/planlauf/domain/types.ts`); `namenVereinheitlichen` in `ablauf.ts` gleicht sie beim Ordnen der Blöcke an, `bereinigen` kürzt sie beim Speichern. Die Standard-Workflows benennen ihre Blöcke „Prüfung“, „Versand“ und „Postversand“ samt Zweigen (`BLOCK_NAMEN` in `seed.ts`). Je Antwort der Haken „führt zu Nacharbeit“. Ändert eine Umstellung den Anschluss hinter einem Block, meldet der Editor das (`bloeckeOrdnenMitHinweis` in `ablauf.ts`). |
| `#/planlauf/rollen` | Funktionen (`src/bereiche/planlauf/pages/Funktionen.tsx`) | Projektübergreifende Funktionen, gegliedert nach der Art der Funktion (Unterzeile der Seite: „Projektübergreifend, gegliedert nach Art der Funktion“): Reiter „Alle“ und je vorkommender Art einer mit ihrem Kurzzeichen (`ArtReiter` in `src/gemeinsam/FunktionsArten.tsx`, Arten aus `FUNKTIONS_ARTEN` in `src/gemeinsam/funktionskatalog.ts`), unter „Alle“ eine Gruppenzeile je Art (`ArtGruppenZeile`); Suche („Funktion, Kürzel …“) und Filter nach Gewerk („Alle Gewerke“, „Übergreifend“ oder ein Gewerk, `GewerkFilter`); das Gewerk steht in jeder Zeile als Abzeichen hinter der Bezeichnung (`FunktionsZelle` in `src/bereiche/planlauf/components/FunktionsListe.tsx`, `GewerkAbzeichen` in `FunktionsArten.tsx`). Kartentitel „Alle Funktionen“ bzw. der Name der Art. Neue Funktion anlegen (Bezeichnung, Kürzel, Farbe, Art, Gewerk, Seite, Beschreibung – Dialog `FunktionsMaske` in `src/bereiche/planlauf/components/FunktionsFelder.tsx`; die Art ist mit dem gewählten Reiter vorbelegt, unter „Alle“ folgt sie Bezeichnung und Gewerk, bis sie von Hand gewählt wird; der Knopf „Gewerk“ neben der Auswahl legt ein Gewerk an), bearbeiten, löschen; ist im Filter ein Gewerk gewählt, übernimmt „Vorhandene Funktion“ eine Funktion eines anderen Gewerks („Funktion in … ergänzen“, in der Art des Originals, Kürzel über `kuerzelFuerGewerk` in `funktionskatalog.ts`). Leerzustände: Suche ohne Treffer „Keine Funktion gefunden“, sonst „Keine Funktion“ mit „Legen Sie die Funktionen an, die neue Projekte übernehmen.“ bzw. dem Hinweis, dass die Auswahl keine Funktion führt. Eine Bezeichnung, die das Gewerk schon führt, weist der Dialog ab („Die Funktion „…“ gibt es bereits.“; geprüft nur, wenn sich Bezeichnung oder Gewerk ändern), gespeichert wird sie ohne Leerzeichen am Rand. Eine Umbenennung zieht Schritte und E-Mail-Regeln der projektübergreifenden Workflows mit, sobald keine übergreifende Funktion mehr die alte Bezeichnung trägt, und mit ihnen die Funktionen dieser Bezeichnung in den Projekten (in jedem Gewerk; über `funktionAendern`, also samt den Schritten ihrer Planläufe und Projekt-Workflows – Projekte starten Planläufe auch aus den übergreifenden Workflows; führt ein Projekt die neue Bezeichnung im selben Gewerk schon, bleibt seine Funktion) (`standardFunktionAendern` in `src/bereiche/planlauf/domain/bestand.ts`; `updateStandardRolle` im Store liefert die Zahl der Workflows und der Projekte, dazu die der Workflows, die weiter die alte Bezeichnung nennen, `workflowsMitAlterBezeichnung`); die Kurzmeldung lautet dann „Funktion gespeichert – sie heißt jetzt auch in … „…“.“ (in der Lücke Workflows und Projekte mit ihrer Zahl, verbunden mit „und“). Nennen übergreifende Workflows die alte Bezeichnung weiter, weil andere Gewerke sie noch führen: „Funktion gespeichert – … Workflows nennen weiter „…“, bis sie in allen Gewerken umbenannt ist.“ (bei einem „1 Workflow nennt“). Sonst „Funktion gespeichert.“ Ist im Filter ein Gewerk gewählt, entfällt es über „Gewerk „…“ löschen“ am Seitenende. Feld „Seite für den Verzug“ (Planer, Prüfer, Auftraggeber, PLM oder „nicht festgelegt“; `SEITE_LABEL` in `types.ts`, Auswahl in `src/bereiche/planlauf/components/SeiteAuswahl.tsx`), bei neuen Funktionen vorbelegt aus Art und Bezeichnung (`seiteAusArt`, in den Arten ohne feste Seite `seiteAusFunktion`); Abzeichen in der Liste, „Seite offen“ ohne Seite nur an Funktionen, die ein projektübergreifender Workflow nennt (`inSchrittenGenannt` in `FunktionsListe.tsx`). |
| `#/planlauf/terminrechner` | Terminrechner (`src/bereiche/planlauf/pages/Terminrechner.tsx`, Logik in `src/bereiche/planlauf/domain/terminrechner.ts`) | Menüpunkt „Terminrechner“ unter „Projekte“. „Richtung“: „Rückwärts“ (Hinweis „Termin auf der Baustelle → späteste Übergabe des Planers“ bzw. „… → spätester Start des Planlaufs“, mit Zielschritt „Termin für „…“ → …“) oder „Vorwärts“ („Eingang der Planung → Ende des Planlaufs“ bzw. „Start des Planlaufs → …“, mit Zielschritt „… → Abschluss von „…““, `endeLabel` in `terminrechner.ts`) – Anker ist die Übergabe des Planers, wenn der Workflow mit „Eingang PLM“ beginnt, sonst der Start. Eingaben: Projekt (Fristen stets in Arbeitstagen; die freien Tage liefert allein `terminrechnerFeiertage` in `terminrechner.ts`: mit Projekt ohne dessen Feiertage und freie Tage und dazu für jedes Jahr des Rechenzeitraums, in dem das Projekt keinen gesetzlichen Feiertag außerhalb des Jahreswechsels eingetragen hat – `feiertageEingetragen` in `src/bereiche/planlauf/domain/feiertage.ts`; eine Pause über Neujahr zählt nicht –, ohne die Feiertage Baden-Württembergs; am Projekt ändert sich nichts – Hinweis „Fristen in Arbeitstagen (Mo–Fr); … des Projekts werden übersprungen.“ bzw. „Fristen in Arbeitstagen (Mo–Fr); das Projekt hat keine Feiertage eingetragen – Feiertage Baden-Württemberg arbeitsfrei.“ –, ohne Projekt ohne die gesetzlichen Feiertage Baden-Württembergs – `feiertageMoBisFr` aus `src/bereiche/planlauf/domain/feiertage.ts`, Hinweis „Ohne Projekt: Fristen in Arbeitstagen (Mo–Fr), Feiertage Baden-Württemberg arbeitsfrei“, im Druck „Ohne Projekt (Mo–Fr, Feiertage Baden-Württemberg arbeitsfrei)“; ein Kästchen für Arbeitstage oder Feiertage gibt es nicht mehr), Workflow (übergreifend und Projektvarianten), Datum, „Szenario“ („Antwort je Entscheidung im ersten Durchlauf; Vorgabe ist der Standardverlauf.“; gezeigt werden nur die Entscheidungen, die der gewählte Verlauf erreicht, `erreichteSchritte` – die Antwort einer ausgeblendeten bleibt gemerkt und zählt wieder, sobald sie erreicht wird), „Zielschritt“ (Vorgabe „Ende des Planlaufs“) und die Fristen: In „Zwischenergebnisse“ („In Abschlussreihenfolge; geänderte Fristen gelten nur für diese Rechnung.“) ist die Frist in der ersten Zeile eines Schritts ein Feld (`FristEingabe`, 0 bis 999, leer erst beim Verlassen als 0, Name „Frist von „…“ in Arbeitstagen“). Sie gilt für alle Durchläufe des Schritts – in den Zeilen weiterer Durchläufe steht sie als Zahl –, nicht im Workflow; `mitFristen` in `terminrechner.ts` setzt sie vor der Rechnung in die Schritte ein. Eingerechnet wird sie nur, solange die Zeile ihres Schritts zu sehen ist (`terminMitFristen`) – in Ergebnis, Hinweisen, „Im Standardverlauf“ und Druck –; sonst bleibt sie gemerkt und zählt wieder, sobald die Zeile wieder da ist. Nähme eine Frist sich die eigene Zeile (bei einem Ausstieg aus einem parallelen Zweig), bleibt die Zeile stehen, mit Puffer „–“. Weicht sie ab, steht darunter „statt …“ mit der Frist des Workflows. Weicht eine gezeigte Antwort oder Frist ab, nennt das Ergebnis „Im Standardverlauf“ das Datum mit den Antworten und Fristen des Workflows und den Abstand in Arbeitstagen „… später“ bzw. „… früher“ oder „derselbe Tag“ (`imStandardverlauf`; entfällt, wenn der Standardverlauf den Zielschritt nicht erreicht), und der Knopf „Standardverlauf“ stellt Antworten und Fristen zurück – in der Karte „Szenario“, ohne gezeigte Entscheidung im Kopf von „Zwischenergebnisse“; der Tastaturfokus steht danach an der ersten Entscheidung bzw. am ersten Fristfeld. Wechselt der Workflow – über das Feld oder weil eine Projektvariante mit dem Projekt entfällt –, bleiben Zielschritt, vom Standardverlauf abweichende Antworten und geänderte Fristen, wenn es sie im neuen eindeutig gibt (`wahlUebertragen` in `terminrechner.ts`: Schritt gleichen Namens, `gleicherSchritt` – führt ihn einer der beiden mehrfach, auch mit gleicher Funktion –, Antwort gleichen Textes), sonst gelten „Ende des Planlaufs“, der Standardverlauf und die Frist des Workflows. Gerechnet wird über `simulieren` bzw. `rueckwaerts` in `simulation.ts`, also mit denselben Regeln wie im Planlauf. „Zwischenergebnisse“ mit Schritt, Funktion, Frist, Eingang, Fristende und Puffer, auf dem kritischen Weg „spätestens“; mit Zielschritt nur die Schritte, die zu ihm führen – nichts danach und kein Nachbarzweig; Schritte in Zweigen mit „Zweig … von …“, bei benannten Zweigen mit dem Namen davor (`zweigKennung`); Druck über `src/shared/print.ts` (Dateiname „Terminrechner – …“ mit dem Namen des Workflows, `titelAlsDateiname`; dieselben Zeilen, unter „Szenario“ abweichende Antworten und Fristen „… statt …“ oder „Standardverlauf“, dazu „Im Standardverlauf“ und mit Projekt „Freie Tage“: dessen freie Tage zwischen dem ersten und dem letzten Datum auf dem Blatt, `freieTageZwischen` in `src/bereiche/planlauf/domain/feiertage.ts`). Zustände: „Noch kein Datum“ („Geben Sie den Termin auf der Baustelle ein.“, mit Zielschritt „Geben Sie den Termin für „…“ ein.“, vorwärts „Geben Sie den Eingang der Planung ein.“), „Kein Workflow vorhanden“, „Der Workflow enthält keine Schritte“, „Das Datum ist ungültig.“, Schleife („Der Ablauf endet in diesem Szenario in einer Schleife – Terminrechnung nicht möglich.“), Grenze („Der Ablauf kommt auch nach 500 Abschlüssen nicht zum Ende – Terminrechnung abgebrochen.“, `SIMULATION_GRENZE`), Zielschritt nicht erreicht, Übergabe bzw. Start vor heute (frühestes Ende bei Übergabe bzw. Start heute), Beginn der Planerstellung vor heute (`planerstellungKnapp`, Text aus `planerstellungKnappText`: „Der Beginn der Planerstellung läge vor heute – dem Planer … bis zur … Übergabe nur … von ….“ – „bleibt“ bei einem verbleibenden Tag, sonst „bleiben“; bleibt kein Tag, steht dort ein eigener Satz: „Die … Übergabe wäre schon heute“ (Übergabe heute) bzw. „Bis zur … Übergabe liegt kein Arbeitstag mehr“, weiter „ – für die Planerstellung bleibt “ mit „keiner der …“ bzw. bei einer Frist von einem Tag „nicht einmal …“, Einheit Arbeitstage –, dazu „Bei voller Frist ab heute: Übergabe am …, … frühestens am …“; liegt schon die Übergabe vor heute, ergänzt nur der zweite Satz den Hinweis davor; auch im Druck) und „Das eingegebene Datum liegt vor heute – gerechnet wird trotzdem ab diesem Tag.“ Endet die letzte Ausführung des Zielschritts mit einer Antwort, die Nacharbeit bedeutet (`Antwort.nacharbeit`; Ergebnisfeld `nacharbeitAmZiel`, Text aus `nacharbeitAmZielText` in `terminrechner.ts`), steht unter dem Hauptergebnis und im Druck ein Hinweis: bei einem Zielschritt mit Nachweis „Freigabe-Nr.“ „Mit „…“ ist „…“ am … noch keine Freigabe“, sonst „Mit „…“ führt „…“ am … in die Nacharbeit“; gibt es einen Folgeschritt (`abschlussDerNacharbeit`: die nächste vom Zielschritt aus erreichbare Ausführung ohne Nacharbeit mit gleichem Nachweis und gleicher Funktion, bei der Freigabe-Nr. ersatzweise mit einer anderen Funktion), weiter „ – sie folgt mit „…“ am …“ bzw. „ – abgeschlossen ist sie erst mit „…“ am …“ mit dessen letztem Abschluss (läge der Anker vor heute, „frühestens am …“ mit dem Abschluss bei Übergabe bzw. Start heute) und nur am Bildschirm der Knopf „Auf „…“ rechnen“, der den Zielschritt umstellt und den Fokus an das Hauptergebnis gibt; die Rechnung ändert der Hinweis nicht. Alle Eingaben hält die Seite mit `useImmerGemerkt` (`src/bereiche/planlauf/lib/listenZustand.ts`, Schlüssel `TERMINRECHNER`) in einer Modulvariablen – sie stehen bei jedem Einstieg wieder da, bis die Seite neu geladen wird; das Szenario ist über die Kennung der Antwort gemerkt, eine geänderte Frist über die des Schritts; ein Projekt, Workflow, Zielschritt oder eine Antwort, die es nicht mehr gibt, fällt auf die Vorgabe zurück. „Eingaben zurücksetzen“ im Kopf der Karte „Eingaben“ (nur, wenn etwas von der Vorgabe abweicht) stellt alle Eingaben zurück und gibt den Fokus an das Feld „Projekt“. |
| `#/planlauf/vorlagen` | Vorlagen (`src/bereiche/planlauf/pages/Vorlagen.tsx`) | Reiter **E-Mail-Texte**: Vorlagen anlegen, bearbeiten, löschen – die Rückfrage „Vorlage löschen?“ (`VorlageLoeschen`) nennt nach „„…“ steht dann in keinem Projekt mehr zur Verfügung.“ unter „Fest gewählt ist sie in den E-Mail-Regeln von:“ die Workflows, die Projektvarianten (mit Projekt) und je Projekt die laufenden Planläufe (die ersten fünf beim Namen, „und … weiteren“), deren Regeln die Vorlage fest gewählt haben (`vorlageVerwendetIn` in `src/bereiche/planlauf/domain/mailRegeln.ts`), dazu „Diese Regeln wählen danach die zur Lage passende Vorlage; die Ablaufprüfung im Workflow-Editor meldet sie.“, bei einer mitgelieferten „Eine mitgelieferte Vorlage holen Sie über „Mitgelieferte Vorlage wiederherstellen“ zurück.“; ist sie die letzte Vorlage einer Versandmail (`istVersandVorlage` in `mailRegeln.ts`: mit `{{versandliste}}`), davor der Hinweis „Sie ist die einzige Vorlage für die Versandmail: „Versandmail …“ und „E-Mail senden“ nach einem Versandschritt nehmen danach eine andere Vorlage – ohne die Liste der Unterlagen nach Planpaketen.“; „Löschen“ rot gefüllt. Fehlt eine mitgelieferte Vorlage (`standardVorlagen` in `seed.ts`), steht neben „Neue Vorlage“ „Mitgelieferte Vorlage wiederherstellen“ – Menü „Gelöschte mitgelieferte Vorlagen“ (`AufklappMenue`), Store `mitgelieferteVorlageWiederherstellen` (entfernt den Löschvermerk `emailVorlage`), Kurzmeldung „Vorlage „…“ wiederhergestellt.“. Eine neue Vorlage beginnt ohne Grußformel und Absender; Liste je Vorlage nur mit Name und Anlass als farbigem Badge (`AnlassBadge`), ohne Anriss von Betreff und Text. Anlass je Vorlage (Erinnerung, Mahnung, Freigabe, Übergabe, Allgemein) – Hinweis am Feld: „Vorgewählt wird die oberste passende Vorlage; beim Erinnern mehrerer Schritte stehen nur Erinnerungen und Mahnungen zur Wahl.“ (`vorlageVorschlagen`, `sammelVorlageVorschlagen` in `src/bereiche/planlauf/domain/email.ts`; `zumErinnern` in `src/bereiche/planlauf/components/SammelErinnern.tsx`). Editor (`MailVorlagenDialog`, Gestaltung `src/bereiche/planlauf/pages/vorlagen.css`): Kopf mit Name und Anlass-Badge, Gruppen „Allgemein“ (Name der Vorlage, Anlass) und „Inhalt“; Betreff und Text als `BausteinEditor` (`src/shared/bausteinEditor.tsx`, Umwandlung in `src/shared/bausteine.ts`) – Platzhalter erscheinen als farbige Bausteine mit `label` aus `PLATZHALTER` (`src/bereiche/planlauf/domain/email.ts`), gespeichert bleibt `{{schluessel}}`; unbekannte als grauer Baustein „unbekannt: …“, Bausteine mit `aria-label` „Baustein …“. Ein Klick auf einen Baustein setzt die Schreibmarke vor oder hinter ihn (`ausBausteinHeraus`), danach Getipptes steht neben ihm. Löschen eines Bausteins per Rücktaste/Entf als Ganzes (`bausteinLoeschen`), Einfügen nur als reiner Text (`ersetzen`), Rückgängig/Wiederholen (Strg+Z/Strg+Y) über einen eigenen Verlauf. „Platzhalter einfügen“: Knöpfe je Kategorie (`PLATZHALTER_KATEGORIEN`, Feld `kategorie`; Farben `KATEGORIE_TON` in `Vorlagen.tsx`), Tooltip mit Beschreibung und „Beispiel: …“; eingefügt wird in das zuletzt fokussierte Feld (der Hinweis „fügt in … an der Schreibmarke ein“ nennt Betreff bzw. Text). „Vorschau“ mit `BEISPIEL_WERTE` (Absender aus `absenderWerte`, wie in einem Projekt ohne eigenen Absender) über `fuelleVorlage` und `mailHtml` (ORDNERNAME EINFÜGEN rot und fett); bis 900 px Breite umschaltbar „Bearbeiten“ / „Vorschau“. Reiter **Excel-Vorlagen**: Liste der Vorlagen „Planliste“ und „Funktion“, je Zeile nur der Name und „Herunterladen“ (`.xlsx`); die Spalten nennt der jeweilige Import-Dialog. |
| `#/planlauf/projekt/<id>/<reiter>` | Projektarbeitsbereich (`src/bereiche/planlauf/pages/ProjektDetail.tsx`) | Im Kopf über dem Projektnamen die Projektnummer (`kopfzeile` in `src/bereiche/planlauf/App.tsx`; ohne Nummer keine Unterzeile – ebenso in Projektsteuerung und Baubetriebsplanung); hinter dem Namen der Stern der Markierung (`.stern` mit `Aufspringen`, `aria-pressed`, `aria-label` „Projekt markieren“, Tooltip „Projekt markieren – erscheint in Übersicht, Fristen & Erinnerungen und Seitenleiste“ bzw. „Markierung aufheben“; er schaltet über `useSternUmschalten` mit derselben Kurzmeldung wie in der Projektliste). Titel und Unterzeile der Kopfzeile tragen ihren ganzen Text als Tooltip (`title`). Ggf. Archivhinweis mit „Aus dem Archiv holen“ (9.3), Reiter siehe 2.2. Frühere Adressen werden umgeleitet: `planlaeufe` → `plaene`, `pakete` → `plaene`, `adressbuch` → `rollen`. |
| `#/planlauf/projekt/<id>/planlauf/<runId>` bzw. `…/<runId>/von/<herkunft>` | Planlauf (`src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx`) | Siehe 2.3. Die Herkunft (`LaufHerkunft` in `src/bereiche/planlauf/lib/router.ts`: `plaene`, `fristen`, `dashboard`) setzen Planliste, „Fristen & Erinnerungen“ und Übersicht beim Öffnen eines Laufs; sie bestimmt, wohin „Zurück“ führt, und bleibt beim Wechsel zu einem anderen Lauf aus dem Planlauf heraus (`oeffneLauf`). Adressen ohne Herkunft bleiben gültig und führen in den Reiter „Planläufe“. |

### 2.2 Reiter im Projekt

Die Reiter sind `Reiter` aus `src/shared/ui.tsx`: Die blaue Fläche des gewählten (`.tabs-aktiv`)
gleitet beim Wechsel zum neuen – ebenso in den Reitern der Projektsteuerung
(`src/bereiche/projektsteuerung/pages/ProjektDetail.tsx`), der Vorlagen und in `ArtReiter`. Bis
860 px Fensterbreite brechen die Reiter des Projekts um, statt in einer Zeile zu rollen
(`.pl-projektreiter` in `src/bereiche/planlauf/components/planlauf.css`).

| Reiter | Seite | Aktionen |
| --- | --- | --- |
| `uebersicht` | Planläufe – Reiterbezeichnung „Planläufe“ (`src/bereiche/planlauf/pages/projekt/Uebersicht.tsx`, Liste in `src/bereiche/planlauf/components/PlanlaufListe.tsx`) | Oben, wenn das Projekt für das laufende oder nächste Jahr keinen Feiertag Baden-Württembergs außerhalb des Jahreswechsels eingetragen hat (`fehlendeFeiertagsjahre`; eine Pause über Neujahr zählt nicht), der Hinweis `FeiertageHinweis` („Für … sind keine Feiertage eingetragen – sonst zählen sie als Arbeitstage, die Soll-Termine fallen zu früh.“) mit „Feiertage übernehmen …“ (siehe `einstellungen`; verschwindet der Hinweis danach samt Knopf, bleibt der Tastaturfokus an seiner Stelle, Tab führt zur ersten Kennzahl). Kennzahlen (Planpakete, Planverzeichnisse, Pläne – je ein Klick führt auf die Planliste –, „Demnächst fällige Planläufe“ und „Überfällige Planläufe“ – gezählt wie die Liste über die maßgeblichen Läufe (`statusVon`: ein Lauf zählt, sobald einer seiner anstehenden Schritte passt); ein Klick setzt Suche und übrige Filter zurück (`filterLoeschen`), den Statusfilter der Liste auf „Demnächst fällig“ bzw. „Überfällig“ und rollt zu ihr, `nachStatus`, Anker `.pll-anker` – die Liste zeigt dann genau die gezählten Läufe) und Gesamtfortschritt. Ohne maßgeblichen Lauf (`massgeblicheLaeufe` liefert keinen) steht statt der Liste der Leerzustand „Noch kein Planlauf“ mit dem Knopf „Zur Planliste“ (`gotoTab('plaene')`, `EmptyState` mit `action`): ohne Plan und Planverzeichnis „Planläufe entstehen in der Planliste: Mit einem neuen Eintrag startet zugleich sein Planlauf.“, sonst – Einträge ohne Planlauf, etwa nach „Lauf löschen“ – „Die Einträge der Planliste haben keinen Planlauf – starten Sie ihn dort im Eintrag oder legen Sie einen neuen Eintrag an.“. Liste der Planläufe, gegliedert nach Planpaketen, je Eintrag in der Spalte „Aktueller Stand“ mit dem zuletzt erledigten Schritt vor dem offenen – übersprungene Schritte zählen nicht, nach dem Wiederöffnen eines früheren Schritts also nie ein späterer – und darunter in Grau seinem Ist-Datum („ohne Datum“, wenn keines eingetragen ist; `letzterAbgeschlossenerSchritt` in `src/bereiche/planlauf/domain/uebersicht.ts`), in der Spalte „Nächster Schritt“ mit dem offenen Schritt: Gliederung umschalten („Planpakete“ / „Pläne & Verzeichnisse“ – ohne Plus davor, das Segment fügt nichts hinzu), Pakete und Planverzeichnisse am Pfeil auf- und zuklappen (Verzeichnisse zunächst zugeklappt; der Pfeil steht vor Symbol und Titel, sodass Pläne und Verzeichnisse auf einer Linie beginnen), Suche („Nummer, Titel, Person …“, `nachSuche`, siehe 2.4) über Nummer und Titel des Eintrags, Gewerk und Index als eine Angabe („LST b“; bei einem abgebrochenen Lauf sein eigener Index), den Namen des Laufs und des Planpakets sowie je anstehendem Schritt Bezeichnung, Funktion, Vor- und Nachname – nicht über die Firma, den Namen des Workflows und den zuletzt erledigten Schritt –, Filter in den Spaltenüberschriften (Gewerk, Zuständig, Status – einschließlich „Angekündigt“), Sortierung je Spalte („Aktueller Stand“ nach dem Datum des zuletzt erledigten Schritts), Erinnerungs-Mail (nicht an Schritten der eigenen Person; der E-Mail-Dialog bietet „Alle in einer E-Mail …“ an, siehe 2.4; an einem eigenen Versandschritt „Versandmail vorbereiten“ bzw. im Menü der Eintrag „Versandmail …“ mit „nach „…“ an die danach Zuständigen“), Erledigt-Haken (`ErledigtButton`), Planlauf öffnen, „Export“ (`ExportDialog.tsx`, siehe `einstellungen`; bei gesetztem Filter sind die gezeigten Einträge vorgewählt – „Vorgewählt sind die Einträge, die der Filter im Reiter „Planläufe“ zeigt.“). Welche Läufe die Liste zeigt und wie sie sie gliedert, legen `massgeblicheLaeufe`, `gliederungBilden` und `knotenBilden` in `uebersicht.ts` fest – dieselben Funktionen gliedern den Export. Die Bezeichnung steht gelb, solange „Eingang PLM“ aussteht – diese Läufe tragen den Status „Angekündigt“, ist der Eingang demnächst fällig oder überfällig jedoch „Demnächst fällig“ bzw. „Überfällig“ (`statusWert` in `uebersicht.ts`); Kacheln, Filter und Sortierung folgen derselben Regel, ebenso der Status der Kurzfassung des Exports –, und grün, wenn der Lauf abgeschlossen ist. Unter einem gebündelten Verzeichnis stehen seine Pläne mit „läuft im Planlauf des Verzeichnisses mit“ – solange der Verzeichnislauf läuft, mit der Schaltfläche „Herauslösen …“ (`planHerausloesen`; die Liste bleibt danach stehen) –, herausgelöste Pläne dagegen mit ihrem eigenen Schritt und Status. Ein Verzeichnis mit Plänen einzeln erscheint als Zeile „… · Pläne einzeln“ ohne eigenen Lauf, mit der Zahl seiner Planläufe („… laufend · … abgeschlossen“, `laufZahlenText` in `uebersicht.ts`, was null ist, entfällt), dem aus ihnen zusammengefassten Fortschritt und Status (wie ein Planpaket, dessen Zeile „Planpaket · … laufend · … abgeschlossen“ nennt) und der Schaltfläche „Bündeln …“; seine Pläne stehen darunter. Abgebrochene Läufe – ersatzlos wie durch neuen Index ersetzt – stehen gesammelt am Ende unter der zunächst zugeklappten Zeile „Abgebrochen · … Planläufe“, ausgegraut ohne Schritt, Fortschritt und Schaltflächen, mit dem Index des abgebrochenen Laufs, „Abgebrochen am …“ und dem Zusatz *ersatzlos* bzw. *ersetzt durch Index …*. Aufgeteilte bzw. wieder gebündelte Läufe erscheinen dort nicht (`laufUeberfuehrt` in `engine.ts`), ein abgeschlossener, durch einen neuen Index ersetzter Lauf (`ersetztDurch`) weder dort noch oben – je Eintrag zählt nur der aktuelle Lauf (`istAktuellerLauf` in `src/bereiche/planlauf/domain/types.ts`), auch in den Kennzahlen, im Export und für die Mehrfachauswahl. Fortschrittsbalken stehen immer in der Markenfarbe (Blau, `.progress` in `src/shared/global.css`; `Progress` in `src/shared/ui.tsx`); der Fortschritt ist nach Fristen gewichtet und schließt die laut Prognose noch ausstehenden Ausführungen ein (`fortschritt` in `engine.ts`, Mittel in `mittlererFortschritt`). Nach einem Rücksprung nennt „Aktueller Stand“ den zuletzt bis zum Wiedereingang erledigten Schritt. Stehen in parallelen Zweigen mehrere Schritte an, zeigt die Zeile den führenden mit „+… parallel“ (`src/bereiche/planlauf/components/common.tsx`); Erinnerungs-Mail und Erledigt-Haken fragen dann nach dem Schritt (Menü „Welcher Schritt ist erledigt?“ bzw. „Erinnerung zu welchem Schritt?“, `AufklappMenue`), Status, Filter und Suche berücksichtigen alle anstehenden Schritte. **Mehrfachauswahl:** Kästchen-Spalte – Planpaket, „Ohne Planpaket“, Verzeichnis und Kopfzeile wählen ihren Inhalt dreistufig, abgebrochene Läufe sind nicht wählbar; Aktionsleiste (`AuswahlLeiste`, siehe 2.4; „… Einträge ausgewählt“ bzw. „1 Eintrag ausgewählt“ – gezählt werden die gewählten Zeilen, mitlaufende Pläne eines Verzeichnisses zählen mit) mit „Schritte erledigen …“ (`src/bereiche/planlauf/components/SammelErledigen.tsx`: Unterzeile mit der Zahl der Planläufe und „… anstehende Schritte“ (einer: „anstehender Schritt“), „Ist-Datum für alle“, dem jede Zeile folgt, bis man in ihr ein anderes „Ist“ einträgt (`istVon`; der Kopf sagt „Ein anderes Ist in der Zeile geht vor“, mit solchen Zeilen „ – zurzeit bei …“; steht nur ein Schritt zur Wahl, gibt es allein das Feld „Ist-Datum“; ein geleertes „Ist“ bleibt leer und sperrt, bis man das Feld verlässt – dann gilt wieder das gemeinsame –; halb Getipptes und ein unmögliches Datum wie der 31.11. bleiben stehen und sperren weiter, `ohneDatumVerlassen`, ebenso „Freigabe vom“ mit dem Ist der Zeile) – was den Hauptknopf sperrt, steht im Dialogfuß links neben den Knöpfen (`sperrText`, `.pll-sperrgrund` in `src/bereiche/planlauf/components/auswahl.css`; bis 640 px Breite über ihnen), genau eine Angabe, die erste, die zutrifft: „Bitte das Ist-Datum angeben.“ bzw. „Das Ist-Datum darf nicht in der Zukunft liegen.“ (beide zum gemeinsamen Datum, nur solange ihm eine gewählte Zeile folgt), „… fehlt ein gültiges Ist.“, „… liegt das Ist in der Zukunft.“, „… fehlt ein gültiges Freigabedatum.“, „… liegt das Freigabedatum in der Zukunft.“ (an der Zeile „Gültiges Ist fehlt“, „Ist liegt in der Zukunft“, „Gültiges Freigabedatum fehlt“ bzw. „Freigabedatum liegt in der Zukunft“; gültig ist ein vollständiges Datum ab 1900, `jahrPlausibel` in `src/bereiche/planlauf/components/SollHinweise.tsx`), sonst das Kästchen für ein Ist vor dem Eingang – es gilt nur nach Bestätigung und zählt nur Zeilen, die auch vermerkt werden („Ist-Datum vor dem … bei … bestätigen“ mit „Eingang“, „geplanten Beginn“ – am ersten Schritt im ersten Durchlauf, dessen Zeile ebenso „geplanter Beginn“ statt „Eingang“ nennt – oder „Eingang bzw. dem geplanten Beginn“; sie gilt je Zeile und Tag, `bestaetigung`), erledigt oder übersprungen, je Lauf die anstehenden Schritte, gemeinsame Antwort und Nachweis-Nr. für gleichnamige Schritte, Vorschau mit Rücksprüngen und Abschlüssen – aus ihr nennt der Hauptknopf die Zahl der Schritte, die wirklich vermerkt werden (`wirksam`: ohne die Zeilen mit „… fehlt – wird ausgelassen“ und „steht dann nicht mehr an – wird ausgelassen“), und ist gesperrt, wenn keiner vermerkt würde –, danach Ergebnis (Unterzeile „Ist-Datum …“ mit dem Tag bzw. dem ersten und letzten, „ bis “) und auf Wunsch „E-Mail senden“; vorher Rückfrage „Änderungen verwerfen?“, siehe 2.4; Store `schritteAbschliessen`; mit `schritte` – so öffnet ihn die Fristenliste, siehe 2.1 – nur die dort gewählten Schritte), „Erinnern …“ (`src/bereiche/planlauf/components/SammelErinnern.tsx`: eine Zeile je Person mit „In Outlook öffnen“; unten „Abbrechen“. Die Kopfzeile zählt die Schritte der aufgeführten Personen („… anstehender Schritt“ bzw. „… anstehende Schritte“; Schritte ohne zuständige Person stehen gesondert darunter). Zur Wahl stehen die Vorlagen der Anlässe „Erinnerung (Frist läuft)“ und „Mahnung (überfällig)“ – gibt es keine, alle; vorgewählt ist die „Sammelmahnung“, wenn alle Schritte der aufgeführten Personen überfällig sind, sonst – auch wenn sie gelöscht ist – die „Sammelerinnerung“ (`sammelVorlageVorschlagen` in `email.ts`: die erste Sammelvorlage – `istSammelVorlage`, Platzhalter `{{liste}}` – mit Anlass Mahnung bzw. Erinnerung). Ist die gewählte für einen einzelnen Schritt geschrieben (`istEinzelvorlage` in `email.ts`) und hat eine Person mehrere Schritte, steht unter dem Feld (`EinzelvorlageHinweis` in `EmailDialog.tsx`) „Die gewählte Vorlage ist für einen einzelnen Schritt gedacht: Betreff und Text nennen nur den dringlichsten Schritt, die Liste aller Schritte hängt KaPlan am Ende an. Für mehrere Schritte je Person passt eine Vorlage mit dem Baustein „Planliste“.“ Bei zu langer E-Mail (`zuLang` aus `mailLinks`) heißt der Knopf der Zeile „In Outlook öffnen und Text kopieren“: `textKopierenUndOeffnen` (`EmailDialog.tsx`) legt nur den Text als reinen Text in die Zwischenablage und öffnet danach Outlook über `mailtoOhneText` – Empfänger und Betreff, kein Text; die Zeile sagt „Die E-Mail ist für eine direkte Verknüpfung zu lang – Outlook öffnet mit Empfänger und Betreff, den Text fügen Sie dort mit Strg+V ein.“, die Kurzmeldung „Outlook wird geöffnet – den Text dort mit Strg+V einfügen.“ Schlägt das Kopieren fehl („Kopieren nicht möglich – bitte Text manuell markieren.“), wird nichts geöffnet und nichts vermerkt. Nur wenn schon Empfänger und Betreff `MAILTO_GRENZE` überschreiten (`mailtoOhneText` ist `null`), steht stattdessen „Text kopieren“ mit der Zeile „Die E-Mail ist für eine direkte Verknüpfung zu lang – bitte kopieren und in Outlook einfügen.“ Dieselbe E-Mail – Person und Vorlage – vermerkt der geöffnete Dialog nur einmal (`useVermerkt` in `EmailDialog.tsx`): Danach heißt der Knopf der Zeile „Erneut öffnen“, „Erneut öffnen und kopieren“ bzw. „Erneut kopieren“ (`btn-outline`) und öffnet bzw. kopiert ohne neuen Vermerk – Kurzmeldung „Outlook wird erneut geöffnet – die E-Mail ist schon vermerkt.“, „Outlook wird erneut geöffnet, der Text ist kopiert – die E-Mail ist schon vermerkt.“ bzw. „E-Mail erneut kopiert – vermerkt ist sie schon.“ –, und der Knopf unten heißt „Fertig“, als Hauptknopf, wenn alle Zeilen vorbereitet sind; eine andere Vorlage ist eine andere E-Mail. Ohne Adresse ist der Knopf der Zeile auf jedem dieser Wege gesperrt, und die Zeile zur Länge entfällt („Keine E-Mail-Adresse hinterlegt“; die Zeile nennt „keine E-Mail-Adresse“), ebenso, wenn beim Kontakt etwas anderes als eine E-Mail-Adresse eingetragen ist („Keine gültige E-Mail-Adresse hinterlegt“, `empfaengerAdressen` in `email.ts`; die Zeile nennt dann „… – keine gültige E-Mail-Adresse“); vermerkt wird dann nichts. Je Projekt und Person (`personSchluessel` in `src/bereiche/planlauf/domain/empfaenger.ts`) entsteht eine E-Mail – mehrere Personen mit gemeinsamer Adresse erhalten je eine, ein doppelt geführter Kontakt eine, ohne Adresse zählt der Kontakt allein; eine E-Mail umfasst nie mehrere Projekte (`empfaengerSchluessel`), vermerkt wird jeder Schritt an seinem eigenen Kontakt; Schritte der eigenen Person bleiben außen vor – „… bei Ihnen selbst (Planlaufmanagement) und … hier außen vor.“, sind es alle: „In den gewählten Planläufen steht kein Schritt bei einer anderen Person an.“; mit `schritte` aus der Fristenliste nur die gewählten Schritte, dann „Keiner der gewählten Schritte steht bei einer anderen Person an.“ bzw. „Keiner der gewählten Schritte steht noch mit zuständiger Person an.“), „Versandmail …“ (dieselbe Komponente mit `art="versand"`, Titel „Versandmail“: je Empfänger und Anliegen eine E-Mail mit der Vorlage „Versand“ über alle gewählten Pläne am Versandschritt – `versandPosten` in `src/bereiche/planlauf/domain/email.ts`: steht ein Versandschritt an, sind die Zuständigen der Schritte danach Empfänger, steht ein Schritt direkt nach einem erledigten Versandschritt an, dessen Zuständige; vermerkt wird am anstehenden Schritt; Läufe ohne Versandschritt nennt „Ohne Versandschritt und hier außen vor: …“. Vorgewählt ist die erste Versand-Vorlage, ohne eine solche die erste mit Anlass „Übergabe / Versand“, sonst „Allgemein“ – eine Erinnerung oder Mahnung nur, wenn nichts anderes da ist (`versandVorlageWaehlen` in `mailRegeln.ts`); ist die gewählte keine Versand-Vorlage, steht unter dem Feld der Hinweis „Die gewählte Vorlage nennt die Unterlagen nicht nach Planpaketen (Baustein „Versandliste“).“, fehlt jede Versand-Vorlage und die mitgelieferte, davor „Die Vorlage „Versand“ fehlt – Sie holen sie unter Vorlagen › E-Mail-Texte über „Mitgelieferte Vorlage wiederherstellen“ zurück.“ Steht „ORDNERNAME EINFÜGEN“ im Text (`ordnernameOffen` in `email.ts`), nennt es die Zeile: „Im Text steht „ORDNERNAME EINFÜGEN“ – bitte in Outlook vor dem Senden durch den Ordnernamen ersetzen.“), „Exportieren …“ („Vorgewählt ist Ihre Auswahl im Reiter „Planläufe“.“). Vor den Aktionen wird die Auswahl in Planläufe aufgelöst; ein mitlaufender Plan wirkt auf den Lauf seines Verzeichnisses. |
| `plaene` | Planliste (`src/bereiche/planlauf/pages/projekt/Plaene.tsx`) | Eine Codierung, die ein anderer Plan bzw. ein anderes Planverzeichnis schon trägt, meldet `codierungsGruppen` (`src/bereiche/planlauf/domain/plancodierung.ts`; dieselbe Frage wie `gleicheCodierung`, die Einträge einmal nach `codierungSchluessel` gruppiert – ohne Groß-/Kleinschreibung, mehrfache oder geschützte Leerzeichen und „.pdf“, auch mit Leerzeichen davor; gerechnet in `useMemo`, nur neu, wenn sich die Einträge ändern, nicht bei jedem Tastendruck in der Suche) mit „Codierung mehrfach vergeben – auch „…“.“. Dann steht neben der Nummer das Symbol `warnung` in Orange (Tooltip: der Hinweis, Bildschirmleser: „Hinweise zur Codierung: …“); die Unterzeile der Karte zählt die mehrfach vergebenen Codierungen („… Codierung mehrfach vergeben“ bzw. „… Codierungen mehrfach vergeben“), das Kästchen „Codierung mehrfach vergeben (…)“ neben der Suche – gezählt werden die Einträge – zeigt nur sie (nur sichtbar, solange es solche gibt oder es gewählt ist). Gegen das Schema der Plancodierung des Pflichtenhefts prüft die Planliste nicht. Alle Pläne und Planverzeichnisse mit laufender Nummer, Art, Bezeichnung/Titel, Gewerk, zugehörigem Planverzeichnis, Eingang Soll und „Planlauf“, gegliedert nach Planpaketen: je Paket eine Kopfzeile mit Name, Kurzzeichen, Gewerk und Zahl der angezeigten Einträge samt eingerückter Pläne („noch nichts zugeordnet“ bei leeren Paketen) – der Pfeil klappt sie zu, ein Klick öffnet das Paket –, danach die Einträge ohne Paket, sobald Pakete angezeigt werden unter „Ohne Planpaket · …“ (gleich gezählt). Leere Pakete erscheinen ohne Suche und Filter bzw. wenn Name, Kurzzeichen oder Gewerk zur Suche passen und weder nach Gewerk noch nach Planlauf gefiltert ist; die Suche („Nummer, Titel, Gewerk, Paket …“, `nachSuche`, siehe 2.4) geht über Codierung, Titel, Gewerk, Index – auch mit der Beschriftung der Zeile, „Index b“ bzw. „Ausgabe 02“ – und Planungsphase des Eintrags sowie Codierung und Titel seines Planpakets und seines Planverzeichnisses – nicht über den Namen des Workflows. Die Schaltflächen über der Liste brechen auf schmalen Bildschirmen um. „Neues Planpaket“ und die Kopfzeilen öffnen den Paketdialog (`src/bereiche/planlauf/components/PaketDialog.tsx`): Name, Kurzzeichen, Gewerk, Bemerkung, Löschen mit Rückfrage – die Einträge bleiben mit ihren Planläufen erhalten und verlieren ihre Paketzuordnung (`deleteDocument`) –, beim Bearbeiten außerdem „Inhalt“ (mit dem Hinweis „gilt sofort“) mit „Entfernen“ je Eintrag und „Hinzufügen:“ für Planverzeichnisse und Pläne ohne Verzeichnis und ohne (noch vorhandenes) Paket; Pläne eines Verzeichnisses folgen dessen Paket (`paketVon` in `uebersicht.ts`). Reines Ordnungsmerkmal ohne Einfluss auf Planläufe. Pläne eines Planverzeichnisses stehen unter ihm, mit Symbol, Art und Titel eingerückt; der Pfeil zum Auf- und Zuklappen steht zwischen Nummer und Symbol (zunächst aufgeklappt). Ist das Verzeichnis ausgefiltert, stehen seine Pläne für sich. Filter (Alle / Pläne / Verzeichnisse), Suche, in der Karte unter dem Kopf die Filterzeile (`.pl-filterzeile`, dieselbe wie in der Fristenliste) mit „Alle Gewerke“ (die Gewerke der Einträge in der Schreibweise der Gewerkeliste, `gewerkWieInListe`; führt kein Eintrag das gewählte mehr, gilt wieder „Alle Gewerke“, `useWahlNachziehen`) und „Planlauf: alle“ mit „Angekündigt“, „Laufend“, „Abgeschlossen“, „Abgebrochen“ und „Nicht gestartet“ (`PLANLAUF_STAENDE` in `uebersicht.ts`; „Laufend“ ohne die angekündigten, mitlaufende Pläne mit dem Lauf ihres Verzeichnisses; Einträge mit „–“ in der Spalte „Planlauf“ stehen unter keinem). Ist einer gesetzt, steht daneben „Filter zurücksetzen“ – es hebt auch Suche, Art und „Codierung mehrfach vergeben“ auf. Schränkt etwas die Liste ein, nennt die Unterzeile der Karte „… von … Einträgen · Spaltenüberschrift klicken zum Sortieren“; passt nichts, heißt es „Kein Eintrag passt zur Suche“ bzw., sobald ein Filter gesetzt ist, „Kein Eintrag passt zum Filter“ („Passen Sie Suche oder Filter an.“) mit „Filter zurücksetzen“. Verlässt eine Zeile durch ihren Dialog die Liste, geht der Tastaturfokus an die nächste (`fokusInListeHalten`, siehe 2.4). Sortierung je Spalte (der Tastaturfokus bleibt auf der Spaltenüberschrift, ein zweites Enter kehrt die Richtung um). Einträge, deren Planlauf noch beim Schritt „Eingang PLM“ steht, tragen eine gelbe Bezeichnung und das Kennzeichen „Angekündigt“; bei abgeschlossenen Läufen steht die Bezeichnung grün. Kennzeichen „Pläne einzeln“ an Verzeichnissen mit Einzelläufen, „eigener Lauf“ an Plänen eines gebündelten Verzeichnisses, die nicht in dessen Lauf mitlaufen – herausgelöst oder mit eigenem Lauf zugeordnet (Tooltip „Eigener Planlauf – der Plan läuft nicht im Planlauf des Verzeichnisses mit“). Die Spalte „Planlauf“ zeigt den Status des maßgeblichen Laufs (Lauf und Stand je Eintrag liefert allein `planlaufZeilen` in `uebersicht.ts` – für Spalte, Kennzeichen, Farbe und Filter; `massgeblicherLauf`: der aktuelle – `istAktuellerLauf`, laufend bzw. abgeschlossen –, sonst zuletzt abgebrochen, sonst zuletzt durch einen neuen Index ersetzt; überführte Läufe zählen nicht) als `RunStatusBadge` – steht „Eingang PLM“ noch an, stattdessen „Angekündigt“ (`AngekuendigtBadge`), das Wort des Filters – in einem Verweis (`.pli-laufverweis` in `src/bereiche/planlauf/components/planliste.css`, Titel „Planlauf „…“ öffnen“, beim mitlaufenden Plan „Planlauf des Verzeichnisses „…“ öffnen“), der den Lauf öffnet, ohne den Eintragsdialog auszulösen; bei Plänen, die im Verzeichnis mitlaufen, den Lauf des Verzeichnisses mit dem Zusatz „im Verzeichnis“ – auch wenn der Plan früher einen eigenen hatte –; ohne Lauf „nicht gestartet“, „–“ bei einem Verzeichnis mit Plänen einzeln und einem Plan, dessen gebündeltes Verzeichnis keinen hat. Der Eintragsdialog (`PlanDialog`) nennt oben, wo ein vorhandener Eintrag im Planlauf steht (`laufHinweis`): „Für diesen Eintrag läuft der Planlauf „…“. Die Schritte werden dort gepflegt.“, „Der Planlauf „…“ ist am … abgeschlossen.“ (Tag des letzten Ist), „… wurde am … ersatzlos abgebrochen – der Eintrag wird nicht weiterverfolgt.“ bzw. nach einem neuen Index „… wurde am … abgebrochen (…).“ mit dem Zusatz aus `abbruchHinweis` (`engine.ts`), jeweils mit „Grund: …“, dazu „Planlauf öffnen“, beim aktuellen eigenen Lauf „Neuer Index …“ bzw. „Neue Ausgabe …“ (`indexWorte`, `NeuerIndexDialog` in `src/bereiche/planlauf/components/NeuerIndexDialog.tsx`, siehe 2.3; was im Dialog sonst geändert ist, gilt mit dem neuen Index) und, solange er läuft, „Planlauf abbrechen …“ (derselbe `AbbruchDialog` wie im Planlauf, siehe 2.3; mit einem neuen Index gelten auch hier die Änderungen des Dialogs – ein geänderter Index und ein geändertes Eingang Soll füllen die Felder vor, alles andere geht mit –, ein ersatzloser Abbruch lässt den Dialog offen), bei einem Plan mit eigenem Lauf in einem gebündelt laufenden Verzeichnis dazu „Im Verzeichnis bündeln …“ (siehe unten); bei einem durch einen neuen Index ersetzten abgeschlossenen Lauf folgt auf „… ist am … abgeschlossen“ der Zusatz „ersetzt durch … am …“ (`ersetztHinweis` in `engine.ts`). Ab dem zweiten Planlauf eines Eintrags steht unten „Indexstände – … Planläufe dieses Eintrags, der neueste oben“ (`IndexStaende` in `src/bereiche/planlauf/components/IndexStaende.tsx`), bei einem Plan, der im Verzeichnis mitläuft, schon ab dem ersten („Indexstände – 1 Planlauf dieses Eintrags“) – die Spalte „Planlauf“ zeigt dort den Lauf des Verzeichnisses, sein früherer eigener ist nur hier zu öffnen. „Planlauf öffnen“ – oben wie in dieser Liste – schließt den Dialog; ist darin etwas ungespeichert (ein Feld, der Workflow, der Start oder angepasste Schritte eines noch nicht begonnenen Planlaufs), fragt er erst „Änderungen verwerfen?“ – „Die Änderungen an diesem Eintrag gehen verloren.“ mit „Verwerfen“ und „Weiter bearbeiten“ (`laufOeffnen` in `PlanDialog`), ebenso beim Schließen (siehe 2.4, „Rückfrage „Änderungen verwerfen?““). Beim Anlegen zählen dabei die Felder in `GETIPPTE_FELDER`, der Start, angepasste Schritte und ein aus der Auswahl angelegtes Planverzeichnis (`neuesVerzeichnis`; „Verwerfen“ löscht es wieder). Nachträge am Planlauf (bündeln, herauslösen, alle Pläne einzeln weiterführen) lassen den Dialog offen: Geänderte Felder bleiben stehen, unveränderte übernehmen den neuen Stand des Eintrags (`grundlage`, `geaenderteFelder`). Ist der Index eines Eintrags mit aktuellem eigenem Lauf geändert, nennt der Hinweis am Feld „eine Änderung fragt beim Speichern: nur berichtigen oder neuer Planlauf“, und „Speichern“ fragt nach (`IndexFrage` in `NeuerIndexDialog.tsx`, Titel „… geändert“ – Index bzw. Ausgabe): „Nur berichtigen“ speichert und zieht Name und Index des Laufs nach – trat er als neuer Index an die Stelle eines Vorgängers, auch dessen Vermerk „ersetzt durch …“ (`ersetztDurch` bzw. `abbruchNeuerIndex`) – (Store `eintragBerichtigen`, Meldung „Eintrag aktualisiert – … des Planlaufs berichtigt (…).“), „… – neuer Planlauf …“ (Neuer Index bzw. Neue Ausgabe, `indexWorte`) öffnet den Dialog „Neuer Index“, vorbelegt mit dem neuen Index und einem geänderten Eingang Soll, „Zurück“ speichert nichts; ohne Index steht nur „Nur berichtigen“ („Ohne … gibt es keinen neuen Planlauf“), ebenso bei demselben, nur anders geschriebenen Index („… sind derselbe Stand, nur anders geschrieben“); gilt er nur vermutlich als derselbe (`gleicherIndexStand`, etwa „a“ und „A“), ist „Nur berichtigen“ der Hauptknopf und „… – neuer Planlauf …“ steht davor. Dieselbe Frage kommt, wenn der Planlauf des Eintrags ersatzlos abgebrochen wurde und der Eintrag keinen aktuellen hat (`ersatzlosAbgebrochenerLauf` in `src/bereiche/planlauf/domain/engine.ts`): „Zum Eintrag gehört der ersatzlos abgebrochene Planlauf „…“. Wie soll die Änderung gelten?“ – „Nur berichtigen“ („Etwa ein Schreibfehler: Nur der Eintrag ändert sich, der abgebrochene Planlauf bleibt, wie er ist.“) ändert nur den Eintrag, „… – neuer Planlauf …“ („Der Plan wird wieder verfolgt: Der abgebrochene Planlauf bleibt zum Nachschlagen erhalten.“) öffnet „Neuer Index“ mit dem Hinweis „Der Planlauf „…“ bleibt ersatzlos abgebrochen und zum Nachschlagen erhalten.“; der neue Lauf startet über `neuerIndexStarten` wie im Planlisten-Import, der abgebrochene bleibt, wie er ist. Ohne Rückfrage speichert der Dialog den ersten Index eines Plans, der noch nicht eingegangen ist (`indexNachtragbar` in `src/bereiche/planlauf/domain/planlisteImport.ts`: kein Index – auch „-“ und „ohne“ –, aktueller eigener Planlauf läuft, sein erster Schritt ist offen, `ersterSchrittOffen`): Er geht über `eintragBerichtigen` auch an den Planlauf, der weiterläuft; der Hinweis am Feld lautet dann „bleibt leer, solange nichts vergeben ist“, die Kurzmeldung „Eintrag aktualisiert – … des Planlaufs berichtigt (…).“ Beim mitlaufenden Plan „Dieser Plan läuft im Planlauf des Verzeichnisses mit …“ bzw., wenn der Verzeichnislauf nicht mehr läuft, „Dieser Plan lief im Planlauf des Verzeichnisses mit.“ und dahinter dessen Stand wie oben; ist ein anderes Verzeichnis gewählt, aber noch nicht gespeichert – ebenso bei einem neuen Plan, dort ohne „Planlauf öffnen“ –, „Nach dem Speichern läuft dieser Plan …“ bzw. „Nach dem Speichern gehört dieser Plan zum Planlauf des Verzeichnisses.“ (`mitlaufHinweis`; ersatzlos „… – das Verzeichnis wird nicht weiterverfolgt.“), ebenfalls mit „Planlauf öffnen“. Nach dem Anlegen heißt es „Plan angelegt – er läuft im Planlauf des Verzeichnisses mit.“, ist dessen Planlauf beendet, „Eintrag angelegt.“. Eintrag anlegen (startet zugleich den Planlauf, sofern der Eintrag einen eigenen hat; „Ablauf dieses Planlaufs“ zeigt den gewählten Workflow, „Individueller Workflow“ öffnet den Workflow-Editor nur für diesen Lauf, Kennzeichen „Individuell angepasst“, „Auf Workflow zurücksetzen“ – `LaufSchritte` in `AblaufVorschau.tsx`; die Anpassung bleibt je Workflow gemerkt und steht nach einem Wechsel hin und zurück wieder da, `useWorkflowWahl` in `workflowAuswahl.ts`), bearbeiten (Plancodierung, Index, Titel, Gewerk und Planungsphase gehen ohne Leerzeichen am Rand in den Bestand und in den Namen des Planlaufs, ebenso Name, Kurzzeichen und Gewerk des Planpakets; ein Planverzeichnis, das Pläne führt, lässt sich im Feld „Art“ nicht zum Plan machen – Kurzmeldung „Das Planverzeichnis führt … – zum Plan lässt es sich erst machen, wenn es keine mehr führt (im Plan ein anderes Planverzeichnis oder „– Einzelplan –“ wählen).“), löschen – mit derselben Rückfrage wie über die Mehrfachauswahl (`EintraegeLoeschenDialog` mit einer Kennung, Titel „… löschen?“ mit der Art des Eintrags, Kurzmeldung „Eintrag gelöscht.“); beim Löschen eines gebündelten Verzeichnisses bleiben seine Pläne als Einzelpläne im Paket des Verzeichnisses, mitlaufende führen den Stand des Verzeichnislaufs in einem eigenen Lauf weiter (`dokumenteLoeschen` mit `laufUebernehmen`); Planverzeichnis oder Planpaket direkt aus den Auswahlfeldern neu anlegen – ein so angelegtes Planverzeichnis fragt „Codierung“ und „Titel“ ab (ohne Titel gilt die Codierung als Titel); sein Planlauf startet mit „Anlegen und Planlauf starten“ des Plans nach dem Workflow im Dialog, der Hinweis „Das Planverzeichnis „…“ hat noch keinen Planlauf.“ steht darüber (`verzeichnisOhneLauf`; gilt für jedes gebündelte Verzeichnis, das noch nie einen Lauf hatte). Bei „Abbrechen“ oder Wahl eines anderen Verzeichnisses entfällt das angelegte Verzeichnis wieder. **Neuer Eintrag:** Die Auswahl des Workflows stellt die Projektvarianten voran („… (Projektvariante, … Schritte)“, Gruppen „Projektvarianten“ und „Übergreifende Workflows“ über `gruppe` an `Select` in `src/shared/ui.tsx`; lauten zwei gleich, steht daran auch die Dauer im Standardverlauf in Arbeitstagen, ist auch sie gleich, „geändert am …“) und wählt den zuletzt im Projekt verwendeten Workflow vor (`workflowOptionen`, `zuletztVerwendeterWorkflow` in `src/bereiche/planlauf/components/workflowAuswahl.ts`; die Optionen gelten auch im Dialog „Neuer Index“ nach „wie bisher“ und im Excel-Import). Mit Plancodierung im Pflichtenheft zeigt das Feld der Codierung einen Beispielcode als Platzhalter (`beispielCodeFuer`, beim Planverzeichnis „PLV“ als Planart). Trägt ein Eintrag des Projekts die eingegebene Codierung schon (`gleicheCodierung`), warnt der Dialog „Codierung bereits vorhanden – … „…“ (… …)“; hat er einen aktuellen eigenen Planlauf (`aktuellerEigenerLauf` in `src/bereiche/planlauf/domain/planlisteImport.ts`), folgt die Frage „Neuen Index anlegen“ bzw. „Neue Ausgabe anlegen“ (`indexWorte().anlegen`) mit dem Knopf „Neuer Index …“ bzw. „Neue Ausgabe …“, der `NeuerIndexDialog` für diesen Lauf öffnet – vorbelegt mit Index und Eingang Soll aus dem Dialog (Platzhalter `codierungPlatzhalter`, die Hinweise unter dem Feld zeichnet `CodierungsHinweise`; dieselben Hinweise ohne „Neuer Index …“ zeigt der Kurzdialog „Neues Planverzeichnis“ aus der Auswahl „+ Neues Planverzeichnis anlegen …“, `SchnellDialog` – sie sperren das Anlegen nicht, ein zuvor dort angelegtes, ungenutztes Verzeichnis zählt nicht mit; trägt ein Planverzeichnis die Codierung schon, bietet der Hinweis dort „Vorhandenes wählen“ – `onWaehlen` an `CodierungsHinweise` –: Der Kurzdialog schließt, und der Eintrag bekommt dieses Verzeichnis); danach schließt der Dialog und öffnet den neuen Lauf (mit „Weiteren Eintrag anlegen“ bleibt er für den nächsten Eintrag offen). Fände der neue Lauf für Schritte keine Person, nennt die Kurzmeldung ihre Zahl („… – 1 Schritt noch ohne Person.“ bzw. „… – … Schritte noch ohne Person.“, `schritteOhnePerson` in `src/bereiche/planlauf/domain/planlisteImport.ts` – Schritte des Planlaufmanagements zählen nicht, `anEigenePerson`; führt das Projekt das Gewerk nicht, mit dem Zusatz „(Gewerk „…“ im Projekt unbekannt)“, `gewerkNichtInListe`). Sie beginnt bei einem neuen Eintrag mit „Eintrag angelegt und Planlauf gestartet“, bei einem vorhandenen ohne Planlauf (Knopf „Planlauf starten“, etwa nach „Lauf löschen“) mit „Planlauf gestartet“, und startet der Lauf des Verzeichnisses, mit „Planlauf des Verzeichnisses „…“ gestartet – …“. Haken „Weiteren Eintrag anlegen“ im Fuß (nur beim Anlegen): Nach „Anlegen und Planlauf starten“ bleibt der Dialog offen, Planpaket, Planverzeichnis, Gewerk, Planungsphase, Eingang Soll und Workflow bleiben stehen (Tooltip am Kästchen: „Nach dem Anlegen bleibt die Planliste offen; Planpaket, Planverzeichnis, Gewerk, Planungsphase, Eingang Soll und Workflow bleiben stehen.“ – die Pläne einer Lieferung teilen das Eingang Soll), Codierung, Titel, Index, Datum der Ausgabe und Bemerkung werden geleert, der Fokus geht an die Plancodierung (`fertig` in `PlanDialog`); ein aus der Auswahl angelegtes Planverzeichnis, das noch kein Eintrag nutzt (etwa nach „Neuer Index …“), bleibt gewählt und entfällt erst beim Schließen. Das Gewerk eines Eintrags steht in der Schreibweise der Gewerkeliste (`gewerkWieInListe` in `src/bereiche/planlauf/domain/engine.ts` – im Dialog, im Paketdialog, in „Gewerk/Planungsphase …“ und im Import); die Besetzung nach Gewerk (`funktionenFuerGewerk`, `rolleFuerSchritt`, `zustaendigeRolle`, `seiteFuerSchritt`) vergleicht ohne Groß-/Kleinschreibung (`gleichesGewerk`, `rolleDesGewerks`); Bestände einer früheren Fassung stellt `gewerkeWieInListeFassung20` (`src/bereiche/planlauf/store/storage.ts`, Fassung 20) einmal auf die Schreibweise der Gewerkeliste um – Einträge, Funktionen und Zuordnungen der Kontakte und die Bezeichnungen der Gewerke im Pflichtenheft; die Gewerkeliste führt danach nur die Schreibweise der Liste; entstünde eine zweite Funktion gleicher Bezeichnung und gleichen Gewerks, bleibt die Funktion unverändert. Das Feld „Gewerk“ ist im Eintragsdialog, im Paketdialog und in „Gewerk/Planungsphase …“ derselbe Baustein `GewerkFeld` (`src/bereiche/planlauf/components/GewerkFeld.tsx`): ein freies Feld mit den Gewerken des Projekts als Vorschlagsliste (`gewerkeFuerProjekt` – die Gewerkeliste und die Gewerke der Funktionen des Projekts). Nennt die Eingabe ein Gewerk, das das Projekt nicht führt (`gewerkNichtInListe` in `src/bereiche/planlauf/domain/engine.ts`: verglichen mit `gleichesGewerk`, eine leere Eingabe zählt nicht), steht unter dem Feld in Orange mit dem Symbol `warnung` der Hinweis „Dieses Gewerk führt das Projekt nicht“, im Eintragsdialog und in „Gewerk/Planungsphase …“ fortgesetzt mit „ – für ein neues Gewerk gibt es noch keine Funktionen, Schritte bleiben ohne Person, soweit keine übergreifende Funktion besetzt ist“ – im Paketdialog ohne diese Folge (`ordnetNur`: das Gewerk eines Planpakets ordnet nur) –, danach „Vorhanden: …“ mit den Gewerken des Projekts: höchstens zwölf (`HINWEIS_GRENZE`), dann „… und … weitere“; führt es keine, ohne die Aufzählung. Die Eingabe selbst nennt er nicht – beim Weitertippen bleibt der Text gleich. Der Hinweis (`role="status"`, am Feld über `aria-describedby`) sperrt nichts und schlägt kein Gewerk vor; beim Tippen erscheint er, sobald die Eingabe kein Anfang eines Gewerks des Projekts mehr ist (`istAnfangEinesGewerks`, verglichen mit `gleichesGewerk`), und solange sie einer ist („K“, „PT“), erst, wenn sie 1000 ms ruht (`RUHE`); ein vorhandener Wert zeigt ihn sofort – auch beim Öffnen eines Eintrags und beim nächsten Eintrag nach „Weiteren Eintrag anlegen“ –, und er bleibt, bis die Eingabe ein Gewerk des Projekts nennt oder leer ist. Hilfszeile unter dem Feld: im Eintragsdialog „Aus der Auswahl – ein neues Gewerk braucht eigene Funktionen“, im Paketdialog „Auswahl oder freie Eingabe“, in „Gewerk/Planungsphase …“ „Leer lassen = unverändert“. Ändert das Speichern eines vorhandenen Eintrags, wer offene Schritte laufender Planläufe hat, hängt die Kurzmeldung es an („Eintrag aktualisiert – … offene Schritte jetzt bei …“; `updateDocument` bzw. `eintragBerichtigen` im Store liefern den Text, gerechnet über `zustaendigkeitenNachziehen` mit `laufVergleiche`, `neueZustaendigkeiten` und `zustaendigkeitsText`, angehängt mit `mitZustaendigkeitsText` – alle in `src/bereiche/planlauf/domain/zustaendigkeitsMeldung.ts`). Heißt der Eintrag danach anders – andere Codierung, ohne Codierung anderer Titel (`planlaufName` in `src/bereiche/planlauf/domain/engine.ts`) –, benennt `updateDocument` im selben Aufruf den aktuellen Planlauf um, mit dem Index des Laufs; abgebrochene und ersetzte Läufe behalten ihren Namen. Ändert sich das Eingang Soll eines Planverzeichnisses, übernehmen es seine mitlaufenden Pläne mit demselben bisherigen Datum (`eingangSollSetzen` und `plaeneMitEingangSoll` in `src/bereiche/planlauf/domain/planlisteAktionen.ts`; ebenso bei „Nur berichtigen“ und „Workflow ändern …“) – gibt es solche, sagt der Hinweis am Feld „Mitlaufende Pläne mit demselben Datum übernehmen eine Änderung.“ Ohne Einträge steht „Noch keine Einträge“ mit „Legen Sie einen Eintrag an oder lesen Sie eine Planliste über „Excel-Import“ ein – mit jedem neuen Eintrag startet zugleich sein Planlauf.“ und dem Knopf „Neuer Eintrag“ (`.btn` – der Hauptknopf steht über der Karte). Excel-Import (vor der Dateiwahl nennt der Dialog nur die Spalten, „Pflicht ist nur die Plancodierung oder der Titel.“ und die Vorlage, deren Beispiele `planVorlageLaden` mit Terminen ab dem Tag des Herunterladens schreibt; `PlaeneImport.tsx`, Abgleich in `src/bereiche/planlauf/domain/planlisteImport.ts`, Blatt und Kopfzeile in `src/bereiche/planlauf/domain/importTabelle.ts`): Zur Wahl stehen die Blätter der Mappe mit mehr als einer Zeile (`blaetterMitListe`); vorgewählt ist das erste, auf dem die Kopfzeile an „Plancodierung“ oder „Titel“ erkannt ist (`kopfzeileErkennen` in `src/shared/xlsxLesen.ts` – eine nur vermutete Zeile zählt nicht, auch wenn sie ein Pflichtfeld nennt) und darunter Zeilen stehen, sonst das erste (`blattVorwahl`). Bei mehreren solchen Blättern steht unter der Datei das Feld „Tabellenblatt“ (`BlattAuswahl` in `src/bereiche/planlauf/components/SpaltenZuordnen.tsx`; je Blatt Name und „(… Zeilen)“, Hinweis „Vorgewählt ist das erste Blatt, auf dem KaPlan die Spaltenüberschriften erkennt – sonst das erste.“) – ein anderes Blatt wird wie eine neue Datei gelesen (`blattLesen`: Kopfzeile neu gesucht, Vorschau, Auswahl und Umschalter von vorn); mit einem Blatt und bei CSV fehlt das Feld. Die Spaltenüberschriften sucht `kopfzeileFinden` (`src/shared/xlsxLesen.ts`) in den ersten 15 Zeilen (`KOPFZEILE_SUCHTIEFE`; Unterzeile des Dialogs „Spaltenüberschriften in einer der ersten 15 Zeilen; .xlsx oder .csv“) mit den Pflichtfeldern des Imports (`PFLICHT`: `nummer`, `titel`): die erste Zeile mit mindestens zwei erkannten Spalten – gibt es keine, die erste Zeile der Tabelle –, wenn sie ein Pflichtfeld nennt; sonst die erste mit mindestens zwei erkannten Spalten, darunter ein Pflichtfeld (ein Kopfblock über der Liste, in dem zwei Zellen wie Spalten heißen, gilt so nicht); sonst eine Vermutung (`kopfzeileVermuten`: die erste Zeile, unter der noch Zeilen folgen und die mindestens drei Viertel so viele gefüllte Zellen hat wie die breiteste; Zeilen, in denen Beschriftungen mit Doppelpunkt neben anderen Zellen stehen, kommen nicht in Frage). Ohne Pflichtfelder liefert `kopfzeileFinden` wie bisher die erste Zeile mit mindestens zwei erkannten Spalten. Die ersten beiden Stufen sind die erkannte Kopfzeile (`kopfzeileErkennen`, sonst `null`); ist die Zeile nur vermutet (`ImportTabelle.vermutet`, gesetzt von `importTabelle`), liest der Import sie nicht ohne Rückfrage – statt der Vorschau steht die Meldung, der Hauptknopf bleibt gesperrt: nennt die vermutete Zeile kein Pflichtfeld, „Weder „Plancodierung“ noch „Titel“ gefunden. …“, nennt sie eines (etwa „Bezeichnung“ in einem Kopfblock oder auf einem Deckblatt), „Die Spaltenüberschriften sind nicht sicher erkannt. KaPlan vermutet sie in Zeile …: … – bitte prüfen Sie die Zeile über „Spalten zuordnen …“ und übernehmen Sie die Zuordnung.“ (`vermutetText` in `importTabelle.ts`). „Zuordnung übernehmen“ in „Spalten zuordnen“ bestätigt die dort gewählte Zeile, auch ohne Zuordnung von Hand (`zuordnungUebernehmen` in `PlaeneImport.tsx` nimmt `vermutet` zurück); die Bestätigung gilt für die gelesene Tabelle – ein anderes Blatt oder eine andere Datei wird neu beurteilt –, im Projekt wird dafür nichts gespeichert. Erkannt werden auch „Plan-Nr.“, „Plannummer“, „Plancode“, „Plancodierung / Codierung“, „Name PLV“, „Planinhalt“ und „Rev.“ (`PLAN_SPALTEN` in `src/bereiche/planlauf/domain/importVorlagen.ts`). Wie der Import die Spalten zuordnet, sagt `planSpalten` (ebenda, auch in „Spalten zuordnen“ über die Prop `zuordnen`): Nur für ein Feld, das dabei leer bleibt, gelten die weiteren Schreibweisen aus `PLAN_SPALTEN_WEITERE` – Titel „Planbezeichnung“, „Planbenennung“, „Benennung“, „Plantitel“ (nur neben einer Spalte für die Codierung), Eingang Soll „Liefertermin“, „Lieferdatum“, „Abgabetermin“, „Abgabedatum“, Codierung „Zeichnungsnummer“, „Zeichnungs-Nr.“, Index „Ind.“, „Planindex“, Bemerkung „Bemerkungen“, „Anmerkung“, „Anmerkungen“ –, und nur, wenn eine einzige Überschrift in Frage kommt und weder sie noch eine Spalte mit einer der ersten Schreibweisen des Feldes von Hand anders zugeordnet ist (`mitWeiterenSpalten`); das Eingang Soll bleibt auch leer, wenn in einer anderen, nicht von Hand zugeordneten Überschrift „Termin“, „Abgabe“ oder „Soll“ vorkommt, auch in „Plantermin“ oder „Solldatum“, nicht in „Sollingen“ – neben „Lieferdatum“ und „Abgabedatum“, nicht neben „Liefertermin“ und „Abgabetermin“, auch, wenn sie „Frist“ heißt, „Geplant“, „Lieferfrist“ oder „Lieferung bis“ enthält oder mit „fällig“ beginnt, nicht bei „Prüffrist“ oder „Frist (AT)“ (`nenntTermin`); „Nummer“ und „Name“ sind nur der Rückfall, wenn keine andere Spalte die Codierung ausdrücklich nennt. Findet `kopfzeileErkennen` auf keinem Blatt eine Kopfzeile, zählt auch eine, die erst an den weiteren Schreibweisen zu erkennen ist (`mitWeiterenErkennen` in `importTabelle.ts`: mindestens zwei zugeordnete Spalten samt Pflichtfeld, kein Kopfblock, annähernd so breit wie die Zeilen darunter). Die Langfassung eines Exports aus KaPlan (Überschriften „Prozessschritt“ und „Schrittart“, `exportAusKaPlan`) liest der Import nicht, siehe Meldungen; in Kurzfassung, Terminmatrix und Chronik gelten die weiteren Schreibweisen nicht. Über der Vorschau „Überschriften aus Zeile …“ (bei mehreren Blättern mit „ des Blatts „…““, `desBlatts`) mit „· Nicht erkannte Spalten (nicht übernommen): …“ bzw. „· alle Spalten erkannt“ (`nichtZugeordnet`) und dem Knopf „Spalten zuordnen …“ – in Grau, oder in einem orangen Kasten unter „Für „Titel“ und „Eingang Soll“ ist keine Spalte erkannt – diese Angaben werden nicht übernommen.“ (bei einem Feld „diese Angabe wird nicht übernommen.“), wenn eine nicht erkannte Spalte danach aussieht (`nichtErkannteAngaben`: ein Datum ab heute bzw. in mehr als der Hälfte der Zeilen ein eigenes Wort; nicht bei einer von Hand anders zugeordneten Spalte des Feldes); hat die Spalte, die „Datum Ausgabe“ zugeordnet ist, Werte in Zeilen, die kein Planverzeichnis sind (`datumEntfaellt`), steht darunter „Spalte „…“: gilt nur für Planverzeichnisse – bei … nicht übernommen.“ mit der Überschrift der Datei und der Zahl der Pläne und Planpakete („1 Plan“, „… Plänen“, „1 Planpaket“, „… Planpaketen“) – das Datum der Ausgabe führen nur Planverzeichnisse (`PlanDocument.datum`). Nennt die Liste an vorhandenen Einträgen Planpaket oder Bemerkung anders (`nurFuerNeue`; eine leere Zelle nicht, am Plan im Planverzeichnis zählt dessen Planpaket, und die Bemerkung nur, wenn die in KaPlan den Text der Liste nicht enthält), steht dort außerdem „Planpaket“, „Bemerkung“ oder „Planpaket und Bemerkung“ mit „gilt“ bzw. „gelten“ „nur für neue Einträge – bei“ „einem vorhandenen“ bzw. „… vorhandenen“ „weicht die Liste ab:“ mit den ersten drei Codierungen, bei mehr „und … weitere“ (`undWeitere`). Der Dialog „Spalten zuordnen“ (`src/bereiche/planlauf/components/SpaltenZuordnen.tsx`, Unterzeile „KaPlan merkt sich die Zuordnung für dieses Projekt, sobald Sie den Import übernehmen“) wählt die Zeile der Überschriften („Überschriften in“ – vorgewählt die gefundene; bei mehreren Blättern nennt der Hinweis darunter das Blatt: „… – ein anderes wählen Sie im Import unter „Tabellenblatt“.“; wer eine andere Zeile wählt, verwirft, was den Zellen der gefundenen von Hand zugeordnet war, `ausgangsZuordnung`) und je Spalte („Spalte der Datei“, „Beispiel“) ein „Feld in KaPlan“ oder „– nicht übernehmen –“ (das Datum der Ausgabe heißt dort „Datum Ausgabe (nur Planverzeichnisse)“, `FELD_NAMEN` über die Prop `feldNamen`); ein Feld für mehrere Spalten („… mehreren Spalten zugeordnet – je Feld nur eine Spalte.“) oder ein fehlendes Pflichtfeld („Ordnen Sie „Plancodierung / Name“ oder „Titel“ einer Spalte zu.“, dahinter „Stehen unter „Spalte der Datei“ nicht Ihre Spaltenüberschriften? Dann wählen Sie zuerst oben unter „Überschriften in“ die Zeile, in der sie stehen.“) sperrt „Zuordnung übernehmen“. Ist die gefundene Zeile nur vermutet (Prop `vermutet` aus `ImportTabelle.vermutet`, in beiden Importen) und noch gewählt, steht derselbe Hinweis mit „KaPlan hat diese Zeile nur vermutet.“ davor auch dann, wenn das Pflichtfeld zugeordnet ist – er sperrt nichts; der Hinweis unter „Überschriften in“ beginnt mit „Vorgewählt ist die Zeile, in der KaPlan die Überschriften vermutet“, bei einer erkannten oder bestätigten mit „Vorgewählt ist die Zeile, aus der KaPlan die Überschriften liest“ (`src/bereiche/planlauf/components/SpaltenZuordnen.tsx`). Von Spalten gleicher Überschrift steht eine da – die, die der Import liest – mit „eine weitere Spalte gleichen Namens – es gilt die erste“ (bzw. „zweite“, „dritte“). „Zuordnung übernehmen“ gilt im Import-Dialog sofort (Zustand `gemerkt`, die Vorschau entsteht neu), schreibt aber nichts in den Bestand; die Zuordnung gehört zu ihrer Kopfzeile (`zugeordnetFuer` mit `kopfSignatur`): Für ein anderes Blatt oder eine andere Datei im selben Dialog gilt sie nur weiter, wenn deren Kopfzeile dieselben Überschriften hat, sonst liest der Dialog wieder mit der Zuordnung des Projekts (`blattFuerDialog` in `importTabelle.ts`). Gemerkt werden nur die Abweichungen von der erkannten Zuordnung, unter dem Schlüssel der Überschrift (`ueberschriftSchluessel`), in `Project.importSpalten.plaene` – erst beim Übernehmen des Imports (`eintragen` in `PlaeneImport.tsx` mit `spaltenMerken` aus `importTabelle.ts`: die Zuordnung des Dialogs für die Überschriften der übernommenen Kopfzeile, dazu was das Projekt schon führte und der Dialog nicht aufgehoben hat; „Abbrechen“ lässt `importSpalten` unverändert); `spaltenZuordnen` nimmt sie vor den erkannten Schreibweisen. Alle gewählten Zeilen gehen in einem Zug in den Bestand (`uebernehmen` ruft `eintragen` über `inEinerAenderung` in `src/bereiche/planlauf/store/store.tsx` auf: `gesammeltAusfuehren` sammelt die Änderungsfunktionen der Store-Aktionen und führt sie danach in ihrer Reihenfolge in einem `mutate` aus, mit `zwischenstand()` in einem je Abschnitt – hier vor den geänderten Einträgen; ein Fehler beim Sammeln ändert nichts). Jede Zeile wird über die Codierung mit der Planliste abgeglichen (`zeileAbgleichen`; ein Planpaket über Name oder Kurzzeichen, eine Zeile ohne Codierung über den Titel) – Spalte „Abgleich“ mit dem Stand „neu“, „ändert“ (je Feld „…: … → …“ – Titel, Gewerk, Planungsphase, Eingang Soll, Datum der Ausgabe, ohne eigenen Lauf auch der Index, ebenso der erste Index eines Plans, der noch nicht eingegangen ist – „Index: ohne → …“, `indexNachtragbar`, übernommen mit `eintragBerichtigen`, der Planlauf läuft weiter –; eine leere Zelle ändert nichts; ein geändertes Eingang Soll eines Verzeichnisses geht wie im Eintragsdialog an seine mitlaufenden Pläne, außer an die, deren Eingang Soll die Datei selbst nennt – `eigenesEingangSoll`, dritter Wert von `updateDocument`), „neuer Index“ bzw. „neue Ausgabe“ (aktueller eigener Lauf und anderer Index: „Index … → … – neuer Planlauf“ mit „, der laufende (… von … Schritten erledigt) wird abgebrochen“ bzw. „, der bisherige bleibt abgeschlossen“ und „Eingang Soll des neuen Planlaufs: …“ bzw. „ohne – Termine ab heute“; übernommen über `neuerIndexStarten` mit dem Grund „… laut Planliste „…““ – Neuer Index bzw. Neue Ausgabe und der Dateiname; beim gebündelten Verzeichnis geht der neue Index seiner mitlaufenden Pläne aus derselben Datei mit der Ausgabe – `plaene` an `neuerIndexStarten` –, und Pläne, deren Eingang Soll die Datei nennt, behalten es – `NeuerIndex.eigenesEingangSoll`) oder „unverändert“ („schon in der Planliste“). Steht der Index am Ende der Codierung, erkennt `indexAmEnde` den Eintrag, der dort einen anderen trägt: Die Zeile ist sein neuer Index (oder ein älterer Stand), und die Codierung geht als Änderung mit („Plancodierung: … → …“, am Planverzeichnis „Codierung: … → …“, `NUMMER_LABEL`) – je Zeile, wenn ihre Codierung hinter einer Ziffer und einem Trenner auf ihren Index endet (ein Buchstabe oder „-“), genau ein Eintrag derselben Art davor gleich heißt und auf seinen Index, einen früheren oder „-“ endet (`eintraegeJeStamm`), die Titel gleich sind und die Liste den Plan nicht auch mit einem anderen Index nennt. Führt sie alle Stände ab „-“, gilt der höchste, „-“ liegt unter jedem Index (`geltendeZeile`, zweites Argument). Sonst bleibt die Zeile „neu“, eine Zahl am Ende zählt nie als Index; führt KaPlan schon einen Eintrag derselben Art, der davor gleich heißt und auf seinen Index endet, mit „Vermutlich … von … – bitte prüfen“ (bei mehreren der mit dem höchsten Index; bei einer Zahl nur, wenn auch der Titel gleich ist und die Liste keine zweite nennt). Ein Planverzeichnis, das nur die Spalte „Planverzeichnis“ mit anderer Ausgabe am Ende nennt, findet `verzeichnisseMitAndererAusgabe`, wenn ein Plan, der es nennt, schon darin steht. Planverzeichnis, Planpaket und Bemerkung eines vorhandenen Eintrags ändert der Import nicht; was die Liste dort anders nennt, sagt `nurFuerNeue`: das Planverzeichnis an der Zeile („Planverzeichnis laut Liste: …, in KaPlan: … – bleibt; ändern in der Planliste über „Planverzeichnis zuordnen …““ – sie gilt dann nicht als ruhig und ist sichtbar). An der Zeile eines Verzeichnisses, dessen Eingang Soll sich ändert, steht gedämpft, wie viele Pläne mitgehen („1 mitlaufender Plan übernimmt“ bzw. „… mitlaufende Pläne übernehmen“ „das neue Eingang Soll“; ohne neues Datum „1 mitlaufender Plan verliert“ bzw. „… mitlaufende Pläne verlieren“ „das bisherige Eingang Soll“; `mitgehend`). Ein nur anders geschriebener Index (`gleicherIndexStand` über `indexKern`: ohne „Index“, „Rev.“ oder „Ausgabe“ davor, „1. Ausgabe“ wie „1“, ohne runde oder eckige Klammer, Punkt am Ende und führende Nullen, „1 a“ wie „1a“, „1,0“ wie „1“) ändert nichts und startet keinen Planlauf: gedämpft „– in KaPlan …“ mit „derselbe Stand“; nur vermutlich derselbe („A“ und „a“, „0“ und ohne Index) mit „gilt als derselbe Stand“ und einmal über der Tabelle als Hinweis „gilt … als derselbe Stand wie in KaPlan:“ mit bis zu drei Einträgen, „Ein laufender Planlauf läuft weiter.“ und dem Weg über den Eintrag in der Planliste. „-“, „ohne“ oder „k. A.“ zählen wie eine leere Zelle. Ein Index eines früheren Laufs des Eintrags („… ist ein früherer Stand – KaPlan führt …“) oder ein niedrigerer als in KaPlan („… ist niedriger als … – ein älterer Stand der Liste“; `indexVergleich`: Buchstaben alphabetisch, Zahlen nach ihrer Größe, sonst nicht vergleichbar) ist ein älterer Stand (`aelterStand`, an der Zeile „älterer Stand – nicht vorgewählt“) und startet nichts. Wurde der Planlauf des Eintrags ersatzlos abgebrochen und nennt die Zeile einen neuen Index (`abgebrochenerLauf`), steht an ihr das Kästchen „Neuen Planlauf starten“ („– der bisherige wurde ersatzlos abgebrochen; ohne Haken gilt nur“ „der Index“ bzw. „die Ausgabe“): Der neue Lauf folgt dem Workflow der Zeile, sonst dem des abgebrochenen, und trägt als Bemerkung „Neuer Planlauf mit … laut Planliste „…“ – „…“ … war ersatzlos abgebrochen“; der abgebrochene behält das Eingang Soll seines Index (`eingangSollFest`). Die Vorschau folgt dem aktuellen Bestand (`auswertung` in `PlaeneImport.tsx`, gerechnet aus der gelesenen Tabelle und `data` – auch nach dem Speichern eines anderen Fensters, das der Store mit `flushSync` sofort zeichnet); von Hand gesetzte Haken bleiben als Abweichung von der Vorwahl (`vonHand`, je Stelle in der Vorschau). Ein Kästchen je Zeile (`.pli-kaestchen`) und eines in der Kopfzeile („Alle übernehmbaren Zeilen wählen“) entscheiden, was übernommen wird; vorgewählt sind Neues und Änderungen – nicht ein älterer Stand, keine Zeile, die den Plan entfallen nennt (`entfallen`), keine neue Zeile, die vermutlich kein Plan ist (`wenigAngaben` der Stufe `keinPlan`, siehe unten), und keine Beispielzeile der Vorlage (`beispiel`: Codierung und Titel zugleich wie eine Zeile der Vorlage, auch einer früheren, `istPlanBeispiel` in `src/bereiche/planlauf/domain/importVorlagen.ts`, außer beim Stand „neuer Index“ an einem vorhandenen Eintrag; in „Abgleich“ steht „Beispielzeile der Vorlage“, sie trägt keine Hinweise, zählt bei `gewerkDerDatei`, `auffaelligWenigAngaben` und den Wiederholungen der übrigen Zeilen nicht mit, und „Alle übernehmbaren Zeilen wählen“ nimmt sie nur, wenn die Datei nichts anderes zu übernehmen hat) –, unveränderte Zeilen und Wiederholungen einer Codierung in der Datei lassen sich nicht wählen – von mehreren Zeilen derselben Codierung gilt die mit dem höchsten Index (`geltendeZeile` über `hoechsterIndex`; lassen sich die Indizes nicht vergleichen, die erste; eine Zeile, die den Plan entfallen nennt, nur ohne andere), die Hinweise nennen sie („Codierung kommt in der Datei mehrfach vor – übernommen wird …“ bzw. „… – diese Zeile gilt (…)“, nennt eine andere den Plan entfallen, mit „, eine andere nennt den Plan entfallen“), das gesperrte Kästchen sagt „Wiederholung in der Datei – übernommen wird …“. Über der Tabelle „… Zeilen:“ mit der Zahl je Stand („neu“ – mit „, davon“ und „… ohne Plancodierung“ bzw. „… nur mit Plancodierung und Titel“ –, „ändern“, „mit neuem Index bzw. neuer Ausgabe“, „unverändert“, „doppelt in der Datei“, „mit auffällig wenig Angaben (nicht vorgewählt)“, „Beispielzeile“ bzw. „Beispielzeilen“ „der Vorlage (nicht vorgewählt)“), „Eine Zeile“ bzw. „… Zeilen“ „mit Hinweisen – bitte vor dem Übernehmen prüfen.“ (gezählt werden nur Hinweise zur Zeile selbst, nicht die Besetzung); nennt eine neue Zeile ein Eingang Soll, das kein Datum ist, und beginnt deshalb ihr eigener Planlauf oder der, den ihr Planverzeichnis mit dieser Liste beginnt, ohne Eingang Soll (`terminAbHeute`), folgt „Für neue Einträge ohne gültiges Eingang Soll gelten Termine ab heute.“; gibt es wählbare Zeilen, die die Vorschau nicht vorgewählt hat (auffällig wenig Angaben, älterer Stand, entfallen), hängt die Leiste „Eine Zeile ist nicht vorgewählt.“ bzw. „… Zeilen sind nicht vorgewählt.“ an – der Satz nennt die Vorauswahl, nicht die gesetzten Haken. Über der Tabelle stehen höchstens zwei Kästen (`Hinweiskasten`: ein `Callout` mit einer Liste): orange zuerst die Planläufe mit erledigten Schritten, die ein gewählter neuer Index abbricht, dann die Zeilen mit Hinweisen, der knappe Speicher und die fehlenden oder entfallenen Einträge, neutral die Besetzung und der vermutlich gleiche Index; die Ablagefläche ist nach dem Lesen einer Datei eine Zeile. Fehlende Einträge (`NichtMehrGefuehrtHinweis`): „In der Datei“ „fehlt“ bzw. „fehlen“ „… mit laufendem Planlauf“ („Plan“, „Pläne“, „Planverzeichnis“, „Planverzeichnisse“, gemischt „Einträge“), Codierung und Titel von höchstens fünf (`NAMEN_GRENZE`), dann „und … weitere“ (bei einem einzigen „weiterer“ bzw. „weiteres“, `undWeitere`) mit „Alle zeigen“ bzw. „Weniger zeigen“ (`aria-expanded`), „KaPlan lässt“ „ihn“, „es“ bzw. „sie“ „weiterlaufen.“ und der Weg über „Planläufe abbrechen …“; nennt die Datei sie entfallen, „Laut Liste“ „entfällt“ bzw. „entfallen“, kommt beides vor, „In der Datei fehlen oder entfallen“ mit „laut Liste entfallen“ am Eintrag; ein entfallener, dessen Zeile mit neuem Index gewählt ist, steht dort nicht – sein bisheriger Planlauf läuft nicht weiter. Welche fehlen, sagt `nichtInDerDatei` (`src/bereiche/planlauf/domain/planlisteImport.ts`): Pläne und Planverzeichnisse mit Codierung und eigenem, aktuellem, laufendem Planlauf (`aktuellerEigenerLauf`), die keine Zeile der Datei meint, gezählt je Gewerk und Anfang der Codierung (`codierungsAnfaenge`: bis vor die letzte Zahl, dann je Trenner ein Stück kürzer) und nur genannt, wenn die Datei aus der Reihe – dem längsten dieser Anfänge – mindestens doppelt so viele Einträge nennt, wie dort fehlen (`GENANNT_JE_REIHE`), oder unter einem der Anfänge mindestens achtmal so viele, sechsmal, wenn sie aus einer engeren Gruppe schon etwas nennt (`GENANNT_JE_ANFANG`) – ein solcher Anfang zählt nur, wenn die Datei darunter aus mindestens zwei Zweigen (nächstlängeren Anfängen) etwas nennt; die Regel schätzt, Büros mit derselben Codierung oder mit reinen Zahlen ohne Gewerk oder im selben trennt sie nicht; als genannt zählen auch abgewählte und doppelte Zeilen, das Planverzeichnis der Spalte „Planverzeichnis“, das Planverzeichnis eines genannten mitlaufenden Plans und Einträge mit derselben Codierung. Am Bestand ändert sich dadurch nichts. Senkrecht verbundene Zellen: `xlsxLesen` nennt die Blöcke (`GeleseneTabelle.verbunden`, nur aus .xlsx) und füllt nichts, `datenZeilen` in `importTabelle.ts` trägt den Wert der obersten Zeile in die leeren Zellen der übrigen vorhandenen Zeilen ein – nur unter der Kopfzeile, von einem Block über mehrere Spalten nur die erste, in der Planliste nie für die Plancodierung und für den Titel nur in Zeilen mit eigener Plancodierung (`gilt` in `PlaeneImport.tsx`). Ob eine Zeile auffällig wenig Angaben hat, sagen ihre eigenen Zellen (`selbstGenannt`); verbundene Werte nehmen den Verdacht nur von Zeilen, die danach Plancodierung und Titel haben – bzw. das eine, wenn die Liste das andere nicht führt (`mitVerbundenen`). Ein verbundener Index bricht an einem Eintrag, den KaPlan ohne Index führt, keinen Planlauf ab und startet keinen. Zwischenüberschriften, Summen- und Fußzeilen einer Planerliste: Welche Zeilen auffällig wenig Angaben haben, sagt `auffaelligWenigAngaben` (`src/bereiche/planlauf/domain/planlisteImport.ts`, reine Funktion über die Zahl der gefüllten Zellen je Zeile – alle Spalten der Datei, auch die keinem Feld zugeordneten –, ob die Spalte „Art“ eine bekannte Art nennt und ob Plancodierung und Titel beide gefüllt sind): eine Zeile mit einer Angabe, wenn mindestens die Hälfte der Zeilen mehr als eine hat; eine mit zwei Angaben, wenn dazu von den Zeilen mit mehr als einer Angabe mindestens die Hälfte vier oder mehr hat; keine ab drei Angaben und keine mit genannter Art. Sie liefert je Zeile eine von zwei Stufen (`WenigAngaben`) oder `null`: `nurNummerUndTitel` für eine auffällige Zeile, deren zwei Angaben genau Plancodierung und Titel sind – der Form nach ein Plan, mit dem Stand „neu“ bleibt sie vorgewählt und trägt nur den Hinweis „Nur Plancodierung und Titel – bitte prüfen, ob die Zeile ein Plan ist“ (auch eine Summenzeile, die genau in diesen beiden Spalten steht) –, sonst `keinPlan`: Eine solche Zeile mit dem Stand „neu“ ist nicht vorgewählt, bleibt aber wählbar, und trägt den Hinweis „Nur eine Angabe – vermutlich Zwischenüberschrift, Summen- oder Fußzeile; nicht vorgewählt“ bzw. „Nur zwei Angaben, deutlich weniger als in der Datei üblich – vermutlich Zwischenüberschrift, Summen- oder Fußzeile; nicht vorgewählt“; der Zellentext wird dabei nicht ausgewertet. Eine neue Zeile ohne Plancodierung (Plan oder Planverzeichnis, `codierungGeprueft`) in einer Datei, in der eine andere, nicht auffällige Zeile eine trägt, bleibt vorgewählt mit dem Hinweis „Ohne Plancodierung – beim nächsten Einlesen nur am Titel wiedererkannt“. Besetzung: Fände ein neuer Planlauf der gewählten Zeilen für Schritte keine Person (`schritteOhnePerson`), steht über der Tabelle einmal ein neutraler Hinweis (im Kasten mit dem Zeichen „i“) – „fehlt noch die Person für:“ nach „einem neuen Planlauf“ bzw. „… neuen Planläufen“, dahinter die Funktionen und „Sie können trotzdem übernehmen und die Funktionen danach im Reiter „Funktion“ besetzen.“, hat eine dieser Zeilen kein Gewerk, dazu „Ohne Gewerk findet KaPlan nur übergreifend besetzte Funktionen.“; an der Zeile steht „… ohne Person (…)“ gedämpft unter den Hinweisen (`.tertiary.small`, ohne Symbol) und zählt nicht als Hinweis. Die Vorschau zeigt zuerst nur Zeilen, die etwas ändern oder einen Hinweis haben; das Kästchen „Unveränderte Zeilen zeigen (…)“ blendet die unveränderten ohne Hinweis dazu, bleibt nichts übrig, steht dort „Keine Zeile ändert etwas.“. Die Vorschau hat keine feste Höhe (es rollt der Inhalt des Dialogs, die Tabelle nur quer, wenn sie nicht passt); ein Klick neben den Dialog schließt ihn nicht (`klickDanebenSchliesst={false}`). Die Hinweise zur Zeile stehen mit dem Symbol `warnung` unter ihrer Bezeichnung. Der Knopf heißt „… übernehmen“ (Zahl der gewählten Einträge). Jeder neue Eintrag mit eigenem Planlauf – auch ohne Codierung, ein beim Import neu angelegtes Verzeichnis und ein vorhandenes gebündeltes Verzeichnis, das noch nie einen Lauf hatte – startet ihn sofort, nach dem Workflow der Spalte „Workflow“, sonst nach dem unter „Workflow für Einträge ohne Angabe“ gewählten (`planlaufAusWorkflow` in `engine.ts`). Den genannten Workflow sucht `workflowNachName` (`src/bereiche/planlauf/components/workflowAuswahl.ts`) an der vollen Beschriftung der Auswahl („… (Projektvariante, … Schritte)“), sonst am Namen, erst unter den Projektvarianten, dann unter den übergreifenden; tragen ihn mehrere derselben Gruppe, gilt keiner. Gibt es den Namen mehrfach, zeigt die Spalte „Workflow“ der Vorschau die Beschriftung (`workflowAnzeige`). Planverzeichnis, Planpaket, Eingang Soll und Planlauf der neuen Einträge sagt für Vorschau und Übernehmen allein `importEinordnung` (`src/bereiche/planlauf/domain/planlisteImport.ts`), mit jedem Haken neu: Ein neues Planverzeichnis – eigene Zeile oder erst beim Import angelegt – übernimmt das zuerst genannte Planpaket und das früheste Eingang Soll seiner gewählten neuen Pläne, solange seine Zeile nichts Gültiges nennt (an der Zeile „Planpaket: …“ gedämpft in der Spalte „Workflow“, das Datum in der Spalte „Eingang Soll“); ein vorhandenes bleibt, wie es ist, und erhält das früheste Eingang Soll nur, wenn es keines hat und der Import seinen ersten Planlauf startet (an seiner Zeile „Eingang Soll: – → …“); ein Plan steht im Planpaket seines Verzeichnisses, ein anderes, das seine Zeile nennt, entsteht nicht. Ist der Planlauf eines vorhandenen gebündelten Verzeichnisses abgeschlossen oder ersatzlos abgebrochen (`verzeichnislaufStand` in `engine.ts`) und startet ihm keine gewählte Zeile einen neuen, bekommt ein neuer Plan einen eigenen (`verzeichnisBeendet`, mit `eigenerLauf`) – nur im Import. Nennt mindestens eine neue, vorgewählte oder gewählte Zeile (Plan oder Planverzeichnis) kein Gewerk, steht daneben „Gewerk für Einträge ohne Angabe“ (`Select` mit „– ohne Gewerk –“ und den Gewerken des Projekts; Hinweis „Gilt für …“ mit der Zahl der gewählten neuen Einträge ohne Gewerk): Es gilt für neue Einträge ohne Gewerk (`gewerkVon`) – Spalte „Gewerk“ mit „(gewählt)“, Schritte ohne Person, Eintrag, Planlauf und die dabei angelegten Pakete und Verzeichnisse –, nie für vorhandene. Vorgewählt ist das gemeinsame Gewerk der Pläne und Planverzeichnisse, die die Datei schon in KaPlan trifft (`gewerkDerDatei`; leer, wenn einer keines oder ein anderes hat oder eine neue Zeile ein anderes nennt), mit dem Hinweis „Vorgewählt ist das Gewerk der Einträge, die KaPlan aus dieser Datei schon führt.“, sonst nichts („Nach dem Gewerk findet KaPlan die zuständigen Personen.“); die Wahl gilt für das gelesene Blatt. Ein Fehler beim Übernehmen ändert nichts (`inEinerAenderung`); der Dialog bleibt offen und meldet ihn. Die Abschlussmeldung zählt, was angelegt, geändert und mit neuem Index gestartet wurde – mit „1 laufender Planlauf“ bzw. „… laufende Planläufe“ „abgebrochen“ –, mitgehende Pläne („mit geändertem Eingang Soll“), samt der gestarteten Planläufe und der ergänzten Pakete und Verzeichnisse („1 Paket bzw. Verzeichnis“ bzw. „… Pakete bzw. Verzeichnisse ergänzt“), und nennt die mit Schritten ohne Person („… davon mit Schritten ohne Person: …“; `schritteOhnePerson` über `kontaktFuerRolleUndGewerk`, ohne die Schritte des Planlaufmanagements), zuletzt die fehlenden und entfallenen Einträge („… mit laufendem Planlauf“ „fehlte“ bzw. „fehlten“ „in der Datei“, „entfällt“ bzw. „entfallen“ „laut Liste“, zusammen „fehlten in der Datei oder entfallen laut Liste“; höchstens fünf beim Namen). Die Art liest `artLesen` (Plan auch bei leerer Zelle, Planpaket bei „Paket“ oder „PP“, Planverzeichnis bei „Verzeichnis“, „PLV“, „PV“, „VZ“ oder „Plan VZ“), Daten liest `datumPruefen` (`src/shared/xlsxLesen.ts`: `unlesbar` – auch ein dreistelliges Jahr – bzw. `ungueltig` wie der 31.02.). Das Dateifeld wird nach dem Lesen geleert, sodass sich dieselbe Datei nach einer Berichtigung über „Andere Datei wählen“ noch einmal lesen lässt. Pakete und Verzeichnisse werden je Art über Codierung bzw. Kurzzeichen oder Titel gefunden – ohne Groß-/Kleinschreibung, mehrfache Leerzeichen und „.pdf“ (`codierungSchluessel`) –, auch in derselben Datei (`importBestand`, `importEinordnung`). Die Nummer eines Planverzeichnisses heißt „Codierung“ (`NUMMER_LABEL` in `types.ts`). Einträge, deren Lauf durch einen neuen Index ersetzt oder ersatzlos abgebrochen wurde, tragen einen grauen Zusatz (ersatzlos abgebrochen: nicht bei einem Plan, der im Lauf seines Verzeichnisses mitläuft); aufgeteilte bzw. wieder gebündelte Läufe zählen nicht als Abbruch. Im Dialog eines Planverzeichnisses: Haken „Pläne einzeln durch den Planlauf führen“ – frei wählbar, solange weder das Verzeichnis noch seine Pläne einen Lauf haben – und bei laufendem gebündeltem Lauf „Alle Pläne einzeln weiterführen …“ (`verzeichnisAufteilen`). Im Dialog eines mitlaufenden Plans: „Aus dem Verzeichnislauf herauslösen …“ (`planHerausloesen`; nur aus dem gespeicherten Verzeichnis, nicht aus einem eben gewählten). Haben Pläne des Verzeichnisses einen eigenen Lauf, bietet der Verzeichnis-Dialog „Pläne wieder bündeln …“: Der Dialog (`src/bereiche/planlauf/components/BuendelnDialog.tsx`) listet diese Pläne mit Haken, aktuellem Schritt und Fortschritt; die angekreuzten kehren in einen gemeinsamen Verzeichnislauf zurück (`planeBuendeln`), ihre eigenen Läufe enden mit der Abbruchart `gebuendelt`, nicht angekreuzte behalten ihren Lauf. Denselben Dialog öffnet „Im Verzeichnis bündeln …“ im Dialog eines Plans mit eigenem aktuellem Lauf – nur, solange sein (gespeichertes) Verzeichnis einen laufenden gebündelten Lauf hat (`buendelVerzeichnis` in `Plaene.tsx`) –, der Plan ist dort schon angekreuzt (`vorgewaehlt`); der Dialog des Plans nennt danach oben „Dieser Plan läuft im Planlauf des Verzeichnisses mit („…“).“. Ist der aktuelle Planlauf des Verzeichnisses abgeschlossen (`abgeschlossenerVerzeichnislauf` in `engine.ts`), fehlt „Pläne wieder bündeln …“; am Feld „Planlauf“ steht dann „Der Planlauf des Verzeichnisses ist abgeschlossen – Pläne mit eigenem Planlauf behalten ihn. Soll das Verzeichnis noch einmal durchlaufen, starten Sie „Neue Ausgabe …“; danach lassen sich diese Pläne wieder bündeln.“ (`BUENDELN_ABGESCHLOSSEN` in `BuendelnDialog.tsx`; ist der Dialog dann schon offen, steht der Satz darin und der Hauptknopf ist gesperrt, `planeBuendeln` lehnt ab). Entsteht der Verzeichnislauf aus dem Lauf eines Plans, gilt dessen Eingang Soll danach für das Verzeichnis (hat der Plan keines, behält das Verzeichnis seines); der Basisplan läuft weiter – hatte der Basisplan kein Eingang Soll und ist der erste Schritt noch offen, legt ihn `basisNachtragen` (`src/bereiche/planlauf/domain/bestand.ts`) auf das Eingang Soll des Verzeichnisses. Läuft das Verzeichnis noch, übernehmen sie dessen Stand – ein Plan, der weiter ist, wird mit „weiter als das Verzeichnis – fällt zurück“ gekennzeichnet. Ist es aufgeteilt, entsteht ein neuer Verzeichnislauf; sein Stand wird unter „Stand des Verzeichnislaufs übernehmen von“ gewählt, vorgeschlagen ist der am wenigsten weit gediehene Plan. Zur Wahl stehen nur laufende, sobald ein angekreuzter Plan noch läuft („Ein abgeschlossener Plan steht nicht zur Wahl, solange ein angekreuzter noch läuft – er fällt auf diesen Stand zurück.“); sind alle abgeschlossen, ist es auch der neue Verzeichnislauf („Alle angekreuzten Pläne sind abgeschlossen – der Verzeichnislauf ist es damit auch.“). In beiden Fällen übernimmt der Plan den Stand des Verzeichnislaufs – erledigte Schritte bleiben erledigt, Start und Termine laufen weiter (`laufUebernehmen` in `engine.ts`); der gebündelte Lauf endet beim Aufteilen mit der Abbruchart `aufgeteilt`. Ein Plan, der den Lauf seines Verzeichnisses übernimmt (Herauslösen, „Alle Pläne einzeln weiterführen …“, Löschen des Verzeichnisses), behält sein eigenes Eingang Soll, solange der erste Schritt des übernommenen Laufs im ersten Durchlauf offen ist – sein Basisplan beginnt dann an diesem Datum, ohne Posten im Terminnachweis –, sonst erhält er das Eingang Soll des Verzeichnisses, und der Basisplan läuft unverändert weiter (`herausgeloesterPlan` in `src/bereiche/planlauf/domain/bestand.ts`). Ein Plan, der schon einen eigenen Lauf hat, behält ihn beim Verschieben in ein anderes Verzeichnis. „Angekündigt“ prüft alle anstehenden Schritte. Läuft ein Plan im Lauf seines Verzeichnisses mit, nennt der Dialog zu „Eingang Soll“: „Der Plan läuft im Planlauf seines Verzeichnisses mit – maßgeblich ist das Eingang Soll des Verzeichnisses.“, solange der erste Schritt des Verzeichnislaufs offen ist (`ersterSchrittOffen` in `engine.ts`), mit dem Zusatz „Das hier eingetragene Datum gilt, wenn der Plan herausgelöst wird.“ Die Rückfrage „Plan herauslösen?“ – hier, in der Planlaufliste und im Planlauf des Verzeichnisses mit demselben Text (`herausloesenText` in `src/bereiche/planlauf/domain/bestand.ts`) – nennt ebenfalls, solange der erste Schritt offen ist, das Datum: „Sein Planlauf beginnt mit dem Eingang Soll …“, weicht es vom Verzeichnis ab, mit „aus dem Plan (im Verzeichnis: …)“ („keines“, wenn das Verzeichnis keines hat). **Mehrfachauswahl:** Kästchen-Spalte (ein Verzeichnis wählt sich samt seinen sichtbaren Plänen; Paketzeile, „Ohne Planpaket“ und Kopfzeile wählen ihren Inhalt; was Suche oder Filter ausblenden, fällt aus der Auswahl) mit Aktionsleiste (`AuswahlLeiste`, siehe 2.4) „… ausgewählt“: „Planpaket zuweisen …“ (`dokumentePaketZuweisen`, auch „– keinem Paket –“; Pläne folgen dem Paket ihres Verzeichnisses), „Neues Planpaket aus Auswahl …“ (PaketDialog mit `paketAusAuswahl`, das kein leeres Paket anlegt), „Planverzeichnis zuordnen …“ (`VerzeichnisZuordnenDialog`, Titel „Planverzeichnis zuordnen“: Auswahl „– Planverzeichnis wählen –“, die Verzeichnisse – mit „(Pläne einzeln)“ – und „– Einzelpläne (ohne Planverzeichnis) –“; je Folge ein Satz nach `verzeichnisStand` in `src/bereiche/planlauf/domain/planlisteAktionen.ts`: „… behält seinen eigenen Planlauf“ – bei einem gebündelten Verzeichnis (`verzeichnisGebuendelt`), dessen aktueller Planlauf nicht schon abgeschlossen ist (`abgeschlossenerVerzeichnislauf`), mit dem Weg zum Bündeln: „… sich danach am Verzeichnis über „Pläne wieder bündeln …““ (`buendelnText`) –, „… läuft im Planlauf des Verzeichnisses mit“, „…, sobald er startet“, ist dieser nicht mehr im Gange (`verzeichnislaufStand` in `engine.ts`) „… gehört dann zum Planlauf des Verzeichnisses, der schon abgeschlossen ist“ bzw. „… der abgebrochen ist“ (mehrere: „gehören“), „… hat danach keinen Planlauf – starten Sie ihn im Eintrag (Bearbeiten in der Planliste)“; Knopf „Zuordnen“, Store `dokumenteVerzeichnis` mit `verzeichnisZuordnen`, Meldung „… „…“ zugeordnet.“ bzw. „… ist jetzt Einzelplan.“ / „… sind jetzt Einzelpläne.“, dazu „… ohne Planlauf – zu starten im Eintrag.“), „Gewerk/Planungsphase …“ (`dokumenteAendern`, „Leer lassen = unverändert“, bei verschiedenen Werten der Auswahl im leeren Feld „unterschiedlich – bleibt“; das Feld „Gewerk“ ist `GewerkFeld` und weist auf ein im Projekt unbekanntes Gewerk hin, siehe oben beim Eintragsdialog), „Eingang Soll …“ (`EingangSollDialog`: Segmente „Datum setzen“ und „Verschieben“ – Bausteine in `src/bereiche/planlauf/components/TerminAenderung.tsx`, wie in „Soll vorgeben“ der Fristenliste –, Felder „Neues Eingang Soll“ bzw. „Verschieben um Arbeitstage“ – mit den freien Tagen des Projekts gezählt; was daran nicht geht, steht wie dort unter dem Feld (`tageFehler`); Listen „… erhält ein neues Eingang Soll:“ und „… behält sein Eingang Soll:“ mit dem Grund aus `EINGANG_SOLL_GRUND`, etwa „erster Schritt schon erledigt“ oder „Planlauf abgeschlossen“; am Planverzeichnis steht dazu „1 mitlaufender Plan übernimmt es“ bzw. „… mitlaufende Pläne übernehmen es“ (`plaeneMitEingangSoll`: mitlaufende Pläne mit seinem bisherigen Datum – sie stehen dann nicht unter „behält“, auch wenn sie mitgewählt sind; ein abweichendes oder leeres Datum bleibt); erhält auch ein herausgelöster Plan ein neues, dessen gebündeltes Verzeichnis mitgewählt ist (`mitVerzeichnisGewaehlt` in `src/bereiche/planlauf/domain/planlisteAktionen.ts`), „Aus einem gewählten Verzeichnis herausgelöst: … – auch … Eingang Soll ändert sich. Soll es bleiben, nehmen Sie … vorher aus der Auswahl.“, `HerausgeloestHinweis`; Knopf „Übernehmen“, Store `dokumenteEingangSoll` mit `eingangSollAendern`, Meldung „Eingang Soll von … auf … gesetzt – Termine neu berechnet.“ bzw. „… um … verschoben – Termine neu berechnet.“), „Neuer Index …“ (`NeuerIndexSammelDialog`: „Neuer Index je Eintrag (…)“ mit dem nächsten Index als Vorschlag – `naechsterIndex`, „Leer: kein neuer Index für diesen Eintrag.“ –; das Feld eines herausgelösten Plans, dessen gebündeltes Verzeichnis mitgewählt ist (`mitVerzeichnisGewaehlt`), beginnt leer, der nächste Index steht nur als grauer Platzhalter „z.B. …“, darunter „Aus … herausgelöst – Index und Planlauf bleiben, solange Sie hier nichts eintragen.“; je mitlaufendem Plan eines gewählten gebündelten Verzeichnisses „Neuer Index“ (Vorschlag: sein bisheriger Index, leer bleibt er – auch wenn der Plan mit ausgewählt ist –; `plaene` an `neuerIndexStarten`; herausgelöste Pläne außerhalb der Auswahl nennt „Mit eigenem Planlauf herausgelöst: … – ihren neuen Index erfassen Sie einzeln.“), „Eingang Soll der neuen Planläufe“ und „Grund des Abbruchs“ bzw. „Anlass der Änderung“; Knopf „… Planläufe starten“ bzw. „Neuen Planlauf starten“; je Eintrag `neuerIndexStarten` mit denselben Schritten, für die ganze Auswahl in einer Änderung (`inEinerAenderung`), Meldung „… mit neuem Index – je ein neuer Planlauf gestartet.“, mit Verzeichnissen „… mit neuem Index bzw. neuer Ausgabe – …“, bei neuen Indizes der Pläne ergänzt um „– … Pläne mit neuem Index“), „Workflow ändern …“ (`WorkflowAendernDialog`: „Workflow“ aus `workflowOptionen`, darunter erst „Laufende Planläufe der Auswahl:“, nach der Wahl „… beginnt neu:“ bzw. „… beginnen neu:“ mit den Planläufen, die wechseln – heißt der bisherige Workflow wie der gewählte, mit „(Projektvariante)“, „(übergreifend)“ oder „(gelöscht)“ –, und wer schon mit ihm läuft (`nachWorkflow` in `src/bereiche/planlauf/domain/planlisteAktionen.ts`, nach der Kennung): „… laufen schon mit diesem Workflow – sie bleiben, wie sie sind.“ mit dem Kästchen „Auch diese neu starten“ bzw. „Auch diesen neu starten“ und „Zum Beispiel, um eine geänderte Fassung des Workflows zu übernehmen.“ – aus, nach jedem Wechsel des Workflows wieder; laufen alle schon mit ihm, ist „Neu starten“ gesperrt; „Aus einem gewählten Verzeichnis herausgelöst: … – auch sein eigener Planlauf beginnt neu. Soll er weiterlaufen, nehmen Sie … vorher aus der Auswahl.“; „Erledigte Schritte übernehmen“, „Grund“; Start und Eingang Soll der Einträge bleiben – liegt das Eingang Soll in der Vergangenheit, sagt der Dialog „Bei 1 Eintrag liegt das Eingang Soll in der Vergangenheit – der erste Schritt wäre sofort überfällig.“ bzw. „Bei … Einträgen …“; der Hinweis oben endet mit „Verzug aus dem bisherigen Lauf steht danach am ersten offenen Schritt; im Terminnachweis ordnen Sie ihn mit „Zuordnen …“ der richtigen Seite zu.“, `VERZUG_NACH_NEUSTART`; Knopf „… Planläufe neu starten“ bzw. „Neu starten“; je Planlauf, der neu beginnt, `planlaufNeuStarten`, ebenfalls in einer Änderung, Meldung „… mit Workflow „…“ neu gestartet – … erledigte Schritte übernommen.“), „Planläufe abbrechen …“ (`LaeufeAbbrechenDialog`, Titel „Planläufe abbrechen“, Unterzeile „… Einträge ausgewählt“: bricht die laufenden aktuellen eigenen Planläufe der Auswahl ersatzlos ab, wie „Planlauf abbrechen“ im Planlauf, mit einem Grund für alle in einem `mutate` – Store `laeufeAbbrechen`; Hinweis „Die Planläufe enden ersatzlos – die Einträge werden nicht weiterverfolgt. Die Läufe bleiben im Reiter „Planläufe“ ausgegraut sichtbar; in Übersicht und Fristen erscheinen sie nicht mehr.“ bzw. „Der Planlauf endet ersatzlos – der Eintrag wird nicht weiterverfolgt. Der Lauf bleibt im Reiter „Planläufe“ ausgegraut sichtbar; in Übersicht und Fristen erscheint er nicht mehr.“, Liste der Läufe, „Aus einem gewählten Verzeichnis herausgelöst: … – auch sein eigener Planlauf endet. Soll er weiterlaufen, nehmen Sie … vorher aus der Auswahl.“, Feld „Grund des Abbruchs“ mit „Pflicht – steht an jedem Planlauf und in der Langfassung des Exports“, Platzhalter „z.B. Planpaket entfällt, Leistung neu beauftragt“; darunter je nach Auswahl „Keiner der gewählten Einträge hat einen laufenden eigenen Planlauf.“, „… mit abgeschlossenem Planlauf.“, „… im Planlauf … Verzeichnisses mit – maßgeblich ist dessen Planlauf.“, „… ohne eigenen aktuellen Planlauf.“; Knopf „… abbrechen“ bzw. „Planlauf abbrechen“; Meldungen „Bitte einen Grund angeben.“ und „… abgebrochen – sie bleiben in der Projektansicht sichtbar.“ bzw. „… abgebrochen – er bleibt in der Projektansicht sichtbar.“), „Löschen …“ (`dokumenteLoeschen`; die Rückfrage nennt Verzeichnisse mit oder ohne ihre Pläne, die Zahl der Planläufe samt denen mit Ist-Daten bzw. Protokoll – `hatNachweisdaten` – und die künftigen Einzelpläne, mit „Sicherung vorher herunterladen“; beim einzelnen Eintrag hat ein laufender Lauf mit Ist-Daten bzw. Protokoll dazu „Stattdessen ersatzlos abbrechen …“, das den Abbruchdialog öffnet) – Dialoge in `src/bereiche/planlauf/components/PlanlisteAktionen.tsx`. Auch „Hinzufügen“ und „Entfernen“ im Paketdialog laufen über `dokumentePaketZuweisen`. Wechselt durch „Gewerk/Planungsphase …“, „Planverzeichnis zuordnen …“, „Neuer Index …“ oder „Workflow ändern …“, wer offene Schritte hat, endet die Meldung mit „… offene Schritte jetzt bei …, … ohne Person“ (`mitZustaendigkeitsText`; für neue Läufe `zustaendigkeitNeuerLaeufe`, das die Schritte mit `besetzteSchritte` besetzt). |
| `rollen` | Funktion (`src/bereiche/planlauf/pages/projekt/RollenFunktionen.tsx`) | Solange offene Schritte laufender Planläufe keine zuständige Person haben, oben die Karte „Lücken der Zuständigkeit“ (`LueckenKarte`; `zustaendigkeitsLuecken` und `schritteOhneZustaendige` in `src/bereiche/planlauf/domain/besetzung.ts` – offene Schritte aktueller Läufe, für die `kontaktFuerRolleUndGewerk` niemanden liefert, ohne von Hand übernommene und ohne die der eigenen Person nach `anEigenePerson`): je Funktion · Gewerk (`lueckeName`) Planläufe, offene Schritte und „davon … anstehender“ bzw. „anstehende“, die Namen der Planläufe und „Besetzen …“ (`BesetzungsDialog` der Funktion aus `rolleFuerSchritt`; ist es die übergreifende: „Besetzt wird die übergreifende Funktion – sie gilt in allen Gewerken.“) bzw. „Funktion anlegen …“ („Das Projekt führt die Funktion „…“ weder für … noch übergreifend.“, ohne Gewerk „Das Projekt führt keine übergreifende Funktion „…“.“ – Dialog „Neue Funktion“ mit Bezeichnung und Gewerk vorbelegt, danach die Besetzung der neuen Funktion); haben die Einträge kein Gewerk und führt das Projekt die Funktion nur in Gewerken (`gewerkFehlt`), statt dessen „Zur Planliste“ (`gotoTab('plaene')`) mit „Diese Einträge haben kein Gewerk. Kreuzen Sie sie“ bzw. „Dieser Eintrag hat kein Gewerk. Kreuzen Sie ihn“ „in der Planliste an und tragen Sie es über „Gewerk/Planungsphase …“ nach – dann gilt die Besetzung des Gewerks.“; Schritte ohne Funktion: „Die Funktion wird im Planlauf unter „Schritt anpassen“ gewählt.“ Verschwindet eine Zeile, bleibt der Fokus in der Seite (`fokusInListeHalten`, nächster Knopf `.pl-luecke-knopf`, sonst die Überschrift „Besetzte Funktionen“). Zeigt die besetzten Funktionen des Projekts (Karte „Besetzte Funktionen“ bzw. der Name der Art), nach der Art der Funktion gegliedert wie `#/planlauf/rollen`: Reiter „Alle“ und je Art, in der eine Funktion besetzt ist (`ArtReiter`), unter „Alle“ Gruppenzeilen, Suche („Funktion, Person, Firma …“) und Filter nach den Gewerken, in denen eine Funktion besetzt ist (`GewerkFilter`); das Gewerk steht als Abzeichen an der Funktion. Hauptknopf „Person hinzufügen“: Der Dialog (`BesetzungsDialog`, Titel „Person hinzufügen“) wählt die Funktion aus allen Funktionen des Projekts und die Person: „– neue Person erfassen –“ oder eine des Projekts, die die Funktion zusätzlich bekommt. Die Funktion steht in einem Feld mit Suche (`FunktionsAuswahl` in `src/bereiche/planlauf/components/FunktionsAuswahl.tsx`: Eingabefeld mit Rolle „combobox“, darunter eine Liste mit Rolle „listbox“ im Portal; leer steht „– ohne Funktion –“ in Schriftfarbe, Klasse `vorschlag`): Hinweis „Zum Suchen tippen – nach Bezeichnung, Gewerk, Kürzel oder Person. „in Workflows genannt“: Ein Workflow oder Planlauf des Projekts nennt diese Bezeichnung. Kann auch offen bleiben.“; gesucht wird mit allen Wörtern über Bezeichnung, Gewerk, Art, Kürzel, Person und die gleichbedeutenden Bezeichnungen des Funktionskatalogs (`FUNKTIONS_SYNONYME` in `src/gemeinsam/funktionskatalog.ts` – „Prüfsachverständiger“ findet „Planprüfer“). Die Liste ist nach Art gegliedert (Gruppenzeile je Art), zeigt das Gewerk als Abzeichen (`GewerkAbzeichen`), die Person der Funktion und das Kennzeichen „in Workflows genannt“ (Symbol `kette`; Bezeichnungen, die ein Workflow – übergreifend oder des Projekts – oder ein Planlauf des Projekts nennt); oben „– ohne Funktion –“ (nur ohne Suche), am Ende „+ Neue Funktion anlegen …“; ohne Treffer „Keine Funktion gefunden“. Pfeiltasten öffnen und wandern, die Eingabetaste wählt, Escape schließt nur die Liste (`preventDefault`, `Modal` lässt den Dialog dann offen), Tab schließt sie. Ein Klick neben den Dialog schließt ihn nicht (`klickDanebenSchliesst={false}`), die Eingabetaste in Vorname, Nachname, Firma, OE, E-Mail, Telefon, Mobil und den beiden SharePoint-Links speichert (`beiEnter`), und „Speichern und weitere Person“ (nur in „Person hinzufügen“) speichert und lässt den Dialog mit leerem Formular offen, der Fokus geht in das Feld der Funktion. Leerzustände: „Noch keine Funktion besetzt“ (mit „Person hinzufügen“), „Keine Funktion besetzt“, bei einer Suche „Keine Funktion gefunden“. Unbesetzte Funktionen stehen im Projekt nur in dieser Auswahl – an der unbesetzten Funktion eines Gewerks mit „es gilt die übergreifende Funktion: …“, wenn die übergreifende gleichen Namens besetzt ist, an einer besetzten mit „besetzt: …“ (je als zweite Zeile). Je Zeile der Stift „Funktion bearbeiten“; der Dialog (`FunktionsMaske` in `src/bereiche/planlauf/components/FunktionsFelder.tsx`) bietet dort „Funktion löschen“ (Rückfrage „Funktion löschen?“, `FunktionLoeschenFrage`: „… füllt sie aus“ mit der Zahl der offenen Schritte laufender Planläufe, die danach niemanden haben bzw. an jemanden gehen – „… danach niemanden“, „… an …“, stehen welche davon an, mit „… davon … gerade an“ bzw. „er steht gerade an“; gehen sie an Verschiedene, „… wechseln die Person“ mit der Zahl je Person –, sonst „Kein offener Schritt eines laufenden Planlaufs wechselt dadurch die Person.“, und „Soll nur die Person wechseln oder ausscheiden, öffnen Sie stattdessen die Zeile der Funktion: Dort wählen Sie eine andere Person oder „Besetzung aufheben“.“; an einer unbesetzten „Niemand füllt sie aus; Prozessschritte mit dieser Funktion bleiben bestehen.“; gerechnet an der Probe mit `loeschWechsel`, solange die Rückfrage offen ist; Kurzmeldung „Funktion gelöscht.“, gehen Schritte weg, mit deren Zahl aus `mitZustaendigkeitsText`). Ein Gewerk entsteht im Funktionsdialog über den Knopf „Gewerk“; gelöscht wird es unter `#/planlauf/rollen`. Je Funktion die Besetzung mit einer Person samt Adressdaten und den Feldern „SharePoint-Link Eingang“ und „SharePoint-Link Ausgang“ (`sharepointEingang`, `sharepointAusgang` an `Contact`; in der Liste als kleine Links „SharePoint Eingang“ / „SharePoint Ausgang“): Funktion anlegen, bearbeiten, löschen – eine Bezeichnung, die das Gewerk im Projekt schon führt, weist der Dialog ab („Die Funktion „…“ gibt es bereits.“, Vergleich über `funktionsSchluessel`, nur wenn sich Bezeichnung oder Gewerk ändern), gespeichert wird sie ohne Leerzeichen am Rand; eine Umbenennung zieht die Schritte der Planläufe des Projekts, für die genau diese Funktion gilt, samt ihren E-Mail-Regeln mit, die Workflows des Projekts dann, wenn im Projekt keine Funktion mehr die alte Bezeichnung trägt (`funktionAendern` in `src/bereiche/planlauf/domain/bestand.ts`; welche Läufe, entscheidet `rolleFuerSchritt` in `engine.ts` – bei einem gleichzeitigen Gewerkwechsel nur die, für die die Funktion weiter gilt; führt das Projekt die neue Bezeichnung im Gewerk eines Laufs schon, ziehen dessen Schritte mit und gehen an die Funktion des Gewerks); die projektübergreifenden Workflows ziehen nicht mit – nennen Workflows, aus denen das Projekt Planläufe startet (übergreifende und eigene), die alte Bezeichnung weiter, ohne dass das Projekt dafür noch eine Funktion hat (`workflowsMitAlterBezeichnung` in `bestand.ts`, `updateRole` im Store liefert ihre Zahl), lautet die Kurzmeldung „Funktion gespeichert – … weiter „…“; neue Planläufe daraus haben für diese Schritte keine zuständige Person.“ (in der Lücke „1 Workflow nennt“ bzw. die Zahl mit „Workflows nennen“), sonst „Funktion gespeichert.“; ein Gewerkwechsel zieht das Gewerk an den Zuordnungen der Personen mit; Besetzung setzen, wechseln, aufheben – von der Funktion aus (Klick auf die Zeile: Person übernehmen oder neu erfassen, „Besetzung aufheben“) oder über „Person hinzufügen“ (Funktion und Person wählen; die Funktion kann offen bleiben). „Besetzung aufheben“ fragt vorher „Zuständigkeit wechselt“ (`WechselFrage`, siehe unten; an „niemanden“, wenn auch die übergreifende Funktion niemand ausfüllt), sobald die Person dadurch offene Schritte laufender Planläufe verliert (`besetzungsWechsel`), mit dem Knopf „Besetzung aufheben“; aufgehoben wird in einem `mutate` (`besetzungAufheben` in `src/bereiche/planlauf/domain/besetzung.ts`, mit dem Haken samt `anstehendeBehalten`). Kurzmeldung „Besetzung aufgehoben – die Person bleibt im Projekt.“, bei Schritten ergänzt um „… abgegeben“ bzw. „Kein offener Schritt abgegeben“ und die bei der Person bleibenden. Die Regeln der Besetzung stehen als reine Funktionen in `src/bereiche/planlauf/domain/besetzung.ts` (Store: `funktionBesetzen`, `personErsetzen`, `besetzungAufheben` – je ein `mutate`). Wird eine Person neu erfasst, die das Projekt schon führt (`vorhandenePerson`: gleiche E-Mail, ohne E-Mail gleicher Vor- und Nachname), fragt der Dialog „Person schon im Projekt“ (`PersonSchonImProjekt`: „… ist schon im Projekt (gleiche E-Mail …) – Funktion „…“ dieser Person zusätzlich zuweisen?“ bzw. „gleicher Name“, dazu „Was bei der Person schon steht, bleibt; leere Felder werden aus Ihren Angaben ergänzt.“; Knöpfe „Zurück“, „Trotzdem neu anlegen“ und „Funktion zuweisen“ bzw. „Vorhandene Person verwenden“; ergänzt werden nur leere Felder, `leereErgaenzen`). Hinweis unter der gewählten Person: „Geänderte Angaben gelten für diese Person überall, wo sie geführt wird. Übernimmt jemand anderes, hier die Person wählen oder „– neue Person erfassen –“.“, ohne gewählte Person „Eine Person aus dem Projekt wählen – oder unten eine neue erfassen.“ Überschreibt die Besetzung einer Funktion Vorname, Nachname oder E-Mail der gewählten Person (`identitaetGeaendert` – ein leeres Feld zu füllen oder nur die Groß- und Kleinschreibung zu ändern, zählt nicht; von den Personen ohne Funktion aus wird nicht gefragt), fragt „Name oder E-Mail geändert“ (`AngabenFrage`) nach: „Angaben berichtigen“ (Kurzmeldung „Angaben von … berichtigt.“) oder „Neue Person anlegen“ (die bisherige bleibt mit ihren Angaben im Projekt). Was die neue Person bekommt, regelt `angabenFuerNeuePerson` (`src/bereiche/planlauf/domain/besetzung.ts`, Zuordnung der Felder in `ANGABE_GEHOERT`): nur Vorname, Nachname, E-Mail und jedes geänderte Feld; alles Unveränderte bleibt leer – auch Firma, OE, Anschrift und SharePoint-Links, selbst bei gleicher Firma. Die Rückfrage sagt „Die neue Person bekommt nur Name, E-Mail und was Sie im Formular geändert haben“ und hängt die gefüllten Felder an, die entfallen („– nicht übernommen …“ mit „wird“ bzw. „werden“, den Feldern und „von“ samt bisheriger Person; ohne solche Felder endet der Satz dort). Ist die E-Mail-Adresse unverändert (ohne Groß- und Kleinschreibung), steht darunter der Hinweis „Beide Personen hätten dieselbe E-Mail-Adresse (…). Anlegen geht trotzdem – etwa für ein gemeinsames Postfach.“ Danach zählt die abgelöste Person in „Person schon im Projekt“ nicht mit (`vorhandenePerson` mit `ausser`), und eine vorhandene Person ergänzt `leereErgaenzen` nur mit dem Eingegebenen (`eingegeben`), nicht mit Angaben der bisherigen. Gibt die Änderung offene Schritte laufender Planläufe an eine andere Person (`besetzungsWechsel`, gerechnet mit `zustaendigkeitenNachziehen`), fragt „Zuständigkeit wechselt“ (`WechselFrage`) mit der Zahl der offenen Schritte, der Planläufe und der gerade anstehenden, den Schritten als Liste – je Zeile Planlauf und Schritt (anstehende mit „(steht an)“; die ersten acht, `WECHSEL_GENANNT`, dann „und … weitere“) und dem Haken „Anstehende Schritte bei … lassen“ (`anstehendeBehalten` setzt `contactManuell` an den anstehenden; das Änderungsprotokoll schreibt „Zuständig für „…“ bleibt von Hand: …“, `src/bereiche/planlauf/domain/protokoll.ts`); Knopf „Besetzung wechseln“; Kurzmeldung „… besetzt: …“ mit „(bisher …)“ und der Zahl der übergebenen und der bleibenden Schritte (bleiben alle bei der bisherigen Person: „Kein offener Schritt übergeben“). „Person ersetzen“ im Fuß der Besetzung einer besetzten Funktion (`PersonErsetzenDialog`, Titel „Person ersetzen“, Unterzeile „… scheidet aus – eine andere Person übernimmt alle Funktionen“): nennt die Funktionen der Person, Feld „Übernimmt“ (eine Person des Projekts – „Die Person behält ihre Funktionen und bekommt diese dazu.“ – oder eine neu erfasste, geprüft wie oben: „dieser Person die Funktionen übergeben?“, Knopf „Vorhandene Person übernimmt“), Hinweis mit den wechselnden Schritten und demselben Haken bzw. „Kein offener Schritt eines laufenden Planlaufs wechselt dadurch die Person.“; „Funktionen übergeben“ gibt alle Zuordnungen weiter, die ausscheidende Person bleibt ohne Funktion im Projekt (Kurzmeldung endet mit „steht jetzt unter „Personen ohne Funktion“.“). Suche über Funktion, Person und Firma – ohne Treffer „Keine Funktion gefunden“ mit „Für diese Suche gibt es keinen Treffer.“ und ohne Knopf zum Anlegen; die Werkzeugzeile über der Liste bricht bei schmaler Breite um (`.pl-werkzeug` in `src/bereiche/planlauf/components/funktionen.css`); in der Besetzung von der Person aus ist die Auswahl der Funktion nach Art gruppiert; Personen ohne Funktion in einer eigenen Liste, je Zeile bearbeiten und löschen (Rückfrage „Person löschen?“, `PersonLoeschenFrage` – dieselbe aus dem Besetzungsdialog der Person –: „… wird aus diesem Projekt entfernt.“, dann wie bei der Funktion, wie viele offene Schritte an wen gehen oder niemanden haben, mit „Für diese Schritte gilt danach wieder die Besetzung ihrer Funktion.“; Kurzmeldung „Person gelöscht.“, ebenso mit der Zahl; `kontaktLoeschen` in `bestand.ts` nimmt an offenen Schritten Person und „von Hand“ zurück); das Planlaufmanagement wird nicht angezeigt (immer die angemeldete Person); Excel-Import (`RollenImport.tsx`), der fehlende Gewerke und Funktionen anlegt – eine neue Funktion in der Art aus der optionalen Spalte „Art“ (Kurzzeichen oder Name, `artAusText` in `src/gemeinsam/funktionskatalog.ts`), ohne Angabe in der des Funktionskatalogs (`artVon`); eine vorhandene Funktion behält ihre Art (Hinweis „Art bleibt „…“ – die Angabe „…“ gilt nur für neue Funktionen“); eine frühere Bezeichnung (`umbenannt` in `src/gemeinsam/funktionskatalog.ts`) meint die heutige Funktion, solange das Projekt die frühere nicht selbst führt (Hinweis „„…“ heißt jetzt „…““); erkannt wird eine Funktion außerdem – in dieser Reihenfolge, `funktionErkennen` in `src/bereiche/planlauf/domain/funktionErkennen.ts` – über eine gleichbedeutende Bezeichnung (`FUNKTIONS_SYNONYME` und `synonymVon` in `src/gemeinsam/funktionskatalog.ts`: „Prüfsachverständiger“, „Prüfsachverständige“ und „PSV“ meinen „Planprüfer“, „BVB“, „Bauvorlageberechtigte“ und „Bauvorlagenberechtigter“ meinen „Bauvorlageberechtigter“; Hinweis „„…“ gilt als „…““), über die volle Bezeichnung mit Gewerk („Planprüfer TK“, auch mit Klammern oder Gedankenstrich; nennt die Zeile ein Gewerk, muss es dasselbe sein; nicht, wenn der Text selbst das Kürzel mehrerer Funktionen ist, etwa „PSV OLA“; ohne Gewerk Hinweis „„…“ erkannt als „…“ im Gewerk …“) und über ein eindeutiges Kürzel (mit Gewerk der Zeile auch ohne Gewerkzusatz, `kuerzelOhneGewerk`; Hinweis „Kürzel „…“ erkannt als „…““; tragen es mehrere Funktionen, gilt ohne Gewerk die eine übergreifende darunter, sonst keine – Hinweis „„…“ ist das Kürzel mehrerer Funktionen“). Legte eine Zeile danach eine Funktion an, die kein Workflow und kein Planlauf des Projekts nennt (`inSchrittenGenannt` in `src/bereiche/planlauf/components/FunktionsListe.tsx`), warnt die Vorschau in Orange („kein Workflow nennt „…“ – meinten Sie „…“?“, `vorschlagText`; Vorschläge aus `aehnlicheFunktionen`: ohne Gewerk der Zeile zählt das im Text genannte, `gewerkImText` in `src/bereiche/planlauf/domain/gewerkNamen.ts` – Kürzel oder ausgeschriebener Name als ganzes Wort, bei mehreren keines; „Planer LST“ schlägt „Fachplaner LST“ vor –, ebenso der ausgeschriebene Name in der Zelle „Gewerk“; passt dieselbe Bezeichnung in mehreren Gewerken und ist keines zu erkennen, lautet der Hinweis „meinten Sie „…“? Bitte das Gewerk in der Spalte „Funktion“ wählen“; `funktionErkennen` wertet das nicht) und bietet in der Spalte „Funktion“ eine Wahl – ein Feld mit Suche (`FunktionsAuswahl` mit `feste` und `vorschlaege`, Beschriftung „Funktion für …“): „Neue Funktion anlegen“ (Vorgabe), „Ohne Funktion – nur die Person hinterlegen“, die Gruppe „Meinten Sie …“ und alle Funktionen des Projekts nach Art – gewählt, lautet der Hinweis „„…“ übernommen als „…““; der Hinweis über der Vorschau ergänzt „Eine Zeile legt“ bzw. „… Zeilen legen eine Funktion an, die kein Workflow nennt – Schritte fänden diese Personen nicht. Ist eine vorhandene Funktion gemeint, wählen Sie sie in der Spalte „Funktion“.“, die Kurzmeldung „1 Funktion“ bzw. „… Funktionen angelegt – … davon nennt kein Workflow“. Was in dieser Spalte von Hand gewählt ist, merkt sich das Projekt beim Übernehmen in `Project.importSpalten.funktionsWahl` (`wahlMerken` in `RollenImport.tsx`): Funktion und Gewerk, wie die Liste sie nennt → Bezeichnung und Gewerk der gewählten Funktion, beides als `funktionsSchluessel`; leer = ohne Funktion. Der nächste Import wählt es vor (`Zeile.vorwahl`), solange das Projekt die genannte Funktion nicht führt, die gewählte aber schon – nach Umbenennen, Löschen oder Gewerkwechsel der gewählten fragt er wieder. Wählen Zeilen mit derselben Angabe Verschiedenes oder gilt wieder „Neue Funktion anlegen“, entfällt der Eintrag; „Abbrechen“ merkt nichts. Nennt eine Zeile mit Funktion ein Gewerk, das es noch nicht gibt, steht in jeder solchen Zeile „Gewerk „…“ unbekannt – wird für alle Projekte angelegt“, dazu dieselbe Wahl (etwa „Planprüfer“ im Gewerk OLA statt „Oberleitung“), und der Hinweis über der Vorschau ergänzt „Eine Zeile nennt“ bzw. „… Zeilen nennen ein Gewerk, das es noch nicht gibt – es entstünde für alle Projekte. Ist ein vorhandenes gemeint, wählen Sie die Funktion dieses Gewerks in der Spalte „Funktion“.“; ein Gewerk entsteht nur für eine Zeile mit Funktion. Weitere Zählungen schreiben Einzahl und Mehrzahl aus („Eine Zeile mit Hinweis – sie wird“ bzw. „… Zeilen mit Hinweisen – sie werden trotzdem übernommen.“, „1 Gewerk“, „1 Person“, Knopf „1 Zeile übernehmen“ bzw. „… Zeilen übernehmen“); der Import der Projektsteuerung erkennt Funktionen weiter mit `funktionSuchen`; die optionale Spalte „Seite“ setzt die Seite für den Verzug, die Spalten „SharePoint Eingang“ und „SharePoint Ausgang“ (`ROLLEN_SPALTEN` in `src/bereiche/planlauf/domain/importVorlagen.ts`) die Links. Ein senkrecht verbundener Wert gilt für jede Zeile seines Blocks (`datenZeilen` wie im Planlisten-Import); ein verbundener Name ist eine Person mit den Funktionen dieser Zeilen und den Personenangaben der obersten – eine weitere Zeile, die weder Funktion noch Gewerk selbst nennt, entfällt (`zeilenDerListe`). Vorhandene Personen werden aktualisiert, eine leere Zelle oder fehlende Spalte lässt ihre Angaben stehen (`ausgefuellt` in `RollenImport.tsx`; Hinweis im Dialog: „Personen, die es im Projekt schon gibt, werden aktualisiert; leere Zellen lassen ihre vorhandenen Angaben stehen, und eine vorhandene Anschrift wird nur ersetzt, wenn die Zeile Straße und Ort nennt (oder die ganze Anschrift in einer Spalte …).“), mehrere Zeilen derselben Person ergänzen einander. Eine Person erkennt der Import an ihrer E-Mail; fehlt die E-Mail in der Zeile oder bei der bekannten Person, entscheidet der Name, wenn er genau eine Person trifft – im Projekt wie unter den übrigen Zeilen der Datei (`personenZuordnen`; die Zeilen mit E-Mail werden zuerst bekannt gemacht, das Ergebnis hängt nicht von der Reihenfolge der Zeilen ab); trifft er mehrere, entsteht eine neue Person mit dem Hinweis „Name mehrfach im Projekt oder in der Datei – ohne E-Mail nicht zuzuordnen, die Person wird neu angelegt“. Eine E-Mail mehrerer Personen: Stehen unter ihr in der Datei oder im Projekt verschiedene Namen (`verschiedene`), entscheidet auch dort der Name (`unterGeteilter`) – wer genauso heißt, sonst die eine Person, die der Name kürzer oder voller nennt. Kurzform (`istKurzform`) ist allein der bloße Nachname, dessen Anrede nicht widerspricht („Weber“ für Thomas Weber), der Name mit abgekürzten Vornamen („T. Weber“), dieselben Wörter in anderer Reihenfolge („Weber Thomas“) und ein einzelner Buchstabe mehr („Thomas M. Weber“); Titel und Zusätze in Klammern zählen nicht, „Krüger“ gilt wie „Krueger“. Alles andere („Peter“ und „Hans-Peter Sommer“, eine Zelle mit mehreren Personen nach `MEHRERE_PERSONEN` wie „Brandt / Falk“) und eine Kurzform, die mehrere meinen könnte (`istMoeglich`), ergibt eine weitere Person; nennt die Datei „Herr Lang“ und „Frau Lang“, sind es zwei – auch neben einem Otto Lang ohne Anrede (`strittig`). Mit zählt, wen die Datei ohne E-Mail nennt und das Projekt unter dieser führt. Jede Zeile, deren Person eine solche E-Mail hat, trägt den Hinweis „E-Mail bei mehreren Personen – sie werden getrennt geführt“. Steht unter der E-Mail nur ein Name und führt das Projekt sie bei einer Person, ist es diese, auch wenn sie anders heißt. Nennt die Zeile eine andere Firma als die vorhandene Person (ohne Groß-/Kleinschreibung und ohne Unterschiede im Leerraum) oder eine frühere Zeile zu ihr, steht „Firma ändert sich: „…“ → „…““; übernommen wird die der Zeile. Führt die Liste eine Person des Projekts unter einer neuen E-Mail (`neueAdressen`), bleibt sie dieselbe, und die Zeile trägt „E-Mail ändert sich: „…“ → „…““ (bei mehreren Zeilen der Person die erste, die es ändert) – wenn im Projekt niemand sonst ihren vollen Namen mit ausgeschriebenem Vornamen trägt, die Anrede nicht widerspricht, die Liste bei dem Namen genau eine Adresse nennt (mit „@“) und die bisherige nicht mehr, auch nicht in einer Kurzform, und eine ihrer Zeilen eine Funktion, die sie heute ausfüllt, ihre Mobilnummer (Ziffern ohne Landesvorwahl) oder ihre Firma nennt; der eigene Kontakt ist ausgenommen. Sonst ist eine andere E-Mail eine andere Person. Hat die Liste keine Spalte „Vorname“ (`roh.namen`), trennt der Import die Namen in Anrede, Vor- und Nachname (`nameTrennen` in `src/bereiche/planlauf/domain/personenName.ts`; Titel zum Vornamen; heißt die Spalte „Nachname“, nur am Komma; Firmen, Stellen, Zusätze und mehrere Personen in einer Zelle, soweit erkennbar – „Herr Kern, Frau Lenz“, nicht „Kern, Lenz“ –, bleiben ganz im Nachnamen); über der Vorschau steht – sobald ein Vorname abgetrennt ist – „Die Spalte „…“ enthält Vor- und Nachnamen – KaPlan trennt sie“, dazu „, zum Beispiel „…“ in … | …“, wenn eine Person danach mit diesem Vor- und Nachnamen in der Vorschau steht (sonst ohne Beispiel), und „In der Vorschau steht der Nachname fett; was sich nicht sicher trennen lässt, bleibt ganz im Nachnamen.“ Dann zählt beim Erkennen der Name ohne Anrede und Titel (`namenSchluessel`), „Herr“ und „Frau“ bleiben zwei Personen (`anredeWiderspricht`), und von mehreren gilt zuerst, wer genauso heißt. Eine vorhandene Person behält ihren Namen, solange die Zeile denselben nennt – mit Titel, abgekürzt, nur mit dem Nachnamen (`nameAbgleichen`); Hinweise der Zeile: „Name ändert sich: … → …“, „Name bleibt „…“ – „…“ lässt sich nicht sicher trennen“ und „Name stand bisher ganz im Feld „Nachname“ – er wird jetzt getrennt“; der eigene Kontakt behält seinen ohne Hinweis. Mit Spalte „Vorname“ gilt, was die Zeile ausfüllt: Nennt sie keinen Vornamen und stimmt ihr voller Name mit dem der erkannten Person überein, bleibt deren Aufteilung in Vor- und Nachname stehen; heißt eine vorhandene Person danach anders, steht auch hier „Name ändert sich: … → …“. Zeilen ohne Namen entfallen vor der Auswertung, ebenso die erfundenen Personen der Vorlage (Name und E-Mail zugleich, `istFunktionsBeispiel` in `src/bereiche/planlauf/domain/importVorlagen.ts`): „Eine Beispielzeile der Vorlage wird nicht übernommen.“ bzw. „… Beispielzeilen der Vorlage werden nicht übernommen.“ unter der Zeile der Überschriften, führt die Datei nur sie, die Meldung „Die Datei enthält nur die Beispielzeilen der Vorlage.“ Das Gewerk gilt in der Schreibweise der Gewerkeliste bzw. seiner ersten Nennung in der Datei („kib“ ist „KIB“ – keine zweite Funktion). Nennt eine Zeile kein Gewerk und führt das Projekt die Bezeichnung je Gewerk oder gar nicht, sagt die Vorschau „ohne Gewerk – „…“ wird als übergreifende Funktion übernommen (gilt in jedem Gewerk ohne eigene Besetzung)“ – nicht bei „Übergreifend“ in der Zelle, einer in der Vorschau gewählten oder einer nur übergreifend geführten Funktion. Blatt (Feld „Tabellenblatt“; vorgewählt das erste Blatt, dessen Kopfzeile an der Spalte für den Namen erkannt ist – `PFLICHT`: `nachname`), Kopfzeile (eine nur vermutete wird erst gelesen, wenn „Zuordnung übernehmen“ sie bestätigt; bis dahin die Meldung „Die Spalte „Name“ wurde nicht gefunden. …“ bzw. „Die Spaltenüberschriften sind nicht sicher erkannt. …“), nicht erkannte Spalten und „Spalten zuordnen …“ wie im Planlisten-Import (2.2 `plaene`; gemerkt beim Übernehmen in `Project.importSpalten.funktionen`, Pflichtfeld „Ordnen Sie „Name (Nachname)“ einer Spalte zu.“); erkannt werden auch „Firma / Büro“ und die ganze Anschrift in einer Spalte „Anschrift“ oder „Adresse“ (Feld „Anschrift (ganz)“; sie gilt, wenn die Zeile nicht Straße und Ort nennt). Die Anschrift entsteht aus Straße, Nr., PLZ und Ort (`anschriftBauen`; eine Hausnummer allein ergibt keine). Für ein Feld, das mit `ROLLEN_SPALTEN` leer bleibt, gelten weitere Schreibweisen (`ROLLEN_SPALTEN_WEITERE`): „Ansprechpartner“ und „Vor- und Nachname“ (nur ohne Spalte „Vorname“), „Telefon-Nr.“, „Tel.-Nr.“, „Mobil-Nr.“, „Mobilnummer“, „E-Mail-Adresse“, „Str.“, „Straße / Nr.“, „Str. / Nr.“, „Straße / Hausnr.“, „Str. / Hausnr.“, „Straße, Hausnummer“, „Straße und Hausnummer“, „PLZ / Ort“, „Bemerkungen“, „Anmerkung“ und „Anmerkungen“. „Nr.“ ist nur rechts von „Straße“ bzw. „Str.“ die Hausnummer und nicht neben „Straße / Nr.“, „Hausnummer“ und „Hausnr.“ überall, eine Zuordnung von Hand auch; steht „PLZ / Ort“ für den Ort, zählt eine eigene Spalte „PLZ“ nicht noch einmal, außer von Hand (`funktionsSpalten` in `src/bereiche/planlauf/domain/importVorlagen.ts`, dieselbe Regel in „Spalten zuordnen“ über die Prop `zuordnen`) – sonst steht „Nr.“ unter den nicht erkannten Spalten; eine vorhandene ersetzt nur eine Zeile mit Straße und Ort oder mit der ganzen Anschrift (`anschriftVoll`), eine Teilangabe füllt eine leere Anschrift – sonst Hinweis „Anschrift unvollständig (ohne Straße oder Ort) – die bisherige bleibt“. Gehen mit dem Import offene Schritte laufender Planläufe an eine andere Person, nennt ein Kasten über der Vorschau ihre Zahl, die der Planläufe und die der anstehenden („Mit diesem Import“ …, siehe 6) mit dem Kästchen „Anstehende Schritte“ bzw. „Anstehenden Schritt“ „bei der bisherigen Person lassen“ (ohne Haken vorbelegt, nach einer neuen Datei oder Zuordnung wieder ohne; nur bei anstehenden Schritten) – gerechnet mit `besetzungsWechsel` auf einer Probe (`gesammeltAusfuehren`), die dieselbe Funktion `eintragen` ausführt wie das Übernehmen, und neu nach jeder Wahl in der Spalte „Funktion“; Zeilen, deren Hinweis nur nennt, wen sie ersetzen, zählt „… Zeilen mit Hinweisen“ dann nicht mit. Derselbe Kasten nennt mit „Ersetzt, aber nicht in der Liste:“, wen die Datei in mindestens einer Funktion ersetzt, sonst aber nicht nennt (auch nicht als neue Person gleichen Namens), obwohl ihm mindestens eine Funktion bleibt (`nichtInDerDatei`, ohne den eigenen Kontakt), mit „(bleibt …)“ und diesen Funktionen. Übernommen wird in einem `mutate` (`inEinerAenderung`; mit dem Haken zuletzt `anstehendeSchritteBehalten`, also `anstehendeBehalten`), die Kurzmeldung endet mit „1 offener Schritt“ bzw. „… offene Schritte“ „übergeben“, wenn welche übergeben wurden. Eine Funktion, die die Datei vergibt, verliert ihre bisherige Besetzung auch dann, wenn die bisherige Person selbst in der Datei steht; steht dieselbe Funktion in mehreren Zeilen mit verschiedenen Personen, behält sie, wer sie heute hat und bei ihr genannt ist, sonst gilt die erste Zeile (`inhaber`); die übrigen (`ueberholt`) tragen den Hinweis „Funktion bleibt bei …“ bzw. „Funktion geht an …“ und vergeben die Funktion nicht. Das Dateifeld wird nach dem Lesen geleert – dieselbe Datei lässt sich nach einer Berichtigung über „Andere Datei wählen“ noch einmal lesen (ebenso in `PlaeneImport.tsx`). Feld „Seite für den Verzug“ im Funktionsdialog, Abzeichen in der Liste („Seite offen“ ohne Seite nur an Funktionen, die ein Workflow oder ein Planlauf des Projekts nennt). |
| `ketten` | Workflows im Projekt (`src/bereiche/planlauf/pages/Workflows.tsx` mit `projectId`) | Wie der globale Bereich, zusätzlich unter „Projektvarianten“ die Varianten dieses Projekts (sie zeigen „Öffnen“; ohne Variante „Passen Sie einen projektübergreifenden Workflow mit „Für dieses Projekt anpassen …“ an, um eine Variante nur für dieses Projekt anzulegen.“). Projektübergreifende Workflows tragen hier „Für dieses Projekt anpassen …“ statt „Öffnen“ (ebenso der Klick auf die Karte) und kein Löschen-Symbol: Der Editor öffnet eine Kopie mit neuen Schritt-Kennungen, Titel „Für dieses Projekt anpassen“, Unterzeile „Kopie von „…“ – wird beim Speichern zur Projektvariante · …“, Name und Beschreibung vorbelegt (führt das Projekt den Namen schon, mit „(2)“, „(3)“ … dahinter, `nameDerVariante` in `src/bereiche/planlauf/components/workflowAuswahl.ts`); Speichern legt eine Projektvariante an („Projektvariante angelegt.“). Projektübergreifend bearbeitet und gelöscht wird nur unter dem Menüpunkt „Workflows“; „Duplizieren“ und „Drucken / PDF …“ stehen an jeder Karte. |
| `pflichtenheft` | Pflichtenheft (`src/bereiche/planlauf/pages/projekt/pflichtenheft/Pflichtenheft.tsx`, Fachlogik `src/bereiche/planlauf/domain/pflichtenheft.ts`, Vorlagen `src/bereiche/planlauf/domain/pflichtenheftVorlagen.ts`) | Ohne Pflichtenheft „Noch kein Pflichtenheft“ mit „Pflichtenheft erstellen“: Assistent (`Assistent.tsx`, `Modal` „Pflichtenheft erstellen“, „Schritt … von 5“) mit den Schritten „Projekt“ (Projektnummer der DB, `StammdatenFelder` aus `src/bereiche/planlauf/pages/projekt/Stammdaten.tsx`), „Deckblatt“ (Bild, `UnterschriftFelder` für „Aufgestellt“ und „Freigegeben“), „Ansprechpartner“ (Abschnitte der Vorlage mit Personen, weitere Personen des Planlaufmanagements, „Noch ohne Person: … – das Pflichtenheft lässt sich trotzdem erstellen; die Personen tragen Sie danach im Reiter „Funktion“ ein, sie erscheinen dann von selbst.“), „Planläufe“ (`waehlbareWorkflows`, vorgewählt `verwendeteWorkflows`, ohne solche alle; „Je gewähltem Workflow entsteht eine Anlage mit dem Ablaufdiagramm (A3 quer) und der Tabelle der Schritte. Bitte nur die wählen, die für dieses Projekt gelten.“) und „Plancodierung“ („Code des Projekts“ – immer leer, auch bei Geschäftsbereichen mit Station ohne Vorbelegung mit dem Kürzel der Betriebsstelle; Hinweis „Etwa das Kürzel der Betriebsstelle“ bzw. bei Fahrweg „Etwa ein Kürzel der Strecke oder des Projekts“, ohne Beispiel im Feld; ohne Code statt „Bereit: …“ der Hinweis „Der Code des Projekts fehlt noch. Ohne ihn steht in der Plancodierung „…“ an erster Stelle. …“); „Weiter“, „Zurück“, „Abbrechen“, zuletzt „Pflichtenheft erstellen“ (Store `pflichtenheftAnlegen` mit `PflichtenheftAngaben` und Stammdaten; Meldung „Pflichtenheft erstellt.“ bzw. ohne Code „Pflichtenheft erstellt – der Code des Projekts fehlt noch.“ – die Kategorie „Projekt“ bleibt dann leer, `standardPlancodierung` setzt kein Beispiel aus dem Muster ein; nur, solange das Projekt keines hat). Vorlage je Geschäftsbereich: `standardVorlage` (`pflichtenheftVorlagen.ts`) – beide mit dem festen Satz „Alle Fristen zählen in Arbeitstagen – Montag bis Freitag ohne die Feiertage in Baden-Württemberg und ohne die freien Tage des Projekts.“ (`ZAEHLWEISE`; Personenbahnhöfe im Kapitel „Abwicklung der Planläufe“, Fahrweg in „Abwicklung der Planläufe mit Eplass“) und dem „Hinweis unter jedem Ablaufdiagramm“ je Geschäftsbereich (`WORKFLOW_HINWEIS`: Fahrweg „Die Weitergabe der digitalen Unterlagen erfolgt innerhalb des Eplass-Systems über eine interne und E-Mail-basierte Mitteilung an die Workflow-Teilnehmer.“, Personenbahnhöfe „Die Weitergabe der digitalen Unterlagen erfolgt per E-Mail oder über die Datenaustauschplattform der Mailänder Consult GmbH.“); Personenbahnhöfe nennt im Kapitel „Abwicklung der Planläufe“ den zentralen SharePoint-Ordner der Stammdaten (`{{sharepointZentral}}`; eine lange Adresse bricht im Druck um, `PFLICHTENHEFT_STIL`); all das bekommen nur neue Pflichtenhefte. Sonst `Segmented` „Bearbeiten“ / „Vorschau“ (Vorschau: `iframe` mit `htmlDokument` aus `src/shared/print.ts`, Titel „Vorschau des Pflichtenhefts“; je Abschnitt ein Blatt, Anlagen im Querformat als Querblatt; ein Klick im Inhalts- oder Anlagenverzeichnis rollt zur Stelle, `sprungmarkenInVorschau`), „Als PDF ausgeben“ (`AusgabeDialog.tsx`: oben die Prüfliste „Vor der Ausgabe prüfen“ (`PruefListe`, eine Zeile schließt den Dialog und springt an die Stelle); bei der ersten Ausgabe „Pflichtenheft ausgeben“ mit „Ausgeben“, bei Änderungen „Änderungen vermerken“ mit den Vorschlägen aus `offeneAenderungen` (`aenderungenErmitteln` gegen den Stand der letzten Ausgabe; die Nummern der Anlagen und der Kapitelverweise im Text zählen nicht, `ANLAGEN_OHNE_NUMMER` – ein Stand aus früheren Fassungen wird mit den damaligen Kapitel- und Anlagennummern verglichen; eine geänderte Reihenfolge von Kapiteln, Workflows der Anlage und Kategorien der Plancodierung gilt als Änderung – „Kapitel „…“ verschoben“, „Planlauf „…“ verschoben“, „Plancodierung: … verschoben“, `verschobene`, Rang `PflichtenheftStandEintrag.rang`; eingefügte oder entfallene Einträge verschieben die anderen nicht; mit einem entfallenen Kapitel stehen seine Unterkapitel nicht eigens da, solange keines von ihnen anderswo weiterbesteht, mit einem entfallenen Abschnitt nicht seine Ansprechpartner; zu den Ansprechpartnern nennt `ansprechpartnerAenderungen` Abschnitt, Bezeichnung der Zeile und die heutigen Personen mit Firma (`personMitFirma`) – „…: … eingetragen“, „…: jetzt …, bisher …“, „…: Angaben aktualisiert – …“, „…: entfallen“ –, verglichen je Bezeichnung über die Prüfsummen des Stands; „bisher“ nennt nur eine Person, deren heutige Angaben im Projekt noch zur Prüfsumme des Stands passen (`bisherVon`) und die nicht dieselbe sein kann (`vorhandenePerson` in `src/bereiche/planlauf/domain/besetzung.ts`, gleicher Name)) – je Eintrag Haken, Stelle, Text (`SatzFeld` in `bausteine.tsx`: wächst mit dem Satz, ohne Zeilenumbruch), unter Einträgen, die nur „Text geändert“ nennen (`Aenderung.textGeaendert`), „Bitte kurz nennen, was sich geändert hat – der Empfänger sieht nur diesen Satz.“ – sowie „Vermerken und ausgeben“; nach der ersten Ausgabe braucht jede neue mindestens einen Eintrag im Änderungsindex – sind alle abgewählt, ist der Knopf gesperrt, und darunter steht „Wählen Sie für eine neue Ausgabe mindestens eine Änderung – oder drucken Sie einen Vorabzug.“ (Store `pflichtenheftAusgeben` vermerkt ohne Eintrag nichts); in beiden Fällen „Als Vorabzug drucken“ – `pflichtenheftHtml` mit `vorabzug`: Deckblatt „Vorabzug vom … – nicht ausgegeben, Änderungen nicht vermerkt“, Fuß jeder Seite „Vorabzug vom … – nicht ausgegeben“, Meldung „Vorabzug – nichts vermerkt.“, nichts gespeichert (mit angepassten Einträgen bleibt der Dialog danach offen), Store `pflichtenheftAusgeben`; Meldungen „Erste Ausgabe vermerkt.“, „Ausgabe mit … vermerkt.“; ohne Änderung wird sofort die bisherige Ausgabe gedruckt – Deckblatt und Seitenfuß unverändert, ohne neue Ausgabe). Kann der Browser im Druck nicht zwischen Hoch- und Querformat wechseln (`querformatImDruck` in `src/shared/print.ts`): „Dieser Browser kann im Druck nicht zwischen Hoch- und Querformat wechseln – …“. Oben die Prüfliste „Vor der Ausgabe prüfen“ mit „Ausgeben lässt sich trotzdem.“ (`PruefListe` in `src/bereiche/planlauf/pages/projekt/pflichtenheft/Pruefliste.tsx`, Punkte allein aus `pflichtenheftPruefen` in `src/bereiche/planlauf/domain/pflichtenheft.ts`): zuerst „…: Verweis auf ein Kapitel, das es nicht mehr gibt – gedruckt steht „?“ statt der Nummer.“ (`entfalleneVerweise`), dann Platzhalter, die gedruckt stehen bleiben (`stehenGebliebenePlatzhalter`) – in den Texten (`textStellen`) „…: Unbekannter Platzhalter „…“ – gedruckt steht er so im Text.“, wo ein Baustein gemeint sein dürfte (`gemeinterBaustein` – gleich bis auf Groß-/Kleinschreibung, Satz- und Leerzeichen; `{{projekt}}` gilt als „Projektname“) mit „ Gemeint ist wohl der Baustein „…“.“, in „Titel von Kapitel …“, „Titel der Anlage …“, „Unterschrift „…““, „Kapitel …, Bezeichnung der Zeile „…““, „Bezeichnung des Gewerks …“ (beide nur, soweit sie gedruckt werden), „Kategorie … der Plancodierung“ (Name, Beispiel, Einträge) und „Hinweis der Plancodierung“, wo nichts eingesetzt wird, „…: Der Platzhalter „…“ wird hier nicht eingesetzt – gedruckt steht er so.“ –, unfertige Kapitel „Kapitel … „…“: noch ohne ….“ mit „Titel“, „Text“ oder beidem (nur `art` `text`; ohne Titel auch mit dem Titel `NEUES_KAPITEL`, ohne Text nicht, wenn ein Unterkapitel folgt), „Stammdaten: „…“ ist leer, wird aber verwendet – …“ bzw. „Projektdaten: …“ (Platzhalter in `textStellen` mit leerem Wert, `PRUEF_FELD`; ein Feld zur Station bei einem Geschäftsbereich ohne Station – `station` in `GESCHAEFTSBEREICHE` – als „Stammdaten: „…“ ist beim Geschäftsbereich „…“ nicht vorgesehen, wird aber verwendet – …“ mit dem Sprung zur ersten Stelle, die es nennt), „Projektleitung: Niemand füllt die Funktion „…“ aus, verwendet wird sie in ….“, „Kapitel … „…“: Noch niemand benannt – gedruckt steht „Noch nicht benannt.“.“, in den übrigen Abschnitten „Kapitel … „…“: … noch nicht benannt – die Anlage „Planläufe“ nennt die Funktion.“ bzw. „… die Funktionen.“ (Funktionen des Abschnitts ohne Person, `offen` aus `ansprechpartnerZeilen`, die ein Schritt der Workflows in `ph.workflows` nennt, ohne `EIGENE_ROLLE`; Sprung „Zu den Funktionen“), „Ansprechpartner …: Telefon und E-Mail fehlen – …“ (Telefon, Mobil und E-Mail leer), „Anlage ….1: Den Workflow „…“ gibt es nicht mehr – er erscheint nicht im Pflichtenheft.“, zum Code des Projekts (`projektCodeFehlt` in `src/bereiche/planlauf/domain/plancodierung.ts`: Kategorie „Projekt“ ohne Code im Katalog und ohne Beispiel bzw. nur mit „THZ“ aus dem Muster, `MUSTER_PROJEKTCODE`) „Plancodierung: Der Code des Projekts fehlt (gedruckt steht „…“) – bitte in der Kategorie „Projekt“ als Beispiel und im Katalog eintragen.“ bzw. „Plancodierung: Als Code des Projekts steht noch „…“ aus dem Muster-Pflichtenheft – …“, und „Besetzt, aber in keinem Abschnitt: … (…)“ (`besetztOhneAbschnitt` – ohne die Funktion Planlaufmanagement und ohne Personen im Abschnitt Planlaufmanagement). Je Zeile ein Sprung (`PruefZiel`): „Zu den Stammdaten“ bzw. „Zu den Projektdaten“ (Einstellungen des Projekts, Karten `#projekt-stammdaten` und `#projekt-projektdaten`), „Zu den Funktionen“ (Reiter „Funktion“, `#projekt-funktionen`: Der Tastaturfokus geht über `zuAbschnitt` an dessen erste Überschrift), für die eigene Person bei fehlenden Kontaktdaten „Zu „Angemeldet als““ (öffnet den Dialog „Angemeldet als“, `angemeldetAlsOeffnen` in `src/gemeinsam/AngemeldetAls.tsx`; die Kontaktdaten der angemeldeten Person stehen im eigenen Kontakt jedes markierten Projekts), „Zum Kapitel“ (öffnet den Abschnitt), „Zum Deckblatt“, „Zu den Planläufen“, „Zu den Gewerken“ (Feld unter „Bezeichnung der Gewerke“), „Zur Plancodierung“ (wählt die betroffene Kategorie in der Karte „Plancodierung“ – beim fehlenden Code des Projekts „Projekt“; beim Hinweis der Plancodierung in das Feld „Hinweis unter dem Schema“, `codierungshinweis`), bei besetzten Funktionen ohne Abschnitt im Reiter „Einem Abschnitt hinzufügen …“ (Menü „„…“ aufnehmen in“ mit den Abschnitten „Ansprechpartner“ und „Neuer Abschnitt „…““; Meldungen „„…“ in „…“ aufgenommen.“ bzw. „Abschnitt „…“ angelegt.“; der Fokus bleibt in der Liste, `fokusInListeHalten`), im Dialog „Zur Stelle“; mehr als sieben Zeilen kürzt sie auf sechs mit „Alle … Punkte zeigen“ / „Weniger zeigen“. Karten: „Deckblatt“ („Titel“, „Text unter dem Titel“, Bild über `BildWahl` – „Bild wählen“/„Bild ersetzen“/„Bild entfernen“, verkleinert auf 1600 px –, „Aufgestellt“ und „Freigegeben“ mit Vorbelegung `unterschriftVorgabe` (der Ort aus der letzten Zeile der Anschrift, hinter der Postleitzahl, `ortAus` – auch einzeilig; ebenso im Prüfbericht) – als Vorschlag in Schriftfarbe im leeren Feld, `vorschlag` an `TextInput` in `src/shared/ui.tsx`; „Zuletzt geändert“ nur angezeigt, `letzteAenderung`), „Kapitel“ (Nummern `kapitelNummern`, „Kapitel“ und „Ansprechpartner“ (Knöpfe mit Plus-Symbol; der neue Abschnitt rollt ins Bild, sein Titel ist gewählt; `abschnittEinfuegen`: ein Kapitel vor dem Anlagenverzeichnis, Meldung „Kapitel … angelegt – vor dem Anlagenverzeichnis.“ bzw. ohne dieses „… am Ende.“, ein Abschnitt „Ansprechpartner“ als Unterkapitel hinter den übrigen, Meldung „Kapitel … angelegt.“), „Nach oben“/„Nach unten“ (`abschnittVerschieben`: ein Kapitel mit seinen Unterkapiteln über das ganze Nachbarkapitel, ein Unterkapitel um eine Zeile, nicht vor das erste Kapitel; die Seite rollt mit, der Pfeil bleibt unter der Maus, `mitrollen` in `src/shared/bewegung.tsx`; gesperrt, wo nichts weitergeht – der Fokus geht dann an die Überschrift des Abschnitts), entfernen (ein Kapitel mit seinen Unterkapiteln, `mitUnterkapiteln`; danach Fokus am Papierkorb des nächsten Abschnitts, `fokusInListeHalten`) mit „Abschnitt entfernen?“ – für ein Kapitel mit Unterkapiteln „„…“ wird mit den Unterkapiteln … aus dem Pflichtenheft entfernt.“ (bei einem „mit dem Unterkapitel“) und, wenn eigener Inhalt dabei ist, „Der jetzige Inhalt von … geht dabei verloren – „Aus der Vorlage einfügen …“ holt nur den der Vorlage zurück, Verweise gelten dann wieder.“, ohne Abschnitt der Vorlage „Der Inhalt von … geht dabei verloren und lässt sich nicht zurückholen.“, sonst „„Aus der Vorlage einfügen …“ holt die Abschnitte der Vorlage bei Bedarf zurück; Verweise gelten dann wieder.“ (`verbleibMitUnterkapiteln`); verweist ein Text noch auf das Kapitel oder eines seiner Unterkapitel, mit „Darauf verweisen noch: …. Dort stünde danach „Kapitel ?“ – bitte die Verweise anpassen.“ (`verweiseAuf`), bei einem unveränderten Abschnitt der Vorlage mit „„Aus der Vorlage einfügen …“ holt den Abschnitt bei Bedarf zurück; Verweise gelten dann wieder.“, bei einem abweichenden (`weichtVonVorlageAb`: Titel, Text, Gliederung, Funktionen, gewählte Personen, benannte Zeilen) mit „Der Abschnitt weicht von der Vorlage ab; sein jetziger Inhalt geht dabei verloren – „Aus der Vorlage einfügen …“ holt nur den der Vorlage zurück, Verweise gelten dann wieder.“, bei einem eigenen mit Text mit „Der Text des Abschnitts geht dabei verloren und lässt sich nicht zurückholen.“, mit gewählten Funktionen „Die Auswahl der Funktionen geht dabei verloren und lässt sich nicht zurückholen.“, mit beidem „Der Text und die Auswahl der Funktionen gehen dabei verloren und lassen sich nicht zurückholen.“; „Aus der Vorlage einfügen …“ im Kopf der Karte, solange ein Abschnitt der Vorlage fehlt (Menü „Abschnitte der Vorlage, die fehlen“, `fehlendeVorlageAbschnitte`, `ausVorlageEinfuegen` – an seiner Stelle, mit dem Schlüssel der Vorlage, ein Kapitel mit seinen fehlenden Unterkapiteln und vor denen, die ohne es unter einem benachbarten Kapitel stehen, samt selbst angelegten Ansprechpartnern dazwischen und dahinter, ein Unterkapitel in seinem Kapitel, das mitkommt, wenn es fehlt; Meldung „„…“ aus der Vorlage eingefügt.“, der Abschnitt rollt ins Bild, Fokus auf seiner Überschrift); geöffnet Titel, „Gliederung“ Kapitel/Unterkapitel (nicht am ersten Kapitel), Text im `BausteinEditor` mit den Platzhaltern `PFLICHTENHEFT_PLATZHALTER` in vier Gruppen und der Zeile „Verweis“ mit „Kapitel …“ (Menü „Verweis auf Kapitel“, fügt `{{kapitel.<Schlüssel>}}` ein – `KAPITEL_PRAEFIX`, Schlüssel `PflichtenheftAbschnitt.schluessel`); Verweise erscheinen als graue Bausteine mit Nummer und Titel, auf ein entferntes Kapitel als „entfallenes Kapitel“ (`KAPITEL_ENTFALLEN`, gedruckt „?“); „Text der Vorlage wiederherstellen“, solange der Text von dem der Vorlage abweicht (`vorlageText`; Rückfrage „Text der Vorlage wiederherstellen?“ mit „Wiederherstellen“, Meldung „Text der Vorlage wiederhergestellt.“); Ansprechpartner: „Funktionen (in allen Gewerken)“ nach Art gegliedert (`nachArt`) mit dem Hinweis „Besetzte Funktionen nennen ihre Personen; gestrichelt: im Projekt nicht besetzt.“ (Tooltip „Besetzt: …“, „Im Projekt nicht besetzt“ bzw. „Im Projekt gibt es keine Funktion dieser Bezeichnung“), Zeilen aus `ansprechpartnerZeilen` mit abweichender Bezeichnung `zeilenNamen` (leer gilt die Vorgabe, als Vorschlag im Feld), Hinweis „Ohne Person (erscheinen nicht im Pflichtenheft): …“ für Funktionen, die in keinem Gewerk besetzt sind; Planlaufmanagement: angemeldete Person und gewählte Kontakte, `plmKontakte`; darunter „Bezeichnung der Gewerke“, `gewerkNamen` – leer gilt das Kürzel, als Vorschlag im Feld), „Planläufe und Ablaufdiagramme“ („Per Klick in das Pflichtenheft aufnehmen – je Workflow eine Anlage mit dem Ablaufdiagramm auf A3 quer und der Tabelle der Schritte“; je Workflow ein Haken – gewählte mit Titel und Reihenfolge, übrige darunter; „projektübergreifend“, „Projektvariante“, „im Projekt verwendet“; „Hinweis unter jedem Ablaufdiagramm“), „Plancodierung“ (`PlancodierungKarte.tsx` mit `PlancodierungEditor.tsx`: „Aufbau des Codes – Stellen stets mit „_“ getrennt“ als Kette `CodeKette` – je Kategorie ein Glied mit Beispiel, Nummer und Name, das die Kategorie wählt (`aria-pressed`), zuletzt „Kategorie hinzufügen“; die gewählte Kategorie in einer Kachel mit Name, Beispiel (Platzhalter „Planart“ und „BWP“, bei der Kategorie „Projekt“ statt eines Codes „Code“, `istProjektKategorie`), `pruefRegelText`, „Nach links“, „Nach rechts“ und „Kategorie entfernen“ – mit Katalog über „Kategorie entfernen?“ –, dazu `Segmented` „Liste“/„Als Text“; die Liste ist `CodierungsKatalog.tsx`: Code und Bezeichnung je Zeile, „Überschrift der Gruppe“, „Eintrag“, „Gruppe“, Enter legt darunter an, ↑/↓, Rückschritt entfernt eine leere Zeile, Einfügen mehrerer Zeilen aus Excel, ab 15 Einträgen die Suche „Code oder Bezeichnung suchen“ mit „Kein Eintrag gefunden“, leer „Noch kein Eintrag“; zurückgeschrieben mit `eintraegeSchreiben`; ohne Kategorien „Mitgelieferte Vorlage übernehmen“; Vorlage `standardPlancodierung`), „Ausgaben und Änderungsindex“ („Noch nicht ausgegeben. …“, „Keine Änderungen seit der Ausgabe vom …“ bzw. die offenen Änderungen; je Ausgabe „Aufgestellt“ bzw. „Ausgabe …“ mit Datum, Person und Einträgen – Text änderbar, entfernbar; „Letzte Ausgabe zurücknehmen“, wenn die jüngste Ausgabe ihren Stand davor trägt (`standVorher`, ab Fassung 20), mit Rückfrage „Letzte Ausgabe zurücknehmen?“ und „Zurücknehmen“ – Store `pflichtenheftAusgabeZuruecknehmen`, Meldung „Ausgabe zurückgenommen.“), ganz unten Karte „Pflichtenheft löschen“ mit Knopf „Pflichtenheft löschen“ und Rückfrage „Pflichtenheft löschen?“, die die Ausgaben nennt („… und seiner einen Ausgabe (Aufstellung vom …) gelöscht.“, „… allen … Ausgaben und dem Änderungsindex gelöscht – zuletzt ausgegeben am ….“ bzw. „… ausgegeben wurde es noch nicht.“) (Store `pflichtenheftLoeschen`; Meldung „Pflichtenheft gelöscht.“, danach wieder „Noch kein Pflichtenheft“, Fokus auf „Pflichtenheft erstellen“). Änderungen über `pflichtenheftAendern`; Texte speichern verzögert (`useEntwurf` in `bausteine.tsx`). Druckfassung: Deckblatt (Titel, Bild, Text unter dem Titel, „Ausgabe … vom …“ ab der ersten Ausgabe – `ausgabeText`, ebenso links im Fuß jeder Seite außer dem Deckblatt; „Zuletzt geändert“ ab der zweiten Ausgabe mit dem Datum der jüngsten, auch ohne Eintrag im Änderungsindex – `letzteAenderung`), Inhaltsverzeichnis (Kapitel und Anlagen; dort und im Anlagenverzeichnis je Zeile eine Verknüpfung auf `kap-<Nummer>` bzw. `anl-<Nummer>`, in der PDF eine Sprungmarke; keine Seitenzahlen), Kapitel (A4 hoch, „Seite … von …“), je Workflow eine Anlage mit Ablaufdiagramm auf A3 quer (`ablaufDiagrammSvg` in `src/bereiche/planlauf/domain/ablaufDiagramm.ts`, `@page a3-quer`) und danach „… – Schritte und Fristen“ auf A4 quer (`schrittTabelle` aus `src/bereiche/planlauf/domain/workflowDruck.ts`), Plancodierung (`plancodierungHtml` in `src/bereiche/planlauf/domain/plancodierung.ts`; A4 quer), Änderungsindex aus den Ausgaben (Spalten „Ausgabe“, „Kapitel / Anlage“, „Änderung“, „Datum“; jüngste Ausgabe zuerst, ihre Einträge in der Reihenfolge des Dokuments); die Köpfe der Ansprechpartner-Tabellen und des Änderungsindex (`thead`) wiederholen sich auf jeder Seite und stehen nicht allein am Seitenende (`PFLICHTENHEFT_STIL`); auf jeder Seite oben rechts das Logo `logos/Druck_Mailaender_Consult.png` (`PFLICHTENHEFT_LOGO`, als `data:`-Adresse über `bildAlsDatenUrl` in `src/shared/print.ts`), vorgeschlagener Dateiname aus `pflichtenheftDateiname` („Pflichtenheft_<Projektname>_Ausgabe_<Nummer>“ mit der Nummer der gedruckten Ausgabe, beim Vorabzug „Pflichtenheft_<Projektname>_Vorabzug“; `druckeHtml` mit `titelAlsDateiname`); Ansprechpartner ohne Person: „Noch nicht benannt.“ |
| `einstellungen` | Einstellungen (`src/bereiche/planlauf/pages/projekt/Einstellungen.tsx`) | Projektdaten bearbeiten (mit „G-Nummer“, `Project.gNummer`); Karte „Stammdaten“ (`src/bereiche/planlauf/pages/projekt/Stammdaten.tsx`, `Project.stammdaten`: „Geschäftsbereich“ als `Segmented` aus `GESCHAEFTSBEREICHE` – Personenbahnhöfe mit Bahnhof bzw. Haltepunkt, Kürzel der Betriebsstelle (Ril 100), Bahnhofsnummer und Stations-km, Fahrweg mit „von km“/„bis km“ je Strecke –, mit Pflichtenheft und eingetragenem Geschäftsbereich (`bereichFest`) stattdessen ein gesperrtes Feld mit „Steht fest, solange es ein Pflichtenheft gibt – für einen anderen Geschäftsbereich das Pflichtenheft löschen und neu erstellen.“, Auftraggeber (Platzhalter `STANDARD_AUFTRAGGEBER`), Region, Planungsphase, Zentraler SharePoint-Ordner (Hinweis „Genehmigte Unterlagen mit Prüfberichten und Freigabeschreiben. “ mit „Ein neues Pflichtenheft nennt ihn im Kapitel „…“.“, wenn die Vorlage des Geschäftsbereichs ihn einsetzt, sonst „Im Pflichtenheft steht er nur, wo der Baustein „SharePoint zentral“ eingefügt ist.“; ebenso im Assistenten), Betroffene Strecken mit „Strecke“ zum Hinzufügen – jede Eingabe sofort gespeichert); Karte „Fristenrechnung“ („Grundlage der Soll-Termine und der Ampel – Fristen zählen in Arbeitstagen (Mo–Fr ohne Feiertage und freie Tage)“; eine Wahl der Zählweise gibt es seit Fassung 20 nicht mehr, `fristenInArbeitstagen` ist stets wahr) mit der Vorlaufzeit – Beschriftung `Vorlaufzeit „Demnächst fällig“ (…)` mit der Einheit aus `tageEinheit` („Arbeitstage“), Hinweis „Ein anstehender Schritt gilt als „demnächst fällig“, sobald bis zu seinem Soll höchstens so viele Arbeitstage bleiben.“ (`erinnerungVorlaufTage`, gezählt über `vorlaufVon` in `zaehlweise.ts`; Feld `FristEingabe` mit höchstens zwei Ziffern, leer gilt erst beim Verlassen als 0) – und „Feiertage und freie Tage“ (Hinweis „Werden bei der Fristenrechnung übersprungen.“) (`FreieTageFeld` in `src/bereiche/planlauf/components/FreieTage.tsx`, Regeln in `src/bereiche/planlauf/domain/feiertage.ts`): je Jahr die Einträge aus `freieTageGliedern` – Feiertage Baden-Württembergs einzeln mit Tag, Monat und Namen (etwa „… Heilige Drei Könige“), die übrigen Tage blau als Zeitraum („… – … frei (… Tage)“, Tage, zwischen denen nur Wochenenden und eingetragene Feiertage liegen) bzw. „freier Tag“, mit Bezeichnung „frei: …“ (`bezeichnung` aus `settings.freieTageNamen`; stoßen Zeiträume aneinander, mit „ · “ verbunden), je mit Kreuz zum Entfernen (ein Zeitraum ohne die Feiertage darin; eine lange Bezeichnung bricht um, das Kreuz bleibt in der Karte): verschiebt es laut `verschiebungenDurchFreieTage` keinen offenen Schritt, wird der Eintrag sofort entfernt („Zeitraum entfernt“, „Feiertag entfernt“, „Freier Tag entfernt“), sonst fragt `EntfernenDialog` „Zeitraum entfernen?“, „Feiertag entfernen?“ bzw. „Freien Tag entfernen?“ – „Entfernt wird der Zeitraum …“ mit Bezeichnung, Daten und Zahl der Tage, „Entfernt wird der freie Tag …“ bzw. „Entfernt wird …“ mit dem Feiertag und „Der Tag zählt danach als Arbeitstag.“, darunter „Was sich verschiebt“, „Abbrechen“ / „Entfernen“ –, die Kurzmeldung nennt danach die Zahl („… ein neues Soll.“); der Fokus geht nach dem Entfernen an das nächste Kreuz, beim letzten an „Feiertage übernehmen …“ (`data-fokus-liste`, `fokusInListeHalten`), nach „Abbrechen“, Escape und einem Klick daneben zurück an dasselbe Kreuz; ohne Einträge „keine hinterlegt“; darüber bei fehlenden Feiertagen der Hinweis `FeiertageHinweis` mit „ Ergänzen Sie sie mit „Feiertage übernehmen …“.“; Knöpfe „Feiertage übernehmen …“ – Dialog „Feiertage übernehmen“ („Gesetzliche Feiertage in Baden-Württemberg“): „Jahre“ (laufendes bis drittes folgendes, vorgewählt laufendes und nächstes), Zusammenfassung („… Feiertage werden ergänzt · …“), Tabelle „Datum“/„Feiertag“ mit „wird ergänzt“, „schon eingetragen“, „Samstag – zählt ohnehin nicht“ bzw. „Sonntag – zählt ohnehin nicht“ (eingetragen werden nur Tage von Montag bis Freitag), Knopf „… Feiertage übernehmen“, Kurzmeldung „… Feiertage übernommen.“ – und „Zeitraum hinzufügen …“ – Dialog „Zeitraum hinzufügen“ („Freie Tage, etwa eine Sperrpause – sie zählen in Arbeitstagen nicht mit“; „Von“, „Bis“ mit „Für einen einzelnen Tag leer lassen.“ und „Bezeichnung (freiwillig)“ mit dem Beispiel „z. B. Sperrpause“, höchstens 80 Zeichen – alle drei Felder mit `aria-label`, „„Bis“ liegt vor „Von“.“, Zahl der Tage von Montag bis Freitag, Hinweis „Nur eintragen, wenn die Fristen über diesen Zeitraum tatsächlich ruhen – etwa nach Absprache mit dem Auftraggeber.“, „Hinzufügen“, Kurzmeldung „… freie Tage eingetragen.“; die Bezeichnung steht am ersten neuen Tag, der kein Feiertag ist, in `settings.freieTageNamen`, `namenBereinigen` in `feiertage.ts` lässt beim Entfernen die Bezeichnungen fehlender Tage fallen). Mehr als 30 Arbeitstage (`LANGER_ZEITRAUM`) fragen vorher „Langen Zeitraum eintragen?“ („Vom … bis … werden … Arbeitstage als frei eingetragen – mehr als …. Stimmen „Von“ und „Bis“, auch das Jahr?“, „Eintragen“ / „Zurück“, `ConfirmDialog`). Beide Dialoge und die Rückfrage beim Entfernen zeigen „Was sich verschiebt“ (`verschiebungenDurchFreieTage`, gerechnet mit `recalcRun`): die Zahl der Schritte und Planläufe („… ein neues Soll:“), je laufendem, aktuellem Planlauf die offenen Schritte mit „Soll bisher → neu“ (anstehende mit „steht an“; erledigte behalten ihr Soll, `RunStep.sollFest`) und den Hinweis „Im Terminnachweis steht der Unterschied zum Basisplan als „Kalender geändert“: zusätzliche freie Tage zählen zum Auftraggeber, entfallene als Zeitgewinn.“ mit „Erledigte Schritte behalten ihr Soll.“ und „Im Änderungsprotokoll jedes laufenden Planlaufs steht eine Zeile.“ (siehe Karte **Terminnachweis**). Gespeichert wird mit einem `updateProject` im vorhandenen Feld `settings.feiertage` (Bezeichnungen in `settings.freieTageNamen`); Karte „E-Mails“ („Für den Platzhalter „Absender“ in den Texten unter „Vorlagen“ – die Signatur hängt Outlook an“) mit „Absendername“ und „Absender-E-Mail“ – leer gilt die Angabe unter „Angemeldet als“, sie steht als `vorschlag` im Feld (`absenderVorgabe` in `src/bereiche/planlauf/domain/email.ts`; der Vorgabename zählt nicht); **Export** (`ExportDialog.tsx`, Titel „Planläufe exportieren“; ebenso im Reiter „Planläufe“): „Umfang“ „Kurzfassung“, „Langfassung“, „Chronik“ oder „Terminmatrix“ (`Segmented`; unter 640 px „Kurz“ und „Lang“; siehe unten); für Kurz- und Langfassung und die Terminmatrix Auswahl der Einträge in der Gliederung der Planlaufliste – je Planpaket, „Ohne Planpaket“ und „Abgebrochen“ ein Haken für die Gruppe; gewählt wird je Planlauf bzw. mitlaufendem Plan (`zeilenSchluessel`), ein Verzeichnis wählt die Pläne unter sich mit, ein mitlaufender Plan – gekennzeichnet mit „läuft im Verzeichnis mit“ – sein Verzeichnis, abgebrochene Läufe tragen ihren eigenen Index; darüber „Einträge (… von …)“ – gezählt, was der gewählte Umfang ausgibt (`schluesselVon`; die Terminmatrix ohne abgebrochene Planläufe, `terminmatrixZeilen`); PDF und Excel bleiben gesperrt, solange der Bericht leer wäre; eine Auswahl nach Arten gibt es nicht. Ausgabe als Excel-Datei (`src/shared/xlsx.ts`) oder als PDF über den Druckdialog (`src/shared/print.ts`). Aufbereitung in `src/bereiche/planlauf/domain/export.ts` (`berichtBilden` auf Grundlage von `uebersicht.ts`): Überschriften sind nur die Planpakete (dazu wie in der Liste „Ohne Planpaket“ und „Abgebrochen“); ein gebündeltes Verzeichnis ist ein Planlauf mit seinen mitlaufenden Plänen, ein Verzeichnis mit Plänen einzeln nur eine Klammer. Planpaket und Klammer nennen „… laufend · … abgeschlossen“ (`laufZahlenText`); ihr Fortschritt und Status gehören zu den gewählten Einträgen darunter (`standVon`). Fehlt durch die Auswahl ein Eintrag, steht im Kopf „Auswahl: … von … Einträgen“ (`auswahlText`) – im PDF der Kurz- und Langfassung hinter der Zahl der Planläufe, in A2 der Blätter „Kurzfassung“, „Langfassung“ und „Terminmatrix“ hinter „Stand: …“; ohne Auswahl entfällt es. Kurzfassung als PDF: die Tabelle der Planlaufliste (Plan / Planverzeichnis, Gewerk, Aktueller Stand, Nächster Schritt, Zuständig, Fortschritt, Status) ohne Schaltflächen, unter dem nächsten Schritt mit Soll-Datum und Abstand („Soll … · …“, `sollText`; nennt der Abstand den Tag schon oder fehlt ein Soll, steht er allein), mit `EXPORT_STIL` – die Bemerkung des Eintrags führt die Kurzfassung nicht; in Excel ein formatiertes Blatt (`kurzBlatt`): A1 „Projekt: …“ mit Projektnummer und Name (`projektKopf`), A2 „Stand: …“ und die Zahlen „… laufend · … abgeschlossen (grün) · … abgebrochen (grau) · … mitlaufende Pläne“ (`blattZahlen`, was null ist, entfällt), Kopfzeile in Zeile 4 (`KURZ_KOPF` und `statusTitel`: Planpaket, Plancode, Index/Ausgabe, Titel, Gewerk, Aktueller Stand, Datum, Nächster Schritt, Frist, Zuständig, Fortschritt, Status; Planpaket „ohne Planpaket“, wenn keines; Zuständig je anstehendem Schritt „Person (Funktion)“ bzw. „keine Person (…)“, `zustaendigText`; Fortschritt als Prozentzahl im Format „0%“; Status als Text aus `statusAnzeige` – alles aus `zeilenWerte` wie im PDF), erst die laufenden Planläufe, dann die abgeschlossenen grün und die abgebrochenen grau hinterlegt, ohne Zwischenzeilen; Planpaket und Titel brechen um; Datum und Frist als Excel-Daten, Frist bei fälligen Schritten orange, bei überfälligen rot; mitlaufende Pläne mit „läuft im Planlauf von … mit“, Verzeichnisklammern ohne eigene Zeile. Alle Excel-Blätter des Exports (Kurz-, Langfassung, Chronik, Terminmatrix) haben über `blattMitFilter` Filterpfeile in der Kopfzeile (`autofilter` in `src/shared/xlsx.ts`; ohne Zeile darunter keine), fixierte und auf jeder Druckseite wiederholte Kopfzeilen, Druck quer auf Seitenbreite und die Fußzeile „Seite &P von &N“; alle PDFs des Exports tragen unten rechts „Seite … von …“ (`SEITENZAHL_IM_RAND` in `src/shared/print.ts`). Nur bei der Kurzfassung das Feld „Termine“ mit je einem Kästchen aus `KURZ_TERMINE` („Freigabe voraussichtlich“, „Verzug ggü. Basis“, „Freigabe-Nr.“; keines vorgewählt) und dem Hinweis „Je Planlauf aus seinem Terminnachweis, wie im Kopf des Planlaufs, die Freigabe-Nr. aus dem erledigten Freigabeschritt – vor „Status“, in Excel und im PDF.“: Die gewählten Spalten stehen in beiden Fassungen vor „Status“, die Werte kommen je Lauf aus `laufTermineImProjekt` (`src/bereiche/planlauf/domain/nachweis.ts`, je Lauf zwischengespeichert), die Freigabe-Nr. aus `freigabeNummer` (`src/bereiche/planlauf/domain/email.ts`), über `zeilenWerte` – im PDF das Datum der Freigabe mit „erteilt“ darunter, sonst „–“; in Excel die Freigabe als Excel-Datum, eine voraussichtliche kursiv, A2 ergänzt um „· Freigabe kursiv: voraussichtlich“; der Verzug im PDF über `basisVerzugText`, in Excel als Zahl mit der Einheit im Spaltenkopf („Verzug ggü. Basis (…)“, `tageEinheit`), ein Verzug rot, ein Vorsprung grün; abgebrochene Läufe ohne Termine. Mit „Verzug ggü. Basis“ heißt die letzte Spalte in beiden Fassungen „Status nächster Schritt“ statt „Status“ (`statusTitel`), und im Kopf bzw. in A2 steht „Status: Frist des nächsten Schritts · Verzug ggü. Basis: Ende des Planlaufs – bei laufenden voraussichtlich – gegenüber dem Basisplan“ (`VERZUG_LESART`), in Excel ergänzt um „(0 = im Plan, negativ = früher)“. Langfassung: je Planlauf alle Schritte, in Excel mit A1 „Projekt: …“ wie die Kurzfassung (`projektKopf`) und je Schritt eine Zeile (`LANG_KOPF`, u. a. mit Durchlauf, Seite, Eingang, Soll, Ist, Verzug und „Nachweis“ – eine Spalte „Bemerkung“ gibt es nicht mehr, ihre Breite hat „Nachweis“; im PDF bricht er nur an Leerzeichen um, `nurAnLeerzeichen`); frühere Durchläufe stehen als eigene graue Zeilen – solche von Schritten, die der heutige Verlauf nicht mehr berührt (etwa „Rückmeldung an Planer“ und „Erneute Vorlage von Planer“ nach „Nein“), ohne Nr. hinter der Ausführung, auf die sie folgten (`abseitsDesVerlaufs`); Schritte im heutigen Verlauf zeigen je Schritt zuerst ihre früheren Durchläufe –, voraussichtliche Termine kursiv. Ohne Funktion, Seite oder Person steht im PDF „–“. Der erste Schritt mit Eingang Soll (`eingangSollDesLaufs`) zeigt im ersten Durchlauf als Frist „laut Eintrag“ und keinen Eingang, wie im Terminnachweis. Die Antwort einer Entscheidung steht im Status („Erledigt mit „…““, `mitAntwort`), der Abbruchgrund in Excel in der Zeile „Planlauf abgebrochen: …“, im PDF unter der Tabelle („Planlauf abgebrochen am …: …“). Endet der Verlauf eines laufenden Planlaufs in einem Rücksprung (etwa „Nein“ bei der formalen Prüfung), folgt der weitere Weg laut Prognose – der nächste Durchlauf und der Standardprozess danach (`prognoseNachVerlauf` in `src/bereiche/planlauf/domain/simulation.ts`), Status „Im Plan“ (`AMPEL_LABEL`), voraussichtliche Termine kursiv, die Nr. läuft weiter. In einem abgebrochenen Lauf stehen die nicht erledigten Schritte grau mit dem Status „Entfällt (Planlauf abgebrochen)“ (`ENTFAELLT_ABGEBROCHEN` in `export.ts`) – ohne Ampel, ohne voraussichtliche Termine, mit Eingang und Soll nur, wenn sie feststehen (festes Eingang Ist bzw. Soll von Hand); im PDF ebenso, Fußzeile „frühere Durchläufe und entfallene Schritte grau“. Im PDF beginnt jeder Plan bzw. jedes Planverzeichnis mit eigenem Planlauf auf einer neuen Seite (`langHtml`, `section.lang-seite` in `EXPORT_STIL`) – der erste gleich unter dem Kopf; Überschriften ohne eigene Schritte (Planpaket, „Ohne Planpaket“, „Abgebrochen“, Verzeichnis mit Plänen einzeln) stehen auf der Seite des ersten Planlaufs darunter; der Hinweis im Dialog endet mit „Im PDF beginnt jeder Plan bzw. jedes Planverzeichnis auf einer neuen Seite.“ Nie erreichte Schritte (nicht auf dem Weg des Laufs) erscheinen in keinem Lauf, auch nicht in einem abgeschlossenen. Die Kurzfassung nennt bei parallelen Zweigen alle anstehenden Schritte; im PDF hat dann jeder Schritt seine eigene Tabellenzeile mit seinen Zuständigen, die übrigen Zellen des Eintrags reichen über alle (`rowspan`; `tr.geht-weiter` und `tr.fortsetzung` in `EXPORT_STIL` – ohne Linie dazwischen, am Seitenende beisammen). **Chronik** (Hinweis „Was im Zeitraum in den Planläufen des Projekts geschah – … Etwa für den Wochen- oder Monatsbericht.“): statt der Einträge `ChronikFelder` (`src/bereiche/planlauf/pages/projekt/ChronikFelder.tsx`) mit „Zeitraum“ (`Segmented` „Letzte Woche“ – Vorgabe, `chronikVorgabe` –, „Letzter Monat“, „Von–bis“ mit den Feldern „Von“ und „Bis“; `chronikZeitraum`: Montag bis Sonntag der Vorwoche bzw. der Vormonat vom 1. bis zum Letzten; Hinweis „Vom … – beide Tage eingeschlossen.“, unvollständig „Bitte „Von“ und „Bis“ angeben – „Von“ nicht nach „Bis“.“), „Planpaket“ („Alle Planpakete“, die Pakete, „Ohne Planpaket“), „Gewerk“ („Alle Gewerke“) und „Art“ (Kästchen, Gruppe „Arten der Chronik“: „Erledigungen“, „Nachreichungen und Rücksprünge“, „E-Mails und Mahnungen“, „Terminänderungen“, „Start und Ende von Planläufen“ – `CHRONIK_ARTEN`); darunter „… Ereignisse im Zeitraum: …“ (`chronikSumme`) bzw. „Im gewählten Zeitraum ist in den Planläufen nichts geschehen, das zu dieser Auswahl passt – es gibt nichts zu exportieren.“ – dann sind PDF und Excel gesperrt. Gibt es Nachträge (`Chronik.nachtraege`: Erledigungen und Nacharbeit mit einem Ist vor dem Zeitraum, die im Zeitraum erfasst wurden – dieselben Filter, dieselbe Doppelerkennung), steht darunter „… Ereignisse vor dem … wurden erst im Zeitraum erfasst: …“ (`nachtragSumme`; bei einem „… Ereignis vor dem … wurde erst im Zeitraum erfasst: …“) mit dem Kästchen „Als Nachträge aufnehmen“ (`ChronikWahl.nachtraege`, vorgewählt); gehen sie mit, sind PDF und Excel auch ohne Ereignis im Zeitraum frei, und der Satz endet mit „…, das zu dieser Auswahl passt.“ Der Tag der Erfassung kommt im laufenden Durchlauf aus `abschlussInfo`, für frühere aus dem Änderungsprotokoll (`erfasstLautProtokoll`: genau ein Abschluss des Schritts im Durchlauf mit demselben Ist bzw. die Zeile des Rücksprungs, den er auslöste; nicht eindeutig – kein Nachtrag). Gebildet in `src/bereiche/planlauf/domain/chronik.ts` (`chronikBilden`) aus allen Planläufen des Projekts: Ausführungen (laufender und frühere Durchläufe, erledigt oder übersprungen, am Tag des Ist; mit einer Antwort `nacharbeit` als „Nacharbeit“), vorbereitete E-Mails (`erinnerungen`, am Tag der Erfassung; Anlass „überfällig“ als „Mahnung“) und Änderungsprotokoll (`ProtokollEintrag.art` `termin` bzw. `planlauf`, Einträge früherer Fassungen am Text erkannt – `TERMIN_TEXTE`, `SCHRITT_ZEILE` für ergänzte und entfernte Schritte, `PLANLAUF_TEXTE`); eine Änderung am Projekt („Projekt: …“), die mehrere der gefilterten Planläufe betrifft, steht einmal mit deren Zahl („… Planläufe“, `projektEinmal`; in Excel unter „Titel“, Planpaket, Plancode, Index/Ausgabe und Gewerk leer) und zählt einmal; Gleiches eines Vorgängers am selben Eintrag (`kennung`: Text ohne Durchlauf und weiteren Weg, Tag, Person) nur einmal, wenn es zur selben Zeit erfasst wurde oder die Zeit auf einer Seite nicht bekannt ist (`Fundstellen`) – im selben Lauf zählt jedes Ereignis; was ein Lauf mit dem Stand eines anderen Eintrags übernahm (`laufUebernehmen` – herausgelöster bzw. einzeln weitergeführter Plan, wieder gebündelte Pläne; Vermerk `UEBERNAHME_VERMERK` in `engine.ts`), steht nur bei der Quelle, etwa beim Verzeichnis – ein späteres Herauslösen ändert die Chronik eines vergangenen Zeitraums nicht –, ohne Quelle (Verzeichnis gelöscht) einmal beim ersten Plan. Excel (`chronikBlatt`): Blatt „Chronik“, A1 „Projekt: …“, A2 „Chronik vom … · Stand: …“, A3 Summe und Filter, Kopfzeile in Zeile 5 „Datum“, „Art“ („Erledigt“, „Nacharbeit“, „E-Mail“, „Mahnung“, „Termin“, „Planlauf“), „Planpaket“ („ohne Planpaket“), „Plancode“, „Index/Ausgabe“, „Titel“, „Gewerk“, „Schritt“, „Was geschah“, „Person“; mit Nachträgen in A3 zusätzlich „dazu … Nachträge zu früheren Zeiträumen (Blatt „Nachträge“)“ und das zweite Blatt „Nachträge“ (`nachtraegeBlatt`): A2 „Nachträge zu früheren Zeiträumen – vor dem … geschehen, erfasst vom … · Stand: …“, A3 ihre Summe und der Filter, dieselben Spalten mit „Erfasst am“ hinter „Datum“, eigener Filter und eigene feste Kopfzeile. PDF (`chronikHtml` mit `EXPORT_STIL` und `CHRONIK_STIL`): Kopf „Planläufe – Chronik vom … · Stand: …“ mit Summe und Filter, je Tag eine Zeile (Wochentag und Datum), Spalten „Art“ (Abzeichen, Mahnung rot), „Eintrag“, „Schritt“, „Was geschah“, „Person“, ohne Ereignis „Im Zeitraum ist in den Planläufen nichts geschehen.“, Fuß „Erzeugt mit KaPlan am …“ mit der Erklärung von Tag und Person; mit Nachträgen im Kopf „dazu … Nachträge zu früheren Zeiträumen“ und am Ende der Abschnitt „Nachträge zu früheren Zeiträumen“ („… – vor dem … geschehen, erst im Zeitraum erfasst“) als gleiche Tabelle mit der letzten Spalte „Erfasst am“, im Fuß „Nachträge sind in der Summe des Zeitraums nicht mitgezählt.“ Dateiname `chronikDateiname` („Planlauf-Chronik-…-…-bis-…“). **Terminmatrix** (nur Excel; Hinweis „Nur Excel: je Plan bzw. Eintrag mit aktuellem Planlauf eine Zeile mit Planpaket, Plancode, Index/Ausgabe, Titel und Gewerk, je Schritt eine Spalte – erledigte Schritte mit dem Ist-Datum, offene mit dem Soll-Datum „(Soll)“, übersprungene leer; anstehende sind orange, wenn sie demnächst fällig, und rot, wenn sie überfällig sind. Gleichnamige Schritte teilen eine Spalte; abgebrochene Planläufe fehlen, mitlaufende Pläne zeigen die Termine ihres Verzeichnisses.“; „PDF“ gesperrt mit dem Tooltip „Die Terminmatrix gibt es nur als Excel.“): gebildet in `src/bereiche/planlauf/domain/terminmatrix.ts` (`terminmatrixBilden` – Zeilen wie die Kurzfassung aus `berichtBilden`, nur aktuelle Planläufe; Spalten die Schritte aller Läufe in der Reihenfolge ihres ersten Auftretens im Verlauf, `pfad`, gleichnamige ohne Groß-/Kleinschreibung in einer Spalte), Blatt „Terminmatrix“ (`terminmatrixBlatt`): A1 „Projekt: …“ (`projektKopf`), A2 „Stand: …“, die Zahlen wie in der Kurzfassung (`blattZahlen`), „erledigte Schritte mit Ist-Datum, offene mit Soll-Datum „(Soll)“, übersprungene leer“ und „anstehende: demnächst fällig orange, überfällig rot“, Kennspalten Planpaket, Plancode, Index/Ausgabe, Titel, Gewerk, erst die laufenden Planläufe, dann die abgeschlossenen (grün) ohne Zwischenzeile; Soll-Termine sind wie die Ist-Termine Excel-Daten, „(Soll)“ steht im Zahlenformat (`SOLL_FORMAT`); anstehende Schritte sind nach ihrer Ampel gefärbt (`fristStil`, wie die Frist der Kurzfassung); endet der Verlauf eines laufenden Planlaufs in einem Rücksprung, zählt der weitere Weg laut Prognose mit dem voraussichtlichen Soll mit (`prognoseNachVerlauf` in `src/bereiche/planlauf/domain/simulation.ts`; ob die Matrix leer ist, fragt der Dialog über `terminmatrixZeilen`, ohne Prognose); Dateiname `terminmatrixDateiname` („Planlauf-Terminmatrix-…“), Kurzmeldung „Excel-Datei wurde erzeugt.“. Karte „Projekt archivieren“ mit „Archivieren“ (`ArchivKnopf`, 9.3; die Karte steht nur, wenn es etwas zu archivieren gibt – `useArchivierbar`: nicht archiviert und dem Register bekannt). Karte „Projekt löschen“ („Entfernt Pläne, Funktionen und Planläufe dauerhaft“; danach führt `navigate` zur Projektliste). |

### 2.3 Planlauf

`src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx`: Oben „Zurück“ (Symbol `zurueck`) – dorthin,
woher der Lauf geöffnet wurde, Tooltip aus `ZURUECK_TITEL` in `src/bereiche/planlauf/App.tsx`:
„Zurück zur Planliste“, „Zurück zu „Fristen & Erinnerungen““, „Zurück zur Übersicht“, ohne
Herkunft „Zurück zu den Planläufen des Projekts“. Planliste, Reiter „Planläufe“ und Fristenliste
stehen nach der Rückkehr aus einem Planlauf so da, wie sie verlassen wurden
(`src/bereiche/planlauf/lib/listenZustand.ts`): Ihren Zustand – Suche, Filter, Gliederung,
Sortierung, Auf- und Zugeklapptes, Auswahl – halten `src/bereiche/planlauf/pages/Fristen.tsx`,
`src/bereiche/planlauf/pages/projekt/Plaene.tsx`, `src/bereiche/planlauf/pages/projekt/Uebersicht.tsx`
und `src/bereiche/planlauf/components/PlanlaufListe.tsx` mit `useGemerkt` in einer
Modulvariablen (nicht in der Adresse, nicht im Bestand, nicht im `localStorage`); aufgebaut wird
damit nur, wenn `rueckkehrIn` eine Rückkehr erkennt – die Seite davor war ein Planlauf mit dieser
Liste als Herkunft, erreicht über „Zurück“ im Planlauf oder über den Browser (`Wechsel` aus
`useRoute`, `src/bereiche/planlauf/lib/router.ts`) –, oder wenn die Projektliste einen gefundenen Plan
öffnet: `planlisteMitSuche` belegt die Planliste dann allein mit dieser Suche vor; sonst gilt die Vorgabe. Gemerkte Filter, die
die Auswahllisten nicht mehr führen, setzen Fristenliste, Planliste (das Gewerk) und Reiter „Planläufe“
beim Aufbau zurück.
`src/bereiche/planlauf/App.tsx` merkt beim Öffnen eines Planlaufs aus einer Liste Rollposition und
geöffnete Zeile (`stelleMerken`; die Öffner tragen `data-lauf-oeffner`) und stellt beides nach der
Rückkehr wieder her (`stelleWiederherstellen`, mit Fokus); „Zurück“ führt in die Fristenliste mit
dem gemerkten Statusfilter in der Adresse (`gemerkterWert`).
Die Kopfzeile nennt über dem Namen des Laufs „Projektnummer · Projektname“ (ohne Nummer nur den
Namen; `kopfzeile` in `src/bereiche/planlauf/App.tsx`).
Kopf mit dem Titel „Nummer · Titel“ des Eintrags (ohne Nummer nur der Titel, `eintragName` in
`src/bereiche/planlauf/components/common.tsx` – ebenso in Übersicht und Fristenliste, in den
Auswahlfeldern von Eintrags- und Paketdialog und in den Sammelaktionen der Planliste) samt
„(Index …)“ bzw. bei einem Planverzeichnis
„(Ausgabe …)“, sofern einer vergeben ist (`INDEX_LABEL` in `src/bereiche/planlauf/domain/types.ts`;
ein abgelöster oder abgebrochener Lauf nennt seinen eigenen Index, ohne Eintrag steht der Name des
Laufs), darunter nur „Start: …“ und „Vorlage: …“ (ohne Eintrag davor „ohne Plan“), Status,
„Fortschritt“ (Prozentwert aus `fortschritt` in `src/bereiche/planlauf/domain/engine.ts`; die
Unterzeile zählt die Schritte über denselben Weg – die erledigten im Verlauf und, was laut
`prognose` in `src/bereiche/planlauf/domain/simulation.ts` noch aussteht, nach einem Rücksprung
samt der Wiederholung: „… von … Schritten erledigt“, bei Fristen im Lauf mit dem Zusatz „nach
Fristen gewichtet“ und dem Tooltip „Der Prozentwert zählt über den voraussichtlichen Weg bis zum
Ende, gewichtet nach den Fristen der Schritte – nach einem Rücksprung zählt die Wiederholung mit.“;
ein abgeschlossener Lauf „… von … Schritten im Verlauf erledigt“), „Freigabe voraussichtlich“ bzw. „Freigabe erteilt am“ (Schritt mit
Freigabe-Nr. laut `freigabeVon` in `src/bereiche/planlauf/domain/nachweis.ts`; erteilt mit dem
Freigabedatum von Hand, `RunStep.freigabeDatum`, sonst dem Ist – weicht es ab, nennt die Unterzeile
„„…“ · Ist …“; ohne Freigabe
„Freigabe voraussichtlich“ bzw. bei einem beendeten Lauf „Freigabe“ mit „–“ und „kein Schritt
mit Freigabe-Nr.“, „laut Prognose nicht erreicht“ oder „nicht erteilt“, je nachdem, ob der
Workflow einen solchen Schritt hat – `hatFreigabeschritt` – und ob der Lauf noch läuft),
„Ende voraussichtlich“ (wie der Terminnachweis) bzw.
„Abgeschlossen am“ samt geplantem Ende (Unterzeile „geplant …“; lässt sich das Ende des
Basisplans nicht nachrechnen, „geplantes Ende nicht berechenbar“, ohne Basisplan „ohne
Basisplan“), „Verzug gegenüber Basis“ (`basisVerzugText` in
`zaehlweise.ts`: „im Plan“, „… früher“) und dem am stärksten überfälligen Schritt; weichen
Schritte vom Workflow ab (`abweichendeSchritte` in
`src/bereiche/planlauf/domain/workflowVergleich.ts`: gekennzeichnet über `RunStep.abweichung` und ohne
Gegenstück gleicher Bezeichnung, Art, Frist und Funktion im Workflow, wie er heute ist – im
parallelen Block und außerhalb getrennt, jeder Schritt des Workflows zählt einmal; ist der Workflow
gelöscht, gilt die Kennzeichnung), der Hinweis „Ein Schritt weicht“ bzw. „… Schritte weichen“ „vom
Standard-Workflow ab. Änderungen wirken nur in diesem …“ Planlauf – führt der Planlauf an einem
abweichenden Schritt vorbei (`abweichendAbseits` in `PlanlaufDetail.tsx`: offen außerhalb des
Verlaufs, nie erledigt, ohne Historie und in den ausstehenden Ausführungen der `prognose` –
derselben wie für den Fortschritt – nicht enthalten; etwa ein eingefügter hinter einer Entscheidung,
die anders ausging. Während einer Nacharbeit, etwa nach „Nein“ der formalen Prüfung, rechnet die
Prognose die Schritte hinter dem Rücksprung ein – sie werden nicht genannt; ein abgeschlossener
Lauf hat keine Prognose, dort zählt allein der Verlauf), nennt der Hinweis ihn beim Namen, gefolgt von „liegt nicht
im aktuellen Verlauf – auf dem gewählten Weg wird der Schritt nicht durchlaufen.“ (mehrere: „liegen
nicht im aktuellen Verlauf – auf dem gewählten Weg werden die Schritte nicht durchlaufen.“; an
einem beendeten Lauf „lag nicht im Verlauf – der Schritt wurde nicht durchlaufen.“ bzw. „lagen
nicht im Verlauf – die Schritte wurden nicht durchlaufen.“); ist die Bemerkung des
Eintrags gefüllt, steht sie darunter als „Bemerkung“ (`PlanDocument.bemerkung`, der Export führt sie nicht – geändert
im Eintragsdialog). Dann
Verlaufskette und Schrittliste („Prozessschritte“ – „Die Frist zählt ab dem Ist des
vorherigen Schritts.“; im Kopf der Karte „Schritt
einfügen“, solange der Lauf nicht beendet ist). Unter dem
Ablauf stehen Schritte außerhalb des Verlaufs getrennt: schon durchlaufene (Historie oder
begonnen) unter „Früher durchlaufen (vor dem Rücksprung):“, nie durchlaufene unter „Nicht im
aktuellen Verlauf:“ (`.pl-abseits`; ein
abweichender Schritt trägt dort wie in seiner Zeile das Kennzeichen „Abweichung“). Die
Schrittliste folgt den Abschnitten aus `verfolgen` (`ablauf.ts`): ein paralleler
Block erscheint als Gruppe mit dem Kopf „Parallel · … Zweige“ bzw. bei einem
benannten Block „… · parallel, … Zweige“ (`blockTitel`) („Die Zweige laufen
gleichzeitig.“, „Weiter, wenn alle Zweige erledigt sind.“), je Zweig mit Namen
(sonst „Zweig …“), Stand, Zweig-Rücksprung, Ausstieg
und abgeschnittenen Schritten. Aktionen an jedem anstehenden Schritt
(`aktuelleSchritte`; ein abgebrochener Lauf hat keine): **Erledigt** – bei einer
Entscheidung „Erledigt mit „…““ nach der gewählten Antwort, daneben das Feld
„Ist“ (`.pl-ist-feld`, Vorgabe und Höchstwert heute; liegt es vor dem Eingang,
steht „vor dem Eingang (…)“ daneben, am ersten Schritt im ersten Durchlauf „vor dem geplanten
Beginn (…) – die Fristen danach zählen ab dem Ist“ (`vorEingangText` in
`src/bereiche/planlauf/components/SchrittStatus.tsx`) – ist der Eingang das Ist des Vorgängers
(`eingangsVorgaenger` in `PlanlaufDetail.tsx`: der erledigte bzw. übersprungene Vorgänger im
Verlauf, nach einem parallelen Block der zuletzt abgeschlossene; nicht am ersten Schritt, nicht
nach einem Rücksprung oder einer erneuten Bearbeitung – „Wieder öffnen …“ mit neuem Durchlauf,
`wiedereingang` –, nicht bei einem von Hand geänderten Eingang; nach „Wieder öffnen …“ als
Korrektur gilt der Vorgänger weiter), nennt die
Warnung dessen Namen und Tag („wurde am“ … „erledigt“ bzw. „übersprungen“), und der Knopf
„Vorgänger berichtigen …“ öffnet „Schritt anpassen“ des Vorgängers; zieht dort der Eingang mit
(„Eingang der Nachfolger ebenfalls anpassen?“), entfällt die Warnung, und der Tastaturfokus geht
an „Erledigt“ des Schritts, `fokusInListeHalten` mit `data-schritt-id`) –, **Überspringen**, **Erinnern** (E-Mail
vorbereiten; nicht an Schritten der eigenen Person, an einem eigenen
Versandschritt stattdessen „Versandmail …“), an einem Schritt „Formale Prüfung“ zuletzt
**Prüfbericht erstellen …** (Symbol `protokoll`, Tooltip „Prüfbericht zur formalen Prüfung als PDF –
ändert nichts am Ablauf; gespeichert wird nur der Tag der Erstellung“; `pruefberichtMoeglich` in `src/bereiche/planlauf/domain/pruefbericht.ts`,
erkannt am Namen; ebenso am erledigten Schritt hinter „Wieder öffnen …“; Dialog siehe *Prüfbericht
zur formalen Prüfung* unten).
Verschwindet der Knopf nach „Erledigt“ bzw. „Überspringen“ mit seinem Schritt (auch nach einem
Rücksprung und erst nach einem Dialog), geht der Tastaturfokus an den Knopf des nun anstehenden
Schritts (`fokusInListeHalten` mit `data-schritt-aktion`, `data-fokus-liste` an der Karte
„Prozessschritte“).
Die Antworten einer Entscheidung
zeigen ihren Weg als Tooltip (`antwortWeg` in `SchrittStatus.tsx`). Je Schritt stehen Frist, Soll,
Ist (einen Eingang zeigt die Schrittliste nicht, auch nicht bei den früheren Durchläufen – er
steht nur in „Schritt anpassen“, als „Eingang“ bzw. „Wiedereingang (aus Rücksprung)“), Verzug bzw. Abweichung (Frist und Verzug in Arbeitstagen mit ausgeschriebener Einheit, `tageText`
in `zaehlweise.ts` – „Frist: “, „Verzug: “, „… nach dem Soll“), Seite, die beim Abschluss festgehaltene Person,
die vorbereiteten E-Mails des laufenden Durchlaufs („… vorbereitet am …“ mit ihrer Art –
„Erinnerung“, „Mahnung“, „Versandmail“, „E-Mail zur Übergabe“ oder „E-Mail“, `emailArt` in
`email.ts` –, `erinnerungText` in
`src/bereiche/planlauf/components/common.tsx`, Datum zweistellig; bei mehr als dreien „… frühere
E-Mails“ und die letzten drei) und aufklappbar die
früheren Durchläufe aus `historie`. Eingeklappt nennt eine erledigte Zeile „Ist …“, eine
übersprungene „Übersprungen am …“ – mit dem neutralen grauen Symbol `uebersprungen`
(`src/shared/icons.tsx`, `.step-num.uebersprungen` in `src/shared/global.css`) statt des grünen
Hakens –, eine mit Prüfbericht dazu „Prüfbericht erstellt am …“
(`RunStep.pruefberichtErstellt`; in den Details und bei früheren Durchläufen „Prüfbericht erstellt
am: …“). Eine erledigte Zeile nennt eingeklappt außerdem, wie der Schritt ausging: an einer
Entscheidung „Antwort „…““ (`massgeblicheAntwort` in `src/bereiche/planlauf/domain/ablauf.ts`),
mit erfasstem Nachweis dessen Text aus `nachweisText` (`src/bereiche/planlauf/domain/types.ts`,
Freigabe- bzw. Prüfbericht-Nr., mit Freigabedatum „… vom …“) und ab dem zweiten Durchlauf
„…. Durchlauf“; eine übersprungene nennt weder Antwort noch Nachweis. Aufgeklappt ist an einer
übersprungenen Entscheidung keine Antwort gewählt; folgt der Ablauf nicht dem Weg der ersten, steht
dort wie unter „Frühere Durchläufe“ „weiter wie bei „…““ (`antwortAngabe` in
`src/bereiche/planlauf/domain/types.ts`, auch für Protokoll, Chronik und Terminnachweis; am
erledigten Schritt liefert sie „Antwort „…““). Abgeschlossene Schritte bieten **Wieder
öffnen …**: Dialog „Schritt wieder öffnen“ („Wie soll der Schritt wieder
geöffnet werden?“) mit „Korrektur“ – nur solange kein Nachfolger ein Ist hat
(`wiederOeffnenArt` in `abschluss.ts`) – oder „Erneute Bearbeitung“ mit
„Eingang des neuen Durchlaufs“ („Höchstens heute – ab diesem Tag zählt die Frist des Schritts
erneut.“; ein Tag nach heute: „Der Eingang darf nicht in der Zukunft liegen.“) und „Verursacht durch“
(die vier Seiten, Vorgabe „Planer“; „Dieser Seite rechnet der Terminnachweis die erneut durchlaufenen
Schritte zu – dort unter „Ursache der Nacharbeit“ änderbar.“); Store `wiederOeffnen`. Die Seite
speichert `rueckSprungAnwenden` (`engine.ts`) am beendeten Durchlauf des geöffneten Schritts
(`SchrittDurchlauf.oeffnungSeite`), nicht an den mit ihm zurückgesetzten; zu sehen unter „Frühere
Durchläufe“ („Erneute Bearbeitung verursacht durch:“, `FruehereDurchlaeufe`) und im Protokoll („… wieder
geöffnet – erneute Bearbeitung, Durchlauf 2, Eingang …, verursacht durch PLM (5 Schritte
zurückgesetzt)“).
Jede Zeile **Anpassen**
(„Schritt anpassen“: Bezeichnung, Art, Funktion – „Verantwortlicher“ („Prüfer werden hier
ergänzt (z.B. Erdungsprüfer)“), gewählt in `FunktionsAuswahl`
(`src/bereiche/planlauf/components/FunktionsAuswahl.tsx`: Liste mit Suche, nach Art gegliedert, mit
den Gewerken, dazu „– keine Funktion –“) –, zuständige Person – „– laut
Funktion –“ –, Frist in Arbeitstagen – `Frist (…)` mit „Arbeitstage“
aus `tageEinheit` in `src/bereiche/planlauf/domain/zaehlweise.ts` –, Eingang – nicht am offenen
ersten Schritt, dessen Eingang Start und Eingang Soll folgt (`istErsterSchritt` in `engine.ts`); sonst
„Tatsächlicher Eingang – höchstens heute; ab hier zählt die Frist.“, am erledigten ersten Schritt
„Geplanter Beginn – ab hier zählt die Frist dieses Schritts.“, dort wie am Wiedereingang und an einem
geschätzten Eingang mit „Höchstens heute.“ am Ende; einen auf einen Tag nach heute geänderten weist das
Speichern ab: „Der Eingang darf nicht in der Zukunft liegen.“, ein schon gespeicherter künftiger
Eingang sperrt unverändert nichts, `eingangKuenftig` in `SchrittDialog`) –,
„Ist-Termin“ nur bei erledigten Schritten („Tag der Erledigung – höchstens heute“; ein Ist nach
heute weist das Speichern ab: „Das Ist-Datum darf nicht in der Zukunft liegen.“, ein geändertes mit
einem Jahr vor 1900 mit „Bitte das Ist-Datum angeben.“; liegt es vor dem
Eingang, ein Hinweis: „Für die Nachfolger zählt dann der Eingang als Abschluss.“, am ersten Schritt im
ersten Durchlauf „Für die Nachfolger zählt das Ist; ein Eingang, der schon feststeht, ändert sich nicht
von selbst.“),
„Soll-Termin festsetzen“ – „Überschreibt die Fristenrechnung ab diesem Schritt –
keine Abweichung vom Workflow.“, dazu „Grund (freiwillig)“ (`sollGrund` in
`domain/types.ts`; `sollSeite` tragen nur Schritte aus früheren Fassungen, es bleibt, solange das
Soll von Hand mit demselben Datum gilt); neben dem Datumsfeld der Termin mit ausgeschriebenem
Wochentag, und ist der Termin ein anderer als der gespeicherte und fällt auf, darunter ein
Hinweis, der das Speichern nicht sperrt (`SollWochentag`, `SollHinweise` in
`src/bereiche/planlauf/components/SollHinweise.tsx`, wie im Dialog „Soll vorgeben“ der
Fristenliste, 2.1): „Der Termin liegt in der Vergangenheit – … damit sofort … überfällig.“ (an
einem Schritt, der noch nicht ansteht, „Der Termin liegt in der Vergangenheit – der Schritt ist
damit überfällig, sobald er ansteht.“; an einem erledigten Schritt nicht), „Der Termin liegt mehr
als ein Jahr in der Zukunft – bitte das Jahr prüfen.“, „Der Termin liegt vor dem Eingang des Schritts (…).“, „Der
Termin fällt auf einen … – kein Arbeitstag.“ bzw. „Der Termin fällt auf einen freien Tag des
Projekts – kein Arbeitstag.“ –, Bemerkung, Nachweis; kein Statusfeld). Unterzeile
„Änderungen gelten nur für diesen Planlauf“; „ (individuelle Abweichung)“ hängt
sie an, wenn der Schritt mit den Angaben im Formular „Abweichung“ heißt (`abweichendeSchritte`;
im Dialog „Schritt einfügen“ stets) – entspricht er dem Workflow wieder, entfällt sie. Gekennzeichnet
(`abweichung`) wird er beim Speichern, wenn sich Bezeichnung, Frist, Funktion oder Art ändert
(`weichtAb` in `SchrittDialog`,
`src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx`); Person, Nachweis, Bemerkung, Eingang, Ist
und ein Soll von Hand zählen nicht. „Schritt einfügen“ kennzeichnet allein den neuen Schritt
(`schrittImLaufEinfuegen` in `ablauf.ts`), beim Start eines Planlaufs setzt
`laufSchritteAusVorlage` (`engine.ts`) das Kennzeichen über `ohneGegenstueck`. Ein Soll von Hand
setzt `abweichung` nicht. Der Grund steht im Änderungsprotokoll („Soll von „…“
von Hand gesetzt: …“ mit „(Grund: …)“ – bei einer Seite aus einer früheren Fassung auch „auf
Wunsch von …“ –, geänderte Angaben:
„Angaben zum Soll von „…“ geändert: …“, `protokoll.ts`), am Soll „(von Hand:
…)“ und im Terminnachweis (siehe dort); im beendeten Durchlauf bleibt er
festgehalten, ein Rücksprung setzt ihn mit dem Soll zurück. Ein von Hand
gesetztes Soll bleibt auch stehen, solange der Schritt außerhalb des Verlaufs
liegt, und gilt, sobald er erreicht wird; das Kennzeichen `sollManuell` gibt es
nur mit Datum – ohne nimmt `recalcSollDaten` (`engine.ts`) es zurück. Ändert sich
dabei ein Eingang oder Ist, fragt „Eingang der Nachfolger ebenfalls
anpassen?“; gespeichert wird in einem Aufruf von `aenderungenAnwenden`. Zur Wahl der Funktion stehen die Funktionen des Gewerks
des Eintrags und die übergreifenden, je Bezeichnung einmal
(`funktionenFuerGewerk` in `engine.ts`); eine bereits gesetzte Funktion bleibt
wählbar. Beim Lauf eines Planverzeichnisses steht unter dem Kopf die Karte
**Pläne dieses Verzeichnisses**, zunächst zugeklappt, mit der Zahl der
mitlaufenden Pläne und der Pläne mit eigenem Lauf. Läuft der gebündelte Lauf,
bietet sie **Alle Pläne einzeln weiterführen …** (`verzeichnisAufteilen`) und
je mitlaufendem Plan **Herauslösen …** (`planHerausloesen`); Pläne mit eigenem
Lauf haben **Planlauf öffnen**. Gibt es solche Pläne, steht dort auch **Pläne
wieder bündeln …** – ebenso auf der Seite eines bereits aufgeteilten Laufs;
entsteht dabei ein neuer Verzeichnislauf, öffnet die Seite ihn. Ist der
aktuelle Lauf des Verzeichnisses abgeschlossen, steht statt des Knopfs der Satz
mit dem Weg über „Neue Ausgabe …“ (`BUENDELN_ABGESCHLOSSEN`, siehe 2.2). Ein
aufgeteilter Lauf zeigt statt der roten Abbruchmeldung den Hinweis „In
Einzelläufe der Pläne aufgeteilt am …“, der eigene Lauf eines wieder
gebündelten Plans „Wieder im Planlauf des Verzeichnisses gebündelt am …“.
Weiter: **Schritt einfügen** (nur an Stellen, hinter denen nichts erledigt ist
– `einfuegenMoeglich` in `ablauf.ts` –, im Block in den Zweig des gewählten
Schritts, „am Ende von Zweig …“ (bei benannten Zweigen „am Ende von „…““) oder
„nach dem parallelen Block (bevor es weitergeht)“; „– an den Anfang –“ nur, wenn
der Eintrag kein Eingang Soll hat, sonst ergänzt der Hinweis am Feld „Vor dem
ersten Schritt geht es nicht, solange der Eintrag ein Eingang Soll hat – es gilt
für den ersten Schritt.“; hinter einer Entscheidung mit mehreren Antworten hängt der neue
Schritt nur an der maßgeblichen – gewählt, sonst die erste (`haengtAn` in `PlanlaufDetail.tsx` über
`massgeblicheAntwort`) –: der Eintrag der Auswahl nennt sie mit „– auf die Antwort „…““, und unter
dem Feld steht „Der Schritt folgt nur auf die Antwort „…“ von „…“ – bei … wird er nicht
durchlaufen.“, als Warnung, solange die Entscheidung aussteht, sonst als Hinweis mit dem Zusatz
„ist schon abgeschlossen; das zählt erst, wenn die Entscheidung noch einmal ansteht.“; Store `schrittImLaufEinfuegen`; eine eingefügte
Entscheidung hat das Feld „Antworten“ – vorbelegt aus `standardAntworten`
(`workflowGraph.ts`): „Ja“ mit dem bisherigen Weg der Stelle, „Nein“ zurück zum
Schritt, hinter dem eingefügt wird, mit „Nacharbeit“ (bei einer anderen Stelle
zieht diese Vorbelegung mit, `ortWechseln`); je Antwort Text, Weg
(jeder Schritt des Laufs, den die Ablaufregeln an der Stelle zulassen – ausgeschlossen ist nur
ein anderer Zweig desselben parallelen Blocks, `rueckZiele` in `PlanlaufDetail.tsx` über
`nachfolger`: „Zurück zu …“ bis zur Einfügestelle, „Weiter zu …“ dahinter, „Zu „…“ (nicht im
bisherigen Verlauf)“ für Schritte außerhalb des bisherigen Wegs, „Planlauf beenden“ bzw. „Zweig
beenden“), „Nacharbeit“,
„Antwort … entfernen“ (mindestens zwei) und „Antwort“; steht der neue Schritt
hinter einem Versandschritt (`versandSchrittVor` in `email.ts`), warnt „„…“ ist
ein Versandschritt: Seine Versandmail geht dann an die Zuständigen des neuen
Schritts …“; steht der Schritt, vor den der neue kommt, schon an, warnt „„…“ steht seit … an und wird
unterbrochen – danach beginnt die Frist neu.“ (mit Soll von Hand statt des letzten Satzteils „das von
Hand gesetzte Soll … bleibt.“; `unterbrocheneSchritte` in `abschluss.ts` an der Probe, nicht am ersten Schritt im ersten Durchlauf) – `schrittErgaenzen` (`abschluss.ts`) hält ihn am neuen Schritt fest
(`RunStep.unterbrochen`: Bezeichnung, Seite, Person, Eingang, Tag der Unterbrechung, Soll; wird vor
einem eingefügten noch einer eingefügt, gehen dessen Angaben mit), und die Protokollzeile
„Schritt „…“ ergänzt (…)“ nennt ihn („– „…“ unterbrochen, lag seit … bei …“);
der neue Schritt bekommt die E-Mail-Regeln aus `uebergabeRegeln`
(`mailRegeln.ts`), der Dialog nennt sie („Nach dem Erledigen wird eine E-Mail an
die danach Zuständigen vorgeschlagen.“ bzw. je Antwort), Kurzmeldung „Schritt
eingefügt – als Abweichung markiert, mit E-Mail an die danach Zuständigen.“
bzw. „Schritt eingefügt – als Abweichung markiert.“), Antwort einer Entscheidung
wählen, **Eintrag bearbeiten …** (derselbe Eintragsdialog wie in der Planliste, `PlanDialog` aus
`Plaene.tsx`; „Planlauf öffnen“ fehlt dort für den offenen Lauf, nach dem Löschen des Eintrags geht es
zu den Planläufen), **Workflow ändern …**, **Planlauf abbrechen** (`src/bereiche/planlauf/components/AbbruchDialog.tsx`:
ersatzlos oder mit neuem Index bzw. neuer Ausgabe – dann fragt er dieselben Felder ab wie „Neuer
Index …“ (`useNeuerIndexFormular` in `src/bereiche/planlauf/components/NeuerIndexDialog.tsx`):
„… des neuen Planlaufs“ (Index bzw. Ausgabe), „Eingang Soll des neuen Index“ bzw. „Eingang Soll der neuen Ausgabe“,
vorbelegt nur mit einem noch nicht verstrichenen bisherigen Eingang Soll, der Hinweis nennt es
(„Bisher …“) und warnt „Das Datum liegt in der Vergangenheit – der erste Schritt wäre sofort
überfällig.“; leer gelten die Termine ab heute; und „Workflow des neuen Planlaufs“ („Wie bisher: „…“
(… Schritte)“ oder ein Workflow des Projekts); ein Nachfolgelauf startet in einem Schritt,
`neuerIndexStarten` setzt Index und Eingang Soll am Eintrag, bevor `mitBasis` den Basisplan
festlegt, und der abgebrochene Lauf behält seine Soll-Termine – `recalcRun` lässt ihn stehen – und
sein Eingang Soll (`eingangSollFest`, gelesen über `eingangSollDesLaufs` in `domain/types.ts`))
und **Lauf löschen** (`LaufLoeschenDialog` in `PlanlisteAktionen.tsx`: „Planlauf löschen?“ mit Warnung
bei Ist-Daten bzw. Protokoll, dem Hinweis, dass der Eintrag in der Planliste bleibt – bei einem
Eintrag mit eigenem Planlauf (`hatEigenenPlanlauf`) ohne weiteren Lauf mit dem Zusatz „dort lässt sich
ein neuer Planlauf starten“ –, und bei einem laufenden Lauf mit solchen Daten „Stattdessen ersatzlos
abbrechen …“). „Workflow
ändern …“ öffnet „Workflow ändern und neu starten“: oben der Hinweis, was geschieht, mit „Verzug
aus dem bisherigen Lauf steht danach am ersten offenen Schritt; im Terminnachweis ordnen Sie ihn
mit „Zuordnen …“ der richtigen Seite zu.“ (`VERZUG_NACH_NEUSTART` aus
`src/bereiche/planlauf/components/PlanlisteAktionen.tsx`) und, solange der Workflow des Laufs
gewählt ist und Schritte des Laufs von dem abweichen, was der neue bekommt (`abweichendeSchritte`),
oder dem Lauf davon welche fehlen (`fehlendeSchritte`, beide in
`src/bereiche/planlauf/domain/workflowVergleich.ts` – am Lauf entfernt oder im Workflow
hinzugekommen; ein nur umbenannter fehlt nicht), davor ein Satz „Der neue Lauf …“: „übernimmt eigene
Anpassungen nicht“, „enthält den Schritt …, der im bisherigen fehlt“ (mehrere beim Namen, ab vier mit
ihrer Zahl) oder beides mit „und“, dann „Workflow“ (Auswahl aus `workflowOptionen`), „Erledigte Schritte
übernehmen“ (`erledigteUebernehmen` in `engine.ts` – ein Schritt, der schon im bisherigen Lauf
anstand, behält dabei seinen festen Eingang, `eingangAnstehenderUebernehmen`), „Eingang Soll“
(vorbelegt mit dem des Eintrags, auch wenn es zurückliegt – nur ein geändertes Datum wird am
Eintrag nachgetragen; Hinweis „Soll-Termin des ersten Schritts; gilt für den Eintrag – leer:
Termine ab dem Start“, bei einem zurückliegenden Datum ohne übernommene Schritte „Das Datum liegt
in der Vergangenheit – der erste Schritt wäre sofort überfällig.“), „Grund“ und
„Ablauf des neuen Planlaufs“ mit „Individueller Workflow“ (`LaufSchritte` in
`src/bereiche/planlauf/components/AblaufVorschau.tsx`; angepasste Schritte bleiben je Workflow
gemerkt, `useWorkflowWahl`); ein Feld für den Start gibt es nicht – der
neue Lauf behält den Start des bisherigen. „Neu starten“ beendet den Lauf
mit der Abbruchart `neu_gestartet` und legt einen neuen mit Name und Index des
Eintrags an (`planlaufNeuStarten` in `store/store.tsx`). Ein so beendeter Lauf
gilt wie ein aufgeteilter nicht als Abbruch (`laufUeberfuehrt`), behält seine
Soll-Termine (`recalcRun` lässt ihn stehen) und zeigt „Mit geändertem Workflow
neu gestartet am …“ mit „Aktuellen Planlauf öffnen“; der neue Lauf führt unter
„Frühere Läufe vor dem Neustart:“ zu den Läufen der Neustart-Kette vor ihm. Ein
abgebrochener Lauf ist schreibgeschützt: `beendet = run.status !== 'laufend'`
blendet alle Schaltflächen aus.

**Neuer Index nach dem Abschluss (Planänderung):** Im Kopf des aktuellen Laufs
(`istAktuellerLauf`) eines Eintrags mit eigenem Planlauf steht **Neuer Index …**
bzw. **Neue Ausgabe …** – beim laufenden wie beim abgeschlossenen; nach einem ersatzlosen Abbruch
startet ein neuer Index über den Eintragsdialog (`IndexFrage`, siehe 2.2, `plaene`)
(`NeuerIndexDialog` in `src/bereiche/planlauf/components/NeuerIndexDialog.tsx`,
Titel „Neuer Index“ bzw. „Neue Ausgabe“ aus `indexWorte`): die Felder wie beim Abbruch, dazu
„Grund des Abbruchs“ (laufend, Pflicht – „Bitte einen Grund angeben – der
laufende Planlauf wird abgebrochen.“) bzw. „Anlass der Änderung“ (abgeschlossen,
freiwillig), „Abbrechen“ und „Neuen Planlauf starten“ (Meldung „Neuer Planlauf
mit … gestartet.“, bei der neuen Ausgabe mit „… mit neuem Index“ für die Pläne, die einen
erhalten; wechselt, wer offene Schritte hat, folgt „… offene Schritte jetzt bei …“ –
`zustaendigkeitNeuerLaeufe` und `mitZustaendigkeitsText` in
`src/bereiche/planlauf/domain/zustaendigkeitsMeldung.ts`, ebenso im Abbruchdialog und nach
„Neu starten“ in „Workflow ändern und neu starten“; öffnet den neuen Lauf). Store `neuerIndexStarten`: Ein
laufender Lauf endet als abgebrochen (`neuer_index`), ein abgeschlossener bleibt
abgeschlossen mit Ist und Soll-Terminen und erhält `ersetztDurch` (Index, Datum,
Anlass) – `recalcRun` rechnet ihn nicht mehr nach; beide halten ihr Eingang
Soll fest (`eingangSollFest`), damit der Terminnachweis des alten Laufs nicht
mit dem des neuen Index rechnet. Der neue Lauf vermerkt „Nachfolger von „…““.
Von Hand gesetzte Personen gehen nicht in den neuen Lauf mit (`schritteFuerNeuenLauf` in
`engine.ts` setzt Person und „von Hand“ zurück, `zustaendigkeitenNachziehen` besetzt nach);
ebenso wenig Nachweis-Nr., Freigabedatum und der Tag des Prüfberichts (`neueLaufFelder` in
`engine.ts`; „Erledigte Schritte übernehmen“ behält sie an den übernommenen Schritten,
`erledigteUebernehmen`).
Bei der neuen Ausgabe eines gebündelten Planverzeichnisses listet der Dialog dessen
mitlaufende Pläne unter „Pläne der Ausgabe (…)“ („Sie laufen im Planlauf des Verzeichnisses
mit. Neuer Index leer: Der Index des Plans bleibt.“) mit je einem Feld „Neuer Index“; sie
übernehmen das neue Eingang Soll („Die mitlaufenden Pläne übernehmen es.“), herausgelöste
nennt „Mit eigenem Planlauf herausgelöst: …“ („Ihren neuen Index erfassen Sie einzeln über
„Neuer Index …“.“). Das Protokoll des bisherigen Laufs vermerkt „Zur Ausgabe … gehörten: … –
mit Ausgabe … neuer Index: …“ bzw. „… behalten die Pläne ihren Index“ (`ausgabeVermerk` in
`src/bereiche/planlauf/domain/protokoll.ts`, alles in einem `mutate` von `neuerIndexStarten`).
Ein ersetzter Lauf zeigt oben „Ersetzt durch … am … (Planänderung).“ –
„Der Planlauf bleibt mit seinem Ist abgeschlossen und zum Nachschlagen erhalten.“
samt „Anlass: …“ – mit „Aktuellen Planlauf öffnen“, bietet weder „Wieder öffnen
…“ noch „Basis neu festlegen …“ und nennt in der Unterzeile seinen eigenen
Index; der Abbruchhinweis eines durch einen neuen Index abgebrochenen Laufs bietet
ebenso „Aktuellen Planlauf öffnen“. Ab dem zweiten Planlauf eines Eintrags – bei einem
Plan, der im Verzeichnis mitläuft, ab dem ersten, sofern der nicht der geöffnete ist – steht
unter dem Kopf die Karte **Indexstände** („… Planläufe dieses Eintrags – je
…, der neueste oben“ bzw. „1 Planlauf dieses Eintrags“, `IndexStaende` in
`src/bereiche/planlauf/components/IndexStaende.tsx`): je Lauf Index, Status,
„aktuell · seit …“ bzw. „abgeschlossen am …“ – beim aktuellen mit „aktuell · “
davor, beim ersetzten mit „ersetzt durch … am …“ dahinter – oder der Abbruch,
und „Planlauf öffnen“ (beim offenen „geöffnet“); überführte Läufe stehen dort
nicht. Ob ein Eintrag einen Lauf
belegt, sagt `belegtEintrag` (`engine.ts`) – nach dem Löschen des Nachfolgers
lässt sich der Eintrag wieder starten. Das Änderungsprotokoll vermerkt „Planlauf
ersetzt durch … (Planänderung)“, einen berichtigten Index („… des Planlaufs
berichtigt: … → …“) und den neuen Namen des aktuellen Laufs nach einer Änderung am
Eintrag („Plancodierung berichtigt: … → …“, ohne Codierung „Titel berichtigt: …
→ …“; mit dem Index zugleich in einer Zeile, alles `protokoll.ts`).

Verlangt ein Schritt einen Nachweis (`Freigabe-Nr.` oder `Prüfbericht-Nr.`), wird die Nummer beim
Erledigen abgefragt – im Dialog „… erfassen“ zusammen mit Antwort und „Ist“ (`ErledigenDialog` in
`src/bereiche/planlauf/components/SchrittStatus.tsx`), bei einer Entscheidung nur zur ersten
Antwort (`braucheNachweis`). Steht nach „Wieder öffnen“ als Korrektur noch eine Nummer am Schritt,
fragt der Dialog ebenso und ist mit ihr und ihrem Freigabedatum vorbelegt (`nachweisVorbelegung` in
`src/bereiche/planlauf/domain/abschluss.ts`, ebenso die Zeilen in „Schritte erledigen“); gespeichert
wird beides nur mit einem Abschluss, der die Nummer verlangt, sonst entfällt es
(`schrittStatusSetzen`). Am offenen Schritt zeigt der Planlauf die Nummer nicht („… wird beim
Erledigen erfasst“). Steht eine entfallene Nummer nicht schon im Protokoll des Laufs, schreibt es
„Freigabe-Nr. von „…“ geändert: … → –“ (`entfalleneNummer` in
`src/bereiche/planlauf/domain/protokoll.ts`; bei einer neuen Nummer diese statt „–“). Zur
Freigabe-Nr. steht dort das Feld „Freigabedatum“ („Datum auf der
Freigabe – ohne Angabe das Ist; ändert nichts am Ablauf“; zeigt das Ist, solange nichts anderes
eingetragen ist, und nach dem Leeren wieder, sobald man das Feld verlässt; „Bitte das Freigabedatum
vollständig angeben.“ – auch bei einem Jahr vor 1900, `jahrPlausibel` –, „Das Freigabedatum darf nicht in
der Zukunft liegen.“). Ein vom Ist abweichendes Datum steht als `RunStep.freigabeDatum` am Schritt
(`StatusOptionen.freigabeDatum` in `abschluss.ts`, `SchrittAbschluss.freigabeDatum` in
`bestand.ts`; in der Historie `SchrittDurchlauf.freigabeDatum`) und wirkt nicht auf den Ablauf. Am
Schritt steht dann „Freigabe-Nr. … vom …“, in den früheren Durchläufen „Nachweis: … vom …“, in
Protokoll, Chronik und Langfassung ebenso (`nachweisText` in
`src/bereiche/planlauf/domain/types.ts`); `{{freigabe.datum}}` und die Spalte „Freigabe
voraussichtlich“ der Kurzfassung nennen es. „Schritt anpassen“ zeigt es an einem erledigten
Schritt mit Freigabe-Nr. als Feld „Freigabedatum“ („Datum auf der Freigabe – leer: das Ist; ändert
nichts am Ablauf“), „Schritte erledigen“ je Zeile mit Freigabe-Nr. als Feld „Freigabe vom“ neben
der Nummer („Datum auf der Freigabe – ohne Angabe das Ist; ändert nichts am Ablauf“; „für alle
gleichen Schritte“ überträgt es mit, nicht aber das Ist der Zeile; weicht es vom Ist ab, steht
unten „… weicht das Freigabedatum vom Ist ab – die Fristen danach zählen ab dem Ist.“); eine
Änderung vermerkt das Protokoll als „Freigabedatum von „…“ geändert: … → …“ (ohne Angabe „wie
Ist“). Auf der Planlaufseite übernimmt der Dialog das Ist aus dem Feld neben „Erledigt“; wird er
abgebrochen, bleibt das gewählte Ist im Feld stehen – zurück auf heute geht es erst nach dem
Abschluss (`nachAbschluss` an `useSchrittStatus`, gesetzt in
`src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx`). Die Kurzmeldung eines Abschlusses nennt
die Antwort und ein Ist, das nicht heute ist („„…“: Erledigt mit „…“ am …“, `schrittStatusSetzen`
in `abschluss.ts`; schließt der Schritt den Planlauf ab, folgt „– alle Schritte erledigt, Planlauf
abgeschlossen.“). Davor nennt `useSchrittStatus` den Plan („LI-KIB-EUE-102 · „Eingang PLM“:
Erledigt“; `planVon` in `src/bereiche/planlauf/components/SchrittStatus.tsx`: Nummer des Eintrags,
ohne Nummer sein Titel) – in Übersicht, Fristenliste und Planlaufliste, nicht im Planlauf
(`planNennen`), wo er im Kopf steht.

Folgt ein laufender Lauf noch einer früheren Fassung seines Workflows
(`folgtFruehererFassung` in `src/bereiche/planlauf/domain/workflowVergleich.ts`), steht im Kopf der
Hinweis „wurde seit dem Start dieses Planlaufs geändert – der Lauf folgt noch der früheren Fassung.“
mit „Auf aktuelle Fassung umstellen
…“ – derselbe Neustart-Dialog, Grund vorbelegt mit „Auf die aktuelle Fassung des
Workflows umgestellt“. Gemeldet wird, wenn ein nicht gekennzeichneter Schritt im Workflow kein
Gegenstück mehr hat (Bezeichnung, Art, Frist, Block; die Funktion zählt hier nicht) oder wenn sich der
Ablauf des Workflows nach dem Start geändert hat (`ablaufGeaendertAm`, fehlt es, `geaendertAm`, gegen
den Protokolleintrag „Planlauf
gestartet“; bei einem neuen Index mit den Schritten des Vorgängers gegen dessen Start) und er sich
von dem des Laufs unterscheidet (`ablaufForm`: Schritte in ihrer Reihenfolge, Zweig, Nachweis,
Antworten und Ziele – nicht Hinweise und E-Mail-Regeln). `ProcessTemplate.ablaufGeaendertAm`
(freiwillig, `src/bereiche/planlauf/domain/types.ts`) setzt `ablaufStandNachziehen` zusammen mit
`geaendertAm` (`geaendertAmSetzen` in `src/bereiche/planlauf/domain/bestand.ts`): Hat sich
`ablaufForm` geändert, ist es der Zeitpunkt der Änderung, sonst bleibt der bisherige – `null`, wenn
der Workflow noch nie geändert war. Eine im selben Vorgang umbenannte Funktion zählt nicht als
Änderung. Im Abgleich mit einer Sicherung ist es kein Unterschied; ist der Ablauf eines übernommenen
Workflows derselbe, bleibt der Zeitpunkt des Bestands (`mitAblaufStand` in
`src/bereiche/planlauf/domain/abgleich.ts`).
„Speichern“ im Editor ohne Änderung lässt `geaendertAm` stehen
(`src/bereiche/planlauf/pages/Workflows.tsx`). Nach dem Erledigen oder Überspringen öffnet sich –
sofern `mailNachfrage` gesetzt ist und die E-Mail-Regeln der Schritte dafür
E-Mails vorsehen (`mailVorschlaege` in
`src/bereiche/planlauf/domain/mailRegeln.ts`) – „E-Mail senden“
(`src/bereiche/planlauf/components/NeuZustaendig.tsx`): je E-Mail
eine Zeile mit Name und Adresse, „Anlass: …“, den betroffenen Schritten (bei E-Mails an eine
Funktion bzw. an die Person des erledigten Schritts „Zur Kenntnis“; der Planlauf hervorgehoben), Vorlage,
„E-Mail …“ und dem Kennzeichen „E-Mail vorbereitet“. Der Dialog erscheint nur
unmittelbar nach dem Abschluss; ein Klick daneben schließt ihn nicht
(`klickDanebenSchliesst={false}`), Escape, das Kreuz und der Knopf im Fuß
schließen ihn. Der Knopf im Fuß heißt „Schließen“ (`btn`), solange eine Zeile
noch nicht vorbereitet ist – Hauptknopf ist dann „E-Mail …“ –, und „Fertig“
(`btn btn-primary`), wenn alle vorbereitet sind (`alleVorbereitet`); sieht der
Workflow keine E-Mail mehr vor, ist er der einzige Knopf und Hauptknopf. Der
E-Mail-Dialog (`EmailDialog.tsx`) liegt als zweiter `Modal` über
„E-Mail senden“: Escape schließt nur ihn, und `Modal` gibt den Fokus danach an
den Knopf der Zeile zurück, von der er kam („E-Mail …“, nach dem Vorbereiten
„Erneut …“). Was vorbereitet ist, merkt sich der Dialog je Zeile (`Vorbereitet`):
„Erneut …“ öffnet den E-Mail-Dialog mit den Kennungen der schon vermerkten
E-Mails (`schonVermerkt`) – dieselbe E-Mail wird dort nur noch geöffnet („Erneut
öffnen“), nicht noch einmal vermerkt –, und eine vorbereitete Zeile bleibt mit
ihrem Haken stehen, auch wenn `mailVorschlaege` sie danach nicht mehr liefert.
Im Ergebnis von „Schritte erledigen …“ hält `SammelErledigen.tsx` diesen Stand
(`stand`), damit ein zweites Öffnen von „E-Mail senden …“ nicht von vorn
beginnt. Hat die Person keine Adresse, nennt die Zeile „keine E-Mail-Adresse“;
gibt es keine Vorlage, steht über den Zeilen der Hinweis „Es ist noch keine
E-Mail-Vorlage hinterlegt.“ (`KeineVorlageHinweis`), die Vorlagenwahl entfällt,
und „E-Mail …“ ist gesperrt („Keine E-Mail-Vorlage hinterlegt“). Ausgewertet werden nach dem
Erledigen die Regeln „Nach dem Erledigen“ des Schritts und die der gewählten
Antwort – nach dem Überspringen davon nur die an die nächsten Zuständigen – und
für jeden neu anstehenden Schritt seine Regeln „Sobald der Schritt ansteht“;
eine gemeinsame E-Mail ergeben Schritte mit gleicher Art („Zur Kenntnis“ oder nicht), gleichem
Projekt, gleichem Empfänger bzw. gleicher unbesetzter Funktion, gleicher Vorlage und gleichem
Anliegen des Versandschritts davor (`schluessel` in `mailVorschlaege`) – ist die Vorlage für einen
Schritt geschrieben (`istEinzelvorlage` in `email.ts`: Betreff oder Text nennen Plan, Schritt,
Termin, Freigabe oder Auslöser, der Text weder `{{liste}}` noch `{{versandliste}}`), jeder Schritt
eine eigene. An die eigene
Person geht keine. Nennt die Regel keine Vorlage, wählt `vorlageFuerVorschlag`
sie nach der Lage: steht ein Schritt nach einem Versandschritt an
(`versandSchrittVor` in `email.ts`), ist die Vorlage „Versand“ vorgewählt und die
Zeile nennt „Versand zur …“ (fehlt der Link, „SharePoint-Link Eingang fehlt“);
ist eine Funktion nicht besetzt, steht „Keine Person zugeordnet“. Der
E-Mail-Dialog fasst mehrere Schritte einer Person zu einer Sammel-E-Mail
zusammen und vermerkt jede vorbereitete E-Mail am Schritt
(`erinnerungenVermerken`) – eine E-Mail „Zur Kenntnis“ am erledigten Schritt. Eine Versandmail
(Vorlage mit `{{versandliste}}` oder Regel ohne Vorlage), die über „Versandmail …“ für den Schritt
schon vorbereitet ist (`versandmailVorbereitet` in `email.ts`), schlägt der Dialog nicht noch
einmal vor; bleibt kein Vorschlag, öffnet er sich nicht.

Karte **Terminnachweis** (`src/bereiche/planlauf/components/Terminnachweis.tsx`,
Rechnung `terminnachweis` in `nachweis.ts`): „Verzug gegenüber dem Basisplan –
und welcher Seite er zuzurechnen ist“, „Geplantes Ende (Basis)“, „Gesamtverzug“,
Summen je Seite, „Seite fehlt“, „Zeitgewinn“, „Nicht erklärt“ und Warnungen (Gesamtverzug =
Seiten + Seite fehlt − Zeitgewinn; ein Rest ist „Nicht erklärt“);
„Verzug je Ausführung“ mit Posten (`POSTEN_ART_LABEL`: Fristüberschreitung,
Nacharbeit, Planänderung, Soll von Hand, Übergabelücke, Unterbrochen, Erster Termin
verschoben, Nacharbeit (paralleler Block), Zeitgewinn, Kalender geändert). „Unterbrochen“ („„…“ lag vom
… bis … bei … (…), Soll …“, `unterbrochenText` in `nachweis.ts` – in der Klammer die Firma aus dem
Kontakt des Projekts mit diesem Namen, nur wenn es genau einen gibt) ist der Teil der Übergabe an einen
eingefügten Schritt, in dem der unterbrochene schon lag (`RunStep.unterbrochen`) – der Rest bleibt
„Übergabelücke“; die Vorgabe der Seite, die des Vorgängers, entsteht allein in `unterbrochenPosten`.
In der Vorgabe stehen in
Karte und PDF die Ausführungen mit mindestens einem gezählten Posten, auch einem Zeitgewinn
(`postenGruppen` in `Terminnachweis.tsx`) – ihre gezählten Zeilen ergeben mit „Kalender geändert“
des Laufs Seiten + Seite fehlt − Zeitgewinn; der Umschalter „Auch Ausführungen ohne gezählte
Posten (…)“ bzw. „Nur Ausführungen mit gezählten Posten“ zeigt die übrigen. Nicht gezählte Posten
sind durchgestrichen, mit „(durch Puffer aufgefangen)“, ein Zeitgewinn mit „(im parallelen Block –
nicht gezählt)“ (`postenTage`). Ohne gezählten Posten steht „Kein Verzug – der Planlauf liegt im
Basisplan.“ (nur bei Gesamtverzug 0), bei einem abgebrochenen Lauf „Kein Verzug bis zum Abbruch.“,
sonst „Kein gezählter Posten.“ bzw. „Kein gezählter Posten – Verzug gegenüber Basis: ….“
(`ohnePostenText`). „Kalender geändert“
ist die Verschiebung durch seit dem Basisplan geänderte freie Tage des Projekts – sie zählt zum
Auftraggeber: das Ende des Basisplans mit den heutigen freien Tagen nachgerechnet (`basisplanEnde` in
`src/bereiche/planlauf/domain/simulation.ts` – ohne die Schritte, die der Basisplan nicht kennt,
`schritteDesBasisplans`; ein eingefügter erster Schritt mit Eingang Soll bleibt mit Frist 0 stehen),
verrechnet mit dem festgehaltenen Soll erledigter Ausführungen (`kalenderLauf` in
`Terminnachweis`, `nachweis.ts`; bei einem Lauf aus der Zeit vor Fassung 20 in Kalendertagen
steckt darin auch der Unterschied der Zählweise). Das festgehaltene Soll einer früheren Ausführung
des ersten Schritts aus der Zeit, als der Eintrag noch ein Eingang Soll hatte, zählt dort nicht
(`ausEingangSoll` in `nachweis.ts`). Für den Lauf als Ganzes steht sie vor den
Ausführungen als „Freie Tage des Projekts seit dem Basisplan geändert“ (`KALENDER_LAUF_TEXT`) mit
den Tagen – weniger Tage als „… gewonnen“, ein Zeitgewinn ohne Seite – und dem Abzeichen
„Auftraggeber … AT“ (in Karte, Excel und PDF; „Zuordnen …“ gibt es dafür nicht), in einem
parallelen Block als Posten „Soll mit den damaligen freien Tagen festgehalten“ mit der Vorgabe
Auftraggeber. Darunter stehen in Karte, PDF und Excel (Spalte „Beschreibung“) die Zeilen des
Änderungsprotokolls, mit denen sich seit der Festlegung des Basisplans die freien Tage des Projekts
änderten („Geändert am … – 5 freie Tage ergänzt: Zeitraum …“; `freieTageSeitBasis` in
`src/bereiche/planlauf/domain/protokoll.ts` – nach einem erstmals nachgetragenen Eingang Soll, das den
Basisplan verlegt, nur die späteren), zuletzt „Gezählt sind nur die Arbeitstage, die sich daraus für
diesen Planlauf ergeben – nicht jeder geänderte freie Tag.“ (`KALENDER_ZAEHLUNG_TEXT`) – unter dem
Posten im Block nur, wenn sie nicht schon über den Ausführungen stehen. Der Teil von `kalenderLauf`
aus Ausführungen, die schon vor der Festlegung des Basisplans abgeschlossen waren (nach „Basis neu
festlegen …“; `kalenderVorBasis`, höchstens `kalenderLauf`) – ihr Soll gegen Eingang + Frist mit den
heutigen freien Tagen –, hat eine eigene Zeile: „Zeitgewinn“ mit „Mit den heutigen freien Tagen läge
das Soll von Schritten, die schon vor Festlegung des Basisplans abgeschlossen waren, insgesamt
später – … gewonnen“ bzw. „Kalender geändert“ mit „… insgesamt früher“ und „Auftraggeber … AT“
(`kalenderVorBasisText`). Gehen dieser Teil und die seither geänderten freien Tage auseinander
(`kalenderVerrechnet`), steht nur die Zeile des größeren da, und die erste Zeile darunter nennt die
Rechnung, vor den Zeilen des Änderungsprotokolls: „… AT abzüglich … AT aus freien Tagen, die sich seit
dem Basisplan geändert haben“ bzw. unter `KALENDER_LAUF_TEXT` „… AT abzüglich … AT, um die das Soll
von Schritten, die schon vor Festlegung des Basisplans abgeschlossen waren, mit den heutigen freien
Tagen insgesamt später läge“ (bzw. „früher“, `kalenderVorBasisAbzug`); in einem abgebrochenen Lauf
steht vor zusätzlichen Tagen seit dem Basisplan auch dort „höchstens“. Karte, PDF und Excel nehmen
beide Zeilen aus `kalenderAngaben` (`Terminnachweis.tsx`). Trägt das Protokoll des Laufs einen
Übernahmevermerk (`uebernahmeVermerk` in `src/bereiche/planlauf/domain/engine.ts`) und ist Verzug
gezählt, steht unter „Verzug je Ausführung“ in Karte, PDF und Excel „Stand übernommen aus „…“ (…).
Verzug, der bis dahin entstand, stammt von dort und kann auch in anderen Nachweisen stehen – nicht
zusammenzählen.“ (`uebernahmeHinweis` in `nachweis.ts`). „Soll von Hand“ steht mit dem
Grund als „Soll von Hand gesetzt – …“, sonst „Soll von Hand gesetzt (vereinbarte
Fristverlängerung)“, vorbelegt mit der Seite der Funktion – eine Seite „auf Wunsch von“ aus
einer früheren Fassung geht vor; es gilt im laufenden Durchlauf des Schritts, auch an einem, der
noch nicht ansteht – die Prognose erledigt ihn an diesem Soll (`sollHandText`, `sollHandSeite` in
`nachweis.ts`). Je Ausführung mit gezähltem Verzug „Zuordnen …“, nicht an künftigen (`zustand`
`prognose`). Dialog „Verzug zuordnen“: Die Felder zeigen die Tage, die jede Seite derzeit trägt, beim
Fokus und bei jedem Klick markiert; alle Seiten zusammen ergeben den gezählten Verzug. „Grund
(Pflicht)“ steht an einer Seite, die mehr trägt als nach der Vorgabe, sonst „Grund“ – ohne Zuordnung von Hand ist dort der Grund
eines Solls von Hand für dessen Seite eingetragen; darunter „Der Grund steht im Terminnachweis – auch in
PDF und Excel.“, bei vorhandener Zuordnung oben „Vorgabe: …“ und im Fuß „Zuordnung aufheben“. Was
„Speichern“ sperrt, steht daneben: „… AT zu viel verteilt.“, „Noch … AT zu verteilen.“, „Bitte einen
Grund für … angeben.“; dürfen Tage ohne Seite stehen bleiben, steht dort „Seite fehlt: … AT“.
Gespeichert wird, was `zuordnungAus` (`Terminnachweis.tsx`) liefert – die Seiten, die von der Vorgabe
abweichen, die übrigen nur, wenn sonst eine andere Verteilung herauskäme (Store `verzugZuordnen`,
„Zuordnung gespeichert.“); gleich der Vorgabe entfällt die Zuordnung („Zuordnung von Hand aufgehoben – es
gilt wieder die Vorgabe.“), unverändert schließt der Dialog ohne zu speichern – außer, die Zuordnung
übersteigt den inzwischen kleineren Verzug. Der Grund steht danach in Karte und PDF unter den Posten („Von Hand zugeordnet:
… AT – …“, `zuordnungsText`; ein Eintrag früherer Fassungen ohne Grund endet nach den Tagen), in
Excel im Abschnitt „Zurechnung“ unter „Grund“,
„Ursache der Nacharbeit“ je Entscheidung (`nacharbeitSeiteSetzen`; Vorgabe „Planer“ – so zählt
eine nicht festgelegte Ursache, und so heißt sie in Auswahl, Excel und PDF; darunter „Antwort „…“
am …“, an einer übersprungenen „Übersprungen am …, weiter wie bei „…““, `ursacheText` in
`Terminnachweis.tsx` – ebenso nennen die Posten „Nacharbeit nach „…““ und „ausgelöst durch „…““ dort
„(übersprungen, weiter wie bei „…“)“, an einer noch offenen Entscheidung „(voraussichtlich „…“)“
(`angenommen` in `nachweis.ts`), und die Spalte „Antwort“ der Tabelle „Ausführungen“ bleibt
ohne anderen Weg leer – ebenso an laufenden und künftigen Schritten und am beim Abbruch offenen,
`antwortSpalte`; die Excel-Spalte „Ursache der Nacharbeit“ dort auch, `mitUrsache`) und je erneuter Bearbeitung
nach „Wieder öffnen …“ („Wieder geöffnet am …“, `Terminnachweis.oeffnungen` in `nachweis.ts` aus
Durchläufen mit `oeffnungSeite`, `oeffnungSeiteSetzen`; im PDF im selben Kapitel, in Excel unter
„Verzug je Seite“ als „Ursache der erneuten Bearbeitung“; ihre Posten heißen „Nacharbeit (erneute
Bearbeitung ab „…“)“ bzw. „Block erneut durchlaufen ab „…““; die Zeile im Protokoll: „Ursache der
erneuten Bearbeitung von „…“ (Durchlauf …): …“ – der Durchlauf, der mit dem Öffnen begann), „Basisplan“
(„Festgelegt am … (…) · Beginn … · geplantes Ende … · Fristen in …“, darunter in Karte und PDF „Freie
Tage: …“, in Excel die Zeile „Freie Tage“ im Blatt „Verzug je Seite“: die freien Tage des Projekts
zwischen dem ersten und dem letzten Datum, das der Nachweis nennt, Zeiträume mit ihrer Bezeichnung,
`freieTageText` und `basisplanZeilen` in `Terminnachweis.tsx`, der Text aus `freieTageZwischen` in
`src/bereiche/planlauf/domain/feiertage.ts`; ohne solche Tage entfällt die Zeile) mit
„Basis neu festlegen …“
(Dialog „Basis neu festlegen“: „Der Basisplan ist der Maßstab des Terminnachweises. …“ – neu
berechnet mit dem heutigen Stand, Beginn am Eingang Soll des Eintrags, ohne Eingang Soll am Start
des Planlaufs; „Erledigte Schritte behalten ihr Soll: Läge es mit den heutigen freien Tagen insgesamt
später, steht der Unterschied als Zeitgewinn im Nachweis; läge es früher, zählt er zum Auftraggeber –
in parallelen Blöcken steckt er im Verzug des Blocks.“ – als eigener Absatz –,
dann „Geplantes Ende: … → …“ und „Verzug gegenüber Basis: … → …“ aus dem
Terminnachweis mit dem neuen Basisplan, „Bisher festgelegt am … (…).“ und „Grund“ (Platzhalter
„z.B. Frist im Lauf berichtigt“, Pflicht, darunter „Der Grund steht im Terminnachweis – auch in PDF
und Excel.“, `basisNeuFestlegen`, Meldung „Basisplan neu
festgelegt.“); bliebe der Basisplan gleich, steht dort „Der Basisplan bliebe unverändert – es
wird nichts gespeichert.“ mit nur „Schließen“). Hinter dem Namen einer Person steht in
Ausführungen und Erinnerungen die Firma in Klammern (`personMitFirma` in `nachweis.ts`). „Nachweis
als Excel“ mit den Blättern „Ausführungen“, „Verzug je Seite“, „Erinnerungen“ und
„Protokoll“ und „Nachweis als PDF“: Dialog „Terminnachweis als PDF“
(`NachweisPdfDialog`; Haken je Kapitel „Übersicht“, „Verzug je Ausführung“ – darunter „Auch
Ausführungen ohne gezählte Posten (…)“, ohne diesen Haken sagt die Fußzeile „Unter „Verzug je
Ausführung“ stehen nur Ausführungen mit gezählten Posten.“ –, „Ursache der Nacharbeit“, „Basisplan“,
„Ausführungen“, „Erinnerungen“ (Unterzeile „Vorbereitete E-Mails“), „Protokoll“; leere Kapitel fehlen, Abgewähltes merkt sich die
Seite; „Welche Kapitel soll die PDF enthalten? Der Kopf mit Projekt, Stand, Basisplan, Ende und Gesamtverzug steht immer darin.“ – der Kopf nennt „Basisplan vom … · geplantes Ende …“ bzw. „Ohne Basisplan“, „Ende“ bzw. „Ende voraussichtlich“ und „Gesamtverzug …“), dann „PDF erstellen“ (`nachweisHtml` mit `NACHWEIS_STIL` über `druckeHtml`, Logo oben
rechts über `logoImSeitenrand` und `DRUCK_LOGO`, Seitenzahl unten rechts über `SEITENZAHL_IM_RAND` aus
`src/shared/print.ts`; Meldung „Druckdialog geöffnet – dort „Als PDF sichern“ wählen.“). Beide Dateien
heißen gleich: „Terminnachweis“, Codierung, Index bzw. Ausgabe (fehlt er, ohne diesen Teil) und Datum,
ohne Codierung nach dem Namen des Laufs. Hat der Lauf einen Vorgänger (`vorgaengerLauf` in
`src/bereiche/planlauf/domain/engine.ts`: der Lauf desselben Eintrags davor, überführte – `laufUeberfuehrt` – nicht), nennt ihn der Kopf der PDF als
„Vorgänger …: geplantes Ende …, abgelöst am …“, abgeschlossen „… abgeschlossen am …, abgelöst am …“
(`laufEnde` in `nachweis.ts` – auch für den Eintragsdialog und die Indexstände), ersatzlos abgebrochen „…
abgebrochen am …“ – nicht, wenn `neuerIndexVon` einen anderen Index nennt als den des Laufs –, in Excel
die Zeile „Vorgänger“ im Blatt „Verzug je Seite“ (`vorgaengerText` in `Terminnachweis.tsx`). Negative Zahlen stehen
in Karte und PDF mit „−“ (`zahlText`), in Excel als Zahl. Die Schlusszeile der PDF bleibt bei der letzten
Zeile davor (`break-before` in `NACHWEIS_STIL`). In der Tabelle „Ausführungen“ von Excel
und PDF steht am ersten Schritt mit Eingang Soll (`mitEingangSoll` an `NachweisAusfuehrung`) statt
einer Frist „laut Eintrag“ und kein Eingang; ebenso als Frist laut Basisplan, wenn dieser mit einem
Eingang Soll festgelegt ist. Bei Nacharbeit, bei eingefügten Schritten und ohne Basisplan steht als
Frist laut Basisplan „–“ (`tabellenFrist` in `Terminnachweis.tsx`). Führt der Lauf an einem
Schritt des Regelwegs im Basisplan vorbei
(Antwort ohne Nacharbeit, die ihn überspringt, oder Ausstieg aus einem Block
nach vorn), entsteht ein Zeitgewinn in Höhe seiner Frist im Basisplan („Schritt
„…“ des Basisplans entfällt“), für einen ganz ausgelassenen Block in Höhe
seiner geplanten Dauer („Paralleler Block des Basisplans entfällt“). Ein
Schritt, den der Basisplan nicht kennt, ist der Posten „Zusätzlicher Schritt (nicht im Basisplan)“ –
auch einer, der ohne Eingang Soll des Basisplans ganz vorn eingefügt wurde (`vornEingefuegt` in
`nachweis.ts`, die Tage ab dem Beginn des Basisplans). Ein
abgebrochener Lauf (jede Abbruchart) wird mit dem Stand am Abbruchtag gerechnet
(`abbruchTag` in `terminnachweis`): Der offene Schritt steht mit dem Zustand
`abbruch` im Nachweis – Abzeichen „beim Abbruch offen“ in Karte und PDF, in Excel
unter „Zustand“ –, unter „Ist bzw. voraussichtlich“ mit dem Abbruchtag und mit dem
Verzug bis dahin; künftige Ausführungen stehen nicht darin, ein Abbruch vor dem
Soll ergibt keinen Zeitgewinn, „Ende“ und „Gesamtverzug“ zeigen „–“, und die
Fußzeile der PDF sagt „beim Abbruch offene Schritte stehen mit dem Abbruchtag“
statt „Termine künftiger Schritte sind voraussichtlich (grau)“; die Freigabe
(`freigabeVon`) nimmt einen solchen Schritt nicht. „Kalender geändert“ ist dort eine
Höchstzahl und heißt „Freie Tage des Projekts seit dem Basisplan geändert – höchstens
… bis zum Abbruch“ (`kalenderAngaben` in `Terminnachweis.tsx`; in Karte, PDF und Excel):
höchstens so viele Tage, wie bis zum Abbruchtag freie Tage liegen, die der Basisplan
noch nicht kannte (`neueFreieTageHoechstens` in `nachweis.ts` – ob er die gesetzlichen
Feiertage eines Jahres kannte, folgt aus seinem geplanten Ende mit und ohne freie Tage; in dem
seltenen Fall, dass er keine Feiertage, aber mindestens so viele andere freie Tage kannte und die
Feiertage später nachgetragen wurden, kann die Zahl zu niedrig sein).
Beginnt der Lauf mit einem parallelen Block und hat der
Eintrag ein Eingang Soll, misst der Nachweis jeden Zweiganfang wie einen ersten
Einzelschritt an seinem geplanten Soll laut Basisplan und den Block an seinem
geplanten Ende laut Basisplan. Der Basisplan beginnt am Eingang Soll des Eintrags, auch wenn es
vor dem Start des Laufs liegt (das frühere Datum aus Start und Eingang Soll, `regelwegBeginn` in
`src/bereiche/planlauf/domain/simulation.ts`; ohne Eingang Soll am Start): Der erste Schritt wird an
diesem Eingang Soll gemessen, ein späterer Eingang ist der Posten „Eingang nach dem Eingang Soll“
für die Seite seiner Funktion. Bekommt der Eintrag erst nach dem Start ein Eingang Soll, solange der
erste Schritt im ersten Durchlauf offen ist, legt `basisNachtragen` (`domain/bestand.ts`, über
`basisVerlegen`) den Basisplan auf dieses Datum – ohne neue Festlegung und ohne Posten; ebenso ein
herausgelöster Plan mit eigenem Eingang Soll (`herausgeloesterPlan`). Jede weitere Änderung eines
vorhandenen Eingang Soll steht als „Eingang Soll gegenüber dem Basisplan verschoben“ im Nachweis.

**Prüfbericht zur formalen Prüfung** (`src/bereiche/planlauf/components/PruefberichtDialog.tsx`,
Fachlogik und Druckfassung in `src/bereiche/planlauf/domain/pruefbericht.ts`): Dialog „Prüfbericht
erstellen“ (Unterzeile Schritt · Nummer · „Index …“; ein Klick daneben schließt ihn nicht), geöffnet
nur über den Knopf im Planlauf – der Erledigt-Haken und das Erledigen fragen nicht nach einem
Bericht, und der Bericht ändert weder Status noch Antwort des Schritts. Gespeichert wird er nicht
(die Angaben gelten, solange der Dialog offen ist) – nur der Tag, an dem „PDF erstellen“ zuletzt
gewählt wurde, steht danach am Schritt (`RunStep.pruefberichtErstellt`, Store
`pruefberichtVermerken`, ein `mutate`; ein Rücksprung bzw. Wieder öffnen nimmt ihn mit dem
Durchlauf in die Historie). Oben ein Hinweis „Formal in
Ordnung“ bzw. „Formal nicht in Ordnung – …“ mit „1 Prüfpunkt nicht erfüllt“ („… Prüfpunkte nicht
erfüllt“) und „1 Unterlage mangelhaft“ („… Unterlagen mangelhaft“; `inOrdnung`) und „ – der
Bericht entsteht nur als PDF und ändert nichts am Ablauf; am Schritt steht danach nur der Tag, an dem er erstellt wurde.“. Felder „Geprüft am“ („Tag der
Prüfung – höchstens heute“; vorbelegt heute, am erledigten Schritt sein Ist; liegt es vor dem
Eingang: „Der Tag der Prüfung liegt vor dem Eingang (…).“), „Geprüft von“, „Planverfasser“
(„Firma · Person“), „Ort“ („Für die Unterschrift“), darunter „Eingang PLM: …“. Bei mehreren
Unterlagen (`unterlagenDesLaufs`: der Eintrag, bei einem Planverzeichnis die mitlaufenden Pläne)
folgt „Eingereichte Unterlagen“ mit je Unterlage einem `Segmented` „in Ordnung“ / „mangelhaft“
(`PruefberichtUnterlage.mangelhaft`, vorgewählt „in Ordnung“); sind Prüfpunkte nicht erfüllt und
keine Unterlage mangelhaft (`maengelOhneUnterlage` in `domain/pruefbericht.ts`): „Prüfpunkte sind
nicht erfüllt – bitte die mangelhaften Unterlagen markieren.“, dazu links im Fuß „Keine Unterlage als
mangelhaft markiert.“ mit „Unterlagen zeigen“ (rollt zur Liste, der Tastaturfokus geht an ihre
Überschrift, `zuAbschnitt`) – „PDF erstellen“ sperrt das nicht. Bei einer einzigen Unterlage folgt ihr Urteil aus den Prüfpunkten
(`unterlageMangelhaft`). Je Prüfpunkt (`PRUEFPUNKT_GRUPPEN`, 16 in vier Gruppen, Nummer „2.1“ …
aus `pruefpunktNummer`) ein `Segmented` mit „erfüllt“, „nicht erfüllt“, „übersprungen“
(`PRUEFPUNKT_ERGEBNIS_LABEL`; vorgewählt „erfüllt“, `pruefberichtVorbelegen`); bei „nicht erfüllt“
bzw. „übersprungen“ ein Feld mit dem Platzhalter „Was ist nachzubessern?“ bzw. „Bemerkung, etwa
warum übersprungen“. Darunter, wenn nicht in Ordnung, „Erneute Vorlage bis“ („Freiwillig“) und
„Rückgabe an“, dazu „Hinweis“ („Steht im Bericht unter „Hinweise“ vor den allgemeinen Regeln“).
Fuß „Schließen“ und Hauptknopf „PDF erstellen“: öffnet den Druckdialog (`pruefberichtDrucken`:
`pruefberichtHtml` mit `PRUEFBERICHT_STIL`, A4 hoch, Logo oben rechts, Dateiname aus
`pruefberichtDateiname`); der Dialog bleibt offen. Die PDF nennt in „1 Eingereichte Unterlagen“ je
Unterlage „in Ordnung“ oder „mangelhaft“, im Ergebnis bei mehreren Unterlagen „… von … Unterlagen
mangelhaft“ und in „3 Zur Nachbesserung vor der erneuten Vorlage“ zuerst „Mangelhaft: …“ – ist keine
von mehreren mangelhaft, „Die Mängel sind keiner einzelnen Unterlage zugeordnet.“;
„Erstellt mit KaPlan am …“ ist der Tag der Erstellung.

Karte **Protokoll** (`src/bereiche/planlauf/components/Protokoll.tsx`):
Änderungen am Lauf, neueste zuerst, 20 Einträge, dann „Alle (…)“; geschrieben
von `protokollNachziehen` (`src/bereiche/planlauf/domain/protokoll.ts`); Terminänderungen
(auch „Schritt „…“ ergänzt (…“ – ohne Funktion nur mit der Frist – und „Schritt „…“ entfernt“) sowie Start und Ende des Laufs tragen die
Art `termin` bzw. `planlauf` (`ProtokollEintrag.art` in `domain/types.ts`, gelesen von der Chronik des
Exports). Angezeigt wird ein Eintrag hier, im Terminnachweis und in der Chronik über `protokollText`: Früher
gespeicherte Zeilen zu einem Schritt ohne Funktion stehen ohne das überzählige Komma, der gespeicherte
Eintrag bleibt. Geänderte
Feiertage und Eingang Soll („Eingang Soll des Eintrags geändert: … → …“) stehen nur an laufenden
Läufen, die es vor der Änderung schon gab – nicht an dem, der mit einem neuen Index bzw. „Workflow
ändern …“ erst beginnt. Der Eingang des offenen ersten Schritts folgt Start und Eingang Soll und
steht nicht im Protokoll (`istErsterSchritt`). Ein Prüfbericht hinterlässt keinen Eintrag (er wird
nicht gespeichert); Einträge aus Fassung 21 über erstellte Prüfberichte bleiben stehen. Geänderte
freie Tage stehen in einer Zeile je Speichern (`freieTageText`, nach „Projekt: “):
„1 freier Tag“ bzw. „… freie Tage“, dann „ergänzt“ oder „entfernt“ und in Klammern bis drei Tage
mit Datum (eine Bezeichnung aus `settings.freieTageNamen` davor: „(„…“: …)“); ab vier nach einem Doppelpunkt gegliedert wie die Liste der Einstellungen
(`freieTageGliedern` über die Liste nach bzw. vor der Änderung): „Feiertage“ mit den Jahren (mit
Zahl davor, wenn noch anderes folgt), je Zeitraum „Zeitraum … bis …“, mit Bezeichnung „Zeitraum „…“ … bis …“ (ab vier „… Zeiträume“) und
einzelne Tage mit Datum (ab vier „… einzelne Tage“) – etwa „Projekt: … freie Tage ergänzt:
Feiertage … und …“; die verschobenen Soll-Termine stehen dort nie.

### 2.4 Übergreifende Bedienelemente

* **Seitenleiste** (`src/bereiche/planlauf/App.tsx`): Navigation (Übersicht, „Fristen & Erinnerungen“ –
  Symbol `frist`, Zähler der überfälligen Schritte der markierten Projekte, ohne Markierung aller,
  rot wie die Projektzähler (`badgeAlarm`) –, Projekte, Terminrechner
  und die aufklappbare Gruppe „Einstellungen“ mit Workflows, Funktionen und Vorlagen – aufgeklappt, sobald
  eine dieser Seiten offen ist), darunter die markierten Projekte – zweizeilig, die
  Projektnummer klein über dem Namen (`NavItem` mit `nummer`; in allen drei Bereichen gleich,
  Klassen `.nav-label.zweizeilig`, `.nav-nummer`, `.nav-name` in `src/shared/global.css`; ohne
  Nummer einzeilig) – mit der Anzahl überfälliger Schritte, geordnet nach der Projektnummer
  (`sichtbareProjekte`); aus einem Projekt heraus behält ein Klick auf ein anderes den gewählten Reiter. Jeder Zähler sagt im Klartext, was er
  zählt (`badgeTitel` an `NavItem`, Text aus `anzahlText`): als Tooltip und Name des Menüpunkts
  („… – … überfällige Schritte“, an der Übersicht „… eigene anstehende Schritte“) und an der Marke
  selbst (`title`, `aria-label`) – auch in der eingeklappten Leiste. Ganz unten
  **Bereich wechseln** zurück zur Bereichsauswahl
  (`src/shell/BereichWechsel.tsx`).
* **Angemeldet als** (unten links, `AngemeldetAls` aus
  `src/gemeinsam/AngemeldetAls.tsx`, Abschnitt 10): Name, Kontaktdaten („E-Mail“, „Telefon“,
  „Anschrift“, freiwillig – nur hier mit den Feldern, Hinweis „E-Mail, Telefon und Anschrift
  übernimmt das Planlaufmanagement in Ihren Kontakt der markierten Projekte – etwa für das
  Pflichtenheft.“, `kontaktHinweis` in `src/bereiche/planlauf/App.tsx`) und „Farbschema“
  (automatisch, hell, dunkel) – alles für alle
  Bereiche –, dazu als Einstellung dieses Bereichs „Nachfragen zulassen, wenn
  ein Workflow-Schritt eine E-Mail vorsieht“ (`bearbeiter.mailNachfrage`).
  `bearbeiter.name` und die Kontaktdaten (`bearbeiter.email`, `.telefon`, `.anschrift`) spiegeln
  die gemeinsame Anmeldung (`useBenutzerAbgleich` in `src/bereiche/planlauf/store/store.tsx`);
  `eigeneKontakteSichern` (`engine.ts`) trägt sie in den eigenen Kontakt jedes markierten
  Projekts ein.
* **Sicherung**: lädt den gesamten Bestand als JSON herunter
  (`exportiereDaten`), dazu unter `archiviert` die Kennungen der archivierten Projekte aus dem
  Projektregister (`archivFuerSicherung` in `src/gemeinsam/register.ts`; die Angabe fehlt, wenn das
  Register nicht lesbar ist oder eines der Projekte nicht kennt); nach einem Lade- oder Fassungsfehler stattdessen den
  gespeicherten Stand unverändert („Gespeicherten Stand unverändert
  herunterladen“, `rohdatenHerunterladen`). **Einspielen**
  (`src/bereiche/planlauf/components/SicherungEinspielen.tsx`): wählt eine
  solche JSON-Datei, liest sie mit `sicherungLesen`
  (`src/bereiche/planlauf/store/storage.ts`, Anhebung wie beim Laden) und
  zeigt „Sicherung einspielen“ – mit der Zahl der Projekte (und wie viele davon archiviert sind),
  Pläne und Planverzeichnisse und Planläufe, der Warnung, dass der jetzige Bestand
  ersetzt wird (führt auch ein anderer Bereich ein Projekt der Sicherung, mit dem Satz „„…“ wird
  auch in … geführt: Projektname, Beschreibung und vorhandene Personen bleiben, wie sie jetzt
  sind.“, `useGeteiltHinweis`, dort auch der zweite Satz zu den Personen, 9.3), „Aktuellen Stand sichern“ (Titel „Den jetzigen Bestand vorher
  als JSON sichern“; nach einem Lade- oder Fassungsfehler stattdessen
  „Gespeicherten Stand herunterladen“, Titel „Gespeicherten Stand unverändert
  herunterladen“, `rohdatenHerunterladen` – ohne gespeicherten Stand „Es ist
  kein gespeicherter Stand vorhanden, der sich herunterladen ließe.“) und, wenn die Namen abweichen, dem
  Haken „„Angemeldet als“ aus der Sicherung übernehmen“ (vorgewählt, solange
  der Name `STANDARD_BEARBEITER` ist; mit Haken gelten Name und Kontaktdaten der
  Sicherung – ohne welche leer – danach in allen Bereichen, `benutzerAendern`); ohne gesetzten Haken
  bleiben Name und E-Mail-Nachfrage der Person am Rechner. „Alles ersetzen“ ersetzt den Bestand über
  `ersetzeDaten` und wechselt zur Übersicht; was dabei im Projektregister gilt, steht in 9.2.
  Nach einem Ladefehler sagt der
  Dialog „Der gespeicherte Stand ließ sich nicht laden; abgleichen ist deshalb
  nicht möglich. „Alles ersetzen“ überschreibt ihn; eine unveränderte Kopie
  bleibt im Browser, solange der Speicher reicht. Wer ihn noch braucht, lädt
  ihn vorher mit „Gespeicherten Stand herunterladen“ herunter.“ Vor dem
  Ersetzen des unlesbaren Stands legt `rohkopieVorEinspielen`
  (`src/bereiche/planlauf/store/storage.ts`, umgesetzt in
  `src/shared/speicher.ts`, Ergebnis `RohkopieErgebnis`: `'angelegt'`,
  `'kein-stand'` oder `'gescheitert'`) die Rohkopie
  `planlauf-management.data.v1.vor-einspielen-<Zeitpunkt>` an (ISO-Zeitpunkt,
  UTC). Passt sie nicht in den Speicher, ersetzt der Dialog nichts, sondern
  meldet „Für eine Kopie des gespeicherten Stands reicht der Speicher des
  Browsers nicht. Wer ihn noch braucht, lädt ihn jetzt mit „Gespeicherten
  Stand herunterladen“ herunter; „Ohne Kopie ersetzen“ überschreibt ihn
  endgültig.“ (`role="alert"`, der Fokus springt auf das Herunterladen); erst
  „Ohne Kopie ersetzen“ ersetzt den Stand. „Abgleichen und auswählen …“
  öffnet „Sicherung abgleichen“ (`src/bereiche/planlauf/components/Abgleich.tsx`,
  Logik `abgleichErmitteln`/`abgleichAnwenden` in
  `src/bereiche/planlauf/domain/abgleich.ts`): ein Baum mit Kästchen –
  „Übergreifend“ (Gewerke, Funktionen, E-Mail-Vorlagen, Workflows) und
  „Projekte“ (Projektdaten, Pflichtenheft, Funktionen, Kontakte,
  Projekt-Workflows, Eintragseinheiten) –, je Element neu, geändert, gleich, nur im Bestand,
  „im Bestand gelöscht“ oder „in der Sicherung gelöscht“ (Löschvermerke `AppData.geloescht` der
  jeweiligen Seite, mit dem Tag), „vermutlich dasselbe“
  bei gleicher Codierung mit anderer Kennung, Projekt bei abweichender
  Projektnummer „als Kopie“ (das Pflichtenheft der Kopie nennt die Workflows und Kontakte unter
  ihren neuen Kennungen, auch im Stand seiner Ausgaben, `pflichtenheftKopieren`); Abhängigkeiten
  aus `VERWEISFELDER` werden
  „mitgenommen“ – hier Gelöschtes nur, wenn auch das gelöscht war, was es nennt, oder als Gewerk,
  das hier neu genannt wird. An einem geänderten Element steht je Feld der Wert
  beider Seiten („Telefon: 040 1 → 040 2“, ohne Angabe „leer“), wenn beide höchstens 40 Zeichen
  lang sind (`WERT_LAENGE`), sonst der Feldname (`feldUnterschiede`, `klartextAus` in
  `src/bereiche/planlauf/domain/abgleichEintraege.ts`).
  Was die Sicherung gelöscht hat und der Bestand noch führt, ermittelt
  `loeschungenErmitteln` (`src/bereiche/planlauf/domain/abgleichLoeschungen.ts`); verglichen wird
  das Übrige so, als stünde es dort noch (`verweiseAngleichen`), damit eine Löschung eine Zeile
  bleibt: ein Projekt samt Inhalt, ein Eintrag samt Planläufen und den dort ebenfalls gelöschten
  Plänen, ein Gewerk samt Funktionen, wenn dort alle gelöscht sind. Die Zeile sagt „Von …
  gelöscht – mit Haken auch hier, samt … laufenden Planläufen.“ (hier Gelöschtes: „Von … gelöscht –
  mit Haken kommt es zurück.“), warnt mit „Hier eingetragen, dort nicht bekannt: …“ bzw. „Hier
  geändert, dort nicht bekannt.“ und nennt Folgen: „… Pläne bleiben als Einzelpläne.“, „Hier noch
  zuständig für … offene Schritte.“, „Hier besetzt mit ….“, „Hier noch im Pflichtenheft ….“, „Hier
  noch gewählt in ….“. Was dort bekannt war, sagt `Loeschvermerk.bekannt`: an einem Planlauf die
  Zeitpunkte seiner Protokollzeilen und sein Stand (`laufStand`), sonst die letzte Änderung; ohne das
  Feld (Löschungen früherer Fassungen) zählt der Zeitpunkt des Löschens. Gewählt löscht
  `loeschungenUebernehmen` über die Löschfunktionen aus
  `src/bereiche/planlauf/domain/bestand.ts`; der Löschvermerk übernimmt Zeitpunkt und Person aus der
  Sicherung und nennt als bekannt, was eine der beiden Seiten kannte; der Fuß zählt „… zu löschen“,
  die Kurzmeldung „1 Element gelöscht“ bzw. „… Elemente gelöscht“.
  Der Stern neuer und kopierter Projekte bleibt nur, wenn ihn `neuesProjektMarkieren`
  (`src/bereiche/planlauf/domain/markierung.ts`) gäbe; ohne ihn bekommen sie den eigenen Kontakt
  (`mitEigenemKontakt`).
  Funktionen ordnet der Abgleich über die Kennung zu, dann über die Kennung
  ohne angehängtes „~Gewerk“ bei gleichem Gewerk (`kennungOhneGewerk` – frühere
  Umstellungen hängten das Gewerk wiederholt an; gilt auch für Löschvermerke),
  zuletzt über Projekt, Name und Gewerk (Hinweis „über Name und Gewerk
  zugeordnet“ – nicht, wenn sich die Kennungen nur um „~Gewerk“ unterscheiden).
  Fehlende Gewerke ergänzt `verweiseBereinigen` nur, wenn die Sicherung oder eine
  Funktion sie führt und sie mit dem Übernommenen hereinkommen: Ein Gewerk, das im Bestand schon gelöscht war und
  das Einträge nur noch als Angabe führen, kommt nicht von selbst zurück – nur
  ausdrücklich gewählt oder wenn etwas Hereingekommenes es nennt
  (`gewerkNennungen`: was vorher niemand mit dieser Kennung nannte – eine
  gewählte Funktion, ein neuer Eintrag oder ein als Kopie übernommenes Projekt,
  dessen Funktionen das Gewerk führen; es steht dann wieder in der Gewerkeliste).
  Welcher Stand eines Eintrags gilt, entscheidet `eintraegeVergleichen`
  (`src/bereiche/planlauf/domain/abgleichEintraege.ts`): je Eintrag die Planläufe
  der Seite, die daran gearbeitet hat (`arbeitAmLauf` in
  `src/bereiche/planlauf/domain/protokoll.ts`, abgelesen am Änderungsprotokoll),
  bei Arbeit auf beiden Seiten die der Sicherung; kennen beide dieselben
  Eintragungen und führen einen Lauf doch verschieden, die des zuletzt
  übernommenen Stands (`zuletztUebernommen`, aus den Zeilen des Protokolls mit
  `quelle` `'import'`); Angaben des Eintrags vom jüngeren Stand
  (`geaendertAm`). Warnungen stehen an der Zeile (`warnungen`):
  „Nimmt zurück, was hier eingetragen wurde: …“ (die jüngsten drei Zeilen des
  Protokolls, „und … weitere Einträge“), „Ersetzt, was hier gilt: …“ (Schritte
  mit hiesigem Status und Feldern, die in der Sicherung anders sind, ohne dass
  eine neue Eintragung es erklärt), „Ersetzt, was hier später geändert
  wurde: …“, „… anders als hier – wer das geändert hat, hält das
  Änderungsprotokoll nicht fest.“ (Art, Antworten, Nachfolger, paralleler Block,
  Nachweis, Versandmail und E-Mail-Regeln eines Schritts), „Ersetzt das
  Pflichtenheft des Bestands samt der Ausgabe vom ….“ und an den Projektdaten
  „1 freier Tag entfernt (…) – verschiebt offene Termine.“; gewählt erscheinen
  sie rot, der Fuß nennt „… mit Warnung“. Bringt die Sicherung zu einem Eintrag
  nichts Neues, trägt die Zeile „im Bestand weiter“ (`zurueck` `'weiter'`; die
  Warnung gedämpft, solange sie nicht gewählt ist). Hat sie in Angaben, die nicht
  den Planläufen folgen, etwas anderes und ist der Bestand jünger, trägt die
  Zeile „im Bestand später geändert“ (`'geaendert'`) – ebenso ein hier jüngerer
  Kontakt, eine solche Funktion oder ein solcher Workflow. „alle wählen“ lässt
  beide aus, ebenso, was eine Seite gelöscht hat. Vorgewählt sind neue Elemente –
  nicht bei abweichender Projektnummer, mit Warnung, wenn der Bestand Pläne
  davon schon führt („Enthält … der Bestand schon führt.“), oder wenn eine
  Person jemandem die Funktion abnimmt („übernimmt … von …“). Hier gelöschte
  Pläne und Planläufe, deren Verzeichnis bzw. Eintrag noch steht, haben eine
  eigene Zeile. Das Pflichtenheft hat eine eigene Zeile, wenn beide Seiten das
  Projekt führen; „Projektdaten“ lässt Pflichtenheft, Markierung und gemerkte
  Spalten und Funktionen der Importe (`importSpalten`) des Bestands stehen. Nach dem Übernehmen hat jede
  Funktion höchstens eine Person (`einePersonJeFunktion`): die ausdrücklich
  gewählte, sonst die des Bestands; der eigene Kontakt behält seine.
  Ohne Unterschiede: „Keine Unterschiede“; steht etwas nur im Bestand, „Nichts zu übernehmen“ mit
  „… Elemente stehen nur im Bestand.“ Übernommen wird über `datenAbgleichen`;
  Läufe gleicher Kennung vereinigen Protokoll, Historie und Erinnerungen
  (`laufVereinigen`), „Prüfbericht erstellt am …“ behält den jüngeren Tag.
  Stammt der gespeicherte Stand aus einer neueren Fassung, sind beide Wege
  gesperrt (auch `ersetzeDaten` im Store ersetzt dann nichts), ebenso, solange
  hier etwas ungespeichert ist und ein anderes Fenster gespeichert hat
  (`speicherZustand` `'ueberholt'`); nach einem Ladefehler das Abgleichen. Passt
  die Sicherung voraussichtlich nicht in den Speicher (`passtInDenSpeicher` in
  `src/bereiche/planlauf/store/speicherplatz.ts`), sagt der Dialog es vorher,
  ohne etwas zu sperren. **Zurücksetzen** (Rückfrage „Daten zurücksetzen?“: „Alle Projekte,
  Workflows, Funktionen und Vorlagen des Planlaufmanagements werden gelöscht, auch Ihre eigenen. Danach
  steht nur noch das Mitgelieferte da, darunter das Beispielprojekt. Was Sie behalten möchten, sichern
  Sie vorher über „Sicherung“.“; Meldung „Demodaten wiederhergestellt.“): verwirft den
  Bestand und lädt die Demodaten mit dem Projekt „Beispielprojekt Nordkreuz“ (`src/bereiche/planlauf/domain/seed.ts`) –
  `bearbeiter` („Angemeldet als“ samt
  E-Mail-Nachfrage) bleibt (`zuruecksetzen` in
  `src/bereiche/planlauf/store/store.tsx`); führt ein anderer Bereich das Projekt 2026-014 schon, gilt
  dessen Bezeichnung (Abschnitt 9); gesperrt, solange der gespeicherte
  Stand aus einer neueren Fassung stammt („Gesperrt, damit der Stand aus der
  neueren Fassung erhalten bleibt“) oder das andere Fenster gespeichert hat
  („Gesperrt, damit der Stand erhalten bleibt, den ein anderes Fenster
  gespeichert hat“).
* **Hinweisleisten** (`src/bereiche/planlauf/components/Hinweisleisten.tsx`,
  zwischen Kopfzeile und Inhalt) nach `ladeZustand` und `speicherZustand` des Stores: „Der gespeicherte
  Stand ließ sich nicht laden.“ mit „Gespeicherten Stand herunterladen“ und „Mit Demodaten neu
  beginnen?“; „Die gespeicherten Daten stammen aus einer neueren Fassung von KaPlan.“ mit „Seite
  neu laden“; „Nicht gespeichert – bitte Sicherung herunterladen.“ samt Grund
  („Der Speicher des Browsers ist voll“ bzw. „Der Browser lässt das Speichern
  nicht zu (etwa durch Datenschutzeinstellungen)“) mit „Sicherung herunterladen“ und „Erneut
  speichern“; „Nicht gespeichert – ein anderes Fenster hat inzwischen gespeichert.“ mit „Sicherung
  herunterladen“ und „Gespeicherten Stand übernehmen …“ (Rückfrage „Gespeicherten Stand
  übernehmen?“, danach „Gespeicherten Stand übernommen.“); „Der Speicher des Browsers wird knapp.“
  mit „Sicherung herunterladen“ und „Später“ – nur, solange gespeichert ist, es steht also stets
  höchstens eine Leiste zum Speicher. Den nicht gespeicherten Stand hält `ungespeichertHalten`
  (`src/shared/speicher.ts`) im Arbeitsspeicher des Fensters, auch über einen Wechsel des Bereichs
  (`ladeDaten` liefert ihn zuerst); solange einer gehalten wird, fragt der Browser vor dem Neuladen
  und Schließen nach (`beforeunload`) – in jedem Bereich, nicht beim Öffnen einer E-Mail
  (`programmOeffnen`, Verknüpfungen mit `mailto:`). Gelingt das Speichern wieder: „Wieder
  gespeichert.“ Die Vorwarnung kommt ab 80, 90 und 95 % Füllstand (`knapperSpeicher` in
  `src/bereiche/planlauf/store/speicherplatz.ts`, gemessen an `SPEICHER_GRENZE` ohne die Rohkopien);
  „Später“ gilt bis zur nächsten Stufe, höchstens bis zum Neuladen. Eine Umstellung beim Laden (neue Fassung, neue
  Stammdaten) meldet sich dort nicht – auf Wunsch, KaPlan ist nicht offiziell im Einsatz; das Feld
  `hinweiseNachUmstellung` eines zwischenzeitlichen Stands verwirft `aufbereiten` in
  `src/bereiche/planlauf/store/storage.ts`.
* **Aufklappmenüs** (`AufklappMenue` in `src/shared/menue.tsx`, Gestaltung `.aufklapp-menue` in
  `src/shared/global.css`): „Schritt hinzufügen“ im Workflow-Editor
  (`src/bereiche/planlauf/components/WorkflowEditor.tsx`), die Schrittwahl und die Spaltenfilter der Planlaufliste (Eintrag
  „Alle“, der gewählte Wert hervorgehoben), der Haken „Erledigt“ (`ErledigtButton` in
  `src/bereiche/planlauf/components/SchrittStatus.tsx` – in Planlaufliste, Übersicht und
  Fristenliste derselbe; er fragt in Stufen, jede mit eigenem Titel: bei mehreren anstehenden
  Schritten „Welcher Schritt ist erledigt?“, bei einer Entscheidung „„…“ – mit welcher Antwort?“
  – je Antwort ihr Weg darunter (`antwortWeg`: „weiter mit „…““, „zurück zu „…““, „beendet den
  Zweig“, „beendet den Planlauf“, dazu „· Nacharbeit“), die vorgemerkte hervorgehoben –, zuletzt
  „„…“ mit „…“ erledigt am …“ mit „Heute“, „Gestern“ bzw. „Letzter Arbeitstag“ (nur, wenn er
  nicht vor dem Eingang liegt) und „Anderes Datum …“, das den Dialog „Schritt erledigen“ bzw.
  „… erfassen“ öffnet: „Antwort“, „Ist“ – „Tag der Erledigung – höchstens heute“ –, ggf. die
  Nachweis-Nr. (nach „Wieder öffnen“ als Korrektur mit der bisherigen vorbelegt und beim Fokus markiert,
  solange sie unverändert dasteht – ebenso in „Schritte erledigen“); „Bitte das
  Ist-Datum angeben.“, „Das Ist-Datum darf nicht in der Zukunft
  liegen.“, Hinweis „Das Ist liegt vor dem Eingang (…).“, am ersten Schritt im ersten Durchlauf
  „Das Ist liegt vor dem geplanten Beginn (…) – die Fristen danach zählen ab dem Ist.“,
  `vorEingangText`; ebenso je Zeile in „Schritte erledigen“) und „Status ändern“ der
  Baubetriebsplanung. Das Menü liegt per
  Portal im `body`, öffnet bei Platzmangel nach oben, bleibt im Fenster und scrollt selbst;
  der erste Eintrag erhält den Fokus, Pfeiltasten, Home und End wechseln den Eintrag, Escape
  schließt und gibt den Fokus an den Knopf zurück; Tab, ein Klick oder Tippen daneben,
  Scrollen und eine Größenänderung schließen es ebenfalls.
  Nach einer Wahl bleibt der zweite Klick desselben Doppelklicks ohne Wirkung (`folgeklickSchlucken`:
  `mousedown` und `click` mit `detail` über 1, bis zum nächsten eigenen Klick) – er wählt weder in der
  nächsten Stufe des Hakens noch schließt er den eben geöffneten Dialog.
  Nach einer Wahl setzt das Menü den Fokus im nächsten Bild (`requestAnimationFrame`) auf den
  Knopf, wenn der Fokus auf `body` gefallen ist und der Knopf noch im Dokument steht; ein Dialog, den
  die Wahl öffnet, behält ihn. Der Erledigt-Haken einer Zeile der Planlaufliste
  (`src/bereiche/planlauf/components/PlanlaufListe.tsx`) ist für einen wie für mehrere anstehende
  Schritte derselbe Knopf (bei einem fragt er gleich nach Antwort bzw. Tag) und bleibt so auch
  dann im Dokument, wenn nach der Wahl nur noch ein Schritt ansteht. Verschwindet der Haken
  doch – in „Meine To-Dos als …“ der Übersicht und in der Fristenliste verlässt die Zeile die
  Liste, in der Planlaufliste hat ein abgeschlossener Lauf keinen Haken mehr oder die Zeile
  fällt aus dem Statusfilter –, setzt
  `fokusInListeHalten` (`src/shared/fokus.ts`, aufgerufen vom `ErledigtButton` vor dem
  Erledigen) den Fokus auf den Haken der nächsten Zeile, sonst der vorigen, sonst auf die
  Überschrift der Karte (mit `tabindex="-1"`, solange sie den Fokus hat; abgerundeter
  Fokusring über `:is(h1, h2, h3)[tabindex='-1']` in `src/shared/global.css`). Die Karte trägt
  dafür `data-fokus-liste` (`Card` in `src/shared/ui.tsx` reicht weitere Attribute durch).
  Öffnet der Abschluss einen Dialog – etwa „E-Mail senden“ –, greift das erst, wenn er
  geschlossen ist, ob mit Escape oder „Schließen“; ein Klick auf die Fläche neben dem Dialog
  (`.overlay`) beendet das nicht.
* **Aktionsleiste** (`AuswahlLeiste` in `src/bereiche/planlauf/components/AuswahlLeiste.tsx`,
  Klassen `.pl-auswahl-…` in `src/bereiche/planlauf/components/auswahl.css`; Planliste, Planläufe
  und Fristenliste): letztes Element der Karte mit `data-fokus-liste`, `position: sticky` am unteren
  Rand von `.content`, `role="region"` mit dem Namen „Aktionen für die Auswahl“ – zu sehen, solange
  etwas gewählt ist. Zuerst die Anzahl (`role="status"`, ihr Element steht auch ohne Auswahl leer im
  Dokument), dann „Auswahl aufheben“, dann die Aktionen der Liste. Ist die Leiste höchstens 800 px
  breit, eine Zeile, die quer rollt (`@container`). Am Ende der Liste behält die Karte nach dem
  Verschwinden der Leiste deren Höhe als Außenabstand, bis der Platz nicht mehr im Bild ist – die
  Zeilen bleiben stehen. `--auswahl-leiste-oben` (am `<html>`) nennt den Abstand ihrer Oberkante vom
  unteren Rand des Fensters: `.toast-wrap` steht darüber, und `scroll-padding-bottom` an `.content`
  rollt eine mit Tab erreichte Zeile über sie. Tastatur: Hinter jedem gesetzten Kästchen steht „Zu den
  Aktionen“ (`AuswahlSprung`; ein Halt nur, solange der Fokus in derselben Zelle ist), am Anfang der
  Leiste „Zurück zur Liste“; beide sind nur mit Fokus zu sehen. Verschwindet die Leiste mit einer
  Aktion oder ist der gedrückte Knopf danach gesperrt, setzt `fokusInListeHalten` den Fokus auf das
  zuletzt bediente Kästchen, sonst auf das nächste darunter, sonst darüber, das im Bild steht, in der
  leeren Liste auf die Überschrift der Karte.
* **Dialoge** (alle Bereiche; `Modal` in `src/shared/ui.tsx`, `role="dialog"` mit
  `aria-modal` und `aria-labelledby` auf den Titel; der Fuß `.modal-footer` bricht
  bei vielen oder langen Knöpfen um, `flex-wrap` in `src/shared/global.css`): Beim Öffnen behält ein Feld mit
  `autoFocus` den Fokus; sonst setzt ihn `anfangsFokus` auf das erste Eingabefeld des Inhalts
  (`eingabeFeld`: Text-, Zahl- und Datumsfelder, Textbereiche, Auswahllisten – keine Kästchen,
  Optionsfelder oder Knöpfe), wenn es ohne Scrollen ganz zu sehen ist (`ganzSichtbar`), sonst
  auf den Dialog selbst (`tabIndex={-1}`); auf Touch-Geräten (`(pointer: coarse)`) setzt
  `anfangsFokus` ihn immer auf den Dialog selbst – ein Feld mit `autoFocus` behält ihn auch
  dort. Fokussiert wird mit `preventScroll`. Tab und Umschalt+Tab bleiben im
  obersten Dialog (`fokusHalten`; Optionsfelder einer Gruppe sind ein Tab-Halt), Escape schließt
  nur ihn (`obersterDialog`; ein Listener `dialogTaste` am `window`, solange ein Dialog offen
  ist – was ein Feld oder Menü selbst mit `preventDefault` behandelt, erreicht ihn nicht). Liegt
  ein eigener Dialog mit `role="dialog"` und `aria-modal="true"` darüber (der Workflow-Editor
  `src/bereiche/planlauf/components/WorkflowEditor.tsx`, mit `tabIndex={-1}`), regelt er die
  Tasten selbst. Ein Klick neben den Dialog (`mousedown` auf dem Overlay, mit `preventDefault` –
  der Fokus bleibt stehen) schließt ihn ebenfalls, außer bei `klickDanebenSchliesst={false}`:
  „Sicherung abgleichen“ (`src/bereiche/planlauf/components/Abgleich.tsx`, ein breiter `Modal`
  mit `klasse="ab-modal"`) bleibt dann offen, damit eine aufwendige Auswahl nicht verloren geht;
  ebenso alle Dialoge mit längeren Eingaben – der Dialog einer E-Mail-Vorlage
  (`src/bereiche/planlauf/pages/Vorlagen.tsx`), „E-Mail für Outlook vorbereiten“
  (`EmailDialog.tsx`), der Eintragsdialog der Planliste (`Plaene.tsx`), die Vorschau beider
  Importe (`PlaeneImport.tsx`, `RollenImport.tsx`), „Neuer Index“ (`NeuerIndexDialog.tsx`), der
  Besetzungsdialog (`RollenFunktionen.tsx`) und der Assistent des Pflichtenhefts (`Assistent.tsx`),
  dazu im Planlaufmanagement „Schritt anpassen“ und „Schritt einfügen“ (`PlanlaufDetail.tsx`),
  „Neues Projekt“ und „Projekt bearbeiten“ (`Projekte.tsx`), „Neue Funktion“ und „Funktion
  bearbeiten“ (`FunktionsFelder.tsx`), der Planpaket-Dialog (`PaketDialog.tsx`) und der Kurzdialog
  „Neues Planverzeichnis“ bzw. „Neues Planpaket“ über dem Eintragsdialog (`Plaene.tsx`), „Neuer
  Index“ und „Planläufe abbrechen“ für die Auswahl der Planliste (`PlanlisteAktionen.tsx`),
  „Schritte erledigen“ (`SammelErledigen.tsx`), „Planlauf abbrechen“ (`AbbruchDialog.tsx`), „Verzug
  zuordnen“ und „Basis neu festlegen“ (`Terminnachweis.tsx`), „Person ersetzen“
  (`RollenFunktionen.tsx`), „Spalten zuordnen“ (`SpaltenZuordnen.tsx`), „Workflow ändern und neu
  starten“ bzw. „Auf aktuelle Fassung umstellen“ (`PlanlaufDetail.tsx`, mit den über „Individueller
  Workflow“ angepassten Schritten), „Workflow ändern“ für die Auswahl der Planliste
  (`PlanlisteAktionen.tsx`), „Zeitraum hinzufügen“ (`FreieTage.tsx`), „Soll vorgeben“
  (`Fristen.tsx`), der Dialog „… erfassen“ für „Freigabe-Nr.“ bzw. „Prüfbericht-Nr.“
  (`SchrittStatus.tsx`; ohne Nachweis, als „Schritt erledigen“ bzw. „Schritt überspringen“, ist er
  eine Rückfrage und schließt beim Klick daneben) und „Änderungen vermerken“ des Pflichtenhefts
  (`AusgabeDialog.tsx` – die erste Ausgabe „Pflichtenheft ausgeben“ ist ebenfalls eine Rückfrage).
  Rückfragen, Dialoge, in denen man nur auswählt oder einen einzelnen Wert angibt (etwa „Planpaket
  zuweisen“, „Gewerk / Planungsphase“ und „Eingang Soll“), die Optionen für Druck und Export und
  reine Anzeigen schließen im Planlaufmanagement weiter beim Klick daneben;
  außerdem „E-Mail senden“ (`NeuZustaendig.tsx`) – der Dialog lässt sich nach dem Schließen nicht
  wieder aufrufen – und das Ergebnis von „Schritte erledigen …“ („Schritte erledigt“ bzw. „Schritte
  übersprungen“, `SammelErledigen.tsx`), wenn es „E-Mail senden …“ anbietet; ohne schließt es beim
  Klick daneben.
  Löst er den Dialog „Sicherung einspielen“ ab, erhält er selbst den Fokus (er hat kein
  Eingabefeld), nicht sein Knopf „Schließen“; nach dem Schließen geht der Fokus an das Element
  zurück, von dem „Sicherung einspielen“ kam („Einspielen“).
  **Rückfrage „Änderungen verwerfen?“** (`useVerwerfenFrage` in
  `src/bereiche/planlauf/components/Verwerfen.tsx`, ein `ConfirmDialog` mit „Verwerfen“ und „Weiter
  bearbeiten“): Mit ungespeicherten Eingaben erscheint sie bei Escape, Kreuz und „Abbrechen“ sowie
  bei „Zurück“, „Vorwärts“ und einer geänderten Adresse; beim Neuladen fragt der Browser
  (`useUngespeichert`). Ohne Änderung schließt der Dialog sofort, „Zurück“ verlässt dann die Seite.
  Meist entscheidet der Vergleich mit dem Stand beim Öffnen (`useAusgangsstand`); eine Person, die in
  „Schritt anpassen“ gewählt und wieder auf „– laut Funktion –“ gestellt ist, zählt dabei nicht,
  ebenso wenig ein geleertes Kilometerfeld im Assistenten. Die Felder „Ort“, „Funktion (OE)“ und
  „Name“ des Deckblatts gelten im Assistenten mit jedem Zeichen (`UnterschriftFelder` mit `sofort`,
  `src/bereiche/planlauf/pages/projekt/pflichtenheft/bausteine.tsx`), auf der Seite des Pflichtenhefts
  verzögert (`EntwurfFeld`). Sie steht in: Eintragsdialog
  („Die Angaben zu diesem Eintrag gehen verloren.“ bzw. „Die Änderungen an diesem Eintrag gehen
  verloren.“), E-Mail-Vorlage („Die neue Vorlage geht verloren.“ bzw. „Die Änderungen an dieser
  Vorlage gehen verloren.“), „E-Mail für Outlook vorbereiten“ („Die Änderungen an dieser E-Mail
  gehen verloren.“ – nicht mehr, sobald sie an Outlook übergeben oder kopiert ist, `uebergeben`),
  Besetzungsdialog („Die Angaben zur Person gehen verloren.“), „Neue Funktion“ und „Funktion
  bearbeiten“ („Die Angaben zur Funktion gehen verloren.“), „Prüfbericht erstellen“ („Der Prüfbericht
  wird nicht gespeichert – die Angaben seit dem Öffnen bzw. dem letzten PDF gehen verloren.“),
  Assistent des Pflichtenhefts („Die Angaben im Assistenten gehen verloren. Personen lassen sich
  auch nach dem Erstellen im Reiter „Funktion“ eintragen.“), „Änderungen vermerken“ („Die angepassten
  Einträge für den Änderungsindex gehen verloren.“), „Schritt anpassen“ und „Schritt einfügen“ („Die
  Änderungen an diesem Schritt gehen verloren.“ bzw. „Die Angaben zum neuen Schritt gehen
  verloren.“), „Verzug zuordnen“ („Die Angaben zur Zuordnung gehen verloren.“), „Workflow ändern und
  neu starten“ (nur nach angepassten Schritten: „Die angepassten Schritte gehen verloren.“), „Schritte
  erledigen“ (nach geändertem Ist, anderer Antwort, Nummer oder abweichendem Freigabedatum – gemessen an
  der Vorbelegung –, nicht nach Auswahl oder Art: „Die Angaben zu diesen Schritten gehen verloren.“), den
  Vorschauen beider Importe („Die Auswahl der Zeilen und die Zuordnung der Spalten gehen verloren.“
  bzw. „Die Zuordnung der Spalten und die gewählten Funktionen gehen verloren.“) und „Sicherung
  abgleichen“ („Die Auswahl der Elemente geht verloren.“). Sind mehrere Ansichten offen, führt
  `useUngespeichert` sie als Schichten: Bei „Zurück“ schließen die unveränderten von oben, und nur
  die oberste mit Änderungen fragt. Eine Adresse, die ein anderes Programm öffnet, fragt nicht
  (`oeffnetProgramm` in `src/shared/speicher.ts`).
  **In einem anderen Fenster gelöscht** (`GeloeschtHinweis` in
  `src/bereiche/planlauf/components/Verwerfen.tsx`): Führt der Bestand nicht mehr, was ein Dialog bearbeitet,
  steht über seinen Knöpfen „… wurde in einem anderen Fenster gelöscht und lässt sich nicht mehr speichern.“
  (`role="alert"`); „Speichern“ und „Löschen“ sind gesperrt, die Eingaben bleiben stehen. Kommt der
  Gegenstand zurück, entfällt beides. Er steht in: Eintragsdialog („Dieser Eintrag“; darüber geöffnete
  Dialoge zum gelöschten Eintrag schließen), „Planpaket bearbeiten“ („Dieses Planpaket“), „Funktion
  bearbeiten“ in Einstellungen und Projekt sowie Besetzungsdialog einer Funktion („Diese Funktion“) und
  Workflow-Editor („Dieser Workflow“). `addRun` (`src/bereiche/planlauf/store/store.tsx`) legt keinen
  Planlauf zu einem Eintrag an, den der Bestand nicht führt. Führt der Bestand nur das im Eintragsdialog
  gewählte Planverzeichnis oder Planpaket nicht mehr, zählt es nicht (`eltern`, `gewaehltesPaket` in
  `PlanDialog`): Der Plan wird als Einzelplan mit eigenem Planlauf bzw. ohne Paket gespeichert, wie die
  Felder es zeigen.
  Verschwindet das fokussierte Element, bleibt der Fokus im Dialog (`MutationObserver`). Nach dem
  Schließen geht der Fokus an das Element zurück, das ihn vor dem Öffnen hatte
  (`fokusVorDemOeffnen`; kam die Wahl aus einem Aufklappmenü, an dessen Knopf mit
  `aria-haspopup="menu"` und `aria-expanded="true"`), sofern es noch im Dokument steht; löst ein
  Dialog einen anderen ab, landet der Fokus im neuen. Das Overlay hat eine Spalte
  `minmax(0, 1fr)`, damit breiter Inhalt den Dialog auf schmalen Bildschirmen nicht
  verbreitert. `Callout` nimmt eine `role` („alert“ für Hinweise, die erst auf eine Handlung hin
  erscheinen). Kurzmeldungen (`ToastProvider` in `src/shared/toast.tsx`; die Anzeigezeit beginnt,
  sobald die Meldung zu sehen ist, und wächst mit ihrer Länge – `anzeigeDauer`, höchstens zehn
  Sekunden) stehen in `.toast-wrap`
  – über dem Hinweis „Neue Fassung“ und der Aktionsleiste der Listen; ist beim Erscheinen der ersten
  ein Dialog offen (`.overlay [role="dialog"]`), am oberen Rand des Fensters (`.toast-wrap.oben`),
  und zwar so lange, wie eine Meldung dasteht; Klicks gehen hindurch (`pointer-events: none`) –
  mit `role="status"` und `aria-atomic="false"` – Bildschirmleser lesen jede neue Meldung für sich
  vor, auch wenn eine ältere noch steht, ohne dass der Fokus wandert. `.toast-wrap` ist so breit
  wie die längste Meldung, höchstens `min(640px, calc(100vw - 32px))`; `.toast` hat einen festen
  Radius (20 px), damit umbrechende Meldungen nicht zur Ellipse werden (`src/shared/global.css`). Die Ablagefläche `.drop-zone` der Import-Dialoge `PlaeneImport.tsx`,
  `RollenImport.tsx` (`src/bereiche/planlauf/pages/projekt/`) und
  `src/bereiche/projektsteuerung/components/BeteiligteImport.tsx` ist über `alsKnopf`
  (`src/shared/ui.tsx`) per Tastatur bedienbar: `role="button"`, Tab-Halt, Enter und Leertaste
  öffnen die Dateiauswahl. Anklickbare Zeilen (`tr.clickable`, `.list-row.clickable`) sind über
  `alsKlickZeile` (`src/shared/ui.tsx`; `alsKnopf` baut darauf auf) Tab-Halte ohne Rolle
  „button“: Enter und Leertaste öffnen wie der Klick, Tasten auf Knöpfen und Kästchen in der
  Zeile lösen sie nicht aus, den Fokus zeigt `src/shared/global.css` an der ganzen Zeile. Im
  Planlaufmanagement gilt das für die Liste der Planläufe
  (`src/bereiche/planlauf/components/PlanlaufListe.tsx`), „Meine To-Dos“ und Projekte der
  Übersicht (`Dashboard.tsx`), Einträge und Planpakete der Planliste (`Plaene.tsx`), die
  Funktionen (`Funktionen.tsx`) sowie Funktionen und Personen im Projekt
  (`RollenFunktionen.tsx`); in der Baubetriebsplanung für die Anmeldungstabellen des Projekts
  (`src/bereiche/baubetrieb/pages/ProjektDetail.tsx`), die Zeilen der Übersicht
  (`src/bereiche/baubetrieb/pages/Uebersicht.tsx`) und den Anmeldebedarf unter „Termine &
  Nachhaken“ (`src/bereiche/baubetrieb/pages/Termine.tsx`). Felder, in denen die Eingabetaste
  den Dialog abschließt, nutzen `beiEnter` (`src/shared/ui.tsx`): Die Aktion läuft, die
  Standardaktion der Taste entfällt – sonst gäbe `Modal` den Fokus an den Öffner zurück und
  dieselbe Taste löste ihn noch einmal aus („Neues Gewerk“ in Planlaufmanagement und
  Projektsteuerung, „Angemeldet als“, Projektnummer, G-Nummer und Projektname in „Neues Projekt“
  und „Projekt bearbeiten“ des Planlaufmanagements, Freigabe- bzw. Prüfbericht-Nr. in `SchrittStatus.tsx`,
  „Neues Planverzeichnis“ und „Neues Planpaket“ aus der Auswahl im Eintragsdialog).
* **Fenstertitel** (nur Planlaufmanagement; `fensterTitel` und der Effekt auf `document.title` in
  `src/bereiche/planlauf/App.tsx`): im Projekt `projektTitel` (Projektnummer und Name, in allen
  Reitern gleich), auf der Übersicht der Name des Bereichs (`BEREICH_TITEL.planlauf`), sonst der
  Titel der Kopfzeile (`kopfzeile` – im Planlauf dessen Name, bei einer unbekannten Kennung
  „Projekt“ bzw. „Planlauf“), dahinter nach einem Gedankenstrich „KaPlan“ (`FENSTER_TITEL`). Im
  eigenen Fenster der installierten App (`display-mode: standalone`) steht „KaPlan“ davor statt
  dahinter: Chromium zeigt in der Fensterleiste einer App nur Titel, die mit ihrem Namen
  beginnen, sonst allein den Namen.
  Gesetzt wird der Titel nur, wenn er sich ändert – der Druck mit `titelAlsDateiname`
  (`druckeHtml` in `src/shared/print.ts`) leiht sich den Fenstertitel als Dateinamen und stellt
  ihn danach selbst zurück –, und beim Verlassen des Bereichs steht wieder „KaPlan“ (der Titel
  aus `index.html`); Bereichsauswahl, Baubetriebsplanung und Projektsteuerung setzen keinen.
* **Flucht** (alle Bereiche): Kopfzeile und Inhalt sind gleich breit und liegen an derselben
  Stelle (`.topbar-inner` und `.content-inner`, höchstens `--arbeitsbreite`, mittig, mit
  `--seitenrand` zum Rand); `.topbar` und `.content` halten den Platz des Rollbalkens frei
  (`scrollbar-gutter: stable` in `src/shared/global.css`). Der Seitentitel beginnt an der
  linken Kante der Kacheln, das Hauslogo endet an ihrer rechten.
* **Tabellen** (alle Bereiche): `.table-scroll` schneidet ab 861 px quer ab, damit die
  Kopfzeile stehen bleibt; passt eine Tabelle nicht in ihre Karte, setzt
  `tabellenBreiteBeobachten` (`src/shared/tabellen.ts`, aufgerufen in `src/main.tsx`) die
  Klasse `table-scroll-quer`, und sie scrollt quer. Fristenliste und „Meine To-Dos als
  Planlaufmanagement“ werden dagegen in einem Rahmen unter 900 px zu Karten (2.1). Der Ampelpunkt `.dot`
  (`src/shared/global.css`) ist `inline-block`, damit er auch in einer Tabellenzelle
  eine Größe hat. Eine neue Seite beginnt oben
  (`useNachObenBeiSeitenwechsel` in `src/shared/scrollen.ts`, am Inhaltsbereich jedes
  Bereichs; ein Reiterwechsel scrollt nicht). Dialoge sind auf `100dvh` begrenzt.
* **Tageswechsel** (alle Bereiche): `useHeute` (`src/shared/tag.ts`, aufgerufen in `App()` jeder
  `App.tsx`) vergleicht jede Minute sowie bei `visibilitychange` und `focus` den Kalendertag und lässt den
  Bereich nur bei einem neuen Tag neu zeichnen. Der gespeicherte Bestand bleibt dabei, wie er ist;
  offene Dialoge und ihre Vorbelegungen, Auswahl und Filter sind Zustand der Ansicht und bleiben. Hängt ein
  mit `useMemo` gemerktes Ergebnis am Tag, steht er bei den Abhängigkeiten – etwa in
  `src/bereiche/planlauf/pages/Fristen.tsx`, `src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx` und
  `src/bereiche/baubetrieb/pages/Termine.tsx`. Im Planlaufmanagement hängt auch „Soll voraussichtlich …“
  künftiger Schritte am Tag, steht aber im Bestand (`RunStep.sollDatum`): Der Store
  (`src/bereiche/planlauf/store/store.tsx`, ebenfalls mit `useHeute`) gibt den Ansichten in `data` deshalb
  `termineAb(data, heute)` (`src/bereiche/planlauf/domain/bestand.ts`) – denselben Bestand mit den Läufen ab
  heute gerechnet, wie nach dem Neuladen. Gerechnet wird nur, wenn der Bestand nicht schon für diesen Tag
  gerechnet ist (`gerechnetFuer`, vermerkt beim Laden und in `bestandAendern`, nicht gespeichert);
  Speichern, Änderungen und Registerabgleich arbeiten weiter mit dem Bestand selbst. Der Gruß des
  Startbildschirms hat seinen eigenen Minutentakt (`src/shell/Start.tsx`).
* **Suche in Listen** (`nachSuche` in `src/shared/suche.ts`): Die Eingabe zerfällt an Leerraum – auch
  geschütztem – in Wörter; eine Zeile trifft, wenn jedes in ihren Texten vorkommt, ohne Reihenfolge und
  ohne Groß-/Kleinschreibung, ohne Eingabe treffen alle. Ein Wort, das mit einer Ziffer beginnt oder nur
  ein Zeichen lang ist, hängt am Wort davor, wenn beides so nebeneinander in einer Angabe einer Zeile steht
  (Titel, Name des Pakets …; „Bauabschnitt 1“), sonst zählt es für sich („LST 102“) – über zwei Angaben
  hinweg nie. Eine Angabe sind auch Gewerk und Index in Planliste und „Planläufe“ („LST b“) sowie Vor- und
  Nachname der Person in „Planläufe“, „Fristen & Erinnerungen“ und im Reiter „Funktion“. Verwendet in Planliste, „Planläufe“,
  „Fristen & Erinnerungen“ (dort auch für die Projekte ohne Stern), Projektliste, „Funktionen“, Reiter
  „Funktion“ und Katalog der Plancodierung (dort zählt die Überschrift der Gruppe mit) sowie in `fremdeTreffer`
  (`src/gemeinsam/ProjektBereiche.tsx`, Abschnitt 9). `FunktionsAuswahl` teilt die Eingabe selbst in Wörter;
  die eigenen Listen von Baubetriebsplanung und Projektsteuerung suchen die Eingabe als Ganzes.
* **Seitenleiste** (alle Bereiche; `useSeitenleiste`, `SeitenleisteGriff` und `SeitenleisteKnopf` in
  `src/shared/seitenleiste.tsx`): eine Karte wie die Kacheln des Inhalts (`.sidebar` in
  `src/shared/global.css`).
  *Breite Ansicht:* Der Griff mittig auf ihrem rechten Rand (`.leiste-griff`) heißt
  „Seitenleiste einklappen“ bzw. „Seitenleiste ausklappen“ und setzt
  `.sidebar.eingeklappt` und `.app.leiste-zu`; eingeklappt bleiben die Symbole der Menüpunkte
  und der markierten Projekte (Projektnummer und Name im Tooltip; `.nav-projekte` – statt der Überschrift
  „Projekte“ eine Trennlinie, ohne markiertes Projekt entfällt der Abschnitt), `KaPlanZeichen`
  aus `src/shared/logos.tsx`, die Initialen der angemeldeten Person und der Bereichswechsel –
  die Knöpfe der Sicherung und die Texte entfallen. Der Zustand liegt unter dem Schlüssel
  `kaplan-seitenleiste.v1` im `localStorage` und gilt in allen Bereichen.
  *Schmale Ansicht* (bis 860 px): Der Griff entfällt; der Knopf „Menü“ links in der Kopfzeile
  (`.menu-toggle`) klappt die Leiste über dem Inhalt auf (`.sidebar.open`). Sie schließt bei jedem
  Seitenwechsel – auch bei einem, der nicht aus ihr kommt, etwa per Zurück im Browser
  (hört auf `hashchange`) – und bei einem
  Klick auf den abgedunkelten Hintergrund.
* **E-Mail-Dialog** (`src/bereiche/planlauf/components/EmailDialog.tsx`): Vorlage wählen, Betreff
  und Text bearbeiten, „In Outlook öffnen“ (mailto) oder „Abbrechen“. Ein Wechsel der Vorlage füllt
  nur Betreff und Text neu; der Empfänger – auch ein von Hand eingetragener – bleibt stehen.
  Geänderter Betreff und Text bleiben je Vorlage gemerkt, solange der Dialog offen ist
  (`fassungen`).
  „Vorlage“ und „Empfänger“ stehen ab 640 px nebeneinander, je über die halbe Breite. Gibt
  es keine Vorlage, erscheint der Dialog „Keine E-Mail-Vorlage“ („Es ist noch keine
  E-Mail-Vorlage hinterlegt.“) mit dem Verweis auf „Vorlagen › E-Mail-Texte“ (die Vorlagen
  gelten für alle Projekte; Baustein `KeineVorlageHinweis`) – ebenso in
  `src/bereiche/planlauf/components/SammelErinnern.tsx` und, über den Zeilen, in „E-Mail senden“.
  An Outlook geht nur, was im Feld „Empfänger“ eine E-Mail-Adresse ist (`empfaengerAdressen` in
  `email.ts`: eine oder mehrere, mit „;“ oder „,“ getrennt, je „name@domäne.endung“ ohne
  Leerzeichen; übergeben und vermerkt werden sie mit „; “ verbunden): Sonst ist „In Outlook
  öffnen“ gesperrt – der Tooltip nennt den Grund („Kein Empfänger eingetragen“, „Im Feld
  „Empfänger“ steht keine gültige E-Mail-Adresse“ bzw. „Bei … ist keine E-Mail-Adresse
  hinterlegt“), `aria-describedby` zeigt auf die Hinweise im Dialog –, und unter dem Feld steht
  „Bitte eine gültige E-Mail-Adresse eintragen – mehrere mit „;“ trennen.“ Hat die Person keine
  Adresse, steht oben „Bei … ist keine E-Mail-Adresse hinterlegt – bitte im Projekt unter
  „Funktion“ bei der Person ergänzen oder hier eintragen.“
  Dieselbe E-Mail – gleiche Vorlage, gleicher Empfänger, gleicher Betreff – vermerkt der geöffnete
  Dialog nur einmal (`useVermerkt`; die Kennung geht über `onVermerkt` an „E-Mail senden“ und kommt
  bei „Erneut …“ als `schonVermerkt` zurück): Ist sie vermerkt, heißt der Knopf „Erneut öffnen“
  (`btn-outline`, Kurzmeldung „Outlook wird erneut geöffnet – die E-Mail ist schon vermerkt.“) bzw.
  im Hinweis zur Länge „Erneut kopieren“ („E-Mail erneut kopiert – vermerkt ist sie schon.“), und
  nach dem ersten Vermerk heißt „Abbrechen“ „Fertig“ – als Hauptknopf, wenn die gezeigte E-Mail
  vermerkt ist. Steht „ORDNERNAME EINFÜGEN“ im Text (`ordnernameOffen`), erinnert ein Hinweis
  daran („Im Text steht noch „ORDNERNAME EINFÜGEN“ – bitte durch den Ordnernamen ersetzen.“), bis
  der Text geändert ist; er sperrt nichts. Bei mehreren Schritten einer Person eine Sammel-E-Mail
  (Vorlage „Sammelerinnerung“, `sammelMailVorbereiten` in `email.ts`, Platzhalter
  `{{liste}}` und `{{anzahl}}`; eine Sammel-E-Mail umfasst stets ein Projekt – `{{liste}}` ohne
  Projektnummer je Zeile, `{{projekte}}` „im Projekt „…“ (…)“, `projekteText`; Plan, Schritt und
  übrige Einzelwerte kommen vom dringlichsten Schritt; `{{frist}}` nennt den Abstand
  mit Einheit, `relativText`). Ist dafür eine Einzelvorlage gewählt (`istEinzelvorlage`), steht
  über Vorlage und Schritten derselbe Hinweis wie in „Erinnern“ (`EinzelvorlageHinweis` in
  `EmailDialog.tsx`, Wortlaut in 2.2, `uebersicht`). Ist der Link länger als `MAILTO_GRENZE`
  (`zuLang` aus `mailLinks`),
  heißt der Hauptknopf „In Outlook öffnen und Text kopieren“: `textKopierenUndOeffnen` legt den
  Text – nur ihn, als reinen Text, ohne Empfänger und Betreff – in die Zwischenablage und öffnet
  danach Outlook mit Empfänger und Betreff (`mailtoOhneText`). Der Dialog bleibt dabei offen; der
  Hinweis sagt „Die E-Mail ist zu lang, um sie mit Text an Outlook zu übergeben: Outlook öffnet mit
  Empfänger und Betreff, der Text liegt dann in der Zwischenablage – dort mit Strg+V einfügen.“,
  nach dem Vermerk dazu „Die E-Mail ist vermerkt.“, und der Knopf heißt dann „Erneut öffnen und
  kopieren“ (Kurzmeldungen „Outlook wird geöffnet – den Text dort mit Strg+V einfügen.“ bzw.
  „Outlook wird erneut geöffnet, der Text ist kopiert – die E-Mail ist schon vermerkt.“). Schlägt
  das Kopieren fehl, wird nichts geöffnet und nichts vermerkt. Nur wenn schon Empfänger und
  Betreff die Grenze überschreiten (`mailtoOhneText` ist `null`), bleibt
  „In Outlook öffnen“ gesperrt („Zu lang für die Übergabe an Outlook – siehe Hinweis“), und der
  Hinweis bietet „Text kopieren“ an – ohne Empfänger gesperrt („Bitte zuerst einen Empfänger
  eintragen“); nach dem Kopieren steht dort „Die E-Mail ist vermerkt.“
  Lücken im Text („[SharePoint-Link Eingang fehlt]“, „[SharePoint-Link Ausgang
  fehlt]“, „[Anliegen fehlt]“, „[Auslöser fehlt]“, „[Freigabe-Nr. fehlt]“, „[Absender fehlt]“, `fehlendeAngaben`) meldet „Im Text fehlen
  Angaben: …“ („Bitte … ergänzen bzw. im Text von Hand eintragen.“ – „bei der Person unter „Funktion““,
  fehlt allein der Absender, „unter „Angemeldet als““, `nurAbsenderFehlt`). Übergeben wird nur per mailto (`mailLinks` in `email.ts`); eine
  Verknüpfung zu Outlook im Web gibt es nicht – der Wert `web` von `Erinnerung.weg`
  steht nur noch in Einträgen früherer Fassungen (`WEG_LABEL` in
  `src/bereiche/planlauf/components/common.tsx`). Jede vorbereitete E-Mail wird am Schritt vermerkt
  (`erinnerungen`; dieselbe je geöffnetem Dialog einmal, siehe oben).
  Sind bei derselben Person im selben Projekt weitere anstehende Schritte überfällig
  (`weitereUeberfaellige` in `src/bereiche/planlauf/domain/empfaenger.ts`), steht unter Vorlage und
  Empfänger ein Hinweis mit Person, Projekt und Zahl („weiterer Schritt“ bzw. „weitere Schritte“,
  `weitereText`; höchstens drei Codierungen, dann „…“, `kurzeListe`; dazu, wie viele davon „heute
  schon“ „gemahnt“ bzw. „erinnert“ sind) und dem Knopf „Alle in einer E-Mail …“:
  Er schließt den Dialog und öffnet „Erinnern“ (`SammelErinnern`) mit diesen Schritten und dem
  eigenen; ist an der E-Mail etwas geändert, fragt er vorher „Änderungen verwerfen?“. Nur in der Fristenliste und in der Planlaufliste (`onAlle`), bis zum ersten Vermerk; ohne
  gültige E-Mail-Adresse beim Kontakt steht der Hinweis ohne Knopf da.
  Empfänger ist die für den Schritt zuständige Person; aus „E-Mail senden“ die
  Person, die die E-Mail-Regel nennt (`empfaengerId`, vermerkt an `vermerk`). Der
  Platzhalter `{{antwort}}` nennt die gewählte Antwort einer Entscheidung, übersprungen ist er
  leer (`antwortText` in `email.ts`).
* **Vorlage „Rückmeldung mit Prüfvermerken“** (`rueckmeldungVorlage` in `seed.ts`, ID
  `mail-rueckmeldung`, Anlass Übergabe): Betreff „[{{projekt.nummer}}] Überarbeitung
  erforderlich: {{plan.nummer}} – {{plan}}“, im Text die Platzhalter
  `{{ausloeser.schritt}}`, `{{ausloeser.antwort}}`, `{{ausloeser.person}}` und
  `{{ausloeser.datum}}` (Bausteine „Auslöser: Schritt“, „Auslöser: Antwort“, „Auslöser:
  Person“, „Auslöser: Datum“): die nächste mit Antwort erledigte Entscheidung rückwärts im
  Verlauf (`ausloeserVon` in `email.ts`, über `Verlauf.vorgaenger`, auch über den Ausstieg
  aus einem Block; von mehreren gleich weit zurück die, deren gewählte Antwort zu dem Schritt
  führt – `nachfolger` –, sonst die zuletzt erledigte), ihre Antwort (`massgeblicheAntwort`), die Person aus der
  Momentaufnahme des Abschlusses (sonst Kontakt, sonst Funktion) und ihr Ist-Datum; ohne
  solche Entscheidung „[Auslöser fehlt]“ (`FEHLT_AUSLOESER`). In den Standard-Workflows trägt
  die Regel an „Rückmeldung an Planer“ diese Vorlage (`VORLAGE_NACH_SCHRITT` in `seed.ts`);
  in vorhandenen Workflows trägt Fassung 20 sie einmalig ein (siehe 4.).
* **Vorlage „Sammelmahnung“** (`sammelMahnungVorlage` in `seed.ts`, ID `mail-sammelmahnung`,
  Anlass Mahnung): Betreff „[{{projekt.nummer}}] Überfällige Prozessschritte ({{anzahl}})“, im Text
  `{{liste}}`. „Erinnern …“ für mehrere Schritte wählt sie vor, wenn alle Schritte der aufgeführten
  Personen überfällig sind (`sammelVorlageVorschlagen` in `email.ts`, siehe 2.2, `uebersicht`); für
  einen einzelnen Schritt nimmt `vorlageVorschlagen` die erste Vorlage des Anlasses, die keine
  Sammelvorlage ist – „Mahnung bei Fristüberschreitung“ –, und „E-Mail senden“ für mehrere Schritte
  die erste Sammelvorlage, die keine Mahnung ist (`vorlageFuerVorschlag` in `mailRegeln.ts`; nicht
  „Zur Kenntnis“ – dort steht für die Person nichts aus).
  Vorhandene Bestände erhalten sie mit Fassung 23 (siehe 4.).
* **Mitgelieferte Vorlagen** (`standardVorlagen`, `sammelVorlage`, `rueckmeldungVorlage`,
  `sammelMahnungVorlage` in `seed.ts`): „Freundliche Erinnerung“, „Mahnung bei
  Fristüberschreitung“, „Freigabe erteilt“, „Versand / Übergabe“, „Rückmeldung mit Prüfvermerken“,
  „Sammelerinnerung“ und „Sammelmahnung“ enden ohne
  Grußformel und ohne `{{absender}}`; „Freigabe erteilt“ nennt `{{freigabe.nr}}` – die beim
  Erledigen eines Schritts mit Nachweis „Freigabe-Nr.“ (bei einer Entscheidung mit der ersten
  Antwort) erfasste Nummer, von mehreren die zuletzt erledigte (`freigabeNummer` in `email.ts`);
  ohne Nummer „[Freigabe-Nr. fehlt]“ (`FEHLT_FREIGABE`) – und `{{freigabe.datum}}` („Freigabedatum“,
  Gruppe Termine): das erfasste Freigabedatum (`RunStep.freigabeDatum`), sonst das Ist-Datum
  desselben Schritts (`freigabeDatum` in `email.ts`), ohne
  Freigabe-Nr. „[Freigabedatum fehlt]“ (`FEHLT_FREIGABEDATUM`); bis Fassung 20 stand dort
  `{{heute}}`. Für eine Ablehnung gibt es keinen Platzhalter.
* **Absender** (`{{absender}}`, `{{absender.email}}`, für eigene Vorlagen; `absenderWerte` in `email.ts`):
  je Feld die Angabe des Projekts (Karte „E-Mails“), sonst Name bzw. E-Mail unter „Angemeldet als“
  (`absenderVorgabe`, nicht der Vorgabename „Max Mustermann“), ohne beides „[Absender fehlt]“
  (`FEHLT_ABSENDER`) bzw. „[Absender-E-Mail fehlt]“ (`FEHLT_ABSENDER_EMAIL`).
* **Platzhalter ohne Wert** (`fuelleVorlage` in `email.ts`, für mitgelieferte und eigene Vorlagen):
  Eine runde oder eckige Klammer, in der nur leere Platzhalter stehen, entfällt samt ihrem Abstand,
  von mehreren Platzhaltern in einer Klammer nur die leeren; neben einer leeren `{{plan.nummer}}`
  oder `{{projekt.nummer}}` entfällt der Gedankenstrich zum nächsten Platzhalter. Ist die
  Plannummer leer und nennt der Betreff weder `{{plan}}` noch `{{planlauf}}`, steht dort der Titel
  (`fuelleBetreff`). Unbekannte Platzhalter und die Angaben „[… fehlt]“ gelten nicht als leer,
  übriger Text bleibt stehen.
* **Vorlage „Versand“** (`versandVorlage` in `seed.ts`, ID `mail-versand`):
  Platzhalter `{{anliegen}}` (Anliegen des vorangehenden Versandschritts),
  `{{sharepoint.eingang}}`, `{{sharepoint.ausgang}}` und `{{versandliste}}`
  (`versandListe`: je Planpaket „…:“ und „* Codierung Titel“, Planverzeichnisse
  mit „  – …“ ihrer mitlaufenden Pläne, ein einzelner Plan ohne Paket für sich,
  sonst „Ohne Planpaket:“); dazu wörtlich „Ordnername: ORDNERNAME EINFÜGEN“
  (`ORDNERNAME_PLATZHALTER`; solange es im Text steht, weisen E-Mail-Dialog und „Versandmail“
  darauf hin, `ordnernameOffen` in `email.ts`). Ob eine Vorlage eine Versandmail ist, sagt allein
  `istVersandVorlage` (`mailRegeln.ts`: Platzhalter `{{versandliste}}`).
  Vorbelegte Versandschritte der Standard-Workflows: `VERSAND_ANLIEGEN_NACH_NAME`
  in `types.ts`.

## 3. Nutzerrollen und Rechte

**Es gibt keine Anmeldung mit Kennwort und keine Rechteprüfung außerhalb des Browsers.**
Weder `src/bereiche/planlauf/App.tsx` noch der Store (`src/bereiche/planlauf/store/store.tsx`) prüfen irgendeine
Berechtigung; in Planlaufmanagement, Baubetriebsplanung und Projektsteuerung kann jede Person,
die die Anwendung im Browser öffnet, alles lesen und ändern.
„Angemeldet als“ ist ein Name ohne Kennwort, gemeinsam für alle Bereiche
(Abschnitt 10). Der Bestand liegt ausschließlich im `localStorage` des
jeweiligen Browsers, wird also ohnehin nicht geteilt.

Der Begriff „Rolle“ hat im Code zwei rein fachliche Bedeutungen:

1. **Bearbeiter** (`Bearbeiter` in `src/bereiche/planlauf/domain/types.ts`): Name, Kontaktdaten
   (`email`, `telefon`, `anschrift` – Spiegel aus „Angemeldet als“) und `mailNachfrage`. Die
   Funktion der angemeldeten Person ist stets `EIGENE_ROLLE = 'Planlaufmanagement'`; eigene
   To-Dos sind die anstehenden Schritte, die bei ihr liegen – am eigenen Kontakt, ohne Person die
   Funktion Planlaufmanagement (`eigeneTodos` in `src/bereiche/planlauf/domain/engine.ts` über
   `anEigenePerson` aus `mailRegeln.ts`, dieselbe Regel wie beim Erinnern). In jedem
   markierten Projekt besetzt die Person automatisch das Planlaufmanagement
   (`eigeneKontakteSichern`). Diese Funktion (`istEigeneFunktion` in
   `src/bereiche/planlauf/domain/types.ts`) erscheint weder im Reiter „Funktion“
   noch unter „Funktionen“ und lässt sich dort weder bearbeiten noch neu
   anlegen; der Excel-Import übernimmt solche Zeilen ohne diese Funktion.
   Rechte verleiht das nicht.
2. **Funktionen** (`StandardRolle` projektübergreifend, `Role` je Projekt):
   fachliche Zuständigkeiten, die Prozessschritten zugeordnet und im Projekt mit
   Personen besetzt werden (`kontaktFuerRolleUndGewerk`). Ein Schritt speichert
   nur die Bezeichnung der Funktion; welche Funktion und damit welche Person
   gemeint ist, ergibt sich aus dem Gewerk des Eintrags – ersatzweise gilt die
   übergreifende Funktion gleichen Namens; füllt die Funktion des Gewerks
   niemand aus, gilt die Besetzung der übergreifenden (`zustaendigeRolle` in
   `src/bereiche/planlauf/domain/engine.ts`; die Funktionsauswahl im Projekt
   nennt es: „es gilt die übergreifende Funktion: …“). Mitgeliefert werden die 141
   Funktionen des Funktionskatalogs (`FUNKTIONS_KATALOG` in
   `src/gemeinsam/funktionskatalog.ts`, daraus `STANDARD_ROLLEN` in
   `src/bereiche/planlauf/domain/seed.ts`) in den Gewerken EEA, KIB, LST, OB,
   OLA, PT1, PT2, TK und VA (`KATALOG_GEWERKE`). Jede Funktion trägt ihre Art
   (`art` an `StandardRolle` und `Role`, Kennung aus `FUNKTIONS_ARTEN`) – die
   erste Ebene der Gliederung in den Listen; erkannt wird eine Funktion weiter
   an Bezeichnung + Gewerk. Gewerke und Funktionen lassen sich ergänzen und löschen.
   Jede Funktion trägt eine Seite für den Verzug (`seite` vom Typ `Seite` in
   `types.ts`: Planer, Prüfer, Auftraggeber, PLM oder `null`), nach der der
   Terminnachweis Verzug zurechnet; die mitgelieferten Funktionen bringen sie
   mit, neue werden aus der Bezeichnung vorbelegt (`seiteAusFunktion`).

Die Besetzung wirkt sofort: `zustaendigkeitenNachziehen` (`src/bereiche/planlauf/domain/engine.ts`)
setzt in laufenden Planläufen die zuständige Person aus der aktuellen Besetzung
– außer bei erledigten Schritten und bei von Hand gewählten Personen
(`contactManuell`). „Von Hand“ ohne Person gibt es nicht: Wird die von Hand
gewählte Person gelöscht, nimmt `kontaktLoeschen`
(`src/bereiche/planlauf/domain/bestand.ts`) das Kennzeichen an offenen
Schritten zurück, und der Schritt folgt wieder der Besetzung (im
Änderungsprotokoll „Zuständigkeit für „…“ folgt wieder der Besetzung: …“);
ältere Stände mit dem Kennzeichen ohne Person zieht
`zustaendigkeitenNachziehen` ebenso nach. Bevor eine Besetzung im Projekt
offene Schritte laufender Planläufe an eine andere Person gibt, fragt der
Besetzungsdialog nach (`besetzungsWechsel` in
`src/bereiche/planlauf/domain/besetzung.ts`); auf Wunsch bleiben die gerade
anstehenden Schritte bei der bisherigen Person – sie steht dort danach von Hand
(`anstehendeBehalten`, im Änderungsprotokoll „Zuständig für „…“ bleibt von
Hand: …“). Der Excel-Import der Funktionen nennt dieselben Zahlen in seiner
Vorschau und bietet dort dieselbe Wahl (`RollenImport.tsx`).

Die Bezeichnung, die die Schritte nennen, zieht eine Umbenennung mit:
`funktionAendern` (Projektfunktion → Planläufe und Workflows des Projekts) und
`standardFunktionAendern` (übergreifende Funktion → übergreifende Workflows),
beide in `src/bereiche/planlauf/domain/bestand.ts`, jeweils samt den
E-Mail-Regeln „an Funktion“ (`MailRegel.roleName`). Trifft derselbe Wechsel
in einem Lauf mehrere Schritte, schreibt das Änderungsprotokoll einen Eintrag
je Lauf („Funktion von … Schritten geändert: …“), bei einem Schritt „Funktion
von „…“ geändert: …“ (`src/bereiche/planlauf/domain/protokoll.ts`).

## 4. Umgebungsvariablen

**Eine `.env.example` existiert in diesem Repository nicht**, ebenso wenig eine
`.env`-Datei oder ein Zugriff auf `process.env` im Anwendungscode. Die
Anwendung benötigt keine Umgebungsvariablen – es gibt keinen Server, keine
Datenbank und keine API-Schlüssel. Nur der Build liest eine optional:
`GITHUB_SHA` (im Workflow von GitHub gesetzt) über `loadEnv` in
`vite.config.ts` für die Kennung der Fassung.

Verwendet werden ausschließlich die von Vite bereitgestellten Werte:

| Variable | Bedeutung | Pflicht |
| --- | --- | --- |
| `import.meta.env.BASE_URL` | Basispfad der Auslieferung; wird für den Pfad des Hauslogos (`src/shared/logos.tsx`) sowie der Standardlogos im Druckkopf (`src/bereiche/projektsteuerung/domain/druck.ts`) verwendet. Vite setzt ihn aus `base: './'` in `vite.config.ts`. | von Vite gesetzt, keine eigene Pflege |
| `import.meta.env.PROD` | Nur im Produktionsbuild wird der Service Worker registriert und auf eine neuere Fassung geprüft (`src/shared/pwa.ts`). | von Vite gesetzt, keine eigene Pflege |
| `GITHUB_SHA` | Nur beim Bauen: Commit für die Kennung der Fassung (`__FASSUNG__`, `fassung.json` und `dateien.json`, `vite.config.ts`); fehlt er, heißt die Kennung `lokal-<Bauzeit>`. | nein, im Workflow von GitHub gesetzt |

## 5. Setup von Null bis zur laufenden Anwendung

1. **Voraussetzungen**: Node.js und npm. Eine Fassung legt das Repository nicht
   fest (kein `engines`-Eintrag in `package.json`, keine `.nvmrc`); der
   Workflow `.github/workflows/pages.yml` baut mit Node 22. Weitere Werkzeuge
   sind nicht nötig.
2. **Abhängigkeiten installieren**: `npm install` (bzw. `npm ci` bei
   vorhandener `package-lock.json`). Laufzeitabhängigkeiten sind `react`,
   `react-dom`, `framer-motion` und `lucide-react`; Vite, TypeScript, die
   Typpakete, `tailwindcss` mit `@tailwindcss/vite` und die Schrift
   `@fontsource-variable/outfit` sind Entwicklungsabhängigkeiten
   (`package.json`).
3. **Datenbank**: entfällt. Es gibt keine Datenbank, keinen Server und keine
   Migrationsskripte. Der Bestand liegt unter dem Schlüssel
   `planlauf-management.data.v1` im `localStorage`
   (`src/bereiche/planlauf/store/storage.ts`). Vor einer Umstellung auf eine
   neue Daten- oder Stammdatenfassung legt `ladeDaten` den gespeicherten Text
   einmalig unter `planlauf-management.data.v1.vor-fassung-<n>` ab (n = bisherige
   `version`); vor dem Einspielen über einen unlesbaren Stand entsteht ebenso
   `planlauf-management.data.v1.vor-einspielen-<Zeitpunkt>` (2.4). Ist der
   Speicher voll, entfernt `speichereDaten` Rohkopien einzeln und versucht es
   nach jeder erneut (`nachRaeumenSpeichern` und `rohkopienZumRaeumen` in
   `src/shared/speicher.ts`): zuerst die `…vor-fassung-…` – die eigenen vor
   denen anderer Bereiche und des Projektregisters –, dann die
   `…vor-einspielen-…`, die älteste zuerst. Passt der Bestand auch ohne alle
   nicht, stellt es die Kopien zurück, und der Stand bleibt nur im Fenster
   (2.4, Hinweisleisten).
4. **Migrationen**: laufen automatisch beim Laden. `DATEN_VERSION = 23` und
   `STAMMDATEN_VERSION = 8` (`src/bereiche/planlauf/domain/types.ts`) steuern, ob `migriere()`
   einen älteren Bestand auf die aktuelle Struktur hebt und ob neue Stammdaten
   (Funktionen, Standard-Workflows) übernommen werden. Seit Fassung 12 werden
   frühere Schrittarten außer Entscheidungen zur Aufgabe (`migriereTyp`), Ziele auf nicht
   mehr vorhandene Schritte entfallen (`zieleBereinigen`) und „Rückmeldung an
   Planer“ führt wieder zu „Erneute Vorlage von Planer“ (`rueckmeldungVerbinden`,
   bei Planläufen nur für laufende). Fassung 13 ergänzt Antworten mit
   `nacharbeit` (alle außer der ersten, `mitNacharbeit`), Funktionen mit Seite
   (`mitSeite`), Erinnerungen aus der früheren `letzteErinnerung`
   (`erinnerungenAus`) und die E-Mail-Vorlagen um `{{verzug.zahl}}` und die
   Sammelerinnerung (`vorlagenFassung13`); `laeufeFassung13` schätzt den
   Wiedereingang laufender Rücksprünge (`wiedereingangSchaetzen`, Eintrag im
   Protokoll „KaPlan (Umstellung auf Fassung 13)“, Kennzeichen „geschätzt“),
   gleicht den Status laufender Läufe mit dem Weg ab (`statusAbgleichen`) und
   legt für jeden Lauf ohne Basisplan einen fest (`basisplanFestlegen`) – alle in
   `store/storage.ts`. Fassung 14 ergänzt an Kontakten leere SharePoint-Links,
   an Workflow- und Laufschritten `versandAnliegen` nach dem Schrittnamen
   (`versandAnliegenNachName`, sonst `null`) und die Vorlage „Versand“
   (`vorlagenFassung13`). Fassung 15 ersetzt an Workflow- und Laufschritten die
   Felder `mailFrage` und `mailVorlageId` durch E-Mail-Regeln (`mails` an
   Schritten und Antworten, `mailRegelnFassung15`): eine Regel nach dem
   Erledigen an die nächsten Zuständigen überall dort, wo die Arbeit an eine
   andere Funktion als das Planlaufmanagement übergeht (`uebergabeRegeln` in
   `domain/mailRegeln.ts`, bei Entscheidungen je Antwort); war `mailFrage`
   gesetzt, erhält der Schritt die Regel in jedem Fall, mit der hinterlegten
   Vorlage. Fassung 16 ergänzt an Projekten `gNummer` (leer) und `stammdaten`
   (`leereStammdaten`), an Kontakten `mobil` und `oe` (leer); das Pflichtenheft
   (`Project.pflichtenheft`) ist optional. Fassung 17 ergänzt die Region der
   Stammdaten (leer)
   (gespeicherte Vorlagen gibt es seither nicht mehr; ein noch vorhandenes Feld
   `pflichtenheftVorlagen` bleibt unbeachtet). Ältere Pflichtenhefte mit von
   Hand gepflegtem Änderungsindex stellt `pflichtenheftAufbereiten` auf Ausgaben um. `rollenAufteilen` teilt nur Funktionen des früheren Modells
   (Liste `gewerke` bzw. `gewerkBezug`) je Gewerk auf und vergibt dabei neue
   Kennungen; Funktionen, die schon je Gewerk geführt werden (Feld `gewerk`,
   `jeGewerkGefuehrt`), behalten Kennung und Besetzung – die Umstellung läuft
   bei jeder neuen Fassung. Fassung 18 trägt an Funktionen ohne Art die Art
   nach (`mitArt` in `migriere`). Fassung 19 ergänzt die Vorlage „Rückmeldung mit
   Prüfvermerken“ (`vorlagenFassung13`) – wie dort Sammelerinnerung und Versand nur, wenn
   sie fehlt und kein Löschvermerk der Art `emailVorlage` sie nennt; die E-Mail-Regeln der
   Workflows und Planläufe bleiben unverändert. Fassung 20 entfernt die Vermerke am Schritt –
   Einträge in `erinnerungen`, die keine E-Mail sind (Telefonat, Besprechung, Notiz), samt `text`,
   `datum` und `wiedervorlage` – und Grund und Nr. des ablehnenden Berichts einer
   Nacharbeit-Antwort (`nacharbeitGrund`, `nacharbeitBericht`) am Schritt und in seinen früheren
   Durchläufen (`ohneVermerkeUndGruende` in `store/storage.ts`); ein Bestand ohne diese Angaben
   bleibt unverändert, die Zeilen des Änderungsprotokolls bleiben. Danach hält Fassung 20 an
   erledigten und übersprungenen Schritten ohne Soll von Hand das gespeicherte Soll fest
   (`sollFesthaltenFassung20`, `RunStep.sollFest` – danach verschieben geänderte freie Tage nur
   offene Schritte) und stellt Projekte mit `fristenInArbeitstagen: false` auf Arbeitstage um
   (`arbeitstageFassung20`; ohne Hinweisleiste und ohne Zeile im Änderungsprotokoll – alle Läufe
   dieser Projekte erhalten nur das unsichtbare Kennzeichen `kalendertageVorFassung20`; der
   Terminnachweis liest es nicht mehr – der Unterschied der Zählweise steckt dort ohne eigenen Text
   in „Kalender geändert“). Es folgen Gewerke
   in der Schreibweise der Gewerkeliste (`gewerkeWieInListeFassung20`), „PLV“ statt „PV“ im Katalog
   „Planart“ der Pflichtenhefte (`planverzeichnisPlvFassung20`) und Kapitelschlüssel,
   Kapitelverweise und berichtigte Sätze der Pflichtenhefte (`pflichtenheftFassung20Bestand` mit
   `pflichtenheftFassung20` aus `src/bereiche/planlauf/domain/pflichtenheft.ts`, siehe 2.3
   „pflichtenheft“). Zuletzt stellt Fassung 20 die mitgelieferten Vorlagen
   auf den Text ohne Grußformel und Absender um (`vorlagenOhneGruss`, Texte bis Fassung 19 in
   `VORLAGENTEXTE_BIS_FASSUNG19`) – nur, wenn der Text einer Vorlage noch genau einem früher
   mitgelieferten entspricht; Name, Anlass und Betreff bleiben – und hinterlegt
   „Rückmeldung mit Prüfvermerken“ an jeder E-Mail-Regel ohne fest gewählte Vorlage eines Schritts
   „Rückmeldung an Planer“ in allen Workflows, projektübergreifend und Projektvarianten
   (`rueckmeldungsVorlageInWorkflows`; nicht bei Löschvermerk, ohne neue Regeln, laufende
   Planläufe bleiben). Fassung 21 rechnet einmal – nur für Bestände vor Fassung 21 – das geplante
   Ende der Basispläne mit Eingang Soll vor dem Start ab dem Eingang Soll nach
   (`basisplanAbEingangSollFassung21` über `basisVerlegen`; alle Läufe, Fristen, Festlegung und
   Grund bleiben), stellt „Freigabe erteilt“ auf den Tag der Freigabe (`{{freigabe.datum}}` statt
   `{{heute}}`) um, wo der Text der Fassung 20 unverändert steht (`vorlageFreigabeFassung21` mit
   `VORLAGENTEXTE_FASSUNG20` über `mitgelieferteTexteUmstellen`, das auch `vorlagenOhneGruss`
   nutzt), und lässt das Feld `status` der Projekte fallen (`ohneProjektstatus` – einen
   Projektstatus gibt es im Planlaufmanagement nicht mehr; auch für eingespielte Sicherungen).
   Fassung 22 lässt das Feld `pruefberichte` der Planläufe fallen (`ohnePruefberichte` –
   Prüfberichte werden nicht gespeichert, nur als PDF erzeugt; auch für eingespielte Sicherungen).
   Fassung 23 ergänzt die Vorlage „Sammelmahnung“ (`vorlagenFassung13`) – wie dort die übrigen
   nur, wenn sie fehlt und kein Löschvermerk der Art `emailVorlage` sie nennt, am Ende der Liste;
   die vorhandenen Vorlagen (auch eine eigene gleichen Namens) und die E-Mail-Regeln der Workflows
   und Planläufe bleiben unverändert, die Stammdatenfassung ebenso.
   Stammdatenfassung 7 stellt den Bestand auf den
   Funktionskatalog um (`funktionenAufKatalogUmstellen` in
   `src/bereiche/planlauf/store/katalogUmstellung.ts`, aufgerufen aus
   `stammdatenAktualisieren`): Frühere Bezeichnungen bekommen die des Katalogs
   (`FUNKTIONS_UMBENENNUNGEN` in `src/gemeinsam/funktionskatalog.ts`) – an den
   Funktionen und an den Schritten, E-Mail-Regeln und Momentaufnahmen der
   Workflows und Planläufe sowie in den Pflichtenheften, ihren Vorlagen und der
   gemerkten Wahl des Funktionen-Imports (`importWahlUmstellen`);
   Kennungen und Besetzung bleiben. Die projektübergreifenden Funktionen sind
   danach die des Katalogs und die selbst angelegten; in den Projekten entfallen
   bisher mitgelieferte Funktionen (`BISHER_MITGELIEFERT`), die der Katalog
   nicht mehr führt und die niemand ausfüllt, die des Katalogs kommen hinzu;
   die Gewerke des Katalogs kommen hinzu, OSE entfällt, wo es niemand mehr
   nennt. Eine Funktion, die aus dem Katalog in ein Projekt kommt, trägt die
   Kennung `rol-<Projekt>-<Katalogeintrag>` (`neueId` nur, wenn sie schon
   vergeben ist); führt der Bestand ein Gewerk des Katalogs in anderer
   Schreibweise, stehen Vorlagen und ergänzte Funktionen in dieser
   (`gewerkWieImBestand`). Entfällt bei gleicher Bezeichnung die unbesetzte
   Funktion, übernimmt die umbenannte deren Seite, wenn sie keine hat
   (`projektFunktionenUmbenennen`). Zuletzt hält die Umstellung an offenen
   Schritten laufender Planläufe die bisherige Person fest (`contactId`,
   `contactManuell`), wenn nach ihr eine andere Funktion für den Schritt gälte
   (vorher: die Person der Funktion, die der Schritt meinte, `rolleFuerSchritt`;
   nachher: `kontaktFuerRolleUndGewerk`; hatte er niemanden, gilt die neue Besetzung). Die Standard-Workflows ersetzt `stammdatenAktualisieren` bei
   einem Bestand vor Stammdatenfassung 6 und bei einem aus einer Fassung mit Fingerabdruck
   (4, 5, 7 – Stammdatenfassung 8 ersetzt die der Fassung 7); aus Fassung 6 bleiben sie stehen
   und werden nur umbenannt. Hatte der Bestand einen mitgelieferten Workflow selbst geändert
   (Vergleich mit `STANDARD_FASSUNG4_FINGERABDRUCK`, `STANDARD_FASSUNG5_FINGERABDRUCK` bzw.
   `STANDARD_FASSUNG7_FINGERABDRUCK` in `seed.ts` über `FINGERABDRUECKE`; Fassung 5 mit
   Blöcken, Fassung 7 zusätzlich mit E-Mail-Regeln und Anliegen, `workflowFingerabdruck`; für
   Fassung 7 gelten zwei Werte als unverändert – mit und ohne die Vorlage an „Rückmeldung an
   Planer“), bleibt dieser als Kopie „… (eigene Fassung)“ mit fester neuer Kennung erhalten
   (`eigeneFassung`: `<Kennung>-eigen-f<abgelöste Fassung>`, Schritte und Antworten mit `-e<Fassung>`;
   ist eine schon vergeben, eine zufällige), und ein Pflichtenheft, das auf ihn verweist, zeigt danach auf die Kopie
   (`pflichtenheftAufKopien`). Der ersetzte Workflow behält seine Kennung; nennt eine Regel des
   mitgelieferten eine gelöschte Vorlage, wählt sie die Vorlage automatisch
   (`nurVorhandeneVorlagen`). Lässt sich der gespeicherte
   Stand nicht lesen (`ladefehler`) oder stammt er aus einer neueren Fassung
   (`neuere_fassung`), zeigt `ladeDaten` Demodaten, und der Store speichert nicht,
   solange `ladeZustand` nicht `ok` ist. Ohne gespeicherten Bestand werden die
   Demodaten aus `src/bereiche/planlauf/domain/seed.ts` geladen; ihre Läufe
   entstehen über die Engine mit zufälligen IDs.
5. **Entwicklung starten**: `npm run dev` – Vite startet auf Port 5173 und ist
   im Netz erreichbar (`server: { port: 5173, host: true }`).
6. **Prüfen und bauen**: `npm run typecheck` (`tsc --noEmit`) und `npm run
   build` (`tsc -b && vite build`, Ergebnis in `dist/`). `npm run preview`
   liefert den Build lokal aus.
7. **Veröffentlichen**: Der Workflow `.github/workflows/pages.yml` baut bei
   jedem Push auf `main` und stellt den Build über GitHub Pages bereit
   (Quelle „GitHub Actions“); zusätzlich legt er ihn im Branch `gh-pages` und
   im Ordner `app/` auf `main` ab. Steht Pages auf „Deploy from a branch“ mit
   `main`, liefert GitHub den Zweig selbst aus: Die Wurzel-`index.html`
   verweist auf `/src/main.tsx`, das der Browser nicht ausführen kann; ihr
   Skript wechselt deshalb nach 1,5 Sekunden auf `app/`. Die Ablage in `app/`
   folgt erst nach der Bereitstellung (Job `ablage` mit `needs: [build,
   pages]`), eine abgebrochene Bereitstellung versucht der Job `pages` nach
   150 Sekunden ein zweites Mal (`zweiter_versuch`). Bei Pull Requests
   baut der Workflow nur (einschließlich Typprüfung). Wegen
   `base: './'` funktioniert die Anwendung auch in einem Unterverzeichnis.

## 6. Bekannte Meldungen und ihre Ursachen

### Eingabeprüfungen (als Hinweis eingeblendet)

| Meldung | Fundstelle | Ursache |
| --- | --- | --- |
| „Bitte einen Projektnamen angeben.“ | `src/bereiche/planlauf/pages/Projekte.tsx` | Projektname leer. |
| „Bitte einen Titel angeben.“ | `src/bereiche/planlauf/pages/projekt/Plaene.tsx`, `src/bereiche/planlauf/components/AbbruchDialog.tsx` | Titel eines Plans / Planverzeichnisses leer – auch bei „Neuer Index …“ und beim Abbruch mit neuem Index aus dem Eintragsdialog. |
| „Bitte Codierung oder Titel angeben.“ | `src/bereiche/planlauf/pages/projekt/Plaene.tsx` | Ein Planverzeichnis soll aus dem Auswahlfeld heraus ohne Codierung und Titel angelegt werden. |
| „Bitte einen Namen für das Planpaket angeben.“ | `src/bereiche/planlauf/components/PaketDialog.tsx` | Name des Planpakets leer. |
| „Bitte die … angeben.“ | `src/bereiche/planlauf/components/SchrittStatus.tsx` | Beim Erledigen eines Schritts fehlt die verlangte Nachweisnummer. |
| „Bitte den Tag der Prüfung angeben.“ / „Der Tag der Prüfung darf nicht in der Zukunft liegen.“ | `src/bereiche/planlauf/components/PruefberichtDialog.tsx` | „Prüfbericht erstellen“ ohne bzw. mit künftigem „Geprüft am“. |
| „Bitte das Freigabedatum vollständig angeben.“ / „Das Freigabedatum darf nicht in der Zukunft liegen.“ | `src/bereiche/planlauf/components/SchrittStatus.tsx`, `src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx`, `src/bereiche/planlauf/components/SammelErledigen.tsx` (dort stattdessen als Hinweis, der das Erledigen sperrt: an der Zeile „Gültiges Freigabedatum fehlt“ bzw. „Freigabedatum liegt in der Zukunft“, im Dialogfuß „… fehlt ein gültiges Freigabedatum.“ bzw. „… liegt das Freigabedatum in der Zukunft.“) | Freigabedatum unvollständig – auch mit einem Jahr vor 1900, `jahrPlausibel` in `src/bereiche/planlauf/components/SollHinweise.tsx` – bzw. nach heute; die erste in „Schritt anpassen“ nur bei geändertem Datum, leer gilt dort das Ist. |
| „Bitte das Ist-Datum angeben.“ / „Das Ist-Datum darf nicht in der Zukunft liegen.“ | `src/bereiche/planlauf/components/SchrittStatus.tsx`, `src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx`, `src/bereiche/planlauf/components/SammelErledigen.tsx` (dort als Hinweis im Dialogfuß, der das Erledigen sperrt; für ein eigenes Ist stattdessen „… fehlt ein gültiges Ist.“ bzw. „… liegt das Ist in der Zukunft.“) | Dialog „Schritt erledigen“ bzw. Feld „Ist“ neben „Erledigt“ und „Schritte erledigen“: Ist leer bzw. nach heute; auch ein Jahr vor 1900 gilt als fehlend (`jahrPlausibel`). Beide auch in „Schritt anpassen“ (Feld „Ist-Termin“ eines erledigten Schritts, beim Speichern; die erste dort nur bei einem geänderten Ist mit einem Jahr vor 1900). |
| „Der Eingang darf nicht in der Zukunft liegen.“ | `src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx` | „Schritt anpassen“ (Feld „Eingang“ geändert) bzw. „Schritt wieder öffnen“ mit „Erneute Bearbeitung“: Eingang nach heute. |
| „Bitte … angeben.“ | `src/bereiche/planlauf/components/NeuerIndexDialog.tsx` | Beim Abbruch mit neuem Index bzw. neuer Ausgabe oder in „Neuer Index“ fehlt dieser. |
| „… „…“ gilt schon“ bzw. „… „…“ gilt schon als „…““ mit „– bitte den neuen angeben.“, bei einer Ausgabe „– bitte die neue angeben.“ | `src/bereiche/planlauf/components/NeuerIndexDialog.tsx` | Der neue Index bzw. die neue Ausgabe gleicht dem bisherigen – genau oder nur anders geschrieben („1“ statt „01“, `gleicherIndexStand`). |
| „Bitte einen Grund angeben – der laufende Planlauf wird abgebrochen.“ | `src/bereiche/planlauf/components/NeuerIndexDialog.tsx` | „Neuer Index“ für einen laufenden Planlauf ohne Grund. |
| „Bitte einen Nachnamen angeben.“ | `src/bereiche/planlauf/pages/projekt/RollenFunktionen.tsx` | Besetzung ohne Nachname gespeichert. |
| „Bitte eine Bezeichnung angeben.“ | `Funktionen.tsx`, `RollenFunktionen.tsx`, `GewerkDialog.tsx`, `Plaene.tsx` | Funktion oder Gewerk ohne Bezeichnung bzw. Planpaket aus dem Auswahlfeld ohne Namen. |
| „Planlaufmanagement übernimmt stets die angemeldete Person.“ | `Funktionen.tsx`, `RollenFunktionen.tsx` | Eine übergreifende Funktion mit dieser Bezeichnung soll angelegt werden. |
| „Die Funktion „…“ gibt es bereits.“ | `src/bereiche/planlauf/pages/Funktionen.tsx`, `src/bereiche/planlauf/pages/projekt/RollenFunktionen.tsx` | Das Gewerk führt die Bezeichnung schon – projektübergreifend bzw. im Projekt (ohne Rücksicht auf Groß- und Kleinschreibung; geprüft nur, wenn sich Bezeichnung oder Gewerk ändern). |
| „„…“ ist bereits angelegt.“ | `src/bereiche/planlauf/components/GewerkDialog.tsx` | Gewerk mit diesem Namen existiert schon. |
| „Das Planverzeichnis führt … – zum Plan lässt es sich erst machen, wenn es keine mehr führt (im Plan ein anderes Planverzeichnis oder „– Einzelplan –“ wählen).“ | `src/bereiche/planlauf/pages/projekt/Plaene.tsx` | Im Dialog eines Planverzeichnisses mit Plänen wurde die Art „Plan“ gewählt; die Wahl wird abgewiesen. |
| „Bitte einen Namen angeben.“ | `src/bereiche/planlauf/components/WorkflowEditor.tsx` | Workflow ohne Namen gespeichert. |
| „Schritt … hat keine Bezeichnung.“ / „Entscheidung … hat keine Antwort.“ / „Schritt … wird nie erreicht – kein Übergang führt zu ihm.“ | `src/bereiche/planlauf/domain/workflowGraph.ts` (`pruefen`) | Workflow-Editor: Hinweise in der Fußzeile; die ersten beiden (und „Der Workflow hat noch keinen Schritt.“) erscheinen beim Speichern bzw. Übernehmen als Meldung und verhindern es. |
| „Entscheidung …: „…“ bedeutet Nacharbeit, beendet aber den …“ (endet der Weg erst nach weiteren Aufgaben, vor „den“ eingefügt „nach Schritt …“, und der Klick auf den Hinweis wählt diesen Schritt; danach „Planlauf – er gälte als abgeschlossen“ bzw. „Zweig – er gälte als erledigt“, danach „. Bitte „Weiter mit“ wählen oder „führt zu Nacharbeit“ abwählen.“) | `src/bereiche/planlauf/domain/workflowGraph.ts` (`pruefen`) | Workflow-Editor: Hinweis in der Fußzeile, sperrt das Speichern nicht. |
| „Entscheidung …: „…“ bedeutet Nacharbeit, führt aber zu Schritt … im Standardverlauf – den durchläuft ein Plan auch nach „…“. Bitte „Weiter mit“ wählen oder „führt zu Nacharbeit“ abwählen.“ | `src/bereiche/planlauf/domain/workflowGraph.ts` (`pruefen`) | Workflow-Editor: Hinweis in der Fußzeile, sperrt das Speichern nicht. |
| „Entscheidung …: Alle Antworten … – die Entscheidung ändert am Ablauf nichts.“ („führen zu Schritt …“, „beenden den Planlauf“ bzw. „beenden den Zweig“) | `src/bereiche/planlauf/domain/workflowGraph.ts` (`pruefen`) | Workflow-Editor: Hinweis in der Fußzeile, sperrt das Speichern nicht. |
| „Ab Schritt … führt kein Weg zum Ende … – ein Planlauf käme dort nie …“ („ des Zweigs“, wenn es ein Zweig ist; „ (auch nicht über Schritt …)“ mit den übrigen Schritten der Schleife; am Schluss „zum Abschluss“ bzw. „weiter“) | `src/bereiche/planlauf/domain/workflowGraph.ts` (`pruefen`, `sackgassen`) | Workflow-Editor: Schleife ohne Ausgang, je Schleife ein Hinweis; sperrt das Speichern nicht. Endet schon der Standardverlauf in ihr, steht nur dessen Hinweis. |
| „Innerhalb eines parallelen Blocks lassen sich keine parallelen Zweige anlegen – Blöcke lassen sich nicht schachteln.“ | `src/bereiche/planlauf/components/WorkflowEditor.tsx` | „Schritt hinzufügen“ → „Parallele Zweige“ hinter einem Schritt im Block; angelegt wird nichts. |
| „Schritt …: Funktion „…“ gibt es nicht – meinten Sie „…“?“ / „… – im Planlauf hätte der Schritt keine zuständige Person.“ | `src/bereiche/planlauf/domain/workflowGraph.ts` (`pruefen`) | Workflow-Editor: verantwortliche Funktion unbekannt; Hinweis in Fußzeile, Schrittdetails und Tabelle, sperrt das Speichern nicht. |
| „Bitte jeden Schritt des Workflows benennen.“ | `src/bereiche/planlauf/pages/projekt/Plaene.tsx`, `PlanlaufDetail.tsx` | Beim Start bzw. Neustart eines Planlaufs ist ein Schritt unbenannt. |
| „Bitte einen Grund angeben.“ | `src/bereiche/planlauf/components/AbbruchDialog.tsx`, `src/bereiche/planlauf/components/Terminnachweis.tsx` | Abbruch bzw. „Basis neu festlegen“ ohne Begründung. |
| „Bitte einen Grund für … angeben.“ | `src/bereiche/planlauf/components/Terminnachweis.tsx` | „Verzug zuordnen“: Eine Seite trägt mehr als nach der Vorgabe und hat keinen Grund – steht im Dialogfuß neben dem gesperrten „Speichern“. |
| „… AT zu viel verteilt.“ / „Noch … AT zu verteilen.“ | `src/bereiche/planlauf/components/Terminnachweis.tsx` | „Verzug zuordnen“: Die Tage der Seiten ergeben zusammen nicht den gezählten Verzug – ebenfalls im Dialogfuß, „Speichern“ ist gesperrt. |
| „Bitte den Eingang des neuen Durchlaufs angeben.“ | `src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx` | „Wieder öffnen …“ als erneute Bearbeitung ohne Eingang. |
| „Bitte ein Ist-Datum angeben – zum Zurücknehmen „Wieder öffnen“ verwenden.“ | `src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx` | „Schritt anpassen“: Ist eines erledigten Schritts geleert. |
| „Bitte den Soll-Termin angeben.“ | `src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx`, `src/bereiche/planlauf/pages/Fristen.tsx` | „Soll-Termin festsetzen“ bzw. „Soll vorgeben“ ohne Datum. |
| „Bitte das Jahr des Soll-Termins vollständig angeben.“ | `src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx`, `src/bereiche/planlauf/pages/Fristen.tsx` | Soll von Hand mit einem Jahr, das der Browser beim Tippen unfertig meldet (etwa „0202“; `jahrPlausibel` in `src/bereiche/planlauf/components/SollHinweise.tsx`: vor 1900 oder nicht vierstellig) – in „Schritt anpassen“ nur bei geändertem Termin. |
| „Bitte den Soll-Termin in der Vergangenheit bestätigen.“ | `src/bereiche/planlauf/pages/Fristen.tsx` | „Soll vorgeben“ mit einem Datum oder einer Verschiebung vor heute und der Eingabetaste im Feld, ohne das Kästchen „Soll-Termin in der Vergangenheit bestätigen“; derselbe Text ist der Tooltip des bis dahin gesperrten Knopfs „Übernehmen“ (`BESTAETIGUNG_FEHLT`). |
| „Der Termin liegt in der Vergangenheit – …“ / „Der Termin liegt mehr als ein Jahr in der Zukunft – bitte das Jahr prüfen.“ / „… liegt der Termin vor dem Eingang.“ / „Der Termin fällt auf einen … – kein Arbeitstag.“ | `src/bereiche/planlauf/components/SollHinweise.tsx` (`sollHinweise`) | Hinweise zu einem Soll von Hand in „Soll vorgeben“ und „Schritt anpassen“: Termin vor heute, mehr als ein Jahr nach heute, vor dem Eingang (`eingangIst`), am Wochenende oder an einem freien Tag des Projekts – sie sperren nichts. |
| „Der neue Termin liegt in der Vergangenheit – der Schritt ist damit …“ / „… liegt der neue Termin in der Vergangenheit – …“ / „… mehr als ein Jahr in der Zukunft – bitte die Zahl der Arbeitstage prüfen.“ / „… liegt der neue Termin vor dem Eingang.“ | `src/bereiche/planlauf/components/SollHinweise.tsx` (`verschiebeHinweise`) | Dieselben Hinweise beim Verschieben in „Soll vorgeben“, geprüft je Schritt und zusammengefasst – sie sperren nichts. |
| „Mit 0 Arbeitstagen bleibt jeder Termin, wie er ist.“ / „Bitte eine ganze Zahl bis 999 angeben.“ | `src/bereiche/planlauf/components/TerminAenderung.tsx` (`tageFehler`) | „Soll vorgeben“ und „Eingang Soll“: Verschieben mit 0, mit einer Zahl mit Komma oder über 999. Steht unter dem Feld; „Übernehmen“ ist gesperrt. |
| „Von den gewählten Schritten ist keiner mehr offen.“ | `src/bereiche/planlauf/pages/Fristen.tsx` | „Soll vorgeben“: alle gewählten Schritte inzwischen erledigt. Steht im Dialog und als Tooltip am gesperrten Knopf „Übernehmen“. |
| „Dieses Gewerk führt das Projekt nicht“, dazu „ – für ein neues Gewerk gibt es noch keine Funktionen, Schritte bleiben ohne Person, soweit keine übergreifende Funktion besetzt ist“ und „Vorhanden: …“ | `src/bereiche/planlauf/components/GewerkFeld.tsx` | Hinweis unter dem Feld „Gewerk“ im Eintragsdialog, im Paketdialog (ohne die Folge für die Schritte) und in „Gewerk/Planungsphase …“: Das eingetragene Gewerk steht weder in der Gewerkeliste noch an einer Funktion des Projekts (`gewerkNichtInListe`), etwa „Oberleitung“ statt „OLA“. Sperrt nichts – ein neues Gewerk einzutragen bleibt möglich. |
| „Bitte eine Stelle zum Einfügen wählen.“ | `src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx` | „Schritt einfügen“ ohne Einfügestelle. |
| „Eine Entscheidung braucht mindestens zwei Antworten.“ / „Bitte jeder Antwort einen Text geben.“ / „Zwei Antworten haben denselben Text.“ | `src/bereiche/planlauf/pages/projekt/PlanlaufDetail.tsx` | „Schritt einfügen“ einer Entscheidung: zu wenige, leere oder doppelte Antworten. |
| „Dort lässt sich kein Schritt einfügen – dahinter ist schon etwas erledigt.“ | `src/bereiche/planlauf/domain/abschluss.ts` | Die gewählte Stelle ist nicht (mehr) zulässig (`einfuegenMoeglich`). |
| „Bitte ein Planpaket wählen.“ | `src/bereiche/planlauf/components/PlanlisteAktionen.tsx` | „Planpaket zuweisen“ ohne Ziel. |
| „Bitte ein Planverzeichnis wählen.“ | `src/bereiche/planlauf/components/PlanlisteAktionen.tsx` | „Planverzeichnis zuordnen“ ohne Ziel. |
| „Bitte ein Datum angeben.“ / „Bitte die Zahl der Arbeitstage angeben.“ / „Nichts geändert.“ | `src/bereiche/planlauf/components/PlanlisteAktionen.tsx`; die letzten beiden auch `src/bereiche/planlauf/pages/Fristen.tsx` | „Eingang Soll“ ohne Datum bzw. ohne Zahl („Soll vorgeben“ ohne Zahl ebenso); kein gewählter Eintrag erhielte ein anderes Eingang Soll („Nichts geändert.“ auch bei „Gewerk / Planungsphase“ ohne Änderung). |
| „Bitte mindestens einen neuen Index angeben.“ / „… „…“ gilt für „…“ schon – bitte den neuen angeben.“ (bei einer Ausgabe „die neue“) / „Bitte einen Grund angeben – laufende Planläufe werden abgebrochen.“ | `src/bereiche/planlauf/components/PlanlisteAktionen.tsx` | „Neuer Index“ für die Auswahl: alle Felder leer, ein Index gleich dem bisherigen (nur anders geschrieben: „… schon als „…“ – …“) bzw. laufende Planläufe ohne Grund. |
| „Bitte einen Workflow wählen.“ / „Der Workflow „…“ hat keine Schritte.“ / „… schon mit „…“.“ | `src/bereiche/planlauf/components/PlanlisteAktionen.tsx` | „Workflow ändern“ für die Auswahl ohne Workflow, mit einem leeren bzw. – Eingabetaste im Feld „Grund“ –, wenn alle laufenden Planläufe schon mit ihm laufen. |
| „Bitte mindestens einen Eintrag auswählen.“ | `src/bereiche/planlauf/pages/projekt/ExportDialog.tsx` | Export ohne Auswahl. |

### Import aus Excel/CSV

| Meldung | Ursache |
| --- | --- |
| „Die Datei enthält keine Datenzeilen.“ | Die Tabelle hat nur eine Kopfzeile oder ist leer (`PlaeneImport.tsx`, `RollenImport.tsx`). |
| „Weder ‚Plancodierung‘ noch ‚Titel‘ gefunden. Gelesene Überschriften (Zeile …): … – ordnen Sie die Spalten über ‚Spalten zuordnen …‘ zu.“ | Die Kopfzeile der Planliste (`kopfzeileFinden`) enthält keine der erkannten Schreibweisen (`PLAN_SPALTEN`, `PLAN_SPALTEN_WEITERE` in `src/bereiche/planlauf/domain/importVorlagen.ts`) und keine Zuordnung von Hand dafür; der Knopf „Spalten zuordnen …“ bleibt erreichbar. Die genannte Zeile ist dann die vermutete (`kopfzeileVermuten`). |
| „Diese Datei ist die Langfassung eines Exports aus KaPlan – sie führt je Prozessschritt eine Zeile und ist keine Planliste.“ | Die Kopfzeile nennt „Prozessschritt“ und „Schrittart“ (`exportAusKaPlan` in `src/bereiche/planlauf/domain/importVorlagen.ts`; `PlaeneImport.tsx`). Keine Vorschau, keine Zeile „Überschriften aus Zeile …“ und kein „Spalten zuordnen …“. |
| „Die Spaltenüberschriften sind nicht sicher erkannt. KaPlan vermutet sie in Zeile …: … – bitte prüfen Sie die Zeile über ‚Spalten zuordnen …‘ und übernehmen Sie die Zuordnung.“ | Die Kopfzeile ist nur vermutet (`ImportTabelle.vermutet` – `kopfzeileErkennen` liefert `null`), und die vermutete Zeile nennt ein Pflichtfeld, etwa „Bezeichnung“ bzw. „Name“ in einem Kopfblock ohne Doppelpunkte (`vermutetText` in `src/bereiche/planlauf/domain/importTabelle.ts`; `PlaeneImport.tsx`, `RollenImport.tsx`). Keine Vorschau, der Hauptknopf bleibt gesperrt, bis „Zuordnung übernehmen“ in „Spalten zuordnen“ die dort gewählte Zeile bestätigt. Bei mehreren Blättern „Auf dem Blatt ‚…‘ sind die Spaltenüberschriften nicht sicher erkannt. KaPlan vermutet sie in Zeile …: …. Steht die Liste auf einem anderen Blatt (‚…‘), wählen Sie es unter ‚Tabellenblatt‘ – sonst prüfen Sie die Zeile über ‚Spalten zuordnen …‘ und übernehmen Sie die Zuordnung.“ |
| „Auf dem Blatt ‚…‘ weder ‚Plancodierung‘ noch ‚Titel‘ gefunden. Gelesene Überschriften (Zeile …): …. Steht die Liste auf einem anderen Blatt (‚…‘), wählen Sie es unter ‚Tabellenblatt‘ – sonst ordnen Sie die Spalten über ‚Spalten zuordnen …‘ zu.“ | Dasselbe, wenn die Mappe mehrere Blätter zur Wahl stellt und auf keinem die Kopfzeile erkannt wird bzw. ein solches Blatt gewählt ist (`meldungsSchluss` in `src/bereiche/planlauf/domain/importTabelle.ts`; genannt werden höchstens drei der anderen Blätter). |
| „Die Spalte ‚Name‘ wurde nicht gefunden. Gelesene Überschriften (Zeile …): … – ordnen Sie die Spalten über ‚Spalten zuordnen …‘ zu.“ | Dasselbe für die Funktionenliste (`ROLLEN_SPALTEN`, `ROLLEN_SPALTEN_WEITERE`); bei mehreren Blättern „Auf dem Blatt ‚…‘ wurde die Spalte ‚Name‘ nicht gefunden. …“ mit demselben Schluss. |
| „Unter den Spaltenüberschriften (Zeile …) stehen keine Datenzeilen.“ | Die gefundene bzw. gewählte Kopfzeile ist die letzte Zeile der Tabelle (`PlaeneImport.tsx`, `RollenImport.tsx`); bei mehreren Blättern „Auf dem Blatt ‚…‘ stehen unter den Spaltenüberschriften (Zeile …) keine Datenzeilen.“ (`keineDatenzeilenText`). |
| „Die Datei ist im alten Excel-Format (.xls) oder mit einem Kennwort geschützt. Bitte in Excel ohne Kennwort als .xlsx speichern.“ | `src/shared/xlsxLesen.ts` (alle Importe): Die Datei ist kein ZIP und trägt am Anfang die Kennung `d0cf11e0` – die des alten Formats wie einer mit Kennwort gespeicherten `.xlsx`. |
| „Das ist keine Excel-Datei (.xlsx). Lesbar sind .xlsx und .csv.“ | Ebenda: jede andere Datei, die kein ZIP ist – etwa ein PDF. |
| „Die Datei enthält nur die Beispielzeilen der Vorlage.“ | Import der Funktionen (`RollenImport.tsx`): Alle Zeilen mit Namen sind Beispiele (`istFunktionsBeispiel`). |
| „Die Datei verwendet ein nicht unterstütztes Packverfahren.“ | Der ZIP-Eintrag ist nicht „deflate“ (`methode !== 8`). |
| „Dieser Browser kann keine Excel-Dateien entpacken – bitte die Liste als CSV speichern.“ | `DecompressionStream` fehlt im Browser. |
| „Die Datei konnte nicht gelesen werden.“ | Auffangmeldung für alle übrigen Lesefehler. |
| „Die Zeilen ließen sich nicht übernehmen – die Planliste ist unverändert.“ | Unerwarteter Fehler bei „… übernehmen“ (`PlaeneImport.tsx`); alles steht in einer Änderung, Datei und Auswahl bleiben. |
| „Die Zeilen ließen sich nicht übernehmen – Funktionen und Personen sind unverändert.“ | Dasselbe beim Import der Funktionen (`RollenImport.tsx`): ebenfalls eine Änderung, Datei und Wahl bleiben. |
| „Mit diesem Import“ „geht“ bzw. „gehen“ „1 offener Schritt“ bzw. „… offene Schritte“ „in“ „1 laufenden Planlauf“ bzw. „… laufenden Planläufen“ „an eine andere Person“, dazu „– 1 davon steht“ bzw. „– … davon stehen“ „gerade an“ | Vorschau der Funktionen (`RollenImport.tsx`), Kasten über der Tabelle: So viele offene Schritte laufender Planläufe wechseln mit dem Import die Person; mit Kästchen, sobald einer davon ansteht; dahinter gegebenenfalls „Ersetzt, aber nicht in der Liste:“ mit Person und „(bleibt …)“. Ohne Wechsel kein Kasten. |
| „1 laufender Planlauf“ bzw. „… laufende Planläufe“ „mit erledigten Schritten“ „wird“ bzw. „werden“ „durch“ „den neuen Index“ bzw. „die neue Ausgabe“ „abgebrochen.“ | Vorschau der Planliste (`PlaeneImport.tsx`), erster Punkt im orangen Kasten: Ein gewählter neuer Index bzw. eine neue Ausgabe bricht Planläufe mit erledigten Schritten ab; „Er lässt“ bzw. „Sie lassen“ „sich danach nur noch nachschlagen.“ |
| Blatt unter fremdem Namen, Spalten verschoben | Tritt nicht mehr auf: `xlsxLesen` ordnet die Blätter über die Beziehung `r:id` aus `xl/_rels/workbook.xml.rels` ihren Namen aus `workbook.xml` zu – die Nummer im Dateinamen `sheet<n>.xml` sagt nichts über die Reihenfolge der Mappe; nur wenn die Zuordnung fehlt oder nicht passt, gilt wie früher die Nummer. Blätter ohne Zellen (Ziel außerhalb `xl/worksheets/`) bleiben außen vor. Eine Zelle ohne Zellbezug `r` folgt auf die vorige Zelle der Zeile. |
| Postleitzahl ohne führende Null | Tritt nicht mehr auf: `xlsxLesen` liest die Zahlenformate aus `xl/styles.xml` (`nullenFormate`) und füllt ganze Zahlen in Zellen mit einem Format nur aus Nullen (mindestens zwei Stellen, etwa `00000` – Excels Sonderformat „Postleitzahl“) auf diese Stellenzahl auf. |
| Hinweise je Zeile der Planliste (`PlaeneImport.tsx`, `src/bereiche/planlauf/domain/planlisteImport.ts`): „Art ‚…‘ unbekannt – als Plan gelesen“, „Gewerk ‚…‘ im Projekt unbekannt“, „Eingang Soll ‚…‘“ mit „nicht lesbar – nötig ist TT.MM.JJJJ“ bzw. „gibt es nicht“ (ebenso „Datum Ausgabe“; an einem neuen Eintrag steht die Angabe danach in der Bemerkung, „… laut Liste: …“, wenn sie dort nicht schon steht; den Vermerk „Beispielzeile – bitte ersetzen oder löschen“ nimmt `ohneBeispielVermerk` aus Bemerkung und Notiz heraus, aus der unveränderten Zelle der Vorlage alles), „Codierung in KaPlan mehrfach vergeben – abgeglichen mit ‚…‘“, „Codierung kommt in der Datei mehrfach vor – übernommen wird …“ bzw. „… – diese Zeile gilt (…)“, „Weiterer Index desselben Plans“ bzw. „Weitere Ausgabe desselben Planverzeichnisses“ mit „– übernommen wird …“ (die Datei führt alle Stände mit dem Index am Ende der Codierung), „Vermutlich“ „ein anderer Index“ bzw. „eine andere Ausgabe“ „von … – bitte prüfen“ (die Zeile bleibt neu, KaPlan führt aber schon einen Eintrag, der bis auf den Index am Ende gleich heißt; `indexAmEnde`), „Planverzeichnis laut Liste: …, in KaPlan: … – bleibt; ändern in der Planliste über „Planverzeichnis zuordnen …““, „Laut Liste entfallen –“ mit „nicht vorgewählt“ bzw. an einer unveränderten Zeile „KaPlan ändert nichts“, bei laufendem eigenem Planlauf „; den Planlauf brechen Sie in der Planliste ab“, an einer Wiederholung nur „Laut Liste entfallen“ (statt eines Index oder als Eingang Soll steht „entfällt“, „entfallen“, „gestrichen“, „storniert“ oder „zurückgezogen“, auch in Klammern oder mit Satzzeichen, `entfaellt`), „… ist niedriger als … – ein älterer Stand der Liste“, „In KaPlan … – die Art bleibt“ (ein Plan, ein Planverzeichnis bzw. ein Planpaket), „… ist ein früherer Stand – KaPlan führt …“ (anders geschrieben dazu „(in KaPlan …)“), bei neuen Zeilen „Nur eine Angabe – vermutlich Zwischenüberschrift, Summen- oder Fußzeile; nicht vorgewählt“ bzw. „Nur zwei Angaben, deutlich weniger als in der Datei üblich – …“ (`auffaelligWenigAngaben`, Stufe `keinPlan`), „Nur Plancodierung und Titel – bitte prüfen, ob die Zeile ein Plan ist“ (Stufe `nurNummerUndTitel`) und „Ohne Plancodierung – beim nächsten Einlesen nur am Titel wiedererkannt“ | Die Zeile wird trotzdem angezeigt; was sich nicht lesen ließ, wird nicht übernommen. Eine Zeile der Stufe `keinPlan` ist nicht vorgewählt, bleibt aber wählbar; eine Zeile nur mit Plancodierung und Titel bleibt vorgewählt. |
| „… ohne Person (…)“ an einer Zeile der Planliste (`PlaeneImport.tsx`; Zahl der Schritte und ihre Funktionen, `schritteOhnePerson`; beim neuen Index „wie bisher“ alle Schritte des bisherigen Laufs – von Hand gesetzte Personen gehen nicht mit), gedämpft und ohne Symbol; dazu über der Tabelle einmal „fehlt noch die Person für:“ mit der Zahl der neuen Planläufe und den Funktionen | Kein Hinweis der Zeile, sondern Stand der Besetzung: Der neue Planlauf startet trotzdem, die Funktionen lassen sich danach im Reiter „Funktion“ besetzen. |
| Hinweise je Zeile: „Planpaket ‚…‘ wird angelegt“, „Planpaket ‚…‘ gilt nicht – der Plan folgt seinem Planverzeichnis (…)“ (in Klammern dessen Planpaket, sonst „ohne Planpaket“), „Workflow ‚…‘“ „ist nicht hinterlegt“ bzw. „gibt es mehrfach“ – mit „ – es gilt der im Dialog gewählte“, wenn ein Planlauf nach ihm startet (`startetNachDialog`) –, „Planverzeichnis ‚…‘ wird angelegt“, „Planverzeichnis ‚…‘ startet seinen Planlauf“ – übernimmt es das Eingang Soll der Pläne, mit „ mit Eingang Soll …“ –, „Der Planlauf von ‚…‘ ist“ „abgeschlossen“ bzw. „abgebrochen“ „– der Plan bekommt einen eigenen“, „Gewerk ‚…‘ unbekannt – wird für alle Projekte angelegt“, „Funktion ‚…‘ wird angelegt“, „ersetzt … in dieser Funktion“, „Name mehrfach im Projekt oder in der Datei – ohne E-Mail nicht zuzuordnen, die Person wird neu angelegt“, „Anschrift unvollständig (ohne Straße oder Ort) – die bisherige bleibt“, „Funktion bleibt bei …“ bzw. „Funktion geht an …“, „kein Workflow nennt „…“ – meinten Sie „…“?“ (ohne erkennbares Gewerk „meinten Sie „…“? Bitte das Gewerk in der Spalte „Funktion“ wählen“), „Name ändert sich: … → …“, „Name bleibt „…“ – „…“ lässt sich nicht sicher trennen“, „Name stand bisher ganz im Feld „Nachname“ – er wird jetzt getrennt“, „E-Mail bei mehreren Personen – sie werden getrennt geführt“, „E-Mail ändert sich: „…“ → „…““, „Firma ändert sich: „…“ → „…““, „„…“ ist das Kürzel mehrerer Funktionen“, „„…“ übernommen als „…““, „ohne Gewerk – „…“ wird als übergreifende Funktion übernommen (gilt in jedem Gewerk ohne eigene Besetzung)“ | Kein Fehler: Die Vorschau nennt, was beim Übernehmen geschieht. |

### Sicherung einspielen

| Meldung | Ursache |
| --- | --- |
| „Die Datei ist keine gültige JSON-Datei.“ | Die gewählte Datei lässt sich nicht als JSON lesen (`sicherungLesen`). |
| „Die Datei ist eine Sicherung der Baubetriebsplanung – bitte dort einspielen.“ bzw. „Die Datei ist eine Sicherung der Projektsteuerung – bitte dort einspielen.“ | Das JSON trägt das Kennzeichen `"bereich": "baubetrieb"` bzw. `"bereich": "projektsteuerung"`. |
| „Die Datei ist keine Sicherung des Planlaufmanagements.“ | Das JSON enthält keine Liste `projects`. |
| „Die Sicherung stammt aus einer neueren Fassung von KaPlan. Bitte die Seite neu laden (Strg+Umschalt+R) und erneut einspielen.“ | `version` der Sicherung ist größer als `DATEN_VERSION` – die geladene Programmfassung ist älter als die, die gesichert hat. |
| „Die Sicherung ist unvollständig.“ | Einer Sicherung der aktuellen Fassung fehlt eine der Listen (Projekte, Funktionen, Kontakte, Einträge, Workflows, Planläufe …) oder der Name unter „Angemeldet als“. |
| „Die Sicherung konnte nicht gelesen werden.“ | Das Anheben auf die aktuelle Fassung schlug fehl. |
| „Sicherung eingespielt – ….“ | Kein Fehler: Der Bestand wurde ersetzt und gespeichert; die Meldung nennt die Zahl der Projekte und Planläufe. |
| „Die Sicherung passt voraussichtlich nicht in den Speicher des Browsers. Nach „Alles ersetzen“ stünde sie dann nur in diesem Fenster und wäre nach dem Schließen oder Neuladen wieder weg.“ | Hinweis im Dialog „Sicherung einspielen“ (`passtInDenSpeicher`); er sperrt nichts. |
| „Nicht gespeichert: Die Sicherung (…) steht nur in diesem Fenster. …“ | „Alles ersetzen“ hat den Bestand ersetzt, er passt aber nicht in den Speicher; gespeichert ist weiter der bisherige Stand. |
| „Nichts übernommen – der Stand nach dem Abgleich wäre nicht stimmig:“ | „Sicherung abgleichen“: Die Konsistenzprüfung nach `abgleichAnwenden` fand Verstöße, die der Abgleich neu erzeugen würde; die ersten acht werden aufgezählt. |
| „Abgleich übernommen – ….“ | Kein Fehler: Die gewählten Elemente wurden übernommen und gespeichert (`src/bereiche/planlauf/components/Abgleich.tsx`); dazu gegebenenfalls „1 Element gelöscht“ bzw. „… Elemente gelöscht“, „… als Abhängigkeit mitgenommen“, „1 Funktion neu besetzt“ bzw. „… Funktionen neu besetzt“ und „… durch die Sicherung ersetzt“. |
| „Keine Unterschiede“ – „Die Sicherung enthält nichts, was vom Bestand in diesem Browser abweicht.“ | Kein Fehler: Sicherung und Bestand stimmen überein. |
| „Nichts zu übernehmen“ – „1 Element steht nur im Bestand.“ bzw. „… Elemente stehen nur im Bestand.“ | Kein Fehler: Die Sicherung bringt nichts Neues und hat nichts gelöscht, der Bestand führt aber mehr als sie. |

### Laufzeit und Technik

| Meldung | Ursache |
| --- | --- |
| „Kopieren nicht möglich – bitte Text manuell markieren.“ | `navigator.clipboard.writeText` wurde abgelehnt (fehlende Berechtigung oder unsicherer Kontext), `src/bereiche/planlauf/components/EmailDialog.tsx` und `src/bereiche/planlauf/components/SammelErinnern.tsx`. Bei einer zu langen E-Mail („In Outlook öffnen und Text kopieren“) wird dann auch Outlook nicht geöffnet und nichts vermerkt. |
| „Druckdialog geöffnet – dort ‚Als PDF sichern‘ wählen.“ | Kein Fehler: Der PDF-Export läuft über den Druckdialog des Browsers (`src/shared/print.ts`); Kurz-, Langfassung, Chronik und Terminnachweis schlagen dort den Dateinamen der Excel-Datei vor (`titelAlsDateiname`) und tragen auf jeder Seite ihre Nummer (`SEITENZAHL_IM_RAND`). |
| Konsole: „Daten konnten nicht lokal gespeichert werden: …“ | `localStorage.setItem` schlug aus einem anderen Grund als vollem Speicher fehl – etwa gesperrt (privates Fenster), `src/bereiche/planlauf/store/storage.ts`; `speichereDaten` liefert dann `gesperrt`. Bei vollem Speicher liefert es ohne diese Meldung `voll`, wenn der Bestand auch nach dem einzelnen Räumen aller Rohkopien (`…vor-fassung-…`, `…vor-einspielen-…`, auch die anderer Bereiche; `nachRaeumenSpeichern` in `src/shared/speicher.ts`) nicht passt – die Kopien werden dann zurückgestellt. |
| Hinweisleiste „Nicht gespeichert – bitte Sicherung herunterladen.“ | Derselbe Fall in der Oberfläche (`speicherZustand`), mit „Der Speicher des Browsers ist voll“ bzw. „Der Browser lässt das Speichern nicht zu (etwa durch Datenschutzeinstellungen)“ (`src/bereiche/planlauf/components/Hinweisleisten.tsx`). Der Stand steht nur noch in diesem Fenster; es fragt vor dem Neuladen und Schließen nach. „Der Stand lässt sich weiterhin nicht speichern.“ meldet ein vergebliches „Erneut speichern“. |
| Hinweisleiste „Nicht gespeichert – ein anderes Fenster hat inzwischen gespeichert.“ | Der Stand hier ließ sich nicht speichern, danach hat ein anderes Fenster gespeichert (`ueberholt`). KaPlan schreibt den eigenen Stand nicht mehr, auch wenn wieder Platz ist; Abhilfe: Sicherung herunterladen, „Gespeicherten Stand übernehmen …“, dann „Einspielen“ mit „Abgleichen und auswählen“. |
| Hinweisleiste „Der Speicher des Browsers wird knapp.“ | Mindestens 80 % sind belegt (alle Bereiche zusammen, ohne Rohkopien). Die Zahl der Planläufe ist geschätzt (`knapperSpeicher`). |
| „Nicht gespeichert: … Das steht nur in diesem Fenster – bitte „Sicherung herunterladen“.“ | Ein Import, ein Abgleich, ein neues Projekt, eine Sammelaktion mit neuen Planläufen oder das Aufteilen eines Verzeichnisses ist ausgeführt, ließ sich aber nicht speichern (`src/bereiche/planlauf/components/useErfolgsmeldung.ts`). |
| „Die gewählten Einträge passen voraussichtlich nicht in den Speicher des Browsers – geschätzt ist …“ | Vorschau des Planlisten-Imports (`importPlatz` in `src/bereiche/planlauf/store/speicherplatz.ts`); sie sperrt nichts. |
| Hinweisleiste „Der gespeicherte Stand ließ sich nicht laden.“ | `ladeDaten` konnte den gespeicherten Text nicht lesen oder aufbereiten (`ladefehler`). Angezeigt werden Demodaten, gespeichert wird nicht; „Mit Demodaten neu beginnen?“ ersetzt den Stand erst nach Rückfrage. |
| Hinweisleiste „Die gespeicherten Daten stammen aus einer neueren Fassung von KaPlan.“ | `version` des gespeicherten Stands ist größer als `DATEN_VERSION` (`neuere_fassung`): Demodaten, kein Speichern, Einspielen und Zurücksetzen gesperrt; Abhilfe „Seite neu laden“. |
| Terminnachweis: „Für diesen Planlauf ist kein Basisplan festgelegt – der Gesamtverzug lässt sich nicht bestimmen.“, „Die Prognose endet nicht (Schleife bzw. zu viele Schritte) – das Ende ist unsicher.“, „Der Planlauf wurde abgebrochen (TT.MM.JJJJ) – er hat kein Ende; die Posten zeigen den Verzug bis zum Abbruch, ein Gesamtverzug lässt sich nicht bestimmen.“, „Frühere Durchläufe einzelner Schritte stammen aus der Zeit vor der Umstellung und sind nicht gespeichert – ihre Zeit erscheint als Übergabelücke, ein Rest ist möglich.“, „Zuordnung von Hand bei „…“ (Durchlauf …) übersteigt den Verzug um …“ | Hinweise der Karte „Terminnachweis“ (`warnungen` aus `terminnachweis` in `src/bereiche/planlauf/domain/nachweis.ts`). |
| Konsole: „Service Worker konnte nicht registriert werden: …“ | Registrierung abgelehnt, etwa ohne HTTPS (`src/shared/pwa.ts`). Die Anwendung läuft weiter, nur der Offline-Betrieb entfällt. |
| Seite „KaPlan konnte nicht starten“ mit „Ohne Netzverbindung startet KaPlan erst, nachdem es auf diesem Gerät einmal mit Netz geöffnet wurde. …“ bzw. „Die Programmdateien ließen sich nicht laden. …“ | Der Build (`index.html`, Skript nach `#root`) konnte eine Programmdatei unter `assets/` nicht laden, oder das Gerät ist acht Sekunden nach dem Aufruf noch offline – etwa ohne Netz, bevor KaPlan auf dem Gerät einmal mit Netz geöffnet wurde. Danach startet es offline: Der Service Worker legt Hülle und Programmdateien nach `dateien.json` selbst ab (`vorhalten` in `public/sw.js`, angestoßen beim Installieren und mit der Nachricht „vorhalten“ aus `src/shared/pwa.ts`; die Liste schreibt das Plugin „kaplan-dateien“ in `vite.config.ts`). Wird statt des Builds der Quellcode ausgeliefert, bleibt der Hinweis für Entwickler („Falls diese Meldung stehen bleibt, fehlt die gebaute Anwendung im Ordner …“). |
| Ausnahme: „useStore muss innerhalb des StoreProvider verwendet werden.“ | Entwicklungsfehler: Eine Komponente nutzt `useStore` außerhalb von `StoreProvider` (`src/bereiche/planlauf/store/store.tsx`). |
| Seite „Nicht gefunden – Der aufgerufene Eintrag existiert nicht (mehr).“ | Die Adresse nennt ein Projekt oder einen Planlauf, den es nicht (mehr) gibt (`src/bereiche/planlauf/App.tsx`). |
| Ein alter Stand erscheint nach einer Aktualisierung | Meist ist das Fenster (Tab oder installierte App) noch vor der Veröffentlichung geöffnet worden – es behält seine Fassung bis zum Neuladen; GitHub Pages lässt die Startseite außerdem bis zu zehn Minuten im Browser-Cache. Seltener liegt unter `app/` noch ein älterer Build (siehe Abschnitt 5, Schritt 7), oder der Service Worker liefert aus seinem Cache, derzeit `mc-plan-v20` (`public/sw.js`). Abhilfe: Neuladen bzw. Strg+Umschalt+R; welche Fassung läuft, steht am Fuß des Startbildschirms. |
| Hinweis „Neue Fassung von KaPlan verfügbar“ mit „Neu laden“ und „Später“ | Kein Fehler: Die veröffentlichte `fassung.json` nennt eine andere Kennung als das laufende Programm (`useNeueFassung` in `src/shared/pwa.ts`, geprüft beim Start, bei Rückkehr ins Fenster und alle fünf Minuten; `src/shell/NeueFassung.tsx`). „Später“ blendet den Hinweis für diese Fassung aus. Der Hinweis liegt mit `z-index: 80` unter der aufgeklappten mobilen Seitenleiste und unter Dialogen; seine Höhe setzt er als `--neue-fassung-hoehe`, damit Meldungen (`.toast-wrap` in `src/shared/global.css`) über ihm erscheinen und der Inhalt (`.content`, auf dem Startbildschirm `.start`) unten um diese Höhe mehr Abstand erhält – so lassen sich auch die letzten Bedienelemente einer Seite über ihn hinaus scrollen; die Aktionsleiste der Listen (`AuswahlLeiste`) haftet über ihm. |
| Planliste: Haken „Pläne einzeln durch den Planlauf führen“ ist ausgegraut – „Es bestehen bereits Planläufe.“, mit dem Knopf „Alle Pläne einzeln weiterführen …“ dazu „Die Pläne lassen sich nur noch nachträglich einzeln weiterführen.“, bzw. mit dem Knopf „Pläne wieder bündeln …“ „Die Pläne laufen bereits einzeln. Über „Pläne wieder bündeln …“ lassen sich ausgewählte Pläne zurückführen.“ bzw. „Der Planlauf des Verzeichnisses ist abgeschlossen – Pläne mit eigenem Planlauf behalten ihn. …“ | Kein Fehler: Sobald das Verzeichnis oder einer seiner Pläne einen Lauf hat, ist die Wahl gesperrt (`modusGesperrt` in `Plaene.tsx`). Ist der Verzeichnislauf abgeschlossen, führt „Neue Ausgabe …“ weiter; sonst geht es über die Nachträge „Herauslösen …“, „Alle Pläne einzeln weiterführen …“ und „Pläne wieder bündeln …“ bzw. „Bündeln …“ – im Dialog der Planliste, in der Karte „Pläne dieses Verzeichnisses“ des Planlaufs und im Reiter „Planläufe“. |
| Konsole der Wurzelseite: 404 für `/src/main.tsx` und die Symbole unter `icons/` | Kein Fehler: Die Wurzelseite ist der ausgelieferte Quellcode und springt nur nach `app/` weiter; dort gibt es diese Fehlanfragen nicht. |

## 7. Bereich Baubetriebsplanung

Monitor für baubetriebliche Anmeldungen von Sperrpausen, erster Entwurf nach
dem Lastenheft der Anwender. Offene Fragen und Annahmen:
`docs/BAUBETRIEB_RUECKFRAGEN.md`. Der Bereich greift nicht auf das
Planlaufmanagement zu – gemeinsam ist nur das Projektregister (Abschnitt 9);
Einstiegspunkt ist `src/bereiche/baubetrieb/index.tsx`,
Rahmen und Seitenleiste stehen in `src/bereiche/baubetrieb/App.tsx`. Die
„Projekthülle“ des Lastenhefts heißt in der Anwendung „Projekt“; die Phasen
heißen SKM, MKM, KM (n-2 & n-1) und KKM (unterjährig) (`PHASE_LABEL` in
`src/bereiche/baubetrieb/domain/types.ts`), im Lastenheft SKM, PzE, Vorprozess
N-x und unterjährige Anmeldung.

### 7.1 Datenmodell und Speicherung

* `src/bereiche/baubetrieb/domain/types.ts`: `Projekt`, `Anmeldung` mit
  `statusId` und `verlauf` (`VerlaufEintrag`: `anlage`, `wechsel`, `notiz`;
  `vonText`/`nachText` halten Workflow und Status zum Zeitpunkt des Eintrags
  fest), `Workflow` mit `status` (`WorkflowStatus`: Name, Art, Fristregel,
  `nachhaken`, Bemerkung, `nachfolger`), `Einstellungen` mit `rilFristen`.
  Maßnahmenarten in `ALLE_ARTEN` (SKM, MKM, A, B(0), B(S), B, C, Container;
  mit eigener KKM-Frist `MASSNAHMENARTEN`), AnnexVII-Gründe in `ANNEX_VII`
  („Entspricht Prozessphase“ und „Zustimmung EVU/EIU“ mit `selten`). Ein
  Nachfolger ist die ID eines Status – auch eines anderen Workflows – oder
  `LOESCHEN` (Eintrag löschen). Statusarten in `STATUS_ART_LABEL`, darunter
  `leiche` („Anmeldeleiche“). Je Status `zustaendig` (`ZUSTAENDIGKEIT_LABEL`:
  MIC, BBK, Projektleitung DB oder `null`); je Anmeldung `vorhaben`
  (Vorhabenname, führend bei der Art SKM – `vorhabenFuehrend`, `titelFeld`,
  `anmeldungTitel`; ohne Nummer „ohne ID“, in Rückfragen und Vermerken
  notfalls der Titel – `anmeldungBezeichnung`), `titel` (Titel der Anmeldung,
  in BBPNeo „Titel“), `bbk` (Mitwirkender BBK, auch mehrere Namen),
  `anmelder` (Anmelder; aus dem BBPNeo-Import oder von Hand),
  `bbpProjektnummer` (Projektnummer laut BBPNeo), `kmRunde` (`KmRunde`
  `'N-2'` | `'N-1'` | `null`, `KM_RUNDE_LABEL`: „KM N-2 (2. KP)“, „KM N-1
  (3. KP)“) und `geaendertAm` (Tag der letzten Änderung der Merkmale – gesetzt
  von `updateAnmeldung` und `terminSetzen` im Store, nur bei einer tatsächlichen
  Änderung: `updateAnmeldung` vergleicht feldweise mit dem bisherigen Stand,
  `unterscheidet`; ohne Änderung bleibt der Bestand unverändert). „Speichern“
  in „Anmeldung bearbeiten“ (`src/bereiche/baubetrieb/components/AnmeldungDialog.tsx`)
  prüft das vorab ebenso (beide Stände über `bauzeitraumAbgleichen`) und ruft
  `updateAnmeldung` samt Meldung „Anmeldung gespeichert.“ nur bei einer
  Änderung auf; sonst schließt es den Dialog nur. Das Feld „KM-Runde“ (Auswahl
  mit „– automatisch (Ril_KM) –“) steht dort nur in Workflows, deren Status
  mit Ril_KM rechnen (`rechnetMitRilKm`), oder wenn die Anmeldung eine KM-Runde
  hat. `Einstellungen.bbpStatus` (`BbpStatusZuordnung`, je `BbpPhase` `km`
  bzw. `kkm` der Status aus BBPNeo → Status-ID oder `null`) hält die
  Statuszuordnung des BBPNeo-Imports; Vorgabe `bbpStatusVorgabe()` in
  `src/bereiche/baubetrieb/domain/workflow.ts` (7.5). `Einstellungen.pzeErsteller`
  (Ersteller → relevant) und `Einstellungen.pzeProjekte` (Projekt aus PzE →
  Projekt-ID) merken sich die Wahl im Import aus PzE (7.5).
* Sachstand (`sachstand` in `src/bereiche/baubetrieb/domain/ablauf.ts`): Datum
  und Anlass des jüngsten Eintrags im Verlauf (fachliches Datum; Anlass
  „Statuswechsel“, „Angelegt“ oder der Text des Vermerks, etwa „Nachgehakt“)
  oder `geaendertAm` mit „Merkmale geändert“, was später liegt; bei gleichem
  Tag gilt der Verlauf.
* Schlüssel `baubetrieb-planung.data.v1` im `localStorage`
  (`src/bereiche/baubetrieb/store/storage.ts`), `DATEN_VERSION = 12`.
  `migriere()` hebt ältere Stände in einem Aufruf Schritt für Schritt: Fassung 1 kannte nur den
  inzwischen entfernten Farbmodus und erhält die Demodaten; Fassung 2 führte Statusnummern (V0 … Y9),
  die `STATUS_AUS_NUMMER` (`src/bereiche/baubetrieb/domain/workflow.ts`) den
  Status der Standard-Workflows zuordnet – in Anmeldungen, Verlauf und
  gespeichertem Vorstand; der bisher eingestellte `nachhakTage` wird zum
  Abstand der Nachhak-Termine (`standardWorkflows(nachhakTage)`); Fassung 3
  (`ausFassung3`) erhält statt der Kurzbezeichnung „Unterjahr“ die aktuelle
  (auch in den Texten des Statusverlaufs), sofern sie nicht geändert wurde;
  Fassung 4 (`ausFassung4`) kannte die Anmeldeleiche nur als Nachfolger, der
  sofort löschte – jeder Workflow mit diesem Nachfolger erhält am Ende den
  Status „Anmeldeleiche“ (in den Standard-Workflows mit fester ID, z. B.
  `skm-anmeldeleiche`), auf den die bisherigen Verweise zeigen und dessen
  einziger Nachfolger `LOESCHEN` ist; hat eine ältere Fassung einen Bestand
  der Fassung 5 gespeichert und die Art dabei zu „Entwurf“ gemacht, führt
  `ausFassung4` den Status mit fester ID wieder als Anmeldeleiche; Fassung 5
  (`ausFassung5`) kannte die Phasennamen des Lastenhefts – Standard-Workflows
  erhalten Name, Kurzbezeichnung und Beschreibung von MKM, KM und KKM, soweit
  sie nicht geändert wurden (die Texte im Statusverlauf folgen), die Art PzE
  wird MKM, A_Vor_N-2, A_Vor_N-1 und A_unterjahr werden A (auch in den Arten
  der Workflows und im gespeicherten Vorstand) – Anmeldungen der Art A_Vor_N-2
  bzw. A_Vor_N-1 erhalten dabei `kmRunde` `'N-2'` bzw. `'N-1'`, sofern keine
  gesetzt ist (`RUNDE_BIS_FASSUNG5`) –, Fristbezug und
  Richtlinienfrist `pze` heißen `mkm`; Fassung 6 (`ausFassung6`) führte je Projekt
  eine geplante Sperrzeit (`bauzeitVon`/`bauzeitBis`) – daraus werden die
  betroffenen Fahrplanjahre (`fahrplanjahre`, über `fahrplanjahreZwischen`,
  höchstens zehn); Fassung 7 (`ausFassung7`) kannte keine Zuständigkeit – die
  Status der Standard-Workflows erhalten die Vorgabe der mitgelieferten, die
  übrigen die Vorgabe ihrer Art (`ZUSTAENDIG_NACH_ART`); `vorhaben` und `bbk`
  der Anmeldungen ergänzt `aufbereiten()` leer; Fassung 8 kannte `anmelder`
  und `geaendertAm` nicht – `aufbereiten()` ergänzt sie leer; Fassung 9
  (`ausFassung9`) führte `bfStrecke` und `gewerk` – sie entfallen und gehen im
  `titel` auf („Bf/Strecke – Gewerk“, leere Teile fallen weg);
  `bbpProjektnummer`, `kmRunde` und `einstellungen.bbpStatus` ergänzt
  `aufbereiten()` (leer bzw. Vorgabe, `bbpStatusAufbereiten`); Fassung 10
  (`ausFassung10`) kannte keine Entscheidungen – Status der Standard-Workflows
  übernehmen die mitgelieferte `entscheidung`, sofern ihre Nachfolger alle
  Antworten enthalten, die übrigen erhalten `null` (`entscheidungAufbereiten`);
  Fassung 11 (`ausFassung11`) führte je Projekt `projektleiter`,
  `hauptbearbeiter`, `ersterAnmeldetermin` und `status` – `aufbereiten()` lässt
  sie fallen; war der Status `pausiert` oder `abgeschlossen`, hängt
  `ausFassung11` an die Bemerkung die Zeile „Status der Betreuung bisher: …“
  (`BETREUUNG_BIS_FASSUNG11`: „Betreuungspause“, „Abgeschlossen“); Fassung 12
  kannte `einstellungen.pzeErsteller` und `pzeProjekte` nicht – `aufbereiten()`
  ergänzt sie leer (`zuordnungAufbereiten`); Fassung 13 (`ausFassung13`)
  kannte kein Fenster – `aufbereiten()` setzt `jahreVorherAb` gleich
  `jahreVorher`; SKM und MKM, die noch Platzhalter waren oder den alten Wert
  31.03. N−4 bzw. N−3 trugen (`RIL_BIS_FASSUNG13`), fallen weg und erhalten
  die neue Vorgabe; Fassung 14 führte je Projekt `erstePhase` (Prozessphase der
  ersten Anmeldung) – `aufbereiten()` lässt sie fallen, Phase und Frist der
  ersten Anmeldung leitet `ersteAnmeldung` aus den Fahrplanjahren ab.
  Ohne gespeicherten Bestand lädt `seedDaten()`
  (`src/bereiche/baubetrieb/domain/seed.ts`) drei Projekte mit acht
  Anmeldungen, Termine relativ zum heutigen Tag, und die Standard-Workflows.
* Ladezustand wie im Planlaufmanagement: `ladeDaten` liefert `{ daten, zustand }`
  mit `LadeZustand` `'ok'`, `'ladefehler'` (Text nicht lesbar, kein Objekt, ab
  Fassung 2 ohne `projekte`, Fehler beim Aufbereiten) oder `'neuere_fassung'`
  (`version` größer als `DATEN_VERSION`). Vor einer Umstellung legt `ladeDaten`
  einmalig die Rohkopie `baubetrieb-planung.data.v1.vor-fassung-<n>` an, vor
  dem Einspielen über einen unlesbaren Stand `rohkopieVorEinspielen` die
  Rohkopie `baubetrieb-planung.data.v1.vor-einspielen-<Zeitpunkt>` (7.4). Der
  Store speichert und gleicht mit dem Projektregister nur bei `'ok'` ab;
  `speichereDaten` liefert `SpeicherZustand` (`'ok'`, `'voll'`, `'gesperrt'`)
  und räumt bei vollem Speicher die Rohkopien einzeln wie im
  Planlaufmanagement (`nachRaeumenSpeichern` in `src/shared/speicher.ts`,
  Abschnitt 5). Hinweisleisten
  (`src/bereiche/baubetrieb/components/Hinweisleisten.tsx`, oben im Inhalt):
  „Der gespeicherte Stand ließ sich nicht laden.“ mit „Gespeicherten Stand
  herunterladen“ und „Mit Demodaten neu beginnen“ (Rückfrage „Mit Demodaten neu
  beginnen?“, „Neu beginnen“, Meldung „Mit Demodaten neu begonnen.“); „Die
  gespeicherten Daten stammen aus einer neueren Fassung von KaPlan.“ mit „Seite
  neu laden“; „Nicht gespeichert – bitte Sicherung herunterladen.“ mit „Der
  Speicher des Browsers ist voll“ bzw. „Der Browser lässt das Speichern nicht zu
  (etwa durch Datenschutzeinstellungen)“ und „Sicherung herunterladen“. Bei
  einem Stand aus einer neueren Fassung sind „Einspielen“ und „Zurücksetzen“
  gesperrt („Gesperrt, damit der Stand aus der neueren Fassung erhalten
  bleibt“; „Einspielen“ auch im Dialog, 7.4). „Sicherung“ lädt dann wie nach einem Ladefehler den gespeicherten
  Stand unverändert (`rohdatenHerunterladen`, Datei
  `baubetrieb-gespeicherter-stand-<Datum>.json`, Datum nach Ortszeit, Titel „Gespeicherten Stand
  unverändert herunterladen“; ohne gespeicherten Stand „Es ist kein
  gespeicherter Stand vorhanden, der sich herunterladen ließe.“), sonst den
  Bestand („Gesamten Datenbestand der Baubetriebsplanung als JSON sichern“).
  Speichert ein anderes Fenster `baubetrieb-planung.data.v1`, lädt der Store
  ihn nach (`useFremdeAenderung`, `SPEICHER_SCHLUESSEL`).
* Alle Schreibzugriffe über `mutate()` in
  `src/bereiche/baubetrieb/store/store.tsx`; Statuswechsel und Rücknahme als
  reine Funktionen `wechselAnwenden` und `wechselZuruecknehmen` in
  `src/bereiche/baubetrieb/domain/ablauf.ts` (dort auch `statusUebernehmen` für
  den BBPNeo-Import; der gespeicherte Vorstand `AnmeldungStand` enthält seit
  Fassung 10 auch den `titel`), der Import über `bbpImportieren`
  (`bbpImportAnwenden`, 7.5), Duplizieren über
  `anmeldungDuplizieren` (Kennungen vorab, Kopie direkt hinter dem Original;
  „(Kopie)“ an der führenden Bezeichnung, ohne Nummer wird „(Kopie)“ die
  Nummer, auch im gespeicherten Vorstand für das Zurücknehmen),
  Workflows über
  `workflowSpeichern`, `workflowLoeschen` und `workflowKopie` in
  `src/bereiche/baubetrieb/domain/workflowPflege.ts`.

### 7.2 Routen

| Route | Seite | Aktionen |
| --- | --- | --- |
| `#/baubetrieb` | Übersicht (`src/bereiche/baubetrieb/pages/Uebersicht.tsx`) | Kacheln „Anmeldungen“, „Terminfristen überfällig“, „Demnächst fällig“, „Nachhaken & Anmeldebedarf“. Karte „Anstehende Terminfristen“ (die ersten acht, `ANZAHL_TERMINE`, samt ausstehender Erstanmeldungen, diese mit Prozessphase und Projekt) mit den Spalten Anmeldung, Projekt, Status, Terminfrist und „Status ändern“ je Zeile (Haken, siehe 7.3); Karte „Anmeldebedarf aus den Projekten“ (nur wenn Bedarf besteht); Karte „Projekte“ mit der Zahl der Anmeldungen je Workflow, überfälligen Fristen (samt überfälliger Erstanmeldung) und nächster Frist (ohne Anmeldung die der Erstanmeldung). Angezeigt werden markierte Projekte, ohne Markierung alle (`sichtbareProjekte`), archivierte (Abschnitt 9) in keinem Fall. |
| `#/baubetrieb/termine` | Termine & Nachhaken (`src/bereiche/baubetrieb/pages/Termine.tsx`) | Alle Anmeldungen mit Terminfrist über alle nicht archivierten Projekte (`useArchivierte`, Abschnitt 9; ebenso ausstehende Erstanmeldungen und Anmeldebedarf), gegliedert nach Projekt; Filter Alle / Überfällig / Fällig / Im Plan / Zum Nachhaken, Suche; je Zeile „Nachgehakt“ (bei Status zum Nachhaken) und „Status ändern“ (Haken, siehe 7.3); je Projekt zuerst eine Zeile „Erstanmeldung ausstehend“ (`ausstehendeErstanmeldungen`) mit „Ausstehend“, Terminfrist und „Zum Projekt“ – sie zählt in den Filtern mit. Darunter „Anmeldebedarf aus den Projekten“. |
| `#/baubetrieb/projekte` | Projekte (`src/bereiche/baubetrieb/pages/Projekte.tsx`) | Karten mit Projektnummer, Bezeichnung, Bemerkung (falls vorhanden), ★-Markierung und „Auch in“; Suche („Bezeichnung, Projektnr., G-Nr. …“) über Bezeichnung, Projektnummer, G-Nummer und Bemerkung; „Neues Projekt“ (`ProjektDialog`, Maske `bb-projekt-maske` in `src/bereiche/baubetrieb/components/baubetrieb.css`: „Bezeichnung“ über die ganze Breite, dann in drei Spalten „Projektnummer“ – Platzhalter „K1234“ –, „G-Nummer“ – Platzhalter „G.123456789“ – und „Inbetriebnahme“; die Gruppe „Fahrplanjahre und erste Anmeldung“ mit „Betroffene Fahrplanjahre“ – `FahrplanjahrWahl`: Auswahl „Fahrplanjahr von“ (mit „– keine –“) und „Fahrplanjahr bis“, ab zwei Jahren eine Leiste der Jahre des Zeitraums zum Aus- und Einschließen, darunter Zahl und Zeitraum der Fahrplanjahre samt „(ohne …)“ bzw. ohne Wahl „Daraus ergeben sich der Anmeldebedarf in Übersicht und Terminen und die Frist der ersten Anmeldung.“ – und, nur zur Anzeige, „Erste Anmeldung“ mit Phase und Frist (`ersteAnmeldung`, `.bb-projekt-erste`), darunter „Nächster offener Termin laut Richtlinie für das Fahrplanjahr …“ bzw. „Ergibt sich, sobald Fahrplanjahre gewählt sind.“ – eine Prozessphase wählt man nicht (mehr); zuletzt „Bemerkung“; bis 640 px untereinander; Bezeichnung, Projektnummer und G-Nummer gehen ohne Leerzeichen am Rand in den Bestand – die Projektnummer verknüpft das Projekt über das Register mit den anderen Bereichen). Darunter „Archiv“ und „Projekte aus anderen Bereichen“ mit „Übernehmen in Baubetriebsplanung“ (siehe 9.3) – der Knopf öffnet hier `ProjektDialog` mit `uebernahme`: Titel „Neues Projekt“, Unterzeile „Übernahme aus einem anderen Bereich“, vorausgefüllt mit Bezeichnung, Projektnummer und der Beschreibung des Registerprojekts als Bemerkung (`beschreibungOhneVermerke`), Hinweis `UebernahmeHinweis`, Knopf „Übernehmen“; beim Anlegen entsteht das Projekt über `addProjekt` unter der Kennung, die `inBereichUebernehmen` im Register vermerkt, und steht danach offen. |
| `#/baubetrieb/import` | Excel-Import (`src/bereiche/baubetrieb/pages/BbpImport.tsx`, `src/bereiche/baubetrieb/pages/PzeImport.tsx`), Menüpunkt zwischen „Projekte“ und „Einstellungen“ | Kacheln „Import aus BBPNeo“ und „Import aus PzE“, darunter je „Vorschau – Import aus …“ mit „Verwerfen“ und „Importieren“; siehe 7.5. |
| `#/baubetrieb/projekt/<id>` | Projekt (`src/bereiche/baubetrieb/pages/ProjektDetail.tsx`) | „Excel“, „Bearbeiten“, „Archivieren“ (`ArchivKnopf`, 9.3; fehlt bei einem archivierten Projekt), „Löschen“ (samt Anmeldungen; nur in diesem Bereich; die Rückfrage endet mit „Die Anmeldung lässt sich nicht wiederherstellen.“ bzw. „Die Anmeldungen lassen sich nicht wiederherstellen.“ und dem Hinweis aus `useLoeschHinweis`, 9.3); Archivhinweis mit „Aus dem Archiv holen“ (9.3); Stammdaten („Projektnummer“, „G-Nummer“, „Inbetriebnahme“, „Betroffene Fahrplanjahre“, Bemerkung); am Ende die Karte „Projektbeteiligte“ mit den geteilten Beteiligten (`RegisterBeteiligte`, 9.3); ohne Anmeldung (Anmeldeleichen zählen nicht) die Karte „Erstanmeldung ausstehend“ (`ErstanmeldungKarte`, Unterzeile „Noch keine Anmeldung im Projekt – erste Anmeldung im …“ mit der abgeleiteten Phase) mit Terminfrist samt Ampel und dem Zusatz „nächster offener Termin laut Richtlinie für das erste Fahrplanjahr“ (`ERSTANMELDUNG_GRUND`), ohne Frist „Projekt bearbeiten“; Überschrift „Baubetriebliche Anmeldungen“ mit Suche („ID, Titel, BBK, Status …“; auch über Anmelder, Projektnummer und Bemerkung) und „Neue Anmeldung“; darunter je Workflow eine Tabelle (`AnmeldungenTabelle`) mit den Spalten Anmeldung (im SKM der Vorhabenname, darunter tVE-Nr; in der zweiten Zeile die Maßnahmenart – nur, wo der Workflow mehrere führt –, die KM-Runde und der Titel), Sperrzeitraum, Status (ohne Workflow davor), Zuständig (`zustaendigText`: Rolle des Status, bei BBK mit den Namen der mitwirkenden BBK), Terminfrist (Ampelpunkt, Datum, Abstand; Regel im Tooltip), Sachstand (`SachstandKompakt` in `src/bereiche/baubetrieb/components/common.tsx`: Datum, darunter Abstand – „heute“, „gestern“, „vor … Tagen“ – und Anlass; alles im Tooltip) und „Status ändern“ (Haken, siehe 7.3; Tabellenklasse `bb-anmeldungen` – scrollt die Tabelle quer, bleibt die Haken-Spalte rechts stehen, `position: sticky` in `src/bereiche/baubetrieb/components/baubetrieb.css`; dort führt die stehende Spalte auch den Fokusrahmen der Zeile weiter). Die Zeile öffnet die Anmeldung per Klick oder – als Tab-Halt, `alsKlickZeile` – mit Enter bzw. Leertaste; „Status ändern“ und sein Menü lösen sie nicht aus. Jede Zeile umfasst höchstens zwei Textzeilen (`EINZEILIG` kürzt mit Auslassungspunkten). Workflows ohne Anmeldung zeigen nur die Kopfzeile mit „keine Anmeldung“; bei einer Suche entfallen Workflows ohne Treffer. Die frühere Karte zum Anmeldebedarf je Fahrplanjahr entfällt. |
| `#/baubetrieb/projekt/<id>/anmeldung/<id>` | Anmeldung (`src/bereiche/baubetrieb/pages/AnmeldungDetail.tsx`) | Weg durch die Workflows; Karte „Workflow …“ mit den Status des aktuellen Workflows in ihrer Reihenfolge – erreichte mit „zuletzt erreicht am …“, der aktuelle aufgeklappt (Nummer hervorgehoben, überfällig rot; ohne eigenes Kennzeichen, daneben nur Ampel – `AmpelBadge` – und ggf. `NachhakenBadge`) mit Terminfrist samt Rechenweg und den Nachfolgern („Weiter mit:“ – der Wechsel in eine Anmeldeleiche in Rot –, „Übernahme in neue Phase:“, „Abschluss:“ mit „Eintrag löschen“), „Nachgehakt …“, „Termin festlegen …“ (`src/bereiche/baubetrieb/components/TerminDialoge.tsx`: „Festlegen“ mit Datum meldet „Termin festgelegt.“; ein geleertes Feld hebt einen von Hand gesetzten Termin auf – „Terminfrist wird wieder berechnet.“, wie „Wieder berechnen“ –, ohne solchen Termin bleibt der Dialog offen mit „Bitte einen Termin angeben.“), „Letzten Wechsel zurücknehmen“, dazu „Zuständig:“ mit Rolle und Namen; Karte „Merkmale“ („Vorhabenname“ im SKM und wo er gesetzt ist, die Nummer als „tVE-Nr“ – bei älteren SKM-Einträgen ohne Vorhabenname weiter „Begriff / tVE-Nr“ –, „KM-Runde“ (falls gesetzt), „Titel“, „Mitwirkender BBK“, „Anmelder“, „Projektnummer (BBPNeo)“, Herkunft bzw. „Aufgeteilt in“); Karte „Statusverlauf“; oben rechts „Bearbeiten“, „Duplizieren“ (Kopie mit aktuellem Stand und Statusverlauf, Vermerk „Dupliziert aus …“, „(Kopie)“ an der führenden Bezeichnung; öffnet die Kopie) und „Löschen“. |
| `#/baubetrieb/workflows` | Workflows (`src/bereiche/baubetrieb/pages/Workflows.tsx`) | „Weg einer Anmeldung“; Karte „Workflows“ mit je Workflow einer Karte (`bb-wf-liste-karte`): Kennzeichen „Standard“ bzw. „Eigener Workflow“, Beschreibung, Standardverlauf als Punktkette (`AblaufVorschau` in `src/bereiche/baubetrieb/components/AblaufVorschau.tsx`, mit „+ … Abweichungen“), Zahl der Status, Abweichungen und Anmeldungen, Sperrzeitraum und Maßnahmenarten, „Öffnen“ (auch Klick auf die Karte), „Duplizieren“ und – bei eigenen Workflows ohne Anmeldungen – Löschen; „Neuer Workflow“; Übersicht der Richtlinienfristen nach Phase (`rilFristenNachPhase`) mit „Anpassen“. Editor siehe 7.3. Die frühere Adresse `#/baubetrieb/workflow` zeigt dieselbe Seite. |
| `#/baubetrieb/fristen` | Fristen (`src/bereiche/baubetrieb/pages/Fristen.tsx`), Menügruppe „Einstellungen“ | Richtlinienfristen je Schlüssel (`RIL_SCHLUESSEL`), nach Phase gegliedert (`rilFristenNachPhase`, je Phase eine Gruppenzeile mit Hinweis aus `RIL_PHASE_HINWEIS`) und mit Kürzel (`RIL_KUERZEL`, z. B. „Ril_KM N-2“, „Ril_KKM B(S)“), als „Stichtag im Fahrplanjahr“ (Tag, Monat, „in den Jahren N −“ frühester bis „bis N −“ spätester Stichtag, `jahreVorherAb`/`jahreVorher` – ändert man einen, folgt der andere, damit das Fenster gültig bleibt; Ergebnis z. B. „Stichtag 22.07. in den Jahren N−9 bis N−5“ bzw. bei gleichem Wert „… im Jahr N−2“, `rilFristText`) oder „Wochen vor Sperrbeginn“, Kennzeichen „Platzhalter“ mit „Geprüft“; „Fällig ab“, „Nachhak-Abstand – Vorgabe“, „Anmeldebedarf – Vorschau“. Änderungen gelten sofort. Die frühere Adresse `#/baubetrieb/einstellungen` zeigt dieselbe Seite. |

Router: `src/bereiche/baubetrieb/lib/router.ts`; unbekannte Adressen führen auf
die Übersicht.

### 7.3 Workflows, Statuswechsel und Fristen

* `standardWorkflows()` in `src/bereiche/baubetrieb/domain/workflow.ts` liefert
  die Standard-Workflows „SKM“, „MKM“, „KM (n-2 & n-1)“ und „KKM
  (unterjährig)“ (Kurzbezeichnungen SKM, MKM, KM, KKM) mit festen Status-IDs. Jeder endet mit dem Status
  „Anmeldeleiche“ (Art `leiche`, ohne Terminfrist, einziger Nachfolger
  `LOESCHEN`), erreichbar aus „Entwurf“ und „Abgelehnt“. `STATUS_TON` in
  `src/bereiche/baubetrieb/components/common.tsx` zeigt ihn rot. Neu angelegt wird im ersten Status eines
  Workflows (`AnmeldungDialog` in
  `src/bereiche/baubetrieb/components/AnmeldungDialog.tsx`: ein Auswahlfeld
  „Phase und Maßnahmenart“, nach Phase gegliedert; je Eintrag Kurzbezeichnung
  und Art, etwa KKM · B(S));
  vorbelegt ist KKM (`NEUANLAGE_WORKFLOW`).
* Editor (`WorkflowEditor` in `src/bereiche/baubetrieb/components/WorkflowEditor.tsx`,
  Gestaltung in `src/bereiche/baubetrieb/components/workflowEditor.css`, Präfix
  `bb-wf-`): grafischer Vollbild-Editor wie im Planlaufmanagement (dort
  unverändert), über ein Portal an `document.body`, die Seite dahinter `inert`.
  Kopf: „Workflow bearbeiten“ bzw. „Neuer Workflow“, Name (Feld „Name des
  Workflows“), Kurzbezeichnung · Sperrzeitraum · Anmeldungen, Kennzahl mit der
  Zahl der Status, der Entscheidungen und der Abweichungen, „Rückgängig“/„Wiederholen“ (Strg+Z, Strg+Y bzw.
  Strg+Umschalt+Z; Tippen in einem Feld zählt als ein Schritt), „Übersicht“
  (schmal), „Status hinzufügen“ – ein `AufklappMenue` mit „Status“ („Ein Schritt
  im Ablauf mit Terminfrist und Zuständigkeit“) und „Entscheidung“ („Verzweigt
  je nach Antwort, z. B. Ja / Nein“); sein Titel nennt die Stelle: „Hinter „…““,
  „Vor „…“ im Standardverlauf“ bzw. „Am Ende des Standardverlaufs“ –, Schließen; Fuß:
  „Vollständig“ bzw. „… Hinweise“, Entscheidungen, Abweichungen und Übernahmen, „Abbrechen“
  (mit Änderungen „Änderungen verwerfen?“ – „Verwerfen“/„Weiter bearbeiten“),
  „Speichern“. Bei Standard-Workflows ein Hinweis über der Fläche
  („Mitgelieferter Standard-Workflow: …“).
* Gliederung in `src/bereiche/baubetrieb/domain/workflowGraph.ts` (`gliedern`):
  Standardverlauf vom ersten Status über den jeweils ersten Nachfolger; er endet
  (`VerlaufEnde`) mit einer Übernahme in einen anderen Workflow, „Eintrag
  löschen“, einer Schleife, am Ziel (Status der Art `genehmigt`) oder offen.
  Abweichungen per Breitensuche (mit `anker` im Standardverlauf), auch ab
  Status, in die andere Workflows übernehmen (`einstiege`); übrige unter
  „Nicht erreichbar – kein Nachfolger führt zu diesen Status“. Arbeitsfläche:
  Spalten „Standardverlauf“ (Startknoten „Neu angelegt“, Endknoten etwa
  „Genehmigt – Ziel des Workflows“, „Übernahme in …“, „Eintrag gelöscht“,
  „Schleife zurück zu …“, „Workflow endet hier“) und „Abweichungen“; Linien
  zwischen Karten als SVG aus gemessenen Positionen (orange Abweichung, lila
  Rücksprung); Übernahmen und „Eintrag löschen“ als Text auf der Karte
  (`fremdZielText`); bei Entscheidungen die Frage auf der Karte (sonst
  „Entscheidung“) und die Antworten (`Kante.text`) an Verbinder und Linien bzw.
  vor dem Text auf der Karte; Kennzeichen „Nachhaken“, „… Anmeldungen“,
  „Einstieg aus …“; „+“ zwischen Karten („Status hier einfügen“, `einfuegen`) – nach einem
  genehmigten Status am Ziel ohne „+“. Bis 820 px untereinander, Details als
  Blatt von unten; bis 1279 px Details als Schublade. Escape gilt zuerst dem
  offenen Menü „Status hinzufügen“ (das `AufklappMenue` schließt sich selbst,
  der Editor bleibt offen), dann Blatt bzw. Schublade, erst danach dem Editor.
* Entscheidungen (`Entscheidung` in `src/bereiche/baubetrieb/domain/types.ts`,
  `WorkflowStatus.entscheidung`: `frage` und `antworten` je Ziel eines
  Nachfolgers; vorbelegt „Ja“, „Nein“, dann „Antwort …“, `STANDARD_ANTWORTEN`,
  `antwortVorgabe`): Die Bearbeitungen in `workflowGraph.ts` (`einfuegen`,
  `entfernen`, `nachfolgerErsetzen`, `nachfolgerHinzufuegen`,
  `nachfolgerEntfernen`, `antwortSetzen`, `typSetzen`, `duplizieren`) führen
  die Antworten mit; `workflowKopie` und `nachfolgerBereinigen`
  (`src/bereiche/baubetrieb/domain/workflowPflege.ts`) ebenso. Die
  Standard-Workflows (`standardWorkflows`, `jaNein`) sehen Entscheidungen bei
  „Angemeldet“ („Genehmigt?“), „Mitwirkung BBK“ („Stimmt die BBK zu?“),
  „Zugestimmt“ im KKM („Fristgerecht angemeldet?“) und den Änderungen
  („Änderung genehmigt?“) vor.
* Statusdetails (Karte gewählt): „Karte … von …“ mit Vor/Zurück, „Status
  bearbeiten“ bzw. „Entscheidung bearbeiten“, Bezeichnung, „Typ“ („Status“ /
  „Entscheidung“, `typSetzen`), bei Entscheidungen „Frage“, Art (`STATUS_ART_LABEL`), „Zuständig“ (MIC, BBK,
  Projektleitung DB oder „– niemand –“), Terminfrist (`FRIST_TYP_LABEL`:
  „Keine Terminfrist“, „Frist laut Richtlinie“, „Nächster Stichtag (TT.MM.)“,
  „Nachhak-Termin nach Statuswechsel“; der Bezug einer Frist laut Richtlinie
  nach Phase gegliedert, `RIL_BEZUG_LABEL` und `RIL_BEZUG_PHASE`, Kurzform mit
  `fristRegelText`), „Termin dient zum Nachhaken“ (bei der Terminfrist
  „Nachhak-Termin nach Statuswechsel“ gesetzt und gesperrt, mit dem Zusatz
  „(bei einem Nachhak-Termin immer)“; der Wechsel auf diese Fristart setzt
  `nachhaken` mit), Bemerkung; „Wie geht es
  weiter?“ mit den Nachfolgern (Auswahl „Dieser Workflow“, „Übernahme in …“,
  „Eintrag löschen (endgültig)“; der erste mit „Standardverlauf“, die übrigen mit
  „Als Standardverlauf“, `alsStandard`) und „Nachfolger hinzufügen …“ – bei
  Entscheidungen je Antwort ein Textfeld mit „→ Weiter mit“ und „Antwort
  hinzufügen – führt zu …“;
  „Einstieg aus anderen Workflows“; bei belegten Status „Anmeldungen“;
  „Reihenfolge“ (`verschieben`; der erste ist der Startstatus), „Duplizieren“
  (`duplizieren`) und „Entfernen“ (`entfernen`: wer zum Status führte, führt zu
  dessen erstem Nachfolger; gesperrt bei Status mit Anmeldungen). Übersicht
  (ohne Auswahl): Kurzbezeichnung, Beschreibung, Sperrzeitraum (gesperrt,
  solange Anmeldungen im Workflow stehen), Maßnahmenarten, Kacheln, „Hinweise“
  (`pruefen`: fehlender Name, kein Status, keine Maßnahmenart, Status ohne
  Bezeichnung, Entscheidungen mit leerer Antwort und belegte entfallende Status
  sperren das Speichern; nicht erreichbare Status, unbekannte Nachfolger,
  Entscheidungen mit weniger als zwei Antworten und Anmeldeleichen ohne „Eintrag
  löschen“ sind nur Hinweise) und „So lesen Sie das Bild“. Speichern prüft
  zusätzlich `belegteEntfallendeStatus`; Nachfolger auf entfallene Status
  werden in allen Workflows entfernt. „Duplizieren“ eines Workflows
  (`workflowKopie`) hängt „(Kopie)“ an Name und Kurzbezeichnung.
* „Status ändern“ (`NachfolgerAuswahl` in
  `src/bereiche/baubetrieb/components/common.tsx`, Haken gestaltet in
  `src/bereiche/baubetrieb/components/baubetrieb.css`, Präfix `bb-`) ist ein
  Haken wie der Erledigt-Haken des Planlaufmanagements und bietet nur die
  Nachfolger des aktuellen Status an (`nachfolgerVon`): Mit einem Nachfolger
  wählt der Haken ihn direkt (Tooltip „Status ändern: …“), mit mehreren öffnet
  er ein Menü „Welcher Status folgt?“ – bei einer Entscheidung mit ihrer Frage
  als Titel (`nachfolgerFrage`) und den Antworten vor den Zielen, „… → …“
  (`nachfolgerText`, auch auf der Seite der Anmeldung, deren Zeile
  „Weiter mit:“ dann die Frage nennt) – („Eintrag löschen“ in Rot) – das
  gemeinsame `AufklappMenue` (`src/shared/menue.tsx`, Abschnitt 2.4: bleibt im
  Fenster, Tastatur, schließt mit Escape, Tab, Klick daneben oder Scrollen).
  Die Wahl öffnet den Dialog des Statuswechsels.
* Statuswechsel im Dialog `src/bereiche/baubetrieb/components/StatusWechselDialog.tsx`:
  Datum, Bemerkung (aus einer Entscheidung steht die Antwort samt Frage im
  Kopf des Dialogs und vor der Bemerkung im Statusverlauf), beim Eintritt in
  eine Änderungsabstimmung ÄAbst-Nr und
  AnnexVII; bei einem Wechsel in einen anderen Workflow (`istUebernahme`)
  Maßnahmenart und je Zeile Anmelde-ID, Titel und Sperrzeitraum, mit
  „Weitere Anmeldung“ zur Aufteilung (weitere Einträge erhalten `herkunftId`;
  ein leerer Titel übernimmt den des Eintrags).
  Der Wechsel in eine Anmeldeleiche ist ein gewöhnlicher Statuswechsel mit
  Hinweis („Die Anmeldung bleibt als Anmeldeleiche rot gekennzeichnet im
  Projekt stehen …“). Erst „Eintrag löschen“ (`LOESCHEN`) fragt „Anmeldeleiche
  löschen?“ (bzw. „Anmeldung löschen?“, wenn ein eigener Workflow das Löschen
  aus einem anderen Status erlaubt) und löscht den Eintrag samt Verlauf.
* Terminfrist (`terminfrist` in `src/bereiche/baubetrieb/domain/fristen.ts`):
  von Hand festgelegter Termin (`terminManuell`, gilt bis zum nächsten
  Wechsel), sonst nach der Fristregel des Status. Richtlinienfristen aus
  `rilFristen`; welche gilt, entscheidet `rilSchluesselFuer`: Ril_KM nimmt die
  Frist der `kmRunde`, wenn sie gesetzt ist (Rechenweg „Prozessphase 2. KP“
  bzw. „Prozessphase 3. KP“), sonst die
  N-2-Frist, solange sie am Tag des Statuswechsels nicht verstrichen ist,
  danach die N-1-Frist (`kmGrundFuerN1`; der Rechenweg nennt den Grund),
  Ril_KKM die Frist der Maßnahmenart, für die Arten SKM und MKM die von A. Die Vorbelegung `standardRilFristen()` in `seed.ts` ist als
  `platzhalter` gekennzeichnet. Ampel `ampelFuer` mit `vorlaufTage`.
* Fahrplanjahr: `fahrplanjahrBeginn`, `fahrplanjahrEnde`, `fahrplanjahrVon` –
  Ende am zweiten Samstag im Dezember. Ob ein Workflow den Sperrzeitraum als
  ganzes Fahrplanjahr führt, entscheidet `ganzesFahrplanjahr`.
* Anmeldebedarf (`anmeldebedarf`, `faelligerBedarf`): je betroffenem
  Fahrplanjahr (`Projekt.fahrplanjahre`) und je SKM, MKM, KM N-2, KM N-1 die
  Frist (bei Wochen vor Sperrbeginn gerechnet ab Beginn des Fahrplanjahres) und der Zustand `abgedeckt`
  (Einträge im KM oder KKM decken beide KM-Fristen ab, bei mehreren zählt der
  frühere Workflow; Anmeldungen in einer Anmeldeleiche zählen nicht,
  `istLeiche`),
  `faellig`, `kuenftig`, `verstrichen` oder `offen` (bei einem
  Stichtag mit Fenster – SKM, MKM – der nächste ab heute, sonst der letzte).
  Angezeigt wird er unter „Anmeldebedarf aus den Projekten“ in Übersicht und
  Terminen.
* Erstanmeldung (`erstanmeldungAusstehend`, `ausstehendeErstanmeldungen`):
  Projekte, die keine Anmeldung außer Anmeldeleichen haben; Phase und Frist
  liefert `ersteAnmeldung` allein aus dem ersten betroffenen Fahrplanjahr –
  der nächste noch offene Termin laut Richtlinie ab heute in der Folge SKM,
  MKM, KM N-2, KM N-1, unterjährig (`ERSTE_PHASEN`; Maßnahmenart A,
  Sperrpause ab Beginn des Fahrplanjahres; Stichtage mit Fenster mit ihrem
  nächsten offenen; bei gleichem Datum die frühere Phase); ist keiner mehr
  offen, der unterjährige (überfällig); ohne Fahrplanjahre keine. Termine und
  Übersicht nennen die Phase vor „noch keine Anmeldung im Projekt“ bzw. vor
  dem Projektnamen (`ErstanmeldungEintrag.phase`). Die Seitenleiste zählt überfällige Erstanmeldungen
  bei „Termine & Nachhaken“ mit, ebenso die Kacheln „Terminfristen überfällig“
  und „Demnächst fällig“ der Übersicht.
* Nachhaken: Ob der Termin eines Status zum Nachhaken dient, sagt
  `dientZumNachhaken` (`src/bereiche/baubetrieb/domain/workflow.ts`): wenn der
  Status so gekennzeichnet ist (`nachhaken`) – und immer, wenn seine Terminfrist
  ein Nachhak-Termin ist (`frist.typ === 'nachhaken'`). Danach richten sich das
  Kennzeichen „Nachhaken“ im Workflow-Editor und `nachhaken` der berechneten
  Frist (`src/bereiche/baubetrieb/domain/fristen.ts`). `nachgehakt` im Store
  (`src/bereiche/baubetrieb/store/store.tsx`) schreibt in den Statusverlauf die
  Notiz, ohne sie „Nachgehakt“, bei neuem Termin gefolgt von „neuer Termin …“
  mit dem Datum als TT.MM.JJJJ (`formatDate`).
* Ril_KKM in Wochen vor Sperrbeginn fällt auf den Mittwoch an oder vor
  diesem Datum (`rilDatum` mit `stichtagMittwoch`); der Rechenweg nennt
  „(Stichtag Mittwoch)“.
* Stichtag mit Fenster (`RilFrist.jahreVorherAb` > `jahreVorher`,
  `hatFenster`; Vorgabe in `standardRilFristen`, `src/bereiche/baubetrieb/domain/seed.ts`:
  SKM 22.07. in den Jahren N−9 bis N−5, MKM 17.02. in N−4 bis N−3, beide
  geprüft): `stichtageImFenster` liefert die Stichtage aufsteigend,
  `rilDatum` mit Bezugstag `ab` den ersten an oder nach ihm, sind alle
  verstrichen, den letzten. Die Terminfrist einer Anmeldung (`terminfrist`)
  nimmt als Bezugstag den Statuswechsel (`statusSeit`) – Rechenweg „… – der
  nächste ab dem Statuswechsel am …“ bzw. „… – der letzte, beim
  Statuswechsel am … schon verstrichen“.
* `phaseNachFahrplanjahr` (`src/bereiche/baubetrieb/domain/fristen.ts`): In
  welche Phase ein Fahrplanjahr von heute aus gehört – SKM oder MKM nach dem
  nächsten noch offenen Stichtag im jeweiligen Fenster; liegen beide offen,
  der frühere (am selben Tag SKM); ist keiner offen, `null` (KM bzw.
  unterjährig). Grundlage der Vorgabe im Import aus PzE (7.5).

### 7.4 Übergreifende Bedienelemente

* Seitenleiste: Übersicht, „Termine & Nachhaken“ (mit der Zahl überfälliger
  Fristen – ohne archivierte Projekte), Projekte, „Excel-Import“ und die aufklappbare Gruppe „Einstellungen“ mit
  „Workflows“ und „Fristen“ (wie im Planlaufmanagement; aufgeklappt, sobald
  eine der beiden Seiten offen ist), darunter die markierten Projekte (Projektnummer über dem Namen, wie im Planlaufmanagement); unten „Angemeldet als“ (gemeinsam für alle Bereiche, Abschnitt 10;
  `einstellungen.bearbeiter` spiegelt den Namen),
  „Sicherung“, „Einspielen“, „Zurücksetzen“ und „Bereich wechseln“.
* Sicherung (`exportiereDaten`) lädt `baubetrieb-sicherung-<Datum>.json` mit
  `"bereich": "baubetrieb"` und dem Archivstand der Projekte (`archiviert`, `archivFuerSicherung`
  in `src/gemeinsam/register.ts`; Datum nach Ortszeit, `today()` aus
  `src/shared/dates.ts`). Einspielen
  (`src/bereiche/baubetrieb/components/Sicherung.tsx`) fragt „Sicherung
  einspielen?“ – mit „Der gesamte jetzige Bestand der Baubetriebsplanung in
  diesem Browser wird ersetzt. Die anderen Bereiche bleiben unberührt.“ (führt auch ein anderer
  Bereich ein Projekt der Sicherung, statt des zweiten Satzes „„…“ wird auch in … geführt:
  Projektnummer, G-Nummer und Projektname bleiben, wie sie jetzt sind.“, `useGeteiltHinweis`, 9.3) –,
  bietet „Aktuellen Stand sichern“ (Titel „Den jetzigen Bestand vorher als
  JSON sichern“) und übernimmt „Angemeldet
  als“ – dann für alle Bereiche – nur mit dem Haken „Auch
  „Angemeldet als“ aus der Sicherung übernehmen – gilt dann in
  allen Bereichen“. Nach einem Lade- oder Fassungsfehler heißt der erste Knopf
  „Gespeicherten Stand herunterladen“ (Titel „Gespeicherten Stand unverändert
  herunterladen“, `rohdatenHerunterladen`; ohne gespeicherten Stand „Es ist
  kein gespeicherter Stand vorhanden, der sich herunterladen ließe.“). Nach
  einem Ladefehler warnt der Dialog „Der gespeicherte Stand ließ sich nicht
  laden. Das Einspielen ersetzt ihn; eine unveränderte Kopie bleibt im Browser,
  solange der Speicher reicht. Wer ihn noch braucht, lädt ihn vorher mit
  „Gespeicherten Stand herunterladen“ herunter.“ und legt vor dem Ersetzen mit
  `rohkopieVorEinspielen` (`src/bereiche/baubetrieb/store/storage.ts`) die
  Rohkopie `baubetrieb-planung.data.v1.vor-einspielen-<Zeitpunkt>` an. Passt
  sie nicht in den Speicher, ersetzt er nichts und meldet „Für eine Kopie des
  gespeicherten Stands reicht der Speicher des Browsers nicht. Wer ihn noch
  braucht, lädt ihn jetzt mit „Gespeicherten Stand herunterladen“ herunter;
  „Ohne Kopie einspielen“ ersetzt ihn endgültig.“; erst „Ohne Kopie
  einspielen“ ersetzt den Stand. Bei einem Stand aus einer neueren Fassung ist
  „Einspielen“ auch im Dialog gesperrt: „Gespeichert ist ein Stand aus einer
  neueren Fassung von KaPlan. Damit er nicht überschrieben wird, lässt sich
  hier nichts einspielen – bitte zuerst die Seite neu laden.“
* Excel (`monitorExportieren` in `src/bereiche/baubetrieb/domain/export.ts`):
  Blätter „Anmeldungen“ (mit den Spalten „Workflow“, „Status“ und „Anmelder“) und
  „Projekte“, Terminfristen bei überfälligen Anmeldungen rot, bei fälligen
  orange hinterlegt.

### 7.5 Excel-Import (BBPNeo, PzE)

* Seite `BbpImport` in `src/bereiche/baubetrieb/pages/BbpImport.tsx`, Route
  `{ view: 'import' }` (`#/baubetrieb/import`, `src/bereiche/baubetrieb/lib/router.ts`),
  Menüpunkt „Excel-Import“ (Symbol `importieren`) zwischen „Projekte“ und
  „Einstellungen“ in `src/bereiche/baubetrieb/App.tsx`; Kopfzeile „Excel-Import“
  mit „Anmeldungen aus BBPNeo und PzE“. Zwei Kacheln in `.grid.grid-2`:
* Kachel „Import aus BBPNeo“ („Anmeldungen im KM und KKM aus BBPNeo“) mit Ablagefläche
  „Export des vorkonfigurierten BBPNeo-Berichts „Export Anmeldungen (Excel) (OS)“
  hierher ziehen“ (`.drop-zone` mit `alsKnopf`,
  Dateien `.xlsx`, `.csv`, `.txt`, gelesen mit `tabelleLesen` aus
  `src/shared/xlsxLesen.ts`). Als Export gilt ein Blatt mit den Überschriften
  „Anmeldung::ID“, „Anmeldung::Fachstatus-ID“ und „Anmeldung::Prozessphase“
  (`istBbpBlatt`); bei mehreren solchen Blättern die Auswahl „Tabellenblatt“.
* Kachel „Import aus PzE“ („Anmeldungen im SKM und MKM aus PzE“; `usePzeImport`
  in `src/bereiche/baubetrieb/pages/PzeImport.tsx` liefert Kachel, Vorschau und
  Ergebnismeldung) mit Ablagefläche „Export der „Vorhaben Übersicht“ aus PzE
  hierher ziehen“ (`.drop-zone` mit `alsKnopf`, Dateien `.xlsx`, `.csv`, `.txt`).
  Als Vorhaben-Übersicht gilt ein Blatt mit den Überschriften „Bezeichnung“,
  „Enthaltene Fahrplanjahre“ und „Enthaltene Projekte“ (`istPzeBlatt`,
  `PZE_PFLICHT`); bei mehreren solchen Blättern die Auswahl „Tabellenblatt“.
  Landet eine Datei in der falschen Kachel, erkennt die Kachel die andere Art
  (`istPzeBlatt` bzw. `istBbpBlatt`) und nennt die richtige (7.6).
* Reine Funktionen in `src/bereiche/baubetrieb/domain/bbpImport.ts`:
  `BBP_SPALTEN` (Feld, Lage im Export „Anmeldung (OS)“ – A, F, G, L, P, Q, AC,
  AG, AH, AJ – und Überschriften, über `spaltenZuordnen`); `bbpLesen` fasst
  die Zeilen je Anmelde-ID zusammen (`anmeldeIdSchluessel`: „Anmeldung-131437“
  = „131437“; frühester Beginn, spätestes Ende über `datumLesen`, ohne
  Uhrzeit; sonst die erste Angabe) und überspringt „Vorlage“ (`istVorlage`),
  andere Prozessphasen als „2. KP“, „3. KP“ und „KKM“ (`prozessphaseLesen`:
  KM N-2, KM N-1, KKM) sowie Zeilen ohne Anmelde-ID; fehlende übrige Spalten
  nennt `fehlend`. `massnahmenartLesen` ordnet die Maßnahmenart zu („B (S)“ →
  B(S)).
* `bbpPlanen` rechnet die Vorschau: je Anmeldung `neu`, `aktualisiert`,
  `unveraendert` oder `uebersprungen` (Status ohne Zuordnung, kein Projekt
  gewählt), die Statusliste der Datei (`statusZiel`, auch bei abweichender
  Groß-/Kleinschreibung) und die Projektgruppen nach Projektnummer
  (`projektGruppen`: Zellen „Projektnummern“, die eine gemeinsame Nummer
  verbindet, bilden eine Gruppe – ihr Schlüssel ist der der ersten Zelle, ihre
  Projektnummer nennt alle Nummern; verbindet eine Zelle zwei verschiedene
  Projekte des Bestands, bleibt jede Zelle für sich; Treffer
  über die G-Nummer (`Projekt.dbGNummer`), ohne „G“, Punkte und Leerzeichen verglichen; Vorgabe:
  Treffer, sonst mit Projektnummer `NEUES_PROJEKT` mit Bezeichnung aus dem
  Anfang des Titels, ohne Nummer `KEIN_PROJEKT`). Vorhandene Anmeldungen
  derselben ID (`aktualisieren`): erst `statusUebernehmen` (Statuswechsel mit
  Datum des Imports, Text „Import BBPNeo (Status in BBPNeo: …)“, Vorstand zum
  Zurücknehmen; auch ohne Nachfolger-Beziehung), dann die Merkmale
  (`merkmaleUebernehmen` – leere Angaben der Datei überschreiben nichts) mit
  `geaendertAm`. Neue Anmeldungen beginnen im zugeordneten Status mit dem
  Verlaufseintrag „Aus BBPNeo importiert (Status in BBPNeo: …)“, neue Projekte
  tragen die Bemerkung „Beim Import aus BBPNeo angelegt.“.
* `bbpImportAnwenden` plant im `mutate()` gegen den aktuellen Bestand neu und
  wendet an; Kennungen vergibt der Store vorab (`bbpIdBedarf`, `BbpIds`). Die
  Zuordnung der Status der Datei wird in `einstellungen.bbpStatus` gemerkt.
* Oberfläche: Kennzahlen „… neu“, „… aktualisiert“ (mit „davon … mit neuem
  Status“), „… unverändert“, „… übersprungen“; Abschnitte „Status zuordnen“
  („Die Zuordnung gilt auch für den nächsten Import.“, Auswahl je Status mit
  „– nicht importieren –“), „Projekte“ (nur mit neuen Anmeldungen; Auswahl
  „– nicht importieren –“, „+ Neues Projekt anlegen“, „Vorhandene Projekte“,
  dazu die Bezeichnung des neuen Projekts) und „Anmeldungen“ (Anmeldung mit
  Phase und Titel, Sperrzeitraum „aus … Zeilen“, Status in BBPNeo → KaPlan,
  Ergebnis); darunter aufklappbar „Übersprungen: …“ – alles in der Karte
  „Vorschau – Import aus BBPNeo“ (Untertitel „Blatt „…““) mit „Verwerfen“ (leert die Seite) und
  „Importieren“ oben und unten. „Importieren“ ist gesperrt, solange nichts neu
  oder zu aktualisieren ist; danach die Meldung „Import aus BBPNeo: …“ (7.6),
  die auch über der Seite stehen bleibt (mit „Zu den Projekten“), und die Seite
  ist für die nächste Datei leer.
* Import aus PzE – reine Funktionen in
  `src/bereiche/baubetrieb/domain/pzeImport.ts`: `PZE_SPALTEN` (Lage im Export
  A–G und Überschriften: „Bezeichnung“, „Erstellt von“, „Erstellt am“, „Anzahl
  enthaltene tVEn“, „Enthaltene Fahrplanjahre“, „Enthaltene Projekte“,
  „Enthaltene Streckennummern“); `pzeLesen` liest je Zeile ein Vorhaben
  (Fahrplanjahre über `fahrplanjahreLesen`, „Erstellt am“ über `datumLesen`)
  und überspringt Zeilen „ohne Bezeichnung“ und „ohne Fahrplanjahr“.
  `pzePlanen` bildet je Vorhaben und Fahrplanjahr einen Posten (`PzePosten`;
  doppelt in der Datei – übersprungen): „vorhanden“, wenn eine Anmeldung mit
  derselben Bezeichnung (`vorhaben` oder `anmeldeId`) und demselben
  Fahrplanjahr besteht – sie bleibt unverändert –, sonst „neu“. Workflow:
  `vorgabeWorkflow` – der Standard-Workflow der Phase aus
  `phaseNachFahrplanjahr` am Tag des Imports (SKM oder MKM); ist für das
  Fahrplanjahr kein Stichtag mehr offen, wird der Posten übersprungen
  (`ZU_SPAET`: „zu spät für SKM und MKM – gehört ins KM bzw. unterjährig“);
  zur Wahl stehen die startbaren Workflows mit
  ganzem Fahrplanjahr (`pzeWorkflows`); die Anmeldung beginnt in deren erstem
  Status. Ersteller: relevant laut Wahl im Dialog, sonst laut
  `einstellungen.pzeErsteller`, sonst nicht (`unbekannt` – Kennzeichen „neu“);
  Vorhaben nicht relevanter Ersteller werden nicht importiert. Projektgruppen
  je „Enthaltene Projekte“ (ganze Zelle): Treffer über
  `einstellungen.pzeProjekte` („zugeordnet“), sonst über den gleichen Namen
  („passt zu“), sonst „+ Neues Projekt anlegen“ mit dem Namen aus PzE; ohne
  Angabe „– nicht importieren –“. `ergaenzt` nennt die Fahrplanjahre, die einem
  gewählten vorhandenen Projekt fehlen.
* `pzeImportAnwenden` (im `mutate()`, Kennungen vorab über `pzeIdBedarf`,
  `pzeImportieren` im Store) legt neue Projekte an (Fahrplanjahre der Gruppe, Bemerkung „Beim
  Import aus PzE angelegt.“, `markiert: false`), ergänzt vorhandenen fehlende Fahrplanjahre und
  legt die Anmeldungen an: `vorhaben` = Bezeichnung, `anmeldeId` leer,
  `anmelder` = „Erstellt von“, ganzes Fahrplanjahr, Bemerkung `pzeBemerkung`
  („PzE: … tVEn (Fahrplanjahre …) · Strecken …“), Verlaufseintrag
  `pzeVerlaufText` („Aus PzE importiert (erstellt am … von …)“). Gemerkt werden
  die Wahl aller Ersteller der Datei (`pzeErsteller`) und die Projektzuordnung
  (`pzeProjekte`).
* Oberfläche: Kennzahlen „… Vorhaben“ und „… Anmeldungen“ mit „(je Fahrplanjahr eine)“,
  „… neu“, „… vorhanden“, „… übersprungen“ und „… von nicht relevanten
  Erstellern“; Abschnitte „Relevante Ersteller“ (Kästchen je Ersteller mit
  „… Vorhaben“, „Alle“, „Keinen“; ohne Auswahl „Noch kein Ersteller angehakt –
  es wird nichts importiert.“), „Projekte“ („Projekt in PzE“, „Projekt in
  KaPlan“ wie beim BBPNeo-Import, dazu „Fahrplanjahre ergänzen: …“) und
  „Anmeldungen“ (Vorhaben mit Ersteller und Projekt, Fahrplanjahr, Workflow zur
  Wahl samt erstem Status, Ergebnis); darunter aufklappbar „Übersprungen: …“ –
  in der Karte „Vorschau – Import aus PzE“ mit „Verwerfen“ und „Importieren“
  oben und unten. „Importieren“ ist gesperrt, solange nichts neu ist und keinem
  Projekt Fahrplanjahre hinzukommen; danach die Meldung „Import aus PzE: …“
  (7.6) über der Seite (mit „Zu den Projekten“).

### 7.6 Meldungen

| Meldung | Fundstelle | Ursache |
| --- | --- | --- |
| „Bitte eine Bezeichnung angeben.“ | `src/bereiche/baubetrieb/pages/Projekte.tsx` | Projekt ohne Bezeichnung. |
| „Bitte einen Workflow wählen.“ | `src/bereiche/baubetrieb/components/AnmeldungDialog.tsx` | Neuanlage ohne Workflow mit Status. |
| „Das Ende des Sperrzeitraums liegt vor dem Beginn.“ | `src/bereiche/baubetrieb/components/AnmeldungDialog.tsx` | Sperrzeitraum einer Anmeldung verkehrt. |
| „Bitte das Fahrplanjahr wählen.“ | `src/bereiche/baubetrieb/components/AnmeldungDialog.tsx` | Eintrag in einem Workflow mit ganzem Fahrplanjahr ohne Fahrplanjahr. |
| „Ohne Beginn des Sperrzeitraums lässt sich die Terminfrist nach Richtlinie nicht berechnen.“ | `src/bereiche/baubetrieb/components/AnmeldungDialog.tsx` | Hinweis bei tagesscharfen Anmeldungen ohne Beginn des Sperrzeitraums. |
| „Die Datei enthält keinen Export der Anmeldungen aus BBPNeo – erwartet werden die Spalten „Anmeldung::ID“, „Anmeldung::Fachstatus-ID“ und „Anmeldung::Prozessphase“.“ | `src/bereiche/baubetrieb/pages/BbpImport.tsx` | Kein Blatt der Datei ist ein Export der Anmeldungen. |
| „… Erwartet wird der Export des BBPNeo-Berichts „Export Anmeldungen (Excel) (OS)“ (.xlsx).“ | `src/bereiche/baubetrieb/pages/BbpImport.tsx` | Datei nicht lesbar (Meldung von `tabelleLesen` davor). |
| „Die Datei enthält keine Spalte für … – diese Angaben bleiben bei neuen Anmeldungen leer und bei vorhandenen unverändert.“ | `src/bereiche/baubetrieb/pages/BbpImport.tsx` | Hinweis: Spalten außer Anmelde-ID, Status und Prozessphase fehlen. |
| „Die Datei ist eine Vorhaben-Übersicht aus PzE – bitte in die Kachel „Import aus PzE“ ziehen.“ | `src/bereiche/baubetrieb/pages/BbpImport.tsx` | Vorhaben-Übersicht aus PzE in der Kachel „Import aus BBPNeo“. |
| „Die Datei ist ein Export der Anmeldungen aus BBPNeo – bitte in die Kachel „Import aus BBPNeo“ ziehen.“ | `src/bereiche/baubetrieb/pages/PzeImport.tsx` | Export aus BBPNeo in der Kachel „Import aus PzE“. |
| „Die Datei enthält keine Vorhaben-Übersicht aus PzE – erwartet werden die Spalten „Bezeichnung“, „Enthaltene Fahrplanjahre“, „Enthaltene Projekte“.“ | `src/bereiche/baubetrieb/pages/PzeImport.tsx` | Kein Blatt der Datei ist eine Vorhaben-Übersicht. |
| „… Erwartet wird der Export der „Vorhaben Übersicht“ aus PzE (.xlsx).“ | `src/bereiche/baubetrieb/pages/PzeImport.tsx` | Datei nicht lesbar (Meldung von `tabelleLesen` davor). |
| „Import aus PzE: …“ | `src/bereiche/baubetrieb/pages/PzeImport.tsx` | Kein Fehler: Ergebnis des Imports – „… neu“, „… schon vorhanden“, „… übersprungen“, „neues Projekt“ bzw. „neue Projekte“, „Fahrplanjahre in … ergänzt“, nur die Teile, die vorkommen. |
| „Import aus BBPNeo: …“ | `src/bereiche/baubetrieb/pages/BbpImport.tsx` | Kein Fehler: Ergebnis des Imports, durch Kommas getrennt nur die Teile, die vorkommen – „… neu“, „… aktualisiert“ (dazu „… mit neuem Status“), „… unverändert“, „… übersprungen“, „neues Projekt“ bzw. „neue Projekte“. |
| „Bitte das Datum des Statuswechsels angeben.“ | `src/bereiche/baubetrieb/components/StatusWechselDialog.tsx` | Datum geleert. |
| „Bitte einen Termin angeben.“ | `src/bereiche/baubetrieb/components/TerminDialoge.tsx` | „Termin festlegen“: Datum leer und kein von Hand gesetzter Termin, der aufzuheben wäre. |
| „Terminfrist wird wieder berechnet.“ | `src/bereiche/baubetrieb/components/TerminDialoge.tsx` | Kein Fehler: „Wieder berechnen“ bzw. „Festlegen“ mit geleertem Datum hebt den von Hand gesetzten Termin auf. |
| „Bitte je Eintrag das Fahrplanjahr wählen.“ | `src/bereiche/baubetrieb/components/StatusWechselDialog.tsx` | Übernahme in einen Workflow mit ganzem Fahrplanjahr ohne Fahrplanjahr. |
| „Das Ende eines Sperrzeitraums liegt vor dem Beginn.“ | `src/bereiche/baubetrieb/components/StatusWechselDialog.tsx` | Übernahme mit verkehrtem Sperrzeitraum. |
| „Anmeldeleiche gelöscht.“ / „Anmeldung gelöscht.“ | `src/bereiche/baubetrieb/components/StatusWechselDialog.tsx` | Kein Fehler: „Eintrag löschen“ aus der Anmeldeleiche bzw. aus einem anderen Status. |
| „Bitte einen Namen angeben.“ | `src/bereiche/baubetrieb/components/WorkflowEditor.tsx` | Workflow-Editor: Speichern ohne Namen. |
| „Der Workflow braucht mindestens einen Status.“ / „Status … hat keine Bezeichnung.“ / „Bitte mindestens eine Maßnahmenart wählen.“ | `src/bereiche/baubetrieb/domain/workflowGraph.ts` | Sperrende Hinweise (`pruefen`); „Speichern“ meldet den ersten und wählt den Status bzw. die Übersicht. |
| „Bei der Entscheidung „…“ fehlt der Text einer Antwort.“ | `src/bereiche/baubetrieb/domain/workflowGraph.ts` | Sperrender Hinweis. |
| „Die Entscheidung „…“ hat …“ („keine Antwort“ bzw. „nur eine Antwort“, „– sie braucht mindestens zwei.“) | `src/bereiche/baubetrieb/domain/workflowGraph.ts` | Hinweis ohne Sperre. |
| „„…“ wird nie erreicht – kein Nachfolger führt dorthin.“ / „„…“ hat einen Nachfolger, den es nicht mehr gibt – er entfällt beim Speichern.“ / „Aus der Anmeldeleiche „…“ führt kein „Eintrag löschen“.“ | `src/bereiche/baubetrieb/domain/workflowGraph.ts` | Hinweise ohne Sperre. |
| „„…“ kann nicht entfallen – darin stehen noch Anmeldungen.“ | `src/bereiche/baubetrieb/components/WorkflowEditor.tsx` | Sperrender Hinweis: Beim Speichern entfiele ein Status, in dem noch Anmeldungen stehen. |
| „Der Status lässt sich nicht entfernen – darin …“ („steht noch eine Anmeldung“ bzw. „stehen noch … Anmeldungen“) | `src/bereiche/baubetrieb/components/WorkflowEditor.tsx` | „Entfernen“ bei einem belegten Status (der Knopf ist dann ohnehin gesperrt). |
| „Status entfernt – „Rückgängig“ holt ihn zurück.“ | `src/bereiche/baubetrieb/components/WorkflowEditor.tsx` | Kein Fehler. |
| „Der Sperrzeitraum lässt sich nicht umstellen, solange Anmeldungen in diesem Workflow stehen.“ | `src/bereiche/baubetrieb/components/WorkflowEditor.tsx` | Schutz beim Speichern; das Auswahlfeld ist in diesem Fall ohnehin gesperrt. |
| „Die Datei ist keine gültige JSON-Datei.“ | `src/bereiche/baubetrieb/store/storage.ts` | Einspielen einer Datei, die kein JSON ist. |
| „Die Datei ist eine Sicherung des Planlaufmanagements – bitte dort einspielen.“ | `src/bereiche/baubetrieb/store/storage.ts` | Das JSON enthält `projects`. |
| „Die Datei ist eine Sicherung der Projektsteuerung – bitte dort einspielen.“ | `src/bereiche/baubetrieb/store/storage.ts` | Kennzeichen `"bereich": "projektsteuerung"`. |
| „Die Datei ist keine Sicherung der Baubetriebsplanung.“ | `src/bereiche/baubetrieb/store/storage.ts` | Kennzeichen `bereich` fehlt oder Listen fehlen. |
| „Die Sicherung stammt aus einer neueren Fassung von KaPlan. Bitte die Seite neu laden (Strg+Umschalt+R) und erneut einspielen.“ | `src/bereiche/baubetrieb/store/storage.ts` | `version` größer als `DATEN_VERSION`. |
| „Die Sicherung konnte nicht gelesen werden.“ | `src/bereiche/baubetrieb/store/storage.ts` | `migriere` scheitert an der Datei (etwa Felder falscher Art). |
| Seite „Nicht gefunden“ | `src/bereiche/baubetrieb/App.tsx` | Adresse nennt ein Projekt oder eine Anmeldung, die es nicht (mehr) gibt – etwa nach „Eintrag löschen“. |

## 8. Bereich Projektsteuerung

Erster Entwurf für die externe Projektsteuerung: je Projekt die
Projektbeteiligtenliste und die Besprechungsprotokolle. Einstiegspunkt ist `src/bereiche/projektsteuerung/index.tsx`, Rahmen und Seitenleiste stehen in
`src/bereiche/projektsteuerung/App.tsx`, die Gestaltung in `src/bereiche/projektsteuerung/projektsteuerung.css` (Klassen mit dem
Präfix `ps-`, Farben aus den Design-Tokens). Der Bereich greift nicht auf die
anderen Bereiche zu; Projekte und Projektbeteiligte teilt er über das
Projektregister (Abschnitt 9). Die Protokolle bilden das eigenständige Protokoll-Tool
(HTML-Datei) nach; dessen Dateien lassen sich übernehmen (`ausProtokollTool`
in `src/bereiche/projektsteuerung/domain/protokoll.ts`).

### 8.1 Datenmodell und Speicherung

* `src/bereiche/projektsteuerung/domain/types.ts`: `Projekt` (mit `logos`; `null` steht für
  `STANDARD_LOGOS` aus `src/bereiche/projektsteuerung/domain/seed.ts`), `Funktion` (projektübergreifend,
  mit `gewerk`; `null` = übergreifend, Seite `UEBERGREIFEND`; volle Bezeichnung
  `funktionsName`, etwa „Fachplanung LST“), Liste `gewerke`,
  `Beteiligter` (Person der Projektbeteiligtenliste mit `funktionId`),
  `Protokoll` mit `reiheId`, `teilnehmer` (`Teilnehmer` mit `beteiligterId`)
  und `tops` (`Top` mit `eintraege`, `entfaellt` für einen gestrichenen und
  `vorEntfaellt` für einen im Vorprotokoll gestrichenen Punkt; `Eintrag` vom
  Typ `I`, `F` oder `A`, `EINTRAG_TYP_LABEL`, mit `zeilen` – `Zeile` mit
  `herkunft` (Nummer des Ursprungsprotokolls, `null` = neu), `typ` (eigene
  Art einer Ergänzung mit `wer`, `termin` und `status`; `null` = läuft unter
  dem Ursprung mit), `entfaellt` und `vor` (`ZeileVorstand`) –; `vor`
  (`EintragVorstand`) hält den Stand im Vorprotokoll, `uebernommenIn` das
  Folgeprotokoll eines weitergeführten Eintrags mit Aufgaben, `entfaellt`
  einen gestrichenen Eintrag) sowie `reihenLogos` – Logos je Protokollreihe
  (Schlüssel `reiheId`; fehlt eine Reihe, gelten die des Projekts, `logosFuer`
  in `src/bereiche/projektsteuerung/domain/seed.ts`) und `todos` – die eigene To-Do-Liste (`Todo` mit
  `text`, `notiz`, `wichtig`, `herkunft` – aus einem Protokoll übernommen: `protokollId`, `quelleId`
  (Eintrag oder Zeile), `fundstelle`; sonst `null` –, `projektId` – `null` = ohne Projekt –,
  `termin`, `status`, `erledigtAm`, `angelegt`; die Reihenfolge im Feld ist die der Liste; Hilfen in
  `src/bereiche/projektsteuerung/domain/todos.ts`) und `todoKarten` – Reihenfolge und leer entfernte
  Projektkarten der To-Do-Liste (`TodoKarten`: `reihenfolge` – Schlüssel sind Projektkennungen
  oder `'ohne'`, `KARTE_OHNE` –, `ausgeblendet` – gilt nur, solange die Karte keine Aufgabe zeigt;
  ein `'ohne'` darin verwirft `aufbereiten()`). Teilnahmestatus in
  `TEILNAHME` (anwesend, entschuldigt, abwesend, nur Verteiler).
* Schlüssel `projektsteuerung.data.v1` im `localStorage`
  (`src/bereiche/projektsteuerung/store/storage.ts`), `DATEN_VERSION = 10`. `aufbereiten()` ergänzt
  fehlende Felder (`entfaellt` als false, `typ` einer Zeile als `null`,
  `reihenLogos` leer und nur für vorhandene Reihen, `todos` leer, `wichtig` als false,
  `herkunft` als `null`, `todoKarten` leer und nur mit vorhandenen Projekten; ein Verweis
  einer Aufgabe auf ein Projekt, das es nicht mehr gibt, entfällt) und die
  Gewerke der Funktionen in `gewerke`. `migriere()` hebt Fassung 1 (ohne
  Gewerke) an: Sie erhält `STANDARD_GEWERKE`, ihre Funktionen gelten als
  übergreifend; Fassung 2 kannte keine gestrichenen Einträge. Bis Fassung 3
  bestand ein Eintrag aus Text, Ergänzung und Fundstelle: `zeilenAusAltform`
  (`src/bereiche/projektsteuerung/domain/protokoll.ts`) macht den Text zu einer Zeile aus dem
  Protokoll der Fundstelle, die Ergänzung zu einer neuen Zeile. Bis Fassung 4
  führte jedes Projekt eine Liste offener Punkte (LOP); sie entfällt beim
  Laden samt den Verweisen der Aufgaben. Bis Fassung 7 kannte die To-Do-Liste weder `wichtig`
  noch `herkunft`; `aufbereiten()` trägt beides nach. Bis Fassung 8 trugen die Funktionen keine
  Art (`Funktion.art`, Kennung aus `FUNKTIONS_ARTEN` in `src/gemeinsam/funktionskatalog.ts`):
  `ausFassung8` (`store/storage.ts`) gibt früheren Bezeichnungen die des Katalogs
  (`FUNKTIONS_UMBENENNUNGEN`; gibt es die neue Bezeichnung im selben Gewerk schon, gehen die
  Personen an diese Funktion, die umbenannte entfällt), setzt die Art (`artVon`), ergänzt die
  Funktionen und Gewerke des Katalogs – entfernt wird nichts, Kürzel, Farbe und Beschreibung
  vorhandener Funktionen bleiben – und zieht mit `teilnehmerNachziehen` die Angaben der
  Teilnehmenden in den Protokollen nach. Ohne gespeicherten Bestand lädt `seedDaten()`
  (`src/bereiche/projektsteuerung/domain/seed.ts`) die Gewerke (`STANDARD_GEWERKE`: die des
  Funktionskatalogs – EEA, KIB, LST, OB, OLA, PT1, PT2, TK, VA), die Standard-Funktionen
  (`STANDARD_FUNKTIONEN`: die 141 Funktionen des Katalogs) und zwei
  Projekte mit Projektbeteiligten und zwei Protokollen einer Reihe, darunter
  Aufgaben der Projektsteuerin „Lena Roth“ – als eigene vorgewählt („In die To-Do-Liste
  übernehmen“) sind sie, wenn unter „Angemeldet als“ dieser Name steht (`einstellungen.bearbeiter` aus
  den Demodaten ist nur ein Spiegel der gemeinsamen Anmeldung und wird von
  `useBenutzerAbgleich` sofort ersetzt). Termine relativ zum heutigen Tag.
* Ladezustand, Rohkopie, Speicherzustand, Hinweisleisten und Nachladen aus
  anderen Fenstern wie in der Baubetriebsplanung (7.1): `ladeDaten` liefert
  `LadeZustand` (`'ladefehler'` auch ohne `projekte`), Rohkopien
  `projektsteuerung.data.v1.vor-fassung-<n>` und – vor dem Einspielen über
  einen unlesbaren Stand – `projektsteuerung.data.v1.vor-einspielen-<Zeitpunkt>`
  (8.5), `speichereDaten` liefert `SpeicherZustand` und räumt bei vollem
  Speicher wie dort (`nachRaeumenSpeichern`); Hinweisleisten in
  `src/bereiche/projektsteuerung/components/Hinweisleisten.tsx` mit denselben
  Texten; „Sicherung“ lädt nach einem Ladefehler bzw. bei neuerer Fassung
  `projektsteuerung-gespeicherter-stand-<Datum>.json` („Gespeicherten Stand
  unverändert herunterladen“), sonst den Bestand („Gesamten Datenbestand der
  Projektsteuerung als JSON sichern“); „Einspielen“ und „Zurücksetzen“ sind bei
  neuerer Fassung gesperrt. Gespeichert und abgeglichen wird nur bei `'ok'`.
* Alle Schreibzugriffe über `mutate()` in `src/bereiche/projektsteuerung/store/store.tsx`. Danach
  gleicht `teilnehmerNachziehen` (`src/bereiche/projektsteuerung/domain/protokoll.ts`) Name, Funktion,
  Firma und Kürzel verknüpfter Teilnehmender mit der Projektbeteiligtenliste
  ab; ist die Person gelöscht, bleiben die Angaben stehen und der Verweis
  entfällt. Ändert sich dabei der Wert, unter dem die Person bei
  „Verantwortlich“ steht, zieht `werMitziehen` ihn in den Aufgaben mit (8.4).

### 8.2 Routen

| Route | Seite | Aktionen |
| --- | --- | --- |
| `#/projektsteuerung` bzw. `#/projektsteuerung/uebersicht` | Übersicht (`src/bereiche/projektsteuerung/pages/Uebersicht.tsx`) | `routeToHash` liefert für die Übersicht `#/projektsteuerung`; `#/projektsteuerung/uebersicht` bleibt gültig. Kacheln „Aktive Projekte“ (führt zu den Projekten), „Meine To-Dos“ (alle offenen Aufgaben der To-Do-Liste, führt zur To-Do-Liste), „Überfällig“ und „Demnächst fällig“ (offene Aufgaben der To-Do-Liste nach `todoAmpel`; führen zur To-Do-Liste mit dem Filter „Fällig“, `{ view: 'todos', filter: 'faellig' }`). Karte „Projekte“ mit Beteiligten, Protokollen, letzter Besprechung, nächstem Termin, den offenen Aufgaben der To-Do-Liste je Projekt („To-Dos“, „Überfällig“) und „Protokolle“. Angezeigt werden markierte Projekte, ohne Markierung alle (`sichtbareProjekte`), archivierte (Abschnitt 9) in keinem Fall; ohne Markierung der Hinweis „Kein Projekt markiert – es werden alle angezeigt.“ |
| `#/projektsteuerung/todos` bzw. `#/projektsteuerung/todos/<filter>` | To-Do-Liste (`TodoListe` in `src/bereiche/projektsteuerung/pages/Todos.tsx`) | Eigene Aufgaben, unabhängig von den Protokollen. Oben Filter „Offen“, „Wichtig“, „Fällig“, „Erledigt“, „Alle“ (mit Anzahl; vorgewählt über die Adresse, `TodoFilter` in `src/bereiche/projektsteuerung/lib/router.ts`, sonst „Offen“), Projekt („Nach Projekt filtern“: „Alle Projekte“, „Ohne Projekt“, die Projekte mit Aufgaben) und Suche („Aufgabe, Notiz …“). Darunter je Projekt eine Karte (`TodoGruppe`, Klasse `ps-todo-karte`; flacher Kopf nur mit Projektnummer und Namen und – außer im Filter „Erledigt“ – ganz rechts dem blauen „+“: nur das Symbol, Titel „Neues To-Do“, für Screenreader „Neues To-Do zu „…““, in Form und Größe wie der Erledigt-Haken (`btn btn-primary btn-sm ps-neu-knopf`) und genau über der Spalte der Haken), in der gespeicherten Reihenfolge (`todoKarten.reihenfolge`, `kartenOrdnen`), sonst nach Projektnummer, zuletzt „Ohne Projekt“ (im Filter „Erledigt“ nur mit Aufgaben); Karten ohne Aufgabe in der Auswahl entfallen – außer „Ohne Projekt“ und über „Aufgabe zu weiterem Projekt …“ geöffneten. Am ganzen Kopf (`.ps-karte-kopf`, außer auf seinen Knöpfen) lassen sich die Karten per Ziehen umordnen (`SortierListe`/`SortierEintrag` aus `src/shared/bewegung.tsx`); hat der Kopf den Tastaturfokus („Karte „…“ – zum Verschieben ziehen oder Pfeiltasten“), verschieben ihn die Pfeiltasten nach oben/unten um einen Platz; gespeichert wird beim Loslassen bzw. Tastendruck (Store `todoKartenOrdnen`, `kartenEinreihen` – gerade nicht gezeigte Karten behalten ihre Plätze). Eine leere Projektkarte zeigt im Kopf links vom „+“ „Leere Karte entfernen“ (nicht bei offener Eingabezeile, nicht bei „Ohne Projekt“ – diese Karte steht außer im Filter „Erledigt“ und bei einer Suche immer da; Store `todoKarteEntfernen`); entfernt fehlt sie, bis sie Aufgaben zeigt oder unter „Aufgabe zu weiterem Projekt …“ gewählt wird – die Wahl holt die Karte zurück. Je Aufgabe Stern in der Spalte „Wichtig“ („Als wichtig markieren“ / „Nicht mehr wichtig“, `updateTodo`), Aufgabe mit Notiz und – aus einem Protokoll – „aus“ mit der Fundstelle, die ins Protokoll führt, Fällig (Datum mit `relativeLabel` in einer Zeile, ohne Termin „–“), Status (Ampel `todoAmpel`), „Nach oben“ / „Nach unten“ (`todosTauschen` mit der nächsten sichtbaren Aufgabe der Karte; die Reihenfolge der Liste ist die von `todos`; mit Maus nur sichtbar, solange sie über der Zeile steht oder der Tastaturfokus darin ist, `.ps-reihenfolge`) und der Erledigt-Haken (`ErledigtHaken`, `todoErledigen`; ein zweiter Klick öffnet wieder), bei einer erledigten Aufgabe davor der Papierkorb („Löschen“, `deleteTodo`, ohne Rückfrage) – der Haken ist stets der letzte Knopf der Zeile. Im Filter „Erledigt“ über den Karten „Erledigte löschen“: Rückfrage „Erledigte Aufgaben löschen?“, dann alle erledigten der Ansicht – nach Projektauswahl, Suche bzw. Projekt-Reiter – in einem Schritt (Store `todosLoeschen`). Verlässt eine Aufgabe durch Haken oder Stern die Auswahl, bleibt sie noch `NACHLAUF_MS` stehen (`useNachlauf`); Zeilen und Karten kommen, gehen und gleiten an ihren Platz (`listenEintrag` aus `src/shared/bewegung.tsx`), Haken und Stern springen beim Umschalten auf (`Aufspringen`). Das „+“ öffnet unter den Aufgaben der Karte die Zeile „Neue Aufgabe …“ mit „Fällig am“, „Hinzufügen“ (auch Eingabetaste, `addTodo` mit dem Projekt der Karte; im Filter „Wichtig“ als wichtig) und „Schließen“; sie bleibt nach dem Aufnehmen offen, Escape oder „Schließen“ blendet sie aus und gibt den Fokus an das „+“ zurück. Unter den Karten „Aufgabe zu weiterem Projekt …“ (aktive Projekte ohne Karte): öffnet deren Karte mit offener Eingabezeile und dem Fokus darin. Ein Klick auf eine Zeile öffnet „Aufgabe bearbeiten“ (Aufgabe, Projekt – „Mit einem anderen Projekt wechselt die Aufgabe in dessen Liste.“ –, Fällig am, Notiz, Kennzeichen „wichtig“ und „erledigt“; „Löschen“ mit Rückfrage „Aufgabe löschen?“). Ist die Liste ganz leer: „Noch keine Aufgaben – das „+“ oben rechts legt die erste an.“, sonst bleibt eine leere Karte beim Kopf; Suche ohne Treffer: „Keine Aufgabe gefunden“ mit „Für diese Suche gibt es keinen Treffer.“. Schmal (bis 640 px) stehen Stern und Text oben, Termin, Status, Pfeile, Papierkorb und Haken darunter, „in … Tagen“ entfällt, bei erledigten Aufgaben auch der Termin (Klasse `ps-fertig` an der Zeile; der Status nennt „am …“), das „+“ bleibt rechts neben dem Namen (`.ps-todos`, `.ps-todo-karte` in `src/bereiche/projektsteuerung/projektsteuerung.css`). |
| `#/projektsteuerung/projekte` | Projekte (`src/bereiche/projektsteuerung/pages/Projekte.tsx`) | Projektkarten mit Nummer, Projektname, Beschreibung (falls vorhanden), Status, ★-Markierung und „Auch in“; „Neues Projekt“ (`ProjektDialog`: Projektnummer, Status, Projektname, Beschreibung). Darunter „Archiv“ und „Projekte aus anderen Bereichen“ mit „Übernehmen in Projektsteuerung“ (siehe 9.3). |
| `#/projektsteuerung/funktionen` | Funktionen (`src/bereiche/projektsteuerung/pages/Funktionen.tsx`) | Gegliedert nach der Art der Funktion (Unterzeile der Seite: „Projektübergreifend, gegliedert nach Art der Funktion“): Reiter „Alle“ und je vorkommender Art einer (`ArtReiter` in `src/gemeinsam/FunktionsArten.tsx`), unter „Alle“ eine Gruppenzeile je Art (`ArtGruppenZeile`), Suche („Funktion, Kürzel …“) und Filter nach Gewerk (`GewerkFilter`); das Gewerk steht als Abzeichen hinter der Bezeichnung (`FunktionsZelle` in `src/bereiche/projektsteuerung/components/common.tsx`, `GewerkAbzeichen` in `FunktionsArten.tsx`). Kartentitel „Alle Funktionen“ bzw. der Name der Art. Ohne Treffer „Keine Funktion gefunden“ mit „Für diese Suche gibt es keinen Treffer.“ und ohne Knopf zum Anlegen; bei leerer Auswahl ohne Suche „Keine Funktionen“ mit „Neue Funktion“. Spalten Funktion, Kürzel, Beschreibung, „Verwendet“; „Neue Funktion“ und Bearbeiten per Klick auf die Zeile oder über den Knopf „Funktion bearbeiten“ vor „Funktion löschen“ (`FunktionDialog` in `src/bereiche/projektsteuerung/components/FunktionDialog.tsx`: Bezeichnung, Art – `ArtFeld`, vorbelegt mit dem gewählten Reiter, sonst laut Funktionskatalog –, Gewerk mit „Gewerk“ zum Anlegen (`GewerkDialog` in `src/bereiche/projektsteuerung/components/GewerkDialog.tsx`), Kürzel – leer das des Katalogs, sonst aus der Bezeichnung gebildet, `kuerzelAus` –, Farbe, Beschreibung); ist im Filter ein Gewerk gewählt, „Vorhandene Funktion“ (Funktion eines anderen Gewerks übernehmen, in der Art des Originals, Kürzel nach `kuerzelFuerGewerk` in `src/gemeinsam/funktionskatalog.ts`) und „Gewerk „…“ löschen“ (`GewerkLoeschenDialog`, entfernt das Gewerk samt Funktionen). Funktionen und Gewerke, die Projektbeteiligte tragen, lassen sich nicht löschen. |
| `#/projektsteuerung/projekt/<id>/<seite>` | Projekt (`src/bereiche/projektsteuerung/pages/ProjektDetail.tsx`) | Kopfzeile mit Nummer, Status, Beschreibung, „Bearbeiten“, „Archivieren“ (`ArchivKnopf`, 9.3; fehlt bei einem archivierten Projekt) und „Löschen“ (samt Beteiligten und Protokollen; nur in diesem Bereich – die Rückfrage nennt „… aus der Projektsteuerung gelöscht.“, bei Protokollen dazu „Die Protokolle lassen sich nicht wiederherstellen.“, und den Hinweis aus `useLoeschHinweis`, 9.3), darunter ggf. der Archivhinweis mit „Aus dem Archiv holen“ (9.3). Seiten `beteiligte` („Projektbeteiligte“), `protokolle` („Protokolle“) und `todos` („To-Dos“ – `TodoListe` mit dem Projekt: nur dessen Aufgaben in einer Karte „To-Dos zum Projekt“, ohne Filter „Projekt“ und ohne „Aufgabe zu weiterem Projekt …“, Neues gehört zum Projekt); die frühere Seite `lop` führt zu `protokolle`, ohne gültige Angabe `beteiligte`. Siehe 8.3 und 8.4. Ein gelöschtes Projekt lässt seine Aufgaben der To-Do-Liste ohne Projekt stehen. |
| `#/projektsteuerung/projekt/<id>/protokoll/<id>` | Protokoll (`src/bereiche/projektsteuerung/pages/projekt/ProtokollEditor.tsx`) | Siehe 8.4. |

Router: `src/bereiche/projektsteuerung/lib/router.ts`; unbekannte Adressen führen auf die Übersicht.

### 8.3 Projektbeteiligte

`src/bereiche/projektsteuerung/pages/projekt/Beteiligte.tsx`: Tabelle mit Funktion (Farbpunkt,
Bezeichnung, Gewerk als Abzeichen und Kürzel), Person, Firma / Büro und Kontakt – nur Personen,
keine leeren Funktionen; sortiert nach der Art der Funktion, darin nach Bezeichnung, Gewerk
und Nachname, Personen ohne Funktion zuletzt (`nachFunktion`). Reiter „Alle“ und je Art, die im
Projekt vorkommt (`ArtReiter`; bei nur einer Art entfallen sie), unter „Alle“ eine Gruppenzeile je
Art und zuletzt „Ohne Funktion“; Filter nach den Gewerken des Projekts (`GewerkFilter`). Suche
(„Funktion, Person, Firma …“), „Excel-Import“ (siehe unten),
„Drucken / PDF“ (`beteiligteHtml` und `blattDrucken` in
`src/bereiche/projektsteuerung/domain/druck.ts`), „Excel“ (`beteiligteExportieren` in
`src/bereiche/projektsteuerung/domain/export.ts`), „Person hinzufügen“. Dialog `BeteiligterDialog`
(`src/bereiche/projektsteuerung/components/BeteiligterDialog.tsx`): Funktion als Auswahl der
projektübergreifenden Funktionen mit „+ Neue Funktion anlegen …“ (öffnet
`FunktionDialog`; die neue Funktion ist danach gewählt), Anrede, Vorname,
Nachname, Firma / Büro, Kürzel (leer: Kürzel der Funktion, `kuerzelVon`),
E-Mail, Telefon, Mobil, Anschrift, Notiz; die Funktionsauswahl ist nach
der Art gruppiert, der Hinweis nennt, wer die Funktion im Projekt bereits führt;
„Person löschen“.

Excel-Import (`BeteiligteImport` in
`src/bereiche/projektsteuerung/components/BeteiligteImport.tsx`, Logik in
`src/bereiche/projektsteuerung/domain/beteiligteImport.ts`): .xlsx oder .csv; gelesen wird das erste
Blatt mit Kopfzeile und Personen (ohne Personen das erste mit Kopfzeile – ein vorangestelltes
Hinweisblatt wird übersprungen), Kopfzeile in den ersten 15
Zeilen gesucht, Spalten nach `BETEILIGTE_KOPF` (Art, Funktion, Gewerk, Kürzel,
Anrede, Vorname, Nachname, Firma / Büro, E-Mail, Telefon, Mobil, Anschrift,
Notiz) mit weiteren Schreibweisen; die Spalte „Art“ ist optional und gilt für Funktionen,
die der Import anlegt (`artAusText` in `src/gemeinsam/funktionskatalog.ts`, ohne Angabe `artVon`). Die Funktion
einer Zeile sucht `funktionSuchen`, jeweils erst wörtlich, dann als frühere Bezeichnung
(`umbenannt`; Hinweis „heißt jetzt „…““): mit Gewerk die Bezeichnung in genau diesem Gewerk, dann
die volle Bezeichnung, ohne Gewerk eine eindeutige Bezeichnung in irgendeinem Gewerk und
zuletzt über das Kürzel, wenn es eindeutig ist (tragen es mehrere Funktionen, gilt die eine
übergreifende darunter, sonst kommt die Person ohne Funktion: „Kürzel „…“ tragen mehrere
Funktionen – ohne Funktion“). Ein Gewerk steht in der Schreibweise von `daten.gewerke` bzw. seiner
ersten Nennung in der Datei; nennt die Spalte kein Gewerk der Liste, aber eine Art (`artAusText`),
zählt die Angabe als Art einer neuen Funktion. Ein „ Übergreifend“ am Ende der Bezeichnung
entfällt, wenn die Zeile kein Gewerk nennt. Statt Vor- und Nachname genügt „Name“
(„Berger, Anna“ oder „Anna Berger“). Steht daneben in der Zeile ein Vorname
(Spalte „Vorname“), ist „Name“ der Nachname und wird nicht zerlegt; steht
dort doch der volle Name, bleibt als Nachname, was auf den Vornamen folgt,
und was davor steht, beim Vornamen (ein Titel) – folgt nichts, bleibt „Name“
der Nachname (der Teil davor nur, wenn das Projekt die Person schon so
führt). Ohne Vornamen in der Zeile wird „Name“ zerlegt wie in
einer Liste ohne Spalte „Vorname“ – eine Person, die das Projekt unter
diesem vollen Namen schon führt, behält ihre Aufteilung. Funktionen über `funktionFinden`
(Bezeichnung und Gewerk, volle Bezeichnung, eindeutige Bezeichnung, Kürzel);
fehlende werden samt Gewerk angelegt. Personen gleichen Namens im Projekt
werden mit den ausgefüllten Angaben aktualisiert. Die Vorschau nennt je
Zeile „wird aktualisiert“, „neue Funktion“, „neues Gewerk“, „ohne Funktion“
bzw. „doppelt in der Liste“. „Vorlage“ lädt `Vorlage_Projektbeteiligte.xlsx`
(`beteiligteVorlageLaden`); die Excel-Ausgabe hat dieselben Spalten.

### 8.4 Protokolle

* Liste (`src/bereiche/projektsteuerung/pages/projekt/Protokolle.tsx`): je Reihe (`reihenVon`) eine
  Karte mit „Logos …“ (`ReihenLogosDialog` in
  `src/bereiche/projektsteuerung/components/Logos.tsx`: eigene Logos der Reihe, „Logos des
  Projekts“ hebt sie auf; die Karte nennt dann „eigene Logos“), „Folgeprotokoll“
  und den Protokollen (Datum, Bezeichnung, Anwesende, übernommene Einträge,
  offene Aufgaben; „Öffnen“, „Folgeprotokoll“, Löschen). „Neue Protokollreihe“ (`NeueReiheDialog`:
  Besprechung mit Vorschlägen aus `BESPRECHUNG_VORSCHLAEGE`, Datum, Beginn,
  Ort; die Protokollführung übernimmt die angemeldete Person, wenn ihr Name in
  der Projektbeteiligtenliste steht). „Aus Protokoll-Tool“ liest `.protokoll`-
  und `.json`-Dateien des Protokoll-Tools: `protokollToolLesen` prüft jede
  Datei für sich (Meldung je Datei), `ausProtokollTool` bildet die Protokolle
  aller gewählten Dateien gemeinsam ab – so bleibt „weitergeführt in“ auch
  erhalten, wenn die Protokolle einer Reihe in einzelnen Dateien stehen; steht
  ein Protokoll in mehreren Dateien, gilt das zuletzt gelesene. Teilnehmende
  gleichen Namens werden mit der Projektbeteiligtenliste verknüpft,
  Protokolle gleicher Kennung im Projekt ersetzt. Karte „Logos im Druckkopf“
  (`LogoVerwaltung`, Logos des Projekts – Vorgabe für Protokollreihen ohne
  eigene Logos und für die Beteiligtenliste): „Logo hinzufügen“ (PNG, JPEG,
  SVG, WebP; Rasterbilder auf `LOGO_HOEHE` = 240 px Höhe verkleinert),
  Reihenfolge, Entfernen, „Standardlogos“.
* Editor (`src/bereiche/projektsteuerung/pages/projekt/ProtokollEditor.tsx`): Umschalter „Bearbeiten“ /
  „Druckansicht“, „Live-Druckansicht ↗“ (`useLiveDruck` in
  `src/bereiche/projektsteuerung/components/common.tsx`: ein eigenes Fenster, das der jeweils
  geöffneten Ansicht folgt), „Drucken / PDF“, „Folgeprotokoll anlegen“.
  Karte „Kopfdaten“ (Besprechung, Nr., Datum – beide als `PflichtFeld`: die
  Eingabe bleibt im Feld stehen, übernommen wird nur eine Nummer ab 1 bzw. ein
  vollständiges Datum, beim Verlassen zeigt das Feld wieder den gespeicherten
  Wert –, Beginn, Ende, Ort, „Nächster
  Termin“, „Protokollführung“ aus Teilnehmenden oder Projektbeteiligten,
  „Verteiler (zusätzlich)“); Karte „Teilnehmende“ („Aus Beteiligtenliste …“
  mit Mehrfachauswahl und „Neue Person …“, „Weitere Person“ für Gäste,
  Status aus `TEILNAHME`; das Personensymbol nimmt Gäste in die
  Projektbeteiligtenliste auf); „Tagesordnung“ („TOP hinzufügen“,
  verschieben – „TOP nach oben“, „TOP nach unten“; der Tastaturfokus bleibt am
  Knopf des verschobenen TOP, ist er gesperrt, am Gegenknopf, wie bei den
  Einträgen –, löschen; Einträge mit Umschalter I/F/A, „Nach oben“ und „Nach
  unten“ – am Anfang bzw. Ende eines TOP in den vorigen bzw. nächsten TOP
  (`eintragVerschieben` in `src/bereiche/projektsteuerung/domain/protokoll.ts`) –, Verantwortlich als
  Auswahl aus den Teilnehmenden – Kürzel und Name, gespeichert wird das
  Kürzel, führen es im Protokoll mehrere, der Name (`zuordnung`) –, bei Aufgaben Termin und „erledigt“); Karte
  „Abschluss“ („Hinweis am Protokollende“, Vorgabe `STANDARD_HINWEIS`).
  Übernommene Zeilen eines Eintrags stehen fest („Zeile korrigieren“), darunter
  ihr Ursprung, etwa „aus Prot. 1“ (`zeileHerkunft`); die Ergänzung dieses
  Protokolls kommt als neue Zeile in das Feld „Ergänzung eintragen“.
* Übernahme in die To-Do-Liste (`ProtokollEditor.tsx`): An jeder offenen Aufgabe – Eintrag vom
  Typ A oder Ergänzung mit eigener Art „Aufgabe“ – steht „In die To-Do-Liste“ bzw., ist sie schon
  dort, „In der To-Do-Liste“ (`inTodoListe` in `src/bereiche/projektsteuerung/domain/todos.ts`:
  dieselbe Quelle oder eine offene Aufgabe gleichen Texts im selben Projekt – so auch im
  Folgeprotokoll). „In die To-Do-Liste …“ im Kopf (solange eine offene Aufgabe noch nicht dort ist)
  öffnet „In die To-Do-Liste übernehmen“ („Offene Aufgaben dieses Protokolls – Ihre eigenen sind
  vorgewählt“, „Alle wählen“ / „Keine“). Übernommen werden Text, Projekt, Termin und Fundstelle
  (`todoAusAufgabe`, Store `todosAusProtokoll`); der Status wird nicht abgeglichen. Aufgaben sind
  die Einträge vom Typ A und Ergänzungen mit eigener Art „Aufgabe“ (`allePunkte` in
  `src/bereiche/projektsteuerung/domain/punkte.ts`); ein Eintrag zählt nur, solange eine nicht
  gestrichene mitlaufende Zeile ihn trägt (`protokollAufgaben` in
  `src/bereiche/projektsteuerung/domain/protokoll.ts`). Eigen (`Punkt.eigen`) ist eine Aufgabe, deren
  „Verantwortlich“ Kürzel oder Namen der angemeldeten Person nennt – aus den Teilnehmenden,
  verknüpft oder gleichen Namens, oder aus ihrem Eintrag in der Projektbeteiligtenliste; Kürzel und
  Name aus der Liste gelten nur, wenn sie im Protokoll niemand anderes führt (`eigeneZuordnungen`;
  Groß- und Kleinschreibung zählen nicht).
* Ergänzungen mit eigener Art (`ZeileArt` und `WerAuswahl` im Editor): Unter
  einer neuen Ergänzung und unter jeder mit eigener Art steht der Umschalter
  I/F/A; mit Auswahl folgen Verantwortlich (aus den Teilnehmenden), bei A
  Termin und „erledigt“. Ein zweiter Klick auf die gewählte Art hebt sie auf –
  die Ergänzung läuft dann unter dem Ursprung mit. Ergänzungen mit eigener Art
  tragen eine Randlinie in der Farbe ihres Typs.
* Löschen (`LoeschenDialog` im Editor): Der Papierkorb an einem TOP („TOP
  löschen“), einem Eintrag („Eintrag löschen“) oder – sobald ein Eintrag mehr
  als eine Zeile hat – an einer übernommenen Zeile („Zeile löschen“) bietet
  „Durchstreichen“ und „Sofort löschen“; ein leerer neuer TOP bzw. Eintrag und
  eine neue Ergänzung entfallen sofort. Gestrichenes zeigt „Wiederherstellen“, gestrichene Einträge
  und Einträge gestrichener TOPs zusätzlich „entfällt“.
* Folgeprotokoll (`folgeprotokoll` in `src/bereiche/projektsteuerung/domain/protokoll.ts`): Nummer =
  höchste der Reihe + 1 (`naechsteNr`), Datum = nächster Termin des
  Vorprotokolls, Teilnehmende mit Status anwesend (außer nur Verteiler).
  Die Tagesordnung übernimmt `uebernahme` mit `eintragUebernehmen`:
  gestrichene TOPs, Einträge und Zeilen entfallen bereits im Folgeprotokoll,
  ebenso leere Zeilen und Einträge, die schon weitergeführt wurden
  (`uebernommenIn`). Erledigte Aufgaben – Eintrag oder Ergänzung mit eigener
  Art – gehen noch einmal mit und entfallen, wenn sie schon im Vorprotokoll
  erledigt waren (`letztmalig`). Ist der Ursprung eines Eintrags in diesem
  Sinn erledigt, laufen nur seine offenen Ergänzungen mit eigener Art weiter;
  ohne mitlaufende Zeile wird die erste von ihnen zum Eintrag. Jede
  übernommene Zeile behält ihr Ursprungsprotokoll; neue Zeilen erhalten die
  Nummer des Vorprotokolls. Wird ein Protokoll gelöscht (`protokollLoeschen`),
  gelten die von ihm weitergeführten Aufgaben im Vorprotokoll wieder als offen
  – außer ein späteres Protokoll führt sie schon weiter (`weitergefuehrtIn`):
  Dann verweist das Vorprotokoll auf dieses, und die Rückfrage „Protokoll
  löschen?“ endet statt mit „gelten im Vorprotokoll wieder als offen.“ mit
  „laufen in … weiter“ und einem Punkt. Entschieden wird je Protokoll: Offene
  Aufgaben, die das gelöschte Protokoll übernommen, aber nicht weitergegeben
  hat (`endetImProtokoll`), stehen danach in keinem Protokoll mehr; die
  Rückfrage endet dann statt mit dem Punkt mit „– bis auf eine offene, die nur
  noch in diesem Protokoll steht und mit ihm entfällt.“ bzw. „– bis auf …
  offene, die nur noch in diesem Protokoll stehen und mit ihm entfallen.“
* „Verantwortlich“ folgt den Personen: Ändert sich der Wert, unter dem eine
  teilnehmende Person geführt wird – eigenes Kürzel, Kürzel oder Wechsel ihrer
  Funktion, Name, Abgleich mit dem Projektregister –, oder kommt jemand mit
  einem schon geführten Kürzel hinzu bzw. geht, zieht `werMitziehen`
  (`src/bereiche/projektsteuerung/domain/protokoll.ts`; aus
  `teilnehmerNachziehen` und bei Änderungen im Protokoll aus dem Store)
  „Verantwortlich“ der Einträge und Ergänzungen samt Vorständen mit. Stehen
  bleibt, was nicht zu entscheiden ist – ein Wert, den mehrere führten und
  nicht alle gleich ablösen – und was jemand im Protokoll an Name oder Kürzel
  eines Gastes (ohne Eintrag in der Projektbeteiligtenliste) tippt. Mitgezogen
  wird nur in Protokollen, an denen die Person teilnimmt: Nennt eine Aufgabe
  sie in einem Protokoll, in dem sie nicht (mehr) unter den Teilnehmenden
  steht, bleibt „Verantwortlich“ dort stehen.
* Druckfassung `protokollHtml` (`src/bereiche/projektsteuerung/domain/druck.ts`): Kopf mit Logos,
  Datum, Zeit, Ort, Protokollführung, Teilnehmende und Verteiler, Legende,
  Tabelle Nr. / Inhalt / Typ / Verantwortlich / Termin, nächster Termin,
  „Aufgestellt:“ und „Freigegeben:“, Hinweis. Je Eintrag zuerst der Ursprung
  mit seinen mitlaufenden Ergänzungen, darunter je Ergänzung mit eigener Art
  eine eigene Tabellenzeile mit Typ, Verantwortlich und Termin, ohne Nummer
  (`eintragHtml`). Unter jeder übernommenen Zeile steht ihr Ursprung („aus
  Prot. …“), ohne Punktnummer. Neue und gegenüber dem
  Vorprotokoll geänderte Angaben stehen blau (`eintragNeu`, `feldNeu`,
  `zeileFeldNeu`, `topNeu`; neue Zeilen ganz, ergänzter Text einer Zeile nur
  im Nachtrag).
  Erledigte und gestrichene TOPs, Einträge und Zeilen stehen durchgestrichen
  (Klasse `ps-gestrichen`): mit blauer Linie, wenn sie in diesem Protokoll
  erledigt bzw. gestrichen wurden (`zeileNeuGestrichen`, `topNeuGestrichen`,
  `ps-gestrichen-neu`), sonst mit schwarzer; der Text behält seine Farbe. Die
  Termin-Spalte nennt „entfällt“ bzw. „erledigt“, die Legende
  „Durchgestrichene Einträge sind erledigt oder entfallen.“ Die Druckansicht
  zeigt nur das Blatt; gedruckt wird über „Drucken / PDF“.

### 8.5 Übergreifende Bedienelemente

* Seitenleiste: Übersicht, „To-Do-Liste“ (mit der
  Zahl der fälligen und überfälligen Aufgaben, stets rot wie die Zähler der Projekte – `badgeAlarm`), Projekte, die
  einklappbare Gruppe „Einstellungen“ mit „Funktionen“ (aufgeklappt, solange
  die Seite Funktionen offen ist), darunter die markierten Projekte (Projektnummer über dem
  Namen, wie im Planlaufmanagement) mit ihren überfälligen Aufgaben; unten „Angemeldet als“ (gemeinsam für alle Bereiche,
  Abschnitt 10; `einstellungen.bearbeiter`
  spiegelt den Namen), „Sicherung“, „Einspielen“, „Zurücksetzen“ und „Bereich
  wechseln“.
* Ampel (`ampelFuer` in `src/bereiche/projektsteuerung/domain/punkte.ts`, Bezeichnungen in
  `AMPEL_LABEL`): erledigt, überfällig, demnächst fällig (`VORLAUF_TAGE = 7`
  Tage vorher), im Plan, ohne Termin.
* Sicherung (`exportiereDaten`) lädt `projektsteuerung-sicherung-<Datum>.json`
  mit `"bereich": "projektsteuerung"` und dem Archivstand der Projekte (`archiviert`,
  `archivFuerSicherung` in `src/gemeinsam/register.ts`). Einspielen
  (`src/bereiche/projektsteuerung/components/Sicherung.tsx`) fragt „Sicherung einspielen?“ – mit
  „Der gesamte jetzige Bestand der Projektsteuerung in diesem Browser wird ersetzt. Die anderen
  Bereiche bleiben unberührt.“ (führt auch ein anderer Bereich ein Projekt der Sicherung, statt des
  zweiten Satzes „„…“ wird auch in … geführt: Projektname, Beschreibung und vorhandene Personen
  bleiben, wie sie jetzt sind.“, `useGeteiltHinweis`, dort auch der zweite Satz zu den Personen,
  9.3) –, bietet
  „Aktuellen Stand sichern“ und übernimmt „Angemeldet als“ –
  dann für alle Bereiche – nur mit dem Haken „Auch „Angemeldet als“
  aus der Sicherung übernehmen – gilt dann in allen Bereichen“.
  Wie in der Baubetriebsplanung (7.4) heißt der erste Knopf nach einem Lade-
  oder Fassungsfehler „Gespeicherten Stand herunterladen“
  (`rohdatenHerunterladen`); nach einem Ladefehler warnt der Dialog mit
  demselben Text, legt vor dem Ersetzen mit `rohkopieVorEinspielen`
  (`src/bereiche/projektsteuerung/store/storage.ts`) die Rohkopie
  `projektsteuerung.data.v1.vor-einspielen-<Zeitpunkt>` an und ersetzt, wenn
  sie nicht in den Speicher passt, erst auf „Ohne Kopie einspielen“; bei
  einem Stand aus einer neueren Fassung ist „Einspielen“ auch im Dialog
  gesperrt.

### 8.6 Meldungen

| Meldung | Fundstelle | Ursache |
| --- | --- | --- |
| „Bitte einen Projektnamen angeben.“ | `src/bereiche/projektsteuerung/pages/Projekte.tsx` | Projekt ohne Namen. |
| „Bitte eine Bezeichnung angeben.“ | `src/bereiche/projektsteuerung/components/FunktionDialog.tsx`, `src/bereiche/projektsteuerung/components/GewerkDialog.tsx` | Funktion bzw. Gewerk ohne Bezeichnung. |
| „Die Funktion „…“ gibt es bereits.“ | `src/bereiche/projektsteuerung/components/FunktionDialog.tsx` | Bezeichnung im selben Gewerk schon vergeben (ohne Rücksicht auf Groß- und Kleinschreibung). |
| „„…“ ist bereits angelegt.“ | `src/bereiche/projektsteuerung/components/GewerkDialog.tsx` | Gewerk gibt es schon (auch „Übergreifend“). |
| „Funktionen des Gewerks „…“ sind noch Projektbeteiligten zugeordnet – das Gewerk lässt sich deshalb nicht löschen.“ | `src/bereiche/projektsteuerung/pages/Funktionen.tsx` | Löschen eines Gewerks, dessen Funktionen Personen tragen. |
| „In der Datei fehlt eine Spalte „Nachname“ oder „Name“.“ | `src/bereiche/projektsteuerung/domain/beteiligteImport.ts` | Excel-Import ohne erkennbare Kopfzeile. |
| „Die Datei enthält keine Zeile mit einem Nachnamen.“ | `src/bereiche/projektsteuerung/components/BeteiligteImport.tsx` | Excel-Import ohne verwertbare Zeile. |
| „Eintrag … durchgestrichen.“ / „Eintrag … gelöscht.“, ebenso für „TOP …“ und „Zeile … von Eintrag …“ | `src/bereiche/projektsteuerung/pages/projekt/ProtokollEditor.tsx` | Kein Fehler: „Durchstreichen“ bzw. „Sofort löschen“ im Dialog „… aus dem Protokoll löschen?“. |
| „Eintrag in TOP … verschoben.“ | `src/bereiche/projektsteuerung/pages/projekt/ProtokollEditor.tsx` | Kein Fehler: Ein Eintrag wechselte über „Nach oben“ bzw. „Nach unten“ in einen anderen TOP. |
| „In die To-Do-Liste übernommen.“ / „… Aufgaben in die To-Do-Liste übernommen.“ | `src/bereiche/projektsteuerung/pages/projekt/ProtokollEditor.tsx` | Kein Fehler: Aufgaben des Protokolls in die eigene To-Do-Liste übernommen. |
| „Leere Karte „…“ entfernt.“ | `src/bereiche/projektsteuerung/pages/Todos.tsx` | Kein Fehler: leere Projektkarte der To-Do-Liste entfernt (mit Projektnummer und Namen). |
| „… Aufgaben gelöscht.“ | `src/bereiche/projektsteuerung/pages/Todos.tsx` | Kein Fehler: „Erledigte löschen“ hat die erledigten Aufgaben der Ansicht gelöscht (bei einer: „Aufgabe gelöscht.“). |
| „Aufgabe aufgenommen.“ / „Als erledigt markiert.“ / „Wieder offen.“ / „Aufgabe gelöscht.“ | `src/bereiche/projektsteuerung/pages/Todos.tsx` | Kein Fehler: Aufgabe der To-Do-Liste aufgenommen, abgehakt, wieder geöffnet bzw. gelöscht. |
| „„…“ ist noch … Projektbeteiligten zugeordnet und lässt sich deshalb nicht löschen.“ | `src/bereiche/projektsteuerung/pages/Funktionen.tsx` | Löschen einer Funktion, die Personen tragen. |
| „Bitte eine Funktion wählen.“ / „Bitte einen Nachnamen angeben.“ | `src/bereiche/projektsteuerung/components/BeteiligterDialog.tsx` | Pflichtangaben einer Person fehlen. |
| „Bitte die Besprechung benennen.“ / „Bitte das Datum angeben.“ | `src/bereiche/projektsteuerung/pages/projekt/Protokolle.tsx` | Neue Protokollreihe ohne Besprechung bzw. Datum. |
| Dateiname mit „ist keine gültige JSON-Datei“, „enthält keine Protokolle“ bzw. „ist keine gültige Protokolldatei“ | `src/bereiche/projektsteuerung/domain/protokoll.ts` | Übernahme aus dem Protokoll-Tool mit unpassender Datei. |
| „Das Vorschaufenster wurde blockiert. Bitte Pop-ups für KaPlan zulassen und erneut auf „Live-Druckansicht“ klicken.“ | `src/bereiche/projektsteuerung/components/common.tsx` | Der Browser verhindert das Fenster der Live-Druckansicht. |
| „Die Datei ist keine gültige JSON-Datei.“ | `src/bereiche/projektsteuerung/store/storage.ts` | Einspielen einer Datei, die kein JSON ist. |
| „Die Datei ist eine Sicherung des Planlaufmanagements – bitte dort einspielen.“ | `src/bereiche/projektsteuerung/store/storage.ts` | Das JSON enthält `projects`. |
| „Die Datei ist eine Sicherung der Baubetriebsplanung – bitte dort einspielen.“ | `src/bereiche/projektsteuerung/store/storage.ts` | Kennzeichen `"bereich": "baubetrieb"`. |
| „Die Datei stammt aus dem Protokoll-Tool – bitte im Projekt unter „Protokolle“ importieren.“ | `src/bereiche/projektsteuerung/store/storage.ts` | Das JSON enthält `protocols`. |
| „Die Datei ist keine Sicherung der Projektsteuerung.“ | `src/bereiche/projektsteuerung/store/storage.ts` | Kennzeichen `bereich` fehlt oder Listen fehlen. |
| „Die Sicherung stammt aus einer neueren Fassung von KaPlan. Bitte die Seite neu laden (Strg+Umschalt+R) und erneut einspielen.“ | `src/bereiche/projektsteuerung/store/storage.ts` | `version` größer als `DATEN_VERSION`. |
| „Die Sicherung konnte nicht gelesen werden.“ | `src/bereiche/projektsteuerung/store/storage.ts` | `migriere` scheitert an der Datei (etwa Felder falscher Art). |
| Seite „Nicht gefunden“ | `src/bereiche/projektsteuerung/App.tsx` | Adresse nennt ein Projekt oder Protokoll, das es nicht (mehr) gibt. |

## 9. Projektregister

### 9.1 Projektregister

Das einzige, was sich die Bereiche teilen, liegt in `src/gemeinsam/`:

* `src/gemeinsam/register.ts`: `Register` mit `projekte` (`RegisterProjekt`:
  `nummer`, `gNummer` (`null` = noch von keinem Bereich genannt), `name`, `beschreibung`,
  `angelegtAm`, `geaendertAm`, `bereiche` mit je
  einer `Mitgliedschaft`: `id` des Projekts im Bereich, `archiviert`, `offen` für
  eine noch nicht vollzogene Übernahme), `personen` (`RegisterPerson` mit den
  `PERSON_FELDER` Anrede, Vorname, Nachname, Firma, Kürzel, E-Mail, Telefon,
  Mobil, OE (`oe`), Anschrift, Notiz, `funktionen` als `FunktionsBezug` – Bezeichnung,
  Gewerk, Kürzel – und `ids` je Bereich) und `geloescht` (`Grabstein` mit den
  Bereichen, die eine Löschung noch nachziehen müssen). `ProjektBereich` ist
  `'planlauf'`, `'baubetrieb'` oder `'projektsteuerung'` (`PROJEKT_BEREICHE`,
  `BEREICH_TITEL`); `andereBereicheVon(bereich)` liefert die jeweils anderen.
  Archiviert ist ein Projekt nur je Bereich (`istArchiviert`, `archivierteIds`).
  Schlüssel `kaplan-projektregister.v1` im `localStorage`, `REGISTER_VERSION = 5`
  (seit Fassung 5 trägt jede Funktion einer Person ihre Art, `FunktionsBezug.art`; ältere Stände
  bekommen in `aufbereiten()` die Bezeichnungen des Funktionskatalogs, `umbenannt` in
  `src/gemeinsam/funktionskatalog.ts`). Gegenüber dem Register vergleichen der Abgleich
  (`uebertragen`, `gleicheFunktionen` in `src/gemeinsam/abgleich.ts`) und die Bereiche Funktionen
  mit `registerSchluessel` (`src/gemeinsam/register.ts`): Bezeichnung + Gewerk, eine frühere
  Bezeichnung zählt als die heutige. `sichtFuerRegister` beider Bereiche meldet Funktionen unter
  der heutigen Bezeichnung. `uebertragen` zieht außerdem eine geänderte Art am Eintrag des
  Registers nach.
  Lässt sich der gespeicherte Stand
  nicht lesen oder stammt er aus einer neueren Fassung, bleibt er unberührt
  (`registerZustand`), und die Bereiche gleichen nicht ab. Ist der Speicher
  voll, räumt `speichern` Rohkopien über `nachRaeumenSpeichern`
  (`src/shared/speicher.ts`) und meldet sonst in der Konsole „Projektregister konnte
  nicht gespeichert werden: …“. `speichern` liefert `RegisterSpeicherZustand`
  (`'ok'`, `'voll'` oder `'gesperrt'`); der Stand des Fensters gilt auch
  ungespeichert und merkt sich das Ergebnis (`gespeichert`) sowie das Register,
  das zuletzt im Speicher stand (`basis`). Solange es nicht `'ok'` ist, schreibt
  auch ein Aufruf von `registerAendern` ohne Änderung – etwa der Abgleich eines
  Bereichs – den Stand erneut (`registerErneutSpeichern`, ohne Konsolenmeldung);
  ein Aufruf mit Änderung schreibt ohnehin den neuen Stand und meldet einen
  Fehlschlag wieder in der Konsole. `useRegisterSpeicherZustand` und
  `useRegisterZustand` liefern beides für den Hinweis in den Bereichen (9.4).
* Fassung 3 (ohne die Bereiche Leistungsnachweise und Controlling):
  `aufbereiten()` ergänzt fehlende Felder und stellt ältere Stände beim Laden
  um. Es übernimmt Mitgliedschaften der Projekte sowie Kennungen der Personen
  und Löschvermerke (`idsAufbereiten`) nur für die drei Bereiche aus
  `PROJEKT_BEREICHE` – die der Leistungsnachweise entfallen, ebenso die früheren
  Felder `markiert` der Mitgliedschaft (★-Spiegel) sowie `archiviert` und
  `herkunft` des Projekts. War ein Projekt für alle Bereiche archiviert
  (`archiviert` am Projekt, bis Fassung 2), gilt jede seiner Mitgliedschaften als
  archiviert. Projekte ohne verbleibende Mitgliedschaft entfallen samt ihren
  Personen, Löschvermerke ohne verbleibenden Bereich ebenfalls. Vor der
  Umstellung legt `laden` den gespeicherten Text einmalig als Rohkopie
  `kaplan-projektregister.v1.vor-fassung-<n>` ab (n = gespeicherte Fassung, ohne
  Angabe 0; nur, wenn es die Kopie noch nicht gibt und der Speicher reicht).
  `laden` schreibt den umgestellten Stand nicht selbst; das tut der nächste
  Aufruf von `registerAendern` mit einer Änderung.
* Ein Fenster lädt das Register neu, wenn ein anderes es speichert
  (`storage`-Ereignis). Hält es Änderungen, die sich nicht speichern ließen,
  trägt es sie auf den neuen Stand nach und speichert erneut
  (`eigeneAenderungenNachziehen`, reine Funktion: eigener Stand gegen `basis`,
  je Projekt bzw. Person über die Kennung und darin je Feld – Mitgliedschaften
  je Bereich und Feld –; bei Widerspruch gilt die eigene Änderung, eine
  Löschung geht jeder Änderung vor, Personen ohne Projekt entfallen;
  Löschvermerke: die fremden ohne die hier erledigten, dazu die hier neuen).
  Neu Eingetragenes wird nicht nachgezogen: Was ein Bereich neu eingetragen hat
  – Projekte, Personen –, steht in seinem Bestand, und sein nächster Abgleich
  trägt es wieder ein, verknüpft mit einem Projekt gleicher Nummer bzw. einer
  Person gleicher E-Mail aus dem fremden Stand (was in diesem
  Fenster sonst an einem solchen Projekt geändert wurde, etwa eine Übernahme in
  einen weiteren Bereich, entfällt dabei). Hat eine Seite ein Projekt bzw.
  eine Person gelöscht, die die andere seit `basis` in Bereiche übernommen hat,
  ergänzt die Funktion deren Kennungen als Löschvermerk – bei Projekten auch
  noch offene Mitgliedschaften, denn der Bereich legt das Projekt an, bevor
  sein nächster Abgleich die Übernahme einträgt. Verglichen und gespeichert wird
  der nachgezogene Stand in der Form von `aufbereiten`; geschrieben wird er mit
  `nachgezogenAuf`, der Kennung des fremden Stands (`kennung`, FNV-1a über
  dessen JSON; `aufbereiten` lässt das Feld beim Laden fallen). Bringt das
  nächste `storage`-Ereignis – im Ereignis selbst oder im Speicher – einen Stand
  mit derselben Kennung, hat ein zweites Fenster zugleich auf denselben Stand
  nachgezogen und das Schreiben dieses Fensters überschrieben; dann zieht es
  seine Änderungen gegenüber jenem Stand noch einmal nach (`nachgezogen` im
  Stand des Fensters). Lässt sich auch das nicht speichern, bleibt der Stand
  ungespeichert; stammt der neue Stand aus einer neueren Fassung oder ist er
  unlesbar, gilt er, und die nicht gespeicherten Änderungen entfallen (Meldung
  in den Bereichen, 9.4). Schreiben zwei Fenster sonst im selben Augenblick, gilt
  der zuletzt geschriebene Stand.
* `registerAendern` ändert das Register über eine Funktion und benachrichtigt
  nur bei einer tatsächlichen Änderung (bzw. wenn sich das Ergebnis des
  Speicherns ändert); `useRegister` liefert es für die Oberfläche
  (`useSyncExternalStore`).
* Funktionen gelten bereichsübergreifend als dieselben, wenn Bezeichnung und
  Gewerk übereinstimmen (`funktionsSchluessel`).
* Der frühere Schlüssel der Leistungsnachweise, `leistungsnachweise.data.v1`,
  kommt im Code nicht mehr vor: Ein dort gespeicherter Bestand wird weder gelesen
  noch geändert. Rohkopien (`<Schlüssel>.vor-fassung-<n>`,
  `<Schlüssel>.vor-einspielen-<Zeitpunkt>`) räumt `nachRaeumenSpeichern` bei
  vollem Speicher dagegen für jeden Schlüssel (`rohkopienZumRaeumen` in
  `src/shared/speicher.ts`).

### 9.2 Abgleich mit den Bereichen

* `src/gemeinsam/useRegisterAbgleich.ts`: Jeder Store
  (`src/bereiche/planlauf/store/store.tsx`, `src/bereiche/baubetrieb/store/store.tsx`,
  `src/bereiche/projektsteuerung/store/store.tsx`)
  gleicht nach jeder Änderung seines Bestands und jeder Änderung des Registers ab – außer
  einem aus einem anderen Fenster nachgeladenen Stand (siehe unten, *Mehrere Fenster*) –, alle drei nur
  bei `ladeZustand === 'ok'`, das Planlaufmanagement außerdem nicht, solange hier etwas
  ungespeichert ist und ein anderes Fenster gespeichert hat (`speicherZustand` `'ueberholt'`).
  Zuerst überträgt `uebertragen`
  (`src/gemeinsam/abgleich.ts`) die Änderungen des Bereichs (alter gegen neuen
  Stand) ins Register, dann trägt `abgleichen` Unbekanntes ein und liefert einen
  `Plan`, den der Store über sein eigenes `mutate()` übernimmt. Nach
  `ersetzeDaten` und `zuruecksetzen` – im Planlaufmanagement auch bei
  `gespeichertenStandUebernehmen` („Gespeicherten Stand übernehmen …“, wirkt wie ein
  Neuladen der Seite) – meldet der Store `ersetzt()`: Dann entfällt
  das Übertragen, und für verknüpfte Projekte und Personen gilt das Register.
* „Alles ersetzen“ bzw. „Einspielen“ meldet `ersetzt({ archiviert })`. Dann tritt `einspielen`
  (`src/gemeinsam/abgleich.ts`) an die Stelle von `abgleichen`: Zuvor bringt
  `eingespieltEintragen` die Projekte, die nur dieser Bereich führt, im Register auf den Stand der
  Sicherung (Stammdaten, Kontaktdaten und Funktionen; Personen, die sie nicht nennt, entfallen,
  ebenso offene Löschvermerke für Eingespieltes), danach setzt es den Archivstand jedes
  eingespielten Projekts nach `archiviert` – ohne die Angabe (ältere Sicherungen) bleibt er.
  Führt ein anderer Bereich das Projekt mit, auch nur als vorgesehene Übernahme (`offen`), gilt für
  Stammdaten und vorhandene Personen das Register; Personen, die nur die Sicherung nennt, trägt
  `abgleichen` ein – sie kommen damit auch im anderen Bereich dazu. Ist der Bestand nicht gespeichert (`speicherVoll`, `speicherZustand` `'voll'`) oder ruht
  der Abgleich, wartet die Sicherung (`wartend` in `src/gemeinsam/useRegisterAbgleich.ts`): Nach dem
  Neuladen stehen dann Bestand und Register wie vorher.
* Vollständig gleicht `abgleichen` (Parameter `vollstaendig`) nur beim ersten
  Abgleich nach dem Laden (Ref `erstmals` in `useRegisterAbgleich`) und nach
  `ersetzt()` ab: Nur dann löst es Mitgliedschaften von Projekten, die der
  Bereich nicht mehr führt. Sonst meldet das allein `uebertragen` (gelöscht,
  wenn das Projekt im alten Stand vorkam und im neuen fehlt). So
  kommen zwei Fenster mit verschiedenen Ständen zur Ruhe. Die ★-Markierung der
  Bereiche steht nicht im Register.
* Mehrere Fenster: Jeder Store lädt seinen Bestand nach, wenn ein anderes
  Fenster ihn speichert (`useFremdeAenderung` in `src/gemeinsam/useFremdeAenderung.ts`,
  `storage`-Ereignis auf `SPEICHER_SCHLUESSEL` des Bereichs, nur bei
  `ladeZustand === 'ok'`). Den nachgeladenen Stand meldet der Store vorher mit
  `nachgeladen(daten)` (`useRegisterAbgleich` in `src/gemeinsam/useRegisterAbgleich.ts`,
  dasselbe Objekt, das danach der Bestand wird) – nicht mit `ersetzt()`, ein noch offenes
  `ersetzt()` verfällt. Dieser Stand wird weder übertragen noch abgeglichen, nur als
  Ausgangspunkt (`vorher`) für die nächste eigene Änderung vermerkt: Das andere Fenster hat
  beides schon getan, und sein Register kommt als eigenes `storage`-Ereignis, oft erst nach
  dem Bestand – ein Abgleich dazwischen nähme dessen Änderungen zurück. Erst wenn sich danach
  das Register ändert, gleicht der Store mit beiden aktuellen Ständen ab (nicht
  `vollstaendig`). Deshalb steht in jedem Store der Abgleich-Effekt (`useRegisterAbgleich`)
  nach dem Speicher-Effekt: Ein anderes Fenster erhält erst den Bestand, dann das Register.
  Der nachgeladene Stand wird nicht zurückgeschrieben (`uebernommen`); stammt er aus
  einer neueren Fassung, übernimmt der Store den Ladezustand und speichert nicht
  mehr. Ausnahme im Planlaufmanagement: Hält das Fenster einen Stand, der sich nicht
  speichern ließ, lädt der Store nicht nach; beide Stände bleiben stehen, und die Leiste
  „Nicht gespeichert – ein anderes Fenster hat inzwischen gespeichert.“ lässt wählen
  (2.4, Hinweisleisten).
* Je Bereich beschreibt `sichtFuerRegister` den Bestand und wendet
  `registerPlanAnwenden` einen Plan an (`src/bereiche/planlauf/domain/register.ts`,
  `src/bereiche/baubetrieb/domain/register.ts`, `src/bereiche/projektsteuerung/domain/register.ts`):
  * Planlaufmanagement: Projekte mit Nummer, Name und Beschreibung; Kontakte
    ohne den eigenen (`eigen`) mit ihren Funktionen außer der eigenen
    (`istEigeneFunktion`). Übernommene Projekte erhalten die
    projektübergreifenden Funktionen als Projektfunktionen und den Stern wie ein
    neu angelegtes (`neuesProjektMarkieren` in
    `src/bereiche/planlauf/domain/markierung.ts`, für alle Projekte eines Plans
    einmal bestimmt; die im Bereich archivierten gibt der Store mit), den eigenen
    Kontakt auch ohne Stern (`mitEigenemKontakt`); fehlt eine Funktion
    eines Registereintrags im Projekt, entsteht sie als Projektfunktion (Kürzel,
    Farbe und Seite von der projektübergreifenden Funktion gleicher Bezeichnung
    und gleichen Gewerks, sonst Seite aus `seiteAusFunktion`). Eine Funktion, die eine andere Person
    ausfüllt, bleibt bei dieser. Gelöscht wird über `projektLoeschen` bzw.
    `kontaktLoeschen` mit Löschvermerk.
  * Baubetriebsplanung: Projekte mit `projektnummer` als Nummer und `name`;
    keine Personen.
  * Projektsteuerung: Projekte mit Nummer, Name und Beschreibung; Beteiligte mit
    ihrer Funktion. Je Person bleibt die bisherige Funktion, solange das
    Register sie nennt, sonst gilt die erste vorhandene Funktion des Registers;
    fehlt sie, wird sie als projektübergreifende Funktion angelegt.
* Beim ersten Abgleich verknüpft `abgleichen` ein Projekt mit einem
  Registerprojekt gleicher Projektnummer, das der Bereich noch
  nicht führt (ohne Nummer: gleicher Bezeichnung) – auch mit einem, das in
  anderen Bereichen archiviert ist –, und darin Personen gleicher
  E-Mail-Adresse, ersatzweise gleichen Vor- und Nachnamens. Ebenso verknüpft es
  eine offene Mitgliedschaft (zur Übernahme vorgesehen) mit einem noch nicht
  verknüpften eigenen Projekt gleicher Nummer, statt ein zweites anzulegen.
  An beiden Stellen führt `stammdatenZusammenfuehren` die Stammdaten zusammen:
  Leere Angaben des Registers füllt der Bereich, sonst gilt das Register; eine
  abweichende Bezeichnung oder Beschreibung des Bereichs hängt es als Vermerk an
  die Beschreibung des Registerprojekts („Bezeichnung in … vor der
  Zusammenführung: …“ – der Name in Anführungszeichen – bzw. „Beschreibung in …
  vor der Zusammenführung: …“, mit dem Titel des Bereichs). Vermerkzeilen zählen beim Lückenfüllen nicht als
  Beschreibung, gleiche Vermerke entstehen nicht doppelt.
* Führt ein Bereich ein Projekt nicht mehr, entfällt seine Mitgliedschaft; ohne
  weitere Mitgliedschaft – auch keine offene – entfällt das Projekt samt
  Personen auch im Register (`mitgliedschaftLoesen`). Löscht ein
  Bereich eine Person, entfernt das Register sie und vermerkt die Löschung für
  die anderen Bereiche.
* Unmittelbar auf dem Register arbeiten nur zwei Aktionen, beide reine
  Funktionen in `src/gemeinsam/abgleich.ts` und aufgerufen über
  `registerAendern` (9.3): `inBereichUebernehmen` trägt eine offene
  Mitgliedschaft ein, die der Bereich beim nächsten Abgleich anlegt;
  `bereichArchivieren(register, bereich, lokaleId, archiviert)` setzt den
  Archivstand der Mitgliedschaft über die Kennung des Projekts im Bereich und
  liefert ohne Änderung dasselbe Register zurück. Sonst setzt ihn nur `einspielen` (siehe oben).

### 9.3 Bedienelemente in den Bereichen

Bausteine in `src/gemeinsam/ProjektBereiche.tsx` (Gestaltung in
`src/gemeinsam/gemeinsam.css`, Präfix `gem-`):

* `BereichsMarken` unten in jeder Projektkachel: „Auch in“ mit den anderen
  Bereichen des Projekts (`andereBereicheVon`), als „… · archiviert“ bzw.
  „… · vorgesehen“ (Tooltip „Zur Übernahme vorgesehen – wird beim nächsten
  Öffnen des Bereichs angelegt“).
* `FremdeProjekte`: grau hinterlegter Abschnitt „Projekte aus anderen
  Bereichen“ mit den Registerprojekten, die der Bereich nicht
  führt (mit der Suche der Projektliste gefiltert: `fremdeTreffer`, `nachSuche`
  über Nummer, Bezeichnung, G-Nummer und Beschreibung) – ohne die, die in allen
  ihren Bereichen archiviert sind; die Projektlisten der drei Bereiche zeigen
  ihn nur bei `ladeZustand === 'ok'`, sonst sähe das Register eine Übernahme
  vor, die der Bereich nicht anlegt –, je Karte Nummer,
  Bezeichnung (ohne sie „Ohne Bezeichnung“), Beschreibung (falls vorhanden),
  „Geführt in“ mit den Bereichen des Projekts und „Übernehmen in …“
  (`inBereichUebernehmen`, Kennung im Bereich = die des Registerprojekts).
  Mit `onUebernehmen` übernimmt der Bereich selbst – so die
  Baubetriebsplanung (7.2): Sie zeigt ihre Maske und ruft
  `inBereichUebernehmen` erst beim Anlegen, mit `stammdaten` (Projektnummer und
  Bezeichnung aus der Maske gelten dann im Register); `UebernahmeHinweis` nennt
  in der Maske die Herkunft („Übernahme aus …: Projektnummer und Bezeichnung
  gelten in allen Bereichen des Projekts …“), `uebernahmeMeldung` liefert die
  Kurzmeldung.
* `ArchivKnopf`: „Archivieren“ im Projekt (Tooltip „Nimmt das Projekt in diesem
  Bereich aus … – es bleibt erhalten“; die Stellen nennt `archivOrte`: „Übersicht und
  Seitenleiste“, im Planlaufmanagement „Übersicht, Fristen & Erinnerungen und Seitenleiste“) – im
  Planlaufmanagement in der Karte „Projekt archivieren“ („Nimmt das Projekt aus
  Übersicht, Fristen & Erinnerungen und Seitenleiste – es lässt sich zurückholen“)
  der Projekteinstellungen (`src/bereiche/planlauf/pages/projekt/Einstellungen.tsx`;
  die Karte steht nur, wenn `useArchivierbar` gilt),
  in der Baubetriebsplanung (`src/bereiche/baubetrieb/pages/ProjektDetail.tsx`)
  und in der Projektsteuerung (`src/bereiche/projektsteuerung/pages/ProjektDetail.tsx`,
  kleine Fassung `klein`) im Kopf des Projekts zwischen „Bearbeiten“ und
  „Löschen“. Ohne Rückfrage: `registerAendern` mit `bereichArchivieren`, danach
  die Meldung „„…“ archiviert – es steht in der Projektliste unter „Archiv“.“
  Der Knopf erscheint nur, wenn das Register das Projekt im Bereich kennt und
  es dort nicht archiviert ist (`useArchiv`). Der Tastaturfokus geht nach
  „Archivieren“ an „Aus dem Archiv holen“ und umgekehrt (`fokusNachArchiv`:
  Vermerk `'hinweis'` bzw. `'knopf'`, den das erscheinende Element in einem
  Effekt einlöst; erscheint keines, verfällt er nach 500 ms) – sonst fiele er
  mit dem verschwundenen Knopf auf `body`.
* `ArchivHinweis` oben im Projekt eines archivierten Projekts: „Dieses Projekt
  ist in … archiviert. Es erscheint nicht in ….“ (dieselben Stellen, `archivOrte`) mit
  dem Knopf „Aus dem Archiv holen“ (`bereichArchivieren` mit `false`, Meldung
  „„…“ aus dem Archiv geholt.“).
* `ArchivAbschnitt`: aufklappbares „Archiv“ (mit Anzahl) unter der Projektliste
  mit den im Bereich archivierten Projekten; ohne archivierte Projekte fehlt
  er. Sind alle Projekte des Bereichs archiviert, zeigen die Projektlisten der
  drei Bereiche (`src/bereiche/planlauf/pages/Projekte.tsx`,
  `src/bereiche/baubetrieb/pages/Projekte.tsx`,
  `src/bereiche/projektsteuerung/pages/Projekte.tsx`) ohne Suchbegriff statt
  „Kein Projekt gefunden“ den Leerzustand „Kein aktives Projekt“ mit „Alle
  Projekte dieses Bereichs sind archiviert – sie stehen unten unter „Archiv“.“
  (`nurArchivierte`). Eine Suche ohne Treffer ist kein leerer Bestand: Sie
  zeigt in allen drei Listen „Kein Projekt gefunden“ mit „Für diese Suche gibt
  es keinen Treffer.“ ohne den Knopf „Neues Projekt“; trifft sie nur
  archivierte Projekte, „Kein aktives Projekt gefunden“ mit „Für diese Suche
  gibt es nur Treffer im Archiv – sie stehen unten unter „Archiv“.“ Titel und
  Text liefert `useSucheOhneTreffer` (`src/gemeinsam/ProjektBereiche.tsx`); er
  zählt auch die Treffer unter „Projekte aus anderen Bereichen“ (derselbe
  Filter wie `FremdeProjekte`, nur bei geladenem Bestand): Dann heißt es „Kein
  Projekt in diesem Bereich gefunden“ mit „Für diese Suche gibt es nur Treffer
  in anderen Bereichen – sie stehen unten unter „Projekte aus anderen
  Bereichen“.“, bei Treffern im Archiv und in anderen Bereichen „Kein aktives
  Projekt gefunden“ mit „Für diese Suche gibt es nur Treffer im Archiv und in
  anderen Bereichen – sie stehen unten unter „Archiv“ und „Projekte aus
  anderen Bereichen“.“ Den
  Leerzustand mit „Neues Projekt“ gibt es nur ohne Suchbegriff. Archivierte
  Projekte fehlen in Übersicht und Seitenleiste
  (`useArchivierte`, `sichtbareProjekte`). Nach derselben Regel erscheint in
  den Übersichten aller drei Bereiche der Hinweis „Kein Projekt markiert – es
  werden alle angezeigt.“ (im Planlaufmanagement „Kein Projekt markiert – es
  werden alle Projekte angezeigt.“): wenn es nicht archivierte Projekte gibt und
  keines davon markiert ist; archivierte markierte zählen nicht. Sind alle archiviert,
  steht in der Karte „Projekte“ der Übersicht des Planlaufmanagements „Kein aktives
  Projekt“ mit „Alle Projekte sind archiviert.“
* `VerknuepfungsHinweis` im Dialog „Neues Projekt“, wenn die Projektnummer zu
  einem Registerprojekt gehört, das der Bereich nicht führt: „Die
  Projektnummer gehört zu „…““ – ist das Projekt in allen seinen Bereichen
  archiviert, mit dem Zusatz „(dort archiviert)“ –, dann „Beim Anlegen wird es
  damit verknüpft: Bezeichnung und Projektbeteiligte kommen von dort und gelten
  in allen Bereichen.“
* „Sicherung einspielen“ nennt in allen drei Bereichen die Projekte der Sicherung, die danach auch
  ein anderer Bereich führt (`useGeteiltHinweis`, gerechnet mit `geteiltNachEinspielen` in
  `src/gemeinsam/abgleich.ts` – also auch Projekte, die erst das Einspielen über die Projektnummer
  verknüpft): eines mit dem Bereich („wird auch in … geführt“), bei mehreren „werden auch in anderen
  Bereichen geführt“, ab vieren zwei mit Namen und „… weitere Projekte“. Nennt die Sicherung in einem
  dieser Projekte jemanden, den das Register dort nicht kennt (`personenDazu`), folgt „Fehlende
  Personen kommen mit ihren Funktionen aus der Sicherung dazu, auch in ….“ – „teils auch in …“, wenn
  der andere Bereich nicht alle diese Projekte führt; ohne den Zusatz, wenn es nur die
  Baubetriebsplanung ist.
* Löschdialoge der Projekte ergänzen bei geteilten Projekten „In … bleibt das
  Projekt mit seinen Projektbeteiligten erhalten.“ (`useLoeschHinweis` mit
  `andereBereiche`: die anderen Bereiche, die das Projekt führen, ohne
  vorgesehene Übernahmen).
* `RegisterBeteiligte`: Karte „Projektbeteiligte“ in der Baubetriebsplanung mit
  Name, Funktion, Firma und Kontakt.

Ein Anlegen, Bearbeiten oder Löschen von Projekten unmittelbar im Register und
ein Zurücknehmen einer vorgesehenen Übernahme gibt es nicht (mehr).

### 9.4 Hinweise zum Projektregister

`RegisterHinweis` (`src/gemeinsam/RegisterHinweis.tsx`, Gestaltung
`.gem-registerhinweis` in `src/gemeinsam/gemeinsam.css`) steht über dem Inhalt
jedes Bereichs – in `src/bereiche/planlauf/App.tsx` als Erstes im
Inhaltsbereich, in `src/bereiche/baubetrieb/App.tsx` und
`src/bereiche/projektsteuerung/App.tsx` unter den Hinweisleisten des Bereichs:

* Ließ sich das Register nicht lesen (`useRegisterZustand` nicht `'ok'`): „Das
  Projektregister ließ sich nicht lesen.“ bzw. „Das Projektregister stammt aus
  einer neueren Fassung von KaPlan.“, je mit „Es bleibt unverändert, und dieser
  Bereich gleicht seine Projekte nicht mit den anderen Bereichen ab.“; bei einer
  neueren Fassung dazu „Seite neu laden“.
* Ließ es sich nicht speichern (`useRegisterSpeicherZustand` nicht `'ok'`, 9.1):
  „Projektregister nicht gespeichert.“ mit dem Grund („Der Speicher des Browsers
  ist voll“ bzw. „Der Browser lässt das Speichern nicht zu (etwa durch
  Datenschutzeinstellungen)“) und „Erneut speichern“ (`registerErneutSpeichern`).
  Gelingt das Speichern – über den Knopf, einen weiteren Schreibzugriff oder
  nachdem ein anderes Fenster gespeichert hat (9.1) –, verschwindet der Hinweis
  mit der Meldung „Projektregister gespeichert.“; fiele der Fokus dabei auf
  `body`, setzt ihn `RegisterHinweis` auf sein eigenes Element
  (`tabIndex={-1}`, Klasse `gem-registeranker` ohne Fokusrahmen – auch, wenn der
  Hinweis schon weg ist). Hat das andere Fenster einen Stand gespeichert, den dieses
  nicht lesen kann, entfallen die Änderungen; statt der Erfolgsmeldung
  erscheint dann „Nicht gespeicherte Änderungen am Projektregister verworfen –
  ein anderes Fenster hat einen Stand gespeichert, den diese Seite nicht lesen
  kann.“

### 9.5 Meldungen

| Meldung | Fundstelle | Ursache |
| --- | --- | --- |
| „„…“ übernommen – mit … Projektbeteiligten.“ bzw. „„…“ übernommen.“ | `src/gemeinsam/ProjektBereiche.tsx` (`uebernahmeMeldung`) | Kein Fehler: „Übernehmen in …“ in einem Bereich – in der Baubetriebsplanung nach „Übernehmen“ in der Maske. |
| „„…“ archiviert – es steht in der Projektliste unter „Archiv“.“ | `src/gemeinsam/ProjektBereiche.tsx` | Kein Fehler: „Archivieren“ im Projekt. |
| „„…“ aus dem Archiv geholt.“ | `src/gemeinsam/ProjektBereiche.tsx` | Kein Fehler: „Aus dem Archiv holen“ im Archivhinweis. |
| „Das Projektregister ließ sich nicht lesen. …“ bzw. „Das Projektregister stammt aus einer neueren Fassung von KaPlan. …“ | `src/gemeinsam/RegisterHinweis.tsx` | Gespeichertes Register unlesbar bzw. `version` größer als `REGISTER_VERSION`. |
| „Projektregister nicht gespeichert. …; was die anderen Bereiche von den Projekten wissen müssen (Übernahmen, Archiv, Projektbeteiligte), geht beim Schließen der Seite verloren.“ | `src/gemeinsam/RegisterHinweis.tsx` | Das letzte Speichern des Registers ist gescheitert (`RegisterSpeicherZustand` `'voll'` bzw. `'gesperrt'`, 9.1) – auch nach dem Räumen der Rohkopien. Verschwindet, sobald ein erneuter Versuch gelingt. Speichert ein anderes Fenster das Register, trägt das Fenster seine nicht gespeicherten Änderungen auf dessen Stand nach und versucht es erneut (`eigeneAenderungenNachziehen`); scheitert auch das, bleibt der Hinweis. Ist dessen Stand unlesbar oder aus einer neueren Fassung, entfallen die Änderungen („Nicht gespeicherte Änderungen am Projektregister verworfen – …“). |
| „Das Projektregister lässt sich weiterhin nicht speichern.“ | `src/gemeinsam/RegisterHinweis.tsx` | „Erneut speichern“ ist wieder gescheitert. |
| „Projektregister gespeichert.“ | `src/gemeinsam/RegisterHinweis.tsx` | Kein Fehler: Nach dem Hinweis „Projektregister nicht gespeichert.“ ließ sich das Register wieder speichern. |
| „Nicht gespeicherte Änderungen am Projektregister verworfen – ein anderes Fenster hat einen Stand gespeichert, den diese Seite nicht lesen kann.“ | `src/gemeinsam/RegisterHinweis.tsx` | Während der Hinweis „Projektregister nicht gespeichert.“ stand, hat ein anderes Fenster das Register gespeichert – unlesbar oder aus einer neueren Fassung von KaPlan (`registerZustand`, 9.1). Dessen Stand gilt; neu laden. |

## 10. Angemeldet als – für alle Bereiche

* `src/gemeinsam/benutzer.ts`: `Benutzer` mit `name`, den freiwilligen Kontaktdaten `email`,
  `telefon` und `anschrift` (leer in Ständen vor ihrer Einführung) und
  `farbschema` (`'geraet'` – die Vorgabe, in der Oberfläche „Automatisch“ –, `'hell'`, `'dunkel'`), Schlüssel
  `kaplan-benutzer.v1` im `localStorage`, Vorgabe `STANDARD_NAME = 'Max
  Mustermann'`. Ohne gespeicherten Stand übernimmt `laden` einmalig den ersten
  selbst eingetragenen Namen aus den Beständen des
  Planlaufmanagements, der Projektsteuerung und der Baubetriebsplanung
  (`FRUEHER`; deren Vorgabenamen zählen nicht – auch nicht
  der Demoname „Lena Roth“ der Projektsteuerung).
  `benutzerAendern` ändert Name, Kontaktdaten bzw. Farbschema für alle Bereiche – wechselt der
  Name und nennt der Auftrag keine Kontaktdaten (Sicherung oder Dialog eines anderen Bereichs),
  gehen die der bisherigen Person nicht mit (`OHNE_KONTAKT`) –, `useBenutzer`
  liefert sie der Oberfläche; ein anderes Fenster lädt sie bei einer Änderung neu
  (`storage`-Ereignis).
* Einen Farbmodus für eine Rot-Grün-Sehschwäche gibt es nicht mehr; ein gespeichertes Feld
  `farbmodus` entfällt beim Laden (Planlaufmanagement: `ohneFarbmodus` in
  `src/bereiche/planlauf/store/storage.ts`; die beiden anderen Bereiche bereiten ihre
  Einstellungen bei jedem Laden auf).
* Hell oder dunkel setzt allein `src/shell/Shell.tsx` – aus `useBenutzer()` in einem
  Layout-Effekt, also vor dem ersten Zeichnen
  (`document.documentElement.dataset.farbschema` mit `'hell'` oder `'dunkel'`,
  dazu der Inhalt von `meta[name="theme-color"]` aus `SEITENGRUND`): `istDunkel`
  in `src/gemeinsam/benutzer.ts` liefert für `'hell'` und `'dunkel'` die feste
  Wahl, für `'geraet'` die Medienabfrage `GERAET_DUNKEL`
  (`(prefers-color-scheme: dark)`); bei `'geraet'` hört die Hülle auf deren
  Änderung. Das gilt auch auf der Bereichsauswahl. Ein Skript im Kopf der
  `index.html` setzt denselben Wert schon vor dem Start der Anwendung.
  `src/shared/global.css` kennt dafür keine Medienabfrage, sondern
  `:root[data-farbschema='dunkel']`. Das Farbschema steht nur in
  `kaplan-benutzer.v1`; `useBenutzerAbgleich` zieht es nicht in die Bestände der
  Bereiche nach.
* `src/gemeinsam/AngemeldetAls.tsx`: Knopf „Angemeldet als“ unten in der
  Seitenleiste aller Bereiche – mit Name und Initialen, beim Vorgabenamen (`STANDARD_NAME`) mit „Namen
  eintragen“ und dem Symbol `person` (`aria-label` „Angemeldet als: Namen eintragen“); das Feld „Name“
  des Dialogs ist dann leer, leer übernommen bleibt es beim Vorgabenamen – und Dialog „Angemeldet als“
  (Unterzeile „Name und persönliche Einstellungen – für alle Bereiche“, Tooltip des Knopfs „Name
  und Farbschema – gelten in allen Bereichen“; Name, ggf. eine Einstellung des Bereichs als Haken,
  „Farbschema“ mit den
  Segmenten „Automatisch“, „Hell“ und „Dunkel“ – Hinweis „Helle oder dunkle
  Oberfläche. „Automatisch“ folgt der Einstellung des Betriebssystems.“ –,
  „Übernehmen“) mit dem Hinweis „Gilt in
  allen Bereichen von KaPlan. Bis zur Anmeldung über SSO ist dies eine Angabe
  ohne Kennwort; die Daten liegen lokal in diesem Browser.“ Die Kontaktdaten („E-Mail“, „Telefon“,
  „Anschrift“) zeigt er nur einem Bereich, der mit `kontaktHinweis` sagt, wofür er sie nutzt –
  allein dem Planlaufmanagement; dort heißen Unterzeile und Tooltip „Name, Kontaktdaten und
  persönliche Einstellungen – für alle Bereiche“ bzw. „Name, Kontaktdaten und Farbschema – gelten
  in allen Bereichen“. In den anderen Bereichen bleiben gespeicherte Kontaktdaten unberührt, ein
  anderer Name leert sie. Von anderer Stelle öffnet den Dialog `angemeldetAlsOeffnen` (Prüfliste
  des Pflichtenhefts). Der Dialog öffnet sich über ein Portal auf Seitenebene.
* `src/gemeinsam/useBenutzerAbgleich.ts`: Jeder Store zieht den Namen
  nach jeder Änderung in seinen Bestand nach (Planlaufmanagement:
  `bearbeiter`; Baubetriebsplanung und Projektsteuerung:
  `einstellungen`).
