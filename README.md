# KaPlan

KaPlan gliedert sich in drei getrennte Bereiche, zwischen denen der Startbildschirm wählt:

* **Planlaufmanagement** – Verwaltungssoftware für Planläufe: Projekte,
  Planpakete/Pläne/Planverzeichnisse und die Prozessketten, die diese durchlaufen – mit
  Soll-/Ist-Terminen ab dem tatsächlichen Eingang, parallelen Prüf- und Versandschritten,
  Fristenüberwachung, Terminnachweis je Seite und vorbereiteten Erinnerungs-E-Mails.
* **Baubetriebsplanung** (erster Entwurf) – Monitor für baubetriebliche Anmeldungen von
  Sperrpausen: Projekte mit ihren Anmeldungen, die anpassbare Workflows je Phase durchlaufen –
  SKM, MKM, KM (n-2 & n-1) und KKM (unterjährig) – mit Terminfristen laut Richtlinie,
  Nachhak-Terminen, ausstehenden Erstanmeldungen und dem Anmeldebedarf je Fahrplanjahr.
* **Projektsteuerung** (erster Entwurf) – je Projekt die Projektbeteiligtenliste mit
  projektübergreifenden Funktionen und Besprechungsprotokolle mit Folgeprotokollen.

Die Bereiche arbeiten unabhängig voneinander: eigener Datenbestand, eigener Speicherort im
Browser, eigene Einstellungen, eigener Router. **Projekte und Projektbeteiligte teilen sie sich**
über das Projektregister: Ein Projekt kann in mehreren Bereichen geführt werden, Kontaktdaten und
Funktionen seiner Beteiligten gelten dann überall (siehe
[**Gemeinsame Projekte**](#gemeinsame-projekte)). Der
Startbildschirm begrüßt nach der Tageszeit – „Guten Morgen“ von 5 bis 11 Uhr, „Guten Abend“ ab
18 Uhr, sonst „Hallo“ – mit dem Vornamen aus „Angemeldet als“ (ohne Namen, solange dort keiner
eingetragen ist) und zeigt die Bereiche als Karten mit Symbol, Titel und Untertitel; in einem Bereich führt **Bereich wechseln** unten
in der Seitenleiste zurück. Der Abschnitt **Funktionsumfang** beschreibt das Planlaufmanagement,
die Abschnitte [**Baubetriebsplanung**](#baubetriebsplanung) und
[**Projektsteuerung**](#projektsteuerung) die übrigen Bereiche.

Die früheren Bereiche **Leistungsnachweise** und **Controlling** (mit PIN) gibt es nicht mehr; ihre
Adressen (`#/leistungsnachweise/…`, `#/controlling/…`) führen zur Bereichsauswahl. Was das
Controlling allein konnte – Projekte archivieren und zurückholen –, steht jetzt in den Bereichen.
Der Stand mit beiden Bereichen liegt im Branch
`backup/2026-11-12-mit-leistungsnachweisen-und-controlling`; der im Browser gespeicherte Bestand
der Leistungsnachweise (Schlüssel `leistungsnachweise.data.v1`) bleibt unberührt liegen und wird
nicht mehr gelesen.

Dieser Stand ist ein **lauffähiger Prototyp ohne Datenbank**: Alle Daten liegen lokal im Browser
(`localStorage`). Die Anwendung ist responsiv und als PWA installierbar.

Die Software ist auf die Nutzung durch mehrere Personen ausgelegt:
Jede Person stellt in der Seitenleiste ein, wer sie ist (eigene Funktion im Projekt:
**Planlaufmanagement**). Solange die
Daten lokal im Browser liegen, arbeitet allerdings jeder Arbeitsplatz auf einem eigenen Stand; ein
gemeinsamer Datenbestand setzt den nächsten Schritt – die Anbindung einer Datenbank – voraus. Das Datenmodell ist bereits so geschnitten, dass es später ohne Änderungen an
der Oberfläche auf eine relationale Datenbank umgestellt werden kann.

## Logos

Das Logo von KaPlan heißt „Planebenen“: drei isometrische Ebenen, je Arbeitsbereich eine – oben
Planlaufmanagement, in der Mitte Baubetriebsplanung, unten Projektsteuerung –, daneben der
Schriftzug „KaPlan“. Es gibt vier Zustände:

| Zustand | Wo | Ebenen | Unterzeile |
| --- | --- | --- | --- |
| `neutral` | Startbildschirm (Bereichsauswahl), oben links | alle drei in Blautönen, von hell (oben) nach dunkel (unten) | keine |
| `planlauf` | Kopf der Menüleiste im Planlaufmanagement | die obere blau, die beiden anderen grau | Planlaufmanagement |
| `baubetrieb` | Kopf der Menüleiste in der Baubetriebsplanung | die mittlere blau | Baubetriebsplanung |
| `projekt` | Kopf der Menüleiste in der Projektsteuerung | die untere blau | Projektsteuerung |

In der eingeklappten Menüleiste steht das Symbol allein, im Zustand des Bereichs. Browser-Tab und
App-Symbole sind immer neutral.

Die Oberfläche bindet das Logo nicht als Bilddatei ein, sondern **zeichnet es**: `KaPlanLogo` und
`KaPlanZeichen` in `src/shared/logos.tsx` setzen die Ebenen als Polygone und den Schriftzug als
Text in Outfit, der Schrift der Oberfläche („KaPlan“ in Stärke 600 mit `letter-spacing: -0.01em`,
die Unterzeile in Stärke 300; alle drei Unterzeilen in derselben Größe, die längste –
„Planlaufmanagement“ – so breit wie „KaPlan“). Die Farben sind Tokens in `src/shared/global.css`
und folgen dem Farbschema; das Logo steht **ohne Fläche dahinter**:

| Rolle | Token | Hell | Dunkel |
| --- | --- | --- | --- |
| Ebene des aktiven Bereichs | `--logo-aktiv` | `#1f3f6b` | `#7fa6dd` |
| die anderen Ebenen | `--logo-inaktiv` | `#c3c7cb` | `#454c55` |
| neutral oben | `--logo-neutral-oben` | `#6286ba` | `#b3cbee` |
| neutral Mitte | `--logo-neutral-mitte` | `#30588c` | `#7fa6dd` |
| neutral unten | `--logo-neutral-unten` | `#1f3f6b` | `#5a82bd` |
| Schriftzug „KaPlan“ | `--logo-schriftzug` | `#21426d` | `#e6e8eb` |
| Unterzeile (Name des Bereichs) | `--logo-schrift` | `#3a4049` | `#e6e8eb` |

„KaPlan“ steht im hellen Schema im Blau der Wortmarke Mailänder Consult – eine bewusste Abweichung
von den Vorlagen, in denen der Schriftzug grau ist wie die Unterzeile; im dunklen Schema ist er
hell wie dort.

**Vorlage** sind die mitgelieferten Dateien unter `public/logos/` – sie werden nicht verändert und
von der Oberfläche nicht geladen: `kaplan-logo-<zustand>.svg` (Symbol mit Schriftzug, die Schrift
in Pfade umgewandelt) und `kaplan-symbol-<zustand>.svg` (nur das Symbol), jeweils auch als
`…-dark.svg` für dunklen Grund. Konzept, Farben, Geometrie und Regeln des Schriftzugs stehen in
[`docs/LOGO-ANLEITUNG.md`](docs/LOGO-ANLEITUNG.md), der Anleitung, die mit den Dateien kam. Wer das
Logo ändert, ändert die Polygone bzw. Maße in `src/shared/logos.tsx` und die Tokens in
`global.css` – und tauscht die Vorlagen mit aus. Im selben Ordner liegen
`Druck_DB_InfraGO.png` und `Druck_Mailaender_Consult.png`, die Standardlogos im Druckkopf von
Protokoll und Beteiligtenliste der Projektsteuerung.

Die Symbole für Browser und Betriebssystem liegen unter `public/icons/` – mitgeliefert und bis
auf das Symbol der Taskleiste unverändert übernommen:

| Datei | Verwendung |
| --- | --- |
| `favicon.ico`, `favicon.svg` | Browser-Tab (`index.html`) – die drei Ebenen in Blautönen ohne Hintergrund; `favicon.svg` hellt sich über eine Medienabfrage selbst auf, wenn der Browser dunkel eingestellt ist |
| `apple-touch-icon.png` | `apple-touch-icon` (`index.html`) – dunkelblaue Kachel mit weißen Ebenen, 180 px |
| `app-192.png`, `app-512.png` | Manifest, `purpose: any` – dunkelblaue Kachel mit abgerundeten Ecken und weißen Ebenen (Taskleiste, Startmenü, Desktop-Verknüpfung). Gegenüber der Vorlage sind die Ebenen größer (0,8 statt 0,6 der Kachel) und die Ecken gerundet (Radius 9 von 48); gerastert aus `app-icon-rund.svg` in 192 und 512 px, die Ecken durchsichtig |
| `icon-maskable-512.png` | Manifest, `purpose: maskable` – Ebenen im sicheren Bereich (Android) |
| `app-icon-rund.svg` | Vorlage für `app-192.png` und `app-512.png` – nicht eingebunden |
| `favicon-32.png`, `app-icon.svg` | Mitgelieferte Vorlagen in weiteren Formaten (`app-icon.svg`: die eckige Kachel, Grundlage des maskierbaren und des Apple-Symbols) – nicht eingebunden |

Ein neues Symbol bekommt **neue Dateinamen** (Verweise in `index.html`, `public/manifest.webmanifest`
und `SHELL` in `public/sw.js` anpassen), und der Cache-Name in `public/sw.js` wird hochgezählt –
Browser, Taskleiste und Handy halten Symbole sonst unter dem alten Namen fest.

Die Wortmarke Mailänder Consult in der Kopfzeile (im dunklen Schema weiß dargestellt) stammt aus der Datei `public/mailaender-consult.svg`. Die derzeit
hinterlegte Fassung ist mit der Systemschrift nachgezeichnet. Um das Original zu verwenden, genügt
es, diese Datei durch die Originaldatei zu **ersetzen** – gleicher Name, gleicher Ort; eine
PNG-Datei funktioniert ebenso (`public/mailaender-consult.png`, dann in
`src/shared/logos.tsx` die Konstante `MAILAENDER_DATEI` anpassen). Die Anwendung skaliert die
Datei ausschließlich über die Höhe, das Seitenverhältnis bleibt damit unverändert.

## Starten

```bash
npm install
npm run dev      # Entwicklungsserver auf http://localhost:5173
npm run build    # Produktionsbuild nach dist/
npm run preview  # Produktionsbuild lokal ansehen
npm run typecheck
```

Beim ersten Start wird ein Demodatenbestand mit einem Projekt („Beispielprojekt Nordkreuz“) samt
Funktionen, Besetzungen, Plänen und laufenden Planläufen geladen. Über **Zurücksetzen** (unten in der
Seitenleiste) lässt sich dieser Stand jederzeit wiederherstellen – die Rückfrage sagt, was dabei
verloren geht: alle Projekte, Workflows, Funktionen und Vorlagen des Planlaufmanagements, auch die
eigenen. „Angemeldet als“ samt E-Mail-Nachfrage und die anderen Bereiche bleiben. Ein vorhandener
Bestand behält den früheren Namen des Projekts („Ausbaustrecke Nordkreuz“). Über **Sicherung** lässt
sich der gesamte Bestand als JSON sichern und über **Einspielen** eine solche Sicherung wieder
laden. Vor dem Einspielen nennt eine Rückfrage Projekte, Pläne und Planläufe der Sicherung und
bietet an, den jetzigen Stand vorher zu sichern – denn er wird vollständig ersetzt. Sicherungen
älterer Fassungen werden dabei auf den aktuellen Stand gehoben. *Angemeldet als* bleibt erhalten, es
sei denn, der Name aus der Sicherung wird ausdrücklich übernommen – er gilt dann in allen Bereichen.
Archivierte Projekte sind danach wieder archiviert; was für Projekte gilt, die auch ein anderer
Bereich führt, steht unter [Sicherung, Abgleich und Hinweise](#sicherung-abgleich-und-hinweise).

## Veröffentlichen (GitHub Pages)

Veröffentlicht wird über [`.github/workflows/pages.yml`](.github/workflows/pages.yml). Der Workflow
baut bei jedem Push auf `main` (`npm ci`, `npm run build`) und legt den Build an drei Stellen ab:

1. als **GitHub-Pages-Bereitstellung** – greift bei **Settings → Pages → Build and deployment →
   Source: „GitHub Actions“**,
2. im Branch **`gh-pages`** (nur der Build, ohne Verlauf) – für „Deploy from a branch“ mit
   `gh-pages` und `/ (root)`,
3. im Ordner **`app/`** auf `main` – für „Deploy from a branch“ mit `main` und `/ (root)`.

Bei Pull Requests baut der Workflow nur (einschließlich Typprüfung) und veröffentlicht nichts.
Die Seite erscheint unter `https://mailander-consult-gmbh.github.io/MC-Plan/`.

Zu Variante 3: GitHub liefert dabei den Zweig selbst aus. Die `index.html` im Stamm ist die
Einstiegsdatei für die Entwicklung und verweist auf `/src/main.tsx`, das ein Browser nicht ausführen
kann. Ihr kleines Skript wechselt deshalb nach 1,5 Sekunden auf **`app/`**, wo der eingecheckte Build
liegt (direkt erreichbar unter `…/MC-Plan/app/`). Fehlt dieser Build, erscheint statt einer weißen
Seite ein Hinweis. Der fertige Build selbst leitet nie um – auch nicht, wenn er langsam lädt. `app/` wird auf `main` vom Workflow erneuert und nicht von Hand gepflegt; nur wer
einen anderen Zweig über Pages ansehen will, baut dort selbst:

```bash
npm run build
rm -rf app && cp -r dist app
```

Die Quelle muss auf „GitHub Actions“, `gh-pages` oder `main` stehen. Zeigt „Deploy from a branch“
auf einen anderen Zweig, liefert GitHub dessen Stand aus und überschreibt damit auch die
Bereitstellung des Workflows. Mit „Deploy from a branch“ auf `main` laufen beide Wege parallel –
es gilt, was zuletzt fertig wird; eindeutig ist daher „GitHub Actions“.

Die beiden Wege kommen sich ins Gehege: Ein Branch-Build von GitHub bricht eine noch wartende
Bereitstellung des Workflows ab („Deployment cancelled.“) – nach PR #31 blieb so die Fassung
von PR #30 online, obwohl der Workflow grün war. Der Workflow legt den Build deshalb erst nach
der Bereitstellung unter `app/` ab (der Push dorthin stößt den nächsten Branch-Build an) und
versucht eine abgebrochene Bereitstellung nach 150 Sekunden ein zweites Mal, mit einer Warnung im
Lauf. Bleibt trotzdem ein alter Stand online, lässt sich der Workflow unter **Actions → Pages →
Run workflow** auf `main` von Hand erneut starten.

Die Schreibrechte für die Ablage in `gh-pages` und `app/` fordert der Workflow selbst an
(`permissions: contents: write` im Job `ablage`); die Voreinstellung unter Settings → Actions →
General → Workflow permissions muss dafür nicht geändert werden. Ist `main` gegen direkte Pushes
geschützt, scheitert nur die Ablage in `app/` – der Workflow meldet das als Warnung. Wird der Push
nach `gh-pages` abgewiesen, schlägt der Lauf fehl. Für private Repositories setzt GitHub Pages
einen kostenpflichtigen GitHub-Plan voraus.

Ändert sich die Hülle (Titel, Symbole, Manifest), zusätzlich den Cache-Namen in `public/sw.js`
hochzählen, damit installierte Fassungen die neuen Dateien laden.

Ein Fenster, das vor einer Veröffentlichung geöffnet wurde (Browser-Tab oder installierte App),
zeigt bis zum Neuladen weiter die alte Fassung. Deshalb trägt jeder Build eine Kennung aus Commit
(`GITHUB_SHA` im Workflow) und Bauzeit (`vite.config.ts`): Sie steht als `fassung.json` neben der
`index.html` und im Programm selbst (daneben `dateien.json` mit der Liste der Programmdateien für
den Offline-Start, siehe [Als App installieren](#als-app-installieren-pwa)). Die Anwendung vergleicht beide beim Start, wenn das Fenster
wieder in den Vordergrund kommt, und alle fünf Minuten (`useNeueFassung` in `src/shared/pwa.ts`).
Weichen sie ab, erscheint unten rechts **„Neue Fassung von KaPlan verfügbar“** mit **Neu laden**
und **Später** (`src/shell/NeueFassung.tsx`). Dialoge und die aufgeklappte Seitenleiste liegen
darüber; Meldungen erscheinen oberhalb des Hinweises statt ihn zu verdecken, und der Inhalt erhält
unten zusätzlich die Höhe des Hinweises als Abstand (die Leiste der Sammelaktionen haftet darüber),
sodass sich auch die letzten Schaltflächen
einer Seite über ihn hinaus scrollen lassen (der Hinweis setzt seine Höhe als `--neue-fassung-hoehe`, genutzt von
`.content` und `.start` in `src/shared/global.css`). Welche Fassung läuft, steht am Fuß des
Startbildschirms („Fassung vom …“, im Build des Workflows mit dem Commit).

Technische Voraussetzung für Unterverzeichnisse: Der Build verwendet `base: './'` (relative Pfade).
Ohne diese Einstellung verweisen die Dateien auf `/assets/…` und die Seite bleibt unter einem
Unterverzeichnis wie `…/MC-Plan/` weiß. Die Navigation arbeitet mit Hash-Adressen (`#/planlauf/fristen`), daher
funktionieren Direktaufrufe und das Neuladen ohne zusätzliche Serverregeln.

## Als App installieren (PWA)

Die Anwendung ist eine installierbare Progressive Web App und startet nach dem ersten Aufruf auch
ohne Netzverbindung – die Daten liegen ohnehin lokal im Browser.

* **iPhone/iPad (Safari):** Teilen → *Zum Home-Bildschirm*
* **Android (Chrome):** Menü → *App installieren*
* **Desktop (Chrome/Edge):** Installationssymbol in der Adressleiste

Ein neues App-Symbol übernimmt eine schon installierte App nicht sofort: Chrome und Edge (Android,
Desktop) prüfen das Manifest beim Öffnen und tauschen das Symbol meist innerhalb eines Tages aus,
teils mit Rückfrage. Auf dem iPhone ändert es sich nur, wenn die App neu zum Home-Bildschirm
hinzugefügt wird – die neue App kann dort mit eigenem, leerem Speicher beginnen. **Vor dem
Entfernen einer installierten App deshalb in jedem genutzten Bereich eine Sicherung
herunterladen**; Android und Desktop fragen beim Entfernen, ob auch die Daten gelöscht werden
sollen.

Enthalten sind `manifest.webmanifest`, App-Symbole auf einer dunkelblauen Kachel (`public/icons/`, siehe
[Logos](#logos): 192 und 512 px, maskierbar für Android und Apple-Touch-Icon für iOS) sowie ein Service Worker (`public/sw.js`): Seitenaufrufe werden zuerst aus dem Netz geladen – eine
gültige Antwort ersetzt die zwischengespeicherte Startseite, eine Fehlerseite nicht – und
bei fehlender Verbindung aus dem Zwischenspeicher beantwortet, Programmdateien (gehashte Namen unter
`assets/`) kommen direkt aus dem Zwischenspeicher. Logos und Symbole werden wie Seitenaufrufe zuerst
aus dem Netz geladen – ein unter gleichem Namen ausgetauschtes Logo erscheint also sofort. Damit
KaPlan schon nach dem **ersten** Aufruf ohne Netz startet, legt der Service Worker die Hülle
(`SHELL`) und alle Programmdateien des Builds selbst ab (`vorhalten`) – beim Installieren und bei
jedem Start der Anwendung (Nachricht „vorhalten“ aus `src/shared/pwa.ts`); welche Dateien zum Build
gehören, liest er aus `dateien.json`, die der Build neben die `index.html` schreibt (Plugin
„kaplan-dateien“ in `vite.config.ts`). Gesucht wird im Zwischenspeicher ohne Rücksicht auf
`Vary` (`ignoreVary`), weil die Seite ihre Programmdateien mit `crossorigin` lädt. Startet der Build
trotzdem nicht – ohne Netz vor dem ersten Aufruf oder weil eine Programmdatei fehlt –, zeigt die
`index.html` statt des Hinweises für Entwickler einen Text für Anwender: „KaPlan konnte nicht
starten“ mit „Ohne Netzverbindung startet KaPlan erst, nachdem es auf diesem Gerät einmal mit Netz
geöffnet wurde. …“ bzw. „Die Programmdateien ließen sich nicht laden. …“. Der Hinweis für
Entwickler (die gebaute Anwendung fehlt in `app/`) bleibt für den Fall, dass der Quellcode statt
des Builds ausgeliefert wird. Der Service Worker ist nur im Produktionsbuild aktiv, in der
Entwicklung stört er also nicht.

Die **Seitenleiste** jedes Bereichs ist eine Karte wie die Kacheln des Inhalts. Unter den
Menüpunkten stehen die markierten Projekte **zweizeilig**: neben dem Ordnersymbol oben klein die
Projektnummer, darunter der Name (ohne Projektnummer nur der Name). Der Griff mittig auf
ihrem rechten Rand klappt sie ein und wieder aus: Es bleibt eine schmale Leiste mit den Symbolen der Menüpunkte (der
Name steht im Tooltip, Zähler als kleine Marke am Symbol; im Planlaufmanagement sagen Tooltip und
Name für Bildschirmleser jedes Zählers im Klartext, was er zählt, etwa „Übersicht – 6 eigene
anstehende Schritte“ – aus- wie eingeklappt), darunter – nach einer Trennlinie – die
markierten Projekte ebenfalls als Symbole mit Projektnummer und Namen im Tooltip, dazu das Symbol von KaPlan,
die Initialen der angemeldeten Person und der Bereichswechsel; die Knöpfe der Sicherung und die
Texte stehen nur in der ausgeklappten Leiste. Ob sie eingeklappt ist, merkt sich der
Browser (Schlüssel `kaplan-seitenleiste.v1`) – für alle Bereiche.

Kopfzeile und Inhalt stehen **in einer Flucht**: Der Seitentitel beginnt an der linken Kante der
Kacheln, die Wortmarke Mailänder Consult endet an ihrer rechten – mit aus- wie mit eingeklappter
Seitenleiste. Die Kacheln stehen auf jeder Seite und in jedem Bereich an derselben Stelle; der
Platz des Rollbalkens bleibt dafür stets frei, auch wenn eine Seite nicht rollt (`.topbar-inner`
und `.content-inner` in `src/shared/global.css`, Variablen `--arbeitsbreite` und `--seitenrand`).

Der **Fenstertitel** nennt im Planlaufmanagement die Ansicht, damit sich Tabs, Verlauf und
Lesezeichen unterscheiden lassen: im Projekt Projektnummer und Name („2026-014 Beispielprojekt
Nordkreuz – KaPlan“, in allen Reitern; ohne Nummer nur der Name), im Planlauf dessen Name, auf der
Übersicht „Planlaufmanagement – KaPlan“, sonst der Titel der Kopfzeile (etwa „Fristen &
Erinnerungen – KaPlan“). Im eigenen Fenster der installierten App steht „KaPlan“ vorn („KaPlan –
2026-014 Beispielprojekt Nordkreuz“) – Chromium zeigt in der Fensterleiste einer App nur Titel, die
mit ihrem Namen beginnen, sonst allein den Namen. Auf der Bereichsauswahl, in Baubetriebsplanung und
Projektsteuerung bleibt er „KaPlan“ (`fensterTitel` in `src/bereiche/planlauf/App.tsx`; gesetzt
wird er nur, wenn er sich ändert – der Druck als PDF leiht sich den Fenstertitel als Dateinamen und
stellt ihn danach selbst zurück).

Die Oberfläche ist durchgehend responsiv: Bis etwa 860 px liegt die Seitenleiste als Menü über dem
Inhalt – der Knopf „Menü“ links in der Kopfzeile öffnet sie –, und sie schließt bei jedem Seitenwechsel, auch bei *Zurück*
im Browser oder per Zurück-Geste (`useSeitenleiste` in `src/shared/seitenleiste.tsx`); auf Telefonbreite stehen die Kennzahlen
zweispaltig, die Reiter eines Projekts brechen um, Tabellen scrollen quer bzw. werden – wie die
Fristenliste – zu gestapelten Karten, damit die Schaltflächen erreichbar bleiben. Die Fristenliste
und *Meine To-Dos* des Planlaufmanagements zeigen ihre Schritte auch in einem halb breiten Fenster
als Karten (siehe [Fristen & Erinnerungen](#fristen--erinnerungen)). Ab Tabletbreite
bleibt die Kopfzeile einer Tabelle beim Blättern stehen, solange die Tabelle in ihre Karte passt;
ist sie breiter, scrollt sie quer (`tabellenBreiteBeobachten` in `src/shared/tabellen.ts`, Klasse
`table-scroll-quer`), sodass keine Spalte und keine Schaltfläche abgeschnitten wird. Dialoge sind
auf die sichtbare Höhe begrenzt (`dvh`), ihr Fuß liegt also nicht unter den Leisten mobiler
Browser. Eine neue Seite beginnt oben (`useNachObenBeiSeitenwechsel` in `src/shared/scrollen.ts`);
ein Reiterwechsel innerhalb einer Seite scrollt nicht.

**Fenster über Nacht offen:** Hat ein neuer Tag begonnen, zeichnen Übersicht, Zähler der Seitenleiste,
Listen und Planlauf in allen drei Bereichen von selbst neu – bei der Rückkehr ins Fenster sofort, sonst
innerhalb einer Minute (`useHeute` in `src/shared/tag.ts`, aufgerufen in der `App.tsx` jedes Bereichs).
Offene Dialoge, Eingaben, Auswahl, Filter und die Stelle der Liste bleiben dabei stehen, auch ein mit
„heute“ vorbelegtes Datum in einem offenen Dialog. Die voraussichtlichen Soll-Termine künftiger Schritte –
im Planlauf, in der Langfassung und der Terminmatrix des Exports – rechnet das Planlaufmanagement dabei ab
dem neuen Tag, wie nach einem Neuladen (`termineAb` in `domain/bestand.ts`). Gespeichert wird dadurch nichts.

**Suche mit mehreren Wörtern:** In den Listen des Planlaufmanagements grenzen mehrere Wörter ein – eine
Zeile trifft, wenn jedes Wort irgendwo in ihr vorkommt, gleich in welcher Reihenfolge und ohne Groß- und
Kleinschreibung („LST Signallageplan“ wie „Signallageplan LST“). Eine Zahl oder ein einzelnes Zeichen
gehört zum Wort davor, wenn beides so nebeneinander in einer Angabe einer Zeile steht (Titel, Name des
Pakets …): „Bauabschnitt 1“ zeigt nur diesen und nicht jede Plannummer mit einer 1, „LST 102“ findet auch
„NK-LST-SP-102“. In Planliste und *Planläufe* sind Gewerk und Index eine Angabe – „LST b“ zeigt die
LST-Pläne mit Index b. Leerzeichen am Rand und doppelte zählen nicht (`nachSuche` in `src/shared/suche.ts`).

Aufklappmenüs an Knöpfen – die Haken „Status ändern“ der Baubetriebsplanung und „Erledigt“ des
Planlaufmanagements, die Schrittwahl und die Spaltenfilter der Planliste, „Schritt hinzufügen“ bzw.
„Status hinzufügen“ in den Workflow-Editoren – sind ein gemeinsamer
Baustein (`AufklappMenue` in `src/shared/menue.tsx`): Das Menü öffnet bei Platzmangel nach oben,
bleibt im Fenster und scrollt bei Bedarf selbst; lange Einträge brechen um. Der erste Eintrag
erhält den Fokus, Pfeiltasten sowie Pos1/Ende wechseln den Eintrag; Escape schließt das Menü und
gibt den Fokus an den Knopf zurück. Tab, ein Klick oder Tippen daneben, Scrollen, eine
Größenänderung des Fensters und ein zweiter Klick auf den Knopf schließen es ebenfalls. Nach einer
Wahl kehrt der Fokus an den Knopf zurück, sofern es ihn noch gibt – öffnet die Wahl einen
Dialog, steht er dort und kehrt erst nach dessen Schließen zurück. Ein Doppelklick auf einen Eintrag
wählt ihn einmal: Der zweite Klick löst nichts aus, was danach unter dem Zeiger liegt; ein eigener
Klick gleich nach der Wahl wirkt. Verschwindet der Knopf mit seiner Zeile (ein erledigter Schritt
verlässt die Liste), hält `fokusInListeHalten`
(`src/shared/fokus.ts`) den Fokus in der Liste – siehe *Erledigt-Haken*. Der Erledigt-Haken
einer Zeile der Planlaufliste bleibt dabei derselbe Knopf, auch wenn nach der Wahl nur noch ein
Schritt ansteht (dann fragt er gleich nach Antwort bzw. Tag).

Dialoge sind ebenfalls ein gemeinsamer Baustein (`Modal` in `src/shared/ui.tsx`). Beim Öffnen
behält ein Feld mit `autoFocus` den Fokus; sonst bekommt ihn das erste Eingabefeld (Text, Zahl,
Datum, Auswahlliste), wenn es ohne Scrollen zu sehen ist, ansonsten der Dialog selbst. Kästchen und
Knöpfe erhalten nie den Anfangsfokus, und gescrollt wird dabei nie; ohne Feld mit `autoFocus`
bekommt auf Touch-Geräten immer der Dialog selbst den Fokus, damit sich die Bildschirmtastatur nicht
ungefragt öffnet (ein Feld mit `autoFocus`, etwa in „Angemeldet als“ oder in „Neue Funktion“ der
Projektsteuerung, behält ihn auch dort). Tab und
Umschalt+Tab bleiben im obersten Dialog, Escape und ein Klick daneben schließen nur ihn –
*Sicherung abgleichen* und die Dialoge mit längerer Eingabe bleiben bei einem Klick daneben offen,
damit eine aufwendige Auswahl oder Eingabe nicht verloren geht – im Planlaufmanagement jeder eigene
Dialog des Bereichs, in dem man einen Grund oder mehrere Angaben einträgt oder je Zeile etwas
zuordnet, etwa *Schritt anpassen*, *Neues Projekt*, *Neue Funktion*, der Planpaket-Dialog,
*Schritte erledigen*, *Planlauf abbrechen*, *Workflow ändern und neu starten* (samt den dort
angepassten Schritten), *Zeitraum hinzufügen* und *Soll vorgeben*, der Dialog zum Erledigen eines
Schritts nur, wenn er eine Freigabe- oder Prüfbericht-Nr. erfasst; Rückfragen, Dialoge, in denen man
nur auswählt oder einen einzelnen Wert angibt (etwa *Planpaket zuweisen*, *Gewerk / Planungsphase*
oder *Eingang Soll*), und die Optionen für Druck und Export schließen dort weiter –, ebenso *E-Mail
senden* nach dem Erledigen eines Schritts, das sich danach nicht wieder aufrufen lässt, und das
Ergebnis von *Schritte erledigen …*, solange es *E-Mail senden …* anbietet
(`klickDanebenSchliesst={false}`); der Fokus bleibt dabei im Dialog. Verschwindet
das fokussierte Element, bleibt der Fokus im Dialog. Nach dem Schließen – auch per Klick daneben –
geht er an das Element zurück, von dem der Dialog kam, bzw. an den Knopf des Aufklappmenüs, sofern es
noch da ist; löst ein Dialog einen anderen ab, landet er im neuen und kehrt nach dessen Schließen
dorthin zurück, wo der erste herkam (etwa *Sicherung abgleichen* nach *Sicherung einspielen* an
**Einspielen**).

**Längere Eingaben gehen nicht still verloren** – im Planlaufmanagement fragen die Dialoge, in
denen man mehr einträgt, „Änderungen verwerfen?“ (*Weiter bearbeiten* oder *Verwerfen*), wenn man
sie mit Escape, dem Kreuz oder *Abbrechen* schließt oder die Seite mit „Zurück“ bzw. „Vorwärts“ des
Browsers oder einer anderen Adresse verlassen will; die Seite bleibt dabei stehen, und *Verwerfen*
schließt nur den Dialog. Beim Neuladen und beim Schließen des Fensters fragt der Browser mit seinem
eigenen Hinweis. Gefragt wird nur, wenn wirklich etwas verloren ginge: Ein unveränderter Dialog,
Vorbelegtes, Blättern und eine zurückgenommene Eingabe schließen sofort, Speichern und die Übergabe
an Outlook fragen nicht. Liegen mehrere Dialoge übereinander, fragt nur der oberste mit Änderungen.

| Dialog | gefragt wird nach |
| --- | --- |
| *Neuer Eintrag* | getippten Angaben, geändertem Start, angepassten Schritten, einem daraus angelegten Planverzeichnis – nicht nach der bloßen Wahl von Art, Planpaket, Planverzeichnis oder Workflow |
| *Eintrag bearbeiten*, *Schritt anpassen*, *Funktion bearbeiten* | jeder Änderung |
| *Schritt einfügen*, *Neue Funktion* | getippten Angaben |
| Besetzungsdialog (*Person hinzufügen*, besetzte Funktion, Person ohne Funktion) | geänderten Angaben zur Person – nicht nach einer nur gewählten Funktion oder Person |
| E-Mail-Vorlage | jeder Änderung |
| *E-Mail für Outlook vorbereiten* | geändertem Empfänger, Betreff oder Text, solange die E-Mail nicht an Outlook übergeben oder kopiert ist |
| *Prüfbericht erstellen* | Angaben seit dem Öffnen bzw. dem letzten PDF |
| Assistent des Pflichtenhefts, *Verzug zuordnen* | jeder Änderung |
| *Änderungen vermerken* (Pflichtenheft) | geänderter Wahl oder geändertem Text der Einträge |
| *Workflow ändern und neu starten* | angepassten Schritten |
| *Schritte erledigen* | geändertem Ist (oben oder in einer Zeile), anderer Antwort, eingetragener Nummer, abweichendem Freigabedatum (eine vorbelegte Nummer samt Datum zählt erst, wenn man sie ändert) – nicht nach der bloßen Auswahl der Schritte oder *Erledigt*/*Übersprungen* |
| Vorschauen der Excel-Importe | anders gewählten Zeilen bzw. Funktionen und von Hand zugeordneten Spalten |
| *Sicherung abgleichen* | einer anderen Auswahl als der vorbelegten |

Dialoge mit wenigen Feldern (etwa *Neuer Index*, *Planlauf abbrechen*, *Neues Projekt*) schließen
ohne Rückfrage, ebenso die Dialoge der beiden anderen Bereiche – dort fragt nur der Workflow-Editor
der Baubetriebsplanung.

Die Ablageflächen der Importe (Pläne,
Funktionen, Projektbeteiligte, BBPNeo) sind per Tab erreichbar; Enter oder Leertaste
öffnen die Dateiauswahl. Ebenso sind **anklickbare Zeilen** Tab-Halte (`alsKlickZeile` in
`src/shared/ui.tsx`): Enter oder Leertaste öffnen wie der Klick – im Planlaufmanagement Planläufe,
*Meine To-Dos*, Projekte der Übersicht, Einträge und Planpakete der Planliste, Funktionen und
Personen, in der Baubetriebsplanung die Anmeldungen des Projekts, die Zeilen der Übersicht und der
Anmeldebedarf unter *Termine & Nachhaken*; Knöpfe und Kästchen in der Zeile lösen weiter nur sich
selbst aus. Schließt die Eingabetaste in einem Feld den Dialog ab (*Neues Gewerk*, *Angemeldet
als*, *Neues Projekt* und *Projekt bearbeiten* des Planlaufmanagements – in der Beschreibung
beginnt sie eine neue Zeile –, Freigabe- bzw. Prüfbericht-Nr.), löst sie den Knopf, an den der
Fokus zurückgeht, nicht noch einmal aus (`beiEnter`). Die Dateifelder der Importe werden nach dem
Lesen geleert – eine berichtigte Datei gleichen Namens lässt sich über *Andere Datei wählen* erneut lesen.
Kurzmeldungen am unteren Rand (`src/shared/toast.tsx`) lesen
Bildschirmleser vor, jede neue für sich, auch wenn eine ältere noch steht (`role="status"`,
`aria-atomic="false"`); lange brechen um und bleiben auch auf schmalen Bildschirmen ganz lesbar.
Wie lange eine Meldung steht, richtet sich nach ihrer Länge (`anzeigeDauer`: 2,6 Sekunden bis 40
Zeichen, je weiteres Zeichen 60 ms mehr, höchstens 10 Sekunden); die Zeit läuft erst, wenn die
Meldung gezeichnet ist. Steht beim Erscheinen ein Dialog offen, erscheint sie am oberen Rand des
Fensters statt auf seinen Knöpfen; dort bleibt sie, auch wenn der Dialog inzwischen schließt, und
eine unten stehende bleibt unten, wenn ein Dialog öffnet. Klicks gehen durch eine Meldung hindurch.

## Funktionsumfang

### Projekte
Anlage und Pflege von Projekten (Projektnummer, **G-Nummer** – die Projektnummer der DB, bei Fahrweg
auch eine E-Nummer –, Name,
Beschreibung). Einen Status führt ein Projekt im Planlaufmanagement nicht (mehr) – ein erledigtes
Projekt wird archiviert. Beim Anlegen werden
die projektübergreifenden Funktionen als Projektfunktionen übernommen; ob das neue Projekt gleich
den Stern trägt, steht unter
[Übersicht und Markierung von Projekten](#übersicht-und-markierung-von-projekten). Trägt ein anderes Projekt
des Planlaufmanagements die eingegebene **Projektnummer** schon (verglichen ohne Leerzeichen am Rand
und ohne Groß-/Kleinschreibung), nennt der Dialog es unter den Feldern („Die Projektnummer trägt
schon „…““, ein archiviertes mit „(im Archiv)“) – beim Anlegen wie beim Bearbeiten; anlegen und
speichern lässt sich trotzdem. Die **Stammdaten** des
Projekts stehen in der Karte **Stammdaten** der Projekteinstellungen; jede Eingabe wird sofort
gespeichert. Welche Felder es gibt, bestimmt der **Geschäftsbereich** (Segmente *Personenbahnhöfe*
/ *Fahrweg*): immer Auftraggeber (leer gilt „DB InfraGO AG“ als Vorschlag), Region (Datenmanagement
der DB InfraGO, etwa „Südwest“), Planungsphase, zentraler SharePoint-Ordner und die betroffenen
Strecken (Nummer und Bezeichnung); bei Personenbahnhöfen dazu Bahnhof bzw. Haltepunkt, Kürzel der
Betriebsstelle (Ril 100), Bahnhofsnummer und Stations-km, bei Fahrweg je Strecke der Abschnitt
„von km … bis km …“. Der Geschäftsbereich wählt auch die Vorlage des Pflichtenhefts: Solange das
Projekt eines hat, ist er gesperrt („Steht fest, solange es ein Pflichtenheft gibt – für einen
anderen Geschäftsbereich das Pflichtenheft löschen und neu erstellen.“); ohne Pflichtenheft – auch nach dem Löschen –
und solange noch keiner eingetragen ist, lässt er sich wählen. Die Stammdaten gelten
unabhängig vom Pflichtenheft, das sie über Platzhalter einsetzt; unter dem **zentralen
SharePoint-Ordner** steht, wo es ihn nennt (*Personenbahnhöfe*: „Ein neues Pflichtenheft nennt ihn
im Kapitel „Abwicklung der Planläufe“.“, *Fahrweg*: „Im Pflichtenheft steht er nur, wo der Baustein
„SharePoint zentral“ eingefügt ist.“). Die E-Mail-Texte gelten
projektübergreifend und werden unter **Einstellungen › Vorlagen** in der Seitenleiste gepflegt.

### Funktionen und Gewerke
Im übergeordneten Reiter **Funktionen** werden die projektübergreifenden Funktionen gepflegt. Erste
Ebene der Gliederung ist die **Art der Funktion**: Reiter *Alle* und je Art einer – Auftraggeber
(AG), Projektsteuerung und Planlaufmanagement (PS-PLM), Betrieb, Anlagenverantwortliche (ALV),
Inbetriebnahmeverantwortliche (IBV), Ausführungsplanung (AP), Entwurfsplanung (EP), Prüfer (PSV),
Bauvorlageberechtigte (BVB), Auftragnehmer (AN), Bauüberwachung (BÜW), Abnahme und Sonstige; der
Reiter zeigt das Kurzzeichen, der Name steht im Tooltip. Unter *Alle* trennt eine Gruppenzeile die
Arten. Das **Gewerk** ist die zweite Ebene: ein Filter neben der Suche (*Alle Gewerke*,
*Übergreifend* oder ein Gewerk) und in jeder Zeile ein Abzeichen hinter der Bezeichnung –
„Planprüfer KIB“ ist eine andere Funktion als „Planprüfer LST“. Neue Projekte übernehmen alle
Funktionen der Liste automatisch.

Mitgeliefert sind die Funktionen des **Funktionskatalogs** (`src/gemeinsam/funktionskatalog.ts`),
den Planlaufmanagement und Projektsteuerung gemeinsam führen: die 131 Funktionen der Liste
„Projektbeteiligte“ der Anwender (Arbeitsstand vom 26.11.2026 – sie wird noch ergänzt), dazu der
Fachplaner je Gewerk, den die Workflows nennen, und der Planprüfer im Gewerk EEA – zusammen 141,
etwa Projektleitung (PL),
Projektingenieur (PING), Planprüfer (PSV KIB, PSV LST …), Bauvorlageberechtigter (BVB KIB …),
Auftragnehmer (AN), Bauüberwacher (BÜW-LST …) und die übergreifenden Vermessungs-, Erdungs-,
Schweißtechnischen, Korrosionsschutz-, Gleisgeometrie- und Geotechnischen Prüfer. Jede Funktion
lässt sich in ihrem Dialog einer anderen Art zuordnen (Feld *Art*); eine neue ist mit der Art des
gewählten Reiters vorbelegt, unter *Alle* mit der des Katalogs für ihre Bezeichnung.

Mit dem Katalog haben frühere Bezeichnungen neue Namen bekommen: „Fachtechnischer Prüfer“ heißt
**Planprüfer**, „Bauvorlageberechtiger“ **Bauvorlageberechtigter**, „Bau AN“ **Auftragnehmer** und
„Bauüberwachung“ eines Gewerks **Bauüberwacher** (die übergreifende Bauüberwachung behält ihren
Namen). Vorhandene Bestände stellt die Anwendung beim Laden um – Vorlagen, Funktionen der Projekte,
Workflows, laufende Planläufe und Pflichtenhefte; Kennungen und Besetzung bleiben. Bisher
mitgelieferte Funktionen, die der Katalog nicht mehr führt, entfallen in den Projekten, **wenn sie
unbesetzt sind**; besetzte und selbst angelegte Funktionen bleiben, fehlende Funktionen des
Katalogs kommen hinzu. Die Standard-Workflows wurden mit dem Katalog (Stammdatenfassung 7) nicht
ersetzt, nur umbenannt – Änderungen der Anwender blieben erhalten; seit Stammdatenfassung 8 ersetzt
eine neue Fassung unveränderte Standard-Workflows wieder (siehe [Prozessketten](#prozessketten)).

Das **Planlaufmanagement** füllt stets die angemeldete Person mit ihrem Profil (*Angemeldet als*)
aus. Es steht deshalb weder hier noch im Projekt unter **Funktion** zur Bearbeitung, bleibt aber in
den Workflows als Verantwortlicher wählbar.

Übergreifende Funktionen (z.B. Projektleitung) werden im Projekt einmal besetzt; alle übrigen gehören zu einem oder mehreren Gewerken und werden je Gewerk mit einer
eigenen Person belegt – es gibt also z.B. einen Fachplaner je Gewerk. Beim Start eines Planlaufs
setzt die Anwendung die Verantwortlichen **nach dem Gewerk des Plans** ein: Zwei Pläne nach
demselben Workflow, aber mit unterschiedlichem Gewerk, erhalten unterschiedliche Verantwortliche.

Gewerke zur Auswahl: EEA, KIB, LST, OB, OLA, PT1, PT2, TK, VA – weitere entstehen im Dialog einer
Funktion über den Knopf *Gewerk* neben der Auswahl; sie gelten dann überall. Ist im Filter ein Gewerk
gewählt, bietet *Vorhandene Funktion* an, eine Funktion eines anderen Gewerks in dieses zu übernehmen
(als eigene Funktion, in der Art des Originals; das Kürzel nennt das neue Gewerk), und am Ende der
Seite steht *Gewerk „…“ löschen*.

Jede Funktion trägt eine **Seite für den Verzug** – *Planer*, *Prüfer*, *Auftraggeber*, *PLM* oder
„nicht festgelegt“. Der Terminnachweis rechnet Verzug in Schritten dieser Funktion der Seite zu.
Neue Funktionen erhalten sie aus Art und Bezeichnung vorbelegt (Auftraggeber, Bauvorlageberechtigte
und Bauüberwachung → Auftraggeber, Ausführungs- und Entwurfsplanung → Planer, Prüfer → Prüfer – der
Fachspezialist bleibt Planer –, Planlaufmanagement → PLM, Projektsteuerung → Auftraggeber; in den
übrigen Arten entscheidet die Bezeichnung, meist bleibt sie offen), bis sie von Hand gewählt wird.
Die Listen zeigen die Seite als Abzeichen; fehlt sie, steht dort gelb *Seite offen* – aber nur an
Funktionen, die ein Workflow oder ein Planlauf nennt: Nur für sie zählt die Seite. Dasselbe Feld
gibt es im Projekt unter **Funktion**.

Je Gewerk gibt es eine Bezeichnung nur einmal – hier wie im Projekt, über alle Arten hinweg: Eine
Funktion, die das Gewerk schon führt, weist der Dialog ab („Die Funktion „…“ gibt es bereits.“, ohne
Rücksicht auf Groß- und Kleinschreibung); dieselbe Bezeichnung in einem anderen Gewerk bleibt möglich. Gespeichert wird die
Bezeichnung ohne Leerzeichen am Rand. Wird eine projektübergreifende Funktion **umbenannt**, nennen
auch die projektübergreifenden Workflows – Schritte und E-Mail-Regeln „an Funktion“ – die neue
Bezeichnung, sobald keine übergreifende Funktion mehr die alte trägt. Mit ihnen ziehen die Funktionen
dieser Bezeichnung in den bereits angelegten Projekten mit – in jedem Gewerk, das sie führt –, samt
den Schritten ihrer Planläufe und Projekt-Workflows: Projekte starten Planläufe auch aus den
übergreifenden Workflows und fänden sonst für diese Schritte keine zuständige Person. Führt ein
Projekt die neue Bezeichnung im selben Gewerk schon, bleibt seine Funktion, wie sie ist. Die
Kurzmeldung nennt, wo die Funktion jetzt so heißt („Funktion gespeichert – sie heißt jetzt auch in
3 Workflows und 2 Projekten „…“.“). Führen andere Gewerke die alte Bezeichnung noch, ziehen die
Workflows nicht mit; auch das sagt sie: „Funktion gespeichert – 3 Workflows nennen weiter
„Bauvorlageberechtigter“, bis sie in allen Gewerken umbenannt ist.“

### Funktion (im Projekt)
**Lücken der Zuständigkeit:** Haben offene Schritte laufender Planläufe keine zuständige Person,
steht oben die Karte *Lücken der Zuständigkeit* – je Funktion und Gewerk, wie viele Planläufe und
offene Schritte betroffen sind und wie viele davon gerade anstehen (etwa „Fachplaner · VA“ mit „1
Planlauf, 3 offene Schritte (davon 1 anstehender)“), darunter die Planläufe. **Besetzen …** öffnet
die Besetzung der Funktion, die die Schritte meinen (die des Gewerks, sonst die übergreifende);
führt das Projekt sie weder für das Gewerk noch übergreifend (in anderen Gewerken kann es sie
geben), legt **Funktion anlegen …** sie an (Bezeichnung und Gewerk vorbelegt) und öffnet danach
gleich die Besetzung. Fehlt den Einträgen selbst das Gewerk und führt das Projekt die Funktion nur in
Gewerken, steht dort „Diese Einträge haben kein Gewerk. …“ und **Zur Planliste** statt *Funktion
anlegen …*: Mit dem Gewerk am Eintrag (Auswahl ankreuzen, *Gewerk/Planungsphase …*) gilt die Besetzung
des Gewerks – eine neue übergreifende Funktion gäbe es doppelt. Offen ist jeder Schritt, der weder
erledigt noch übersprungen ist – auch einer, der erst nach einer anderen Antwort an die Reihe käme;
von Hand übernommene Schritte und die des Planlaufmanagements sind keine Lücke. Die Karte
verschwindet, sobald alle Schritte jemanden haben; eine Liste der unbesetzten Funktionen gibt es
bewusst nicht.

Die Seite zeigt die **besetzten Funktionen** – wer im Projekt welche Funktion ausfüllt, wie die
Projektbeteiligten der Projektsteuerung. Ein Projekt führt alle Funktionen des Katalogs, die meisten
unbesetzt; diese große Liste steht **im Hintergrund zur Auswahl**. Gegliedert ist – wie im
projektübergreifenden Reiter *Funktionen* – nach der **Art der Funktion** (Reiter *Alle* und je
Art, in der eine Funktion besetzt ist; unter *Alle* mit Gruppenzeilen), das Gewerk steht als
Abzeichen an der Funktion und als Filter neben der Suche (mit den Gewerken, in denen eine Funktion
besetzt ist). **Person hinzufügen** öffnet die Besetzung: die Funktion aus allen Funktionen des
Projekts wählen und die Person dazu – neu erfasst oder eine, die das Projekt schon führt; sie bekommt
die Funktion zusätzlich. Die Funktion steht in einem **Feld mit Suche** statt in einer Auswahlliste
mit rund 140 Einträgen: Getippt wird nach Bezeichnung, Gewerk, Kürzel, Person oder einer
gleichbedeutenden Bezeichnung des Funktionskatalogs („Prüfsachverständiger“ findet „Planprüfer“),
die Liste darunter
ist nach Art gegliedert, zeigt das Gewerk als Abzeichen, wer die Funktion ausfüllt, und das
Kennzeichen **in Workflows genannt** an jeder Bezeichnung, die ein Workflow oder Planlauf des Projekts
nennt; am Ende steht **+ Neue Funktion anlegen …**. Pfeiltasten und Eingabetaste wählen, Escape
schließt nur die Liste. Ein Klick neben den Dialog verwirft nichts, die Eingabetaste in einem
einzeiligen Feld speichert, und **Speichern und weitere Person** hält den Dialog mit leerem Formular
für die nächste Person offen (Baustein `FunktionsAuswahl` in
`src/bereiche/planlauf/components/FunktionsAuswahl.tsx`). Wer eine
Person **neu erfasst, die das Projekt schon führt** (gleiche E-Mail, ohne E-Mail gleicher Vor- und
Nachname), legt sie nicht stillschweigend doppelt an: Der Dialog „Person schon im Projekt“ fragt, ob
die Funktion dieser Person zusätzlich zugewiesen werden soll – **Funktion zuweisen** nimmt die
vorhandene Person („Was bei der Person schon steht, bleibt; leere Felder werden aus Ihren Angaben
ergänzt.“), *Trotzdem neu anlegen* legt eine zweite an. Je
Funktion steht in der Zeile, wer sie ausfüllt; ein Klick öffnet die Besetzung, in der eine im Projekt
bekannte Person übernommen oder eine neue mit Anrede, Firma, Organisationseinheit (OE), E-Mail,
Telefon, Mobil und Anschrift erfasst
wird – dazu die Felder **SharePoint-Link Eingang** (Ordner, in dem die Unterlagen für die Person
bereitliegen) und **SharePoint-Link Ausgang** (Ordner, in den sie ihre Unterlagen hochlädt) für die
Versandmail; hinterlegte Links stehen als kleine Links unter den Kontaktdaten in der Liste. Jede Funktion wird von genau einer Person ausgefüllt; eine Person kann mehrere Funktionen
haben.

Die **Angaben einer Person gelten überall, wo sie geführt wird** – in allen ihren Funktionen und
über das Projektregister auch in den anderen Bereichen. Das sagt der Hinweis unter der gewählten
Person: „Geänderte Angaben gelten für diese Person überall, wo sie geführt wird. Übernimmt jemand
anderes, hier die Person wählen oder „– neue Person erfassen –“.“ Überschreibt man in der Besetzung
einer Funktion Vorname, Nachname oder E-Mail der Person (ein bisher leeres Feld zu füllen oder nur
die Groß- und Kleinschreibung zu ändern, zählt nicht), fragt der Dialog „Name oder E-Mail geändert“
nach: **Angaben berichtigen** – dieselbe Person, die Kurzmeldung sagt „Angaben von … berichtigt.“ –
oder **Neue Person anlegen**: Sie übernimmt die Funktion, die bisherige bleibt mit ihren Angaben im
Projekt. Die neue Person bekommt nur Vorname, Nachname, E-Mail und jedes Feld, das im Formular
geändert wurde; alles Unveränderte bleibt leer – auch Firma, OE, Anschrift und SharePoint-Links,
selbst bei gleicher Firma (`angabenFuerNeuePerson` in `domain/besetzung.ts`). Was nicht übernommen
wird, nennt die Rückfrage („Die neue Person bekommt nur Name, E-Mail und was Sie im Formular
geändert haben – nicht übernommen werden Anrede, Telefon und Notiz von …“). Ist die E-Mail-Adresse
unverändert, weist sie darauf hin: „Beide Personen hätten dieselbe E-Mail-Adresse (…). Anlegen geht
trotzdem – etwa für ein gemeinsames Postfach.“ Führt das Projekt die neue Person schon, fragt danach „Person schon im Projekt“ – die
abgelöste Person zählt dabei nicht mit, und die vorhandene wird nur mit dem Eingegebenen ergänzt,
nicht mit Angaben der bisherigen. Von den Personen ohne Funktion aus pflegt der Dialog
ausdrücklich die Angaben der Person und fragt nicht.

Gibt eine Besetzung **offene Schritte laufender Planläufe an eine andere Person**, fragt der Dialog
„Zuständigkeit wechselt“ vorher, wie viele es sind und wie viele davon gerade anstehen („Damit gehen
2 offene Schritte in 1 laufenden Planlauf von … an … – 1 davon steht gerade an.“). Mit dem Haken
*Anstehende Schritte bei … lassen* bleibt die bisherige Person an den anstehenden Schritten von Hand
eingetragen (das Änderungsprotokoll vermerkt „Zuständig für „…“ bleibt von Hand: …“), die übrigen
offenen gehen an die neue; **Besetzung wechseln** speichert, und die Kurzmeldung nennt, wie viele
Schritte übergeben wurden und wie viele bei der bisherigen Person bleiben. Die Rückfrage nennt die
betroffenen Schritte mit Planlauf (die ersten acht, dann „und … weitere“).

**Besetzung aufheben** (in der Besetzung einer Funktion) fragt ebenso vorher: Verliert die Person
dadurch offene Schritte laufender Planläufe, nennt „Zuständigkeit wechselt“ sie, mit demselben Haken
für die anstehenden; **Besetzung aufheben** in der Rückfrage hebt auf. Die Kurzmeldung „Besetzung
aufgehoben – die Person bleibt im Projekt.“ nennt dann, wie viele offene Schritte abgegeben wurden
und wie viele bei der Person bleiben.

**Person ersetzen** (in der Besetzung einer Funktion, nicht beim Planlaufmanagement): Scheidet eine
Person aus – etwa bei einem Prüferwechsel –, übernimmt eine andere **alle ihre Funktionen auf
einmal**: eine Person aus dem Projekt (sie behält ihre Funktionen und bekommt diese dazu) oder eine
neu erfasste (*Übernimmt*; führt das Projekt sie schon, fragt der Dialog wie beim Hinzufügen). Der
Dialog nennt die Funktionen und wie viele offene Schritte laufender Planläufe dadurch die Person
wechseln, mit demselben Haken für die anstehenden (sonst: „Kein offener Schritt eines laufenden
Planlaufs wechselt dadurch die Person.“); **Funktionen übergeben** speichert. Die ausscheidende
Person bleibt ohne Funktion im Projekt – erledigte Schritte nennen sie weiter –, die Kurzmeldung
sagt es („… steht jetzt unter „Personen ohne Funktion“.“).

Die unbesetzten Funktionen erscheinen im Projekt nur in dieser Auswahl – an der unbesetzten Funktion
eines Gewerks steht dort, wer über die übergreifende Funktion einspringt („es gilt die übergreifende
Funktion: …“). Eine besetzte Funktion lässt sich über den Stift bearbeiten (Bezeichnung, Kürzel,
Art, Gewerk, Seite) und dort auch **löschen**; das Löschen nimmt sie auch aus der Auswahl. Die
Rückfrage *Funktion löschen?* nennt die Person, die sie ausfüllt, und was mit deren offenen Schritten
laufender Planläufe geschieht („… füllt sie aus: 6 offene Schritte in 1 laufenden Planlauf haben
danach niemanden – 1 davon steht gerade an.“ bzw. „… gehen an …“, wenn die übergreifende Funktion
einspringt); die Kurzmeldung danach nennt dieselbe Zahl („Funktion gelöscht – 6 offene Schritte jetzt
ohne Person.“). Wer nur eine Person aus ihrer Funktion nehmen will, hebt in der Besetzung (Klick auf
die Zeile) die Besetzung auf – darauf weist die Rückfrage hin.

Ein weiteres Gewerk entsteht im Dialog einer Funktion über den Knopf *Gewerk* neben der Auswahl;
gelöscht wird ein Gewerk im Reiter *Funktionen* im Hauptmenü (*Gewerk „…“ löschen*, sobald dort im
Filter ein Gewerk gewählt ist) –
der Dialog nennt vorher, welche Funktionen und Besetzungen damit entfallen. Gewerke gelten projektübergreifend: angelegt oder gelöscht wird überall, also auch im
Reiter *Funktionen* im Hauptmenü, und jedes Gewerk des Projekts steht in der **Planliste** für Pläne,
Planverzeichnisse und Planpakete zur Auswahl – darüber findet ein Planlauf die Verantwortlichen seines Gewerks.
Eine weitere Funktion entsteht in der Auswahl über *+ Neue Funktion anlegen …* und ist dort gleich
gewählt; eine Suche ohne Treffer meldet „Keine Funktion gefunden“ und bietet kein
Anlegen an. Füllt im Projekt noch niemand eine Funktion aus, steht „Noch keine Funktion besetzt“
mit *Person hinzufügen*; treffen Art und Gewerk zusammen keine besetzte Funktion, „Keine Funktion
besetzt“. Die Zuweisung einer Funktion kann beim Hinzufügen einer Person offen bleiben und später
nachgeholt werden. Personen ohne Funktion –
aus einem Import, nach einem Wechsel oder bewusst ohne Zuordnung – stehen in einer eigenen Liste
darunter; ein Klick weist ihnen eine Funktion zu, das Papierkorb-Symbol rechts löscht sie aus dem
Projekt. Das Planlaufmanagement erscheint auf dieser Seite nicht – es ist immer die angemeldete Person.

Wird eine Funktion des Projekts **umbenannt**, nehmen die Planläufe des Projekts die neue
Bezeichnung mit: die Schritte, für die die Besetzung genau dieser Funktion gilt (die besetzte des
Gewerks ihres Eintrags, sonst die besetzte übergreifende – siehe
[Zuständigkeiten](#zuständigkeiten)), samt ihren E-Mail-Regeln „an Funktion“ – sie blieben sonst
ohne zuständige Person. Die Workflows des Projekts ziehen mit, wenn im Projekt keine Funktion mehr die
alte Bezeichnung trägt. Führt das Projekt die neue Bezeichnung im Gewerk eines Laufs schon, gilt
dort danach die Funktion des Gewerks: Die Schritte ziehen trotzdem mit und gehen an deren Person –
dieselbe, die ein neuer Planlauf dieses Gewerks bekommt. Wechselt die Funktion zugleich das Gewerk,
behalten die Läufe, für die sie nicht mehr gilt, die alte Bezeichnung. Das Änderungsprotokoll fasst das je Lauf zusammen
(„Funktion von 6 Schritten geändert: …“). Die projektübergreifenden Workflows ziehen nicht mit –
sie gelten für alle Projekte. Nennen Workflows, aus denen das Projekt Planläufe startet, die alte
Bezeichnung weiter, ohne dass das Projekt dafür noch eine Funktion hat, sagt es die Kurzmeldung:
„Funktion gespeichert – 3 Workflows nennen weiter „Projektleitung“; neue Planläufe daraus haben für
diese Schritte keine zuständige Person.“ Dann die Funktion im Workflow anpassen oder die Person im
neuen Planlauf von Hand eintragen.

**Excel-Import:** Je Zeile *Art · Gewerk · Funktion · Kürzel · Anrede · Vorname · Name · Firma · OE ·
Telefon · Mobil · Email · Straße · Nr. · PLZ · Ort · Notiz · SharePoint Eingang · SharePoint Ausgang*.
Pflicht ist nur der Name. Die
Spalte *Art* ist optional (Kurzzeichen oder Name einer Art, etwa „PSV“ oder „Prüfer“): Eine Funktion,
die der Import anlegt, bekommt sie, ohne Angabe die des Funktionskatalogs; eine vorhandene Funktion
behält ihre Art, und die Vorschau sagt es, wenn die Datei eine andere nennt. Eine **frühere
Bezeichnung** – Listen nach der Vorlage vor dem Funktionskatalog nennen „Fachtechnischer Prüfer“,
„Bauvorlageberechtiger“ oder „Bau AN“, in einem Gewerk auch „Bauüberwachung“ – meint die Funktion,
die heute anders heißt: Die Zeile besetzt „Planprüfer“, „Bauvorlageberechtigter“, „Auftragnehmer“
bzw. „Bauüberwacher“, und die Vorschau sagt, wie die Funktion jetzt heißt. Führt das Projekt die
frühere Bezeichnung selbst noch, gilt sie wörtlich. Erkannt wird eine Funktion außerdem
– in dieser Reihenfolge – an einer **gleichbedeutenden Bezeichnung** (eine kleine Tabelle im
Funktionskatalog: „Prüfsachverständiger“ und „PSV“ meinen „Planprüfer“, „BVB“ meint
„Bauvorlageberechtigter“), an der **vollen Bezeichnung mit Gewerk** („Planprüfer TK“, auch „Planprüfer
(TK)“, ohne Spalte *Gewerk*; nennt die Zeile ein Gewerk, muss es dasselbe sein) und an einem
**eindeutigen Kürzel** („PSV KIB“; mit Gewerk in der Zeile auch ohne den Gewerkzusatz). Geraten wird
nicht: Ist der Text das Kürzel mehrerer Funktionen, sagt es die Vorschau (ohne Gewerk gilt nur die
eine übergreifende darunter) – auch dann, wenn er sich als volle Bezeichnung lesen ließe („PSV OLA“
tragen „Planprüfer OLA“ und „Planprüfer Erdung OLA“). Legte eine Zeile danach eine **neue Funktion an, die kein Workflow
nennt** – Schritte fänden diese Person nicht –, warnt die Vorschau in Orange („kein Workflow nennt
„…“ – meinten Sie „…“?“) und bietet in der Spalte *Funktion* je Zeile ein Feld mit Suche
(`FunktionsAuswahl`): *Neue Funktion anlegen* (Vorgabe), *Ohne Funktion – nur die Person
hinterlegen*, die Vorschläge unter *Meinten Sie …*
(nach Kürzel, gleichbedeutender Bezeichnung, enthaltenen Wörtern und Tippfehlern, die Funktionen
im Gewerk der Zeile und die, die ein Workflow nennt, zuerst) und alle Funktionen des Projekts nach
Art. Nennt die Zeile kein Gewerk, wohl aber ihr Text – als Kürzel („Planer LST“, „LST-Planer“) oder
ausgeschrieben („Planer Oberleitung“) –, stehen die Funktionen dieses Gewerks vorn: „Planer LST“
schlägt „Fachplaner LST“ vor, „Prüfer KIB“ „Planprüfer KIB“; ebenso, wenn die Spalte *Gewerk* es
ausschreibt. Ist kein Gewerk zu erkennen und führt das Projekt die Bezeichnung in mehreren
(„Planer“), nennt der Hinweis nur sie („meinten Sie „Fachplaner“? Bitte das Gewerk in der Spalte
„Funktion“ wählen“). Das sind Vorschläge – übernommen wird erst, was in der Zeile gewählt ist. Die
Kurzmeldung nennt danach, wie viele angelegte Funktionen kein Workflow nennt. Die Wahl **merkt sich
das Projekt** beim Übernehmen, auch „Ohne Funktion“, und wählt sie beim nächsten Import für dieselbe
Angabe in *Funktion* und *Gewerk* vor – sichtbar in der Zeile und dort zu ändern; *Neue Funktion
anlegen* hebt sie auf. Wählen Zeilen mit derselben Angabe Verschiedenes, merkt es sich nichts, und
heißt die gewählte Funktion inzwischen anders, steht sie in einem anderen Gewerk oder ist sie
gelöscht, fragt der Import wieder. Personen, die
es im Projekt schon gibt, werden aktualisiert; eine leere Zelle oder fehlende Spalte heißt „keine
Angabe“ und lässt stehen, was bei der Person schon eingetragen ist (Telefon, Firma, Anschrift,
SharePoint-Links …), mehrere Zeilen derselben Person ergänzen einander. Ein über mehrere Zeilen
**verbundener Wert** („Firma“ über drei Personen) gilt für jede davon; ein verbundener Name ist eine
Person mit den Funktionen aller dieser Zeilen. Erkannt wird eine Person
an ihrer E-Mail; fehlt die E-Mail in der Zeile oder bei der bekannten Person, entscheidet der Name,
wenn er genau eine Person trifft – im Projekt und in der ganzen Datei, gleich in welcher
Reihenfolge die Zeilen stehen; trifft er mehrere, entsteht eine neue Person, und die Vorschau
sagt es. Teilen sich **mehrere Personen eine E-Mail** („planung@…“) – die Datei nennt unter ihr
verschiedene Namen, oder das Projekt führt sie schon bei mehreren –, entscheidet auch dort der Name:
Jede bleibt eine eigene Person mit ihren Funktionen, und der Hinweis jeder dieser Zeilen sagt es
(„E-Mail bei mehreren Personen – sie werden getrennt geführt“). Als Kurzform derselben Person gilt
dabei nur, was sicher ist – für Thomas Weber „Weber“, „T. Weber“, „Weber Thomas“ und „Thomas M.
Weber“ –, und auch das nur, solange nicht noch eine andere Person gemeint sein könnte, etwa Tanja
Weber. Im Zweifel entsteht eine weitere Person: Peter und Hans-Peter Sommer sind zwei, und eine
Zelle für mehrere („Brandt / Falk“) steht neben Brandt und Falk für sich. Wen die Datei ohne E-Mail
nennt, das Projekt aber unter der gemeinsamen führt, zählt mit und bleibt ebenso eine eigene Person.
Nennt die Datei unter der E-Mail nur einen Namen und führt das Projekt sie bei einer Person, ist es
diese, auch wenn sie anders heißt (nach einer Heirat etwa). Ändert der Import die **Firma** einer
vorhandenen Person, nennt der Hinweis beide: „Firma ändert sich: „Ingenieurbüro Berger“ → „Alpha
Ingenieure GmbH““ – ohne E-Mail könnte ein Namensvetter einer anderen Firma gemeint sein; andere
Groß-/Kleinschreibung oder Leerzeichen sind keine Änderung. Zeilen ohne Namen entfallen. Die
erfundenen Personen der **Vorlage** übernimmt der Import nicht („4 Beispielzeilen der Vorlage werden
nicht übernommen.“), auch nicht aus einer früher heruntergeladenen – erkannt an Name und E-Mail
zugleich (`istFunktionsBeispiel` in `domain/importVorlagen.ts`); wer eines davon ändert, hat eine eigene
Zeile. Führt die Datei nur sie, steht statt der Vorschau „Die Datei enthält nur die Beispielzeilen der
Vorlage.“

Stellt ein Büro seine **E-Mail-Adressen** um, bleibt die Person trotzdem dieselbe: Sie behält
Anrede, Anschrift und SharePoint-Links, kein Schritt wechselt, und der Hinweis nennt beide Adressen
(„E-Mail ändert sich: „m.berger@alpha.example“ → „m.berger@beta.example““). Dafür muss außer dem
vollen Namen auch eine ihrer Funktionen, die Mobilnummer oder die Firma stimmen, im Projekt darf
niemand sonst so heißen, und die Liste darf bei dem Namen nur eine Adresse nennen und die bisherige
nicht mehr. Sonst ist eine andere E-Mail eine andere Person – auch bei abgekürztem Vornamen
(„M. Berger“), widersprechender Anrede und beim eigenen Kontakt.

Hat die Liste **keine Spalte *Vorname***, steht in *Name* meist der volle Name: Der Import trennt
ihn in Anrede, Vor- und Nachname (`domain/personenName.ts`) – „Berger, Thomas“, „Dr. Sabine Klein“,
„Frau Petra Lang“, „Anna von der Heide“; ein Titel gehört zum Vornamen. Über der Vorschau steht es
mit einem Beispiel aus der Datei (sofern eine der Personen danach so heißt), in der Spalte *Person*
steht der Nachname fett. Getrennt wird nur,
was sicher ein Name ist: Firmen („Ingenieurbüro Klein GmbH“), Stellen, „N.N.“, mehrere Personen in
einer Zelle („Herr Kern, Frau Lenz“, „Kern und Lenz“) und Namen mit Zusatz („Katrin Berger
(Vertretung)“) bleiben ganz im Nachnamen, und heißt die Spalte „Nachname“, trennt nur ein Komma. Ein
Nachname, der ohne Komma vorn steht („Klein Sabine“), ist nur in Großbuchstaben zu erkennen („KLEIN
Sabine“); an einer Person, die das Projekt über die E-Mail schon kennt, ändert die Reihenfolge
nichts. Zwei bloße Nachnamen am Komma („Kern, Lenz“) liest der Import als „Nachname, Vorname“. Beim
Wiedererkennen zählen Anrede und Titel dann nicht – „Dr. Sabine Klein“ ist die vorhandene Sabine
Klein, auch ohne E-Mail; „Herr Klein“ und „Frau Klein“ bleiben zwei Personen –, und eine
**vorhandene Person behält ihren Namen**, solange die Liste denselben nennt, auch abgekürzt („Klein,
S.“) oder nur mit dem Nachnamen, selbst wenn er aus zwei Wörtern besteht („Müller Lüdenscheidt“).
Steht dort etwas, das sich nicht trennen lässt, bleibt der Name ebenfalls, und der Hinweis der Zeile
sagt es. Stand ihr voller Name bisher ganz im Nachnamen (so legten ihn frühere Fassungen an), wird
er beim nächsten Import dieser Person getrennt, ebenfalls mit Hinweis. Heißt eine vorhandene Person
nach dem Import anders, nennt es jede Liste, auch eine mit Spalte *Vorname*: „Name ändert sich:
Sabine Klein → Sabine Maier“. Listen mit Spalte *Vorname* übernimmt der Import sonst, wie sie sind;
nennt eine Zeile darin den vollen Namen nur in *Name*, behält eine darüber erkannte Person ihre
Aufteilung in Vor- und Nachname.

Die **Anschrift** entsteht aus Straße, Nr., PLZ und Ort: Eine vorhandene Anschrift ersetzt
nur eine Zeile, die Straße und Ort nennt; eine Teilangabe (etwa nur der Ort) füllt eine leere
Anschrift, sonst bleibt die bisherige. **„Nr.“ ist nur rechts von *Straße* (oder *Str.*) die
Hausnummer** – sonst zählt die Spalte meist die Zeilen durch und steht unter „Nicht erkannte Spalten“,
ebenso neben einer Spalte *Straße / Nr.*, die die Hausnummer schon nennt; „Hausnummer“ und „Hausnr.“
gelten überall, und über **Spalten zuordnen …** lässt sich auch eine andere „Nr.“ als Hausnummer wählen. Eine
Hausnummer allein ergibt keine Anschrift. Eine Funktion, die die
Datei vergibt, verliert ihre bisherige Besetzung – auch wenn die bisherige Person selbst in der
Datei steht. Nennt die Datei dieselbe Funktion in mehreren Zeilen mit verschiedenen Personen – etwa
die Vertretung unter der Hauptperson –, behält sie, wer sie heute hat; steht er bei dieser Funktion
nicht dabei, gilt die erste Zeile. Die Personen der übrigen Zeilen vergeben sie nicht, und der
Hinweis sagt, wer sie hat („Funktion bleibt bei …“ bzw. „Funktion geht an …“). Eine
Postleitzahl im Excel-Format „Postleitzahl“
(Zahlenformat aus Nullen) behält ihre führende Null. Gewerke und Funktionen, die es noch nicht gibt, werden
beim Import angelegt – ein Gewerk nur für eine Zeile mit Funktion. Weil ein neues Gewerk für alle
Projekte gilt und die Schritte die Person darin nicht fänden („Oberleitung“ statt „OLA“), sagt es
jede betroffene Zeile in Orange („Gewerk „…“ unbekannt – wird für alle Projekte angelegt“), der
Hinweis oben zählt sie („… ein Gewerk, das es noch nicht gibt – es entstünde für alle Projekte. Ist
ein vorhandenes gemeint, wählen Sie die Funktion dieses Gewerks in der Spalte „Funktion“.“), und die
Zeile bietet dieselbe Wahl einer vorhandenen Funktion wie oben. Ein Gewerk, das die Datei nur anders
schreibt als die Gewerkeliste („kib“ statt „KIB“), ist dasselbe Gewerk und legt keine zweite
Funktion an. „Übergreifend“ steht für
Funktionen ohne Gewerkbezug. Eine optionale Spalte
*Seite* setzt die Seite für den Verzug – bei neuen Funktionen (sonst gilt die Vorbelegung) und bei
vorhandenen, wenn sie abweicht. Erlaubt sind „Planer“, „Prüfer“, „Auftraggeber“ (oder „AG“), „PLM“ (oder
„Planlaufmanagement“) und „nicht festgelegt“ (oder „offen“, „keine“); eine andere Angabe übernimmt der
Import nicht, und die Vorschau sagt es. Die Vorschau nennt je Zeile die Art, was angelegt wird, wen eine Besetzung
ersetzt, welche Seite sich ändert, wo eine unvollständige Anschrift nicht übernommen wird und
welche Zeile eine mehrfach genannte Funktion nicht vergibt. Nennt eine Zeile **kein Gewerk**, legt
bzw. besetzt sie die übergreifende Funktion; führt das Projekt die Bezeichnung auch je Gewerk (etwa
„Planprüfer“) oder ist sie neu, sagt die Vorschau es („ohne Gewerk – „…“ wird als übergreifende
Funktion übernommen (gilt in jedem Gewerk ohne eigene Besetzung)“) – oft ist es ein Versehen.
„Übergreifend“ in der Zelle und eine in der Vorschau gewählte Funktion bleiben ohne Hinweis. Wie im
Planlisten-Import darf die Liste auf einem späteren Blatt der Mappe stehen (vorgewählt ist das
erste, auf dem KaPlan die Kopfzeile an der Spalte *Name* erkennt; bei mehreren Blättern mit Inhalt
steht das Feld **Tabellenblatt**), Titelzeilen oder ein Kopfblock dürfen über den
Spaltenüberschriften stehen, die Vorschau nennt nicht erkannte Spalten, und **Spalten zuordnen …**
ordnet sie von Hand zu (gemerkt je Projekt, sobald der Import übernommen wird). Auch hier liest
KaPlan ohne Rückfrage nur eine erkannte Kopfzeile: Ist sie nur vermutet, steht statt der Vorschau
die Meldung – „Die Spalte „Name“ wurde nicht gefunden. …“ oder, wenn die vermutete Zeile *Name*
nennt (etwa „Name“ neben dem Namen des Projekts auf einem Deckblatt), „Die Spaltenüberschriften
sind nicht sicher erkannt. KaPlan vermutet sie in Zeile …“ –, bis **Zuordnung übernehmen** in
**Spalten zuordnen …** die dort gewählte Zeile bestätigt. Erkannt
werden auch „Firma / Büro“ und eine Spalte *Anschrift* mit der ganzen Anschrift (sie gilt, wenn die
Zeile nicht Straße und Ort nennt, und ersetzt dann wie diese eine vorhandene). Bleibt ein Feld damit
leer, gelten weitere Überschriften üblicher Beteiligtenlisten: *Ansprechpartner* und *Vor- und
Nachname* (nur ohne eine Spalte *Vorname*), *Telefon-Nr.*, *Tel.-Nr.*, *Mobil-Nr.*, *Mobilnummer*,
*E-Mail-Adresse*, *Str.*, *Straße / Nr.* (auch *Straße / Hausnr.*, *Straße und Hausnummer*),
*PLZ / Ort* (eine eigene Spalte *PLZ* zählt daneben nicht noch einmal), *Bemerkungen* und *Anmerkung*.
„Kontakt“, „Aufgabe“ und „Titel“ sind mehrdeutig und bleiben nicht erkannte Spalten.

Gehen mit dem Import **offene Schritte laufender Planläufe an eine andere Person**, sagt es ein Kasten
über der Vorschau, wie beim Besetzen von Hand: „Mit diesem Import gehen 8 offene Schritte in 1 laufenden
Planlauf an eine andere Person – 1 davon steht gerade an.“ Wen die Liste in einer Funktion ersetzt, sonst
aber nicht nennt, obwohl ihm noch Funktionen bleiben, führt der Kasten mit auf („Ersetzt, aber nicht in der
Liste: Petra Lang (bleibt Fachplaner TK).“) – oft ist er ausgeschieden, und die Liste hat eine davon
vergessen. Mit dem Haken *Anstehende Schritte bei der
bisherigen Person lassen* (ohne Haken vorbelegt; nur, wenn einer der Schritte ansteht) bleibt die
bisherige Person an den anstehenden von Hand eingetragen, die übrigen gehen an die neue. Gezählt wird für
die ganze Liste, nicht je Zeile, und nach jeder Wahl in der Spalte *Funktion* neu; wechselt kein
Schritt, gibt es keinen Kasten. Zeilen, deren Hinweis nur sagt, wen sie ersetzen, zählt der Hinweis
„… Zeilen mit Hinweisen“ daneben nicht noch einmal. Die Kurzmeldung nennt die übergebenen Schritte
(„…, 8 offene Schritte übergeben.“).

Übernommen wird alles in einer Änderung. Ein unerwarteter Fehler ändert nichts: Der Dialog bleibt mit
Datei und Auswahl offen und meldet „Die Zeilen ließen sich nicht übernehmen – Funktionen und Personen sind
unverändert.“

### Planliste
Planbestand aus Plänen, Planpaketen und Planverzeichnissen im Reiter **Planliste**. Je Eintrag
werden Plancodierung, Titel, Index (standardmäßig leer), Gewerk (EEA, KIB, LST, OB, OLA, PT1, PT2, TK,
VA oder freie Eingabe), Planungsphase (Entwurfs-, Genehmigungs- oder Ausführungsplanung, ebenfalls frei ergänzbar),
der Soll-Termin für den Eingang und eine Bemerkung geführt. Plancodierung, Index, Titel, Gewerk und
Planungsphase – beim Planpaket Name, Kurzzeichen und Gewerk – werden ohne Leerzeichen am Rand
gespeichert, damit der Name des Planlaufs, die Besetzung nach Gewerk und das Wiedererkennen im
Excel-Import stimmen. Ein Gewerk, das nur anders geschrieben ist als in der Gewerkeliste („lst“
statt „LST“), ist dasselbe: Gespeichert wird es – im Dialog eines Eintrags, im Planpaket, in der
Sammelaktion *Gewerk/Planungsphase …* und im Excel-Import – in der Schreibweise der Liste
(`gewerkWieInListe`), und die Besetzung nach Gewerk (Funktion des Schritts, zuständige Person,
Seite im Terminnachweis) sieht über Groß- und Kleinschreibung hinweg (`gleichesGewerk` in
`domain/engine.ts`). Bestände einer früheren Fassung stellt KaPlan beim ersten Start mit Fassung 20
einmal um (Rohkopie vorher): Gewerke an Einträgen, Funktionen und Zuordnungen der Kontakte, die sich
nur in der Schreibweise von der Gewerkeliste unterscheiden, erhalten die der Liste. Entstünde dabei
eine zweite Funktion gleicher Bezeichnung und gleichen Gewerks, bleibt die Funktion, wie sie ist –
zusammengeführt wird nichts.

Ein Gewerk, das das Projekt nicht führt – weder in der Gewerkeliste noch an einer seiner Funktionen,
etwa „Oberleitung“ statt „OLA“ –, lässt sich weiter eintragen, das Feld *Gewerk* **weist aber darauf
hin**: „Dieses Gewerk führt das Projekt nicht – für ein neues Gewerk gibt es noch keine Funktionen,
Schritte bleiben ohne Person, soweit keine übergreifende Funktion besetzt ist. Vorhanden: …“ mit den
Gewerken des Projekts – höchstens zwölf, dann „… und 5 weitere“ (im Planpaket ohne die Folge für die
Schritte – sein Gewerk ordnet nur). Der Hinweis sperrt nichts und schlägt kein Gewerk vor. Er
erscheint schon beim Tippen, sobald die Eingabe kein Anfang eines Gewerks des Projekts mehr ist
(„Obe“ in einem Projekt mit OB und OLA) – er steht also, bevor man anlegt, und sein Text ändert sich
beim Weitertippen nicht; nur solange sie einer ist („K“ auf dem Weg zu „KIB“, „PT“), wartet er, bis
sie eine Sekunde ruht. Ein vorhandener Wert zeigt ihn sofort, auch beim Öffnen eines Eintrags; er
bleibt, bis das Feld ein Gewerk des Projekts nennt oder leer ist
(`components/GewerkFeld.tsx`, `gewerkNichtInListe` in `domain/engine.ts`). Im Dialog eines Eintrags
steht unter dem Feld „Aus der Auswahl – ein neues Gewerk braucht eigene Funktionen“. Der
Excel-Import der Planliste nennt ein unbekanntes Gewerk wie bisher je Zeile („Gewerk „…“ im Projekt
unbekannt“).

Pläne lassen sich einem **Planpaket oder Planverzeichnis unterordnen**. Wie die Pläne eines
**Planverzeichnisses** laufen, legt das Verzeichnis fest (siehe nächster Abschnitt). In der
Planliste stehen die Pläne eingerückt unter ihrem Verzeichnis und lassen sich am Pfeil zwischen
Nummer und Symbol zuklappen. Ein Planverzeichnis, das Pläne führt, lässt sich nicht zum Plan
umstellen – erst wenn seine Pläne einem anderen Verzeichnis zugeordnet oder Einzelpläne sind.

**Planpakete** sind ein reines Ordnungsmerkmal ohne eigenen Planlauf – und gliedern die Planliste:
Je Paket steht eine Kopfzeile mit der Zahl seiner Einträge, darunter seine Planverzeichnisse und
Pläne; Einträge ohne Paket folgen – sobald Pakete angezeigt werden – unter **Ohne Planpaket**. Der
Pfeil an der Kopfzeile klappt das Paket zu, ein Klick auf die Zeile öffnet es zum Bearbeiten.
Angelegt werden Pakete über **Neues Planpaket** oder direkt beim Anlegen eines Eintrags. Im Dialog
des Pakets lassen sich unter **Inhalt** Planverzeichnisse und Pläne ohne Verzeichnis hinzufügen und
wieder entfernen – das gilt sofort; Pläne eines Verzeichnisses folgen dem Paket ihres Verzeichnisses.
Wird ein Paket gelöscht, bleiben seine Einträge mit ihren Planläufen erhalten. Die Suche der
Planliste geht über Codierung, Titel, Gewerk, Index (auch als „Index b“ bzw. „Ausgabe 02“, wie er in
der Zeile steht) und Planungsphase eines Eintrags und über Name und Kurzzeichen seines Pakets; ein Plan ist auch über Codierung und Titel seines Planverzeichnisses
zu finden – wer das Verzeichnis sucht, sieht es mit seinen Plänen. Den Namen des Workflows
durchsucht sie nicht. Frühere Adressen der eigenen Seite *Planpakete* führen auf die Planliste.

**Zu jedem Eintrag mit eigenem Lauf gehört genau ein aktueller Planlauf – er startet immer
automatisch.** Aktuell ist der laufende bzw. abgeschlossene Lauf, an dessen Stelle weder ein
neuer Index noch ein Neustart getreten ist (siehe *Planänderung: neuer Index*). Er entsteht zusammen mit dem Eintrag: Im selben Dialog wird der Workflow gewählt; der
Abschnitt *Ablauf dieses Planlaufs* zeigt seinen Standardverlauf als Punktkette. Über **Individueller
Workflow** öffnet sich derselbe Workflow-Editor wie unter *Workflows*, um die Schritte nur für
diesen Lauf anzupassen (Kennzeichen *Individuell angepasst*, zurück über *Auf Workflow
zurücksetzen*); der Workflow selbst bleibt unverändert. Fände der neue Lauf für Schritte keine
Person, nennt die Kurzmeldung ihre Zahl („… – 5 Schritte noch ohne Person.“; Schritte des
Planlaufmanagements zählen nicht, sie übernimmt die angemeldete Person) und ein Gewerk, das das
Projekt nicht führt („… noch ohne Person (Gewerk „…“ im Projekt unbekannt).“). Hat ein vorhandener
Eintrag keinen Planlauf – etwa nach **Lauf löschen** –, startet ihn sein Dialog mit **Planlauf
starten** („Planlauf gestartet.“). Ein Planverzeichnis, das beim Anlegen eines Plans über
*+ Neues Planverzeichnis anlegen …* entsteht, fragt Codierung und Titel ab – mit denselben Hinweisen
unter der Codierung wie der Eintragsdialog („Codierung bereits vorhanden – …“; er sperrt das Anlegen
nicht, *Neuer Index …* bietet nur der Eintragsdialog an; trägt schon ein Planverzeichnis die Codierung, bietet der Hinweis **Vorhandenes
wählen** – der Kurzdialog schließt, und der Plan kommt in dieses Verzeichnis, statt dass ein zweites
mit derselben Codierung entsteht); sein Planlauf startet
mit dem Speichern des Plans (**Anlegen und Planlauf starten**) nach dem Workflow im Dialog, und der
Plan läuft darin mit. Wird der Plan nicht gespeichert oder ein anderes Verzeichnis gewählt, entfällt
das angelegte Verzeichnis wieder. Ebenso startet ein vorhandenes gebündeltes Verzeichnis, das noch
nie einen Planlauf hatte, ihn mit dem ersten Plan, der darin gespeichert wird. Die Planliste führt die Stammdaten – Art, Bezeichnung, Gewerk, Planverzeichnis und Eingang Soll – und
lässt sich über die Spaltenüberschriften sortieren; den Stand der Abläufe zeigt der Reiter
**Planläufe**. Ein Klick auf die Zeile öffnet den Eintrag.

**Planliste und Planlauf sind verknüpft:** Die Spalte **Planlauf** zeigt den Status des
maßgeblichen Laufs (der aktuelle – *Angekündigt*, solange der Eingang beim Planlaufmanagement aussteht,
danach *Laufend*, schließlich *Abgeschlossen* –, sonst *Abgebrochen*) als Verweis – ein Klick
öffnet den Lauf, bei Plänen, die im Verzeichnis mitlaufen, den des Verzeichnisses (*im
Verzeichnis*, auch wenn der Plan früher einen eigenen hatte); ohne Lauf steht *nicht gestartet*. Der Dialog eines Eintrags nennt oben, wo er im
Planlauf steht – „Für diesen Eintrag läuft der Planlauf …“, „… ist am … abgeschlossen.“ bzw. „…
wurde am … ersatzlos abgebrochen …“ samt Grund; beim Plan, der im Verzeichnis mitläuft, ebenso nach
dem Stand des Verzeichnislaufs („Dieser Plan lief im Planlauf des Verzeichnisses mit.“, sobald der
nicht mehr läuft; beim neuen Plan, zu welchem Lauf er nach dem Speichern gehört) – und bietet **Planlauf öffnen**, beim aktuellen eigenen Lauf zudem **Neuer
Index …** bzw. **Neue Ausgabe …**, solange er läuft auch **Planlauf abbrechen …** (derselbe Dialog
wie im Planlauf), und bei einem Plan, dessen Verzeichnis gebündelt läuft, **Im Verzeichnis
bündeln …** (siehe *Planverzeichnisse: gebündelt oder Pläne einzeln*). Ab dem zweiten Planlauf eines
Eintrags listet der Dialog unter *Indexstände* alle seine Planläufe; bei einem Plan, der im Verzeichnis
mitläuft, schon ab dem ersten – so bleibt sein früherer eigener Planlauf erreichbar. Umgekehrt öffnet **Eintrag bearbeiten …** im Kopf des
Planlaufs denselben Dialog.

Was im Dialog geändert, aber noch nicht gespeichert ist, geht mit diesen Knöpfen nicht verloren:
Nachträge am Planlauf (bündeln, herauslösen, alle Pläne einzeln weiterführen, ersatzlos abbrechen)
lassen den Dialog offen – geänderte Felder bleiben stehen, die übrigen zeigen den neuen Stand. Ein
neuer Index nimmt die Änderungen mit, aus *Neuer Index …* wie aus *Planlauf abbrechen …*. **Planlauf
öffnen** führt aus dem Dialog und fragt bei ungespeicherten Änderungen erst „Änderungen
verwerfen?“ (*Verwerfen* oder *Weiter bearbeiten*) – ebenso, wer den Dialog schließt oder die Seite
verlässt.

Die Feldbezeichnungen richten sich nach der Art: **Plancodierung** beim Plan, **Name Planpaket**
beim Paket und **Codierung** beim Verzeichnis, wo statt *Index* die **Ausgabe** geführt wird.

**Neuer Eintrag:** In der Auswahl des Workflows stehen die **Projektvarianten zuerst** und
gekennzeichnet („… (Projektvariante, … Schritte)“, Gruppen *Projektvarianten* und *Übergreifende
Workflows*); vorgewählt ist der **zuletzt im Projekt verwendete** Workflow – der des jüngsten
Planlaufs, ohne Planlauf die erste Projektvariante (`components/workflowAuswahl.ts`; ebenso im
Dialog *Neuer Index* und im Excel-Import). Lauten zwei Einträge gleich, steht daran auch die Dauer
im Standardverlauf („… Schritte, 35 Arbeitstage“), ist auch sie gleich, der Tag der letzten Änderung
(„geändert am …“) – ebenso in *Workflow ändern …*. Schritte, die über *Individueller Workflow* angepasst
sind, bleiben je Workflow gemerkt, solange der Dialog offen ist: Wer einen anderen Workflow wählt und
zurückwechselt, findet sie wieder vor; *Auf Workflow zurücksetzen* verwirft sie. Gibt das
Pflichtenheft eine Plancodierung vor, zeigt
das Feld einen Beispielcode als Platzhalter (beim Planverzeichnis mit „PLV“ als Planart); gegen das
Schema geprüft wird die Codierung nicht. Trägt schon ein Eintrag die Codierung (ohne
Rücksicht auf Groß- und Kleinschreibung), warnt der Dialog „Codierung bereits vorhanden – …
„…“ (Index …)“; hat dieser Eintrag einen aktuellen eigenen Planlauf, fragt er „Neuen Index
anlegen“ bzw. „Neue Ausgabe anlegen“ und bietet **Neuer Index …** bzw. **Neue Ausgabe …** – derselbe Dialog wie im Planlauf,
vorbelegt mit Index und Eingang Soll aus dem Dialog; so entsteht kein zweiter Eintrag. Mit dem
Haken **Weiteren Eintrag anlegen** im Fuß bleibt der Dialog nach dem Anlegen offen: Planpaket,
Planverzeichnis, Gewerk, Planungsphase, Eingang Soll und Workflow bleiben stehen (die Pläne einer
Lieferung haben dasselbe Eingang Soll – wer ein anderes braucht, überschreibt es), Codierung, Titel,
Index, Datum der Ausgabe und Bemerkung werden geleert, und der Cursor steht wieder in der
Plancodierung. Ein aus der Auswahl angelegtes Planverzeichnis, das noch kein Eintrag nutzt (etwa
nach *Neuer Index …*), bleibt dabei gewählt und entfällt erst beim Schließen.

**Codierung berichtigen:** Ändert sich im Eintragsdialog die Codierung – bei einem Eintrag ohne
Codierung der Titel –, heißt auch sein aktueller Planlauf danach („Planlauf … Index …“): Seitentitel,
Terminnachweis, E-Mails und Export nennen die neue. Abgebrochene und durch einen neuen Index ersetzte
Planläufe behalten den Namen, unter dem sie liefen, ebenso die schon geschriebenen Zeilen des
Protokolls; dort steht eine Zeile dazu („Plancodierung berichtigt: … → …“).

**Doppelte Codierungen:** Die Planliste meldet eine Codierung, die mehrere Pläne bzw.
Planverzeichnisse tragen („Codierung mehrfach vergeben – auch „…“.“; verglichen wird ohne Groß- und
Kleinschreibung, mehrfache oder geschützte Leerzeichen und „.pdf“ – auch mit Leerzeichen davor –;
gesucht wird einmal gruppiert, neu gerechnet nur, wenn sich die Einträge ändern – die Suche bleibt
auch bei langen Listen flüssig).
Solche Einträge tragen ein oranges Warnzeichen mit dem Hinweis im Tooltip; die Unterzeile der Karte
zählt die mehrfach vergebenen Codierungen („… Codierungen mehrfach vergeben“), und das Kästchen
**Codierung mehrfach vergeben (n)** neben der Suche zeigt nur diese Einträge. Gegen das Schema der
Plancodierung im Pflichtenheft prüft KaPlan die Codierungen nicht; sein Beispiel steht nur als
Platzhalter im Feld der Codierung.

**Farbige Bezeichnungen:** Steht in einem Planlauf noch der Schritt **Eingang PLM** aus, ist der
Plan angekündigt, aber noch nicht eingegangen – seine Bezeichnung steht in Planliste und
Planlaufliste **gelb**, in der Planlaufliste trägt er den Status **Angekündigt** (nach ihm lässt sich
auch filtern und sortieren), in der Planliste das Kennzeichen *Angekündigt* am Titel und in der Spalte
*Planlauf*. Ist der Eingang demnächst fällig oder überfällig, geht in der Planlaufliste die Frist vor –
ihr Status lautet **Demnächst fällig** bzw. **Überfällig** wie in Übersicht und Fristenliste –, in der
Planliste bleibt es bei *Angekündigt*; die Bezeichnung bleibt gelb. Abgeschlossene
Planläufe stehen in **Grün**, abgebrochene grau.

**Filtern:** Unter dem Kartenkopf der Planliste steht dieselbe Filterzeile wie in *Fristen &
Erinnerungen*: **Alle Gewerke** und **Planlauf: alle** mit den Ständen *Angekündigt*, *Laufend* (ohne
die angekündigten), *Abgeschlossen*, *Abgebrochen* und *Nicht gestartet*. Ein Plan, der im Verzeichnis
mitläuft, zählt mit dessen Lauf; ein Verzeichnis, dessen Pläne einzeln laufen, hat keinen eigenen
Planlauf („–“) und steht unter keinem Stand. Passt ein Plan, sein Verzeichnis aber nicht, steht er für
sich in der Liste. Mit Suche oder Filter nennt die Unterzeile der Karte die Treffer („9 von 169
Einträgen“); **Filter zurücksetzen** hebt alles auf, was die Liste einschränkt. So ist „alle LST-Pläne
vor dem Eingang“ mit dem Kästchen in der Kopfzeile gewählt und bereit für eine Sammelaktion. Führt kein
Eintrag das gewählte Gewerk mehr, zeigt die Liste wieder alle. Verlässt eine Zeile nach dem Speichern
ihres Dialogs den Filter, geht der Tastaturfokus an die nächste.

**Mehrfachauswahl:** Über die Kästchen-Spalte lassen sich Einträge wählen. Das Kästchen eines
Verzeichnisses wählt es samt seinen sichtbaren Plänen; Paketzeile, *Ohne Planpaket* und Kopfzeile
wählen ihren Inhalt (bei abweichender Auswahl teilweise markiert). Was Suche oder Filter ausblenden,
fällt aus der Auswahl. Die [Aktionsleiste](#aktionsleiste-der-listen) unten im Fenster bietet **Planpaket zuweisen …** (auch „– keinem Paket –“;
Pläne folgen dem Paket ihres Verzeichnisses), **Neues Planpaket aus Auswahl …**,
**Planverzeichnis zuordnen …**, **Gewerk/Planungsphase …** (ein leeres Feld bleibt unverändert),
**Eingang Soll …**, **Neuer Index …**, **Workflow ändern …**, **Planläufe abbrechen …**,
**Löschen …** und **Auswahl aufheben**:

* **Planverzeichnis zuordnen …** ordnet die gewählten Pläne einem Planverzeichnis unter oder macht
  sie mit „– Einzelpläne (ohne Planverzeichnis) –“ zu Einzelplänen – wie das Feld im Dialog eines
  Plans. Der Dialog sagt vorher, was das für die Planläufe heißt: Ein Plan mit eigenem Planlauf
  behält ihn – bei einem gebündelten Verzeichnis, dessen Planlauf nicht schon abgeschlossen ist, mit
  dem Weg, ihn danach zu bündeln („… bündeln lassen sie sich danach am Verzeichnis über „Pläne wieder
  bündeln …““); in der Liste trägt er das Kennzeichen *eigener Lauf* –, die übrigen laufen im
  Planlauf eines gebündelten Verzeichnisses mit (sobald er startet); ist dieser schon abgeschlossen
  oder abgebrochen, sagt es der Dialog („1 Plan gehört dann zum Planlauf des Verzeichnisses, der schon
  abgeschlossen ist“) – einen eigenen bekommt ein solcher Plan nur im Excel-Import; wer danach keinen Planlauf hat – als Einzelplan oder in einem Verzeichnis mit Plänen
  einzeln –, startet ihn im Eintrag. Planverzeichnisse der Auswahl bleiben unverändert.
* **Eingang Soll …** setzt für die gewählten Einträge ein Datum oder verschiebt ihr Eingang Soll um
  Arbeitstage (höchstens 999, gezählt mit den freien Tagen des Projekts; positiv später, negativ früher). Es
  bestimmt nur den Termin des ersten Schritts, solange er offen ist: Der Dialog listet, wer ein
  neues Eingang Soll erhält („… → …“) und wer seines behält – etwa ein Plan, der im Verzeichnis
  mitläuft, ein Lauf, dessen erster Schritt erledigt ist, oder ein abgeschlossener – und warnt vor
  einem Datum in der Vergangenheit. Ein neues Eingang Soll eines Planverzeichnisses **übernehmen
  seine mitlaufenden Pläne**, die dasselbe Datum tragen wie bisher das Verzeichnis – am Verzeichnis
  steht, wie viele („… mitlaufende Pläne übernehmen es“); wer ein anderes oder keines hat, behält es.
  So stimmt der Tag am Plan auch, wenn er später herausgelöst wird. Dasselbe gilt, wenn sich das
  Datum im Eintragsdialog des Verzeichnisses, mit *Workflow ändern …* oder im Excel-Import ändert.
  Bekommt auch ein herausgelöster Plan ein neues Eingang Soll, weil
  das Kästchen seines Verzeichnisses ihn mitwählt, nennt der Dialog ihn eigens.
* **Neuer Index …** startet für jeden gewählten Eintrag mit aktuellem eigenem Planlauf einen neuen
  Index bzw. eine neue Ausgabe – vorgeschlagen ist der nächste („B“ nach „A“, „03“ nach „02“), ein
  leeres Feld lässt den Eintrag aus. Es gilt dasselbe wie für *Neuer Index …* am Eintrag (siehe
  *Planänderung: neuer Index*), mit denselben Schritten wie bisher; ein gemeinsames Eingang Soll
  ist freiwillig, und sind laufende Planläufe dabei, ist der Grund des Abbruchs Pflicht.
  Mitlaufende Pläne eines gewählten Verzeichnisses übernehmen dessen neues Eingang Soll; unter dem
  Verzeichnis steht je mitlaufendem Plan ein Feld *Neuer Index* (leer: der Index des Plans bleibt).
  Das Kästchen eines Verzeichnisses wählt auch seine herausgelösten Pläne mit – ihr Feld beginnt
  dann leer („Aus … herausgelöst – Index und Planlauf bleiben, solange Sie hier nichts eintragen.“),
  der mögliche nächste Index steht nur als grauer Hinweis darin. Ohne sein Verzeichnis gewählt, ist
  ein herausgelöster Plan vorbelegt wie jeder andere.
* **Workflow ändern …** beginnt die laufenden Planläufe der Auswahl mit einem anderen Workflow neu –
  wie *Workflow ändern …* im Planlauf, auf Wunsch mit den erledigten Schritten (**Erledigte Schritte
  übernehmen**). Planläufe, die schon mit dem gewählten Workflow laufen – auch angepasste und solche
  nach einer früheren Fassung –, bleiben, wie sie sind; der Dialog nennt ihre Zahl („32 Planläufe
  laufen schon mit diesem Workflow – sie bleiben, wie sie sind.“). **Auch diese neu starten** nimmt
  sie mit, etwa um eine geänderte Fassung des Workflows zu übernehmen; wer einen anderen Workflow
  wählt, wählt das neu. Liste, Knopf („8 Planläufe neu starten“) und Kurzmeldung zählen nur, was
  neu beginnt. Projektvariante und übergreifender Workflow sind verschiedene Workflows, auch wenn
  sie gleich heißen – die Liste sagt dann dazu, welcher der bisherige ist. Wechselt auch ein
  herausgelöster Plan, weil das Kästchen seines Verzeichnisses ihn mitwählt, nennt der Dialog ihn
  eigens. Start und Eingang Soll der Einträge bleiben; liegt ein Eingang Soll in der Vergangenheit,
  sagt der Dialog es („Bei 1 Eintrag liegt das Eingang Soll in der Vergangenheit – der erste Schritt
  wäre sofort überfällig.“ bzw. „Bei 3 Einträgen …“), dazu wie im Planlauf: „Verzug aus dem
  bisherigen Lauf steht danach am ersten offenen Schritt; im Terminnachweis ordnen Sie ihn mit
  „Zuordnen …“ der richtigen Seite zu.“ Ein abgeschlossener Planlauf braucht dafür einen neuen
  Index.
* **Planläufe abbrechen …** bricht die laufenden aktuellen Planläufe der Auswahl ersatzlos ab – wie
  *Planlauf abbrechen* im Planlauf, mit einem gemeinsamen Grund (Feld **Grund des Abbruchs**,
  Pflicht). Der Knopf heißt „3 Planläufe abbrechen“ bzw. „Planlauf abbrechen“; die Kurzmeldung
  „3 Planläufe abgebrochen – sie bleiben in der Projektansicht sichtbar.“ Abgeschlossene Läufe,
  Pläne, die im Verzeichnis mitlaufen, und Einträge ohne aktuellen eigenen Lauf nennt der Dialog
  und lässt sie aus. Herausgelöste Pläne eines gewählten Verzeichnisses brechen mit ab – auch sie
  nennt er („… nehmen Sie den Plan vorher aus der Auswahl.“).

Wechselt durch *Gewerk/Planungsphase …*, *Planverzeichnis zuordnen …*, das Speichern im Dialog eines
Eintrags, einen neuen Index oder einen geänderten Workflow, wer offene Schritte laufender Planläufe
hat, nennt die Kurzmeldung die neue Zuständigkeit („Eintrag aktualisiert – 2 offene Schritte jetzt
bei …, 1 bei …, 1 ohne Person.“; `domain/zustaendigkeitsMeldung.ts`). Die Rückfrage zum Löschen nennt jedes Verzeichnis mit oder ohne seine Pläne, die Zahl
der Planläufe – davon die mit Ist-Daten bzw. Protokoll –, die künftigen Einzelpläne und bietet
**Sicherung vorher herunterladen**. Dieselbe Rückfrage stellt **Löschen** im Dialog eines einzelnen
Eintrags; **Lauf löschen** im Planlauf fragt ebenso nach (mit Warnung bei Ist-Daten bzw. Protokoll;
der Eintrag bleibt in der Planliste). Hat ein laufender Lauf schon Ist-Daten bzw. Protokoll, bieten
beide Rückfragen **Stattdessen ersatzlos abbrechen …** an – dann bleibt der Nachweis erhalten.

### Planverzeichnisse: gebündelt oder Pläne einzeln
Jedes Planverzeichnis läuft auf eine von zwei Arten:

* **Gebündelt** (Vorgabe): Das Verzeichnis durchläuft den Planlauf, seine Pläne laufen darin mit.
* **Pläne einzeln**: Jeder Plan hat einen eigenen Planlauf; das Verzeichnis ordnet sie nur und
  zeigt – wie ein Planpaket – den aus ihnen zusammengefassten Fortschritt und Status.

Gewählt wird mit dem Haken **„Pläne einzeln durch den Planlauf führen“** im Dialog des Verzeichnisses,
solange weder das Verzeichnis noch seine Pläne einen Lauf haben. Danach geht es über Nachträge weiter:

* **Herauslösen …** – ein Plan erhält einen eigenen Lauf, das Verzeichnis läuft für die übrigen
  gebündelt weiter.
* **Alle Pläne einzeln weiterführen …** – jeder Plan ohne eigenen Lauf erhält einen; der gebündelte
  Lauf endet als „aufgeteilt“.
* **Pläne wieder bündeln …** – die angekreuzten Pläne mit eigenem Lauf kehren in einen gemeinsamen
  Verzeichnislauf zurück, nicht angekreuzte behalten ihren eigenen. Läuft das Verzeichnis noch,
  übernehmen sie dessen Stand; ein Plan, der schon weiter war, fällt dabei zurück (der Dialog weist
  darauf hin). Ist das Verzeichnis aufgeteilt, entsteht ein neuer Verzeichnislauf mit dem Stand
  eines der angekreuzten Pläne – vorgeschlagen ist der am wenigsten weit gediehene. Läuft einer von
  ihnen noch, stehen nur laufende zur Wahl; sind alle abgeschlossen, ist es der Verzeichnislauf auch.
  Denselben Dialog öffnet **Im Verzeichnis bündeln …** im Dialog eines Plans mit eigenem Lauf,
  solange sein Verzeichnis gebündelt läuft – der Plan ist dann schon angekreuzt.

  Ist der Planlauf des Verzeichnisses **abgeschlossen**, gibt es das Bündeln nicht – neben ihm
  entstünde ein zweiter aktueller Planlauf. Statt des Knopfs steht dann der Weg: „Der Planlauf des
  Verzeichnisses ist abgeschlossen – Pläne mit eigenem Planlauf behalten ihn. Soll das Verzeichnis
  noch einmal durchlaufen, starten Sie „Neue Ausgabe …“; danach lassen sich diese Pläne wieder
  bündeln.“

Läuft zu einem Plan in einem gebündelten Verzeichnis ein Planlauf, ist es immer **sein eigener** –
gleich, auf welchem Weg Planlauf und Verzeichnis zusammenkamen: Er steht in *Fristen &
Erinnerungen*, in Übersicht, Planläufen, Zählern und Export und lässt sich bündeln wie jeder
andere. Dafür sorgt `eigeneLaeufeNachziehen` (`domain/bestand.ts`) nach jeder Änderung; ein Stand aus einer
früheren Fassung, in dem ein solcher Planlauf in keiner Liste stand, zeigt ihn nach dem Laden bzw.
Einspielen wieder – ohne Eintrag im Änderungsprotokoll. Nur ein laufender Planlauf zählt: Ein Plan,
der im Verzeichnis mitläuft und früher einen eigenen, inzwischen abgeschlossenen hatte, läuft weiter
mit.

Beim Herauslösen und Aufteilen übernimmt der Plan den Stand des Verzeichnislaufs: erledigte
Schritte bleiben erledigt, Start und Termine laufen weiter. Für das **Eingang Soll** gilt
(`herausgeloesterPlan` in `domain/bestand.ts`): Hat der Plan ein eigenes und ist der Eingang – der
erste Schritt im ersten Durchlauf – noch offen, gilt seines, und sein Basisplan beginnt an diesem
Datum (kein Posten „Eingang Soll gegenüber dem Basisplan verschoben“); sonst erhält der Plan das
Eingang Soll des Verzeichnisses, und der Basisplan läuft unverändert weiter. Der Dialog eines
mitlaufenden Plans sagt es am Feld: „Der Plan läuft im Planlauf seines Verzeichnisses mit –
maßgeblich ist das Eingang Soll des Verzeichnisses. Das hier eingetragene Datum gilt, wenn der Plan
herausgelöst wird.“ (der zweite Satz nur, solange der Eingang offen ist). Herauslösen lässt sich der
Plan aus dem Lauf des **gespeicherten** Verzeichnisses; ist im Dialog ein anderes gewählt, heißt es
„Nach dem Speichern läuft dieser Plan im Planlauf des Verzeichnisses mit …“, und der Knopf folgt nach
dem Speichern. Die Rückfrage *Plan
herauslösen?* nennt das Datum („Sein Planlauf beginnt mit dem Eingang Soll …“, bei einem
abweichenden dazu das des Verzeichnisses). Wird ein Plan mit
**Pläne wieder bündeln …** zum neuen Verzeichnislauf, geht sein Eingang Soll an das Verzeichnis;
hat er keines, behält das Verzeichnis seines. Aufgeteilte bzw. wieder gebündelte Läufe
gelten nicht als Abbruch. Die Nachträge stehen im Dialog des Verzeichnisses bzw. Plans in der
Planliste, in der Karte **Pläne dieses Verzeichnisses** des Planlaufs und in der Planlaufliste
des Projekts.

Wird ein gebündeltes Verzeichnis gelöscht, bleiben seine Pläne als Einzelpläne im Paket des
Verzeichnisses erhalten; wer bisher mitlief, führt den Stand des Verzeichnislaufs in einem eigenen
Planlauf weiter – mit derselben Regel für Eingang Soll und Basisplan wie beim Herauslösen.

**Excel-Import:** Planlisten lassen sich als `.xlsx` oder `.csv` einlesen. Erwartete Spalten:
*Art · Plancodierung / Name · Titel · Index/Ausgabe · Gewerk · Planungsphase · Planpaket ·
Planverzeichnis · Eingang Soll · Datum Ausgabe · Workflow · Bemerkung* (frühere Schreibweisen wie
*Name PlanVZ* werden weiter erkannt, ebenso die Überschriften der Kurz- und Langfassung wie
*Plancode* und üblicher Planlisten wie *Plan-Nr.*, *Plannummer*, *Planinhalt* und *Rev.*). **Bleibt ein
Feld damit leer**, gelten weitere Überschriften aus den Listen der Büros – für den Titel
*Planbezeichnung*, *Planbenennung*, *Benennung* und *Plantitel* (nur neben einer Spalte mit der
Codierung: steht *Planbezeichnung* allein, ist sie oft selbst die Codierung), für das Eingang Soll
*Liefertermin*, *Lieferdatum*, *Abgabetermin* und *Abgabedatum*, für die Codierung
*Zeichnungsnummer* und *Zeichnungs-Nr.*, für den Index *Ind.* und *Planindex*, für die Bemerkung
*Bemerkungen*, *Anmerkung* und *Anmerkungen*. Neben „Eingang Soll“ bleibt „Lieferdatum“ also eine nicht
erkannte Spalte, und stehen zwei solche Überschriften für ein Feld da, wählt KaPlan keine aus.
Mehrdeutige wie „Termin“, „Abgabe“ und „Planname“ kennt es nicht („Datum“ ist das Datum der Ausgabe).
**Das Eingang Soll bleibt auch leer, wenn eine andere, nicht zugeordnete Überschrift „Termin“,
„Abgabe“ oder „Soll“ enthält** – dann ordnet man einmal zu (siehe unten). Neben *Lieferdatum* und
*Abgabedatum*, die auch den Tag der Lieferung meinen können, genügt dafür „Geplant“ oder eine Frist für
die Lieferung („Frist“, „Lieferfrist“, „Lieferung bis“, „fällig am“ – nicht „Prüffrist“ und „Frist
(AT)“); *Liefertermin* und *Abgabetermin* gelten daneben weiter. „Nummer“ und „Name“ sind nur der
Rückfall für die Codierung: Steht daneben eine Spalte „Plancodierung“ oder „Plan-Nr.“, gilt diese, und die laufende Nummer der
Liste bleibt draußen. Was von Hand zugeordnet ist, geht immer vor, auch „– nicht übernehmen –“. Die
Liste darf **auf einem späteren Blatt** der Mappe stehen, etwa hinter einem Deckblatt: Vorgewählt
ist das erste Blatt, auf dem KaPlan die Kopfzeile an *Plancodierung* oder *Titel* erkennt (eine
nur vermutete Zeile zählt nicht, siehe unten) und darunter Zeilen stehen – sonst das erste. Hat
die Mappe mehrere Blätter mit mehr als einer Zeile, steht unter der
Datei das Feld **Tabellenblatt** (je Blatt Name und Zahl der Zeilen); ein anderes Blatt liest
KaPlan wie eine neue Datei, und die Zeile über der Vorschau („Überschriften aus Zeile … des Blatts
„…““) wie die Meldung („Auf dem Blatt „…“ weder „Plancodierung“ noch „Titel“ gefunden. …“) nennen
das Blatt. Mit einem einzigen Blatt und bei CSV gibt es das Feld nicht. Über der
Tabelle dürfen Titelzeilen oder ein Kopfblock stehen: Als Überschriften **erkannt** ist die erste
der ersten 15 Zeilen, in der mindestens zwei Spalten erkannt werden, wenn darunter *Plancodierung*
oder *Titel* ist (hat keine Zeile zwei erkannte Spalten, die erste Zeile der Tabelle, wenn sie
*Plancodierung* oder *Titel* nennt) – ein Kopfblock („Datum: … Index: …“), in dem zwei Zellen wie
Spalten heißen, gilt deshalb nicht, sondern die erste Zeile darunter mit zwei erkannten Spalten
samt Plancodierung oder Titel. Findet sich so auf keinem Blatt eine Kopfzeile, sucht KaPlan sie noch
einmal auch an den weiteren Überschriften („Zeichnungs-Nr. · Benennung · Liefertermin“) – dann nur in
einer Zeile, die annähernd so breit ist wie die Liste darunter und kein Kopfblock. Erkennt KaPlan keine
solche Zeile, **vermutet** es die Überschriften
in der ersten Zeile, unter der noch Zeilen folgen und die annähernd so viele gefüllte Zellen hat
wie die breiteste (mindestens drei Viertel; Zeilen eines Kopfblocks mit Beschriftungen wie
„Projekt:“ neben ihren Werten zählen nicht). Eine nur vermutete Zeile liest KaPlan nicht ohne
Rückfrage: Statt der Vorschau steht die Meldung, sie nennt diese Zeile, und **Spalten zuordnen …**
beginnt mit ihr. Nennt die vermutete Zeile weder *Plancodierung* noch *Titel*, lautet die Meldung
„Weder „Plancodierung“ noch „Titel“ gefunden. …“; nennt sie eines davon – etwa „Bezeichnung“ in
einem Kopfblock oder auf einem Deckblatt –, „Die Spaltenüberschriften sind nicht sicher erkannt.
KaPlan vermutet sie in Zeile …: … – bitte prüfen Sie die Zeile über „Spalten zuordnen …“ und
übernehmen Sie die Zuordnung.“ (bei mehreren Blättern mit dem Namen des Blatts und dem Hinweis auf
die anderen). **Zuordnung übernehmen** in **Spalten zuordnen …** bestätigt die dort gewählte Zeile
– auch, wenn nichts von Hand zugeordnet wurde –, erst danach liest KaPlan sie. Die Bestätigung
gilt für die gelesene Tabelle: Ein anderes Blatt oder eine andere Datei beurteilt KaPlan neu, und
gespeichert wird sie nicht. Die
Vorschau nennt die Zeile der Überschriften und die nicht erkannten
Spalten („Nicht erkannte Spalten (nicht übernommen): …“). Ginge dabei der Titel oder das Eingang Soll
verloren, steht dieselbe Angabe statt in Grau in einem **orangen Kasten**: „Für „Titel“ und „Eingang
Soll“ ist keine Spalte erkannt – diese Angaben werden nicht übernommen.“ Er erscheint nur, wenn eine
nicht erkannte Spalte danach aussieht – eine mit einem Datum ab heute bzw. eine, die in den meisten
Zeilen einen eigenen Text nennt –, nicht, wenn die Liste die Angabe schlicht nicht führt, und nicht, wenn
jemand die Spalte von Hand abgewählt hat. **Spalten zuordnen …** ordnet die Spalten von
Hand einem Feld zu – je Feld eine Spalte, auch die Zeile der Überschriften ist dort wählbar
(„Überschriften in“; solange das Pflichtfeld fehlt oder die Zeile nur vermutet ist, weist der
Hinweis darauf hin: „Stehen unter „Spalte der Datei“ nicht Ihre Spaltenüberschriften? Dann wählen
Sie zuerst oben unter „Überschriften in“ die Zeile, in der sie stehen.“ – an einer vermuteten Zeile
mit „KaPlan hat diese Zeile nur vermutet.“ davor, damit niemand ein Deckblatt als Liste bestätigt).
Wer dort eine andere Zeile wählt als die gefundene, verwirft, was er den Zellen der gefundenen
zugeordnet hatte. Die Zuordnung gilt im
Dialog sofort; KaPlan
merkt sich die Abweichungen von der erkannten Zuordnung je Projekt (`Project.importSpalten`) **erst,
wenn der Import übernommen wird**, und nur für die Überschriften der übernommenen Zeile – ein
abgebrochener Import hinterlässt nichts. Bis dahin gehört die Zuordnung zu der Zeile, für die sie
gewählt wurde: Wer im selben Dialog ein anderes Blatt oder eine andere Datei wählt, behält sie nur,
wenn deren Kopfzeile dieselben Überschriften hat (dieselbe Liste in berichtigter Fassung); sonst
liest KaPlan wieder mit dem, was das Projekt gemerkt hat. Gemerkte Zuordnungen
gelten beim nächsten Import mit denselben Überschriften. Der Dialog zeigt immer, was der Import liest:
Wer „Plan-Nr.“ abwählt, sieht gleich, dass nun „Codierung“ die Plancodierung wäre, und kann auch sie
abwählen. *Datum Ausgabe* führen nur
Planverzeichnisse: In **Spalten zuordnen …** heißt das Feld „Datum Ausgabe (nur Planverzeichnisse)“,
und hat die Spalte Werte bei Plänen oder Planpaketen, nennt die Vorschau unter
der Zeile der Überschriften, bei wie vielen sie nicht übernommen wird („Spalte „…“: gilt nur für
Planverzeichnisse – bei … nicht übernommen.“). In *Art* steht Plan (auch leer), Planpaket („Paket“, „PP“)
oder Planverzeichnis („Verzeichnis“, „PLV“, „PV“, „VZ“, „Plan VZ“). Genannte, aber noch nicht vorhandene
Planpakete und Planverzeichnisse entstehen beim Import (siehe *Planverzeichnis und Planpaket*). Verweise auf Pakete und Verzeichnisse gelten über Codierung
bzw. Kurzzeichen oder Titel – wie der Abgleich ohne Groß- und Kleinschreibung, mehrfache Leerzeichen
und „.pdf“ –, auch auf Einträge derselben Datei. **Jeder neue Eintrag mit eigenem
Planlauf startet ihn beim Import** – auch Zeilen ohne Codierung, ein dabei neu angelegtes
Planverzeichnis und ein vorhandenes gebündeltes Verzeichnis, das noch nie einen Lauf hatte: nach
dem in *Workflow* genannten Workflow, sonst nach dem im Dialog unter *Workflow für Einträge ohne
Angabe* gewählten (vorgewählt ist der zuletzt im Projekt verwendete). Gibt es den genannten Namen
übergreifend und als Projektvariante, gilt die Projektvariante; die Spalte *Workflow* der Vorschau zeigt
dann die Beschriftung der Auswahl („VVBau STE (Projektvariante, 21 Schritte)“), die auch in der Liste
stehen darf. Heißen mehrere Projektvarianten oder mehrere übergreifende so, rät KaPlan nicht: Der Hinweis sagt
„Workflow „…“ gibt es mehrfach“, und es gilt der im Dialog gewählte (`workflowNachName` in
`components/workflowAuswahl.ts`).

**Planverzeichnis und Planpaket:** Ein **neues** Planverzeichnis übernimmt, was seine gewählten neuen
Pläne nennen – das zuerst genannte Planpaket und das früheste *Eingang Soll* –, solange seine eigene
Zeile nichts Gültiges nennt; gleich, ob es als Zeile in der Liste steht oder erst der Import es anlegt.
Die Vorschau zeigt beides an seiner Zeile und zieht mit jedem Haken nach. Ein **vorhandenes** Verzeichnis
bleibt, wo es ist. Ein Plan folgt dem Planpaket seines Verzeichnisses: Nennt seine Zeile ein anderes, gilt
es nicht und wird auch nicht leer angelegt („Planpaket „Brücke West“ gilt nicht – der Plan folgt seinem
Planverzeichnis („Brücke Süd“)“). Startet der Import den ersten Planlauf eines vorhandenen Verzeichnisses
ohne Eingang Soll, erhält es das früheste der neuen Pläne – wie im Dialog *Neuer Eintrag* –, und die Zeile
sagt es („… startet seinen Planlauf mit Eingang Soll 26.03.2027“). **Ist der Planlauf des Verzeichnisses
schon abgeschlossen oder abgebrochen** und startet ihm die Liste keinen neuen, bekommt ein neuer Plan
einen eigenen Planlauf („Der Planlauf von „…“ ist abgeschlossen – der Plan bekommt einen eigenen“) –
sonst gälte er ungeprüft als abgeschlossen. Nennt die Liste eine neue Ausgabe des Verzeichnisses, läuft
er in deren Planlauf mit. Was für die neuen Einträge gilt, sagt für Vorschau und Übernehmen allein
`importEinordnung` (`domain/planlisteImport.ts`).

Die **Langfassung eines Exports aus KaPlan** liest der Import nicht: „Diese Datei ist die Langfassung
eines Exports aus KaPlan – sie führt je Prozessschritt eine Zeile und ist keine Planliste.“ – sonst gälte
der Eingang einzelner Schritte als Eingang Soll der Pläne. Kurzfassung und Terminmatrix führen je Plan
eine Zeile und lassen sich einlesen.

**Verbundene Zellen:** Führt die Liste ein Gewerk, ein Datum oder ein Planverzeichnis in einer über
mehrere Zeilen verbundenen Zelle, gilt der Wert für jeden Plan dieser Zeilen, wie man ihn in Excel liest
(`datenZeilen` in `domain/importTabelle.ts`). Ein verbundener *Titel* gilt in den Zeilen, die eine eigene
Plancodierung nennen („Querprofile“ über drei Plänen), eine *Plancodierung* nie für weitere Zeilen. Ob eine
Zeile als Zwischenüberschrift gilt, sagen ihre eigenen Zellen: „Los 2“ mitten in einem verbundenen Gewerk
bleibt eine, und kein Plan gilt als eine, nur weil die übrigen Zeilen verbundene Werte bekommen. Ein verbundener *Index* bricht
an einem Plan, den KaPlan ohne Index führt, keinen Planlauf ab. Wer eine solche Liste mit einer früheren
Fassung eingelesen hat, kann sie noch einmal einlesen: Die Vorschau zeigt dann, was an den vorhandenen
Plänen nachgetragen wird – Titel, Gewerk, Planungsphase, Eingang Soll und, solange der Plan nicht
eingegangen ist, der Index. Planverzeichnis, Planpaket und Bemerkung trägt ein Import nur an neuen Plänen
ein; an vorhandenen holt man sie in der Planliste nach (siehe *Was nur für neue Einträge gilt*).

**Gewerk:** Nennt eine neue Zeile kein Gewerk – weil die Spalte fehlt oder die Zelle leer ist –, steht
neben dem Workflow das Feld **Gewerk für Einträge ohne Angabe** mit den Gewerken des Projekts. Was dort
gewählt ist, bekommen alle neuen Einträge ohne Gewerk samt den Planpaketen und Planverzeichnissen, die
mit ihnen entstehen; die Tabelle zeigt es als „… (gewählt)“, und die Zuständigen sind gleich die des
Gewerks. Vorgewählt ist es nur, wenn die Datei es selbst verrät (`gewerkDerDatei` in
`domain/planlisteImport.ts`): Alle Einträge, die sie schon in der Planliste trifft, haben dasselbe
Gewerk – die Folgeliste eines Büros –, und keine neue Zeile nennt ein anderes. Aus Dateiname, Codierung
oder Besetzung wird nichts geraten. An vorhandenen Einträgen ändert ein leeres Gewerk nichts, und ohne
neue Zeile ohne Gewerk gibt es das Feld nicht. Bleibt es leer, sagt der Hinweis zur Besetzung: „Ohne
Gewerk findet KaPlan nur übergreifend besetzte Funktionen.“

Eine **fortgeschriebene Planliste lässt sich erneut einlesen**: Jede Zeile wird über die Codierung
(ohne Groß- und Kleinschreibung, mehrfache Leerzeichen und „.pdf“; ein Planpaket über Name oder
Kurzzeichen) mit der Planliste abgeglichen (`zeileAbgleichen` in `domain/planlisteImport.ts`). Die
Spalte *Abgleich* der Vorschau nennt den Stand: **neu** (wird angelegt, sein Planlauf startet),
**ändert** (Titel, Gewerk, Planungsphase, Eingang Soll oder Datum der Ausgabe weichen ab – je Feld
„…: … → …“; eine leere Zelle ändert nichts, das Gewerk zählt ohne Groß- und Kleinschreibung; ein
geändertes Eingang Soll eines Verzeichnisses geht an seine mitlaufenden Pläne wie bei *Eingang Soll
…* – nennt die Datei am Plan selbst eines, gilt das der Datei; der **erste Index** eines Plans, der
noch nicht eingegangen ist, zählt ebenfalls hierher, „Index: ohne → a“: Er wird nachgetragen, der
Planlauf läuft mit Eingang Soll und Verzug weiter), **neuer Index** bzw. **neue
Ausgabe** (der Eintrag hat einen aktuellen eigenen Planlauf und die Zeile einen anderen Index: neuer
Planlauf auf demselben Weg wie *Neuer Index …*, mit dem *Eingang Soll* der Zeile – ohne Angabe ab
heute; ein laufender Lauf wird abgebrochen – die Zeile sagt, wie viele seiner Schritte erledigt sind
–, ein abgeschlossener bleibt) oder **unverändert** („schon in der Planliste“). Ein Index, den ein
früherer Planlauf des Eintrags trug, oder ein niedrigerer als der in KaPlan („A“, wo „B“ steht –
Buchstaben alphabetisch, Zahlen nach ihrer Größe) gilt als älterer Stand der Liste: Die Zeile ist
nicht vorgewählt und startet nichts. Wurde der Planlauf eines Eintrags **ersatzlos abgebrochen** und
nennt die Zeile einen neuen Index, startet mit ihm ein neuer Planlauf – nach dem Workflow der Zeile,
sonst dem des abgebrochenen Laufs; ohne den Haken **Neuen Planlauf starten** an der Zeile gilt nur
der Index. Bei der **neuen Ausgabe** eines gebündelten Verzeichnisses übernehmen seine mitlaufenden
Pläne das neue Eingang Soll – nennt die Datei am Plan selbst eines, gilt auch hier das der Datei;
einen neuen Index, den die Datei für sie nennt, erhalten sie mit der Ausgabe (siehe *Planänderung:
neuer Index*). Wie viele mitlaufende Pläne mit ihrem Verzeichnis ein anderes Eingang Soll bekommen,
steht an dessen Zeile („3 mitlaufende Pläne übernehmen das neue Eingang Soll“) und in der
Abschlussmeldung. Ein Kästchen je Zeile entscheidet, was übernommen wird; vorgewählt sind Neues und
Änderungen – nicht ein älterer Stand, kein Plan, den die Liste entfallen nennt, und keine neue Zeile,
die vermutlich kein Plan ist (siehe unten) –, Unverändertes lässt sich nicht wählen. Nennt die Datei
eine Codierung mehrfach, gilt die Zeile mit dem höchsten Index; lassen sich die Indizes nicht
vergleichen (etwa Buchstabe gegen Zahl), die erste – nichts wird doppelt angelegt, und die Hinweise der
Zeilen nennen die geltende. Eine Zeile, die den Plan entfallen nennt, gilt nur, wenn es keine andere
gibt (`geltendeZeile`). Die Vorschau folgt dabei dem aktuellen Stand: Ändert ein anderes Fenster die
Planliste, während der Dialog offen ist, zeigt sie gleich, was jetzt noch zu übernehmen ist; von Hand
gesetzte Haken bleiben.

**Index am Ende der Plancodierung:** Manche Listen führen den Index in der Codierung mit – heute
„ST-101_a“, in der nächsten Liste „ST-101_b“, im Pflichtenheft „…_0001_-“ und danach „…_0001_a“. KaPlan
erkennt den Plan daran wieder (`indexAmEnde` in `domain/planlisteImport.ts`): Die Zeile ist ein neuer Index
desselben Plans, und die Codierung geht als Änderung mit („Plancodierung: ST-101_a → ST-101_b“); der
abgelöste Planlauf behält in seinem Namen die frühere. Das gilt für jede Zeile für sich, wenn

* am Ende ihrer Codierung, gleich hinter einer Zahl, ihr Index steht – ein Buchstabe oder „-“,
* genau ein Eintrag derselben Art davor ebenso heißt und dort seinen Index, einen früheren oder „-“ trägt,
* die Titel gleich sind und
* die Liste den Plan nicht auch mit einem anderen Index nennt – außer sie führt alle Stände ab „-“ („_-“, „_a“,
  „_b“): Dann gilt der höchste.

Sonst ist die Zeile **neu**. Eine **Zahl** am Ende zählt nie als Index – sie kann auch ein Blatt oder eine
laufende Nummer sein. Führt die Planliste aber schon einen Eintrag, der davor ebenso heißt und dort seinen
Index trägt, steht an der Zeile „Vermutlich ein anderer Index von ST-101_a – bitte prüfen“ – bei mehreren
Einträgen der mit dem höchsten Index, bei einer Zahl nur, wenn auch der Titel gleich ist und die Liste keine
zweite nennt. Trifft das zu, wählt man die Zeile ab und ändert Codierung und Index in der Planliste. Eine
ältere Liste, die nur die alte Codierung nennt, ändert nichts.

Steht ein Plan **schon mehrfach** da, löscht man in der Planliste die älteren Einträge (ihre Planläufe gehen
mit). Endet er auf einen Buchstaben, erkennt KaPlan ihn in der nächsten Liste wieder.

Für **Planverzeichnisse** mit der Ausgabe am Ende gilt dasselbe, auch wenn beide keinen Titel haben. Nennt die
Spalte *Planverzeichnis* die neue Ausgabe eines vorhandenen, kommen neue Pläne in dieses, und es entsteht kein
zweites (`verzeichnisseMitAndererAusgabe`) – ohne eigene Zeile des Verzeichnisses nur, wenn ein Plan, der es
nennt, schon darin steht.

**Was nur für neue Einträge gilt:** *Planverzeichnis*, *Planpaket* und *Bemerkung* ändert der Import an
vorhandenen Einträgen nicht – ein anderes Verzeichnis wechselte den Planlauf, eine Bemerkung überschriebe
eigene Notizen. Nennt die Liste sie anders, sagt er es (`nurFuerNeue`): Zu einem anderen Planverzeichnis
steht ein Hinweis an der Zeile, auch wenn sie sonst unverändert ist („Planverzeichnis laut Liste: FS-PLV-2,
in KaPlan: FS-PLV-1 – bleibt; ändern in der Planliste über „Planverzeichnis zuordnen …““); zu Planpaket und
Bemerkung steht einmal eine graue Zeile unter „Überschriften aus Zeile …“ mit den ersten drei Codierungen
(„Planpaket und Bemerkung gelten nur für neue Einträge – bei 5 vorhandenen weicht die Liste ab: FS-2, FS-3,
FS-4 und 2 weitere.“). Eine leere Zelle sagt nichts, ein Plan im Planverzeichnis folgt dessen Planpaket, und
steht der Text der Liste schon in der Bemerkung, zählt nicht, was KaPlan oder jemand dazugeschrieben hat.

**Pläne, die in der Datei fehlen:** Führt die Liste einen Plan oder ein Planverzeichnis mit laufendem
Planlauf nicht mehr, steht es über der Tabelle – „In der Datei fehlen … Pläne mit laufendem Planlauf: …“
mit Codierung und Titel, höchstens fünf, die übrigen über **Alle zeigen** – und in der Abschlussmeldung.
KaPlan lässt sie weiterlaufen; ist ein Plan entfallen, bricht man seinen Planlauf in der Planliste über
*Planläufe abbrechen …* ab. Meist ist eine Datei die Liste eines Büros oder nur eines Bauwerks, deshalb
nennt KaPlan nur, was erkennbar zu ihr gehört (`nichtInDerDatei` in `domain/planlisteImport.ts`), jeweils
im selben Gewerk:

* Die Datei nennt aus der **Reihe** des Plans – dem Anfang seiner Codierung bis vor die letzte Zahl,
  „S-1004“ gehört zu „S-“ – mindestens doppelt so viele Einträge, wie dort fehlen.
* Oder sie nennt unter einem **kürzeren Anfang** der Codierung („…_KIB_BD_“, „…_KIB_“) mindestens
  achtmal so viele – sechsmal genügt, wenn sie aus einer engeren Gruppe, etwa demselben Bauwerk, schon
  etwas nennt. Das hilft, wo eine Reihe nur wenige Pläne hat, wie im mitgelieferten Codierungsschema:
  Dort stehen Bauwerk und Planart vor der laufenden Nummer. Der kürzere Anfang zählt nur, wenn die Datei
  darunter aus mindestens zwei Zweigen etwas nennt, etwa aus zwei Bauwerken – sonst nennte die lange
  Liste eines Büros die Pläne eines kleinen Nachbarbüros mit.

Die Regel schätzt. Ab etwa vier Bauwerken nennt sie fast jeden gestrichenen Plan, bei zweien mit dem
mitgelieferten Codierungsschema nur gut die Hälfte; steht hinter der laufenden Nummer noch eine Zahl
(„…-003_LP5“), entgehen ihr deutlich mehr. Umgekehrt nennt sie auch Pläne, die nicht entfallen sind:

* Lässt die Liste ein ganzes Bauwerk aus, nennt KaPlan dessen Pläne mit – je mehr Bauwerke, desto öfter,
  bei zehn meistens.
* Führt die Liste nur einen Teil der Pläne, etwa eine Teillieferung, sehen einzelne der übrigen aus wie
  gestrichen.
* Manche Büros lassen sich nicht trennen: solche mit derselben Codierung, die sich nur die Bauwerke
  teilen, solche mit reinen Zahlen ohne Gewerk oder im selben und ein kleines neben der gemeinsamen Liste
  mehrerer großer. Ist die Liste lang genug, nennt KaPlan die Pläne des anderen mit.

Nie genannt werden abgeschlossene und abgebrochene Planläufe, mitlaufende Pläne eines Verzeichnisses und
Einträge ohne Codierung. Als genannt zählt jede Zeile der Datei, auch eine abgewählte, und ein
Planverzeichnis schon dann, wenn die Datei einen seiner mitlaufenden Pläne nennt.

**„entfällt“ in der Datei:** „entfällt“, „entfallen“, „gestrichen“, „storniert“ und „zurückgezogen“ in
der Spalte *Index* oder *Eingang Soll* – auch in Klammern oder mit Satzzeichen, „(entfällt)“ – sind weder
ein Index noch ein Datum. Die Zeile trägt den Hinweis „Laut Liste entfallen – …“ und ist nicht
vorgewählt; läuft der Planlauf des Eintrags noch, steht er über der Tabelle bei den fehlenden. Wählt man
eine solche Zeile mit neuem Index trotzdem, steht er dort nicht mehr – der neue Index bricht den
bisherigen Planlauf ab. Was in *Bemerkung* oder *Titel* steht („Maßstab entfällt“), wertet KaPlan nicht aus.

**Nur anders geschriebener Index:** Verglichen wird, was ein Index meint, nicht wie er geschrieben ist
(`indexKern` und `gleicherIndexStand` in `domain/planlisteImport.ts`). „1“, „1.“ und „01“, „P2“ und „P02“,
„Index a“, „Rev. a“, „a)“ oder „[a]“ und „a“, „1. Ausgabe“, „1,0“ und „1“, „1 a“ und „1a“ sind derselbe
Stand: Der Planlauf läuft weiter, in KaPlan bleibt die bisherige Schreibweise, und die Zeile sagt es
gedämpft („Index 1 – in KaPlan 01, derselbe Stand“). „-“, „ohne“ oder „k. A.“ zählen wie eine leere
Zelle. Sind zwei Angaben **nur groß oder klein** geschrieben („A“ und „a“) oder heißt beides erster
Stand („0“ und ohne Index), nimmt KaPlan ebenfalls denselben Stand an, nennt diese Zeilen aber einmal
über der Tabelle; ist doch ein neuer Index gemeint, ändert man ihn am Eintrag in der Planliste.

Brechen neue Indizes der gewählten Zeilen **laufende Planläufe mit erledigten Schritten** ab, steht
über der Tabelle an erster Stelle, wie viele („… Sie lassen sich danach nur noch nachschlagen.“) – das
lässt sich nach dem Übernehmen nicht zurücknehmen.

Über der Tabelle stehen die Hinweise in **höchstens zwei Kästen** – orange, was vor dem Übernehmen zu
prüfen ist (abgebrochene Planläufe, Zeilen mit Hinweisen, zu wenig Speicher, fehlende und entfallene
Pläne), grau, was man wissen sollte (Besetzung, nur anders geschriebene Indizes) –, und die Ablagefläche
ist nach dem Lesen nur noch eine Zeile: So bleibt die Tabelle in Sicht.

**Beispielzeilen der Vorlage** legt der Import nicht versehentlich mit an: Wer seine Pläne unter die
vier Beispiele schreibt, findet sie in der Vorschau nicht vorgewählt und in der Spalte „Abgleich“ als
„Beispielzeile der Vorlage“ benannt; zum Ausprobieren lassen sie sich wählen. Erkannt werden sie an
Codierung und Titel zugleich (`istPlanBeispiel` in `domain/importVorlagen.ts`), auch aus früher
heruntergeladenen Vorlagen – wer beim Überschreiben eines davon ändert, hat eine eigene Zeile wie jede
andere. Ändert jemand an schon angelegten Beispielen den Index, gilt auch das als eigene Angabe
(neuer Index, vorgewählt). Ein Beispiel trägt keine Hinweise und zählt nicht mit, wenn KaPlan die Datei
beurteilt. *Alle übernehmbaren Zeilen wählen* nimmt es nur, wenn die Datei nichts anderes führt. Die
Termine der Beispiele liegen zwei und vier Wochen nach dem Tag des Herunterladens. Bleibt beim
Überschreiben eines Beispiels dessen Bemerkung stehen, übernimmt KaPlan sie nicht; ist sie ergänzt oder
gekürzt, geht nur der Vermerk „Beispielzeile – bitte ersetzen oder löschen“ heraus, der übrige Text
bleibt (`ohneBeispielVermerk`, ebenso für die Notiz im Funktionen-Import).

**Hinweise je Zeile** stehen unter der Bezeichnung: unbekannte Art („Art „…“ unbekannt – als Plan
gelesen“), ein Gewerk, das das Projekt nicht führt, ein Datum, das sich nicht lesen lässt („Eingang
Soll „KW 12“ nicht lesbar – nötig ist TT.MM.JJJJ“) oder das es nicht gibt („31.02.2027“), und eine
Codierung, die in der Datei oder in KaPlan mehrfach vorkommt. Ein solches Datum wird nicht übernommen und nicht
gedeutet; damit es nicht verloren geht, steht es am neuen Eintrag in der Bemerkung („Eingang Soll laut
Liste: KW 12“), wenn sie es nicht schon nennt. Die orange Leiste über der Tabelle zählt die Zeilen mit
solchen Hinweisen („… mit Hinweisen – bitte vor dem Übernehmen prüfen.“), sagt, was daraus folgt („Für
neue Einträge ohne gültiges Eingang Soll gelten Termine ab heute.“ – nur, wenn es für eine der Zeilen
stimmt: ihr Planlauf oder der ihres Planverzeichnisses beginnt mit der Liste, und auch aus den übrigen
Plänen ergibt sich kein Datum; vorhandene Einträge behalten ihr Eingang Soll), und nennt dahinter, wie viele wählbare Zeilen
die Vorschau nicht vorgewählt hat („Eine Zeile ist nicht vorgewählt.“ bzw. „… Zeilen sind nicht
vorgewählt.“ – auffällig wenig Angaben, ein älterer Stand oder „entfällt“; der Satz nennt die Vorauswahl
und zählt nicht mit, wenn jemand Haken setzt).

**Zwischenüberschriften, Summen- und Fußzeilen** einer Planerliste (eine Zeile, in der nur der Name
eines Abschnitts oder eine Summe steht) legt der Import nicht von sich aus als Pläne mit
Planlauf an: Eine neue Zeile mit auffällig wenig Angaben trägt einen Hinweis, und die Zeile mit nur
einer Angabe ist nicht vorgewählt („Nur eine Angabe – vermutlich Zwischenüberschrift, Summen- oder
Fußzeile; nicht vorgewählt“); wer sie doch übernehmen will, setzt ihren Haken. Gezählt werden die gefüllten Zellen der Zeile –
alle Spalten der Datei, auch die keinem Feld zugeordneten – und verglichen mit dem, was die Datei
sonst führt (`auffaelligWenigAngaben` in `domain/planlisteImport.ts`): Eine Zeile mit **einer**
Angabe fällt auf, wenn mindestens die Hälfte der Zeilen mehr als eine hat; eine Zeile mit **zwei**
Angaben, wenn dazu von den Zeilen mit mehr als einer Angabe mindestens die Hälfte vier oder mehr
hat. Ab drei Angaben fällt keine Zeile auf, ebenso keine, deren
Spalte *Art* eine bekannte Art nennt – und in einer Liste, die nur Titel führt, keine: Sie steht
nicht abgewählt da. Was als Text in einer Zelle steht, wertet die Erkennung nicht aus; gegen das
Schema der Plancodierung prüft der Import weiterhin nicht.

Die Erkennung hat **zwei Stufen**, denn ein still fehlender Plan wiegt schwerer als eine angelegte
Summenzeile: Eine auffällige Zeile, die genau *Plancodierung* und *Titel* nennt, ist der Form nach
ein Plan (etwa ein angekündigter, dessen übrige Angaben noch fehlen) – sie **bleibt vorgewählt** und
trägt nur den Hinweis „Nur Plancodierung und Titel – bitte prüfen, ob die Zeile ein Plan ist“. Das
gilt ebenso für eine Summenzeile, die genau in diesen beiden Spalten steht („Summe“ und „3 Pläne“):
Sie wird mit dem Hinweis vorgewählt und ist von Hand abzuwählen. Nicht vorgewählt sind die Zeilen
mit einer Angabe – auch eine einzelne Codierung ohne Titel, sie ist von einer Überschrift in der
Spalte der Plan-Nr. nicht zu unterscheiden – und jede andere Zeile mit zwei Angaben („Nur zwei
Angaben, deutlich weniger als in der Datei üblich – …“).

Fehlt einer neuen Zeile die
Plancodierung, obwohl die Datei sonst eine führt, bleibt sie vorgewählt und trägt den Hinweis „Ohne
Plancodierung – beim nächsten Einlesen nur am Titel wiedererkannt“. Alle drei Hinweise gibt es nur
an Zeilen, die einen Eintrag anlegen würden – was die Planliste schon führt, bleibt ohne sie.

**Besetzung:** Schritte, für die der neue Planlauf nach der Besetzung keine Person fände, sind kein
Hinweis der Zeile – in einem neuen Projekt träfe er jede, und die Zeilen mit Lesefehlern gingen
darin unter. Über der Tabelle steht einmal, in wie vielen neuen Planläufen der gewählten Zeilen die
Person fehlt und für welche Funktionen („… fehlt noch die Person für: …“), mit dem Satz „Sie können
trotzdem übernehmen und die Funktionen danach im Reiter „Funktion“ besetzen.“ – offene Schritte
laufender Planläufe übernehmen eine später besetzte Funktion. An der Zeile steht die Angabe gedämpft
(„… ohne Person (…)“ mit der Zahl der Schritte und ihren Funktionen; beim neuen Index zählen alle
Schritte – eine im bisherigen Lauf von Hand gesetzte Person geht nicht in den neuen Lauf mit). Im
voll besetzten Projekt entfällt beides.

Oberhalb der Tabelle zählt die Vorschau die Zeilen je Stand – die nicht vorgewählten mit auffällig
wenig Angaben für sich („… mit auffällig wenig Angaben (nicht vorgewählt)“), ebenso die Beispiele
(„… Beispielzeilen der Vorlage (nicht vorgewählt)“), die ohne Plancodierung
und die nur mit Plancodierung und Titel als Teil der neuen („neu“ mit „, davon … ohne
Plancodierung“, „… nur mit Plancodierung und Titel“). Sie zeigt zuerst nur Zeilen, die etwas
ändern oder einen Hinweis haben; **Unveränderte Zeilen zeigen (n)** blendet die übrigen dazu (ändert
keine Zeile etwas: „Keine Zeile ändert etwas.“). Die Tabelle hat keine feste Höhe – sie nutzt die
des Dialogs, ihre Kopfzeile bleibt beim Rollen stehen. Die Abschlussmeldung nennt, was angelegt,
geändert und mit neuem Index gestartet wurde, wie viele laufende Planläufe dabei abgebrochen wurden,
die gestarteten Planläufe mit Schritten ohne Person („… davon mit Schritten ohne Person: …“) und die
Einträge mit laufendem Planlauf, die in der Datei fehlten oder laut Liste entfallen.
Ein unerwarteter Fehler beim Übernehmen ändert nichts: Der Dialog bleibt mit Datei und Auswahl offen
und meldet „Die Zeilen ließen sich nicht übernehmen – die Planliste ist unverändert.“ Schritte des
Planlaufmanagements zählen in Leiste, Zeile und Meldung nicht mit. Passen die gewählten Zeilen
voraussichtlich nicht in den Speicher des Browsers, sagt eine Leiste über der Tabelle, für wie viele
Planläufe er geschätzt reicht und wie viele neu wären.

Übernommen wird in einem Zug: KaPlan rechnet Termine, Zuständigkeiten und Änderungsprotokoll danach
für den ganzen Bestand auf einmal, nicht je Zeile (`inEinerAenderung` im Store, `store/store.tsx`) – so
dauert auch eine Liste mit mehreren Hundert Zeilen nur kurz. Ebenso laufen *Neuer Index …* und
*Workflow ändern …* für die Auswahl der Planliste und der Excel-Import der Funktionen. Wechselt dadurch
die Person an einem anstehenden Schritt, nennt das Änderungsprotokoll nur, wer vorher und wer danach
zuständig ist, keinen Zwischenstand – auch wenn zwei Personen ihre Funktionen tauschen.

### Planläufe im Projekt
Der erste Reiter eines Projekts, **Planläufe**, zeigt Kennzahlen und die Planlaufliste; die Kacheln
**Demnächst fällige Planläufe** und **Überfällige Planläufe** zählen wie die Liste Planläufe – ein
Lauf zählt, sobald einer seiner anstehenden Schritte demnächst fällig bzw. überfällig ist; stehen in einem Lauf mehrere
an, zählt er einmal. Ein ausstehender Eingang beim Planlaufmanagement zählt mit; „Angekündigt“ heißt
er nur, solange er noch nicht demnächst fällig ist. Ein Klick setzt die übrigen Filter und die Suche
zurück, den Statusfilter der Liste auf „Demnächst fällig“ bzw. „Überfällig“ und rollt zu ihr – die
Liste zeigt dann genau so viele Planläufe, wie die Kachel zählt. Je Eintrag
steht in der Spalte **Aktueller Stand** der zuletzt erledigte Prozessschritt vor dem offenen –
übersprungene Schritte zählen nicht, und auch nach dem Wiederöffnen eines früheren Schritts liegt er
nie dahinter; nach einem Rücksprung ist es der zuletzt bis zum Wiedereingang erledigte –, darunter
in Grau sein Erledigungsdatum, und in der Spalte **Nächster Schritt** der offene Schritt mit seiner
Frist. Stehen in parallelen Zweigen mehrere Schritte an, nennt die Zeile den dringlichsten mit
„+n parallel“; Erinnern und Erledigt-Haken fragen dann in einem Menü nach dem Schritt („Welcher
Schritt ist erledigt?“ bzw. „Erinnerung zu welchem Schritt?“). Status, Filter und Suche
berücksichtigen alle anstehenden Schritte.

**Noch kein Planlauf:** Hat das Projekt keinen Planlauf – etwa gleich nach dem Anlegen –, steht
statt der Liste der Weg dorthin: „Planläufe entstehen in der Planliste: Mit einem neuen Eintrag
startet zugleich sein Planlauf.“ mit dem Knopf **Zur Planliste**. Führt die Planliste schon Pläne
oder Planverzeichnisse, aber keiner hat einen Planlauf (etwa nach *Lauf löschen*), heißt es
stattdessen „Die Einträge der Planliste haben keinen Planlauf – starten Sie ihn dort im Eintrag
oder legen Sie einen neuen Eintrag an.“.

Der **Erledigt-Haken** ist in der Planlaufliste, in *Meine To-Dos* der Übersicht und in der
Fristenliste derselbe Baustein (`ErledigtButton` in `components/SchrittStatus.tsx`) und erledigt
nie stillschweigend: Bei einer Entscheidung fragt er nach der Antwort („„Formale Prüfung“ – mit
welcher Antwort?“; je Antwort ihr Weg, etwa „weiter mit „PLM an BVB zur Freigabe““ oder „zurück
zu …“ mit „· Nacharbeit“, die schon vorgemerkte ist hervorgehoben), danach nach dem Tag:
**Heute**, **Gestern** – liegt gestern kein Arbeitstag: **Letzter Arbeitstag**; nur, wenn er nicht
vor dem Eingang liegt – oder **Anderes Datum …** (Dialog *Schritt erledigen* mit Antwort und Ist,
höchstens heute; ein Ist vor dem Eingang zeigt einen Hinweis – am ersten Schritt „Das Ist liegt vor
dem geplanten Beginn (…) – die Fristen danach zählen ab dem Ist.“). Verlangt der Schritt eine Freigabe-
bzw. Prüfbericht-Nr., fragt derselbe Dialog sie mit ab – nur bei der ersten (zustimmenden)
Antwort. Nach einem Prüfbericht fragt der Haken nie – den erstellt man bei Bedarf im Planlauf
(siehe *Prüfbericht zur formalen Prüfung*). Die Kurzmeldung nennt den Plan (seine Nummer, ohne
Nummer den Titel), den Schritt, die Antwort und ein Ist, das nicht heute ist
(„LI-KIB-EUE-102 · „Formale Prüfung“: Erledigt mit „Nein“ am 02.12.2026“) – auch, wenn der Schritt
den Planlauf abschließt (dann mit „– alle Schritte erledigt, Planlauf abgeschlossen.“). Im Planlauf
selbst entfällt der Plan, dort steht er im Kopf. Verschwindet die Zeile danach aus der Liste
– in der Fristenliste, unter *Meine To-Dos* oder in den Planläufen eines Projekts, wenn der Lauf
endet oder aus dem Filter fällt –, bleibt der Tastaturfokus in der Liste: am Haken der nächsten
Zeile, sonst der vorigen, sonst an der Überschrift der Karte; folgt noch der Dialog *E-Mail senden*
oder *… erfassen*, erst nach dessen Schließen (`fokusInListeHalten` in `src/shared/fokus.ts`, die
Karte trägt `data-fokus-liste`).

**Erinnert wird nicht an sich selbst:** Steht ein Schritt bei Ihnen selbst (eigener Kontakt bzw.
Funktion Planlaufmanagement), fehlt an ihm der Knopf *Erinnern* – in Übersicht, Fristenliste,
Planlaufliste und Planlauf –, und *Erinnern …* lässt ihn mit einem Hinweis außen vor. Ist er ein
anstehender **Versandschritt** (etwa „PLM an BVB zur Freigabe“), steht dort stattdessen
**Versandmail …**: die Versandmail an die danach Zuständigen für diesen Planlauf (siehe
*Versandmail*). Der **Fortschritt** ist nach Fristen gewichtet: die
Fristen der erledigten Schritte im Verhältnis zu ihnen plus den Fristen aller laut Prognose noch
ausstehenden Ausführungen – ein Rücksprung senkt ihn also; 100 % hat nur ein abgeschlossener Lauf.
Im Kopf des Planlaufs zählt die Unterzeile der Kennzahl die Schritte über denselben Weg – die
erledigten im Verlauf und, was laut Prognose noch aussteht, nach einem Rücksprung samt der
Wiederholung („2 von 16 Schritten erledigt · nach Fristen gewichtet“; der Tooltip erklärt die
Gewichtung); ein abgeschlossener Lauf zählt seinen Verlauf („13 von 13 Schritten im Verlauf
erledigt“).
Die Liste ist nach Planpaketen gegliedert – die Segmente **Planpakete** und **Pläne & Verzeichnisse**
in der Kartenzeile zeigen die Pakete allein bzw. mit ihren Einträgen –; die Zeile eines Pakets zählt
seine Planläufe wie der Kopf der Karte („Planpaket · 9 laufend · 13 abgeschlossen“).
Planverzeichnisse lassen sich am Pfeil vor Symbol und Titel aufklappen (zunächst zugeklappt). Darunter stehen die Pläne – mitlaufend mit **Herauslösen …**,
herausgelöst mit eigenem Schritt und Status. Ein Verzeichnis mit Plänen einzeln erscheint als
zusammenfassende Zeile mit derselben Zählung („6 laufend“) und **Bündeln …**. Abgebrochene Läufe
stehen gesammelt am Ende unter einer eigenen, zunächst zugeklappten Zeile **Abgebrochen**.

**Mehrfachauswahl:** Über die Kästchen-Spalte lassen sich Planläufe wählen – Planpaket, *Ohne
Planpaket*, Verzeichnis und Kopfzeile wählen ihren Inhalt, abgebrochene Läufe sind nicht wählbar.
Die [Aktionsleiste](#aktionsleiste-der-listen) unten im Fenster nennt die Zahl der gewählten Zeilen
(„5 Einträge ausgewählt“ – wie in der Planliste; mitlaufende Pläne eines Verzeichnisses zählen mit) und
bietet **Schritte erledigen …** (*Ist-Datum für alle* – höchstens heute –, erledigt oder
übersprungen, je Lauf die anstehenden Schritte; was an einem anderen Tag kam, bekommt in seiner
Zeile ein eigenes **Ist**, siehe unten; gleichnamige Schritte lassen sich gemeinsam beantworten und
mit einer Nachweis-Nr. versehen; eine Vorschau nennt Rücksprünge und Abschlüsse, und der Hauptknopf nennt die
Zahl der Schritte, die wirklich erledigt werden – ohne die, die ausgelassen werden, etwa weil die
Nachweis-Nr. fehlt (würde keiner erledigt, ist er gesperrt); danach folgen das Ergebnis
und auf Wunsch **E-Mail senden** – denselben Dialog gibt es für gewählte Schritte unter
*Fristen & Erinnerungen*), **Erinnern …** (eine E-Mail je Person mit all ihren Schritten –
mehrere Personen mit gemeinsamer Adresse bekommen je eine, siehe
[Fristen & Erinnerungen](#fristen--erinnerungen) –
ohne Schritte bei Ihnen selbst, ein Hinweis nennt ihre Zahl),
**Versandmail …** (siehe *Versandmail*),
**Exportieren …** (Export mit der Auswahl vorgewählt) und **Auswahl aufheben**. Ein gewählter
mitlaufender Plan wirkt auf den Planlauf seines Verzeichnisses.

**Tage in *Schritte erledigen …*:** Alle Zeilen folgen dem *Ist-Datum für alle* (vorbelegt mit
heute). Trägt man in einer Zeile ein anderes **Ist** ein – etwa bei Rückmeldungen, die gesammelt
nachgetragen werden –, geht es vor und bleibt stehen, auch wenn sich das gemeinsame ändert; der
Dialog nennt, bei wie vielen Schritten das so ist. Leert man das Feld ganz und verlässt es, folgt
die Zeile wieder dem gemeinsamen. Steht nur ein Schritt zur Wahl, genügt das eine Feld *Ist-Datum*.
Ein späteres Ist als heute sperrt den Hauptknopf, ebenso ein halb getipptes oder unmögliches Datum
(31.11.), ein Jahr vor 1900 und ein leeres *Ist-Datum für alle*, solange ihm eine Zeile folgt.
Was den Hauptknopf sperrt, steht links neben ihm und ist so ohne Rollen zu sehen.
Dort ist auch ein Ist vor dem Eingang zu bestätigen („Ist-Datum vor dem Eingang bei 2 Schritten
bestätigen“; am ersten Schritt heißt es dort und in der Zeile „geplanter Beginn“ statt „Eingang“) –
die Bestätigung gilt für genau diese Zeilen mit diesem Tag; eine Zeile ohne die verlangte Nummer
wird ausgelassen und zählt dabei nicht mit.
**Freigabe vom** neben der Freigabe-Nr. ist dagegen das Datum auf der Freigabe: Es zeigt das Ist der
Zeile, solange nichts anderes eingetragen ist (für ein leeres oder unfertiges Feld gilt dasselbe wie
beim Ist), und ändert keine Frist; weicht es ab, sagt der Dialog das („… – die Fristen danach zählen
ab dem Ist.“). **für alle gleichen Schritte** überträgt die Nummer samt diesem Datum, nicht das Ist. Nach *Wieder öffnen* als Korrektur sind Nummer und *Freigabe vom*
mit den bisherigen vorbelegt (siehe
[Nachweise](#nachweise-freigabe--und-prüfbericht-nummern)).

Die Planlaufliste lässt sich über die Spaltenüberschriften **sortieren** – nach Bezeichnung, Gewerk,
Datum des aktuellen Stands, Soll-Termin des nächsten Schritts, Zuständigkeit, Fortschritt oder Status
(überfällige zuerst). Ein zweiter Klick kehrt die Richtung um, ein dritter hebt die Sortierung auf. Sortiert wird
innerhalb der Planpakete, die Paketzeilen folgen derselben Spalte.

Die **Kopfzeile der Tabellen bleibt beim Scrollen stehen**, sodass die Spaltenbezeichnungen auch in
langen Listen sichtbar sind – solange die Tabelle in ihre Karte passt; eine breitere scrollt quer.

**Filtern** geschieht in derselben Überschrift: Der Trichter neben *Gewerk*, *Zuständig* und *Status*
öffnet die Auswahl der vorhandenen Werte (der gewählte ist im Menü hervorgehoben, „Alle“ hebt den
Filter auf); der gewählte Wert steht anschließend in der Überschrift.
Die **Suche** findet, was die Zeile zeigt – Nummer, Titel, Gewerk und Index, Planpaket, dazu Schritt,
Funktion und Person aller anstehenden Schritte, nicht den zuletzt erledigten („Freigabe“ zeigt die
Planläufe, in denen sie ansteht). Sie steht oben in der Kartenzeile neben der Gliederung, daneben
erscheint bei gesetzten Filtern *Filter zurücksetzen*.

### Aktionsleiste der Listen
Planliste, *Planläufe* und *Fristen & Erinnerungen* zeigen ihre Sammelaktionen in derselben Leiste
(`AuswahlLeiste`). Sie erscheint, sobald etwas gewählt ist, und haftet am unteren Rand des Fensters;
am Ende der Liste ist sie der Fuß der Karte. Beim Anhaken rückt keine Zeile von der Stelle, und Anzahl
und Aktionen sind überall in der Liste zu sehen.

* **Aufbau:** zuerst die Zahl der gewählten Zeilen, gleich dahinter **Auswahl aufheben**, dann die
  Aktionen. Ist die Karte höchstens 800 px breit – Telefon, stark vergrößerte Anzeige –, bleibt es
  bei einer Zeile, die quer rollt.
* **Anderes unten im Fenster:** Kurzmeldungen stehen über der Leiste, der Hinweis *Neue Fassung von
  KaPlan verfügbar* darunter. Dialoge, Aufklappmenüs und die aufgeklappte Seitenleiste liegen über
  ihr.
* **Nach einer Aktion** hebt sich die Auswahl meist auf, und die Leiste verschwindet. Der
  Tastaturfokus geht dann an das Kästchen, an dem zuletzt gewählt wurde; steht seine Zeile nicht mehr
  da, an das nächste darunter, sonst darüber, in der leeren Liste an die Überschrift der Karte. Nach
  *Abbrechen* und Escape kehrt er an den Knopf der Leiste zurück.
* **Mit der Tastatur** folgt auf ein gesetztes Kästchen der Sprung **Zu den Aktionen**, aus der
  Leiste führt **Zurück zur Liste** an dieselbe Stelle; beide sind nur zu sehen, solange sie den Fokus
  haben. Eine mit Tab erreichte Zeile rollt über die Leiste. Bildschirmleser hören jede Änderung der
  Anzahl und finden die Leiste als Bereich „Aktionen für die Auswahl“.

### Zuständigkeiten
Ein Schritt nennt eine **Funktion**; wer sie ausfüllt, steht unter **Funktion** des Projekts (das Planlaufmanagement übernimmt stets die angemeldete Person).
Gemeint ist stets die Funktion des Gewerks des Plans – ersatzweise die übergreifende gleichen
Namens. **Füllt die Funktion des Gewerks niemand aus, springt die besetzte übergreifende Funktion
ein:** Den Schritt bearbeitet dann ihre Person, bis die Funktion des Gewerks selbst besetzt ist
(die Funktionsauswahl in *Person hinzufügen* sagt es an der unbesetzten Funktion: „es gilt die
übergreifende Funktion: …“). Das gilt für laufende und neue Planläufe, für E-Mail-Regeln „an Funktion“ und die
Vorbelegung beim Anpassen eines Schritts; die Seite im Terminnachweis folgt weiter der Funktion
des Gewerks. Darum bietet die Auswahl beim Anpassen eines Schritts nur die Funktionen dieses Gewerks und
die übergreifenden an, jede einmal. Die
Zuordnung wird laufend nachgezogen: Wird eine Person erst nach dem Start eines Planlaufs eingetragen
oder wechselt sie während des Projekts, gilt die neue Besetzung sofort auch in laufenden Planläufen.
Bereits erledigte Schritte behalten ihre Person, ebenso Schritte, in denen im Planlauf eine Person
von Hand gewählt wurde. Wird die von Hand gewählte Person aus dem Projekt gelöscht, folgt der
offene Schritt wieder der Besetzung seiner Funktion – die Rückfrage *Person löschen?* nennt vorher,
wie viele offene Schritte es sind, wer sie bekommt und wie viele danach niemanden haben.

### Prozessketten
Ein Schritt ist eine **Aufgabe** oder eine **Entscheidung**, hat eine Frist in Tagen (siehe
*Zählweise* unter *Planläufe (Soll-/Ist-Termine)*) und
einen Verantwortlichen (Funktion). Entscheidungen erhalten zwei Antwortmöglichkeiten („Ja“/„Nein“ als
Vorbelegung, frei überschreibbar); weitere lassen sich ergänzen. Je Antwort wird festgelegt, mit
welchem Schritt es weitergeht – mit dem nächsten Schritt, einem beliebigen anderen oder dem Ende des
Laufs – und ob sie **zu Nacharbeit führt** (Vorgabe: alle außer der ersten); der Weg danach gilt im
Terminnachweis als Nacharbeit. Die erste Antwort bildet den **Standardverlauf**, die übrigen die
**Abweichungen**.

Zeigt eine Antwort oder das „Weiter mit“ einer Aufgabe auf einen bereits durchlaufenen Schritt
zurück, entsteht eine **Schleife** (z.B. Überarbeitung nach einer Prüfung): Der Ablauf endet dort
nicht, sondern nimmt den genannten Schritt in einem weiteren Durchlauf erneut auf.

**Parallele Blöcke.** Schritte, die gleichzeitig laufen, bilden einen parallelen Block aus zwei oder
mehr **Zweigen**. Ein Block wird immer als Ganzes betreten – alle Zweige beginnen zugleich –, und
weiter geht es hinter dem Block, wenn alle Zweige erledigt sind (Zusammenführung). Im Zweig geht es
zum nächsten Schritt des Zweigs, zum Zweigende oder zurück auf einen früheren Schritt desselben
Zweigs (**Zweig-Rücksprung**, etwa eine erneute Nachreichung); ein Ziel in einem anderen Zweig ist
unzulässig. Ein Ziel außerhalb des Blocks ist ein **Ausstieg** (etwa „Nein“ einer Prüfung zur
Rückmeldung an den Planer): Ist der auslösende Schritt erledigt, beginnen die übrigen Zweige nichts
Neues mehr – Laufendes wird noch erledigt –, und es geht am Ziel des Ausstiegs weiter. Ein
Rücksprung auf einen Schritt im Block betritt wieder den ganzen Block. Blöcke lassen sich nicht
schachteln.

**Workflow-Editor.** Workflows werden in einem bildschirmfüllenden Editor bearbeitet – projektübergreifend
unter *Workflows*, als Projektvariante im Reiter *Workflows* des Projekts und für einen einzelnen
Planlauf über *Individueller Workflow*. Über einem projektübergreifenden Workflow steht, dass Änderungen für alle
künftigen Planläufe aller Projekte gelten und laufende unverändert bleiben; bei einem mitgelieferten
dazu „Bringt eine neue Fassung von KaPlan diesen Workflow verbessert mit, ersetzt sie ihn; haben Sie
ihn geändert, bleibt Ihre Fassung als Kopie „… (eigene Fassung)“ erhalten.“ (siehe den Absatz
zu Stammdatenfassung 8 weiter unten). Links steht der Ablauf als Bild: in der Spalte
*Standardverlauf* die Karten des Regelwegs von *Planlauf starten* bis *Planlauf beenden*, rechts
daneben unter *Abweichungen* die Schritte, die nur über eine andere Antwort erreicht werden, mit
farbigen Linien und Antwortbeschriftungen; Rücksprünge sind eigens gekennzeichnet. Jede Karte zeigt
Art, Nummer, Bezeichnung, Funktion und Frist. Ein Klick öffnet rechts die *Schrittdetails*
(Bezeichnung, Art, verantwortliche Funktion – gewählt aus einer Liste mit Suche, siehe unten –, Frist, Nachweis, *Hinweis zum Schritt*, „Weiter mit“ bzw. die Antworten mit
*Als Standardverlauf*, *E-Mails* (siehe *E-Mail-Regeln*), *Anliegen in der Versandmail*, Verschieben im Standardverlauf, Duplizieren,
Entfernen). Karten mit E-Mail-Regeln tragen das Kennzeichen „E-Mail“ bzw. „… E-Mails“, Karten mit
einem *Hinweis zum Schritt* das Kennzeichen „Hinweis“ (der Text steht im Tooltip). Der Hinweis ist
eine Arbeitsanweisung für den Schritt (etwa „Prüfbericht mit Prüfvermerken anfordern und
ablegen“); jeder neue Planlauf übernimmt ihn als Bemerkung am Schritt. Ohne gewählten
Schritt listet die *Übersicht* alle E-Mails des Workflows, ein Klick führt zum Schritt. „+“ zwischen zwei Karten fügt dort eine Aufgabe ein, *Schritt hinzufügen* hängt einen
Schritt an. Ein paralleler Block erscheint als Containerkarte „Parallel · … Zweige“ mit den
Zweigen nebeneinander (bei Platzmangel untereinander), Gabel- und Zusammenführungsbalken, „+“ je
Zweig, Abweichungen im Zweig gestrichelt darunter und Ausstiegen als Text; angelegt wird er über
*Schritt hinzufügen* → *Parallele Zweige* oder in den Schrittdetails mit *Parallel dazu ausführen*,
aufgelöst mit *Aus dem Block lösen*. Ändert sich dabei der Anschluss hinter einem Block, weist der
Editor darauf hin. *Früher im Ablauf* / *Später im Ablauf* ändert nur die Reihenfolge im
Standardverlauf: Sprünge anderer Schritte zum verschobenen Schritt (Rücksprung, Nacharbeit) führen
weiter zu ihm. Fallen beim Entfernen oder Lösen Schritte aus ihrem Zweig heraus, werden sie nicht
zum Anschluss des Blocks, sondern nicht mehr erreicht – die Fußzeile meldet sie. Block und Zweige
lassen sich **benennen**: im Abschnitt *Parallel* der
Schrittdetails mit *Name des Blocks* und *Name des Zweigs*; ein Klick auf den Kopf der
Containerkarte wählt den ersten Schritt des Blocks und setzt den Cursor in *Name des Blocks*. Die
Karte heißt dann etwa „Versand · parallel, 4 Zweige“, die Zweigköpfe tragen ihren Namen statt
„Zweig 1“ usw. Neue Schritte im Block bzw. Zweig übernehmen die Namen, ein neuer Block beginnt ohne;
Planläufe übernehmen sie mit dem Workflow. Änderungen lassen sich rückgängig machen (Strg+Z / Strg+Y) – was nichts ändert
(dieselbe Funktion noch einmal gewählt, im selben Feld zurückgetippt), zählt nicht mit; die Fußzeile meldet
Unvollständiges (fehlende Bezeichnung, Entscheidung ohne Antwort, nie erreichte Schritte) und
Abläufe, die anders enden als gedacht (nächster Absatz), und
erst *Speichern* bzw. *Übernehmen* schreibt den Stand.

**Nacharbeit anlegen.** In jeder Auswahl „Weiter mit“ – an der Antwort einer Entscheidung wie an einer
Aufgabe – steht **+ Neuer Schritt**: Er legt eine Aufgabe genau in diesen Übergang und öffnet sie,
der Cursor steht in *Bezeichnung*. Alle anderen Übergänge bleiben, wie sie sind. Trägt die Antwort
„führt zu Nacharbeit“ und hat noch keinen eigenen Weg (sie geht weiter wie die erste Antwort oder
beendet nur den Planlauf bzw. den Zweig), führt der neue Schritt zurück zur Entscheidung, sonst zum
bisherigen Ziel. So entsteht etwa nach „Nein“ der Weg „Rückmeldung an Planer“ – „Erneute Vorlage“ –
zurück zur Prüfung: am neuen Schritt noch einmal „Weiter mit“ → *+ Neuer Schritt*. Solange es keine
Abweichungen gibt, steht dieser Weg in ihrer leeren Spalte. Pfeil- und Bildtasten öffnen die Auswahl,
gewählt wird mit der Eingabetaste.

Mit ungespeicherten Änderungen **fragt der Editor nach**, bevor sie verloren gehen – „Änderungen
verwerfen?“ mit *Weiter bearbeiten* und *Verwerfen*. Das gilt für *Abbrechen*, das Kreuz, Escape und
einen Klick daneben ebenso wie für „Zurück“ und „Vorwärts“ des Browsers und eine von Hand geänderte
Adresse: Die Seite bleibt stehen, bis die Rückfrage beantwortet ist, und *Verwerfen* schließt nur
den Editor. Beim Neuladen und beim Schließen des Fensters fragt der Browser mit seinem eigenen
Hinweis. Ohne Änderungen – auch, wenn alle zurückgenommen sind – führt „Zurück“ wie sonst auf die
vorige Seite.

Die **Ablaufprüfung** in der Fußzeile sieht auch, wohin die Antworten führen. Diese Hinweise sperren
das Speichern nicht: Eine Antwort, die als Nacharbeit gekennzeichnet ist und doch den Planlauf oder
ihren Zweig beendet – etwa „Nein“, wenn hinter einer neuen Entscheidung weitere Schritte angehängt
wurden –, meldet sie mit „Entscheidung …: „…“ bedeutet Nacharbeit, beendet aber den Planlauf – er
gälte als abgeschlossen. Bitte „Weiter mit“ wählen oder „führt zu Nacharbeit“ abwählen.“ Dasselbe
gilt, wenn der Weg erst nach weiteren Aufgaben endet, ohne den Standardverlauf wieder zu erreichen:
Dann heißt es „… beendet aber nach Schritt … den Planlauf …“, und ein Klick auf den Hinweis öffnet
diesen Schritt. Führt der Weg über seine Aufgaben in den Standardverlauf zurück oder wird auf ihm noch
einmal entschieden, steht dort nichts. Führt eine
spätere Antwort mit Nacharbeit auf einen Schritt, der im Standardverlauf erst noch kommt – etwa
„Nein“ auf „Rückmeldung an Planer“ am Ende der Liste –, steht dort „Entscheidung …: „…“ bedeutet
Nacharbeit, führt aber zu Schritt … im Standardverlauf – den durchläuft ein Plan auch nach „…“.“ mit
derselben Bitte. Führen alle
Antworten zum selben Ziel, steht dort „Entscheidung …: Alle Antworten führen zu Schritt … – die
Entscheidung ändert am Ablauf nichts.“ (nicht, wenn eine Antwort eigene E-Mails hat). Und kommt ein
Planlauf ab einem Schritt bei keiner Antwort mehr zum Ende – eine Schleife ohne Ausgang –, meldet
sie „Ab Schritt … führt kein Weg zum Ende … – ein Planlauf käme dort nie zum Abschluss.“, je
Schleife einmal; für einen Zweig entsprechend.

Das Menü *Schritt hinzufügen* bleibt auch im schmalen Fenster ganz lesbar und lässt sich mit den
Pfeiltasten bedienen; Escape schließt nur das Menü. Hinter einem Schritt in einem parallelen Block
steht *Parallele Zweige* mit dem Grund, warum es dort nicht geht. Der **Tastaturfokus** bleibt im
Editor: Schließen sich die Schrittdetails, steht er an der Karte des Schritts, nach *Entfernen* an
der nächsten (sonst der vorigen) Karte und ohne Schritte an *Schritt hinzufügen*; nach *Duplizieren*
ist die Bezeichnung der Kopie markiert, nach *+ Neuer Schritt* steht er in der des neuen Schritts.

Die **verantwortliche Funktion** eines Schritts wird in den Schrittdetails und in der Tabelle
*Schritte und Fristen* aus einer **Liste mit Suche** gewählt, in allen drei Editoren gleich
(Baustein `FunktionsAuswahl`, derselbe wie in *Person hinzufügen*): Getippt wird nach Bezeichnung,
Gewerk, Art, Kürzel oder einer gleichbedeutenden Bezeichnung; die Liste ist nach Art gegliedert und nennt je Bezeichnung die Gewerke, in
denen es sie gibt (eines als Abzeichen, mehrere als Zeile). Pfeiltasten und Eingabetaste wählen,
Escape schließt nur die Liste, nicht den Editor. Eintippen lässt sich keine Funktion mehr – eine
unbekannte Bezeichnung aus einem älteren Bestand steht weiter im Feld.

Die Fußzeile prüft auch die **verantwortlichen Funktionen** – als Hinweis, der das Speichern nicht
sperrt: Eine Bezeichnung, die es weder projektübergreifend noch in einem Projekt gibt, meldet sie
mit „Funktion „…“ gibt es nicht – meinten Sie „…“?“ (die ähnlichste bekannte Bezeichnung, etwa
„Planlaufmanagement“ für „Planlaufmanagment“) bzw. „… – im Planlauf hätte der Schritt keine
zuständige Person.“, wenn keine ähnlich ist. Ob jemand die Funktion im Projekt ausfüllt, prüft sie
nicht – dafür steht im Reiter *Funktion* die Karte *Lücken der Zuständigkeit*. Derselbe Hinweis
steht in den Schrittdetails unter der Funktion, mit dem Knopf „„…“ übernehmen“ für den Vorschlag. Ebenso meldet sie eine
E-Mail-Regel, deren Vorlage gelöscht wurde: „Schritt …: Die E-Mail-Regel „…“ nennt eine Vorlage,
die es nicht mehr gibt – bitte eine Vorlage wählen.“ – im Feld *Vorlage* der Regel steht dann
„Vorlage fehlt – bitte wählen“, und der Satz der Regel sagt „E-Mail (Vorlage fehlt)“.

Oben schaltet **Ablaufbild / Schritte und Fristen** auf eine **Tabelle** aller Schritte in der
Reihenfolge des Ablaufbilds – gegliedert in *Standardverlauf*, *Abweichungen* und *Nicht
erreichbar* – mit den Spalten *Nr.*, *Bezeichnung*, *Funktion*, *Frist* (die Überschrift nennt die
Einheit: Arbeitstage) und *Nachweis*. Beim Rollen bleibt die Kopfzeile am oberen Rand stehen; wo die
Tabelle nicht in die Breite passt (Telefon), rollt sie quer und die Kopfzeile mit.
Bezeichnung, Funktion, Frist und Nachweis lassen sich dort direkt ändern – Fristen etwa in einem
Zug –, mit denselben Rückgängig-Schritten wie in den Schrittdetails; ein Klick auf *Nr.* öffnet den
Schritt in den Schrittdetails, Schritte in parallelen Blöcken nennen Block und Zweig. Unter dem
Standardverlauf steht seine Summe („Summe im Standardverlauf – je Block der längste Zweig“). Ein
Fristfeld darf beim Tippen leer sein, ohne auf „0“ zu springen; gerechnet wird dann mit 0, beim
Verlassen steht „0“ im Feld (0 bis 999, wie in den Schrittdetails und in *Schritt anpassen*). Gezählt
werden ganze Tage: „2,5“ sind 2. Auf schmalen Bildschirmen stehen die
Schrittdetails in einem Blatt von unten, bei mittlerer Breite in einer Schublade; Escape schließt
dann zuerst Blatt bzw. Schublade, erst danach den Editor. Unter 1280 px Fensterbreite entfallen die
Kennzahlen im Kopf (Schritte, Blöcke, Dauer im Standardverlauf – sie stehen auch in der *Übersicht*);
reicht der Platz dann noch nicht, rücken Umschalter und Werkzeuge unter den Titel.

**Workflow drucken.** *Drucken / PDF …* steht an jeder Workflow-Karte (projektübergreifende Workflows
und Projektvarianten) und im Kopf des Workflow-Editors – dort wird der Stand im Editor gedruckt, auch
mit noch nicht gespeicherten Änderungen (der Kopf sagt das), ebenso im *Individuellen Workflow*
eines Planlaufs. Der Dialog **Workflow drucken** fragt nach dem **Papierformat** – *A4 quer*,
*A3 quer* oder *A2 quer* – und ob die **Tabelle der Schritte** mitkommt. Vorgewählt ist das kleinste
Format, auf dem die Schrift im Ablaufbild gut lesbar ist (ab 6 pt): *A3 quer*, für große Workflows
*A2 quer*; *A4 quer* wird nie vorgewählt, bleibt aber wählbar (dann mit Warnung, wenn die Schrift
zu klein wird). Auf mehrere Seiten verteilt wird das Bild nicht. Gedruckt werden
im Kopf Name, Art des Workflows (etwa „Projektübergreifender Standard-Workflow“ oder
„Projektvariante · …“), „Fristen in Arbeitstagen (AT)“, der Stand („Stand: mitgelieferte Fassung“, das
Datum der letzten gespeicherten Änderung oder „Stand: im Editor geändert, noch nicht gespeichert“)
und das Druckdatum, darunter die Beschreibung und das **Ablaufdiagramm** – dasselbe Bild wie in der
Anlage des Pflichtenhefts (dort immer A3 quer), eingepasst in das gewählte Format; je größer das Papier, desto größer
darf die Schrift werden (bei *VVBau mit Prüfstatik* etwa 5 pt auf A4, 7,5 pt auf A3, 11,5 pt auf
A2). Wird sie auf dem gewählten Format kleiner als 6 pt, warnt der Dialog und nennt das kleinste
Format, auf dem sie gut lesbar ist („… Gut lesbar ist sie ab A3 quer.“). Die Tabelle steht auf einer eigenen Seite in der Reihenfolge des Ablaufbilds – gegliedert wie
*Schritte und Fristen* – mit *Nr.*, *Bezeichnung* (dazu Block und Zweig, bei Entscheidungen die
Antworten), *Funktion*, *Frist* mit ausgeschriebener Einheit, *Nachweis*, *E-Mail-Regeln* (kurz,
etwa „Erledigt: E-Mail an die Zuständigen danach“; nennt eine Regel eine gelöschte Vorlage: „E-Mail
(Vorlage fehlt)“) und *Hinweis zum Schritt*, ohne Termine. Die Zeile *Abweichungen* steht nie allein
am Seitenende. Die
Einheit ist überall Arbeitstage (im Bild „AT“) – im Projekt wie projektübergreifend.
Das Papierformat gibt KaPlan dem Druckdialog vor; „Als PDF sichern“ übernimmt es.

Mitgeliefert sind die drei vorgegebenen Ketten **VVBau ohne Prüfstatik**, **VVBau mit Prüfstatik**
und **VVBau STE** mit ihren Verzweigungen und Rücksprüngen. Jede Prüf- bzw. Freigabeentscheidung
hat neben „Ja“ und „Nein“ die Antwort **Nachreichung**: Der Fachplaner reicht beim ablehnenden
Prüfer nach („Nachreichung an …“), dieselbe Funktion prüft bzw. gibt die Nachreichung frei – „Ja“
führt weiter wie das „Ja“ der Ausgangsentscheidung, „Nein“ zur Rückmeldung an den Planer, eine
weitere „Nachreichung“ zurück zur Nachreichung. In *VVBau mit Prüfstatik* laufen Fachprüfung und
Prüfstatik als paralleler Block (jede mit eigener Nachreichung im Zweig, „Nein“ als Ausstieg zur
Rückmeldung an den Planer); in allen drei Ketten laufen nach der Genehmigung der digitale Versand an
Bau AN, BVB und BÜW sowie der Plotauftrag parallel, danach der Postversand an Bau AN und BÜW. Die
Blöcke sind benannt: *Prüfung* (Zweige *Fachprüfung* und *Prüfstatik*), *Versand* (*Bau AN*,
*BVB*, *BÜW*, *Plot*) und *Postversand* (*Bau AN*, *BÜW*). Die
Fristen sind dort nicht vorgegeben und daher als Erfahrungswerte vorbelegt (z.B. 10 Tage
Planerstellung, 3 Tage formale Prüfung, 10 Tage BVB-Freigabe, 15 Tage Fachprüfung, je 5 Tage für
Nachreichung und Prüfung der Nachreichung); sie lassen sich je Kette und je Planlauf ändern.

**Versandschritte** tragen ein *Anliegen in der Versandmail*: „PLM an BVB zur Freigabe“ →
Freigabe, „PLM an BVB zur Freigabe zur fachtechnischen Prüfung“ → Vorprüfung, „PLM an Fachprüfer
und Prüfstatiker“ und „PLM an Planprüfer“ → Prüfung, „PLM an PL zur Genehmigung“ → Genehmigung;
alle übrigen Schritte keins.

**E-Mail-Regeln.** Der Workflow legt je Schritt fest, **ob, wann und mit welcher Vorlage** KaPlan
eine E-Mail **an wen** vorschlägt – im Abschnitt *E-Mails* der Schrittdetails, je E-Mail eine Regel:

* **Wann:** *Sobald der Schritt ansteht* oder *Nach dem Erledigen*. Bei Entscheidungen zusätzlich
  je Antwort (*Bei Antwort „Ja“*, *Bei Antwort „Nein“* …) – so gehören zu den Ausgängen einer
  Entscheidung verschiedene E-Mails; *Nach jeder Antwort* gilt unabhängig vom Ausgang.
* **An:** *Nächste Zuständige* (die Personen, deren Schritte als Nächstes anstehen), *Zuständige
  dieses Schritts* oder eine **Funktion im Projekt** (etwa der Fachplaner, der vom Ergebnis einer
  Freigabe erfährt) – gemeint ist die Person, die die Funktion für das Gewerk des Plans ausfüllt.
  Gewählt wird im selben Feld mit Suche wie die Funktion eines Schritts; die beiden festen Empfänger
  stehen oben in der Liste.
* **Vorlage:** eine der E-Mail-Vorlagen oder *Vorlage automatisch wählen* – dann nach der Lage:
  nach einem Versandschritt **Versand**, bei mehreren Schritten die **Sammelerinnerung**, sonst
  die erste Vorlage mit Anlass *Übergabe*. Für E-Mails an eine Funktion bzw. an die Person des
  erledigten Schritts ist es die erste mit Anlass *Allgemein* (fehlt sie, *Übergabe*) – auch bei
  mehreren Schritten keine Sammelerinnerung, denn für diese Personen steht nichts aus.

Ein Schritt ohne Regel schlägt keine E-Mail vor. Verschickt wird nie selbsttätig: Nach dem
Abschluss eines Schritts bietet **E-Mail senden** die vorgesehenen E-Mails an (siehe *Planlauf*).
Die mitgelieferten Workflows sehen eine E-Mail an die nächsten Zuständigen überall dort vor, wo
die Arbeit an eine andere Funktion als das Planlaufmanagement übergeht – bei Entscheidungen je
Antwort („BVB-Freigabe“: nur bei „Nachreichung“, denn nach „Ja“ und „Nein“ ist das
Planlaufmanagement an der Reihe). An die eigene Person geht nie eine E-Mail. Der Platzhalter
`{{antwort}}` nennt in der E-Mail die gewählte Antwort einer Entscheidung.

Die Regel an **Rückmeldung an Planer** nutzt in den mitgelieferten Workflows die Vorlage
**Rückmeldung mit Prüfvermerken**: Sie nennt dem Planer, welcher Prüfschritt mit welchem Ergebnis
zurückgewiesen hat, wer geprüft hat und wann, und bis wann der überarbeitete Plan erneut vorzulegen
ist (Platzhalter `{{ausloeser.schritt}}`, `{{ausloeser.antwort}}`, `{{ausloeser.person}}` und
`{{ausloeser.datum}}`, siehe [Projekteinstellungen](#projekteinstellungen)). In **vorhandenen
Beständen** trägt KaPlan sie einmalig beim Laden (Datenfassung 20) in die Workflows ein –
projektübergreifende und Projektvarianten –, an jeder E-Mail-Regel eines Schritts „Rückmeldung an
Planer“, die noch keine Vorlage fest gewählt hat; nicht, wenn die Vorlage gelöscht wurde. Ein Schritt
ohne E-Mail-Regel bekommt keine, laufende Planläufe bleiben unverändert (wer die Regel dort will,
speichert den Workflow und übernimmt sie auf die Frage nach laufenden Planläufen). Eine gelöschte
mitgelieferte Vorlage kommt mit einer neuen Fassung nicht wieder – unter *Vorlagen* holt sie
**Mitgelieferte Vorlage wiederherstellen** zurück (siehe [Projekteinstellungen](#projekteinstellungen)).

Planläufe übernehmen die Regeln beim Start mit ihren Schritten. Ändert das Speichern eines
Workflows seine E-Mail-Regeln, fragt KaPlan, ob laufende Planläufe aus diesem Workflow sie
übernehmen sollen – für Schritte gleicher Bezeichnung, Art und Funktion; Schritte, Fristen und
Termine der Planläufe bleiben dabei unverändert.

Diese Ketten kamen mit Stammdatenfassung 5, das Anliegen mit Fassung 6. Ein vorhandener Bestand
übernimmt sie beim Laden; wer einen mitgelieferten Workflow der Fassung 4 bzw. 5 selbst geändert
hatte, behält diesen als eigene Kopie „… (eigene Fassung)“.
Vorhandene Workflow-Kopien, Projektvarianten und Planläufe erhalten das Anliegen über den
Schrittnamen. Laufende Planläufe behalten ihre Schritte; unterscheidet sich der Ablauf,
bietet der Planlauf **Auf aktuelle Fassung umstellen …**.

Stammdatenfassung 7 bringt den Funktionskatalog (siehe [Funktionen und
Gewerke](#funktionen-und-gewerke)) und ersetzt die Workflows **nicht**: In vorhandenen Beständen
nennen die Schritte und E-Mail-Regeln aller Workflows und laufenden Planläufe danach die neuen
Bezeichnungen („Planprüfer“ statt „Fachtechnischer Prüfer“, „Bauvorlageberechtigter“), alles andere
bleibt, wie es war – auch die Namen der Schritte, Blöcke und Zweige („Bau AN“). **Kein offener
Schritt eines laufenden Planlaufs wechselt dabei die zuständige Person:** Eine unbesetzte Funktion,
die mit dem Katalog neu in ein Gewerk kommt, nimmt niemandem einen Schritt – dort bearbeitet ihn
weiter die Person der übergreifenden Funktion gleicher Bezeichnung (siehe
[Zuständigkeiten](#zuständigkeiten)). Bekäme ein Schritt trotzdem eine andere Person – zwei frühere
Bezeichnungen sind jetzt dieselbe, etwa die übergreifende „Bauunternehmen“ und „Bau AN KIB“, beide
„Auftragnehmer“ –, bleibt die bisherige an ihm stehen wie von Hand gesetzt; neue Planläufe folgen
der Besetzung der Funktionen, ebenso ein damals schon erledigter Schritt, der später wieder
geöffnet wird. Funktionen, die der Katalog in die Projekte bringt, tragen eine feste Kennung aus
Projekt und Katalogeintrag – so erkennt der Abgleich mit einer Sicherung desselben Stands (auch
der eines zweiten Geräts) sie wieder, samt Gelöschtem und Umbenanntem.

Seit **Stammdatenfassung 8** ersetzt eine neue Fassung von KaPlan verbesserte Standard-Workflows
wieder **automatisch**: Unveränderte Standard-Workflows erkennt sie am Fingerabdruck der
abgelösten Fassung (Schritte, Fristen, Nachweise, Antworten, Blöcke, Anliegen und E-Mail-Regeln;
aus Fassung 7 gelten beide Stände als unverändert, mit und ohne die Vorlage „Rückmeldung mit
Prüfvermerken“ an „Rückmeldung an Planer“). Einen selbst geänderten Standard-Workflow behält sie als
Kopie „… (eigene Fassung)“ mit einer festen neuen Kennung – so erkennt der Abgleich mit einer
Sicherung desselben Stands sie wieder; ein Hinweis erscheint dazu nicht. Projektvarianten und
laufende Planläufe bleiben unverändert. Neue Planläufe nehmen danach die
neue Standardfassung – auch die Vorbelegung „zuletzt verwendet“ trifft sie, weil die Kennung bleibt.
Verweist ein Pflichtenheft auf einen geänderten Standard-Workflow, zeigt es danach auf die Kopie,
damit seine Anlage gleich bleibt. Nennt ein Standard-Workflow eine Vorlage, die gelöscht wurde, setzt
die neue Fassung an dieser Regel „Vorlage automatisch wählen“.

Ketten lassen sich duplizieren und als **Projektvariante** abweichend pflegen; Projektvarianten erscheinen nur im Reiter *Workflows* ihres Projekts. Dort tragen die
projektübergreifenden Workflows **Für dieses Projekt anpassen …** statt *Öffnen* (ebenso der Klick
auf die Karte): Der Editor („Für dieses Projekt anpassen“, Unterzeile „Kopie von „…“ – wird beim
Speichern zur Projektvariante · …“) öffnet eine Kopie mit Name und Beschreibung des Originals – gibt
es im Projekt schon eine Variante dieses Namens, mit „(2)“, „(3)“ … dahinter –, und
erst *Speichern* legt die Projektvariante an („Projektvariante angelegt.“) – der übergreifende
Workflow bleibt unverändert. Ein Löschen-Symbol haben übergreifende Workflows im Projekt nicht;
bearbeitet und gelöscht werden sie nur unter dem Menüpunkt *Workflows*. Projektvarianten öffnet
*Öffnen*; *Duplizieren* und *Drucken / PDF …* stehen an jeder Karte. Die Kopie heißt „… (Kopie)“,
jede weitere „… (Kopie 2)“ und so fort, auch die Kopie einer Kopie. Die eigene Rolle im
Projekt ist **Planlaufmanagement (PLM)**.

### Nachweise: Freigabe- und Prüfbericht-Nummern
Je Schritt lässt sich hinterlegen, welcher Nachweis bei erfolgreichem Abschluss zu erfassen ist:

* **Freigabe-Nr.** – hinterlegt an den BVB-Freigaben (nicht an der Freigabe *zur fachtechnischen
  Prüfung*).
* **Prüfbericht-Nr.** – hinterlegt an den Fachprüfungen; bei Schritten mit prüfender Rolle
  (Erdungs-, Vermessungsprüfer …) wird sie automatisch vorgeschlagen.

Beim Erledigen fragt die Anwendung die Nummer ab – bei Entscheidungen nur, wenn die erste
(zustimmende) Antwort gewählt ist. Zur **Freigabe-Nr.** gehört das **Freigabedatum**: vorbelegt mit
dem Ist, änderbar, wenn die Freigabe ein anderes Datum trägt als der Tag, an dem sie eingeht (etwa
Freigabe vom 20.11., übermittelt am 21.11.). Es ist eine reine Angabe ohne Wirkung auf Fristen und
Ablauf (`RunStep.freigabeDatum`, auch in *Schritte erledigen …* und an einem erledigten Schritt in
*Schritt anpassen*; leer bzw. gleich dem Ist heißt: es gilt das Ist). **Freigabe erteilt am** im Kopf
des Planlaufs (darunter „Ist …“, wenn es abweicht), *Freigabe voraussichtlich* in der Kurzfassung des
Exports und `{{freigabe.datum}}` nennen es; am Schritt, in der Langfassung, im Änderungsprotokoll
und in der Chronik steht „Freigabe-Nr. … vom …“ (`nachweisText` in `domain/types.ts`), eine
Änderung vermerkt das Protokoll („Freigabedatum von „…“ geändert: … → …“).

Nummer und Freigabedatum gehören zu dem Abschluss, bei dem sie angegeben wurden. Nach **Wieder
öffnen** als Korrektur sind sie nur noch Vorbelegung: Der Dialog *… erfassen* fragt beim erneuten
Erledigen wieder danach, zeigt die bisherigen Werte, und die Eingabetaste bestätigt sie; die Nummer
ist markiert, lostippen ersetzt sie (ebenso in *Schritte erledigen …*). Wird der
Schritt stattdessen mit einer anderen Antwort erledigt oder übersprungen, entfallen beide; im
*Protokoll* bleibt die zurückgenommene Nummer stehen (fehlt sie dort, etwa nach *Erledigte Schritte
übernehmen*, vermerkt es sie als geändert: „Freigabe-Nr. von „…“ geändert: … → –“). Nach einer
erneuten Bearbeitung und in einem neuen Index ist nichts vorbelegt.

Die Nummer steht
anschließend am Schritt und in beiden Exportfassungen; die Kurzfassung des Exports führt sie auf Wunsch als eigene Spalte (Kästchen
*Freigabe-Nr.*, siehe *Export je Projekt*). In E-Mail-Vorlagen setzt `{{freigabe.nr}}` die
Freigabe-Nr. des Planlaufs ein (die zuletzt erfasste); fehlt sie, steht dort „[Freigabe-Nr. fehlt]“.
`{{freigabe.datum}}` (Baustein *Freigabedatum*) setzt den Tag der Freigabe ein – das Freigabedatum,
sonst das Ist des Schritts, aus dem die Freigabe-Nr. stammt; ohne Freigabe-Nr. steht dort
„[Freigabedatum fehlt]“. Die
mitgelieferte Vorlage „Freigabe erteilt“ nennt beide („… wurde am {{freigabe.datum}} mit der
Freigabe-Nr. {{freigabe.nr}} freigegeben …“ – bis Fassung 20 stand dort das Tagesdatum
`{{heute}}`; eine unverändert mitgelieferte Vorlage stellt KaPlan beim Laden um, eine geänderte
bleibt); für eine Ablehnung gibt es keinen Platzhalter.

### Prüfbericht zur formalen Prüfung
Der Prüfbericht ist **freiwillig und unabhängig vom Schritt**: Im Planlauf steht an einem Schritt
**Formale Prüfung** (erkannt am Namen, `pruefberichtMoeglich` in `domain/pruefbericht.ts`) die
Schaltfläche **Prüfbericht erstellen …** – am anstehenden Schritt neben *Erledigt*, *Überspringen*
und *Erinnern*, am erledigten neben *Wieder öffnen …*. Der Bericht erledigt den Schritt nicht,
wählt keine Antwort und wirkt nicht auf den Ablauf; *Ja* oder *Nein* setzt man wie bisher am
Schritt bzw. am Erledigt-Haken, und weder der Haken in den Listen noch das Erledigen fragen nach
einem Bericht. **Gespeichert wird der Bericht nicht** – er entsteht nur als PDF; am Schritt merkt
sich KaPlan allein den Tag, an dem zuletzt ein PDF entstand: **Prüfbericht erstellt am …** (in der
eingeklappten Zeile, in den Details und bei früheren Durchläufen – ein Rücksprung legt den Tag mit
dem Durchlauf in die Historie, der neue Durchlauf beginnt ohne; ebenso der Planlauf eines neuen
Index).

Der Dialog **Prüfbericht erstellen** fragt die 16 Prüfpunkte in vier Gruppen ab (*Schriftfeld und
Unterschriften*, *Bezeichnung und Codierung*, *Planinhalt*, *Begleitunterlagen und Übergabe* –
für alle Projekte dieselben), je Punkt **erfüllt**, **nicht erfüllt** oder **übersprungen**;
vorgewählt ist *erfüllt*, geändert werden nur die Abweichungen. Ein nicht erfüllter oder
übersprungener Punkt bekommt ein Feld für die Bemerkung. Reicht ein **Planverzeichnis Pläne mit
ein**, steht darüber *Eingereichte Unterlagen* mit je Unterlage **in Ordnung** oder **mangelhaft**
(vorgewählt *in Ordnung*); bei einer einzigen Unterlage folgt ihr Urteil aus den Prüfpunkten. Sind
Prüfpunkte nicht erfüllt, aber keine von mehreren Unterlagen markiert, erinnert ein Hinweis daran –
an der Liste und unten neben *PDF erstellen* („Keine Unterlage als mangelhaft markiert.“);
**Unterlagen zeigen** führt von dort zur Liste. *PDF erstellen* bleibt frei: Ein Mangel kann die
Einreichung als Ganzes betreffen, etwa ein fehlender Qualitätsprüfbericht. Vorbelegt
sind *Geprüft am* (heute, am erledigten Schritt sein Ist; höchstens heute), *Geprüft von*
(„Angemeldet als“), *Planverfasser* (Firma · Person des nächsten Schritts davor, dessen Funktion
zur Seite Planer gehört), *Ort* (aus der Anschrift des eigenen Kontakts im Projekt, also aus
„Angemeldet als“), wenn nicht in Ordnung *Rückgabe an* (der Planverfasser) und *Erneute Vorlage
bis* (freiwillig), dazu ein *Hinweis*. Oben steht laufend „Formal in Ordnung“ bzw. „Formal nicht
in Ordnung – …“ mit der Zahl der nicht erfüllten Prüfpunkte und der mangelhaften Unterlagen (ein
einziger Mangel genügt) – das Ergebnis des Berichts, nicht die Antwort des Schritts. **PDF
erstellen** öffnet den Druckdialog; der Dialog bleibt offen, bis man ihn mit *Schließen* verlässt
(nach einem abgebrochenen Druck muss man nichts neu eingeben). Am Ablauf ändert sich nichts –
vermerkt wird nur der Tag (siehe oben).

Die **PDF** (A4 hoch, Dateiname „Prüfbericht_<Plannummer>_Index_<Index>_<n>.Durchlauf“, oben rechts
auf jeder Seite das Logo von Mailänder Consult) enthält Kopf und Angaben (Projekt, Unterlage,
Gewerk, Planverfasser, Eingang PLM, Formal geprüft), das Ergebnis mit den Zahlen der Prüfpunkte
(bei mehreren Unterlagen auch der mangelhaften), *1 Eingereichte Unterlagen* (je Unterlage „in
Ordnung“ oder „mangelhaft“), *2 Formale Prüfpunkte*, wenn nicht in Ordnung *3 Zur Nachbesserung
vor der erneuten Vorlage* (bei mehreren Unterlagen zuerst „Mangelhaft: …“ bzw., wenn keine markiert
ist, „Die Mängel sind keiner einzelnen Unterlage zugeordnet.“, dann die nicht erfüllten Punkte),
die *Hinweise* mit den allgemeinen Regeln und die Zeile für die Unterschrift.
Eine automatische Prüfung der Plancodierung gibt es nicht – den Punkt setzt, wer prüft.

### Prüfer individuell ergänzen
Über **Schritt einfügen** wird ein zusätzlicher Prüfschritt in den laufenden Verlauf eingehängt –
mit Funktion (z.B. Erdungsprüfer), Frist und Nachweis. Die Funktion (*Verantwortlicher*) wählt man
hier wie in *Schritt anpassen* in einem Feld mit Suche (`FunktionsAuswahl`, wie im Workflow-Editor)
aus den Funktionen des Gewerks und den übergreifenden, nach Art gegliedert; eine schon gesetzte
Funktion bleibt wählbar, auch wenn sie nicht zum Gewerk passt. Eine eingefügte **Entscheidung** bekommt
ihre **Antworten** gleich mit – vorbelegt wie im Workflow-Editor mit „Ja“ (weiter, wohin es an der
Stelle bisher ging) und „Nein“ (zurück zum Schritt, hinter dem eingefügt wird, mit Nacharbeit – die
Vorbelegung zieht mit, wenn eine andere Stelle gewählt wird); je
Antwort Text, Weg (weiter, zurück zu einem Schritt bis zur Einfügestelle, weiter zu einem späteren
Schritt oder zu einem Schritt außerhalb des bisherigen Wegs – etwa „Rückmeldung an Planer“, in der
Auswahl „Zu „…“ (nicht im bisherigen Verlauf)“ –, Planlauf bzw. Zweig beenden; ausgeschlossen ist nur
ein anderer Zweig desselben parallelen Blocks) und *Nacharbeit*, weitere über **Antwort**. Steht der neue Schritt hinter einem
**Versandschritt**, warnt der Dialog: Dessen Versandmail ginge dann an die Zuständigen des neuen
Schritts. Der neue Schritt bekommt die **E-Mail-Regel** an die danach Zuständigen wie die
mitgelieferten Workflows (bei Entscheidungen je Antwort, nur wenn danach eine andere Funktion als
das Planlaufmanagement übernimmt); der Dialog nennt sie („Nach dem Erledigen wird eine E-Mail an
die danach Zuständigen vorgeschlagen.“). Steht der Schritt, vor den der neue kommt, schon an, sagt es
der Dialog: „„BVB-Freigabe“ steht seit 12.03.2027 an und wird unterbrochen – danach beginnt die Frist
neu.“ (mit einem Soll von Hand: „… und wird unterbrochen – das von Hand gesetzte Soll 30.03.2027
bleibt.“). Der neue Schritt hält fest, was er unterbrochen hat – Bezeichnung, Seite, Person, Eingang
und Soll –, das *Protokoll* nennt es, und im Terminnachweis heißt die Zeit *Unterbrochen* (siehe
[Terminnachweis](#terminnachweis)). Die Einfügeposition wird aus dem aktuellen
Verlauf gewählt, vorgeschlagen ist die Stelle hinter dem anstehenden Schritt; angeboten werden nur
Stellen, hinter denen noch nichts erledigt ist – die Stelle *– an den Anfang –* vor dem ersten
Schritt nur, wenn der Eintrag kein Eingang Soll hat (es gilt für den ersten Schritt; der Hinweis am
Feld sagt das). Im parallelen Block landet der Schritt im Zweig des
gewählten Schritts, wahlweise am Ende eines Zweigs oder nach dem Block. Die Verkettung wird dabei
richtig gesetzt, auch hinter Entscheidungen. Hinter einer **Entscheidung mit mehreren Antworten**
hängt der neue Schritt nur an einer von ihnen – der gewählten, sonst der ersten; über jede andere
führt der Planlauf an ihm vorbei. Die Auswahl nennt diese Antwort im Eintrag („nach 4. BVB-Freigabe
– auf die Antwort „Ja““), und unter dem Feld steht es als Hinweis („Der Schritt folgt nur auf die
Antwort „Ja“ von „BVB-Freigabe“ – bei „Nein“ oder „Nachreichung“ wird er nicht durchlaufen.“; ist
die Entscheidung schon abgeschlossen, mit dem Zusatz, dass das erst zählt, wenn sie noch einmal
ansteht).

### Planläufe (Soll-/Ist-Termine)
Ein Planlauf ist die laufende Instanz einer Prozesskette für einen Plan oder ein gebündeltes
Planverzeichnis. Beim Start werden die Schritte der Vorlage kopiert und lassen sich **für diesen Lauf**
noch ergänzen, ändern oder entfernen – **individuelle Abweichungen** wirken deshalb nur auf den
jeweiligen Lauf und sind als solche gekennzeichnet. Als Abweichung zählen eine geänderte
Bezeichnung, Art, Funktion oder Frist und ein eingefügter Schritt; nur dann nennt der Dialog
*Schritt anpassen* die Änderung „(individuelle Abweichung)“. Ein Soll von Hand samt Grund,
Person, Nachweis, Bemerkung oder Ist sind keine Abweichung. Verglichen wird Schritt für Schritt mit
dem Workflow, wie er heute ist, nicht nach der Stelle: Ein eingefügter Schritt ist allein die
Abweichung, ein entfernter macht keinen anderen dazu (außer er löst einen parallelen Block auf – dann
laufen die übrigen Schritte des Blocks nacheinander und zählen mit), und ein Schritt, der dem
Workflow wieder entspricht, trägt das Kennzeichen nicht mehr. Ist der Workflow gelöscht, bleiben die
Kennzeichen stehen.

**Zurück** oben im Planlauf führt dorthin, woher er geöffnet wurde – zur Planliste, zu *Fristen &
Erinnerungen* oder zur Übersicht (der Tooltip sagt, wohin) –, sonst in den Reiter *Planläufe*. Die
Adresse merkt sich die Herkunft (`…/planlauf/<Lauf>/von/plaene`); frühere Adressen ohne sie bleiben
gültig.

**Die Liste steht danach so da, wie sie verlassen wurde.** Wer aus der Planliste, dem Reiter
*Planläufe* oder *Fristen & Erinnerungen* einen Planlauf öffnet und zurückkommt – über **Zurück** im
Planlauf oder über Zurück im Browser –, findet Suche, Filter, Gliederung, Sortierung, Auf- und
Zugeklapptes und die Auswahl wieder vor, die Liste steht an derselben Stelle, und der
Tastaturfokus liegt wieder dort, wo der Planlauf geöffnet wurde. Ein Filter, den es inzwischen
nicht mehr gibt – etwa die Person, deren letzter Schritt im Planlauf erledigt wurde –, fällt auf
„alle“ zurück; gewählt bleibt nur, was die Liste noch zeigt. Das gilt **nur für diese Rückkehr**
und für die Dauer der Sitzung: Jeder andere Einstieg – Menü, Reiter, Kachel der Übersicht –
beginnt mit der Vorgabe (so zeigt die Fristenliste nach einem Klick auf eine Kachel genau die
gezählten Schritte), und nach einem Neuladen der Seite ist nichts mehr gemerkt. *Zurück* im
Planlauf öffnet die Fristenliste mit dem Statusfilter in der Adresse, mit dem sie verlassen wurde.
Eine Ausnahme: Hat die Suche unter *Projekte* einen Plan gefunden, öffnet die Kachel die Planliste mit
derselben Suche (siehe [Übersicht und Markierung von Projekten](#übersicht-und-markierung-von-projekten)).
Der Zustand steht weder in der Adresse noch im Bestand
(`src/bereiche/planlauf/lib/listenZustand.ts`).

* **Die Frist zählt ab dem tatsächlichen Eingang.** Sobald ein Schritt ansteht, erhält er einen
  **festen Eingang**: den Abschluss seines Vorgängers – nach einem parallelen Block den spätesten
  Abschluss der Zweige –, beim ersten Schritt das frühere Datum aus Start und *Eingang Soll* des
  Eintrags. Solange der erste Schritt (im ersten Durchlauf) offen ist, folgt sein Eingang diesen
  beiden Daten – auch einem später eingetragenen Eingang Soll – und wird erst mit dem Erledigen
  fest; *Anpassen* zeigt an ihm deshalb kein Feld *Eingang* (ein Soll von Hand geht). Er ist nur der
  **geplante Beginn**: Kommt die Unterlage früher, zählt für den nächsten Schritt das Ist des
  ersten, nicht der Start – Start 11.01.2027, geliefert am 31.12.2026: Die *Formale Prüfung* hat
  den Eingang 31.12.2026. Wer eine Lieferung erst später einträgt, sieht den nächsten Schritt deshalb
  womöglich gleich als überfällig. An allen anderen Schritten zählt ein Ist vor dem Eingang für die
  Nachfolger als Eingang. Die
  Schrittliste des Planlaufs zeigt den Eingang nicht eigens – er ist das Ist des Vorgängers; je
  Schritt stehen dort Frist, Soll und Ist, den Eingang zeigt und ändert *Anpassen*. Er ist der
  tatsächliche Tag und liegt deshalb **höchstens heute**: Ein späterer wird nicht angenommen („Der
  Eingang darf nicht in der Zukunft liegen.“), auch nicht als Eingang des neuen Durchlaufs beim
  *Wieder öffnen*. Steht schon ein künftiger Eingang am Schritt – etwa am ersten Schritt, der vor
  dem Start des Planlaufs erledigt wurde –, sperrt er nichts, solange man ihn nicht ändert. In
  Planläufen, in denen der nächste Schritt nach einer frühen Lieferung schon mit dem Start als
  Eingang begonnen hat (so rechnete KaPlan früher), bleibt dieser Eingang stehen; *Anpassen* ändert
  ihn.
  **Soll = Eingang + Frist** in
  Arbeitstagen (Mo–Fr, ohne die hinterlegten Feiertage und freien Tage des Projekts – siehe
  [Projekteinstellungen](#projekteinstellungen); das Soll fällt mindestens auf den nächsten
  Arbeitstag). Der erste Schritt erhält das *Eingang Soll* des Eintrags, falls
  hinterlegt. Der feste Eingang ändert sich danach nicht mehr von selbst; unter *Anpassen* lässt er
  sich ändern, auf Wunsch samt dem Eingang der Nachfolger (außer am offenen ersten Schritt, siehe
  oben).
* **Ein erledigter Schritt behält sein Soll.** Beim Erledigen (auch Überspringen) wird sein Soll
  festgehalten: Später eingetragene oder entfernte Feiertage und freie Tage verschieben nur noch
  offene Schritte. Wird der Schritt wieder geöffnet oder durch einen Rücksprung zurückgesetzt, oder
  ändern sich unter *Anpassen* sein Eingang oder seine Frist, rechnet er wieder nach der Regel.
* **Zählweise:** Fristen zählen stets in **Arbeitstagen**; eine Wahl gibt es nicht mehr (Projekte,
  die bis Fassung 19 in Kalendertagen rechneten, sind umgestellt, siehe
  [Projekteinstellungen](#projekteinstellungen)). Was der Bereich an Fristen, Verzug und Abstand
  zum Soll zeigt, schreibt die Einheit aus – „Frist: 15 Arbeitstage“, „5 Arbeitstage
  überfällig“, „in 3 Arbeitstagen“, „heute fällig“, „morgen fällig“: in Übersicht, Fristenliste,
  Planlaufliste, Planlauf (auch frühere Durchläufe, Protokoll und das Feld *Frist* unter
  *Anpassen*), Terminnachweis, Export (Kurzfassung),
  `{{frist}}` und `{{verzug}}`, Workflow-Editor (Einheit im Feld *Frist*) und Workflow-Liste
  („35 Arbeitstage im Standardverlauf“) – auch bei den projektübergreifenden Workflows. Liegt
  zwischen heute und einem Soll kein Arbeitstag (ein Soll von Hand am Wochenende), nennt der Text
  das Datum („fällig am …“, „überfällig seit …“). Auch die Vorlaufzeit „Demnächst fällig“ zählt so.
* Künftige Schritte rechnen mit dem **voraussichtlichen Eingang** – erledigte Vorgänger mit ihrem
  Abschluss, offene mit ihrem Soll, frühestens heute. Diese **Prognose** liegt nie in der
  Vergangenheit und ist als „voraussichtlich“ gekennzeichnet; aus ihr ergibt sich auch das
  voraussichtliche Ende des Laufs. Der Kopf des Planlaufs nennt Freigabe und Ende getrennt:
  **Freigabe voraussichtlich** bzw. **Freigabe erteilt am** – der Abschluss des Schritts mit
  Freigabe-Nr., erteilt mit seinem Freigabedatum, wenn eines erfasst ist (die letzte Ausführung,
  die nicht übersprungen oder in Nacharbeit geschickt wurde;
  ohne Freigabe „kein Schritt mit Freigabe-Nr.“, „laut Prognose nicht erreicht“ oder bei einem
  beendeten Lauf „nicht erteilt“) – und das Ende einschließlich
  Genehmigung und Versand; *Verzug gegenüber Basis* steht in Arbeitstagen, „im Plan“
  bzw. „… früher“.
* Ein Soll-Termin kann **manuell festgesetzt** werden und bildet dann die Basis für alle folgenden
  Schritte. Er bleibt auch stehen, solange der Schritt nicht im aktuellen Verlauf liegt (andere
  Antwort, abgeschnittener Zweig), und gilt, sobald der Schritt erreicht wird. Ein Soll von Hand
  ist **keine Abweichung** vom Workflow. Dazu lässt sich freiwillig ein **Grund** angeben: Er
  steht im Änderungsprotokoll, am Soll („(von Hand: …)“) und im Posten *Soll von Hand* des
  Terminnachweises; diesen Posten belegt die Seite der Funktion vor, und in *Verzug zuordnen* ist
  der Grund für sie vorgeschlagen. Eine Seite „auf Wunsch von“, die in einer früheren Fassung
  angegeben wurde, gilt dort weiter, solange das Soll von Hand mit demselben Datum stehen bleibt;
  ein neues Datum zählt auf der Seite der Funktion.
  Neben dem Datumsfeld steht der Termin mit ausgeschriebenem Wochentag („Freitag, 15.01.2027“).
  Fällt ein neuer Termin auf, sagt es ein Hinweis unter dem Feld – gespeichert wird trotzdem:
  „Der Termin liegt in der Vergangenheit – der Schritt ist damit sofort … Arbeitstage überfällig.“
  (an einem Schritt, der noch nicht ansteht: „… überfällig, sobald er ansteht.“; an einem
  erledigten Schritt entfällt dieser Hinweis), „Der Termin liegt mehr als ein Jahr in der Zukunft –
  bitte das Jahr prüfen.“, „Der Termin liegt vor dem Eingang des Schritts (…).“ und „Der Termin
  fällt auf einen Samstag – kein Arbeitstag.“ bzw. „… auf einen freien Tag des Projekts – kein
  Arbeitstag.“ Ein Soll von Hand, das schon gespeichert ist, löst keinen Hinweis aus. Solange das
  Jahr nicht fertig getippt ist (der Browser meldet dann etwa „0202“), stehen weder Wochentag noch
  Hinweis da, und gespeichert wird es nicht („Bitte das Jahr des Soll-Termins vollständig
  angeben.“).
* Führt eine Antwort oder das „Weiter mit“ einer Aufgabe zurück auf einen früheren Schritt
  (**Rücksprung**), beginnt mit dem Erledigen dieses Schritts ein **weiterer Durchlauf** ab dem Ziel:
  Das Ziel und alles, was ab ihm schon begonnen war, wird zurückgesetzt und als „2. Durchlauf“
  gekennzeichnet; ein Zweig-Rücksprung betrifft nur den Rest des Zweigs, ein Rücksprung in einen
  Block den ganzen Block. Der bisherige Stand bleibt als **früherer Durchlauf** in der Historie des
  Schritts erhalten (aufklappbar). Das Ziel erhält als **Wiedereingang** den Abschluss des
  Auslösers (unter *Anpassen* „Wiedereingang am … (aus Rücksprung)“), und seine Frist zählt ab dann neu.
* **Parallele Blöcke** stehen in der Schrittliste als Gruppe mit dem Namen des Blocks, die Zweige
  nebeneinander (bei Platzmangel untereinander), je Zweig mit Namen, Stand, Zweig-Rücksprung, Ausstieg und abgeschnittenen
  Schritten. Jeder anstehende Schritt – in parallelen Zweigen also mehrere zugleich – bietet die
  Aktionen.
* **Ist-Termine** dokumentieren die Erledigung; Schritte lassen sich auch **überspringen**. Ein Ist
  vor dem Eingang wird angezeigt und verlangt beim gesammelten Erledigen eine Bestätigung; am ersten
  Schritt sagt der Hinweis dazu, dass die Fristen danach ab dem Ist zählen. Ein Ist
  nach heute wird nicht angenommen („Das Ist-Datum darf nicht in der Zukunft liegen.“) – weder
  am Erledigt-Haken noch im Feld *Ist* im Planlauf, in *Schritte erledigen …* oder in *Schritt
  anpassen* (Feld **Ist-Termin** eines erledigten Schritts, „Tag der Erledigung – höchstens
  heute“). Ein Jahr wie 0026 gilt an all diesen Stellen als unvollständig, ebenso beim
  Freigabedatum. Mit dem
  Abschluss hält der Schritt die zuständige Person fest. Die folgenden Schritte werden automatisch
  aktiv, der Lauf schließt sich, wenn alle Schritte des Verlaufs erledigt sind.
* Nach dem Erledigen oder Überspringen zeigt **E-Mail senden** die E-Mails, die die
  *E-Mail-Regeln* des Workflows jetzt vorsehen – je E-Mail eine Zeile mit Empfänger, Anlass
  („„BVB-Freigabe“: Nein“), betroffenen Schritten (der Planlauf hervorgehoben), Vorlage und
  E-Mail-Schaltfläche –, sofern unter *Angemeldet als* die Nachfrage zugelassen ist. Mehrere
  Schritte – nach *Schritte erledigen …* oder am Beginn eines parallelen Blocks – fasst der Dialog
  zu **einer** E-Mail zusammen, wenn sie für alle gilt: dasselbe Projekt, derselbe Empfänger (bzw.
  dieselbe unbesetzte Funktion), dieselbe Vorlage und dasselbe Anliegen – Unterlagen zur Freigabe
  und zur Vorprüfung gehen also auch an dieselbe Person in zwei E-Mails. Eine Vorlage, die nur
  einen Schritt nennt – etwa *Rückmeldung mit Prüfvermerken* oder *Freigabe erteilt* –, ergibt
  **je Schritt eine** E-Mail: Nach zehn abgelehnten Plänen eines Planers stehen zehn Zeilen da,
  jede mit ihrem Plan, und jede E-Mail nennt Prüfschritt und Prüfer ihres Plans. Sieht der
  Workflow nichts vor, erscheint der Dialog nicht. Nach dem Überspringen gelten nur die E-Mails an
  die nächsten Zuständigen. Steht die Person nach einem Versandschritt an, ist die Vorlage
  **Versand** vorgewählt („Versand zur Freigabe“ usw.). Eine E-Mail an eine Funktion („Zur
  Kenntnis“) wird am erledigten Schritt vermerkt. Der Dialog erscheint nur unmittelbar nach dem Abschluss und lässt sich danach nicht
  wieder aufrufen – ein Klick daneben schließt ihn deshalb nicht (auch nicht der zweite Klick
  eines Doppelklicks auf *Heute* am Erledigt-Haken); geschlossen wird mit Escape, dem Kreuz oder
  dem Knopf im Fuß. Der heißt **Schließen** und ist ein gewöhnlicher Knopf, solange eine
  vorgesehene E-Mail noch nicht vorbereitet ist – Hauptknopf ist dann **E-Mail …** in der Zeile –;
  sind alle vorbereitet, wird er zum Hauptknopf **Fertig**. Der E-Mail-Dialog öffnet über
  *E-Mail senden*: Escape schließt nur ihn, und danach steht der Tastaturfokus wieder am Knopf
  der Zeile, von der er kam (nach dem Vorbereiten **Erneut …**) – nicht an der Vorlagenwahl der
  ersten Zeile. *Erneut …* öffnet die E-Mail noch einmal, vermerkt dieselbe E-Mail aber nicht ein
  zweites Mal (siehe *Erinnern*: „Erneut öffnen“) – auch nicht, wenn *E-Mail senden* aus dem
  Ergebnis von *Schritte erledigen …* ein zweites Mal geöffnet wird; eine vorbereitete Zeile bleibt
  mit ihrem Haken stehen, auch wenn der Workflow die E-Mail danach nicht mehr vorsieht (eine
  vorbereitete Versandmail). Hat die Person keine Adresse, steht in der Zeile „keine
  E-Mail-Adresse“; gibt es keine E-Mail-Vorlage, steht über den Zeilen derselbe Hinweis wie in den
  anderen E-Mail-Dialogen („Es ist noch keine E-Mail-Vorlage hinterlegt.“), und **E-Mail …** ist
  gesperrt („Keine E-Mail-Vorlage hinterlegt“).
* Bei **Entscheidungen** wird die Antwort im Lauf gewählt. Der angezeigte Verlauf folgt dieser
  Antwort; ohne Auswahl der ersten Möglichkeit. Unterhalb der Liste stehen Schritte außerhalb des
  aktuellen Verlaufs getrennt: **Früher durchlaufen (vor dem Rücksprung)** – solche, die schon
  einmal begonnen oder erledigt wurden – und **Nicht im aktuellen Verlauf** – solche, die nie
  durchlaufen wurden. Ein abweichender Schritt (etwa
  ein eingefügter) trägt dort das Kennzeichen **Abweichung**. Führt der Planlauf an einem solchen
  Schritt vorbei – er liegt offen außerhalb des Verlaufs, wurde nie erledigt, und auch die Prognose
  erreicht ihn nicht mehr –, nennt ihn der Hinweis zu den Abweichungen im Kopf beim Namen
  („„Erdungsprüfung“ liegt nicht im aktuellen Verlauf – auf dem gewählten Weg wird der Schritt nicht
  durchlaufen.“; an einem beendeten Lauf „… lag nicht im Verlauf – der Schritt wurde nicht
  durchlaufen.“). Während einer Nacharbeit – etwa nach „Nein“ der formalen Prüfung – liegt alles
  hinter dem Rücksprung nur vorübergehend außerhalb des Verlaufs: Die Prognose rechnet diese
  Schritte ein (wie Fortschritt und voraussichtliche Freigabe), der Hinweis nennt sie nicht.
* Die **Kopfkarte** eines Planlaufs nennt im Titel Nummer und Titel des Eintrags mit **Index** bzw.
  – bei einem Planverzeichnis – **Ausgabe**, sofern einer vergeben ist (ein abgelöster oder
  abgebrochener Lauf seinen eigenen); darunter stehen nur *Start* und *Vorlage*. Die Karte
  *Prozessschritte* zeigt allein den Ablauf; frühere Durchläufe eines Schritts klappen an seiner
  Zeile auf. Eingeklappt nennt eine Zeile das Ist bzw. **Übersprungen am …** – ein übersprungener
  Schritt trägt statt des grünen Hakens ein neutrales graues Symbol – und an der formalen Prüfung
  **Prüfbericht erstellt am …**. Ein erledigter Schritt nennt dazu, wie er ausging: eine
  Entscheidung ihre Antwort, ein Schritt mit Nachweis die erfasste Nummer und ab dem zweiten
  Durchlauf den Durchlauf („Ist 24.11.2026 · Antwort „Ja“ · Freigabe-Nr. FG-2026-0001“, „Ist
  30.12.2026 · Antwort „Nein“ · 2. Durchlauf“) – ein übersprungener nennt weder Antwort noch
  Nachweis. Eine **übersprungene Entscheidung** hat niemand beantwortet: Der Ablauf geht weiter wie
  bei der ersten bzw. der vorgemerkten Antwort, aufgeklappt ist aber keine gewählt, und *Protokoll*,
  *Frühere Durchläufe*, Chronik und Terminnachweis nennen keine; folgt der Ablauf einem anderen Weg
  als dem der ersten, steht dort „weiter wie bei „Nein““ (`antwortAngabe` in `domain/types.ts`).
  Protokollzeilen aus früheren Fassungen bleiben, wie sie sind.
* Im Planlauf sind die Schaltflächen (Erledigt, Überspringen, Erinnern) nur an **anstehenden
  Schritten** sichtbar; *Anpassen* steht als Stiftsymbol rechts an jeder Zeile. Neben **Erledigt**
  steht das Feld **Ist** (Vorgabe heute, höchstens heute; liegt es vor dem Eingang, steht „vor dem
  Eingang (…)“ daneben – stammt der Eingang vom Ist des Vorgängers, mit dessen Namen und Tag, etwa
  „– „Formale Prüfung“ wurde am 30.12.2026 erledigt.“, und **Vorgänger berichtigen …** öffnet
  dessen *Schritt anpassen*: Wer dort das Ist berichtigt, zieht auf Nachfrage den Eingang mit, und
  die Warnung entfällt; nach einem parallelen Block ist es der zuletzt abgeschlossene Vorgänger.
  Am ersten Schritt steht „vor dem geplanten Beginn (…) – die Fristen danach zählen ab dem Ist“; nach
  einem Rücksprung oder einer erneuten Bearbeitung (*Wieder öffnen* mit
  neuem Durchlauf) und bei einem von Hand geänderten Eingang bleibt es bei der Warnung; nach
  *Wieder öffnen* als Korrektur nennt sie den Vorgänger weiter). Verlangt der Schritt eine Freigabe- bzw. Prüfbericht-Nr., fragt danach der
  Dialog *… erfassen* mit diesem Ist; wird er abgebrochen, bleibt das gewählte Ist im Feld stehen –
  zurück auf heute geht es erst, wenn der Schritt erledigt ist. Bei einer Entscheidung heißt der
  Knopf nach der gewählten Antwort („Erledigt mit „Ja““); die Antworten zeigen ihren Weg als
  Tooltip. An eigenen Schritten fehlt *Erinnern*, an einem eigenen Versandschritt steht
  **Versandmail …**. Nach dem Erledigen steht der Tastaturfokus auf dem Knopf des nun anstehenden
  Schritts, auch nach einem Rücksprung.
* Abgeschlossene Schritte bieten **Wieder öffnen …**. Der Dialog fragt nach der Art: **Korrektur**
  (Fehlbedienung – das Ist entfällt, eine Nachweis-Nr. ist nur noch vorbelegt, Nachfolger, die
  dadurch nicht mehr anstehen, warten wieder; nur solange kein Nachfolger ein Ist hat) oder **Erneute Bearbeitung** (ab diesem Schritt beginnt
  ein weiterer Durchlauf, dessen Eingang abgefragt wird – höchstens heute; der bisherige bleibt in
  der Historie). Bei erneuter Bearbeitung fragt er außerdem **Verursacht durch** (Planer, Prüfer,
  Auftraggeber oder PLM; Vorgabe Planer) – dieser Seite rechnet der Terminnachweis alles zu, was
  deshalb noch einmal durchlaufen wird. Die Seite steht im *Protokoll*, unter *Frühere Durchläufe*
  und im Terminnachweis, wo sie sich auch später ändern lässt. Der Dialog nennt die betroffenen
  Schritte. Ein abgeschlossener Lauf läuft danach wieder.
* In der **Kopfzeile** der Seite steht über dem Namen des Planlaufs klein „Projektnummer ·
  Projektname“ (ohne Projektnummer nur der Name). Der **Kopf** des Planlaufs zeigt den Fortschritt,
  das voraussichtliche bzw. tatsächliche Ende samt geplantem Ende („geplantes Ende nicht
  berechenbar“, wenn der Basisplan kein Ende ergibt; „ohne Basisplan“, wenn es keinen gibt), den
  Verzug gegenüber der Basis und den am stärksten überfälligen Schritt. Ist die Bemerkung des Eintrags gefüllt, steht sie darunter als
  **Bemerkung** (der Export führt sie nicht); geändert wird sie im Eintragsdialog.
* Jede vorbereitete E-Mail wird am Schritt vermerkt – mit ihrer Art, je nach Anlass der Vorlage:
  „Erinnerung vorbereitet am … an …“, ebenso „Mahnung …“, „Versandmail …“ (am Versandschritt und am
  Schritt danach), „E-Mail zur Übergabe …“ (etwa die Rückmeldung an den Planer) oder „E-Mail …“, das
  Datum zweistellig als TT.MM.JJJJ. Als Erinnerung zählen nur Erinnerung und Mahnung (siehe
  [Fristen & Erinnerungen](#fristen--erinnerungen), *zuletzt erinnert*). Die Karte **Protokoll** führt alle Änderungen am Lauf – wer wann einen Schritt erledigt,
  wieder geöffnet, angepasst, eine Person gewählt oder eine E-Mail vorbereitet hat, Rücksprünge,
  geänderte Feiertage, freie Tage oder Eingang Soll (an den Läufen, deren Termine sich dadurch
  verschieben – nicht an einem Lauf, der mit derselben Änderung erst beginnt, etwa mit einem neuen
  Index; geänderte freie Tage in einer Zeile je Speichern, bis zu drei Tage mit Datum, mehr
  gegliedert wie die Liste der Einstellungen – etwa „Projekt: 17 freie Tage ergänzt: Feiertage 2026
  und 2027“ oder „… ergänzt: Zeitraum 23.12.2026 bis 08.01.2027, 03.03.2027“, mit Bezeichnung
  „Zeitraum „Sperrpause“ …“), einen berichtigten Index („Index des Planlaufs berichtigt: A → B“) bzw. eine
  berichtigte Codierung („Plancodierung berichtigt: … → …“, ohne Codierung „Titel berichtigt: … → …“;
  beides zugleich in einer Zeile) und die Ablösung
  durch einen neuen Index („Planlauf ersetzt durch Index … (Planänderung)“) –, neueste zuerst;
  berechnete Termine erscheinen dort nicht.
* Ein Lauf kann mit Begründung **abgebrochen** werden – wahlweise **ersatzlos** oder mit **neuem
  Index bzw. neuer Ausgabe**. Im zweiten Fall fragt der Dialog dieselben Angaben ab wie **Neuer
  Index …** (siehe *Planänderung: neuer Index*): Der Eintrag erhält den angegebenen Index und das
  **Eingang Soll des neuen Index** (bzw. der neuen Ausgabe), und der neue Planlauf beginnt von
  vorn – mit denselben Schritten oder einem anderen Workflow des Projekts; Termin des ersten
  Schritts und Basisplan des neuen Laufs rechnen damit. Das bisherige Eingang Soll ist nur
  vorbelegt, solange es nicht verstrichen ist; leer gelten die Termine ab heute. Der abgebrochene
  Lauf behält seine Soll-Termine und sein Eingang Soll.
* Über **Workflow ändern …** lässt sich ein laufender Planlauf mit einem anderen (oder demselben)
  Workflow **von vorn beginnen**: Workflow wählen, Schritte bei Bedarf über *Individueller Workflow*
  anpassen (auch hier bleiben sie je Workflow gemerkt), optional einen Grund angeben, dann **Neu
  starten**. Der neue Lauf behält den **Start**
  des bisherigen. Das Feld *Eingang Soll* ist mit dem des Eintrags vorbelegt – auch mit einem
  vergangenen Datum – und ändert den Eintrag nur, wenn man es selbst ändert; beginnt der Lauf von
  vorn und liegt das Datum zurück, sagt der Hinweis am Feld „Das Datum liegt in der Vergangenheit –
  der erste Schritt wäre sofort überfällig.“ Mit **Erledigte Schritte
  übernehmen** behält der neue Lauf entlang seines Ablaufs ab Beginn die erledigten Schritte gleicher
  Bezeichnung und Funktion – mit Ist, Eingang, Antwort, Nachweis samt Freigabedatum und dem Tag des
  Prüfberichts; ein Schritt, der im bisherigen
  Lauf anstand und wieder ansteht, behält seinen Eingang. Der Dialog sagt dazu: „Verzug aus dem
  bisherigen Lauf steht danach am ersten offenen Schritt; im Terminnachweis ordnen Sie ihn mit
  „Zuordnen …“ der richtigen Seite zu.“ Hat der Planlauf
  abweichende Schritte oder fehlt ihm ein Schritt des Workflows, sagt der Dialog beim selben Workflow
  auch das, etwa: „Der neue Lauf übernimmt eigene Anpassungen nicht und enthält den Schritt „…“, der
  im bisherigen fehlt.“ – gleich, ob er am Planlauf entfernt wurde oder im Workflow hinzugekommen ist;
  ab vier Schritten steht ihre Zahl statt der Namen. Folgt ein
  laufender Planlauf noch einer früheren Fassung seines Workflows, weist er darauf hin und bietet **Auf aktuelle
  Fassung umstellen …** (derselbe Workflow, erledigte Schritte übernommen). Er meldet jede
  Änderung am Ablauf des Workflows: Schritte, Bezeichnung, Art, Funktion, Frist, Nachweis, Antworten,
  Ziele, Zweige und Reihenfolge. Was nur an diesem Planlauf geändert wurde, löst den Hinweis nicht
  aus, ebenso wenig eine Änderung des Workflows nur an Name, Beschreibung, Hinweisen oder
  E-Mail-Regeln oder eine umbenannte Funktion. Wann sich der Ablauf zuletzt geändert hat, hält KaPlan
  am Workflow fest. Für Workflows, die zuletzt mit einer früheren Fassung von KaPlan geändert wurden,
  ist das nicht bekannt: Dort zählt diese letzte Änderung, gleich welche – ein selbst angepasster
  Planlauf kann den Hinweis dann ohne Anlass zeigen. Ein neuer Index *wie bisher* folgt weiter der
  Fassung seines Vorgängers. Der bisherige Lauf gilt
  nicht als Abbruch – er erscheint nicht unter *Abgebrochen*, bleibt aber mit dem Hinweis „Mit
  geändertem Workflow neu gestartet am …“ zum Nachschlagen erhalten. Der neue Lauf vermerkt den
  vorherigen Workflow und führt unter *Frühere Läufe vor dem Neustart* zu ihm.
* Ein abgebrochener Lauf ist **nicht mehr zu bearbeiten**: In der Planlaufliste steht seine Zeile
  gesammelt am Ende unter **Abgebrochen**, ausgegraut, ohne aktuellen Schritt, Fortschritt und
  Schaltflächen – stattdessen mit seinem eigenen Index und in Grau „Abgebrochen am …“ mit dem
  Zusatz *ersatzlos abgebrochen* bzw. *ersetzt durch Index C*. Er lässt
  sich weiterhin zum Nachschlagen öffnen, bietet dort aber keine Aktionen mehr und erscheint nicht
  in der Fristenliste. In der **Planliste** trägt der Eintrag den entsprechenden Zusatz
  (`Index B → C` bzw. `abgebrochen` – dieser nicht bei einem Plan, der inzwischen im Planlauf seines
  Verzeichnisses mitläuft).

### Planänderung: neuer Index
Ein neuer Index bzw. eine neue Ausgabe lässt sich auch **nach dem Abschluss** eines Planlaufs
starten – etwa für eine Planänderung nach der Genehmigung. **Neuer Index …** (beim Verzeichnis
**Neue Ausgabe …**) steht im Kopf des aktuellen Planlaufs eines Eintrags mit eigenem Lauf und im
Dialog des Eintrags in der Planliste, für den laufenden wie für den abgeschlossenen Lauf. Der
Dialog fragt **Index des neuen Planlaufs**, **Eingang Soll des neuen Index** (vorbelegt wie beim
Abbruch) und **Workflow des neuen Planlaufs** ab: In der Regel durchläuft der neue Index den ganzen
Workflow – vorgewählt ist „Wie bisher: …“ mit denselben Schritten wie im bisherigen Lauf, wählbar
ist jeder Workflow des Projekts. Beim laufenden Lauf ist der **Grund des Abbruchs** Pflicht, beim
abgeschlossenen ist der **Anlass der Änderung** freiwillig; **Neuen Planlauf starten** öffnet den
neuen Lauf. Was im Eintragsdialog sonst geändert war, gilt mit dem neuen Index – ebenso, wenn er dort
über *Planlauf abbrechen …* entsteht. Derselbe, nur anders geschriebene Index ist kein neuer („Index
„1“ gilt schon als „01“ – bitte den neuen angeben.“, bei einer Ausgabe „… bitte die neue angeben.“) – ebenso bei *Neuer Index …* für die Auswahl.

* Ein **laufender** Lauf endet als *abgebrochen (neuer Index)* – wie beim Abbruch mit neuem Index.
* Ein **abgeschlossener** Lauf bleibt abgeschlossen – mit seinem Ist, seinen Soll-Terminen und
  seinem Terminnachweis – und trägt den Vermerk „Ersetzt durch Index … am … (Planänderung).“ mit
  **Aktuellen Planlauf öffnen**. Er wird nicht mehr nachgerechnet und bietet weder **Wieder öffnen
  …** noch **Basis neu festlegen …**; seine Unterzeile nennt seinen eigenen Index.
* Beide behalten ihr **Eingang Soll**, damit ihr Terminnachweis nicht mit dem des neuen Index
  rechnet.
* Der neue Lauf übernimmt **keine von Hand gesetzten Personen** – auch nicht die aus *Anstehende
  Schritte bei … lassen*: Alle seine Schritte folgen der aktuellen Besetzung. Die Kurzmeldung nennt,
  wer darin offene Schritte hat, soweit sich das gegenüber dem bisherigen Lauf ändert („… – 3 offene
  Schritte jetzt bei …“) – ebenso nach *Workflow ändern …* und beim Abbruch mit neuem Index.
  Ebenso beginnt er **ohne Nachweis-Nr., Freigabedatum und „Prüfbericht erstellt am …“** des
  bisherigen.
* **Neue Ausgabe eines gebündelten Planverzeichnisses:** Seine mitlaufenden Pläne übernehmen das
  neue Eingang Soll des Verzeichnisses. Der Dialog listet sie unter *Pläne der Ausgabe* mit je einem
  Feld *Neuer Index* (leer: Der Index des Plans bleibt); herausgelöste Pläne mit eigenem Planlauf
  nennt er nur – ihren neuen Index erfasst man einzeln. Das Protokoll des bisherigen Laufs vermerkt,
  welche Pläne mit welchem Index zur Ausgabe gehörten und welche mit der neuen einen anderen tragen
  („Zur Ausgabe B gehörten: … – mit Ausgabe C neuer Index: …“), die Kurzmeldung zählt die Pläne mit
  neuem Index. Ebenso im Dialog *Planlauf abbrechen* und beim Excel-Import.
* **Ein aktueller Lauf je Eintrag:** Planlaufliste, Zähler, Fristen, Export, Kennzahlen und
  Sammelaktionen führen nur den neuen Lauf; der ersetzte erscheint dort nicht, auch nicht unter
  *Abgebrochen*. Wird der neue Lauf gelöscht, lässt sich der Eintrag wieder mit einem Planlauf
  starten.
* Die Karte **Indexstände** im Planlauf – und dieselbe Liste im Eintragsdialog – zeigt ab dem
  zweiten Planlauf eines Eintrags – bei einem Plan, der im Verzeichnis mitläuft, ab dem ersten, sofern
  der nicht gerade geöffnet ist – alle seine Läufe je Index, den neuesten oben: Status, „aktuell ·
  seit …“ bzw. „abgeschlossen am … · ersetzt durch Index … am …“ oder den Abbruch, und **Planlauf
  öffnen**. Überführte Läufe (aufgeteilt, gebündelt, neu gestartet) stehen dort nicht.

**Index im Eintragsdialog geändert:** Hat ein Eintrag einen aktuellen eigenen Planlauf – oder wurde
sein Planlauf ersatzlos abgebrochen und er hat keinen aktuellen – und ändert
sich im Dialog sein Index, fragt **Speichern** erst nach (**Index geändert** bzw. **Ausgabe
geändert**): **Nur berichtigen** – etwa bei einem Schreibfehler – speichert den Eintrag und zieht
Name und Index des Planlaufs nach; der Lauf bleibt, wie er ist. Trat er als neuer Index an die
Stelle eines Vorgängers, nennt auch dessen Vermerk („ersetzt durch …“) und der Zusatz in der
Planliste den berichtigten Index. **Neuer Index – neuer Planlauf …**
öffnet den Dialog **Neuer Index**, vorbelegt mit dem neuen Index und einem geänderten Eingang Soll.
Nach einem **ersatzlosen Abbruch** ändert *Nur berichtigen* nur den Eintrag („Etwa ein
Schreibfehler: Nur der Eintrag ändert sich, der abgebrochene Planlauf bleibt, wie er ist.“), und
*Neuer Index – neuer Planlauf …* startet wie im Excel-Import einen neuen Planlauf („Der Planlauf „…“
bleibt ersatzlos abgebrochen und zum Nachschlagen erhalten.“). Bekommt der Plan dabei zugleich ein
gebündeltes Planverzeichnis, ist der neue Planlauf sein eigener. **Zurück** speichert nichts. Ohne Index gibt es keinen neuen Planlauf – dann bleibt nur das
Berichtigen, ebenso bei demselben, nur anders geschriebenen Index („01“ und „1“). Ist nur die Groß- und
Kleinschreibung anders oder wird aus „ohne“ eine „0“, ist *Nur berichtigen* der Hauptknopf; der neue
Index bleibt wählbar.

**Erster Index, bevor der Plan eingegangen ist:** Führt der Eintrag noch keinen Index (bzw. keine
Ausgabe), läuft sein Planlauf und ist dessen erster Schritt offen, ist der erste Index kein neuer
Stand: **Speichern** trägt ihn ohne Rückfrage an Eintrag und Planlauf nach, und der Planlauf läuft
mit Eingang Soll, Basisplan, Soll und Personen von Hand weiter – im Excel-Import ebenso
(`indexNachtragbar` in `domain/planlisteImport.ts`). Soll trotzdem ein neuer Planlauf beginnen, wählt
man *Neuer Index …*. Ist der erste Schritt erledigt oder übersprungen oder nach einem Rücksprung
wieder offen, gilt das Obige.

### Terminnachweis
Die Karte **Terminnachweis** im Planlauf zeigt den Verzug gegenüber dem **Basisplan** – dem beim
Start festgehaltenen Plan mit Fristen und geplantem Ende – und rechnet ihn einer **Seite** zu:
Planer, Prüfer, Auftraggeber oder PLM, vorbelegt aus der Funktion des Schritts. Der Basisplan
beginnt am **Eingang Soll** des Eintrags, wenn es eines gibt – auch wenn der Lauf erst danach
angelegt wurde (genauer: am früheren Datum aus Start und Eingang Soll; ohne Eingang Soll am Start).
Kam die Unterlage später als geplant, zählen die Tage bis zum Eingang beim Planer bzw. der Seite des
ersten Schritts – etwa Eingang Soll 20.11., Lauf angelegt und Eingang am 10.12.: 14 Arbeitstage.
Wird ein Eingang Soll **erstmals nachgetragen**, solange der erste Schritt offen ist, beginnt der
Basisplan an diesem Datum (ohne Posten); ein später geändertes zählt als „Eingang Soll gegenüber dem
Basisplan verschoben“. Personen stehen im Nachweis mit ihrer Firma („Name (Firma)“ – aus dem
heutigen Kontakt, nur solange er denselben Namen trägt). Der Gesamtverzug
zerfällt in Posten je Ausführung: Fristüberschreitung, Nacharbeit (der Weg nach einer Antwort, die
zu Nacharbeit führt, oder eine erneute Bearbeitung – diese nennt den Schritt, ab dem wieder geöffnet
wurde: „Nacharbeit (erneute Bearbeitung ab „Fachprüfung“)“), Planänderung, Soll von Hand,
Übergabelücke, Unterbrochen, erster Termin verschoben und Zeitgewinn, dazu **Kalender geändert**.
**Unterbrochen** ist die Zeit, die ein Schritt schon lag, als vor ihm ein weiterer eingefügt wurde –
„„BVB-Freigabe“ lag vom 12.03.2027 bis 06.04.2027 bei Robert Lindqvist (Bauvorlageberechtigung
Nord), Soll 30.03.2027“ – (die Firma aus dem Kontakt dieses Namens, wenn es genau einen gibt); sie steht
am eingefügten Schritt und zählt wie die Übergabelücke, von der sie ein Teil ist, als Vorgabe bei der
Seite des Schritts davor (meist PLM) und lässt sich mit *Zuordnen …* verteilen. Bei Schritten, die in
einer früheren Fassung eingefügt wurden, bleibt es bei der Übergabelücke. Ein paralleler
Block zählt als Ganzes: nur sein Verzug gegenüber dem längsten Zweig des Basisplans, verteilt auf genau einen maßgeblichen Zweig; was
darüber hinausgeht, hat der Puffer aufgefangen. Beginnt der Workflow mit einem parallelen Block und
hat der Eintrag ein Eingang Soll, werden die Zweiganfänge – wie sonst der erste Schritt – an ihrem
geplanten Soll laut Basisplan gemessen, der Block an seinem geplanten Ende. Ein **Soll von Hand**
zählt im laufenden Durchlauf des Schritts – auch an einem künftigen Schritt und in einem parallelen
Zweig – als Posten „Soll von Hand gesetzt“ mit der Seite der Funktion. Führt der Lauf an einem
Schritt des Regelwegs vorbei (Antwort ohne Nacharbeit, die ihn überspringt, oder Ausstieg aus einem
Block nach vorn), zählt dessen Frist aus dem Basisplan als Zeitgewinn („Schritt „…“ des Basisplans
entfällt“), ein ganz ausgelassener Block mit seiner geplanten Dauer. Bei laufenden Läufen geht die
Prognose bis zum Ende ein, bei abgebrochenen zählt der Stand am Abbruchtag (siehe unten).
**Kalender geändert** ist die Verschiebung, weil sich die Feiertage oder freien Tage des
Projekts seit dem Basisplan geändert haben: Das Ende des Basisplans wird dafür mit den heutigen
freien Tagen nachgerechnet (Schritte, die erst danach in den Lauf eingefügt wurden, zählen dabei nicht
mit) und mit dem beim Erledigen festgehaltenen Soll erledigter Schritte verrechnet – übrig bleibt, was
die Änderung an offenen Schritten verschiebt. Ein geleertes *Eingang Soll* ist keine Änderung des
Kalenders: War der erste Schritt schon einmal erledigt und wird erneut durchlaufen, entsteht daraus
kein solcher Posten. Bei einem Lauf aus der
Zeit vor Fassung 20, als Fristen noch in Kalendertagen zählten, steckt darin ohne eigenen Text auch
der Unterschied der Zählweise. Der Posten **zählt zum Auftraggeber**: Für den Lauf als Ganzes steht
er als eigene Zeile „Kalender geändert“ mit „Freie Tage des Projekts seit dem Basisplan geändert“
und der Marke „Auftraggeber … AT“ (weniger Tage – entfallene freie Tage – als „… gewonnen“, also
Zeitgewinn); diese Zeile lässt sich nicht umordnen. Darunter steht, was dazu im Änderungsprotokoll
des Laufs steht – je Änderung der freien Tage seit dem Basisplan eine Zeile, etwa „Geändert am
30.12.2026 – 5 freie Tage ergänzt: Zeitraum „Betriebsruhe Prüfstelle“ 10.08.2026 bis 14.08.2026“. Sie
nennt die eingetragenen Tage; verschoben haben den Lauf nur die, die in ihm liegen – das sagt die
letzte Zeile: „Gezählt sind nur die Arbeitstage, die sich daraus für diesen Planlauf ergeben – nicht
jeder geänderte freie Tag.“ Waren Schritte schon erledigt, bevor der Basisplan mit **Basis neu
festlegen …** erneuert wurde, behalten sie ihr Soll mit den freien Tagen von damals. Verglichen wird
es mit dem Soll, das sich aus Eingang und Frist mit den heutigen freien Tagen ergäbe – nicht mit dem
Termin, den der Basisplan für den Schritt vorsieht. Läge es damit später, steht der Unterschied als
Zeitgewinn da: „Mit den heutigen freien Tagen läge das Soll von Schritten, die schon vor Festlegung
des Basisplans abgeschlossen waren, insgesamt später – 5 Arbeitstage gewonnen“; läge es früher
(„insgesamt früher“), heißt die Zeile „Kalender geändert“ und zählt zum Auftraggeber. Verschieben
freie Tage, die sich nach der Festlegung noch einmal ändern, den Lauf in die andere Richtung, ist
beides verrechnet: Es steht nur die Zeile des größeren Teils da, und die erste Zeile darunter nennt
die Rechnung – „5 AT abzüglich 3 AT aus freien Tagen, die sich seit dem Basisplan geändert haben“
unter dem Zeitgewinn bzw. „8 AT abzüglich 5 AT, um die das Soll von Schritten, die schon vor
Festlegung des Basisplans abgeschlossen waren, mit den heutigen freien Tagen insgesamt später läge“
unter „Freie Tage des Projekts seit dem Basisplan geändert“; heben sich beide genau auf, steht keine
Zeile da. Im parallelen
Block ist es ein Posten an der Ausführung („Soll mit den damaligen freien Tagen festgehalten“,
vorbelegt Auftraggeber); stehen die Zeilen des Änderungsprotokolls nicht schon über den
Ausführungen, stehen sie dort. „Basis neu festlegen …“ braucht es dafür nicht. Es gilt Gesamtverzug = Summe der
Seiten + Seite fehlt − Zeitgewinn; ein Rest erscheint als *Nicht erklärt* (etwa wenn seit dem
Basisplan ein Schritt des Basisplans entfiel).

**Nachrechnen:** *Verzug je Ausführung* zeigt in Karte und PDF jede Ausführung mit einem gezählten
Posten, auch einem Zeitgewinn – die gezählten Zeilen (Verzug fett, Zeitgewinn grün) ergeben zusammen
die Summe der Seiten + Seite fehlt − Zeitgewinn. Was nicht zählt, ist durchgestrichen: ein Verzug,
den der Puffer aufgefangen hat („(durch Puffer aufgefangen)“), und ein Zeitgewinn, der im parallelen
Block nichts verkürzt („(im parallelen Block – nicht gezählt)“). Ausführungen, die nur solche Posten
haben, stehen erst nach **Auch Ausführungen ohne gezählte Posten** da. „Kein Verzug – der Planlauf
liegt im Basisplan.“ steht nur bei einem Gesamtverzug von 0 ohne gezählten Posten, bei einem
abgebrochenen Lauf ohne gezählten Posten „Kein Verzug bis zum Abbruch.“

**Abgebrochener Lauf** (ersatzlos, durch einen neuen Index oder eine neue Ausgabe, beim Bündeln,
Aufteilen oder mit geändertem Workflow): Der Nachweis rechnet wie bei einem laufenden Lauf am Tag
des Abbruchs, nur ohne das, was danach gekommen wäre. Der Schritt, der beim Abbruch offen war, steht
darin mit Eingang, Soll und dem Verzug **bis zum Abbruchtag**, gekennzeichnet mit *beim Abbruch
offen*, und zählt bei derselben Seite wie im laufenden Lauf – etwa eine Fachprüfung mit Soll 22.12.,
abgebrochen am 30.12.: 5 Arbeitstage beim Prüfer. Künftige Schritte stehen nicht im Nachweis. Am
offenen Schritt zählen auch Nacharbeit, eine verlängerte Frist und ein späteres Soll von Hand nur
mit den Tagen, die bis zum Abbruch verstrichen waren; endet der Lauf vor dem Soll eines offenen
Schritts oder parallelen Blocks, ist das kein Zeitgewinn. Von nachgetragenen freien Tagen zählen
höchstens so viele, wie bis zum Abbruch neue im Lauf liegen können – gesetzliche Feiertage, die der
Basisplan schon kannte, sind nicht neu. Betriebsferien, die erst nach dem Abbruch liegen, zählen
deshalb nicht. Welche freien Tage neu sind, ist aber nicht gespeichert: Kannte der Basisplan vor dem
Abbruch schon andere freie Tage als Feiertage, kann die Zahl zu hoch sein; hatte das Projekt damals
noch keine Feiertage eingetragen, aber mindestens so viele andere freie Tage, und kamen die Feiertage
erst später dazu, in seltenen Fällen auch zu niedrig. Die Zeile „Kalender
geändert“ nennt sie deshalb in Karte, PDF und Excel als Höchstzahl („Freie Tage des Projekts seit dem
Basisplan geändert – höchstens 1 Arbeitstag bis zum Abbruch“, in der Rechnung darunter „höchstens
… AT“). „Ende“ und „Gesamtverzug“ bleiben „–“
(„Der Planlauf wurde abgebrochen (TT.MM.JJJJ) – er hat kein Ende; die Posten zeigen den Verzug bis
zum Abbruch, ein Gesamtverzug lässt sich nicht bestimmen.“). Übernimmt
ein neuer Lauf die erledigten Schritte (*Workflow ändern …*, Bündeln, Aufteilen), steht der Verzug
des offenen Schritts auch in dessen Nachweis – die beiden sind nicht zusammenzuzählen. Führt ein Lauf
den Stand eines anderen Eintrags weiter (Aufteilen, Herauslösen, Bündeln, Verzeichnis gelöscht),
sagt es sein Nachweis unter *Verzug je Ausführung* in Karte, PDF und Excel, sobald Verzug gezählt
ist: „Stand übernommen aus „Planlauf … Ausgabe C“ (31.12.2026). Verzug, der bis dahin entstand,
stammt von dort und kann auch in anderen Nachweisen stehen – nicht zusammenzählen.“ Nach *Workflow
ändern …* steht dieser Satz nicht da.

Die **Ursache der Nacharbeit** lässt sich je Entscheidung einer Seite zuordnen (ohne Wahl gilt und
heißt sie „Planer“), ebenso je erneuter Bearbeitung nach *Wieder öffnen …* („Wieder geöffnet am
22.04.2027, 09:00“, auch in PDF und im Excel-Blatt *Verzug je Seite*; nicht bei Schritten, die in
einer früheren Fassung wieder geöffnet wurden – deren Nacharbeit zählt beim Planer), mit **Zuordnen …**
der Verzug einer Ausführung von Hand auf die Seiten verteilen und mit **Basis neu festlegen …** der
Basisplan erneuern (Grund Pflicht).

*Zuordnen …* steht an jeder Ausführung mit gezähltem Verzug, an künftigen Schritten erst, wenn sie
anstehen. Die Felder zeigen, wie viele Arbeitstage jede Seite gerade trägt; wer eine Zahl ändert, gibt
immer an, was die Seite **insgesamt** tragen soll. Zusammen ergeben die Seiten den gezählten Verzug –
sonst ist *Speichern* gesperrt und der Grund steht daneben („7 AT zu viel verteilt.“, „Noch 2 AT zu
verteilen.“); „2,5“ zählt als 2. Einen Grund braucht jede Seite, die mehr trägt als nach der Vorgabe; er steht in Karte und
PDF unter den Posten der Ausführung („Von Hand zugeordnet: Auftraggeber 14 AT – …“), in Excel in der
Spalte *Grund*. Als von Hand zugeordnet gilt nur, was von der Vorgabe abweicht; die übrigen Seiten
bleiben möglichst bei ihr. Tage ohne Seite dürfen stehen bleiben („Seite fehlt: 2 AT“), solange sich die
übrigen ohne sie verteilen lassen. Stellt man die Tage auf die Vorgabe zurück, entfällt die Zuordnung,
ebenso mit *Zuordnung aufheben*. Wird der Verzug eines laufenden Schritts später kleiner als das
Zugeordnete, sagt es der Nachweis; der Dialog zeigt dann, was gilt, und *Speichern* hält es so fest.

Beide Dialoge sagen am Grund, wer ihn zu lesen bekommt: „Der Grund steht im Terminnachweis – auch in PDF
und Excel.“ „Basis neu festlegen“ sagt vorher, was das bewirkt: Der
neue Basisplan wird mit dem heutigen Stand berechnet – Beginn am Eingang Soll des Eintrags (ohne
Eingang Soll am Start), mit den heutigen Schritten, Fristen und freien Tagen –, erledigte Schritte
behalten ihr Soll (läge es mit den heutigen freien Tagen insgesamt später, steht der Unterschied als
Zeitgewinn im Nachweis; läge es früher, zählt er zum Auftraggeber – in parallelen Blöcken steckt er
im Verzug des Blocks), und er zeigt
„Geplantes Ende: … → …“ und „Verzug gegenüber Basis: … → …“ samt „Bisher festgelegt am … (…).“;
bliebe der Basisplan gleich, sagt er „Der Basisplan bliebe unverändert – es wird nichts
gespeichert.“ und bietet nur **Schließen**. **Nachweis als Excel** gibt die Blätter
*Ausführungen*, *Verzug je Seite*, *Erinnerungen* und *Protokoll* aus. **Nachweis als PDF** fragt
zuerst im Dialog *Terminnachweis als PDF*, welche Kapitel hinein sollen (leere stehen nicht zur
Wahl; abgewählte bleiben abgewählt, solange die Seite offen ist; das Kapitel *Übersicht* umfasst
„Geplantes Ende, Ende, Gesamtverzug, Verzug je Seite und Hinweise“), und öffnet mit **PDF erstellen**
den Druckdialog (A4 quer, auf jeder Seite oben rechts das Logo von Mailänder Consult und unten rechts
„Seite x von y“). Beide Dateien heißen gleich und nennen den Index bzw. die Ausgabe („Terminnachweis
TH-LST-109 Index B 2027-01-14“). Im Kopf der PDF stehen immer – auch ohne das Kapitel *Übersicht* –
Projekt, Eintrag und Stand sowie Basisplan (Tag der Festlegung, geplantes Ende), Ende bzw. voraussichtliches Ende
und Gesamtverzug („Basisplan vom … · geplantes Ende … · Ende voraussichtlich … · Gesamtverzug …“;
ohne Basisplan „Ohne Basisplan“). Ging dem Planlauf ein anderer Index bzw. eine andere Ausgabe voraus,
nennt der Kopf den unmittelbaren Vorgänger: „Vorgänger Index A: geplantes Ende 22.12.2026, abgelöst am
09.12.2026“. War er schon abgeschlossen, steht der Tag dabei („geplantes Ende 12.10.2026, abgeschlossen am
06.10.2026, abgelöst am 11.01.2027“), ein ersatzlos abgebrochener steht mit „abgebrochen am …“ da; in
Excel steht die Zeile im Blatt *Verzug je Seite*. Ein Lauf, der mit *Workflow ändern …*, beim Aufteilen
oder Bündeln endete, ist kein Vorgänger. Löste ein anderer Index den Vorgänger ab als der dieses Laufs –
der Lauf dazwischen ist gebündelt oder gelöscht –, entfällt die Zeile.
Gerechnet wird weiter allein ab dem eigenen Basisplan. Darunter der Nachweis wie in der Karte –
*Übersicht* (Kennzahlen, Hinweise),
*Verzug je Ausführung* mit denselben Zeilen und Abzeichen (Ausführungen ohne gezählte Posten auf
Wunsch, vorgewählt, wenn sie in der Karte aufgeklappt sind; fehlen sie, sagt es die Fußzeile),
*Ursache der Nacharbeit* und *Basisplan* –, darunter die Tabellen *Ausführungen*, *Erinnerungen* und *Protokoll*; gestaltet wie der PDF-Export
der Planläufe. In der Tabelle *Ausführungen* (Excel und PDF) steht am ersten Schritt mit Eingang Soll
keine Frist, sondern „laut Eintrag“ – sein Termin ist das Eingang Soll –, auch als Frist des
Basisplans, wenn dieser mit einem Eingang Soll festgelegt ist, und kein Eingang. Eine Frist laut
Basisplan nennt sie nur bei Schritten, die im geplanten Ende stecken – bei Nacharbeit und
eingefügten Schritten steht „–“. Bei einem abgebrochenen Lauf steht am offenen Schritt unter *Ist
bzw. voraussichtlich* der Abbruchtag, und die Fußzeile sagt es („beim Abbruch offene Schritte stehen mit dem Abbruchtag“).
Unter *Antwort* steht nur, was jemand geantwortet hat; an laufenden und künftigen Schritten bleibt die
Spalte leer, ebenso in Excel *Ursache der Nacharbeit*. Ist an einer offenen Entscheidung „Nein“ gewählt,
aber noch nicht erledigt, rechnet der Nachweis die Nacharbeit danach mit und kennzeichnet sie als
Annahme: „Nacharbeit nach „Fachprüfung“ (voraussichtlich „Nein“)“.

Zum **Nachzählen am Kalender** stehen unter *Basisplan* in Karte und PDF die freien Tage des Projekts
zwischen dem ersten und dem letzten Datum, das der Nachweis nennt („Freie Tage: 21.12.2026 bis 31.12.2026
(Betriebsruhe DB), 01.01.2027 (Neujahr)“), in Excel in der Zeile *Freie Tage* im Blatt *Verzug je Seite*.
Zählt man die Arbeitstage vom geplanten Ende bis zum Ende ohne diese Tage, kommt der Gesamtverzug heraus.

### Terminrechner
Der **Terminrechner** (Seitenleiste, unter *Projekte*) rechnet mit den Regeln des Planlaufs –
Fristen ab Eingang, parallele Zweige, Rücksprünge und Nachreichungen –, ohne einen Lauf anzulegen:
**Rückwärts** vom Termin auf der Baustelle bis zur spätesten Übergabe des Planers (bzw. zum
spätesten Start des Planlaufs, wenn der Workflow nicht mit *Eingang PLM* beginnt), **Vorwärts** vom
Eingang der Planung bzw. Start bis zum Ende des Planlaufs. Fristen zählen in Arbeitstagen. Eingaben: Projekt (Feiertage
und freie Tage des Projekts – dazu für jedes Jahr des Rechenzeitraums, in dem das Projekt keinen
gesetzlichen Feiertag außerhalb des Jahreswechsels eingetragen hat (eine Pause über Neujahr zählt
nicht, `feiertageEingetragen`), die Feiertage Baden-Württembergs; am Projekt ändert sich
nichts, `terminrechnerFeiertage` in `domain/terminrechner.ts`; hat das Projekt gar keine
eingetragen: „Fristen in Arbeitstagen (Mo–Fr); das Projekt hat keine Feiertage eingetragen –
Feiertage Baden-Württemberg arbeitsfrei.“; ohne Projekt Mo–Fr ohne die gesetzlichen Feiertage
Baden-Württembergs – „Ohne Projekt: Fristen in Arbeitstagen (Mo–Fr), Feiertage Baden-Württemberg
arbeitsfrei“, auch im Druck benannt), Workflow (übergreifend und Projektvarianten),
Richtung, Datum, ein **Szenario** (Antwort je Entscheidung, die der gewählte Verlauf erreicht, im
ersten Durchlauf, Vorgabe der Standardverlauf; eine nicht mehr erreichte Frage verschwindet, ihre
Antwort zählt wieder, sobald sie wieder erreicht wird), geänderte **Fristen** (siehe unten) und wahlweise
ein **Zielschritt** statt des Endes – dann nennen Datumsfeld, Hinweis zur Richtung und Leerzustand ihn („Termin für „…“ → späteste Übergabe des Planers“ bzw.
„… → spätester Start des Planlaufs“, vorwärts „Eingang der Planung → Abschluss von „…““; „Geben Sie
den Termin für „…“ ein.“). Endet der letzte Abschluss des Zielschritts im gewählten Szenario mit
einer Antwort, die Nacharbeit bedeutet, sagt ein Hinweis unter dem Ergebnis – auch im Druck –, dass
die Freigabe bzw. Prüfung damit nicht abgeschlossen ist, und nennt den Schritt und den Tag, mit dem es so weit ist: „Mit
„Nachreichung“ ist „BVB-Freigabe“ am Mo 15.03.2027 noch keine Freigabe – sie folgt mit „Freigabe der
Nachreichung“ am Mi 31.03.2027.“ Von einer Freigabe spricht er nur bei einem Schritt mit
Freigabe-Nr. (wie der Terminnachweis), sonst heißt es „Mit „Nachreichung“ führt „Fachprüfung“ am … in
die Nacharbeit – abgeschlossen ist sie erst mit „Prüfung der Nachreichung – Planprüfer“ am …“. Gibt es
keinen solchen Folgeschritt, bleibt es beim ersten Halbsatz; läge die Übergabe vor heute, steht der
Tag bei Übergabe heute („frühestens am …“). Gerechnet wird weiter auf den gewählten Zielschritt; der
Knopf **Auf „…“ rechnen** im Hinweis stellt ihn auf den Folgeschritt um. Führt die Antwort zu einem
weiteren Durchlauf des Zielschritts (etwa „Nein“ bei der BVB-Freigabe), steckt der schon im Ergebnis –
dann erscheint kein Hinweis (`nacharbeitAmZiel` in `domain/terminrechner.ts`). Die Zwischenergebnisse
nennen je Schritt Eingang und Fristende, auf dem kritischen Weg „spätestens“, für die übrigen den
Puffer; Schritte in parallelen Zweigen tragen den Zweig samt Namen („Prüfstatik · Zweig 2 von 2“).
Mit Zielschritt stehen dort nur die Schritte, die zu ihm führen – nichts danach und kein Nachbarzweig.

**Was wäre, wenn die Fachprüfung nur 3 Arbeitstage braucht?** In den Zwischenergebnissen ist die
**Frist** jedes Schritts ein Feld (0 bis 999 Arbeitstage, leer verlassen heißt 0). Eine geänderte Frist
gilt nur für diese Rechnung und für alle Durchläufe des Schritts – weitere Durchläufe zeigen sie ohne
Feld –, der Workflow bleibt, wie er ist; unter dem Feld steht, was er vorgibt („statt 15“). Sie zählt
nur, solange die Zeile ihres Schritts zu sehen ist, und bleibt sonst gemerkt – etwa bei einem früheren
Zielschritt; ist die Zeile wieder da, zählt sie wieder (`terminMitFristen`). Weicht eine
Antwort oder eine Frist ab, zeigt das Ergebnis daneben das Datum **Im Standardverlauf** mit dem Abstand:
„Fr 09.07.2027 · 12 Arbeitstage früher“ (`imStandardverlauf`), und der Knopf *Standardverlauf* stellt
Antworten und Fristen zurück (in der Karte *Szenario*, ohne Entscheidung im Verlauf über den
Zwischenergebnissen; der Tastaturfokus geht an die erste Entscheidung bzw. das erste Fristfeld). Gerechnet
wird mit denselben Regeln: `mitFristen` setzt die Fristen vorher in die Schritte ein.

Liegt die Übergabe bzw. der Start vor heute, nennt ein Hinweis das früheste Ende bei Übergabe bzw.
Start heute. Beginnt der Workflow mit *Eingang PLM*, steht im Ergebnis auch der **Beginn der
Planerstellung** (Übergabe abzüglich der Frist dieses Schritts); liegt er vor heute, warnt der
Rechner – etwa „Der Beginn der Planerstellung läge vor heute – dem Planer bleiben bis zur spätesten
Übergabe nur 3 von 10 Arbeitstagen.“ (bei einem Tag „bleibt … nur 1 von …“; bleibt keiner: „Die
späteste Übergabe wäre schon heute – für die Planerstellung bleibt keiner der 10 Arbeitstage.“,
vorwärts ohne „späteste“; liegen bis zur eingegebenen Übergabe nur noch Wochenende oder Feiertage:
„Bis zur Übergabe liegt kein Arbeitstag mehr – …“; bei einer Frist von einem Tag „… bleibt nicht
einmal 1 Arbeitstag.“) – und nennt Übergabe und frühestes Ende, wenn der Planer ab
heute die volle Frist bekommt („Bei voller Frist ab heute: Übergabe am …, Ende des Planlaufs
frühestens am …“; `planerstellungKnapp` in `domain/terminrechner.ts`). Die verbleibende Zeit zählt
in Arbeitstagen ab heute. Das Ergebnis lässt sich drucken – mit diesen Hinweisen, abweichenden Antworten
und Fristen unter *Szenario* („Fachprüfung: 3 statt 15 Arbeitstage“), dem Datum im Standardverlauf und
mit Projekt dessen freien Tagen zwischen dem ersten und dem letzten Datum auf dem Blatt (*Freie Tage*, wie
im Terminnachweis); als Dateinamen schlägt der Druckdialog „Terminrechner – <Workflow>“ vor.

Wer den Terminrechner verlässt und zurückkommt – auch aus einem anderen Bereich –, findet seine
Eingaben samt Szenario und geänderten Fristen wieder, solange KaPlan offen ist; nach einem Neuladen der Seite sind sie weg, in
den gespeicherten Daten stehen sie nicht. Was es inzwischen nicht mehr gibt (Projekt, Workflow,
Zielschritt, Antwort), fällt auf die Vorgabe zurück. **Eingaben zurücksetzen** beginnt neu; der Knopf
erscheint, sobald etwas eingegeben ist.

Wer den **Workflow wechselt**, um zwei Termine zu vergleichen, behält Zielschritt, gewählte Antworten und
geänderte Fristen, wenn es sie im neuen Workflow eindeutig gibt: einen Schritt gleichen Namens – führt ihn
einer der beiden mehrfach, auch mit gleicher Funktion – und darin die Antwort gleichen Textes. Sonst gelten
„Ende des Planlaufs“, der Standardverlauf und die Frist des Workflows (`wahlUebertragen` in
`domain/terminrechner.ts`). Ebenso, wenn eine Projektvariante mit dem Wechsel des Projekts entfällt.

### Fristen & Erinnerungen
Ein eigener Menüpunkt direkt unter **Übersicht** (Symbol Uhr, auch in der eingeklappten
Seitenleiste). Sein **Zähler** nennt die überfälligen Schritte der markierten Projekte (ohne
Markierung aller) – rot wie die Zähler der Projekte; der Tooltip sagt es im Klartext („Fristen &
Erinnerungen – 3 überfällige Schritte“).

Die Fristenliste zeigt dieselben Projekte wie die Übersicht: die **markierten**, ohne Markierung
alle – archivierte nie. Die Unterzeile sagt, welche: „Anstehende Prozessschritte der markierten
Projekte“ bzw. „Anstehende Prozessschritte aller Projekte – keines ist markiert“. Ist in einem
aktiven Projekt ohne Stern etwas überfällig, steht unter *Alle* und *Überfällig* über der Liste
dieselbe Zeile „Nicht enthalten: …“ wie in der Übersicht (siehe
[Übersicht und Markierung von Projekten](#übersicht-und-markierung-von-projekten)). Angezeigt werden
**alle anstehenden Schritte** – bei parallelen Zweigen mehrere je Planlauf –, gefiltert nach
*Alle / Überfällig / Demnächst fällig / Im Plan* (die Zahlen zählen, was die übrigen Filter übrig
lassen; unter 640 px Breite heißt das dritte Segment kurz „Demnächst“).
Ein Schritt gilt als *demnächst fällig*, sobald bis zu seinem Soll höchstens die Vorlaufzeit
„Demnächst fällig“ der Projekteinstellungen bleibt – gezählt wie die Fristen in Arbeitstagen; so
heißt die Ampel überall im Planlaufmanagement (wie in der Projektsteuerung; die Baubetriebsplanung
bleibt bei „Fällig“). Leer heißt der Filter „Nichts demnächst fällig“ („Kein anstehender Schritt ist demnächst
fällig.“), im Plan „Nichts im Plan“ („Kein anstehender Schritt liegt vor seiner Vorlaufzeit
„Demnächst fällig“.“). Fehlen Projekte ohne Stern, gelten die Leerzustände ausdrücklich nur für die
gezeigten: „Nichts überfällig in den markierten Projekten“ („Kein anstehender Schritt hat dort sein
Soll überschritten.“), ebenso für die beiden anderen Filter. Der
Statusfilter lässt sich über die Adresse vorwählen (`#/planlauf/fristen/ueberfaellig`,
`…/faellig`, `…/geplant`; `#/planlauf/fristen` zeigt alle) – so öffnen die Kacheln der Übersicht
die Liste mit genau den Schritten, die sie zählen. Wer aus der Liste einen Planlauf öffnet und
zurückkommt, findet sie so vor, wie er sie verlassen hat – Statusfilter, Gliederung, Filter, Suche,
Auswahl und Stelle (siehe [Planläufe](#planläufe-soll-ist-termine), *Zurück*).

* **Gliedern nach** *Dringlichkeit* (Überfällig, Demnächst fällig, Im Plan, Ohne Termin), *Projekt* oder
  *Person/Firma* (über Projekte hinweg; Schritte ohne Person stehen zuletzt unter „Ohne zuständige
  Person“). Dieselbe **Person** sind Kontakte mit gleicher E-Mail-Adresse und gleichem Namen – ohne
  Titel und Schreibweise zu beachten, „Dr. Sabine Klein“ und „Klein, Sabine“ sind eine; ohne Vornamen
  zählt die Anrede mit („Herr Klein“ und „Frau Klein“ sind zwei), ohne Adresse die Firma. Mehrere
  Personen eines Büros mit gemeinsamer Adresse stehen also beide da und bekommen je ihre eigene
  E-Mail. Ein Postfach ohne Personennamen steht unter seiner Firma, ohne sie unter der Adresse.
* **Filter** in der Zeile unter dem Kartenkopf: *Projekt* (bei mehreren Projekten), *Funktion*,
  *Person/Firma* (je Person, „… – alle Personen“ für eine Firma mit mehreren Personen, „Ohne
  zuständige Person“), *Gewerk* (in der Schreibweise der Gewerkeliste – ein älterer Eintrag mit
  „lst“ steht unter „LST“), *Seite* und *zuletzt erinnert* („Noch nie erinnert“, „Seit über
  einer Woche nicht erinnert“, „Seit über zwei Wochen nicht erinnert“, „In der letzten Woche
  erinnert“ – es zählen Erinnerungen und Mahnungen des laufenden Durchlaufs, nicht die Versandmail
  oder eine andere E-Mail); daneben **Filter zurücksetzen**. Die Suche findet alles, was die Zeile zeigt –
  Schritt, Planlauf, Plannummer und -titel, Projektnummer und -name, Funktion, Gewerk, Person und
  Firma. Ohne Treffer heißt es „Kein Schritt gefunden“; fehlen Projekte ohne Stern, spricht der
  Text nur von den markierten, und passt die Suche auf Nummer oder Namen eines Projekts ohne Stern,
  nennt er es: „… ist nicht markiert und steht deshalb nicht in dieser Liste.“
* Jede Zeile nennt Schritt und Planlauf (mit Projektnummer, wenn nicht nach Projekt gegliedert),
  Funktion mit Seite und Person, Gewerk, Soll-Termin mit Abstand in Arbeitstagen
  („5 Arbeitstage überfällig“, „in 3 Arbeitstagen“) – ein Soll von Hand ist hinter dem Datum mit
  „(von Hand)“ gekennzeichnet, sein Grund steht im Tooltip –, Status und darunter die letzte Erinnerung
  oder Mahnung („erinnert am …“, „gemahnt am … (2×)“ – gezählt sind die gleicher Art), ohne eine die
  letzte andere E-Mail („Versandmail am …“ – auch wenn sie noch vor dem Erledigen des
  Versandschritts davor vorbereitet wurde); der Tooltip nennt alle mit Zeitpunkt und Empfänger.
  Der **Erledigt-Haken** ist derselbe wie in der Planlaufliste.
* Ist die Karte für die Tabelle zu schmal, werden die Zeilen zu **Karten** in zwei Zeilen – oben
  Schritt, Funktion und Person, darunter Soll-Termin, Status und rechts die Knöpfe; so stehen
  *Erinnern* und der Haken auch in einem Fenster auf dem halben Bildschirm ohne Querrollen im Bild,
  auf dem Telefon sind die Angaben untereinander gestapelt. Gewerk und Ampelpunkt entfallen in den
  Karten. Maßgeblich ist die Breite der Karte, nicht des Fensters (Grenze bei 900 px): Mit
  ausgeklappter Seitenleiste wechselt die Liste früher als mit eingeklappter. *Meine To-Dos* der
  Übersicht wechseln an derselben Grenze (Gewerk und Projekt bleiben dort stehen, auf dem Telefon das
  Projekt in der Unterzeile; `.pl-listenrahmen` in `components/auswahl.css`). Lange Codierungen
  brechen hinter einem Unterstrich um (`CodierungText` in `components/common.tsx`).
* **Mehrfachauswahl:** Über die Kästchen lassen sich Schritte wählen, mit dem Kästchen im
  Tabellenkopf alle angezeigten – in den Karten steht es mit dem Text „Alle angezeigten Schritte
  auswählen“ über der ersten. Die [Aktionsleiste](#aktionsleiste-der-listen) unten im Fenster nennt
  ihre Zahl. **Erinnern …** schreibt je
  Person **eine** Sammel-E-Mail mit ihren gewählten Schritten – eine E-Mail umfasst stets genau ein
  Projekt mit dessen Absender und Angaben. Gehören die gewählten Schritte zu mehreren Projekten, ist
  der Knopf gesperrt – wie *Schritte erledigen …* –, und darunter steht „Erinnern und Erledigen gehen
  nur für Schritte eines Projekts – bitte nach Projekt filtern.“ Schritte bei Ihnen selbst bleiben
  außen vor; liegen alle gewählten bei Ihnen, ist *Erinnern …* ebenso gesperrt („Die gewählten
  Schritte liegen alle bei Ihnen – an sich selbst wird nicht erinnert.“ – der Hinweis zu mehreren
  Projekten geht vor). **Schritte erledigen …** erledigt die gewählten Schritte in einem Zug – im
  selben Dialog wie im Reiter *Planläufe* eines Projekts (siehe
  [Planläufe im Projekt](#planläufe-im-projekt), *Mehrfachauswahl*): ein Ist-Datum für alle (höchstens heute) oder je Zeile ein eigenes, erledigt
  oder übersprungen, gleichnamige Schritte gemeinsam beantworten (etwa sechsmal „Formale Prüfung“
  mit einer Antwort) und mit einer Nachweis-Nr. versehen, Vorschau der Rücksprünge und Abschlüsse,
  danach das Ergebnis und auf Wunsch **E-Mail senden**. Der Dialog führt hier genau die gewählten
  Schritte („6 Planläufe · 6 gewählte Schritte“): Was in einem Planlauf parallel dazu ansteht, aber
  nicht gewählt ist, bleibt offen – der Kopf des Planlaufs sagt es („1 von 4 parallelen Schritten
  gewählt“). Es geht nur für Schritte eines Projekts, denn auf das Erledigen kann *E-Mail senden*
  folgen, und eine E-Mail umfasst genau ein Projekt. Der Hauptknopf nennt die Zahl der Schritte,
  die wirklich erledigt werden; würde keiner erledigt (etwa ohne Nachweis-Nr.), ist er gesperrt.
  Ist etwas erledigt, ist die Auswahl aufgehoben.
  **Soll vorgeben …** gibt den gewählten Schritten ein Soll von Hand (Dialog *Soll vorgeben*) – mit
  **Datum setzen** dasselbe Datum für alle, mit **Verschieben** jedem Schritt sein bisheriges Soll,
  um Arbeitstage später oder früher (positiv später, negativ früher; auch ein Soll, das schon von
  Hand gesetzt war). Gezählt wird mit den freien Tagen des Projekts, zu dem der Schritt gehört: Fünf
  Arbeitstage über Neujahr enden in zwei Projekten mit verschiedenen freien Tagen an verschiedenen
  Tagen. Der Dialog listet je Schritt Plan, Schritt (bei mehreren Projekten auch die Projektnummer)
  und bisheriges Soll, „(von Hand)“, wenn es so gesetzt war – und, sobald eine Angabe dasteht, das
  neue („24.12.2026 → 04.01.2027“); über sechs Schritte hinaus nennt er die Zahl der übrigen. Darüber
  steht, was die Vorgabe bewirkt: „Der neue Termin ersetzt die gerechnete Frist; die folgenden
  Schritte rücken mit. Im Terminnachweis steht der Unterschied zur gerechneten Frist: Tage danach bei
  der Seite der zuständigen Funktion, Tage davor als Zeitgewinn. Verzug zählt ab dem neuen Termin.“
  Der freiwillige **Grund** steht im Änderungsprotokoll und im Terminnachweis. Wie
  *Soll-Termin manuell vorgeben* in *Anpassen* wirkt es nur an offenen Schritten aktueller,
  laufender Planläufe, ohne Frage nach der Seite; ist ein gewählter Schritt inzwischen erledigt, sagt
  es der Dialog. Danach meldet KaPlan „Soll von 3 Schritten auf TT.MM.JJJJ gesetzt.“ bzw. „Soll von
  3 Schritten um 5 Arbeitstage nach hinten verschoben.“. Fehlt eine Angabe, ist **Übernehmen**
  gesperrt, und sein Tooltip nennt den Grund.
  Neben dem Datumsfeld steht der Termin mit ausgeschriebenem Wochentag, und der Dialog sagt vor dem
  Übernehmen, wenn der Termin auffällt – dieselben Hinweise wie in *Anpassen*, für mehrere Schritte
  zusammengefasst: „Der Termin liegt in der Vergangenheit – beide Schritte sind damit sofort
  242 Arbeitstage überfällig.“, „Der Termin liegt mehr als ein Jahr in der Zukunft – bitte das Jahr
  prüfen.“ (etwa 2072 statt 2027), „Bei 2 von 5 Schritten liegt der Termin vor dem Eingang.“, „Der
  Termin fällt auf einen Samstag – kein Arbeitstag.“ (die freien Tage zählen je Projekt des
  Schritts). Beim Verschieben prüft er den neuen Termin jedes Schritts und fasst ebenso zusammen, etwa
  „Bei 2 von 3 Schritten liegt der neue Termin in der Vergangenheit – sie sind damit bis zu
  7 Arbeitstage überfällig.“. Übernehmen bleibt möglich; einen Termin vor heute erst nach dem Kästchen
  **Soll-Termin in der Vergangenheit bestätigen** („Bitte den Soll-Termin in der Vergangenheit
  bestätigen.“). Nach dem Übernehmen ist die Auswahl aufgehoben, und der Tastaturfokus bleibt in der
  Liste.
  Trägt einer der gewählten Schritte schon ein Soll von Hand, fragt der Dialog zuerst „Was soll
  geschehen?“: *Soll-Termin vorgeben* oder **Soll von Hand zurücknehmen – wieder nach der Frist
  rechnen**. Das Zurücknehmen (Knopf **Zurücknehmen**) wirkt wie das Abwählen von *Soll-Termin
  manuell vorgeben* in *Anpassen* – an allen gewählten Schritten mit einem Soll von Hand zugleich:
  Das Soll ergibt sich wieder aus Eingang und Frist, der Grund entfällt, das Änderungsprotokoll
  vermerkt „Soll von „…“ wird wieder berechnet“, und der Posten *Soll von Hand* des
  Terminnachweises entfällt („Soll von Hand an 3 Schritten zurückgenommen.“).

Je Schritt öffnet der Button **Erinnern** ein Fenster mit der vorbereiteten E-Mail – nicht an
Schritten bei Ihnen selbst; an einem eigenen Versandschritt steht **Versandmail …**. Die zur Lage
passende Vorlage (Erinnerung oder Mahnung) wird ausgewählt, die Platzhalter aus Projekt, Plan,
Schritt, Frist und Empfänger ersetzt (`{{verzug}}` nennt die Einheit, etwa „5 Arbeitstage“,
`{{verzug.zahl}}` nur die Zahl). Von dort lässt sich die Nachricht in **Outlook** öffnen
(`mailto:`, also das eingerichtete Standardprogramm); jede vorbereitete E-Mail wird am Schritt vermerkt. Ein Wechsel der Vorlage füllt
Betreff und Nachricht neu, ein von Hand eingetragener Empfänger bleibt stehen; was an einer Vorlage
geändert ist, bleibt im Dialog gemerkt und steht nach dem Zurückwechseln wieder da; fehlt jede Vorlage,
verweist der Dialog auf **Vorlagen › E-Mail-Texte**. `{{frist}}` nennt den Abstand zum Soll
mit Einheit in Arbeitstagen („in 3 Arbeitstagen“, „5 Arbeitstage überfällig“).
Ist bei derselben Person im selben Projekt noch mehr überfällig, sagt es in der Fristenliste und in
der Planlaufliste ein Hinweis unter dem Empfänger: „Bei Katrin Berger sind in K2601 noch 2 weitere
Schritte überfällig (LI-KIB-EUE-102, LI-KIB-EUE-103) – 1 davon heute schon gemahnt.“ (höchstens drei
Codierungen, dann „…“). **Alle in einer E-Mail …** öffnet statt der Einzelmail den Dialog *Erinnern*
mit genau diesen Schritten – so bekommt sie eine Mahnung statt mehrerer; ist an der Einzelmail
schon etwas geändert, fragt der Dialog vorher „Änderungen verwerfen?“. Steht bei der Person keine
gültige E-Mail-Adresse, fehlt der Knopf. Eine gemeinsame E-Mail für mehrere Schritte schreibt auch
die Mehrfachauswahl.
*Vorlage* und *Empfänger* stehen nebeneinander, je über die halbe Breite. An Outlook geht nur, was
im Feld *Empfänger* eine E-Mail-Adresse ist – mehrere mit „;“ oder „,“ getrennt; sonst ist **In
Outlook öffnen** gesperrt, der Knopf nennt den Grund, und unter dem Feld steht „Bitte eine gültige
E-Mail-Adresse eintragen – mehrere mit „;“ trennen.“ Hat die Person keine Adresse, sagt es der
Dialog oben („Bei … ist keine E-Mail-Adresse hinterlegt – bitte im Projekt unter „Funktion“ bei der
Person ergänzen oder hier eintragen.“). Im Dialog für mehrere Personen ist der Knopf der Zeile
gesperrt, wenn beim Kontakt keine E-Mail-Adresse steht („Keine E-Mail-Adresse hinterlegt“ bzw.
„Keine gültige E-Mail-Adresse hinterlegt“) – *In Outlook öffnen* ebenso wie, bei einer zu langen
E-Mail, *In Outlook öffnen und Text kopieren*; vermerkt wird dann nichts.
**Dieselbe E-Mail vermerkt ein geöffneter Dialog nur einmal** – die Vermerke stehen im
Terminnachweis und in der Chronik und lassen sich nicht löschen: Im Dialog für mehrere Personen
heißt der Knopf der Zeile nach dem ersten Mal **Erneut öffnen**, bei einer zu langen E-Mail
**Erneut öffnen und kopieren**; er öffnet bzw. kopiert die E-Mail noch einmal, ohne neuen Vermerk
(„Outlook wird erneut geöffnet – die E-Mail ist schon vermerkt.“). Dieselbe E-Mail heißt dort: dieselbe Person mit derselben Vorlage,
im Einzeldialog: dieselbe Vorlage, derselbe Empfänger und derselbe Betreff – eine andere Vorlage
oder ein anderer Empfänger ist eine andere E-Mail und wird vermerkt, ebenso jede E-Mail aus einem
neu geöffneten Dialog. Nach dem ersten Vermerk heißt der Knopf, der den Dialog schließt,
**Fertig** statt „Abbrechen“.
Stehen bei einer Person mehrere Schritte an, entsteht eine **Sammel-E-Mail** (Vorlage
*Sammelerinnerung* bzw. *Sammelmahnung*, Platzhalter `{{liste}}` und `{{anzahl}}`). Sie umfasst
stets ein Projekt: Projektname und -nummer stehen im Satz und im Betreff („[2026-014] Offene
Prozessschritte (2)“), nicht vor jeder Zeile von `{{liste}}`; `{{projekte}}` bleibt für eigene
Vorlagen gültig und lautet „im Projekt „Ausbaustrecke Nordkreuz“ (2026-014)“. Plan, Schritt und
übrige Einzelwerte kommen vom dringlichsten Schritt – ist für mehrere Schritte eine Vorlage gewählt,
die für einen geschrieben ist, weist der Dialog darauf hin (Wortlaut siehe unten).

Der Dialog **Erinnern** für mehrere Schritte (*Erinnern …* in der Fristenliste und in der
Planlaufliste) nennt in der Kopfzeile die Personen und ihre Schritte – „1 Person · 1 anstehender
Schritt“, „2 Personen · 5 anstehende Schritte“. Gezählt sind die Schritte der aufgeführten
Personen; Schritte ohne zuständige Person und Schritte bei Ihnen selbst stehen gesondert darunter.
Zur Wahl stehen die Vorlagen der Anlässe *Erinnerung (Frist läuft)* und *Mahnung (überfällig)* –
gibt es keine davon, alle. Vorgewählt ist die **Sammelmahnung**, wenn **alle** Schritte der
aufgeführten Personen überfällig sind, sonst – auch bei gemischter Auswahl und wenn die
Sammelmahnung gelöscht ist – die **Sammelerinnerung**. Für einen einzelnen überfälligen Schritt
(*Erinnern* in der Zeile) bleibt die *Mahnung bei Fristüberschreitung* vorgewählt. Die
Sammelmahnung hat den Betreff `[{{projekt.nummer}}] Überfällige Prozessschritte ({{anzahl}})` und
lautet:

```
{{anrede}}

im Projekt „{{projekt}}“ ({{projekt.nummer}}) sind bei Ihnen folgende Prozessschritte überfällig:

{{liste}}

Da der weitere Planlauf hiervon abhängt, bitten wir um Erledigung bis spätestens Ende dieser Woche oder um eine kurze Information, bis wann wir damit rechnen können.
```

Ist eine Vorlage gewählt, die für einen einzelnen Schritt geschrieben ist – sie nennt dessen Plan,
Schritt oder Termin und führt weder die *Planliste* (`{{liste}}`) noch die *Versandliste* –, und hat
eine Person mehrere Schritte, sagen es dieser Dialog und *Sammel-E-Mail für Outlook vorbereiten*
(aus *E-Mail senden*): „Die gewählte Vorlage ist für einen einzelnen Schritt gedacht:
Betreff und Text nennen nur den dringlichsten Schritt, die Liste aller Schritte hängt KaPlan am
Ende an. Für mehrere Schritte je Person passt eine Vorlage mit dem Baustein „Planliste“.“

**Zu lange E-Mail:** Ist die E-Mail für die Verknüpfung zum Mailprogramm zu lang – in einer
Sammel-E-Mail ab etwa acht Schritten –, heißt der Knopf **In Outlook öffnen und Text kopieren**:
KaPlan legt den Text – nur ihn, als reinen Text, ohne Empfänger und Betreff – in die
Zwischenablage und öffnet danach Outlook mit Empfänger und Betreff; den Text fügt man dort mit
Strg+V ein („Outlook wird geöffnet – den Text dort mit Strg+V einfügen.“). Vermerkt wird wie
sonst, dieselbe E-Mail nur einmal (danach **Erneut öffnen und kopieren**); der Dialog einer
einzelnen E-Mail bleibt dabei offen, bis man ihn mit **Fertig** schließt. Lässt der Browser das
Kopieren nicht zu, wird nichts geöffnet und nichts vermerkt („Kopieren nicht möglich – bitte Text
manuell markieren.“). Ohne gültige E-Mail-Adresse ist der Knopf gesperrt wie *In Outlook öffnen*.
Das gilt im Einzeldialog, in der Zeile des Dialogs für mehrere Personen und in *Versandmail …*.
Nur wenn schon Empfänger und Betreff für die Verknüpfung zu lang sind, bleibt **Text kopieren** –
Empfänger, Betreff und Text als ein Block.

### Versandmail
Die Vorlage **Versand** schreibt der Person, die **nach einem Versandschritt** zuständig ist:

```
{{anrede}}

auf Ihrem SharePoint-Ordner {{sharepoint.eingang}} haben wir Ihnen die folgenden Unterlagen bereitgestellt und bitten um {{anliegen}}.

Hier der Link zum Hochladen der Unterlagen nach Ihrer {{anliegen}}:
{{sharepoint.ausgang}}

Ordnername: ORDNERNAME EINFÜGEN

{{versandliste}}
```

Die Anrede kommt aus `{{anrede}}` („Sehr geehrter Herr Lindqvist,“, ohne Anrede „Guten Tag Vorname
Nachname,“), das Anliegen aus dem
vorangehenden Versandschritt, die Links aus dem Kontakt. `{{versandliste}}` gliedert die Unterlagen
nach Planpaketen („PP-Nordkanal Eisenbahnüberführung Nordkanal:“, darunter „* Codierung Titel“),
ein Planverzeichnis mit seinen mitlaufenden Plänen eingerückt („  – …“); ein einzelner Plan ohne
Paket steht mit seinem Namen für sich, mehrere unter „Ohne Planpaket:“. Fehlt ein Link, steht
„[SharePoint-Link Eingang fehlt]“ bzw. „[SharePoint-Link Ausgang fehlt]“ im Text und der Dialog
weist darauf hin. „ORDNERNAME EINFÜGEN“ wird vor dem Absenden von Hand ersetzt – solange es im
Text steht, erinnert der E-Mail-Dialog daran („Im Text steht noch „ORDNERNAME EINFÜGEN“ – bitte
durch den Ordnernamen ersetzen.“; der Hinweis verschwindet, sobald der Text geändert ist) und im
Dialog *Versandmail* eine Zeile je E-Mail. An Outlook geht die E-Mail auch mit dem Hinweis.

Ausgelöst wird die Versandmail auf zwei Wegen: nach dem Erledigen eines Versandschritts in
**E-Mail senden** – wenn der Workflow dort eine E-Mail an die nächsten Zuständigen vorsieht (siehe
*E-Mail-Regeln*; in den mitgelieferten Workflows ist das so) – und gesammelt über **Versandmail …**
in der Planlaufliste; für einen einzelnen Planlauf auch über **Versandmail …** an seinem eigenen
anstehenden Versandschritt (Übersicht, Fristenliste, Planlaufliste, Planlauf). Für **Versandmail …**
gilt je gewähltem Planlauf: Steht ein Versandschritt an (etwa „PLM an BVB zur Freigabe“), ist Empfänger
die Person des Schritts danach (bei einem parallelen Block jedes Zweigs); steht der Schritt direkt
nach einem erledigten Versandschritt an, dessen Person. Je Empfänger und Anliegen entsteht **eine**
Mail mit allen betroffenen Plänen – auf beiden Wegen; vermerkt wird wie bei Erinnerungen am
anstehenden Schritt.
Planläufe ohne Versandschritt nennt ein Hinweis. Ist die Versandmail an eine Person schon über
**Versandmail …** vorbereitet (vermerkt am Versandschritt davor, im selben Durchlauf), schlägt
**E-Mail senden** sie nach dem Erledigen nicht noch einmal vor (`versandmailVorbereitet` in
`domain/email.ts`); bleibt nichts übrig, erscheint der Dialog nicht. Wer sie noch einmal braucht,
nimmt wieder *Versandmail …*.

Vorgewählt ist in *Versandmail …* die erste Vorlage mit dem Baustein *Versandliste* – in der Regel
die mitgelieferte **Versand**. Gibt es keine (etwa weil „Versand“ gelöscht ist), ist als Ersatz
die erste Vorlage mit Anlass „Übergabe / Versand“ vorgewählt, sonst eine mit Anlass „Allgemein“ –
eine Erinnerung oder Mahnung nur, wenn nichts anderes da ist –, und der Dialog
sagt es: „Die Vorlage „Versand“ fehlt – Sie holen sie unter Vorlagen › E-Mail-Texte über
„Mitgelieferte Vorlage wiederherstellen“ zurück.“ und – auch wenn nur eine andere Vorlage gewählt
ist – „Die gewählte Vorlage nennt die Unterlagen nicht nach Planpaketen (Baustein
„Versandliste“).“

### Export je Projekt
Über **Export** im Reiter **Planläufe** (oder in den Projekteinstellungen) lassen sich die Planläufe
eines Projekts ausgeben. Die Auswahl der Einträge ist wie die Planlaufliste gegliedert – je
Planpaket, *Ohne Planpaket* und *Abgebrochen* mit eigenem Haken. Gewählt wird je Planlauf, sodass
ein abgebrochener Vorgänger und der laufende Lauf eines Eintrags getrennt bleiben; ein Verzeichnis
wählt die Pläne unter sich mit, ein mitlaufender Plan sein Verzeichnis. Ist im Reiter *Planläufe*
ein Filter gesetzt, sind die gezeigten Einträge vorgewählt. Darüber steht, wie viele Einträge der
gewählte Umfang ausgibt („Einträge (2 von 27)“; die Terminmatrix zählt ohne abgebrochene
Planläufe). Vier Umfänge (Segmente *Kurzfassung*,
*Langfassung* – unter 640 px Breite „Kurz“ und „Lang“ –, *Chronik* und *Terminmatrix*):

* **Kurzfassung** – als PDF die Angaben der Planlaufliste: Aktueller Stand, Nächster
  Schritt (bei parallelen Zweigen alle anstehenden, jeder auf gleicher Höhe mit seinen
  Zuständigen), Zuständig, Fortschritt und Status, dazu das
  Soll-Datum des nächsten Schritts („Soll 14.01.2027 · in 8 Arbeitstagen“); in Excel
  nach Planpaket, Plancode, Stand und Frist mit denselben Angaben zu Zuständig, Fortschritt und
  Status (siehe unten). Die Bemerkung des Eintrags führt die Kurzfassung nicht. Auf Wunsch –
  Kästchen unter **Termine** – stehen vor *Status* zusätzlich **Freigabe voraussichtlich** und
  **Verzug ggü. Basis**, je Planlauf aus seinem Terminnachweis wie im Kopf des Planlaufs, und die
  **Freigabe-Nr.** aus dem erledigten Freigabeschritt (`freigabeNummer`, auch an abgebrochenen
  Läufen), in Excel und im PDF gleich; vorgewählt ist keines. Mit dem Verzug heißt die letzte
  Spalte **Status nächster Schritt**, und ein Satz oben erklärt beide Angaben: Der Status meint die
  Frist des nächsten Schritts, der Verzug das Ende des Planlaufs gegenüber dem Basisplan.
* **Langfassung** – in Excel wie die Kurzfassung mit Projektnummer und Namen in A1; je Planlauf
  zusätzlich alle bereits durchlaufenen und alle ausstehenden Schritte mit Verantwortlichen, Durchlauf, Eingang, Soll, Ist, Verzug, Seite
  und *Nachweis* (etwa „Freigabe-Nr. … vom …“); frühere
  Durchläufe stehen als eigene graue Zeilen, voraussichtliche Termine kursiv. Rückmeldung an den
  Planer und erneute Vorlage, die im heutigen Verlauf nicht mehr vorkommen, stehen ohne *Nr.* hinter
  der Entscheidung, die sie ausgelöst hat; Schritte im heutigen Verlauf zeigen weiter je Schritt
  zuerst ihre früheren Durchläufe. So liest sich ein Rücklauf nach „Nein“ an der formalen Prüfung der
  Reihe nach; nach „Nein“ an der BVB-Freigabe steht der erneute Durchlauf der formalen
  Prüfung weiter oben, bei diesem Schritt. Der erste Schritt hat bei einem Eintrag mit *Eingang Soll* keine Frist: Dort steht
  „laut Eintrag“ und kein Eingang, wie im Terminnachweis. Eine Spalte
  *Bemerkung* gibt es nicht mehr – ihren Platz hat der *Nachweis* bekommen (in Excel die Breite
  beider Spalten; im PDF bricht er nur an Leerzeichen um, die Nummer bleibt beisammen). Die Antwort
  einer Entscheidung steht im Status: **„Erledigt mit „Nein““**. Führt eine Antwort zurück – etwa
  *Nein* bei der formalen Prüfung, solange Rückmeldung und erneute Vorlage laufen –, endet der
  Verlauf im Planlauf mit dem Rücksprung; die Langfassung führt danach den **weiteren Weg laut
  Prognose** mit (den nächsten Durchlauf der Entscheidung und den Standardprozess danach, wie beim
  voraussichtlichen Ende gerechnet: *Im Plan*, mit voraussichtlichen Terminen und weiterlaufender
  *Nr.*; `prognoseNachVerlauf` in `domain/simulation.ts`). Bei einem
  abgebrochenen Lauf stehen die nicht erledigten Schritte als **„Entfällt (Planlauf abgebrochen)“**
  – ebenfalls grau, ohne Ampel und ohne voraussichtliche Termine (ein schon fester Eingang und sein
  Soll bzw. ein Soll von Hand bleiben) –, darunter die Zeile *Planlauf abgebrochen* mit Datum (unter
  *Ist*) und Grund (in Excel „Planlauf abgebrochen: …“, im PDF unter der Tabelle). Schritte abseits des Wegs, den der Lauf genommen hat bzw. nehmen würde (etwa hinter dem
  nicht gewählten Ausgang einer Entscheidung), erscheinen bei keinem Lauf – auch nicht bei einem
  abgeschlossenen. Im **PDF** beginnt jeder Plan bzw. jedes Planverzeichnis mit eigenem Planlauf
  auf einer **neuen Seite** – der erste gleich unter dem Kopf; die Überschrift eines Planpakets
  (ebenso „Ohne Planpaket“, „Abgebrochen“ und ein Verzeichnis mit Plänen einzeln) steht auf der
  Seite des ersten Planlaufs darunter. Die Excel-Langfassung bleibt ein durchgehendes Blatt.
* **Chronik** – was in einem Zeitraum in den Planläufen des Projekts geschah, Tag für Tag, etwa für
  den Wochen- oder Monatsbericht; ohne Stand und Verzug. Statt der Auswahl der Einträge fragt der
  Dialog nach dem **Zeitraum** (*Letzte Woche* – Montag bis Sonntag der Vorwoche, Vorgabe –,
  *Letzter Monat* – der Vormonat vom 1. bis zum Letzten – oder *Von–bis*, beide Tage
  eingeschlossen), **Planpaket** („Alle Planpakete“, ein Paket oder „Ohne Planpaket“), **Gewerk**
  und den **Arten**: *Erledigungen*, *Nachreichungen und Rücksprünge* (Erledigungen mit einer
  Antwort, die zu Nacharbeit führt), *E-Mails und Mahnungen* (vorbereitete E-Mails, eine Mahnung
  ist eine E-Mail zu einem überfälligen Schritt), *Terminänderungen* (aus dem
  Änderungsprotokoll: Eingang, Soll von Hand, Frist, Basisplan, Start, Eingang Soll, freie Tage,
  ergänzte und entfernte Schritte)
  und *Start und Ende von Planläufen*. Ein Hinweis zählt vorab, was im Zeitraum steht („7
  Ereignisse im Zeitraum: 3 Erledigungen, …“); ist es nichts, bleiben PDF und Excel gesperrt –
  es sei denn, es gibt **Nachträge** (siehe unten).
  Gezählt werden alle Planläufe des Projekts, auch abgeschlossene, abgebrochene und ersetzte; was
  ein neuer Index oder ein Neustart (*Erledigte Schritte übernehmen*) vom Vorgänger übernahm, steht
  einmal da. Eine Änderung am Projekt, etwa eine Betriebsruhe, steht und zählt ebenfalls einmal –
  statt des Eintrags mit der Zahl der betroffenen Planläufe („6 Planläufe“); mit Filter nach
  Planpaket oder Gewerk zählen nur dessen Planläufe, betrifft sie nur einen, steht dessen Eintrag
  da. Was ein herausgelöster oder
  einzeln weitergeführter Plan (bzw. wieder gebündelte Pläne) mit dem Stand eines anderen Laufs
  übernahm, steht nur bei der Quelle, etwa beim Verzeichnis – ein späteres Herauslösen ändert die
  Chronik eines vergangenen Zeitraums nicht; gibt es die Quelle nicht mehr (Verzeichnis gelöscht),
  steht es einmal beim ersten Plan. Erledigungen stehen am Tag ihres
  Ist, alles Übrige am Tag der Erfassung. Excel: Blatt *Chronik* mit Projekt (A1), Zeitraum und
  Stand (A2), Summe und Auswahl (A3) und den Spalten *Datum* · *Art* · *Planpaket* · *Plancode* ·
  *Index/Ausgabe* · *Titel* · *Gewerk* · *Schritt* · *Was geschah* · *Person*; PDF: je Tag eine
  Zeile, darunter die Ereignisse mit Art als Abzeichen (Mahnungen rot), Eintrag, Schritt, was
  geschah, und Person. Dateiname „Planlauf-Chronik-<Projekt>-<von>-bis-<bis>“. Person ist bei
  Erledigungen die beim Abschluss zuständige, bei E-Mails der Empfänger, sonst wer die Änderung
  vorgenommen hat.

  **Nachträge zu früheren Zeiträumen:** Wird am 02.12. eine Erledigung mit dem Ist 30.11. erfasst,
  steht sie am 30.11. – der Bericht für November ist da schon verschickt, und in den Zeitraum
  Dezember gehört sie nicht. Gibt es im Zeitraum solche Erledigungen und Nacharbeiten (Ist vor dem
  Zeitraum, erfasst darin; Planpaket, Gewerk und Art gelten auch für sie), sagt es der Hinweis im
  Dialog: „2 Ereignisse vor dem 01.12.2026 wurden erst im Zeitraum erfasst: 2 Erledigungen.“ Mit
  dem Kästchen *Als Nachträge aufnehmen* (vorgewählt) stehen sie in beiden Ausgaben am Ende für
  sich, mit dem Tag des Ist und *Erfasst am*: in Excel auf einem zweiten Blatt *Nachträge* – so
  zählen, sortieren und filtern im Blatt *Chronik* nur die Ereignisse des Zeitraums –, im PDF im
  Abschnitt „Nachträge zu früheren Zeiträumen“. Der Kopf nennt ihre Zahl neben der Summe des
  Zeitraums, addiert wird nichts. Auch ein Bericht nur mit Nachträgen lässt sich ausgeben; ohne das
  Kästchen ist die Ausgabe dieselbe wie ohne Nachträge. Wann ein Schritt erledigt wurde, weiß KaPlan
  im laufenden Durchlauf vom Abschluss selbst; für frühere Durchläufe (vor einem Rücksprung oder
  dem erneuten Öffnen) liest es den Tag im Änderungsprotokoll – sagt es ihn nicht eindeutig, etwa
  bei Planläufen früherer Fassungen, steht dort kein Nachtrag. **Grenze:** Welche Berichte
  verschickt sind, merkt sich KaPlan nicht. Was im neuen Zeitraum noch mit einem Ist im alten
  erfasst wird, bevor der Bericht für den alten entsteht, steht in beiden – im neuen als Nachtrag
  gekennzeichnet: beim Monatsbericht, was am 01.12. vor dem Bericht für November erfasst wird, beim
  Wochenbericht, was am Montagmorgen vor dem Bericht für die Vorwoche erfasst wird. Ebenso erscheint
  als Nachtrag, was erst im Zeitraum wieder geöffnet und mit dem alten Tag neu erledigt wurde.
* **Terminmatrix** – nur Excel (*PDF* ist gesperrt: „Die Terminmatrix gibt es nur als Excel.“): je
  Plan bzw. Eintrag mit aktuellem Planlauf eine Zeile mit *Planpaket*, *Plancode*, *Index/Ausgabe*,
  *Titel* und *Gewerk*, je Schritt eine Spalte – erledigte Schritte mit dem Ist-Datum, offene mit
  dem Soll-Datum und „(Soll)“, übersprungene leer; nach einem Rücksprung (siehe Langfassung) auch der
  weitere Weg mit dem voraussichtlichen Soll. Die Zeilen sind gewählt und gegliedert wie die
  Kurzfassung, laufende zuerst, danach die abgeschlossenen (grün); abgebrochene Planläufe
  fehlen, mitlaufende Pläne zeigen die Termine ihres Verzeichnisses. Die Spalten folgen dem ersten
  Auftreten der Schritte im Verlauf, gleichnamige teilen eine Spalte. Blatt *Terminmatrix* mit dem
  Projekt in A1 und in A2 dem Stand, den Zahlen wie in der Kurzfassung und „erledigte Schritte mit
  Ist-Datum, offene mit Soll-Datum „(Soll)“, übersprungene leer · anstehende: demnächst fällig
  orange, überfällig rot“. Ist- und Soll-Termine sind echte Excel-Daten – „19.01.2027 (Soll)“ ist nur
  die Anzeige –, jede Spalte lässt sich also nach dem Tag sortieren und filtern. Dateiname
  „Planlauf-Terminmatrix-<Projekt>-<Datum>“
  (`domain/terminmatrix.ts`).

Kurzfassung, Langfassung und Chronik jeweils als **Excel** (.xlsx, ohne zusätzliche
Programmbibliothek erzeugt) und als **PDF** über den Druckdialog des Browsers („Als PDF sichern“);
als Dateinamen schlägt er den der Excel-Datei vor („Planlauf-Kurzfassung-<Projekt>-<Datum>“,
„Planlauf-Langfassung-…“, „Planlauf-Chronik-…“). Das PDF der Kurzfassung sieht aus wie die
Planlaufliste im Programm – ohne Schaltflächen für E-Mail, Erledigt oder Auf-/Zuklappen. Jede Seite
der PDFs trägt unten rechts ihre Nummer („Seite 2 von 11“).

Sind **nur einzelne Einträge gewählt**, sagt es der Kopf: „Auswahl: 2 von 27 Einträgen“ – im PDF der
Kurz- und Langfassung hinter der Zahl der Planläufe, in den Excel-Blättern *Kurzfassung*,
*Langfassung* und *Terminmatrix* in A2 hinter dem Stand, gezählt wie im Dialog. Ohne Auswahl steht
dort nichts; die Chronik nennt ihre Filter selbst. Zahl, Fortschritt und Status eines Planpakets
gehören im Export dann zu den gewählten Einträgen, nicht zum ganzen Paket.

Alle **Excel-Blätter** des Exports – auch Chronik und Terminmatrix – haben Filterpfeile in der
Kopfzeile; sie bleibt beim Scrollen stehen und wiederholt sich auf jeder Druckseite. Gedruckt wird
quer auf Seitenbreite mit „Seite 2 von 5“ in der Fußzeile.

Die **Kurzfassung in Excel** nennt in A1 das Projekt mit Projektnummer („Projekt: 2026-014 ·
Beispielprojekt Nordkreuz“) und in A2 den Stand und die Zahl der Planläufe („Stand: TT.MM.JJJJ ·
49 laufend · 47 abgeschlossen (grün) · 2 abgebrochen (grau) · 18 mitlaufende Pläne“). Darunter steht
je Zeile der Planlaufliste eine Zeile mit den Spalten *Planpaket* („ohne Planpaket“, wenn keines) · *Plancode* ·
*Index/Ausgabe* · *Titel* · *Gewerk* · *Aktueller Stand* · *Datum* · *Nächster Schritt* · *Frist* ·
*Zuständig* (je anstehendem Schritt „Person (Funktion)“, ohne Person „keine Person (…)“) ·
*Fortschritt* (Prozentzahl) · *Status* (wie in der Liste, etwa „Überfällig“). Zuständig,
Fortschritt und Status stammen aus denselben Zeilenwerten wie das PDF. Laufende Planläufe stehen zuerst;
abgeschlossene folgen grün hinterlegt, abgebrochene grau – jeweils in der Reihenfolge der Liste und ohne
Zwischenzeilen, sodass sich die ganze Tabelle sortieren und filtern lässt. Lange Planpakete und
Titel brechen um. Datum und Frist sind echte Excel-Daten; eine fällige
Frist ist orange, eine überfällige rot hinterlegt. Ein mitlaufender Plan nennt in *Aktueller Stand*
das Verzeichnis, in dessen Planlauf er mitläuft; ein abgebrochener Lauf trägt sein Abbruchdatum und
den Zusatz *ersatzlos* bzw. *ersetzt durch Index …*. Mit den **Terminen** steht die Freigabe als Excel-Datum
vor *Status* – eine voraussichtliche kursiv, das sagt A2 („· Freigabe kursiv: voraussichtlich“) –,
der Verzug als Zahl in der Spalte *Verzug ggü. Basis (Arbeitstage)*: 0 heißt im Plan, eine negative
Zahl früher; ein Verzug ist rot, ein Vorsprung grün. Im PDF steht unter einer
erteilten Freigabe „erteilt“. Abgebrochene Läufe haben keine Termine. Die Langfassung in Excel hat je
Prozessschritt eine Zeile mit Planpaket, Planverzeichnis, Art, Codierung, Index, Titel und Gewerk in
eigenen Spalten.

Im PDF beider Umfänge und in der Excel-Langfassung sind **nur die Planpakete Überschriften** (dazu
wie in der Liste *Ohne Planpaket* und *Abgebrochen*); Planverzeichnisse folgen der Logik der
Planlaufliste – ein gebündeltes Verzeichnis ist ein Planlauf mit mitlaufenden Plänen, ein
Verzeichnis mit Plänen einzeln fasst diese nur zusammen und hat keine eigene Zeile mit
Schrittangaben.

### Übersicht und Markierung von Projekten
Mit ★ markierte Projekte erscheinen in der Übersicht, unter
*Fristen & Erinnerungen* und in der Seitenleiste (mit der Projektnummer über dem Namen); ohne Markierung werden alle angezeigt –
archivierte Projekte in keinem Fall (siehe
[Gemeinsame Projekte](#gemeinsame-projekte)). Seitenleiste, Übersicht und Projektliste ordnen die
Projekte nach der **Projektnummer** (Ziffern als Zahl – „P-9“ vor „P-10“ –, Projekte ohne Nummer
zuletzt). Im Projekt steht der ★ der Markierung in der Kopfzeile hinter dem
Namen; wer in der Seitenleiste von Projekt zu Projekt wechselt, bleibt im gewählten Reiter. Lange
Namen in der Kopfzeile und Beschreibungen der Projektkacheln stehen ganz im Tooltip. Der Hinweis
„Kein Projekt markiert“ erscheint nach derselben Regel – wenn es nicht archivierte Projekte gibt und
keines davon markiert ist; das gilt ebenso in den Übersichten der anderen Bereiche. Sind alle Projekte
archiviert, sagt die Karte *Projekte* „Kein aktives Projekt“.

Die **Suche unter *Projekte*** findet auch Pläne: Passt kein Projekt, sucht sie in Codierung und Titel
aller Pläne und Planverzeichnisse – auch mit dem „.pdf“ eines kopierten Dateinamens am Ende. Die
Kachel nennt dann statt der Beschreibung den ersten gefundenen Eintrag und die Zahl der übrigen
(„NK-KIB-EÜ-002 · Widerlager Nord + 2 weitere“); ein Klick öffnet die Planliste des Projekts mit
derselben Suche.

Was die Markierung ausblendet, verschweigt das Planlaufmanagement nicht: Ist in einem aktiven Projekt
ohne Stern etwas **überfällig**, nennt eine Zeile unter den Kacheln der Übersicht – und in der
Fristenliste – Zahl und Projektnummern (höchstens drei, dann „…“; ohne Nummer den Namen): „Nicht
enthalten: 2 Projekte ohne Stern mit 7 überfälligen Schritten (K2601, K2603).“, daneben **Projekte
öffnen**. Demnächst Fälliges nennt sie nicht; Kacheln und Zähler zählen weiter nur die markierten
Projekte. Wer den Stern wegnimmt und damit Überfälliges ausblendet, liest es in der Kurzmeldung:
„K2601 nicht mehr markiert – 5 überfällige Schritte stehen nicht mehr in Übersicht und Fristen &
Erinnerungen.“ Die Unterzeile der Übersicht heißt „Alle Projekte auf einen Blick“ nur, wenn kein
aktives Projekt fehlt, sonst „Die markierten Projekte auf einen Blick“.

Ein **neues Projekt** – ebenso ein mit *Übernehmen in Planlaufmanagement* angelegtes – bekommt den
Stern, wenn es das erste aktive ist oder schon ein anderes markiert ist. Sind andere aktive Projekte
da und keines ist markiert, bleibt es ohne: Ein Stern blendete alle übrigen aus; so stehen sie und das
neue weiter in Übersicht, Fristenliste und Seitenleiste. Der eigene Kontakt mit der Funktion
Planlaufmanagement entsteht in beiden Fällen. *Projekt bearbeiten* ändert den Stern nicht.

Die Übersicht zeigt Kennzahlen, die eigenen **To-Dos** (*Meine To-Dos als Planlaufmanagement*: die
anstehenden Schritte, die bei Ihnen selbst liegen – eigener Kontakt, ohne Person die Funktion
Planlaufmanagement; selbst übernommene ja, abgegebene nicht; ebenso Kachel und Zähler) und
die laufenden Planläufe nach Projekt gegliedert. An den To-Dos stehen der Erledigt-Haken und am
eigenen Versandschritt **Versandmail …**; erinnert wird an eigene Schritte nicht. Ist die Versandmail
schon vorbereitet, steht unter dem Status derselbe Vermerk wie in der Fristenliste („Versandmail am …“,
der Empfänger im Tooltip; `EmailVermerk` in `components/common.tsx`). Liegt kein Schritt bei Ihnen,
heißt es „Nichts offen“, fehlen Projekte ohne Stern „Nichts offen in den markierten Projekten“. Auf dem
Telefon nennt die Unterzeile eines To-Dos das Projekt, sobald mehrere gezeigt werden, und die Tabelle
*Projekte* zeigt allein Projekt, „Demnächst fällig“ und „Überfällig“. Alle vier
Kacheln führen weiter: **Laufende Planläufe** rollt zur Karte *Projekte*, **To-Dos
(Planlaufmanagement)** zur Karte *Meine To-Dos als Planlaufmanagement* (die Adresse bleibt, der
Tastaturfokus geht an die Überschrift der Karte – sie trägt einen Rahmen, bis sie ihn abgibt, auch
nach einem Mausklick: Ist die Karte schon zu sehen, rollt nichts –, `zuAbschnitt` in
`src/shared/fokus.ts`);
**Überfällige Schritte** und
**Demnächst fällig** öffnen *Fristen & Erinnerungen* mit dem Filter „Überfällig“ bzw. „Demnächst fällig“ –
über dieselben Projekte, also genau die gezählten Schritte. In einem markierten Projekt ist die angemeldete
Person automatisch das **Planlaufmanagement** und ist damit für dessen Schritte zuständig; unter
**Funktion** wird es deshalb nicht eigens geführt.

### Angemeldet als
Unten links in der Seitenleiste stehen der eigene Name („Namen eintragen“, solange keiner
eingetragen ist), die Nachfrage nach E-Mails und das **Farbschema** (automatisch, hell oder dunkel).
Im Planlaufmanagement zeigt der Dialog dazu freiwillig **E-Mail**, **Telefon** und **Anschrift**
(„E-Mail, Telefon und Anschrift übernimmt das Planlaufmanagement in Ihren Kontakt der markierten
Projekte – etwa für das Pflichtenheft.“): Sie stehen im eigenen Kontakt jedes markierten Projekts,
das Pflichtenheft druckt sie im Kapitel Planlaufmanagement, und der Ort der Unterschrift kommt aus
der Anschrift. Name, Kontaktdaten und Farbschema gelten in **allen Bereichen** (siehe
[Angemeldet als – für alle Bereiche](#angemeldet-als--für-alle-bereiche)); die E-Mail-Nachfrage gilt
nur im Planlaufmanagement.

### Sicherung, Abgleich und Hinweise
**Sicherung** (Seitenleiste) lädt den gesamten Bestand als JSON herunter, samt der Angabe, welche
Projekte archiviert sind. **Einspielen** liest eine
solche Datei – Sicherungen der anderen Bereiche weist es mit Hinweis ab („… bitte dort
einspielen.“) – und bietet danach **Alles ersetzen** oder **Abgleichen und auswählen**: Der Abgleich
vergleicht Sicherung und Bestand je Element – übergreifend Gewerke, Funktionen, E-Mail-Vorlagen und
Workflows, je Projekt Projektdaten, Pflichtenheft, Funktionen, Kontakte, Projekt-Workflows und
Einträge samt Plänen und Planläufen – und kennzeichnet sie als neu, geändert, gleich, nur im Bestand,
im Bestand gelöscht oder in der Sicherung gelöscht. An geänderten steht, was anders ist, bei kurzen Angaben mit
beiden Werten („Telefon: 040 1 → 040 2“: links hier, rechts die Sicherung). Gewählte Elemente werden
samt Abhängigkeiten übernommen; bei Läufen gleicher Kennung
werden Protokoll, frühere Durchläufe und Erinnerungen beider Seiten vereinigt (als geändert gilt ein
Lauf auch, wenn nur der Verursacher einer erneuten Bearbeitung ein anderer ist). Einträge gleicher
Codierung mit anderer Kennung gelten als „vermutlich dasselbe“, ein Projekt mit gleicher Kennung und
anderer Projektnummer lässt sich als Kopie übernehmen. Ein Gewerk, das im Bestand gelöscht wurde
und das Pläne nur noch als Angabe führen, holt der Abgleich nicht von selbst zurück – nur, wenn es
gewählt wird oder mit dem Übernommenen hereinkommt: mit einer gewählten Funktion, einem neuen
Eintrag oder einem als Kopie übernommenen Projekt, dessen Funktionen es nennen. Wäre der Stand
danach nicht stimmig,
wird nichts übernommen. Dazu merkt sich der Bestand Löschungen (Löschvermerke) und den
Änderungszeitpunkt von Projekten, Einträgen, Kontakten, Funktionen und Workflows.

Was hier an Planläufen eingetragen ist, nimmt der Abgleich nicht ohne Warnung zurück:

* **Planläufe:** Je Plan gilt die Seite, die an seinem Planlauf gearbeitet hat – auch innerhalb eines
  Planverzeichnisses, dessen Pläne einzeln laufen. Haben beide gearbeitet, gilt die Sicherung, und die
  Zeile nennt, was sie zurücknimmt („Nimmt zurück, was hier eingetragen wurde: „Fachprüfung“ erledigt
  (Ist 02.02.2027)“). Wer gearbeitet hat, steht im Änderungsprotokoll der Planläufe. Von „Prüfbericht
  erstellt am …“ bleibt der jüngere Tag. Ausnahme: Haben drei Personen dieselbe Angabe eines Schritts
  geändert, liest die Warnung, wer die Sicherungen der beiden anderen übernimmt. Bei der Person, deren
  Eintrag dabei weicht, kann er danach ohne Warnung entfallen – eine Freigabe-Nr. oder ein Ist ebenso wie
  ein Soll oder eine Bemerkung.
* **Gleichzeitig getauscht:** Haben zwei am selben Planlauf gearbeitet und übernimmt danach jede die
  Sicherung der anderen, sind ihre Stände vertauscht. Beim nächsten Abgleich gilt für beide der zuletzt
  übernommene; wer seinen dafür aufgibt, liest an der Zeile, was das ersetzt („Ersetzt, was hier gilt:
  „Fachprüfung“ (erledigt)“). Danach haben beide denselben Stand. Zu dritt geht es nacheinander am
  schnellsten: Eine übernimmt die Sicherungen der beiden anderen und gibt danach ihre weiter – tauschen
  alle gleichzeitig, können solche Zeilen mit Warnung immer wiederkehren.
* **Angaben der Einträge** (Titel, Bemerkung, Planpaket …): Es gilt der jüngere Stand. Haben beide
  denselben Eintrag geändert, zeigt das nur die Zeile mit den Werten, keine Warnung.
* **„im Bestand weiter“** heißt: Die Sicherung bringt zu diesem Eintrag nichts Neues; ihre Warnung
  steht gedämpft, solange die Zeile nicht gewählt ist.
* **„im Bestand später geändert“** heißt: Der Stand hier ist jünger, die Sicherung hat in den genannten
  Feldern aber etwas anderes, etwa eine Bemerkung der Kollegin – bitte ansehen. Das gibt es bei
  Einträgen, Kontakten, Funktionen und Workflows.
* **„alle wählen“** lässt beide aus, ebenso, was hier oder in der Sicherung gelöscht ist. Einzeln gewählt,
  stellen diese Zeilen den Stand der Sicherung her, etwa aus einer älteren eigenen.
* **Pflichtenheft:** Es hat eine eigene Zeile. Wer nur die Projektdaten übernimmt, behält das eigene;
  die Warnung nennt die Ausgaben, die mit dem Ersetzen verloren gingen. Was sich das
  Projekt von den Importen merkt, bleibt, geänderte freie Tage nennt die Zeile der Projektdaten beim Namen.
* **Hier Gelöschtes** kommt nur zurück, wenn man es wählt – auch ein Plan oder Planlauf nicht mit seinem
  Verzeichnis oder Eintrag, eine Person nicht mit einem Planlauf.
* **In der Sicherung Gelöschtes** steht mit Tag und Namen als eigene Zeile da („Von Anna Beispiel gelöscht –
  mit Haken auch hier, samt 1 laufendem Planlauf.“) und ist nie vorgewählt. Mit Haken wird es hier gelöscht
  wie von Hand, ohne Haken bleibt es, und die Zeile steht beim nächsten Abgleich wieder da. Ein Projekt ist
  eine Zeile samt Inhalt, ein Planverzeichnis eine mit den dort ebenfalls gelöschten Plänen, ein Gewerk eine mit
  seinen Funktionen. Was hier eingetragen wurde und beim Löschen dort nicht bekannt war, steht als Warnung daran
  („Hier eingetragen, dort nicht bekannt: …“) – dafür hält KaPlan beim Löschen fest, was es kannte; bei
  Löschungen aus früheren Fassungen warnt nur, was danach geschah. Dazu steht, wofür es hier noch gebraucht
  wird („Hier noch zuständig für 2 offene Schritte.“, „Hier besetzt mit Yuki Tanaka.“).
* **★:** Ein mitgebrachtes Projekt behält seinen Stern, wenn ihn hier auch ein neues bekäme (siehe
  [Übersicht und Markierung von Projekten](#übersicht-und-markierung-von-projekten)) – in einem leeren
  KaPlan auf einem zweiten Gerät also immer.
* **Personen:** Eine Funktion hat auch nach dem Abgleich genau eine Person. Nimmt eine Person der
  Sicherung jemandem eine Funktion ab, steht es an ihrer Zeile („übernimmt Planprüfer KIB von Yuki
  Tanaka“), sie ist nicht vorgewählt, und die Kurzmeldung zählt die neu besetzten Funktionen.

Vorgewählt ist nur Neues, das hier nichts zurücknimmt. Gewählte Zeilen mit Warnung stehen in Rot, der
Fuß des Dialogs zählt sie.

**Alles ersetzen** stellt den Stand der Sicherung her – auch Projektname, Kontaktdaten und Besetzung
und den Archivstand ihrer Projekte (eine ältere Sicherung nennt ihn nicht; dann bleibt er, wie er
ist). Ausnahme sind Projekte, die auch ein anderer Bereich führt oder übernehmen soll: Projektname,
Beschreibung und vorhandene Personen bleiben dort, wie sie jetzt sind. Personen, die nur die Sicherung
nennt – etwa weil sie inzwischen gelöscht wurden –, kommen dagegen wieder dazu, auch im anderen
Bereich. Im eingespielten Bereich haben sie wieder ihre damaligen Funktionen; im Planlaufmanagement
gibt sie dafür ab, wer sie dort inzwischen ausfüllt. Verknüpft erst das Einspielen zwei Projekte gleicher
Nummer, füllt die Sicherung außerdem leere Angaben, und Abweichendes steht als Vermerk in der
Beschreibung. Der Dialog nennt diese Projekte vorher und sagt, ob Personen dazukommen.
Baubetriebsplanung und Projektsteuerung halten es beim **Einspielen** ebenso (die Baubetriebsplanung
ohne Personen).

**Hinweisleisten** unter der Kopfzeile melden, wenn sich der gespeicherte Stand nicht laden lässt
(*Gespeicherten Stand herunterladen* oder mit Demodaten neu beginnen), wenn er aus einer neueren
Fassung von KaPlan stammt (nur *Seite neu laden*; Einspielen und *Zurücksetzen* sind dann
gesperrt), wenn nicht gespeichert werden kann – Speicher voll oder vom Browser gesperrt (*Sicherung
herunterladen*, siehe unten) – und wenn der Speicher knapp wird. Eine Umstellung auf eine neue Fassung meldet sich nicht mit einer Leiste – KaPlan
ist nicht offiziell im Einsatz. Bei einem Lade- oder Fassungsfehler zeigt die Anwendung Demodaten und speichert nicht, damit
der gespeicherte Stand erhalten bleibt. Vor jeder Umstellung auf eine neue Fassung legt sie den
gespeicherten Text als **Sicherungskopie** im Browser ab (Schlüssel
`planlauf-management.data.v1.vor-fassung-<n>`). Nach einem Lade- oder Fassungsfehler bietet der
Dialog *Sicherung einspielen* statt *Aktuellen Stand sichern* **Gespeicherten Stand herunterladen**
an, das den gespeicherten Text unverändert herunterlädt. Ersetzt *Alles ersetzen* einen Stand, der
sich nicht laden ließ, bleibt davon ebenfalls eine Kopie im Browser
(`planlauf-management.data.v1.vor-einspielen-<Zeitpunkt>`); passt sie nicht mehr in den Speicher,
ersetzt der Dialog nichts, sondern sagt das und bietet **Ohne Kopie ersetzen** an. Wird der Speicher
knapp, räumt das Speichern solche Kopien einzeln, bis der Bestand passt – zuerst die vor einer
Umstellung (die eigenen vor denen anderer Bereiche und des Projektregisters), dann die vor dem
Einspielen, gleich welchen Bereichs, die älteste zuerst (`nachRaeumenSpeichern` in
`src/shared/speicher.ts`); reicht das nicht, kommen sie zurück.
Speichert ein anderes Fenster (Tab oder installierte App) den Bestand, lädt die Anwendung dessen
Stand nach, statt ihn mit dem eigenen älteren zu überschreiben (`useFremdeAenderung`) – außer, hier
steht noch etwas, das sich nicht speichern ließ (siehe „Voller Speicher“). Ist dabei weggefallen, was hier
gerade in einem Dialog offen ist – ein Plan, Planverzeichnis oder Planpaket, ein Workflow, eine Funktion –,
steht über seinen Knöpfen „Dieser Eintrag wurde in einem anderen Fenster gelöscht und lässt sich nicht mehr
speichern.“; *Speichern* ist gesperrt, die Eingaben bleiben zum Kopieren stehen. Ist nur das im
Eintragsdialog gewählte Planverzeichnis oder Planpaket weggefallen, speichert er, was das Feld dann zeigt:
einen Einzelplan mit eigenem Planlauf bzw. einen Eintrag ohne Planpaket.

**Voller Speicher.** Der Browser gibt KaPlan nur begrenzt Platz – alle Bereiche zusammen, je nach
Workflow reicht er für einige hundert Planläufe. Im Planlaufmanagement gilt dazu:

* **Vorwarnung:** Ab etwa 80 % (und noch einmal bei 90 und 95 %) nennt eine Leiste, für wie viele
  weitere Planläufe der Platz geschätzt noch reicht. Platz schafft nur Löschen: Sicherung
  herunterladen und aufbewahren, dann abgeschlossene Projekte löschen – Archivieren genügt nicht.
  *Später* blendet sie bis zur nächsten Stufe aus. Die Vorschau des Planlisten-Imports und der Dialog
  *Sicherung einspielen* sagen vorher, wenn etwas voraussichtlich nicht hineinpasst; gesperrt wird
  dadurch nichts. Kopien, die KaPlan bei Bedarf selbst räumt, zählen nicht als belegt.
* **Nicht gespeichert:** Lässt sich ein Stand nicht speichern, bleibt er in diesem Fenster stehen, auch
  über einen Wechsel des Bereichs. Die Leiste bietet *Sicherung herunterladen* und *Erneut speichern*
  an, und der Browser fragt vor dem Neuladen und Schließen nach – in jedem Bereich, bis gespeichert
  ist. Ist wieder Platz, speichert die nächste Änderung alles („Wieder gespeichert.“).
* **Ein anderes Fenster speichert inzwischen:** Keiner der beiden Stände wird überschrieben, auch wenn
  wieder Platz ist. Die Leiste führt der Reihe nach durch: Sicherung herunterladen, *Gespeicherten
  Stand übernehmen …*, dann die eigenen Änderungen über *Einspielen* mit *Abgleichen und auswählen*
  dazuholen. Bis dahin sind Einspielen und *Zurücksetzen* gesperrt, und der Abgleich mit dem
  Projektregister ruht.
* **Erfolg erst nach dem Speichern:** Importe, Einspielen, Abgleich, ein neues Projekt sowie „Neuer
  Index …“ und „Workflow ändern …“ für eine Auswahl und das Aufteilen eines Verzeichnisses melden sonst
  „Nicht gespeichert: …“ und sagen, was zu tun ist.

### Pflichtenheft
Reiter **Pflichtenheft** im Projekt (zwischen *Workflows* und *Einstellungen*). Ohne Pflichtenheft
steht dort „Noch kein Pflichtenheft“ mit **Pflichtenheft erstellen**: Ein **Assistent** führt in
fünf Schritten hindurch, vorausgefüllt aus dem Projekt – **Projekt** (Projektnummer der DB und die
Stammdaten, Geschäftsbereich zuerst; Auftraggeber vorbelegt mit „DB InfraGO AG“, Planungsphase mit
„Ausführungsplanung“), **Deckblatt** (Bild, Aufgestellt, Freigegeben), **Ansprechpartner** (wer aus
den Funktionen im Pflichtenheft steht, weitere Personen des Planlaufmanagements, Hinweis auf
Funktionen, die in keinem Gewerk besetzt sind – sie halten das Erstellen nicht auf, die Personen
lassen sich danach im Reiter *Funktion* eintragen), **Planläufe** (Workflows per Haken, vorgewählt die
im Projekt verwendeten – Varianten des Projekts und Workflows seiner Planläufe –, ohne solche alle;
der Schritt bittet: „Bitte nur die wählen, die für dieses Projekt gelten.“) und
**Plancodierung** (Code des Projekts – ihn trägt der Anwender immer selbst ein; das Feld ist leer,
auch bei *Personenbahnhöfe*, ein Kürzel der Betriebsstelle setzt KaPlan nicht ein. Ohne Code mahnt
der Schritt ihn an – „Der Code des Projekts fehlt noch. …“ –, erstellen lässt sich das Pflichtenheft
trotzdem, mit der Meldung „Pflichtenheft erstellt – der Code des Projekts fehlt noch.“; einen Code
aus dem Muster setzt KaPlan ebenso wenig ein). Die Schritte
lassen sich oben direkt anwählen. Gespeichert wird erst am Ende – wer den Assistenten mit Eingaben
vorher verlässt, wird gefragt. **Pflichtenheft erstellen** schreibt Projektnummer und
Stammdaten ins Projekt und legt das Pflichtenheft aus der **Vorlage des Geschäftsbereichs** an:
*Personenbahnhöfe* nach dem Muster Hp Herbolzheim (SharePoint), *Fahrweg* nach dem Muster
Hochrheinbahn (Planläufe mit Eplass, EG-Prüfung, eigenes Kapitel „Planläufe“); eigene Vorlagen gibt
es nicht, angelegt wird einmal je Projekt. Beide Vorlagen sagen im Kapitel „Abwicklung der
Planläufe“ (Fahrweg: „… mit Eplass“) fest: „Alle Fristen zählen in Arbeitstagen – Montag bis Freitag
ohne die Feiertage in Baden-Württemberg und ohne die freien Tage des Projekts.“ Der Hinweis unter
jedem Ablaufdiagramm endet beim Fahrweg mit „Die Weitergabe der digitalen Unterlagen erfolgt
innerhalb des Eplass-Systems über eine interne und E-Mail-basierte Mitteilung an die
Workflow-Teilnehmer.“, bei Personenbahnhöfen mit „… per E-Mail oder über die
Datenaustauschplattform der Mailänder Consult GmbH.“ Beides bekommen nur neue Pflichtenhefte –
ebenso die Adresse des **zentralen SharePoint-Ordners** aus den Stammdaten, die *Personenbahnhöfe*
im Kapitel „Abwicklung der Planläufe“ druckt („… auf dem zentralen SharePoint-Ordner … bereit.“;
ist sie leer, nennt es die Prüfliste, eine lange bricht im Druck um), und die in
beiden Vorlagen berichtigte Einzahl und Zeichensetzung: Nachgetragen schlüge die nächste Ausgabe jedes betroffene Kapitel als
geändert vor. Jedes Kapitel trägt einen festen **Schlüssel** (etwa
`plancodierung`, `planlaeufe`); **Verweise auf Kapitel** sind Platzhalter auf diesen Schlüssel
(`{{kapitel.plancodierung}}`) und zeigen gedruckt die Nummer, die das Kapitel gerade hat – sie
passen sich an, wenn Kapitel verschoben, eingefügt oder entfernt werden. Die Vorlagen verweisen so
(„Siehe dazu Kapitel 3“, beim Fahrweg „siehe Kapitel 8 und Anlage …“); *Personenbahnhöfe* hat kein
Kapitel „Planläufe“ und verweist dafür nur auf die Anlage „Planläufe“. Die Nummern der Anlagen sind
Platzhalter wie bisher. **Pflichtenhefte aus früheren Fassungen** stellt KaPlan einmal um
(Fassung 20, `pflichtenheftFassung20`): Ihre Abschnitte erhalten die Schlüssel der Vorlage (über
Art und Titel, sonst einen eigenen), und wo ein Satz der Vorlage noch wörtlich steht, wird er
berichtigt – „(siehe Kapitel 8 und Anlage …)“ bei *Personenbahnhöfe* wird „(siehe Anlage …)“, die
festen Verweise der Vorlagen werden Platzhalter (nur, wenn es das Kapitel gibt), und der Satz zu
den Ablaufschemen verspricht nicht mehr die „Anzahl der benötigten Fertigungen“. Was sich dadurch
im gedruckten Text ändert, schlägt die nächste Ausgabe für den Änderungsindex vor; ein
umgestellter Verweis mit derselben Nummer ändert nichts. Oben wechselt **Bearbeiten** /
**Vorschau**; daneben steht **Als PDF ausgeben**.

**Vor der Ausgabe prüfen** – oben im Reiter und im Dialog der Ausgabe steht eine Liste dessen, was
der Ausgabe noch fehlt (`pflichtenheftPruefen`); ausgeben lässt sie sich trotzdem („Ausgeben lässt
sich trotzdem.“). Sie nennt zuerst Verweise auf Kapitel, die es nicht mehr gibt („…: Verweis auf
ein Kapitel, das es nicht mehr gibt – gedruckt steht „?“ statt der Nummer.“) und **Platzhalter,
die gedruckt stehen bleiben**: unbekannte im Text, möglichst mit dem gemeinten Baustein („Kapitel 1
„Einleitung“: Unbekannter Platzhalter „{{projekt.name}}“ – gedruckt steht er so im Text. Gemeint
ist wohl der Baustein „Projektname“.“ – auch „{{Projektname}}“, denn die Schreibweise zählt, und
„{{projekt}}“ aus den E-Mail-Vorlagen), und
alle an Stellen, an denen der Druck nichts einsetzt: in den Titeln der Kapitel und der Workflows
der Anlage, in den Unterschriften des Deckblatts, in den Bezeichnungen der Gewerke und der Zeilen
der Ansprechpartner (soweit sie gedruckt werden), in Name, Beispiel und Einträgen der Kategorien
der Plancodierung und in ihrem Hinweis („… wird hier nicht eingesetzt – gedruckt steht er so.“). Dann folgen **unfertige Kapitel** („Kapitel 11 „Neues Kapitel“: noch ohne Titel und Text.“ –
ohne Titel ist auch eines, das noch „Neues Kapitel“ heißt; ein Kapitel mit Unterkapiteln braucht
keinen Text), Projekt- und
Stammdaten, die ein Text verwendet, die aber leer sind
(„Stammdaten: „Auftraggeber“ ist leer, wird aber verwendet – Kapitel 1 „Einleitung“, …“; für die
Projektleitung, wenn niemand die Funktion ausfüllt; nennt beim *Fahrweg* ein Text eine Angabe zur
Station, die es dort nicht gibt: „Stammdaten: „Stations-km“ ist beim Geschäftsbereich „Fahrweg“
nicht vorgesehen, wird aber verwendet – …“, mit dem Sprung zum Kapitel statt zu den Stammdaten),
Abschnitte, in denen noch niemand benannt ist
(„… Noch niemand benannt – gedruckt steht „Noch nicht benannt.““), in den übrigen Abschnitten die
Funktionen ohne Person, die ein beigelegter Planlauf nennt („Kapitel 5.5 „Planprüfer /
Prüfingenieure“: Planprüfer noch nicht benannt – die Anlage „Planläufe“ nennt die Funktion.“ –
besetzt ist eine Funktion, sobald sie in irgendeinem Gewerk eine Person hat; die übrigen nennt nur
der geöffnete Abschnitt), Ansprechpartner ohne Telefon,
Mobil und E-Mail, Workflows der Anlage, die es nicht mehr gibt, einen fehlenden Code des Projekts
in der Plancodierung (`projektCodeFehlt` in `domain/plancodierung.ts`; bei Pflichtenheften aus
früheren Fassungen auch „THZ“ aus dem Muster), besetzte Funktionen ohne Abschnitt („Besetzt, aber
in keinem Abschnitt: Erdungsprüfer (Tobias Reinhold)“, `besetztOhneAbschnitt` – die Funktion
Planlaufmanagement und Personen, die im Abschnitt *Planlaufmanagement* stehen, zählen nicht). Jede
Zeile springt an die Stelle, an der man die
Angabe nachträgt: **Zu den Stammdaten** bzw. **Zu den Projektdaten** (Einstellungen des Projekts,
Fokus in der Karte), **Zu den Funktionen** (Reiter *Funktion*, Fokus an dessen
erster Überschrift), **Zu „Angemeldet als“** (fehlen der
eigenen Person Telefon und E-Mail, öffnet es den Dialog *Angemeldet als*; verschwindet die Zeile
danach, bleibt der Tastaturfokus in der Liste), **Zum Kapitel** (öffnet den
Abschnitt), **Zu den Gewerken** (Feld unter „Bezeichnung der Gewerke“), **Zum Deckblatt**, **Zu
den Planläufen**, **Zur Plancodierung** (wählt die betroffene
Kategorie bzw. führt zum Hinweis unter dem Schema). Bei einer besetzten Funktion ohne Abschnitt
nimmt **Einem Abschnitt hinzufügen …** sie gleich in einen Abschnitt *Ansprechpartner* auf oder legt einen neuen an („Neuer Abschnitt „…““);
im Dialog der Ausgabe springt die Zeile dorthin (**Zur Stelle**). Mehr als sieben Zeilen kürzt die
Liste auf sechs („Alle … Punkte zeigen“).

* **Deckblatt** – Titel (mit Platzhaltern, Vorgabe „Pflichtenheft Planlauf“ + Planungsphase), der
  **Text unter dem Titel** (Personenbahnhöfe: Projektnummer und Projektname – die Station steht
  in der Regel im Projektnamen, auch in der Einleitung; Fahrweg: Projektnummer, Projektname und
  Streckenabschnitte), ein Bild (wird auf höchstens 1600 px Breite
  verkleinert) und die Zeilen **Aufgestellt** und **Freigegeben** mit Ort, Datum, Funktion (OE) und
  Name. Leere Felder füllt KaPlan vor (als Vorschlag in Schriftfarbe im leeren Feld – wer etwas
  einträgt, ersetzt ihn): aufgestellt vom Planlaufmanagement (eigener
  Kontakt, „PLM, Firma“, Datum der ersten Ausgabe), freigegeben von der Projektleitung („OE,
  Firma“); der Ort kommt aus der letzten Zeile der Anschrift – was hinter der Postleitzahl steht,
  auch in einer einzeiligen wie „Presselstraße 17, 70191 Stuttgart“ (`ortAus`, ebenso im
  Prüfbericht). **Zuletzt geändert** wird nicht
  eingetragen: Die Zeile erscheint ab der zweiten Ausgabe mit dem Datum der jüngsten und der
  Person, die sie ausgegeben hat – auch wenn diese Ausgabe keinen Eintrag im Änderungsindex hat.
* **Kapitel** – Kapitel und Unterkapitel; die Nummern entstehen aus der Reihenfolge (nach oben,
  nach unten, entfernen, **+ Kapitel**, **+ Ansprechpartner**). Ein Kapitel wandert **mit seinen
  Unterkapiteln** über das ganze Nachbarkapitel, ein Unterkapitel um eine Zeile, am Rand seines
  Kapitels in das benachbarte. Die Seite rollt dabei mit, der Pfeil bleibt unter der Maus: Mehrere
  Klicks hintereinander schieben dasselbe Kapitel weiter. Der Tastaturfokus bleibt am Pfeil; sperrt
  er sich am Rand der Liste, geht er an die Überschrift des Abschnitts. Ein neues Kapitel
  kommt vor das Anlagenverzeichnis („Kapitel 11 angelegt – vor dem Anlagenverzeichnis.“), ein neuer
  Abschnitt *Ansprechpartner* als Unterkapitel hinter die übrigen („Kapitel 5.6 angelegt.“): Die
  Seite rollt zu ihm, sein Titel ist zum Überschreiben gewählt. Ein Klick öffnet den Abschnitt: Titel,
  Gliederung (Kapitel/Unterkapitel; nicht am ersten Kapitel, es hat keines über sich) und Text.
  Projekt- und Stammdaten stehen im Text als farbige Platzhalter – Projekt blau (Projektnummer DB,
  Projektnummer, Projektname, Planungsphase), Station und Strecke grün (Station, Kürzel,
  Bahnhofsnummer, Stations-km, Streckennummern, Streckenliste, Streckenabschnitte), Auftraggeber
  lila (Auftraggeber, Geschäftsbereich, Region, Projektleitung, SharePoint zentral), Anlagen orange
  (Nummern der drei Anlagen, sie folgen dem Anlagenverzeichnis), Verweise auf Kapitel grau
  mit der aktuellen Nummer und dem Titel (etwa „8 Planläufe“, ein Verweis auf ein entferntes
  Kapitel als „entfallenes Kapitel“, gedruckt „?“). Eingefügt wird ein Verweis über **Kapitel …**
  in der Zeile *Verweis* (Menü „Verweis auf Kapitel“). Ein Kapitel wird **mit seinen
  Unterkapiteln** entfernt; die Rückfrage nennt sie („„Ansprechpartner“ wird mit den Unterkapiteln …
  aus dem Pflichtenheft entfernt.“) und sagt, wessen eigener Inhalt verloren geht („Der jetzige Inhalt
  von „Projektleitung“ geht dabei verloren – …“). Entfernt man ein Kapitel, auf das oder auf dessen
  Unterkapitel noch verwiesen wird, nennt die Rückfrage die Stellen („Darauf verweisen noch: … Dort
  stünde danach „Kapitel ?“ – bitte die Verweise anpassen.“). Auch beim Entfernen eines einzelnen
  Abschnitts sagt sie, was verloren geht: bei einem eigenen Kapitel „Der Text des Abschnitts geht
  dabei verloren und lässt sich nicht zurückholen.“, bei einem eigenen Abschnitt *Ansprechpartner*
  (auch) die Auswahl der Funktionen („Die Auswahl der Funktionen geht dabei verloren und lässt sich
  nicht zurückholen.“), bei einem der Vorlage, das von ihr abweicht (Titel, Text, Gliederung,
  Funktionen, Personen, benannte
  Zeilen), dass nur der Inhalt der Vorlage zurückkommt. Danach geht der Tastaturfokus an den
  nächsten Abschnitt. **Aus der Vorlage einfügen …** (im Kopf der Karte,
  solange ein Abschnitt der Vorlage fehlt) holt einen entfernten Abschnitt der mitgelieferten
  Vorlage an seiner Stelle zurück und führt dorthin – mit ihrem Schlüssel, Verweise auf ihn gelten
  damit wieder; ein Kapitel kommt mit seinen fehlenden Unterkapiteln, ein Unterkapitel in sein
  Kapitel (fehlt es, mit ihm). In früheren Fassungen blieben Unterkapitel beim Verschieben und
  Entfernen zurück und stehen seitdem unter einem anderen Kapitel. Ein solches Pflichtenheft bleibt,
  wie es ist; in Ordnung bringt man es, indem man das Kapitel *Ansprechpartner* entfernt und aus der
  Vorlage wieder einfügt: Es nimmt die zurückgebliebenen Unterkapitel mit ihrem Inhalt wieder auf,
  auch selbst angelegte Abschnitte *Ansprechpartner*, die zwischen oder hinter denen der Vorlage
  stehen. Was noch in ihm steht, kommt mit dem Inhalt der Vorlage zurück – die Rückfrage nennt,
  wessen eigener Inhalt dabei verloren ginge. Stehen die Unterkapitel nach mehrmaligem Verschieben
  in verschiedenen Kapiteln oder blieb ein selbst angelegter Abschnitt allein unter einem fremden
  Kapitel, holt man die übrigen mit ihren Pfeilen zurück;
  **Text der Vorlage wiederherstellen** (im geöffneten Abschnitt, solange sein Text von dem der
  Vorlage abweicht) setzt den Text nach Rückfrage auf den der Vorlage zurück, Titel, Gliederung und
  Funktionen bleiben. Absätze trennt eine
  Leerzeile, `**fett**` setzt Fettschrift. Ein Abschnitt **Ansprechpartner** nennt Funktionen (in
  allen Gewerken, Auswahl aus den Funktionen des Projekts, gegliedert nach ihrer Art; besetzte
  Funktionen nennen ihre Personen, im Projekt nicht besetzte sind gestrichelt); die Tabelle „Gewerk | Zuständig“ zeigt
  je Funktion die Personen, die sie ausfüllen – mit Name, Firma, OE, Anschrift, Telefon, Mobil und
  E-Mail. Füllen dieselben Personen mehrere Funktionen aus, stehen sie in einer Zeile
  („Konstruktiver Ingenieurbau / Verkehrsanlagen“); jede Zeile lässt sich abweichend benennen.
  Funktionen, die in keinem Gewerk eine Person ausfüllt, nennt ein Hinweis. Der Abschnitt **Planlaufmanagement** zeigt die
  angemeldete Person und dazu gewählte Kontakte (etwa die Vertretung) nebeneinander. Unter den
  Kapiteln stehen die **Bezeichnungen der Gewerke** (etwa KIB → „Konstruktiver Ingenieurbau“).
* **Planläufe und Ablaufdiagramme** – alle Workflows des Projekts und die projektübergreifenden mit
  einem Haken: gewählte oben mit Titel der Anlage und Reihenfolge, die übrigen darunter (Klick
  nimmt sie auf); je Workflow „Projektvariante“ bzw. „projektübergreifend“, „im Projekt verwendet“
  und die Zahl der Schritte. Dazu der Hinweis unter jedem Ablaufdiagramm. Das **Ablaufdiagramm**
  entsteht aus dem Workflow: links die Frist je Zeile, in der Mitte die Schritte der
  Projektbeteiligten („Funktion: Schritt“), rechts im blauen Band die des Planlaufmanagements,
  parallele Blöcke mit ihren Zweigen nebeneinander, Entscheidungen mit den Antworten an den
  Pfeilen, Abweichungen (etwa „Rückmeldung an Planer“) und Rücksprünge gestrichelt daneben, unten
  „Gesamtdauer … AT“ im Standardverlauf und eine Legende. Jedes Diagramm steht samt Kopf und
  Hinweis auf einer Seite **A3 quer** (immer, das übrige Pflichtenheft bleibt A4); lange Workflows
  werden kleiner, nicht höher. Auf der folgenden Seite (A4 quer, „… – Schritte und Fristen“) steht
  die **Tabelle der Schritte** wie im Druck eines Workflows (*Nr.*, *Bezeichnung*, *Funktion*,
  *Frist* in Arbeitstagen, *Nachweis*, *E-Mail-Regeln*, *Hinweis zum Schritt*; auch hier steht
  *Abweichungen* nie allein am Seitenende, `schrittTabelle` in `domain/workflowDruck.ts`).
* **Plancodierung** – das Schema der Plancodierung (Anlage „Plancodierung“): oben der **Aufbau
  des Codes** als Kette – je Kategorie ein farbiges Glied mit ihrem Beispiel, Nummer und Name,
  „_“ dazwischen (fest: „Stellen stets mit „_“ getrennt“), „.pdf“ am Ende, zuletzt **+ Kategorie**. Ein Klick wählt die Kategorie; darunter
  steht sie in einer grauen Kachel: Name, Beispiel, die Regel der Stelle, nach links/rechts,
  Entfernen (mit Rückfrage, wenn sie Einträge hat), daneben der **Katalog** als Liste – Code und
  Bezeichnung je Zeile, Gruppenüberschriften als abgesetzte Zeilen, **+ Eintrag** und **+ Gruppe**;
  Enter legt darunter einen Eintrag an, ↑/↓ wechseln die Zeile, aus Excel kopierte Zeilen lassen
  sich einfügen, ab 15 Einträgen gibt es eine Suche. **Als Text** zeigt den Katalog als Zeilen
  „Code Tab Bezeichnung“ (auch „Code – Bezeichnung“; „# Überschrift“ gliedert) – so wird er auch
  gespeichert. Zuletzt der Hinweis. Eingaben speichert der Editor nach einer kurzen Pause.
  Mitgeliefert sind die acht Kategorien des
  Muster-Pflichtenhefts (Projekt, Planungsphase, Planersteller, Planungsfachbereich,
  Planungsobjekt, Planart, laufende Nummer, Index) mit ihren Katalogen; die Kategorie „Projekt“
  füllt ein neues Pflichtenheft mit dem Code des Projekts aus dem Assistenten (wie ihn der
  Anwender eingetragen hat) samt Station bzw. bei Fahrweg Projektname. Ohne Code bleibt sie leer – in der Kette und in der Druckfassung steht dort „…“;
  auch das leere Feld „Beispiel“ zeigt dort keinen fremden Code, sondern nur „Code“
  (`istProjektKategorie`). Planverzeichnisse führt der Katalog „Planart“ als „PLV“; vorhandene
  Pflichtenhefte stellt Fassung 20 einmal von „PV“ um (nur diesen Eintrag – Codierungen
  vorhandener Pläne bleiben). Die Planliste prüft die Plancodierungen ihrer Einträge nicht gegen das
  Schema – sie zeigt sein Beispiel nur als Platzhalter im Feld der Codierung. In der Druckfassung
  steht der Katalog als Tabelle mit einer Spalte je Kategorie; lange Kataloge laufen zweispaltig,
  die Schrift wird nur so weit kleiner wie nötig.
* **Ausgaben und Änderungsindex** – **Als PDF ausgeben** vermerkt jede Ausgabe. Die erste gilt als
  Aufstellung (Dialog „Pflichtenheft ausgeben“). Danach vergleicht KaPlan den Inhalt mit dem Stand
  der letzten Ausgabe – Deckblatt, Titel und Text jedes Kapitels mit eingesetzten Platzhaltern, jede
  Zeile der Ansprechpartner, jeder Workflow, jede Kategorie der Plancodierung; Unterschriften,
  Kapitelnummern und die Nummern der Anlagen und der Kapitelverweise im Text zählen nicht (kommt
  ein Kapitel hinzu, rücken Anlagen und Verweise nach, ohne dass die Kapitel, die sie nennen, als
  geändert gelten – ein eingefügtes, verschobenes oder entferntes Kapitel steht nur selbst im
  Änderungsindex, ein entferntes auch ohne eigene Zeilen für seine Unterkapitel und
  Ansprechpartner: „Kap. 5 · Kapitel „Ansprechpartner“ entfallen“. Steht eines seiner Unterkapitel
  jetzt in einem anderen Kapitel, sind die entfallenen dagegen einzeln genannt; ein Stand aus einer
  früheren Fassung wird mit den damaligen Kapitel- und Anlagennummern verglichen,
  `offeneAenderungen`). Die **Reihenfolge** zählt: Ein Kapitel, ein Workflow der Anlage oder eine
  Kategorie der Plancodierung an anderer Stelle schlägt „Kapitel „…“ verschoben“, „Planlauf „…“
  verschoben“ bzw. „Plancodierung: … verschoben“ vor – eingefügte oder
  entfallene Einträge verschieben die übrigen nicht; ein bloßer Wechsel zwischen Kapitel und
  Unterkapitel zählt nicht. Seit Fassung 20 gehört zu jedem Workflow auch die Tabelle der Schritte –
  nach dem Umstieg schlägt die nächste Ausgabe deshalb jeden Workflow einmal als geändert vor. Der
  Dialog der Ausgabe zeigt oben die Liste *Vor der Ausgabe prüfen*; eine Zeile schließt ihn und
  springt an die Stelle. KaPlan schlägt im
  Dialog „Änderungen vermerken“ die Einträge vor, etwa „Anl. 11.1.2 · Planlauf „…“ geändert“
  (änderbar, abwählbar; das Feld wächst mit dem Satz). Einträge zu **Ansprechpartnern** nennen
  Abschnitt, Gewerk bzw. Funktion und die Personen, die heute dort stehen, mit Firma: „Kap. 5.3 ·
  Bauvorlageberechtigte (BVB), Verkehrsanlagen: Ida Falk (Ingenieurbüro Falk) eingetragen“, löst sie
  jemanden ab „…: jetzt Ida Falk (Ingenieurbüro Falk), bisher Lena Roth“, sonst „…: Angaben
  aktualisiert – …“ und „…: entfallen“. Eine Ausgabe hält keine Personen fest, nur die Bezeichnungen
  der Zeilen und Prüfsummen: Wer bisher dort stand, erkennt KaPlan an der Prüfsumme, solange diese
  Person unverändert im Projekt steht. Ist sie gelöscht oder wurden ihre Angaben geändert, oder
  könnte es dieselbe Person sein (gleiche E-Mail oder gleicher Name), bleibt es bei „Angaben
  aktualisiert“ – dahinter steht dann eine andere Person oder andere Kontaktdaten.
  Im Abschnitt *Planlaufmanagement* ist die Bezeichnung der Name selbst („…: Lena Roth entfallen“).
  Gibt eine Person eines ihrer Gewerke ab, die sich eine Zeile teilen, oder übernimmt sie eines dazu,
  steht nur dieses Gewerk im Vorschlag (`ansprechpartnerAenderungen`). Unter einem Eintrag, der nur
  „Text geändert“ sagt, bittet der Dialog: „Bitte kurz nennen, was sich geändert hat – der Empfänger
  sieht nur diesen Satz.“ **Vermerken und ausgeben** hält die Ausgabe fest und druckt; abgewählte Änderungen
  gelten damit als ausgegeben und werden nicht wieder vorgeschlagen. Nach der ersten braucht eine
  neue Ausgabe **mindestens einen Eintrag** im Änderungsindex: Sind alle abgewählt, ist der
  Hauptknopf gesperrt, und darunter steht „Wählen Sie für eine neue Ausgabe mindestens eine
  Änderung – oder drucken Sie einen Vorabzug.“ **Als Vorabzug drucken**
  (bei der ersten Ausgabe wie bei jeder weiteren) druckt nur: Nichts wird vermerkt, das Deckblatt
  trägt „Vorabzug vom … – nicht ausgegeben, Änderungen nicht vermerkt“, der Fuß jeder Seite
  „Vorabzug vom … – nicht ausgegeben“; sind im Dialog Einträge angepasst, bleibt er danach offen. Ohne Änderung seit der letzten Ausgabe druckt KaPlan sofort
  die bisherige Ausgabe – Deckblatt und Seitenfuß unverändert, vermerkt wird nichts. Die Karte zeigt, was sich seit der letzten
  Ausgabe geändert hat, und je Ausgabe Datum, Person und Einträge (Text änderbar, Eintrag
  entfernbar). **Letzte Ausgabe zurücknehmen** (Rückfrage „Letzte Ausgabe zurücknehmen?“, Meldung
  „Ausgabe zurückgenommen.“) behebt einen abgebrochenen Druck oder einen Fehlklick: Die jüngste
  Ausgabe entfällt samt ihren Einträgen, Zählung der Ausgaben, „Zuletzt geändert“ und
  Änderungsindex sind wie vorher, und ihre Änderungen schlägt die nächste Ausgabe wieder vor. Dafür
  merkt sich die jüngste Ausgabe den Stand davor (`standVorher`); zurücknehmen lässt sich deshalb
  nur die letzte und nur eine, die mit Fassung 20 oder später vermerkt wurde – sonst fehlt der
  Knopf. Ein Vorabzug vermerkt nichts und braucht kein Zurücknehmen. Die Reihenfolge „erst
  drucken, dann vermerken“ gibt es nicht – der Browser meldet nicht, ob gedruckt wurde.
* **Pflichtenheft löschen** – ganz unten, mit Rückfrage („Pflichtenheft löschen?“), die nennt, was
  verloren geht („… und seiner einen Ausgabe (Aufstellung vom …) gelöscht.“ bzw. „… allen …
  Ausgaben und dem Änderungsindex gelöscht – zuletzt ausgegeben am ….“): Entfernt das
  Pflichtenheft mit Texten, Plancodierung, Ausgaben und Änderungsindex; G-Nummer und Stammdaten
  bleiben am Projekt. Danach steht wieder „Noch kein Pflichtenheft“ mit **Pflichtenheft
  erstellen**.

Die **Druckfassung** hat eine eigene, helle Gestaltung: Deckblatt, Inhaltsverzeichnis (Kapitel und
Anlagen, je Workflow der Titel) und die
Kapitel im Hochformat mit „Seite x von y“ (in der Schrift des Dokuments), die Ablaufdiagramme
auf A3 quer, die Tabellen der Schritte und die Plancodierung auf A4 quer, zuletzt der
Änderungsindex mit den Spalten *Ausgabe*, *Kapitel / Anlage*, *Änderung* und *Datum* (die Einträge
aller Ausgaben nach der ersten, jüngste Ausgabe zuerst, innerhalb einer Ausgabe in der Reihenfolge
des Dokuments). In Inhalts- und Anlagenverzeichnis führt ein Klick auf eine Zeile zum Kapitel bzw.
zur Anlage – in der PDF wie in der Vorschau; Seitenzahlen nennen sie nicht. Läuft eine Tabelle der
Ansprechpartner oder der Änderungsindex über mehrere Seiten, wiederholt sich der Tabellenkopf; allein
am Seitenende steht er nie. Ab der ersten Ausgabe nennen das Deckblatt und der Fuß jeder Seite (links, außer
auf dem Deckblatt) die Ausgabe – „Ausgabe 2 vom 30.11.2026“ (`ausgabeText`); ein Vorabzug trägt
stattdessen seinen Vermerk. Oben rechts steht auf jeder Seite, auch auf dem Deckblatt, das
Logo von Mailänder Consult (dasselbe wie im Kopf der Protokolle der Projektsteuerung). Als
Dateinamen schlägt der Druckdialog „Pflichtenheft_<Projektname>_Ausgabe_<Nummer>“ vor (Leerzeichen
als „_“; die Nummer der gedruckten Ausgabe, auch wenn sie unverändert noch einmal gedruckt wird), beim
Vorabzug „Pflichtenheft_<Projektname>_Vorabzug“. Der Kopf der Anlagen nennt das Projekt, bei Fahrweg darunter den Streckenabschnitt; die
Station steht bei Personenbahnhöfen in der Regel schon im Projektnamen (auch im Titel der
Plancodierung: „Plancodierungsschema für das Projekt …“). Den Wechsel zwischen Hoch- und Querformat setzen benannte Druckseiten
(CSS `page`) – Microsoft Edge und Google Chrome drucken so; kann ein Browser es nicht
(`querformatImDruck` in `src/shared/print.ts`), weist der Reiter darauf hin. Die Vorschau zeigt
dasselbe Dokument mit einem Blatt je Abschnitt, die Anlagen im Querformat als Querblatt (die
A3-Seiten der Ablaufdiagramme verkleinert auf die Breite eines A4-Querblatts); in einem
schmalen Fenster verkleinert sie die Blätter.

### Projekteinstellungen
**Projektdaten** (Projektnummer, G-Nummer, Beschreibung) und **Stammdaten** (siehe
[Projekte](#projekte)), die Karte **Fristenrechnung** (Grundlage der Soll-Termine und der Ampel:
Fristen zählen stets in Arbeitstagen – Mo–Fr ohne Feiertage und freie Tage –, *Vorlaufzeit
„Demnächst fällig“ (Arbeitstage)* – „Ein anstehender Schritt gilt als „demnächst fällig“, sobald bis
zu seinem Soll höchstens so viele Arbeitstage bleiben.“; ganze Tage, höchstens 99, ein geleertes Feld
gilt beim Verlassen als 0 – und *Feiertage und freie Tage*, siehe unten), die Karte
**E-Mails** mit Absendername und Absender-E-Mail für die Bausteine *Absender* und *Absender-E-Mail*
eigener Vorlagen (`{{absender}}`, `{{absender.email}}`; die mitgelieferten verwenden sie nicht, die Signatur hängt Outlook an). Bleibt ein
Feld leer, gilt die Angabe unter *Angemeldet als* – sie steht dann im Feld; gibt es auch dort keine (der
Vorgabename „Max Mustermann“ zählt nicht), steht „[Absender fehlt]“ bzw. „[Absender-E-Mail fehlt]“ in der
E-Mail, und die E-Mail-Dialoge weisen darauf hin. Dazu kommt – wie im
Reiter *Planläufe* – der **Export**. Unten stehen die Karten **Projekt archivieren** (mit **Archivieren**;
sie steht nur, wenn es etwas zu archivieren gibt – das Projekt also nicht schon archiviert und dem
Projektregister bekannt ist, siehe [Gemeinsame Projekte](#gemeinsame-projekte)) und
**Projekt löschen** („Entfernt Pläne, Funktionen und Planläufe dauerhaft“; danach erscheint die
Projektliste). Eine Wahl zwischen Arbeits- und
Kalendertagen gibt es seit Fassung 20 nicht mehr: Projekte, die bis dahin in Kalendertagen
rechneten, stellt KaPlan beim ersten Laden auf Arbeitstage um – die Soll-Termine offener Schritte
laufender Planläufe werden neu gerechnet, erledigte behalten ihr Soll, der Basisplan bleibt (den
Unterschied zeigt der Terminnachweis); eine Hinweisleiste oder eine Zeile im Änderungsprotokoll
erscheint dazu nicht. Die
**E-Mail-Texte** (Betreff und Text) werden projektübergreifend unter
**Einstellungen › Vorlagen** in der Seitenleiste gepflegt; dort liegen auch die Excel-Vorlagen für die Importe.

**Feiertage und freie Tage.** Fristen zählen in Arbeitstagen, dafür braucht es die Feiertage – sonst zählen sie
als Arbeitstage, und die Soll-Termine fallen zu früh. Es gelten immer die **gesetzlichen Feiertage
Baden-Württembergs** (Neujahr, Heilige Drei Könige, Karfreitag, Ostermontag, Tag der Arbeit,
Christi Himmelfahrt, Pfingstmontag, Fronleichnam, Tag der Deutschen Einheit, Allerheiligen, 1. und
2. Weihnachtsfeiertag; die beweglichen nach der Osterformel). Die Liste steht je Jahr, Feiertage mit
Namen („06.01. Heilige Drei Könige“), eingetragene Zeiträume zusammengefasst und blau („23.12.2026 –
08.01.2027 frei (10 Tage)“, mit Bezeichnung „14.12.2026 – 18.12.2026 frei: Sperrpause (5 Tage)“);
jeder Eintrag lässt sich mit dem Kreuz entfernen, ein Zeitraum als
Ganzes (die Feiertage darin bleiben). Verschiebt das einen offenen Schritt, fragt KaPlan vorher
(**Zeitraum entfernen?**, **Feiertag entfernen?** bzw. **Freien Tag entfernen?**): Der Dialog nennt
den Eintrag und zeigt wie beim Eintragen, **was sich verschiebt** – mit **Entfernen** oder
**Abbrechen**; bei einem Feiertag steht dabei „Der Tag zählt danach als Arbeitstag.“ Die Kurzmeldung
danach sagt, wie viele Schritte es betrifft („Zeitraum entfernt – 55 offene Schritte haben ein neues
Soll.“). Verschiebt sich nichts – etwa bei einem vergangenen Tag –, wird der Eintrag sofort entfernt.
Per Tastatur geht der Fokus danach an das nächste Kreuz, beim Abbrechen zurück an dasselbe. Lange
Bezeichnungen brechen in der Liste um, das Kreuz bleibt auch schmal erreichbar.
* **Feiertage übernehmen …** – Dialog mit den Jahren (laufendes bis drittes folgendes, vorgewählt
  das laufende und das nächste); er zeigt jeden Feiertag mit Wochentag und Stand („wird ergänzt“,
  „schon eingetragen“, „Samstag – zählt ohnehin nicht“) und darunter **Was sich verschiebt**: die
  offenen Schritte laufender Planläufe des Projekts, die damit ein anderes Soll bekommen (bisher →
  neu); erledigte Schritte behalten ihr Soll. Im Terminnachweis steht der Unterschied zum Basisplan
  als „Kalender geändert“: Zusätzliche freie Tage zählen zum Auftraggeber, entfallene als Zeitgewinn
  (siehe [Terminnachweis](#terminnachweis)); „Basis neu festlegen …“ braucht es dafür nicht.
  Übernehmen ist eine Änderung mit einer Zeile im Protokoll jedes laufenden Planlaufs.
* **Zeitraum hinzufügen …** – „Von“ und „Bis“ (für einen Tag „Bis“ leer lassen), etwa für eine
  Sperrpause, und eine freiwillige **Bezeichnung** (höchstens 80 Zeichen); eingetragen werden die
  Tage von Montag bis Freitag, mit derselben Vorschau. Die Bezeichnung steht in der Liste hinter
  „frei:“ (Zeiträume, die aneinanderstoßen, nennen beide, mit „ · “ verbunden) und entfällt mit
  dem letzten ihrer Tage. Sind es mehr als 30 Arbeitstage, fragt **Langen Zeitraum eintragen?**
  nach („Stimmen „Von“ und „Bis“, auch das Jahr?“ – **Eintragen** oder **Zurück**), gegen einen
  Tippfehler im Jahr. Ob ein solcher Zeitraum die Fristen tatsächlich verlängert, entscheidet, wer
  ihn einträgt – KaPlan trägt nichts von selbst ein.
* Ein **neues Projekt** (*Neues Projekt*, *Übernehmen in Planlaufmanagement*) und die Demodaten
  beginnen mit den Feiertagen des laufenden und der zwei folgenden Jahre. Vorhandene Projekte
  ändert KaPlan nicht still – das verschöbe laufende Planläufe. Fehlt einem Projekt für das
  laufende oder nächste Jahr jeder Feiertag, weist ein Hinweis in den
  Projekteinstellungen und oben im Reiter *Planläufe* darauf hin („Für 2026 und 2027 sind keine
  Feiertage eingetragen – …“, mit *Feiertage übernehmen …*).
* Gespeichert werden die Tage im vorhandenen Feld der Projekteinstellungen (`settings.feiertage`),
  nur Montag bis Freitag; einen Zeitraum als Datensatz gibt es nicht – er entsteht in der Anzeige
  aus aufeinanderfolgenden Tagen. Seine Bezeichnung steht am ersten Tag in
  `settings.freieTageNamen` (Tag → Bezeichnung). Sicherung und Abgleich führen beide Felder als
  Teil der Einstellungen.
Im Editor erscheinen Platzhalter als farbige **Bausteine** mit verständlicher Beschriftung
(„Anrede“, „Plannummer“, „Soll-Termin“, „SharePoint Eingang“ …) statt als `{{schluessel}}`;
gespeichert wird weiterhin der Text mit `{{schluessel}}`. Farbige Knöpfe unter
„Platzhalter einfügen“ – je Gruppe eine Farbe: Empfänger blau, Projekt und Plan grün, Termine orange, Versand
lila, Sonstiges grau – fügen einen Baustein an der Schreibmarke des zuletzt bearbeiteten Felds
(Betreff oder Text) ein; der Tooltip nennt Beschreibung und Beispielwert. Ein Klick auf einen
Baustein setzt die Schreibmarke daneben – vor ihn oder hinter ihn, je nach angeklickter Hälfte. Ein
Baustein lässt sich nur als Ganzes löschen (Rücktaste/Entf), Eingefügtes kommt als reiner Text an (darin enthaltene
`{{…}}` werden zu Bausteinen), unbekannte Platzhalter erscheinen grau als „unbekannt: …“. Die
Bausteine „Auslöser: Schritt“, „Auslöser: Antwort“, „Auslöser: Person“ und „Auslöser: Datum“ nennen
die Entscheidung, über die der Planlauf an den Schritt kam – die nächste erledigte Entscheidung
rückwärts im Verlauf, für „Rückmeldung an Planer“ nach „Fachprüfung: Nein“ also die Fachprüfung, ihre
Antwort, die Person, die sie bearbeitet hat (ohne Person die Funktion), und ihr Ist-Datum. Kommen
mehrere in Frage – nach dem parallelen Prüfblock etwa Fachprüfung und Prüfstatik –, zählt die, deren
Antwort zu dem Schritt führt: Lehnt die Prüfstatik ab und erledigt die Fachprüfung danach mit „Ja“,
nennt die E-Mail die Prüfstatik. Ohne
solche Entscheidung steht „[Auslöser fehlt]“ im Text, und der E-Mail-Dialog weist darauf hin.

Projektnummer und Plancodierung sind freiwillig. Fehlt eine, entfällt beim Vorbereiten der E-Mail mit
dem leeren Platzhalter auch, was nur um ihn herum stand: die Klammer („[2026-014] “, „ (2026-014)“)
und der Gedankenstrich zwischen Plannummer und Plantitel. Nennt der **Betreff** den Plan nur mit der
Nummer, steht dort ersatzweise der Titel („Erinnerung: Eingang PLM – Planverzeichnis Überbau (fällig
08.12.2026)“). In einer Klammer mit mehreren Platzhaltern entfallen nur die leeren. Das gilt auch für
selbst geschriebene Vorlagen; anderer Text um einen leeren Platzhalter („Plan-Nr.: “) bleibt stehen.

Neben dem Editor zeigt eine Vorschau Betreff und Text mit Beispielwerten (Links anklickbar,
„ORDNERNAME EINFÜGEN“ rot und fett; als Absender die Person unter *Angemeldet als*, wie in einem Projekt
ohne eigenen Absender); auf schmalen Bildschirmen wechselt man zwischen
„Bearbeiten“ und „Vorschau“. Die
Vorlagenliste zeigt je Vorlage nur den Namen und den Anlass als farbiges Abzeichen – ohne Anriss
von Betreff und Text. Was der **Anlass** bewirkt, sagt das Feld im Editor: „Vorgewählt wird die oberste
passende Vorlage; beim Erinnern mehrerer Schritte stehen nur Erinnerungen und Mahnungen zur Wahl.“ Eine
neue Vorlage steht am Ende der Liste.

Die mitgelieferten Vorlagen („Freundliche Erinnerung“, „Mahnung bei Fristüberschreitung“, „Freigabe
erteilt“, „Versand / Übergabe“, „Rückmeldung mit Prüfvermerken“, „Sammelerinnerung“,
„Sammelmahnung“) und eine neue
Vorlage enden **ohne Grußformel und ohne Absender** – Outlook hängt die Signatur selbst an. Ein
vorhandener Bestand wird beim Laden (Datenfassung 20) nur umgestellt, soweit der Text einer Vorlage
noch genau dem bisher mitgelieferten entspricht; selbst angelegte oder geänderte Vorlagen bleiben,
wie sie sind. Die **Sammelmahnung** (Anlass *Mahnung (überfällig)*, siehe *Fristen & Erinnerungen*)
erhält ein vorhandener Bestand beim Laden mit Datenfassung 23 – am Ende der Liste, nur wenn sie
fehlt und nicht gelöscht wurde; die vorhandenen Vorlagen, auch eine eigene gleichen Namens, und
die E-Mail-Regeln der Workflows bleiben unverändert.

**Löschen** fragt „Vorlage löschen?“ und nennt dabei die Workflows, Projektvarianten (mit Projekt)
und laufenden Planläufe (je Projekt, die ersten fünf mit Namen), deren E-Mail-Regeln die Vorlage
fest gewählt haben („Fest gewählt ist sie in den E-Mail-Regeln von: …“) – diese Regeln wählen danach
die zur Lage passende Vorlage, und die Ablaufprüfung im Workflow-Editor meldet sie (siehe
*Workflow-Editor*). Ist sie die letzte Vorlage mit dem Baustein *Versandliste*, nennt die
Rückfrage auch das: „Sie ist die einzige Vorlage für die Versandmail: „Versandmail …“ und „E-Mail
senden“ nach einem Versandschritt nehmen danach eine andere Vorlage – ohne die Liste der
Unterlagen nach Planpaketen.“ Eine gelöschte **mitgelieferte** Vorlage holt **Mitgelieferte Vorlage
wiederherstellen** über der Liste zurück (Menü „Gelöschte mitgelieferte Vorlagen“; Kurzmeldung
„Vorlage „…“ wiederhergestellt.“) – der Knopf steht nur, solange eine fehlt.

## Baubetriebsplanung

Erster Entwurf nach dem Lastenheft „Laufender Baubetrieb – Ideensammler für einen groben Monitor“
der Anwender. Offene fachliche Fragen und die Annahmen des Entwurfs stehen in
[`docs/BAUBETRIEB_RUECKFRAGEN.md`](docs/BAUBETRIEB_RUECKFRAGEN.md).

### Projekt
Im Lastenheft „Projekthülle“; wird bei der MIC-Beauftragung angelegt: Bezeichnung,
**Projektnummer** (Beispiel im Feld: K1234), **G-Nummer** (Beispiel: G.123456789), Inbetriebnahme,
**betroffene Fahrplanjahre** und Bemerkung. Die Maske hat die
Bezeichnung über die ganze Breite, darunter Projektnummer, G-Nummer und Inbetriebnahme in drei
Spalten, dann die Gruppe **Fahrplanjahre und erste Anmeldung** und die Bemerkung (schmal alles
untereinander). Die Fahrplanjahre wählt man als **Zeitraum „von … bis …“**; ab zwei Jahren zeigt
eine Leiste die Jahre des Zeitraums, ein Klick nimmt ein Jahr aus (durchgestrichen) bzw. wieder
auf. Darunter stehen die Zahl der Fahrplanjahre und ihr Zeitraum, etwa „3 Fahrplanjahre:
13.12.2026 – 14.12.2030 (ohne 2029)“; ohne Änderung an „von“ oder „bis“ bleiben ausgenommene
Jahre ausgenommen. Neben den Fahrplanjahren zeigt die Maske die **erste Anmeldung**: Phase und Frist
ergeben sich allein aus dem ersten betroffenen Fahrplanjahr – der nächste noch offene Termin laut
Richtlinie ab heute, in der Folge SKM, MKM, KM N-2, KM N-1 und unterjährig (für 2030 etwa am
25.11.2026 „MKM bis 17.02.2027“). Eine eigene **Prozessphase am Projekt gibt es nicht mehr** – sie
war irreführend, weil ein Projekt Anmeldungen in mehreren Phasen hat. Projektleiter,
Hauptbearbeiter MIC, erster Anmeldetermin (ca.) und Status der Betreuung führt ein Projekt
ebenfalls nicht mehr (siehe „Daten“); ein abgeschlossenes
Projekt wird archiviert. Bezeichnung, Projektnummer und G-Nummer
werden ohne Leerzeichen am Rand gespeichert – die Projektnummer verknüpft das Projekt mit den
anderen Bereichen, der G-Nummer ordnet der Import aus BBPNeo die Anmeldungen zu; die G-Nummer
teilt die Baubetriebsplanung mit dem Planlaufmanagement. Wird ein Projekt
aus einem anderen Bereich übernommen („Übernehmen in Baubetriebsplanung“ unter der Projektliste),
öffnet sich dieselbe Maske, vorausgefüllt mit dem Bekannten (siehe
[Gemeinsame Projekte](#gemeinsame-projekte)). Mit ★ markierte Projekte erscheinen in Übersicht und Seitenleiste. Oben rechts im
Projekt stehen **Excel**, **Bearbeiten**, **Archivieren** (siehe
[Gemeinsame Projekte](#gemeinsame-projekte)) und **Löschen**.

**Erstanmeldung ausstehend:** Solange ein Projekt keine Anmeldung hat (Anmeldeleichen zählen
nicht), steht zwischen den Projektangaben und den Anmeldungen der Hinweis
„Erstanmeldung ausstehend“ mit der Phase und Terminfrist der ersten Anmeldung (abgeleitet aus dem
ersten betroffenen Fahrplanjahr, siehe oben); ohne Fahrplanjahre gibt es noch keine Frist. Ist für
das Fahrplanjahr kein Termin mehr offen, gilt der unterjährige – dann ist die Erstanmeldung überfällig.
Dieselbe Frist erscheint als eigene Zeile unter **Termine & Nachhaken**
und in den anstehenden Terminfristen der **Übersicht** und zählt bei „überfällig“ mit.

**Anmeldebedarf:** Aus den betroffenen Fahrplanjahren berechnet die Anwendung je Jahr die Fristen
für SKM, MKM, KM N-2 und KM N-1 und ob dafür schon ein Eintrag besteht (ein Eintrag einer späteren
Phase deckt frühere ab, ein Eintrag im KM oder KKM beide KM-Fristen; Anmeldeleichen zählen nicht).
Was in die Vorschau fällt (Vorgabe 180 Tage), steht unter „Anmeldebedarf aus den Projekten“ in
Übersicht und Terminen. Die eigene Karte im Projekt ist entfallen.

### Anmeldung
Je Anmeldung eine Zeile im Projekt: Anmelde-ID (in Workflows mit ganzem Fahrplanjahr Begriff bzw.
tVE-Nr, weil es in SKM und MKM noch keine Anmeldungen gibt; im **SKM** führt der
**Vorhabenname**, die tVE-Nr steht darunter – bei älteren SKM-Einträgen übernimmt
„als Vorhabenname übernehmen“ im Dialog den bisherigen Begriff), **Titel** (Ort und Tätigkeit in
Stichworten, in BBPNeo „Titel“), **Mitwirkender BBK** (auch mehrere Namen, durch Komma getrennt),
**Anmelder** (wer die Anmeldung eingereicht hat), **Projektnummer (BBPNeo)** (G-Nummer laut
Anmeldung), in Workflows mit Ril_KM die **KM-Runde** (N-2 = 2. KP, N-1 = 3. KP; leer – Ril_KM wählt
selbst), Maßnahmenart (SKM und MKM für die
Sammeleinträge dieser Phasen, sonst A, B(0), B(S), B, C, Container – dieselbe Art kann in mehreren
Phasen vorkommen, getrennt wird nach Workflow), Workflow und Status, Sperrzeitraum (ganzes
Fahrplanjahr oder tagesscharf – je nach Workflow), Terminfrist, Bemerkungen. Bf/Strecke und
Gewerk/Tätigkeit gibt es nicht mehr (Fassung 10; sie stehen seitdem im Titel). ÄAbst-Nr und AnnexVII-Kennzeichen sind nur in Status der Art „Änderungsabstimmung“
aktiv; endet sie, werden beide im Statusverlauf festgehalten und in der Anmeldung geleert.

Im Projekt stehen die Anmeldungen **je Workflow in einer eigenen Tabelle** (SKM, MKM, KM (n-2 &
n-1), KKM (unterjährig)) mit den Spalten Anmeldung, Sperrzeitraum, Status, **Zuständig**,
Terminfrist und **Sachstand** – dem Datum des letzten Abgleichs bzw. der letzten Änderung: der
jüngste Eintrag im Statusverlauf (Anlage, Statuswechsel, „Nachgehakt“ und andere Vermerke, je mit
ihrem Datum) oder die letzte Änderung der Merkmale („Bearbeiten“, Termin von Hand), was später liegt;
darunter Abstand zu heute und Anlass –, dazu **Status ändern** als Haken (dasselbe Zeichen wie im
Planlaufmanagement, das dort aber stets nach Antwort und Tag fragt): Hat der Status nur einen
möglichen Nachfolger, wählt der Haken ihn direkt; bei mehreren öffnet er ein Menü „Welcher Status
folgt?“ (wie bei parallelen Schritten im Planlauf; zu Menüs siehe „Als App installieren“). In
den Anmeldungstabellen bleibt der Haken rechts stehen, wenn eine Tabelle quer scrollt. Bestätigt wird der Wechsel im Dialog des
Statuswechsels. „Zuständig“ nennt die Rolle des aktuellen Status – MIC, Projektleitung DB oder
BBK, diese mit den Namen der mitwirkenden BBK der Anmeldung. In der zweiten Zeile stehen die Maßnahmenart (wo der Workflow mehrere
führt, KKM), die KM-Runde und der Titel. Jede Anmeldung belegt höchstens zwei Textzeilen; Längeres
wird gekürzt und steht vollständig im Tooltip. Der Status steht hier ohne den Workflow davor, weil
die Tabelle ihn nennt. Workflows ohne Anmeldung zeigen nur ihre Kopfzeile.

Die Seite einer Anmeldung ist wie ein Planlauf aufgebaut: der Weg durch die Workflows, darunter
die Status des aktuellen Workflows in ihrer Reihenfolge – erreichte mit Haken und Datum, der
aktuelle aufgeklappt und an seiner hervorgehobenen Nummer zu erkennen (ein eigenes Kennzeichen
„aktuell“ gibt es nicht), mit Terminfrist, Ampel, ggf. „Zum Nachhaken“ und den möglichen Nachfolgern („Weiter mit“, „Übernahme in neue
Phase“, „Abschluss“ mit „Eintrag löschen“) und wer zuständig ist. Darunter Merkmale und
Statusverlauf. Oben rechts stehen **Bearbeiten**, **Duplizieren** und **Löschen**: Duplizieren legt
direkt hinter dem Original eine Kopie mit aktuellem Stand und Statusverlauf an (Vermerk „Dupliziert
aus …“, die führende Bezeichnung erhält „(Kopie)“, ohne Nummer wird „(Kopie)“ die Nummer) und
öffnet sie.

### Excel-Import
**Excel-Import** – ein eigener Punkt in der Seitenleiste zwischen *Projekte* und *Einstellungen*
(`#/baubetrieb/import`, „Anmeldungen aus BBPNeo und PzE“) – zeigt zwei Kacheln nebeneinander
(schmal untereinander): **Import aus BBPNeo** (Anmeldungen im KM und KKM) und **Import aus PzE**
(Anmeldungen im SKM und MKM). Unter den Kacheln erscheint nach dem Lesen einer Datei ihre Vorschau
(„Vorschau – Import aus BBPNeo“ bzw. „Vorschau – Import aus PzE“). Landet eine Datei in der falschen
Kachel, nennt die Meldung die richtige.

**Import aus BBPNeo** legt Anmeldungen aus dem Export des vorkonfigurierten BBPNeo-Berichts
„Export Anmeldungen (Excel) (OS)“ an bzw. aktualisiert sie – **nur KM und KKM**. Die Spalten erkennt der Import an ihren Überschriften,
weil die Exporte von BBPNeo sie verschieden anordnen; im Export „Anmeldung (OS)“ sind es A
`Anmeldung::ID` (Anmelde-ID), F `Anmeldung::Anmelder`, G `Anmeldung::Fachstatus-ID` (Status im
Workflow), L `Anmeldung::Angemeldete Maßnahmenkategorie`, P/Q `Anmeldung::Bauzeitraum: Beginn`/`Ende`,
AC `Anmeldung::Mitwirkende BBK`, AG `Anmeldung::Projektnummern`, AH `Anmeldung::Prozessphase` und AJ
`Anmeldung::Titel`. Enthält die Datei mehrere solche Blätter, wählt man eines.

* **Je Anmelde-ID eine Anmeldung:** Der Export führt eine Anmeldung in mehreren Zeilen, die sich
  meist nur im Bauzeitraum unterscheiden. KaPlan nimmt den **frühesten Beginn** und das **späteste
  Ende** (ohne Uhrzeit); „Anmeldung-131437“ und „131437“ gelten als dieselbe ID.
* **Übersprungen** werden der Status **„Vorlage“**, andere Prozessphasen als „2. KP“ (KM N-2),
  „3. KP“ (KM N-1) und „KKM“ sowie Zeilen ohne Anmelde-ID.
* **Status zuordnen:** Je Phase (KM, KKM) und Status aus BBPNeo wählt man den Status in KaPlan –
  vorgegeben sind „Anmeldung in Bearbeitung“ → Angemeldet (fristgerecht), „Anmeldung bearbeitet“ →
  Genehmigt, „Anmeldung abgewiesen“ → Abgelehnt, jeweils im Standard-Workflow KM bzw. KKM. Andere
  Status stehen auf „– nicht importieren –“, bis man sie zuordnet. Die Zuordnung merkt sich KaPlan
  für den nächsten Import.
* **Projekte:** Neue Anmeldungen kommen in das Projekt, dessen **G-Nummer** zur Projektnummer
  aus BBPNeo passt (z. B. G.016010101). Ohne Treffer schlägt der Dialog ein neues Projekt mit dieser
  G-Nummer vor (Bezeichnung aus dem Anfang des Titels, änderbar); Anmeldungen ohne Projektnummer
  werden erst importiert, wenn man ihnen ein Projekt wählt. Anmeldungen, die eine Projektnummer
  verbindet, gehören zusammen – nennt eine „G.016010101“ und eine andere „G.016010101,
  G.016267085“, kommen beide in dasselbe Projekt, das alle Nummern trägt. Verbindet eine Zelle zwei
  verschiedene Projekte des Bestands, bleibt es bei der Zuordnung je Zelle.
* **Vorhandene Anmeldungen** derselben Anmelde-ID bleiben in ihrem Projekt und übernehmen alle
  Angaben aus BBPNeo (Maßnahmenart, Sperrzeitraum, Titel, Mitwirkender BBK, Anmelder,
  Projektnummer, KM-Runde); leere Angaben der Datei überschreiben nichts. Ein anderer Status wird
  als Statuswechsel mit dem Tag des Imports und dem Vermerk „Import BBPNeo (Status in BBPNeo: …)“
  gesetzt – auch wenn er kein Nachfolger des bisherigen ist – und lässt sich wie jeder Wechsel
  zurücknehmen. Neue Anmeldungen beginnen im zugeordneten Status („Aus BBPNeo importiert“).
* Unter den beiden Kacheln erscheint nach dem Lesen der Datei die **Vorschau**. Sie zählt, was neu
  angelegt, aktualisiert (davon mit neuem Status), unverändert gelassen und übersprungen wird, und
  nennt je Anmeldung Phase, Sperrzeitraum, Status in BBPNeo und KaPlan sowie das Ergebnis;
  **Verwerfen** und **Importieren** stehen oben und unten. Nach dem Import meldet die Seite das
  Ergebnis (mit **Zu den Projekten**) und ist für die nächste Datei leer.

**Import aus PzE** liest den Export der **„Vorhaben Übersicht“** aus PzE (Spalten Bezeichnung,
Erstellt von, Erstellt am, Anzahl enthaltene tVEn, Enthaltene Fahrplanjahre, Enthaltene Projekte,
Enthaltene Streckennummern – erkannt an den Überschriften; nötig sind Bezeichnung, Fahrplanjahre
und Projekte). PzE kennt keinen Status: Der Import **legt nur an** – Anmeldungen und Projekte – und
ändert vorhandene Anmeldungen nicht.

* **Je Vorhaben und Fahrplanjahr eine Anmeldung:** Aus „2031, 2032“ werden zwei Anmeldungen gleicher
  Bezeichnung, je eine im ganzen Fahrplanjahr. Die **Bezeichnung** ist der Vorhabenname der Anmeldung
  (statt Anmelde-ID oder tVE-Nr), **Erstellt von** wird Anmelder; Anzahl der tVEn und
  Streckennummern stehen in der Bemerkung („PzE: … tVEn (Fahrplanjahre …) · Strecken …“), Ersteller
  und Datum der Erstellung im Verlauf („Aus PzE importiert (erstellt am … von …)“).
* **SKM oder MKM** nach den Stichtagen laut Richtlinie (siehe *Terminfristen*): Maßgebend ist der
  nächste noch offene Stichtag ab heute, an dem das Fahrplanjahr dran ist – der 17.02. (MKM) nimmt
  N+3 und N+4 auf, der 22.07. (SKM) N+5 bis N+9; fällt ein Fahrplanjahr in beide, gilt der frühere.
  Am 26.11.2026 etwa kommt der 17.02.2027 vor dem 22.07.2027: MKM sind 2030 und 2031, SKM 2032
  und später. Am 25.05.2027 kommt der 22.07.2027 zuerst: SKM 2032 und später, MKM nur noch 2031.
  Ist für ein Fahrplanjahr kein Stichtag mehr offen, gehört das Vorhaben ins KM bzw. unterjährig –
  der PzE-Import **überspringt** es („zu spät für SKM und MKM“). In der Vorschau ist der Workflow je
  Anmeldung änderbar; die Anmeldung beginnt in seinem ersten Status (Entwurf).
* **Vorhanden** ist eine Anmeldung, wenn es schon eine mit derselben Bezeichnung (Vorhabenname bzw.
  Begriff im Feld der Nummer) und demselben Fahrplanjahr gibt – sie bleibt, wie sie ist. Ein
  zweiter Import derselben Datei legt also nichts doppelt an.
* **Relevante Ersteller:** In PzE legen auch Externe Vorhaben an. Die Vorschau fragt deshalb, welche
  Ersteller relevant sind – nur deren Vorhaben werden importiert. KaPlan merkt sich die Auswahl für
  den nächsten Import; wer zum ersten Mal auftaucht, ist nicht angehakt (Kennzeichen „neu“).
* **Projekte:** Je Angabe unter „Enthaltene Projekte“ (die ganze Zelle – Projektnamen enthalten selbst
  Kommas) ein Projekt: das beim letzten Import zugeordnete, sonst eines gleichen Namens, sonst ein
  neues (Bezeichnung aus PzE, änderbar; Bemerkung „Beim Import aus PzE angelegt.“; anders als beim Import aus BBPNeo ohne
  Markierung, also nicht in der Seitenleiste). Die Fahrplanjahre der Vorhaben gehen ins
  Projekt – einem vorhandenen ergänzt der Import fehlende. Auch diese Zuordnung merkt sich KaPlan.

### Workflows
Wie im Planlaufmanagement sind die Workflows **anpassbar**. Mitgeliefert wird je Phase ein
Standard-Workflow nach der Statustabelle des Lastenhefts: **SKM**, **MKM**, **KM (n-2 & n-1)**
und **KKM (unterjährig)** – im Lastenheft SKM, PzE, Vorprozess N-x und unterjährige Anmeldung.
Die Statusnummern des Lastenhefts (V0 … Y9) dienten nur der Veranschaulichung; die Status tragen
lesbare Namen („Entwurf“, „Mitwirkung BBK“, „Angemeldet (fristgerecht)“ …) und erscheinen
außerhalb der Projekttabellen mit der Kurzbezeichnung ihres Workflows, z. B. „MKM · Angemeldet“
oder „KKM · Entwurf“.

* Die Seite **Workflows** zeigt die Workflows wie im Planlaufmanagement als **Karten**: Name,
  Kennzeichen (Standard bzw. eigener Workflow), Beschreibung, der Standardverlauf als **Punktkette**
  (Farbe nach Art des Status, am Ende die Übernahme in den nächsten Workflow, dazu die Zahl der
  Abweichungen), Zahl der Status, Abweichungen und Anmeldungen, Sperrzeitraum und Maßnahmenarten;
  dazu **Öffnen** (auch ein Klick auf die Karte), **Duplizieren** und – bei eigenen Workflows ohne
  Anmeldungen – **Löschen**. **Neuer Workflow** legt einen weiteren an.
* Der **Workflow-Editor** ist in Optik und Bedienung der grafische Editor des
  Planlaufmanagements – übernommen ist, was zu Status mit Nachfolgern passt, samt
  **Entscheidungen**; E-Mails und parallele Zweige gibt es hier nicht. Er füllt das Fenster: im Kopf
  der Name, Kennzahlen, **Rückgängig**/**Wiederholen** (Strg+Z/Strg+Y) und **Status hinzufügen** – ein
  Menü mit **Status** und **Entscheidung** (hinter dem gewählten Status, sonst am Ende des
  Standardverlaufs bzw. vor „Genehmigt“); links die
  **Arbeitsfläche**, rechts die Details; im Fuß „Vollständig“ bzw. die Zahl der **Hinweise**,
  **Abbrechen** (mit Rückfrage „Änderungen verwerfen?“) und **Speichern**. Escape schließt zuerst
  das offene Menü bzw. die Details, wenn sie als Blatt oder Schublade über der Fläche liegen, erst
  danach den Editor.
  * **Arbeitsfläche:** Der **Standardverlauf** führt vom Startstatus über den jeweils ersten
    Nachfolger, bis ein Status der Art „Genehmigt“ erreicht ist (Ziel des Workflows), der erste
    Nachfolger in einen anderen Workflow übernimmt, „Eintrag löschen“ ist oder zurückführt
    (Schleife). Daneben stehen die **Abweichungen** – Status, die nur über andere Nachfolger
    erreicht werden, etwa „Abgelehnt“ oder die Anmeldeleiche –, verbunden durch gestrichelte
    Linien (orange: Abweichung, lila: Rücksprung). Übernahmen in andere Workflows und „Eintrag
    löschen“ stehen als Text auf der Karte, Einstiege aus anderen Workflows als Kennzeichen. Jede
    Karte nennt Art, Nummer, Bezeichnung, bei Entscheidungen die Frage (lila Raute), Zuständigkeit,
    Terminfrist, „Nachhaken“ und die Zahl der Anmeldungen. Die **Antworten** einer Entscheidung
    stehen an ihren Übergängen („Ja“ am Standardverlauf, „Nein“ an der Linie zur Abweichung). Das
    **„+“** zwischen zwei Karten fügt dort einen Status ein. Status, zu denen kein Nachfolger führt,
    stehen unter „Nicht erreichbar“.
  * **Entscheidungen** wie im Planlaufmanagement: Ein Status vom Typ **Entscheidung** trägt eine
    **Frage** (etwa „Stimmt die BBK zu?“) und je Nachfolger eine **Antwort** („Ja“ → Zugestimmt,
    „Nein“ → Abgelehnt); die erste Antwort bildet den Standardverlauf. Beim **Status ändern** nennt
    das Menü die Frage und die Antworten („Ja → Zugestimmt“), ebenso die Seite der Anmeldung; der
    Dialog des Statuswechsels und der **Statusverlauf** vermerken die gewählte Antwort. In den
    Standard-Workflows sind „Angemeldet“ („Genehmigt?“), „Mitwirkung BBK“ („Stimmt die BBK zu?“),
    „Zugestimmt“ im KKM („Fristgerecht angemeldet?“) und die Änderungen („Änderung genehmigt?“)
    Entscheidungen.
  * **Statusdetails** (Klick auf eine Karte): Bezeichnung, **Typ** (Status oder Entscheidung, bei
    Entscheidungen die Frage), Art (Entwurf, In Abstimmung, Angemeldet,
    Angemeldet (verspätet), Genehmigt, Abgelehnt, Änderungsabstimmung, Anmeldeleiche),
    **Zuständig** (MIC, BBK, Projektleitung DB oder niemand – in den Standard-Workflows MIC für
    Entwurf, Zugestimmt, Genehmigt und Abgelehnt, die BBK für Mitwirkung, Angemeldet und
    Änderungen), Terminfrist, „Termin dient zum Nachhaken“ (bei der Terminfrist „Nachhak-Termin
    nach Statuswechsel“ immer – der Haken ist dann gesetzt und gesperrt), Bemerkung und unter „Wie geht es
    weiter?“ die **Nachfolger** bzw. bei Entscheidungen die **Antworten** mit „→ Weiter mit“ – der
    erste bildet den Standardverlauf, **Als Standardverlauf** macht einen anderen zum ersten; eine
    leere Antwort verhindert das Speichern; dazu Reihenfolge (der erste Status ist der **Startstatus**),
    **Duplizieren** und **Entfernen** (wer zum entfernten Status führte, führt dann zu dessen erstem
    Nachfolger).
  * **Übersicht** (ohne gewählten Status): Kurzbezeichnung, Beschreibung, Sperrzeitraum (ganzes
    Fahrplanjahr oder tagesscharf), Maßnahmenarten, Kennzahlen, Hinweise und eine Legende.
  * Ein Status, in dem noch Anmeldungen stehen, kann nicht entfallen, und der Sperrzeitraum eines
    Workflows bleibt fest, solange Anmeldungen darin stehen. Auf schmalen Bildschirmen stehen die
    Abweichungen unter dem Standardverlauf, und die Details öffnen sich als Blatt von unten. Eine
    Kopie eines Workflows erhält „(Kopie)“ an Name und Kurzbezeichnung.
* **Nachfolger** sind Status desselben Workflows, Status eines anderen Workflows (**Übernahme in
  eine neue Phase**) oder **Eintrag löschen**. Beim Statuswechsel stehen nur sie zur Wahl – am
  Haken „Status ändern“ in Übersicht, Terminen und Projekt und auf der Seite der Anmeldung.
* **Anmeldeleiche:** Jeder Standard-Workflow endet mit dem Status **Anmeldeleiche** (erreichbar aus
  „Entwurf“ und „Abgelehnt“). Er ist ein gewöhnlicher Status mit Datum im Statusverlauf, wird
  **rot** angezeigt, hat keine Terminfrist und deckt keinen Anmeldebedarf mehr ab. Gelöscht wird
  erst im **nächsten Schritt** mit „Eintrag löschen“ – samt Statusverlauf und ohne Rückweg; bis
  dahin lässt sich der Wechsel in die Anmeldeleiche zurücknehmen. Ältere Bestände erhalten den
  Status beim Laden automatisch (Fassung 5).
* **Neu angelegt** wird immer im ersten Status eines Workflows. Ein Auswahlfeld, nach Phase
  gegliedert, legt Phase und Maßnahmenart zugleich fest (z. B. „KKM · B(S)“); vorbelegt ist
  „KKM · A“.
* **Übernahme in eine neue Phase:** Maßnahmenart, Anmelde-ID, Titel und Sperrzeitraum werden neu
  erfasst. Der Eintrag lässt sich dabei auf mehrere Anmeldungen **aufteilen** – die weiteren
  übernehmen die übrigen Angaben und verweisen auf ihn als Herkunft.
* **Statusverlauf:** Jeder Wechsel mit Datum (frei wählbar), Bearbeitung und Bemerkung; der Text
  des Status wird zum Zeitpunkt des Wechsels festgehalten. Der letzte Wechsel lässt sich
  **zurücknehmen** (der vorherige Stand samt Art, ID, Titel und Sperrzeitraum kehrt zurück), solange es
  den früheren Status noch gibt.

### Terminfristen und Nachhaken
Jeder Status trägt eine Terminfrist: **Frist laut Richtlinie** (Ril_SKM, Ril_MKM, Ril_KM N-2,
Ril_KM, Ril_KKM A oder Ril_KKM – im Lastenheft Ril_skm, Ril_pze, Ril_N-2, Ril_Nx, Ril_A und
Ril_X –, ggf. abzüglich einiger Tage, etwa „Ril_KKM − 14 Tage“), **nächster Stichtag** („Nächster
1.8.“ ab dem Statuswechsel), **Nachhak-Termin** (Tage nach dem Statuswechsel, je Status
einstellbar) oder **keine**; im Workflow-Editor ist die Auswahl nach Phase gegliedert. Die
Richtlinienfristen werden unter **Einstellungen › Fristen** gepflegt, nach Phase gegliedert – je Frist als
Stichtag TT.MM. in den Jahren N − k bis N − m des Fahrplanjahres (bei gleichem Wert ein einziger
Stichtag) oder als Wochen vor Sperrbeginn. **SKM und MKM** folgen der Richtlinie: Der **22.07.**
eines Jahres nimmt im SKM die Fahrplanjahre fünf bis neun Jahre später auf (Stichtag in den Jahren
N−9 bis N−5), der **17.02.** im MKM die drei und vier Jahre späteren (N−4 bis N−3). Es gilt der
nächste noch offene Stichtag – für die Terminfrist einer Anmeldung ab dem Statuswechsel, für
Anmeldebedarf und Erstanmeldung ab heute; sind alle verstrichen, der letzte (der Rechenweg sagt,
welcher). **Die übrigen vorbelegten Werte sind Platzhalter** und als solche gekennzeichnet, bis
sie geändert oder als „Geprüft“ bestätigt werden. **Ril_KM** nimmt die Frist der **KM-Runde**, wenn die Anmeldung sie
kennt (Prozessphase aus BBPNeo oder im Dialog gewählt: 2. KP = N-2, 3. KP = N-1); sonst die
N-2-Frist, solange sie am Tag des Statuswechsels nicht verstrichen ist, danach die N-1-Frist; der
Rechenweg nennt den Grund. **Ril_KKM** richtet sich nach der Maßnahmenart
(Einträge der Art SKM oder MKM rechnen dabei wie A); ihr Stichtag ist ein Mittwoch – die Frist
fällt auf den Mittwoch an oder vor „Sperrbeginn minus Vorlauf“.
Das Fahrplanjahr N reicht vom Sonntag nach dem zweiten Samstag im Dezember N−1 bis zum zweiten
Samstag im Dezember N.

Die Ampel zeigt *Überfällig*, *Fällig* (Vorgabe 14 Tage vorher) und *Im Plan*; Status „zum
Nachhaken“ sind eigens gekennzeichnet – das sind die so gekennzeichneten Status und stets die mit
einem Nachhak-Termin als Terminfrist. **Nachgehakt …** hält das Nachhaken mit Notiz und neuem
Termin fest (im Statusverlauf „… · neuer Termin TT.MM.JJJJ“), **Termin festlegen …** setzt die
Frist im aktuellen Status von Hand; ein geleertes Datum hebt den von Hand gesetzten Termin wieder
auf („Terminfrist wird wieder berechnet.“), ohne solchen Termin verlangt der Dialog ein Datum.

### Ansichten
**Übersicht** (Kennzahlen, anstehende Terminfristen samt ausstehender Erstanmeldungen,
Anmeldebedarf, Projekte mit ihren Anmeldungen je Workflow), **Termine & Nachhaken** (alle Fristen
nach Projekten, je Projekt zuerst eine ausstehende Erstanmeldung, Filter
Überfällig/Fällig/Im Plan/Zum Nachhaken; archivierte Projekte fehlen hier wie im Zähler der
Seitenleiste), **Projekte**, **Excel-Import** (BBPNeo und PzE) und – wie im Planlaufmanagement unter der
aufklappbaren Gruppe **Einstellungen** – **Workflows** und **Fristen** (Fristen laut Richtlinie,
Ampel und Nachhaken; früher die Seite „Einstellungen“, deren Adresse weiter gilt).
**Excel** im Projekt lädt Anmeldungen und Projekt als Arbeitsmappe herunter.

### Daten
Eigener Schlüssel `baubetrieb-planung.data.v1` im `localStorage`, eigene Demodaten,
**Sicherung**/**Einspielen** (JSON mit dem Kennzeichen `"bereich": "baubetrieb"` und dem Archivstand
der Projekte; für Projekte, die auch ein anderer Bereich führt, gilt dasselbe wie im
[Planlaufmanagement](#sicherung-abgleich-und-hinweise); Sicherungen
der anderen Bereiche werden mit Hinweis abgewiesen – „… bitte dort einspielen.“ –, eine
beschädigte Datei mit „Die Sicherung konnte nicht gelesen werden.“) und **Zurücksetzen** (lädt Demodaten und
Standard-Workflows neu). Stände der ersten Entwurfsfassung mit Statusnummern werden beim Laden
übernommen: Die Nummern werden den Status der Standard-Workflows zugeordnet, der bisher
eingestellte Nachhak-Abstand gilt für deren Nachhak-Termine. Ältere Stände übernehmen die
Phasennamen SKM, MKM, KM (n-2 & n-1) und KKM (unterjährig), sofern Name, Kurzbezeichnung bzw.
Beschreibung der Standard-Workflows nicht geändert wurden; die Maßnahmenart PzE wird MKM,
A_Vor_N-2, A_Vor_N-1 und A_unterjahr werden A – aus A_Vor_N-2 und A_Vor_N-1 bleibt die KM-Runde
(N-2 bzw. N-1) an der Anmeldung erhalten, damit die Terminfrist weiter gegen die richtige Runde
rechnet. Aus der bisherigen geplanten Sperrzeit eines
Projekts werden seine betroffenen Fahrplanjahre. Die Status der Standard-Workflows erhalten ihre
vorgegebene Zuständigkeit (Fassung 8). Fassung 9 ergänzt an den Anmeldungen den Anmelder und den
Tag der letzten Änderung der Merkmale (beide leer; gesetzt wird er nur bei einer tatsächlichen
Änderung – „Speichern“ ohne Änderung schließt den Dialog nur, ohne „Anmeldung gespeichert.“, und
lässt den Sachstand stehen). Fassung 10 ersetzt Bf/Strecke und Gewerk/Tätigkeit durch den Titel
(beim Umstellen „Bf/Strecke – Gewerk“), ergänzt Projektnummer (BBPNeo) und KM-Runde (leer, soweit
nicht aus der alten Maßnahmenart übernommen) und die
Statuszuordnung des BBPNeo-Imports (Vorgabe). Fassung 11 führt Entscheidungen an Status ein; die
Status der Standard-Workflows übernehmen die mitgelieferten Entscheidungen, solange ihre Nachfolger
die Antworten noch enthalten. Fassung 12 nimmt Projektleiter, Hauptbearbeiter, ersten
Anmeldetermin (ca.) und Status der Betreuung aus den Projekten; war ein Projekt in
„Betreuungspause“ oder „Abgeschlossen“, steht das danach als Zeile in seiner Bemerkung
(„Status der Betreuung bisher: …“). Fassung 13 ergänzt in den Einstellungen die gemerkte Auswahl
der Ersteller und die Projektzuordnung des PzE-Imports (beide leer). Fassung 14 gibt den
Richtlinienfristen ein Fenster von Jahren und setzt SKM (22.07. in N−9 bis N−5) und MKM (17.02. in
N−4 bis N−3) – sofern sie noch Platzhalter waren oder den alten Platzhalterwert (31.03. N−4 bzw.
N−3) trugen; selbst eingetragene andere Werte bleiben. Fassung 15 nimmt die Prozessphase der ersten
Anmeldung aus den Projekten – Phase und Frist der ersten Anmeldung ergeben sich aus den
Fahrplanjahren. Der Name unter „Angemeldet als“
gilt in allen Bereichen; er steht im Statusverlauf.

Gespeichert wird – wie im Planlaufmanagement – nur, wenn der Bestand
einwandfrei geladen wurde (`ladeZustand === 'ok'`); vor jeder Umstellung auf eine neue Fassung
entsteht die Rohkopie `<Schlüssel>.vor-fassung-<n>`. Nach einem Ladefehler zeigt eine Hinweisleiste
**„Der gespeicherte Stand ließ sich nicht laden.“** mit **Gespeicherten Stand herunterladen** und
**Mit Demodaten neu beginnen** (Rückfrage „Mit Demodaten neu beginnen?“); stammt der Stand aus einer
neueren Fassung, **„Die gespeicherten Daten stammen aus einer neueren Fassung von KaPlan.“** mit
**Seite neu laden** – dann sind *Einspielen* (auch im Dialog) und *Zurücksetzen* gesperrt, und **Sicherung** lädt den
gespeicherten Stand unverändert herunter (`baubetrieb-gespeicherter-stand-<Datum>.json`, Datum nach
Ortszeit). Nach einem Lade- oder Fassungsfehler bietet auch der Dialog *Sicherung einspielen?* statt
*Aktuellen Stand sichern* **Gespeicherten Stand herunterladen** an. Wer über einen unlesbaren Stand
einspielt, behält eine Rohkopie `<Schlüssel>.vor-einspielen-<Zeitpunkt>` im Browser; passt sie nicht
in den Speicher, sagt der Dialog das und spielt erst auf **Ohne Kopie einspielen** ein. Der Abgleich mit
dem Projektregister ruht, solange der Stand nicht geladen ist. Ist der Speicher des Browsers voll,
räumt das Speichern die Rohkopien einzeln wie im Planlaufmanagement und meldet sonst **„Nicht gespeichert – bitte Sicherung
herunterladen.“** mit **Sicherung herunterladen** (`components/Hinweisleisten.tsx`). Speichert ein
anderes Fenster denselben Bereich, lädt der Store dessen Stand nach (`useFremdeAenderung`).

## Projektsteuerung

Erster Entwurf für die externe Projektsteuerung. Aufbau und Gestaltung folgen dem
Planlaufmanagement: Seitenleiste mit **Übersicht**, **To-Do-Liste**, **Projekte** und der
einklappbaren Gruppe **Einstellungen** mit den **Funktionen**, darunter die markierten Projekte; im
Projekt drei Seiten – **Projektbeteiligte**, **Protokolle** und **To-Dos** –, darüber
Projektnummer, Status sowie **Bearbeiten**,
**Archivieren** (siehe [Gemeinsame Projekte](#gemeinsame-projekte)) und **Löschen**.
Die Protokolle übernehmen die Funktionen des bisherigen eigenständigen Protokoll-Tools
(HTML-Datei), in der Optik von KaPlan.

### Funktionen
Projektübergreifende Funktionen (Bezeichnung, Art, Gewerk, Kürzel, Farbe, Beschreibung) – die
Auswahl, aus der jede Person der Projektbeteiligtenliste ihre Funktion erhält. Gegliedert wie im
Planlaufmanagement: Reiter *Alle* und je **Art der Funktion** einer (unter *Alle* mit Gruppenzeilen),
daneben die Suche und der Filter nach **Gewerk**; das Gewerk steht in jeder Zeile als Abzeichen
hinter der Bezeichnung. „Fachplaner“ im Gewerk LST ist eine andere Funktion als „Fachplaner“ in OLA
und heißt in Auswahl, Protokoll und Druck „Fachplaner LST“. Ein Gewerk entsteht im Dialog einer
Funktion über den Knopf *Gewerk*; ist im Filter ein Gewerk gewählt, übernimmt **Vorhandene
Funktion** eine Funktion aus einem anderen Gewerk (in der Art des Originals), und **Gewerk „…“
löschen** entfernt das Gewerk samt seinen Funktionen. Mitgeliefert sind die 141 Funktionen des
**Funktionskatalogs**, den auch das Planlaufmanagement führt (Liste „Projektbeteiligte“ der
Anwender, Arbeitsstand vom 26.11.2026), in den Gewerken EEA, KIB, LST, OB, OLA, PT1, PT2, TK und VA.
Ein vorhandener Bestand behält seine bisherigen Funktionen und Gewerke samt Kürzeln und bekommt die
des Katalogs dazu; umbenannt werden „Bauunternehmen“ in **Auftragnehmer**, „Fachplanung“ eines
Gewerks in **Fachplaner** und „Bauüberwachung“ eines Gewerks in **Bauüberwacher** (die
übergreifende Bauüberwachung behält ihren Namen) – auch in den Angaben der Teilnehmenden der
Protokolle; gab es die neue Bezeichnung schon, werden beide Funktionen zu einer. Funktionen und
Gewerke, die noch Projektbeteiligten zugeordnet sind, lassen sich nicht löschen. Eine Suche ohne Treffer meldet
„Keine Funktion gefunden“ und bietet kein Anlegen an. Bearbeitet wird per Klick auf die Zeile oder
– auch mit der Tastatur – über den Knopf *Funktion bearbeiten* vor dem Löschknopf.

### Projektbeteiligte
Aufgebaut wie die Seite **Funktion** im Planlaufmanagement, aber ohne leere Funktionen: Es stehen
nur Personen in der Liste, je Person mit ihrer Funktion, Firma/Büro, Kürzel und Kontaktdaten.
Beim Hinzufügen wird die Funktion aus einem Auswahlfeld gewählt, nach der Art gruppiert;
**+ Neue Funktion anlegen …** legt dort gleich eine neue projektübergreifende Funktion an. Ohne
eigenes Kürzel gilt das der Funktion. Reiter gliedern die Liste nach den Arten, die im Projekt
vorkommen (bei nur einer Art entfallen sie), unter *Alle* trennen Gruppenzeilen die Arten – Personen
ohne Funktion stehen zuletzt unter „Ohne Funktion“; dazu die Suche und der Filter nach den Gewerken
des Projekts. Sortiert ist nach Art, Bezeichnung, Gewerk und Nachname. Die Liste lässt sich drucken
(PDF, mit einer Zwischenüberschrift je Art) und als Excel-Datei herunterladen.

**Excel-Import** liest eine Liste (.xlsx oder .csv) mit den Spalten Art, Funktion, Gewerk, Kürzel,
Anrede, Vorname, Nachname, Firma / Büro, E-Mail, Telefon, Mobil, Anschrift, Notiz; die Spalte *Art*
ist optional (Kurzzeichen oder Name einer Art, etwa „PSV“ oder „Prüfer“) und gilt für Funktionen, die
der Import anlegt – ohne Angabe bekommen sie die Art des Funktionskatalogs. Zwingend ist nur
der Nachname (oder eine Spalte „Name“ mit Vor- und Nachnamen; steht daneben in der Zeile ein
Vorname, gilt „Name“ als Nachname und wird nicht zerlegt – enthält „Name“ den Vornamen doch,
bleibt als Nachname, was auf ihn folgt; ohne Vornamen in der Zeile wird „Name“ zerlegt wie in
einer Liste ohne Spalte „Vorname“ – außer das Projekt führt die Person unter diesem vollen Namen
schon, dann behält sie ihre Aufteilung in Vor- und Nachname). Gelesen wird das erste Blatt mit
Kopfzeile und Personen – ein vorangestelltes Hinweis- oder Deckblatt wird übersprungen. Die
**Funktion** einer Zeile findet der Import über Bezeichnung und Gewerk, über die volle Bezeichnung
(„Fachplaner LST“) oder über ihr Kürzel – das Kürzel nur, wenn es eindeutig ist: Tragen es mehrere
Funktionen (der Katalog führt „AN“ oder „FP“ je Gewerk), gilt die eine übergreifende darunter,
sonst kommt die Person ohne Funktion, und die Vorschau sagt es. Eine **frühere Bezeichnung** – die
Excel-Ausgabe einer Fassung vor dem Funktionskatalog nennt „Bauunternehmen“, „Fachplanung | LST“
oder „Bauüberwachung | KIB“ – trifft die Funktion, die heute anders heißt („Auftragnehmer“,
„Fachplaner LST“, „Bauüberwacher KIB“ – auch wenn der Bestand daneben die übergreifende
„Bauüberwachung“ führt); eine Funktion, die der Import anlegt, entsteht unter der
heutigen Bezeichnung. „… Übergreifend“ hinter der Bezeichnung meint die Funktion ohne Gewerk. Ein
Gewerk steht in der Schreibweise der Gewerkliste („pt1“ ist „PT1“); nennt die Spalte *Gewerk* kein
Gewerk der Liste, sondern eine Art der Funktion (etwa „BÜW“), entsteht daraus kein Gewerk – die
Angabe zählt als Art einer neuen Funktion. Die Vorschau nennt je Zeile, ob die
Person neu ist oder aktualisiert wird (gleicher Name im Projekt) und ob Funktion oder Gewerk neu
angelegt werden. **Vorlage** lädt eine leere Datei mit diesen Spalten; die Excel-Ausgabe der
Beteiligtenliste hat dieselben Spalten und lässt sich so in ein anderes Projekt übernehmen.

### Protokolle
Je Besprechung (z. B. Baubesprechung, Jour fixe) eine **Protokollreihe**. Ein Protokoll besteht
aus Kopfdaten (Besprechung, Nr., Datum, Beginn, Ende, Ort, nächster Termin, Protokollführung,
zusätzlicher Verteiler), den **Teilnehmenden**, der **Tagesordnung** mit Einträgen vom Typ
**I** (Information), **F** (Festlegung) und **A** (Aufgabe, mit Verantwortlich, Termin und
Erledigt) und einem Hinweis am Ende. **Verantwortlich** wird aus den Teilnehmenden des Protokolls
gewählt und erscheint mit ihrem Kürzel – führen im Protokoll mehrere dasselbe Kürzel (etwa zwei
Personen derselben Funktion ohne eigenes Kürzel), mit ihrem Namen, damit jede Person wählbar und im
Druck erkennbar bleibt. **Nr.** und **Datum** übernehmen nur Gültiges (eine Nummer ab 1, ein
vollständiges Datum); die Eingabe bleibt beim Tippen stehen, beim Verlassen zeigt das Feld wieder
den gespeicherten Wert.

* **Teilnehmende** kommen aus der Projektbeteiligtenliste (**Aus Beteiligtenliste …**, auch mit
  **Neue Person …**); Name, Funktion, Firma und Kürzel werden dort gepflegt und im Protokoll
  nachgezogen. Ändert sich dabei das Kürzel, unter dem eine Person geführt wird – eigenes Kürzel,
  Funktion, Abgleich mit dem Projektregister –, oder kommt jemand mit einem schon geführten Kürzel
  hinzu bzw. geht, folgt **Verantwortlich** der Aufgaben der Person; stehen bleibt, was nicht zu
  entscheiden ist, und was jemand im Protokoll an Name oder Kürzel eines Gastes tippt.
  **Weitere Person** nimmt Gäste ohne Eintrag auf; über das Personensymbol lassen
  sie sich nachträglich in die Projektbeteiligtenliste übernehmen. Die Protokollführung wird aus
  den Teilnehmenden oder der Projektbeteiligtenliste gewählt; bei einer neuen Reihe übernimmt sie
  die angemeldete Person, sofern ihr Name in der Projektbeteiligtenliste steht.
* **Folgeprotokoll anlegen** übernimmt Kopfdaten, Teilnehmende und Tagesordnung mit allen
  Einträgen; Datum ist der „nächste Termin“. Ein Eintrag besteht aus **Zeilen**: Übernommene
  Zeilen stehen fest (✎ korrigiert sie), eine Ergänzung kommt als neue Zeile in ein eigenes Feld.
  Unter jeder übernommenen Zeile steht ihr Ursprung – in Protokoll Nr. 3 etwa unter der ersten
  Zeile „aus Prot. 1“ und unter der in Nr. 2 ergänzten „aus Prot. 2“. Im Druck erscheinen neue und
  gegenüber dem Vorprotokoll geänderte Angaben **blau**.
* **Ergänzungen mit eigener Art**: Unter einer Ergänzung lässt sich **I**, **F** oder **A** wählen
  – mit eigenem Verantwortlich, bei einer Aufgabe auch Termin und Erledigt. Im Druck steht sie in
  einer eigenen Tabellenzeile unter ihrem Eintrag. Ohne Auswahl läuft sie **unter dem Ursprung
  mit** und teilt dessen Art, Verantwortlich und Termin; ein zweiter Klick auf die gewählte Art hebt
  die Auswahl auf. Aufgaben aus Ergänzungen erscheinen in der Übersicht. Ist der Ursprung erledigt,
  laufen offene Ergänzungen mit eigener Art weiter; sobald der Ursprung entfällt, wird die erste
  von ihnen zum Eintrag.
* **Einträge verschieben**: Die Pfeile am rechten Rand rücken einen Eintrag eine Stelle nach oben
  oder unten; am Anfang bzw. Ende seines Tagesordnungspunkts wechselt er ans Ende des vorigen bzw.
  an den Anfang des nächsten. Die Nummern folgen der neuen Reihenfolge. Beim Verschieben mit der
  Tastatur – auch eines Tagesordnungspunkts – bleibt der Fokus am Knopf des verschobenen Elements.
* **In die To-Do-Liste**: Jede offene Aufgabe – auch eine Ergänzung mit eigener Art – lässt sich
  einzeln in die eigene To-Do-Liste übernehmen; **In die To-Do-Liste …** im Kopf des Protokolls
  übernimmt mehrere auf einmal (Dialog *In die To-Do-Liste übernehmen*, die eigenen Aufgaben sind
  vorgewählt). Eigene Aufgaben sind die, deren Verantwortlich die Person unter **Angemeldet als**
  nennt – mit ihrem Kürzel oder Namen aus den Teilnehmenden oder der Projektbeteiligtenliste
  (Groß- und Kleinschreibung zählen nicht); Kürzel und Name aus der Liste gelten nur, wenn sie im
  Protokoll niemand anderes führt. Ein Eintrag zählt nur als Aufgabe, solange eine nicht
  gestrichene Zeile sie trägt – ist sie gestrichen und bleibt nur eine Ergänzung mit eigener Art,
  zählt allein diese. Die übernommene Aufgabe kommt mit Text, Projekt, Termin und Fundstelle; an der
  Aufgabe steht danach **In der To-Do-Liste** – auch im Folgeprotokoll, solange der Text gleich
  bleibt. Erledigt wird jede Seite für sich: Ein Haken in der To-Do-Liste ändert das Protokoll nicht.
* **Löschen heißt Durchstreichen** (Standard) – für Tagesordnungspunkte, Einträge und einzelne
  Zeilen (sobald ein Eintrag mehr als eine hat): Der Papierkorb bietet **Durchstreichen** und
  **Sofort löschen**. Gestrichenes steht im Druck und in der Live-Druckansicht dieses Protokolls
  mit **blauer Linie** durchgestrichen – der Text bleibt schwarz – und **entfällt im
  Folgeprotokoll**; ein gestrichener Tagesordnungspunkt nimmt seine Einträge mit. Erledigte
  Aufgaben stehen im Protokoll der Erledigung blau, im Folgeprotokoll noch einmal schwarz
  durchgestrichen und entfallen danach. Die Termin-Spalte nennt „entfällt“ bzw. „erledigt“.
  **Wiederherstellen** hebt das Streichen auf; **Sofort löschen** entfernt ohne Spur.
* **Druckansicht**, **Drucken / PDF** (Druckdialog des Browsers, „Als PDF speichern“) und
  **Live-Druckansicht ↗** – ein eigenes Fenster, etwa für den zweiten Bildschirm in der
  Besprechung, das jeder Eingabe folgt.
* **Logos im Druckkopf** je Projekt – Standard sind DB InfraGO und Mailänder Consult; eigene
  Bilder werden verkleinert im Bestand gespeichert. Jede **Protokollreihe** kann über **Logos …**
  eigene Logos führen; ohne eigene gelten die des Projekts (**Logos des Projekts** stellt das
  wieder her). Die Beteiligtenliste druckt stets mit den Logos des Projekts.
* **Aus Protokoll-Tool** übernimmt Dateien des bisherigen Protokoll-Tools (`.protokoll` oder
  dessen Sicherung `.json`) in das Projekt. Teilnehmende, deren Name in der
  Projektbeteiligtenliste steht, werden mit ihr verknüpft; ein erneuter Import ersetzt die
  Protokolle, statt sie zu verdoppeln. Mehrere gewählte Dateien werden gemeinsam übernommen: Stehen
  die Protokolle einer Reihe in einzelnen Dateien, bleibt der Verweis auf das Folgeprotokoll
  erhalten und weitergeführte Aufgaben zählen nicht doppelt – die Dateien einer Reihe also in einem
  Zug wählen.
* **Protokoll löschen**: Aufgaben, die das gelöschte Protokoll weitergeführt hat, gelten im
  Vorprotokoll wieder als offen – außer ein späteres Protokoll führt sie schon weiter; dann laufen
  sie dort weiter, und die Rückfrage nennt dieses Protokoll. Entschieden wird je Protokoll, nicht
  je Aufgabe: Offene Aufgaben, die das gelöschte Protokoll übernommen, aber nicht weitergegeben hat
  (etwa im Protokoll gestrichen und erst nach dem Folgeprotokoll wiederhergestellt), stehen danach
  in keinem Protokoll mehr – die Rückfrage nennt ihre Zahl („… – bis auf eine offene, die nur noch
  in diesem Protokoll steht und mit ihm entfällt.“).

### Übersicht
Kennzahlen: aktive Projekte und aus der eigenen To-Do-Liste **Meine To-Dos** (alle offenen
Aufgaben), **Überfällig** und **Demnächst fällig** (in den nächsten 7 Tagen) – ein Klick öffnet die
To-Do-Liste, bei *Überfällig* und *Demnächst fällig* mit dem Filter **Fällig**. Darunter die
Projekte mit Beteiligten, Protokollen, letzter Besprechung, nächstem Termin und den offenen bzw.
überfälligen Aufgaben der To-Do-Liste je Projekt; angezeigt werden die markierten Projekte, ohne
Markierung alle. Die Aufgaben selbst stehen in der To-Do-Liste – die der Protokolle kommen über
**In die To-Do-Liste** dorthin. Die Seitenleiste zählt die zeitkritischen Aufgaben an
**To-Do-Liste** und die überfälligen Protokollaufgaben je Projekt.

### To-Do-Liste
Eine schlichte Liste für sich selbst, unabhängig von den Protokollen – als Hauptpunkt
**To-Do-Liste** in der Seitenleiste über alle Aufgaben und als Reiter **To-Dos** im Projekt mit
dessen Aufgaben. In der Seitenleisten-Ansicht steht **je Projekt eine Karte** (wie die Phasen der
Baubetriebsplanung; nach Projektnummer, zuletzt **Ohne Projekt**), im Projekt-Reiter nur die des
Projekts. Die Karten sind schlank: im Kopf nur das Projekt und rechts das blaue **+** (*Neues
To-Do*) – so groß wie der Erledigt-Haken und genau über der Spalte der Haken –, darunter die
Aufgaben in engen Zeilen. Die Liste wird **fortgeschrieben**: Das **+** öffnet unter den Aufgaben
der Karte die Zeile für die nächste (**Neue Aufgabe …**, auf Wunsch mit
Fälligkeit, **Hinzufügen** oder Eingabetaste) – sie gehört zum Projekt der Karte, bleibt nach dem
Aufnehmen für die nächste offen und schließt mit Escape oder dem Kreuz. Hat ein Projekt noch keine
Karte, öffnet **Aufgabe zu weiterem Projekt …** unter den Karten eine, gleich mit offener
Eingabezeile. Im Filter **Erledigt** gibt es kein **+** und keine leere Karte *Ohne
Projekt*.

Die **Reihenfolge der Karten** bestimmt man selbst: Am **Kopf** einer Karte – überall außer auf
seinen Knöpfen – zieht man sie an ihren neuen Platz, die übrigen gleiten beiseite; hat der Kopf den
Tastaturfokus, verschieben ihn die Pfeiltasten um einen Platz. Eine Karte mit Aufgaben steht immer
da; eine Projektkarte, deren letzte offene Aufgabe erledigt oder gelöscht ist, verschwindet von
selbst. Die Karte *Ohne Projekt* steht immer da, auch leer – zum Eintragen. **Leer** bleiben kann
sonst nur eine über *Aufgabe zu weiterem Projekt …* geöffnete Projektkarte – sie zeigt im Kopf das
Kreuz **Leere Karte entfernen** links neben dem **+** (nicht, solange ihre Eingabezeile offen ist). Entfernt bleibt sie
weg, bis sie wieder Aufgaben zeigt oder unter *Aufgabe zu weiterem Projekt …* gewählt wird.
Reihenfolge und entfernte Karten bleiben gespeichert (auch in der Sicherung). Im Projekt-Reiter gibt
es beides nicht – dort steht nur die eine Karte.

Je Aufgabe: **Stern** für wichtig (Spalte **Wichtig**), Aufgabe (mit Notiz und – aus einem Protokoll übernommen – der
Fundstelle, die ins Protokoll führt), Fällig (Datum und „in … Tagen“ in einer Zeile, ohne Termin
ein Strich) und Status (Ampel wie bei den Protokollaufgaben), die Pfeile **Nach oben**/**Nach
unten** – sie erscheinen, sobald die Maus über der Zeile steht; die Reihenfolge bestimmt man selbst,
sie gilt über die Filter hinweg – und der **Erledigt-Haken**, derselbe kleine Knopf wie im Planlaufmanagement. Filter: **Offen**, **Wichtig**, **Fällig** (überfällig
oder in den nächsten 7 Tagen), **Erledigt**, **Alle**, dazu nach Projekt (auch **Ohne Projekt**)
und eine Suche; was in der Ansicht **Wichtig** neu eingetragen wird, ist wichtig. Ein Klick auf
eine Zeile öffnet die Aufgabe zum Bearbeiten (Aufgabe, Projekt – ein anderes Projekt verschiebt
sie in dessen Karte –, Fällig am, Notiz, wichtig, erledigt) und Löschen. Aufgaben aus einem
Protokoll kommen über **In die To-Do-Liste** im Protokoll (siehe dort). Vor dem Haken einer
erledigten Aufgabe löscht ein **Papierkorb** sie sofort – so bleiben alle Haken in einer Spalte; im Filter **Erledigt** löscht **Erledigte
löschen** nach einer Rückfrage alle erledigten der Ansicht (nach Projektauswahl und Suche, im
Projekt-Reiter die des Projekts). Der Zähler am Menüpunkt nennt die fälligen und überfälligen
Aufgaben – rot wie die Zähler der Projekte im Planlaufmanagement. Wird ein Projekt gelöscht,
bleiben seine Aufgaben ohne Projekt stehen. Schmal stehen Stern und Text oben, Termin, Status,
Pfeile, Papierkorb und Haken darunter – bei erledigten Aufgaben statt des Termins nur „Erledigt
am …“ –; das **+** bleibt rechts neben dem Projektnamen über den Haken.

Die Listen bewegen sich wie die Menüleiste: Erledigt ist der Haken grün gefüllt und springt kurz
auf, der Text wird durchgestrichen; die Zeile bleibt noch einen Augenblick an ihrem Platz – ein
zweiter Klick nimmt es zurück – und blendet dann aus, die übrigen gleiten nach. Ebenso gleiten
verschobene Aufgaben an ihren neuen Platz, neue blenden ein, und eine Karte ohne passende Aufgabe
blendet aus. Gespeichert ist der Haken sofort.

### Daten
Eigener Schlüssel `projektsteuerung.data.v1` im `localStorage`, eigene Demodaten (zwei Projekte
mit Projektbeteiligten und zwei Protokollen, darunter Aufgaben der Projektsteuerin Lena Roth – wer
unter „Angemeldet als“ „Lena Roth“ einträgt, findet sie bei der Übernahme in die To-Do-Liste
vorgewählt –, dazu fünf Aufgaben der
To-Do-Liste), **Sicherung**/**Einspielen** (JSON mit dem
Kennzeichen `"bereich": "projektsteuerung"` und dem Archivstand der Projekte; für Projekte, die auch
ein anderer Bereich führt, gilt dasselbe wie im
[Planlaufmanagement](#sicherung-abgleich-und-hinweise); Sicherungen der anderen Bereiche und des
Protokoll-Tools werden mit Hinweis abgewiesen, eine beschädigte Datei mit „Die Sicherung konnte
nicht gelesen werden.“) und **Zurücksetzen**. Stände der ersten Fassung
erhalten beim Laden die mitgelieferten Gewerke; ihre Funktionen gelten als übergreifend. Ältere
Stände kennen keine gestrichenen Einträge – ihre Einträge gelten als nicht gestrichen. Bis
Fassung 3 bestand ein Eintrag aus Text und Ergänzung: Beim Laden wird der Text eine Zeile aus dem
Protokoll seiner Fundstelle („Prot. 2, Pkt. 1.3“ → „aus Prot. 2“), die Ergänzung eine neue Zeile.
Bis Fassung 4 führte jedes Projekt eine Liste offener Punkte (LOP); sie entfällt beim Laden samt
den Verweisen der Aufgaben, vorhandene Zeilen laufen unter dem Ursprung mit. Die frühere Adresse
`#/projektsteuerung/projekt/<id>/lop` führt zu den Protokollen. Bis Fassung 5 galten für alle
Protokollreihen die Logos des Projekts; daran ändert das Laden nichts. Bis Fassung 6 gab es keine
To-Do-Liste – sie beginnt leer; bis Fassung 7 kannte sie weder wichtige Aufgaben noch die Herkunft
aus einem Protokoll – vorhandene Aufgaben gelten als nicht wichtig und ohne Herkunft. Bis Fassung 8
kannten die Funktionen keine Art: Beim Laden bekommen sie die des Funktionskatalogs, frühere
Bezeichnungen ihre neuen Namen, und die Funktionen und Gewerke des Katalogs kommen hinzu (siehe
[Funktionen](#funktionen)). Bis Fassung 9 gab es keine eigene Reihenfolge und keine entfernten
Karten in der To-Do-Liste – sie beginnt mit der Vorgabe. Der Name unter „Angemeldet als“ gilt in
allen Bereichen.

Gespeichert wird – wie im Planlaufmanagement – nur, wenn der Bestand
einwandfrei geladen wurde (`ladeZustand === 'ok'`); vor jeder Umstellung auf eine neue Fassung
entsteht die Rohkopie `<Schlüssel>.vor-fassung-<n>`. Nach einem Ladefehler zeigt eine Hinweisleiste
**„Der gespeicherte Stand ließ sich nicht laden.“** mit **Gespeicherten Stand herunterladen** und
**Mit Demodaten neu beginnen** (Rückfrage „Mit Demodaten neu beginnen?“); stammt der Stand aus einer
neueren Fassung, **„Die gespeicherten Daten stammen aus einer neueren Fassung von KaPlan.“** mit
**Seite neu laden** – dann sind *Einspielen* (auch im Dialog) und *Zurücksetzen* gesperrt, und **Sicherung** lädt den
gespeicherten Stand unverändert herunter (`projektsteuerung-gespeicherter-stand-<Datum>.json`). Wie in
der Baubetriebsplanung bietet der Dialog *Sicherung einspielen?* nach einem Lade- oder Fassungsfehler
**Gespeicherten Stand herunterladen** an, hinterlässt beim Einspielen über einen unlesbaren Stand die
Rohkopie `<Schlüssel>.vor-einspielen-<Zeitpunkt>` und fragt mit **Ohne Kopie einspielen** nach, wenn
sie nicht in den Speicher passt. Der Abgleich mit
dem Projektregister ruht, solange der Stand nicht geladen ist. Ist der Speicher des Browsers voll,
räumt das Speichern die Rohkopien einzeln wie im Planlaufmanagement und meldet sonst **„Nicht gespeichert – bitte Sicherung
herunterladen.“** mit **Sicherung herunterladen** (`components/Hinweisleisten.tsx`). Speichert ein
anderes Fenster denselben Bereich, lädt der Store dessen Stand nach (`useFremdeAenderung`).

## Angemeldet als – für alle Bereiche

Unten in der Seitenleiste jedes Bereichs steht **Angemeldet als** mit Name und
Kürzel – solange keiner eingetragen ist, „Namen eintragen“ mit einem Personensymbol. Der Dialog
dazu fragt den Namen (Vor- und Nachname) und das **Farbschema** ab – beides
gilt in allen Bereichen: Wer seinen Namen einmal einträgt, ist überall dieselbe Person. Im
Planlaufmanagement fragt er dazu freiwillig **E-Mail** und **Telefon** (nebeneinander, schmal
untereinander) und die **Anschrift** ab – nur dort wirken sie, nur dort zeigt der Dialog sie
(Unterzeile „Name, Kontaktdaten und persönliche Einstellungen – für alle Bereiche“, sonst „Name und
persönliche Einstellungen – für alle Bereiche“). Gespeichert sind sie wie Name und Farbschema in
`kaplan-benutzer.v1`; wechselt der Name, ohne dass Kontaktdaten mitkommen (etwa der Dialog der
anderen Bereiche oder deren Sicherung), entfallen die der bisherigen Person. Einen
eigenen Farbmodus für eine Rot-Grün-Sehschwäche gibt es nicht mehr.

Das **Farbschema** bestimmt, ob KaPlan hell oder dunkel erscheint: **Automatisch** (die Vorgabe –
KaPlan folgt der Einstellung des Betriebssystems und einem Wechsel dort sofort), **Hell** oder
**Dunkel**. Es gilt auch auf der Bereichsauswahl und schon beim Laden der Seite (ein kleines
Skript im Kopf der `index.html` liest die Wahl, bevor die Anwendung startet). Das Farbschema gehört
zum Gerät: Es steht nur in `kaplan-benutzer.v1`, nicht im Bestand der Bereiche, und kommt deshalb
nicht mit einer Sicherung. Bis zur Anmeldung über SSO ist das eine Angabe ohne Kennwort; sie liegt
lokal im Browser (Schlüssel `kaplan-benutzer.v1`). Ohne Eintrag gilt „Max Mustermann“ – das Feld *Name*
ist dann leer, und wer es leer übernimmt, bleibt dabei; beim ersten
Start nach dem Umstieg übernimmt KaPlan den ersten selbst eingetragenen Namen der Bereiche
(Planlaufmanagement, Projektsteuerung, Baubetriebsplanung);
die Vorgaben und der Demoname „Lena Roth“ der Projektsteuerung zählen dabei nicht als selbst
eingetragen.

Was die Bereiche mit dem Namen tun: Im Planlaufmanagement füllt die Person in markierten Projekten
das Planlaufmanagement aus – mit ihren Kontaktdaten im eigenen Kontakt, etwa für das Pflichtenheft
(dazu die E-Mail-Nachfrage als eigene Einstellung im Dialog), in der
Baubetriebsplanung steht sie im Statusverlauf, in der
Projektsteuerung führt sie – steht sie in der Projektbeteiligtenliste – neue Protokollreihen und
findet ihre Aufgaben bei der Übernahme in die To-Do-Liste vorgewählt. Beim Einspielen einer Sicherung
bleibt der Name, es sei denn, er wird ausdrücklich aus der Sicherung übernommen – dann für alle
Bereiche, im Planlaufmanagement samt den Kontaktdaten der Sicherung (ohne welche leer).

## Gemeinsame Projekte

### Projektregister
Neben den Beständen der Bereiche führt KaPlan ein **Projektregister** (Schlüssel
`kaplan-projektregister.v1` im `localStorage`). Es kennt jedes Projekt mit **Projektnummer,
Bezeichnung und Beschreibung**, die Bereiche, in denen es geführt wird – je Bereich aktiv oder
archiviert –, und die **Projektbeteiligten** des Projekts. Jeder Bereich gleicht seinen Bestand nach
jeder Änderung mit dem Register ab; was ein anderer Bereich geändert hat,
übernimmt er spätestens beim nächsten Öffnen. Speichert ein anderes Fenster denselben Bereich, lädt
der Store dessen Stand sofort nach (`src/gemeinsam/useFremdeAenderung.ts`), statt ihn mit dem
älteren eigenen zu überschreiben. Diesen Stand gleicht das Fenster nicht selbst mit dem Register ab,
denn das hat das andere Fenster getan; erst wenn sich danach das Register ändert, gleicht es mit
beiden aktuellen Ständen ab (`nachgeladen` in `src/gemeinsam/useRegisterAbgleich.ts`). Ausnahme im
Planlaufmanagement: Steht hier etwas, das sich nicht speichern ließ, lädt der Store den Stand des
anderen Fensters nicht nach, und der Abgleich mit dem Register ruht dann, bis der gespeicherte Stand
übernommen ist (siehe „Voller Speicher“ unter
[Sicherung, Abgleich und Hinweise](#sicherung-abgleich-und-hinweise)).

Mit mehreren Fenstern kommt der Abgleich zur Ruhe: Mitgliedschaften nicht mehr geführter Projekte
löst er nur beim ersten Abgleich nach dem Laden, nach
**Einspielen** bzw. **Zurücksetzen** und im Planlaufmanagement nach **Gespeicherten Stand
übernehmen …** (`vollstaendig` in `abgleichen`, `src/gemeinsam/abgleich.ts`).
Sonst meldet das allein `uebertragen` aus dem Vergleich von altem und neuem Stand. Führt kein
Bereich ein Projekt mehr – auch nicht als vorgesehene Übernahme –, entfällt es im Register samt
seinen Projektbeteiligten (`mitgliedschaftLoesen`).

Geteilt werden:

* **Stammdaten des Projekts** – Projektnummer und Bezeichnung in allen Bereichen, die
  Beschreibung zwischen Planlaufmanagement und Projektsteuerung, die **G-Nummer** (Projektnummer der
  DB) zwischen Planlaufmanagement und Baubetriebsplanung. Kennt das Register noch keine G-Nummer
  (Stände vor Fassung 4), trägt der erste Bereich, der eine führt, sie ein – kein Bereich verliert
  dabei die seine. Status (*Aktiv*, *Pausiert* … – nur in der Projektsteuerung),
  ★-Markierung und alles
  Fachliche (Pläne, Planläufe, Anmeldungen, Protokolle) bleiben im jeweiligen Bereich.
* **Projektbeteiligte** – Kontakte des Planlaufmanagements und Projektbeteiligte der
  Projektsteuerung sind dieselben Personen: Anrede, Vor- und Nachname, Firma, E-Mail, Telefon,
  Mobil, Anschrift und Notiz gelten in beiden Bereichen; das persönliche Kürzel führt nur die
  Projektsteuerung, Organisationseinheit (OE) und SharePoint-Links nur das Planlaufmanagement. Wer eine Person in einem
  Bereich anlegt, ändert oder löscht, tut das auch im anderen.
* **Funktionen** – eine Funktion gilt in allen Bereichen als dieselbe, wenn Bezeichnung und Gewerk
  übereinstimmen. Fehlt sie im anderen Bereich, wird sie dort angelegt – im Planlaufmanagement als
  Projektfunktion, in der Projektsteuerung als projektübergreifende Funktion. Mitgeliefert heißen
  die Funktionen teils verschieden (etwa *Fachplaner* bzw. *Fachplanung*); wer sie angleicht,
  vermeidet Doppelungen. Die Projektsteuerung führt je Person **eine** Funktion (die erste bekannte
  aus dem Register), das Planlaufmanagement mehrere; eine Funktion, die im Planlaufmanagement
  bereits eine andere Person ausfüllt, bleibt bei dieser.
* **Archivstand** – je Bereich; er steht allein im Register, nicht im Bestand der Bereiche. Die
  Sicherungsdatei eines Bereichs nennt ihn eigens (`archiviert`, `archivFuerSicherung` in
  `src/gemeinsam/register.ts`).
* Nicht ins Projektregister geht der eigene Kontakt des Planlaufmanagements (*Angemeldet als*) mit
  der Funktion **Planlaufmanagement** – er gehört zum jeweiligen Arbeitsplatz.

Die Baubetriebsplanung führt keine eigenen Personen; im Projekt zeigt die Karte
**Projektbeteiligte** die geteilten Beteiligten zum Nachschlagen.

**Fassung 3 – ohne Leistungsnachweise und Controlling.** Bis Fassung 2 führte das Register auch die
Leistungsnachweise als Bereich (jedes Projekt stand dort), einen Spiegel der ★-Markierungen, die
Herkunft jedes Projekts und ein Archiv „für alle Bereiche“, das das Controlling setzte. Beim Laden
eines älteren Stands stellt `aufbereiten()` (`src/gemeinsam/register.ts`) um:

* Mitgliedschaften der Projekte und Kennungen der Personen in den Leistungsnachweisen entfallen,
  ebenso ★-Spiegel und Herkunft.
* War ein Projekt für alle Bereiche archiviert, ist es danach in jedem seiner Bereiche archiviert
  und lässt sich dort einzeln zurückholen.
* Projekte, die danach kein Bereich mehr führt und die für keinen zur Übernahme vorgesehen sind –
  etwa nur in den Leistungsnachweisen geführte –, entfallen samt ihren Projektbeteiligten.

**Fassung 5 – Art der Funktion.** Die Funktionen der Projektbeteiligten tragen im Register ihre
**Art** (`art`, siehe `src/gemeinsam/funktionskatalog.ts`); erkannt wird eine Funktion weiter an
Bezeichnung + Gewerk. Ein älterer Stand bekommt beim Laden die neuen Bezeichnungen des Katalogs
(„Planprüfer“, „Bauvorlageberechtigter“, „Auftragnehmer“, „Bauüberwacher“ und „Fachplaner“ eines
Gewerks) – mit derselben Tabelle, mit der Planlaufmanagement und Projektsteuerung ihre Bestände
umstellen; sonst holte der Abgleich die alten Bezeichnungen zurück. Gegenüber dem Register zählt
eine frühere Bezeichnung überall als die heutige (`registerSchluessel`): Führt ein Bereich eine
Funktion noch unter ihrem früheren Namen – bei der Umstellung behalten, weil die neue Bezeichnung
schon vergeben und besetzt war, oder später von Hand so angelegt –, ist sie für den Abgleich
dieselbe Funktion, und beide Bereiche melden sie dem Register unter der heutigen Bezeichnung (so
zeigt sie auch die Baubetriebsplanung). Ändert ein Bereich die Art einer Funktion, zieht er sie im Register nach; ein
anderer Bereich, der die Funktion danach aus dem Register anlegt, bekommt die heutige Art –
Funktionen, die er schon führt, behalten ihre.

Vor der Umstellung legt das Laden den gespeicherten Text als Rohkopie ab
(`kaplan-projektregister.v1.vor-fassung-<n>` mit der gespeicherten Fassung, hier also
`…vor-fassung-2`), sofern es sie noch nicht gibt und der Speicher reicht. Der Bestand der
Leistungsnachweise selbst (Schlüssel `leistungsnachweise.data.v1`) bleibt im Browser liegen; KaPlan
liest und ändert ihn nicht mehr. Projekte für alle Bereiche anlegen, bearbeiten und löschen sowie
eine vorgesehene Übernahme zurücknehmen – das konnte nur das Controlling – gibt es nicht mehr:
Angelegt, bearbeitet und gelöscht wird in den Bereichen.

### In den Bereichen
* Die **Projektkacheln** nennen nur Projektnummer,
  Projektname und – falls vorhanden – den Zusatztext (Beschreibung bzw. Bemerkung), dazu oben rechts
  Status (nicht in der Baubetriebsplanung) und ★-Markierung. Kennzahlen wie Pläne, Planläufe, Anmeldungen, Beteiligte, Protokolle oder
  offene Punkte stehen in Übersicht und Projekt, nicht mehr in der Kachel.
* Unten in jeder Projektkachel nennt die Zeile **Auch in** die anderen Bereiche, die das Projekt
  führen – grau mit *archiviert*, gestrichelt mit *vorgesehen*, solange der Bereich eine Übernahme
  noch nicht vollzogen hat (das tut er beim nächsten Öffnen).
* Unter der Projektliste stehen **grau hinterlegt** die **Projekte aus anderen Bereichen**, die der
  Bereich noch nicht führt – mit Nummer, Name, Zusatztext und unter **Geführt in** den Bereichen,
  die es führen. Projekte, die in allen ihren Bereichen archiviert sind, erscheinen dort nicht.
  **Übernehmen in …** legt das Projekt im Bereich an – samt den Projektbeteiligten (die Meldung
  nennt ihre Zahl); im Planlaufmanagement bekommt es den Stern wie ein neues Projekt
  ([Übersicht und Markierung von Projekten](#übersicht-und-markierung-von-projekten)). In der **Baubetriebsplanung** öffnet der Knopf zuerst die Maske „Neues
  Projekt“, vorausgefüllt mit Bezeichnung, Projektnummer, G-Nummer und der Beschreibung als
  Bemerkung; dort ergänzt man die Fahrplanjahre, „Übernehmen“ legt das Projekt an und
  öffnet es, „Abbrechen“ übernimmt nichts. Wer dabei Projektnummer, G-Nummer oder Bezeichnung
  ändert, ändert sie für alle Bereiche des Projekts (eine leere G-Nummer lässt die bekannte stehen). Der Abschnitt steht nur, wenn der Bereich seinen Bestand laden konnte – sonst
  sähe das Register eine Übernahme vor, die niemand anlegt.
* **Archivieren** nimmt ein Projekt in diesem Bereich aus Übersicht und Seitenleiste; es bleibt
  erhalten und steht in der Projektliste im aufklappbaren Abschnitt **Archiv**. Der Knopf steht im
  Planlaufmanagement in den Einstellungen des Projekts (Karte **Projekt archivieren**), in der
  Baubetriebsplanung und in der Projektsteuerung oben im Projekt zwischen **Bearbeiten** und
  **Löschen**; eine Rückfrage gibt es nicht, eine Meldung nennt das Archiv. Ein archiviertes Projekt
  zeigt oben den Hinweis „Dieses Projekt ist in … archiviert. Es erscheint nicht in …“ (im
  Planlaufmanagement „Übersicht, Fristen & Erinnerungen und Seitenleiste“, sonst „Übersicht und
  Seitenleiste“) mit **Aus dem Archiv holen** – der Knopf *Archivieren* fehlt dann; der
  Tastaturfokus geht dabei vom einen Knopf an den anderen, statt verloren zu gehen. Sind alle
  Projekte eines Bereichs archiviert, sagt die Projektliste „Kein aktives Projekt“ und verweist
  auf das Archiv darunter. Die Suche der Projektliste geht im Planlaufmanagement über Projektnummer,
  Name, G-Nummer und Beschreibung, passt danach kein Projekt, über die Pläne
  ([Übersicht und Markierung von Projekten](#übersicht-und-markierung-von-projekten)) – beides ebenso im
  Abschnitt *Archiv*; nach Projektnummer, Name, G-Nummer und Beschreibung filtert sie in allen drei Bereichen auch
  *Projekte aus anderen Bereichen*. Findet sie nichts, heißt es „Kein Projekt
  gefunden“ – ohne den Knopf *Neues Projekt*, den es nur ohne Suchbegriff gibt –, und bei Treffern
  allein im Archiv „Kein aktives Projekt gefunden“. Trifft die Suche nur Projekte unter *Projekte
  aus anderen Bereichen*, heißt es „Kein Projekt in diesem Bereich gefunden“, und der Text verweist
  auf den Abschnitt darunter (bei Treffern im Archiv und in anderen Bereichen auf beide). Auch die
  bereichsweiten Fristenlisten lassen archivierte Projekte weg – *Fristen & Erinnerungen* im
  Planlaufmanagement, *Termine & Nachhaken* samt Zähler in der Baubetriebsplanung –; im Projekt
  selbst bleiben die Fristen sichtbar. Archiviert wird
  je Bereich: Ein Projekt kann in einem Bereich archiviert und in einem anderen aktiv sein. Der
  Archivstand steht allein im Register (`bereichArchivieren` in `src/gemeinsam/abgleich.ts`);
  solange das Register das Projekt nicht kennt – etwa, weil es sich nicht lesen ließ –, fehlen Knopf
  und Hinweis (im Planlaufmanagement die ganze Karte).
* **Löschen** im Projekt entfernt es nur aus diesem Bereich; in den anderen Bereichen bleibt es mit
  seinen Beteiligten erhalten (der Dialog nennt sie); hier steht es danach unter „Projekte aus
  anderen Bereichen“. Führt es sonst kein Bereich, entfällt es auch im Register. Die Löschdialoge
  nennen nur, was in diesem Bereich entfällt –
  in der Projektsteuerung „Die Protokolle lassen sich nicht wiederherstellen.“, in der
  Baubetriebsplanung „Die Anmeldungen lassen sich nicht wiederherstellen.“.
* Wer ein Projekt mit einer **Projektnummer** anlegt, die es in einem anderen Bereich schon gibt,
  erhält einen Hinweis: Beim Anlegen wird es mit dem vorhandenen verknüpft – auch mit einem dort
  archivierten (der Hinweis sagt dann „(dort archiviert)“); Bezeichnung und
  Beteiligte kommen von dort. Ebenso verknüpft der erste Abgleich nach dem Umstieg Projekte gleicher
  Projektnummer (ohne Nummer: gleicher Bezeichnung) und darin Personen gleicher E-Mail-Adresse bzw.
  gleichen Namens; bei abweichenden Angaben gilt der Stand des Bereichs, der zuerst geöffnet wurde.
  Eine abweichende Bezeichnung oder Beschreibung des anderen Bereichs geht dabei nicht verloren: Sie
  steht danach als Vermerk in der Beschreibung des Projekts („Bezeichnung in … vor der
  Zusammenführung: …“, `stammdatenZusammenfuehren`). Ebenso verknüpft ein Bereich ein zur Übernahme
  vorgesehenes Projekt mit einem eigenen Projekt gleicher Nummer, statt es doppelt anzulegen.
* Nach **Einspielen** einer Sicherung (*Alles ersetzen*), nach **Zurücksetzen** und nach
  **Gespeicherten Stand übernehmen …** (Planlaufmanagement) gilt für geteilte
  Projekte und Personen der Stand des Registers; der Abgleich mit Auswahl im Planlaufmanagement
  zählt dagegen als gewöhnliche Änderung. Personen geteilter Projekte, die nur der übernommene Stand
  nennt, trägt der Abgleich ins Register ein; sie stehen danach auch im anderen Bereich.
  Führt nur dieser Bereich ein Projekt, bringt das Einspielen
  es auch im Register auf den Stand der Sicherung, dazu den Archivstand aller eingespielten Projekte
  (`einspielen` in `src/gemeinsam/abgleich.ts`) – passt die Sicherung nicht in den Speicher, erst,
  wenn der Bestand gespeichert ist.

Übernahmen und Änderungen an geteilten Projekten und Personen vollziehen die anderen Bereiche beim
nächsten Öffnen; der Archivstand gilt sofort – er steht im Register, nicht im Bestand des Bereichs.

### Hinweise zum Projektregister
Über dem Inhalt jedes Bereichs steht – unter dessen eigenen Hinweisleisten – ein dauerhafter Hinweis,
wenn mit dem Projektregister etwas nicht stimmt (`src/gemeinsam/RegisterHinweis.tsx`):

* **„Das Projektregister ließ sich nicht lesen.“** bzw. **„Das Projektregister stammt aus einer
  neueren Fassung von KaPlan.“** (dann mit **Seite neu laden**): Das Register bleibt unverändert,
  und der Bereich gleicht seine Projekte nicht mit den anderen Bereichen ab.
* **„Projektregister nicht gespeichert.“** samt Grund – meist, weil der Speicher des Browsers voll
  ist und auch das Räumen der Rohkopien nicht reicht. Die Änderungen gelten in
  diesem Fenster weiter, gingen aber beim Schließen der Seite verloren. **Erneut speichern** versucht
  es noch einmal (etwa nachdem anderswo Platz frei geworden ist; gelingt es nicht: „Das
  Projektregister lässt sich weiterhin nicht speichern.“), ebenso jeder weitere Schreibzugriff
  auf das Register – auch einer ohne neuen Inhalt, etwa der Abgleich eines Bereichs
  (`useRegisterSpeicherZustand` und `registerErneutSpeichern` in `src/gemeinsam/register.ts`).

Speichert ein anderes Fenster das Register – etwa, weil dort ein Projekt gelöscht und so Platz
geschaffen wurde –, übernimmt dieses Fenster dessen Stand, trägt seine noch nicht gespeicherten
Änderungen darauf nach und speichert erneut (`eigeneAenderungenNachziehen`): je Projekt, Person und
Feld; bei Widerspruch gilt die eigene Änderung, eine Löschung geht jeder Änderung vor – hat die
andere Seite ein gelöschtes Projekt bzw. eine gelöschte Person inzwischen in einen Bereich
übernommen, löscht auch dieser es. Was ein Bereich in diesem Fenster neu eingetragen hat, trägt sein
nächster Abgleich wieder ein und verknüpft es dabei mit einem Projekt gleicher Nummer bzw. einer
Person gleicher E-Mail-Adresse, die das andere Fenster eingetragen hat – so entstehen keine Doppel.
Halten zwei Fenster zugleich nicht Gespeichertes, ziehen beide nach; wessen Stand dabei
überschrieben wird, zieht noch einmal nach. Gelingt das Speichern auf einem dieser Wege, verschwindet
der Hinweis mit der Meldung **„Projektregister gespeichert.“**; stand der Fokus auf *Erneut
speichern*, geht er an die Stelle des Hinweises. Hat das andere Fenster einen Stand gespeichert,
den dieses nicht lesen kann (unlesbar oder aus einer neueren Fassung von KaPlan), gilt jener, und
die nicht gespeicherten Änderungen entfallen – dann lautet die Meldung **„Nicht gespeicherte
Änderungen am Projektregister verworfen – …“**. Schreiben zwei Fenster sonst im selben Augenblick,
gilt wie bisher der zuletzt geschriebene Stand.

## Aufbau des Codes

Hinweise für die Arbeit am Code – was nach jeder Änderung nachzuziehen ist, wie gebaut und
veröffentlicht wird und welche Randbedingungen gelten – stehen in [`CLAUDE.md`](CLAUDE.md); das
belegte Inventar aller Routen, Aktionen und Meldungen in [`docs/INVENTAR.md`](docs/INVENTAR.md),
Optimierungspotenzial aus dem Vergleich der drei Bereiche in
[`docs/OPTIMIERUNG.md`](docs/OPTIMIERUNG.md).

KaPlan besteht aus drei getrennten Bereichen. Jeder Bereich bringt seinen
eigenen Datenbestand, seinen eigenen localStorage-Schlüssel, seine eigenen Einstellungen und seinen
eigenen Router mit (der Name kommt aus der gemeinsamen Anmeldung); die Bereiche greifen
nicht aufeinander zu. Gemeinsam ist ihnen nur das
Projektregister in `src/gemeinsam/`: Jeder Store gleicht über `useRegisterAbgleich` ab und
übernimmt Änderungen über sein eigenes `mutate()` (`domain/register.ts` je Bereich). Die Shell
wählt anhand der ersten Wegmarke der Adresse aus, welcher Bereich geladen wird, und hängt ihn erst
beim Betreten ein.

```
src/
  main.tsx       Start der Anwendung, Umlenkung alter Lesezeichen; lädt global.css vor der Shell,
                 damit Regeln der Bereiche gleicher Spezifität gewinnen; MotionConfig
                 (reducedMotion="user") für alle Bewegungen
  shell/         Startbildschirm und Bereichswechsel
    Shell.tsx    Wählt Bereichsauswahl oder Bereich; setzt das Farbschema (hell/dunkel)
                 aus „Angemeldet als“
    Start.tsx    Startbildschirm mit Datum, Begrüßung, je Bereich einer Karte und der laufenden Fassung
                 (Tailwind-Utilities)
    NeueFassung.tsx  Hinweis „Neue Fassung von KaPlan verfügbar“ über allen Bereichen
    bereiche.ts  Verzeichnis der Bereiche
    router.ts    #/ · #/planlauf/… · #/baubetrieb/… · #/projektsteuerung/…; Adressen der früheren
                 Bereiche (#/leistungsnachweise/…, #/controlling/…) führen zur Bereichsauswahl
    BereichWechsel.tsx  Rückweg aus einem Bereich zur Bereichsauswahl
  shared/        Bausteine ohne fachlichen Bezug – von keinem Bereich abhängig
    ui.tsx       Karten, Felder, Dialoge (Modal: Fokus, Tab, Escape, Fokus zurück), Segmented
                 Controls (die gewählte Option mit aria-pressed), Reiter (.tabs mit gleitender
                 Fläche), alsKnopf, alsKlickZeile
                 (anklickbare Zeilen als Tab-Halt), beiEnter (Eingabetaste im Dialogfeld) …
    icons.tsx    Symbole (Lucide) unter den fachlichen Namen der Anwendung (Icon); iconSvg mit
                 eigenen Strichzeichnungen für die Druckfassungen
    bewegung.tsx Bewegungen (framer-motion): hoverLift, Zaehler, NavAktiv, BalkenFuellung,
                 Einblenden, listenEintrag (Listen: kommen, gehen, gleiten), Aufspringen,
                 mitrollen (ein Knopf bleibt beim Umordnen unter der Maus),
                 SortierListe/SortierEintrag (Umordnen per Ziehen, etwa am Kartenkopf)
    logos.tsx    Logo KaPlan („Planebenen“, als SVG gezeichnet, vier Zustände) und Wortmarke Mailänder Consult
    toast.tsx    Kurzmeldungen (role="status", aria-atomic="false"); Anzeigedauer nach der
                 Länge des Textes (anzeigeDauer); bei offenem Dialog oben, Klicks gehen hindurch
    bausteine.ts Platzhalter {{schluessel}} zerlegen, zusammensetzen, aus der Ansicht lesen
    bausteinEditor.tsx  Eingabefeld mit farbigen, nicht teilbaren Bausteinen (BausteinEditor,
                 BausteinText; Gestaltung bausteinEditor.css, Präfix bst-)
    menue.tsx    Aufklappmenü an einem Knopf (AufklappMenue): Portal, bleibt im Fenster, Tastatur;
                 der zweite Klick eines Doppelklicks auf einen Eintrag bleibt ohne Wirkung
    ungespeichert.ts  Ungespeichertes halten: „Zurück“, „Vorwärts“ und eine geänderte Adresse bleiben
                 stehen und fragen, Neuladen fragt der Browser (useUngespeichert); von mehreren
                 offenen Ansichten fragt nur die oberste mit Änderungen
    fokus.ts     Fokus in einer Liste halten, wenn die Zeile mit dem Auslöser verschwindet
                 (fokusInListeHalten, Liste mit data-fokus-liste): nächste, vorige, Überschrift –
                 oder das Element, das der Aufrufer nennt (AuswahlLeiste);
                 zu einem Abschnitt der Seite rollen und seine Überschrift fokussieren (zuAbschnitt,
                 mit Rahmen auch nach einem Mausklick: data-sprungziel)
    tabellen.ts  Breite Tabellen scrollen quer (tabellenBreiteBeobachten, Klasse table-scroll-quer)
    scrollen.ts  Eine neue Seite beginnt oben (useNachObenBeiSeitenwechsel)
    suche.ts     Textsuche der Listen (nachSuche): jedes Wort muss vorkommen, eine Zahl gehört zum
                 Wort davor, wenn eine Angabe beides so nennt – genutzt vom Planlaufmanagement und den
                 „Projekten aus anderen Bereichen“
    seitenleiste.tsx  Seitenleiste: schmal ein Menü, das bei jedem Seitenwechsel schließt, breit
                 einklappbar (useSeitenleiste, SeitenleisteKnopf, SeitenleisteGriff)
    speicher.ts  Rohkopien im localStorage: anlegen vor dem Einspielen, bei vollem Speicher
                 einzeln räumen (nachRaeumenSpeichern); Füllstand (speicherBelegt, speicherFrei) und
                 der Stand, der sich nicht speichern ließ (ungespeichertHalten: Rückfrage vor dem
                 Verlassen, überholt durch ein anderes Fenster) – genutzt vom Planlaufmanagement
    dates.ts     Fristen- und Datumsrechnung, Osterformel und gesetzliche Feiertage
                 Baden-Württembergs (ostersonntag, feiertageBadenWuerttemberg)
    tag.ts       Der heutige Tag für die Anzeige (useHeute): Nach Mitternacht zeichnet ein offenes
                 Fenster neu, ohne zu speichern (auch im Store des Planlaufmanagements)
    xlsx.ts      Erzeugt Excel-Arbeitsmappen ohne externe Abhängigkeit (mit Zellformaten, Filterpfeilen,
                 wiederholten Kopfzeilen und Fußzeile)
    xlsxLesen.ts Liest Excel- und CSV-Listen für die Importe (Zahlenformate aus Nullen wie „00000“
                 behalten führende Nullen; senkrecht verbundene Zellen nennt verbunden, gefüllt
                 werden sie hier nicht; Kopfzeile in den ersten 15 Zeilen – kopfzeileFinden, auf
                 Wunsch mit Pflichtfeldern: dann zählt ein Kopfblock nicht, und ohne erkannte Zeile
                 vermutet kopfzeileVermuten eine; ob die Zeile erkannt oder nur vermutet ist, sagt
                 kopfzeileErkennen –,
                 Spalten samt Zuordnung von Hand – spaltenZuordnen; datumPruefen unterscheidet unlesbare (auch ein
                 dreistelliges Jahr) und ungültige Daten wie den 31.02.; Blätter über ihre Beziehung r:id zugeordnet, nicht
                 über die Nummer im Dateinamen; Zellen ohne Zellbezug folgen auf die vorige)
    print.ts     Druckausgabe als Grundlage der PDF-Fassung; Seitenzahl im Seitenrand
                 (SEITENZAHL_IM_RAND)
    pwa.ts       Registrierung des Service Workers (danach „vorhalten“: Programmdateien für den
                 Offline-Start ablegen); Fassung des Builds und Prüfung auf eine neuere
    global.css   Koralle-Design: Tailwind (Theme, Utilities), Schrift Outfit, Design-Tokens für
                 hell und dunkel, Bausteinklassen (@layer components)
  gemeinsam/     Projektregister – der einzige Bestand, den sich die Bereiche teilen
    register.ts  Datenmodell, Laden/Speichern, gemeinsamer Zustand (useRegister, Ergebnis des
                 Speicherns: useRegisterSpeicherZustand; nicht Gespeichertes übersteht das
                 Speichern eines anderen Fensters: eigeneAenderungenNachziehen)
    funktionskatalog.ts  Arten der Funktionen, Katalog der mitgelieferten Funktionen
                 (Bezeichnung, Gewerk, Kürzel, Art), Umbenennungen früherer Bezeichnungen,
                 gleichbedeutende Bezeichnungen für die Suche der Funktionsauswahl und den
                 Funktionen-Import des Planlaufmanagements (FUNKTIONS_SYNONYME, synonymVon) und
                 die Hilfen dazu (artVon,
                 funktionenVergleich, nachArt, kuerzelFuerGewerk, artAusText)
    FunktionsArten.tsx   Reiter je Art, Gruppenzeile, Auswahl der Art, Filter und Abzeichen des
                 Gewerks – für die Funktionslisten beider Bereiche
    abgleich.ts  Abgleich Bereich ↔ Register als reine Funktionen (uebertragen, abgleichen; einspielen
                 nach „Alles ersetzen“),
                 dazu „Übernehmen in …“ und das Archiv je Bereich (inBereichUebernehmen,
                 bereichArchivieren)
    useRegisterAbgleich.ts  Bindet den Store eines Bereichs an das Register
    useFremdeAenderung.ts   Lädt den Bestand nach, wenn ein anderes Fenster ihn speichert
    benutzer.ts  „Angemeldet als“ für alle Bereiche: Name, Kontaktdaten und Farbschema
                 (useBenutzer, istDunkel; ein neuer Name ohne Kontaktdaten leert sie)
    useBenutzerAbgleich.ts  Zieht den Namen in den Bestand eines Bereichs nach
    AngemeldetAls.tsx       Knopf in der Seitenleiste und Dialog „Angemeldet als“ (von außen
                            zu öffnen mit angemeldetAlsOeffnen)
    ProjektBereiche.tsx     Marken „Auch in“, Projekte aus anderen Bereichen, Archiv
                            (Archivieren, Aus dem Archiv holen), Beteiligte
    RegisterHinweis.tsx     Hinweis in jedem Bereich, wenn sich das Register nicht lesen oder
                            nicht speichern lässt
    gemeinsam.css           Gestaltung dieser Bausteine (Präfix gem-)
  bereiche/
    planlauf/    Bereich „Planlaufmanagement“
      index.tsx  Einstiegspunkt samt Datenbestand des Bereichs
      App.tsx    Seitenleiste, Kopfzeile und Auswahl der Ansicht
      domain/    Fachlogik ohne UI-Bezug
        types.ts     Datenmodell (Projekt, Rolle, Kontakt, Plan, Vorlage, Planlauf …)
        ablauf.ts    Ablaufverfolgung – die einzige Auflösung der Ziele, parallele Blöcke
                     (samt Namen), Zweige, Ausstiege, Rücksprünge, anstehende Schritte,
                     Einfügestellen
        zaehlweise.ts  Zählweise der Fristen (stets Arbeitstage): Zählen,
                     Texte mit Einheit („5 Arbeitstage überfällig“), Vorlaufzeit „Demnächst fällig“,
                     Verzug gegenüber der Basis (basisVerzugText), Verschiebung in Worten
                     (verschiebungText), was an einem Soll von Hand
                     auffällt (sollAuffaelligkeit – nur für die Hinweise der Dialoge)
        feiertage.ts Freie Tage eines Projekts: Vorgabe für neue Projekte, Zeiträume, Anzeige,
                     Hinweis bei fehlenden Feiertagen (feiertageEingetragen), Vorschau der
                     Verschiebungen, freie Tage eines Zeitraums als Text (freieTageZwischen)
        engine.ts    Fristenrechnung ab dem tatsächlichen Eingang, Rücksprung mit Historie,
                     Ampel, Verzug, gewichteter Fortschritt, To-Dos (eigene nach anEigenePerson),
                     Zuständigkeiten (zustaendigeRolle, kontaktFuerRolleUndGewerk; rolleFuerSchritt
                     für die Seite); Eingang des ersten Schritts (istErsterSchritt,
                     ersterSchrittOffen), ersatzlos abgebrochener Lauf (ersatzlosAbgebrochenerLauf)
        simulation.ts  Simulation eines Laufs: Prognose, Basisplan (ab dem früheren von Start und
                     Eingang Soll, eingangSollDesBasisplans, basisplanEnde, basisVerlegen),
                     Rückwärtsrechnung
        nachweis.ts  Terminnachweis – Verzug gegenüber dem Basisplan je Seite („Kalender
                     geändert“ beim Auftraggeber, Person mit Firma: personMitFirma; ein
                     abgebrochener Lauf mit dem Stand am Abbruchtag); je Lauf
                     zwischengespeichert, daraus Freigabe, Ende und Verzug der Planlaufliste
                     (freigabeVon, laufTermineImProjekt) und der Tag, an dem ein
                     abgeschlossener Lauf endete (laufEnde)
        protokoll.ts Änderungsprotokoll der Planläufe (protokollNachziehen); Änderungen der freien
                     Tage seit dem Basisplan für den Terminnachweis (freieTageSeitBasis)
        pruefbericht.ts  Prüfbericht zur formalen Prüfung (freiwillig, unabhängig vom Schritt,
                     nur als PDF; gespeichert wird nur der Tag, RunStep.pruefberichtErstellt):
                     Prüfpunkte, Urteil je Unterlage, Mängel ohne mangelhafte Unterlage
                     (maengelOhneUnterlage), Ergebnis, Vorbelegung,
                     Druckfassung (pruefberichtHtml, PRUEFBERICHT_STIL)
        bestand.ts   Ablauf von mutate (Basisplan nachtragen: basisNachtragen; laufender Planlauf
                     eines Plans im gebündelten Verzeichnis ist sein eigener:
                     eigeneLaeufeNachziehen, auch beim Laden), Termine ab heute
                     für die Anzeige eines offen gebliebenen Fensters (termineAb), Löschen mit
                     Löschvermerk, Sammelaktionen (auch Soll vorgeben – Datum oder Verschiebung –
                     und zurücknehmen: sollStand, sollVorgeben, sollZuruecknehmen), herausgelöster
                     Plan (herausgeloesterPlan, Text der Rückfrage: herausloesenText),
                     Funktionen ändern (funktionAendern,
                     standardFunktionAendern – Umbenennen zieht Schritte und E-Mail-Regeln mit)
        besetzung.ts Besetzung der Funktionen eines Projekts: Funktion besetzen, Person ersetzen,
                     Besetzung aufheben (besetzungAufheben), Person schon im Projekt, geänderte
                     Angaben (was eine neue Person von der bisherigen übernimmt), Wechsel offener
                     Schritte, Lücken der Zuständigkeit
                     (schritteOhneZustaendige, zustaendigkeitsLuecken)
        funktionErkennen.ts  Funktion aus dem Text einer Liste erkennen (volle Bezeichnung, Kürzel,
                     gleichbedeutende Bezeichnung) und ähnliche vorschlagen – Funktionen-Import
        gewerkNamen.ts  Gewerk im Text einer Liste („Planer LST“, „Planer Oberleitung“) – für die
                     Vorschläge des Funktionen-Imports
        personenName.ts  Voller Name in einer Zelle: in Anrede, Vor- und Nachname trennen, mit
                     einer vorhandenen Person abgleichen – Funktionen-Import; Vergleich zweier
                     Namen (namenSchluessel) auch für empfaenger.ts
        abgleich.ts  Selektiver Abgleich mit einer Sicherung: Elemente, Vorbelegung, Übernehmen
        abgleichEintraege.ts  Einträge und Planläufe darin: welche Seite gilt, Warnungen, „im
                     Bestand weiter“, Unterschiede mit ihren Werten
        abgleichLoeschungen.ts  Was die Sicherung gelöscht hat und der Bestand noch führt: Zeilen,
                     Folgen, Löschen auch hier
        terminrechner.ts  Späteste Übergabe bzw. Ende des Planlaufs aus einem Workflow (freie
                     Tage: terminrechnerFeiertage, für die Rechnung geänderte Fristen: terminMitFristen,
                     Vergleich: imStandardverlauf)
        workflowGraph.ts  Gliederung, Bearbeitung und Prüfung eines Workflows für den Editor,
                     Reihenfolge des Ablaufbilds (bildFolge)
                     (blockbewusst; pruefen meldet auch unbekannte Funktionen,
                     aehnlicheBezeichnung schlägt die gemeinte vor, dazu Nacharbeit, die den
                     Planlauf beendet, wirkungslose Entscheidungen und Schleifen ohne Ausgang)
        abschluss.ts Statuswechsel, Wieder öffnen (samt Verursacher), ob eine Nachweis-Nr.
                     verlangt wird und womit die Dialoge sie vorbelegen (braucheNachweis,
                     nachweisVorbelegung), Einfügen eines Schritts samt Nachweis und den
                     Schritten, die er unterbricht
        empfaenger.ts  Wer ist dieselbe Person (personSchluessel – Sammel-E-Mail, Gliederung und
                     Filter der Fristenliste) und was ist bei ihr im Projekt sonst noch
                     überfällig (weitereUeberfaellige, Hinweis im E-Mail-Dialog)
        email.ts     Platzhalter und Aufbereitung der Vorlagen, Sammel-E-Mail, Versandmail,
                     auslösende Entscheidung eines Schritts (ausloeserVon, {{ausloeser.…}}),
                     Freigabe-Nr. und Freigabedatum eines Planlaufs (freigabeNummer,
                     freigabeDatum, {{freigabe.nr}}, {{freigabe.datum}}), vermerkte E-Mails
                     eines Schritts (emailsVon, ihre Art emailArt) und was davon als
                     Erinnerung zählt (erinnerungenVon), schon vorbereitete
                     Versandmail (versandmailVorbereitet); Übergabe an Outlook nur über mailto
                     (mailLinks – für eine zu lange E-Mail auch die Verknüpfung ohne Text,
                     mailtoOhneText) und nur an E-Mail-Adressen (empfaengerAdressen); offener
                     Ordnername der Versandmail (ordnernameOffen); Vorwahl der Vorlage einer
                     Erinnerung (vorlageVorschlagen für einen Schritt,
                     sammelVorlageVorschlagen für mehrere; istSammelVorlage: mit {{liste}};
                     istEinzelvorlage: für genau einen Schritt geschrieben); Füllen der Platzhalter
                     samt Klammer bzw. Strich um eine fehlende Nummer (fuelleVorlage)
        mailRegeln.ts  E-Mail-Regeln der Workflows: Vorbelegung, Auswertung nach einem Abschluss
                     (mailVorschlaege – auch, was in eine gemeinsame E-Mail gehört),
                     Bearbeiten im Editor, Übernahme in laufende Planläufe; eigene Schritte
                     (anEigenePerson, eigenerVersandschritt); fest gewählte Vorlagen
                     (vorlageVerwendetIn für „Vorlage löschen?“, vorlageFehlt); Vorlage einer
                     Versandmail (istVersandVorlage, versandVorlageWaehlen)
        workflowVergleich.ts  Ein Planlauf gegen seinen Workflow: welche Schritte „Abweichung“
                     heißen (abweichendeSchritte), welche ihm fehlen (fehlendeSchritte) und ob der
                     Workflow seit dem Start geändert wurde (folgtFruehererFassung); dafür, wann
                     sich der Ablauf eines Workflows zuletzt geändert hat (ablaufStandNachziehen)
        uebersicht.ts  Gliederung und Zeilenwerte der Planlaufliste – auch für den Export –, ihr
                     Status (statusWert); Planlauf und Stand je Eintrag der Planliste
                     (planlaufZeilen)
        export.ts    Kurz- und Langfassung für Excel und PDF (Kurzfassung auf Wunsch mit
                     Freigabe-Nr. und Terminen aus dem Terminnachweis); Gemeinsames aller Excel-Blätter
                     des Exports (blattMitFilter)
        chronik.ts   Umfang „Chronik“ des Exports: Ereignisse eines Zeitraums aus Ausführungen,
                     E-Mails und Änderungsprotokoll (Art der Einträge), dazu die Nachträge zu
                     früheren Zeiträumen (erst im Zeitraum erfasst), Filter, Excel und PDF
        terminmatrix.ts  Umfang „Terminmatrix“ des Exports (nur Excel): je Plan eine Zeile, je
                     Schritt eine Spalte, Ist bzw. Soll
        importVorlagen.ts  Spalten und Schreibweisen der Excel-Vorlagen und die Regeln, nach denen beide
                     Importe lesen: planSpalten (weitere Schreibweisen nur für leere Felder, „Nummer“
                     nur als Rückfall) und funktionsSpalten („Nr.“ nur rechts von „Straße“ als
                     Hausnummer); dazu exportAusKaPlan (Langfassung ist keine Planliste),
                     nichtErkannteAngaben (Titel oder Eingang Soll gingen verloren) und die
                     Beispielzeilen der Vorlagen samt ihrer Erkennung (istPlanBeispiel,
                     istFunktionsBeispiel, ohneBeispielVermerk)
        importTabelle.ts  Blatt und Kopfzeile beider Excel-Importe: Blätter zur Wahl und Vorwahl
                     (blaetterMitListe, blattVorwahl), Kopfzeile erst an den weiteren Schreibweisen
                     erkannt (mitWeiterenErkennen), Tabelle eines Blatts (importTabelle – mit dem
                     Kennzeichen vermutet: eine nur vermutete Kopfzeile liest der Import erst nach
                     der Bestätigung in „Spalten zuordnen“, Meldung vermutetText), mit
                     welcher Zuordnung von Hand der Dialog ein Blatt liest (blattFuerDialog), was
                     sich das Projekt davon beim Übernehmen merkt (spaltenMerken) und die Zeilen
                     unter der Kopfzeile mit den Werten verbundener Zellen (datenZeilen)
        markierung.ts  Stern am Projekt: welche aktiven Projekte ohne ihn fehlen (ohneStern), was
                     dort überfällig ist (ueberfaelligOhneStern), wann ein neues ihn bekommt
                     (neuesProjektMarkieren); Reihenfolge der Projekte (nachProjektnummer)
        seed.ts      Funktionen aus dem Funktionskatalog, Standard-Prozessketten und Demodaten
        register.ts  Sicht für das Projektregister und Übernahme von dort
        pflichtenheft.ts  Pflichtenheft: Platzhalter, Kapitelschlüssel und -verweise, Kapitel mit
                     ihren Unterkapiteln verschieben und einfügen, Ansprechpartner,
                     Unterschriften, Prüfliste „Vor der Ausgabe prüfen“, Ausgaben (Stand und
                     Änderungen), Druckfassung, Umstellung auf Fassung 20
        pflichtenheftVorlagen.ts  Mitgelieferte Vorlagen je Geschäftsbereich (mit Schlüsseln der
                     Abschnitte) und die Berichtigungen früherer Vorlagentexte
        ablaufDiagramm.ts  Ablaufdiagramm eines Workflows als SVG (Anlage „Planläufe“, Workflow drucken)
        workflowDruck.ts   Druckfassung eines Workflows: Papierformat (Vorwahl des kleinsten gut
                     lesbaren, papierVorwahl), Kopf, Ablaufdiagramm, Tabelle der Schritte
        plancodierung.ts   Plancodierung: Kataloge lesen und schreiben, mitgelieferte Kataloge,
                     Regel je Stelle (Text im Editor), doppelte Codierungen der Planliste (für
                     alle Einträge einmal gruppiert), Druckfassung
        planlisteImport.ts  Excel-Import der Planliste: Art lesen, Abgleich einer Zeile mit dem
                     Bestand (neu, ändert, neuer Index – auch am Ende der Plancodierung –,
                     unverändert), was nur für neue Einträge gilt, Schritte ohne Person,
                     Vergleich von Indizes (indexKern: was ein Index ohne Zutaten der Schreibweise
                     meint, gleicherIndexStand, indexVergleich, hoechsterIndex, geltendeZeile), ob
                     der erste Index nachgetragen wird (indexNachtragbar, auch im Eintragsdialog), was
                     die Datei nicht nennt (nichtInDerDatei), Gewerk der Datei (gewerkDerDatei),
                     Zeilen mit auffällig
                     wenig Angaben in zwei Stufen (auffaelligWenigAngaben: Zwischenüberschriften und
                     Summenzeilen; Zeilen nur mit Plancodierung und Titel), Planverzeichnis,
                     Planpaket, Eingang Soll und Planlauf der neuen Einträge (importEinordnung)
        planlisteAktionen.ts  Sammelaktionen der Planliste als reine Funktionen: Eingang Soll setzen
                     bzw. verschieben (eingangSollSetzen – samt den mitlaufenden Plänen eines
                     Verzeichnisses, auch für Eintragsdialog und Import), Planverzeichnis
                     zuordnen, nächster Index, wer neu startet
                     (nachWorkflow: wer schon mit dem gewählten Workflow läuft), herausgelöste Pläne,
                     die mit ihrem Verzeichnis gewählt sind (mitVerzeichnisGewaehlt)
        zustaendigkeitsMeldung.ts  Kurzmeldung, wer nach einer Änderung offene Schritte hat
                     („2 offene Schritte jetzt bei …“)
      store/
        storage.ts   Persistenz (localStorage), Migration, Rohkopie vor der Umstellung, Sicherung
        katalogUmstellung.ts  Umstellung eines Bestands auf den Funktionskatalog (Stammdaten 7):
                     Umbenennen samt Verweisen (auch der gemerkten Wahl des Funktionen-Imports),
                     Art, Vorlagen, Funktionen der Projekte, Gewerke
        speicherplatz.ts  Schätzung, wie viele Planläufe noch in den Speicher passen (Vorwarnung,
                     Vorschau des Planlisten-Imports, „Alles ersetzen“)
        store.tsx    Zentraler Zustand, alle Schreibzugriffe, Lade- und Speicherzustand; viele
                     Aktionen eines Vorgangs in einer Änderung (inEinerAenderung)
      lib/router.ts  Hash-Adressen unterhalb von #/planlauf (Übersicht unter #/planlauf selbst,
                     Statusfilter der Fristenliste unter #/planlauf/fristen/<filter>;
                     Herkunft eines Planlaufs als …/von/<Herkunft>); wie die Seite erreicht
                     wurde (Wechsel: Oberfläche, „Zurück“ im Planlauf, Browser)
      lib/listenZustand.ts  Zustand von Planliste, Reiter „Planläufe“ und Fristenliste für die
                     Dauer der Sitzung (useGemerkt) – steht nach der Rückkehr aus einem Planlauf
                     wieder da (rueckkehrIn), samt Rollposition und Fokus der geöffneten Zeile;
                     ebenso die Eingaben des Terminrechners, dort bei jedem Einstieg
                     (useImmerGemerkt); planlisteMitSuche belegt die Planliste mit der Suche
                     der Projektliste vor
      pages/         Ansichten (Übersicht, Fristen, Projekte, Workflows, Funktionen, Vorlagen,
                     Terminrechner, Projektreiter; projekt/pflichtenheft/ der Reiter
                     „Pflichtenheft“ mit Assistent, Ausgabe-Dialog und Prüfliste (Pruefliste.tsx),
                     projekt/Stammdaten.tsx die Karte „Stammdaten“,
                     projekt/ExportDialog.tsx der Dialog „Planläufe exportieren“ mit
                     projekt/ChronikFelder.tsx für den Umfang „Chronik“)
      components/    Fachliche Bausteine (common.tsx, WorkflowEditor, WorkflowDruck (Dialog
                     „Workflow drucken“), AblaufVorschau, EmailDialog,
                     PlanlaufListe, PaketDialog,
                     AuswahlLeiste (Leiste der Sammelaktionen von Planliste, Planläufen und
                     Fristenliste, unten im Fenster; AuswahlSprung: „Zu den Aktionen“ für die Tastatur),
                     GewerkFeld (Feld „Gewerk“ der Planliste mit dem Hinweis auf ein im Projekt
                     unbekanntes Gewerk – Eintragsdialog, Paketdialog, „Gewerk/Planungsphase …“),
                     BuendelnDialog, SicherungEinspielen, Abgleich,
                     Hinweisleisten, useErfolgsmeldung (Erfolg erst nach dem Speichern melden),
                     OhneSternHinweis (Überfälliges in Projekten ohne Stern, Übersicht und
                     Fristenliste), useSternUmschalten (Stern setzen und wegnehmen mit Kurzmeldung),
                     Terminnachweis, Protokoll, NeuZustaendig („E-Mail senden“), SammelErledigen,
                     SchrittStatus (Erledigt-Haken mit Antwort und Tag, Dialog „Schritt erledigen“),
                     SollHinweise (Wochentag und Hinweise zu einem Soll von Hand in „Soll vorgeben“
                     und „Schritt anpassen“), TerminAenderung („Datum setzen | Verschieben“, das Feld
                     „Verschieben um Arbeitstage“ und die Liste darunter – „Soll vorgeben“ und
                     „Eingang Soll …“), FristEingabe (Feld für ganze Tage: Frist eines Schritts
                     auch im Terminrechner, Vorlaufzeit „Demnächst fällig“),
                     PruefberichtDialog („Prüfbericht erstellen“ im Planlauf, Druck: pruefberichtDrucken),
                     SammelErinnern,
                     PlanlisteAktionen (Sammelaktionen samt „Planläufe abbrechen“ und die
                     Rückfragen zum Löschen, auch einzeln), SpaltenZuordnen („Spalten zuordnen …“ der Excel-Importe, dazu BlattAuswahl: das Feld „Tabellenblatt“),
                     AbbruchDialog („Planlauf abbrechen“), NeuerIndexDialog
                     („Neuer Index …“ und die Rückfrage „Index geändert“), IndexStaende
                     (Planläufe eines Eintrags je Index), FreieTage (Feiertage und freie Tage
                     in den Projekteinstellungen, Dialoge, Rückfrage beim Entfernen, Hinweis),
                     SeiteAuswahl, FunktionsFelder
                     (Dialog einer Funktion), FunktionsListe (Zelle einer Funktion in den Listen),
                     FunktionsAuswahl (Feld mit Suche für eine Funktion, auch nach
                     gleichbedeutenden Bezeichnungen – „Person hinzufügen“, Funktionen-Import,
                     Workflow-Editor samt Empfänger einer E-Mail-Regel, „Schritt anpassen“ und
                     „Schritt einfügen“ im Planlauf),
                     workflowAuswahl.ts (Workflow-Auswahl: Projektvarianten zuerst, zuletzt
                     verwendeter vorgewählt; Workflow aus dem Namen in einer Liste:
                     workflowNachName; angepasste Schritte je Workflow gemerkt),
                     Verwerfen (Rückfrage „Änderungen verwerfen?“ der Dialoge mit längerer
                     Eingabe; GeloeschtHinweis: in einem anderen Fenster gelöscht) …)
    baubetrieb/  Bereich „Baubetriebsplanung“ (erster Entwurf)
      index.tsx  Einstiegspunkt samt Datenbestand des Bereichs
      App.tsx    Seitenleiste, Kopfzeile und Auswahl der Ansicht
      domain/
        types.ts     Datenmodell (Projekt, Anmeldung, Workflow mit Status, Arten, AnnexVII, Richtlinienfristen)
        workflow.ts  Standard-Workflows je Phase, Nachschlagen von Status und Nachfolgern
        workflowPflege.ts  Workflows speichern, duplizieren, löschen – mit Prüfung belegter Status
        workflowGraph.ts   Standardverlauf, Abweichungen, Prüfung und Bearbeitungen für den Workflow-Editor
        fristen.ts   Fahrplanjahr, Terminfrist je Status, Ampel, Anmeldebedarf
        ablauf.ts    Statuswechsel, Übernahme mit Aufteilung, Status aus dem Import, Rücknahme, Sachstand
        bbpImport.ts Import aus BBPNeo: Lesen (je Anmelde-ID), Vorschau, Anwenden
        pzeImport.ts Import aus PzE: Lesen (Vorhaben Übersicht), Vorschau, Anwenden
        export.ts    Excel-Ausgabe des Monitors
        seed.ts      Richtlinienfristen (SKM, MKM abgeglichen, übrige Platzhalter) und Demodaten
        register.ts  Sicht für das Projektregister und Übernahme von dort
      store/         storage.ts (Laden, Migration, Rohkopie, Sicherung) und store.tsx (alle
                     Schreibzugriffe, Lade- und Speicherzustand)
      lib/router.ts  Hash-Adressen unterhalb von #/baubetrieb
      pages/         Übersicht, Termine, Projekte, Excel-Import (BbpImport, PzeImport), Projekt, Anmeldung,
                     Workflows (mit Editor), Fristen
      components/    Status- und Fristanzeigen, „Status ändern“ als Haken mit Auswahl (AufklappMenue),
                     Dialoge (Anmeldung, Statuswechsel, Nachhaken), grafischer Workflow-Editor mit
                     Punktkette der Liste (WorkflowEditor, AblaufVorschau, workflowEditor.css,
                     Präfix bb-wf-), Sicherung, Hinweisleisten
                     (Ladefehler, neuere Fassung, Speicher voll); baubetrieb.css (Präfix bb-)
    projektsteuerung/  Bereich „Projektsteuerung“ (erster Entwurf)
      index.tsx  Einstiegspunkt samt Datenbestand und Stylesheet des Bereichs
      App.tsx    Seitenleiste, Kopfzeile und Auswahl der Ansicht
      projektsteuerung.css  Gestaltung des Bereichs (Klassen mit Präfix ps-, nur Design-Tokens)
      domain/
        types.ts     Datenmodell (Projekt, Funktion mit Gewerk, Beteiligter, Protokoll mit TOPs, Einträgen
                     und Zeilen)
        protokoll.ts Reihen, Folgeprotokoll, Löschen (protokollLoeschen), Zeilen mit eigener Art
                     und Streichen, Aufgaben, Teilnehmende nachziehen samt „Verantwortlich“
                     (zuordnung, werMitziehen), Übernahme aus dem Protokoll-Tool
        beteiligteImport.ts  Excel-/CSV-Import der Projektbeteiligten (Spalten, Abgleich von Funktionen)
        punkte.ts    Offene Aufgaben der Protokolle mit Ampel
        todos.ts     Eigene To-Do-Liste: anlegen, erledigen, Ampel, zeitkritisch, Reihenfolge,
                     Übernahme aus dem Protokoll (todoAusAufgabe, inTodoListe)
        druck.ts     Druckfassungen (Protokoll, Beteiligtenliste) samt Gestaltung und Live-Fenster
        export.ts    Excel-Ausgabe und -Vorlage der Projektbeteiligten
        seed.ts      Funktionen aus dem Funktionskatalog, Standardlogos und Demodaten
        register.ts  Sicht für das Projektregister und Übernahme von dort
      store/         storage.ts (Laden, Aufbereiten, Umstellung auf den Funktionskatalog, Rohkopie,
                     Sicherung) und store.tsx (alle Schreibzugriffe, Lade- und Speicherzustand)
      lib/router.ts  Hash-Adressen unterhalb von #/projektsteuerung (Übersicht unter
                     #/projektsteuerung selbst)
      pages/         Übersicht, To-Do-Liste (Todos.tsx – auch Reiter im Projekt und Karte der
                     Übersicht), Projekte, Funktionen, Projekt mit Projektbeteiligten, Protokollen
                     (Liste und Editor) und To-Dos
      components/    Dialoge (Person, Funktion, Gewerk), Excel-Import, Logos, Sicherung, Ampel, Live-Druckansicht,
                     Hinweisleisten (Ladefehler, neuere Fassung, Speicher voll), Erledigt-Haken
                     mit kurzem Nachlauf der Zeile (erledigen.tsx)
```

Alte Lesezeichen aus der Fassung ohne Bereiche (`#/dashboard`, `#/projekt/<id>/<reiter>` …) werden
beim Aufruf auf `#/planlauf/…` umgelenkt und bleiben damit gültig.

Die Vorlagen des Logos liegen unter `public/logos/`, ihre Anleitung unter
`docs/LOGO-ANLEITUNG.md` (siehe [Logos](#logos)).

## Gestaltung

Die Oberfläche folgt dem **Koralle-Design** nach der Vorlage `KoralleDashboard.jsx` im
Wurzelverzeichnis (die Datei ist nur Vorlage und gehört nicht zum Build) – mit dem Blau von
Mailänder Consult statt Koralle als Markenfarbe, mit den Logos von KaPlan und mit einer
Menüleiste, die selbst eine Karte ist:

* **Flächen:** heller Seitengrund `#f2f2f4`, weiße Karten mit 24 px Rundung und weichem Schatten
  statt Rahmen, in Karten graue Kacheln; die Menüleiste ist eine solche Karte mit Abstand zum
  Fensterrand – in beiden Schemata –, der Seitenkopf steht ohne Balken auf dem Seitengrund –
  die Unterzeile klein über dem Titel.
* **Farben:** Die Markenfarbe ist das Blau von Mailänder Consult (`#24456e`) – aktiver Menüpunkt,
  Fortschrittsbalken, Symbolflächen, Verknüpfungen. Betont wird im selben Blau – abweichend von
  der Vorlage, die dafür Tinte (fast Schwarz) nimmt: Hauptknopf, gewählter Reiter, gewähltes
  Segment und aktueller Schritt haben die Fläche des aktiven Menüpunkts, der Tastaturfokus einen
  blauen Rahmen. In Tinte stehen die Schrift und die Kurzmeldungen. Die Ampel
  zeigt Grün (erledigt), Orange (fällig) und ein klares Rot (überfällig); überfällige Kennzahlen
  stehen als Karte im roten Verlauf. Blau-Türkis und Violett kennzeichnen laufend und
  Entscheidungen.
* **Schrift:** Outfit (in den Build gebündelt, es wird nichts von fremden Servern geladen);
  Überschriften in mittlerer Stärke, Beschriftungen klein und gedämpft, keine Versalien.
* **Formen:** Knöpfe, Kennzeichen, Suchfeld, Reiter und Segmente sind Pillen; Felder haben 12 px
  Rundung.
* **Eingabefelder:** Grau steht nur ein Platzhalter, der Beispiel oder Hinweis ist und beim Tippen
  verschwindet. Ein Vorschlag, der ohne Eingabe gilt – im Pflichtenheft die Unterschriften aus den
  Kontakten und die Bezeichnungen der Ansprechpartner-Zeilen und Gewerke, im Workflow-Editor die
  Antworten „Ja“/„Nein“, im Terminnachweis die Tage „0“ –, steht in Schriftfarbe wie ein
  Eintrag (`vorschlag` an `TextInput`). Gesperrte Felder (etwa der Projektname im Assistenten des
  Pflichtenhefts) zeigen ihren Wert ebenfalls in Schriftfarbe, auf grauer Fläche.
* **Symbole:** Lucide-Icons (`lucide-react`) über `Icon` in `src/shared/icons.tsx`.
* **Bewegung** (`framer-motion`, `src/shared/bewegung.tsx`): Anklickbare Karten und Kennzahlen
  heben sich beim Überfahren an, Kennzahlen zählen hoch, Fortschrittsbalken wachsen, die Fläche des
  aktiven Menüpunkts, des gewählten Segments und des gewählten Reiters (etwa im Projekt von
  „Planläufe“ zu „Pflichtenheft“) gleitet zur neuen Wahl, Ansichten blenden ein.
  Einträge einer Liste blenden ein und aus und gleiten an ihren neuen Platz, ein Haken oder Stern
  springt beim Umschalten kurz auf, und Karten lassen sich am Kopf per Ziehen umordnen (bisher in
  den To-Do-Listen der Projektsteuerung). Wandert ein Kapitel des Pflichtenhefts über seine Pfeile,
  rollt die Seite mit, und der Pfeil bleibt unter der Maus. Wer
  im Betriebssystem „Bewegung reduzieren“ gewählt hat, sieht die Endzustände ohne Verschiebung.
* **Hell und dunkel:** Die Vorgabe „Automatisch“ folgt wie in der Vorlage der Einstellung des
  Geräts; unter „Angemeldet als“ lässt sich das **Farbschema** fest auf „Hell“ oder „Dunkel“
  stellen. Das Logo von KaPlan hat für das dunkle Schema eigene, hellere Farben (siehe [Logos](#logos)).
* **Technik:** Tailwind 4 (`@tailwindcss/vite`) mit den Design-Tokens in `src/shared/global.css`;
  die Bausteinklassen aller Bereiche stehen in der Ebene `components`, Tailwind-Utilities gewinnen
  gegen sie.

Druck- und PDF-Fassungen (Planlauf-Export, Protokoll, Beteiligtenliste) sind Dokumente mit eigener
Gestaltung und vom Koralle-Design nicht berührt; die Druckansicht eines Protokolls bleibt ein
weißes Blatt. Die Oberfläche ist bis auf Telefonbreite (~400 px) nutzbar. Die Regeln für die
weitere Arbeit stehen in [`CLAUDE.md`](CLAUDE.md), Abschnitt „Designregeln“.

## Nächste Schritte (Ausblick)

* Ablösung von `storage.ts` durch eine Datenbank (z.B. PostgreSQL) samt API – das Datenmodell in
  `domain/types.ts` ist bereits auf Tabellen mit ID-Referenzen ausgelegt.
* Mehrbenutzerbetrieb auf einem gemeinsamen Datenbestand mit Anmeldung und Rechten je Rolle
  (heute sieht jeder Arbeitsplatz nur seinen lokalen Stand) – das Projektregister wäre die erste
  gemeinsame Tabelle.
* Automatischer Mailversand über SMTP statt `mailto:` inkl. Erinnerungslauf im Hintergrund.
* Dateiablage für die eigentlichen Plandateien (PDF/DWG) je Index.
* Auswertungen: Terminlisten, Planlieferlisten und projektweite Verzugsberichte als Export (heute
  gibt es den Terminnachweis je Planlauf).
