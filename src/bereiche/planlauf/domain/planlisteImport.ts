/**
 * Excel-Import der Planliste (`pages/projekt/PlaeneImport.tsx`): die Art einer
 * Zeile, der Abgleich einer Zeile mit dem Bestand und die Prüfung der
 * Besetzung. Reine Funktionen, ohne React.
 *
 * Abgleich (`zeileAbgleichen`): Eine Zeile meint einen vorhandenen Eintrag,
 * wenn er dieselbe Codierung trägt (`codierungSchluessel` – ohne Groß-/
 * Kleinschreibung und ohne „.pdf“); ein Planpaket wird an Name oder
 * Kurzzeichen erkannt, eine Zeile ohne Codierung am Titel. Daraus ergibt sich
 * ihr Stand:
 * - `neu` – kein solcher Eintrag: Er wird angelegt, sein Planlauf startet.
 * - `index` – der Eintrag hat einen aktuellen eigenen Planlauf, die Zeile nennt
 *   einen anderen Index bzw. eine andere Ausgabe: neuer Index, neuer Planlauf
 *   (`neuerIndexStarten`, mit dem Eingang Soll der Zeile). Ein Index, den ein
 *   früherer Planlauf des Eintrags trug, ist ein älterer Stand der Liste – er
 *   startet nichts.
 * - `aendern` – Titel, Gewerk, Planungsphase, Eingang Soll oder Datum der
 *   Ausgabe weichen ab (eine leere Zelle ändert nichts; das Gewerk zählt ohne
 *   Groß-/Kleinschreibung), ohne eigenen Lauf auch der Index; oder ein Eintrag
 *   mit eigenem Planlauf hatte noch keinen (`laufStarten`).
 * - `gleich` – nichts davon: Die Zeile wird nicht übernommen.
 */
import { codierungGeprueft, codierungSchluessel } from './plancodierung';
import {
  INDEX_LABEL,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  type Contact,
  type DocumentKind,
  type PlanDocument,
  type PlanRun,
  type Role,
} from './types';
import { belegtEintrag, gleichesGewerk, kontaktFuerRolleUndGewerk } from './engine';
import { anEigenePerson } from './mailRegeln';
import { formatDate } from '../../../shared/dates';

/**
 * Erkennt die Art aus der Spalte „Art“: Planpaket („Paket“, „PP“),
 * Planverzeichnis („Verzeichnis“, „PLV“, „PV“, „VZ“, „Plan VZ“) oder Plan („Plan“,
 * „Pläne“, leer). Alles andere wird als Plan gelesen – `bekannt` ist dann
 * falsch, die Vorschau weist darauf hin.
 */
export function artLesen(wert: string): { kind: DocumentKind; bekannt: boolean } {
  const t = wert.trim().toLowerCase().replace(/\s+/g, ' ');
  if (t.startsWith('planpaket') || t === 'paket' || t === 'pp') return { kind: 'paket', bekannt: true };
  if (t.startsWith('planverzeichnis') || ['verzeichnis', 'plv', 'pv', 'vz', 'plan vz', 'planvz'].includes(t)) {
    return { kind: 'verzeichnis', bekannt: true };
  }
  return { kind: 'plan', bekannt: ['', 'plan', 'pläne', 'plaene', 'einzelplan'].includes(t) };
}

/** Stand einer Zeile gegenüber dem Bestand (siehe Kopf der Datei). */
export type ImportStand = 'neu' | 'aendern' | 'index' | 'gleich';

/** Felder, die eine Zeile an einem vorhandenen Eintrag ändern kann. */
export type ImportFeld = 'titel' | 'gewerk' | 'planungsphase' | 'eingangSoll' | 'datum' | 'index';

/** Eine Änderung an einem vorhandenen Eintrag – Werte als Text für die Vorschau. */
export interface FeldAenderung {
  feld: ImportFeld;
  label: string;
  alt: string;
  neu: string;
}

/** Was eine Zeile über einen Eintrag sagt – wie sie gelesen wurde. */
export interface ZeilenEintrag {
  kind: DocumentKind;
  nummer: string;
  /** Titel aus der Zelle „Titel“; leer = nicht genannt (die Vorschau zeigt dann die Codierung). */
  titel: string;
  index: string;
  gewerk: string;
  planungsphase: string;
  eingangSoll: string | null;
  datum: string | null;
}

/** Ergebnis des Abgleichs einer Zeile. */
export interface ZeilenAbgleich {
  stand: ImportStand;
  /** Der vorhandene Eintrag, den die Zeile meint. */
  vorhanden?: PlanDocument;
  /** Geänderte Stammdaten – bei `index` gelten sie mit dem neuen Index. */
  aenderungen: FeldAenderung[];
  /** Bei `index`: der aktuelle eigene Lauf, an dessen Stelle der neue tritt. */
  indexLauf?: PlanRun;
  /** Ein Eintrag mit eigenem Planlauf, der noch keinen hatte: Der Lauf startet. */
  laufStarten: boolean;
  /** Die Zeile nennt einen Index, den ein früherer Planlauf des Eintrags trug – ein älterer Stand der Liste. */
  aelterStand: boolean;
  /** Hinweise aus dem Abgleich (älterer Index, andere Art). */
  hinweise: string[];
}

const gleicherText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Der vorhandene Eintrag des Projekts, den eine Zeile meint: ein Planpaket an
 * Name oder Kurzzeichen, ein Plan bzw. Planverzeichnis an der Codierung
 * (derselben Art zuerst), ohne Codierung am Titel eines Eintrags ohne
 * Codierung.
 */
export function vorhandenerEintrag(
  zeile: Pick<ZeilenEintrag, 'kind' | 'nummer' | 'titel'>,
  eintraege: readonly PlanDocument[],
): PlanDocument | undefined {
  if (zeile.kind === 'paket') {
    const namen = [zeile.nummer, zeile.titel].filter((n) => n.trim());
    return eintraege.find(
      (d) => d.kind === 'paket' && namen.some((n) => (d.nummer && gleicherText(d.nummer, n)) || gleicherText(d.titel, n)),
    );
  }
  const kandidaten = eintraege.filter((d) => codierungGeprueft(d.kind));
  const schluessel = codierungSchluessel(zeile.nummer);
  const treffer = schluessel
    ? kandidaten.filter((d) => codierungSchluessel(d.nummer) === schluessel)
    : zeile.titel.trim()
      ? kandidaten.filter((d) => !d.nummer.trim() && gleicherText(d.titel, zeile.titel))
      : [];
  return treffer.find((d) => d.kind === zeile.kind) ?? treffer[0];
}

/** Der aktuelle eigene Planlauf eines Eintrags (istAktuellerLauf) – nur für ihn gibt es einen neuen Index. */
export function aktuellerEigenerLauf(
  doc: PlanDocument,
  eintraege: readonly PlanDocument[],
  runs: readonly PlanRun[],
): PlanRun | undefined {
  if (!hatEigenenPlanlauf(doc, [...eintraege])) return undefined;
  const laeufe = runs.filter((r) => r.documentId === doc.id && istAktuellerLauf(r));
  return laeufe.find((r) => r.status === 'laufend') ?? laeufe[0];
}

/** Gleicht eine Zeile mit dem Bestand ab (siehe Kopf der Datei). */
export function zeileAbgleichen(
  zeile: ZeilenEintrag,
  eintraege: readonly PlanDocument[],
  runs: readonly PlanRun[],
): ZeilenAbgleich {
  const doc = vorhandenerEintrag(zeile, eintraege);
  if (!doc) return { stand: 'neu', aenderungen: [], laufStarten: false, aelterStand: false, hinweise: [] };

  const hinweise: string[] = [];
  const aenderungen: FeldAenderung[] = [];
  const datumText = (d: string | null) => (d ? formatDate(d) : '–');
  const vergleichen = (feld: ImportFeld, label: string, alt: string, neu: string, gleich = (a: string, b: string) => a.trim() === b.trim()) => {
    if (neu.trim() && !gleich(alt, neu)) aenderungen.push({ feld, label, alt: alt.trim() || '–', neu: neu.trim() });
  };

  if (doc.kind !== zeile.kind) {
    hinweise.push(`In KaPlan ${doc.kind === 'verzeichnis' ? 'ein Planverzeichnis' : doc.kind === 'paket' ? 'ein Planpaket' : 'ein Plan'} – die Art bleibt`);
  }
  vergleichen('titel', 'Titel', doc.titel, zeile.titel);
  vergleichen('gewerk', 'Gewerk', doc.gewerk, zeile.gewerk, gleichesGewerk);
  if (doc.kind !== 'paket') {
    vergleichen('planungsphase', 'Planungsphase', doc.planungsphase, zeile.planungsphase);
    if (zeile.eingangSoll && zeile.eingangSoll !== doc.eingangSoll) {
      aenderungen.push({ feld: 'eingangSoll', label: 'Eingang Soll', alt: datumText(doc.eingangSoll), neu: datumText(zeile.eingangSoll) });
    }
    if (doc.kind === 'verzeichnis' && zeile.datum && zeile.datum !== doc.datum) {
      aenderungen.push({ feld: 'datum', label: 'Datum der Ausgabe', alt: datumText(doc.datum), neu: datumText(zeile.datum) });
    }
  }

  // Index bzw. Ausgabe: mit aktuellem eigenem Lauf ein neuer Planlauf, sonst Stammdaten
  let indexLauf: PlanRun | undefined;
  let aelterStand = false;
  const neuIndex = zeile.index.trim();
  const altIndex = (doc.index ?? '').trim();
  if (doc.kind !== 'paket' && neuIndex && neuIndex !== altIndex) {
    const label = INDEX_LABEL[doc.kind];
    const frueher = runs.some((r) => r.documentId === doc.id && !istAktuellerLauf(r) && (r.index ?? '').trim() === neuIndex);
    if (frueher) {
      aelterStand = true;
      hinweise.push(`${label} ${neuIndex} ist ein früherer Stand – KaPlan führt ${label} ${altIndex || 'ohne'}`);
    } else {
      indexLauf = aktuellerEigenerLauf(doc, eintraege, runs);
      if (!indexLauf) aenderungen.push({ feld: 'index', label, alt: altIndex || 'ohne', neu: neuIndex });
    }
  }

  const laufStarten =
    !indexLauf &&
    hatEigenenPlanlauf(doc, [...eintraege]) &&
    !runs.some((r) => r.documentId === doc.id && belegtEintrag(r));

  const stand: ImportStand = indexLauf ? 'index' : aenderungen.length > 0 || laufStarten ? 'aendern' : 'gleich';
  return { stand, vorhanden: doc, aenderungen, indexLauf, laufStarten, aelterStand, hinweise };
}

/** Die Änderungen als Teil eines Eintrags (für updateDocument bzw. `eintrag` von neuerIndexStarten). */
export function aenderungenAlsEintrag(aenderungen: readonly FeldAenderung[], zeile: ZeilenEintrag): Partial<PlanDocument> {
  const patch: Partial<PlanDocument> = {};
  for (const a of aenderungen) {
    if (a.feld === 'eingangSoll') patch.eingangSoll = zeile.eingangSoll;
    else if (a.feld === 'datum') patch.datum = zeile.datum;
    else patch[a.feld] = zeile[a.feld].trim();
  }
  return patch;
}

/**
 * Schritte ohne Person: Funktionen der Schritte, für die nach der Besetzung
 * (`kontaktFuerRolleUndGewerk`) bei einem Eintrag des Gewerks niemand
 * zuständig ist – wie es der neue Planlauf vorfände. Schritte der eigenen
 * Person (`anEigenePerson`: die Funktion Planlaufmanagement) sind keine Lücke.
 * Auch die Meldung beim Anlegen eines Eintrags mit Planlauf (Plaene.tsx) zählt
 * hiermit.
 */
export function schritteOhnePerson(
  funktionen: readonly string[],
  gewerk: string,
  kontakte: Contact[],
  rollen: Role[],
): { anzahl: number; funktionen: string[] } {
  const ohne = funktionen.filter(
    (name) => !kontaktFuerRolleUndGewerk(kontakte, rollen, name, gewerk) && !anEigenePerson(kontakte, null, name),
  );
  return { anzahl: ohne.length, funktionen: [...new Set(ohne.map((n) => n.trim() || 'ohne Funktion'))] };
}
