/**
 * Zählweise der Fristen eines Projekts: Arbeitstage (Mo–Fr ohne die
 * Feiertage des Projekts) oder Kalendertage – nach der Projekteinstellung
 * „In Arbeitstagen rechnen“ (`fristenInArbeitstagen`).
 *
 * Alles, was der Bereich an Fristen, Verzug und Abstand zum Soll anzeigt –
 * Übersicht, Fristenliste, Planlaufliste, Planlauf, Terminnachweis, Exporte,
 * die E-Mail-Platzhalter {{frist}} und {{verzug}}, Workflow-Editor und
 * Workflow-Liste –, zählt hiermit und schreibt die Einheit aus („5 Arbeitstage
 * überfällig“, „in 3 Kalendertagen“). In derselben Zählweise gilt die
 * Vorlaufzeit „fällig“ (`vorlaufVon`, Ampel in engine.ampelFuerSchritt).
 * `relativeLabel` aus src/shared/dates.ts zählt Kalendertage ohne Einheit und
 * bleibt den anderen Bereichen.
 */
import { diffArbeitstage, diffDays, formatDate, today } from '../../../shared/dates';
import type { ISODate, Project, RunStep } from './types';

/** Wie Tage gezählt werden: Arbeitstage (mit Feiertagen) oder Kalendertage. */
export interface Zeitrahmen {
  arbeitstage: boolean;
  feiertage: ISODate[];
}

/** Zählweise eines Projekts (ohne Projekt: Arbeitstage ohne Feiertage). */
export function zeitrahmen(project?: Pick<Project, 'settings'> | null): Zeitrahmen {
  return {
    arbeitstage: project?.settings.fristenInArbeitstagen ?? true,
    feiertage: project?.settings.feiertage ?? [],
  };
}

/**
 * Tage von `a` bis `b`: Arbeitstage im Zeitraum (a, b] bzw. Kalendertage;
 * negativ, wenn `b` vor `a` liegt. Dieselbe Zählung gilt im Nachweis, in der
 * Mahnung ({{verzug}}), bei {{frist}}, für die Vorlaufzeit „fällig“ und in der
 * Oberfläche.
 */
export function tage(a: ISODate, b: ISODate, rahmen: Zeitrahmen): number {
  return rahmen.arbeitstage ? diffArbeitstage(a, b, rahmen.feiertage) : diffDays(a, b);
}

/** „1 Arbeitstag“, „5 Arbeitstage“, „3 Kalendertage“. */
export function tageText(anzahl: number, arbeitstage: boolean): string {
  const wort = arbeitstage ? 'Arbeitstag' : 'Kalendertag';
  return `${anzahl} ${Math.abs(anzahl) === 1 ? wort : `${wort}e`}`;
}

/** Nach „in“: „1 Arbeitstag“, „3 Arbeitstagen“ bzw. Kalendertagen. */
function tageTextDativ(anzahl: number, arbeitstage: boolean): string {
  const wort = arbeitstage ? 'Arbeitstag' : 'Kalendertag';
  return `${anzahl} ${Math.abs(anzahl) === 1 ? wort : `${wort}en`}`;
}

/**
 * Einheit der Fristen: „Arbeitstage“ bzw. „Kalendertage“ (bei `anzahl` 1 in
 * der Einzahl) – ohne Projekt (`null`, etwa bei projektübergreifenden
 * Workflows) „Tage“, dazu gehört der Zusatz NACH_PROJEKT.
 */
export function tageEinheit(arbeitstage: boolean | null, anzahl = 2): string {
  const wort = arbeitstage === null ? 'Tag' : arbeitstage ? 'Arbeitstag' : 'Kalendertag';
  return Math.abs(anzahl) === 1 ? wort : `${wort}e`;
}

/** Zusatz zu „Tage“, wo kein Projekt die Zählweise festlegt. */
export const NACH_PROJEKT = 'Arbeits- oder Kalendertage nach Projekt';

/**
 * Verzug gegenüber dem Basisplan zum Anzeigen: „5 Arbeitstage“, „3
 * Kalendertage früher“, „im Plan“, ohne Wert „–“ (Kopf des Laufs,
 * Planlaufliste).
 */
export function basisVerzugText(verzug: number | null, arbeitstage: boolean): string {
  if (verzug === null) return '–';
  if (verzug > 0) return tageText(verzug, arbeitstage);
  if (verzug < 0) return `${tageText(-verzug, arbeitstage)} früher`;
  return 'im Plan';
}

/** Verzug eines Schritts bis heute (0, solange das Soll nicht überschritten ist). */
export function verzugBisHeute(step: Pick<RunStep, 'sollDatum'>, rahmen: Zeitrahmen, heute: ISODate = today()): number {
  return step.sollDatum ? Math.max(0, tage(step.sollDatum, heute, rahmen)) : 0;
}

/**
 * Abstand von heute zum Soll in der Zählweise des Projekts: „heute fällig“,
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
    return n > 0 ? `${tageText(n, rahmen.arbeitstage)} überfällig` : `überfällig seit ${formatDate(soll)}`;
  }
  const n = tage(heute, soll, rahmen);
  return n > 0 ? `in ${tageTextDativ(n, rahmen.arbeitstage)}` : `fällig am ${formatDate(soll)}`;
}

/**
 * Vorlaufzeit „fällig“ eines Projekts: Ein anstehender Schritt ist fällig,
 * sobald bis zu seinem Soll höchstens `tage` Tage in der Zählweise des
 * Projekts bleiben (Projekteinstellung `erinnerungVorlaufTage`).
 */
export interface Vorlauf extends Zeitrahmen {
  tage: number;
}

/** Vorlaufzeit „fällig“ eines Projekts in dessen Zählweise (ohne Projekt: keine Vorlaufzeit). */
export function vorlaufVon(project?: Pick<Project, 'settings'> | null): Vorlauf {
  return { ...zeitrahmen(project), tage: project?.settings.erinnerungVorlaufTage ?? 0 };
}
