/**
 * Blatt und Kopfzeile der Excel-Importe (Planliste, Funktionen) – was beide
 * Dialoge gleich brauchen, als reine Funktionen:
 *
 * - welche Blätter einer Mappe zur Wahl stehen (`blaetterMitListe`) und welches
 *   vorgewählt ist (`blattVorwahl`: das erste, auf dem die Kopfzeile erkannt
 *   wird – `kopfzeileErkennen`, nicht nur vermutet – und darunter Zeilen stehen;
 *   ein Deckblatt vor der Liste wird so übersprungen). Erst wo die ersten
 *   Schreibweisen des Imports nichts finden, zählen auch die weiteren
 *   (`mitWeiterenErkennen`, über die eigene Regel des Imports: `planSpalten`
 *   bzw. `funktionsSpalten`),
 * - die gelesene Tabelle eines Blatts mit der Stelle ihrer Kopfzeile
 *   (`importTabelle`, über `kopfzeileFinden` mit den Pflichtfeldern des
 *   Imports) und ob diese Zeile nur vermutet ist (`vermutet`): Ohne Rückfrage
 *   liest der Import nur eine erkannte Kopfzeile, eine vermutete erst, wenn
 *   sie in „Spalten zuordnen“ bestätigt ist – dazu die Sätze, mit denen Zeile
 *   der Überschriften und Meldung das Blatt nennen (`desBlatts`,
 *   `meldungsSchluss`, `keineDatenzeilenText`, `vermutetText`),
 * - die Zeilen unter der Kopfzeile (`datenZeilen`), in denen ein senkrecht
 *   verbundener Wert in jeder Zeile seines Blocks steht, wie man ihn in Excel
 *   liest (der Leser in `src/shared/xlsxLesen.ts` nennt nur die Blöcke),
 * - mit welcher Zuordnung von Hand der Dialog ein Blatt liest (`blattFuerDialog`:
 *   Was im Dialog zugeordnet wurde, gehört zu seiner Kopfzeile, `kopfSignatur`)
 *   und was sich das Projekt davon merkt, wenn der Import übernommen wird
 *   (`spaltenMerken`).
 */
import {
  KOPFZEILE_SUCHTIEFE,
  kopfzeileErkennen,
  kopfzeileFinden,
  kopfzeileVermuten,
  ueberschriftSchluessel,
  type GeleseneTabelle,
  type GemerkteSpalten,
  type spaltenZuordnen,
} from '../../../shared/xlsxLesen';

/** Die gelesene Tabelle eines Imports: alle Zeilen eines Blatts, ihre Nummern in der Datei und die Stelle der Kopfzeile. */
export interface ImportTabelle {
  zeilen: string[][];
  nummern?: number[];
  /** Senkrecht verbundene Zellen des Blatts (`GeleseneTabelle.verbunden`) – für `datenZeilen`. */
  verbunden?: GeleseneTabelle['verbunden'];
  kopfIndex: number;
  /**
   * Die Kopfzeile ist nur vermutet (Stufe 3 von `kopfzeileFinden`), nicht an einem Pflichtfeld erkannt:
   * Der Import zeigt dann die Meldung statt der Vorschau – auch wenn die vermutete Zeile zufällig ein
   * Pflichtfeld nennt –, bis „Zuordnung übernehmen“ in „Spalten zuordnen“ die Zeile bestätigt. Die
   * Bestätigung gilt für diese gelesene Tabelle; ein anderes Blatt oder eine andere Datei wird neu beurteilt.
   */
  vermutet: boolean;
  /** Name des Blatts – nur, wenn die Mappe mehrere Blätter zur Wahl stellt; sonst leer (ein Blatt, CSV). */
  blatt: string;
  /** Die übrigen Blätter, die zur Wahl stehen. */
  andereBlaetter: string[];
}

/**
 * Blätter einer Mappe, die eine Liste enthalten können: mehr als eine Zeile
 * (Überschriften und mindestens eine weitere). Leere Blätter und solche mit
 * einer einzigen Zeile stehen nicht zur Wahl.
 */
export function blaetterMitListe(tabellen: readonly GeleseneTabelle[]): GeleseneTabelle[] {
  return tabellen.filter((t) => t.zeilen.length > 1);
}

/** Zeile eines Kopfblocks: Beschriftungen mit Doppelpunkt neben ihren Werten (wie in `kopfzeileVermuten`). */
const istKopfblock = (zeile: readonly string[]): boolean => {
  const beschriftet = zeile.map((zelle) => zelle.trim()).filter(Boolean).map((zelle) => zelle.endsWith(':'));
  return beschriftet.includes(true) && beschriftet.includes(false);
};

/**
 * Die Kopfzeile einer Liste, die erst an den weiteren Schreibweisen zu
 * erkennen ist („Zeichnungs-Nr. · Benennung · Liefertermin“), sonst `null`:
 * die erste mit mindestens zwei zugeordneten Spalten, darunter ein
 * Pflichtfeld – wie bei `kopfzeileErkennen`, nur mit der Regel des Imports
 * (`zuordnen`). Angaben über einer Liste („Ansprechpartner: · Sabine Klein ·
 * Telefon-Nr.: · …“) nennen dieselben Wörter: Ein Kopfblock zählt deshalb
 * nicht, und die Zeile muss so breit sein, dass sie auch als Vermutung in
 * Frage käme (`kopfzeileVermuten`).
 */
function mitWeiterenErkennen(
  zeilen: string[][],
  felder: Record<string, string[]>,
  zuordnen: typeof spaltenZuordnen,
  gemerkt: GemerkteSpalten,
  pflicht: readonly string[],
): number | null {
  const stelle = zeilen.slice(0, KOPFZEILE_SUCHTIEFE).findIndex((zeile, i) => {
    const spalten = zuordnen(zeile, felder, gemerkt);
    const nenntPflicht = pflicht.some((feld) => spalten[feld] !== undefined);
    return nenntPflicht && Object.keys(spalten).length >= 2 && !istKopfblock(zeile) && kopfzeileVermuten(zeilen.slice(i)) === 0;
  });
  return stelle >= 0 ? stelle : null;
}

/**
 * Das vorgewählte Blatt: das erste, auf dem die Kopfzeile erkannt ist
 * (`kopfzeileErkennen` – eine nur vermutete Zeile zählt nicht, auch wenn sie
 * ein Pflichtfeld nennt) und darunter Zeilen stehen. Findet sich keines, das
 * erste, das die weiteren Schreibweisen nennt (`mitWeiterenErkennen`), sonst
 * das erste – wie vor der Blattwahl; die Meldung des Imports nennt dann die
 * übrigen Blätter.
 */
export function blattVorwahl(
  blaetter: readonly GeleseneTabelle[],
  felder: Record<string, string[]>,
  zuordnen: typeof spaltenZuordnen,
  gemerkt: GemerkteSpalten,
  pflicht: readonly string[],
): number {
  const erstes = (erkennen: (zeilen: string[][]) => number | null) =>
    blaetter.findIndex((t) => {
      const kopfIndex = erkennen(t.zeilen);
      return kopfIndex !== null && t.zeilen.length > kopfIndex + 1;
    });
  const index = erstes((zeilen) => kopfzeileErkennen(zeilen, felder, gemerkt, pflicht));
  return index >= 0 ? index : Math.max(erstes((zeilen) => mitWeiterenErkennen(zeilen, felder, zuordnen, gemerkt, pflicht)), 0);
}

/**
 * Die Tabelle eines Blatts mit der Stelle ihrer Kopfzeile (`kopfzeileFinden` mit den Pflichtfeldern des
 * Imports, davor – nur ohne erkannte Kopfzeile – `mitWeiterenErkennen`) und dem Kennzeichen, ob sie nur
 * vermutet ist.
 */
export function importTabelle(
  blaetter: readonly GeleseneTabelle[],
  index: number,
  felder: Record<string, string[]>,
  zuordnen: typeof spaltenZuordnen,
  gemerkt: GemerkteSpalten,
  pflicht: readonly string[],
): ImportTabelle {
  const blatt = blaetter[index];
  const erkannt = kopfzeileErkennen(blatt.zeilen, felder, gemerkt, pflicht) !== null;
  const anWeiteren = erkannt ? null : mitWeiterenErkennen(blatt.zeilen, felder, zuordnen, gemerkt, pflicht);
  return {
    zeilen: blatt.zeilen,
    nummern: blatt.zeilenNummern,
    verbunden: blatt.verbunden,
    kopfIndex: anWeiteren ?? kopfzeileFinden(blatt.zeilen, felder, gemerkt, pflicht),
    vermutet: !erkannt && anWeiteren === null,
    blatt: blaetter.length > 1 ? blatt.name : '',
    andereBlaetter: blaetter.filter((_, i) => i !== index).map((b) => b.name),
  };
}

/**
 * Woran der Dialog eine Kopfzeile wiedererkennt: ihre Überschriften
 * (`ueberschriftSchluessel`), ohne leere Zellen und ohne Reihenfolge.
 */
export const kopfSignatur = (kopf: readonly string[]): string =>
  [...new Set(kopf.map(ueberschriftSchluessel).filter(Boolean))].sort().join('|');

/**
 * Liest ein Blatt einer Datei für den Dialog – `wahl` ist das unter
 * „Tabellenblatt“ gewählte, `null` das vorgewählte (`blattVorwahl`).
 *
 * Was im Dialog von Hand zugeordnet wurde (`dialog`), gehört zu der Kopfzeile,
 * für die es zugeordnet wurde (`zugeordnetFuer`, ihre `kopfSignatur`; `null`,
 * solange im Dialog nichts zugeordnet wurde): Es gilt für ein weiteres Blatt
 * oder eine weitere Datei nur, wenn deren Kopfzeile dieselben Überschriften hat
 * – dieselbe Liste in neuer Fassung, ein zweites Blatt mit denselben Spalten.
 * Sonst liest der Dialog wieder mit der Zuordnung des Projekts (`projekt`) und
 * meldet das mit `verworfen`: Eine Zuordnung, die für ein Deckblatt oder einen
 * Kopfblock gemacht wurde, wirkt so nicht auf die nächste Datei.
 */
export function blattFuerDialog(
  blaetter: readonly GeleseneTabelle[],
  wahl: number | null,
  felder: Record<string, string[]>,
  zuordnen: typeof spaltenZuordnen,
  pflicht: readonly string[],
  dialog: GemerkteSpalten,
  zugeordnetFuer: string | null,
  projekt: GemerkteSpalten,
): { index: number; tabelle: ImportTabelle; gemerkt: GemerkteSpalten; verworfen: boolean } {
  const lesen = (gemerkt: GemerkteSpalten) => {
    const index = wahl ?? blattVorwahl(blaetter, felder, zuordnen, gemerkt, pflicht);
    return { index, tabelle: importTabelle(blaetter, index, felder, zuordnen, gemerkt, pflicht), gemerkt };
  };
  const mitDialog = lesen(dialog);
  const kopf = mitDialog.tabelle.zeilen[mitDialog.tabelle.kopfIndex] ?? [];
  if (zugeordnetFuer === null || kopfSignatur(kopf) === zugeordnetFuer) return { ...mitDialog, verworfen: false };
  return { ...lesen(projekt), verworfen: true };
}

/** Nummer einer Zeile der Tabelle in der Datei. */
export const zeilenNummer = (t: ImportTabelle, i: number) => t.nummern?.[i] ?? i + 1;

/**
 * Die Zeilen unter der Kopfzeile. Ein senkrecht verbundener Wert gilt für alle
 * Zeilen seines Blocks: Die Datei führt ihn nur in der obersten, hier steht er
 * auch in den übrigen – soweit er dort `gilt` (Spalte, Zeile; fehlt = immer).
 * Gefüllt werden nur leere Zellen vorhandener Zeilen: Ganz leere Zeilen
 * entstehen nicht, auch wenn der Block bis ans Ende des Blatts reicht, und
 * `t.zeilen` bleibt, wie gelesen. Ein Block, der schon in oder über der
 * Kopfzeile beginnt, ist eine Überschrift.
 */
export function datenZeilen(
  t: ImportTabelle,
  gilt: (spalte: number, zeile: readonly string[]) => boolean = () => true,
): string[][] {
  const ab = t.kopfIndex + 1;
  const zeilen = t.zeilen.slice(ab);
  const stellen = new Map(zeilen.map((_, i) => [zeilenNummer(t, ab + i), i]));
  for (const { spalte, von, bis } of t.verbunden ?? []) {
    const oben = stellen.get(von);
    const wert = oben === undefined ? '' : zeilen[oben][spalte];
    if (oben === undefined || !wert) continue;
    for (let i = oben + 1; i < zeilen.length && zeilenNummer(t, ab + i) <= bis; i++) {
      if (zeilen[i][spalte] || !gilt(spalte, zeilen[i])) continue;
      // Kurze Zeilen enden vor der Spalte – ohne Lücken auffüllen
      zeilen[i] = Array.from({ length: Math.max(zeilen[i].length, spalte + 1) }, (_, s) => (s === spalte ? wert : (zeilen[i][s] ?? '')));
    }
  }
  return zeilen;
}

/** „ des Blatts „Planliste““ hinter „Überschriften aus Zeile …“ – leer, wenn die Mappe nur ein Blatt zur Wahl stellt. */
export const desBlatts = (t: ImportTabelle) => (t.blatt ? ` des Blatts „${t.blatt}“` : '');

/**
 * Schluss der Meldung, wenn die Kopfzeile kein Pflichtfeld nennt: wie es
 * weitergeht. Bei mehreren Blättern zuerst das Feld „Tabellenblatt“ – die
 * Liste steht dann oft auf einem der anderen (höchstens drei beim Namen
 * genannt) –, sonst „Spalten zuordnen …“.
 */
export function meldungsSchluss(t: ImportTabelle): string {
  if (!t.blatt) return ' – ordnen Sie die Spalten über „Spalten zuordnen …“ zu.';
  return `. Steht die Liste auf einem anderen Blatt (${andereBlaetterGenannt(t)}), wählen Sie es unter „Tabellenblatt“ – sonst ordnen Sie die Spalten über „Spalten zuordnen …“ zu.`;
}

/** Die anderen Blätter, wie die Meldung sie nennt – höchstens drei beim Namen. */
const andereBlaetterGenannt = (t: ImportTabelle) =>
  `${t.andereBlaetter
    .slice(0, 3)
    .map((name) => `„${name}“`)
    .join(', ')}${t.andereBlaetter.length > 3 ? ' …' : ''}`;

/**
 * Meldung, wenn die Kopfzeile nur vermutet ist (`vermutet`) und die vermutete
 * Zeile ein Pflichtfeld nennt: Das Feld fehlt dann nicht – die Zeile ist zu
 * prüfen und mit „Zuordnung übernehmen“ in „Spalten zuordnen“ zu bestätigen.
 * (Nennt die vermutete Zeile kein Pflichtfeld, sagt die Meldung des Imports,
 * welches fehlt, und endet mit `meldungsSchluss`.)
 */
export function vermutetText(t: ImportTabelle): string {
  const nummer = zeilenNummer(t, t.kopfIndex);
  const kopf = (t.zeilen[t.kopfIndex] ?? []).filter((k) => k.trim()).join(', ') || '(keine)';
  return t.blatt
    ? `Auf dem Blatt „${t.blatt}“ sind die Spaltenüberschriften nicht sicher erkannt. KaPlan vermutet sie in Zeile ${nummer}: ${kopf}. Steht die Liste auf einem anderen Blatt (${andereBlaetterGenannt(t)}), wählen Sie es unter „Tabellenblatt“ – sonst prüfen Sie die Zeile über „Spalten zuordnen …“ und übernehmen Sie die Zuordnung.`
    : `Die Spaltenüberschriften sind nicht sicher erkannt. KaPlan vermutet sie in Zeile ${nummer}: ${kopf} – bitte prüfen Sie die Zeile über „Spalten zuordnen …“ und übernehmen Sie die Zuordnung.`;
}

/** Meldung, wenn die Kopfzeile die letzte Zeile der Tabelle ist. */
export function keineDatenzeilenText(t: ImportTabelle): string {
  const nummer = zeilenNummer(t, t.kopfIndex);
  return t.blatt
    ? `Auf dem Blatt „${t.blatt}“ stehen unter den Spaltenüberschriften (Zeile ${nummer}) keine Datenzeilen.`
    : `Unter den Spaltenüberschriften (Zeile ${nummer}) stehen keine Datenzeilen.`;
}

/**
 * Was sich das Projekt merkt, wenn ein Import übernommen wird – erst dann, ein
 * abgebrochener Import hinterlässt nichts: die Zuordnung von Hand des Dialogs
 * (`dialog`) für die Überschriften der übernommenen Kopfzeile (`kopf`). Was
 * das Projekt schon führte (`bisher`), bleibt, soweit der Dialog es nicht
 * aufgehoben hat. Was im Dialog für eine andere Zeile, ein anderes Blatt oder
 * eine andere Datei zugeordnet wurde, gehört nicht zu dem, was übernommen
 * wird, und wird nicht gemerkt. Liefert `null`, wenn sich nichts ändert.
 */
export function spaltenMerken(
  bisher: GemerkteSpalten,
  dialog: GemerkteSpalten,
  kopf: readonly string[],
): GemerkteSpalten | null {
  const inKopfzeile = new Set(kopf.map(ueberschriftSchluessel).filter(Boolean));
  const neu: GemerkteSpalten = {};
  for (const [schluessel, feld] of Object.entries(dialog)) {
    if (inKopfzeile.has(schluessel)) neu[schluessel] = feld;
    else if (Object.hasOwn(bisher, schluessel)) neu[schluessel] = bisher[schluessel];
  }
  const unveraendert =
    Object.keys(neu).length === Object.keys(bisher).length &&
    Object.entries(neu).every(([schluessel, feld]) => Object.hasOwn(bisher, schluessel) && bisher[schluessel] === feld);
  return unveraendert ? null : neu;
}
