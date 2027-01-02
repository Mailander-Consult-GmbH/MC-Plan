/**
 * Fachliches Datenmodell des Planlauf-Managements.
 *
 * Die Struktur ist bewusst so geschnitten, dass sie später 1:1 auf
 * relationale Tabellen abgebildet werden kann (jede Entität hat eine
 * eigene ID, Referenzen laufen ausschließlich über IDs).
 */
import { KATALOG_GEWERKE } from '../../../gemeinsam/funktionskatalog';
import { formatDate } from '../../../shared/dates';

export type ID = string;

/** ISO-Datum ohne Zeitanteil, z.B. "2026-03-14". */
export type ISODate = string;

/**
 * Aktuelle Fassung des Datenbestands – steuert die Migration beim Laden
 * (`migriere` in store/storage.ts; dort stehen die früheren Fassungen).
 * Fassung 18: Art der Funktion (`StandardRolle.art`, `Role.art`) – ältere
 * Stände erhalten sie laut Funktionskatalog (src/gemeinsam/funktionskatalog.ts).
 * Fassung 19: mitgelieferte E-Mail-Vorlage „Rückmeldung mit Prüfvermerken“
 * (ohne Löschvermerk ergänzt; die Workflows bleiben unverändert).
 * Fassung 20: Vermerke (Telefonat, Besprechung, Notiz) samt Wiedervorlage und
 * Grund bzw. Bericht-Nr. einer Nacharbeit-Antwort entfallen
 * (`ohneVermerkeUndGruende` in store/storage.ts); Fristen zählen fest in
 * Arbeitstagen – Projekte in Kalendertagen werden umgestellt
 * (`arbeitstageFassung20`); erledigte Schritte halten ihr Soll fest
 * (`RunStep.sollFest`, nachgetragen von `sollFesthaltenFassung20`); Gewerke in
 * der Schreibweise der Gewerkeliste (`gewerkeWieInListeFassung20`) und „PLV“
 * statt „PV“ für Planverzeichnisse im Katalog „Planart“ vorhandener
 * Pflichtenhefte (`planverzeichnisPlvFassung20`); mitgelieferte
 * E-Mail-Vorlagen mit unverändertem Text enden ohne Grußformel und
 * {{absender}}, „Freigabe erteilt“ nennt {{freigabe.nr}} (`vorlagenOhneGruss`);
 * „Rückmeldung mit Prüfvermerken“ an den E-Mail-Regeln der Schritte
 * „Rückmeldung an Planer“ ohne eigene Vorlage (`rueckmeldungsVorlageInWorkflows`);
 * im Pflichtenheft feste Schlüssel der Abschnitte
 * (`PflichtenheftAbschnitt.schluessel`), Kapitelverweise als Platzhalter und
 * die berichtigten Sätze der Vorlagen, wo sie noch unverändert stehen
 * (`pflichtenheftFassung20` in domain/pflichtenheft.ts).
 * Fassung 21: Basispläne mit einem Eingang Soll vor dem Start ihres Laufs
 * rechnen ab dem Eingang Soll (`basisplanAbEingangSollFassung21`).
 * „Freigabe erteilt“ mit unverändertem Text der Fassung 20 nennt
 * den Tag der Freigabe ({{freigabe.datum}}) statt {{heute}}
 * (`vorlageFreigabeFassung21` in store/storage.ts). Der Projektstatus
 * („Aktiv“, „Pausiert“, „Abgeschlossen“) entfällt – `ohneProjektstatus` in
 * store/storage.ts nimmt das Feld `status` aus den Projekten, auch aus
 * eingespielten älteren Sicherungen.
 * Fassung 22: Prüfberichte zur formalen Prüfung werden nicht mehr gespeichert –
 * `ohnePruefberichte` in store/storage.ts nimmt das Feld `pruefberichte` aus
 * den Planläufen (Fassung 21 legte es kurzzeitig an).
 * Fassung 23: mitgelieferte E-Mail-Vorlage „Sammelmahnung“ für „Erinnern …“,
 * wenn alle Schritte einer Person überfällig sind (ohne Löschvermerk ergänzt;
 * die vorhandenen Vorlagen und die Workflows bleiben unverändert).
 */
export const DATEN_VERSION = 23;

/**
 * Fassung der mitgelieferten Stammdaten (Funktionen und Standard-Prozess-
 * ketten). Wird sie erhöht, übernimmt ein vorhandener Bestand beim nächsten
 * Laden die neuen Stammdaten – eigene Rollen, Varianten und laufende Planläufe
 * bleiben dabei unangetastet (`stammdatenAktualisieren` in store/storage.ts).
 * Fassung 5: Standard-Workflows mit parallelen Blöcken und Nachreichung.
 * Fassung 6: Anliegen der Versandmail an den Versandschritten.
 * Fassung 7: Die mitgelieferten Funktionen kommen aus dem Funktionskatalog
 * (Liste der Anwender, gegliedert nach Art der Funktion). Vorhandene Bestände
 * stellt `funktionenAufKatalogUmstellen` (store/katalogUmstellung.ts) um:
 * frühere Bezeichnungen bekommen die des Katalogs („Fachtechnischer Prüfer“ →
 * „Planprüfer“ …) – in Funktionen, Workflows, Planläufen und Pflichtenheften –,
 * nicht mehr gelistete unbesetzte Funktionen entfallen, die des Katalogs
 * kommen hinzu, ebenso die Gewerke OB, PT1 und PT2; OSE entfällt, wo es
 * niemand mehr führt. Die Standard-Workflows werden dabei nicht ersetzt.
 * Fassung 8: Standard-Workflows mit der Vorlage „Rückmeldung mit
 * Prüfvermerken“ an „Rückmeldung an Planer“ – ersetzt werden sie wieder
 * automatisch, selbst geänderte bleiben als „<Name> (eigene Fassung)“ (erkannt
 * am Fingerabdruck der Fassung 7, STANDARD_FASSUNG7_FINGERABDRUCK).
 */
export const STAMMDATEN_VERSION = 8;

/* ------------------------------------------------------------------ */
/* Bearbeiter                                                          */
/* ------------------------------------------------------------------ */

/**
 * Angemeldete Person. In ihren markierten Projekten füllt sie die Funktion
 * Planlaufmanagement aus. Eigene
 * To-Dos sind die anstehenden Schritte, die bei ihr liegen (`anEigenePerson` in
 * domain/mailRegeln.ts): am eigenen Kontakt, ohne Person die der Funktion
 * Planlaufmanagement.
 */
export interface Bearbeiter {
  name: string;
  /**
   * Kontaktdaten aus „Angemeldet als“ (src/gemeinsam/benutzer.ts) – wie der
   * Name nur ein Spiegel; `eigeneKontakteSichern` trägt sie in den eigenen
   * Kontakt der markierten Projekte ein. Fehlen in Ständen vor Fassung 21.
   */
  email?: string;
  telefon?: string;
  anschrift?: string;
  /**
   * Nach dem Erledigen eines Schritts die E-Mails anbieten, die der Workflow
   * dafür vorsieht (Dialog „E-Mail senden“).
   */
  mailNachfrage: boolean;
}

/** Name der angemeldeten Person, solange es keine Anmeldung gibt. */
export const STANDARD_BEARBEITER = 'Max Mustermann';

/** Die eigene Rolle in allen Projekten (Kürzel: PLM). */
export const EIGENE_ROLLE = 'Planlaufmanagement';

/**
 * Die eigene Funktion: übergreifend und mit der Bezeichnung des
 * Planlaufmanagements. Sie füllt stets die angemeldete Person mit ihrem
 * Profil aus – sie wird daher nicht unter „Funktion“ geführt und nicht
 * bearbeitet.
 */
export function istEigeneFunktion(funktion: { name: string; gewerk: string | null }): boolean {
  return funktion.gewerk === null && funktion.name.trim().toLowerCase() === EIGENE_ROLLE.toLowerCase();
}

/** Erster Schritt der mitgelieferten Workflows: der Plan geht beim PLM ein. */
export const SCHRITT_EINGANG = 'Eingang PLM';

/** Prüft, ob ein Schritt der Eingang beim Planlaufmanagement ist. */
export function istEingangPLM(schrittName: string): boolean {
  return schrittName.trim().toLowerCase() === SCHRITT_EINGANG.toLowerCase();
}

/* ------------------------------------------------------------------ */
/* Projekt                                                             */
/* ------------------------------------------------------------------ */

/**
 * Ein Projekt des Planlaufmanagements. Einen Projektstatus („Aktiv“,
 * „Pausiert“, „Abgeschlossen“) gibt es seit Fassung 21 nicht mehr – ein
 * erledigtes Projekt wird archiviert (`ArchivKnopf`, Projektregister).
 */
export interface Project {
  id: ID;
  /** Projektnummer von Mailänder Consult (z. B. „K2525“). */
  nummer: string;
  /**
   * Projektnummer der DB („G-Nummer“, z. B. „G.011606148“) – geteilt über das
   * Projektregister, in der Baubetriebsplanung als `dbGNummer` geführt.
   */
  gNummer: string;
  name: string;
  /** Markierte Projekte erscheinen in Übersicht, Fristenliste und Seitenleiste – ohne Markierung alle (domain/markierung.ts). */
  markiert: boolean;
  beschreibung: string;
  /** Angaben zu Station und Strecke, Auftraggeber und Planungsphase (Projektdaten). */
  stammdaten: ProjektStammdaten;
  settings: ProjectSettings;
  /** Pflichtenheft des Projekts; fehlt, solange keines angelegt ist. */
  pflichtenheft?: Pflichtenheft;
  /**
   * Von Hand zugeordnete Spalten der Excel-Importe („Spalten zuordnen …“):
   * Schlüssel der Überschrift → Feld, leer = nicht übernehmen (siehe
   * `spaltenZuordnen` in src/shared/xlsxLesen.ts). Fehlt = nur die erkannten
   * Schreibweisen. Dazu `funktionsWahl`: die im Funktionen-Import von Hand
   * gewählten Funktionen – Funktion und Gewerk, wie die Liste sie nennt → die
   * Funktion des Projekts (beides als `funktionsSchluessel`; leer = ohne
   * Funktion). Sie nennt die Funktion bei Namen und Gewerk, nicht per Kennung:
   * Wird sie umbenannt, gelöscht oder verschoben, fragt der Import wieder.
   */
  importSpalten?: {
    plaene?: Record<string, string>;
    funktionen?: Record<string, string>;
    funktionsWahl?: Record<string, string>;
  };
  /** Zeitpunkt der letzten Änderung (ISO-Zeitstempel), vom Store gesetzt. */
  geaendertAm?: string;
}

/** Von den Planungen betroffene Strecke. */
export interface Strecke {
  /** Streckennummer, z. B. „4900“. */
  nummer: string;
  /** z. B. „Bietigheim-Bissingen – Osterburken“. */
  bezeichnung: string;
  /** Betroffener Abschnitt (Fahrweg), z. B. „271,300“ bis „344,875“; leer = ohne Angabe. */
  kmVon?: string;
  kmBis?: string;
}

/**
 * Geschäftsbereich der DB InfraGO, für den das Projekt geplant wird. Er
 * bestimmt, welche Stammdaten gelten (`GESCHAEFTSBEREICHE`) und aus welcher
 * Vorlage ein Pflichtenheft entsteht.
 */
export type GeschaeftsbereichId = 'personenbahnhoefe' | 'fahrweg';

export const GESCHAEFTSBEREICHE: {
  id: GeschaeftsbereichId;
  label: string;
  /** Station: Bahnhof bzw. Haltepunkt, Kürzel, Bahnhofsnummer, Stations-km. */
  station: boolean;
  /** Je Strecke der betroffene Abschnitt in km. */
  streckenKm: boolean;
}[] = [
  { id: 'personenbahnhoefe', label: 'Personenbahnhöfe', station: true, streckenKm: false },
  { id: 'fahrweg', label: 'Fahrweg', station: false, streckenKm: true },
];

/** Auftraggeber, wenn nichts anderes eingetragen ist. */
export const STANDARD_AUFTRAGGEBER = 'DB InfraGO AG';

/** Geschäftsbereich aus dem eingetragenen Text; ohne Angabe Personenbahnhöfe. */
export function geschaeftsbereichVon(text: string): GeschaeftsbereichId {
  return /fahrweg/i.test(text) ? 'fahrweg' : 'personenbahnhoefe';
}

/** Projektdaten über Nummer und Bezeichnung hinaus – Grundlage des Pflichtenhefts. */
export interface ProjektStammdaten {
  /** Bahnhof bzw. Haltepunkt, z. B. „Hp Herbolzheim (Jagst)“. */
  station: string;
  /** Kürzel der Betriebsstelle (Ril 100), z. B. „THZ“. */
  stationKuerzel: string;
  /** Bahnhofsnummer, z. B. „2700“. */
  bahnhofsNummer: string;
  /** Stations-Kilometrierung, z. B. „73,589 – 73,760“. */
  stationsKm: string;
  strecken: Strecke[];
  /** z. B. „DB InfraGO AG“. */
  auftraggeber: string;
  /** „Personenbahnhöfe“ oder „Fahrweg“ (siehe `GESCHAEFTSBEREICHE`). */
  geschaeftsbereich: string;
  /** Region der DB InfraGO, z. B. „Südwest“ (Datenmanagement). */
  region: string;
  /** z. B. „Ausführungsplanung“. */
  planungsphase: string;
  /** Zentraler SharePoint-Ordner mit den genehmigten Unterlagen. */
  sharepointZentral: string;
}

export function leereStammdaten(): ProjektStammdaten {
  return {
    station: '',
    stationKuerzel: '',
    bahnhofsNummer: '',
    stationsKm: '',
    strecken: [],
    auftraggeber: '',
    geschaeftsbereich: '',
    region: '',
    planungsphase: '',
    sharepointZentral: '',
  };
}

/* ------------------------------------------------------------------ */
/* Pflichtenheft                                                       */
/* ------------------------------------------------------------------ */

/**
 * Art eines Abschnitts im Pflichtenheft:
 * * `text` – freier Text mit Platzhaltern (siehe domain/pflichtenheft.ts),
 * * `ansprechpartner` – Tabelle der Personen, die die genannten Funktionen ausfüllen,
 * * `plm` – das Planlaufmanagement: die angemeldete Person und weitere Kontakte,
 * * `anlagen` – Anlagenverzeichnis, gebildet aus den Anlagen.
 */
export type PflichtenheftArt = 'text' | 'ansprechpartner' | 'plm' | 'anlagen';

export interface PflichtenheftAbschnitt {
  id: ID;
  /**
   * Fester Schlüssel – Ziel der Kapitelverweise `{{kapitel.<schluessel>}}`
   * und Bezug zur mitgelieferten Vorlage: Abschnitte der Vorlage tragen deren
   * Schlüssel (etwa `plancodierung`), selbst angelegte einen aus ihrer
   * Kennung (`eigenerSchluessel`). Je Pflichtenheft eindeutig; ändert sich nie.
   */
  schluessel: string;
  art: PflichtenheftArt;
  /** 1 = Kapitel, 2 = Unterkapitel; die Nummern entstehen aus der Reihenfolge. */
  ebene: 1 | 2;
  titel: string;
  /**
   * Text des Abschnitts (bei allen Arten möglich, steht vor Tabelle bzw.
   * Verzeichnis): Absätze durch Leerzeilen getrennt, `**fett**`, Platzhalter
   * in doppelten geschweiften Klammern – auch Verweise auf Kapitel
   * (`{{kapitel.<schluessel>}}`, gedruckt als dessen Nummer).
   */
  text: string;
  /** Nur `ansprechpartner`: Bezeichnungen der Funktionen – in allen Gewerken. */
  funktionen: string[];
  /** Nur `plm`: weitere Kontakte des Projekts neben der angemeldeten Person. */
  kontaktIds: ID[];
}

/** Unterschriftszeile auf dem Deckblatt; leere Felder füllt KaPlan vor. */
export interface Unterschrift {
  ort: string;
  datum: ISODate | null;
  /** „Funktion (OE)“, z. B. „PLM, Mailänder Consult“. */
  funktion: string;
  /** z. B. „i. A. Fred Bittighofer“. */
  name: string;
}

/** Eintrag im Änderungsindex (Anlage „Änderungsindex“) – entsteht bei einer Ausgabe. */
export interface PflichtenheftAenderung {
  id: ID;
  /** Kapitel oder Anlage, z. B. „Kap. 5.4“. */
  stelle: string;
  text: string;
}

/**
 * Ausgabe des Pflichtenhefts („Als PDF ausgeben“): Die erste ist die
 * Aufstellung, jede weitere erscheint als „Zuletzt geändert“ auf dem
 * Deckblatt und mit ihren Änderungen (auch keinen) im Änderungsindex.
 */
export interface PflichtenheftAusgabe {
  id: ID;
  datum: ISODate;
  /** Wer ausgegeben hat (Name unter „Angemeldet als“). */
  von: string;
  aenderungen: PflichtenheftAenderung[];
  /**
   * Stand des Pflichtenhefts vor dieser Ausgabe (null vor der ersten) – damit
   * „Letzte Ausgabe zurücknehmen“ ihn wiederherstellt. Steht nur an der
   * jüngsten Ausgabe (die nächste nimmt ihn der vorigen ab); fehlt er,
   * lässt sich die Ausgabe nicht zurücknehmen (etwa Ausgaben vor Fassung 20).
   */
  standVorher?: Record<string, PflichtenheftStandEintrag> | null;
}

/** Inhalt einer Stelle des Pflichtenhefts bei der letzten Ausgabe – zum Erkennen von Änderungen. */
export interface PflichtenheftStandEintrag {
  /** Kapitel oder Anlage zum Zeitpunkt der Ausgabe, z. B. „Kap. 5.4“. */
  stelle: string;
  titel: string;
  /** Prüfsumme des Inhalts. */
  wert: string;
  /**
   * Platz einer Kategorie der Plancodierung in ihrer Folge (ab 0) – damit eine
   * umgestellte Reihenfolge als Änderung gilt; Kapitel und Workflows der
   * Anlage tragen ihren Platz in der Stelle. Fehlt in Ständen früherer
   * Fassungen (dann zählt die Reihenfolge der Kategorien bis zur nächsten
   * Ausgabe nicht).
   */
  rang?: number;
}

/**
 * Kategorie der Plancodierung. Die Einträge stehen als Zeilen
 * „Code<Tab>Bezeichnung“ (auch „Code – Bezeichnung“ oder zwei Leerzeichen);
 * eine Zeile „# Überschrift“ gliedert die Liste.
 */
export interface CodierungsKategorie {
  id: ID;
  name: string;
  /** Beispiel für diese Stelle des Codes, z. B. „THZ“. */
  beispiel: string;
  eintraege: string;
}

export interface Plancodierung {
  kategorien: CodierungsKategorie[];
  /** Erläuterung unter dem Schema (Trennzeichen, zulässige Zeichen). */
  hinweis: string;
}

/** Workflow in der Anlage „Planläufe und Ablaufdiagramme“. */
export interface PflichtenheftWorkflow {
  workflowId: ID;
  /** Titel der Anlage, z. B. „Planlauf nach VV Bau ohne Prüfstatiker“. */
  titel: string;
}

/** Was ein neues Pflichtenheft aus der Vorlage übernimmt. */
export type PflichtenheftVorlage = Pick<
  Pflichtenheft,
  'titel' | 'deckblatt' | 'abschnitte' | 'gewerkNamen' | 'workflowHinweis' | 'plancodierung'
>;

export interface Pflichtenheft {
  /** Titel auf dem Deckblatt, mit Platzhaltern. */
  titel: string;
  /** Text unter dem Titel (Projektnummer, Station bzw. Strecke …), mit Platzhaltern. */
  deckblatt: string;
  abschnitte: PflichtenheftAbschnitt[];
  aufgestellt: Unterschrift;
  freigegeben: Unterschrift;
  /** Bild auf dem Deckblatt als Data-URL (verkleinert), leer = ohne Bild. */
  titelbild: string;
  /** Bezeichnungen der Gewerke in den Ansprechpartnern (Kürzel → Klartext). */
  gewerkNamen: Record<string, string>;
  /** Abweichende Bezeichnungen einzelner Zeilen: Abschnitt|Funktion|Gewerk → Text. */
  zeilenNamen: Record<string, string>;
  workflows: PflichtenheftWorkflow[];
  /** Text unter jedem Ablaufdiagramm (Fußnote, Hinweise zum Zeitbedarf), mit Platzhaltern. */
  workflowHinweis: string;
  plancodierung: Plancodierung;
  /** Ausgaben, älteste zuerst; „Zuletzt geändert“ und Änderungsindex entstehen daraus. */
  ausgaben: PflichtenheftAusgabe[];
  /** Inhalt bei der letzten Ausgabe (Schlüssel je Stelle); null = noch nicht ausgegeben. */
  stand: Record<string, PflichtenheftStandEintrag> | null;
}

export interface ProjectSettings {
  /** Vorlaufzeit in Tagen, ab der eine Frist als „demnächst fällig“ gemeldet wird. */
  erinnerungVorlaufTage: number;
  /**
   * Fristen in Arbeitstagen (Mo–Fr) rechnen – seit Fassung 20 stets wahr: Die
   * Wahl entfällt, `migriere()` stellt Projekte in Kalendertagen um. Das Feld
   * bleibt für ältere Sicherungen und den Abgleich.
   */
  fristenInArbeitstagen: boolean;
  /** Projektbezogene Feiertage und freie Tage, die bei der Fristenrechnung übersprungen werden. */
  feiertage: ISODate[];
  /**
   * Freiwillige Bezeichnungen freier Zeiträume („Zeitraum hinzufügen“, etwa
   * „Sperrpause“): je Zeitraum am ersten eingetragenen Tag, der kein Feiertag
   * ist. Angezeigt am Zeitraum der Liste „Feiertage und freie Tage“ und in der
   * Protokollzeile „Projekt: …“ (`freieTageGliedern`); Einträge zu Tagen, die
   * nicht mehr in `feiertage` stehen, entfallen beim Speichern. Fehlt ohne
   * Bezeichnung; der Abgleich mit einer Sicherung führt es mit den Einstellungen.
   */
  freieTageNamen?: Record<ISODate, string>;
  /** Absender der Platzhalter {{absender}} und {{absender.email}}; leer: die Person unter „Angemeldet als“ (`absenderVorgabe` in domain/email.ts). */
  absenderName: string;
  absenderEmail: string;
}

export interface EmailTemplate {
  id: ID;
  name: string;
  /** Anlass, für den die Vorlage vorgeschlagen wird. */
  anlass: EmailAnlass;
  betreff: string;
  text: string;
}

export type EmailAnlass = 'erinnerung' | 'ueberfaellig' | 'freigabe' | 'uebergabe' | 'allgemein';

export const EMAIL_ANLASS_LABEL: Record<EmailAnlass, string> = {
  erinnerung: 'Erinnerung (Frist läuft)',
  ueberfaellig: 'Mahnung (überfällig)',
  freigabe: 'Freigabe erteilt',
  uebergabe: 'Übergabe / Versand',
  allgemein: 'Allgemein',
};

/* ------------------------------------------------------------------ */
/* Funktionen                                                          */
/* ------------------------------------------------------------------ */

/**
 * Seite, der eine Funktion im Terminnachweis zugerechnet wird: Wer einen
 * Verzug verursacht, steht auf einer dieser Seiten. `null` = nicht festgelegt.
 */
export type Seite = 'planer' | 'pruefer' | 'auftraggeber' | 'plm';

export const SEITE_LABEL: Record<Seite, string> = {
  planer: 'Planer',
  pruefer: 'Prüfer',
  auftraggeber: 'Auftraggeber',
  plm: 'PLM',
};

/**
 * Vorbelegung der Seite aus der Bezeichnung einer Funktion: das
 * Planlaufmanagement ist PLM, Planer und Fachspezialisten sind Planer,
 * prüfende Funktionen Prüfer, Bauvorlageberechtigte, Projektleitung und
 * Bauüberwachung der Auftraggeber. Alles andere bleibt offen (`null`).
 * Ist die Art der Funktion bekannt, gilt `seiteAusArt`.
 */
export function seiteAusFunktion(name: string): Seite | null {
  const n = name.trim();
  if (n.toLowerCase() === EIGENE_ROLLE.toLowerCase() || n.toLowerCase() === 'plm') return 'plm';
  if (/planer|fachspezialist/i.test(n)) return 'planer';
  if (istPrueferRolle(n)) return 'pruefer';
  if (/bauvorlage|projektleitung|bauüberwach|bauueberwach|auftraggeber/i.test(n)) return 'auftraggeber';
  return null;
}

/**
 * Vorbelegung der Seite aus der Art einer Funktion (Kennung aus
 * `FUNKTIONS_ARTEN`, src/gemeinsam/funktionskatalog.ts): Auftraggeber,
 * Bauvorlageberechtigte und Bauüberwachung stehen auf der Seite des
 * Auftraggebers, Ausführungs- und Entwurfsplanung auf der der Planer, Prüfer
 * auf der der Prüfer – der Fachspezialist bleibt wie bisher Planer. In der Art
 * „Projektsteuerung und Planlaufmanagement“ ist das Planlaufmanagement PLM,
 * die Projektsteuerung Auftraggeber. Für alle übrigen Arten (Auftragnehmer,
 * Anlagen- und Inbetriebnahmeverantwortliche, Betrieb, Abnahme, Sonstige)
 * entscheidet wie bisher die Bezeichnung (`seiteAusFunktion`, meist `null`).
 */
export function seiteAusArt(art: string, name: string): Seite | null {
  const n = name.trim().toLowerCase();
  switch (art) {
    case 'ag':
    case 'bvb':
    case 'buew':
      return 'auftraggeber';
    case 'ps-plm':
      return n === EIGENE_ROLLE.toLowerCase() || n === 'plm' ? 'plm' : 'auftraggeber';
    case 'ap':
    case 'ep':
      return 'planer';
    case 'psv':
      return /fachspezialist/i.test(n) ? 'planer' : 'pruefer';
    default:
      return seiteAusFunktion(name);
  }
}

/**
 * Projektübergreifend gepflegte Rolle. Beim Anlegen eines Projekts werden
 * diese Rollen als Projektfunktionen übernommen. Mitgeliefert werden die
 * Funktionen des Funktionskatalogs (`STANDARD_ROLLEN` in seed.ts).
 */
export interface StandardRolle {
  id: ID;
  name: string;
  kuerzel: string;
  farbe: string;
  beschreibung: string;
  /**
   * Art der Funktion (Kennung aus `FUNKTIONS_ARTEN`,
   * src/gemeinsam/funktionskatalog.ts) – die erste Ebene der Gliederung. Sie
   * ist ein Merkmal: Erkannt wird eine Funktion weiter an Bezeichnung + Gewerk.
   */
  art: string;
  /**
   * Gewerk, zu dem die Funktion gehört. Jedes Gewerk hat eigene Funktionen:
   * „Fachplaner OLA“ und „Fachplaner KIB“ sind zwei verschiedene Funktionen.
   * `null` steht für übergreifende Funktionen, die einmal besetzt werden.
   */
  gewerk: string | null;
  /** Seite im Terminnachweis; null = nicht festgelegt (Vorbelegung: seiteAusArt, seiteAusFunktion). */
  seite: Seite | null;
}

/** Übergreifende Funktionen gelten für alle Gewerke. */
export const UEBERGREIFEND = 'Übergreifend';

export function istUebergreifend(funktion: { gewerk: string | null }): boolean {
  return funktion.gewerk === null;
}

/**
 * Kürzel aus einer Bezeichnung: Anfangsbuchstaben der Wörter, bei einem
 * einzelnen Wort dessen erste drei Buchstaben.
 */
export function kuerzelAus(name: string): string {
  const woerter = name.trim().split(/\s+/).filter(Boolean);
  if (woerter.length === 0) return '';
  const roh = woerter.length > 1 ? woerter.map((w) => w[0]).join('') : woerter[0].slice(0, 3);
  return roh.slice(0, 4).toUpperCase();
}

/** Vollständige Bezeichnung einer Funktion inklusive Gewerk. */
export function funktionsName(funktion: { name: string; gewerk: string | null }): string {
  return funktion.gewerk ? `${funktion.name} ${funktion.gewerk}` : funktion.name;
}

/** Frei definierbare Projektrolle, z.B. "PLM" oder "Prüfstatiker". */
export interface Role {
  id: ID;
  projectId: ID;
  name: string;
  kuerzel: string;
  farbe: string;
  beschreibung: string;
  /** Art der Funktion (Kennung aus `FUNKTIONS_ARTEN`, siehe StandardRolle). */
  art: string;
  /** Gewerk der Funktion; null = übergreifend (siehe StandardRolle). */
  gewerk: string | null;
  /** Seite im Terminnachweis; null = nicht festgelegt (siehe StandardRolle). */
  seite: Seite | null;
  /** Zeitpunkt der letzten Änderung (ISO-Zeitstempel), vom Store gesetzt. */
  geaendertAm?: string;
}

/**
 * Besetzung einer Rolle durch eine Person. Bei Rollen mit Gewerkbezug gilt die
 * Zuordnung für ein bestimmtes Gewerk, sonst (gewerk = null) für alle.
 */
export interface Zuordnung {
  roleId: ID;
  gewerk: string | null;
}

export interface Contact {
  id: ID;
  projectId: ID;
  anrede: string;
  vorname: string;
  nachname: string;
  firma: string;
  email: string;
  telefon: string;
  /** Mobilfunknummer – geteilt über das Projektregister. */
  mobil: string;
  /** Organisationseinheit (z. B. „V.IOF 21“) – geteilt über das Projektregister. */
  oe: string;
  /** Straße, PLZ und Ort – mehrzeilig. */
  anschrift: string;
  /** SharePoint-Ordner, in dem die Unterlagen für die Person bereitliegen (Versandmail). */
  sharepointEingang: string;
  /** SharePoint-Ordner, in den die Person ihre Unterlagen zurücklegt (Versandmail). */
  sharepointAusgang: string;
  /** Besetzte Rollen, ggf. je Gewerk. */
  zuordnungen: Zuordnung[];
  notiz: string;
  /**
   * Kontakt der angemeldeten Person. Er wird in jedem markierten Projekt
   * automatisch geführt und besetzt dort das Planlaufmanagement.
   */
  eigen: boolean;
  /** Zeitpunkt der letzten Änderung (ISO-Zeitstempel), vom Store gesetzt. */
  geaendertAm?: string;
}

/* ------------------------------------------------------------------ */
/* Pläne, Planpakete, Planverzeichnisse                                */
/* ------------------------------------------------------------------ */

export type DocumentKind = 'plan' | 'paket' | 'verzeichnis';

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  plan: 'Plan',
  paket: 'Planpaket',
  verzeichnis: 'Planverzeichnis',
};

/** Bezeichnung des Nummernfelds je Art. */
export const NUMMER_LABEL: Record<DocumentKind, string> = {
  plan: 'Plancodierung',
  paket: 'Name Planpaket',
  verzeichnis: 'Codierung',
};

/** Bezeichnung des Indexfelds je Art. */
export const INDEX_LABEL: Record<DocumentKind, string> = {
  plan: 'Index',
  paket: 'Index',
  verzeichnis: 'Ausgabe',
};

/**
 * Mitgelieferte Gewerke – die des Funktionskatalogs
 * (src/gemeinsam/funktionskatalog.ts). Der gepflegte Bestand steht in
 * `AppData.gewerke`; dort lassen sich weitere Gewerke ergänzen.
 */
export const GEWERKE: readonly string[] = [...KATALOG_GEWERKE];

/** Planungsphasen zur Auswahl; freie Eingabe bleibt zusätzlich möglich. */
export const PLANUNGSPHASEN = ['Entwurfsplanung', 'Genehmigungsplanung', 'Ausführungsplanung'] as const;

export interface PlanDocument {
  id: ID;
  projectId: ID;
  kind: DocumentKind;
  /**
   * Übergeordnetes Planverzeichnis eines Plans. Ob der Plan im Lauf des
   * Verzeichnisses mitläuft oder einen eigenen hat, bestimmen planlaufModus
   * des Verzeichnisses und eigenerLauf des Plans (siehe hatEigenenPlanlauf).
   * Pläne ohne Verzeichnis sind Einzelpläne mit eigenem Lauf.
   */
  parentId: ID | null;
  /**
   * Nur Planverzeichnisse: gebündelt durchläuft das Verzeichnis den Planlauf
   * und seine Pläne laufen mit; bei „einzeln“ hat jeder Plan einen eigenen
   * Lauf und das Verzeichnis ordnet nur. Fehlt die Angabe, gilt gebündelt.
   */
  planlaufModus?: PlanlaufModus;
  /**
   * Nur Pläne eines gebündelten Verzeichnisses: Der Plan hat einen eigenen Lauf –
   * aus dem des Verzeichnisses herausgelöst oder mitgebracht. Solange zu ihm
   * einer läuft, steht es immer hier (`eigeneLaeufeNachziehen` in domain/bestand.ts).
   */
  eigenerLauf?: boolean;
  /**
   * Planpaket, dem der Eintrag zugeordnet ist. Reines Ordnungsmerkmal ohne
   * Auswirkung auf Planläufe und Fristen.
   */
  paketId: ID | null;
  /** Plancodierung bzw. Name des Pakets / Verzeichnisses. */
  nummer: string;
  titel: string;
  /** Index/Revision – standardmäßig leer. */
  index: string;
  gewerk: string;
  planungsphase: string;
  /** Soll-Termin für den Eingang der Unterlage. */
  eingangSoll: ISODate | null;
  /** Datum der Ausgabe – nur bei Planverzeichnissen geführt. */
  datum: ISODate | null;
  bemerkung: string;
  /** Zeitpunkt der letzten Änderung (ISO-Zeitstempel), vom Store gesetzt. */
  geaendertAm?: string;
}

/**
 * Einträge mit eigenem Planlauf: gebündelte Planverzeichnisse, Einzelpläne,
 * Pläne eines Verzeichnisses mit Plänen einzeln und herausgelöste Pläne.
 * Planpakete sind reine Ordnungsmerkmale; Pläne eines gebündelten
 * Verzeichnisses laufen im Lauf des Verzeichnisses mit.
 */
export function hatEigenenPlanlauf(
  doc: Pick<PlanDocument, 'kind' | 'parentId' | 'planlaufModus' | 'eigenerLauf'>,
  dokumente: Pick<PlanDocument, 'id' | 'planlaufModus'>[],
): boolean {
  if (doc.kind === 'paket') return false;
  if (doc.kind === 'verzeichnis') return verzeichnisGebuendelt(doc);
  if (doc.parentId === null) return true;
  if (doc.eigenerLauf) return true;
  // Ein Plan läuft einzeln, wenn sein Verzeichnis die Pläne einzeln führt.
  // Unbekanntes Verzeichnis: wie gebündelt – der Plan läuft dann nirgends.
  const eltern = dokumente.find((d) => d.id === doc.parentId);
  return eltern ? !verzeichnisGebuendelt(eltern) : false;
}

/** Wie ein Planverzeichnis den Planlauf durchläuft. */
export type PlanlaufModus = 'gebuendelt' | 'einzeln';

export const PLANLAUF_MODUS_LABEL: Record<PlanlaufModus, string> = {
  gebuendelt: 'Gebündelt',
  einzeln: 'Pläne einzeln',
};

/** Durchläuft das Verzeichnis selbst den Planlauf? Ohne Angabe: ja. */
export function verzeichnisGebuendelt(doc: Pick<PlanDocument, 'planlaufModus'>): boolean {
  return doc.planlaufModus !== 'einzeln';
}

/* ------------------------------------------------------------------ */
/* Workflows                                                       */
/* ------------------------------------------------------------------ */

/**
 * Art eines Schritts. Früher gab es zusätzlich „Sonstiges“ (davor „Versand“);
 * solche Schritte sind Aufgaben (`migriereTyp` in store/storage.ts).
 */
export type StepType = 'aufgabe' | 'entscheidung';

export const STEP_TYPE_LABEL: Record<StepType, string> = {
  aufgabe: 'Aufgabe',
  entscheidung: 'Entscheidung',
};

/**
 * Antwortmöglichkeit einer Entscheidung.
 * `ziel` bestimmt, mit welchem Schritt weitergemacht wird:
 * eine Schritt-ID, `'ende'` für das Ende des Laufs oder `null` für den
 * unmittelbar folgenden Schritt. In einem Zweig eines parallelen Blocks heißt
 * `'ende'` „Zweig beendet“ und `null` „nächster Schritt dieses Zweigs“
 * (siehe `nachfolger` in domain/ablauf.ts).
 */
export interface Antwort {
  id: ID;
  text: string;
  ziel: ID | 'ende' | null;
  /**
   * Die Antwort führt in Nacharbeit (z. B. „Nein“, „Nachreichung“): Der Weg
   * gilt im Terminnachweis als Nacharbeit, nicht als Regelablauf. Vorgabe:
   * die erste Antwort nicht, alle weiteren schon.
   */
  nacharbeit: boolean;
  /**
   * E-Mails, die nach dem Erledigen mit dieser Antwort vorgeschlagen werden –
   * so gehören zu „Ja“ und „Nein“ verschiedene E-Mails (siehe MailRegel).
   */
  mails: MailRegel[];
}

export const STANDARD_ANTWORTEN = ['Ja', 'Nein'];

/* ------------------------------------------------------------------ */
/* E-Mail-Regeln                                                       */
/* ------------------------------------------------------------------ */

/**
 * Wann eine E-Mail vorgeschlagen wird: sobald der Schritt ansteht (an der
 * Reihe ist) oder nach seinem Erledigen. Regeln an einer Antwort gelten stets
 * nach dem Erledigen mit dieser Antwort.
 */
export type MailWann = 'anstehen' | 'abschluss';

/**
 * An wen die E-Mail geht: an die für den Schritt zuständige Person, an die
 * Zuständigen der Schritte danach oder an die Person, die im Projekt eine
 * bestimmte Funktion ausfüllt.
 */
export type MailEmpfaenger = 'zustaendig' | 'naechste' | 'funktion';

/**
 * E-Mail-Regel eines Workflow-Schritts: ob (es gibt sie), wann, an wen und mit
 * welcher Vorlage KaPlan eine E-Mail vorschlägt. Regeln stehen am Schritt
 * (`mails`) bzw. an einer Antwort (`Antwort.mails`); ausgewertet werden sie in
 * domain/mailRegeln.ts. Verschickt wird nie selbsttätig – der Dialog
 * „E-Mail senden“ bietet die vorgesehenen E-Mails an.
 */
export interface MailRegel {
  id: ID;
  wann: MailWann;
  an: MailEmpfaenger;
  /** Bei `an: 'funktion'` die Bezeichnung der Funktion (wie `roleName` am Schritt), sonst ''. */
  roleName: string;
  /** E-Mail-Vorlage; null = die zur Lage passende (siehe `vorlageFuerVorschlag`). */
  vorlageId: ID | null;
}

/**
 * Nachweis, der bei erfolgreichem Abschluss eines Schritts zu erfassen ist.
 * Die Nummer wird am Schritt dokumentiert und in den Export übernommen.
 */
export type Nachweis = 'keine' | 'freigabe' | 'pruefbericht';

export const NACHWEIS_LABEL: Record<Nachweis, string> = {
  keine: 'kein Nachweis',
  freigabe: 'Freigabe-Nr.',
  pruefbericht: 'Prüfbericht-Nr.',
};

/**
 * Erfasster Nachweis in Worten: „Freigabe-Nr. 4711“, mit Freigabedatum von
 * Hand (RunStep.freigabeDatum) „Freigabe-Nr. 4711 vom 20.11.2026“; ohne
 * Nummer leer. Für Protokoll, Chronik und Export.
 */
export function nachweisText(art: Nachweis, nummer: string | null | undefined, freigabeDatum?: ISODate): string {
  if (!nummer || art === 'keine') return '';
  return `${NACHWEIS_LABEL[art]} ${nummer}${art === 'freigabe' && freigabeDatum ? ` vom ${formatDate(freigabeDatum)}` : ''}`;
}

/**
 * Antwort einer Entscheidung in Worten: „Antwort „Ja““. An einem übersprungenen
 * Schritt hat niemand geantwortet – die eingetragene Antwort ist dort nur der Weg,
 * dem der Ablauf folgt: leer beim Weg der ersten Antwort, sonst „weiter wie bei
 * „Nein““. Für Protokoll, Chronik, Terminnachweis und Planlauf.
 */
export function antwortAngabe(
  uebersprungen: boolean,
  antwort: string | null | undefined,
  antworten: Pick<Antwort, 'text'>[],
): string {
  if (!antwort) return '';
  if (!uebersprungen) return `Antwort „${antwort}“`;
  return antwort === antworten[0]?.text ? '' : `weiter wie bei „${antwort}“`;
}

/** Prüfende Rollen verlangen regelmäßig einen Prüfbericht. */
export function istPrueferRolle(roleName: string): boolean {
  return /prüf|pruef/i.test(roleName);
}

/**
 * Zugehörigkeit eines Schritts zu einem parallelen Block. Schritte mit gleicher
 * `block`-Kennung stehen in der Liste zusammenhängend und nach `zweig` (0 … n−1)
 * sortiert, innerhalb eines Zweigs in Ablaufreihenfolge. Ein Block hat
 * mindestens zwei Zweige; Blöcke werden nicht verschachtelt. Betreten wird
 * stets der ganze Block, weiter geht es, wenn alle Zweige erledigt sind
 * (siehe domain/ablauf.ts).
 */
export interface Parallel {
  block: ID;
  zweig: number;
  /**
   * Name des Blocks (z. B. „Versand“); steht an jedem Schritt des Blocks
   * gleich, es gilt der erste nicht leere (siehe `namenVereinheitlichen` in
   * domain/ablauf.ts). Fehlt bzw. leer = ohne Namen.
   */
  name?: string;
  /** Name des Zweigs (z. B. „Prüfstatik“); steht ebenso an jedem Schritt des Zweigs. */
  zweigName?: string;
}

export interface ProcessTemplate {
  id: ID;
  /** null = globale Standard-Workflow, sonst projektspezifische Variante. */
  projectId: ID | null;
  name: string;
  beschreibung: string;
  herkunft: 'standard' | 'manuell';
  steps: ProcessTemplateStep[];
  /** Zeitpunkt der letzten Änderung (ISO-Zeitstempel), vom Store gesetzt. */
  geaendertAm?: string;
  /**
   * Wann sich der Ablauf zuletzt geändert hat, vom Store gesetzt (`ablaufStandNachziehen` in
   * domain/workflowVergleich.ts) – `null`: nicht, seit es den Workflow gibt. Fehlt die Angabe, gilt `geaendertAm`.
   */
  ablaufGeaendertAm?: string | null;
}

/** Anliegen eines Versandschritts – worum die Versandmail die nächste Person bittet. */
export type VersandAnliegen = 'freigabe' | 'vorpruefung' | 'pruefung' | 'genehmigung';

export const VERSAND_ANLIEGEN_LABEL: Record<VersandAnliegen, string> = {
  freigabe: 'Freigabe',
  vorpruefung: 'Vorprüfung',
  pruefung: 'Prüfung',
  genehmigung: 'Genehmigung',
};

/** Auswahl „Anliegen in der Versandmail“ (Workflow-Editor, Schritt anpassen). */
export const ANLIEGEN_OPTIONEN: { value: string; label: string }[] = [
  { value: '', label: 'keins' },
  ...Object.entries(VERSAND_ANLIEGEN_LABEL).map(([value, label]) => ({ value, label })),
];

/**
 * Anliegen der Versandschritte in den mitgelieferten Workflows (nach dem
 * Schrittnamen) – auch für die Umstellung vorhandener Bestände.
 */
export const VERSAND_ANLIEGEN_NACH_NAME: Record<string, VersandAnliegen> = {
  'PLM an BVB zur Freigabe': 'freigabe',
  'PLM an BVB zur Freigabe zur fachtechnischen Prüfung': 'vorpruefung',
  'PLM an Fachprüfer und Prüfstatiker': 'pruefung',
  'PLM an Planprüfer': 'pruefung',
  'PLM an PL zur Genehmigung': 'genehmigung',
};

/** Anliegen nach dem Schrittnamen (siehe VERSAND_ANLIEGEN_NACH_NAME), sonst null. */
export function versandAnliegenNachName(name: string): VersandAnliegen | null {
  return VERSAND_ANLIEGEN_NACH_NAME[(name ?? '').trim()] ?? null;
}

export interface ProcessTemplateStep {
  id: ID;
  name: string;
  typ: StepType;
  /** Verantwortliche Rolle für diesen Schritt. */
  roleName: string;
  /**
   * Frist in Tagen ab dem tatsächlichen Eingang – dem Abschluss des
   * vorherigen Schritts (bei parallelen Zweigen: aller Zweige).
   */
  fristTage: number;
  beschreibung: string;
  /** Nur bei Entscheidungen gefüllt. */
  antworten: Antwort[];
  /**
   * Nachfolger einer Aufgabe: eine Schritt-ID – auch ein früherer Schritt
   * (Rücksprung) –, `'ende'` oder `null` für den nächsten Schritt der Liste.
   * Im Zweig eines Blocks: `null` = nächster Schritt des Zweigs, `'ende'` =
   * Zweig beendet, ein Schritt außerhalb des Blocks = Ausstieg dorthin.
   * Bei Entscheidungen bestimmen die Antworten den Verlauf.
   */
  naechster: ID | 'ende' | null;
  /** Bei erfolgreichem Abschluss zu erfassender Nachweis. */
  nachweis: Nachweis;
  /**
   * E-Mail-Regeln des Schritts: wann welche E-Mail an wen vorgeschlagen wird.
   * Leer = zu diesem Schritt keine E-Mail. Bei Entscheidungen stehen die
   * E-Mails je Antwort an der Antwort (`Antwort.mails`).
   */
  mails: MailRegel[];
  /**
   * Versandschritt: Anliegen, um das die Versandmail an die danach zuständige
   * Person bittet ({{anliegen}}); null = kein Versandschritt.
   */
  versandAnliegen: VersandAnliegen | null;
  /** Zweig eines parallelen Blocks; null = außerhalb von Blöcken. */
  parallel: Parallel | null;
}

/* ------------------------------------------------------------------ */
/* Planlauf = laufende Instanz einer Workflow                      */
/* ------------------------------------------------------------------ */

export type RunStatus = 'laufend' | 'abgeschlossen' | 'abgebrochen';

export const RUN_STATUS_LABEL: Record<RunStatus, string> = {
  laufend: 'Laufend',
  abgeschlossen: 'Abgeschlossen',
  abgebrochen: 'Abgebrochen',
};

/** Grundform des Abbruchs: ersatzlos oder mit neuem Index bzw. neuer Ausgabe. */
export type AbbruchArt =
  | 'ersatzlos'
  | 'neuer_index'
  | 'aufgeteilt'
  | 'gebuendelt'
  | 'neu_gestartet'
  | 'aus_sicherung';

export const ABBRUCH_ART_LABEL: Record<AbbruchArt, string> = {
  ersatzlos: 'ersatzlos',
  neuer_index: 'neuer Index / neue Ausgabe',
  // Kein Abbruch im eigentlichen Sinn: der gebündelte Lauf eines
  // Planverzeichnisses wurde in Einzelläufe seiner Pläne überführt.
  aufgeteilt: 'in Einzelläufe der Pläne aufgeteilt',
  // Ebenso kein Abbruch: der Einzellauf eines Plans ging wieder im gebündelten
  // Lauf seines Verzeichnisses auf.
  gebuendelt: 'wieder im Planlauf des Verzeichnisses gebündelt',
  // Ebenso kein Abbruch: der Planlauf begann mit einem (anderen) Workflow von
  // vorn; der bisherige Lauf bleibt zum Nachschlagen erhalten.
  neu_gestartet: 'mit geändertem Workflow neu gestartet',
  // Ebenso kein Abbruch: der Lauf wurde beim Abgleich mit einer Sicherung durch
  // deren Stand ersetzt und bleibt zum Nachschlagen erhalten.
  aus_sicherung: 'durch den Stand einer Sicherung ersetzt',
};

export interface PlanRun {
  id: ID;
  projectId: ID;
  documentId: ID;
  /** Vorlage, aus der der Lauf erzeugt wurde (nur Herkunftsnachweis). */
  templateId: ID | null;
  templateName: string;
  name: string;
  /** Index bzw. Ausgabe, für die dieser Lauf geführt wird. */
  index: string;
  start: ISODate;
  status: RunStatus;
  /** Begründung, falls der Lauf abgebrochen wurde. */
  abbruchGrund: string | null;
  abbruchDatum: ISODate | null;
  abbruchArt: AbbruchArt | null;
  /** Bei „neuer Index“: der Index bzw. die Ausgabe des Nachfolgelaufs. */
  abbruchNeuerIndex: string | null;
  /**
   * Planänderung nach dem Abschluss: An die Stelle dieses abgeschlossenen Laufs
   * trat ein neuer Index bzw. eine neue Ausgabe. Der Lauf bleibt „abgeschlossen“
   * mit seinem Ist, ist aber nicht mehr der aktuelle Lauf des Eintrags
   * (istAktuellerLauf). Fehlt bzw. null = nicht ersetzt.
   */
  ersetztDurch?: ErsetztDurch | null;
  /**
   * Eingang Soll des Eintrags in dem Augenblick, in dem ein neuer Index bzw. eine
   * neue Ausgabe (oder ein Neustart) an die Stelle dieses Laufs trat – das
   * Eingang Soll des Eintrags gilt danach nur noch für den neuen Lauf. Fehlt =
   * es gilt das des Eintrags (eingangSollDesLaufs).
   */
  eingangSollFest?: ISODate | null;
  /**
   * Der Lauf gehört zu einem Projekt, das bis Fassung 20 in Kalendertagen
   * rechnete (gesetzt von `arbeitstageFassung20` in store/storage.ts; in der
   * Oberfläche nicht zu sehen): Das festgehaltene Soll erledigter Schritte und
   * früherer Durchläufe kann in Kalendertagen stehen – der Unterschied steckt im
   * Terminnachweis ohne eigenen Text in „Kalender geändert“ (beim Auftraggeber);
   * gelesen wird das Kennzeichen dort nicht mehr. Geht mit, wenn ein Lauf seinen Stand weitergibt (`laufUebernehmen`), nicht
   * auf einen neuen Index. Fehlt = nein.
   */
  kalendertageVorFassung20?: boolean;
  /** Kopie der Schritte – individuelle Abweichungen ändern nur diese Instanz. */
  steps: RunStep[];
  bemerkung: string;
  /** Änderungsprotokoll, älteste Einträge zuerst. */
  protokoll: ProtokollEintrag[];
  /** Beim Start festgehaltener Plan (Grundlage des Terminnachweises). */
  basis: Basisplan | null;
}

/** Vermerk an einem abgeschlossenen Lauf, an dessen Stelle ein neuer Index trat. */
export interface ErsetztDurch {
  /** Index bzw. Ausgabe des neuen Laufs. */
  index: string;
  /** Tag der Planänderung. */
  datum: ISODate;
  /** Anlass der Änderung; leer = ohne Angabe. */
  grund: string;
}

/**
 * Je Eintrag gilt höchstens ein Lauf als aktueller: weder abgebrochen noch
 * durch einen neuen Index bzw. eine neue Ausgabe ersetzt. Listen, Zähler,
 * Fristen, Export und Abgleich fragen allein hier – nicht „nicht abgebrochen“.
 */
export function istAktuellerLauf(run: Pick<PlanRun, 'status' | 'ersetztDurch'>): boolean {
  return run.status !== 'abgebrochen' && !run.ersetztDurch;
}

/**
 * Ein neuer Index bzw. eine neue Ausgabe trat an die Stelle des Laufs: nach
 * dem Abschluss (ersetztDurch) oder mit dem Abbruch eines laufenden Laufs
 * (Abbruchart „neuer Index“).
 */
export function laufAbgeloest(run: Pick<PlanRun, 'status' | 'abbruchArt' | 'ersetztDurch'>): boolean {
  return Boolean(run.ersetztDurch) || (run.status === 'abgebrochen' && run.abbruchArt === 'neuer_index');
}

/** Index bzw. Ausgabe des Nachfolgers eines abgelösten Laufs (siehe laufAbgeloest); sonst null. */
export function neuerIndexVon(run: Pick<PlanRun, 'abbruchNeuerIndex' | 'ersetztDurch'>): string | null {
  return run.ersetztDurch ? run.ersetztDurch.index : run.abbruchNeuerIndex;
}

/**
 * Eingang Soll, das für einen Lauf gilt: das des Eintrags – außer bei einem
 * Lauf, an dessen Stelle ein anderer trat (eingangSollFest).
 */
export function eingangSollDesLaufs(
  run: Pick<PlanRun, 'eingangSollFest'>,
  doc: Pick<PlanDocument, 'eingangSoll'> | undefined,
): ISODate | null {
  return run.eingangSollFest !== undefined ? run.eingangSollFest : (doc?.eingangSoll ?? null);
}

export type StepStatus = 'offen' | 'laufend' | 'erledigt' | 'uebersprungen';

export const STEP_STATUS_LABEL: Record<StepStatus, string> = {
  offen: 'Offen',
  laufend: 'Laufend',
  erledigt: 'Erledigt',
  uebersprungen: 'Übersprungen',
};

export interface RunStep {
  id: ID;
  name: string;
  typ: StepType;
  /** Verantwortliche Rolle. */
  roleName: string;
  /**
   * Konkret zuständige Person. Sie ergibt sich laufend aus
   * der Besetzung der Funktion im Projekt – ändert sich diese, zieht der
   * Planlauf nach.
   */
  contactId: ID | null;
  /**
   * Von Hand gesetzte Person. Sie bleibt stehen, auch wenn die Funktion im
   * Besetzung der Funktion anders lautet.
   */
  contactManuell: boolean;
  /** Frist in Tagen ab dem tatsächlichen Eingang (siehe ProcessTemplateStep). */
  fristTage: number;
  /**
   * Soll-Datum: Eingang + Frist, berechnet von recalcSollDaten. Bei künftigen
   * Schritten eine Prognose (nie vor heute). Von Hand überschreibbar (sollManuell).
   * Außerhalb des Verlaufs leer – außer einem von Hand gesetzten Soll.
   */
  sollDatum: ISODate | null;
  /**
   * true, sobald der Nutzer das Soll-Datum manuell gesetzt hat – nur zusammen
   * mit einem Datum. Ein Soll von Hand ist keine Abweichung vom Workflow
   * (`abweichung` bleibt unberührt).
   */
  sollManuell: boolean;
  /**
   * Nur mit sollManuell, freiwillig: Grund des Solls von Hand. Steht im
   * Änderungsprotokoll, im Posten „Soll von Hand“ des Terminnachweises und
   * als Vorschlag in dessen Zuordnung von Hand.
   */
  sollGrund?: string;
  /**
   * Nur mit sollManuell: auf Wunsch welcher Seite das Soll von Hand gesetzt
   * wurde – nur noch aus früheren Fassungen (das Feld „Auf Wunsch von“ gibt es
   * nicht mehr); sie bleibt, solange das Soll von Hand sein Datum behält
   * (Schritt anpassen). Belegt den Posten „Soll von Hand“ im Terminnachweis
   * vor – ohne Angabe die Seite der Funktion des Schritts.
   */
  sollSeite?: Seite | null;
  /**
   * Beim Erledigen bzw. Überspringen festgehaltenes Soll (aus Eingang + Frist):
   * Später hinzugekommene oder entfallene freie Tage verschieben es nicht mehr,
   * verschoben werden nur offene Schritte. Gesetzt und gelöscht allein von
   * `recalcSollDaten` (engine.ts) – in der Neuberechnung desselben Speicherns,
   * mit dem der Schritt erledigt wird; „Wieder öffnen“ und ein Rücksprung
   * löschen es. Ein Soll von Hand oder das Eingang Soll des ersten Schritts
   * brauchen es nicht. Eine Korrektur von Eingang oder Frist am erledigten
   * Schritt (`aenderungenAufLauf`) rechnet es neu.
   */
  sollFest?: ISODate;
  istDatum: ISODate | null;
  /**
   * Fester, tatsächlicher Eingang: gesetzt, sobald der Schritt ansteht – aus dem
   * Abschluss der Vorgänger bzw. beim Rücksprung aus dem Ist des Auslösers –,
   * danach nicht mehr automatisch geändert. Am ersten Schritt im ersten
   * Durchlauf der geplante Beginn (das frühere Datum aus Start und Eingang
   * Soll). Nur bei anstehenden und erledigten Schritten belegt.
   */
  eingangIst: ISODate | null;
  /** Der Eingang wurde bei der Umstellung des Bestands geschätzt. */
  eingangGeschaetzt: boolean;
  /** Berechnet (recalc): eingangIst bzw. der voraussichtliche Eingang; außerhalb des Verlaufs null. */
  eingangDatum: ISODate | null;
  /** Momentaufnahme beim Erledigen bzw. Überspringen. */
  abschlussInfo: AbschlussInfo | null;
  /** Frühere, durch Rücksprung oder erneute Bearbeitung beendete Durchläufe. */
  historie: SchrittDurchlauf[];
  /** Vorbereitete Erinnerungen (letzteErinnerung = Zeitpunkt der letzten). */
  erinnerungen: Erinnerung[];
  /** Von Hand zugeordnete Verzugstage des laufenden Durchlaufs. */
  verzugZuordnung: VerzugAnteil[];
  /** Nur Entscheidungen: Ursache der Nacharbeit, wenn mit einer Nacharbeit-Antwort erledigt. */
  nacharbeitSeite: Seite | null;
  /** Zweig eines parallelen Blocks (siehe ProcessTemplateStep). */
  parallel: Parallel | null;
  /**
   * Durchgang durch den Block: für alle Schritte eines Blocks gemeinsam erhöht,
   * wenn der ganze Block erneut betreten wird. Außerhalb von Blöcken 1.
   */
  blockDurchgang: number;
  status: StepStatus;
  /**
   * Für diesen Lauf geändert (Bezeichnung, Frist, Funktion oder Art) oder eingefügt. Was davon heute noch vom
   * Workflow abweicht, sagt `abweichendeSchritte` (domain/workflowVergleich.ts) – danach richtet sich die Anzeige.
   */
  abweichung: boolean;
  bemerkung: string;
  /** Zeitpunkt der letzten vorbereiteten Erinnerung (ISO-Zeitstempel). */
  letzteErinnerung: string | null;
  /** Antwortmöglichkeiten bei Entscheidungen. */
  antworten: Antwort[];
  /**
   * Gewählte Antwort; ohne Auswahl gilt die erste Möglichkeit. An einem
   * übersprungenen Schritt nur der Weg, dem der Ablauf folgt – gegeben hat sie
   * niemand, angezeigt wird sie über `antwortAngabe`.
   */
  gewaehlteAntwortId: ID | null;
  /** Nachfolger bei Aufgaben (siehe ProcessTemplateStep). */
  naechster: ID | 'ende' | null;
  /** Zählt, zum wievielten Mal der Schritt durchlaufen wird (Rücksprünge). */
  durchlauf: number;
  /** Bei erfolgreichem Abschluss zu erfassender Nachweis. */
  nachweis: Nachweis;
  /**
   * Erfasste Freigabe- bzw. Prüfbericht-Nummer. An einem offenen Schritt (nach
   * „Wieder öffnen“ als Korrektur) ist sie samt Freigabedatum nur die Vorbelegung
   * für den nächsten Abschluss (`nachweisVorbelegung` in domain/abschluss.ts) –
   * sie gilt nicht und wird nirgends als Nachweis genannt.
   */
  nachweisNummer: string | null;
  /**
   * Datum der Freigabe von Hand (nur Nachweis „Freigabe-Nr.“) – etwa das
   * Datum auf der Freigabe des BVB, wenn sie erst danach eingeht. Reine
   * Angabe ohne Wirkung auf Fristen und Ablauf; ohne Angabe gilt das Ist
   * (`freigabeVon` in domain/nachweis.ts, `freigabeDatum` in domain/email.ts).
   */
  freigabeDatum?: ISODate;
  /**
   * Tag, an dem zuletzt ein Prüfbericht zu diesem Schritt als PDF entstand
   * („Prüfbericht erstellt am …“, nur am Schritt „Formale Prüfung“,
   * `pruefberichtMoeglich`). Der Bericht selbst wird nicht gespeichert; reine
   * Angabe ohne Wirkung auf den Ablauf.
   */
  pruefberichtErstellt?: ISODate;
  /**
   * Nur an einem im laufenden Planlauf eingefügten Schritt: was anstand, als er
   * davor eingefügt wurde (`schrittErgaenzen` in domain/abschluss.ts). Der
   * unterbrochene Schritt selbst wartet wieder und verliert seinen Eingang –
   * der Terminnachweis nennt die Zeit, die er schon lag, mit diesen Angaben
   * statt als „Übergabelücke“. Wirkt nicht auf Fristen und Ablauf.
   */
  unterbrochen?: Unterbrechung[];
  /** E-Mail-Regeln (siehe ProcessTemplateStep); beim Start aus dem Workflow übernommen. */
  mails: MailRegel[];
  /** Anliegen der Versandmail (siehe ProcessTemplateStep). */
  versandAnliegen: VersandAnliegen | null;
}

/**
 * Ein Schritt, der anstand, als davor ein anderer eingefügt wurde –
 * Momentaufnahme mit Texten und Tagen, ohne Kennungen.
 */
export interface Unterbrechung {
  name: string;
  /** Seite seiner Funktion an diesem Tag. */
  seite: Seite | null;
  /** Name der zuständigen Person an diesem Tag (leer ohne). */
  kontaktName: string;
  /** Sein Eingang, mit der Unterbrechung verloren – danach beginnt die Frist neu. */
  eingang: ISODate;
  /** Nur, wenn dieser Eingang bei der Umstellung des Bestands geschätzt wurde. */
  eingangGeschaetzt?: true;
  /** Tag der Unterbrechung – zugleich der Eingang des eingefügten Schritts. */
  bis: ISODate;
  /** Sein Soll an diesem Tag. */
  soll: ISODate | null;
}

/** Momentaufnahme beim Erledigen bzw. Überspringen eines Schritts. */
export interface AbschlussInfo {
  roleName: string;
  /** Seite der Projektfunktion zum Zeitpunkt des Abschlusses. */
  seite: Seite | null;
  /** Name der zuständigen Person zum Zeitpunkt des Abschlusses. */
  kontaktName: string;
  /** Wer den Abschluss vermerkt hat. */
  bearbeiter: string;
  /** ISO-Zeitstempel. */
  zeitpunkt: string;
}

/** Ein beendeter Durchlauf eines Schritts – unveränderlich festgehalten. */
export interface SchrittDurchlauf {
  durchlauf: number;
  blockDurchgang: number;
  name: string;
  roleName: string;
  seite: Seite | null;
  contactId: ID | null;
  kontaktName: string;
  eingang: ISODate | null;
  eingangGeschaetzt: boolean;
  soll: ISODate | null;
  sollManuell: boolean;
  /** Siehe RunStep.sollGrund. */
  sollGrund?: string;
  /** Siehe RunStep.sollSeite. */
  sollSeite?: Seite | null;
  ist: ISODate | null;
  status: StepStatus;
  fristTage: number;
  /** Text der gewählten Antwort (Entscheidungen) – übersprungen nur der Weg, siehe RunStep.gewaehlteAntwortId. */
  antwort: string | null;
  antwortNacharbeit: boolean;
  nacharbeitSeite: Seite | null;
  /** Nur die des abgeschlossenen Durchlaufs, siehe RunStep.nachweisNummer. */
  nachweisNummer: string | null;
  /** Siehe RunStep.freigabeDatum. */
  freigabeDatum?: ISODate;
  /** Siehe RunStep.pruefberichtErstellt. */
  pruefberichtErstellt?: ISODate;
  /** Siehe RunStep.unterbrochen. */
  unterbrochen?: Unterbrechung[];
  bemerkung: string;
  verzugZuordnung: VerzugAnteil[];
  grund: 'ruecksprung' | 'wieder_geoeffnet';
  /**
   * Wer die erneute Bearbeitung zu vertreten hat – nur am wieder geöffneten
   * Schritt selbst (`wieder_geoeffnet`), nicht an denen danach, und nur, seit es
   * das Feld gibt. Der Terminnachweis rechnet dieser Seite die Nacharbeit aller
   * Schritte zu, die mit demselben `beendetAm` zurückgesetzt wurden. Nicht
   * `nacharbeitSeite`: Die gehört zur Antwort dieses Durchlaufs.
   */
  oeffnungSeite?: Seite;
  /** ISO-Zeitstempel, zu dem der Durchlauf endete. */
  beendetAm: string;
}

/** Eine vorbereitete Erinnerung bzw. E-Mail zu einem Schritt. */
export interface Erinnerung {
  /** ISO-Zeitstempel. */
  zeitpunkt: string;
  contactId: ID | null;
  kontaktName: string;
  /** Verwendete Adresse(n). */
  an: string;
  betreff: string;
  anlass: EmailAnlass | null;
  /**
   * Weg der Übergabe: „In Outlook öffnen“ (mailto), „Text kopieren“ bzw. als
   * Sammel-E-Mail. `web` erzeugt KaPlan nicht mehr (einen Knopf „Outlook im
   * Web“ gibt es nicht); es bleibt nur, damit Einträge früherer Fassungen
   * lesbar bleiben.
   */
  weg: 'outlook' | 'web' | 'kopie' | 'sammel';
  /** Durchlauf des Schritts; null = unbekannt (vor Fassung 13). */
  durchlauf: number | null;
}

/** Von Hand einer Seite zugeordnete Verzugstage. */
export interface VerzugAnteil {
  seite: Seite;
  tage: number;
  grund: string;
  /** ISO-Zeitstempel. */
  zeitpunkt: string;
  bearbeiter: string;
}

/**
 * Art eines Protokolleintrags, soweit die Chronik des Exports sie braucht
 * (domain/chronik.ts): eine Terminänderung (Eingang, Soll von Hand, Frist,
 * Start, Basis, freie Tage des Projekts, Eingang Soll des Eintrags, ergänzter
 * oder entfernter Schritt) bzw. Start und Ende des Planlaufs.
 */
export type ProtokollArt = 'termin' | 'planlauf';

/** Eintrag im Änderungsprotokoll eines Planlaufs. */
export interface ProtokollEintrag {
  /** ISO-Zeitstempel. */
  zeitpunkt: string;
  bearbeiter: string;
  stepId: ID | null;
  text: string;
  /** Eintrag stammt aus dem Abgleich mit einer Sicherung. */
  quelle?: 'import';
  /**
   * Art für die Chronik (siehe ProtokollArt), gesetzt von domain/protokoll.ts;
   * fehlt bei allen übrigen Einträgen und bei Einträgen früherer Fassungen –
   * die erkennt die Chronik am Text.
   */
  art?: ProtokollArt;
}

/** Beim Start eines Laufs festgehaltener Plan. */
export interface Basisplan {
  /** ISO-Zeitstempel. */
  festgelegtAm: string;
  /** Eingang Soll des Eintrags bzw. Start des Laufs. */
  anker: ISODate;
  /**
   * Eingang Soll des Eintrags bei der Festlegung (null = keiner, der Anker ist
   * der Start). Fehlt bei älteren Basisplänen – dann gilt: Anker ≠ Start.
   */
  eingangSoll?: ISODate | null;
  /** Ende im Regelweg; null, wenn es sich nicht berechnen ließ (Schleife). */
  planEnde: ISODate | null;
  /** In Arbeitstagen festgelegt – seit Fassung 20 stets; ältere Basispläne können Kalendertage führen. */
  arbeitstage: boolean;
  /** Fristen aller Schritte zum Zeitpunkt der Festlegung. */
  fristen: Record<ID, number>;
  grund: string;
}

/** Vermerk über ein gelöschtes Element (für den Abgleich mit Sicherungen). */
export interface Loeschvermerk {
  id: ID;
  art: 'projekt' | 'eintrag' | 'lauf' | 'kontakt' | 'funktion' | 'workflow' | 'gewerk' | 'emailVorlage';
  projectId: ID | null;
  bezeichnung: string;
  /** ISO-Zeitstempel. */
  am: string;
  bearbeiter: string;
  /**
   * Was beim Löschen bekannt war (Zeitpunkte in Millisekunden): an einem Planlauf die seiner Protokollzeilen und
   * sein Stand (`laufStand`), sonst die letzte Änderung (`geaendertAm`). Was eine andere Person darüber hinaus
   * eingetragen hat, nennt ihr der Abgleich, bevor sie die Löschung übernimmt. Fehlt an älteren Vermerken –
   * dort zählt `am`.
   */
  bekannt?: (number | string)[];
}

/* ------------------------------------------------------------------ */
/* Gesamter lokaler Datenbestand                                       */
/* ------------------------------------------------------------------ */

export interface AppData {
  version: number;
  /** Fassung der übernommenen Stammdaten (siehe STAMMDATEN_VERSION). */
  stammdatenVersion: number;
  bearbeiter: Bearbeiter;
  /** Gepflegte Gewerke – mitgeliefert und selbst ergänzt. */
  gewerke: string[];
  /** Projektübergreifende Funktionen. */
  standardRollen: StandardRolle[];
  /** Projektübergreifende E-Mail-Vorlagen (Reiter „Vorlagen“). */
  emailVorlagen: EmailTemplate[];
  projects: Project[];
  roles: Role[];
  contacts: Contact[];
  documents: PlanDocument[];
  templates: ProcessTemplate[];
  runs: PlanRun[];
  /** Vermerke über gelöschte Elemente. */
  geloescht: Loeschvermerk[];
}
