/**
 * Lieferliste („Auswahl aus Liste …“ im Reiter „Planläufe“): eine eingefügte
 * Liste von Plancodierungen – etwa aus dem Lieferschreiben des Planers – mit
 * der Planliste eines Projekts abgleichen und daraus die Auswahl der
 * Planlaufliste bilden. Reine Funktionen, ohne React.
 *
 * Lesen (`codesLesen`): getrennt durch Zeilen, Semikolon, Tabulator oder Komma
 * – eine aus Excel eingefügte Spalte kommt zeilenweise an. Anführungszeichen am
 * Rand und leere Stellen entfallen; ein Code, der zweimal dasteht (gleicher
 * `codierungSchluessel`), zählt einmal. Nennt die Liste denselben Eintrag in
 * zwei Schreibweisen („…-003“ und „…-003_A“), steht die zweite unter
 * `doppelt`.
 *
 * Abgleich (`lieferlisteAbgleichen`) mit den Plänen und Planverzeichnissen des
 * Projekts (`codierungGeprueft`) über `codierungSchluessel` – ohne Groß-/
 * Kleinschreibung, Leerzeichen am Rand und die Endung „.pdf“. Die Einträge
 * werden einmal in Maps gruppiert, nicht je Code alle durchsucht:
 * 1. Dieselbe Codierung: genau ein Eintrag ist ein Treffer, mehrere sind
 *    mehrdeutig.
 * 2. Führt ein Eintrag seinen Index als letzte Stelle der Codierung
 *    („…_0001_b“ mit Index b), trifft ihn auch die Codierung ohne Index.
 * 3. Sonst wird ein angehängter Index abgetrennt (`indexAbtrennen`): „_b“,
 *    „_-“, „-B“, „ B“, „ Index B“, „(B)“ … Trifft das genau einen Eintrag –
 *    oder unter mehreren genau einen mit eben diesem Index –, ist es ein
 *    Treffer, sonst mehrdeutig. Nach „-“ und Leerzeichen gilt als Index nur
 *    ein Buchstabe oder eine ein- bis zweistellige Zahl, damit eine Gliederung
 *    der Codierung („…-GR“, „…-102“) nicht als Index gilt – und nur bei einem
 *    Eintrag, der selbst einen Index führt: Ohne ihn ließe sich „…-01“ nicht
 *    von einem weiteren Blatt unterscheiden; der Code gilt dann als mehrdeutig
 *    (`ohneIndex`), nicht als Treffer. Aus demselben Grund behauptet eine
 *    solche Endung keinen anderen Index: Weicht sie vom Index des Eintrags ab
 *    („…-005-02“ bei Index A), gilt der Code als mehrdeutig
 *    (`unsichererIndex`), nicht als neuer Stand; stimmt sie überein, ist er
 *    ein Treffer.
 * 4. Nennt der Code ein Planpaket, steht er unter `pakete` – ein Paket hat
 *    keinen eigenen Planlauf und wird nicht ausgewählt.
 * Nennt die Liste – sicher lesbar – einen anderen Index, als der Eintrag führt,
 * ist das ein neuer Stand (`andererIndex`), kein Treffer – er gehört über „Neuer Index …“ in die
 * Planliste. „-“ als Index zählt wie keiner; ein Eintrag ohne Index
 * widerspricht keinem.
 *
 * Auswahl: Ein Treffer wirkt auf den aktuellen Lauf seines Eintrags
 * (istAktuellerLauf; der laufende vor dem abgeschlossenen) – mit denselben
 * Schlüsseln wie die Kästchen der Planlaufliste (`auswahlSchluessel`). Ein Plan,
 * der im Lauf seines Verzeichnisses mitläuft, wird selbst gewählt; die
 * Sammelaktionen lösen ihn über `auswahlAufloesen` in den Lauf des
 * Verzeichnisses auf. Ein Treffer ohne aktuellen Lauf (noch nicht gestartet,
 * nur abgebrochene Läufe, ein Verzeichnis mit einzeln laufenden Plänen) wird
 * nur genannt; ebenso Codes, die die Planliste nicht kennt – angelegt wird über
 * den Excel-Import der Planliste.
 */
import { codierungGeprueft, codierungSchluessel } from './plancodierung';
import { anstehendeSchritte, auswahlSchluessel } from './uebersicht';
import { hatEigenenPlanlauf, istAktuellerLauf, type ID, type PlanDocument, type PlanRun } from './types';

/** Liest die Codes einer eingefügten Liste (siehe Kopf der Datei). */
export function codesLesen(text: string): string[] {
  const gesehen = new Set<string>();
  const codes: string[] = [];
  for (const roh of text.split(/[\r\n;\t,]+/)) {
    const code = roh.trim().replace(/^["'„“”‚‘’]+|["'„“”‚‘’]+$/g, '').trim();
    const schluessel = codierungSchluessel(code);
    if (!schluessel || gesehen.has(schluessel)) continue;
    gesehen.add(schluessel);
    codes.push(code);
  }
  return codes;
}

/** Ein Index zum Vergleich: klein, „-“ wie keiner, Zahlen ohne führende Nullen. */
function indexNorm(index: string): string {
  const t = index.trim().toLowerCase();
  if (t === '-') return '';
  return /^\d+$/.test(t) ? String(Number(t)) : t;
}

/**
 * Widerspricht der genannte Index dem des Eintrags? Ohne genannten Index und
 * bei einem Eintrag ohne Index nie.
 */
export function indexWeichtAb(genannt: string | null, eintragIndex: string): boolean {
  if (genannt === null) return false;
  const eigener = indexNorm(eintragIndex);
  return eigener !== '' && indexNorm(genannt) !== eigener;
}

/** Index am Ende eines Schlüssels: ein Buchstabe oder eine ein- bis zweistellige Zahl. */
const KURZ = '([a-z]|\\d{1,2})';
/** Index mit Kennwort oder nach „_“: bis zu drei Buchstaben bzw. Ziffern oder „-“. */
const LANG = '([a-z0-9]{1,3}|-)';

const INDEX_MUSTER: RegExp[] = [
  // „… Index B“, „…_Rev. 02“, „… (Ausgabe 3)“
  new RegExp(`^(.+?)[\\s_-]*\\(?\\s*(?:index|idx|ind\\.|rev\\.?|revision|ausgabe)\\s*[:.]?\\s*${LANG}\\s*\\)?$`),
  // „… (B)“
  new RegExp(`^(.+?)\\s*\\(\\s*${LANG}\\s*\\)$`),
  // „…_b“, „…_-“ – der Index als letzte Kategorie des Schemas
  new RegExp(`^(.+?)\\s*_\\s*${LANG}$`),
  // „…-B“
  new RegExp(`^(.+?)\\s*-\\s*${KURZ}$`),
  // „… B“
  new RegExp(`^(.+?)\\s+${KURZ}$`),
];

/** Die letzten beiden Muster („-B“, „ B“) sind unsicher – siehe Kopf der Datei, Regel 3. */
const SICHERE_MUSTER = INDEX_MUSTER.length - 2;

/**
 * Mögliche Lesarten eines Schlüssels mit angehängtem Index: je Muster die
 * Codierung davor und der Index (ohne Dubletten der Codierung). `sicher`:
 * mit Kennwort, in Klammern oder nach „_“ – nach „-“ bzw. Leerzeichen nicht.
 */
export function indexAbtrennen(schluessel: string): { basis: string; index: string; sicher: boolean }[] {
  const lesarten: { basis: string; index: string; sicher: boolean }[] = [];
  INDEX_MUSTER.forEach((muster, i) => {
    const m = muster.exec(schluessel);
    if (!m) return;
    const basis = m[1].replace(/[\s_-]+$/, '').trim();
    if (basis && !lesarten.some((l) => l.basis === basis)) lesarten.push({ basis, index: m[2], sicher: i < SICHERE_MUSTER });
  });
  return lesarten;
}

/** Ein Code der Liste, der einen Eintrag trifft. */
export interface ListenTreffer {
  /** Der Code, wie er in der Liste steht. */
  code: string;
  doc: PlanDocument;
  /** Index, den die Liste nennt (abgetrennt); null = keiner. */
  index: string | null;
}

/** Ein Treffer mit aktuellem Planlauf – er wird ausgewählt. */
export interface LieferTreffer extends ListenTreffer {
  /** Der Lauf, auf den die Auswahl wirkt – bei einem mitlaufenden Plan der seines Verzeichnisses. */
  lauf: PlanRun;
  /** Mitlaufender Plan: das Verzeichnis, in dessen Lauf er mitläuft; sonst null. */
  verzeichnis: PlanDocument | null;
  /** Auswahlschlüssel wie die Kästchen der Planlaufliste. */
  schluessel: ID[];
}

export interface LieferAbgleich {
  /** Zahl der gelesenen Codes (ohne doppelte). */
  codes: number;
  treffer: LieferTreffer[];
  /** Gefunden, aber ohne aktuellen Planlauf – nicht ausgewählt. */
  ohneLauf: ListenTreffer[];
  /** Die Liste nennt einen anderen Index als die Planliste – nicht ausgewählt. */
  andererIndex: ListenTreffer[];
  /**
   * Der Code trifft mehrere Einträge – oder einen, bei dem sich die Endung
   * nicht sicher als Index lesen lässt: `ohneIndex` (der Eintrag führt keinen)
   * bzw. `unsichererIndex` (die Endung, die vom Index des Eintrags abweicht) –
   * nicht ausgewählt.
   */
  mehrdeutig: { code: string; kandidaten: PlanDocument[]; ohneIndex?: boolean; unsichererIndex?: string }[];
  /** Codes, die ein Planpaket nennen – ein Paket hat keinen eigenen Planlauf, nicht ausgewählt. */
  pakete: ListenTreffer[];
  /** Codes, die die Planliste nicht kennt. */
  nichtGefunden: string[];
  /** Codes, die einen schon getroffenen Eintrag noch einmal nennen (anders geschrieben). */
  doppelt: string[];
}

/** Hängt einen Eintrag an die Gruppe eines Schlüssels. */
function eintragen(karte: Map<string, PlanDocument[]>, schluessel: string, doc: PlanDocument) {
  const gruppe = karte.get(schluessel);
  if (gruppe) gruppe.push(doc);
  else karte.set(schluessel, [doc]);
}

/**
 * Gleicht eine eingefügte Liste mit den Einträgen eines Projekts ab (siehe
 * Kopf der Datei). `dokumente`: die Einträge des Projekts, `runs`: seine
 * Planläufe (andere stören nicht).
 */
export function lieferlisteAbgleichen(
  text: string,
  dokumente: readonly PlanDocument[],
  runs: readonly PlanRun[],
): LieferAbgleich {
  const codes = codesLesen(text);
  const ergebnis: LieferAbgleich = {
    codes: codes.length,
    treffer: [],
    ohneLauf: [],
    andererIndex: [],
    mehrdeutig: [],
    pakete: [],
    nichtGefunden: [],
    doppelt: [],
  };
  if (codes.length === 0) return ergebnis;

  // Einträge einmal gruppieren: nach der Codierung und – führt sie den Index
  // als letzte Stelle – nach der Codierung ohne ihn
  const genau = new Map<string, PlanDocument[]>();
  const ohneIndex = new Map<string, PlanDocument[]>();
  const pakete = new Map<string, PlanDocument>();
  for (const d of dokumente) {
    if (d.kind === 'paket' && codierungSchluessel(d.nummer)) pakete.set(codierungSchluessel(d.nummer), d);
    if (!codierungGeprueft(d.kind)) continue;
    const schluessel = codierungSchluessel(d.nummer);
    if (!schluessel) continue;
    eintragen(genau, schluessel, d);
    const idx = d.index.trim().toLowerCase();
    if (!idx || idx === '-') continue;
    for (const trenner of ['_', '-', ' ']) {
      const ende = `${trenner}${idx}`;
      if (!schluessel.endsWith(ende)) continue;
      const basis = schluessel.slice(0, -ende.length).trim();
      if (basis) eintragen(ohneIndex, basis, d);
      break;
    }
  }
  const unter = (schluessel: string): PlanDocument[] => [
    ...new Set([...(genau.get(schluessel) ?? []), ...(ohneIndex.get(schluessel) ?? [])]),
  ];

  // Aktueller Lauf je Eintrag – einmal gruppiert; der laufende vor dem abgeschlossenen
  const aktuell = new Map<ID, PlanRun>();
  for (const r of runs) {
    if (!istAktuellerLauf(r)) continue;
    const bisher = aktuell.get(r.documentId);
    if (!bisher || (bisher.status !== 'laufend' && r.status === 'laufend')) aktuell.set(r.documentId, r);
  }
  const nachId = new Map(dokumente.map((d) => [d.id, d]));
  const alle = [...dokumente];

  // Nennt die Liste denselben Eintrag mehrmals, zählt er einmal – ein anderer
  // Index aber wird je genanntem Index gemeldet
  const getroffen = new Set<ID>();
  const abweichend = new Set<string>();
  const treffen = (t: ListenTreffer) => {
    if (indexWeichtAb(t.index, t.doc.index)) {
      const k = `${t.doc.id}\u0000${indexNorm(t.index ?? '')}`;
      // Derselbe andere Index noch einmal (anders geschrieben) zählt unter „doppelt“
      if (abweichend.has(k)) ergebnis.doppelt.push(t.code);
      else ergebnis.andererIndex.push(t);
      abweichend.add(k);
      return;
    }
    if (getroffen.has(t.doc.id)) {
      ergebnis.doppelt.push(t.code);
      return;
    }
    getroffen.add(t.doc.id);
    if (hatEigenenPlanlauf(t.doc, alle)) {
      const lauf = aktuell.get(t.doc.id);
      if (lauf) ergebnis.treffer.push({ ...t, lauf, verzeichnis: null, schluessel: auswahlSchluessel(alle, { run: lauf, doc: t.doc }) });
      else ergebnis.ohneLauf.push(t);
      return;
    }
    // Plan, der im Lauf seines Verzeichnisses mitläuft
    const verzeichnis = t.doc.kind === 'plan' && t.doc.parentId ? nachId.get(t.doc.parentId) : undefined;
    const lauf = verzeichnis ? aktuell.get(verzeichnis.id) : undefined;
    if (verzeichnis && lauf) ergebnis.treffer.push({ ...t, lauf, verzeichnis, schluessel: [t.doc.id] });
    else ergebnis.ohneLauf.push(t);
  };

  for (const code of codes) {
    const schluessel = codierungSchluessel(code);
    const direkt = unter(schluessel);
    if (direkt.length === 1) {
      treffen({ code, doc: direkt[0], index: null });
      continue;
    }
    if (direkt.length > 1) {
      ergebnis.mehrdeutig.push({ code, kandidaten: direkt });
      continue;
    }
    // Angehängten Index abtrennen – nur wenn eindeutig. Nach „-“ bzw. Leerzeichen
    // nur bei Einträgen mit Index; die übrigen merkt `unsicher` (Regel 3)
    // Je Eintrag die sicherste Lesart (die Muster stehen sicher vor unsicher)
    const gefunden: { doc: PlanDocument; index: string; sicher: boolean }[] = [];
    const unsicher: PlanDocument[] = [];
    for (const { basis, index, sicher } of indexAbtrennen(schluessel)) {
      for (const doc of unter(basis)) {
        if (!sicher && indexNorm(doc.index) === '') {
          if (!unsicher.includes(doc)) unsicher.push(doc);
        } else if (!gefunden.some((g) => g.doc.id === doc.id)) gefunden.push({ doc, index, sicher });
      }
    }
    if (gefunden.length === 0) {
      const paket = pakete.get(schluessel);
      if (unsicher.length > 0) ergebnis.mehrdeutig.push({ code, kandidaten: unsicher, ohneIndex: true });
      else if (paket) ergebnis.pakete.push({ code, doc: paket, index: null });
      else ergebnis.nichtGefunden.push(code);
      continue;
    }
    const passend = gefunden.length === 1 ? gefunden : gefunden.filter((g) => !indexWeichtAb(g.index, g.doc.index) && indexNorm(g.doc.index) !== '');
    if (passend.length !== 1) {
      ergebnis.mehrdeutig.push({ code, kandidaten: gefunden.map((g) => g.doc) });
      continue;
    }
    const { doc, index, sicher } = passend[0];
    // Eine unsichere Endung, die vom Index abweicht, kann ebenso ein weiteres Blatt sein (Regel 3)
    if (!sicher && indexWeichtAb(index, doc.index)) ergebnis.mehrdeutig.push({ code, kandidaten: [doc], unsichererIndex: index });
    else treffen({ code, doc, index });
  }
  return ergebnis;
}

/** Alle Auswahlschlüssel der Treffer (ohne Dubletten). */
export function lieferAuswahl(abgleich: Pick<LieferAbgleich, 'treffer'>): ID[] {
  return [...new Set(abgleich.treffer.flatMap((t) => t.schluessel))];
}

/**
 * Der Schritt, der in allen gegebenen laufenden Planläufen ansteht – genau
 * einer (nach Bezeichnung); sonst null. Mit ihm ist „Schritte erledigen …“
 * nach einer Auswahl aus der Liste vorbelegt.
 */
export function gemeinsamerAnstehenderSchritt(runs: readonly PlanRun[]): string | null {
  const laufend = runs.filter((r) => r.status === 'laufend');
  if (laufend.length === 0) return null;
  let gemeinsam = anstehendeSchritte(laufend[0]).map((s) => s.name);
  for (const run of laufend.slice(1)) {
    const namen = new Set(anstehendeSchritte(run).map((s) => s.name));
    gemeinsam = gemeinsam.filter((n) => namen.has(n));
  }
  const eindeutig = [...new Set(gemeinsam)];
  return eindeutig.length === 1 ? eindeutig[0] : null;
}
