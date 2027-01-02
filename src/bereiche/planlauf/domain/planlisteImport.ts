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
import { codierungGeprueft, codierungSchluessel } from './plancodierung';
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

/**
 * Trennt ein Ende ab, das ein Index sein kann – Buchstabe, Zahl oder „-“: „ST-101_b“ → „st-101_“ und „b“. Unmittelbar vor
 * dem Trenner muss eine Ziffer stehen; sonst nennt erst das Ende den Plan („NK-01“, „BW12-PLV-A“).
 */
function indexEnde(nummer: string): { stamm: string; ende: string } | null {
  const teile = /^(.*\d[-_. ])([a-z]|\d+|-)$/.exec(codierungSchluessel(nummer));
  return teile && { stamm: teile[1], ende: teile[2] };
}

/** Ist das Ende einer Codierung dieser Index? „-“ heißt wie eine leere Angabe „ohne Index“. */
const nenntIndex = (ende: string, index: string) => gleicherIndexStand(ende, index.toLowerCase()) === 'sicher';

const istZahl = (ende: string) => /\d/.test(ende);

/** Je Codierung ohne ihr Ende die Einträge, die so beginnen; `amEnde`: Dort steht ihr Index, der eines ihrer Planläufe oder „-“. */
function eintraegeJeStamm(eintraege: readonly PlanDocument[], runs: readonly PlanRun[]) {
  const indizes = new Map<ID, string[]>(eintraege.map((d) => [d.id, ['-', d.index ?? '']]));
  for (const r of runs) indizes.get(r.documentId ?? '')?.push(r.index ?? '');
  const jeStamm = new Map<string, { doc: PlanDocument; ende: string; amEnde: boolean }[]>();
  for (const doc of eintraege) {
    const teile = codierungGeprueft(doc.kind) ? indexEnde(doc.nummer) : null;
    if (!teile) continue;
    const gleiche = jeStamm.get(teile.stamm) ?? [];
    gleiche.push({ doc, ende: teile.ende, amEnde: indizes.get(doc.id)!.some((i) => nenntIndex(teile.ende, i)) });
    jeStamm.set(teile.stamm, gleiche);
  }
  return jeStamm;
}

/** Was der Index am Ende ihrer Codierung über eine Zeile sagt (siehe `indexAmEnde`). */
export interface ZeilenIndexEnde {
  /** Der vorhandene Eintrag, den die Zeile mit einem anderen Index am Ende der Codierung nennt. */
  eintrag?: PlanDocument;
  /** Führt die Datei alle Stände des Plans: gemeinsamer Schlüssel dieser Zeilen – die mit dem höchsten Index gilt. */
  gruppe?: string;
  /** Vermutlich ein anderer Index eines vorhandenen Eintrags, aber nicht sicher: Die Zeile bleibt neu, mit diesem Hinweis. */
  hinweis?: string;
}

/**
 * Viele Büros führen den Index am Ende der Plancodierung mit („ST-101_a“, in der nächsten Liste „ST-101_b“), ebenso das
 * mitgelieferte Schema des Pflichtenhefts („…_0001_-“, dann „…_0001_a“). Genau verglichen wären das zwei Pläne. Je Zeile
 * der Datei: meint sie einen vorhandenen Eintrag mit anderem Index? Nur, wenn alles zutrifft:
 * 1. Ihre Codierung endet auf ihren Index, einen Buchstaben oder „-“; unmittelbar davor steht eine Zahl (`indexEnde`).
 * 2. Genau ein Eintrag in KaPlan trägt davor dieselbe Codierung, von derselben Art; seine endet auf seinen Index, einen
 *    früheren oder „-“ (`eintraegeJeStamm`).
 * 3. Die Titel sind gleich (ein Planverzeichnis darf in beiden ohne Titel sein).
 * 4. Die Datei nennt den Plan nur mit diesem einen Index – oder mit allen ab „-“ („_-“, „_a“, „_b“): Dann gehören die
 *    Zeilen zusammen (`gruppe`). „NK-100-A“ neben „NK-100-B“ können zwei Bauteile sein.
 * Sonst bleibt die Zeile neu. Eine Zahl am Ende zählt nie als Index: Sie kann auch Blatt- oder laufende Nummer sein.
 *
 * Den `hinweis` bekommt eine solche Zeile, wenn sie auf ihren Index endet und KaPlan schon Einträge führt, die davor
 * gleich heißen und es ebenso tun – bei einer Zahl nur, wenn auch der Titel gleich ist und die Datei keine zweite nennt.
 * Genannt wird der mit dem höchsten Index. Steht ein Plan schon mehrfach in KaPlan, trifft Merkmal 2 erst wieder zu,
 * wenn die älteren Einträge gelöscht sind.
 */
export function indexAmEnde(
  zeilen: readonly (Pick<ZeilenEintrag, 'kind' | 'nummer' | 'titel' | 'index'> & { beispiel: boolean })[],
  eintraege: readonly PlanDocument[],
  runs: readonly PlanRun[],
): ZeilenIndexEnde[] {
  const ergebnis = zeilen.map((): ZeilenIndexEnde => ({}));
  const inDatei = new Map<string, { stelle: number; ende: string }[]>();
  zeilen.forEach((z, stelle) => {
    const teile = codierungGeprueft(z.kind) && !z.beispiel ? indexEnde(z.nummer) : null;
    if (teile) inDatei.set(teile.stamm, [...(inDatei.get(teile.stamm) ?? []), { stelle, ende: teile.ende }]);
  });
  const inKaPlan = eintraegeJeStamm(eintraege, runs);
  // Ohne eigenen Titel heißt ein Eintrag wie seine Codierung
  const titelVon = (e: { nummer: string; titel: string }) =>
    codierungSchluessel(e.titel) === codierungSchluessel(e.nummer) ? '' : e.titel.trim().toLowerCase();
  type Angaben = Pick<ZeilenEintrag, 'kind' | 'nummer' | 'titel'>;
  const gleicherTitel = (a: Angaben, b: Angaben) => titelVon(a) === titelVon(b) && (a.kind === 'verzeichnis' || titelVon(a) !== '');

  for (const [stamm, stellen] of inDatei) {
    const gleiche = inKaPlan.get(stamm) ?? [];
    const genannt = new Set(stellen.map((s) => s.ende));
    const enden = new Set([...genannt, ...gleiche.map((e) => e.ende)]);
    const alle = [...stellen.map((s) => zeilen[s.stelle]), ...gleiche.map((e) => e.doc)];
    const sicher =
      gleiche.length <= 1 &&
      enden.size > 1 &&
      (genannt.size === 1 || enden.has('-')) &&
      ![...enden].some(istZahl) &&
      stellen.every((s) => nenntIndex(s.ende, zeilen[s.stelle].index)) &&
      gleiche.every((e) => e.amEnde) &&
      alle.every((e) => e.kind === alle[0].kind && gleicherTitel(e, alle[0]));
    for (const { stelle, ende } of stellen) {
      const z = zeilen[stelle];
      if (sicher) {
        ergebnis[stelle] = { eintrag: gleiche[0]?.doc, gruppe: genannt.size > 1 ? stamm : undefined };
      } else if (nenntIndex(ende, z.index) && !gleiche.some((e) => e.ende === ende)) {
        const andere = gleiche.flatMap(({ doc, ende: seins, amEnde }) =>
          amEnde && doc.kind === z.kind && (!istZahl(ende + seins) || (genannt.size === 1 && gleicherTitel(z, doc))) ? [doc] : [],
        );
        if (andere.length === 0) continue;
        const hoechster = andere[geltendeZeile(andere.map((d) => ({ index: d.index ?? '', entfaellt: false })), true).stelle];
        const was = z.kind === 'verzeichnis' ? 'eine andere Ausgabe' : 'ein anderer Index';
        ergebnis[stelle] = { hinweis: `Vermutlich ${was} von ${hoechster.nummer.trim()} – bitte prüfen` };
      }
    }
  }
  return ergebnis;
}

/**
 * Planverzeichnisse, die die Liste mit einer anderen Ausgabe am Ende der Codierung nennt („NK-PLV-001_b“, in KaPlan
 * „NK-PLV-001_a“) – je Name (`codierungSchluessel`) das vorhandene. Ohne das legte der Import zu den neuen Plänen ein
 * zweites an. Hat das Verzeichnis eine eigene Zeile, sagt es ihr Abgleich – gleich, ob sie gewählt ist. Steht es nur in
 * der Spalte „Planverzeichnis“, gelten die Merkmale 1, 2 und 4 von `indexAmEnde`. Ob das Ende die Ausgabe ist, sagt die
 * Spalte aber nicht; ein Plan, der es nennt, muss deshalb in KaPlan schon darin stehen – „…-B“ kann auch das
 * Verzeichnis eines anderen Bauteils sein.
 */
export function verzeichnisseMitAndererAusgabe(
  zeilen: readonly ImportZeile[],
  eintraege: readonly PlanDocument[],
  runs: readonly PlanRun[],
): Map<string, PlanDocument> {
  const ergebnis = new Map<string, PlanDocument>();
  const eigeneZeilen = new Set<string>();
  const genannt = new Map<string, Set<string>>();
  for (const { eintrag, abgleich, parentNummer } of zeilen) {
    const eigene = eintrag.kind === 'verzeichnis';
    const name = codierungSchluessel(eigene ? eintrag.nummer : parentNummer);
    const teile = indexEnde(name);
    if (teile) genannt.set(teile.stamm, (genannt.get(teile.stamm) ?? new Set()).add(teile.ende));
    if (!eigene) continue;
    eigeneZeilen.add(name);
    if (name && abgleich.vorhanden?.kind === 'verzeichnis') ergebnis.set(name, abgleich.vorhanden);
  }
  const inKaPlan = eintraegeJeStamm(eintraege, runs);
  for (const [stamm, [ende, ...weitere]] of genannt) {
    const [vorhanden, ...andere] = inKaPlan.get(stamm) ?? [];
    const name = stamm + ende;
    if (!vorhanden?.amEnde || andere.length > 0 || weitere.length > 0 || eigeneZeilen.has(name)) continue;
    const { doc } = vorhanden;
    if (doc.kind !== 'verzeichnis') continue;
    const stehtDarin = (z: ImportZeile) => z.abgleich.vorhanden?.parentId === doc.id && codierungSchluessel(z.parentNummer) === name;
    if (!istZahl(ende + vorhanden.ende) && zeilen.some(stehtDarin)) ergebnis.set(name, doc);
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
