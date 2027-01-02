/**
 * Sammelaktionen der Planliste für gewählte Pläne und Planverzeichnisse, die
 * Planläufe berühren – als reine Funktionen für den Store und die Dialoge
 * (`components/PlanlisteAktionen.tsx`):
 *
 * * „Eingang Soll …“: ein Datum setzen oder um n Arbeitstage verschieben
 *   (`eingangSollAendern`) – nur, solange der erste Schritt des aktuellen
 *   Planlaufs offen ist; danach bestimmt das Eingang Soll keinen Termin mehr
 *   (`recalcSollDaten`). Was die Auswahl nicht ändert, sagt `eingangSollStand`.
 *   Gesetzt wird es mit `eingangSollSetzen` – auch im Eintragsdialog und im
 *   Import: Die Pläne, die im Lauf eines Verzeichnisses mitlaufen und dasselbe
 *   Datum tragen, gehen mit (`plaeneMitEingangSoll`).
 * * „Planverzeichnis zuordnen …“: Pläne einem Planverzeichnis unterordnen
 *   oder zu Einzelplänen machen (`verzeichnisZuordnen`) – wie im
 *   Eintragsdialog: Ein Plan mit eigenem aktuellem Planlauf behält ihn, er
 *   folgt dem Planpaket des Verzeichnisses (`verzeichnisStand`).
 * * „Neuer Index …“ und „Workflow ändern …“ laufen über die Store-Aktionen
 *   `neuerIndexStarten` bzw. `planlaufNeuStarten` je Eintrag, „Planläufe
 *   abbrechen …“ über `laeufeAbbrechen` für alle; welche Einträge dafür in
 *   Frage kommen, sagen `indexStand` und `neustartStand`, den nächsten Index
 *   schlägt `naechsterIndex` vor. Welche Läufe schon mit dem gewählten Workflow
 *   laufen und deshalb nicht neu starten, sagt `nachWorkflow`.
 *
 * Das Kästchen eines Planverzeichnisses wählt auch die Pläne mit, die aus ihm
 * herausgelöst sind und einen eigenen Planlauf haben – welche das sind, sagt
 * `mitVerzeichnisGewaehlt`; die Dialoge nennen sie, und „Neuer Index …“ belegt
 * sie nicht vor.
 *
 * Wer danach offene Schritte übernimmt, sagt `domain/zustaendigkeitsMeldung.ts`.
 */
import { addDays } from '../../../shared/dates';
import { ersterSchrittOffen, verzeichnislaufStand } from './engine';
import {
  hatEigenenPlanlauf,
  istAktuellerLauf,
  verzeichnisGebuendelt,
  type AppData,
  type ID,
  type ISODate,
  type PlanDocument,
  type PlanRun,
} from './types';
import { aktuellerEigenerLauf } from './planlisteImport';
import { paketVon } from './uebersicht';

/** Gewählte Pläne und Planverzeichnisse in der Reihenfolge der Auswahl (Planpakete und Gelöschtes fallen weg). */
export function gewaehlteEintraege(daten: AppData, ids: readonly ID[]): PlanDocument[] {
  const nachId = new Map(daten.documents.map((d) => [d.id, d]));
  return ids.map((id) => nachId.get(id)).filter((d): d is PlanDocument => Boolean(d && d.kind !== 'paket'));
}

/** Der aktuelle eigene Planlauf eines Eintrags – mitlaufende Pläne haben keinen (`aktuellerEigenerLauf`). */
const eigenerLauf = (daten: AppData, doc: PlanDocument): PlanRun | undefined =>
  aktuellerEigenerLauf(doc, daten.documents, daten.runs);

/**
 * Gewählte Pläne, die aus ihrem ebenfalls gewählten, gebündelten
 * Planverzeichnis herausgelöst sind: Sie haben einen eigenen Planlauf und
 * sind meist nur dabei, weil das Kästchen des Verzeichnisses sie mitwählt.
 * Pläne eines Verzeichnisses mit Plänen einzeln gehören nicht dazu – dort ist
 * das Kästchen des Verzeichnisses der Weg, sie alle zu wählen.
 */
export function mitVerzeichnisGewaehlt(daten: AppData, ids: readonly ID[]): Set<ID> {
  const gewaehlt = gewaehlteEintraege(daten, ids);
  const gebuendelt = new Set(gewaehlt.filter((d) => d.kind === 'verzeichnis' && verzeichnisGebuendelt(d)).map((d) => d.id));
  return new Set(
    gewaehlt
      .filter((d) => d.kind === 'plan' && d.parentId && gebuendelt.has(d.parentId) && hatEigenenPlanlauf(d, daten.documents))
      .map((d) => d.id),
  );
}

/* ------------------------------------------------------------------ */
/* Eingang Soll                                                        */
/* ------------------------------------------------------------------ */

/**
 * Neues Eingang Soll: ein Datum oder eine Verschiebung um Arbeitstage (negativ = früher) – in dieser Form auch
 * das Soll von Hand in „Soll vorgeben …“ der Fristenliste (`sollStand` in domain/bestand.ts).
 */
export type EingangSollAenderung = { art: 'datum'; datum: ISODate } | { art: 'verschieben'; tage: number };

/** Warum ein gewählter Eintrag sein Eingang Soll behält. */
export type EingangSollGrund = 'mitlaufend' | 'ordnet-nur' | 'erster-erledigt' | 'abgeschlossen' | 'ohne-datum';

export const EINGANG_SOLL_GRUND: Record<EingangSollGrund, string> = {
  mitlaufend: 'läuft im Planlauf des Verzeichnisses mit – maßgeblich ist dessen Eingang Soll',
  'ordnet-nur': 'Planverzeichnis ohne eigenen Planlauf (Pläne einzeln)',
  'erster-erledigt': 'erster Schritt schon erledigt',
  abgeschlossen: 'Planlauf abgeschlossen',
  'ohne-datum': 'ohne Eingang Soll – nichts zu verschieben',
};

/**
 * Je gewähltem Eintrag das neue Eingang Soll oder warum es bleibt: Pläne, die
 * im Lauf ihres Verzeichnisses mitlaufen, Planverzeichnisse mit einzeln
 * laufenden Plänen, Einträge mit abgeschlossenem Lauf
 * oder schon erledigtem ersten Schritt und – beim Verschieben – Einträge ohne
 * Eingang Soll. Einträge ohne aktuellen Lauf erhalten das Datum für ihren
 * nächsten Lauf. Verschoben wird in Arbeitstagen mit den freien Tagen des
 * Projekts (`feiertage`).
 */
export function eingangSollStand(
  daten: AppData,
  ids: readonly ID[],
  aenderung: EingangSollAenderung,
  feiertage: ISODate[],
): { doc: PlanDocument; neu: ISODate | null; grund: EingangSollGrund | null }[] {
  return gewaehlteEintraege(daten, ids).map((doc) => {
    if (!hatEigenenPlanlauf(doc, daten.documents)) {
      return { doc, neu: null, grund: doc.kind === 'verzeichnis' ? 'ordnet-nur' : 'mitlaufend' };
    }
    const run = eigenerLauf(daten, doc);
    if (run?.status === 'abgeschlossen') return { doc, neu: null, grund: 'abgeschlossen' };
    if (run && !ersterSchrittOffen(run)) return { doc, neu: null, grund: 'erster-erledigt' };
    if (aenderung.art === 'datum') return { doc, neu: aenderung.datum, grund: null };
    if (!doc.eingangSoll) return { doc, neu: null, grund: 'ohne-datum' };
    return { doc, neu: addDays(doc.eingangSoll, aenderung.tage, true, feiertage), grund: null };
  });
}

/**
 * Pläne, die im Planlauf des Planverzeichnisses mitlaufen und dessen Eingang
 * Soll tragen – es kam mit dem Verzeichnis (neue Ausgabe) und geht deshalb mit,
 * wenn es sich dort ändert. Ein abweichendes oder leeres Datum am Plan bleibt,
 * ebenso das eines herausgelösten bzw. einzeln laufenden Plans.
 */
export function plaeneMitEingangSoll(eintraege: PlanDocument[], doc: PlanDocument): PlanDocument[] {
  if (doc.kind !== 'verzeichnis' || !doc.eingangSoll) return [];
  return eintraege.filter(
    (d) => d.kind === 'plan' && d.parentId === doc.id && d.eingangSoll === doc.eingangSoll && !hatEigenenPlanlauf(d, eintraege),
  );
}

/**
 * Setzt das Eingang Soll eines Eintrags (null = keines) und bei einem
 * Planverzeichnis das seiner mitlaufenden Pläne (`plaeneMitEingangSoll`) – sonst
 * stünde an ihnen der alte Tag und gälte beim Herauslösen (`herausgeloesterPlan`).
 * Pläne in `bleiben` behalten ihres: Der Planlisten-Import nennt so die, deren
 * Datum in der Datei steht.
 */
export function eingangSollSetzen(
  eintraege: PlanDocument[],
  id: ID,
  neu: ISODate | null,
  bleiben?: ReadonlySet<ID>,
): PlanDocument[] {
  const doc = eintraege.find((d) => d.id === id);
  if (!doc || (doc.eingangSoll ?? null) === neu) return eintraege;
  const mit = new Set(plaeneMitEingangSoll(eintraege, doc).flatMap((d) => (bleiben?.has(d.id) ? [] : [d.id])));
  return eintraege.map((d) => (d.id === id || mit.has(d.id) ? { ...d, eingangSoll: neu } : d));
}

/**
 * Setzt bzw. verschiebt das Eingang Soll der gewählten Einträge (siehe
 * `eingangSollStand`, `eingangSollSetzen`); die Termine ihrer Läufe rechnet der
 * Store danach neu. Liefert den neuen Stand und die Zahl der geänderten
 * gewählten Einträge.
 */
export function eingangSollAendern(
  daten: AppData,
  ids: readonly ID[],
  aenderung: EingangSollAenderung,
  feiertage: ISODate[],
): { daten: AppData; geaendert: number } {
  const neu = new Map<ID, ISODate>();
  for (const s of eingangSollStand(daten, ids, aenderung, feiertage)) {
    if (s.neu && s.neu !== s.doc.eingangSoll) neu.set(s.doc.id, s.neu);
  }
  if (neu.size === 0) return { daten, geaendert: 0 };
  return {
    daten: { ...daten, documents: [...neu].reduce((liste, [id, tag]) => eingangSollSetzen(liste, id, tag), daten.documents) },
    geaendert: neu.size,
  };
}

/* ------------------------------------------------------------------ */
/* Planverzeichnis zuordnen                                            */
/* ------------------------------------------------------------------ */

/** Was die Zuordnung für einen gewählten Plan bedeutet. */
export type VerzeichnisFolge =
  /** Schon so zugeordnet bzw. schon Einzelplan. */
  | 'unveraendert'
  /** Behält seinen eigenen aktuellen Planlauf. */
  | 'behaelt-lauf'
  /** Läuft im Planlauf des Verzeichnisses mit. */
  | 'laeuft-mit'
  /** Läuft im Planlauf des Verzeichnisses mit, sobald dieser startet (das Verzeichnis hat noch keinen). */
  | 'wartet'
  /** Gehört dann zum Planlauf des Verzeichnisses, der nicht mehr läuft – und trägt dessen Stand. */
  | 'abgeschlossen'
  | 'abgebrochen'
  /** Braucht einen eigenen Planlauf, hat aber keinen – zu starten im Eintragsdialog. */
  | 'ohne-lauf';

/**
 * Je gewähltem Plan, was die Zuordnung zu `verzeichnisId` (null = Einzelplan)
 * bedeutet; Planverzeichnisse der Auswahl bleiben außen vor (sie lassen sich
 * keinem Verzeichnis unterordnen).
 */
export function verzeichnisStand(
  daten: AppData,
  ids: readonly ID[],
  verzeichnisId: ID | null,
): { doc: PlanDocument; folge: VerzeichnisFolge }[] {
  const ziel = verzeichnisId ? daten.documents.find((d) => d.id === verzeichnisId && d.kind === 'verzeichnis') : undefined;
  if (verzeichnisId && !ziel) return [];
  const laufstand = ziel ? verzeichnislaufStand(ziel.id, daten.runs) : null;
  const mitlaufend = laufstand === 'laufend' ? ('laeuft-mit' as const) : (laufstand ?? ('wartet' as const));
  return gewaehlteEintraege(daten, ids)
    .filter((doc) => doc.kind === 'plan' && (!ziel || doc.projectId === ziel.projectId))
    .map((doc) => {
      if (doc.parentId === verzeichnisId) return { doc, folge: 'unveraendert' as const };
      // Wie im Eintragsdialog: Ein aktueller Lauf des Plans bleibt seiner
      if (daten.runs.some((r) => r.documentId === doc.id && istAktuellerLauf(r))) return { doc, folge: 'behaelt-lauf' as const };
      // Ein herausgelöster Plan bleibt herausgelöst – auch ohne Lauf
      if (!ziel || !verzeichnisGebuendelt(ziel) || doc.eigenerLauf) return { doc, folge: 'ohne-lauf' as const };
      return { doc, folge: mitlaufend };
    });
}

/**
 * Ordnet die gewählten Pläne dem Planverzeichnis `verzeichnisId` unter bzw.
 * macht sie zu Einzelplänen (null). Wie im Eintragsdialog: Ein Plan mit
 * eigenem aktuellem Lauf behält ihn (`eigenerLauf` in einem Verzeichnis), ein
 * Plan folgt dem Planpaket seines Verzeichnisses, und ein Einzelplan behält
 * das Paket, in dem er bisher stand. Liefert den neuen Stand und die Zahl der
 * geänderten Pläne.
 */
export function verzeichnisZuordnen(
  daten: AppData,
  ids: readonly ID[],
  verzeichnisId: ID | null,
): { daten: AppData; geaendert: number } {
  const ziel = verzeichnisId ? daten.documents.find((d) => d.id === verzeichnisId) : undefined;
  const aendern = new Map<ID, PlanDocument>();
  for (const { doc, folge } of verzeichnisStand(daten, ids, verzeichnisId)) {
    if (folge === 'unveraendert') continue;
    const behaelt = Boolean(ziel) && (doc.eigenerLauf || folge === 'behaelt-lauf');
    aendern.set(doc.id, {
      ...doc,
      parentId: verzeichnisId,
      paketId: ziel ? ziel.paketId : paketVon(daten.documents, doc),
      eigenerLauf: behaelt ? true : undefined,
    });
  }
  if (aendern.size === 0) return { daten, geaendert: 0 };
  return { daten: { ...daten, documents: daten.documents.map((d) => aendern.get(d.id) ?? d) }, geaendert: aendern.size };
}

/* ------------------------------------------------------------------ */
/* Neuer Index, Workflow ändern                                        */
/* ------------------------------------------------------------------ */

/** Gewählte Einträge mit aktuellem eigenem Planlauf – für sie gibt es einen neuen Index; die übrigen getrennt. */
export function indexStand(
  daten: AppData,
  ids: readonly ID[],
): { moeglich: { doc: PlanDocument; run: PlanRun }[]; ohneLauf: PlanDocument[] } {
  const moeglich: { doc: PlanDocument; run: PlanRun }[] = [];
  const ohneLauf: PlanDocument[] = [];
  for (const doc of gewaehlteEintraege(daten, ids)) {
    const run = eigenerLauf(daten, doc);
    if (run) moeglich.push({ doc, run });
    else ohneLauf.push(doc);
  }
  return { moeglich, ohneLauf };
}

/**
 * Gewählte Einträge mit laufendem eigenem Planlauf – nur er lässt sich neu starten
 * („Workflow ändern …“) bzw. abbrechen („Planläufe abbrechen …“); die übrigen getrennt.
 */
export function neustartStand(
  daten: AppData,
  ids: readonly ID[],
): { moeglich: { doc: PlanDocument; run: PlanRun }[]; abgeschlossen: PlanDocument[]; ohneLauf: PlanDocument[] } {
  const { moeglich, ohneLauf } = indexStand(daten, ids);
  return {
    moeglich: moeglich.filter((m) => m.run.status === 'laufend'),
    abgeschlossen: moeglich.filter((m) => m.run.status !== 'laufend').map((m) => m.doc),
    ohneLauf,
  };
}

/**
 * Teilt Planläufe nach dem in „Workflow ändern …“ gewählten Workflow:
 * `wechselnd` beginnen mit ihm neu, `gleich` laufen schon mit ihm und bleiben
 * ohne Zutun, wie sie sind – auch mit eigenen Abweichungen oder nach einer
 * früheren Fassung. Es zählt die Kennung, nicht der Name: Eine Projektvariante
 * trägt meist den Namen des Workflows, von dem sie abstammt.
 */
export function nachWorkflow<T extends { run: PlanRun }>(
  laeufe: readonly T[],
  templateId: ID,
): { wechselnd: T[]; gleich: T[] } {
  return {
    wechselnd: laeufe.filter((l) => l.run.templateId !== templateId),
    gleich: laeufe.filter((l) => l.run.templateId === templateId),
  };
}

/**
 * Vorschlag für den nächsten Index bzw. die nächste Ausgabe: der folgende
 * Buchstabe („C“ → „D“, „Z“ → „AA“, Groß-/Kleinschreibung wie bisher) bzw.
 * die folgende Zahl mit derselben Stellenzahl („02“ → „03“). Leer bzw. anders
 * aufgebaut: kein Vorschlag.
 */
export function naechsterIndex(bisher: string): string {
  const index = bisher.trim();
  if (/^\d+$/.test(index)) return String(Number(index) + 1).padStart(index.length, '0');
  if (!/^[a-z]+$/i.test(index)) return '';
  const klein = index === index.toLowerCase();
  const zeichen = index.toUpperCase().split('');
  let i = zeichen.length - 1;
  while (i >= 0 && zeichen[i] === 'Z') zeichen[i--] = 'A';
  const neu = i < 0 ? `A${zeichen.join('')}` : [...zeichen.slice(0, i), String.fromCharCode(zeichen[i].charCodeAt(0) + 1), ...zeichen.slice(i + 1)].join('');
  return klein ? neu.toLowerCase() : neu;
}
