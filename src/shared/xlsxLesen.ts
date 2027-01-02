/**
 * Lesen von Excel-Arbeitsmappen (.xlsx) und Textlisten (.csv) im Browser –
 * ohne externe Abhängigkeit.
 *
 * Die ZIP-Einträge einer Arbeitsmappe sind in der Regel mit „deflate“ gepackt;
 * ausgepackt wird mit der im Browser eingebauten DecompressionStream-Schnittstelle.
 */

export interface GeleseneTabelle {
  name: string;
  /**
   * Zeilen der Tabelle, in der Regel zuerst die Spaltenüberschriften (stehen
   * Titelzeilen darüber: `kopfzeileFinden`). Ganz leere Zeilen fehlen.
   */
  zeilen: string[][];
  /**
   * Nummer jeder Zeile in `zeilen` so, wie sie in Excel bzw. in der Textdatei
   * steht (1-basiert) – leere Zeilen fehlen in `zeilen`, zählen hier aber mit.
   */
  zeilenNummern?: number[];
  /**
   * Senkrecht verbundene Zellen (Spalte wie in `zeilen`, Zeilen wie in `zeilenNummern`). Ihren Wert trägt nur
   * die oberste Zeile; die übrigen stehen in `zeilen` leer – gefüllt wird hier nichts, das entscheidet der
   * jeweilige Import. Von einem Bereich über mehrere Spalten steht hier nur die erste. Nur aus .xlsx.
   */
  verbunden?: { spalte: number; von: number; bis: number }[];
}

/* ----------------------------- ZIP ------------------------------- */

interface ZipEintrag {
  name: string;
  methode: number;
  offset: number;
  groesse: number;
}

function leseZipVerzeichnis(daten: DataView): ZipEintrag[] {
  // Ende des Zentralverzeichnisses von hinten suchen
  let eocd = -1;
  for (let i = daten.byteLength - 22; i >= 0 && i > daten.byteLength - 66_000; i--) {
    if (daten.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) {
    // Dieselbe Kennung am Anfang tragen das alte Excel-Format und eine mit Kennwort gespeicherte .xlsx
    const altesFormat = daten.byteLength >= 4 && daten.getUint32(0) === 0xd0cf11e0;
    throw new Error(
      altesFormat
        ? 'Die Datei ist im alten Excel-Format (.xls) oder mit einem Kennwort geschützt. Bitte in Excel ohne Kennwort als .xlsx speichern.'
        : 'Das ist keine Excel-Datei (.xlsx). Lesbar sind .xlsx und .csv.',
    );
  }

  const anzahl = daten.getUint16(eocd + 10, true);
  let pos = daten.getUint32(eocd + 16, true);
  const eintraege: ZipEintrag[] = [];
  const decoder = new TextDecoder();

  for (let i = 0; i < anzahl; i++) {
    if (daten.getUint32(pos, true) !== 0x02014b50) break;
    const methode = daten.getUint16(pos + 10, true);
    const groesse = daten.getUint32(pos + 20, true);
    const nameLaenge = daten.getUint16(pos + 28, true);
    const extraLaenge = daten.getUint16(pos + 30, true);
    const kommentarLaenge = daten.getUint16(pos + 32, true);
    const offset = daten.getUint32(pos + 42, true);
    const name = decoder.decode(new Uint8Array(daten.buffer, daten.byteOffset + pos + 46, nameLaenge));
    eintraege.push({ name, methode, offset, groesse });
    pos += 46 + nameLaenge + extraLaenge + kommentarLaenge;
  }
  return eintraege;
}

async function entpacke(puffer: ArrayBuffer, daten: DataView, eintrag: ZipEintrag): Promise<string> {
  const nameLaenge = daten.getUint16(eintrag.offset + 26, true);
  const extraLaenge = daten.getUint16(eintrag.offset + 28, true);
  const start = eintrag.offset + 30 + nameLaenge + extraLaenge;
  const roh = new Uint8Array(puffer, start, eintrag.groesse);

  if (eintrag.methode === 0) return new TextDecoder().decode(roh);
  if (eintrag.methode !== 8) throw new Error('Die Datei verwendet ein nicht unterstütztes Packverfahren.');

  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Dieser Browser kann keine Excel-Dateien entpacken – bitte die Liste als CSV speichern.');
  }
  const strom = new Blob([roh]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(strom).text();
}

/* ---------------------------- XLSX ------------------------------- */

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_BEZIEHUNG = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** Spaltenname zu Index: A → 0, AA → 26. */
function spaltenIndex(ref: string): number {
  const buchstaben = /^([A-Z]+)/.exec(ref)?.[1] ?? 'A';
  let index = 0;
  for (const z of buchstaben) index = index * 26 + (z.charCodeAt(0) - 64);
  return index - 1;
}

function textVon(el: Element | null): string {
  if (!el) return '';
  return Array.from(el.getElementsByTagNameNS(NS, 't'))
    .map((t) => t.textContent ?? '')
    .join('');
}

/**
 * Stellenzahl je Zellstil, dessen Zahlenformat eine ganze Zahl mit führenden
 * Nullen auffüllt (nur Nullen, z. B. „00000“ – Excels Sonderformat
 * „Postleitzahl“). Ohne sie würde aus der Postleitzahl 01067 die Zahl „1067“,
 * denn gespeichert ist nur der Zahlenwert.
 */
function nullenFormate(xml: Document): Map<number, number> {
  const codes = new Map<string, string>();
  for (const f of Array.from(xml.getElementsByTagNameNS(NS, 'numFmt'))) {
    codes.set(f.getAttribute('numFmtId') ?? '', f.getAttribute('formatCode') ?? '');
  }
  const stellen = new Map<number, number>();
  const xfs = xml.getElementsByTagNameNS(NS, 'cellXfs')[0];
  if (!xfs) return stellen;
  Array.from(xfs.getElementsByTagNameNS(NS, 'xf')).forEach((xf, index) => {
    // Erster Abschnitt des Formats (positive Zahlen), Maskierungen entfernt
    const code = (codes.get(xf.getAttribute('numFmtId') ?? '') ?? '').split(';')[0].replace(/[\\"]/g, '');
    if (/^0{2,}$/.test(code)) stellen.set(index, code.length);
  });
  return stellen;
}

/** Liest alle Tabellenblätter einer Arbeitsmappe. */
export async function xlsxLesen(datei: File): Promise<GeleseneTabelle[]> {
  const puffer = await datei.arrayBuffer();
  const daten = new DataView(puffer);
  const eintraege = leseZipVerzeichnis(daten);
  const finde = (name: string) => eintraege.find((e) => e.name === name);

  // Gemeinsame Zeichenketten
  const geteilt: string[] = [];
  const sharedEintrag = finde('xl/sharedStrings.xml');
  if (sharedEintrag) {
    const xml = new DOMParser().parseFromString(await entpacke(puffer, daten, sharedEintrag), 'application/xml');
    for (const si of Array.from(xml.getElementsByTagNameNS(NS, 'si'))) geteilt.push(textVon(si));
  }

  // Zahlenformate mit führenden Nullen
  let nullen = new Map<number, number>();
  const stilEintrag = finde('xl/styles.xml');
  if (stilEintrag) {
    nullen = nullenFormate(new DOMParser().parseFromString(await entpacke(puffer, daten, stilEintrag), 'application/xml'));
  }

  // Blätter in der Reihenfolge der Mappe: Name aus workbook.xml, Datei über die
  // Beziehung r:id (xl/_rels/workbook.xml.rels). Die Nummer im Dateinamen sagt
  // nichts über die Reihenfolge – wer Blätter umordnet, benennt die Dateien
  // nicht unbedingt um, und dann stünden die Namen an fremden Inhalten.
  const ziele = new Map<string, string>();
  const relEintrag = finde('xl/_rels/workbook.xml.rels');
  if (relEintrag) {
    const xml = new DOMParser().parseFromString(await entpacke(puffer, daten, relEintrag), 'application/xml');
    for (const rel of Array.from(xml.getElementsByTagNameNS('*', 'Relationship'))) {
      const id = rel.getAttribute('Id');
      const ziel = rel.getAttribute('Target');
      if (id && ziel) ziele.set(id, ziel.startsWith('/') ? ziel.slice(1) : `xl/${ziel}`);
    }
  }
  const namen: string[] = [];
  let blaetter: { name: string; eintrag: ZipEintrag }[] = [];
  let zugeordnet = false;
  const wbEintrag = finde('xl/workbook.xml');
  if (wbEintrag) {
    const xml = new DOMParser().parseFromString(await entpacke(puffer, daten, wbEintrag), 'application/xml');
    const sheets = Array.from(xml.getElementsByTagNameNS(NS, 'sheet'));
    zugeordnet = sheets.length > 0;
    for (const sheet of sheets) {
      const name = sheet.getAttribute('name') ?? `Tabelle${namen.length + 1}`;
      namen.push(name);
      const ziel = ziele.get(sheet.getAttributeNS(NS_BEZIEHUNG, 'id') ?? sheet.getAttribute('r:id') ?? '');
      const eintrag = ziel ? finde(ziel) : undefined;
      if (!ziel || !eintrag) zugeordnet = false;
      // Diagrammblätter u. Ä. stehen auch in der Mappe, haben aber keine Zellen
      else if (ziel.startsWith('xl/worksheets/')) blaetter.push({ name, eintrag });
    }
  }
  // Fehlt die Zuordnung (oder passt sie nicht), wie bisher nach der Nummer im Dateinamen
  if (!zugeordnet) {
    blaetter = eintraege
      .filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/.test(e.name))
      .sort((a, b) => Number(/(\d+)/.exec(a.name)![1]) - Number(/(\d+)/.exec(b.name)![1]))
      .map((eintrag, i) => ({ name: namen[i] ?? `Tabelle${i + 1}`, eintrag }));
  }

  const tabellen: GeleseneTabelle[] = [];
  for (const blatt of blaetter) {
    const xml = new DOMParser().parseFromString(await entpacke(puffer, daten, blatt.eintrag), 'application/xml');
    const zeilen: string[][] = [];
    const zeilenNummern: number[] = [];
    let letzteNummer = 0;

    for (const row of Array.from(xml.getElementsByTagNameNS(NS, 'row'))) {
      // Zeilennummer aus dem Attribut r; fehlt es, folgt sie auf die vorige
      const r = Number(row.getAttribute('r'));
      const nummer = Number.isInteger(r) && r > letzteNummer ? r : letzteNummer + 1;
      letzteNummer = nummer;
      const zeile: string[] = [];
      let letzteSpalte = -1;
      for (const c of Array.from(row.getElementsByTagNameNS(NS, 'c'))) {
        // Spalte aus dem Zellbezug; fehlt er, folgt die Zelle auf die vorige (wie bei den Zeilen)
        const bezug = c.getAttribute('r');
        const spalte = bezug ? spaltenIndex(bezug) : letzteSpalte + 1;
        letzteSpalte = spalte;
        const typ = c.getAttribute('t');
        let wert = '';
        if (typ === 's') {
          const v = c.getElementsByTagNameNS(NS, 'v')[0];
          wert = geteilt[Number(v?.textContent ?? '0')] ?? '';
        } else if (typ === 'inlineStr') {
          wert = textVon(c.getElementsByTagNameNS(NS, 'is')[0] ?? null);
        } else {
          wert = c.getElementsByTagNameNS(NS, 'v')[0]?.textContent ?? '';
          // Ganze Zahl mit Format „00000“ o. Ä.: wie in Excel angezeigt auffüllen
          const stellen = nullen.get(Number(c.getAttribute('s') ?? '0'));
          if (stellen && (typ === null || typ === 'n') && /^\d+$/.test(wert.trim())) {
            wert = wert.trim().padStart(stellen, '0');
          }
        }
        while (zeile.length < spalte) zeile.push('');
        zeile[spalte] = wert.trim();
      }
      if (zeile.some((z) => z !== '')) {
        zeilen.push(zeile);
        zeilenNummern.push(nummer);
      }
    }

    const verbunden = Array.from(xml.getElementsByTagNameNS(NS, 'mergeCell')).flatMap((m) => {
      const [, spalte, von, bis] = /^([A-Z]+)(\d+):[A-Z]+(\d+)$/.exec(m.getAttribute('ref') ?? '') ?? [];
      return Number(bis) > Number(von) ? [{ spalte: spaltenIndex(spalte), von: Number(von), bis: Number(bis) }] : [];
    });

    tabellen.push({ name: blatt.name, zeilen, zeilenNummern, verbunden });
  }
  return tabellen;
}

/* ----------------------------- CSV ------------------------------- */

/**
 * Text einer Datei: UTF-8, sonst Windows-1252 (so speichert das deutsche
 * Excel „CSV (Trennzeichen-getrennt)“); ein Byte-Order-Mark entfällt.
 */
export function textDekodieren(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * Liest eine Textliste; Trennzeichen wird erkannt (Semikolon, Komma, Tabulator),
 * die Zeichenkodierung ebenso (`textDekodieren`).
 */
export async function csvLesen(datei: File): Promise<GeleseneTabelle[]> {
  const text = textDekodieren(new Uint8Array(await datei.arrayBuffer()));
  const erste = text.split(/\r?\n/)[0] ?? '';
  const trenner = [';', '\t', ','].reduce((a, b) =>
    (erste.split(b).length > erste.split(a).length ? b : a),
  ';');

  const zeilen: string[][] = [];
  const zeilenNummern: number[] = [];
  // Datensätze zählen wie Zeilen in Excel – auch leere; ein Umbruch in Anführungszeichen beginnt keinen neuen
  let nummer = 1;
  let feld = '';
  let zeile: string[] = [];
  let inAnfuehrung = false;

  for (let i = 0; i < text.length; i++) {
    const z = text[i];
    if (inAnfuehrung) {
      if (z === '"' && text[i + 1] === '"') {
        feld += '"';
        i++;
      } else if (z === '"') inAnfuehrung = false;
      else feld += z;
      continue;
    }
    if (z === '"') inAnfuehrung = true;
    else if (z === trenner) {
      zeile.push(feld.trim());
      feld = '';
    } else if (z === '\n') {
      zeile.push(feld.trim());
      if (zeile.some((f) => f !== '')) {
        zeilen.push(zeile);
        zeilenNummern.push(nummer);
      }
      nummer++;
      zeile = [];
      feld = '';
    } else if (z !== '\r') feld += z;
  }
  zeile.push(feld.trim());
  if (zeile.some((f) => f !== '')) {
    zeilen.push(zeile);
    zeilenNummern.push(nummer);
  }

  return [{ name: datei.name, zeilen, zeilenNummern }];
}

/** Liest .xlsx oder .csv anhand der Dateiendung. */
export async function tabelleLesen(datei: File): Promise<GeleseneTabelle[]> {
  if (/\.csv$/i.test(datei.name) || /\.txt$/i.test(datei.name)) return csvLesen(datei);
  return xlsxLesen(datei);
}

/**
 * Schlüssel einer Spaltenüberschrift: ohne Groß-/Kleinschreibung, Umlaute,
 * Leer- und Satzzeichen („Plan-Nr.“ wie „Plan Nr“). Unter ihm merkt sich ein
 * Import eine Zuordnung von Hand (siehe `spaltenZuordnen`).
 */
export function ueberschriftSchluessel(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Zuordnung von Hand: Schlüssel der Überschrift (`ueberschriftSchluessel`) →
 * Feld; ein leeres Feld heißt „nicht übernehmen“.
 */
export type GemerkteSpalten = Record<string, string>;

/**
 * Ordnet die Spalten einer Tabelle den erwarteten Feldern zu. Groß-/Klein-
 * schreibung, Umlaute und Leerzeichen werden dabei ignoriert. Eine gemerkte
 * Zuordnung (`gemerkt`) gilt vor den erkannten Schreibweisen: Ihre Spalten
 * und Felder sind damit vergeben.
 */
export function spaltenZuordnen(
  kopf: string[],
  felder: Record<string, string[]>,
  gemerkt: GemerkteSpalten = {},
): Record<string, number> {
  const kopfNorm = kopf.map(ueberschriftSchluessel);
  const zuordnung: Record<string, number> = {};
  // Erst die Zuordnung von Hand – je Feld die erste Spalte mit dieser Überschrift
  kopfNorm.forEach((k, index) => {
    const feld = k && Object.hasOwn(gemerkt, k) ? gemerkt[k] : '';
    if (feld && Object.hasOwn(felder, feld) && zuordnung[feld] === undefined) zuordnung[feld] = index;
  });
  for (const [feld, bezeichnungen] of Object.entries(felder)) {
    if (zuordnung[feld] !== undefined) continue;
    const index = kopfNorm.findIndex(
      (k) => !Object.hasOwn(gemerkt, k) && bezeichnungen.some((b) => ueberschriftSchluessel(b) === k),
    );
    if (index >= 0) zuordnung[feld] = index;
  }
  return zuordnung;
}

/** In so vielen Zeilen vom Anfang einer Tabelle sucht `kopfzeileFinden` die Überschriften. */
export const KOPFZEILE_SUCHTIEFE = 15;

/**
 * Stelle der Kopfzeile in den ersten 15 Zeilen – über der Tabelle dürfen
 * Titel, Projekt oder Stand stehen.
 *
 * Ohne `pflicht`: die erste Zeile, in der mindestens zwei Spalten einem Feld
 * zugeordnet sind (samt der gemerkten Zuordnung); findet sich keine, die erste
 * Zeile.
 *
 * Mit `pflicht` – den Feldern, von denen die Kopfzeile mindestens eines nennen
 * muss, damit der Import die Tabelle lesen kann – in drei Stufen:
 * 1. die Zeile der Regel oben, wenn sie ein Pflichtfeld nennt: Was ohne
 *    Pflichtfelder richtig gefunden wird, bleibt dieselbe Zeile;
 * 2. sonst die erste Zeile mit mindestens zwei zugeordneten Spalten, darunter
 *    ein Pflichtfeld – ein Kopfblock über der Liste („Datum: … Index: …“) gilt
 *    so nicht mehr als Kopfzeile;
 * 3. sonst eine Vermutung (`kopfzeileVermuten`) für eine Liste, deren
 *    Überschriften nicht erkannt werden.
 * Stufe 1 und 2 sind die **erkannte** Kopfzeile (`kopfzeileErkennen`), Stufe 3
 * ist nur vermutet. Ob eine Zeile erkannt oder vermutet ist, sagt allein
 * `kopfzeileErkennen` (`null` = vermutet) – nicht die Zuordnung der Zeile:
 * Auch eine vermutete Zeile kann zufällig ein Pflichtfeld nennen (ein
 * Deckblatt mit „Bezeichnung“), und wer sie deshalb für erkannt hielte, läse
 * sie ohne Rückfrage.
 */
export function kopfzeileFinden(
  zeilen: string[][],
  felder: Record<string, string[]>,
  gemerkt: GemerkteSpalten = {},
  pflicht: readonly string[] = [],
): number {
  if (pflicht.length === 0) return kopfzeilenSuche(zeilen, felder, gemerkt).bisher;
  return kopfzeileErkennen(zeilen, felder, gemerkt, pflicht) ?? kopfzeileVermuten(zeilen);
}

/**
 * Stelle der **erkannten** Kopfzeile – Stufe 1 und 2 von `kopfzeileFinden` mit
 * den Pflichtfeldern `pflicht` –, oder `null`, wenn sich in den ersten 15
 * Zeilen keine an einem Pflichtfeld erkennen lässt (`kopfzeileFinden` liefert
 * dann die Vermutung). Eine erkannte Zeile nennt stets ein Pflichtfeld.
 */
export function kopfzeileErkennen(
  zeilen: string[][],
  felder: Record<string, string[]>,
  gemerkt: GemerkteSpalten,
  pflicht: readonly string[],
): number | null {
  const { zuordnungen, zweiZugeordnet, bisher } = kopfzeilenSuche(zeilen, felder, gemerkt);
  const nenntPflicht = (i: number) => pflicht.some((feld) => zuordnungen[i]?.[feld] !== undefined);
  if (nenntPflicht(bisher)) return bisher;
  const mitPflicht = zuordnungen.findIndex((_, i) => zweiZugeordnet(i) && nenntPflicht(i));
  return mitPflicht >= 0 ? mitPflicht : null;
}

/**
 * Zuordnung der ersten 15 Zeilen und die Zeile der Regel ohne Pflichtfelder
 * (`bisher`: die erste mit mindestens zwei zugeordneten Spalten, sonst die
 * erste Zeile).
 */
function kopfzeilenSuche(zeilen: string[][], felder: Record<string, string[]>, gemerkt: GemerkteSpalten) {
  const zuordnungen = zeilen.slice(0, KOPFZEILE_SUCHTIEFE).map((z) => spaltenZuordnen(z, felder, gemerkt));
  const zweiZugeordnet = (i: number) => Object.keys(zuordnungen[i]).length >= 2;
  const bisher = Math.max(
    zuordnungen.findIndex((_, i) => zweiZugeordnet(i)),
    0,
  );
  return { zuordnungen, zweiZugeordnet, bisher };
}

/**
 * Vermutete Kopfzeile einer Tabelle, deren Überschriften nicht erkannt werden:
 * von den ersten 15 Zeilen, unter denen noch Zeilen folgen, die erste, die
 * fast so viele gefüllte Zellen hat wie die breiteste (mindestens drei
 * Viertel) – Titelzeilen über einer Liste sind schmaler als sie, einer
 * Kopfzeile dürfen einzelne Überschriften fehlen (Spalte ohne Namen,
 * verbundene Zellen). Zeilen eines Kopfblocks kommen nicht in Frage: Dort
 * stehen Beschriftungen mit Doppelpunkt neben ihren Werten („Aufgestellt: ·
 * Hofmann & Partner · Datum: · 18.12.2026“) – eine Zeile, in der alle Zellen
 * auf einen Doppelpunkt enden, ist dagegen eine Kopfzeile in dieser
 * Schreibweise. Bleibt keine Zeile übrig, die erste.
 */
export function kopfzeileVermuten(zeilen: string[][]): number {
  const gefuellt = (z: string[]) => z.filter((zelle) => zelle.trim() !== '');
  const kopfblock = (z: string[]) => {
    const mitDoppelpunkt = gefuellt(z).filter((zelle) => zelle.trim().endsWith(':')).length;
    return mitDoppelpunkt > 0 && mitDoppelpunkt < gefuellt(z).length;
  };
  const breite = zeilen
    .slice(0, KOPFZEILE_SUCHTIEFE)
    .map((z, i) => (i < zeilen.length - 1 && !kopfblock(z) ? gefuellt(z).length : 0));
  const breiteste = Math.max(0, ...breite);
  return breiteste === 0 ? 0 : breite.findIndex((anzahl) => anzahl * 4 >= breiteste * 3);
}

/** Überschriften der Kopfzeile, die keinem Feld zugeordnet sind (leere Zellen zählen nicht). */
export function nichtZugeordnet(kopf: string[], spalten: Record<string, number>): string[] {
  const vergeben = new Set(Object.values(spalten));
  return kopf.flatMap((k, i) => (k.trim() && !vergeben.has(i) ? [k.trim()] : []));
}

/** Ergebnis von `datumPruefen`: das ISO-Datum, sonst warum keines gelesen wurde (leere Angabe: beides leer). */
export interface DatumGelesen {
  datum: string | null;
  /** `unlesbar`: keine bekannte Schreibweise („KW 05/2027“); `ungueltig`: Tag oder Monat gibt es nicht („31.02.2027“). */
  fehler: 'unlesbar' | 'ungueltig' | null;
}

/** Gibt es den Tag? Monat 1–12, Tag bis zum Monatsende (Schaltjahre mitgerechnet). */
function tagGibtEs(jahr: number, monat: number, tag: number): boolean {
  if (monat < 1 || monat > 12 || tag < 1) return false;
  return tag <= new Date(Date.UTC(jahr, monat, 0)).getUTCDate();
}

/**
 * Wandelt gebräuchliche Datumsangaben in ein ISO-Datum – Excel-Tageszahl
 * (auch mit Uhrzeit), „30.10.2026“, „30.10.26“, auch mit Uhrzeit
 * („30.10.2026 01:00“, „30.10.26 8:15:00“), und ISO („2026-10-30“,
 * „2026-10-30T01:00“). Die Uhrzeit fällt weg. Tag und Monat werden geprüft:
 * „31.02.2027“ ist ungültig, nicht der „2027-02-31“; ein dreistelliges Jahr
 * („30.10.202“) ist unlesbar.
 */
export function datumPruefen(wert: string): DatumGelesen {
  const text = wert.trim();
  if (!text) return { datum: null, fehler: null };
  // Excel speichert Datumsangaben als Tageszahl seit dem 30.12.1899
  if (/^\d{5}(\.\d+)?$/.test(text)) {
    const tage = Number(text);
    const d = new Date(Date.UTC(1899, 11, 30) + tage * 86_400_000);
    return { datum: d.toISOString().slice(0, 10), fehler: null };
  }
  const iso = (jahr: string, monat: string, tag: string): DatumGelesen =>
    tagGibtEs(Number(jahr), Number(monat), Number(tag))
      ? { datum: `${jahr}-${monat.padStart(2, '0')}-${tag.padStart(2, '0')}`, fehler: null }
      : { datum: null, fehler: 'ungueltig' };
  // Das Jahr zwei- oder vierstellig – „30.10.202“ ist kein Datum (nicht das Jahr 202)
  const de = /^(\d{1,2})[.](\d{1,2})[.](\d{4}|\d{2})(?:,?[ T]+\d{1,2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?:\s*Uhr)?)?$/i.exec(text);
  if (de) return iso(de[3].length === 2 ? `20${de[3]}` : de[3], de[2], de[1]);
  const isoText = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (isoText) return iso(isoText[1], isoText[2], isoText[3]);
  return { datum: null, fehler: 'unlesbar' };
}

/** Wie `datumPruefen`, nur das Datum – null bei leerer, unlesbarer oder ungültiger Angabe. */
export function datumLesen(wert: string): string | null {
  return datumPruefen(wert).datum;
}
