/**
 * Gemeinsame Beschreibung der Excel-Vorlagen für den Upload von Plänen und
 * Kontakten.
 *
 * Hier stehen die erwarteten Spalten, die erkannten Schreibweisen und die
 * Beispielzeilen. Sowohl die Import-Dialoge als auch die Seite „Vorlagen“
 * greifen darauf zu, damit heruntergeladene Vorlage und eingelesene Datei
 * immer zusammenpassen.
 */
import { dateiLaden, xlsxErzeugen } from '../../../shared/xlsx';
import { datumPruefen, spaltenZuordnen, ueberschriftSchluessel, type GemerkteSpalten } from '../../../shared/xlsxLesen';

/* ------------------------------------------------------------------ */
/* Pläne, Planverzeichnisse und Planpakete                             */
/* ------------------------------------------------------------------ */

/** Spalten der Planvorlage in der Reihenfolge der Datei. */
export const PLAN_KOPFZEILE = [
  'Art',
  'Plancodierung / Name',
  'Titel',
  'Index/Ausgabe',
  'Gewerk',
  'Planungsphase',
  'Planpaket',
  'Planverzeichnis',
  'Eingang Soll',
  'Datum Ausgabe',
  'Workflow',
  'Bemerkung',
];

/**
 * Erkannte Schreibweisen je Feld; die erste ist die der Vorlage. Dazu die
 * Überschriften der Kurz- und Langfassung („Plancode“, „Plancodierung /
 * Codierung“) und üblicher Planlisten („Plan-Nr.“, „Planinhalt“, „Rev.“).
 * Weitere, die erst gelten, wo diese ein Feld leer lassen, stehen in
 * `PLAN_SPALTEN_WEITERE`. Was keine davon trifft, ordnet „Spalten zuordnen …“
 * im Import von Hand zu.
 */
export const PLAN_SPALTEN: Record<string, string[]> = {
  art: ['Art', 'Typ'],
  nummer: [
    'Plancodierung / Name',
    'Plancodierung/Name Planpaket / Name PLV',
    'Plancodierung/Name Planpaket / Name Plan VZ',
    'Plancodierung',
    'Name Planpaket',
    'Name PLV',
    'Name PlanVZ',
    'Name Plan VZ',
    'Plancodierung / Codierung',
    'Codierung',
    'Plan-Nr.',
    'Plannummer',
    'Plancode',
    'Nummer',
    'Name',
  ],
  titel: ['Titel', 'Bezeichnung', 'Planinhalt'],
  index: ['Index/Ausgabe', 'Index', 'Ausgabe', 'Revision', 'Rev.'],
  gewerk: ['Gewerk'],
  planungsphase: ['Planungsphase', 'Phase'],
  paket: ['Planpaket', 'Paket'],
  parent: ['Planverzeichnis', 'Übergeordnet', 'Gehört zu'],
  eingangSoll: ['Eingang Soll', 'Eingang', 'Soll'],
  datum: ['Datum Ausgabe', 'Ausgabedatum', 'Datum'],
  workflow: ['Workflow', 'Prozesskette', 'Kette'],
  bemerkung: ['Bemerkung', 'Notiz'],
};

/**
 * Weitere Schreibweisen aus Planlisten der Büros – nur für Felder, zu denen
 * `PLAN_SPALTEN` keine Spalte findet (`mitWeiterenSpalten`): In `PLAN_SPALTEN`
 * selbst schlüge „Lieferdatum“ links von „Eingang Soll“ die richtige Spalte.
 * Bewusst nicht dabei sind „Termin“ und „Soll-Termin“ (welcher?), „Abgabe“ (Tag
 * der Abgabe, Ja/Nein oder Bearbeiter), „Planname“ (bei manchen Büros der
 * Dateiname) und „Inhalt“. Auch die Namen fürs Eingang Soll sagen nicht, ob der
 * geplante oder der tatsächliche Tag gemeint ist: Nennt eine andere Spalte
 * ebenfalls einen Termin, gelten sie nicht (`nenntTermin`).
 */
export const PLAN_SPALTEN_WEITERE: Record<string, string[]> = {
  nummer: ['Zeichnungsnummer', 'Zeichnungs-Nr.'],
  titel: ['Planbezeichnung', 'Planbenennung', 'Benennung', 'Plantitel'],
  index: ['Ind.', 'Planindex'],
  eingangSoll: ['Liefertermin', 'Lieferdatum', 'Abgabetermin', 'Abgabedatum'],
  bemerkung: ['Bemerkungen', 'Anmerkung', 'Anmerkungen'],
};

/**
 * Lässt eine andere Überschrift offen, ob die gewählte Spalte (`gewaehlt`, als
 * Schlüssel) das Eingang Soll meint? So jede, in der „Termin“, „Abgabe“ oder „Soll“
 * vorkommt – auch in einer Zusammensetzung („Plantermin“, „Solldatum“), aber nicht
 * „Sollingen“: Oft ist die eine der geplante Tag, die andere der Tag der Lieferung.
 * Neben „Lieferdatum“ und „Abgabedatum“, die auch den Tag der Lieferung meinen
 * können, ebenso eine, die „geplant“ oder eine Frist für die Lieferung nennt
 * („Frist“, „Lieferfrist“, „Lieferung bis“, „fällig am“; nicht „Prüffrist“ und
 * „Frist (AT)“). „Liefertermin“ und „Abgabetermin“ gelten daneben weiter: Sie
 * nennen in der Regel den geplanten Tag.
 */
const nenntTermin = (ueberschrift: string, gewaehlt: string) =>
  /termin|abgabe/.test(ueberschriftSchluessel(ueberschrift)) ||
  /soll(?=datum|liefer|eingang|\P{L}|$)/u.test(ueberschrift.toLowerCase()) ||
  (gewaehlt.endsWith('datum') &&
    /geplant|^frist$|lieferfrist|lieferungbis|^fallig/.test(ueberschriftSchluessel(ueberschrift)));

const schluesselVon = (namen: readonly string[]) => new Set(namen.map(ueberschriftSchluessel));

/**
 * Ergänzt eine Zuordnung um die weiteren Schreibweisen eines Imports
 * (`PLAN_SPALTEN_WEITERE`, `ROLLEN_SPALTEN_WEITERE`). Was schon zugeordnet ist,
 * bleibt; gefüllt wird nur ein leer gebliebenes Feld, und nur mit einer Spalte,
 * die nicht von Hand zugeordnet ist (`gemerkt`, auch „– nicht übernehmen –“).
 * Leer bleibt es auch,
 * - wenn eine Spalte mit einer der ersten Schreibweisen des Feldes von Hand
 *   anders zugeordnet ist: Wer „Eingang Soll“ abwählt, will kein „Lieferdatum“,
 * - wenn mehrere Überschriften in Frage kommen („Liefertermin“ und
 *   „Lieferdatum“): Welche gemeint ist, entscheidet der Anwender.
 */
function mitWeiterenSpalten(
  spalten: Record<string, number>,
  kopf: string[],
  felder: Record<string, string[]>,
  weitere: Record<string, string[]>,
  gemerkt: GemerkteSpalten,
): Record<string, number> {
  const schluessel = kopf.map(ueberschriftSchluessel);
  const vonHand = (k: string) => Object.hasOwn(gemerkt, k);
  const ergaenzt = { ...spalten };
  for (const [feld, namen] of Object.entries(weitere)) {
    if (ergaenzt[feld] !== undefined) continue;
    const erste = schluesselVon(felder[feld] ?? []);
    if (schluessel.some((k) => erste.has(k) && vonHand(k))) continue;
    const gesucht = schluesselVon(namen);
    const treffer = new Set(schluessel.filter((k) => gesucht.has(k) && !vonHand(k)));
    if (treffer.size === 1) ergaenzt[feld] = schluessel.findIndex((k) => treffer.has(k));
  }
  return ergaenzt;
}

/**
 * Ist die Kopfzeile die eines Exports aus KaPlan? Die Langfassung führt je
 * Prozessschritt eine Zeile – als Planliste gelesen, gälte der Eingang eines
 * Schritts als Eingang Soll des Plans; der Import liest sie nicht. Kurzfassung,
 * Terminmatrix und Chronik (`kennspalten`) nennen dieselben Spalten am Eintrag
 * und lassen sich lesen; ihre übrigen Spalten sind Stand und Termine der
 * Schritte – auch ein Schritt „Abgabetermin“ ist dort kein Eingang Soll.
 */
export function exportAusKaPlan(kopf: readonly string[]): 'langfassung' | 'kennspalten' | null {
  const ueberschriften = new Set(kopf.map(ueberschriftSchluessel));
  const nennt = (...namen: string[]) => namen.every((name) => ueberschriften.has(ueberschriftSchluessel(name)));
  if (nennt('Prozessschritt', 'Schrittart')) return 'langfassung';
  return nennt('Planpaket', 'Plancode', 'Index/Ausgabe', 'Titel', 'Gewerk') ? 'kennspalten' : null;
}

/** „Nummer“ und „Name“ sagen nicht, wessen – oft zählt die Spalte nur die Zeilen. */
const UNGENAUE_CODIERUNG = schluesselVon(['Nummer', 'Name']);
/**
 * Überschriften, die ausdrücklich die Codierung des Plans nennen – zuerst die
 * bekannten, dann die weiteren. „Name PLV“ und „Name Planpaket“ gehören nicht
 * dazu: Neben „Nummer“ nennen sie oft das Verzeichnis bzw. Paket des Plans.
 */
const GENAUE_CODIERUNG = [
  schluesselVon(PLAN_SPALTEN.nummer.filter((name) => !/^(Nummer|Name)/.test(name))),
  schluesselVon(PLAN_SPALTEN_WEITERE.nummer),
];

/**
 * Spalten der Planliste – `spaltenZuordnen`, dazu:
 * - „Nummer“ und „Name“ sind nur der Rückfall für die Codierung: Nennt eine
 *   andere Spalte sie ausdrücklich („Nummer · Plancodierung · …“), gilt diese,
 *   und die laufende Nummer bleibt eine nicht erkannte Spalte.
 * - Felder, die leer geblieben sind, füllen die weiteren Schreibweisen
 *   (`mitWeiterenSpalten`) – den Titel nur neben einer Spalte mit der
 *   Codierung: Steht „Planbezeichnung“ allein, ist sie oft selbst die Codierung.
 *   Das Eingang Soll nur, wenn keine andere, nicht zugeordnete Spalte ebenfalls
 *   einen Termin nennt (`nenntTermin`) – sonst gälte neben „Soll-Termin“ der Tag
 *   der Lieferung. In einem Export aus KaPlan (`exportAusKaPlan`) gelten sie nicht.
 * Eine Zuordnung von Hand geht immer vor.
 */
export function planSpalten(
  kopf: string[],
  felder: Record<string, string[]>,
  gemerkt: GemerkteSpalten = {},
): Record<string, number> {
  const erkannt = spaltenZuordnen(kopf, felder, gemerkt);
  const schluessel = kopf.map(ueberschriftSchluessel);
  const vonHand = (k: string) => Object.hasOwn(gemerkt, k);
  const nummer = erkannt.nummer === undefined ? '' : schluessel[erkannt.nummer];
  if (UNGENAUE_CODIERUNG.has(nummer) && !vonHand(nummer)) {
    const genauer = GENAUE_CODIERUNG.map((namen) => schluessel.findIndex((k) => namen.has(k) && !vonHand(k)));
    erkannt.nummer = genauer.find((stelle) => stelle >= 0) ?? erkannt.nummer;
  }
  if (exportAusKaPlan(kopf)) return erkannt;
  const ergaenzt = mitWeiterenSpalten(erkannt, kopf, felder, PLAN_SPALTEN_WEITERE, gemerkt);
  if (ergaenzt.nummer === undefined && erkannt.titel === undefined) delete ergaenzt.titel;
  if (erkannt.eingangSoll === undefined && ergaenzt.eingangSoll !== undefined) {
    const gewaehlt = schluessel[ergaenzt.eingangSoll];
    const nochEiner = kopf.some(
      (name, i) => schluessel[i] !== gewaehlt && !vonHand(schluessel[i]) && nenntTermin(name, gewaehlt),
    );
    if (nochEiner) delete ergaenzt.eingangSoll;
  }
  return ergaenzt;
}

/** So weit voraus gilt eine Zahl noch als Termin – fünfstellige Nummern liest `datumPruefen` als Excel-Datum. */
const TERMIN_JAHRE_VORAUS = 10;

/**
 * Gingen „Titel“ oder „Eingang Soll“ verloren? Ihr Feld hat keine Spalte
 * (`spalten`), aber eine nicht erkannte sieht danach aus: fürs Eingang Soll
 * eine mit einem Datum ab heute – Plandatum und Bearbeitungsstand liegen
 * zurück –, für den Titel eine, die in mehr als der Hälfte der Zeilen ein
 * eigenes Wort nennt, nicht „1:50“, „A1“, den immer gleichen Bearbeiter oder
 * eine einzelne Bemerkung. Führt die Liste die Angabe schlicht nicht, geht
 * nichts verloren. Hat der Anwender eine Spalte dieses Feldes von Hand anders
 * zugeordnet („– nicht übernehmen –“), weiß er es.
 */
export function nichtErkannteAngaben(
  kopf: string[],
  zeilen: readonly string[][],
  spalten: Record<string, number>,
  gemerkt: GemerkteSpalten,
  heute: string,
): ('titel' | 'eingangSoll')[] {
  if (exportAusKaPlan(kopf)) return [];
  const schluessel = kopf.map(ueberschriftSchluessel);
  const vonHand = (k: string) => Object.hasOwn(gemerkt, k);
  const vergeben = new Set(Object.values(spalten));
  const offen = schluessel.flatMap((k, i) => (k && !vergeben.has(i) && !vonHand(k) ? [i] : []));
  const inhalt = zeilen.filter((zeile) => zeile.some((zelle) => zelle.trim()));
  const bis = `${Number(heute.slice(0, 4)) + TERMIN_JAHRE_VORAUS}${heute.slice(4)}`;
  const siehtAusWie = {
    titel: (werte: string[]) => new Set(werte.filter((w) => /\p{L}{4}/u.test(w))).size * 2 > inhalt.length,
    eingangSoll: (werte: string[]) =>
      werte.some((w) => {
        const { datum } = datumPruefen(w);
        return datum !== null && datum >= heute && datum <= bis;
      }),
  };
  return (['titel', 'eingangSoll'] as const).filter((feld) => {
    const namen = schluesselVon([...PLAN_SPALTEN[feld], ...PLAN_SPALTEN_WEITERE[feld]]);
    if (spalten[feld] !== undefined || schluessel.some((k) => namen.has(k) && vonHand(k))) return false;
    return offen.some((i) => siehtAusWie[feld](inhalt.map((zeile) => (zeile[i] ?? '').trim())));
  });
}

export const PLAN_BEISPIELE: string[][] = [
  ['Planpaket', 'PP-Nordkanal', 'Eisenbahnüberführung Nordkanal', '', 'KIB', '', '', '', '', '', '', 'Bündelt die Unterlagen zum Bauwerk'],
  ['Planverzeichnis', 'NK-KIB-PLV-001', 'Planverzeichnis Überbau', 'C', 'KIB', 'Ausführungsplanung', 'Eisenbahnüberführung Nordkanal', '', '14.10.2026', '01.10.2026', 'VVBau mit Prüfstatik', ''],
  ['Plan', 'NK-KIB-EÜ-001-GR', 'Grundriss Überbau', 'C', 'KIB', 'Ausführungsplanung', '', 'NK-KIB-PLV-001', '14.10.2026', '', '', 'läuft im Verzeichnis mit'],
  ['Plan', 'NK-LST-SP-102', 'Signallageplan Bereich Nord', 'B', 'LST', 'Ausführungsplanung', 'Bahnübergang Süd', '', '30.10.2026', '', 'VVBau STE', 'Einzelplan mit eigenem Planlauf'],
];

export function planVorlageLaden(): void {
  dateiLaden(
    xlsxErzeugen([{ name: 'Pläne', zeilen: [PLAN_KOPFZEILE, ...PLAN_BEISPIELE] }]),
    'Vorlage-Planliste.xlsx',
  );
}

/* ------------------------------------------------------------------ */
/* Funktion samt Besetzung (Reiter „Funktion“)                        */
/* ------------------------------------------------------------------ */

/**
 * Spalten der Vorlage. „Art“ ist die Art der Funktion (Kurzzeichen oder Name
 * einer Art des Funktionskatalogs, etwa „PSV“ oder „Prüfer“) – optional: Ohne
 * Angabe bekommt eine neue Funktion die Art, die der Katalog für ihre
 * Bezeichnung nennt, sonst „Sonstige“.
 */
export const ROLLEN_KOPFZEILE = [
  'Art',
  'Gewerk',
  'Funktion',
  'Kürzel',
  'Anrede',
  'Vorname',
  'Name',
  'Firma',
  'OE',
  'Telefon',
  'Mobil',
  'Email',
  'Straße',
  'Nr.',
  'PLZ',
  'Ort',
  'Notiz',
  'SharePoint Eingang',
  'SharePoint Ausgang',
];

/** Erkannte Schreibweisen der Funktionenliste – weitere, die erst für leer gebliebene Felder gelten: `ROLLEN_SPALTEN_WEITERE`. */
export const ROLLEN_SPALTEN: Record<string, string[]> = {
  art: ['Art', 'Art der Funktion', 'Kategorie'],
  gewerk: ['Gewerk'],
  funktion: ['Funktion', 'Rolle'],
  kuerzel: ['Kürzel', 'Kuerzel', 'Abkürzung'],
  anrede: ['Anrede'],
  vorname: ['Vorname'],
  nachname: ['Name', 'Nachname'],
  firma: ['Firma', 'Büro', 'Firma / Büro', 'Unternehmen'],
  oe: ['OE', 'Organisationseinheit'],
  telefon: ['Telefon', 'Tel', 'Telefonnummer'],
  mobil: ['Mobil', 'Mobilfunk', 'Handy', 'Mobiltelefon'],
  email: ['Email', 'E-Mail', 'Mail'],
  strasse: ['Straße', 'Strasse'],
  /** „Nr.“ zählt nur rechts von „Straße“ (siehe `funktionsSpalten`). */
  hausnummer: ['Nr.', 'Nr', 'Hausnummer'],
  plz: ['PLZ', 'Postleitzahl'],
  ort: ['Ort'],
  /** Die ganze Anschrift in einer Zelle – gilt, wenn die Zeile nicht Straße und Ort nennt. */
  anschrift: ['Anschrift', 'Adresse'],
  notiz: ['Notiz', 'Bemerkung'],
  sharepointEingang: ['SharePoint Eingang', 'SharePoint-Link Eingang', 'Link Eingang'],
  sharepointAusgang: ['SharePoint Ausgang', 'SharePoint-Link Ausgang', 'Link Ausgang'],
};

/** Straße und Hausnummer in einer Spalte – daneben ist „Nr.“ keine Hausnummer. */
const STRASSE_MIT_NR = [
  'Straße / Nr.',
  'Str. / Nr.',
  'Straße / Hausnr.',
  'Str. / Hausnr.',
  'Straße, Hausnummer',
  'Straße und Hausnummer',
];

/**
 * Weitere Schreibweisen aus Beteiligtenlisten – wie `PLAN_SPALTEN_WEITERE` nur
 * für leer gebliebene Felder. „Ansprechpartner“ und „Vor- und Nachname“ nennen
 * den vollen Namen – sie gelten nur ohne eine Spalte „Vorname“. Bewusst nicht
 * dabei sind „Kontakt“ (Person, Telefon oder E-Mail), „Aufgabe“ und „Titel“.
 */
export const ROLLEN_SPALTEN_WEITERE: Record<string, string[]> = {
  nachname: ['Ansprechpartner', 'Vor- und Nachname'],
  telefon: ['Telefon-Nr.', 'Tel.-Nr.'],
  mobil: ['Mobil-Nr.', 'Mobilnummer'],
  email: ['E-Mail-Adresse'],
  strasse: ['Str.', ...STRASSE_MIT_NR],
  ort: ['PLZ / Ort'],
  notiz: ['Bemerkungen', 'Anmerkung', 'Anmerkungen'],
};

const MIT_NR = schluesselVon(STRASSE_MIT_NR);
const PLZ_UND_ORT = ueberschriftSchluessel('PLZ / Ort');
/** Anders als „Nr.“ gelten sie überall, die erste vor der zweiten. */
const HAUSNUMMER_AUSGESCHRIEBEN = ['Hausnummer', 'Hausnr.'].map(ueberschriftSchluessel);

/**
 * Spalten der Funktionenliste – `spaltenZuordnen`, ergänzt um die weiteren
 * Schreibweisen (`mitWeiterenSpalten`), mit einer Berichtigung: Fast jede
 * Beteiligtenliste zählt ihre Zeilen in einer Spalte „Nr.“ durch, und die
 * laufende Nummer stünde sonst als Hausnummer in der Anschrift. „Nr.“ ist
 * deshalb nur die Hausnummer, wenn sie rechts von „Straße“ steht (wie in der
 * Vorlage; bei mehreren die erste rechts davon, auch hinter PLZ und Ort) –
 * sonst bleibt sie eine nicht erkannte Spalte, ebenso neben „Straße / Nr.“, wo
 * die Hausnummer schon dabeisteht. Eine Spalte „Hausnummer“ oder „Hausnr.“ gilt
 * immer, eine Zuordnung von Hand (`gemerkt`) auch: Von mehreren Spalten dieser
 * Überschrift nimmt sie ebenso die rechts von „Straße“, sonst die erste.
 * Steht „PLZ / Ort“ für den Ort, zählt eine eigene Spalte „PLZ“ nicht noch
 * einmal – außer von Hand.
 *
 * Die Schreibweise „Nr.“ bleibt in `ROLLEN_SPALTEN`: An ihr erkennt der Import
 * auch die Kopfzeile („Nr. · Name · …“ – mindestens zwei erkannte Spalten).
 */
export function funktionsSpalten(
  kopf: string[],
  felder: Record<string, string[]>,
  gemerkt: GemerkteSpalten = {},
): Record<string, number> {
  const erkannt = spaltenZuordnen(kopf, felder, gemerkt);
  const { hausnummer, ...uebrige } = mitWeiterenSpalten(erkannt, kopf, felder, ROLLEN_SPALTEN_WEITERE, gemerkt);
  if (erkannt.nachname === undefined && erkannt.vorname !== undefined) delete uebrige.nachname;
  const schluessel = kopf.map(ueberschriftSchluessel);
  const { plz, ort } = uebrige;
  const ortMitPlz = ort !== undefined && schluessel[ort] === PLZ_UND_ORT;
  if (ortMitPlz && plz !== undefined && !Object.hasOwn(gemerkt, schluessel[plz])) delete uebrige.plz;
  const vonHand = hausnummer !== undefined && Object.hasOwn(gemerkt, schluessel[hausnummer]);
  const ausgeschrieben = vonHand
    ? undefined
    : HAUSNUMMER_AUSGESCHRIEBEN.find((k) => schluessel.includes(k) && !Object.hasOwn(gemerkt, k));
  if (ausgeschrieben) return { ...uebrige, hausnummer: schluessel.indexOf(ausgeschrieben) };
  if (hausnummer === undefined) return uebrige;
  const { strasse } = uebrige;
  const nebenStrasse =
    strasse === undefined || MIT_NR.has(schluessel[strasse])
      ? -1
      : schluessel.findIndex((k, i) => i > strasse && k === schluessel[hausnummer]);
  if (nebenStrasse >= 0) return { ...uebrige, hausnummer: nebenStrasse };
  return vonHand ? { ...uebrige, hausnummer } : uebrige;
}

export const ROLLEN_BEISPIELE: string[][] = [
  ['AP', 'KIB', 'Fachplaner', 'FP', 'Frau', 'Katrin', 'Berger', 'Ingenieurbüro Berger', '', '+49 40 998877-12', '+49 171 2233445', 'k.berger@example.de', 'Billstraße', '88', '20539', 'Hamburg', 'Fachplanung Ingenieurbau', 'https://example.sharepoint.com/sites/Nordkreuz-KIB/Eingang', 'https://example.sharepoint.com/sites/Nordkreuz-KIB/Ausgang'],
  ['PSV', 'LST', 'Planprüfer', 'PSV LST', 'Herr', 'Dietmar', 'Krause', 'Prüfstelle Krause', '', '+49 4131 309-0', '', 'd.krause@example.de', 'Am Ochsenmarkt', '1', '21335', 'Lüneburg', '', '', ''],
  ['AG', 'Übergreifend', 'Projektleitung', 'PL', 'Frau', 'Sabine', 'Ortmann', 'Projektleitung', 'I.IV-N-2', '+49 40 123456-01', '', 's.ortmann@example.de', 'Hafenstraße', '12', '20359', 'Hamburg', '', '', ''],
  ['', 'BÜ', 'Fachplaner', 'FP', 'Herr', 'Jens', 'Harms', 'Harms Planung', '', '+49 40 556677-3', '', 'j.harms@example.de', 'Deichweg', '4', '21079', 'Hamburg', 'Gewerk und Funktion werden beim Import angelegt; ohne Art gilt die des Funktionskatalogs', '', ''],
];

export function rollenVorlageLaden(): void {
  dateiLaden(
    xlsxErzeugen([{ name: 'Funktion', zeilen: [ROLLEN_KOPFZEILE, ...ROLLEN_BEISPIELE] }]),
    'Vorlage-Funktion.xlsx',
  );
}
