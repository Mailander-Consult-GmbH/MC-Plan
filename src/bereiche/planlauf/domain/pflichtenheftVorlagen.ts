/**
 * Mitgelieferte Vorlagen des Pflichtenhefts je Geschäftsbereich – Texte aus
 * den Muster-Pflichtenheften (Personenbahnhöfe: Hp Herbolzheim, Fahrweg:
 * Hochrheinbahn). Projektdaten stehen als Platzhalter darin (siehe
 * `PFLICHTENHEFT_PLATZHALTER` in pflichtenheft.ts). Jedes neue
 * Pflichtenheft entsteht aus der Vorlage seines Geschäftsbereichs
 * (`standardVorlage`); eigene Vorlagen gibt es nicht.
 *
 * Jeder Abschnitt der Vorlage trägt einen festen Schlüssel (`schluessel`), der
 * im Pflichtenheft bleibt: Verweise auf Kapitel stehen als Platzhalter
 * `{{kapitel.<schluessel>}}` im Text („siehe Kapitel {{kapitel.plancodierung}}“)
 * und nennen beim Ausgeben die Nummer, die das Kapitel dann hat – verschobene,
 * eingefügte oder entfernte Kapitel ziehen sie mit. Über den Schlüssel findet
 * das Pflichtenheft auch den Abschnitt der Vorlage wieder („Aus der Vorlage
 * einfügen …“, „Text der Vorlage wiederherstellen“). Gleichwertige Abschnitte
 * beider Vorlagen teilen einen Schlüssel (Personenbahnhöfe „Plannummerierung“
 * und Fahrweg „Plancodierung und Dateibenennung“ heißen `plancodierung`);
 * Schlüssel nie ändern – bestehende Pflichtenhefte verweisen darauf.
 *
 * Berichtigte Texte der Vorlage trägt `VORLAGE_BERICHTIGUNGEN` in bestehende
 * Pflichtenhefte nach – nur, wo die Stelle noch wörtlich lautet wie früher
 * (Umstellung auf Fassung 20, `pflichtenheftFassung20` in pflichtenheft.ts).
 * Seither berichtigte Texte (Adresse des zentralen SharePoint-Ordners,
 * Einzahl, Zeichensetzung) gelten nur für neue Pflichtenhefte: Nachgetragen
 * schlüge die nächste Ausgabe jedes davon betroffene Kapitel als geändert vor.
 * In vorhandene holt sie „Text der Vorlage wiederherstellen“.
 */
import { standardPlancodierung } from './plancodierung';
import { ROLLE_BVB, ROLLE_PL, ROLLE_PRST, ROLLE_PSV } from './seed';
import type { GeschaeftsbereichId, ID, PflichtenheftAbschnitt, PflichtenheftVorlage } from './types';

type AbschnittRoh = Omit<PflichtenheftAbschnitt, 'id' | 'text' | 'funktionen' | 'kontaktIds'> &
  Partial<Pick<PflichtenheftAbschnitt, 'text' | 'funktionen' | 'kontaktIds'>>;

/** Die Sätze der Planläufe, wie sie bis Fassung 19 in beiden Vorlagen standen (A-46) und heute stehen. */
const ABLAUFSCHEMEN_ALT =
  'Die Ablaufschemen geben Auskunft über die Anzahl der benötigten Fertigungen, den Adressaten der jeweils erforderlichen Weiterleitung, die für jeden Schritt maximal verfügbare Zeit, erforderliche E-Mail-Benachrichtigungen etc.';
const ABLAUFSCHEMEN =
  'Die Ablaufschemen und die Tabellen der Schritte geben Auskunft über den Adressaten der jeweils erforderlichen Weiterleitung, die für jeden Schritt maximal verfügbare Zeit, die erforderlichen Nachweise und die vorgesehenen E-Mail-Benachrichtigungen.';

/**
 * Zählweise der Fristen (NF-7) – fester Satz im Kapitel „Abwicklung der
 * Planläufe“ beider Vorlagen, ohne Platzhalter: KaPlan zählt Fristen stets in
 * Arbeitstagen (domain/zaehlweise.ts). Bestehende Pflichtenhefte erhalten ihn
 * nur über „Text der Vorlage wiederherstellen“ bzw. „Aus der Vorlage einfügen …“.
 */
const ZAEHLWEISE =
  'Alle Fristen zählen in Arbeitstagen – Montag bis Freitag ohne die Feiertage in Baden-Württemberg und ohne die freien Tage des Projekts.';

/** Personenbahnhöfe – nach dem Pflichtenheft Hp Herbolzheim (Jagst). */
const PERSONENBAHNHOEFE: AbschnittRoh[] = [
  {
    schluessel: 'einleitung',
    art: 'text',
    ebene: 1,
    titel: 'Einleitung',
    text: `Dieses Pflichtenheft gilt für das Projekt

**{{gNummer}} {{projektname}}**

der {{auftraggeber}} – Geschäftsbereich {{geschaeftsbereich}}.

Es regelt die Planläufe dieses Projekts sowie den dafür erforderlichen Datenaustausch und trifft formale Festlegungen bezüglich der Projektbezeichnungen, der Plancodierung, der Datenformate, der Schriftfelder etc. Die Vorgaben dieses Pflichtenheftes sind von allen beteiligten Projektverantwortlichen und deren Mitarbeitern einzuhalten.

Mailänder Consult (MC) ist von der {{auftraggeber}} mit dem Planlaufmanagement (PLM) beauftragt und überwacht damit die terminliche und formale Einhaltung der Vorgaben dieses Pflichtenheftes durch die Projektbeteiligten.`,
  },
  {
    schluessel: 'abwicklung',
    art: 'text',
    ebene: 1,
    titel: 'Abwicklung der Planläufe',
    text: `Die Projektleitung der {{auftraggeber}} hat entschieden, die Planläufe in digitaler Form durchzuführen. Deshalb erfolgen alle Prüfungen anhand der PDF-Daten der zu prüfenden Unterlagen. Unterschriften erfolgen mit fortgeschrittener elektronischer Signatur gemäß Signaturgesetz (Verordnung (EU) Nr. 910/2014).

Das Planlaufmanagement MC steuert und überwacht die Planläufe (siehe Anlage {{anlagePlanlaeufe}}) in formaler und terminlicher Hinsicht. Verteilungen und Übergaben von Plänen erfolgen in der Regel digital. Das Planlaufmanagement richtet dazu jedem am Planlauf Beteiligten ein SharePoint-Verzeichnis ‚Eingang‘ zum Herunterladen und ein SharePoint-Verzeichnis ‚Ausgang‘ zum Hochladen ein.

Das Planlaufmanagement stellt die genehmigten Unterlagen einschließlich der Prüfberichte und Freigabeschreiben auf dem zentralen SharePoint-Ordner {{sharepointZentral}} bereit. Alle Projektbeteiligten mit berechtigtem Interesse erhalten Lese-Zugriff auf diesen Ordner.

Alle Unterlagen sind mit einem eindeutigen Dateinamen zu kennzeichnen. Siehe dazu Kapitel {{kapitel.plancodierung}}.

Die verbindlich festgelegten Planläufe sind in Anlage {{anlagePlanlaeufe}} dargestellt. ${ABLAUFSCHEMEN} ${ZAEHLWEISE} Zwingend erforderliche Änderungen sind nur in Abstimmung mit dem Planlaufmanagement MC möglich.

Falls nach dem abgeschlossenen Planlauf Planänderungen erforderlich werden, so sind die geänderten Pläne auf Grundlage der letztgültigen Fassung zu erstellen und erneut in den Planlauf einzureichen. Die bei der Einarbeitung der Prüfergebnisse mit „gez. ….“ ins Schriftfeld übernommenen Unterschriften und Prüfanmerkungen sind zu entfernen.`,
  },
  {
    schluessel: 'plancodierung',
    art: 'text',
    ebene: 1,
    titel: 'Plannummerierung',
    text: `Alle erfassten Dokumente müssen einen eindeutigen Plancode erhalten. Über die Plancodierung ist jedem Dokument eine unverwechselbare Codierung und ein damit identischer Dateiname zugeordnet. Als Dateiname ist ausschließlich die Plancodierung entsprechend der Anlage {{anlagePlancodierung}} mit der Namenserweiterung .pdf zu verwenden, die auch im Schriftfeld der Unterlage eingetragen ist. Dies gilt sowohl für Pläne als auch für Planverzeichnisse, Listen, statische Berechnungen, Erläuterungsberichte etc.

Bei den bautechnischen Gewerken werden Änderungen durch einen Index gekennzeichnet.
Bei den STE-Gewerken (VV BAU-STE) werden erstmals herausgegebene Dokumente als Ausgabe Nr. 1 bezeichnet. Diese Nummer wird mit jeder Planänderung erhöht.

Die erfolgten Prüf- und Genehmigungsschritte werden im Dateinamen dokumentiert. Dazu hängt der für den letzten Schritt Verantwortliche dem Dateinamen ein entsprechendes Kurzzeichen an. Nach der Freigabe zur bautechnischen Prüfung erhält ein Dokument den Anhang ‚_BVB1‘, nach der Prüfung durch den Prüfsachverständigen zusätzlich ‚_PSV‘, nach der BVB-Freigabe zusätzlich ‚_BVB2‘ und nach erfolgter Genehmigung der Bauausführung noch ‚_PL‘.

Zulässige Zeichen für Dateinamen sind die Buchstaben a – z und A – Z, Ziffern, Bindestriche und Unterstriche. Nicht zulässig sind Umlaute, Sonderzeichen, Leerzeichen und Interpunktionen.`,
  },
  {
    schluessel: 'aenderungen',
    art: 'text',
    ebene: 1,
    titel: 'Änderungen am Pflichtenheft',
    text: `Soweit sich aus der Projektabwicklung die Notwendigkeit zu Änderungen an diesem Pflichtenheft ergibt, werden diese von Mailänder Consult in Abstimmung mit der Projektleitung {{auftraggeber}} eingepflegt und das Pflichtenheft erneut digital an die Beteiligten verteilt.
Alle Änderungen werden im Änderungsindex (Anlage {{anlageAenderungsindex}}) dargestellt.`,
  },
  { schluessel: 'ansprechpartner', art: 'text', ebene: 1, titel: 'Ansprechpartner' },
  { schluessel: 'plm', art: 'plm', ebene: 2, titel: 'Planlaufmanagement und Pflichtenheft' },
  { schluessel: 'projektleitung', art: 'ansprechpartner', ebene: 2, titel: 'Projektleitung', funktionen: [ROLLE_PL] },
  { schluessel: 'bvb', art: 'ansprechpartner', ebene: 2, titel: 'Bauvorlageberechtigte (BVB)', funktionen: [ROLLE_BVB] },
  {
    schluessel: 'pruefer',
    art: 'ansprechpartner',
    ebene: 2,
    titel: 'Planprüfer / Prüfingenieure',
    funktionen: [ROLLE_PSV, ROLLE_PRST, 'Schweißtechnischer Prüfer', 'Vermessungsprüfer', 'Erdungsprüfer'],
  },
  { schluessel: 'fachspezialisten', art: 'ansprechpartner', ebene: 2, titel: 'Fachspezialisten', funktionen: ['Fachspezialist'] },
  {
    schluessel: 'beteiligte',
    art: 'text',
    ebene: 1,
    titel: 'Weitere Projektbeteiligte',
    text: 'Weitere Projektbeteiligte sind der jeweils aktuellen Projektbeteiligtenliste zu entnehmen.',
  },
  {
    schluessel: 'planer',
    art: 'text',
    ebene: 1,
    titel: 'Verpflichtungen der Planer',
    text: `Die Planer benennen gegenüber dem Planlaufmanagement MC einen verantwortlichen Ansprechpartner (Planungskoordinator AN) zur Abstimmung aller den Planlauf betreffenden Belange. In einzelnen Gewerken kann diese Funktion durch den Qualitätsprüfer des AN wahrgenommen werden.

Dieser Planungskoordinator unterschreibt im Schriftfeld jedes Planes bereits auf dem ersten zur Prüfung vorgelegten Exemplar. Den eingereichten Ausführungsunterlagen ist grundsätzlich der Prüfbericht der internen Qualitätsprüfung beizufügen; dies ist Voraussetzung für die Prüfbarkeit von Unterlagen.

Die Planungskoordinatoren vertreten gegenüber dem Planlaufmanagement MC auch ihre sämtlichen Nachunternehmer.
Zur vorausschauenden Steuerung erhält das Planlaufmanagement MC vom Planungskoordinator AN eine Planlieferliste, aus der die Planliefertermine des Planers und die Zusammensetzung der einzelnen Planpakete hervorgehen.

Die aktuelle Planlieferliste ist durch den Planungskoordinator AN zum Beginn jedes Monats unaufgefordert dem Planlaufmanagement MC zu übermitteln.`,
  },
  {
    schluessel: 'plandaten',
    art: 'text',
    ebene: 1,
    titel: 'Digitale Plandaten',
    text: `Der Austausch digitaler Pläne und Dokumente im Rahmen des Planlaufmanagements erfolgt grundsätzlich im PDF/A-Format. Die PDF/A-Dateien sind mit einer Auflösung von 300 dpi zu erstellen. Als Dateiname ist ausschließlich die eindeutige Plancodierung mit der Namenserweiterung .pdf zu verwenden, die auch im Schriftfeld der Unterlage eingetragen ist.

Digitale Planprüfungen erfolgen ausschließlich auf der Grundlage von PDF/A-Dateien. Ein eventueller Austausch von bearbeitbaren Daten (DWG, DGN etc.) erfolgt gegebenenfalls in selbständiger Abstimmung zwischen den Planern.`,
  },
  {
    schluessel: 'schriftfeld',
    art: 'text',
    ebene: 1,
    titel: 'Schriftfeld',
    text: `Alle Pläne sind abhängig vom Gewerk mit den im Regelwerk der DB aktuell vorgeschriebenen Schriftfeldern zu versehen. Im Schriftfeld anzugeben sind unter anderem:

**{{station}} ({{stationKuerzel}})  ·  Strecke {{streckenNummern}}  ·  Stations-km {{stationsKm}}  ·  Bahnhofs-Nr. {{bahnhofsNummer}}**`,
  },
  {
    schluessel: 'strecken',
    art: 'text',
    ebene: 1,
    titel: 'Streckennummern, Kilometrierung und Lage- und Höhenbezug',
    text: `Folgende Strecken sind von den Planungen im Projekt betroffen:

{{strecken}}

Trassendaten zur Bestimmung der verbindlichen Kilometrierung, das zugrunde zu legende Lage- und Höhensystem sowie Festpunkte sind über das Portal IPID zu beziehen beim Datenmanagement {{region}} der {{auftraggeber}}.`,
  },
  { schluessel: 'anlagen', art: 'anlagen', ebene: 1, titel: 'Anlagenverzeichnis' },
];


/** Fahrweg – nach dem Pflichtenheft Ausbau und Elektrifizierung der Hochrheinbahn (Planläufe mit Eplass). */
const FAHRWEG: AbschnittRoh[] = [
  {
    schluessel: 'einleitung',
    art: 'text',
    ebene: 1,
    titel: 'Einleitung',
    text: `Dieses Pflichtenheft gilt für das Projekt

**{{gNummer}} {{projektname}}**

der {{auftraggeber}}.

Es regelt die Planläufe dieses Projekts sowie den dafür erforderlichen Datenaustausch und trifft formale Festlegungen bezüglich der Projektbezeichnungen, der Plancodierung, der Datenformate, der Schriftfelder etc.

Die Vorgaben dieses Pflichtenheftes sind von allen beteiligten Projektverantwortlichen und deren Mitarbeitern einzuhalten.

Mailänder Consult (MC) ist von der {{auftraggeber}} mit dem Planlaufmanagement (PLM) beauftragt und überwacht damit die terminliche und formale Einhaltung der Vorgaben dieses Pflichtenheftes durch die Projektbeteiligten.`,
  },
  {
    schluessel: 'abwicklung',
    art: 'text',
    ebene: 1,
    titel: 'Abwicklung der Planläufe mit Eplass',
    text: `Die Projektleitung der {{auftraggeber}} hat entschieden, die Planläufe der HOAI-Leistungsphase 5 ({{planungsphase}}) digital mit der internetbasierten Projektplattform System Eplass durchzuführen. Hierbei erfolgen alle Prüfläufe, Freigaben und Genehmigungen der einzelnen Fachgewerke in digitaler Form innerhalb des Systems Eplass durch die jeweils freigeschalteten Benutzer (Planprüfer, Fachprüfer, Bauvorlageberechtigte, Projektleitung je nach Workflow).

Erforderliche Unterschriften erfolgen mit fortgeschrittener elektronischer Signatur gemäß Signaturgesetz (Verordnung (EU) Nr. 910/2014).

Das Planlaufmanagement MC steuert und überwacht die Planläufe (siehe Kapitel {{kapitel.planlaeufe}} und Anlage {{anlagePlanlaeufe}}) in formaler und terminlicher Hinsicht zusätzlich in einer gesonderten Planverfolgungsliste (PVL), um den jeweils Beteiligten im Gesamtprozess des Planlaufmanagements bedarfs- und termingerecht eine Orientierungshilfe und klare Gesamtübersicht beizustellen. Diese PVL ist im Regelfall das zentrale Dokument der Planungsbesprechungen.

Verteilungen und Übergaben von Plänen erfolgen innerhalb des Eplass-Systems digital über eine interne und E-Mail-basierte Mitteilung an die Workflow-Teilnehmer.

Die Erstellung von genehmigten Papier-Planunterlagen kann hierbei zusätzlich in Abstimmung mit den einzelnen Gewerken erfolgen (z. B. Abnahmeprüfpläne STE).

Das Änderungsmanagement (wie Fehlerbereinigungen, Anpassungen, Änderungsmitteilungen STE, Ablehnung durch Planprüfer etc.) erfolgt ebenfalls automatisiert im System Eplass. Planunterlagen werden mit Hilfe der Plancodierung im Falle eines erneut erforderlichen Uploads eindeutig durch einen fortlaufenden Index gekennzeichnet. Der Workflow beginnt in diesem Falle erneut.

Der vollständige Workflow aller Gewerke ist in den Anlagen {{anlagePlanlaeufe}} ff. dargestellt. ${ZAEHLWEISE}`,
  },
  {
    schluessel: 'plancodierung',
    art: 'text',
    ebene: 1,
    titel: 'Plancodierung und Dateibenennung',
    text: `Zur Gewährleistung einer korrekten und automatisierten Gewerke- und Infrastrukturzuordnung der Planunterlagen in das Eplass-System und den Upload der Daten in die zugehörige Projektgliederung ist zwingend eine vorabgestimmte Plancodierung zu verwenden. Die Pläne sind somit jederzeit mit einem eindeutigen Dateinamen gekennzeichnet.

Alle erfassten Dokumente müssen eine eindeutige Plancodierung erhalten. Über die Plancodierung ist jedem Dokument eine unverwechselbare Codierung und ein damit identischer Dateiname zugeordnet. Als Dateiname ist ausschließlich die Plancodierung entsprechend der Anlage {{anlagePlancodierung}} mit der Namenserweiterung .pdf zu verwenden, die auch im Schriftfeld der Unterlage einzutragen ist. Dies gilt sowohl für Pläne als auch für Planverzeichnisse, Listen, statische Berechnungen, Erläuterungsberichte etc.`,
  },
  {
    schluessel: 'aenderungen',
    art: 'text',
    ebene: 1,
    titel: 'Änderungen am Pflichtenheft',
    text: `Soweit sich aus der Projektabwicklung die Notwendigkeit zu Änderungen an diesem Pflichtenheft ergibt, werden diese von Mailänder Consult in Abstimmung mit der Projektleitung {{auftraggeber}} eingepflegt und das Pflichtenheft erneut digital an die Beteiligten verteilt.

Alle Änderungen werden im Änderungsindex (Anlage {{anlageAenderungsindex}}) dargestellt.`,
  },
  { schluessel: 'ansprechpartner', art: 'text', ebene: 1, titel: 'Ansprechpartner' },
  { schluessel: 'plm', art: 'plm', ebene: 2, titel: 'Planlaufmanagement und Pflichtenheft' },
  { schluessel: 'projektleitung', art: 'ansprechpartner', ebene: 2, titel: 'Projektleitung', funktionen: [ROLLE_PL] },
  { schluessel: 'egPruefung', art: 'ansprechpartner', ebene: 2, titel: 'EG-Prüfung', funktionen: ['Benannte Stelle', 'Bestimmte Stelle'] },
  { schluessel: 'bvb', art: 'ansprechpartner', ebene: 2, titel: 'Bauvorlageberechtigte (BVB)', funktionen: [ROLLE_BVB] },
  {
    schluessel: 'pruefer',
    art: 'ansprechpartner',
    ebene: 2,
    titel: 'Planprüfer / Prüfingenieure',
    funktionen: [ROLLE_PSV, 'Geotechnischer Prüfer', 'Schweißtechnischer Prüfer', 'Vermessungsprüfer', ROLLE_PRST],
  },
  {
    schluessel: 'beteiligte',
    art: 'text',
    ebene: 1,
    titel: 'Weitere Projektbeteiligte',
    text: 'Weitere Projektbeteiligte sind der jeweils aktuellen Projektbeteiligtenliste zu entnehmen.',
  },
  {
    schluessel: 'planer',
    art: 'text',
    ebene: 1,
    titel: 'Verpflichtungen der Planer',
    text: `Die Planer benennen gegenüber dem Planlaufmanagement MC einen verantwortlichen Ansprechpartner (Planungskoordinator AN) zur Abstimmung aller den Planlauf betreffenden Belange.

Dieser Planungskoordinator unterschreibt im Schriftfeld jedes Planes bereits auf dem ersten zur Prüfung vorgelegten Exemplar und bestätigt am Ende des Planlaufs durch seine Unterschrift die ordnungsgemäße Gleichstellung der Pläne.

Den eingereichten Ausführungsunterlagen ist grundsätzlich der Prüfbericht der internen Qualitätsprüfung beizufügen; dies ist Voraussetzung für die Prüfbarkeit von Unterlagen.

Die Planungskoordinatoren vertreten gegenüber dem Planlaufmanagement MC auch ihre sämtlichen Nachunternehmer.

Zur vorausschauenden Steuerung erhält das Planlaufmanagement MC vom Planungskoordinator AN eine Planlieferliste, aus der die Planliefertermine des Planers und die Zusammensetzung der einzelnen Planpakete hervorgehen.

Die aktuelle Planlieferliste ist durch den Planungskoordinator des AN zum Beginn jedes Monats unaufgefordert dem Planlaufmanagement MC zu übermitteln.`,
  },
  {
    schluessel: 'planlaeufe',
    art: 'text',
    ebene: 1,
    titel: 'Planläufe',
    text: `Die verbindlich festgelegten Planläufe sind in Anlage {{anlagePlanlaeufe}} dargestellt. ${ABLAUFSCHEMEN} Zwingend erforderliche Änderungen sind nur in Abstimmung mit dem Planlaufmanagement MC möglich.`,
  },
  {
    schluessel: 'plandaten',
    art: 'text',
    ebene: 1,
    titel: 'Digitale Plandaten',
    text: `Der Austausch digitaler Pläne und Dokumente im Rahmen des Planlaufmanagements erfolgt grundsätzlich im PDF-Format. Die PDF-Dateien sind mit einer Auflösung von 300 dpi zu erstellen. Zur Benennung der Dateien siehe Kapitel {{kapitel.plancodierung}}.

Digitale Planprüfungen erfolgen ausschließlich auf der Grundlage von PDF-Dateien. Ein eventueller Austausch von bearbeitbaren Daten (DWG, DGN etc.) erfolgt gegebenenfalls in selbständiger Abstimmung zwischen den Planern.`,
  },
  {
    schluessel: 'schriftfeld',
    art: 'text',
    ebene: 1,
    titel: 'Schriftfeld',
    text: `Alle Pläne sind abhängig vom Gewerk mit den im Regelwerk der DB aktuell vorgeschriebenen Schriftfeldern zu versehen. Im Schriftfeld anzugeben sind unter anderem:

**{{strecken}}**`,
  },
  {
    schluessel: 'strecken',
    art: 'text',
    ebene: 1,
    titel: 'Streckennummern, Kilometrierung, Lage- und Höhenbezug',
    text: `Folgende Strecken sind von den Planungen im Projekt betroffen:

{{strecken}}

Trassendaten zur Bestimmung der verbindlichen Kilometrierung, das zugrunde zu legende Lage- und Höhensystem sowie Festpunkte sind vom Planer über das System IPID zu beziehen bei der {{auftraggeber}}, Datenmanagement {{region}}.`,
  },
  { schluessel: 'anlagen', art: 'anlagen', ebene: 1, titel: 'Anlagenverzeichnis' },
];

const WORKFLOW_HINWEIS_ANFANG = `Der Planlaufbeginn ist vom Planungsverantwortlichen des AN so einzutakten, dass die genehmigten Pläne spätestens 6 Wochen vor Baubeginn beim EBA vorliegen.

Hinweis: Der dargestellte Zeitbedarf berücksichtigt nicht die Planungszeiten des Ausführungsplaners. Außerplanmäßige Korrekturläufe sind im Zeitbedarf nicht berücksichtigt.`;

/**
 * Hinweis unter jedem Ablaufdiagramm je Geschäftsbereich. Der Satz zur
 * Weitergabe der Unterlagen folgt dem Übergabeweg des Kapitels „Abwicklung
 * der Planläufe“: Fahrweg innerhalb des Eplass-Systems (FE-13),
 * Personenbahnhöfe per E-Mail oder Datenaustauschplattform. Bestehende
 * Pflichtenhefte behalten ihren Hinweis – er lässt sich im Feld „Hinweis unter
 * jedem Ablaufdiagramm“ ändern.
 */
const WORKFLOW_HINWEIS: Record<GeschaeftsbereichId, string> = {
  personenbahnhoefe: `${WORKFLOW_HINWEIS_ANFANG}

Die Weitergabe der digitalen Unterlagen erfolgt per E-Mail oder über die Datenaustauschplattform der Mailänder Consult GmbH.`,
  fahrweg: `${WORKFLOW_HINWEIS_ANFANG}

Die Weitergabe der digitalen Unterlagen erfolgt innerhalb des Eplass-Systems über eine interne und E-Mail-basierte Mitteilung an die Workflow-Teilnehmer.`,
};

/** Bezeichnungen der mitgelieferten Gewerke (die des Funktionskatalogs) in den Ansprechpartnern. */
const VORLAGE_GEWERKNAMEN: Record<string, string> = {
  EEA: 'EEA 50 Hz',
  KIB: 'Konstruktiver Ingenieurbau',
  LST: 'Leit- und Sicherungstechnik',
  OB: 'Oberbau',
  OLA: 'Oberleitungsanlagen',
  PT1: 'Leit- und Sicherungstechnik PT1',
  PT2: 'Leit- und Sicherungstechnik PT2',
  TK: 'Telekommunikation',
  VA: 'Verkehrsanlagen',
};


/**
 * Text unter dem Titel des Deckblatts je Geschäftsbereich. Die Station steht
 * dort nicht eigens – sie ist in der Regel Teil des Projektnamens.
 */
const DECKBLATT: Record<GeschaeftsbereichId, string> = {
  personenbahnhoefe: `Projekt {{gNummer}}

**{{projektname}}**`,
  fahrweg: `Projektnummer {{gNummer}}

**{{projektname}}**

{{streckenabschnitte}}`,
};

const ABSCHNITTE: Record<GeschaeftsbereichId, AbschnittRoh[]> = { personenbahnhoefe: PERSONENBAHNHOEFE, fahrweg: FAHRWEG };

/**
 * Die mitgelieferte Vorlage eines Geschäftsbereichs (ohne die gespeicherte des
 * Bestands); `projektKuerzel` ist das Beispiel der Kategorie „Projekt“ der
 * Plancodierung.
 */
export function standardVorlage(
  gb: GeschaeftsbereichId,
  neueId: (prefix: string) => ID,
  projektKuerzel = '',
): PflichtenheftVorlage {
  return {
    titel: 'Pflichtenheft Planlauf {{planungsphase}}',
    deckblatt: DECKBLATT[gb],
    abschnitte: ABSCHNITTE[gb].map((a) => ({ id: neueId('phab'), text: '', funktionen: [], kontaktIds: [], ...a })),
    gewerkNamen: { ...VORLAGE_GEWERKNAMEN },
    workflowHinweis: WORKFLOW_HINWEIS[gb],
    plancodierung: standardPlancodierung(neueId, projektKuerzel),
  };
}

/** Ein Abschnitt der mitgelieferten Vorlage über seinen Schlüssel (ohne Kennung) – zum Wiederherstellen. */
export function vorlageAbschnitt(gb: GeschaeftsbereichId, schluessel: string): AbschnittRoh | undefined {
  return ABSCHNITTE[gb].find((a) => a.schluessel === schluessel);
}

/** Die Abschnitte der mitgelieferten Vorlage in ihrer Reihenfolge – zum Einfügen an der passenden Stelle. */
export function vorlageAbschnitte(gb: GeschaeftsbereichId): readonly AbschnittRoh[] {
  return ABSCHNITTE[gb];
}

const normTitel = (s: string) => s.trim().toLowerCase();

/**
 * Schlüssel der Vorlage für einen Abschnitt eines Pflichtenhefts, das noch
 * keine Schlüssel kannte (vor Fassung 20): Planlaufmanagement und
 * Anlagenverzeichnis über ihre Art, alle anderen über Art und Titel – in
 * beiden Vorlagen. Ein umbenannter Abschnitt bekommt keinen.
 */
export function vorlageSchluesselFuer(art: PflichtenheftAbschnitt['art'], titel: string): string | undefined {
  for (const a of [...PERSONENBAHNHOEFE, ...FAHRWEG]) {
    if (a.art !== art) continue;
    if (art === 'plm' || art === 'anlagen' || normTitel(a.titel) === normTitel(titel)) return a.schluessel;
  }
  return undefined;
}

/**
 * Stellen der Vorlagen, die sich seit der Erstellung bestehender
 * Pflichtenhefte geändert haben: `alt` wird – nur wo es wörtlich so im Text
 * eines Abschnitts steht – durch `neu` ersetzt. Ein Kapitelverweis (`ziel`)
 * wird nur gesetzt, wenn es das Kapitel mit diesem Schlüssel im Pflichtenheft
 * gibt. Die Sätze tragen ihren Zusammenhang mit, damit sie nur die Stelle der
 * einen Vorlage treffen.
 */
export const VORLAGE_BERICHTIGUNGEN: { alt: string; neu: string; ziel?: string }[] = [
  // R-8: Personenbahnhöfe – ein Kapitel 8 „Planläufe“ gibt es dort nicht, die Planläufe stehen in der Anlage
  {
    alt: 'Das Planlaufmanagement MC steuert und überwacht die Planläufe (siehe Kapitel 8 und Anlage {{anlagePlanlaeufe}}) in formaler und terminlicher Hinsicht. Verteilungen und Übergaben von Plänen erfolgen in der Regel digital.',
    neu: 'Das Planlaufmanagement MC steuert und überwacht die Planläufe (siehe Anlage {{anlagePlanlaeufe}}) in formaler und terminlicher Hinsicht. Verteilungen und Übergaben von Plänen erfolgen in der Regel digital.',
  },
  // R-9: feste Kapitelverweise als Platzhalter
  {
    alt: 'Alle Unterlagen sind mit einem eindeutigen Dateinamen zu kennzeichnen. Siehe dazu Kapitel 3.',
    neu: 'Alle Unterlagen sind mit einem eindeutigen Dateinamen zu kennzeichnen. Siehe dazu Kapitel {{kapitel.plancodierung}}.',
    ziel: 'plancodierung',
  },
  {
    alt: 'Das Planlaufmanagement MC steuert und überwacht die Planläufe (siehe Kapitel 8 und Anlage {{anlagePlanlaeufe}}) in formaler und terminlicher Hinsicht zusätzlich',
    neu: 'Das Planlaufmanagement MC steuert und überwacht die Planläufe (siehe Kapitel {{kapitel.planlaeufe}} und Anlage {{anlagePlanlaeufe}}) in formaler und terminlicher Hinsicht zusätzlich',
    ziel: 'planlaeufe',
  },
  {
    alt: 'Zur Benennung der Dateien siehe Kapitel 3.',
    neu: 'Zur Benennung der Dateien siehe Kapitel {{kapitel.plancodierung}}.',
    ziel: 'plancodierung',
  },
  // A-46: Die Anlage zeigt keine Anzahl der Fertigungen
  { alt: ABLAUFSCHEMEN_ALT, neu: ABLAUFSCHEMEN },
];
