/**
 * Aufbereitung vorgefertigter E-Mails aus den Projektvorlagen.
 * Platzhalter werden im Format {{schluessel}} ersetzt.
 */
import { formatDate, today } from '../../../shared/dates';
import { relativText, tageText, verzugBisHeute, zeitrahmen } from './zaehlweise';
import { aktuelleSchritte, istErledigt, massgeblicheAntwort, nachfolger, strukturVon, verfolgen, zielVon } from './ablauf';
import { kontaktName } from './engine';
import { mitlaufendePlaene, paketVon } from './uebersicht';
import {
  STANDARD_BEARBEITER,
  VERSAND_ANLIEGEN_LABEL,
  type AppData,
  type Bearbeiter,
  type Contact,
  type EmailAnlass,
  type EmailTemplate,
  type Erinnerung,
  type ID,
  type PlanDocument,
  type PlanRun,
  type Project,
  type ProjectSettings,
  type RunStep,
  type VersandAnliegen,
} from './types';

/** Gruppen der Platzhalter im Vorlagen-Editor (je Gruppe eine Farbe). */
export type PlatzhalterKategorie = 'empfaenger' | 'plan' | 'termine' | 'versand' | 'sonstiges';

export const PLATZHALTER_KATEGORIEN: { id: PlatzhalterKategorie; label: string }[] = [
  { id: 'empfaenger', label: 'Empfänger' },
  { id: 'plan', label: 'Projekt und Plan' },
  { id: 'termine', label: 'Termine' },
  { id: 'versand', label: 'Versand' },
  { id: 'sonstiges', label: 'Sonstiges' },
];

export interface Platzhalter {
  schluessel: string;
  /** Kurze Beschriftung des Bausteins im Editor, z.B. „Soll-Termin“. */
  label: string;
  kategorie: PlatzhalterKategorie;
  beschreibung: string;
  /** Beispielwert für Tooltip und Vorschau im Editor. */
  beispiel: string;
}

const P = (
  schluessel: string,
  label: string,
  kategorie: PlatzhalterKategorie,
  beschreibung: string,
  beispiel: string,
): Platzhalter => ({ schluessel, label, kategorie, beschreibung, beispiel });

export const PLATZHALTER: Platzhalter[] = [
  P('anrede', 'Anrede', 'empfaenger', 'Anrede-Zeile, z.B. „Sehr geehrte Frau Berger,“', 'Sehr geehrte Frau Berger,'),
  P('empfaenger', 'Empfänger', 'empfaenger', 'Vor- und Nachname des Empfängers', 'Katrin Berger'),
  P('empfaenger.firma', 'Firma', 'empfaenger', 'Firma des Empfängers', 'Ingenieurbüro Berger'),
  P('empfaenger.anschrift', 'Anschrift', 'empfaenger', 'Anschrift des Empfängers (einzeilig)', 'Billstraße 88, 20539 Hamburg'),
  P('rolle', 'Funktion', 'empfaenger', 'Funktion im Prozessschritt', 'Fachplaner'),
  P('projekt', 'Projekt', 'plan', 'Projektname', 'Ausbaustrecke Nordkreuz'),
  P('projekt.nummer', 'Projektnummer', 'plan', 'Projektnummer (ohne Nummer entfällt auch die Klammer darum)', '2026-014'),
  P(
    'projekte',
    'Projekt mit Nummer',
    'plan',
    '„im Projekt „Name“ (Nummer)“ – ohne Nummer nur mit dem Namen',
    'im Projekt „Ausbaustrecke Nordkreuz“ (2026-014)',
  ),
  P('plan', 'Plantitel', 'plan', 'Titel von Plan / Paket / Verzeichnis', 'Planverzeichnis Überbau'),
  P(
    'plan.nummer',
    'Plannummer',
    'plan',
    'Plannummer (ohne Nummer entfällt auch der Gedankenstrich zum Plantitel; im Betreff steht ersatzweise der Titel)',
    'NK-KIB-PLV-001',
  ),
  P('plan.index', 'Planindex', 'plan', 'Planindex', 'C'),
  P('plan.gewerk', 'Gewerk', 'plan', 'Gewerk des Plans', 'KIB'),
  P('plan.phase', 'Planungsphase', 'plan', 'Planungsphase', 'Ausführungsplanung'),
  P('planlauf', 'Planlauf', 'plan', 'Bezeichnung des Planlaufs', 'Planlauf NK-KIB-PLV-001'),
  P('schritt', 'Schritt', 'plan', 'Name des Prozessschritts', 'Fachprüfung'),
  P('antwort', 'Antwort', 'plan', 'Entscheidung: die gewählte Antwort, z.B. „Nein“ (sonst leer)', 'Ja'),
  P(
    'freigabe.nr',
    'Freigabe-Nr.',
    'plan',
    'Die beim Erledigen der Freigabe erfasste Nummer (Schritt mit Nachweis „Freigabe-Nr.“, zustimmende Antwort; ohne Nummer „[Freigabe-Nr. fehlt]“)',
    'FG-2026-117',
  ),
  P(
    'ausloeser.schritt',
    'Auslöser: Schritt',
    'plan',
    'Die Entscheidung, über die der Planlauf an diesen Schritt kam – etwa die Fachprüfung vor „Rückmeldung an Planer“ (ohne eine solche „[Auslöser fehlt]“)',
    'Fachprüfung',
  ),
  P('ausloeser.antwort', 'Auslöser: Antwort', 'plan', 'Die dort gewählte Antwort, z.B. „Nein“', 'Nein'),
  P(
    'ausloeser.person',
    'Auslöser: Person',
    'plan',
    'Wer die Entscheidung bearbeitet hat (ohne Person die Funktion), z.B. die Prüferin',
    'Yuki Tanaka',
  ),
  P('soll', 'Soll-Termin', 'termine', 'Soll-Termin, z.B. 14.03.2026', '30.09.2026'),
  P('frist', 'Frist', 'termine', 'Abstand zum Soll in Arbeitstagen, z.B. „in 3 Arbeitstagen“ oder „5 Arbeitstage überfällig“', 'in 5 Arbeitstagen'),
  P('verzug', 'Verzug', 'termine', 'Verzug mit Einheit, z.B. „5 Arbeitstage“ (0 falls im Plan)', '0'),
  P('verzug.zahl', 'Verzug (Zahl)', 'termine', 'Verzug als Zahl (Arbeitstage)', '0'),
  P('heute', 'Heute', 'termine', 'Heutiges Datum', '15.09.2026'),
  P('ausloeser.datum', 'Auslöser: Datum', 'termine', 'Ist-Datum der Entscheidung, z.B. 14.03.2026', '28.09.2026'),
  P(
    'freigabe.datum',
    'Freigabedatum',
    'termine',
    'Tag der Freigabe: das erfasste Freigabedatum, sonst das Ist-Datum des Schritts, aus dem die Freigabe-Nr. stammt (ohne Freigabe-Nr. „[Freigabedatum fehlt]“)',
    '06.10.2026',
  ),
  P('anliegen', 'Anliegen', 'versand', 'Versandmail: Anliegen des vorangehenden Versandschritts, z.B. „Freigabe“', 'Freigabe'),
  P('sharepoint.eingang', 'SharePoint Eingang', 'versand', 'Versandmail: SharePoint-Link Eingang des Empfängers', 'https://example.sharepoint.com/sites/nordkreuz/eingang'),
  P('sharepoint.ausgang', 'SharePoint Ausgang', 'versand', 'Versandmail: SharePoint-Link Ausgang des Empfängers', 'https://example.sharepoint.com/sites/nordkreuz/ausgang'),
  P(
    'versandliste',
    'Versandliste',
    'versand',
    'Versandmail: Unterlagen nach Planpaketen („Paket:“ und darunter „* Codierung Titel“)',
    'NK-KIB-PP-01 Überbau:\n* NK-KIB-PLV-001 Planverzeichnis Überbau\n  – NK-KIB-001 Übersicht\n  – NK-KIB-002 Bewehrung',
  ),
  P(
    'liste',
    'Planliste',
    'sonstiges',
    'Sammel-E-Mail: Liste der Pläne mit Schritt und Soll',
    '• NK-KIB-PLV-001 – Planverzeichnis Überbau (Index C): Fachprüfung, Soll 30.09.2026',
  ),
  P('anzahl', 'Anzahl Pläne', 'sonstiges', 'Sammel-E-Mail: Anzahl der Pläne in der Liste', '1'),
  P(
    'absender',
    'Absender',
    'sonstiges',
    'Absendername aus den Projekteinstellungen, sonst „Angemeldet als“ – Outlook hängt die Signatur an',
    'Planlaufmanagement Nordkreuz',
  ),
  P(
    'absender.email',
    'Absender-E-Mail',
    'sonstiges',
    'Absender-E-Mail aus den Projekteinstellungen, sonst „Angemeldet als“',
    'planlauf@example.de',
  ),
];

/** Beispielwerte aller Platzhalter – für die Vorschau im Vorlagen-Editor (den Absender setzt dort `absenderWerte`). */
export const BEISPIEL_WERTE: Record<string, string> = Object.fromEntries(PLATZHALTER.map((p) => [p.schluessel, p.beispiel]));

export interface MailKontext {
  project: Project;
  run: PlanRun;
  step: RunStep;
  contact: Contact | null;
  data: AppData;
}

export function werteFuerKontext(ctx: MailKontext): Record<string, string> {
  const { project, run, step, contact, data } = ctx;
  const doc = data.documents.find((d) => d.id === run.documentId);
  // Frist und Verzug wie im Terminnachweis: Arbeitstage ohne die freien Tage des Projekts
  const rahmen = zeitrahmen(project);
  const verzug = verzugBisHeute(step, rahmen);
  return {
    anrede: anredeZeile(contact),
    empfaenger: contact ? `${contact.vorname} ${contact.nachname}`.trim() : '',
    'empfaenger.firma': contact?.firma ?? '',
    'empfaenger.anschrift': (contact?.anschrift ?? '').replace(/\s*\n\s*/g, ', '),
    rolle: step.roleName,
    projekt: project.name,
    'projekt.nummer': project.nummer,
    projekte: projekteText(project),
    plan: doc?.titel ?? '',
    'plan.nummer': doc?.nummer ?? '',
    'plan.index': doc?.index ?? '',
    'plan.gewerk': doc?.gewerk ?? '',
    'plan.phase': doc?.planungsphase ?? '',
    planlauf: run.name,
    schritt: step.name,
    antwort: antwortText(step),
    'freigabe.nr': freigabeNummer(run) ?? FEHLT_FREIGABE,
    'freigabe.datum': freigabeDatum(run) ?? FEHLT_FREIGABEDATUM,
    ...ausloeserWerte(run, step.id, data.contacts),
    soll: formatDate(step.sollDatum),
    frist: relativText(step.sollDatum, rahmen),
    verzug: tageText(verzug),
    'verzug.zahl': String(verzug),
    liste: listenZeile({ step, doc }, verzug),
    anzahl: '1',
    anliegen: anliegenText(versandSchrittVor(run, step.id)?.versandAnliegen ?? null),
    'sharepoint.eingang': contact?.sharepointEingang?.trim() || FEHLT_EINGANG,
    'sharepoint.ausgang': contact?.sharepointAusgang?.trim() || FEHLT_AUSGANG,
    versandliste: versandListe([run.documentId], data.documents),
    heute: formatDate(today()),
    ...absenderWerte(data.bearbeiter, project.settings),
  };
}

/**
 * Absender, der ohne eigenen Absender des Projekts gilt: Name und E-Mail unter
 * „Angemeldet als“ – leer, solange dort nichts eingetragen ist (der Vorgabename
 * zählt nicht). Die Karte „E-Mails“ der Projekteinstellungen zeigt ihn als
 * Vorschlag ihrer Felder.
 */
export function absenderVorgabe(bearbeiter: Bearbeiter): { name: string; email: string } {
  const name = bearbeiter.name.trim();
  return { name: name === STANDARD_BEARBEITER ? '' : name, email: bearbeiter.email?.trim() ?? '' };
}

/**
 * Werte der Platzhalter {{absender}} und {{absender.email}}: je Feld die Angabe
 * des Projekts, sonst die unter „Angemeldet als“ (`absenderVorgabe`); gibt es
 * beides nicht, „[Absender fehlt]“ bzw. „[Absender-E-Mail fehlt]“. Ohne Projekt
 * (Vorschau im Vorlagen-Editor) wie in einem Projekt ohne eigenen Absender.
 */
export function absenderWerte(
  bearbeiter: Bearbeiter,
  projekt?: Pick<ProjectSettings, 'absenderName' | 'absenderEmail'>,
): Record<'absender' | 'absender.email', string> {
  const vorgabe = absenderVorgabe(bearbeiter);
  const wert = (eigener: string | undefined, sonst: string) => (eigener?.trim() ? eigener : sonst);
  return {
    absender: wert(projekt?.absenderName, vorgabe.name || FEHLT_ABSENDER),
    'absender.email': wert(projekt?.absenderEmail, vorgabe.email || FEHLT_ABSENDER_EMAIL),
  };
}

/**
 * Der Schritt, aus dem {{freigabe.nr}} und {{freigabe.datum}} stammen: ein
 * erledigter Schritt mit Nachweis „Freigabe-Nr.“ und erfasster Nummer – bei
 * einer Entscheidung mit der ersten, zustimmenden Antwort; nur dann fragt
 * „Schritt erledigen“ nach ihr (`braucheNachweis` in abschluss.ts), eine
 * Ablehnung hat keine. Von mehreren der zuletzt erledigte. Eigene Suche im
 * Lauf, unabhängig von anderen Auswertungen der Freigabe. Ohne Nummer
 * undefined.
 */
function freigabeMitNummer(run: Pick<PlanRun, 'steps'>): RunStep | undefined {
  const mitNummer = run.steps.filter(
    (s) =>
      s.nachweis === 'freigabe' &&
      s.status === 'erledigt' &&
      Boolean(s.nachweisNummer?.trim()) &&
      (s.typ !== 'entscheidung' || massgeblicheAntwort(s)?.id === s.antworten[0]?.id),
  );
  const wann = (s: RunStep) => `${s.istDatum ?? ''}|${s.abschlussInfo?.zeitpunkt ?? ''}`;
  return [...mitNummer].sort((a, b) => wann(b).localeCompare(wann(a)))[0];
}

/** Die Freigabe-Nr. eines Planlaufs ({{freigabe.nr}}, siehe freigabeMitNummer); ohne Nummer undefined. */
export function freigabeNummer(run: Pick<PlanRun, 'steps'>): string | undefined {
  return freigabeMitNummer(run)?.nachweisNummer?.trim() || undefined;
}

/**
 * Der Tag der Freigabe ({{freigabe.datum}}): das Freigabedatum von Hand
 * desselben Schritts, aus dem die Freigabe-Nr. stammt (freigabeMitNummer,
 * RunStep.freigabeDatum), sonst sein Ist – nicht der Tag des Versands. Ohne
 * Freigabe-Nr. undefined.
 */
export function freigabeDatum(run: Pick<PlanRun, 'steps'>): string | undefined {
  const schritt = freigabeMitNummer(run);
  const tag = schritt?.freigabeDatum ?? schritt?.istDatum;
  return tag ? formatDate(tag) : undefined;
}

/**
 * Die Entscheidung, über die der Planlauf an einen Schritt kam (Platzhalter
 * {{ausloeser.…}}): der Schritt selbst, wenn er eine mit einer Antwort
 * erledigte Entscheidung ist, sonst die nächste solche Entscheidung rückwärts
 * im Verlauf (`Verlauf.vorgaenger`) – für „Erneute Vorlage von Planer“ nach
 * „Fachprüfung: Nein“ und „Rückmeldung an Planer“ also die Fachprüfung. Von
 * mehreren gleich weit zurück zählt die, deren gewählte Antwort zu dem Schritt
 * führt (`nachfolger`) – nach dem Ausstieg aus einem Block also die ablehnende
 * Prüfung, nicht die im anderen Zweig danach mit „Ja“ erledigte –, darunter
 * bzw. ohne eine solche die zuletzt erledigte. Ohne solche Entscheidung
 * undefined.
 */
export function ausloeserVon(run: Pick<PlanRun, 'steps'>, stepId: ID): RunStep | undefined {
  const verlauf = verfolgen(run.steps);
  const struktur = strukturVon(run.steps);
  const nachId = new Map(run.steps.map((s) => [s.id, s]));
  const entschieden = (s: RunStep | undefined): s is RunStep => Boolean(s && s.typ === 'entscheidung' && s.status === 'erledigt');
  /** Führt die gewählte Antwort der Entscheidung zu einem dieser Schritte (auch als Ausstieg aus dem Block)? */
  const fuehrtZu = (d: RunStep, ziele: Set<ID>) => {
    const i = struktur.index.get(d.id);
    if (i === undefined) return false;
    const f = nachfolger(run.steps, i, zielVon(d), struktur);
    return (f.art === 'schritt' || f.art === 'ausstieg') && ziele.has(run.steps[f.index].id);
  };
  const zuletzt = (liste: RunStep[]) =>
    [...liste].sort((a, b) => (b.abschlussInfo?.zeitpunkt ?? '').localeCompare(a.abschlussInfo?.zeitpunkt ?? ''))[0];
  const gesehen = new Set<ID>([stepId]);
  let ebene: ID[] = [stepId];
  let danach = new Set<ID>();
  while (ebene.length > 0) {
    const treffer = ebene.map((id) => nachId.get(id)).filter(entschieden);
    if (treffer.length > 0) {
      const hierher = treffer.filter((d) => fuehrtZu(d, danach));
      return zuletzt(hierher.length > 0 ? hierher : treffer);
    }
    const davor: ID[] = [];
    for (const id of ebene) {
      for (const v of verlauf.vorgaenger.get(id) ?? []) {
        if (gesehen.has(v)) continue;
        gesehen.add(v);
        davor.push(v);
      }
    }
    danach = new Set(ebene);
    ebene = davor;
  }
  return undefined;
}

/**
 * Werte der Platzhalter {{ausloeser.schritt}}, {{ausloeser.antwort}},
 * {{ausloeser.person}} und {{ausloeser.datum}}; ohne Entscheidung steht
 * „[Auslöser fehlt]“ für den Schritt (der Dialog weist auf Lücken hin), die
 * übrigen bleiben leer.
 */
function ausloeserWerte(run: Pick<PlanRun, 'steps'>, stepId: ID, contacts: Contact[]): Record<string, string> {
  const a = ausloeserVon(run, stepId);
  const person = a
    ? a.abschlussInfo?.kontaktName || kontaktName(contacts.find((c) => c.id === a.contactId)) || a.abschlussInfo?.roleName || a.roleName
    : '';
  return {
    'ausloeser.schritt': a ? a.name : FEHLT_AUSLOESER,
    'ausloeser.antwort': a ? (massgeblicheAntwort(a)?.text ?? '') : '',
    'ausloeser.person': person,
    'ausloeser.datum': a ? formatDate(a.istDatum) : '',
  };
}

/**
 * Gewählte Antwort einer Entscheidung ({{antwort}}): die des erledigten
 * Schritts; ist er nach einem Rücksprung schon wieder offen, die des letzten
 * früheren Durchlaufs. Sonst leer – auch übersprungen: Dort hat niemand geantwortet.
 */
function antwortText(step: RunStep): string {
  if (step.typ !== 'entscheidung') return '';
  if (istErledigt(step)) return step.status === 'uebersprungen' ? '' : (massgeblicheAntwort(step)?.text ?? '');
  const letzter = (step.historie ?? []).at(-1);
  return letzter && letzter.status !== 'uebersprungen' ? (letzter.antwort ?? '') : '';
}

/** Bildet die Anredezeile aus der bei der Person hinterlegten Anrede. */
function anredeZeile(contact: Contact | null): string {
  if (!contact) return 'Guten Tag,';
  const anrede = contact.anrede.trim().toLowerCase();
  const name = contact.nachname.trim();
  if (!name) return 'Guten Tag,';
  if (anrede.startsWith('herr')) return `Sehr geehrter Herr ${name},`;
  if (anrede.startsWith('frau')) return `Sehr geehrte Frau ${name},`;
  return `Guten Tag ${contact.vorname} ${name},`.replace(/\s+/g, ' ');
}

/** Freiwillige Nummern: Ohne sie entfällt auch der Gedankenstrich daneben („{{plan.nummer}} – {{plan}}“). */
const NUMMERN = new Set(['plan.nummer', 'projekt.nummer']);

// Muster für das Umfeld eines Platzhalters (fuelleVorlage)
const PLATZHALTER_RE = String.raw`\{\{\s*[\w.]+\s*\}\}`;
const STRICH_RE = String.raw`[ \t]+–[ \t]+`;
const TRENNER_RE = String.raw`[ \t]*[,;/·–-]?[ \t]*`;
const INHALT_RE = String.raw`[ \t]*${PLATZHALTER_RE}(?:${TRENNER_RE}${PLATZHALTER_RE})*[ \t]*`;
/** Platzhalter, mit Gedankenstrichen verbunden. */
const STRICH_KETTE = new RegExp(`${PLATZHALTER_RE}(?:${STRICH_RE}${PLATZHALTER_RE})+`, 'g');
/** Klammer, in der nur Platzhalter stehen, mit den Leerzeichen davor und danach. */
const PLATZHALTER_KLAMMER = new RegExp(String.raw`([ \t]*)(?:\[(${INHALT_RE})\]|\((${INHALT_RE})\))([ \t]*)`, 'g');

/**
 * Füllt die Platzhalter einer Vorlage ({{schluessel}}); ein unbekannter bleibt
 * stehen. Ein leerer Wert – Projektnummer und Plancodierung sind freiwillig –
 * nimmt sein Umfeld mit, damit keine leere Klammer und kein loser Strich
 * hinausgeht:
 *
 * * Eine Klammer, in der nur leere Platzhalter stehen, entfällt samt ihrem
 *   Abstand („[{{projekt.nummer}}] “, „ ({{projekt.nummer}})“); sind nur einige
 *   leer, entfallen diese („({{ausloeser.person}}, {{ausloeser.datum}})“).
 * * „{{plan.nummer}} – {{plan}}“: Fehlt die Nummer, steht die andere Seite
 *   allein – nur bei NUMMERN, sonst bliebe etwa von „Nummer/Index – Titel“ ohne
 *   Index „Nummer/Titel“.
 *
 * Mehr nicht: Anderes um einen leeren Wert bleibt („Plan-Nr.: “), Zeilen werden
 * nicht gestrichen, und „[… fehlt]“ ist ein Wert. Geändert wird an der Vorlage,
 * bevor die Werte darin stehen – ein Titel mit Klammern oder Strich bleibt, wie
 * er ist.
 */
export function fuelleVorlage(text: string, werte: Record<string, string>): string {
  const name = (platzhalter: string) => platzhalter.replace(/[{}\s]/g, '');
  /** Bekannt, aber ohne Zeichen – ein unbekannter Platzhalter ist nicht leer. */
  const leer = (platzhalter: string) => /^\s*$/.test(werte[name(platzhalter)] ?? platzhalter);

  const ketteKuerzen = (kette: string): string => {
    const alle = kette.split(new RegExp(STRICH_RE));
    const bleibt = alle.filter((p) => !(leer(p) && NUMMERN.has(name(p))));
    if (bleibt.length === alle.length) return kette;
    // Fehlen alle, bleibt ein (leerer) Platzhalter – steht er in einer Klammer, entfällt sie mit ihm
    return bleibt.length > 0 ? bleibt.join(' – ') : alle[0];
  };

  const klammerKuerzen = (ganz: string, davor: string, eckig: string | undefined, rund: string | undefined, danach: string, stelle: number): string => {
    const alle = [...(eckig ?? rund ?? '').matchAll(new RegExp(`(${TRENNER_RE})(${PLATZHALTER_RE})`, 'g'))];
    const bleibt = alle.filter(([, , p]) => !leer(p));
    if (bleibt.length === alle.length) return ganz;
    if (bleibt.length > 0) {
      const liste = bleibt.map(([, trenner, p], i) => (i === 0 ? p : trenner + p)).join('');
      return `${davor}${eckig === undefined ? `(${liste})` : `[${liste}]`}${danach}`;
    }
    // Zwischen zwei Wörtern bleibt ein Abstand, am Zeilenanfang und vor einem Satzzeichen keiner
    if (davor && danach) return davor;
    if (davor) return /[\p{L}\p{N}{„]/u.test(gekuerzt.charAt(stelle + ganz.length)) ? davor : '';
    return /[^\s„‚(]/.test(gekuerzt.charAt(stelle - 1)) ? danach : '';
  };

  const gekuerzt = text.replace(STRICH_KETTE, ketteKuerzen);
  return gekuerzt
    .replace(PLATZHALTER_KLAMMER, klammerKuerzen)
    .replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key: string) => werte[key] ?? `{{${key}}}`);
}

/**
 * Der Betreff einer E-Mail: wie fuelleVorlage. Nennt er den Plan nur mit der
 * Nummer, und die fehlt, steht dort der Titel – sonst sagte „Erinnerung:
 * Eingang PLM“ nicht, um welchen Plan es geht.
 */
function fuelleBetreff(betreff: string, werte: Record<string, string>): string {
  const ohnePlan = !werte['plan.nummer']?.trim() && !/\{\{\s*(?:plan|planlauf)\s*\}\}/.test(betreff);
  return fuelleVorlage(betreff, ohnePlan && werte.plan ? { ...werte, 'plan.nummer': werte.plan } : werte);
}

export interface VorbereiteteMail {
  an: string;
  betreff: string;
  text: string;
  /** Öffnet das lokal eingerichtete Outlook (bzw. das Standard-Mailprogramm). */
  mailto: string;
  /** Die Verknüpfung `mailto` überschreitet MAILTO_GRENZE (siehe mailLinks). */
  zuLang: boolean;
  /** Dieselbe Verknüpfung nur mit Empfänger und Betreff – für eine zu lange E-Mail; null, wenn auch sie zu lang ist. */
  mailtoOhneText: string | null;
}

export function mailVorbereiten(template: EmailTemplate, ctx: MailKontext): VorbereiteteMail {
  const werte = werteFuerKontext(ctx);
  const betreff = fuelleBetreff(template.betreff, werte);
  const text = fuelleVorlage(template.text, werte);
  const an = ctx.contact?.email ?? '';
  return { an, betreff, text, ...mailLinks(an, betreff, text) };
}

/**
 * Höchstlänge einer mailto-Verknüpfung (kodiert). Längere Verknüpfungen
 * schneiden manche Mailprogramme bzw. Browser ab – dann geht nur die
 * Verknüpfung ohne Text an Outlook, der Text über die Zwischenablage
 * (mailLinks, `mailtoOhneText`).
 */
export const MAILTO_GRENZE = 1800;

/**
 * Baut die mailto-Verknüpfung für Outlook („In Outlook öffnen“). `zuLang`: Sie
 * überschreitet MAILTO_GRENZE – dann öffnet `mailtoOhneText` Outlook, dieselbe
 * Verknüpfung nur mit Empfänger und Betreff, und der Text kommt als reiner Text
 * über die Zwischenablage („In Outlook öffnen und Text kopieren“). Überschreitet
 * auch sie die Grenze, ist `mailtoOhneText` null – dann bleibt nur „Text
 * kopieren“.
 */
export function mailLinks(an: string, betreff: string, text: string) {
  const ohneText = `mailto:${encodeURIComponent(an)}?subject=${encodeURIComponent(betreff)}`;
  const mailto = `${ohneText}&body=${encodeURIComponent(text)}`;
  return {
    mailto,
    zuLang: mailto.length > MAILTO_GRENZE,
    mailtoOhneText: ohneText.length > MAILTO_GRENZE ? null : ohneText,
  };
}

/**
 * Die Adressen eines Empfängers – der Eingabe im Feld „Empfänger“ bzw. der
 * beim Kontakt hinterlegten Adresse: eine oder mehrere, mit „;“ oder „,“
 * getrennt (Leerzeichen um die Adressen und ein Trennzeichen am Ende stören
 * nicht). Als Adresse gilt „name@domäne.endung“ ohne Leerzeichen – mehr prüft
 * KaPlan nicht. Ohne Adresse oder mit einem Teil, der keine ist, null: Dann
 * geht nichts an Outlook, und nichts wird vermerkt.
 */
export function empfaengerAdressen(eingabe: string): string[] | null {
  const teile = eingabe
    .split(/[;,]/)
    .map((t) => t.trim())
    .filter(Boolean);
  return teile.length > 0 && teile.every((t) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(t)) ? teile : null;
}

/* ------------------------------------------------------------------ */
/* Sammel-E-Mail je Person                                             */
/* ------------------------------------------------------------------ */

/** Ein Plan in einer Sammel-E-Mail: der anstehende Schritt eines Laufs. */
export interface SammelPosten {
  run: PlanRun;
  step: RunStep;
}

/** Eine Zeile der Liste: „• Plancodierung – Titel: Schritt, Soll 14.03.2026 (3 Arbeitstage überfällig)“. */
function listenZeile(
  posten: { step: RunStep; doc: Pick<PlanDocument, 'nummer' | 'titel' | 'index'> | undefined },
  verzug?: number,
): string {
  const { step, doc } = posten;
  const plan = doc ? [doc.nummer.trim(), doc.titel].filter(Boolean).join(' – ') + (doc.index ? ` (Index ${doc.index})` : '') : '';
  const ueber = verzug && verzug > 0 ? ` (${tageText(verzug)} überfällig)` : '';
  return `• ${plan ? `${plan}: ` : ''}${step.name}, Soll ${formatDate(step.sollDatum)}${ueber}`;
}

/**
 * Liste der Pläne mit Schritt und Soll – frühestes Soll zuerst (Platzhalter
 * {{liste}}). Die Schritte stammen aus einem Projekt; die Projektnummer steht
 * im Satz und im Betreff, nicht vor jeder Zeile.
 */
export function sammelListe(posten: SammelPosten[], data: Pick<AppData, 'documents' | 'projects'>): string {
  return [...posten]
    .sort((a, b) => (a.step.sollDatum ?? '9999').localeCompare(b.step.sollDatum ?? '9999'))
    .map(({ run, step }) => {
      const rahmen = zeitrahmen(data.projects.find((p) => p.id === run.projectId));
      const doc = data.documents.find((d) => d.id === run.documentId);
      return listenZeile({ step, doc }, verzugBisHeute(step, rahmen));
    })
    .join('\n');
}

/** {{projekte}}: „im Projekt „Name“ (Nummer)“ – ohne Nummer nur mit dem Namen. */
export function projekteText(project: Pick<Project, 'name' | 'nummer'>): string {
  return `im Projekt „${project.name}“${project.nummer.trim() ? ` (${project.nummer})` : ''}`;
}

/**
 * Sammel-E-Mail an eine Person über ihre anstehenden Schritte eines Projekts –
 * eine E-Mail umfasst stets genau ein Projekt mit dessen Absender und Angaben
 * (SammelErinnern bildet je Projekt und Person eine, auch bei gemeinsamer
 * Adresse; „Erinnern …“ in der Fristenliste geht nur für Schritte eines
 * Projekts). Einzelwerte (Projekt, Plan, Schritt, Soll, Absender …) stammen
 * vom dringlichsten Posten; {{liste}} nennt alle, {{versandliste}} ebenso nach
 * Planpaketen. Enthält die Vorlage keinen der beiden Platzhalter, wird
 * {{liste}} angehängt.
 */
export function sammelMailVorbereiten(
  template: EmailTemplate,
  ctx: { contact: Contact | null; posten: SammelPosten[]; data: AppData },
): VorbereiteteMail {
  const sortiert = [...ctx.posten].sort((a, b) => (a.step.sollDatum ?? '9999').localeCompare(b.step.sollDatum ?? '9999'));
  const erster = sortiert[0];
  const project = erster ? ctx.data.projects.find((p) => p.id === erster.run.projectId) : undefined;
  const werte =
    erster && project
      ? werteFuerKontext({ project, run: erster.run, step: erster.step, contact: ctx.contact, data: ctx.data })
      : {};
  const alle = {
    ...werte,
    liste: sammelListe(ctx.posten, ctx.data),
    anzahl: String(ctx.posten.length),
    versandliste: versandListe(
      ctx.posten.map((p) => p.run.documentId),
      ctx.data.documents,
    ),
  };
  const betreff = fuelleBetreff(template.betreff, alle);
  // Die Versandmail bringt mit {{versandliste}} ihre eigene Liste mit
  const mitListe = nenntAlleSchritte(template) ? template.text : `${template.text}\n\n{{liste}}`;
  const text = fuelleVorlage(mitListe, alle);
  const an = ctx.contact?.email ?? '';
  return { an, betreff, text, ...mailLinks(an, betreff, text) };
}

/**
 * Eine Sammelvorlage nennt alle Schritte einer Person: Sie enthält den
 * Platzhalter {{liste}} (Baustein „Planliste“) – wie die mitgelieferten
 * „Sammelerinnerung“ und „Sammelmahnung“. Die einzige Stelle, die das sagt.
 */
export const istSammelVorlage = (v: Pick<EmailTemplate, 'text'>) => /\{\{\s*liste\s*\}\}/.test(v.text);

/** Nennt der Text selbst alle Schritte – als Planliste ({{liste}}) oder Versandliste ({{versandliste}})? */
const nenntAlleSchritte = (v: Pick<EmailTemplate, 'text'>) => /\{\{\s*(?:liste|versandliste)\s*\}\}/.test(v.text);

/** Platzhalter, die in einer Sammel-E-Mail nur für den dringlichsten Schritt stehen. */
const ANGABE_ZU_EINEM_SCHRITT =
  /\{\{\s*(?:plan|planlauf|schritt|antwort|soll|frist|verzug|(?:plan|freigabe|ausloeser|verzug)\.\w+)\s*\}\}/;

/**
 * Eine Einzelvorlage ist für genau einen Schritt geschrieben: Betreff oder Text
 * nennen dessen Plan, Schritt, Termin, Freigabe oder Auslöser, und der Text
 * führt keine Liste – wie „Rückmeldung mit Prüfvermerken“, „Freigabe erteilt“
 * oder die Mahnung für einen Schritt. Die einzige Stelle, die das sagt: Nach ihr
 * schlägt „E-Mail senden“ je Schritt eine eigene E-Mail vor (mailVorschlaege),
 * und die Dialoge warnen, wenn sie für mehrere Schritte gewählt ist
 * (EinzelvorlageHinweis).
 */
export const istEinzelvorlage = (v: Pick<EmailTemplate, 'betreff' | 'text'>) =>
  !nenntAlleSchritte(v) && ANGABE_ZU_EINEM_SCHRITT.test(`${v.betreff}\n${v.text}`);

/**
 * Wählt die zum Ampelstatus passende Vorlage für die E-Mail zu einem Schritt
 * vor: die erste mit dem Anlass, die keine Sammelvorlage ist – ein einzelner
 * überfälliger Schritt bekommt die „Mahnung bei Fristüberschreitung“, nicht
 * die „Sammelmahnung“, wo immer sie in der Liste steht. Gibt es zum Anlass nur
 * Sammelvorlagen, die erste davon; ohne Vorlage des Anlasses die erste
 * überhaupt.
 */
export function vorlageVorschlagen(
  templates: EmailTemplate[],
  ueberfaellig: boolean,
): EmailTemplate | undefined {
  const anlass = ueberfaellig ? 'ueberfaellig' : 'erinnerung';
  const passend = templates.filter((t) => t.anlass === anlass);
  return passend.find((t) => !istSammelVorlage(t)) ?? passend[0] ?? templates[0];
}

/**
 * Wählt die Vorlage einer Sammel-E-Mail vor – „Erinnern …“ für mehrere
 * Schritte; `ueberfaellig` sagt je Schritt, ob er überfällig ist. Sind alle
 * überfällig, die Sammelmahnung: die erste Sammelvorlage mit Anlass „Mahnung
 * (überfällig)“. Sonst – auch gemischt, und wenn es keine Sammelmahnung gibt
 * (gelöscht) – die Sammelerinnerung: die erste Sammelvorlage mit Anlass
 * „Erinnerung“. Ohne Sammelvorlage wie für einen Schritt (vorlageVorschlagen;
 * überfällig, sobald es einer ist).
 */
export function sammelVorlageVorschlagen(templates: EmailTemplate[], ueberfaellig: boolean[]): EmailTemplate | undefined {
  const sammel = templates.filter(istSammelVorlage);
  const alle = ueberfaellig.length > 0 && ueberfaellig.every(Boolean);
  return (
    (alle ? sammel.find((t) => t.anlass === 'ueberfaellig') : undefined) ??
    sammel.find((t) => t.anlass === 'erinnerung') ??
    vorlageVorschlagen(templates, ueberfaellig.some(Boolean))
  );
}

/* ------------------------------------------------------------------ */
/* Vermerke der vorbereiteten E-Mails                                  */
/* ------------------------------------------------------------------ */

/** Vermerke des laufenden Durchlaufs, älteste zuerst (`durchlauf` null: Bestände vor Fassung 13). */
export function emailsVon(step: Pick<RunStep, 'erinnerungen' | 'durchlauf'>): Erinnerung[] {
  return (step.erinnerungen ?? [])
    .filter((e) => e.durchlauf === null || e.durchlauf === (step.durchlauf ?? 1))
    .sort((a, b) => a.zeitpunkt.localeCompare(b.zeitpunkt));
}

/**
 * Was an einem Schritt als Erinnerung zählt – die einzige Stelle, die das sagt:
 * die Vermerke des laufenden Durchlaufs mit Anlass Erinnerung oder Mahnung,
 * dazu die ohne Anlass (aus Beständen vor Fassung 13, die nur den Tag der
 * letzten Erinnerung kannten). Versandmail, Rückmeldung, „Freigabe erteilt“
 * und „Allgemein“ erinnern niemanden. `letzteErinnerung` am Schritt nennt
 * dagegen den Zeitpunkt der letzten E-Mail, gleich welcher Art.
 */
export function erinnerungenVon(step: Pick<RunStep, 'erinnerungen' | 'durchlauf'>): Erinnerung[] {
  return emailsVon(step).filter((e) => e.anlass === null || e.anlass === 'erinnerung' || e.anlass === 'ueberfaellig');
}

const EMAIL_ART: Record<EmailAnlass, string> = {
  erinnerung: 'Erinnerung',
  ueberfaellig: 'Mahnung',
  freigabe: 'E-Mail',
  uebergabe: 'E-Mail zur Übergabe',
  allgemein: 'E-Mail',
};

/**
 * Was eine vermerkte E-Mail war, nach dem Anlass ihrer Vorlage: „Erinnerung“,
 * „Mahnung“, „E-Mail“ (auch ohne Anlass). Eine zur Übergabe heißt an einem
 * Versandschritt und an dem Schritt danach „Versandmail“, sonst – etwa die
 * „Rückmeldung mit Prüfvermerken“ – „E-Mail zur Übergabe“ wie in der Chronik.
 */
export function emailArt(e: Pick<Erinnerung, 'anlass'>, run: Pick<PlanRun, 'steps'>, step: Pick<RunStep, 'id' | 'versandAnliegen'>): string {
  if (e.anlass === 'uebergabe' && (step.versandAnliegen || versandSchrittVor(run, step.id))) return 'Versandmail';
  return EMAIL_ART[e.anlass ?? 'allgemein'];
}

/* ------------------------------------------------------------------ */
/* Versandmail                                                         */
/* ------------------------------------------------------------------ */

/** Steht wörtlich in der Vorlage „Versand“; vor dem Absenden von Hand ersetzen. */
export const ORDNERNAME_PLATZHALTER = 'ORDNERNAME EINFÜGEN';
export const FEHLT_EINGANG = '[SharePoint-Link Eingang fehlt]';
export const FEHLT_AUSGANG = '[SharePoint-Link Ausgang fehlt]';
export const FEHLT_ANLIEGEN = '[Anliegen fehlt]';
/** {{ausloeser.schritt}}, wenn keine Entscheidung zu dem Schritt geführt hat (siehe ausloeserVon). */
export const FEHLT_AUSLOESER = '[Auslöser fehlt]';
/** {{freigabe.nr}}, wenn im Planlauf keine Freigabe-Nr. erfasst ist (siehe freigabeNummer). */
export const FEHLT_FREIGABE = '[Freigabe-Nr. fehlt]';
/** {{freigabe.datum}}, wenn es keinen Schritt mit Freigabe-Nr. gibt (siehe freigabeDatum). */
export const FEHLT_FREIGABEDATUM = '[Freigabedatum fehlt]';
/** {{absender}} und {{absender.email}}, wenn sie weder am Projekt noch unter „Angemeldet als“ stehen (siehe absenderWerte). */
export const FEHLT_ABSENDER = '[Absender fehlt]';
export const FEHLT_ABSENDER_EMAIL = '[Absender-E-Mail fehlt]';

/** Lücken im Text („[… fehlt]“) – der Dialog weist darauf hin. */
export function fehlendeAngaben(text: string): string[] {
  return [...new Set(text.match(/\[[^\]\n]+ fehlt\]/g) ?? [])];
}

/** Fehlt allein der Absender? Ihn ergänzt man unter „Angemeldet als“, nicht bei der Person, an die die E-Mail geht. */
export function nurAbsenderFehlt(luecken: string[]): boolean {
  return luecken.every((l) => l === FEHLT_ABSENDER || l === FEHLT_ABSENDER_EMAIL);
}

/**
 * Steht „ORDNERNAME EINFÜGEN“ (Vorlage „Versand“) noch im Text? Keine Lücke
 * wie die von `fehlendeAngaben` – der Ordnername wird immer von Hand
 * eingetragen; die Dialoge erinnern daran, bevor die E-Mail an Outlook geht.
 */
export function ordnernameOffen(text: string): boolean {
  return text.includes(ORDNERNAME_PLATZHALTER);
}

function anliegenText(anliegen: VersandAnliegen | null): string {
  return anliegen ? VERSAND_ANLIEGEN_LABEL[anliegen] : FEHLT_ANLIEGEN;
}

/**
 * Der Versandschritt, nach dem ein Schritt ansteht: ein Vorgänger im Verlauf
 * (siehe Verlauf.vorgaenger) mit Anliegen. Sein Anliegen steht in der Mail an
 * die für den Schritt zuständige Person.
 */
export function versandSchrittVor(run: Pick<PlanRun, 'steps'>, stepId: ID): RunStep | undefined {
  const verlauf = verfolgen(run.steps);
  for (const id of verlauf.vorgaenger.get(stepId) ?? []) {
    const s = run.steps.find((x) => x.id === id);
    if (s?.versandAnliegen) return s;
  }
  return undefined;
}

/**
 * Ist die Versandmail an die Person, die für den Schritt zuständig ist, schon
 * vorbereitet („Versandmail …“)? Vermerkt wird sie am Versandschritt davor
 * (versandSchrittVor, siehe versandPosten) – gezählt wird dort ein Vermerk aus
 * dessen jetzigem Durchlauf an genau diese Person. Ist sie auch für den
 * Versandschritt selbst zuständig, wäre ein solcher Vermerk eine Erinnerung an
 * ihn; dann gilt die Versandmail als nicht vorbereitet. „E-Mail senden“
 * schlägt eine vorbereitete nicht noch einmal vor (mailVorschlaege).
 */
export function versandmailVorbereitet(run: Pick<PlanRun, 'steps'>, step: Pick<RunStep, 'id' | 'contactId'>): boolean {
  return versandmailVermerke(run, step).length > 0;
}

/** Die Vermerke, die `versandmailVorbereitet` zählt – Fristenliste und Übersicht nennen den letzten am Schritt danach (EmailVermerk). */
export function versandmailVermerke(run: Pick<PlanRun, 'steps'>, step: Pick<RunStep, 'id' | 'contactId'>): Erinnerung[] {
  const versand = versandSchrittVor(run, step.id);
  if (!versand || !step.contactId || step.contactId === versand.contactId) return [];
  return (versand.erinnerungen ?? []).filter((e) => e.contactId === step.contactId && e.durchlauf === versand.durchlauf);
}

/** Ein Plan in einer Sammel-Versandmail. */
export interface VersandPosten {
  run: PlanRun;
  /** Schritt der Empfängerin bzw. des Empfängers – nach dem Versandschritt. */
  step: RunStep;
  /** Der anstehende Schritt, an dem die vorbereitete Mail vermerkt wird. */
  vermerk: RunStep;
  anliegen: VersandAnliegen;
}

/**
 * Versandmails eines laufenden Planlaufs: Steht ein Versandschritt an (etwa
 * „PLM an BVB zur Freigabe“), gilt die Mail den Zuständigen der Schritte
 * danach (bei einem Block allen Zweiganfängen); steht ein Schritt direkt nach
 * einem erledigten Versandschritt an, gilt sie dessen Zuständigen. Vermerkt
 * wird jeweils am anstehenden Schritt.
 */
export function versandPosten(run: PlanRun): VersandPosten[] {
  if (run.status !== 'laufend') return [];
  const verlauf = verfolgen(run.steps);
  const ergebnis: VersandPosten[] = [];
  for (const anstehend of aktuelleSchritte(run)) {
    if (anstehend.versandAnliegen) {
      for (const [id, vor] of verlauf.vorgaenger) {
        const step = run.steps.find((s) => s.id === id);
        if (step && vor.includes(anstehend.id)) {
          ergebnis.push({ run, step, vermerk: anstehend, anliegen: anstehend.versandAnliegen });
        }
      }
      continue;
    }
    const versand = versandSchrittVor(run, anstehend.id);
    if (versand?.versandAnliegen) ergebnis.push({ run, step: anstehend, vermerk: anstehend, anliegen: versand.versandAnliegen });
  }
  return ergebnis;
}

const planName = (d: Pick<PlanDocument, 'nummer' | 'titel'>) => [d.nummer.trim(), d.titel.trim()].filter(Boolean).join(' ');
const nachNummer = (a: PlanDocument, b: PlanDocument) => a.nummer.localeCompare(b.nummer, 'de', { numeric: true });

/**
 * Liste der Unterlagen für die Versandmail ({{versandliste}}): je Planpaket
 * „<Paket>:“ und darunter „* <Codierung> <Titel>“, Planverzeichnisse mit ihren
 * mitlaufenden Plänen eingerückt („  – …“). Ohne Paket: ein einzelner Plan
 * steht mit seinem Namen als Überschrift, sonst gesammelt unter „Ohne
 * Planpaket:“. Gruppen durch eine Leerzeile getrennt.
 */
export function versandListe(documentIds: ID[], documents: PlanDocument[]): string {
  const docs = [...new Set(documentIds)]
    .map((id) => documents.find((d) => d.id === id))
    .filter((d): d is PlanDocument => Boolean(d));
  const gruppen = new Map<ID | null, PlanDocument[]>();
  for (const d of docs) {
    const paket = paketVon(documents, d);
    gruppen.set(paket, [...(gruppen.get(paket) ?? []), d]);
  }
  const zeilen = (liste: PlanDocument[]) =>
    [...liste].sort(nachNummer).flatMap((d) => [
      `* ${planName(d)}`,
      ...(d.kind === 'verzeichnis' ? mitlaufendePlaene(documents, d.id).sort(nachNummer).map((p) => `  – ${planName(p)}`) : []),
    ]);
  const pakete = [...gruppen.entries()]
    .filter(([id]) => id !== null)
    .map(([id, liste]) => {
      const paket = documents.find((d) => d.id === id);
      return { titel: paket ? planName(paket) : 'Planpaket', liste };
    })
    .sort((a, b) => a.titel.localeCompare(b.titel, 'de', { numeric: true }));
  const bloecke = pakete.map((p) => [`${p.titel}:`, ...zeilen(p.liste)].join('\n'));
  const ohne = gruppen.get(null) ?? [];
  if (ohne.length === 1 && ohne[0].kind === 'plan') bloecke.push(planName(ohne[0]));
  else if (ohne.length > 0) bloecke.push(['Ohne Planpaket:', ...zeilen(ohne)].join('\n'));
  return bloecke.join('\n\n');
}

const htmlEscape = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Eine Zeile als HTML: Links als Links, ORDNERNAME EINFÜGEN und fehlende Angaben rot und fett. */
function zeileHtml(zeile: string): string {
  return htmlEscape(zeile)
    .replace(/https?:\/\/[^\s<>"]+/g, (url) => `<a href="${url}">${url}</a>`)
    .replace(
      new RegExp(`${ORDNERNAME_PLATZHALTER}|\\[[^\\]]+ fehlt\\]`, 'g'),
      (t) => `<strong style="color:#c00000">${t}</strong>`,
    );
}

/**
 * Formatierte Fassung eines Mailtexts für die Vorschau im Vorlagen-Editor: Absätze,
 * Zeilen mit „* “ als Aufzählung (eingerückte „– “-Zeilen darunter), die
 * Zeile davor mit Doppelpunkt fett, Links anklickbar, „ORDNERNAME EINFÜGEN“
 * rot und fett.
 */
export function mailHtml(text: string): string {
  const absaetze = text.replace(/\r\n/g, '\n').split(/\n\s*\n/);
  const teile = absaetze.map((absatz) => {
    const zeilen = absatz.split('\n');
    const html: string[] = [];
    let i = 0;
    while (i < zeilen.length) {
      const z = zeilen[i];
      if (/^\* /.test(z)) {
        const punkte: string[] = [];
        while (i < zeilen.length && /^\* /.test(zeilen[i])) {
          let punkt = `<li>${zeileHtml(zeilen[i].slice(2))}`;
          i++;
          // Eingerückte „– “-Zeilen gehören zum Punkt davor
          const unter: string[] = [];
          while (i < zeilen.length && /^\s+– /.test(zeilen[i])) {
            unter.push(`<li>${zeileHtml(zeilen[i].replace(/^\s+– /, ''))}</li>`);
            i++;
          }
          if (unter.length > 0) punkt += `<ul style="margin:0;list-style-type:circle">${unter.join('')}</ul>`;
          punkte.push(`${punkt}</li>`);
        }
        html.push(`<ul style="margin:0">${punkte.join('')}</ul>`);
        continue;
      }
      const ueberschrift = /:\s*$/.test(z) && /^\* /.test(zeilen[i + 1] ?? '');
      html.push(ueberschrift ? `<strong>${zeileHtml(z)}</strong>` : zeileHtml(z));
      i++;
    }
    // Zeilen eines Absatzes mit <br>, Listen ohne zusätzlichen Umbruch
    const inhalt = html.reduce(
      (acc, h, k) => (k === 0 ? h : /^<ul/.test(h) || /^<ul/.test(html[k - 1]) ? acc + h : `${acc}<br>${h}`),
      '',
    );
    return `<div style="margin:0 0 11pt 0">${inhalt}</div>`;
  });
  return `<div style="font-family:Calibri,Arial,sans-serif;font-size:11pt">${teile.join('')}</div>`;
}
