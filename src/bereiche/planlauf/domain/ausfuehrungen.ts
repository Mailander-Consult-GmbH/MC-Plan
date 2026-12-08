/**
 * Chronologie eines Planlaufs – der Umschalter „Ablauf | Chronologie“ der
 * Karte „Prozessschritte“ (pages/projekt/PlanlaufDetail.tsx): alle
 * Ausführungen aller Schritte, frühere Durchläufe (`RunStep.historie`)
 * eingeschlossen, in zeitlicher Folge. Nur Anzeige aus vorhandenen Feldern
 * (Historie, Status, Ist, Eingang, `abschlussInfo`, der Verlauf aus
 * domain/ablauf.ts) – keine eigene Ablaufregel, keine neuen Daten.
 *
 * Reihenfolge: zuerst die abgeschlossenen Ausführungen (erledigt,
 * übersprungen, durch Rücksprung oder Wieder öffnen beendet) nach ihrem Ist,
 * ohne Ist nach dem Eingang; danach die anstehenden Schritte (nach Eingang);
 * zuletzt – nur in einem laufenden Planlauf – die noch nicht begonnenen
 * Schritte des aktuellen Verlaufs in dessen Reihenfolge, mit dem
 * voraussichtlichen Eingang. Schritte außerhalb des Verlaufs, die nie
 * durchlaufen wurden, fehlen.
 */
import { aktuelleSchritte, istBegonnen, istErledigt, massgeblicheAntwort, verfolgen } from './ablauf';
import { kontaktName } from './engine';
import type { Contact, ID, ISODate, PlanRun, RunStep, SchrittDurchlauf, StepStatus } from './types';

export interface Ausfuehrung {
  /** Eindeutig je Lauf (Schritt und Durchlauf). */
  schluessel: string;
  stepId: ID;
  /** Bezeichnung des Schritts in dieser Ausführung (frühere Durchläufe: wie damals). */
  name: string;
  roleName: string;
  durchlauf: number;
  status: StepStatus;
  /** abgeschlossen, steht an (begonnen, nicht erledigt) oder offen (künftig im Verlauf). */
  stand: 'abgeschlossen' | 'anstehend' | 'offen';
  eingang: ISODate | null;
  /** Der Eingang ist nur voraussichtlich (noch nicht begonnener Schritt). */
  eingangVoraussichtlich: boolean;
  ist: ISODate | null;
  /** Text der gewählten Antwort (Entscheidungen, nur abgeschlossen). */
  antwort: string | null;
  antwortNacharbeit: boolean;
  /** Abgeschlossen: die Person beim Abschluss (Momentaufnahme), sonst die heute zuständige. */
  person: string;
  /** Nur frühere Durchläufe: wodurch und wann (ISO-Zeitstempel) der Durchlauf endete. */
  beendet: { grund: SchrittDurchlauf['grund']; am: string } | null;
}

export function ausfuehrungenDesLaufs(run: PlanRun, kontakte: Contact[]): Ausfuehrung[] {
  const verlauf = verfolgen(run.steps, massgeblicheAntwort);
  const laufend = run.status === 'laufend';
  const anstehend = new Set((laufend ? aktuelleSchritte(run) : []).map((s) => s.id));
  const imVerlauf = new Set(verlauf.schritte.map((s) => s.id));
  /** Lage für gleiche Daten: im Verlauf dessen Reihenfolge, sonst die im Bestand dahinter. */
  const lage = new Map<ID, number>(verlauf.schritte.map((s, i) => [s.id, i]));
  run.steps.forEach((s, i) => {
    if (!lage.has(s.id)) lage.set(s.id, verlauf.schritte.length + i);
  });
  const personVon = (s: RunStep) => kontaktName(kontakte.find((c) => c.id === s.contactId));

  const liste: Ausfuehrung[] = [];
  for (const s of run.steps) {
    (s.historie ?? []).forEach((h, k) =>
      liste.push({
        schluessel: `${s.id}:h${k}`,
        stepId: s.id,
        name: h.name,
        roleName: h.roleName,
        durchlauf: h.durchlauf,
        status: h.status,
        stand: 'abgeschlossen',
        eingang: h.eingang,
        eingangVoraussichtlich: false,
        ist: h.ist,
        antwort: h.antwort,
        antwortNacharbeit: h.antwortNacharbeit,
        person: h.kontaktName,
        beendet: { grund: h.grund, am: h.beendetAm },
      }),
    );
    const erledigt = istErledigt(s);
    const begonnen = istBegonnen(s);
    // Nie begonnene Schritte nur, solange der Lauf sie im aktuellen Verlauf noch erreicht
    if (!begonnen && !(laufend && imVerlauf.has(s.id))) continue;
    const antwort = erledigt && s.typ === 'entscheidung' ? massgeblicheAntwort(s) : undefined;
    liste.push({
      schluessel: `${s.id}:${s.durchlauf ?? 1}`,
      stepId: s.id,
      name: s.name,
      roleName: s.abschlussInfo?.roleName || s.roleName,
      durchlauf: s.durchlauf ?? 1,
      status: s.status,
      stand: erledigt ? 'abgeschlossen' : begonnen || anstehend.has(s.id) ? 'anstehend' : 'offen',
      eingang: s.eingangIst ?? s.eingangDatum ?? null,
      eingangVoraussichtlich: !s.eingangIst,
      ist: s.istDatum,
      antwort: antwort?.text ?? null,
      antwortNacharbeit: antwort?.nacharbeit ?? false,
      person: erledigt && s.abschlussInfo ? s.abschlussInfo.kontaktName : personVon(s),
      beendet: null,
    });
  }

  const rang = { abgeschlossen: 0, anstehend: 1, offen: 2 } as const;
  /** Zeitpunkt einer abgeschlossenen Ausführung: Ist, sonst Eingang, sonst Ende des Durchlaufs. */
  const zeit = (a: Ausfuehrung) => a.ist ?? a.eingang ?? a.beendet?.am.slice(0, 10) ?? '';
  return liste.sort((a, b) => {
    if (rang[a.stand] !== rang[b.stand]) return rang[a.stand] - rang[b.stand];
    if (a.stand === 'abgeschlossen') {
      const z = zeit(a).localeCompare(zeit(b));
      if (z !== 0) return z;
    }
    if (a.stand !== 'offen') {
      const e = (a.eingang ?? '9999').localeCompare(b.eingang ?? '9999');
      if (e !== 0) return e;
    }
    return (lage.get(a.stepId) ?? 0) - (lage.get(b.stepId) ?? 0) || a.durchlauf - b.durchlauf;
  });
}
