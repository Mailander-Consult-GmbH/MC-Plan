/**
 * Zählweise der Fristen: seit Fassung 20 stets Arbeitstage – Montag bis
 * Freitag ohne die freien Tage des Projekts (`settings.feiertage`), ohne
 * Projekt ohne freie Tage. Kalendertage gibt es nicht mehr; Projekte, die in
 * Kalendertagen rechneten, stellt `migriere()` um (`fristenInArbeitstagen`
 * bleibt im Datenmodell und ist stets wahr).
 *
 * Alles, was der Bereich an Fristen, Verzug und Abstand zum Soll anzeigt –
 * Übersicht, Fristenliste, Planlaufliste, Planlauf, Terminnachweis, Exporte,
 * die E-Mail-Platzhalter {{frist}} und {{verzug}}, Workflow-Editor und
 * Workflow-Liste –, zählt hiermit und schreibt die Einheit aus („5 Arbeitstage
 * überfällig“, „in 3 Arbeitstagen“). In derselben Zählweise gilt die
 * Vorlaufzeit „Demnächst fällig“ (`vorlaufVon`, Ampel in engine.ampelFuerSchritt).
 * `relativeLabel` aus src/shared/dates.ts zählt Kalendertage ohne Einheit und
 * bleibt den anderen Bereichen.
 */
import { diffArbeitstage, diffDays, formatDate, istArbeitstag, today } from '../../../shared/dates';
import type { ISODate, Project, RunStep } from './types';

/** Wie Tage gezählt werden: Arbeitstage ohne die freien Tage des Projekts. */
export interface Zeitrahmen {
  feiertage: ISODate[];
}

/** Zählweise eines Projekts (ohne Projekt: Arbeitstage ohne freie Tage). */
export function zeitrahmen(project?: Pick<Project, 'settings'> | null): Zeitrahmen {
  return { feiertage: project?.settings.feiertage ?? [] };
}

/**
 * Tage von `a` bis `b`: Arbeitstage im Zeitraum (a, b]; negativ, wenn `b` vor
 * `a` liegt. Dieselbe Zählung gilt im Nachweis, in der Mahnung ({{verzug}}),
 * bei {{frist}}, für die Vorlaufzeit „Demnächst fällig“ und in der Oberfläche.
 */
export function tage(a: ISODate, b: ISODate, rahmen: Zeitrahmen): number {
  return diffArbeitstage(a, b, rahmen.feiertage);
}

/** „1 Arbeitstag“, „5 Arbeitstage“. */
export function tageText(anzahl: number): string {
  return `${anzahl} ${tageEinheit(anzahl)}`;
}

/** Nach „in“: „1 Arbeitstag“, „3 Arbeitstagen“. */
export function tageTextDativ(anzahl: number): string {
  return `${anzahl} ${Math.abs(anzahl) === 1 ? 'Arbeitstag' : 'Arbeitstagen'}`;
}

/** Einheit der Fristen: „Arbeitstage“ (bei `anzahl` 1 „Arbeitstag“). */
export function tageEinheit(anzahl = 2): string {
  return Math.abs(anzahl) === 1 ? 'Arbeitstag' : 'Arbeitstage';
}

/** Verschiebung in Worten, nach „um“: „3 Arbeitstage nach hinten“, „1 Arbeitstag nach vorn“. */
export function verschiebungText(anzahl: number): string {
  return `${tageText(Math.abs(anzahl))} ${anzahl > 0 ? 'nach hinten' : 'nach vorn'}`;
}

/**
 * Verzug gegenüber dem Basisplan zum Anzeigen: „5 Arbeitstage“, „3
 * Arbeitstage früher“, „im Plan“, ohne Wert „–“ (Kopf des Laufs, Termine der
 * Kurzfassung des Exports).
 */
export function basisVerzugText(verzug: number | null): string {
  if (verzug === null) return '–';
  if (verzug > 0) return tageText(verzug);
  if (verzug < 0) return `${tageText(-verzug)} früher`;
  return 'im Plan';
}

/** Verzug eines Schritts bis heute (0, solange das Soll nicht überschritten ist). */
export function verzugBisHeute(step: Pick<RunStep, 'sollDatum'>, rahmen: Zeitrahmen, heute: ISODate = today()): number {
  return step.sollDatum ? Math.max(0, tage(step.sollDatum, heute, rahmen)) : 0;
}

/**
 * Abstand von heute zum Soll in Arbeitstagen des Projekts: „heute fällig“,
 * „morgen fällig“, „in 3 Arbeitstagen“, „5 Arbeitstage überfällig“. Liegt
 * zwischen heute und dem Soll kein Arbeitstag (ein Soll von Hand am Wochenende),
 * nennt der Text das Datum. Ohne Soll „kein Termin“.
 */
export function relativText(soll: ISODate | null | undefined, rahmen: Zeitrahmen, heute: ISODate = today()): string {
  if (!soll) return 'kein Termin';
  const kalender = diffDays(heute, soll);
  if (kalender === 0) return 'heute fällig';
  if (kalender === 1) return 'morgen fällig';
  if (kalender < 0) {
    const n = tage(soll, heute, rahmen);
    return n > 0 ? `${tageText(n)} überfällig` : `überfällig seit ${formatDate(soll)}`;
  }
  const n = tage(heute, soll, rahmen);
  return n > 0 ? `in ${tageTextDativ(n)}` : `fällig am ${formatDate(soll)}`;
}

/**
 * Was an einem Soll von Hand auffällt – allein für die Hinweise in „Soll
 * vorgeben“ der Fristenliste und bei „Soll-Termin manuell vorgeben“ in „Schritt
 * anpassen“ (components/SollHinweise.tsx). Reine Auskunft: Die Fristenrechnung
 * fragt sie nicht, und gesperrt wird damit nichts – ein Soll in der
 * Vergangenheit kann beim Nachtragen richtig sein.
 */
export interface SollAuffaelligkeit {
  /** Der Termin liegt vor heute – ein anstehender Schritt ist damit sofort überfällig. */
  vorHeute: boolean;
  /** Arbeitstage des Projekts vom Termin bis heute, wie `verzugBisHeute` sie danach zählt (0, wenn er nicht vor heute liegt). */
  verzug: number;
  /** Der Termin liegt mehr als ein Jahr nach heute – meist ein Zahlendreher (2072 statt 2027), der Schritt würde nie fällig. */
  weitVoraus: boolean;
  /** Der Termin liegt vor dem Eingang des Schritts. */
  vorEingang: boolean;
  /** Der Termin ist kein Arbeitstag des Projekts: Wochenende oder freier Tag. */
  keinArbeitstag: boolean;
}

/** Auffälligkeiten des Termins `datum` als Soll eines Schritts mit dem Eingang `eingang` (siehe `SollAuffaelligkeit`). */
export function sollAuffaelligkeit(
  datum: ISODate,
  eingang: ISODate | null | undefined,
  rahmen: Zeitrahmen,
  heute: ISODate = today(),
): SollAuffaelligkeit {
  return {
    vorHeute: datum < heute,
    verzug: verzugBisHeute({ sollDatum: datum }, rahmen, heute),
    // Derselbe Tag im nächsten Jahr; als ISO-Text verglichen, passt das auch für den 29.02.
    weitVoraus: datum > `${Number(heute.slice(0, 4)) + 1}${heute.slice(4)}`,
    vorEingang: Boolean(eingang && datum < eingang),
    keinArbeitstag: !istArbeitstag(datum, rahmen.feiertage),
  };
}

/**
 * Vorlaufzeit „Demnächst fällig“ eines Projekts: Ein anstehender Schritt ist fällig,
 * sobald bis zu seinem Soll höchstens `tage` Arbeitstage des Projekts
 * bleiben (Projekteinstellung `erinnerungVorlaufTage`).
 */
export interface Vorlauf extends Zeitrahmen {
  tage: number;
}

/** Vorlaufzeit „Demnächst fällig“ eines Projekts in dessen Arbeitstagen (ohne Projekt: keine Vorlaufzeit). */
export function vorlaufVon(project?: Pick<Project, 'settings'> | null): Vorlauf {
  return { ...zeitrahmen(project), tage: project?.settings.erinnerungVorlaufTage ?? 0 };
}
