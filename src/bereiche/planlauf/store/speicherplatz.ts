/**
 * Wie viel noch in den Speicher des Browsers passt – in Planläufen geschätzt,
 * denn sie machen fast den ganzen Bestand aus. Grundlage ist der freie Rest bis
 * zur Grenze aller Bereiche zusammen (`speicherFrei` in src/shared/speicher.ts;
 * gemessen nur in Chromium). Alles hier ist Schätzung für Hinweise und sperrt
 * nichts: Ob ein Stand gespeichert ist, sagt allein `speichereDaten`.
 */
import { SPEICHER_GRENZE, speicherBelegt, speicherFrei, ungespeicherterStand } from '../../../shared/speicher';
import { today } from '../../../shared/dates';
import { planlaufAusWorkflow } from '../domain/engine';
import type { AppData, Contact, PlanRun, ProcessTemplate, Role } from '../domain/types';
import { SPEICHER_SCHLUESSEL } from './storage';

/** Füllstände, ab denen die Hinweisleiste warnt – „Später“ gilt bis zum nächsten. */
const WARNSTUFEN = [0.8, 0.9, 0.95];

/** Ein Planlauf ohne Vergleich im Bestand: rund 17 Schritte, frisch gestartet. */
const LAUF_UNBEKANNT = 14_000;
/** Was zu einem frischen Lauf dazukommt: Kennung, Basisplan und die ersten Zeilen des Änderungsprotokolls. */
const LAUF_ZUSATZ = 1_000;
/** Ein Eintrag der Planliste ohne seinen Planlauf. */
const EINTRAG = 400;

export interface KnapperSpeicher {
  /** Erreichter Füllstand (0,8 · 0,9 · 0,95). */
  stufe: number;
  /** So viele weitere Planläufe passen ungefähr noch hinein – ab zehn auf Zehner abgerundet. */
  planlaeufe: number;
}

const laenge = (wert: unknown): number => JSON.stringify(wert).length;

/** Mittlere Länge eines Planlaufs im Bestand – aus einer Stichprobe, damit das Messen nicht ins Gewicht fällt. */
function mittlereLauflaenge(runs: readonly PlanRun[]): number {
  if (runs.length === 0) return LAUF_UNBEKANNT;
  const abstand = Math.max(1, Math.floor(runs.length / 40));
  const probe = runs.filter((_, i) => i % abstand === 0);
  return probe.reduce((summe, r) => summe + laenge(r), 0) / probe.length;
}

/** Ob der Platz knapp wird und für wie viele Planläufe er noch reicht – `null`, solange genug frei ist. */
export function knapperSpeicher(daten: AppData): KnapperSpeicher | null {
  const belegt = speicherBelegt();
  const stufe = WARNSTUFEN.filter((s) => belegt >= s * SPEICHER_GRENZE).at(-1);
  if (stufe === undefined) return null;
  return { stufe, planlaeufe: abgerundet((SPEICHER_GRENZE - belegt) / (mittlereLauflaenge(daten.runs) + EINTRAG)) };
}

/** Eine Schätzung nennt keine Einzelnen: ab zehn auf Zehner abgerundet. */
const abgerundet = (n: number): number => (n >= 10 ? Math.floor(n / 10) * 10 : Math.max(0, Math.floor(n)));

/** „Platz für etwa 60 weitere Planläufe“ – ohne eine Genauigkeit, die die Schätzung nicht hat. */
export function platzText(planlaeufe: number): string {
  if (planlaeufe >= 10) return `noch Platz für etwa ${planlaeufe} weitere Planläufe`;
  return planlaeufe >= 2 ? 'nur noch Platz für wenige weitere Planläufe' : 'kaum noch Platz für einen weiteren Planlauf';
}

/** Passt dieser Bestand anstelle des gespeicherten voraussichtlich in den Speicher? */
export function passtInDenSpeicher(daten: AppData): boolean {
  return SPEICHER_SCHLUESSEL.length + laenge(daten) <= speicherFrei(SPEICHER_SCHLUESSEL);
}

/** Platz für neue Einträge und Planläufe – keiner, solange schon der jetzige Stand nicht gespeichert ist. */
const freiFuerNeues = (): number => (ungespeicherterStand(SPEICHER_SCHLUESSEL) ? 0 : speicherFrei());

/**
 * Passen neue Einträge und Planläufe voraussichtlich nicht in den Speicher,
 * liefert `importPlatz`, für wie viele der Planläufe er reicht – sonst `null`.
 */
export function importPlatz(bedarf: { eintraege: number; laeufe: readonly number[] }): number | null {
  const frei = freiFuerNeues();
  const summe = bedarf.laeufe.reduce((s, n) => s + n, 0) + bedarf.eintraege * EINTRAG;
  if (summe <= frei) return null;
  return abgerundet(frei / (summe / Math.max(1, bedarf.laeufe.length)));
}

/** Länge eines frisch gestarteten Planlaufs nach einem Workflow. */
export function frischeLauflaenge(workflow: ProcessTemplate, kontakte: Contact[], rollen: Role[]): number {
  const eintrag = { projectId: 'prj-12345678', documentId: 'doc-12345678', kind: 'plan', nummer: 'x'.repeat(24), titel: '', index: 'a', gewerk: '' } as const;
  return laenge(planlaufAusWorkflow(workflow, eintrag, kontakte, rollen, today(), () => 'rs-12345678')) + LAUF_ZUSATZ;
}

/** Länge eines vorhandenen Planlaufs – Schätzung für den, der nach denselben Schritten neu startet. */
export const lauflaenge = (run: PlanRun): number => laenge(run);
