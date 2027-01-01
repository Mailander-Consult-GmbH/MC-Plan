/**
 * Terminnachweis eines Planlaufs: Wer hat wie viele Tage Verzug verursacht?
 *
 * Grundlage sind alle Ausführungen des Laufs – frühere Durchläufe (Historie),
 * der laufende Durchlauf und bei laufenden Läufen die Prognose bis zum Ende
 * (simulation.prognose). Gegenüber dem Basisplan (`run.basis`, beim Start
 * festgehalten) entsteht der Gesamtverzug = tage(Basis-Ende, Ende). Er wird in
 * Posten zerlegt – Fristüberschreitung, Nacharbeit, Planänderung, Soll von
 * Hand, Übergabelücke, Zeitgewinn –, jeder mit einer vorbelegten Seite, die
 * sich von Hand umordnen lässt (`verzugZuordnung`). Wurde ein Schritt vor einem
 * anstehenden eingefügt, ist die Zeit, die jener schon lag, keine Lücke: Sie
 * steht als Posten „Unterbrochen“ vor dem eingefügten (RunStep.unterbrochen).
 *
 * Gezählt wird entlang der terminbestimmenden Kette: die Ausführungen in der
 * Reihenfolge ihrer Abschlüsse, jede vom Abschluss der vorigen bis zu ihrem
 * eigenen (so geht die Summe immer auf). Ein paralleler Block zählt als Ganzes
 * (je Block und Blockdurchgang): nur sein Blockverzug gegenüber dem längsten
 * Zweig des Basisplans, verteilt auf genau
 * einen maßgeblichen Zweig – von dessen spätester Ausführung rückwärts. Was
 * darüber hinausgeht, hat der Puffer des Blocks aufgefangen (angezeigt, nicht
 * gezählt). Ein Schritt des Regelwegs, an dem der Lauf vorbeiführt (Antwort
 * ohne Nacharbeit, Ausstieg nach vorn), wird nie ausgeführt: Seine Frist aus
 * dem Basisplan ist ein Zeitgewinn. So gilt Gesamtverzug = Σ Seiten + Seite
 * fehlt − Zeitgewinn; der Rest `nichtErklaert` ist im Regelfall 0.
 *
 * „Kalender geändert“ ist die Verschiebung, weil sich die freien Tage des
 * Projekts seit dem Basisplan geändert haben – sie zählt zum Auftraggeber, ein
 * negativer Wert (freie Tage entfallen) als Zeitgewinn. Erklärt wird sie mit
 * dem Ende des Basisplans, mit den heutigen freien Tagen nachgerechnet, und
 * dem Soll erledigter Ausführungen, das mit den damaligen freien Tagen
 * festgehalten ist (RunStep.sollFest, frühere Durchläufe). Beides hebt sich
 * auf, soweit eine Änderung nur Erledigtes betrifft – übrig bleibt, was sie an
 * offenen Schritten verschiebt (`kalenderLauf`; im parallelen Block ein Posten
 * der Art `kalender` an der Ausführung). Bei einem Lauf aus der Zeit vor
 * Fassung 20 in Kalendertagen steckt darin auch der Unterschied der Zählweise.
 *
 * Ein abgebrochener Lauf (gleich auf welche Art) wird wie ein laufender am
 * Abbruchtag gerechnet – ohne das, was danach gekommen wäre: Die beim Abbruch
 * offenen Schritte stehen mit Eingang, Soll und ihrem Verzug bis zum
 * Abbruchtag im Nachweis (Zustand `abbruch`), künftige Ausführungen gehen nur
 * in die Rechnung der Kette ein (`bisZumAbbruch`). Ein Ende und einen
 * Gesamtverzug hat er nicht.
 */
import { addDays, formatDate, naechsterArbeitstag, toISO, today } from '../../../shared/dates';
import { tage, zeitrahmen, type Zeitrahmen } from './zaehlweise';
import { feiertageMoBisFr } from './feiertage';
import { aktuelleSchritte, istErledigt, nachfolger, strukturVon, verfolgen, type Struktur } from './ablauf';
import { abschlussFuerNachfolger, kontaktName, seiteFuerSchritt, uebernahmeVermerk } from './engine';
import { freieTageSeitBasis, freieTageVorBasis } from './protokoll';
import { basisplanEnde, eingangSollDesBasisplans, planEndeImRegelweg, prognose } from './simulation';
import {
  antwortAngabe,
  eingangSollDesLaufs,
  SEITE_LABEL,
  type AppData,
  type Basisplan,
  type Contact,
  type ID,
  type ISODate,
  type Parallel,
  type PlanDocument,
  type PlanRun,
  type Project,
  type Role,
  type RunStep,
  type SchrittDurchlauf,
  type Seite,
  type Unterbrechung,
  type VerzugAnteil,
} from './types';

/**
 * Vorbelegte Seite des Postens „Soll von Hand“: die Seite, auf deren Wunsch das
 * Soll gesetzt wurde, sonst die Seite der Funktion des Schritts.
 */
function sollHandSeite(a: Pick<NachweisAusfuehrung, 'sollSeite' | 'seite'>): Seite | null {
  return a.sollSeite ?? a.seite;
}

/** Text des Postens „Soll von Hand“ – mit dem angegebenen Grund. */
function sollHandText(a: Pick<NachweisAusfuehrung, 'sollGrund'>): string {
  return a.sollGrund.trim()
    ? `Soll von Hand gesetzt – ${a.sollGrund.trim()}`
    : 'Soll von Hand gesetzt (vereinbarte Fristverlängerung)';
}

/**
 * Text des Postens „Unterbrochen“: wo der Plan in diesen Tagen lag – nur die
 * gezählten, nicht stets der ganze Aufenthalt. Festgehalten ist nur der Name
 * der Person; ihre Firma (personMitFirma) nennt der Kontakt dieses Namens,
 * wenn es genau einen gibt.
 */
function unterbrochenText(x: Unterbrechung, von: ISODate, bis: ISODate, kontakte: Contact[]): string {
  const geschaetzt = x.eingangGeschaetzt && von === x.eingang ? ' (geschätzt)' : '';
  const gleichenNamens = x.kontaktName ? kontakte.filter((c) => kontaktName(c) === x.kontaktName) : [];
  const bei = x.kontaktName ? ` bei ${personMitFirma(x.kontaktName, gleichenNamens.length === 1 ? gleichenNamens[0] : undefined)}` : '';
  return `„${x.name}“ lag vom ${formatDate(von)}${geschaetzt} bis ${formatDate(bis)}${bei}${x.soll ? `, Soll ${formatDate(x.soll)}` : ''}`;
}

/** Soll nach der Fristregel: Eingang + Frist in Arbeitstagen, mindestens der nächste Arbeitstag. */
function fristSoll(eingang: ISODate, frist: number, rahmen: Zeitrahmen): ISODate {
  return naechsterArbeitstag(addDays(eingang, frist, true, rahmen.feiertage), rahmen.feiertage);
}

/* ------------------------------------------------------------------ */
/* Ergebnis                                                            */
/* ------------------------------------------------------------------ */

/**
 * Art einer Ausführung: `regel` – im Basisplan, erster Durchlauf, auf dem
 * Regelweg; `nacharbeit` – nach einer Nacharbeit-Antwort erreicht oder ein
 * weiterer Durchlauf; `planaenderung` – Schritt nicht im Basisplan.
 */
export type AusfuehrungsArt = 'regel' | 'nacharbeit' | 'planaenderung';

export const AUSFUEHRUNGS_ART_LABEL: Record<AusfuehrungsArt, string> = {
  regel: 'Regelablauf',
  nacharbeit: 'Nacharbeit',
  planaenderung: 'Planänderung',
};

/**
 * `laufend`: steht an, Ende voraussichtlich; `prognose`: künftige Ausführung
 * laut Prognose; `abbruch`: stand beim Abbruch des Laufs an, nie beendet.
 */
export type AusfuehrungsZustand = 'erledigt' | 'uebersprungen' | 'laufend' | 'prognose' | 'abbruch';

export interface NachweisAusfuehrung {
  /** Schlüssel der Ausführung: `<stepId>#<durchlauf>` (Grundlage der Zuordnung von Hand). */
  schluessel: string;
  stepId: ID;
  durchlauf: number;
  blockDurchgang: number;
  name: string;
  roleName: string;
  /** Seite der Funktion (abgeschlossen: Momentaufnahme; offen: aktuelle Funktion). */
  seite: Seite | null;
  kontaktName: string;
  parallel: Parallel | null;
  zustand: AusfuehrungsZustand;
  eingang: ISODate | null;
  eingangGeschaetzt: boolean;
  /** Erster Schritt im ersten Durchlauf mit Eingang Soll des Eintrags – sein Termin ist dieses Datum, nicht Eingang + Frist. */
  mitEingangSoll: boolean;
  soll: ISODate | null;
  sollManuell: boolean;
  /** Grund des Solls von Hand (leer ohne Angabe, siehe RunStep.sollGrund). */
  sollGrund: string;
  /** Auf Wunsch welcher Seite das Soll von Hand gesetzt wurde (siehe RunStep.sollSeite). */
  sollSeite: Seite | null;
  /** Ist bzw. bei laufenden und künftigen Ausführungen das voraussichtliche Ende, bei beim Abbruch offenen der Abbruchtag. */
  ist: ISODate | null;
  frist: number;
  /** Frist laut Basisplan; null = Schritt nicht im Basisplan. */
  basisFrist: number | null;
  /** tage(Eingang, Ist); null beim ersten Schritt mit Eingang Soll (keine Dauer). */
  dauer: number | null;
  /** tage(Soll, Ist) – bei laufenden und beim Abbruch offenen Ausführungen nur ein Überschreiten. */
  abweichung: number;
  art: AusfuehrungsArt;
  /** Antwort, der der Ablauf folgt – an einem übersprungenen Schritt hat sie niemand gegeben (angezeigt wird `antwortAngabe`). */
  antwort: string | null;
  /** Die Antwort für die Anzeige: „Antwort „Nein““, übersprungen leer bzw. „weiter wie bei „Nein““ (`antwortAngabe` in types.ts). */
  antwortAngabe: string;
  antwortNacharbeit: boolean;
  /** Nur Entscheidungen mit Nacharbeit-Antwort: Ursache der Nacharbeit. */
  nacharbeitSeite: Seite | null;
  /** Bei Nacharbeit: die auslösende Entscheidung und wie sie ausging („Antwort „Nein““, „übersprungen, weiter wie bei „Nein““, offen „voraussichtlich „Nein““). */
  ausloeser: { schluessel: string; name: string; ausgang: string } | null;
  verzugZuordnung: VerzugAnteil[];
  /** Liegt auf der terminbestimmenden Kette (im Block: im maßgeblichen Zweig). */
  terminwirksam: boolean;
}

export type PostenArt =
  | 'frist'
  | 'nacharbeit'
  | 'planaenderung'
  | 'soll_hand'
  | 'uebergabe'
  | 'unterbrochen'
  | 'erster_termin'
  | 'block_nacharbeit'
  | 'zeitgewinn'
  | 'kalender';

export const POSTEN_ART_LABEL: Record<PostenArt, string> = {
  frist: 'Fristüberschreitung',
  nacharbeit: 'Nacharbeit',
  planaenderung: 'Planänderung',
  soll_hand: 'Soll von Hand',
  uebergabe: 'Übergabelücke',
  unterbrochen: 'Unterbrochen',
  erster_termin: 'Erster Termin verschoben',
  block_nacharbeit: 'Nacharbeit (paralleler Block)',
  zeitgewinn: 'Zeitgewinn',
  kalender: 'Kalender geändert',
};

/** Text des Postens „Planänderung“ eines eingefügten Schritts. */
const ZUSATZ_SCHRITT_TEXT = 'Zusätzlicher Schritt (nicht im Basisplan)';

/** Text der Zeile „Kalender geändert“ für den Lauf als Ganzes (`Terminnachweis.kalenderLauf`). */
export const KALENDER_LAUF_TEXT = 'Freie Tage des Projekts seit dem Basisplan geändert';

/**
 * Wie die Schritte, die bei der Festlegung des Basisplans schon abgeschlossen
 * waren, in den Texten heißen – ohne Artikel, denn es müssen nicht alle sein.
 * Verglichen wird ihr festgehaltenes Soll mit dem, das sich mit den heutigen
 * freien Tagen ergäbe (`kalenderVerschoben`), nicht mit dem Termin im Basisplan.
 */
const VOR_BASIS_SCHRITTE = 'von Schritten, die schon vor Festlegung des Basisplans abgeschlossen waren,';
/** Weniger Tage (negativ) heißt: Ihr Soll ist früher festgehalten, mit den heutigen freien Tagen läge es später. */
const laegeText = (tage: number) => `insgesamt ${tage < 0 ? 'später' : 'früher'}`;

/** Text des Teils davon, der von vor der Festlegung des Basisplans stammt (`Terminnachweis.kalenderVorBasis`). */
export const kalenderVorBasisText = (tage: number) =>
  `Mit den heutigen freien Tagen läge das Soll ${VOR_BASIS_SCHRITTE} ${laegeText(tage)}`;

/** Derselbe Teil, mit `KALENDER_LAUF_TEXT` verrechnet: „… AT abzüglich … AT, um die …“ (`Terminnachweis.kalenderVerrechnet`). */
export const kalenderVorBasisAbzug = (tage: number) =>
  `um ${Math.abs(tage) === 1 ? 'den' : 'die'} das Soll ${VOR_BASIS_SCHRITTE} mit den heutigen freien Tagen ${laegeText(tage)} läge`;

/**
 * Letzte Zeile unter den geänderten freien Tagen: Nicht jeder zählt – ein Tag
 * außerhalb der Spanne des Laufs verschiebt nichts, einer bei Erledigtem hebt
 * sich auf.
 */
export const KALENDER_ZAEHLUNG_TEXT =
  'Gezählt sind nur die Arbeitstage, die sich daraus für diesen Planlauf ergeben – nicht jeder geänderte freie Tag.';

/**
 * Hinweis am Nachweis eines Laufs, der den Stand eines anderen übernahm (Plan
 * aus dem Verzeichnislauf herausgelöst, wieder gebündelt …): Verzug von davor
 * steht auch in dessen Nachweis und in denen der übrigen Pläne, die ihn
 * übernahmen („kann“: Mit einem gelöschten Verzeichnis ist sein Lauf fort).
 * Ob es solchen Verzug gibt, lässt der Satz offen.
 * Leer ohne Übernahme und solange nichts gezählt ist. „Workflow ändern …“ mit
 * erledigten Schritten vermerkt keine Übernahme.
 */
export function uebernahmeHinweis(run: Pick<PlanRun, 'protokoll'>, nw: Pick<Terminnachweis, 'posten' | 'kalenderLauf'>): string {
  const vermerk = uebernahmeVermerk(run);
  if (!vermerk || (!nw.kalenderLauf && !nw.posten.some((p) => p.gezaehlt > 0))) return '';
  return `${vermerk.text} (${formatDate(toISO(new Date(vermerk.zeitpunkt)))}). Verzug, der bis dahin entstand, stammt von dort und kann auch in anderen Nachweisen stehen – nicht zusammenzählen.`;
}

/**
 * Person, wie der Terminnachweis sie nennt: der Name und dahinter in Klammern
 * die Firma – für eine Behinderungsanzeige zählt die Firma; eine eigene Spalte
 * gibt es nicht. Die Firma kommt aus dem heutigen Kontakt, und nur, wenn er
 * noch den genannten Namen trägt (der Name abgeschlossener Ausführungen und
 * Erinnerungen ist eine Momentaufnahme). Ohne Firma, ohne Namen oder wenn der
 * Name schon die Firma ist (Kontakt ohne Namen), bleibt der Name.
 */
export function personMitFirma(name: string, kontakt: Pick<Contact, 'vorname' | 'nachname' | 'firma'> | undefined): string {
  const firma = kontakt?.firma.trim() ?? '';
  if (!name || !firma || name === firma || kontaktName(kontakt) !== name) return name;
  return `${name} (${firma})`;
}

export interface NachweisPosten {
  art: PostenArt;
  /** Ausführung, der der Posten zugeordnet ist (siehe NachweisAusfuehrung.schluessel). */
  schluessel: string;
  text: string;
  /** Wert in Tagen (> 0; beim Zeitgewinn der gewonnene Betrag). */
  tage: number;
  /** Davon terminwirksam gezählt – der Rest ist durch Puffer aufgefangen bzw. nicht terminwirksam. */
  gezaehlt: number;
  /** Vorbelegte Seite (Zeitgewinn: keine; „Kalender geändert“: Auftraggeber). */
  seite: Seite | null;
  /** Stammt aus der Prognose (noch nicht angefallen). */
  prognose: boolean;
}

/** Bilanz eines parallelen Blocks je Blockdurchgang. War beim Abbruch noch ein Zweig offen, reicht sie bis zum Abbruchtag. */
export interface BlockBilanz {
  block: ID;
  blockDurchgang: number;
  art: 'regel' | 'nacharbeit';
  eingang: ISODate;
  /** Dauer des längsten Zweigs im Basisplan. */
  geplanteDauer: number;
  /** Eingang + geplante Dauer; im ersten Block mit Eingang Soll das Blockende laut Basisplan (Zweiganfänge am Eingang Soll). */
  geplantesEnde: ISODate;
  ende: ISODate;
  /** tage(geplantes Ende, Ende); negativ = Zeitgewinn des Blocks. */
  verzug: number;
  massgeblicherZweig: number;
  terminwirksam: boolean;
  prognose: boolean;
}

/**
 * Ein „Wieder öffnen“ als erneute Bearbeitung: Alles, was deshalb noch einmal
 * durchlaufen wird, ist Nacharbeit auf Kosten von `seite` (Karte, PDF und
 * Excel unter „Ursache der Nacharbeit“).
 */
export interface NachweisOeffnung {
  /** Der wieder geöffnete Schritt mit dem Durchlauf, den das Öffnen beendete: `<stepId>#<durchlauf>`. */
  schluessel: string;
  stepId: ID;
  durchlauf: number;
  name: string;
  /** ISO-Zeitstempel. */
  am: string;
  seite: Seite;
}

/** Verteilung der gezählten Tage einer Ausführung auf die Seiten. */
export interface Verteilung {
  schluessel: string;
  seite: Seite | null;
  tage: number;
  /** Von Hand zugeordnet (sonst Vorbelegung). */
  hand: boolean;
  grund?: string;
  prognose: boolean;
}

export interface Terminnachweis {
  ausfuehrungen: NachweisAusfuehrung[];
  posten: NachweisPosten[];
  bloecke: BlockBilanz[];
  /** Erneute Bearbeitungen nach „Wieder öffnen“, älteste zuerst – nur solche mit gespeichertem Verursacher (SchrittDurchlauf.oeffnungSeite). */
  oeffnungen: NachweisOeffnung[];
  verteilung: Verteilung[];
  /** Gezählte Tage je Seite (nach Zuordnung von Hand; beim Auftraggeber samt `kalenderLauf`). */
  summen: Record<Seite, number>;
  /** Gezählte Tage ohne Seite („Seite fehlt“). */
  seiteFehlt: number;
  /** Gezählter Zeitgewinn (samt einem negativen `kalenderLauf`). */
  zeitgewinn: number;
  /** Ursprünglich geplantes Ende (Basisplan). */
  basisEnde: ISODate | null;
  /** Ende: Ist bzw. bei laufenden Läufen die Prognose; null bei abgebrochenen Läufen. */
  ende: ISODate | null;
  endeIstPrognose: boolean;
  /** tage(Basis-Ende, Ende); null ohne Basisplan bzw. Ende (auch bei abgebrochenen Läufen). */
  gesamtverzug: number | null;
  /**
   * „Kalender geändert“ für den Lauf als Ganzes, keiner Ausführung zugeordnet:
   * das mit den heutigen freien Tagen nachgerechnete Ende des Basisplans,
   * verrechnet mit dem festgehaltenen Soll erledigter Ausführungen außerhalb
   * paralleler Blöcke – vorzeichenbehaftet, 0 ohne Änderung. Mehr Tage zählen
   * zum Auftraggeber (in `summen`), weniger als Zeitgewinn; umordnen lässt er
   * sich nicht. Im Block steht die Verschiebung als Posten der Art `kalender`.
   * Bei einem abgebrochenen Lauf eine Höchstzahl bis zum Abbruchtag.
   */
  kalenderLauf: number;
  /**
   * Teil von `kalenderLauf` (gleiches Vorzeichen, höchstens dessen Betrag) aus
   * Ausführungen, die bei der Festlegung des Basisplans („Basis neu festlegen
   * …“) schon abgeschlossen waren: Sie behalten ihr Soll mit den freien Tagen
   * von damals. Verglichen ist es mit Eingang + Frist bei den heutigen freien
   * Tagen, nicht mit dem Termin, den der Basisplan für sie vorsieht. Negativ:
   * Mit den heutigen läge es später.
   */
  kalenderVorBasis: number;
  /**
   * Tage, die sich in `kalenderLauf` aufheben, weil jener Teil und die seit dem
   * Basisplan geänderten freien Tage in entgegengesetzte Richtungen gehen –
   * |kalenderLauf| und sie ergeben zusammen den größeren der beiden. Ohne
   * Verrechnung 0.
   */
  kalenderVerrechnet: number;
  /** Gesamtverzug − (Σ Seiten + Seite fehlt − Zeitgewinn); soll 0 sein. */
  nichtErklaert: number | null;
  warnungen: string[];
}

/* ------------------------------------------------------------------ */
/* Struktur: Regelweg und geplante Blockdauer                          */
/* ------------------------------------------------------------------ */

/**
 * Schritte, die vom Beginn aus ohne Nacharbeit-Antwort erreichbar sind (über
 * Nachfolger und Antworten ohne Nacharbeit, Blöcke als Ganzes). Eine
 * Ausführung eines anderen Schritts im ersten Durchlauf ist Nacharbeit.
 */
function regelErreichbar(steps: RunStep[], st: Struktur): Set<ID> {
  const erreicht = new Set<number>();
  const stapel: number[] = [];
  const hinein = (i: number, von: number | null) => {
    if (i < 0 || i >= steps.length) return;
    const lage = st.lage[i];
    const vonLage = von === null ? null : st.lage[von];
    const ziele = lage && lage.block !== vonLage?.block ? lage.block.zweige.map((z) => z[0]) : [i];
    for (const k of ziele) {
      if (erreicht.has(k)) continue;
      erreicht.add(k);
      stapel.push(k);
    }
  };
  if (steps.length > 0) hinein(0, null);
  while (stapel.length > 0) {
    const i = stapel.pop()!;
    const s = steps[i];
    const ziele =
      s.typ === 'entscheidung' && s.antworten.length > 0
        ? s.antworten.filter((a) => !a.nacharbeit).map((a) => a.ziel)
        : [s.naechster];
    for (const z of ziele) {
      const f = nachfolger(steps, i, z, st);
      if (f.art === 'schritt' || f.art === 'ausstieg') hinein(f.index, i);
      else if (f.art === 'zweigende') hinein(st.lage[i]!.block.ende, i);
    }
  }
  return new Set([...erreicht].map((i) => steps[i].id));
}

/**
 * Geplante Dauer eines Blocks: der längste Zweig im Regelweg (erste Antworten)
 * mit den Fristen des Basisplans. Dazu je Zweig die Schritte dieses Wegs.
 */
function blockPlan(
  steps: RunStep[],
  st: Struktur,
  blockId: ID,
  basisFrist: (id: ID) => number | null,
): { dauer: number; regelweg: Set<ID>; zweige: { erster: ID; dauer: number }[] } {
  const block = st.bloecke.get(blockId);
  const regelweg = new Set<ID>();
  const zweige: { erster: ID; dauer: number }[] = [];
  if (!block) return { dauer: 0, regelweg, zweige };
  let dauer = 0;
  for (const zweig of block.zweige) {
    let summe = 0;
    const besucht = new Set<number>();
    let i: number | undefined = zweig[0];
    while (i !== undefined && !besucht.has(i)) {
      besucht.add(i);
      const s = steps[i];
      const b = basisFrist(s.id);
      if (b !== null) {
        summe += b;
        regelweg.add(s.id);
      }
      const ziel = s.typ === 'entscheidung' && s.antworten.length > 0 ? s.antworten[0].ziel : s.naechster;
      const f = nachfolger(steps, i, ziel, st);
      i = f.art === 'schritt' ? f.index : undefined;
    }
    dauer = Math.max(dauer, summe);
    zweige.push({ erster: steps[zweig[0]].id, dauer: summe });
  }
  return { dauer, regelweg, zweige };
}

/* ------------------------------------------------------------------ */
/* Freie Tage seit dem Basisplan                                       */
/* ------------------------------------------------------------------ */

/**
 * Wie viele der heutigen freien Tage bis `bis` höchstens neu sind, also dem
 * Basisplan nicht bekannt waren. Der Basisplan hält seine freien Tage nicht
 * fest, wohl aber ihre Zahl: Ohne freie Tage nachgerechnet endete er um so
 * viele Werktage früher. Reicht diese Zahl für die gesetzlichen Feiertage in
 * seiner Spanne, gelten sie als bekannt und sind nicht neu – Jahr für Jahr,
 * denn eingetragen werden sie je Jahr. Sonst (etwa ein Projekt, das keine
 * Feiertage eingetragen hatte) könnte jeder heutige freie Tag neu sein.
 *
 * Zu niedrig ist die Zahl in einem seltenen Fall: Kannte der Basisplan keine
 * Feiertage, aber mindestens so viele andere freie Tage, gelten Feiertage, die
 * erst später nachgetragen wurden, als bekannt.
 */
function neueFreieTageHoechstens(basis: Basisplan, run: PlanRun, rahmen: Zeitrahmen, bis: ISODate): number {
  const planEnde = basis.planEnde ?? basis.anker;
  const ohneFreieTage = basisplanEnde(basis, run, eingangSollDesBasisplans(basis, run), []);
  let damals = ohneFreieTage ? tage(ohneFreieTage, planEnde, { feiertage: [] }) : 0;
  const bekannt = new Set<ISODate>();
  for (let jahr = Number(basis.anker.slice(0, 4)); jahr <= Number(planEnde.slice(0, 4)); jahr++) {
    const gesetzlich = feiertageMoBisFr(jahr, jahr).filter((d) => d > basis.anker && d <= planEnde);
    if (gesetzlich.length > damals) break;
    damals -= gesetzlich.length;
    for (const d of gesetzlich) bekannt.add(d);
  }
  return rahmen.feiertage.filter((d) => d > basis.anker && d <= bis && !bekannt.has(d)).length;
}

/* ------------------------------------------------------------------ */
/* Ausführungen sammeln                                                */
/* ------------------------------------------------------------------ */

interface Roh extends NachweisAusfuehrung {
  /** Reihenfolge bei gleichen Daten (Historie, laufender Durchlauf, Prognose). */
  seq: number;
  /** Rechengrößen: Eingang und Ist ohne Lücken. */
  e: ISODate;
  i: ISODate;
  /** Ende für die Kette (= Ist). */
  ende: ISODate;
  /** Ab wann die Nachfolger zählen (`abschlussFuerNachfolger`): Ist, mindestens Eingang – am ersten Schritt das Ist. */
  fertig: ISODate;
  /** Erster Schritt des Laufs im ersten Durchlauf. */
  anfang: boolean;
  /** Position in der Abschlussreihenfolge. */
  pos: number;
  /** Nur frühere Durchläufe (Historie): wodurch die Ausführung ihre Geltung verlor. */
  endeGrund?: SchrittDurchlauf['grund'];
  /** Dazu der Zeitpunkt – alle Schritte eines Wieder öffnens tragen denselben (siehe oeffnungVon). */
  beendetAm?: string;
  /** Abgeschlossen, bevor der Basisplan festgelegt wurde – ihr Soll kennt nur die freien Tage davor (siehe kalenderVorBasis). */
  vorBasisplan?: boolean;
  /** Was anstand, als dieser Schritt davor eingefügt wurde (RunStep.unterbrochen, siehe uebergabePosten). */
  unterbrochen?: Unterbrechung[];
}

const spaeter = (a: ISODate, b: ISODate) => (a > b ? a : b);

/** „übersprungen“ bzw. „übersprungen, weiter wie bei „Nein““ – null, wenn die Ausführung nicht übersprungen ist. */
const uebersprungen = (a: Pick<NachweisAusfuehrung, 'zustand' | 'antwortAngabe'>): string | null =>
  a.zustand === 'uebersprungen' ? ['übersprungen', a.antwortAngabe].filter(Boolean).join(', ') : null;

/** „voraussichtlich „Nein““ – an einer noch offenen Entscheidung ist die Antwort nur der Weg, den die Prognose annimmt; sonst null. */
const angenommen = (a: Pick<NachweisAusfuehrung, 'zustand' | 'antwort'>): string | null =>
  a.antwort && (a.zustand === 'laufend' || a.zustand === 'prognose') ? `voraussichtlich „${a.antwort}“` : null;

/**
 * Wie die auslösende Entscheidung ausging, im Text eines Postens: „ (Nein)“, „ (übersprungen, weiter wie bei „Nein“)“,
 * noch offen „ (voraussichtlich „Nein“)“.
 */
const nachKlammer = (a: Pick<NachweisAusfuehrung, 'zustand' | 'antwortAngabe' | 'antwort'>): string => {
  const ausgang = uebersprungen(a) ?? angenommen(a) ?? a.antwort;
  return ausgang ? ` (${ausgang})` : '';
};

/** Sortierschlüssel der Abschlussreihenfolge. */
interface Folge {
  fertig: ISODate;
  e: ISODate;
  i: ISODate;
  /** Erste Ausführung des Laufs (erster Schritt im ersten Durchlauf) – bei gleichen Daten vorn. */
  anfang: boolean;
  durchlauf: number;
  seq: number;
}

/**
 * Abschlussreihenfolge: die erste Ausführung des Laufs vorn (an ihr hängt der
 * Vergleich mit dem Basisplan), sonst nach Abschluss (`fertig`: Ist, mindestens
 * Eingang) und Eingang; bei gleichen Daten der frühere Durchlauf, dann
 * Historie vor laufendem Durchlauf vor Prognose. Die Summe der Posten hängt
 * von der Reihenfolge gleichzeitiger Ausführungen nicht ab.
 */
function vergleich(a: Folge, b: Folge): number {
  if (a.anfang !== b.anfang) return a.anfang ? -1 : 1;
  if (a.fertig !== b.fertig) return a.fertig < b.fertig ? -1 : 1;
  if (a.e !== b.e) return a.e < b.e ? -1 : 1;
  if (a.durchlauf !== b.durchlauf) return a.durchlauf - b.durchlauf;
  return a.seq - b.seq;
}

/* ------------------------------------------------------------------ */
/* Terminnachweis                                                      */
/* ------------------------------------------------------------------ */

/**
 * Terminnachweis eines Laufs (reine Funktion). `rollen` und `kontakte` sind
 * die des Projekts (Seite und Person offener Ausführungen), `doc` ist der
 * Eintrag des Laufs (Eingang Soll, Gewerk).
 */
export function terminnachweis(
  run: PlanRun,
  project: Pick<Project, 'settings'> | undefined,
  rollen: Role[],
  kontakte: Contact[],
  doc: Pick<PlanDocument, 'eingangSoll' | 'gewerk'> | undefined,
  heute: ISODate = today(),
): Terminnachweis {
  const rahmen = zeitrahmen(project);
  const t = (a: ISODate, b: ISODate) => tage(a, b, rahmen);
  const gewerk = doc?.gewerk ?? '';
  const warnungen: string[] = [];
  const basis = run.basis;
  if (!basis) warnungen.push('Für diesen Planlauf ist kein Basisplan festgelegt – der Gesamtverzug lässt sich nicht bestimmen.');
  else if (!basis.planEnde) warnungen.push('Das geplante Ende des Basisplans ließ sich nicht berechnen (der Regelweg endet nicht).');
  const basisFrist = (id: ID): number | null => (basis ? (basis.fristen[id] ?? null) : null);
  const steps = run.steps;
  const st = strukturVon(steps);
  const regel = regelErreichbar(steps, st);
  const schrittVon = new Map(steps.map((s) => [s.id, s]));
  const verlauf = verfolgen(steps);
  const verlaufIndex = new Map(verlauf.schritte.map((s, i) => [s.id, i]));
  // Erste Schritte des Laufs (ohne Vorgänger): Listenanfang bzw. Zweiganfänge eines Blocks am Anfang
  const anfang = new Set<ID>(
    steps.length === 0 ? [] : st.lage[0] ? st.lage[0].block.zweige.map((z) => steps[z[0]].id) : [steps[0].id],
  );
  // Trat ein neuer Index an die Stelle des Laufs, gilt das Eingang Soll von damals (eingangSollFest)
  const eingangSoll = eingangSollDesLaufs(run, doc);
  const seiteOffen = (s: Pick<RunStep, 'roleName'>) => seiteFuerSchritt(s.roleName, rollen, gewerk);
  /** Person mit Firma (personMitFirma) – Momentaufnahme `name`, sonst der heutige Name. */
  const person = (contactId: ID | null, name?: string) => {
    const kontakt = contactId ? kontakte.find((c) => c.id === contactId) : undefined;
    return personMitFirma(name ?? kontaktName(kontakt), kontakt);
  };

  /** Art der ersten abgeschlossenen Ausführung eines Schritts (spätere sind Nacharbeit, siehe unten). */
  const artVon = (stepId: ID): AusfuehrungsArt => {
    if (basis && basisFrist(stepId) === null) return 'planaenderung';
    return regel.has(stepId) ? 'regel' : 'nacharbeit';
  };

  const roh: Roh[] = [];
  const hinzu = (
    a: Omit<Roh, 'schluessel' | 'art' | 'basisFrist' | 'dauer' | 'abweichung' | 'e' | 'i' | 'ende' | 'fertig' | 'mitEingangSoll' | 'anfang' | 'pos' | 'ausloeser' | 'terminwirksam'>,
  ) => {
    const ist = a.ist ?? a.soll ?? a.eingang;
    if (!ist) return;
    const e = a.eingang ?? a.soll ?? ist;
    const istAnfang = anfang.has(a.stepId) && a.durchlauf === 1 && a.blockDurchgang === 1;
    const mitEingangSoll = istAnfang && eingangSoll !== null;
    const offen = a.zustand === 'laufend' || a.zustand === 'prognose' || a.zustand === 'abbruch';
    const abw = a.soll ? t(a.soll, ist) : 0;
    roh.push({
      ...a,
      ist,
      schluessel: `${a.stepId}#${a.durchlauf}`,
      art: artVon(a.stepId),
      basisFrist: basis ? basisFrist(a.stepId) : a.frist,
      dauer: mitEingangSoll ? null : t(e, ist),
      abweichung: offen ? Math.max(0, abw) : abw,
      e,
      i: ist,
      ende: ist,
      fertig: abschlussFuerNachfolger({ istDatum: ist, eingangIst: e }, istAnfang) ?? ist,
      mitEingangSoll,
      anfang: istAnfang,
      pos: 0,
      ausloeser: null,
      terminwirksam: false,
    });
  };

  // Festlegung des Basisplans als Zeitpunkt und Tag ('' ohne Basisplan – dann liegt nichts davor)
  const festgelegtAm = basis?.festgelegtAm ?? '';
  const festgelegtTag = basis ? toISO(new Date(basis.festgelegtAm)) : '';

  // Frühere Durchläufe
  steps.forEach((s, k) => {
    for (const h of s.historie ?? []) {
      if (!h.ist || (h.status !== 'erledigt' && h.status !== 'uebersprungen')) continue;
      hinzu({
        stepId: s.id,
        durchlauf: h.durchlauf,
        blockDurchgang: h.blockDurchgang ?? 1,
        name: h.name,
        roleName: h.roleName,
        seite: h.seite,
        kontaktName: person(h.contactId, h.kontaktName),
        parallel: s.parallel ?? null,
        zustand: h.status === 'erledigt' ? 'erledigt' : 'uebersprungen',
        eingang: h.eingang,
        eingangGeschaetzt: h.eingangGeschaetzt,
        soll: h.soll,
        sollManuell: h.sollManuell,
        sollGrund: h.sollManuell ? (h.sollGrund ?? '') : '',
        sollSeite: h.sollManuell ? (h.sollSeite ?? null) : null,
        ist: h.ist,
        frist: h.fristTage,
        antwort: h.antwort,
        antwortAngabe: antwortAngabe(h.status === 'uebersprungen', h.antwort, s.antworten),
        antwortNacharbeit: h.antwortNacharbeit,
        // Nicht festgelegt zählt (und heißt) Planer, wie in ursacheVon
        nacharbeitSeite: h.antwortNacharbeit ? (h.nacharbeitSeite ?? 'planer') : null,
        verzugZuordnung: h.verzugZuordnung ?? [],
        seq: (Date.parse(h.beendetAm) || 0) / 1000 + k / 1000 - 1e12,
        endeGrund: h.grund,
        beendetAm: h.beendetAm,
        // Wann erledigt wurde, ist hier nicht gespeichert – spätestens beim Ende des Durchlaufs, sonst entscheidet das Ist
        vorBasisplan: h.beendetAm < festgelegtAm || h.ist < festgelegtTag,
        unterbrochen: h.unterbrochen,
      });
    }
  });
  // Laufender Durchlauf: abgeschlossene Schritte
  steps.forEach((s, k) => {
    if (!istErledigt(s) || !s.istDatum) return;
    const antwort = s.typ === 'entscheidung' ? (s.antworten.find((a) => a.id === s.gewaehlteAntwortId) ?? s.antworten[0]) : undefined;
    hinzu({
      stepId: s.id,
      durchlauf: s.durchlauf ?? 1,
      blockDurchgang: s.blockDurchgang ?? 1,
      name: s.name,
      roleName: s.abschlussInfo?.roleName ?? s.roleName,
      seite: s.abschlussInfo ? s.abschlussInfo.seite : seiteOffen(s),
      kontaktName: person(s.contactId, s.abschlussInfo?.kontaktName),
      parallel: s.parallel ?? null,
      zustand: s.status === 'erledigt' ? 'erledigt' : 'uebersprungen',
      eingang: s.eingangIst ?? s.eingangDatum,
      eingangGeschaetzt: s.eingangGeschaetzt ?? false,
      soll: s.sollDatum,
      sollManuell: s.sollManuell,
      sollGrund: s.sollManuell ? (s.sollGrund ?? '') : '',
      sollSeite: s.sollManuell ? (s.sollSeite ?? null) : null,
      ist: s.istDatum,
      frist: s.fristTage,
      antwort: antwort?.text ?? null,
      antwortAngabe: antwortAngabe(s.status === 'uebersprungen', antwort?.text, s.antworten),
      antwortNacharbeit: antwort?.nacharbeit ?? false,
      nacharbeitSeite: antwort?.nacharbeit ? (s.nacharbeitSeite ?? 'planer') : null,
      verzugZuordnung: s.verzugZuordnung ?? [],
      seq: (verlaufIndex.get(s.id) ?? steps.length + k) + 1e6,
      vorBasisplan: s.abschlussInfo ? s.abschlussInfo.zeitpunkt < festgelegtAm : s.istDatum < festgelegtTag,
      unterbrochen: s.unterbrochen,
    });
  });
  // Laufende und künftige Ausführungen laut Prognose – bei einem abgebrochenen Lauf vom Abbruchtag aus: Was dort
  // anstand, blieb offen (`abbruch`, ohne Antwort); was danach käme, trägt nur die Kette (siehe bisZumAbbruch)
  const laufend = run.status === 'laufend';
  const abgebrochen = run.status === 'abgebrochen';
  const abbruchTag = abgebrochen ? run.abbruchDatum : null;
  /** Die Prognose reicht nicht bis zum Ende – was noch kommt, ist dann unbekannt. */
  let prognoseOffen = abgebrochen && !abbruchTag;
  if (laufend || abbruchTag) {
    const pg = prognose(run, project, { eingangSoll }, abbruchTag ?? heute);
    if (pg.fehler) {
      prognoseOffen = true;
      if (laufend) warnungen.push('Die Prognose endet nicht (Schleife bzw. zu viele Schritte) – das Ende ist unsicher.');
    }
    const anstehend = new Set(aktuelleSchritte(run).map((s) => s.id));
    pg.ausfuehrungen.forEach((a, k) => {
      const s = schrittVon.get(a.stepId);
      const imDurchlauf = Boolean(s && (s.durchlauf ?? 1) === a.durchlauf);
      const jetzt = imDurchlauf && anstehend.has(a.stepId);
      const offenGeblieben = jetzt && abbruchTag !== null;
      // Ein Soll von Hand gilt im laufenden Durchlauf des Schritts – auch an einem
      // Schritt, der noch nicht ansteht (die Prognose erledigt ihn an diesem Soll)
      const vonHand = imDurchlauf && Boolean(s?.sollManuell && s.sollDatum);
      hinzu({
        stepId: a.stepId,
        durchlauf: a.durchlauf,
        blockDurchgang: a.blockDurchgang,
        name: a.name,
        roleName: a.roleName,
        seite: seiteOffen(a),
        kontaktName: s ? person(s.contactId) : '',
        parallel: a.parallel ?? s?.parallel ?? null,
        zustand: offenGeblieben ? 'abbruch' : jetzt ? 'laufend' : 'prognose',
        eingang: a.eingang,
        eingangGeschaetzt: jetzt ? (s?.eingangGeschaetzt ?? false) : false,
        soll: a.soll,
        sollManuell: vonHand,
        sollGrund: vonHand ? (s?.sollGrund ?? '') : '',
        sollSeite: vonHand ? (s?.sollSeite ?? null) : null,
        ist: a.ist,
        frist: a.frist,
        antwort: offenGeblieben ? null : a.antwort,
        antwortAngabe: antwortAngabe(false, offenGeblieben ? null : a.antwort, s?.antworten ?? []),
        antwortNacharbeit: a.antwortNacharbeit && !offenGeblieben,
        nacharbeitSeite: a.antwortNacharbeit && !offenGeblieben ? 'planer' : null,
        verzugZuordnung: jetzt ? (s?.verzugZuordnung ?? []) : [],
        seq: k + 2e6,
        unterbrochen: jetzt ? s?.unterbrochen : undefined,
      });
    });
  }

  roh.sort(vergleich);
  roh.forEach((a, k) => (a.pos = k));
  const nachSchluessel = new Map(roh.map((a) => [a.schluessel, a]));

  /*
   * Eine weitere Ausführung eines Schritts ist Nacharbeit – aber nur, wenn es
   * eine frühere abgeschlossene Ausführung gibt. Ein Durchlauf, der begonnen,
   * aber nie abgeschlossen wurde (etwa der anstehende Nachfolger beim Wieder
   * öffnen), hinterlässt einen Historieneintrag ohne Ist und erhöht den
   * Durchlauf; die erste tatsächliche Ausführung zählt dann wie im ersten
   * Durchlauf gegen den Basisplan.
   */
  const vorherVon = new Map<Roh, Roh>();
  for (const a of roh) {
    let vorher: Roh | null = null;
    for (const b of roh) {
      if (b.stepId === a.stepId && b.durchlauf < a.durchlauf && (!vorher || b.durchlauf > vorher.durchlauf)) vorher = b;
    }
    if (vorher) {
      vorherVon.set(a, vorher);
      a.art = 'nacharbeit';
    }
  }

  /**
   * Auslösende Entscheidung einer Nacharbeit: die zuletzt davor mit
   * Nacharbeit-Antwort beendete (im Block bevorzugt im selben Zweig), frühestens
   * mit dem Abschluss der Ausführung, die die Nacharbeit wiederholt (`ab`).
   */
  const ausloeserVon = (
    pos: number,
    eingang: ISODate,
    lage: { parallel: Parallel | null; blockDurchgang: number } | null,
    ab: ISODate | null,
  ): Roh | null => {
    let gefunden: Roh | null = null;
    let imZweig: Roh | null = null;
    for (const d of roh) {
      if (d.pos >= pos || !d.antwortNacharbeit || d.fertig > eingang || (ab !== null && d.fertig < ab)) continue;
      if (!gefunden || d.pos > gefunden.pos) gefunden = d;
      if (
        lage?.parallel &&
        d.parallel?.block === lage.parallel.block &&
        d.parallel.zweig === lage.parallel.zweig &&
        d.blockDurchgang === lage.blockDurchgang &&
        (!imZweig || d.pos > imZweig.pos)
      )
        imZweig = d;
    }
    return imZweig ?? gefunden;
  };
  const ursacheVon = (d: Roh | null): Seite => d?.nacharbeitSeite ?? 'planer';
  const oeffnungen: NachweisOeffnung[] = steps
    .flatMap((s) =>
      (s.historie ?? []).flatMap((h): NachweisOeffnung[] =>
        h.grund === 'wieder_geoeffnet' && h.oeffnungSeite
          ? [
              {
                schluessel: `${s.id}#${h.durchlauf}`,
                stepId: s.id,
                durchlauf: h.durchlauf,
                name: h.name,
                am: h.beendetAm,
                seite: h.oeffnungSeite,
              },
            ]
          : [],
      ),
    )
    .sort((a, b) => a.am.localeCompare(b.am));
  /** Das Wieder öffnen, mit dem eine Ausführung ihre Geltung verlor – null nach einem Rücksprung und ohne gespeicherten Verursacher. */
  const oeffnungVon = (frueher: Roh | null | undefined): NachweisOeffnung | null =>
    frueher?.endeGrund === 'wieder_geoeffnet' ? (oeffnungen.find((o) => o.am === frueher.beendetAm) ?? null) : null;
  for (const a of roh) {
    if (a.art !== 'nacharbeit') continue;
    const vorher = vorherVon.get(a);
    // Erneute Bearbeitung nach „Wieder öffnen“: keine Entscheidung hat sie ausgelöst – die Seite nennt die Öffnung (ohne sie Planer)
    if (vorher?.endeGrund === 'wieder_geoeffnet') continue;
    const d = ausloeserVon(a.pos, a.e, a, vorher ? vorher.fertig : null);
    if (d) a.ausloeser = { schluessel: d.schluessel, name: d.name, ausgang: uebersprungen(d) ?? angenommen(d) ?? d.antwortAngabe };
  }

  /* -------- Einheiten: Einzelausführungen und Blockdurchgänge -------- */

  interface Einheit extends Folge {
    art: 'einzel' | 'block';
    ausf: Roh[];
    block: ID | null;
    blockDurchgang: number;
    ende: ISODate;
    pos: number;
  }
  const einheiten: Einheit[] = [];
  const bloeckeNachSchluessel = new Map<string, Einheit>();
  for (const a of roh) {
    if (!a.parallel || !st.bloecke.has(a.parallel.block)) {
      einheiten.push({
        art: 'einzel', ausf: [a], block: null, blockDurchgang: 1, e: a.e, i: a.i, ende: a.i, fertig: a.fertig,
        anfang: a.anfang, durchlauf: a.durchlauf, seq: a.seq, pos: 0,
      });
      continue;
    }
    const k = `${a.parallel.block}#${a.blockDurchgang}`;
    const vorhanden = bloeckeNachSchluessel.get(k);
    if (vorhanden) {
      vorhanden.ausf.push(a);
      if (a.e < vorhanden.e) vorhanden.e = a.e;
      vorhanden.ende = spaeter(vorhanden.ende, a.i);
      vorhanden.i = vorhanden.ende;
      vorhanden.fertig = spaeter(vorhanden.fertig, a.fertig);
      vorhanden.anfang = vorhanden.anfang || a.anfang;
      vorhanden.durchlauf = Math.min(vorhanden.durchlauf, a.durchlauf);
      vorhanden.seq = Math.min(vorhanden.seq, a.seq);
    } else {
      const neu: Einheit = {
        art: 'block',
        ausf: [a],
        block: a.parallel.block,
        blockDurchgang: a.blockDurchgang,
        e: a.e,
        i: a.i,
        ende: a.i,
        fertig: a.fertig,
        anfang: a.anfang,
        durchlauf: a.durchlauf,
        seq: a.seq,
        pos: 0,
      };
      bloeckeNachSchluessel.set(k, neu);
      einheiten.push(neu);
    }
  }
  /** Ausführungen eines Blocks je Zweig, in Abschlussreihenfolge. */
  const zweigeVon = (u: Einheit) => {
    const nummern = [...new Set(u.ausf.map((a) => a.parallel!.zweig))].sort((x, y) => x - y);
    return nummern.map((zweig) => ({ zweig, ausf: u.ausf.filter((a) => a.parallel!.zweig === zweig) }));
  };
  // Ein Block endet mit dem Abschluss seines spätesten Zweigs
  for (const u of einheiten) {
    if (u.art === 'block') u.ende = zweigeVon(u).reduce((x, z) => spaeter(x, z.ausf[z.ausf.length - 1].i), u.e);
  }
  /*
   * Terminbestimmende Kette: Auf oberster Ebene und in jedem Zweig folgen die
   * Ausführungen in Abschlussreihenfolge aufeinander – jede beginnt mit dem
   * Abschluss der vorigen. Liegt ein Eingang vor dem Abschluss der vorigen
   * (etwa ein Ist vor dem Eingang), ergibt sich eine negative Übergabe, also ein
   * Zeitgewinn; die Summe bleibt so stets genau.
   */
  einheiten.sort(vergleich);
  einheiten.forEach((u, k) => (u.pos = k));
  const ende = einheiten.length > 0 ? einheiten[einheiten.length - 1].ende : null;

  /* -------- Posten -------- */

  let posten: NachweisPosten[] = [];
  const bloecke: BlockBilanz[] = [];
  const prognoseVon = (a: Roh) => a.zustand === 'laufend' || a.zustand === 'prognose';
  const neuerPosten = (
    liste: NachweisPosten[],
    a: Roh,
    art: PostenArt,
    wert: number,
    seite: Seite | null,
    text: string,
  ) => {
    if (wert === 0) return;
    if (wert < 0) {
      liste.push({ art: 'zeitgewinn', schluessel: a.schluessel, text, tage: -wert, gezaehlt: 0, seite: null, prognose: prognoseVon(a) });
      return;
    }
    liste.push({ art, schluessel: a.schluessel, text, tage: wert, gezaehlt: 0, seite, prognose: prognoseVon(a) });
  };

  /** Summe der Kalender-Abweichungen außerhalb paralleler Blöcke (geht in `kalenderLauf` ein). */
  let kalenderAusfuehrungen = 0;
  /** Davon an Ausführungen, die schon vor der Festlegung des Basisplans abgeschlossen waren. */
  let kalenderVorher = 0;
  /**
   * Soll ohne Eingriff von Hand, das von Eingang + Frist mit den heutigen
   * freien Tagen abweicht: Es ist mit den damaligen festgehalten (erledigt,
   * frühere Durchläufe) – „Kalender geändert“, Vorgabe Auftraggeber.
   * Außerhalb eines Blocks geht der Betrag in `kalenderLauf` ein (dort
   * verrechnet mit dem nachgerechneten Ende des Basisplans); im Block zählt er
   * wie die übrigen Posten nur bis zum Blockverzug (ein früheres Soll steckt
   * dort schon im Blockverzug).
   */
  const kalenderVerschoben = (liste: NachweisPosten[], a: Roh, wert: number, imBlock: boolean) => {
    if (wert === 0) return;
    if (!imBlock) {
      kalenderAusfuehrungen += wert;
      if (a.vorBasisplan) kalenderVorher += wert;
      return;
    }
    if (wert > 0) {
      liste.push({
        art: 'kalender',
        schluessel: a.schluessel,
        text: 'Soll mit den damaligen freien Tagen festgehalten',
        tage: wert,
        gezaehlt: 0,
        seite: 'auftraggeber',
        prognose: prognoseVon(a),
      });
    }
  };

  /** Tage, die erst nach dem Abbruchtag angefallen wären: Teil der Kette, nicht des Nachweises. */
  const nachAbbruch = new Set<NachweisPosten>();
  const nurKette = (p: NachweisPosten) =>
    nachAbbruch.has(p) || (abbruchTag !== null && nachSchluessel.get(p.schluessel)?.zustand === 'prognose');
  const summeTage = (liste: NachweisPosten[]) => liste.reduce((s, p) => s + (p.art === 'zeitgewinn' ? -p.tage : p.tage), 0);
  /**
   * Eigene Posten (ohne die Übergabe davor) eines beim Abbruch offenen
   * Schritts. In einem laufenden Lauf reichen sie bis zu seinem Soll bzw. bis
   * heute; hier zählt nur, was bis zum Abbruchtag angefallen ist:
   * * Frist der Nacharbeit, Fristverlängerung, Soll von Hand und verschobener
   *   erster Termin mit den bis dahin verstrichenen Tagen – was fehlt, fehlt
   *   vom Ende her, also zuerst am Soll von Hand. Die übrigen Tage bleiben als
   *   `nachAbbruch` in der Liste, damit ein Block sie wie im laufenden Lauf
   *   verteilt.
   * * Ein nie beendeter Schritt gewinnt keine Zeit: Ein vorgezogenes Soll steht
   *   als Zeitgewinn nur, wenn es überschritten ist, und nie mit mehr Tagen,
   *   als dieser Schritt an Verzug hat.
   *
   * `rundung`: noch nicht verstrichener Tag aus der Übergabe (Frist 0 an einem
   * arbeitsfreien Tag, siehe postenVon).
   */
  const bisZumAbbruch = (liste: NachweisPosten[], a: Roh, rundung = 0): NachweisPosten[] => {
    if (a.zustand !== 'abbruch' || !abbruchTag) return liste;
    const wieLaufend = summeTage(liste);
    const angefallen = Math.max(0, wieLaufend - Math.max(0, t(abbruchTag, a.i)));
    /** Nimmt von den Posten der Arten `arten` der Reihe nach zusammen `n` Tage weg. */
    const kuerzen = (arten: PostenArt[], n: number) => {
      for (const p of arten.flatMap((art) => liste.filter((x) => x.art === art))) {
        const weg = Math.min(p.tage, n);
        p.tage -= weg;
        n -= weg;
      }
    };
    if (a.abweichung > 0) {
      kuerzen(['zeitgewinn'], angefallen - wieLaufend);
    } else {
      kuerzen(['zeitgewinn'], Infinity);
      kuerzen(['soll_hand', 'planaenderung', 'nacharbeit', 'erster_termin'], summeTage(liste) - angefallen);
    }
    const bleibt = liste.filter((p) => p.tage > 0);
    const danach = wieLaufend - angefallen + rundung;
    if (danach > 0) {
      const rest: NachweisPosten = {
        art: 'frist', schluessel: a.schluessel, text: '', tage: danach, gezaehlt: 0, seite: null, prognose: true,
      };
      nachAbbruch.add(rest);
      bleibt.push(rest);
    }
    return bleibt;
  };

  /**
   * Posten der Tage `von` bis `bis`, die ein unterbrochener Schritt schon lag.
   * **Allein hier entsteht ihre vorbelegte Seite:** die des Vorgängers wie bei
   * der Übergabelücke, umzuordnen mit „Zuordnen …“. Seite und Soll des
   * unterbrochenen Schritts (`x.seite`, `x.soll`) sind dafür mitgespeichert,
   * dass sich diese Tage auch nach ihnen zurechnen oder teilen ließen.
   */
  const unterbrochenPosten = (liste: NachweisPosten[], a: Roh, x: Unterbrechung, von: ISODate, bis: ISODate, vorSeite: Seite | null) =>
    neuerPosten(liste, a, 'unterbrochen', t(von, bis), vorSeite, unterbrochenText(x, von, bis, kontakte));

  /**
   * Übergabe vor einer Ausführung: vom Abschluss des Vorgängers (`vorEnde`) bis
   * zum Eingang (`eingang`), dazu `zusatz` Tage Rundung. Lag in dieser Zeit ein
   * Schritt, den der eingefügte `a` unterbrach, gehören die gemeinsamen Tage
   * ihm – von hinten, jeder Tag einmal; was übrig bleibt, ist die
   * Übergabelücke. Gezählt ist stets die Überschneidung: So stimmt die Summe
   * auch, wenn Eingang oder Vorgänger danach geändert wurden.
   */
  const uebergabePosten = (
    liste: NachweisPosten[],
    a: Roh,
    vorEnde: ISODate,
    eingang: ISODate,
    zusatz: number,
    seite: Seite | null,
    vorSeite: Seite | null,
    text: string,
  ) => {
    const teile: { x: Unterbrechung; von: ISODate; bis: ISODate }[] = [];
    let zeiger = eingang;
    for (const x of [...(a.unterbrochen ?? [])].reverse()) {
      const von = spaeter(x.eingang, vorEnde);
      const bis = x.bis < zeiger ? x.bis : zeiger;
      if (von >= bis) continue;
      teile.unshift({ x, von, bis });
      zeiger = von;
    }
    const gelegen = teile.reduce((s, teil) => s + t(teil.von, teil.bis), 0);
    neuerPosten(liste, a, 'uebergabe', t(vorEnde, eingang) + zusatz - gelegen, seite, text);
    for (const teil of teile) unterbrochenPosten(liste, a, teil.x, teil.von, teil.bis, vorSeite);
  };

  /**
   * Posten einer Ausführung samt der Übergabe davor (ab `vorEnde`, dem Ende des
   * Vorgängers): Soll von Hand bzw. verschobenes Soll, und – je nachdem, ob ihre Frist geplant war (`geplant`)
   * – Friständerung + Abweichung oder Nacharbeit/Planänderung + Überschreitung.
   */
  const postenVon = (a: Roh, geplant: boolean, vorEnde: ISODate, vorSeite: Seite | null, imBlock: boolean): NachweisPosten[] => {
    const davor: NachweisPosten[] = [];
    const liste: NachweisPosten[] = [];
    const fs = fristSoll(a.e, a.frist, rahmen);
    const rundung = t(a.e, fs) - a.frist; // Frist 0 an einem arbeitsfreien Tag
    // Beim Abbruch offen: Lag der Abbruch noch in der arbeitsfreien Zeit, ist dieser Tag nicht angefallen
    const nichtAngefallen = a.zustand === 'abbruch' && abbruchTag ? Math.max(0, rundung - Math.max(0, t(a.e, abbruchTag))) : 0;
    uebergabePosten(
      davor,
      a,
      vorEnde,
      a.e,
      rundung - nichtAngefallen,
      a.eingangGeschaetzt ? null : vorSeite,
      vorSeite,
      a.eingangGeschaetzt
        ? 'Eingang bei der Umstellung geschätzt (Altbestand) – Zeit seit dem Vorgänger'
        : 'Eingang später als der Abschluss des Vorgängers',
    );
    const sollVerschoben = a.soll ? t(fs, a.soll) : 0;
    if (a.sollManuell) neuerPosten(liste, a, 'soll_hand', sollVerschoben, sollHandSeite(a), sollHandText(a));
    else kalenderVerschoben(liste, a, sollVerschoben, imBlock);
    const abw = a.soll ? t(a.soll, a.i) : 0;
    if (geplant) {
      const b = a.basisFrist ?? a.frist;
      neuerPosten(liste, a, 'planaenderung', a.frist - b, 'auftraggeber', `Frist gegenüber dem Basisplan geändert (${b} → ${a.frist})`);
      neuerPosten(liste, a, 'frist', abw, a.seite, abw >= 0 ? 'Frist überschritten' : 'Vor dem Soll erledigt');
    } else {
      const zusatz = a.frist + Math.min(0, abw);
      if (a.art === 'planaenderung') {
        neuerPosten(liste, a, 'planaenderung', zusatz, 'auftraggeber', ZUSATZ_SCHRITT_TEXT);
      } else {
        const ausloeser = a.ausloeser ? nachSchluessel.get(a.ausloeser.schluessel) ?? null : null;
        const oeffnung = oeffnungVon(vorherVon.get(a));
        neuerPosten(
          liste,
          a,
          'nacharbeit',
          zusatz,
          oeffnung?.seite ?? ursacheVon(ausloeser),
          ausloeser
            ? `Nacharbeit nach „${ausloeser.name}“${nachKlammer(ausloeser)}`
            : `Nacharbeit (erneute Bearbeitung${oeffnung ? ` ab „${oeffnung.name}“` : ''})`,
        );
      }
      if (abw > 0) neuerPosten(liste, a, 'frist', abw, a.seite, 'Frist überschritten');
    }
    return [...davor, ...bisZumAbbruch(liste, a, nichtAngefallen)];
  };

  /** Seite einer Einheit für die Übergabe danach: die der zuletzt fertigen Ausführung. */
  const seiteNach = (u: Einheit | null): Seite | null => {
    if (!u) return null;
    let letzte = u.ausf[0];
    for (const a of u.ausf) if (a.i > letzte.i || (a.i === letzte.i && a.pos > letzte.pos)) letzte = a;
    return letzte.seite;
  };

  const zaehlen = (liste: NachweisPosten[]) => {
    for (const p of liste) p.gezaehlt = p.tage;
  };

  /**
   * Liegt der geplante Abschluss des ersten Schritts (etwa das Eingang Soll)
   * auf einem arbeitsfreien Tag, rollt im Basisplan eine folgende Frist 0 auf
   * den nächsten Arbeitstag – ein Tag, den der Lauf nicht braucht, wenn der
   * erste Schritt an einem Arbeitstag endet. Nur dort kann der Basisplan so
   * runden; alle späteren Termine des Basisplans liegen auf Arbeitstagen.
   */
  const planRundung = (stepId: ID, geplant: ISODate): number => {
    let i = st.index.get(stepId);
    if (i === undefined || st.lage[i]) return 0;
    // Nachfolger im Regelweg – eingefügte Schritte (nicht im Basisplan) gab es damals nicht
    let f: ReturnType<typeof nachfolger> | null = null;
    for (let n = 0; n < steps.length; n++) {
      const s = steps[i];
      const ziel = s.typ === 'entscheidung' && s.antworten.length > 0 ? s.antworten[0].ziel : s.naechster;
      f = nachfolger(steps, i, ziel, st);
      if (f.art !== 'schritt' || st.lage[f.index] || !basis || basisFrist(steps[f.index].id) !== null) break;
      i = f.index;
    }
    if (!f || f.art !== 'schritt') return 0;
    const frist = (id: ID) => (basis ? basisFrist(id) : null) ?? schrittVon.get(id)?.fristTage ?? 0;
    const rundung = (id: ID) => t(geplant, fristSoll(geplant, frist(id), rahmen)) - frist(id);
    const lage = st.lage[f.index];
    if (!lage) return rundung(steps[f.index].id);
    const plan = blockPlan(steps, st, lage.block.id, (id) => (basis ? basisFrist(id) : (schrittVon.get(id)?.fristTage ?? null)));
    return plan.zweige.reduce((m, z) => Math.max(m, z.dauer + rundung(z.erster)), 0) - plan.dauer;
  };

  /**
   * Geplantes Soll eines ersten Schritts (Frist `frist` im Basisplan) laut
   * Basisplan: das Eingang Soll – auch vor dem Start des Laufs, der Basisplan
   * rechnet immer ab dort (basisplanFestlegen) –, sonst Anker + Frist.
   */
  const basisErsterSoll = (frist: number): ISODate | null => {
    if (!basis) return null;
    const mitSoll = eingangSollDesBasisplans(basis, run);
    return mitSoll ? mitSoll : fristSoll(basis.anker, frist, rahmen);
  };

  /**
   * Erster Schritt, der erst nach dem Basisplan ganz vorn eingefügt wurde
   * (ohne Eingang Soll am Basisplan – mit einem gilt es ihm): Der Basisplan
   * beginnt am Anker mit dem Schritt danach, die Zeit des neuen kommt hinzu.
   */
  const vornEingefuegt = (a: Roh): boolean =>
    basis !== null && a.basisFrist === null && eingangSollDesBasisplans(basis, run) === null;

  /**
   * Posten eines ersten Schritts – des ersten Einzelschritts bzw. eines
   * Zweiganfangs mit Eingang Soll, wenn der Lauf mit einem Block beginnt. Er
   * wird nicht an Eingang + Frist gemessen, sondern an seinem geplanten Soll
   * laut Basisplan: Verschiebung des Termins, Soll von Hand, Abweichung vom Soll.
   */
  const postenErster = (a: Roh, imBlock: boolean): NachweisPosten[] => {
    const liste: NachweisPosten[] = [];
    const geplant = basisErsterSoll(a.basisFrist ?? a.frist);
    // Das Soll ohne Eingriff von Hand – mit Eingang Soll dieses selbst
    const ohneHand = a.sollManuell
      ? a.mitEingangSoll && eingangSoll
        ? eingangSoll
        : fristSoll(a.e, a.frist, rahmen)
      : (a.soll ?? a.i);
    // Ohne Eingang Soll: Eingang + Frist mit den heutigen freien Tagen – ein davon
    // abweichendes, beim Erledigen festgehaltenes Soll ist „Kalender geändert“.
    // Hatte der Eintrag ein Eingang Soll (der Basisplan nennt es) und wurde es
    // geleert, hält eine frühere Ausführung noch dieses Datum fest – kein freier
    // Tag hat es verschoben
    const ausEingangSoll =
      a.endeGrund !== undefined && eingangSoll === null && basis !== null && eingangSollDesBasisplans(basis, run) !== null;
    const regelSoll =
      !a.sollManuell && !a.mitEingangSoll && !ausEingangSoll && a.soll ? fristSoll(a.e, a.frist, rahmen) : ohneHand;
    if (geplant) {
      neuerPosten(
        liste,
        a,
        'erster_termin',
        t(geplant, regelSoll),
        'auftraggeber',
        a.mitEingangSoll ? 'Eingang Soll gegenüber dem Basisplan verschoben' : 'Termin des ersten Schritts gegenüber dem Basisplan verschoben',
      );
      if (basis && vornEingefuegt(a)) neuerPosten(liste, a, 'planaenderung', t(basis.anker, geplant), 'auftraggeber', ZUSATZ_SCHRITT_TEXT);
    }
    kalenderVerschoben(liste, a, t(regelSoll, ohneHand), imBlock);
    if (a.sollManuell && a.soll) neuerPosten(liste, a, 'soll_hand', t(ohneHand, a.soll), sollHandSeite(a), sollHandText(a));
    // Gemessen wird am Soll von Hand, sonst am Soll ohne Eingriff – die drei Posten ergeben zusammen geplant → Ist
    const abw = a.soll ? t(a.sollManuell ? a.soll : ohneHand, a.i) : 0;
    neuerPosten(liste, a, 'frist', abw, a.seite, abw >= 0 ? (a.mitEingangSoll ? 'Eingang nach dem Eingang Soll' : 'Frist überschritten') : 'Vor dem Soll erledigt');
    return liste;
  };

  /**
   * Ende des Vorgängers für die Übergabe danach: Ein beim Abbruch offener
   * Schritt reicht nur bis zum Abbruchtag – auch, wenn nach ihm schon Schritte
   * erledigt sind (er war wieder geöffnet).
   */
  const vorgaengerEnde = (d: ISODate) => (abbruchTag && d > abbruchTag ? abbruchTag : d);

  let vorige: Einheit | null = null;
  for (const u of einheiten) {
    const pred = vorige;
    vorige = u;
    const istErste = einheiten[0] === u;
    const vorEnde = pred ? vorgaengerEnde(pred.ende) : u.e;
    const vorSeite = seiteNach(pred);

    if (u.art === 'einzel') {
      const a = u.ausf[0];
      a.terminwirksam = true;
      let liste: NachweisPosten[];
      if (istErste) {
        liste = postenErster(a, false);
        const geplant = basisErsterSoll(a.basisFrist ?? a.frist);
        if (geplant) {
          const rundung = planRundung(a.stepId, basis && vornEingefuegt(a) ? basis.anker : geplant);
          neuerPosten(liste, a, 'zeitgewinn', -rundung, null, 'Basisplan: Frist 0 nach einem arbeitsfreien Tag eingeplant');
        }
        liste = bisZumAbbruch(liste, a);
      } else {
        liste = postenVon(a, a.art === 'regel', vorEnde, vorSeite, false);
      }
      zaehlen(liste);
      posten.push(...liste);
      continue;
    }

    // Paralleler Block
    const blockId = u.block!;
    const plan = blockPlan(steps, st, blockId, (id) => (basis ? basisFrist(id) : (schrittVon.get(id)?.fristTage ?? null)));
    const blockStart = st.bloecke.get(blockId)!.start;
    // Erneuter Blockdurchgang: Nacharbeit nur, wenn ein früherer Durchgang dieses Blocks ausgeführt wurde
    let frueher: Einheit | null = null;
    for (const x of einheiten) {
      if (x.block === blockId && x.blockDurchgang < u.blockDurchgang && (!frueher || x.blockDurchgang > frueher.blockDurchgang)) frueher = x;
    }
    const blockArt: 'regel' | 'nacharbeit' = frueher || !regel.has(steps[blockStart].id) ? 'nacharbeit' : 'regel';
    const ersteAusf = u.ausf.reduce((x, a) => (a.e < x.e || (a.e === x.e && a.pos < x.pos) ? a : x), u.ausf[0]);
    const blockListe: NachweisPosten[] = [];
    /*
     * Beginnt der Lauf mit diesem Block und hat der Eintrag ein Eingang Soll,
     * haben die Zweiganfänge keine Frist, sondern genau dieses Datum (siehe
     * recalcSollDaten) – so rechnet auch der Basisplan. Dann wird jeder
     * Zweiganfang wie ein erster Einzelschritt an seinem geplanten Soll
     * gemessen und der Block an seinem geplanten Ende laut Basisplan, nicht an
     * Beginn + Dauer.
     */
    const anfangMitEingangSoll = istErste && Boolean(basis) && u.ausf.some((a) => a.mitEingangSoll);
    if (istErste && basis && !anfangMitEingangSoll) {
      neuerPosten(blockListe, ersteAusf, 'erster_termin', t(basis.anker, u.e), 'auftraggeber', 'Beginn gegenüber dem Basisplan verschoben');
    }
    uebergabePosten(
      blockListe,
      ersteAusf,
      vorEnde,
      u.e,
      0,
      ersteAusf.eingangGeschaetzt ? null : vorSeite,
      vorSeite,
      'Eingang des Blocks später als der Abschluss des Vorgängers',
    );
    if (blockArt === 'nacharbeit') {
      // Wodurch der frühere Durchgang endete: Grund der zuletzt abgeschlossenen Ausführung darin
      const letzte = frueher ? frueher.ausf.reduce((x, a) => (a.pos > x.pos ? a : x), frueher.ausf[0]) : null;
      const ab = frueher ? frueher.ausf.reduce((x, a) => (a.fertig < x ? a.fertig : x), frueher.ausf[0].fertig) : null;
      const oeffnung = oeffnungVon(letzte);
      const d = letzte?.endeGrund === 'wieder_geoeffnet' ? null : ausloeserVon(ersteAusf.pos, u.e, null, ab);
      neuerPosten(
        blockListe,
        ersteAusf,
        'block_nacharbeit',
        plan.dauer,
        oeffnung?.seite ?? ursacheVon(d),
        d
          ? `Block erneut durchlaufen nach „${d.name}“${nachKlammer(d)}`
          : `Block erneut durchlaufen${oeffnung ? ` ab „${oeffnung.name}“` : ''}`,
      );
    }

    // Zweige: je Zweig seine Ausführungen in Abschlussreihenfolge; die erste
    // Ausführung eines Schritts auf dem Regelweg des Zweigs ist geplant (bzw.
    // im erneuten Durchgang durch die Nacharbeit des Blocks abgedeckt)
    const zweige = zweigeVon(u).map(({ zweig, ausf }) => {
      const gesehen = new Set<ID>();
      const liste: NachweisPosten[] = [];
      let vor: Roh | null = null;
      for (const a of ausf) {
        const grund = plan.regelweg.has(a.stepId) && !gesehen.has(a.stepId);
        gesehen.add(a.stepId);
        if (anfangMitEingangSoll && a.mitEingangSoll) liste.push(...bisZumAbbruch(postenErster(a, true), a));
        else {
          // Künftige Ausführungen schließen lückenlos an – ihre Tage nach dem Abbruch stehen schon am offenen Schritt
          const ab = !vor ? u.e : a.zustand === 'prognose' ? vor.i : vorgaengerEnde(vor.i);
          liste.push(...postenVon(a, grund, ab, vor ? vor.seite : vorSeite, true));
        }
        vor = a;
      }
      return { zweig, ausf, liste, ende: vor ? vor.i : u.e, eigene: summeTage(liste) };
    });
    let massgeblich = zweige[0];
    for (const z of zweige) {
      if (z.ende > massgeblich.ende || (z.ende === massgeblich.ende && z.eigene > massgeblich.eigene)) massgeblich = z;
    }
    const plusTage = (d: ISODate, n: number) => addDays(d, n, true, rahmen.feiertage);
    // Mit Eingang Soll: je Zweig das geplante Soll des Zweiganfangs + die Fristen der übrigen Schritte, davon das späteste
    const geplantesEnde = anfangMitEingangSoll
      ? plan.zweige.reduce<ISODate>((spaetestes, z) => {
          const fristErster = basisFrist(z.erster);
          const soll = basisErsterSoll(fristErster ?? schrittVon.get(z.erster)?.fristTage ?? 0) ?? u.e;
          return spaeter(spaetestes, plusTage(soll, z.dauer - (fristErster ?? 0)));
        }, '')
      : plusTage(u.e, plan.dauer);
    const verzug = t(geplantesEnde, u.ende);
    /** Beim Abbruch war noch ein Zweig offen – der Block wurde nie fertig, also auch nicht früher. */
    const offenGeblieben = u.ausf.some((a) => a.zustand === 'abbruch');
    if (abbruchTag && !offenGeblieben && u.ausf.some((a) => a.zustand === 'prognose')) {
      // Der Block stand beim Abbruch noch bevor. War er schon begonnen (ein Schritt davor wieder geöffnet), stehen seine
      // erledigten Schritte im Nachweis, ohne zu zählen – seinen Verzug trüge erst der künftige Rest
      posten.push(...zweige.flatMap((z) => z.liste));
      continue;
    }
    for (const z of zweige) for (const a of z.ausf) a.terminwirksam = z === massgeblich;
    zaehlen(blockListe);
    if (verzug >= 0) {
      // Von der spätesten Ausführung des maßgeblichen Zweigs rückwärts, bis der
      // Blockverzug erreicht ist; der Rest ist durch den Puffer aufgefangen
      let rest = verzug;
      for (let k = massgeblich.liste.length - 1; k >= 0 && rest > 0; k--) {
        const p = massgeblich.liste[k];
        if (p.art === 'zeitgewinn') continue;
        p.gezaehlt = Math.min(p.tage, rest);
        rest -= p.gezaehlt;
      }
    } else if (!offenGeblieben) {
      blockListe.push({
        art: 'zeitgewinn',
        schluessel: ersteAusf.schluessel,
        text: 'Block früher fertig als geplant',
        tage: -verzug,
        gezaehlt: -verzug,
        seite: null,
        prognose: prognoseVon(ersteAusf),
      });
    }
    let bisAbbruch = 0;
    if (offenGeblieben) {
      // Bis zum Abbruch angefallener Blockverzug: ohne die Tage danach und ohne künftige Ausführungen
      bisAbbruch = massgeblich.liste.reduce((s, p) => s + (nurKette(p) ? 0 : p.gezaehlt), 0);
      // Ein erneuter Durchgang zählt wie jede offene Nacharbeit nur mit den bis dahin verstrichenen Tagen
      const verstrichen = Math.max(0, t(u.e, abbruchTag!) - bisAbbruch);
      for (const p of blockListe) if (p.art === 'block_nacharbeit') p.tage = p.gezaehlt = Math.min(p.tage, verstrichen);
    }
    posten.push(...blockListe, ...zweige.flatMap((z) => z.liste));
    bloecke.push({
      block: blockId,
      blockDurchgang: u.blockDurchgang,
      art: blockArt,
      eingang: u.e,
      geplanteDauer: plan.dauer,
      geplantesEnde,
      ende: offenGeblieben ? abbruchTag! : u.ende,
      verzug: offenGeblieben ? bisAbbruch : verzug,
      massgeblicherZweig: massgeblich.zweig,
      terminwirksam: true,
      prognose: !abbruchTag && u.ausf.some(prognoseVon),
    });
  }

  /* -------- Entfallene Schritte des Basisplans -------- */

  /*
   * Das Plan-Ende des Basisplans enthält die Fristen aller Schritte des
   * Regelwegs (jede Entscheidung mit ihrer ersten Antwort). Führt der Lauf an
   * einem solchen Schritt vorbei – Antwort ohne Nacharbeit, Ausstieg aus einem
   * Block nach vorn –, gibt es keine Ausführung und damit keinen Posten; seine
   * Frist bliebe als „Nicht erklärt“ stehen. Sie ist ein Zeitgewinn, angehängt
   * an die letzte Ausführung des Regelwegs davor (meist die Entscheidung). In
   * einem Block zählt der Blockverzug schon als Ganzes; ein ganz ausgelassener
   * Block entfällt mit seiner geplanten Dauer. Nicht, solange die Prognose das
   * Ende nicht erreicht (auch ein abgebrochener Lauf ohne Abbruchtag) – dort
   * fehlt der Rest des Wegs, er entfällt nicht.
   */
  if (basis?.planEnde && !prognoseOffen) {
    const weg = planEndeImRegelweg(steps, {
      start: run.start,
      eingangSoll,
      feiertage: rahmen.feiertage,
    });
    const letzteVon = new Map<ID, Roh>();
    for (const a of roh) letzteVon.set(a.stepId, a);
    const bloeckeMitAusfuehrung = new Set(einheiten.map((u) => u.block));
    const entfallen = (bezug: Roh, wert: number, text: string) => {
      // Ein beim Abbruch offener Schritt führte noch an nichts vorbei
      if (wert > 0 && bezug.zustand !== 'abbruch') {
        posten.push({ art: 'zeitgewinn', schluessel: bezug.schluessel, text, tage: wert, gezaehlt: wert, seite: null, prognose: prognoseVon(bezug) });
      }
    };
    let bezug: Roh | null = null;
    const gemeldet = new Set<ID>();
    for (const w of weg.fehler ? [] : weg.ausfuehrungen) {
      const ausgefuehrt = letzteVon.get(w.stepId);
      if (ausgefuehrt) {
        if (!bezug || ausgefuehrt.pos > bezug.pos) bezug = ausgefuehrt;
        continue;
      }
      if (gemeldet.has(w.stepId)) continue;
      gemeldet.add(w.stepId);
      const s = schrittVon.get(w.stepId);
      // Ohne Bezug gibt es nichts anzuhängen; Durchläufe aus der Zeit vor der Umstellung sind nicht gespeichert (siehe Warnung unten)
      if (!bezug || !s || (s.durchlauf ?? 1) > (s.historie ?? []).length + 1) continue;
      const block = w.parallel && st.bloecke.has(w.parallel.block) ? w.parallel.block : null;
      if (block) {
        if (bloeckeMitAusfuehrung.has(block)) continue;
        bloeckeMitAusfuehrung.add(block);
        entfallen(bezug, blockPlan(steps, st, block, basisFrist).dauer, 'Paralleler Block des Basisplans entfällt');
      } else {
        entfallen(bezug, basisFrist(w.stepId) ?? 0, `Schritt „${w.name}“ des Basisplans entfällt`);
      }
    }
  }

  // Abgebrochener Lauf: Was nach dem Abbruchtag gekommen wäre, trug nur die Kette
  if (abbruchTag) posten = posten.filter((p) => p.tage > 0 && !nurKette(p));

  /* -------- Zuordnung von Hand und Summen -------- */

  const verteilung: Verteilung[] = [];
  for (const a of roh) {
    const eigene = posten.filter(
      (p) => p.schluessel === a.schluessel && p.art !== 'zeitgewinn' && p.gezaehlt > 0,
    );
    const kapazitaet = eigene.reduce((s, p) => s + p.gezaehlt, 0);
    let rest = kapazitaet;
    for (const anteil of a.verzugZuordnung ?? []) {
      if (!(anteil.tage > 0)) continue;
      const n = Math.min(anteil.tage, rest);
      if (anteil.tage > rest) {
        warnungen.push(
          `Zuordnung von Hand bei „${a.name}“ (Durchlauf ${a.durchlauf}) übersteigt den Verzug um ${anteil.tage - rest} AT (${SEITE_LABEL[anteil.seite]}).`,
        );
      }
      if (n > 0) verteilung.push({ schluessel: a.schluessel, seite: anteil.seite, tage: n, hand: true, grund: anteil.grund, prognose: prognoseVon(a) });
      rest -= n;
    }
    let abzug = kapazitaet - rest;
    for (let k = eigene.length - 1; k >= 0; k--) {
      const p = eigene[k];
      const weg = Math.min(p.gezaehlt, abzug);
      abzug -= weg;
      const bleibt = p.gezaehlt - weg;
      if (bleibt > 0) verteilung.push({ schluessel: a.schluessel, seite: p.seite, tage: bleibt, hand: false, prognose: p.prognose });
    }
  }

  const basisEnde = basis?.planEnde ?? null;
  // Ein abgebrochener Lauf hat kein Ende: Die Posten zeigen den Verzug bis zum Abbruch, ein Gesamtverzug fehlt
  if (abgebrochen) {
    warnungen.push(
      `Der Planlauf wurde abgebrochen${run.abbruchDatum ? ` (${formatDate(run.abbruchDatum)})` : ''} – er hat kein Ende; die Posten zeigen den Verzug bis zum Abbruch, ein Gesamtverzug lässt sich nicht bestimmen.`,
    );
  }
  // Altbestand: Durchläufe vor der Umstellung (ohne Historie) fehlen in der Kette
  if (steps.some((s) => (s.durchlauf ?? 1) > (s.historie ?? []).length + 1)) {
    warnungen.push(
      'Frühere Durchläufe einzelner Schritte stammen aus der Zeit vor der Umstellung und sind nicht gespeichert – ihre Zeit erscheint als Übergabelücke, ein Rest ist möglich.',
    );
  }
  const gesamtverzug = basisEnde && ende && !abgebrochen ? t(basisEnde, ende) : null;
  /*
   * Kalender geändert: Das Ende des Basisplans ist mit den freien Tagen von
   * damals gerechnet. Mit den heutigen nachgerechnet – Anker, Eingang Soll und
   * Fristen des Basisplans, ohne die später eingefügten Schritte
   * (basisplanEnde) – liegt es um so viele Tage anders, wie freie Tage in
   * seiner Spanne hinzukamen bzw. entfielen. Entfiel seither ein Schritt des
   * Basisplans, lässt sich das nicht mehr trennen; der Unterschied bleibt dann
   * „Nicht erklärt“.
   *
   * Ein abgebrochener Lauf reicht nur bis zum Abbruchtag: Mehr Tage, als bis
   * dahin neue freie Tage liegen können (`neueFreieTageHoechstens`), kann die
   * Änderung ihn nicht gekostet haben – ein Zeitgewinn wird aus dieser Grenze
   * nie. Welche freien Tage neu sind, ist nicht gespeichert: Es ist eine
   * Höchstzahl, und so nennt sie der Nachweis („höchstens …“).
   */
  let kalenderBasis = 0;
  if (basis?.planEnde && !(abgebrochen && !abbruchTag)) {
    // Derselbe Beginn wie beim Festlegen: am Eingang Soll des Basisplans, sonst am Anker
    const eingangSollBasis = eingangSollDesBasisplans(basis, run);
    const nachgerechnet = (eingefuegteMitFrist0?: boolean) =>
      basisplanEnde(basis, run, eingangSollBasis, rahmen.feiertage, eingefuegteMitFrist0);
    const heutigeFreieTage = nachgerechnet();
    if (heutigeFreieTage) kalenderBasis = t(basis.planEnde, heutigeFreieTage);
    // Frühere Fassungen verlegten einen Basisplan (basisVerlegen) samt den schon eingefügten Schritten mit Frist 0 – nach
    // einem arbeitsfreien Eingang Soll endet er seither einen Tag zu spät. Das ist kein geänderter freier Tag: Trifft jene
    // Rechnung sein Ende genau, bleibt der Unterschied „Nicht erklärt“ wie bisher. Ohne Eingang Soll wurde keiner verlegt
    if (eingangSollBasis && kalenderBasis !== 0 && nachgerechnet(true) === basis.planEnde) kalenderBasis = 0;
  }
  let kalenderLauf = kalenderBasis + kalenderAusfuehrungen;
  if (abbruchTag && basis?.arbeitstage) {
    const neuBisAbbruch = neueFreieTageHoechstens(basis, run, rahmen, abbruchTag);
    kalenderLauf = Math.max(Math.min(kalenderBasis, neuBisAbbruch) + kalenderAusfuehrungen, Math.min(kalenderLauf, 0));
  }

  // Der Teil aus Ausführungen, die schon vor der Festlegung des Basisplans abgeschlossen waren. Nennt das Protokoll
  // geänderte freie Tage nur nach der Festlegung, kommt alles von dort (etwa nach „Workflow ändern …“: Das Soll
  // übernommener Schritte rechnet erst der neue Lauf)
  const davor = freieTageVorBasis(run) || freieTageSeitBasis(run).length === 0 ? kalenderVorher : 0;
  const seither = kalenderLauf - davor;
  // Als eigene Zeile nur in der Richtung des ganzen Betrags und höchstens so groß; gehen die beiden Teile
  // auseinander, hebt der kleinere den größeren zum Teil auf
  const kalenderVorBasis = davor * kalenderLauf > 0 ? Math.sign(davor) * Math.min(Math.abs(kalenderLauf), Math.abs(davor)) : 0;
  const kalenderVerrechnet = kalenderLauf !== 0 && davor * seither < 0 ? Math.min(Math.abs(davor), Math.abs(seither)) : 0;

  const summen: Record<Seite, number> = { planer: 0, pruefer: 0, auftraggeber: 0, plm: 0 };
  let seiteFehlt = 0;
  for (const v of verteilung) {
    if (v.seite) summen[v.seite] += v.tage;
    else seiteFehlt += v.tage;
  }
  // „Kalender geändert“ des Laufs zählt zum Auftraggeber, weniger Tage (freie Tage entfallen) als Zeitgewinn
  if (kalenderLauf > 0) summen.auftraggeber += kalenderLauf;
  const zeitgewinn =
    posten.filter((p) => p.art === 'zeitgewinn').reduce((s, p) => s + p.gezaehlt, 0) + Math.max(0, -kalenderLauf);
  const erklaert = Object.values(summen).reduce((s, n) => s + n, 0) + seiteFehlt - zeitgewinn;
  const nichtErklaert = gesamtverzug === null ? null : gesamtverzug - erklaert;

  const gezeigt = abbruchTag ? roh.filter((a) => a.zustand !== 'prognose') : roh;
  const ausfuehrungen: NachweisAusfuehrung[] = gezeigt.map((a) => {
    const { seq: _s, e, i: _i, ende: _en, fertig: _f, anfang: _a, pos: _p, endeGrund: _g, beendetAm: _b, vorBasisplan: _v, unterbrochen: _u, ...rest } = a;
    if (a.zustand !== 'abbruch' || !abbruchTag) return rest;
    // Die Kette rechnet bis zum Soll weiter – im Nachweis endet der offene Schritt am Abbruchtag
    return { ...rest, ist: abbruchTag, dauer: a.dauer === null ? null : Math.max(0, t(e, abbruchTag)) };
  });

  return {
    ausfuehrungen,
    posten,
    bloecke,
    oeffnungen,
    verteilung,
    summen,
    seiteFehlt,
    zeitgewinn,
    kalenderLauf,
    kalenderVorBasis,
    kalenderVerrechnet,
    basisEnde,
    ende: abgebrochen ? null : ende,
    endeIstPrognose: laufend,
    gesamtverzug,
    nichtErklaert,
    warnungen,
  };
}

/* ------------------------------------------------------------------ */
/* Zwischenspeicher je Lauf                                            */
/* ------------------------------------------------------------------ */

/**
 * Was der Terminnachweis aus Projekt und Eintrag liest – nur das entscheidet,
 * ob ein gemerkter Nachweis noch gilt: die freien Tage des Projekts
 * (`zeitrahmen`, auch in der Prognose), Eingang Soll und Gewerk des
 * Eintrags und der Tag. Andere Einstellungen (Absender, Vorlaufzeit) und
 * andere Felder des Eintrags (Bemerkung, Titel) rechnen ihn nicht neu. Was er
 * am Lauf selbst liest – Schritte mit Historie, `unterbrochen`, Basisplan –,
 * steht hier nicht: Jede Änderung daran ergibt ein neues Lauf-Objekt.
 */
interface Eingaben {
  /** Das Feld selbst (nicht zeitrahmen, das ohne Feld eine neue leere Liste liefert). */
  feiertage: ISODate[] | undefined;
  eingangSoll: ISODate | null | undefined;
  gewerk: string | undefined;
  heute: ISODate;
}

function eingabenVon(
  project: Pick<Project, 'settings'> | undefined,
  doc: Pick<PlanDocument, 'eingangSoll' | 'gewerk'> | undefined,
  heute: ISODate,
): Eingaben {
  return {
    feiertage: project?.settings.feiertage,
    eingangSoll: doc?.eingangSoll,
    gewerk: doc?.gewerk,
    heute,
  };
}

function gleicheEingaben(a: Eingaben, b: Eingaben): boolean {
  return (
    a.feiertage === b.feiertage &&
    a.eingangSoll === b.eingangSoll &&
    a.gewerk === b.gewerk &&
    a.heute === b.heute
  );
}

/**
 * Was der Nachweis von Funktionen und Kontakten liest, als Zeichenkette: je
 * Funktion Bezeichnung, Gewerk und Seite (`seiteFuerSchritt`), je Kontakt
 * Kennung, Name und Firma (`personMitFirma`). Eine geänderte Telefonnummer oder Notiz
 * rechnet so keinen Nachweis neu. Je Liste einmal gebildet (Listen werden je
 * Aufruf einmal gefiltert und für alle Läufe weitergereicht).
 */
const rollenSignaturen = new WeakMap<readonly Role[], string>();
const kontaktSignaturen = new WeakMap<readonly Contact[], string>();
const TRENNER = '\u0001';
function rollenSignatur(rollen: readonly Role[]): string {
  let s = rollenSignaturen.get(rollen);
  if (s === undefined) {
    // null (keine Seite) und undefined (Seite aus der Bezeichnung) sind verschieden
    s = rollen.map((r) => [r.name, r.gewerk ?? '\u0002', r.seite === undefined ? '\u0003' : (r.seite ?? '\u0004')].join(TRENNER)).join('\u0000');
    rollenSignaturen.set(rollen, s);
  }
  return s;
}
function kontaktSignatur(kontakte: readonly Contact[]): string {
  let s = kontaktSignaturen.get(kontakte);
  if (s === undefined) {
    s = kontakte.map((c) => [c.id, c.vorname, c.nachname, c.firma].join(TRENNER)).join('\u0000');
    kontaktSignaturen.set(kontakte, s);
  }
  return s;
}

/** Eingaben, mit denen ein gemerkter Nachweis entstand. */
interface Gemerkt {
  eingaben: Eingaben;
  rollen: string;
  kontakte: string;
  nw: Terminnachweis;
}

const nachweisSpeicher = new WeakMap<PlanRun, Gemerkt>();

/**
 * Terminnachweis eines Laufs, je Lauf-Objekt zwischengespeichert – für
 * Listen, die ihn für viele Läufe zugleich brauchen (Kurzfassung des Exports
 * mit Terminen). Er gilt, solange der Lauf dasselbe
 * Objekt ist (jede Änderung im Store erzeugt ein neues) und sich nichts
 * geändert hat, was der Nachweis liest (`Eingaben`, `rollenSignatur`,
 * `kontaktSignatur`). Gerechnet wird allein mit `terminnachweis` – es gibt
 * keine zweite Regel.
 */
export function terminnachweisGemerkt(
  run: PlanRun,
  project: Pick<Project, 'settings'> | undefined,
  rollen: Role[],
  kontakte: Contact[],
  doc: Pick<PlanDocument, 'eingangSoll' | 'gewerk'> | undefined,
  heute: ISODate = today(),
): Terminnachweis {
  const eingaben = eingabenVon(project, doc, heute);
  const rs = rollenSignatur(rollen);
  const ks = kontaktSignatur(kontakte);
  const alt = nachweisSpeicher.get(run);
  if (alt && gleicheEingaben(alt.eingaben, eingaben) && alt.rollen === rs && alt.kontakte === ks) return alt.nw;
  const nw = terminnachweis(run, project, rollen, kontakte, doc, heute);
  nachweisSpeicher.set(run, { eingaben, rollen: rs, kontakte: ks, nw });
  return nw;
}

/* ------------------------------------------------------------------ */
/* Termine eines Laufs für Listen: Freigabe, Ende, Verzug              */
/* ------------------------------------------------------------------ */

/** Freigabe eines Laufs: Abschluss des Freigabeschritts (siehe freigabeVon). */
export interface Freigabe {
  /**
   * Tag der Freigabe: das Freigabedatum von Hand (RunStep.freigabeDatum), sonst
   * das Ist bzw. das voraussichtliche Ende laut Prognose.
   */
  datum: ISODate;
  /** Ist bzw. voraussichtliches Ende des Schritts – weicht vom Datum ab, wenn es von Hand stammt. */
  ist: ISODate;
  /** Schon erteilt (Schritt erledigt) – sonst voraussichtlich. */
  erteilt: boolean;
  /** Bezeichnung des Schritts. */
  name: string;
}

/** Hat der Lauf einen Schritt mit Nachweis „Freigabe-Nr.“ – den Kandidaten für freigabeVon? */
export function hatFreigabeschritt(run: Pick<PlanRun, 'steps'>): boolean {
  return run.steps.some((s) => s.nachweis === 'freigabe');
}

/**
 * Freigabe eines Laufs – die einzige Stelle, die den Freigabeschritt
 * bestimmt, ohne eigenes Kennzeichen: die letzte Ausführung auf dem Weg des
 * Laufs (erledigt, laufend oder laut Prognose) eines Schritts mit Nachweis
 * „Freigabe-Nr.“ (`nachweis === 'freigabe'`, hatFreigabeschritt), die nicht
 * übersprungen wurde und nicht mit einer Nacharbeit-Antwort endete (ein
 * „Nein“ oder eine verlangte Nachreichung ist keine Freigabe). null, wenn der
 * Workflow keinen solchen Schritt hat – oder der Lauf ihn nicht erreicht: Die
 * Prognose eines laufenden führt nicht hin, ein beendeter erledigte ihn nicht
 * (übersprungen, beim Abbruch noch offen oder nicht erreicht).
 */
export function freigabeVon(run: Pick<PlanRun, 'steps'>, nw: Terminnachweis): Freigabe | null {
  if (!hatFreigabeschritt(run)) return null;
  const mitFreigabe = new Set(run.steps.filter((s) => s.nachweis === 'freigabe').map((s) => s.id));
  for (let k = nw.ausfuehrungen.length - 1; k >= 0; k--) {
    const a = nw.ausfuehrungen[k];
    if (!mitFreigabe.has(a.stepId) || a.zustand === 'uebersprungen' || a.zustand === 'abbruch' || a.antwortNacharbeit || !a.ist) continue;
    const erteilt = a.zustand === 'erledigt';
    const vonHand = erteilt ? freigabeDatumDerAusfuehrung(run, a.stepId, a.durchlauf) : undefined;
    return { datum: vonHand ?? a.ist, ist: a.ist, erteilt, name: a.name };
  }
  return null;
}

/**
 * Freigabedatum von Hand einer erledigten Ausführung (`stepId`, `durchlauf`):
 * am Schritt selbst, wenn es sein laufender Durchlauf ist, sonst in seiner
 * Historie. Ohne Angabe undefined – dann gilt das Ist.
 */
function freigabeDatumDerAusfuehrung(run: Pick<PlanRun, 'steps'>, stepId: ID, durchlauf: number): ISODate | undefined {
  const step = run.steps.find((s) => s.id === stepId);
  if (!step) return undefined;
  if ((step.durchlauf ?? 1) === durchlauf) return step.freigabeDatum;
  return (step.historie ?? []).find((h) => h.durchlauf === durchlauf)?.freigabeDatum;
}

/** Termine eines Laufs, wie sie Kopf des Laufs und Kurzfassung des Exports zeigen. */
export interface LaufTermine {
  freigabe: Freigabe | null;
  /** Der Lauf hat einen Schritt mit Freigabe-Nr. (hatFreigabeschritt) – ohne Freigabe hat er ihn dann nicht erreicht. */
  freigabeschritt: boolean;
  /** Ende: Ist bzw. Prognose (Terminnachweis); null bei abgebrochenen Läufen. */
  ende: ISODate | null;
  endeIstPrognose: boolean;
  basisEnde: ISODate | null;
  /** Gesamtverzug gegenüber dem Basisplan; null ohne Basisplan bzw. Ende. */
  verzug: number | null;
}

/** Termine eines Laufs aus seinem Terminnachweis. */
export function laufTermineAus(run: Pick<PlanRun, 'steps'>, nw: Terminnachweis): LaufTermine {
  return {
    freigabe: freigabeVon(run, nw),
    freigabeschritt: hatFreigabeschritt(run),
    ende: nw.ende,
    endeIstPrognose: nw.endeIstPrognose,
    basisEnde: nw.basisEnde,
    verzug: nw.gesamtverzug,
  };
}

/**
 * Gemerkte Termine je Lauf-Objekt. Freigabe, Ende und Verzug hängen nicht an
 * Funktionen und Kontakten (die bestimmen im Nachweis nur Seite und Person
 * offener Ausführungen) – eine geänderte Besetzung rechnet sie deshalb nicht
 * neu; ändert sie Zuständigkeiten, ist der Lauf ohnehin ein neues Objekt.
 */
const termineSpeicher = new WeakMap<PlanRun, { eingaben: Eingaben; t: LaufTermine }>();

/**
 * Termine der Läufe eines Projekts – Projekt, Funktionen, Kontakte und
 * Einträge werden einmal bestimmt, die Termine je Lauf zwischengespeichert
 * (über terminnachweisGemerkt). Für Listen über viele Läufe.
 */
export function laufTermineImProjekt(
  data: Pick<AppData, 'projects' | 'roles' | 'contacts' | 'documents'>,
  projectId: ID,
  heute: ISODate = today(),
): (run: PlanRun) => LaufTermine {
  const project = data.projects.find((p) => p.id === projectId);
  let rollen: Role[] | null = null;
  let kontakte: Contact[] | null = null;
  const docs = new Map(data.documents.filter((d) => d.projectId === projectId).map((d) => [d.id, d]));
  return (run) => {
    const doc = docs.get(run.documentId);
    const eingaben = eingabenVon(project, doc, heute);
    const alt = termineSpeicher.get(run);
    if (alt && gleicheEingaben(alt.eingaben, eingaben)) return alt.t;
    rollen ??= data.roles.filter((r) => r.projectId === projectId);
    kontakte ??= data.contacts.filter((c) => c.projectId === projectId);
    const t = laufTermineAus(run, terminnachweisGemerkt(run, project, rollen, kontakte, doc, heute));
    termineSpeicher.set(run, { eingaben, t });
    return t;
  };
}

/** Tag, an dem ein abgeschlossener Lauf endete – das Ende seines Terminnachweises; null ohne ein Ist. */
export function laufEnde(data: Parameters<typeof laufTermineImProjekt>[0], run: PlanRun): ISODate | null {
  return laufTermineImProjekt(data, run.projectId)(run).ende;
}
