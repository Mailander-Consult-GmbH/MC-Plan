/**
 * Excel-Import der Planliste (`pages/projekt/PlaeneImport.tsx`): die Art einer
 * Zeile, der Abgleich einer Zeile mit dem Bestand, was die neuen Einträge der
 * gewählten Zeilen voneinander und vom Bestand übernehmen (`importEinordnung`),
 * und die Prüfung der Besetzung. Reine Funktionen, ohne React.
 *
 * Abgleich (`zeileAbgleichen`): Eine Zeile meint einen vorhandenen Eintrag,
 * wenn er dieselbe Codierung trägt (`codierungSchluessel` – ohne Groß-/
 * Kleinschreibung, mehrfache Leerzeichen und „.pdf“); ein Planpaket wird an
 * Name oder Kurzzeichen erkannt, eine Zeile ohne Codierung am Titel. Steht der
 * Index am Ende der Codierung („ST-101_a“, in der nächsten Liste „ST-101_b“),
 * meint sie auch den Eintrag, der dort einen anderen trägt (`indexAmEnde`); die
 * Codierung geht dann als Änderung mit. Daraus ergibt sich ihr Stand:
 * - `neu` – kein solcher Eintrag: Er wird angelegt, sein Planlauf startet.
 * - `index` – der Eintrag hat einen aktuellen eigenen Planlauf, die Zeile nennt
 *   einen anderen Index bzw. eine andere Ausgabe: neuer Index, neuer Planlauf
 *   (`neuerIndexStarten`, mit dem Eingang Soll der Zeile). Ein Index, den ein
 *   früherer Planlauf des Eintrags trug, oder ein niedrigerer als der in
 *   KaPlan (`indexVergleich`) ist ein älterer Stand der Liste – er startet
 *   nichts, die Zeile ist nicht vorgewählt (`aelterStand`). Ein nur anders
 *   geschriebener Index („1“ statt „01“, „Index a“ statt „a“) ist kein neuer
 *   (`gleicherIndexStand`): Der Planlauf läuft weiter, und es bleibt bei der
 *   Schreibweise in KaPlan (`schreibweise`). „-“ oder „ohne“ zählt wie eine
 *   leere Zelle; „entfällt“ ist weder ein Index noch ein Datum (`entfaellt`,
 *   gelesen in PlaeneImport.tsx aus „Index“ und „Eingang Soll“).
 * - `aendern` – Titel, Gewerk, Planungsphase, Eingang Soll oder Datum der
 *   Ausgabe weichen ab (eine leere Zelle ändert nichts; das Gewerk zählt ohne
 *   Groß-/Kleinschreibung), ohne eigenen Lauf auch der Index; ebenso der erste
 *   Index eines Plans, der noch nicht eingegangen ist (`indexNachtragbar`) –
 *   er wird nachgetragen, der Planlauf läuft weiter; oder ein Eintrag
 *   mit eigenem Planlauf hatte noch keinen (`laufStarten`). Wurde sein Lauf
 *   ersatzlos abgebrochen und nennt die Zeile einen neuen Index, startet ein
 *   neuer Planlauf (`abgebrochenerLauf`; in der Vorschau abwählbar – dann
 *   gilt nur der Index).
 * - `gleich` – nichts davon: Die Zeile wird nicht übernommen.
 *
 * Nennt die Datei eine Codierung mehrfach, gilt die Zeile mit dem höchsten
 * Index (`hoechsterIndex`); lassen sich die Indizes nicht vergleichen, die
 * erste. Eine Zeile mit „entfällt“ gilt nur, wenn es keine andere gibt
 * (`geltendeZeile`). Ebenso, wenn sie alle Stände eines Plans mit dem Index am
 * Ende der Codierung führt („_-“, „_a“, „_b“).
 *
 * Was die Datei **nicht** nennt: `nichtInDerDatei` findet die laufenden
 * Einträge, die in der Liste eines Büros fehlen. KaPlan nennt sie nur –
 * abgebrochen, gelöscht oder vorgewählt wird nichts. Nennt die Datei kein
 * Gewerk, kann sie es trotzdem verraten: `gewerkDerDatei` ist das gemeinsame
 * Gewerk der Einträge, die sie schon in KaPlan trifft.
 *
 * Zwischenüberschriften, Summen- und Fußzeilen einer Planerliste erkennt
 * `auffaelligWenigAngaben` an der Zahl ihrer gefüllten Zellen – in zwei
 * Stufen: Die Vorschau wählt eine Zeile der Stufe `keinPlan` nicht vor (sie
 * bleibt wählbar); eine Zeile, die genau Plancodierung und Titel nennt
 * (`nurNummerUndTitel`), ist der Form nach ein Plan – sie bleibt vorgewählt
 * und trägt nur einen Hinweis.
 */
import { codierungGeprueft, codierungSchluessel, codierungsGruppen } from './plancodierung';
import {
  INDEX_LABEL,
  NUMMER_LABEL,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  verzeichnisGebuendelt,
  type Contact,
  type DocumentKind,
  type ID,
  type PlanDocument,
  type PlanRun,
  type Role,
} from './types';
import {
  belegtEintrag,
  ersatzlosAbgebrochenerLauf,
  ersterSchrittOffen,
  gleichesGewerk,
  kontaktFuerRolleUndGewerk,
  verzeichnislaufStand,
} from './engine';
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

/** Wort vor dem eigentlichen Index: „Index a“, „Ind.: 3“, „Rev. B“, „RevA“, „Ausgabe Nr. 1“. */
const INDEX_WORT =
  /^(?:index|ind|idx|ausgabe|ausg|revision|rev)(?:[\s.:]+|[-_](?=[a-z\d])|(?=\d|[a-z]$))(?:nr[\s.]*(?=\d))?/i;

/** Angaben, die „ohne Index“ heißen. */
const OHNE_INDEX = /^(?:[-–—/.]+|(?:ohne|keine?)(?: (?:index|ausgabe))?|k\. ?a\.?)$/i;

/**
 * Was ein Index bzw. eine Ausgabe meint, ohne Zutaten der Schreibweise – nur zum Vergleichen, angezeigt und
 * gespeichert wird der Index, wie er geschrieben ist: ohne das Wort davor („Rev. a“ wie „a“; bleibt nichts
 * übrig, gilt das Wort; ebenso „1. Ausgabe“ wie „1“), ohne Klammer („a)“, „[a]“) und Punkt am Ende („1.“), ohne
 * führende Nullen („01“ wie „1“, „P02“ wie „P2“; nicht hinter Punkt oder Komma: „1.05“ bleibt), ohne Leerzeichen
 * zwischen Zahl und Buchstabe („P 2“, „1 a“ – nur vor einem einzelnen Buchstaben am Ende, „2 neu“ bleibt), mit
 * Punkt statt Komma und ohne „.0“ („1,0“ aus einer CSV-Datei wie die Zahl 1 derselben Excel-Liste). „-“, „ohne“
 * und „k. A.“ sind leer.
 */
export function indexKern(wert: string): string {
  const text = wert.replace(/\s+/g, ' ').trim();
  const kern = (text.replace(INDEX_WORT, '') || text)
    .replace(/^(\d+)\. ?(?:index|ausgabe|revision)$/i, '$1')
    .replace(/^[([]?([^()[\]]+?) ?[)\]]$/, '$1')
    .replace(/([a-z\d])\.$/i, '$1')
    .replace(/([a-z]) (?=\d)/gi, '$1')
    .replace(/(\d) (?=[a-z]$)/i, '$1')
    .replace(/(^|[^\d.,])0+(?=\d)/g, '$1')
    .replace(/(\d),(?=\d)/g, '$1.')
    .replace(/^(\d+)\.0+$/, '$1');
  return OHNE_INDEX.test(kern) ? '' : kern;
}

/**
 * Nennen zwei Angaben denselben Index, nur anders geschrieben? `sicher` – gleich bis auf Zutaten der
 * Schreibweise (`indexKern`: „01“ und „1“); `vermutlich` – nur groß oder klein geschrieben („a“ und „A“), oder
 * beides heißt erster Stand („0“ und ohne Index); `null` – ein anderer Index.
 */
export function gleicherIndexStand(a: string, b: string): 'sicher' | 'vermutlich' | null {
  const x = indexKern(a);
  const y = indexKern(b);
  if (x === y) return 'sicher';
  const fraglich = x.toLowerCase() === y.toLowerCase() || [x, y].every((k) => k === '' || k === '0');
  // Die einzige Stelle, an der das entschieden ist: Soll „A“ nach „a“ (und „0“ nach „ohne“) ein neuer Index
  // sein, liefert diese Zeile immer null – Import, Rückfrage im Eintragsdialog und älterer Stand folgen ihr
  return fraglich ? 'vermutlich' : null;
}

/**
 * Steht in der Spalte „Index“ oder „Eingang Soll“ statt eines Index bzw. Datums, dass der Plan entfällt – auch in
 * Klammern oder mit Satzzeichen („(entfällt)“, „entfällt!“)? Nur die ganze Zelle zählt – was in Bemerkung und Titel
 * steht („Maßstab entfällt“), wertet KaPlan nicht aus.
 */
export function entfaellt(wert: string): boolean {
  const wort = wert.replace(/^[\s([]+|[\s.!)\]]+$/g, '');
  return /^(?:entfällt|entfaellt|entfallen|gestrichen|storniert|zurückgezogen|zurueckgezogen)$/i.test(wort);
}

/**
 * Vergleicht zwei Indizes bzw. Ausgaben nach dem, was sie meinen (`indexKern`):
 * Buchstaben alphabetisch (ohne Groß-/Kleinschreibung; ein längerer folgt auf
 * einen kürzeren – „AA“ nach „Z“), Zahlen nach ihrer Größe („03“ wie „3“, „10“
 * nach „9“). Gleiche Angaben sind gleich. Negativ, wenn `a` vor `b` liegt,
 * positiv danach, 0 bei gleichem Stand; null, wenn sich beide nicht vergleichen
 * lassen (Buchstabe gegen Zahl, gemischte oder leere Angaben).
 */
export function indexVergleich(a: string, b: string): number | null {
  const x = indexKern(a).toLowerCase();
  const y = indexKern(b).toLowerCase();
  if (x === y) return 0;
  if (/^[a-z]+$/.test(x) && /^[a-z]+$/.test(y)) return x.length - y.length || (x < y ? -1 : 1);
  if (/^\d+$/.test(x) && /^\d+$/.test(y)) return Math.sign(Number(x) - Number(y));
  return null;
}

/**
 * Stelle des höchsten Index in einer Liste (siehe `indexVergleich`; bei
 * gleichem Stand der erste) – null, wenn sich zwei der Indizes nicht
 * vergleichen lassen.
 */
export function hoechsterIndex(indizes: readonly string[]): number | null {
  let hoechster = 0;
  for (let i = 1; i < indizes.length; i++) {
    for (let j = 0; j < i; j++) if (indexVergleich(indizes[i], indizes[j]) === null) return null;
    if ((indexVergleich(indizes[i], indizes[hoechster]) ?? 0) > 0) hoechster = i;
  }
  return hoechster;
}

/**
 * Die geltende von mehreren Zeilen der Datei mit derselben Codierung: die mit dem höchsten Index, lassen sich die
 * Indizes nicht vergleichen, die erste (`nachIndex` falsch).
 *
 * Eine Zeile, die den Plan entfallen nennt, tritt hinter jede andere zurück: „entfallen“ ist kein Index, der
 * höher oder niedriger sein könnte, und in ihr steht nichts, was zu übernehmen wäre. Meist ist sie der abgelöste
 * Stand („a entfallen“, darunter „b“). Ist doch der Plan gemeint, sagt es der Hinweis an beiden Zeilen – ein
 * übergangener neuer Index wöge schwerer als ein Planlauf, den man noch abbrechen kann.
 *
 * `amEnde`: Die Zeilen nennen denselben Plan mit verschiedenen Indizes am Ende der Codierung (`indexAmEnde`) – „…_-“
 * ist dann der erste Stand und liegt unter jedem Index. Sonst sagt eine Zeile ohne Index nichts über den Stand.
 */
export function geltendeZeile(
  zeilen: readonly { index: string; entfaellt: boolean }[],
  amEnde = false,
): { stelle: number; nachIndex: boolean } {
  const alle = zeilen.map((z, stelle) => ({ ...z, stelle }));
  const ohneEntfallene = alle.filter((z) => !z.entfaellt);
  const mitIndex = amEnde ? ohneEntfallene.filter((z) => indexKern(z.index)) : [];
  const inFrage = [mitIndex, ohneEntfallene, alle].find((l) => l.length > 0)!;
  const hoechster = hoechsterIndex(inFrage.map((z) => z.index));
  return { stelle: inFrage[hoechster ?? 0].stelle, nachIndex: hoechster !== null };
}

/** Was die Erkennung auffällig leerer Zeilen von einer Zeile der Datei braucht. */
export interface ZeilenUmfang {
  /** Gefüllte Zellen der Zeile – alle Spalten der Datei, auch die keinem Feld zugeordneten. */
  angaben: number;
  /** Die Spalte „Art“ nennt eine bekannte Art (Plan, Planpaket, Planverzeichnis). */
  artGenannt: boolean;
  /** Die Zellen der Spalten „Plancodierung / Name“ und „Titel“ sind beide gefüllt. */
  nummerUndTitel: boolean;
}

/**
 * Wie eine Zeile mit auffällig wenig Angaben einzuordnen ist:
 * - `keinPlan` – vermutlich eine Zwischenüberschrift, Summen- oder Fußzeile.
 *   Die Vorschau wählt sie nicht vor.
 * - `nurNummerUndTitel` – sie nennt genau Plancodierung und Titel, ist der Form
 *   nach also ein Plan (etwa ein angekündigter). Die Vorschau lässt sie
 *   vorgewählt und gibt nur einen Hinweis: Ein still fehlender Plan wiegt
 *   schwerer als eine angelegte Summenzeile.
 */
export type WenigAngaben = 'keinPlan' | 'nurNummerUndTitel';

/**
 * Zeilen mit auffällig wenig Angaben – je Zeile der Datei (ohne die Zeilen, die
 * weder Codierung noch Titel haben) ihre Stufe (`WenigAngaben`) oder `null`,
 * wenn sie nicht auffällt.
 *
 * Gezählt werden die gefüllten Zellen der Zeile; verglichen wird mit dem, was
 * die Datei sonst führt – was als Text in der Zelle steht, zählt nicht (geraten
 * wird nicht, und gegen ein Schema geprüft wird eine Codierung nicht):
 * - Eine Zeile mit **einer** Angabe fällt auf, wenn mindestens die Hälfte der
 *   Zeilen mehr als eine hat. Eine Liste, die nur Titel führt (oder fast nur),
 *   hat also keine auffällige Zeile. Stufe `keinPlan` – auch eine einzelne
 *   Codierung ohne Titel: Sie ist von einer Überschrift in der Spalte der
 *   Plan-Nr. nicht zu unterscheiden.
 * - Eine Zeile mit **zwei** Angaben fällt auf, wenn dazu von den Zeilen mit
 *   mehr als einer Angabe mindestens die Hälfte vier oder mehr hat – zwei sind
 *   dann höchstens halb so viele wie üblich; in einer Liste mit zwei oder drei
 *   Spalten fällt eine solche Zeile nicht auf. Sind die zwei Angaben genau
 *   Plancodierung und Titel, ist die Stufe `nurNummerUndTitel` (das trifft den
 *   angekündigten Plan wie „Summe · 3 Pläne“ in diesen beiden Spalten), bei
 *   jeder anderen Kombination `keinPlan`.
 * Ab drei Angaben fällt keine Zeile auf, ebenso keine, deren Spalte „Art“ eine
 * bekannte Art nennt – sie ist ausdrücklich ein Eintrag (ein Planpaket hat von
 * sich aus kaum Angaben).
 */
export function auffaelligWenigAngaben(zeilen: readonly ZeilenUmfang[]): (WenigAngaben | null)[] {
  const eine = zeilen.filter((z) => z.angaben <= 1).length;
  const mehr = zeilen.filter((z) => z.angaben > 1);
  const eineFaelltAuf = eine <= mehr.length;
  const voll = mehr.filter((z) => z.angaben >= 4).length;
  const zweiFallenAuf = eineFaelltAuf && voll >= mehr.length - voll;
  return zeilen.map((z) => {
    if (z.artGenannt) return null;
    if (z.angaben <= 1) return eineFaelltAuf ? 'keinPlan' : null;
    if (z.angaben !== 2 || !zweiFallenAuf) return null;
    return z.nummerUndTitel ? 'nurNummerUndTitel' : 'keinPlan';
  });
}

/** Stand einer Zeile gegenüber dem Bestand (siehe Kopf der Datei). */
export type ImportStand = 'neu' | 'aendern' | 'index' | 'gleich';

/** Felder, die eine Zeile an einem vorhandenen Eintrag ändern kann. */
export type ImportFeld = 'nummer' | 'titel' | 'gewerk' | 'planungsphase' | 'eingangSoll' | 'datum' | 'index';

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
  /** Bei `aendern`: Der Index ist der erste des Eintrags (`indexNachtragbar`) – er geht auch in den laufenden Planlauf (`eintragBerichtigen`). */
  indexNachtrag?: boolean;
  /** Ein Eintrag mit eigenem Planlauf, der noch keinen hatte: Der Lauf startet. */
  laufStarten: boolean;
  /**
   * Die Zeile nennt einen Index, den ein früherer Planlauf des Eintrags trug, oder einen niedrigeren
   * als KaPlan – ein älterer Stand der Liste.
   */
  aelterStand: boolean;
  /**
   * Die Zeile nennt den Index des Eintrags nur anders geschrieben (`gleicherIndexStand`) – kein neuer Index,
   * keine Änderung: Es bleibt bei der Schreibweise in KaPlan, die Planlauf, E-Mails und abgelegte PDF nennen.
   */
  schreibweise?: 'sicher' | 'vermutlich';
  /**
   * Bei `aendern`: Der Planlauf des Eintrags wurde ersatzlos abgebrochen, die Zeile nennt einen neuen
   * Index – mit ihm startet ein neuer Planlauf (in der Vorschau abwählbar, dann gilt nur der Index).
   */
  abgebrochenerLauf?: PlanRun;
  /** Hinweise aus dem Abgleich (älterer Index, andere Art). */
  hinweise: string[];
}

const gleicherText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const aelterText = (label: string, neu: string, alt: string) =>
  `${label} ${neu} ist niedriger als ${label} ${alt} – ein älterer Stand der Liste`;

/**
 * Der vorhandene Eintrag des Projekts, den eine Zeile meint: ein Planpaket an
 * Name oder Kurzzeichen, ein Plan bzw. Planverzeichnis an der Codierung
 * (derselben Art zuerst; tragen mehrere die Codierung, der genauso
 * geschriebene), ohne Codierung am Titel eines Eintrags ohne Codierung.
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
  const derArt = treffer.filter((d) => d.kind === zeile.kind);
  return derArt.find((d) => d.nummer.trim() === zeile.nummer.trim()) ?? derArt[0] ?? treffer[0];
}

/* ------------------------------------------------------------------ */
/* Index am Ende der Plancodierung                                     */
/* ------------------------------------------------------------------ */

/** Eine Codierung, die auf einen Index endet: was davor steht, samt Trenner („st-101_“), und der Index selbst. */
interface IndexEnde {
  stamm: string;
  ende: string;
}

/** Trennt das letzte Stück einer Codierung ab – hinter „-“, „_“, „.“ oder Leerzeichen; „…_0001_-“ endet auf „-“. */
function letztesStueck(nummer: string): IndexEnde | null {
  const teile = /^(.*[^-_. ][-_. ])([^-_. ]+|-)$/.exec(codierungSchluessel(nummer));
  return teile && { stamm: teile[1], ende: teile[2] };
}

/** Endet die Codierung auf einen der Indizes? Auch anders geschrieben („_01“ mit Index 1, „_A“ mit Index a). */
function indexEnde(nummer: string, indizes: readonly string[]): IndexEnde | null {
  const schluessel = codierungSchluessel(nummer);
  // Ein Index darf selbst einen Trenner enthalten („1.0“)
  for (const index of indizes) {
    const ende = index.trim().toLowerCase();
    const stamm = ende && schluessel.endsWith(ende) ? schluessel.slice(0, -ende.length) : '';
    if (/[^-_. ][-_. ]$/.test(stamm)) return { stamm, ende };
  }
  const teile = letztesStueck(nummer);
  return teile && indizes.some((i) => gleicherIndexStand(teile.ende, i.toLowerCase()) === 'sicher') ? teile : null;
}

/** Was der Form nach ein Index sein kann, wo keiner danebensteht, der es bestätigt. */
const KURZES_ENDE = /^(?:-|[a-z]{1,2}|\d{1,2})$/;

const istZahl = (ende: string) => /^\d+$/.test(ende);

/**
 * Nennt der Teil vor dem Index schon einen bestimmten Plan? Ohne Ziffer davor ist das Ende die laufende Nummer
 * („NK-01“); steht dort eine Zahl, muss unmittelbar davor eine zweite stehen („ST-101_01“, nicht „BW12-KIB-01“).
 */
const nenntPlan = ({ stamm, ende }: IndexEnde) => (istZahl(ende) ? /\d[^-_. ]*[-_. ]$/ : /\d/).test(stamm);

/** Ohne eigenen Titel: leer oder gleich der Codierung (so legt der Import einen Eintrag ohne Titel an). */
const ohneTitel = (e: Pick<PlanDocument, 'nummer' | 'titel'>) =>
  !e.titel.trim() || codierungSchluessel(e.titel) === codierungSchluessel(e.nummer);

/** Die Indizes aller Planläufe je Eintrag. */
function laufIndizes(runs: readonly PlanRun[]): (d: PlanDocument) => string[] {
  const je = new Map<ID, string[]>();
  for (const r of runs) {
    if (!r.documentId) continue;
    const bisher = je.get(r.documentId);
    if (bisher) bisher.push(r.index ?? '');
    else je.set(r.documentId, [r.index ?? '']);
  }
  return (d) => je.get(d.id) ?? [];
}

/** Auf diese Indizes kann die Codierung eines Eintrags enden: sein heutiger, ein früherer oder noch keiner („-“). */
const moeglicheIndizes = (d: PlanDocument, indizesVon: (d: PlanDocument) => string[]) => [d.index ?? '', '-', ...indizesVon(d)];

function gruppiert<K, T>(werte: Iterable<T>, schluessel: (w: T) => K): Map<K, T[]> {
  const gruppen = new Map<K, T[]>();
  for (const w of werte) {
    const k = schluessel(w);
    const gruppe = gruppen.get(k);
    if (gruppe) gruppe.push(w);
    else gruppen.set(k, [w]);
  }
  return gruppen;
}

/** Was der Index am Ende ihrer Codierung über eine Zeile sagt (siehe `indexAmEnde`). */
export interface ZeilenIndexEnde {
  /** Der vorhandene Eintrag, den die Zeile mit einem anderen Index am Ende der Codierung nennt. */
  eintrag?: PlanDocument;
  /** Nennt die Datei denselben Plan mit mehreren Indizes: gemeinsamer Schlüssel dieser Zeilen – eine gilt (`geltendeZeile`). */
  gruppe?: string;
  /** Vermutlich ein anderer Index eines vorhandenen Eintrags, aber nicht sicher: Die Zeile bleibt neu, mit diesem Hinweis. */
  hinweis?: string;
}

/**
 * Viele Büros führen den Index am Ende der Plancodierung mit („ST-101_a“, in der nächsten Liste „ST-101_b“), ebenso das
 * mitgelieferte Schema des Pflichtenhefts („…_0001_-“, dann „…_0001_a“). Genau verglichen wären das zwei Pläne. Je Zeile
 * der Datei: meint sie einen vorhandenen Eintrag mit anderem Index?
 *
 * Geraten wird nicht – es müssen alle vier Merkmale zutreffen, je Art (Pläne, Planverzeichnisse) für sich:
 * 1. In der ganzen Datei endet jede Codierung, neben der ein Index steht, auf einen Trenner und diesen Index.
 * 2. Die Codierung in KaPlan endet auf den Index des Eintrags, auf den eines seiner Planläufe oder auf „-“.
 * 3. Davor sind beide gleich und nennen schon einen bestimmten Plan (`nenntPlan`).
 * 4. Die Titel sind gleich, und kein zweiter Eintrag trägt dieselbe Codierung mit einem anderen Index. (Ein
 *    Planverzeichnis ohne Titel wird auch ohne erkannt – viele Listen nennen zu ihm nur die Codierung.)
 * Eine Zahl am Ende kann auch Blatt- oder laufende Nummer sein: Stehen in Datei oder KaPlan irgendwo zwei Zahlen zur
 * selben Codierung nebeneinander („NK-100_1“, „NK-100_2“), zählt keine als Index, ebenso nicht, wenn nur ein einziger
 * Plan der Datei eine trägt.
 *
 * Nennt die Datei einen Plan mit mehreren Indizes („_-“, „_a“, „_b“ – gleicher Titel, vergleichbar), gehören die Zeilen
 * zusammen (`gruppe`). Trifft nicht alles zu, bleibt jede Zeile, was sie nach ihrer Codierung ist; wo es trotzdem
 * naheliegt, nennt ein Hinweis den Eintrag und was dagegen spricht.
 *
 * Gesucht wird über gruppierte Codierungen, nicht je Zeile über alle Einträge.
 */
export function indexAmEnde(
  zeilen: readonly (Pick<ZeilenEintrag, 'kind' | 'nummer' | 'titel' | 'index'> & { entfaellt: boolean; beispiel: boolean })[],
  eintraege: readonly PlanDocument[],
  runs: readonly PlanRun[],
): ZeilenIndexEnde[] {
  const ergebnis: ZeilenIndexEnde[] = zeilen.map(() => ({}));
  const indizesVon = laufIndizes(runs);
  const genauVon = codierungsGruppen(eintraege);
  const zeilenMit = gruppiert(
    zeilen.flatMap((z, i) => (codierungGeprueft(z.kind) && !z.beispiel ? [i] : [])),
    (i) => codierungSchluessel(zeilen[i].nummer),
  );

  for (const kind of ['plan', 'verzeichnis'] as const) {
    const stellen = zeilen.flatMap((z, i) => (z.kind === kind && !z.beispiel && z.nummer.trim() ? [i] : []));
    /** Die Codierungen der Datei, die auf ihren Index enden. */
    const enden = new Map<number, IndexEnde>();
    let durchgehend = true;
    for (const i of stellen) {
      if (zeilen[i].entfaellt) continue;
      const ende = indexEnde(zeilen[i].nummer, [zeilen[i].index]);
      if (ende) enden.set(i, ende);
      else if (indexKern(zeilen[i].index)) durchgehend = false;
    }
    const jeStamm = gruppiert(
      [...enden.keys()].filter((i) => nenntPlan(enden.get(i)!)),
      (i) => enden.get(i)!.stamm,
    );
    if (jeStamm.size === 0) continue;
    // „ST-101_a entfällt“ neben „ST-101_b“: Den Index am Ende nennt hier nur die andere Zeile
    for (const i of stellen) {
      const teile = zeilen[i].entfaellt ? letztesStueck(zeilen[i].nummer) : null;
      if (teile) jeStamm.get(teile.stamm)?.push(i);
    }
    /** Was KaPlan zur selben Codierung führt – `amEintrag`: Das Ende ist sein Index, nicht nur der Form nach einer. */
    const inKaPlan = gruppiert(
      eintraege.flatMap((doc) => {
        if (doc.kind !== kind) return [];
        const amEintrag = indexEnde(doc.nummer, moeglicheIndizes(doc, indizesVon));
        const teile = amEintrag ?? letztesStueck(doc.nummer);
        return teile && nenntPlan(teile) && (amEintrag || KURZES_ENDE.test(teile.ende))
          ? [{ doc, amEintrag: amEintrag !== null, ...teile }]
          : [];
      }),
      (e) => e.stamm,
    );

    const zahlen = (enden: readonly (string | undefined)[]) => new Set(enden.flatMap((e) => (e && istZahl(e) ? [Number(e)] : []))).size;
    const zahlenJeStamm = [...jeStamm.values()].map((l) => zahlen(l.map((i) => enden.get(i)?.ende)));
    const zahlGilt =
      zahlenJeStamm.every((n) => n <= 1) &&
      [...inKaPlan.values()].every((l) => zahlen(l.map((e) => e.ende)) <= 1) &&
      (kind === 'verzeichnis' || zahlenJeStamm.filter((n) => n > 0).length >= 2);

    for (const [stamm, gruppe] of jeStamm) {
      const gleiche = inKaPlan.get(stamm) ?? [];
      const passende = gleiche.flatMap((e) => (e.amEintrag ? [e.doc] : []));
      const mehrere = gleiche.length > 1;
      const doc = mehrere ? undefined : passende[0];
      const codierungen = new Set(gruppe.map((i) => codierungSchluessel(zeilen[i].nummer)));
      const gleicherTitel = (a: Pick<PlanDocument, 'nummer' | 'titel'>, b: Pick<PlanDocument, 'nummer' | 'titel'>) =>
        ohneTitel(a) || ohneTitel(b)
          ? kind === 'verzeichnis' && codierungen.size === 1 && ohneTitel(a) && ohneTitel(b)
          : gleicherText(a.titel, b.titel);
      const zahl = gruppe.some((i) => istZahl(enden.get(i)?.ende ?? ''));
      const erste = zeilen[gruppe[0]];
      const sicher =
        durchgehend &&
        (!zahl || zahlGilt) &&
        !mehrere &&
        gruppe.every((i) => gleicherTitel(zeilen[i], doc ?? erste)) &&
        hoechsterIndex(gruppe.flatMap((i) => (indexKern(zeilen[i].index) && !zeilen[i].entfaellt ? [zeilen[i].index] : []))) !== null &&
        // Keine Zeile der Gruppe trägt die Codierung eines anderen Eintrags, keine andere Zeile die dieses Eintrags
        gruppe.every((i) => genauVon(zeilen[i]).every((d) => d === doc)) &&
        (!doc || (zeilenMit.get(codierungSchluessel(doc.nummer)) ?? []).every((i) => gruppe.includes(i)));
      if (sicher) {
        for (const i of gruppe) ergebnis[i] = { eintrag: doc, gruppe: codierungen.size > 1 ? `${kind}:${stamm}` : undefined };
        continue;
      }
      if (passende.length === 0) continue;
      for (const i of gruppe) {
        if (!enden.has(i) || genauVon(zeilen[i]).length > 0) continue;
        const mitTitel = passende.filter((d) => gleicherTitel(zeilen[i], d));
        const inFrage = mitTitel.length > 0 ? mitTitel : passende;
        // Steht der Plan schon mehrfach in KaPlan, nennt der Hinweis den höchsten Stand
        const vermutet = inFrage[geltendeZeile(inFrage.map((d) => ({ index: d.index, entfaellt: false })), true).stelle];
        const grund = dagegen({
          kind,
          ohneTitel: ohneTitel(zeilen[i]),
          gleicherTitel: mitTitel.length > 0,
          durchgehend,
          zahl,
          zahlGilt,
          zahlenInDatei: zahlenJeStamm.some((n) => n > 1),
          mehrere,
          genannt: zeilenMit.has(codierungSchluessel(vermutet.nummer)),
        });
        if (!grund) continue;
        const frueher = !indexKern(zeilen[i].index) || (indexVergleich(zeilen[i].index, vermutet.index ?? '') ?? 0) < 0;
        const was = kind === 'verzeichnis' ? (frueher ? 'eine frühere Ausgabe' : 'die neue Ausgabe') : frueher ? 'ein früherer Index' : 'der neue Index';
        ergebnis[i] = { hinweis: `Vermutlich ${was} von ${vermutet.nummer.trim()} – ${grund}` };
      }
    }
  }
  return ergebnis;
}

/**
 * Was dagegen spricht, eine Zeile für einen anderen Index des vermuteten Eintrags zu halten (`indexAmEnde`) – leer, wenn
 * auch der Hinweis geraten wäre: Nennt die Datei den Eintrag selbst, mit anderem Titel oder ohne durchgehenden Index am
 * Ende, sind es zwei Pläne; ebenso, wenn sie Zahlen zur selben Codierung nebeneinander führt.
 */
function dagegen(z: {
  kind: DocumentKind;
  ohneTitel: boolean;
  gleicherTitel: boolean;
  durchgehend: boolean;
  zahl: boolean;
  zahlGilt: boolean;
  zahlenInDatei: boolean;
  mehrere: boolean;
  genannt: boolean;
}): string {
  const verzeichnis = z.kind === 'verzeichnis';
  const zahlUnklar = z.zahl && !z.zahlGilt;
  if (z.zahl && z.zahlenInDatei) return '';
  if (!z.gleicherTitel) return !z.durchgehend || zahlUnklar || z.genannt ? '' : z.ohneTitel ? 'der Titel fehlt' : 'der Titel weicht ab';
  if (!z.durchgehend) {
    return z.zahl || z.genannt ? '' : `nicht jede Codierung der Liste endet auf ${verzeichnis ? 'ihre Ausgabe' : 'ihren Index'}`;
  }
  if (zahlUnklar) return z.genannt ? '' : 'die Zahl am Ende kann auch eine laufende Nummer sein';
  return z.mehrere ? 'mehrere Einträge passen' : `die Liste nennt mehrere ${verzeichnis ? 'Ausgaben' : 'Indizes'}`;
}

/**
 * Planverzeichnisse, die die Liste mit einer anderen Ausgabe am Ende der Codierung nennt („NK-PLV-001_02“, in KaPlan
 * „NK-PLV-001_01“) – je Name (`codierungSchluessel`) das vorhandene. Ohne das legte der Import zu den neuen Plänen ein
 * zweites an.
 *
 * Hat das Verzeichnis eine eigene Zeile, sagt es ihr Abgleich (`indexAmEnde`) – gleich, ob sie gewählt ist. Nennt es nur
 * die Spalte „Planverzeichnis“, müssen die Codierungen bis auf ein kurzes Ende gleich sein, es darf weder in der Liste
 * noch in KaPlan ein weiteres solches geben, und mindestens ein Plan, der den Namen nennt, muss in KaPlan schon in diesem
 * Verzeichnis stehen – „…-B“ kann auch ein zweites neben „…-A“ sein. Dazu belegt es der Eintrag, dessen Codierung auf
 * seine Ausgabe endet, oder (der Import hat ihn aus der Spalte angelegt, ohne Ausgabe) alle Pläne, die KaPlan schon
 * führt, und mindestens zwei – ein einzelner kann das Verzeichnis gewechselt haben. Eine Zahl braucht den Eintrag und
 * alle Pläne: „PLV-2026-02“ kann ein zweites Verzeichnis sein.
 */
export function verzeichnisseMitAndererAusgabe(
  zeilen: readonly ImportZeile[],
  eintraege: readonly PlanDocument[],
  runs: readonly PlanRun[],
): Map<string, PlanDocument> {
  const ergebnis = new Map<string, PlanDocument>();
  const eigeneZeilen = new Set<string>();
  for (const { eintrag, abgleich } of zeilen) {
    if (eintrag.kind !== 'verzeichnis') continue;
    const name = codierungSchluessel(eintrag.nummer);
    eigeneZeilen.add(name);
    if (name && abgleich.vorhanden?.kind === 'verzeichnis') ergebnis.set(name, abgleich.vorhanden);
  }
  const jeName = gruppiert(
    zeilen.filter((z) => z.parentNummer),
    (z) => codierungSchluessel(z.parentNummer),
  );
  if (jeName.size === 0) return ergebnis;
  const indizesVon = laufIndizes(runs);
  const jeStamm = (namen: Iterable<string>) =>
    gruppiert([...namen].flatMap((name) => {
      const teile = letztesStueck(name);
      return teile && nenntPlan(teile) ? [{ name, ...teile }] : [];
    }), (t) => t.stamm);
  const verzeichnisse = eintraege.filter((d) => d.kind === 'verzeichnis');
  const nachCodierung = gruppiert(verzeichnisse, (d) => codierungSchluessel(d.nummer));
  const vorhandene = jeStamm(nachCodierung.keys());
  for (const [stamm, namen] of jeStamm(new Set([...jeName.keys(), ...eigeneZeilen]))) {
    const gleiche = vorhandene.get(stamm) ?? [];
    const [genannt, da] = [namen[0], gleiche[0]];
    if (namen.length !== 1 || gleiche.length !== 1 || eigeneZeilen.has(genannt.name) || genannt.name === da.name) continue;
    const doc = nachCodierung.get(da.name)![0];
    if (!KURZES_ENDE.test(genannt.ende) || !KURZES_ENDE.test(da.ende)) continue;
    const amEintrag = indexEnde(doc.nummer, moeglicheIndizes(doc, indizesVon)) !== null;
    const plaene = jeName.get(genannt.name)!.flatMap((z) => (z.abgleich.vorhanden?.kind === 'plan' ? [z.abgleich.vorhanden] : []));
    if (!plaene.some((p) => p.parentId === doc.id)) continue;
    const alle = plaene.every((p) => p.parentId === doc.id);
    const zahl = istZahl(genannt.ende) || istZahl(da.ende);
    if (zahl ? amEintrag && alle : amEintrag || (alle && plaene.length > 1)) ergebnis.set(genannt.name, doc);
  }
  return ergebnis;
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

/**
 * Lässt sich der Index (die Ausgabe) eines Eintrags nachtragen? Er führt noch keinen, und im ersten Schritt seines
 * laufenden eigenen Planlaufs ist noch nichts eingegangen (`ersterSchrittOffen`). Der erste Index ist dann kein neuer
 * Stand, der den Planlauf ablöst, sondern die fehlende Angabe dazu: Er kommt ohne Rückfrage an Eintrag und Planlauf
 * (`eintragBerichtigen`), der mit Eingang Soll, Basisplan und Verzug weiterläuft. Dieselbe Regel gilt im
 * Planlisten-Import und für das Feld „Index“ im Eintragsdialog, nicht für „Neuer Index …“ – wer das wählt, will einen
 * neuen Planlauf. „-“ und „ohne“ sind auch in KaPlan kein Index (`indexKern`).
 */
export function indexNachtragbar(
  doc: PlanDocument,
  eintraege: readonly PlanDocument[],
  runs: readonly PlanRun[],
): boolean {
  if (indexKern(doc.index ?? '')) return false;
  const lauf = aktuellerEigenerLauf(doc, eintraege, runs);
  return lauf?.status === 'laufend' && ersterSchrittOffen(lauf);
}

/**
 * Gleicht eine Zeile mit dem Bestand ab (siehe Kopf der Datei). `amEnde`: der Eintrag, dessen Codierung auf einen
 * anderen Index endet als die der Zeile (`indexAmEnde`) – er gilt, wenn keiner genau ihre Codierung trägt, und
 * bekommt sie mit dem neuen Index. Ein älterer Stand der Liste ändert auch die Codierung nicht.
 */
export function zeileAbgleichen(
  zeile: ZeilenEintrag,
  eintraege: readonly PlanDocument[],
  runs: readonly PlanRun[],
  amEnde?: PlanDocument,
): ZeilenAbgleich {
  const genau = vorhandenerEintrag(zeile, eintraege);
  const doc = genau ?? amEnde;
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
  let indexNachtrag = false;
  let aelterStand = false;
  let schreibweise: ZeilenAbgleich['schreibweise'];
  const neuIndex = zeile.index.trim();
  const altIndex = (doc.index ?? '').trim();
  // „-“ oder „ohne“ sagt wie eine leere Zelle nichts über einen neuen Stand
  if (doc.kind !== 'paket' && indexKern(neuIndex) && neuIndex !== altIndex) {
    const label = INDEX_LABEL[doc.kind];
    const frueher = runs.find(
      (r) => r.documentId === doc.id && !istAktuellerLauf(r) && gleicherIndexStand(r.index ?? '', neuIndex) !== null,
    );
    schreibweise = gleicherIndexStand(neuIndex, altIndex) ?? undefined;
    if (schreibweise) {
      // Nur anders geschrieben: kein neuer Index, der Planlauf läuft weiter
    } else if (frueher) {
      aelterStand = true;
      const damals = (frueher.index ?? '').trim();
      hinweise.push(
        `${label} ${neuIndex} ist ein früherer Stand${damals === neuIndex ? '' : ` (in KaPlan ${damals || 'ohne'})`} – KaPlan führt ${label} ${altIndex || 'ohne'}`,
      );
    } else if ((indexVergleich(neuIndex, altIndex) ?? 0) < 0) {
      // Niedriger als in KaPlan: eine ältere Liste – nicht vorgewählt, der Index bleibt
      aelterStand = true;
      hinweise.push(aelterText(label, neuIndex, altIndex));
    } else {
      indexNachtrag = indexNachtragbar(doc, eintraege, runs);
      if (!indexNachtrag) indexLauf = aktuellerEigenerLauf(doc, eintraege, runs);
      if (!indexLauf) aenderungen.push({ feld: 'index', label, alt: altIndex || 'ohne', neu: neuIndex });
    }
  } else if (!genau && !indexKern(neuIndex) && indexKern(altIndex)) {
    // „…_-“ an einem Plan, der schon einen Index trägt
    aelterStand = true;
    hinweise.push(aelterText(INDEX_LABEL[doc.kind], neuIndex || '-', altIndex));
  }
  if (!genau && !aelterStand && !schreibweise) {
    const nummer = zeile.nummer.trim();
    aenderungen.unshift({ feld: 'nummer', label: NUMMER_LABEL[doc.kind], alt: doc.nummer.trim(), neu: nummer });
    // Ein Eintrag ohne eigenen Titel heißt wie seine Codierung
    if (!zeile.titel.trim()) aenderungen.push({ feld: 'titel', label: 'Titel', alt: doc.titel.trim() || '–', neu: nummer });
  }

  const eigeneLaeufe = runs.filter((r) => r.documentId === doc.id);
  const mitEigenemLauf = !indexLauf && hatEigenenPlanlauf(doc, [...eintraege]);
  const laufStarten = mitEigenemLauf && !eigeneLaeufe.some(belegtEintrag);
  // Ersatzlos abgebrochen (belegt den Eintrag, ist aber nicht aktuell) und ein neuer Index: neuer Planlauf –
  // dieselbe Regel wie im Eintragsdialog
  const abgebrochenerLauf =
    mitEigenemLauf && aenderungen.some((a) => a.feld === 'index') ? ersatzlosAbgebrochenerLauf(doc.id, runs) : undefined;

  const stand: ImportStand = indexLauf ? 'index' : aenderungen.length > 0 || laufStarten ? 'aendern' : 'gleich';
  return {
    stand,
    vorhanden: doc,
    aenderungen,
    indexLauf,
    indexNachtrag,
    laufStarten,
    aelterStand,
    schreibweise,
    abgebrochenerLauf,
    hinweise,
  };
}

/**
 * Die Anfänge einer Codierung, vom feinsten zum gröbsten: bis vor die letzte Zahl, danach je Trenner („-“, „_“, „.“,
 * Leerzeichen) ein Stück kürzer, nie leer gekürzt – „NK-KIB-BW12-003“ → „nk-kib-bw12-“, „nk-kib-“, „nk-“.
 */
export function codierungsAnfaenge(nummer: string): string[] {
  const anfaenge = [codierungSchluessel(nummer).replace(/\d+\D*$/, '')];
  for (;;) {
    const letzter = anfaenge[anfaenge.length - 1];
    const kuerzer = letzter.replace(/[^-_. ]+[-_. ]*$/, '');
    if (!kuerzer || kuerzer === letzter) return anfaenge;
    anfaenge.push(kuerzer);
  }
}

/** So viele Einträge muss die Datei je fehlendem nennen: aus derselben Reihe … */
const GENANNT_JE_REIHE = 2;
/** … und unter einem kürzeren Anfang der Codierung – je nachdem, ob sie aus einer engeren Gruppe schon etwas nennt. */
const GENANNT_JE_ANFANG = { engereGenannt: 6, sonst: 8 };

/**
 * Laufende Einträge des Projekts, die in der Datei fehlen, obwohl sie zu ihr gehören – in der Reihenfolge der
 * Planliste. Meist ist eine Datei nur die Liste eines Büros oder Bauwerks; „alle Pläne des Projekts“ oder „dasselbe
 * Gewerk“ nennten dann Hunderte zu Unrecht.
 *
 * Die Regel: Ein Eintrag gehört zur Datei, wenn sie aus seiner Reihe – gleicher Anfang der Codierung bis vor die
 * letzte Zahl, gleiches Gewerk – mindestens doppelt so viele Einträge nennt, wie dort fehlen. Hat seine Reihe dafür
 * zu wenige (in „…_BD_BWP_0001“ stehen Bauwerk und Planart vor der Nummer), genügt ein kürzerer Anfang
 * (`codierungsAnfaenge`), unter dem die Datei mindestens achtmal so viele nennt – oder sechsmal so viele, wenn sie aus
 * einer engeren Gruppe des Eintrags, etwa seinem Bauwerk, schon etwas nennt. Ein kürzerer Anfang zählt nur, wenn die
 * Datei darunter aus mindestens zwei Zweigen (nächstlängeren Anfängen) etwas nennt: Nennt sie nur aus einem, ist sie
 * eher die Liste eines Büros, und die übrigen Zweige gehören anderen.
 *
 * Was die Grenzen leisten, gemessen an gebauten Listen: Ab etwa vier Bauwerken nennt KaPlan fast jeden gestrichenen
 * Plan, bei zweien mit dem mitgelieferten Codierungsschema nur gut die Hälfte; steht hinter der laufenden Nummer noch
 * eine Zahl („…-003_LP5“), entgehen deutlich mehr. Lässt die Datei ein ganzes Bauwerk aus, nennt KaPlan dessen Pläne
 * mit – je mehr Bauwerke, desto öfter, bei zehn meistens –, bei einer Teillieferung einzelne der übrigen. Nicht zu
 * trennen sind Büros mit derselben Codierung, die sich nur die Bauwerke teilen, Büros mit reinen Zahlen ohne Gewerk
 * oder im selben und ein kleines Büro neben der gemeinsamen Liste mehrerer großer: Ist die Liste lang genug, nennt
 * KaPlan die Pläne des anderen mit.
 *
 * Als fehlend zählt nur ein Plan oder Planverzeichnis mit Codierung und eigenem, aktuellem, laufendem Planlauf
 * (`aktuellerEigenerLauf`): Abgeschlossenes lassen Büros regelmäßig weg.
 *
 * `genannt`: Kennungen der Einträge, die irgendeine Zeile der Datei meint – auch eine abgewählte oder doppelte.
 * Mit ihnen gilt als genannt, wer dieselbe Codierung trägt, und das Planverzeichnis eines genannten mitlaufenden
 * Plans: Viele Listen führen die Pläne ohne eine Zeile für ihr Verzeichnis.
 */
export function nichtInDerDatei(
  genannt: ReadonlySet<ID>,
  eintraege: readonly PlanDocument[],
  runs: readonly PlanRun[],
): PlanDocument[] {
  const alle = [...eintraege];
  const mitCodierung = alle.filter((d) => codierungGeprueft(d.kind) && codierungSchluessel(d.nummer));
  const genannteVerzeichnisse = new Set(
    alle.filter((d) => genannt.has(d.id) && d.parentId && !hatEigenenPlanlauf(d, alle)).map((d) => d.parentId),
  );
  const codierungen = new Set(
    mitCodierung
      .filter((d) => genannt.has(d.id) || genannteVerzeichnisse.has(d.id))
      .map((d) => codierungSchluessel(d.nummer)),
  );
  const istGenannt = (d: PlanDocument) => codierungen.has(codierungSchluessel(d.nummer));
  const fehlend = mitCodierung.filter((d) => !istGenannt(d) && aktuellerEigenerLauf(d, alle, runs)?.status === 'laufend');

  /**
   * Die Gruppen eines Eintrags, von der engsten zur weitesten: seine Reihe, dann die Anfänge seiner Codierung.
   * `zweig` ist der nächstlängere Anfang – über ihn gehört der Eintrag zur Gruppe; beim ersten gibt es keinen.
   */
  const gruppenVon = (d: PlanDocument) => {
    const anfaenge = codierungsAnfaenge(d.nummer);
    const gewerk = d.gewerk.trim().toLowerCase();
    return [
      { schluessel: `reihe\u0000${anfaenge[0]}\u0000${gewerk}`, zweig: '' },
      ...anfaenge
        .filter(Boolean)
        .map((anfang, i) => ({ schluessel: `anfang\u0000${anfang}\u0000${gewerk}`, zweig: i > 0 ? anfaenge[i - 1] : '' })),
    ];
  };
  /** Je Gruppe: wie viele die Datei nennt, aus welchen Zweigen sie etwas nennt und wie viele fehlen. */
  const gruppen = new Map<string, { da: number; zweige: Set<string>; fehlt: number }>();
  const gruppe = (schluessel: string) => {
    if (!gruppen.has(schluessel)) gruppen.set(schluessel, { da: 0, zweige: new Set(), fehlt: 0 });
    return gruppen.get(schluessel)!;
  };
  for (const d of mitCodierung.filter(istGenannt)) {
    for (const { schluessel, zweig } of gruppenVon(d)) {
      gruppe(schluessel).da += 1;
      gruppe(schluessel).zweige.add(zweig);
    }
  }
  for (const d of fehlend) for (const { schluessel } of gruppenVon(d)) gruppe(schluessel).fehlt += 1;

  return fehlend.filter((d) => {
    const [reihe, ...anfaenge] = gruppenVon(d).map(({ schluessel }) => gruppe(schluessel));
    if (reihe.da >= GENANNT_JE_REIHE * reihe.fehlt) return true;
    /** So viele nennt die Datei aus der engsten Gruppe, aus der sie überhaupt etwas nennt. */
    let engere = reihe.da;
    return anfaenge.some(({ da, zweige, fehlt }) => {
      const grenze = engere > 0 && engere < da ? GENANNT_JE_ANFANG.engereGenannt : GENANNT_JE_ANFANG.sonst;
      engere ||= da;
      return zweige.size >= 2 && da >= grenze * fehlt;
    });
  });
}

/**
 * Das Gewerk einer Datei, die keines nennt: das gemeinsame Gewerk der Pläne und Planverzeichnisse, die sie schon
 * in KaPlan trifft (die Folgeliste eines Büros) – leer, wenn sie nichts trifft, wenn einer von ihnen keines oder
 * ein anderes hat oder wenn eine neue Zeile ein anderes nennt. Geraten wird nicht, weder aus Dateiname und
 * Codierung noch aus der Besetzung.
 */
export function gewerkDerDatei(zeilen: readonly { eintrag: ZeilenEintrag; abgleich: ZeilenAbgleich }[]): string {
  const betrachtet = zeilen.filter((z) => (z.abgleich.vorhanden ?? z.eintrag).kind !== 'paket');
  const treffer = betrachtet.filter((z) => z.abgleich.vorhanden);
  const gewerkVon = (z: (typeof zeilen)[number]) => z.eintrag.gewerk.trim() || (z.abgleich.vorhanden?.gewerk ?? '').trim();
  const gewerk = treffer.length > 0 ? gewerkVon(treffer[0]) : '';
  const passt = (z: (typeof zeilen)[number]) =>
    gleichesGewerk(gewerkVon(z), gewerk) || (!z.abgleich.vorhanden && !gewerkVon(z));
  return gewerk && betrachtet.every(passt) ? gewerk : '';
}

/* ------------------------------------------------------------------ */
/* Planverzeichnis, Planpaket, Eingang Soll und Planlauf neuer Zeilen  */
/* ------------------------------------------------------------------ */

/** Was `importEinordnung` von einer Zeile der Datei braucht. */
export interface ImportZeile {
  eintrag: ZeilenEintrag;
  /** Das Planverzeichnis, das die Zeile eines Plans nennt – sonst leer. */
  parentNummer: string;
  /** Das Planpaket, das die Zeile nennt – leer: keines. */
  paketName: string;
  /** Die Zelle „Bemerkung“, wie sie in der Liste steht. */
  bemerkungRoh: string;
  abgleich: ZeilenAbgleich;
}

/**
 * Ein Planpaket bzw. Planverzeichnis, das eine Zeile nennt: ein vorhandenes (`vorhanden`), eine gewählte neue Zeile
 * der Datei (`zeile`) oder keines von beidem – dann legt der Import es unter `name` an. Innerhalb einer Einordnung
 * steht für dasselbe Paket bzw. Verzeichnis dasselbe Objekt.
 */
export interface ImportZiel<Z> {
  name: string;
  vorhanden?: PlanDocument;
  zeile?: Z;
}

/** Ein Planverzeichnis mit dem, was danach gilt (siehe `importEinordnung`). */
export interface VerzeichnisZiel<Z> extends ImportZiel<Z> {
  /** Die gewählten neuen Pläne, die es nennen – in der Reihenfolge der Datei. */
  plaene: Z[];
  /**
   * Sein Planlauf: `erster` – der Import startet ihn, es hatte noch keinen; `neuer` – eine gewählte Zeile startet an
   * seiner Stelle einen neuen (neue Ausgabe oder nach einem ersatzlosen Abbruch); sonst der vorhandene, wie er steht
   * (`verzeichnislaufStand`); `einzeln` – seine Pläne laufen einzeln.
   */
  lauf: 'erster' | 'neuer' | PlanRun['status'] | 'einzeln';
  /** Die gewählte Zeile, die den Planlauf eines vorhandenen Verzeichnisses startet. */
  startzeile?: Z;
  /** Sein Eingang Soll – `vonPlaenen`: das früheste seiner neuen Pläne, es selbst nennt keines. */
  eingangSoll: string | null;
  vonPlaenen: boolean;
  /** Sein Planpaket – ihm folgen seine Pläne (`paketVon` in domain/uebersicht.ts). */
  paket: ImportZiel<Z> | null;
}

/**
 * Sucht den ersten Eintrag, der einen Namen trägt – als Codierung bzw. Kurzzeichen oder als Titel, wie beim Abgleich
 * der Zeilen ohne Groß-/Kleinschreibung und „.pdf“ (`codierungSchluessel`): „nk-kib-plv-001“ in der Spalte
 * „Planverzeichnis“ meint „NK-KIB-PLV-001“. Einmal aufgebaut, statt je Zeile alle Einträge zu durchsuchen.
 */
function namensSuche<T>(
  eintraege: readonly T[],
  angaben: (e: T) => { nummer: string; titel: string },
): (name: string) => T | undefined {
  const nachCodierung = new Map<string, number>();
  const nachTitel = new Map<string, number>();
  eintraege.forEach((e, i) => {
    const { nummer, titel } = angaben(e);
    const codierung = codierungSchluessel(nummer);
    const text = titel.trim().toLowerCase();
    if (codierung && !nachCodierung.has(codierung)) nachCodierung.set(codierung, i);
    if (text && !nachTitel.has(text)) nachTitel.set(text, i);
  });
  return (name) => {
    const stellen = [nachCodierung.get(codierungSchluessel(name)), nachTitel.get(name.trim().toLowerCase())];
    return eintraege[Math.min(...stellen.map((i) => i ?? eintraege.length))];
  };
}

/**
 * Der Bestand des Projekts, wie `importEinordnung` ihn fragt – einmal je Stand aufgebaut, nicht je Haken.
 * `andereAusgabe`: die Planverzeichnisse, die die Liste mit einer anderen Ausgabe am Ende der Codierung nennt
 * (`verzeichnisseMitAndererAusgabe`).
 */
export function importBestand(
  eintraege: readonly PlanDocument[],
  runs: readonly PlanRun[],
  andereAusgabe: ReadonlyMap<string, PlanDocument> = new Map(),
) {
  const derArt = (kind: DocumentKind) => namensSuche(eintraege.filter((d) => d.kind === kind), (d) => d);
  const verzeichnis = derArt('verzeichnis');
  const nachId = new Map(eintraege.map((d) => [d.id, d]));
  const laufstaende = new Map<ID, ReturnType<typeof verzeichnislaufStand>>();
  return {
    /** Das Planverzeichnis bzw. Planpaket, das eine Zeile nennt. */
    verzeichnis: (name: string) => verzeichnis(name) ?? andereAusgabe.get(codierungSchluessel(name)),
    paket: derArt('paket'),
    eintrag: (id: ID | null) => (id ? nachId.get(id) : undefined),
    /** Der Planlauf eines Planverzeichnisses (`verzeichnislaufStand`), je Verzeichnis einmal ermittelt. */
    laufstand: (id: ID) => {
      if (!laufstaende.has(id)) laufstaende.set(id, verzeichnislaufStand(id, runs));
      return laufstaende.get(id)!;
    },
  };
}

/**
 * Was eine Zeile zu einem vorhandenen Eintrag anders nennt als KaPlan und der Import nicht übernimmt: Planverzeichnis
 * (sein Wechsel betrifft den Planlauf), Planpaket und Bemerkung (sie überschriebe eigene Notizen) gelten nur für neue
 * Einträge. Die Vorschau sagt es – „unverändert“ allein ließe die Liste für übernommen halten.
 *
 * * Eine leere Zelle sagt nichts.
 * * Das Verzeichnis zählt auch unter einer anderen Ausgabe am Ende seiner Codierung (`verzeichnisseMitAndererAusgabe`).
 * * Ein Plan im Planverzeichnis folgt dessen Planpaket (`paketVon` in domain/uebersicht.ts) – verglichen wird dieses.
 *   Nennt die Liste schon ein anderes Verzeichnis, folgt das Paket daraus und zählt nicht noch einmal.
 * * Die Bemerkung weicht nur ab, wenn die in KaPlan den Text der Liste nicht enthält (ohne Groß-/Kleinschreibung und
 *   Leerraum): Was KaPlan oder jemand dazugeschrieben hat („Eingang Soll laut Liste: KW 12“), ist keine Abweichung.
 *
 * `null`, wenn die Zeile einen neuen Eintrag oder einen früheren Stand nennt.
 */
export function nurFuerNeue(
  z: ImportZeile,
  bestand: ReturnType<typeof importBestand>,
): { verzeichnis: { liste: string; kaplan: string } | null; paket: boolean; bemerkung: boolean } | null {
  const doc = z.abgleich.vorhanden;
  if (!doc || z.abgleich.aelterStand) return null;
  const heisst = (d: PlanDocument | undefined, name: string) =>
    Boolean(d) && [d!.nummer, d!.titel].some((n) => codierungSchluessel(n) === codierungSchluessel(name));
  const eltern = doc.kind === 'plan' ? bestand.eintrag(doc.parentId) : undefined;
  const anderswo =
    doc.kind === 'plan' &&
    Boolean(z.parentNummer.trim()) &&
    !heisst(eltern, z.parentNummer) &&
    (!eltern || bestand.verzeichnis(z.parentNummer) !== eltern);
  const einzeilig = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();
  return {
    verzeichnis: anderswo
      ? { liste: z.parentNummer.trim(), kaplan: eltern ? eltern.nummer.trim() || eltern.titel.trim() : 'ohne' }
      : null,
    paket:
      doc.kind !== 'paket' &&
      !anderswo &&
      Boolean(z.paketName.trim()) &&
      !heisst(bestand.eintrag((eltern ?? doc).paketId), z.paketName),
    bemerkung: !einzeilig(doc.bemerkung).includes(einzeilig(z.bemerkungRoh)),
  };
}

/**
 * Eingang Soll eines neuen Index: das der Zeile; ohne Angabe das bisherige, solange es nicht zurückliegt – sonst wäre
 * der neue Lauf sofort überfällig (wie im Dialog „Neuer Index“), dann Termine ab heute (`null`).
 */
export function neuerIndexEingang(z: Pick<ImportZeile, 'eintrag' | 'abgleich'>, heute: string): string | null {
  const bisher = z.abgleich.vorhanden?.eingangSoll ?? null;
  return z.eintrag.eingangSoll ?? (bisher && bisher >= heute ? bisher : null);
}

/**
 * Was für die neuen Einträge der gewählten Zeilen gilt: Planverzeichnis, Planpaket, Eingang Soll und ob sie einen
 * eigenen Planlauf bekommen. **Die einzige Stelle dafür** – Vorschau und Übernehmen (PlaeneImport.tsx) lesen sie, damit
 * beide dasselbe sagen; mit jedem Haken wird sie neu gerechnet.
 *
 * * **Ein neues Planverzeichnis übernimmt, was seine gewählten neuen Pläne nennen:** das früheste Eingang Soll und das
 *   zuerst genannte Planpaket – gleich, ob es als eigene Zeile in der Datei steht oder erst der Import es anlegt. Was
 *   seine Zeile selbst nennt, geht vor; ein Datum, das sich nicht lesen lässt („KW 12“), ist keines.
 * * **Ein vorhandenes Planverzeichnis bleibt, wie es ist**, samt seinem Planpaket. Nur wenn der Import seinen Planlauf
 *   startet und es kein Eingang Soll hat, erhält es ebenso das früheste seiner neuen Pläne (wie im Eintragsdialog).
 * * **Ein Plan folgt dem Planpaket seines Planverzeichnisses.** Nennt seine Zeile ein anderes, gilt es nicht und
 *   entsteht auch nicht – es bliebe leer.
 * * **Läuft der Planlauf eines vorhandenen Verzeichnisses nicht mehr** und startet ihm keine gewählte Zeile einen neuen,
 *   bekommt der neue Plan einen eigenen (`verzeichnisBeendet`) – nur im Import, nicht im Eintragsdialog und nicht in
 *   „Planverzeichnis zuordnen …“.
 * * Ein neuer Plan ohne Datum erhält mit der neuen Ausgabe seines Verzeichnisses deren Eingang Soll
 *   (`neuerIndexStarten`).
 */
export function importEinordnung<Z extends ImportZeile>(
  auswahl: readonly Z[],
  bestand: ReturnType<typeof importBestand>,
  neustart: (z: Z) => boolean,
  heute: string,
) {
  const neue = auswahl.filter((z) => z.abgleich.stand === 'neu');
  /** Die neuen Pakete und Verzeichnisse – eine Zeile kann sie nennen. */
  const neueZiele = neue.filter((z) => z.eintrag.kind !== 'plan');
  const ziele = (kind: 'verzeichnis' | 'paket') => {
    const inDatei = namensSuche(neueZiele.filter((z) => z.eintrag.kind === kind), (z) => z.eintrag);
    const alle = new Map<Z | PlanDocument | string, ImportZiel<Z>>();
    const ziel = (schluessel: Z | PlanDocument | string, neu: ImportZiel<Z>) => {
      if (!alle.has(schluessel)) alle.set(schluessel, neu);
      return alle.get(schluessel)!;
    };
    const ausZeile = (zeile: Z) => ziel(zeile, { name: zeile.eintrag.titel || zeile.eintrag.nummer, zeile });
    const ausBestand = (d: PlanDocument) => ziel(d, { name: d.titel || d.nummer, vorhanden: d });
    return {
      ausZeile,
      ausBestand,
      /** Was die Datei selbst führt, geht vor. */
      genannt: (name: string) => {
        const zeile = inDatei(name);
        const vorhanden = bestand[kind](name);
        return zeile ? ausZeile(zeile) : vorhanden ? ausBestand(vorhanden) : ziel(codierungSchluessel(name), { name });
      },
    };
  };
  const verzeichnisse = ziele('verzeichnis');
  const pakete = ziele('paket');

  /** Das Planverzeichnis, um das es in einer Zeile geht: das genannte eines neuen Plans, sonst das der Zeile selbst. */
  const zielVon = (z: Z): ImportZiel<Z> | undefined => {
    const { stand, vorhanden } = z.abgleich;
    if (stand !== 'neu') return vorhanden?.kind === 'verzeichnis' ? verzeichnisse.ausBestand(vorhanden) : undefined;
    if (z.eintrag.kind === 'verzeichnis') return verzeichnisse.ausZeile(z);
    return z.parentNummer ? verzeichnisse.genannt(z.parentNummer) : undefined;
  };

  const plaeneJe = new Map<ImportZiel<Z>, Z[]>();
  /** Zeilen, die den Planlauf eines vorhandenen Verzeichnisses starten. */
  const startzeilen = new Map<ImportZiel<Z>, Z>();
  for (const z of auswahl) {
    const ziel = zielVon(z);
    if (!ziel) continue;
    if (!plaeneJe.has(ziel)) plaeneJe.set(ziel, []);
    if (z.abgleich.stand === 'neu' && z.parentNummer) plaeneJe.get(ziel)!.push(z);
    if (z.abgleich.stand === 'index' || z.abgleich.laufStarten || neustart(z)) startzeilen.set(ziel, z);
  }

  const einordnen = (ziel: ImportZiel<Z>, plaene: Z[]): VerzeichnisZiel<Z> => {
    const { vorhanden, zeile } = ziel;
    const startzeile = startzeilen.get(ziel);
    const fruehestes = plaene.flatMap((p) => p.eintrag.eingangSoll ?? []).sort()[0] ?? null;
    const paketName = zeile?.paketName || (plaene.find((p) => p.paketName)?.paketName ?? '');
    const paket = vorhanden ? bestand.eintrag(vorhanden.paketId) : undefined;
    const lauf = !vorhanden
      ? 'erster'
      : !verzeichnisGebuendelt(vorhanden)
        ? 'einzeln'
        : startzeile && !startzeile.abgleich.laufStarten
          ? 'neuer'
          : (bestand.laufstand(vorhanden.id) ?? 'erster');
    const eigenes =
      startzeile?.abgleich.stand === 'index'
        ? neuerIndexEingang(startzeile, heute)
        : ((zeile ?? startzeile)?.eintrag.eingangSoll ?? vorhanden?.eingangSoll ?? null);
    const startet = lauf === 'erster' || (lauf === 'neuer' && startzeile?.abgleich.stand !== 'index');
    const vonPlaenen = startet && !eigenes && fruehestes !== null;
    return {
      ...ziel,
      plaene,
      lauf,
      startzeile,
      eingangSoll: vonPlaenen ? fruehestes : eigenes,
      vonPlaenen,
      paket: vorhanden ? (paket ? pakete.ausBestand(paket) : null) : paketName ? pakete.genannt(paketName) : null,
    };
  };
  const eingeordnet = new Map([...plaeneJe].map(([ziel, plaene]) => [ziel, einordnen(ziel, plaene)]));

  const verzeichnisVon = (z: Z): VerzeichnisZiel<Z> | undefined => {
    const ziel = zielVon(z);
    return ziel && eingeordnet.get(ziel);
  };
  /**
   * Der gemeinsame Planlauf des Verzeichnisses, das ein neuer Plan nennt, ist abgeschlossen bzw. abgebrochen, und keine
   * gewählte Zeile startet einen neuen: Der Plan gälte sonst ungeprüft als abgeschlossen.
   */
  const verzeichnisBeendet = (z: Z): 'abgeschlossen' | 'abgebrochen' | null => {
    const lauf = z.parentNummer ? verzeichnisVon(z)?.lauf : undefined;
    return lauf === 'abgeschlossen' || lauf === 'abgebrochen' ? lauf : null;
  };
  /**
   * Läuft der Eintrag einer neuen Zeile selbst? Pakete nie; Pläne eines Verzeichnisses, wenn es seine Pläne einzeln
   * führt oder sein Planlauf nicht mehr läuft (`verzeichnisBeendet`) – sonst laufen sie darin mit.
   */
  const laufArt = (z: Z): 'kein' | 'mit' | 'eigen' => {
    if (z.eintrag.kind === 'paket') return 'kein';
    if (!z.parentNummer) return 'eigen';
    return verzeichnisVon(z)?.lauf === 'einzeln' || verzeichnisBeendet(z) ? 'eigen' : 'mit';
  };
  return {
    /**
     * Die gewählten Zeilen, von denen abhängt, was für eine weitere gälte, nähme man sie dazu: bei einem Plan die
     * übrigen seines Planverzeichnisses, dazu die neuen Pakete und Verzeichnisse, die er nennen kann. So rechnet die
     * Vorschau eine nicht gewählte Zeile nicht jedes Mal mit der ganzen Datei.
     */
    betrifft: (z: Z): readonly Z[] => {
      if (z.abgleich.stand === 'neu' && z.eintrag.kind === 'verzeichnis') return auswahl;
      const ziel = zielVon(z);
      const startzeile = ziel && startzeilen.get(ziel);
      return [
        ...neueZiele,
        ...((ziel && plaeneJe.get(ziel)) ?? []),
        ...(startzeile ? [startzeile] : []),
      ];
    },
    verzeichnisse: [...eingeordnet.values()],
    /** Das Planverzeichnis, das ein neuer Plan nennt, bzw. das der Zeile selbst. */
    verzeichnisVon,
    verzeichnisBeendet,
    laufArt,
    /** Das Planpaket, in dem der neue Eintrag steht – bei einem Plan das seines Planverzeichnisses. */
    paketVon: (z: Z): ImportZiel<Z> | null => {
      const verzeichnis = verzeichnisVon(z);
      return verzeichnis ? verzeichnis.paket : z.paketName ? pakete.genannt(z.paketName) : null;
    },
    /** Das Planpaket, das die Zeile nennt – es gilt nur, wenn es auch `paketVon` ist. */
    genanntesPaket: (z: Z): ImportZiel<Z> | null => (z.paketName ? pakete.genannt(z.paketName) : null),
    /** Das Eingang Soll des Eintrags: das der Zeile, sonst, was Planverzeichnis und Pläne voneinander übernehmen. */
    eingangSollVon: (z: Z): string | null => {
      const verzeichnis = verzeichnisVon(z);
      if (z.eintrag.eingangSoll || !verzeichnis) return z.eintrag.eingangSoll;
      const uebernimmt = z.parentNummer
        ? verzeichnis.startzeile?.abgleich.stand === 'index'
        : verzeichnis.vonPlaenen && (z === verzeichnis.zeile || z === verzeichnis.startzeile);
      return uebernimmt ? verzeichnis.eingangSoll : null;
    },
  };
}

/** Die Änderungen als Teil eines Eintrags (für updateDocument, eintragBerichtigen bzw. `eintrag` von neuerIndexStarten). */
export function aenderungenAlsEintrag(aenderungen: readonly FeldAenderung[], zeile: ZeilenEintrag): Partial<PlanDocument> {
  const patch: Partial<PlanDocument> = {};
  for (const a of aenderungen) {
    if (a.feld === 'eingangSoll') patch.eingangSoll = zeile.eingangSoll;
    else if (a.feld === 'datum') patch.datum = zeile.datum;
    // Ein Titel, den die Zeile nicht nennt, folgt der neuen Codierung (zeileAbgleichen)
    else patch[a.feld] = zeile[a.feld].trim() || zeile.nummer.trim();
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
