/**
 * Kurzmeldung nach einer Änderung an Einträgen – Gewerk, Planverzeichnis,
 * Workflow, neuer Index –, wer jetzt welche offenen Schritte hat: „2 offene
 * Schritte jetzt bei Ali Sarikaya, 1 bei Dietmar Krause“. Wer zuständig ist,
 * rechnet allein `zustaendigkeitenNachziehen` (über `kontaktFuerRolleUndGewerk`);
 * hier wird nur der Stand vorher mit dem danach verglichen.
 *
 * Verglichen werden die offenen Schritte laufender Planläufe: im selben Lauf
 * über die Kennung des Schritts; ein neuer Lauf (Neustart, neuer Index) gegen
 * den bisherigen aktuellen Lauf seines Eintrags über den Namen des Schritts.
 * Gezählt wird, was danach bei einer anderen Person liegt – auch ein Schritt,
 * der vorher niemanden hatte; ein Schritt eines neuen Laufs ohne Gegenstück
 * nur, wenn er eine Person hat.
 */
import { istErledigt } from './ablauf';
import { kontaktName, zustaendigkeitenNachziehen } from './engine';
import { istAktuellerLauf, type AppData, type Contact, type ID, type PlanRun, type RunStep } from './types';

/** Schritte eines Laufs vorher und nachher; `neuerLauf`: nachher ist ein anderer Lauf (Abgleich über den Namen). */
export interface LaufVergleich {
  vorher: readonly RunStep[];
  nachher: readonly RunStep[];
  neuerLauf: boolean;
}

/** Offene Schritte, die nach der Änderung bei einer anderen Person liegen – gezählt je neuer Person (null = niemand). */
export function neueZustaendigkeiten(vergleiche: readonly LaufVergleich[]): Map<ID | null, number> {
  const zaehlung = new Map<ID | null, number>();
  const name = (s: RunStep) => s.name.trim().toLowerCase();
  for (const { vorher, nachher, neuerLauf } of vergleiche) {
    const bisher = new Map(vorher.map((s) => [neuerLauf ? name(s) : s.id, s]));
    for (const s of nachher) {
      if (istErledigt(s)) continue;
      const gegenstueck = bisher.get(neuerLauf ? name(s) : s.id);
      if (gegenstueck ? gegenstueck.contactId === s.contactId : !s.contactId) continue;
      zaehlung.set(s.contactId, (zaehlung.get(s.contactId) ?? 0) + 1);
    }
  }
  return zaehlung;
}

/**
 * Vergleiche für zwei Stände des Bestands: je laufendem Lauf nachher der
 * gleiche Lauf vorher, für einen neuen der bisherige aktuelle Lauf seines
 * Eintrags. `nachher` muss mit `zustaendigkeitenNachziehen` gerechnet sein.
 */
export function laufVergleiche(vorher: AppData, nachher: AppData): LaufVergleich[] {
  const bisher = new Map(vorher.runs.map((r) => [r.id, r]));
  const vergleiche: LaufVergleich[] = [];
  for (const run of nachher.runs) {
    if (run.status !== 'laufend') continue;
    const gleich = bisher.get(run.id);
    if (gleich) {
      if (gleich !== run) vergleiche.push({ vorher: gleich.steps, nachher: run.steps, neuerLauf: false });
      continue;
    }
    const vorgaenger = vorher.runs.find((r) => r.documentId === run.documentId && istAktuellerLauf(r));
    vergleiche.push({ vorher: vorgaenger?.steps ?? [], nachher: run.steps, neuerLauf: true });
  }
  return vergleiche;
}

/**
 * Die Schritte eines neuen Laufs, wie `zustaendigkeitenNachziehen` sie nach
 * dem Start besetzt – für die Meldung, bevor der Lauf im Bestand steht
 * (`entwurf`: der Lauf mit seinen neuen Schritten, laufend).
 */
export function besetzteSchritte(daten: AppData, entwurf: PlanRun): RunStep[] {
  const gerechnet = zustaendigkeitenNachziehen({ ...daten, runs: [entwurf] });
  return gerechnet.runs[0].steps;
}

/**
 * Die Meldung für neue Läufe, bevor sie im Bestand stehen (neuer Index,
 * Workflow ändern): je bisherigem Lauf die Schritte seines Nachfolgers, wie
 * `zustaendigkeitenNachziehen` sie nach dem Start besetzt – verglichen über
 * den Namen des Schritts.
 */
export function zustaendigkeitNeuerLaeufe(
  daten: AppData,
  neu: readonly { bisher: PlanRun; steps: RunStep[] }[],
): string {
  const vergleiche = neu.map(({ bisher, steps }) => ({
    vorher: bisher.steps,
    nachher: besetzteSchritte(daten, { ...bisher, status: 'laufend', ersetztDurch: undefined, steps }),
    neuerLauf: true,
  }));
  return zustaendigkeitsText(neueZustaendigkeiten(vergleiche), daten.contacts);
}

/**
 * Die Meldung: „2 offene Schritte jetzt bei Ali Sarikaya, 1 bei Dietmar
 * Krause, 1 ohne Person“ (die meisten zuerst); leer, wenn niemand wechselt.
 */
export function zustaendigkeitsText(zaehlung: Map<ID | null, number>, kontakte: readonly Contact[]): string {
  const teile = [...zaehlung.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, n]) => {
      const wer = id ? `bei ${kontaktName(kontakte.find((c) => c.id === id)) || 'unbekannt'}` : 'ohne Person';
      return { n, wer };
    });
  if (teile.length === 0) return '';
  const [erster, ...weitere] = teile;
  return [
    `${erster.n} ${erster.n === 1 ? 'offener Schritt' : 'offene Schritte'} jetzt ${erster.wer}`,
    ...weitere.map((t) => `${t.n} ${t.wer}`),
  ].join(', ');
}

/**
 * Hängt die Meldung zur Zuständigkeit an eine Kurzmeldung an: „Eintrag
 * aktualisiert – 2 offene Schritte jetzt bei …“; ohne Wechsel bleibt sie, wie sie ist.
 */
export function mitZustaendigkeitsText(meldung: string, zustaendigkeit: string): string {
  if (!zustaendigkeit) return meldung;
  return `${meldung.replace(/\.$/, '')}${meldung.includes(' – ') ? '; ' : ' – '}${zustaendigkeit}.`;
}
