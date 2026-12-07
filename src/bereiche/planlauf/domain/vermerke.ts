/**
 * Vermerke und Wiedervorlage am Schritt.
 *
 * Ein Vermerk (Telefonat, Besprechung, Notiz) steht wie eine vorbereitete
 * E-Mail unter den Erinnerungen des Schritts (`RunStep.erinnerungen`); seine
 * Art ist `weg`, dazu Text, Tag und – freiwillig – eine Wiedervorlage. Anders
 * als eine E-Mail setzt er `letzteErinnerung` nicht: Filter wie „Noch nie
 * erinnert“ zählen nur E-Mails.
 *
 * Diese Datei ist die einzige Stelle, die sagt, ob ein Eintrag ein Vermerk ist
 * (`istVermerk`) und ob eine Wiedervorlage offen bzw. fällig ist
 * (`offeneWiedervorlage`, `wiedervorlageFaellig`). Fristenliste, Übersicht
 * und Planlaufseite fragen sie; angelegt wird ein Vermerk nur über
 * `vermerkAnfuegen` (Store: `vermerkHinzufuegen`).
 */
import { formatDate, today } from '../../../shared/dates';
import { istErledigt } from './ablauf';
import { kontaktName } from './engine';
import {
  istAktuellerLauf,
  type Contact,
  type EmailWeg,
  type Erinnerung,
  type ID,
  type ISODate,
  type PlanRun,
  type RunStep,
  type VermerkArt,
} from './types';

export const VERMERK_ARTEN: VermerkArt[] = ['telefon', 'besprechung', 'notiz'];

export const VERMERK_LABEL: Record<VermerkArt, string> = {
  telefon: 'Telefonat',
  besprechung: 'Besprechung',
  notiz: 'Notiz',
};

/** Der Eintrag ist ein Vermerk, keine vorbereitete E-Mail. */
export function istVermerk(e: Pick<Erinnerung, 'weg'>): e is Pick<Erinnerung, 'weg'> & { weg: VermerkArt } {
  return (VERMERK_ARTEN as string[]).includes(e.weg);
}

/** Weg einer E-Mail – null bei einem Vermerk. */
export function emailWeg(e: Pick<Erinnerung, 'weg'>): EmailWeg | null {
  return istVermerk(e) ? null : (e.weg as EmailWeg);
}

/** Art des Eintrags in Worten: „E-Mail“, „Telefonat“, „Besprechung“ bzw. „Notiz“. */
export function eintragArt(e: Pick<Erinnerung, 'weg'>): string {
  return istVermerk(e) ? VERMERK_LABEL[e.weg] : 'E-Mail';
}

/** Text eines Vermerks in einer Zeile (Zeilenumbrüche als „ / “), höchstens `laenge` Zeichen. */
export function vermerkKurz(text: string | undefined, laenge = 160): string {
  const zeile = (text ?? '').trim().replace(/\s*\n\s*/g, ' / ').replace(/\s+/g, ' ');
  return zeile.length > laenge ? `${zeile.slice(0, laenge - 1).trimEnd()} …` : zeile;
}

/** Einträge (E-Mails und Vermerke) des laufenden Durchlaufs; ohne bekannten Durchlauf zählen sie mit. */
export function eintraegeDesDurchlaufs(step: Pick<RunStep, 'erinnerungen' | 'durchlauf'>): Erinnerung[] {
  return (step.erinnerungen ?? []).filter((e) => e.durchlauf === null || e.durchlauf === (step.durchlauf ?? 1));
}

/** Der jüngste Vermerk des laufenden Durchlaufs (nach Erfassung) – null ohne Vermerk. */
export function letzterVermerk(step: Pick<RunStep, 'erinnerungen' | 'durchlauf'>): Erinnerung | null {
  let letzter: Erinnerung | null = null;
  for (const e of eintraegeDesDurchlaufs(step)) if (istVermerk(e) && (!letzter || e.zeitpunkt >= letzter.zeitpunkt)) letzter = e;
  return letzter;
}

/**
 * Offene Wiedervorlage eines Schritts: der Tag der Wiedervorlage am jüngsten
 * Eintrag (nach Erfassung) des laufenden Durchlaufs. Sie gilt nur, solange der
 * Schritt offen ist und sein Lauf läuft; ein späterer Eintrag – eine E-Mail
 * oder ein Vermerk ohne Wiedervorlage – erledigt sie, ebenso ein Rücksprung
 * (neuer Durchlauf).
 */
export function offeneWiedervorlage(
  run: Pick<PlanRun, 'status' | 'ersetztDurch'>,
  step: Pick<RunStep, 'erinnerungen' | 'durchlauf' | 'status'>,
): ISODate | null {
  if (run.status !== 'laufend' || !istAktuellerLauf(run) || istErledigt(step)) return null;
  let letzter: Erinnerung | null = null;
  for (const e of eintraegeDesDurchlaufs(step)) if (!letzter || e.zeitpunkt >= letzter.zeitpunkt) letzter = e;
  return letzter?.wiedervorlage ?? null;
}

/** Die offene Wiedervorlage ist heute (bzw. am Tag `heute`) oder früher fällig. */
export function wiedervorlageFaellig(
  run: Pick<PlanRun, 'status' | 'ersetztDurch'>,
  step: Pick<RunStep, 'erinnerungen' | 'durchlauf' | 'status'>,
  heute: ISODate = today(),
): boolean {
  const tag = offeneWiedervorlage(run, step);
  return tag !== null && tag <= heute;
}

/** „Wiedervorlage heute“, „Wiedervorlage seit 05.12.2026“ bzw. „Wiedervorlage am 10.12.2026“. */
export function wiedervorlageText(tag: ISODate, heute: ISODate = today()): string {
  if (tag === heute) return 'Wiedervorlage heute';
  return tag < heute ? `Wiedervorlage seit ${formatDate(tag)}` : `Wiedervorlage am ${formatDate(tag)}`;
}

/** Angaben eines neuen Vermerks (Dialog „Vermerk“). */
export interface NeuerVermerk {
  art: VermerkArt;
  text: string;
  /** Tag des Telefonats bzw. der Besprechung – höchstens heute. */
  datum: ISODate;
  /** Freiwillig: Tag der Wiedervorlage – frühestens heute. */
  wiedervorlage?: ISODate | null;
}

/**
 * Fügt einem offenen Schritt eines laufenden Laufs einen Vermerk an – mit der
 * zuständigen Person und dem laufenden Durchlauf; `letzteErinnerung` bleibt.
 * Ohne Änderung (Lauf beendet, Schritt erledigt bzw. unbekannt) derselbe Lauf.
 */
export function vermerkAnfuegen(
  run: PlanRun,
  stepId: ID,
  vermerk: NeuerVermerk,
  kontakte: Contact[],
  zeitpunkt: string,
): PlanRun {
  const step = run.steps.find((s) => s.id === stepId);
  if (!step || run.status !== 'laufend' || istErledigt(step)) return run;
  const person = kontakte.find((c) => c.id === step.contactId);
  const eintrag: Erinnerung = {
    zeitpunkt,
    contactId: step.contactId,
    kontaktName: person ? kontaktName(person) : '',
    an: '',
    betreff: '',
    anlass: null,
    weg: vermerk.art,
    durchlauf: step.durchlauf ?? 1,
    text: vermerk.text.trim(),
    datum: vermerk.datum,
    ...(vermerk.wiedervorlage ? { wiedervorlage: vermerk.wiedervorlage } : {}),
  };
  return {
    ...run,
    steps: run.steps.map((s) => (s.id === stepId ? { ...s, erinnerungen: [...(s.erinnerungen ?? []), eintrag] } : s)),
  };
}

/**
 * Ein Eintrag in einer Zeile für die Planlaufseite: „E-Mail vorbereitet am
 * 12.03.2026 an Erika Muster“ bzw. „Telefonat am 07.12.2026 mit Erika Muster:
 * Text – Wiedervorlage am 10.12.2026“.
 */
export function eintragText(e: Erinnerung): string {
  const datumVon = (iso: string) => {
    const d = new Date(iso);
    // zweistellig wie überall (formatDate): „05.03.2026“, nicht „5.3.2026“
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };
  const an = e.kontaktName || e.an;
  if (!istVermerk(e)) return `E-Mail vorbereitet am ${datumVon(e.zeitpunkt)}${an ? ` an ${an}` : ''}`;
  const tag = e.datum ? formatDate(e.datum) : datumVon(e.zeitpunkt);
  const mit = e.weg === 'notiz' ? '' : e.kontaktName ? ` mit ${e.kontaktName}` : '';
  const text = vermerkKurz(e.text);
  return `${VERMERK_LABEL[e.weg]} am ${tag}${mit}${text ? `: ${text}` : ''}${
    e.wiedervorlage ? ` – Wiedervorlage am ${formatDate(e.wiedervorlage)}` : ''
  }`;
}
