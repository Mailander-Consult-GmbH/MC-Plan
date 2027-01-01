/**
 * Chronik der Planläufe eines Projekts – der Umfang „Chronik“ im Dialog
 * „Planläufe exportieren“ (pages/projekt/ExportDialog.tsx), etwa für den
 * Wochen- oder Monatsbericht: alles, was in einem Zeitraum in den Planläufen
 * des Projekts geschah, als Excel und PDF. Ohne Stand und Verzug, kein
 * Statusbericht.
 *
 * Quellen – nur vorhandene Einträge, keine eigenen Regeln:
 * * Erledigungen und Nacharbeit: jede Ausführung eines Schritts, der laufende
 *   Durchlauf wie frühere (`RunStep.historie`), die erledigt oder übersprungen
 *   wurde – am Tag ihres Ist. Mit einer Antwort, die in Nacharbeit führt
 *   (`Antwort.nacharbeit`, etwa „Nein“ oder „Nachreichung“), zählt sie als
 *   „Nachreichungen und Rücksprünge“, sonst als Erledigung. Person ist die
 *   beim Abschluss zuständige (Momentaufnahme).
 * * E-Mails und Mahnungen: die vorbereiteten E-Mails am Schritt
 *   (`RunStep.erinnerungen`) am Tag der Erfassung; eine Mahnung ist eine
 *   E-Mail mit dem Anlass „überfällig“. Person ist der Empfänger.
 * * Terminänderungen – auch ergänzte und entfernte Schritte – und Start/Ende von
 *   Planläufen: das Änderungsprotokoll (`run.protokoll`, Feld `art`; Einträge
 *   früherer Fassungen ohne `art` am Text erkannt, `TERMIN_TEXTE`,
 *   `SCHRITT_ZEILE`, `PLANLAUF_TEXTE`) am Tag der Erfassung; Person ist, wer die
 *   Änderung vorgenommen hat. Eine Änderung am Projekt (freie Tage) steht im
 *   Protokoll jedes laufenden Planlaufs, hier einmal mit der Zahl der Planläufe
 *   (`projektEinmal`).
 *
 * Alle Planläufe des Projekts zählen, auch abgeschlossene, abgebrochene und
 * ersetzte. Was ein neu gestarteter Lauf von seinem Vorgänger übernahm (gleicher
 * Eintrag, anderer Lauf, gleiches Ereignis nach `kennung`), steht nur einmal da
 * – auch ein 2. Durchlauf, den er als ersten weiterführt; im selben Lauf zählt
 * jedes Ereignis, und was zu einer anderen Zeit erfasst wurde, ist ein eigenes
 * (`Fundstellen`). Ebenso, was ein Lauf mit dem Stand eines anderen Eintrags
 * übernahm (`laufUebernehmen` – ein herausgelöster bzw. einzeln weitergeführter
 * Plan, wieder gebündelte Pläne): Ereignisse vor der Übernahme stehen nur bei
 * der Quelle, etwa beim Verzeichnis – ein späteres Herauslösen ändert die
 * Chronik eines vergangenen Zeitraums nicht –, auch nach einem Neustart dieses
 * Plans. Gibt es die Quelle nicht mehr (Verzeichnis gelöscht), steht das
 * Übernommene einmal beim ersten Plan.
 *
 * **Nachträge** (`Chronik.nachtraege`): Weil eine Erledigung am Tag ihres Ist
 * steht, fehlt im Bericht für Dezember, was am 02.12. mit dem Ist 30.11.
 * erfasst wurde – und der für November ist da schon verschickt. Deshalb nennt
 * die Chronik daneben die Erledigungen und die Nacharbeit mit einem Ist vor dem
 * Zeitraum, die im Zeitraum erfasst wurden – mit denselben Filtern und nur
 * einmal wie oben. Alles Übrige steht ohnehin am Tag der Erfassung. Wann ein
 * Schritt erledigt wurde, sagt im laufenden Durchlauf die Momentaufnahme
 * (`abschlussInfo`), für frühere allein das Änderungsprotokoll
 * (`erfasstLautProtokoll`); lässt es sich dort nicht eindeutig ablesen, ist es
 * kein Nachtrag. Die Zählung des Zeitraums bleibt davon unberührt. Verschickte
 * Berichte merkt sich KaPlan nicht: Was am 01.12. noch vor dem Bericht für
 * November erfasst wurde, steht dort und im Dezember noch einmal als Nachtrag.
 *
 * Filter: Zeitraum (von–bis, einschließlich), Planpaket, Gewerk und Art.
 */
import { formatDate, parseISO, toISO, today, wochentag, type ISODate } from '../../../shared/dates';
import { html } from '../../../shared/print';
import { spalte, type Blatt, type Stil, type Zelle } from '../../../shared/xlsx';
import { istErledigt, massgeblicheAntwort } from './ablauf';
import { kontaktName, uebernahmeVermerk } from './engine';
import { blattMitFilter } from './export';
import { protokollText } from './protokoll';
import {
  antwortAngabe,
  INDEX_LABEL,
  nachweisText,
  type AppData,
  type Antwort,
  type EmailAnlass,
  type ID,
  type PlanDocument,
  type PlanRun,
  type Project,
  type ProtokollEintrag,
  type RunStep,
} from './types';

export type ChronikArt = 'erledigung' | 'nacharbeit' | 'email' | 'termin' | 'planlauf';

/** Die Arten in der Reihenfolge des Filters, mit Namen in der Mehrzahl. */
export const CHRONIK_ARTEN: { id: ChronikArt; label: string }[] = [
  { id: 'erledigung', label: 'Erledigungen' },
  { id: 'nacharbeit', label: 'Nachreichungen und Rücksprünge' },
  { id: 'email', label: 'E-Mails und Mahnungen' },
  { id: 'termin', label: 'Terminänderungen' },
  { id: 'planlauf', label: 'Start und Ende von Planläufen' },
];

/** Art in der Spalte „Art“ – kurz. */
const ART_KURZ: Record<ChronikArt, string> = {
  erledigung: 'Erledigt',
  nacharbeit: 'Nacharbeit',
  email: 'E-Mail',
  termin: 'Termin',
  planlauf: 'Planlauf',
};

/** Zeitraum der Chronik, beide Tage eingeschlossen. */
export interface ChronikZeitraum {
  von: ISODate;
  bis: ISODate;
}

/** Schnellwahl des Zeitraums. */
export type ChronikSchnellwahl = 'woche' | 'monat';

/**
 * Kalenderzeiträume für Wochen- und Monatsbericht: „Letzte Woche“ ist Montag bis
 * Sonntag der Vorwoche, „Letzter Monat“ der Vormonat vom 1. bis zum Letzten.
 */
export function chronikZeitraum(wahl: ChronikSchnellwahl, heute: ISODate = today()): ChronikZeitraum {
  const d = parseISO(heute);
  if (!d) return { von: heute, bis: heute };
  if (wahl === 'woche') {
    // Montag dieser Woche (getDay: 0 = Sonntag), davon eine Woche zurück
    const montag = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
    const von = new Date(montag.getFullYear(), montag.getMonth(), montag.getDate() - 7);
    const bis = new Date(montag.getFullYear(), montag.getMonth(), montag.getDate() - 1);
    return { von: toISO(von), bis: toISO(bis) };
  }
  const von = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const bis = new Date(d.getFullYear(), d.getMonth(), 0);
  return { von: toISO(von), bis: toISO(bis) };
}

/** Filter der Chronik; leere Werte filtern nicht. */
export interface ChronikFilter {
  /** Kennung eines Planpakets, `OHNE_PAKET` für Einträge ohne Planpaket, leer = alle. */
  paketId: string;
  gewerk: string;
  /** Gewählte Arten; leer = keine. */
  arten: ChronikArt[];
}

export const OHNE_PAKET = 'ohne';

export interface ChronikEreignis {
  /** Tag des Geschehens. */
  datum: ISODate;
  /** Reihenfolge am selben Tag (ISO-Zeitstempel, soweit bekannt). */
  zeitpunkt: string;
  art: ChronikArt;
  /** Nur E-Mails: eine Mahnung (Anlass „überfällig“). */
  mahnung: boolean;
  run: PlanRun;
  doc: PlanDocument | undefined;
  paket: PlanDocument | undefined;
  /** Index bzw. Ausgabe des Laufs. */
  index: string;
  schritt: string;
  text: string;
  person: string;
  /** Nur eine Änderung am Projekt, die mehrere Planläufe betraf: ihre Zahl – statt des Eintrags (`projektEinmal`). */
  laeufe?: number;
}

/** Eine Erledigung mit einem Ist vor dem Zeitraum, die erst im Zeitraum erfasst wurde. */
export interface ChronikNachtrag extends ChronikEreignis {
  /** Tag, an dem sie erfasst wurde. */
  erfasstAm: ISODate;
}

export interface Chronik {
  zeitraum: ChronikZeitraum;
  ereignisse: ChronikEreignis[];
  /** Zählt allein die Ereignisse des Zeitraums, ohne die Nachträge – ebenso `mahnungen`. */
  anzahl: Record<ChronikArt, number>;
  mahnungen: number;
  nachtraege: ChronikNachtrag[];
}

/** Anfang der Protokolltexte zu einer Änderung am Projekt (`projektAenderungen` in domain/protokoll.ts). */
const PROJEKT_ZEILE = 'Projekt: ';
/** Anfänge der Protokolltexte früherer Fassungen, die Termine verschieben (siehe domain/protokoll.ts). */
const TERMIN_TEXTE = [
  PROJEKT_ZEILE,
  'Eingang Soll des Eintrags geändert',
  'Eingang von „',
  'Soll von „',
  'Angaben zum Soll von „',
  'Frist von „',
  'Basis neu festgelegt',
  'Start des Planlaufs geändert',
];
/** „Schritt „X“ ergänzt (…)“ und „Schritt „X“ entfernt“ – verschieben ebenso Termine; früher ohne Art. */
const SCHRITT_ZEILE = /^Schritt „.*“ (?:ergänzt \(|entfernt$)/;
const START_TEXT = 'Planlauf gestartet';
/** Anfänge der Protokolltexte früherer Fassungen zu Start und Ende eines Laufs. */
const PLANLAUF_TEXTE = [
  START_TEXT,
  'Planlauf abgeschlossen',
  'Planlauf läuft wieder',
  'Planlauf abgebrochen',
  'Planlauf beendet',
  'Planlauf ersetzt durch',
];

/** E-Mail in der Chronik nach ihrem Anlass. */
const EMAIL_ART: Record<EmailAnlass, string> = {
  erinnerung: 'Erinnerung',
  ueberfaellig: 'Mahnung',
  freigabe: 'E-Mail „Freigabe erteilt“',
  uebergabe: 'E-Mail zur Übergabe',
  allgemein: 'E-Mail',
};

/** Tag eines ISO-Zeitstempels in der Ortszeit (wie ihn die Oberfläche zeigt). */
function tagVon(zeitpunkt: string): ISODate {
  const d = new Date(zeitpunkt);
  return Number.isNaN(d.getTime()) ? zeitpunkt.slice(0, 10) : toISO(d);
}

/** Planpaket eines Eintrags – bei Plänen eines Verzeichnisses das Paket des Verzeichnisses. */
function paketVon(data: AppData, doc: PlanDocument | undefined): PlanDocument | undefined {
  if (!doc) return undefined;
  const eltern = doc.kind === 'plan' && doc.parentId ? data.documents.find((d) => d.id === doc.parentId) : undefined;
  const paketId = eltern ? eltern.paketId : doc.paketId;
  return paketId ? data.documents.find((d) => d.id === paketId && d.kind === 'paket') : undefined;
}

/** Ziel einer Antwort als Schrittname – „weiter mit …“ bei Nacharbeit. */
function zielName(run: PlanRun, antwort: Pick<Antwort, 'ziel'> | undefined): string {
  const ziel = antwort?.ziel;
  return ziel && ziel !== 'ende' ? (run.steps.find((s) => s.id === ziel)?.name ?? '') : '';
}

/**
 * Text einer Ausführung: „„X“ erledigt, 2. Durchlauf – Antwort „Ja“, Freigabe-Nr. 4711 vom 20.11.2026“;
 * übersprungen ohne Antwort („„X“ übersprungen“ bzw. „… – weiter wie bei „Nein““, `antwortAngabe`).
 */
function ausfuehrungText(
  s: RunStep,
  a: {
    name: string;
    status: string;
    durchlauf: number;
    antwort: string | null;
    nachweisNummer: string | null;
    freigabeDatum?: ISODate;
  },
  nacharbeit: boolean,
  weiter: string,
): string {
  const kopf = `„${a.name}“ ${a.status === 'uebersprungen' ? 'übersprungen' : 'erledigt'}${a.durchlauf > 1 ? `, ${a.durchlauf}. Durchlauf` : ''}`;
  const antwort = antwortAngabe(a.status === 'uebersprungen', a.antwort, s.antworten);
  const teile = [
    antwort ? `${antwort}${nacharbeit ? ' führt zu Nacharbeit' : ''}` : '',
    nacharbeit && weiter ? `weiter mit „${weiter}“` : '',
    nachweisText(s.nachweis, a.nachweisNummer, a.freigabeDatum),
  ].filter(Boolean);
  return teile.length > 0 ? `${kopf} – ${teile.join(', ')}` : kopf;
}

/**
 * Ein Ereignis eines Laufs; `erfasst`: wann es vermerkt wurde (ISO-Zeitstempel,
 * soweit bekannt). Frühere Durchläufe führen keinen Zeitpunkt des Abschlusses –
 * dort gilt der Tag des Ist (der Zeitpunkt ihres Endes kann nach einer Übernahme
 * liegen, wenn der übernommene Schritt erst danach zurückgesprungen ist).
 * `erfasstAm`: nur Erledigungen und Nacharbeit, für die Nachträge – wann sie
 * tatsächlich erfasst wurden, null, wenn es sich nicht feststellen lässt.
 * `gleich`: nur dort – der Text ohne das, was vom Lauf abhängt und nicht von der
 * Erledigung (Durchlauf, weiterer Weg), für die Doppelerkennung (`kennung`).
 */
type LaufEreignis = Omit<ChronikEreignis, 'run' | 'doc' | 'paket' | 'index' | 'laeufe'> & {
  erfasst: string;
  erfasstAm?: string | null;
  gleich?: string;
};

/**
 * Woran dasselbe Ereignis in einem anderen Lauf zu erkennen ist. Der Schritt
 * steht im Text, wie er damals hieß – im anderen Lauf kann er inzwischen
 * umbenannt oder entfernt sein.
 */
const kennung = (e: LaufEreignis) => [e.gleich ?? `${e.art}: ${e.text}`, e.datum, e.person].join('\u0000');

/*
 * Zeilen des Änderungsprotokolls, aus denen sich ablesen lässt, wann ein früherer
 * Durchlauf erledigt wurde – wie `laufAenderungenProtokollieren` und `abschlussText`
 * (domain/protokoll.ts) sie schreiben.
 */
/** „… (3 Schritte zurückgesetzt)“ – Rücksprung bzw. erneute Bearbeitung: Hier endet ein Durchlauf. */
const ZURUECKGESETZT_ZEILE = / \(\d+ Schritte? zurückgesetzt\)$/;
/** „„X“ erledigt (Ist 30.11.2026, …)“ mit dem Ist. */
const ABSCHLUSS_ZEILE = /^„.*?“ (?:erledigt|übersprungen) \(Ist (\d\d\.\d\d\.\d{4})[,)]/;
/** „Ist von „X“ geändert: 30.11.2026 → 27.11.2026“ mit dem neuen Ist. */
const IST_ZEILE = /^Ist von „.*“ geändert: .* → (\d\d\.\d\d\.\d{4})$/;
/** „„X“ wieder geöffnet (Korrektur)“ – was davor erfasst wurde, gilt nicht mehr. */
const KORREKTUR_ZEILE = /“ wieder geöffnet \(Korrektur\)$/;

/** Stelle der Protokollzeile, mit der ein Durchlauf zu diesem Zeitpunkt endete (die letzte vor `vor`); -1, wenn es keine gibt. */
function endeImProtokoll(protokoll: ProtokollEintrag[], zeitpunkt: string, vor = protokoll.length): number {
  for (let i = vor - 1; i >= 0; i--) {
    if (protokoll[i].zeitpunkt === zeitpunkt && ZURUECKGESETZT_ZEILE.test(protokoll[i].text)) return i;
  }
  return -1;
}

/**
 * Zeitpunkt, zu dem der `k`-te frühere Durchlauf eines Schritts laut den Zeilen
 * dieses Schritts erledigt wurde: Zwischen dem Ende des vorigen und dem des
 * Durchlaufs – nach einer Korrektur erst dahinter – steht genau ein Abschluss,
 * und das zuletzt genannte Ist ist das des Durchlaufs. Eine Umbenennung stört
 * nicht, die Zeilen nennen den Schritt über seine Kennung. Null, wenn die Zeilen
 * nicht dazu passen; undefined, wenn dort kein Abschluss steht.
 */
function eigenerAbschluss(run: PlanRun, s: RunStep, k: number): string | null | undefined {
  const protokoll = run.protokoll ?? [];
  const h = s.historie[k];
  const vorher = s.historie[k - 1];
  const ende = endeImProtokoll(protokoll, h.beendetAm);
  const beginn = vorher ? endeImProtokoll(protokoll, vorher.beendetAm, ende) : -1;
  if (ende < 0 || (vorher && beginn < 0)) return null;
  const zeilen = protokoll.slice(beginn + 1, ende).filter((p) => p.stepId === s.id && !ZURUECKGESETZT_ZEILE.test(p.text));
  const gueltig = zeilen.slice(zeilen.map((p) => KORREKTUR_ZEILE.test(p.text)).lastIndexOf(true) + 1);
  const abschluesse = gueltig.filter((p) => ABSCHLUSS_ZEILE.test(p.text));
  if (abschluesse.length === 0) return undefined;
  const ist = gueltig.map((p) => (ABSCHLUSS_ZEILE.exec(p.text) ?? IST_ZEILE.exec(p.text))?.[1]).filter(Boolean).pop();
  return abschluesse.length === 1 && ist === formatDate(h.ist) ? abschluesse[0].zeitpunkt : null;
}

/**
 * Wann der `k`-te frühere Durchlauf eines Schritts erledigt wurde – laut
 * Änderungsprotokoll, denn die Historie hält den Zeitpunkt nicht fest. Löste der
 * Abschluss selbst den Rücksprung aus, hat er keine eigene Zeile: Dann beginnt
 * die des Rücksprungs (am Zielschritt) mit ihm – Name, Ergebnis und Ist müssen
 * passen, und kein gleichnamiger Schritt darf ebenso gemeint sein können. Null,
 * wenn das Protokoll es nicht eindeutig sagt – geraten wird nicht.
 */
function erfasstLautProtokoll(run: PlanRun, s: RunStep, k: number): string | null {
  const eigener = eigenerAbschluss(run, s, k);
  if (eigener !== undefined) return eigener;
  const h = s.historie[k];
  const protokoll = run.protokoll ?? [];
  const zeile = protokoll[endeImProtokoll(protokoll, h.beendetAm)];
  const anfang = `„${h.name}“ ${h.status === 'uebersprungen' ? 'übersprungen' : 'erledigt'} (Ist ${formatDate(h.ist)}`;
  if (!zeile?.text.startsWith(anfang)) return null;
  const gemeint = run.steps.flatMap((x) =>
    (x.historie ?? []).filter(
      (y, i) =>
        y.beendetAm === h.beendetAm &&
        y.name === h.name &&
        y.status === h.status &&
        y.ist === h.ist &&
        eigenerAbschluss(run, x, i) === undefined,
    ),
  );
  return gemeint.length === 1 ? zeile.zeitpunkt : null;
}

/** Ereignisse eines Laufs (ohne Zeitraum und Filter). */
function ereignisseDesLaufs(data: AppData, run: PlanRun): LaufEreignis[] {
  const liste: LaufEreignis[] = [];
  for (const s of run.steps) {
    // Frühere Durchläufe
    for (const [k, h] of (s.historie ?? []).entries()) {
      if ((h.status !== 'erledigt' && h.status !== 'uebersprungen') || !h.ist) continue;
      const nacharbeit = h.status === 'erledigt' && h.antwortNacharbeit;
      const antwort = s.antworten.find((x) => x.text === h.antwort);
      liste.push({
        datum: h.ist,
        zeitpunkt: h.ist,
        erfasst: h.ist,
        erfasstAm: erfasstLautProtokoll(run, s, k),
        art: nacharbeit ? 'nacharbeit' : 'erledigung',
        mahnung: false,
        schritt: h.name,
        text: ausfuehrungText(s, h, nacharbeit, zielName(run, antwort)),
        gleich: ausfuehrungText(s, { ...h, durchlauf: 1 }, false, ''),
        person: h.kontaktName,
      });
    }
    // Der laufende Durchlauf
    if (istErledigt(s) && s.istDatum) {
      const antwort = s.typ === 'entscheidung' ? massgeblicheAntwort(s) : undefined;
      const nacharbeit = s.status === 'erledigt' && Boolean(antwort?.nacharbeit);
      const ausfuehrung = {
        name: s.name,
        status: s.status,
        durchlauf: s.durchlauf ?? 1,
        antwort: antwort?.text ?? null,
        nachweisNummer: s.nachweisNummer,
        freigabeDatum: s.freigabeDatum,
      };
      liste.push({
        datum: s.istDatum,
        zeitpunkt: s.abschlussInfo?.zeitpunkt ?? s.istDatum,
        erfasst: s.abschlussInfo?.zeitpunkt ?? s.istDatum,
        erfasstAm: s.abschlussInfo?.zeitpunkt ?? null,
        art: nacharbeit ? 'nacharbeit' : 'erledigung',
        mahnung: false,
        schritt: s.name,
        text: ausfuehrungText(s, ausfuehrung, nacharbeit, zielName(run, antwort)),
        gleich: ausfuehrungText(s, { ...ausfuehrung, durchlauf: 1 }, false, ''),
        person: s.abschlussInfo?.kontaktName ?? kontaktName(data.contacts.find((c) => c.id === s.contactId)),
      });
    }
    // Vorbereitete E-Mails
    for (const e of s.erinnerungen ?? []) {
      const art = EMAIL_ART[e.anlass ?? 'allgemein'];
      liste.push({
        datum: tagVon(e.zeitpunkt),
        zeitpunkt: e.zeitpunkt,
        erfasst: e.zeitpunkt,
        art: 'email',
        mahnung: e.anlass === 'ueberfaellig',
        schritt: s.name,
        text: `${art} zu „${s.name}“${e.betreff.trim() ? ` – Betreff „${e.betreff.trim()}“` : ''}`,
        person: e.kontaktName || e.an,
      });
    }
  }
  // Terminänderungen und Start/Ende aus dem Änderungsprotokoll
  for (const p of run.protokoll ?? []) {
    const art =
      p.art ??
      (TERMIN_TEXTE.some((t) => p.text.startsWith(t)) || SCHRITT_ZEILE.test(p.text)
        ? 'termin'
        : PLANLAUF_TEXTE.some((t) => p.text.startsWith(t))
          ? 'planlauf'
          : null);
    if (!art) continue;
    liste.push({
      datum: tagVon(p.zeitpunkt),
      zeitpunkt: p.zeitpunkt,
      erfasst: p.zeitpunkt,
      art,
      mahnung: false,
      schritt: p.stepId ? (run.steps.find((s) => s.id === p.stepId)?.name ?? '') : '',
      text: protokollText(p),
      person: p.bearbeiter,
    });
  }
  return liste;
}

/** Reihenfolge der Chronik: älteste Ereignisse zuerst. */
const nachTag = (a: ChronikEreignis, b: ChronikEreignis) =>
  a.datum.localeCompare(b.datum) ||
  a.zeitpunkt.localeCompare(b.zeitpunkt) ||
  (a.doc?.nummer ?? '').localeCompare(b.doc?.nummer ?? '', 'de', { numeric: true });

function anzahlJeArt(ereignisse: ChronikEreignis[]): Record<ChronikArt, number> {
  const anzahl: Record<ChronikArt, number> = { erledigung: 0, nacharbeit: 0, email: 0, termin: 0, planlauf: 0 };
  for (const e of ereignisse) anzahl[e.art]++;
  return anzahl;
}

/**
 * Wo ein Ereignis steht, je Kennung. Dasselbe in einem anderen Lauf ist es nur,
 * wenn es auch zur selben Zeit erfasst wurde; ist die Zeit auf einer Seite nicht
 * bekannt (null), entscheidet die Kennung allein.
 */
class Fundstellen {
  private stellen = new Map<string, { lauf: ID; am: string | null }[]>();
  merken(k: string, lauf: ID, am: string | null): void {
    const bisher = this.stellen.get(k);
    if (bisher) bisher.push({ lauf, am });
    else this.stellen.set(k, [{ lauf, am }]);
  }
  inAnderemLauf(k: string, lauf: ID, am: string | null): boolean {
    return (this.stellen.get(k) ?? []).some((x) => x.lauf !== lauf && (x.am === null || am === null || x.am === am));
  }
}

/**
 * Eine Änderung am Projekt ist ein Ereignis, auch wenn sie im Protokoll jedes
 * laufenden Planlaufs steht: gleiche Zeilen desselben Speicherns einmal, statt
 * des Eintrags mit ihrer Zahl. Erst nach den Filtern – dann zählen nur deren
 * Planläufe; betrifft sie nur einen, bleibt dessen Eintrag stehen.
 */
function projektEinmal(ereignisse: ChronikEreignis[]): ChronikEreignis[] {
  const einmal = new Map<string | ChronikEreignis, ChronikEreignis>();
  for (const e of ereignisse) {
    const k = e.art === 'termin' && e.text.startsWith(PROJEKT_ZEILE) ? [e.zeitpunkt, e.text, e.person].join('\u0000') : e;
    const bisher = einmal.get(k);
    einmal.set(k, bisher ? { ...bisher, doc: undefined, paket: undefined, index: '', laeufe: (bisher.laeufe ?? 1) + 1 } : e);
  }
  return [...einmal.values()];
}

/** Die Chronik eines Projekts im Zeitraum, gefiltert, mit den Nachträgen zu früheren Zeiträumen; älteste Ereignisse zuerst. */
export function chronikBilden(data: AppData, project: Project, zeitraum: ChronikZeitraum, filter: ChronikFilter): Chronik {
  const imZeitraum: ChronikEreignis[] = [];
  const nachtraege: ChronikNachtrag[] = [];
  const gewerk = filter.gewerk.trim().toLowerCase();
  // Ereignisse aller Läufe des Projekts; übernommen ist, was bis zur Übernahme des Laufs vermerkt wurde …
  const laeufe = data.runs
    .filter((run) => run.projectId === project.id)
    .map((run) => {
      const seit = uebernahmeVermerk(run)?.zeitpunkt ?? null;
      const liste = ereignisseDesLaufs(data, run).map((e) => ({
        e,
        k: kennung(e),
        am: e.erfasstAm === undefined ? e.erfasst : e.erfasstAm,
        uebernommen: seit !== null && e.erfasst <= seit,
      }));
      return { run, liste, seit };
    });
  const amEintrag = (run: PlanRun, k: string) => `${run.documentId}\u0000${k}`;
  // … und was ein Neustart davon in den nächsten Lauf des Eintrags mitnahm – dort ohne Vermerk, aber vor seinem Start erfasst
  const mitgebracht = new Fundstellen();
  for (const { run, liste } of laeufe) for (const x of liste) if (x.uebernommen) mitgebracht.merken(amEintrag(run, x.k), run.id, x.am);
  for (const { run, liste, seit } of laeufe) {
    if (seit !== null) continue;
    const start = run.protokoll?.find((p) => p.text.startsWith(START_TEXT))?.zeitpunkt ?? null;
    for (const x of liste) {
      const eigenes = start !== null && x.am !== null && x.am >= start;
      x.uebernommen = !eigenes && mitgebracht.inAnderemLauf(amEintrag(run, x.k), run.id, x.am);
    }
  }
  // Übernommenes steht bei seiner Quelle (ohne Filter gesucht), gibt es sie nicht mehr, einmal beim ersten Lauf
  const quellen = new Fundstellen();
  for (const { run, liste } of laeufe) for (const x of liste) if (!x.uebernommen) quellen.merken(x.k, run.id, x.am);
  const gezeigt = new Fundstellen();
  const gesehen = new Fundstellen();
  for (const { run, liste } of laeufe) {
    const doc = data.documents.find((d) => d.id === run.documentId);
    const paket = paketVon(data, doc);
    if (filter.paketId === OHNE_PAKET ? paket : filter.paketId && paket?.id !== filter.paketId) continue;
    if (gewerk && (doc?.gewerk ?? '').trim().toLowerCase() !== gewerk) continue;
    for (const { e: ereignis, k, am, uebernommen } of liste) {
      const { erfasst: _erfasst, erfasstAm, gleich: _gleich, ...e } = ereignis;
      if (e.datum > zeitraum.bis || !filter.arten.includes(e.art)) continue;
      if (uebernommen) {
        if (quellen.inAnderemLauf(k, run.id, am) || gezeigt.inAnderemLauf(k, run.id, am)) continue;
        gezeigt.merken(k, run.id, am);
      }
      // Was ein Lauf von seinem Vorgänger am selben Eintrag übernahm, nur einmal – im selben Lauf zählt jedes Ereignis
      if (gesehen.inAnderemLauf(amEintrag(run, k), run.id, am)) continue;
      gesehen.merken(amEintrag(run, k), run.id, am);
      const eintrag: ChronikEreignis = { ...e, run, doc, paket, index: run.index || doc?.index || '' };
      if (e.datum >= zeitraum.von) {
        imZeitraum.push(eintrag);
        continue;
      }
      // Vor dem Zeitraum: nur, was erst im Zeitraum erfasst wurde
      const tag = erfasstAm ? tagVon(erfasstAm) : '';
      if (tag >= zeitraum.von && tag <= zeitraum.bis) nachtraege.push({ ...eintrag, erfasstAm: tag });
    }
  }
  const ereignisse = projektEinmal(imZeitraum).sort(nachTag);
  nachtraege.sort(nachTag);
  return { zeitraum, ereignisse, anzahl: anzahlJeArt(ereignisse), mahnungen: ereignisse.filter((e) => e.mahnung).length, nachtraege };
}

/** „12 Erledigungen, 2 Nachreichungen/Rücksprünge, 6 E-Mails (davon 3 Mahnungen), 4 Terminänderungen“. */
export function chronikSumme(c: Pick<Chronik, 'anzahl' | 'mahnungen'>): string {
  const n = (zahl: number, eins: string, mehr: string) => `${zahl} ${zahl === 1 ? eins : mehr}`;
  const teile = [
    c.anzahl.erledigung ? n(c.anzahl.erledigung, 'Erledigung', 'Erledigungen') : '',
    c.anzahl.nacharbeit ? n(c.anzahl.nacharbeit, 'Nachreichung/Rücksprung', 'Nachreichungen/Rücksprünge') : '',
    c.anzahl.email
      ? `${n(c.anzahl.email, 'E-Mail', 'E-Mails')}${c.mahnungen ? ` (davon ${n(c.mahnungen, 'Mahnung', 'Mahnungen')})` : ''}`
      : '',
    c.anzahl.termin ? n(c.anzahl.termin, 'Terminänderung', 'Terminänderungen') : '',
    c.anzahl.planlauf ? `${c.anzahl.planlauf}× Start bzw. Ende eines Planlaufs` : '',
  ].filter(Boolean);
  return teile.length > 0 ? teile.join(', ') : 'Nichts geschehen';
}

/** Die Nachträge in Worten wie die Chronik: „2 Erledigungen, 1 Nachreichung/Rücksprung“. */
export function nachtragSumme(c: Chronik): string {
  return chronikSumme({ anzahl: anzahlJeArt(c.nachtraege), mahnungen: 0 });
}

/** Zahl der Nachträge neben der Summe des Zeitraums – leer ohne Nachträge. */
function nachtragZahl(c: Chronik): string {
  const n = c.nachtraege.length;
  return n > 0 ? `dazu ${n} ${n === 1 ? 'Nachtrag' : 'Nachträge'} zu früheren Zeiträumen` : '';
}

/** Zeitraum in Worten: „02.12.2026 bis 08.12.2026“. */
export function zeitraumText(z: ChronikZeitraum): string {
  return `${formatDate(z.von)} bis ${formatDate(z.bis)}`;
}

/** Die gesetzten Filter in Worten – leer ohne Filter. */
function filterText(data: AppData, filter: ChronikFilter): string {
  const paket =
    filter.paketId === OHNE_PAKET
      ? 'ohne Planpaket'
      : filter.paketId
        ? `Planpaket ${data.documents.find((d) => d.id === filter.paketId)?.titel ?? ''}`
        : '';
  const arten =
    filter.arten.length === CHRONIK_ARTEN.length
      ? ''
      : CHRONIK_ARTEN.filter((a) => filter.arten.includes(a.id))
          .map((a) => a.label)
          .join(', ');
  return [paket, filter.gewerk ? `Gewerk ${filter.gewerk}` : '', arten].filter(Boolean).join(' · ');
}

/** Bezeichnung des Eintrags: Nummer, Index bzw. Ausgabe und Titel – bei einer Änderung am Projekt „9 Planläufe“. */
function eintragText(e: ChronikEreignis): string {
  if (e.laeufe) return `${e.laeufe} Planläufe`;
  const nr = [e.doc?.nummer, e.index ? `${INDEX_LABEL[e.doc?.kind ?? 'plan']} ${e.index}` : ''].filter(Boolean).join(' · ');
  return [nr, e.doc?.titel ?? e.run.name].filter(Boolean).join(' – ');
}

/** Überschrift der Nachträge in Excel und PDF. */
const NACHTRAEGE_TITEL = 'Nachträge zu früheren Zeiträumen';

/* ------------------------------ Excel ----------------------------- */

const EXCEL = {
  titel: { fett: true, groesse: 14, farbe: '24456E' },
  stand: { kursiv: true, groesse: 10 },
  kopf: { fett: true, farbe: 'FFFFFF', fuellung: '24456E', rahmen: true, zentriert: true },
  zeile: { rahmen: true },
  text: { rahmen: true, umbruch: true },
} satisfies Record<string, Stil>;

/** Spalten des Blatts „Chronik“; „Nachträge“ führt hinter dem Datum zusätzlich `ERFASST_SPALTE`. */
const SPALTEN: { titel: string; breite: number }[] = [
  { titel: 'Datum', breite: 12 },
  { titel: 'Art', breite: 12 },
  { titel: 'Planpaket', breite: 26 },
  { titel: 'Plancode', breite: 26 },
  { titel: 'Index/Ausgabe', breite: 17 },
  { titel: 'Titel', breite: 40 },
  { titel: 'Gewerk', breite: 11 },
  { titel: 'Schritt', breite: 32 },
  { titel: 'Was geschah', breite: 70 },
  { titel: 'Person', breite: 26 },
];
const ERFASST_SPALTE = { titel: 'Erfasst am', breite: 14 };
const NACHTRAEGE_BLATT = 'Nachträge';

const zelle = (wert: string | null | undefined, stil: Stil = EXCEL.zeile, datum = false): Zelle => ({ wert, stil, datum });

/** Ein Ereignis als Excel-Zeile (`SPALTEN`). */
const blattZeile = (e: ChronikEreignis): Zelle[] => [
  zelle(e.datum, EXCEL.zeile, true),
  zelle(e.mahnung ? 'Mahnung' : ART_KURZ[e.art]),
  zelle(e.laeufe ? '' : (e.paket?.titel ?? 'ohne Planpaket')),
  zelle(e.doc?.nummer),
  zelle(e.index),
  zelle(e.laeufe ? eintragText(e) : (e.doc?.titel ?? e.run.name)),
  zelle(e.doc?.gewerk),
  zelle(e.schritt),
  zelle(e.text, EXCEL.text),
  zelle(e.person),
];

/** Gemeinsames der beiden Blätter: Projekt in A1, `angaben` in A2 und A3, Kopfzeile in Zeile 5, darunter die Ereignisse. */
function ereignisBlatt(name: string, project: Project, angaben: [string, string], spalten: typeof SPALTEN, zeilen: Zelle[][]): Blatt {
  const letzte = spalte(spalten.length - 1);
  return {
    name,
    zeilen: [
      [{ wert: `Projekt: ${[project.nummer.trim(), project.name.trim()].filter(Boolean).join(' · ')}`, stil: EXCEL.titel }],
      ...angaben.map((wert) => [{ wert, stil: EXCEL.stand }]),
      [],
      spalten.map(({ titel }) => ({ wert: titel, stil: EXCEL.kopf })),
      ...zeilen,
    ],
    kopfzeileFett: false,
    spaltenbreiten: spalten.map((s) => s.breite),
    zusammenfassen: [`A1:${letzte}1`, `A2:${letzte}2`, `A3:${letzte}3`],
    ...blattMitFilter(5, spalten.length, 5 + zeilen.length),
  };
}

/**
 * Chronik als Excel-Blatt: in A1 das Projekt, in A2 Zeitraum und Stand, in A3
 * die Summen (und gesetzte Filter), darunter je Ereignis eine Zeile – das
 * Datum als echtes Excel-Datum. Nachträge zählt A3 getrennt und nennt ihr Blatt.
 */
export function chronikBlatt(data: AppData, project: Project, chronik: Chronik, filter: ChronikFilter): Blatt {
  const nachtraege = nachtragZahl(chronik);
  return ereignisBlatt(
    'Chronik',
    project,
    [
      `Chronik vom ${zeitraumText(chronik.zeitraum)} · Stand: ${formatDate(today())}`,
      [chronikSumme(chronik), nachtraege ? `${nachtraege} (Blatt „${NACHTRAEGE_BLATT}“)` : '', filterText(data, filter)]
        .filter(Boolean)
        .join(' · '),
    ],
    SPALTEN,
    chronik.ereignisse.map(blattZeile),
  );
}

/**
 * Nachträge zu früheren Zeiträumen als zweites Excel-Blatt, aufgebaut wie die
 * Chronik mit der Spalte „Erfasst am“ hinter dem Datum. Ein eigenes Blatt, kein
 * Abschnitt unter der Tabelle: Ein Excel-Blatt führt nur einen Filter und eine
 * feste Kopfzeile, und so zählt im Blatt „Chronik“ allein der Zeitraum.
 */
export function nachtraegeBlatt(data: AppData, project: Project, chronik: Chronik, filter: ChronikFilter): Blatt {
  const [datum, ...uebrige] = SPALTEN;
  return ereignisBlatt(
    NACHTRAEGE_BLATT,
    project,
    [
      `${NACHTRAEGE_TITEL} – vor dem ${formatDate(chronik.zeitraum.von)} geschehen, erfasst vom ${zeitraumText(chronik.zeitraum)} · Stand: ${formatDate(today())}`,
      [nachtragSumme(chronik), filterText(data, filter)].filter(Boolean).join(' · '),
    ],
    [datum, ERFASST_SPALTE, ...uebrige],
    chronik.nachtraege.map((n) => {
      const [tag, ...zellen] = blattZeile(n);
      return [tag, zelle(n.erfasstAm, EXCEL.zeile, true), ...zellen];
    }),
  );
}

/* ------------------------------- PDF ------------------------------ */

/** Zusätzliche Gestaltung der Chronik im Druck – zu EXPORT_STIL (domain/export.ts). */
export const CHRONIK_STIL = `
  tr.tag td { background: #f2f2f7; font-weight: 600; border-top: 1px solid rgba(0,0,0,.08); }
  td.was { min-width: 70mm; }
`;

const BADGE_TON: Record<ChronikArt, string> = {
  erledigung: 'green',
  nacharbeit: 'orange',
  email: 'blue',
  termin: 'gelb',
  planlauf: '',
};

/** Ereignisse als Tabelle: je Tag eine Zeile, darunter seine Ereignisse; Nachträge mit der Spalte „Erfasst am“. */
function ereignisTabelle(ereignisse: (ChronikEreignis & { erfasstAm?: ISODate })[], mitErfasst = false): string {
  let tag = '';
  const zeilen = ereignisse
    .map((e) => {
      const tagZeile =
        e.datum !== tag
          ? `<tr class="tag"><td colspan="${mitErfasst ? 6 : 5}">${html(wochentag(e.datum))}, ${formatDate(e.datum)}</td></tr>`
          : '';
      tag = e.datum;
      const ton = e.mahnung ? 'red' : BADGE_TON[e.art];
      return `${tagZeile}<tr>
        <td><span class="badge ${ton}">${html(e.mahnung ? 'Mahnung' : ART_KURZ[e.art])}</span></td>
        <td>${html(eintragText(e))}${e.paket ? `<div class="klein grau">${html(e.paket.titel)}</div>` : ''}</td>
        <td>${html(e.schritt || '–')}</td>
        <td class="was">${html(e.text)}</td>
        <td>${html(e.person || '–')}</td>${mitErfasst ? `<td>${formatDate(e.erfasstAm)}</td>` : ''}
      </tr>`;
    })
    .join('');
  return `<table class="liste"><thead><tr><th>Art</th><th>Eintrag</th><th>Schritt</th><th>Was geschah</th><th>Person</th>${
    mitErfasst ? `<th>${ERFASST_SPALTE.titel}</th>` : ''
  }</tr></thead><tbody>${zeilen}</tbody></table>`;
}

/**
 * Chronik als HTML für den Druckdialog (hell, wie Kurz- und Langfassung): je
 * Tag eine Zeile, darunter die Ereignisse mit Art, Eintrag, Schritt, was
 * geschah, und Person. Am Ende als eigener Abschnitt die Nachträge zu früheren
 * Zeiträumen mit dem Tag, an dem sie erfasst wurden; der Kopf zählt sie getrennt.
 */
export function chronikHtml(data: AppData, project: Project, chronik: Chronik, filter: ChronikFilter): string {
  const angaben = [chronikSumme(chronik), nachtragZahl(chronik), filterText(data, filter)].filter(Boolean).join(' · ');
  const kopf = `<div class="kopf">
    <h1>${html(project.nummer)} · ${html(project.name)}</h1>
    <div class="meta">Planläufe – Chronik vom ${html(zeitraumText(chronik.zeitraum))} · Stand: ${formatDate(today())}</div>
    <div class="meta">${html(angaben)}</div>
  </div>`;
  const tabelle = chronik.ereignisse.length
    ? ereignisTabelle(chronik.ereignisse)
    : '<p class="grau">Im Zeitraum ist in den Planläufen nichts geschehen.</p>';
  const mitNachtraegen = chronik.nachtraege.length > 0;
  const nachtraege = mitNachtraegen
    ? `<h2>${NACHTRAEGE_TITEL}</h2>
    <div class="meta">${html(nachtragSumme(chronik))} – vor dem ${formatDate(chronik.zeitraum.von)} geschehen, erst im Zeitraum erfasst</div>
    ${ereignisTabelle(chronik.nachtraege, true)}`
    : '';
  const fuss = `<p class="fuss">Erzeugt mit KaPlan am ${formatDate(today())}. Erledigungen und Nacharbeit stehen am Tag ihres Ist, E-Mails, Terminänderungen sowie Start und Ende von Planläufen am Tag der Erfassung. ${
    mitNachtraegen ? 'Nachträge sind in der Summe des Zeitraums nicht mitgezählt. ' : ''
  }Person: bei Erledigungen die beim Abschluss zuständige, bei E-Mails der Empfänger, sonst wer die Änderung vorgenommen hat.</p>`;
  return `${kopf}${tabelle}${nachtraege}${fuss}`;
}

/** Dateiname ohne Erweiterung. */
export function chronikDateiname(project: Project, zeitraum: ChronikZeitraum): string {
  const sauber = `${project.nummer}-${project.name}`.replace(/[^\wäöüÄÖÜß -]/g, '').trim().replace(/\s+/g, '-');
  return `Planlauf-Chronik-${sauber}-${zeitraum.von}-bis-${zeitraum.bis}`;
}

/** Alle Planpakete und Gewerke der Planläufe eines Projekts – für die Filter. */
export function chronikAuswahl(data: AppData, project: Project): { pakete: PlanDocument[]; gewerke: string[]; ohnePaket: boolean } {
  const pakete = new Map<ID, PlanDocument>();
  const gewerke = new Set<string>();
  let ohnePaket = false;
  for (const run of data.runs) {
    if (run.projectId !== project.id) continue;
    const doc = data.documents.find((d) => d.id === run.documentId);
    const paket = paketVon(data, doc);
    if (paket) pakete.set(paket.id, paket);
    else ohnePaket = true;
    if (doc?.gewerk?.trim()) gewerke.add(doc.gewerk.trim());
  }
  return {
    pakete: [...pakete.values()].sort((a, b) => a.titel.localeCompare(b.titel, 'de', { numeric: true })),
    gewerke: [...gewerke].sort((a, b) => a.localeCompare(b, 'de')),
    ohnePaket,
  };
}
