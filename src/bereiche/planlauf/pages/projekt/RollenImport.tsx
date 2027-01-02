/**
 * Einlesen von Funktionen und ihrer Besetzung aus einer Excel-Datei (.xlsx)
 * oder Textliste (.csv).
 *
 * Je Zeile stehen Art, Gewerk, Funktion und die Person mit ihren Adressdaten.
 * Gewerke und Funktionen, die es noch nicht gibt, werden angelegt; die Person
 * besetzt anschließend die Funktion. Eine neue Funktion bekommt die Art aus
 * der Spalte „Art“ (optional), sonst die des Funktionskatalogs; eine
 * vorhandene behält ihre. Die Vorschau nennt je Zeile die Art, unter der die
 * Funktion danach in der Liste steht, und das Gewerk als Abzeichen.
 *
 * Eine frühere Bezeichnung (`FUNKTIONS_UMBENENNUNGEN`: Listen nach der Vorlage
 * vor dem Funktionskatalog nennen „Fachtechnischer Prüfer“ oder „Bau AN“)
 * meint die Funktion, die heute anders heißt – die Zeile besetzt „Planprüfer“
 * bzw. „Auftragnehmer“, sonst blieben die Schritte der Workflows ohne Person.
 * Führt das Projekt die frühere Bezeichnung selbst noch, gilt sie wörtlich.
 *
 * Erkannt wird eine Funktion außerdem über die volle Bezeichnung mit dem Gewerk
 * („Planprüfer TK“ ohne Spalte „Gewerk“), ein eindeutiges Kürzel („PSV KIB“)
 * und gleichbedeutende Bezeichnungen des Funktionskatalogs („Prüfsachverständiger“,
 * „BVB“) – siehe `funktionErkennen` (domain/funktionErkennen.ts). Entstünde
 * trotzdem eine neue Funktion, die kein Workflow nennt, warnt die Vorschau
 * („meinten Sie …?“) und lässt je Zeile eine vorhandene Funktion wählen – oder
 * die Person ohne Funktion hinterlegen. Sonst blieben die Funktionen, die die
 * Schritte meinen, unbesetzt, obwohl die Liste die Person nennt. Dieselbe Wahl
 * steht in jeder Zeile mit einem Gewerk, das es noch nicht gibt – es entstünde
 * für alle Projekte, und die Schritte fänden die Person nicht („Oberleitung“
 * statt „OLA“); der Hinweis steht in jeder dieser Zeilen. Gewählt wird mit
 * Suche (`FunktionsAuswahl`). Ein Gewerk entsteht nur für eine Funktion. Was von
 * Hand gewählt ist, merkt sich das Projekt beim Übernehmen unter Funktion und
 * Gewerk, wie die Liste sie nennt (`wahlMerken`,
 * `Project.importSpalten.funktionsWahl`), und der nächste Import wählt es vor –
 * sichtbar und änderbar, solange das Projekt die Funktion, wie die Liste sie
 * nennt, selbst nicht führt, die gewählte aber schon.
 *
 * Die erfundenen Personen der Vorlage (`istFunktionsBeispiel`) übernimmt der
 * Import nicht – einen Haken je Zeile gibt es hier nicht. Wie viele es sind,
 * steht einmal über der Vorschau; führt die Datei nur sie, statt der Vorschau
 * ein Satz.
 *
 * Eine Zeile ohne Gewerk legt bzw. besetzt die übergreifende Funktion – die
 * Vorschau sagt es, wo die Bezeichnung im Projekt auch je Gewerk vorkommt oder
 * neu ist (etwa „Planprüfer“ ohne Gewerk): Dann ist es oft ein Versehen.
 *
 * Blatt und Spalten wie im Planlisten-Import (`domain/importTabelle.ts`): Die
 * Liste darf auf einem späteren Blatt stehen – vorgewählt ist das erste, auf
 * dem die Kopfzeile an „Name“ erkannt ist und darunter Zeilen stehen, bei
 * mehreren Blättern mit mehr als einer Zeile steht das Feld „Tabellenblatt“.
 * Die Überschriften dürfen unter Titelzeilen oder einem Kopfblock stehen
 * (`kopfzeileFinden` mit dem Pflichtfeld „Name“). Ohne Rückfrage gelesen wird
 * nur eine erkannte Kopfzeile: Ist sie nur vermutet (`Tabelle.vermutet`),
 * steht die Meldung statt der Vorschau – auch wenn die vermutete Zeile „Name“
 * nennt (`vermutetText`) –, bis „Zuordnung übernehmen“ in „Spalten zuordnen“
 * die dort gewählte Zeile bestätigt. Nicht erkannte Spalten nennt die
 * Vorschau, „Spalten zuordnen …“ ordnet sie von Hand zu – gemerkt je Projekt
 * erst mit dem Übernehmen des Imports (`spaltenMerken`,
 * `Project.importSpalten.funktionen`); für ein anderes Blatt oder eine andere
 * Datei im selben Dialog gilt sie nur bei denselben Überschriften weiter
 * (`blattFuerDialog`). Die Anschrift darf statt in Straße,
 * Nr., PLZ und Ort auch ganz in einer Spalte „Anschrift“ stehen. Welche Spalte
 * welches Feld meint, sagt allein `funktionsSpalten`: Für leer gebliebene Felder
 * gelten weitere Überschriften („Ansprechpartner“, „Telefon-Nr.“, „PLZ / Ort“),
 * und „Nr.“ ist nur rechts von „Straße“ die Hausnummer – die laufende Nummer der
 * Liste bleibt eine nicht erkannte Spalte.
 *
 * Ein senkrecht verbundener Wert – eine Firma über mehrere Personen – gilt für
 * jede Zeile seines Blocks (`datenZeilen`). Ein verbundener Name ist eine Person
 * mit mehreren Funktionen, nicht mehrere (`zeilenDerListe`).
 *
 * Hat die Liste keine Spalte „Vorname“, steht in „Name“ meist der volle Name:
 * Er wird je Zeile einmal in Anrede, Vor- und Nachname getrennt
 * (`nameTrennen`, `domain/personenName.ts`), bevor die Zeile einer Person
 * zugeordnet wird – Vorschau und Übernehmen nehmen dieselben Werte. Eine
 * vorhandene Person wird dann auch an ihrem Namen ohne Anrede und Titel
 * erkannt und behält ihn (`nameAbgleichen`). Listen mit Spalte „Vorname“
 * liest der Import wie sie sind. In beiden Fällen sagt der Hinweis der Zeile,
 * wenn eine vorhandene Person durch den Import anders heißt – ebenso, wenn sich
 * die Firma ändert: Ohne E-Mail ist eine gleichnamige Person einer anderen
 * Firma von der vorhandenen nicht zu unterscheiden.
 *
 * Eine E-Mail kann ein Postfach für mehrere sein („planung@…“): Nennt die Datei
 * darunter verschiedene Namen – oder führt das Projekt sie schon bei mehreren
 * Personen –, entscheidet der Name, wer gemeint ist (`personenZuordnen`), und
 * jede dieser Zeilen trägt den Hinweis dazu.
 *
 * Stellt ein Büro seine Adressen um, ist eine andere E-Mail trotzdem dieselbe
 * Person, wenn außer dem vollen Namen auch Funktion, Mobilnummer oder Firma
 * stimmt (`neueAdressen`): Sie behält, was die Liste nicht nennt, kein Schritt
 * wechselt, und der Hinweis nennt beide Adressen. Steht eine Funktion mit
 * mehreren Personen in der Liste – die Vertretung unter der Hauptperson –,
 * behält sie, wer sie heute hat, sonst bekommt sie die erste Zeile.
 *
 * Gehen mit dem Import offene Schritte laufender Planläufe an eine andere
 * Person, sagt es ein Kasten über der Vorschau, mit demselben Kästchen für die
 * anstehenden wie beim Besetzen von Hand. Er nennt auch, wen die Liste ersetzt,
 * sonst aber nicht führt, obwohl ihm Funktionen bleiben. Gerechnet wird nicht
 * eigens: Die Vorschau führt `eintragen` auf einer Probe aus und fragt
 * `besetzungsWechsel` (domain/besetzung.ts). Übernommen wird in einer Änderung
 * (`inEinerAenderung`).
 */
import { useMemo, useRef, useState } from 'react';
import {
  EIGENE_ROLLE,
  SEITE_LABEL,
  UEBERGREIFEND,
  funktionsName,
  istEigeneFunktion,
  kuerzelAus,
  seiteAusArt,
  type Contact,
  type ID,
  type Project,
  type Role,
  type Seite,
  type Zuordnung,
} from '../../domain/types';
import { aehnlicheFunktionen, funktionErkennen, vorschlagText, type Erkannt } from '../../domain/funktionErkennen';
import {
  anredeWiderspricht,
  nameAbgleichen,
  nameAendertSich,
  nameTrennen,
  namenSchluessel,
  type PersonenName,
} from '../../domain/personenName';
import { besetzungsWechsel, wechselZahlen, type Wechsel } from '../../domain/besetzung';
import { zustaendigkeitenNachziehen } from '../../domain/engine';
import { inSchrittenGenannt } from '../../components/FunktionsListe';
import {
  nichtZugeordnet,
  tabelleLesen,
  ueberschriftSchluessel,
  type GeleseneTabelle,
  type GemerkteSpalten,
} from '../../../../shared/xlsxLesen';
import {
  blaetterMitListe,
  blattFuerDialog,
  datenZeilen,
  desBlatts,
  keineDatenzeilenText,
  kopfSignatur,
  meldungsSchluss,
  spaltenMerken,
  vermutetText,
  zeilenNummer,
  type ImportTabelle as Tabelle,
} from '../../domain/importTabelle';
import {
  ROLLEN_KOPFZEILE as KOPFZEILE,
  ROLLEN_SPALTEN,
  funktionsSpalten,
  istFunktionsBeispiel,
  ohneBeispielVermerk,
  rollenVorlageLaden,
} from '../../domain/importVorlagen';
import { GewerkAbzeichen } from '../../../../gemeinsam/FunktionsArten';
import { artAusText, artInfo, artVon, funktionenVergleich } from '../../../../gemeinsam/funktionskatalog';
import { funktionsSchluessel as merkSchluessel } from '../../../../gemeinsam/register';
import { seiteAusText } from '../../components/SeiteAuswahl';
import { gesammeltAusfuehren, useStore, type Sammlung } from '../../store/store';
import { today } from '../../../../shared/dates';
import { Callout, Modal, alsKnopf } from '../../../../shared/ui';
import { Icon } from '../../../../shared/icons';
import { BlattAuswahl, SpaltenZuordnen } from '../../components/SpaltenZuordnen';
import { FunktionsAuswahl, type FunktionsWahl } from '../../components/FunktionsAuswahl';
import { useErfolgsmeldung } from '../../components/useErfolgsmeldung';
import { useAusgangsstand, useVerwerfenFrage } from '../../components/Verwerfen';

/**
 * Spalten des Imports (darunter optional die Art der Funktion) – dazu optional
 * die Seite der Funktion für den Verzug (Planer, Prüfer, Auftraggeber, PLM
 * oder „nicht festgelegt“).
 */
const SPALTEN: Record<string, string[]> = {
  ...ROLLEN_SPALTEN,
  seite: ['Seite', 'Seite für den Verzug', 'Seite Verzug'],
};

const seiteText = (seite: Seite | null) => (seite ? SEITE_LABEL[seite] : 'nicht festgelegt');

/** Namen einzelner Felder in „Spalten zuordnen“, wo die erste Schreibweise mehrdeutig ist. */
const FELD_NAMEN: Record<string, string> = {
  nachname: 'Name (Nachname)',
  hausnummer: 'Hausnummer',
  email: 'E-Mail',
  anschrift: 'Anschrift (ganz)',
};

/** Dieses Feld braucht die Kopfzeile – daran erkennt der Import Blatt und Kopfzeile der Liste. */
const PFLICHT = ['nachname'];

const offeneSchritte = (n: number) => (n === 1 ? '1 offener Schritt' : `${n} offene Schritte`);

/** Setzt die Anschrift aus Straße, Hausnummer, PLZ und Ort zusammen – eine Hausnummer allein ist keine Anschrift. */
function anschriftBauen(strasse: string, nr: string, plz: string, ort: string): string {
  if (!strasse && !plz && !ort) return '';
  const zeile1 = [strasse, nr].filter(Boolean).join(' ');
  const zeile2 = [plz, ort].filter(Boolean).join(' ');
  return [zeile1, zeile2].filter(Boolean).join('\n');
}

const gleich = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Schlüssel einer Funktion der Datei: Bezeichnung (ohne Groß/Klein) und genaues Gewerk. */
const funktionSchluessel = (z: { funktion: string; gewerk: string | null }) => `${z.funktion.toLowerCase()}|${z.gewerk ?? ''}`;

/** Art je Funktion der Datei: die erste Angabe in der Spalte „Art“ (Zeilen ohne oder mit unbekannter Angabe zählen nicht). */
function genannteArten(zeilen: readonly { funktion: string; gewerk: string | null; art: string | undefined }[]): Map<string, string> {
  const arten = new Map<string, string>();
  for (const z of zeilen) {
    if (z.funktion && z.art !== undefined && !arten.has(funktionSchluessel(z))) arten.set(funktionSchluessel(z), z.art);
  }
  return arten;
}

/** SharePoint-Links nur, wenn die Zelle gefüllt ist – leere Zellen lassen vorhandene stehen. */
type Person = Omit<Contact, 'id' | 'projectId' | 'zuordnungen' | 'eigen' | 'sharepointEingang' | 'sharepointAusgang'> &
  Partial<Pick<Contact, 'sharepointEingang' | 'sharepointAusgang'>>;

/**
 * Die ausgefüllten Angaben einer Zeile. Eine leere Zelle oder fehlende Spalte
 * heißt „keine Angabe“, nicht „löschen“: Was bei einer Person schon steht
 * (Telefon, Firma, Anschrift …), bleibt – sonst leerte eine Liste, die nur
 * Funktion, Name und E-Mail nennt, alle übrigen Kontaktdaten.
 */
const ausgefuellt = (person: Person): Partial<Person> =>
  Object.fromEntries(Object.entries(person).filter(([, wert]) => wert !== '')) as Partial<Person>;

/** Kennung einer Person: E-Mail, sonst der Name. */
const personSchluessel = (p: Pick<Person, 'email' | 'vorname' | 'nachname'>) =>
  (p.email || `${p.vorname} ${p.nachname}`).trim().toLowerCase();

const nameVon = (p: Pick<Person, 'vorname' | 'nachname'>) => `${p.vorname} ${p.nachname}`.trim().toLowerCase();

/** Ein Name in seinen Wörtern – zum Vergleich der Namen, die sich eine E-Mail teilen. */
interface NameInWorten {
  vor: string[];
  nach: string[];
  anrede: string;
}

const UMLAUTE: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };
/** Eine Zelle, die mehrere Personen nennt: „Brandt / Falk“, „Kern und Lenz“. */
const MEHRERE_PERSONEN = /[/&+;\n]|\s(?:und|u\.)\s/i;

/** Ein abgekürzter Vorname: „T“, „Th.“. */
const abgekuerzt = (wort: string) => wort.length === 1 || wort.endsWith('.');

/**
 * Nennt `kurz` dieselben Vornamen wie `lang` – gleich („Thomas“), abgekürzt
 * („T.“, „Hans P.“) oder ohne einen einzelnen Buchstaben („Thomas“ für „Thomas M.“)?
 */
function gleicheVornamen(kurz: readonly string[], lang: readonly string[]): boolean {
  return (
    kurz.every((w, i) => w === lang[i] || (abgekuerzt(w) && lang[i]?.startsWith(w.replace('.', '')))) &&
    (kurz.every(abgekuerzt) || lang.slice(kurz.length).every(abgekuerzt))
  );
}

/**
 * Die Wörter eines Namens, Vor- und Nachname für sich: klein, ohne Titel und
 * Zusatz in Klammern, „Krüger“ wie „Krueger“, ein Doppelname in Teilen. Auch in
 * einer Liste mit Spalte „Vorname“ kann der volle Name ganz im Nachnamen stehen
 * („– | Weber, Thomas“, „T. | Thomas Weber“). Eine Zelle mit mehreren Personen
 * bleibt ganz Nachname – so kürzt sie niemanden ab und niemand sie.
 */
function inWorten(p: PersonenName): NameInWorten {
  const ohneZusatz = (text: string) => text.replace(/\([^)]*\)/g, ' ').trim();
  const worte = (text: string) =>
    namenSchluessel(text, '')
      .normalize('NFC')
      .replace(/[äöüß]/g, (zeichen) => UMLAUTE[zeichen])
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/\./g, '. ')
      .replace(/[/&+;]/g, ' $& ')
      .split(/[\s,–-]+/)
      .filter(Boolean);
  const eigene = { vorname: ohneZusatz(p.vorname), nachname: ohneZusatz(p.nachname) };
  const voll = nameTrennen(eigene.nachname);
  const [a, b] = [worte(eigene.vorname), worte(voll.vorname)];
  const imNachnamen = voll.getrennt && (!eigene.vorname || gleicheVornamen(a, b) || gleicheVornamen(b, a));
  const { vorname, nachname } = imNachnamen ? voll : eigene;
  const alle = worte(`${vorname} ${nachname}`);
  const ab = MEHRERE_PERSONEN.test(`${vorname} ${nachname}`) ? 0 : Math.max(0, alle.length - worte(nachname).length);
  return { vor: alle.slice(0, ab), nach: alle.slice(ab), anrede: p.anrede || voll.anrede };
}

/**
 * Nennt `kurz` sicher dieselbe Person wie `lang`? Das sind nur der bloße
 * Nachname („Weber“ für Thomas Weber), abgekürzte Vornamen („T. Weber“, „Hans P.
 * Sommer“), dieselben Wörter in anderer Reihenfolge („Weber Thomas“) und ein
 * Buchstabe mehr („Thomas M. Weber“). Alles andere sind zwei Personen, die unter
 * einer E-Mail getrennt bleiben: Peter und Hans-Peter Sommer, Eva Müller und Eva
 * Müller-Lüth, „Herr Klein“ und „Frau Klein“.
 */
function istKurzform(kurz: NameInWorten, lang: NameInWorten): boolean {
  if (anredeWiderspricht(kurz.anrede, lang.anrede)) return false;
  const sortiert = (n: NameInWorten) => [...n.vor, ...n.nach].sort().join(' ');
  if (sortiert(kurz) === sortiert(lang)) return true;
  // Der Nachname steht ganz da, hinten oder vorn – was übrig bleibt, sind die Vornamen
  const alle = [...kurz.vor, ...kurz.nach];
  const ab = alle.length - lang.nach.length;
  const hinten = lang.nach.every((wort, i) => alle[ab + i] === wort);
  if (!hinten && !lang.nach.every((wort, i) => alle[i] === wort)) return false;
  const vor = hinten ? alle.slice(0, ab) : alle.slice(lang.nach.length);
  return vor.length === 0 ? kurz.vor.length === 0 : gleicheVornamen(vor, lang.vor);
}

/**
 * Könnte `kurz` die Person `lang` meinen – auch, wenn dort der Nachname vorn
 * steht („Brandt“ neben „Brandt Ole“)? Ohne Komma ist das nicht zu erkennen.
 */
function istMoeglich(kurz: NameInWorten, lang: NameInWorten): boolean {
  const alle = [...lang.vor, ...lang.nach];
  const nachnameVorn = (i: number) => ({ ...lang, vor: alle.slice(i), nach: alle.slice(0, i) });
  return istKurzform(kurz, lang) || alle.some((_, i) => i > 0 && istKurzform(kurz, nachnameVorn(i)));
}

/** Wie viel ein Name nennt: seine Buchstaben, dann die Anrede, dann die Trennung in Vor- und Nachname. */
const fuelle = ({ vor, nach, anrede }: NameInWorten) =>
  [...vor, ...nach].join('').replace(/\./g, '').length * 2 + (anrede ? 1 : 0) + (vor.length > 0 ? 1 / (vor.length + 1) : 0);

/** Die verschiedenen Personen unter mehreren Namen – jede mit ihrem vollsten; Kurzformen zählen nicht als weitere. */
function verschiedene<T extends NameInWorten>(namen: readonly T[], passt = istKurzform): T[] {
  const text = (n: T) => `${n.vor.join(' ')}|${n.nach.join(' ')}`;
  const personen: T[] = [];
  // Unter gleich vollen entscheidet der Name, nicht die Reihenfolge der Zeilen
  for (const n of [...namen].sort((a, b) => fuelle(b) - fuelle(a) || text(a).localeCompare(text(b)))) {
    if (!personen.some((p) => passt(n, p))) personen.push(n);
  }
  return personen;
}

/**
 * Kennung je Person des Projekts (Kontakt → `personSchluessel`). Wer sich eine
 * E-Mail teilt, bekommt je Person eine eigene; ebenso bei `getrennt` – die Namen
 * der Liste werden getrennt (keine Spalte „Vorname“) – „Herr Klein“ und „Frau
 * Klein“ ohne E-Mail.
 */
function personenKennungen(kontakte: readonly Contact[], getrennt: boolean): Map<ID, string> {
  const kennungen = new Map<ID, string>();
  const vergeben = new Set<string>();
  for (const c of kontakte) {
    const kennung = personSchluessel(c);
    kennungen.set(c.id, (getrennt || c.email.trim()) && vergeben.has(kennung) ? `${kennung}|${c.id}` : kennung);
    vergeben.add(kennung);
  }
  return kennungen;
}

/** Was eine Zeile zur Person nennt – daran wird sie erkannt. */
type NameMitEmail = PersonenName & Pick<Person, 'email'>;

/** Die E-Mail zum Vergleich: ohne Leerzeichen am Rand und ohne Groß-/Kleinschreibung. */
const adresse = (p: Pick<Person, 'email'>) => p.email.trim().toLowerCase();

/**
 * Ordnet die Zeilen einer Datei Personen zu – vorhandenen des Projekts und
 * anderen Zeilen der Datei. Wer eine E-Mail nennt, ist die Person mit dieser
 * E-Mail – auch unter einem anderen Namen, solange nur einer genannt ist.
 * Fehlt die E-Mail auf einer Seite – in der Zeile (Datei ohne Spalte „Email“,
 * leere Zelle) oder bei der bekannten Person –, entscheidet der Name, wenn er
 * genau eine Person trifft: Eine leere E-Mail-Zelle heißt „keine Angabe“,
 * nicht „eine andere Person“. Sonst hielte eine Dublette ohne E-Mail die
 * Funktion und die offenen Schritte der vorhandenen Person. Trifft der Name
 * mehrere Personen, ist die Zeile nicht zuzuordnen (`mehrdeutig`) und ergibt
 * eine neue Person. Wen die Liste unter einer neuen Adresse führt, hat in
 * `kontakte` schon diese (`neueAdressen`).
 *
 * Eine E-Mail mehrerer Personen (`geteilt`): Stehen unter ihr in `zeilen` – den
 * Zeilen der Datei – oder schon im Projekt verschiedene Namen (`verschiedene`),
 * entscheidet dort der Name. Eine Kurzform meint die Person, die sie abkürzt;
 * im Zweifel oder unter anderem Namen ist es eine weitere Person. Sonst bliebe
 * von allen nur die letzte übrig – mit allen Funktionen. Auch wen die Datei
 * ohne E-Mail nennt und das Projekt unter dieser führt, zählt dort mit.
 *
 * Zuerst werden alle Zeilen mit E-Mail bekannt gemacht, dann ordnet der Aufrufer
 * Zeile für Zeile zu: Eine Zeile ohne E-Mail muss auch die Personen gleichen
 * Namens kennen, die weiter unten in der Datei stehen. Sonst hinge das Ergebnis
 * von der Reihenfolge der Zeilen ab, und ein zweiter Import derselben Datei –
 * die Personen stehen dann alle im Projekt – legte eine weitere Person an.
 *
 * `getrennt`: Die Namen der Liste sind aus der Spalte „Name“ getrennt. Dann
 * zählt der Name ohne Anrede und Titel (`namenSchluessel`; „Dr. Sabine Klein“ ist
 * die vorhandene Sabine Klein), verschiedene Anreden bleiben zwei Personen, und
 * von mehreren gilt zuerst, wer genauso heißt.
 */
function personenZuordnen(
  kontakte: readonly Contact[],
  kennungen: ReadonlyMap<ID, string>,
  getrennt: boolean,
  zeilen: readonly NameMitEmail[],
) {
  const schluessel = getrennt ? (p: PersonenName) => namenSchluessel(p.vorname, p.nachname) : nameVon;
  const genau = (p: PersonenName) => `${p.anrede.trim().toLowerCase()} ${nameVon(p)}`;
  // Jeder Name wird nur einmal zerlegt
  const zerlegt = new Map<string, NameInWorten>();
  const worteVon = ({ anrede, vorname, nachname }: PersonenName): NameInWorten => {
    const name = [anrede, vorname, nachname].join('|');
    const worte = zerlegt.get(name) ?? inWorten({ anrede, vorname, nachname });
    zerlegt.set(name, worte);
    return worte;
  };
  const bekannte = kontakte.map((c) => ({
    kennung: kennungen.get(c.id) ?? personSchluessel(c),
    imProjekt: true,
    email: adresse(c),
    name: schluessel(c),
    genau: genau(c),
    ...worteVon(c),
  }));
  type Bekannte = (typeof bekannte)[number];
  /** Wen der Name allein meint; trifft er mehrere, ist er `mehrdeutig`. */
  const nachName = (p: NameMitEmail): { treffer: Bekannte | undefined; mehrdeutig: boolean } => {
    const email = adresse(p);
    const mitName = bekannte.filter(
      (b) => b.name === schluessel(p) && !(getrennt && anredeWiderspricht(b.anrede, p.anrede)),
    );
    // Zeile mit E-Mail: nur Personen ohne E-Mail kommen in Frage – eine andere E-Mail ist eine andere Person
    let moegliche = email ? mitName.filter((b) => !b.email) : mitName;
    const gleichnamige = getrennt ? moegliche.filter((b) => b.genau === genau(p)) : moegliche;
    if (gleichnamige.length > 0) moegliche = gleichnamige;
    const ohneEmail = moegliche.filter((b) => !b.email);
    if (!email && ohneEmail.length > 0 && (gleichnamige.length > 0 || ohneEmail.length === 1)) {
      return { treffer: ohneEmail[0], mehrdeutig: false };
    }
    const kennungenDavon = new Set(moegliche.map((b) => b.kennung)).size;
    return { treffer: kennungenDavon === 1 ? moegliche[0] : undefined, mehrdeutig: kennungenDavon > 1 };
  };

  const mitEmail = zeilen.filter(adresse);
  const jeEmail = new Map<string, (NameMitEmail & NameInWorten)[]>();
  for (const z of zeilen) {
    const email = adresse(z) || nachName(z).treffer?.email;
    if (email) jeEmail.set(email, [...(jeEmail.get(email) ?? []), { ...z, ...worteVon(z) }]);
  }
  // E-Mails mehrerer Personen → wen die Datei darunter nennt, jede Person einmal
  const geteilt = new Map<string, (NameMitEmail & NameInWorten)[]>();
  for (const [email, namen] of jeEmail) {
    const genannte = verschiedene(namen);
    const imProjekt = verschiedene(bekannte.filter((b) => b.email === email));
    const anrede = namen.find((n) => n.anrede)?.anrede ?? '';
    const zweiAnreden = namen.some((n) => anredeWiderspricht(n.anrede, anrede));
    if (genannte.length > 1 || imProjekt.length > 1 || zweiAnreden) geteilt.set(email, genannte);
  }
  /**
   * Wer unter einer geteilten E-Mail gemeint ist: wer genauso heißt, sonst die eine Person mit denselben Wörtern, sonst
   * die eine, die der Name kürzer oder – im Projekt – voller nennt. Bleibt es offen, niemand: „Weber“ neben Thomas und
   * Tanja Weber oder neben „Thomas Weber“ und „Weber Thomas“, der Kontakt „Weber“, wenn die Datei beide Weber nennt.
   */
  const unterGeteilter = (p: NameMitEmail, genannte: readonly NameInWorten[]) => {
    const name = worteVon(p);
    const hier = bekannte.filter((b) => b.email === adresse(p));
    const zeilenHier = jeEmail.get(adresse(p)) ?? [];
    // Mit Spalte „Vorname“ steht fest, was der Nachname ist
    const moeglich = getrennt ? istMoeglich : istKurzform;
    const gleiche = (a: NameInWorten, b: NameInWorten) => istKurzform(a, b) && istKurzform(b, a);
    const eindeutig = (b: NameInWorten) => genannte.filter((g) => moeglich(b, g) || istKurzform(g, b)).length < 2;
    const offen = () =>
      verschiedene(hier.filter((b) => moeglich(name, b))).length > 1 ||
      zeilenHier.some((z) => moeglich(name, z) && !istKurzform(name, z));
    // „Herr Lang“ und „Frau Lang“ sind zwei – keiner von beiden ist dann sicher Otto Lang ohne Anrede, „Herr Otto Lang“ schon
    const ohneAnrede = { ...name, anrede: '' };
    const strittig = (b: Bekannte) =>
      zeilenHier.some((z) => anredeWiderspricht(z.anrede, name.anrede) && istKurzform(z, b) && istKurzform(ohneAnrede, z));
    const regeln: ((b: Bekannte) => boolean)[] = [
      (b) => b.genau === genau(p),
      (b) => gleiche(name, b) && genannte.filter((g) => gleiche(g, b)).length < 2 && !strittig(b),
      (b) => istKurzform(name, b) && !offen() && !strittig(b),
      (b) => b.imProjekt && istKurzform(b, name) && eindeutig(b),
    ];
    for (const regel of regeln) {
      const passende = verschiedene(hier.filter(regel), moeglich);
      if (passende.length > 0) return passende.length === 1 ? passende[0] : undefined;
    }
    return undefined;
  };

  const zuordnen = (p: NameMitEmail): { kennung: string; mehrdeutig: boolean; geteilt: boolean } => {
    const email = adresse(p);
    const genannte = geteilt.get(email);
    let treffer = genannte ? unterGeteilter(p, genannte) : email ? bekannte.find((b) => b.email === email) : undefined;
    let mehrdeutig = false;
    if (!treffer) ({ treffer, mehrdeutig } = nachName(p));
    if (!treffer) {
      let kennung = personSchluessel(p);
      while ((getrennt || email) && bekannte.some((b) => b.kennung === kennung)) kennung += '|';
      treffer = { kennung, imProjekt: false, email, name: schluessel(p), genau: genau(p), ...worteVon(p) };
      bekannte.push(treffer);
    } else if (email && !treffer.email) {
      // Die Zeile liefert die fehlende E-Mail nach – spätere Zeilen finden die Person auch darüber
      treffer.email = email;
    }
    if (genannte) {
      // Aus „Weber“ wird „Thomas Weber“ – „T. Weber“ in einer weiteren Zeile ist dann derselbe
      const name = worteVon(p);
      if (istKurzform(treffer, name) && fuelle(name) > fuelle(treffer)) {
        Object.assign(treffer, { ...name, anrede: name.anrede || treffer.anrede });
      }
    }
    return { kennung: treffer.kennung, mehrdeutig, geteilt: geteilt.has(treffer.email) };
  };

  // Unter einer geteilten E-Mail zuerst die vollen Namen – eine Kurzform weiter oben in der Datei muss sie schon kennen
  for (const genannte of geteilt.values()) genannte.forEach(zuordnen);
  mitEmail.forEach(zuordnen);
  return zuordnen;
}

/** Die Ziffern einer Telefonnummer ohne Vorwahl des Landes: „+49 (0)171 300“ wie „0171/300“. */
const ziffern = (nummer: string) => nummer.replace(/\D/g, '').replace(/^0+/, '').replace(/^490?/, '');

/**
 * Personen des Projekts, die die Liste unter einer neuen E-Mail-Adresse führt (Kontakt → neue Adresse). Dieselbe
 * Person ist es nur, wenn
 * * im Projekt niemand sonst ihren vollen Namen trägt (mit ausgeschriebenem Vornamen; Titel, Umlaute und Zusätze
 *   in Klammern zählen wie in `inWorten` nicht) und die Anrede nicht widerspricht,
 * * die Liste bei diesem Namen genau eine Adresse nennt und die bisherige nicht mehr – auch nicht in einer Kurzform,
 * * eine ihrer Zeilen dazu eine Funktion nennt, die sie heute ausfüllt, ihre Mobilnummer oder ihre Firma.
 *
 * Sonst bleibt es dabei, dass eine andere E-Mail eine andere Person ist. Die eigene Person heißt und schreibt wie
 * unter „Angemeldet als“. Die Reihenfolge der Zeilen spielt keine Rolle.
 */
function neueAdressen(
  kontakte: readonly Contact[],
  zeilen: readonly (NameMitEmail & Pick<Person, 'firma' | 'mobil'> & { rolle: () => Role | undefined })[],
): Map<ID, string> {
  const knapp = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();
  const mitWorten = <T extends PersonenName>(p: T) => {
    const worte = inWorten(p);
    return { ...p, worte, name: `${worte.vor.join(' ')}|${worte.nach.join(' ')}` };
  };
  const genannte = zeilen.map(mitWorten);
  const bekannte = kontakte.map(mitWorten);
  const ergebnis = new Map<ID, string>();
  for (const c of bekannte) {
    const bisher = adresse(c);
    if (!bisher || c.eigen || c.worte.vor.every(abgekuerzt)) continue;
    if (bekannte.some((b) => b !== c && b.name === c.name)) continue;
    const sieKoennteEsSein = (z: NameInWorten) => istKurzform(z, c.worte) || istKurzform(c.worte, z);
    if (genannte.some((z) => adresse(z) === bisher && sieKoennteEsSein(z.worte))) continue;
    const ihre = genannte.filter((z) => z.name === c.name && !anredeWiderspricht(z.worte.anrede, c.worte.anrede));
    const adressen = new Set(ihre.map(adresse).filter(Boolean));
    const [neu] = adressen;
    // „–“ oder „folgt“ ist keine neue Adresse
    if (adressen.size !== 1 || !neu.includes('@')) continue;
    const mobil = ziffern(c.mobil);
    const passt = ihre.some(
      (z) =>
        (mobil.length > 6 && ziffern(z.mobil) === mobil) ||
        (knapp(c.firma) !== '' && knapp(z.firma) === knapp(c.firma)) ||
        c.zuordnungen.some((x) => x.roleId === z.rolle()?.id),
    );
    if (passt) ergebnis.set(c.id, neu);
  }
  return ergebnis;
}

/** Wahl in der Vorschau: die Person ohne Funktion hinterlegen. */
const OHNE_FUNKTION = '__ohne__';

/** Felder, die in einer Zeile die Funktion beschreiben – alle übrigen beschreiben die Person. */
const FUNKTIONS_FELDER = ['art', 'gewerk', 'funktion', 'kuerzel', 'seite'];

/**
 * Die Zeilen der Liste mit den Werten verbundener Zellen (`datenZeilen`). Ein verbundener Name ist eine Person, die
 * mehrere Zeilen einnimmt: Jede weitere zählt, wenn sie selbst Funktion oder Gewerk nennt – dann mit der Person, wie
 * die oberste Zeile sie angibt –, sonst führt sie nur deren Angaben fort (eine zweite Telefonnummer) und entfällt.
 * Nennt sie selbst einen Vornamen, ist es jemand anderes unter demselben Nachnamen.
 */
function zeilenDerListe(t: Tabelle, spalten: Record<string, number>): string[][] {
  const zurFunktion = new Set(FUNKTIONS_FELDER.map((feld) => spalten[feld]));
  let oben: string[] = [];
  return datenZeilen(t).flatMap((zeile, i) => {
    const eigene = t.zeilen[t.kopfIndex + 1 + i];
    const selbst = (feld: string) => Boolean(eigene[spalten[feld]]);
    if (selbst('nachname') || selbst('vorname') || !zeile[spalten.nachname]) {
      oben = zeile;
      return [zeile];
    }
    if (!zeile[spalten.funktion] || !(selbst('funktion') || selbst('gewerk'))) return [];
    const breite = Math.max(zeile.length, oben.length);
    return [Array.from({ length: breite }, (_, s) => (zurFunktion.has(s) ? zeile[s] : oben[s] || zeile[s]) ?? '')];
  });
}

interface Zeile {
  /** Gewerk der Funktion; null = übergreifend. */
  gewerk: string | null;
  /** Bezeichnung der Funktion – wie erkannt (funktionErkennen) bzw. in der Vorschau gewählt; leer = ohne Funktion. */
  funktion: string;
  /**
   * Die Zeile legte von sich aus eine neue Funktion an, die kein Workflow nennt
   * oder in einem Gewerk steht, das es noch nicht gibt – oder für die das Projekt
   * sich eine Wahl gemerkt hat: Vorschläge vorhandener Funktionen („meinten Sie
   * …?“); in der Vorschau steht dann je Zeile eine Auswahl. undefined = keine
   * Auswahl nötig.
   */
  vorschlaege?: Role[];
  /** Funktion und Gewerk, wie die Datei sie nennt – darunter merkt sich das Projekt die Wahl (`funktionsWahl`). */
  wieGenannt: string;
  /** Die gemerkte Wahl (Kennung der Funktion bzw. OHNE_FUNKTION) – sie gilt, bis hier anders gewählt wird; leer = keine. */
  vorwahl: string;
  /** Die Funktion, die die Zeile anlegt, nennt kein Workflow (nach der Wahl in der Vorschau). */
  ohneWorkflow: boolean;
  kuerzel: string;
  /** Art aus der Spalte „Art“; undefined = leer bzw. unbekannt (neue Funktionen: laut Funktionskatalog). */
  art: string | undefined;
  /** Seite aus der Spalte „Seite“; undefined = leer bzw. unbekannt (neue Funktionen: aus Art und Bezeichnung). */
  seite: Seite | null | undefined;
  /** Die Person, wie sie nach dem Import heißt – eine vorhandene mit ihrem Namen, wenn die Zeile denselben nennt. */
  person: Person;
  /** Die Zelle „Name“ wurde getrennt: ihr Text und die Teile (für das Beispiel über der Vorschau). */
  getrennt?: { text: string; teile: PersonenName };
  /**
   * Die Zeile nennt Straße und Ort – oder die ganze Anschrift in der Spalte
   * „Anschrift“. Die vier Spalten zur Anschrift ergeben ein einziges Feld; nur
   * eine solche vollständige Angabe ersetzt eine Anschrift, die schon da ist.
   * Eine Teilangabe (etwa nur der Ort) heißt für die übrigen Zellen „keine
   * Angabe“ – sie ersetzte sonst Straße, Hausnummer und PLZ mit.
   */
  anschriftVoll: boolean;
  /** Kennung der Person, zu der die Zeile gehört – die einer vorhandenen Person oder einer früheren Zeile (personenZuordnen). */
  personKennung: string;
  /** Die Funktion der Zeile steht in einem Gewerk, das es noch nicht gibt – es entsteht beim Übernehmen (für alle Projekte). */
  neuesGewerk: boolean;
  neueFunktion: boolean;
  /**
   * Angabe in der Spalte „Art“, die keine Art ist – an einer Funktion, die der
   * Import anlegt. Welche Art stattdessen gilt (die einer anderen Zeile oder
   * die des Funktionskatalogs), sagt der Hinweis erst, wenn alle Zeilen gelesen
   * sind.
   */
  artUnbekannt?: string;
  /**
   * Die Funktion steht in einer anderen Zeile der Datei mit der Person, die sie
   * behält bzw. bekommt (siehe `inhaber`) – eine Funktion hat genau eine. Diese
   * Zeile hinterlegt ihre Person ohne die Funktion.
   */
  ueberholt: boolean;
  hinweis: string;
  /** Der Hinweis sagt nur, wen die Zeile in der Funktion ersetzt. */
  nurErsetzt: boolean;
}

export function RollenImport({ project, onClose }: { project: Project; onClose: () => void }) {
  const { data, inEinerAenderung } = useStore();
  const melden = useErfolgsmeldung();
  const inputRef = useRef<HTMLInputElement>(null);
  const fehlerRef = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  const [fehler, setFehler] = useState('');
  const [datei, setDatei] = useState('');
  // Die gelesene Datei (Datenzeilen und Spalten) und die Wahl je Zeile; die Vorschau entsteht daraus bei jedem Zeichnen
  // `namen`: die Überschrift der Spalte mit den vollen Namen, wenn die Liste keine Spalte „Vorname“ hat – sonst leer
  // `beispiele`: so viele Beispielzeilen der Vorlage sind schon herausgenommen (`istFunktionsBeispiel`)
  const [roh, setRoh] = useState<{ zeilen: string[][]; spalten: Record<string, number>; namen: string; beispiele: number } | null>(null);
  /**
   * Je Zeile der Vorschau (Index) die Wahl in diesem Dialog: Kennung der Funktion, OHNE_FUNKTION oder leer (neue
   * Funktion anlegen). Fehlt = die gemerkte Wahl (`Zeile.vorwahl`), sonst wie erkannt.
   */
  const [wahl, setWahl] = useState<Record<number, string>>({});
  /** „Anstehende Schritte bei der bisherigen Person lassen“ – ohne Haken vorbelegt wie im Besetzungsdialog. */
  const [behalten, setBehalten] = useState(false);
  /** Blätter der Datei, die eine Liste enthalten können – bei mehreren steht das Feld „Tabellenblatt“. */
  const [blaetter, setBlaetter] = useState<GeleseneTabelle[]>([]);
  const [blattIndex, setBlattIndex] = useState(0);
  const [tabelle, setTabelle] = useState<Tabelle | null>(null);
  /**
   * Von Hand zugeordnete Spalten: die des Projekts samt dem, was „Spalten zuordnen“ in diesem Dialog geändert
   * hat. Das Projekt merkt sie sich erst mit dem Übernehmen (`spaltenMerken`) – ein abgebrochener Import
   * hinterlässt nichts.
   */
  const [gemerkt, setGemerkt] = useState<GemerkteSpalten>(() => project.importSpalten?.funktionen ?? {});
  /**
   * Kopfzeile, für die in diesem Dialog „Zuordnung übernehmen“ gewählt wurde (`kopfSignatur`) – `null`, solange
   * nur die Zuordnung des Projekts gilt. Ein anderes Blatt oder eine andere Datei mit anderen Überschriften
   * liest wieder mit der Zuordnung des Projekts (`blattFuerDialog`).
   */
  const [zugeordnetFuer, setZugeordnetFuer] = useState<string | null>(null);
  const [zuordnen, setZuordnen] = useState(false);

  // Eine gelesene Datei allein ist schnell wieder gewählt – gefragt wird nach dem, was an der Vorschau von Hand gemacht ist
  const verwerfen = useVerwerfenFrage({
    geaendert: useAusgangsstand(gemerkt).geaendert || Object.keys(wahl).length > 0,
    text: 'Die Zuordnung der Spalten und die gewählten Funktionen gehen verloren.',
    onClose,
  });

  const rollen = data.roles.filter((r) => r.projectId === project.id);
  const kontakte = data.contacts.filter((c) => c.projectId === project.id);
  // Funktionen zur Wahl in der Vorschau – ohne die eigene (sie füllt stets die angemeldete Person aus)
  const waehlbar = rollen.filter((r) => !istEigeneFunktion(r)).sort(funktionenVergleich(data.gewerke));
  // Bezeichnungen, die ein Workflow oder Planlauf des Projekts nennt – eine neue Funktion außerhalb davon bekäme keine Schritte
  const genannt = inSchrittenGenannt([
    ...data.templates.filter((t) => t.projectId === null || t.projectId === project.id),
    ...data.runs.filter((r) => r.projectId === project.id),
  ]);

  const kennungen = personenKennungen(kontakte, Boolean(roh?.namen));
  /** Vorhandene Person des Projekts zu einer Kennung (siehe `personenZuordnen`). */
  const findeKontakt = (kennung: string) => kontakte.find((c) => kennungen.get(c.id) === kennung);

  /** Vorhandene Funktion des Projekts zu Bezeichnung und Gewerk. */
  const findeRolle = (name: string, gewerk: string | null) =>
    rollen.find((r) => gleich(r.name, name) && (r.gewerk ?? '') === (gewerk ?? ''));

  /** Wer die Funktion einer Zeile im Projekt heute ausfüllt. */
  const heutigePerson = (z: { funktion: string; gewerk: string | null }) => {
    const rolle = findeRolle(z.funktion, z.gewerk);
    return rolle && kontakte.find((c) => c.zuordnungen.some((x) => x.roleId === rolle.id));
  };

  const lies = async (f: File) => {
    setFehler('');
    setRoh(null);
    setTabelle(null);
    setBlaetter([]);
    setBlattIndex(0);
    setWahl({});
    setDatei(f.name);
    try {
      const mitListe = blaetterMitListe(await tabelleLesen(f));
      if (mitListe.length === 0) {
        setFehler('Die Datei enthält keine Datenzeilen.');
        return;
      }
      setBlaetter(mitListe);
      // Vorgewählt ist das erste Blatt mit erkannter Kopfzeile – ein Deckblatt vor der Liste wird übersprungen
      blattLesen(mitListe, null);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Die Datei konnte nicht gelesen werden.');
    }
  };

  /**
   * Liest ein Blatt der Datei – nach dem Lesen der Datei (`wahl` `null`: das vorgewählte Blatt) und nach der
   * Wahl unter „Tabellenblatt“: Die Kopfzeile wird neu gesucht, Vorschau und Wahl je Zeile beginnen wie bei einer neuen Datei.
   * Was in diesem Dialog von Hand zugeordnet wurde, gilt dabei nur weiter, wenn die Kopfzeile dieselben
   * Überschriften hat – sonst gilt wieder die Zuordnung des Projekts (`blattFuerDialog`).
   */
  const blattLesen = (alle: GeleseneTabelle[], wahl: number | null) => {
    const gelesen = blattFuerDialog(
      alle,
      wahl,
      SPALTEN,
      funktionsSpalten,
      PFLICHT,
      gemerkt,
      zugeordnetFuer,
      project.importSpalten?.funktionen ?? {},
    );
    if (gelesen.verworfen) {
      setGemerkt(gelesen.gemerkt);
      setZugeordnetFuer(null);
    }
    setBlattIndex(gelesen.index);
    setTabelle(gelesen.tabelle);
    auswerten(gelesen.tabelle, gelesen.gemerkt);
  };

  /** Datenzeilen und Spalten aus der gelesenen Tabelle – nach dem Lesen und nach „Spalten zuordnen“. */
  const auswerten = (t: Tabelle, zuordnung: GemerkteSpalten) => {
    setFehler('');
    setRoh(null);
    setWahl({});
    setBehalten(false);
    const kopf = t.zeilen[t.kopfIndex] ?? [];
    const spalten = funktionsSpalten(kopf, SPALTEN, zuordnung);
    if (spalten.nachname === undefined) {
      setFehler(
        `${
          t.blatt ? `Auf dem Blatt „${t.blatt}“ wurde die Spalte „Name“ nicht gefunden.` : 'Die Spalte „Name“ wurde nicht gefunden.'
        } Gelesene Überschriften (Zeile ${zeilenNummer(t, t.kopfIndex)}): ${
          kopf.filter((k) => k.trim()).join(', ') || '(keine)'
        }${meldungsSchluss(t)}`,
      );
      return;
    }
    // Eine nur vermutete Kopfzeile liest der Import nicht ohne Rückfrage – auch wenn sie ein Pflichtfeld nennt
    if (t.vermutet) {
      setFehler(vermutetText(t));
      return;
    }
    const alle = zeilenDerListe(t, spalten);
    if (alle.length === 0) {
      setFehler(keineDatenzeilenText(t));
      return;
    }
    // Je Zeile gibt es hier keinen Haken: Die erfundenen Personen der Vorlage bleiben draußen, und das steht einmal da
    const zeilen = alle.filter((zeile) => {
      const wert = (feld: string) => zeile[spalten[feld]] ?? '';
      return !istFunktionsBeispiel(`${wert('vorname')} ${wert('nachname')}`, wert('email'));
    });
    if (!zeilen.some((zeile) => zeile[spalten.nachname]?.trim()) && zeilen.length < alle.length) {
      setFehler('Die Datei enthält nur die Beispielzeilen der Vorlage.');
      return;
    }
    setRoh({
      zeilen,
      spalten,
      namen: spalten.vorname === undefined ? kopf[spalten.nachname].trim() : '',
      beispiele: alle.length - zeilen.length,
    });
  };

  /** Die Vorschau aus den Zeilen der Datei und der Wahl je Zeile; `namen`: Überschrift der Spalte, deren volle Namen getrennt werden. */
  const berechnen = (zeilen: string[][], spalten: Record<string, number>, namen: string): Zeile[] => {
      const wert = (zeile: string[], feld: string) =>
        spalten[feld] !== undefined ? (zeile[spalten[feld]] ?? '').trim() : '';
      // Heißt die Spalte ausdrücklich „Nachname“, wird nur am Komma getrennt: Zwei Wörter sind dort eher ein Doppelname
      const nurKomma = ueberschriftSchluessel(namen) === 'nachname';
      /** Der Name der Zeile – ohne Spalte „Vorname“ aus der Spalte „Name“ getrennt; eine Zelle „Anrede“ geht vor. */
      const nameDerZeile = (zeile: string[]): PersonenName & { getrennt: boolean } => {
        const name = namen
          ? nameTrennen(wert(zeile, 'nachname'), nurKomma)
          : { anrede: '', vorname: wert(zeile, 'vorname'), nachname: wert(zeile, 'nachname'), getrennt: false };
        return { ...name, anrede: wert(zeile, 'anrede') || name.anrede };
      };

      // Gewerke und Funktionen, die im Laufe der Datei neu hinzukommen (Gewerke: klein geschrieben → erste Schreibweise)
      const neueGewerke = new Map<string, string>();
      const neueFunktionen = new Set<string>();
      // Funktionen, deren Seite die Datei schon nennt – maßgeblich ist die erste Angabe
      const seiteGenannt = new Set<string>();
      // Von sich aus legte die Zeile eine Funktion an, die kein Workflow nennt, oder ein Gewerk, das es noch
      // nicht gibt (es gälte für alle Projekte – „Oberleitung“ neben „OLA“): Vorschläge und Wahl je Zeile
      const neuOhneWorkflow = (name: string, g: string | null) =>
        Boolean(name) && !istEigeneFunktion({ name, gewerk: g }) && !findeRolle(name, g) && !genannt.has(name.trim().toLowerCase());
      const gewerkUnbekannt = (g: string | null) => g !== null && !data.gewerke.some((x) => gleich(x, g));
      const wieGenannt = (zeile: string[]) =>
        merkSchluessel({ name: wert(zeile, 'funktion'), gewerk: wert(zeile, 'gewerk') });
      const gemerkteWahl = (zeile: string[]) => project.importSpalten?.funktionsWahl?.[wieGenannt(zeile)];
      // … ebenso, wo beim letzten Import gewählt wurde und das Projekt die Funktion weiter nicht führt: „Planprüfer“ in
      // „Oberleitung“ meint auch dann „Planprüfer OLA“, wenn es das Gewerk „Oberleitung“ inzwischen gibt
      const zurWahl = (zeile: string[], { rolle, name, gewerk }: Erkannt) =>
        neuOhneWorkflow(name, gewerk) ||
        (Boolean(name) &&
          !istEigeneFunktion({ name, gewerk }) &&
          (gewerkUnbekannt(gewerk) || (!rolle && gemerkteWahl(zeile) !== undefined)));
      /** Die gemerkte Wahl einer Zeile mit Auswahl; leer, wenn es keine gibt oder die Funktion nicht mehr. */
      const vorwahlVon = (zeile: string[], erkannt: Erkannt): string => {
        const gemerkte = zurWahl(zeile, erkannt) ? gemerkteWahl(zeile) : undefined;
        if (gemerkte === '') return OHNE_FUNKTION;
        return waehlbar.find((r) => merkSchluessel(r) === gemerkte)?.id ?? '';
      };
      const mitNamen = zeilen.filter((zeile) => wert(zeile, 'nachname'));
      const genannte = mitNamen.map((zeile, index) => ({
        ...nameDerZeile(zeile),
        email: wert(zeile, 'email'),
        firma: wert(zeile, 'firma'),
        mobil: wert(zeile, 'mobil'),
        // Die Funktion des Projekts, wie in der Vorschau gewählt oder wie erkannt
        rolle: () => {
          const roh = wert(zeile, 'gewerk');
          const gewerk = !roh || gleich(roh, UEBERGREIFEND) ? null : (data.gewerke.find((g) => gleich(g, roh)) ?? roh);
          const erkannt = funktionErkennen(rollen, wert(zeile, 'funktion'), gewerk);
          const gewaehlt = wahl[index] ?? vorwahlVon(zeile, erkannt);
          return gewaehlt ? rollen.find((r) => r.id === gewaehlt) : erkannt.rolle;
        },
      }));
      const neueAdresse = neueAdressen(kontakte, genannte);
      const zuordnen = personenZuordnen(
        kontakte.map((c) => ({ ...c, email: neueAdresse.get(c.id) ?? c.email })),
        kennungen,
        Boolean(namen),
        genannte,
      );
      // Wie die Personen heißen, die das Projekt oder eine frühere Zeile der Datei nennt
      const bekannteNamen = new Map<string, PersonenName>();
      // Ihre E-Mail und Firma, wie sie das Projekt oder eine frühere Zeile der Datei nennt
      const bekannteAngaben = new Map<string, Pick<Person, 'email' | 'firma'>>();
      // Personen, für die eine frühere Zeile der Datei schon eine vollständige Anschrift nennt
      const anschriftGenannt = new Set<string>();

      // Zeilen ohne Namen entfallen – vor der Buchführung über neue Gewerke, Funktionen und Seiten: Nennt eine
      // solche Zeile ein Gewerk oder eine Funktion zuerst, gälte die Zeile mit Namen sonst nicht mehr als erste
      // Nennung, und das Gewerk würde nicht angelegt.
      const ergebnis: Zeile[] = mitNamen.map((zeile, index) => {
        // Das Gewerk in der Schreibweise der Gewerkeliste bzw. seiner ersten Nennung in der Datei: Gewerke
        // gelten ohne Groß-/Kleinschreibung als dieselben, Funktionen werden aber über das genaue Gewerk
        // gefunden – „kib“ legte sonst neben „Fachplaner KIB“ eine zweite Funktion „Fachplaner kib“ an.
        const gewerkRoh = wert(zeile, 'gewerk');
        const gewerkDerZeile =
          !gewerkRoh || gleich(gewerkRoh, UEBERGREIFEND)
            ? null
            : (data.gewerke.find((g) => gleich(g, gewerkRoh)) ?? neueGewerke.get(gewerkRoh.toLowerCase()) ?? gewerkRoh);
        const hinweise: string[] = [];
        // Die Funktion der Zeile: genau, unter einer früheren oder gleichbedeutenden Bezeichnung, über die volle
        // Bezeichnung mit Gewerk oder ein eindeutiges Kürzel (funktionErkennen) – oder wie in der Vorschau gewählt
        const funktionRoh = wert(zeile, 'funktion');
        const erkannt = funktionErkennen(rollen, funktionRoh, gewerkDerZeile);
        const vorwahl = vorwahlVon(zeile, erkannt);
        const gewaehlt = wahl[index] ?? vorwahl;
        const gewaehlteRolle = gewaehlt && gewaehlt !== OHNE_FUNKTION ? rollen.find((r) => r.id === gewaehlt) : undefined;
        const gewerk = gewaehlteRolle ? gewaehlteRolle.gewerk : erkannt.gewerk;
        const bezeichnung = gewaehlteRolle?.name ?? erkannt.name;
        // Das Planlaufmanagement füllt stets die angemeldete Person aus; die
        // Person der Zeile wird deshalb ohne diese Funktion übernommen.
        const eigeneFunktion = Boolean(funktionRoh) && istEigeneFunktion({ name: bezeichnung, gewerk });
        const funktion = eigeneFunktion || gewaehlt === OHNE_FUNKTION ? '' : bezeichnung;
        if (eigeneFunktion) {
          hinweise.push(`${EIGENE_ROLLE} übernimmt stets die angemeldete Person – die Person wird ohne Funktion hinterlegt`);
        } else if (gewaehlteRolle) {
          hinweise.push(`„${funktionRoh}“ übernommen als „${funktionsName(gewaehlteRolle)}“`);
        } else if (gewaehlt !== OHNE_FUNKTION && erkannt.hinweis) {
          hinweise.push(erkannt.hinweis);
        }
        const vorschlaege = zurWahl(zeile, erkannt)
          ? aehnlicheFunktionen(waehlbar, funktionRoh, gewerkDerZeile, wert(zeile, 'kuerzel'), genannt)
          : undefined;
        if (erkannt.kuerzelMehrdeutig && !gewaehlt) hinweise.push(`„${funktionRoh}“ ist das Kürzel mehrerer Funktionen`);

        // Ein Gewerk entsteht nur für eine Funktion – der Hinweis steht in jeder Zeile, die es anlegte
        const neuesGewerk = Boolean(funktion) && gewerkUnbekannt(gewerk);
        if (neuesGewerk && gewerk) {
          if (!neueGewerke.has(gewerk.toLowerCase())) neueGewerke.set(gewerk.toLowerCase(), gewerk);
          hinweise.push(`Gewerk „${gewerk}“ unbekannt – wird für alle Projekte angelegt`);
        }

        let neueFunktion = false;
        const ohneWorkflow = neuOhneWorkflow(funktion, gewerk);
        if (funktion) {
          const schluessel = `${funktion.toLowerCase()}|${gewerk ?? ''}`;
          if (!findeRolle(funktion, gewerk)) {
            neueFunktion = !neueFunktionen.has(schluessel);
            neueFunktionen.add(schluessel);
            if (neueFunktion) {
              hinweise.push(`Funktion „${funktion}${gewerk ? ` ${gewerk}` : ''}“ wird angelegt`);
            }
            if (ohneWorkflow) {
              const vorschlag = vorschlagText(waehlbar, funktionRoh, gewerkDerZeile, wert(zeile, 'kuerzel'), genannt);
              hinweise.push(`kein Workflow nennt „${funktion}“${vorschlag ? ` – ${vorschlag}` : ''}`);
            }
          }
        } else if (!eigeneFunktion) {
          hinweise.push('ohne Funktion – die Person wird nur im Projekt hinterlegt');
        }
        // Ohne Gewerk gilt die übergreifende Funktion. Gibt es die Bezeichnung im Projekt auch je Gewerk (etwa
        // „Planprüfer“) oder ist sie neu, ist die leere Zelle oft ein Versehen – die Vorschau sagt es. Eine nur
        // übergreifend geführte Funktion („Projektleitung“) und „Übergreifend“ in der Zelle sind gemeint.
        if (
          funktion &&
          gewerk === null &&
          !gewerkRoh &&
          !gewaehlteRolle &&
          (!findeRolle(funktion, null) || rollen.some((r) => r.gewerk !== null && gleich(r.name, funktion)))
        ) {
          hinweise.push(`ohne Gewerk – „${funktion}“ wird als übergreifende Funktion übernommen (gilt in jedem Gewerk ohne eigene Besetzung)`);
        }

        // Art der Funktion: optional, zählt nur für Funktionen, die der Import anlegt
        const artRoh = wert(zeile, 'art');
        const art = funktion && artRoh ? (artAusText(artRoh) ?? undefined) : undefined;
        // Unbekannte Angabe: An einer vorhandenen Funktion ändert sie nichts; für eine neue sagt der
        // Hinweis erst nach dem Lesen aller Zeilen, welche Art gilt (siehe Zeile.artUnbekannt)
        let artUnbekannt: string | undefined;
        if (funktion && artRoh && art === undefined) {
          if (findeRolle(funktion, gewerk)) hinweise.push(`Art „${artRoh}“ unbekannt – bleibt unverändert`);
          else artUnbekannt = artRoh;
        }
        // Eine vorhandene Funktion behält ihre Art – nennt die Datei eine andere, sagt es der Hinweis
        const vorhandeneArt = funktion ? findeRolle(funktion, gewerk)?.art : undefined;
        if (art !== undefined && vorhandeneArt !== undefined && artInfo(vorhandeneArt).id !== art) {
          hinweise.push(
            `Art bleibt „${artInfo(vorhandeneArt).name}“ – die Angabe „${artInfo(art).name}“ gilt nur für neue Funktionen`,
          );
        }

        // Seite für den Verzug: optional; vorhandene Funktionen behalten ihre, wenn die Zelle leer ist
        const seiteRoh = wert(zeile, 'seite');
        let seite = seiteRoh ? seiteAusText(seiteRoh) : undefined;
        if (funktion && seiteRoh && seite === undefined) {
          const folge = findeRolle(funktion, gewerk) ? 'bleibt unverändert' : 'aus Art und Bezeichnung vorbelegt';
          hinweise.push(`Seite „${seiteRoh}“ unbekannt – ${folge}`);
        }
        if (funktion && seite !== undefined) {
          const schluessel = `${funktion.toLowerCase()}|${gewerk ?? ''}`;
          const vorhanden = findeRolle(funktion, gewerk);
          if (seiteGenannt.has(schluessel)) seite = undefined;
          else {
            seiteGenannt.add(schluessel);
            if (vorhanden && vorhanden.seite !== seite) {
              hinweise.push(`Seite für den Verzug wird „${seiteText(seite)}“ (bisher „${seiteText(vorhanden.seite)}“)`);
            }
          }
        }

        // Die Anschrift aus Straße, Nr., PLZ und Ort – nennt die Zeile Straße und Ort nicht, aus der Spalte „Anschrift“
        const strasseUndOrt = Boolean(wert(zeile, 'strasse') && wert(zeile, 'ort'));
        const anschriftZelle = strasseUndOrt ? '' : wert(zeile, 'anschrift');
        const name = nameDerZeile(zeile);
        const person: Person = {
          anrede: name.anrede,
          vorname: name.vorname,
          nachname: name.nachname,
          firma: wert(zeile, 'firma'),
          email: wert(zeile, 'email'),
          telefon: wert(zeile, 'telefon'),
          mobil: wert(zeile, 'mobil'),
          oe: wert(zeile, 'oe'),
          anschrift:
            anschriftZelle ||
            anschriftBauen(wert(zeile, 'strasse'), wert(zeile, 'hausnummer'), wert(zeile, 'plz'), wert(zeile, 'ort')),
          notiz: ohneBeispielVermerk(wert(zeile, 'notiz')),
          ...(wert(zeile, 'sharepointEingang') ? { sharepointEingang: wert(zeile, 'sharepointEingang') } : {}),
          ...(wert(zeile, 'sharepointAusgang') ? { sharepointAusgang: wert(zeile, 'sharepointAusgang') } : {}),
        };

        const zuordnung = zuordnen(person);
        if (zuordnung.mehrdeutig) {
          hinweise.push('Name mehrfach im Projekt oder in der Datei – ohne E-Mail nicht zuzuordnen, die Person wird neu angelegt');
        }
        if (zuordnung.geteilt) hinweise.push('E-Mail bei mehreren Personen – sie werden getrennt geführt');
        const kontakt = findeKontakt(zuordnung.kennung);
        // Eine bekannte Person behält ihren Namen, solange die Zeile denselben nennt (nameAbgleichen). Mit Spalte
        // „Vorname“ gilt, was die Zeile ausfüllt (wie beim Übernehmen) – hier entsteht nur der Hinweis dazu.
        // Der eigene Kontakt heißt immer wie „Angemeldet als“.
        const bisher = bekannteNamen.get(zuordnung.kennung) ?? kontakt;
        if (kontakt?.eigen) {
          if (namen) Object.assign(person, { vorname: kontakt.vorname, nachname: kontakt.nachname });
        } else if (bisher && !namen) {
          const neu = {
            anrede: '',
            vorname: person.vorname || bisher.vorname,
            nachname: !person.vorname && nameVon(person) === nameVon(bisher) ? bisher.nachname : person.nachname,
          };
          const hinweis = nameAendertSich(bisher, neu);
          if (hinweis && kontakt) hinweise.push(hinweis);
          bekannteNamen.set(zuordnung.kennung, neu);
        } else if (bisher) {
          const { hinweis, ...neu } = nameAbgleichen(bisher, name);
          if (hinweis && kontakt) hinweise.push(hinweis);
          Object.assign(person, neu, { anrede: wert(zeile, 'anrede') || neu.anrede });
          bekannteNamen.set(zuordnung.kennung, neu);
        } else {
          bekannteNamen.set(zuordnung.kennung, name);
        }
        // E-Mail (siehe `neueAdressen`) und Firma der Zeile ersetzen die bisherigen – die Firma ohne E-Mail womöglich
        // die eines anderen gleichen Namens
        const bisherig = bekannteAngaben.get(zuordnung.kennung) ?? { email: kontakt?.email ?? '', firma: kontakt?.firma ?? '' };
        const knapp = (text: string) => text.replace(/\s+/g, ' ');
        const aendertSich = (feld: 'email' | 'firma') =>
          Boolean(person[feld] && bisherig[feld].trim()) && !gleich(knapp(bisherig[feld]), knapp(person[feld]));
        if (aendertSich('email')) hinweise.push(`E-Mail ändert sich: „${bisherig.email.trim()}“ → „${person.email}“`);
        if (aendertSich('firma')) hinweise.push(`Firma ändert sich: „${bisherig.firma.trim()}“ → „${person.firma}“`);
        bekannteAngaben.set(zuordnung.kennung, {
          email: person.email || bisherig.email,
          firma: person.firma || bisherig.firma,
        });

        // Teilangabe zur Anschrift: Sie füllt nur eine leere Anschrift (siehe Zeile.anschriftVoll)
        const anschriftVoll = strasseUndOrt || Boolean(anschriftZelle);
        if (person.anschrift && !anschriftVoll) {
          if (kontakt?.anschrift.trim() || anschriftGenannt.has(zuordnung.kennung)) {
            hinweise.push('Anschrift unvollständig (ohne Straße oder Ort) – die bisherige bleibt');
          }
        }
        if (anschriftVoll) anschriftGenannt.add(zuordnung.kennung);

        return {
          gewerk,
          funktion,
          vorschlaege,
          wieGenannt: wieGenannt(zeile),
          vorwahl,
          ohneWorkflow,
          kuerzel: wert(zeile, 'kuerzel'),
          art,
          seite,
          person,
          getrennt: name.getrennt ? { text: wert(zeile, 'nachname'), teile: name } : undefined,
          anschriftVoll,
          personKennung: zuordnung.kennung,
          neuesGewerk,
          neueFunktion,
          artUnbekannt,
          ueberholt: false,
          hinweis: hinweise.join('; '),
          nurErsetzt: false,
        };
      });

      // Wer die Funktion bekommt: Nennt die Datei dieselbe Funktion in mehreren Zeilen mit verschiedenen Personen –
      // meist steht die Vertretung unter der Hauptperson –, behält sie, wer sie heute hat; steht er nicht dabei, gilt
      // die erste Zeile. Sonst hielten nach dem Import zwei Personen die Funktion, und Liste wie offene Schritte
      // zeigten nur die erste.
      const inhaber = new Map<string, string>();
      for (const z of ergebnis) {
        if (!z.funktion) continue;
        const heutige = heutigePerson(z);
        if (!inhaber.has(funktionSchluessel(z)) || (heutige && kennungen.get(heutige.id) === z.personKennung)) {
          inhaber.set(funktionSchluessel(z), z.personKennung);
        }
      }
      // Art je neuer Funktion: die erste gültige Angabe der Datei (wie beim Übernehmen)
      const artGenannt = genannteArten(ergebnis);
      return ergebnis.map((z) => {
          if (!z.funktion) return z;
          const hinweise = z.hinweis ? [z.hinweis] : [];
          if (z.artUnbekannt !== undefined) {
            const andere = artGenannt.get(funktionSchluessel(z));
            hinweise.push(
              `Art „${z.artUnbekannt}“ unbekannt – ${
                andere !== undefined ? `es gilt „${artInfo(andere).name}“ aus einer anderen Zeile` : 'laut Funktionskatalog vorbelegt'
              }`,
            );
          }
          const bisher = heutigePerson(z);
          const kennung = inhaber.get(funktionSchluessel(z))!;
          if (kennung !== z.personKennung) {
            const { vorname, nachname } = bekannteNamen.get(kennung) ?? findeKontakt(kennung)!;
            const name = `${vorname} ${nachname}`.trim();
            const bleibt = bisher !== undefined && kennungen.get(bisher.id) === kennung;
            hinweise.push(bleibt ? `Funktion bleibt bei ${name}` : `Funktion geht an ${name}`);
            return { ...z, ueberholt: true, hinweis: hinweise.join('; ') };
          }
          const ersetzt = bisher !== undefined && kennungen.get(bisher.id) !== z.personKennung;
          if (ersetzt) hinweise.push(`ersetzt ${bisher.vorname} ${bisher.nachname} in dieser Funktion`);
          return { ...z, hinweis: hinweise.join('; '), nurErsetzt: ersetzt && hinweise.length === 1 };
        });
  };
  const vorschau = roh ? berechnen(roh.zeilen, roh.spalten, roh.namen) : [];

  /**
   * Alles in einer Änderung, wie beim Planlisten-Import: Ein unerwarteter Fehler ändert nichts
   * (`inEinerAenderung`: ganz oder gar nicht); der Dialog bleibt mit Datei und Wahl offen und meldet ihn.
   */
  const uebernehmen = () => {
    setFehler('');
    let teile: string[];
    try {
      teile = inEinerAenderung((aktionen, zwischenstand) => {
        const ergebnis = eintragen(aktionen, zwischenstand);
        if (bleiben > 0) aktionen.anstehendeSchritteBehalten(project.id);
        return ergebnis;
      });
    } catch (e) {
      console.error(e);
      setFehler('Die Zeilen ließen sich nicht übernehmen – Funktionen und Personen sind unverändert.');
      // Die Meldung steht oben, der Knopf unten: bei einer langen Liste wäre sie nicht zu sehen
      requestAnimationFrame(() => fehlerRef.current?.scrollIntoView({ block: 'center' }));
      return;
    }
    const uebergeben = zahlen.offen - bleiben;
    if (uebergeben > 0) teile.push(`${offeneSchritte(uebergeben)} übergeben`);
    melden(`${teile.join(', ')}.`);
    onClose();
  };

  /**
   * Was sich das Projekt von der Wahl je Zeile merkt: nur, was in diesem Dialog gewählt wurde. Wählen Zeilen, die die
   * Funktion gleich nennen, Verschiedenes – oder gilt wieder „Neue Funktion anlegen“ –, gibt es nichts zu merken, und
   * auch das Bisherige entfällt: Der nächste Import fragt. `null`, wenn sich nichts ändert.
   */
  const wahlMerken = (): Record<string, string> | null => {
    const bisher = project.importSpalten?.funktionsWahl ?? {};
    const neu = { ...bisher };
    for (const index of Object.keys(wahl)) {
      const { wieGenannt } = vorschau[Number(index)];
      const gewaehlt = new Set(
        vorschau.flatMap((z, i) => (z.vorschlaege && z.wieGenannt === wieGenannt ? [wahl[i] ?? z.vorwahl] : [])),
      );
      const rolle = waehlbar.find((r) => gewaehlt.has(r.id));
      if (gewaehlt.size === 1 && (rolle || gewaehlt.has(OHNE_FUNKTION))) neu[wieGenannt] = rolle ? merkSchluessel(rolle) : '';
      else delete neu[wieGenannt];
    }
    return JSON.stringify(neu) === JSON.stringify(bisher) ? null : neu;
  };

  /**
   * Überträgt die Zeilen in den Bestand; liefert die Teile der Abschlussmeldung. Die Vorschau führt dieselbe
   * Funktion auf einer Probe aus (`wechsel`) – was sie ankündigt, kann so nicht von dem abweichen, was geschieht.
   */
  const eintragen: Sammlung<string[]> = ({ addGewerk, addRole, updateRole, addContact, updateContact, updateProject }) => {
    // Die Zuordnung von Hand merkt sich das Projekt erst jetzt, und nur für die Kopfzeile, die übernommen wird –
    // ebenso die in der Spalte „Funktion“ gewählten Funktionen
    const merken = spaltenMerken(project.importSpalten?.funktionen ?? {}, gemerkt, kopfDerTabelle);
    const funktionsWahl = wahlMerken();
    if (merken || funktionsWahl) {
      const gefuellt = (werte: Record<string, string>) => (Object.keys(werte).length > 0 ? werte : undefined);
      updateProject(project.id, {
        importSpalten: {
          ...project.importSpalten,
          ...(merken ? { funktionen: gefuellt(merken) } : {}),
          ...(funktionsWahl ? { funktionsWahl: gefuellt(funktionsWahl) } : {}),
        },
      });
    }

    // 1. Fehlende Gewerke anlegen
    const gewerkeNeu = [...new Set(vorschau.filter((z) => z.neuesGewerk).map((z) => z.gewerk!))];
    gewerkeNeu.forEach((g) => addGewerk(g));

    // 2. Fehlende Funktionen als Projektfunktionen anlegen; genannte Seiten vorhandener Funktionen übernehmen
    const rolleIds = new Map<string, ID>();
    let neueRollen = 0;
    let seitenGeaendert = 0;
    // Seite und Art je Funktion: die erste Angabe der Datei (siehe Vorschau)
    const seiteVon = new Map<string, Seite | null>();
    const artGenannt = genannteArten(vorschau);
    for (const z of vorschau) {
      const schluessel = `${z.funktion.toLowerCase()}|${z.gewerk ?? ''}`;
      if (z.funktion && z.seite !== undefined && !seiteVon.has(schluessel)) seiteVon.set(schluessel, z.seite);
    }
    let ohneWorkflow = 0;
    for (const z of vorschau) {
      if (!z.funktion) continue;
      const schluessel = `${z.funktion.toLowerCase()}|${z.gewerk ?? ''}`;
      if (rolleIds.has(schluessel)) continue;
      const vorhanden = findeRolle(z.funktion, z.gewerk);
      const seite = seiteVon.get(schluessel);
      if (vorhanden) {
        rolleIds.set(schluessel, vorhanden.id);
        if (seite !== undefined && vorhanden.seite !== seite) {
          updateRole(vorhanden.id, { seite });
          seitenGeaendert += 1;
        }
        continue;
      }
      // Art: die in der Datei genannte, sonst die des Funktionskatalogs; die Farbe ist die der Art
      const art = artGenannt.get(schluessel) ?? artVon(z.funktion, z.gewerk);
      const id = addRole({
        projectId: project.id,
        name: z.funktion,
        kuerzel: z.kuerzel || kuerzelAus(z.funktion),
        farbe: artInfo(art).farbe,
        beschreibung: '',
        art,
        gewerk: z.gewerk,
        seite: seite !== undefined ? seite : seiteAusArt(art, z.funktion),
      });
      rolleIds.set(schluessel, id);
      neueRollen += 1;
      if (z.ohneWorkflow) ohneWorkflow += 1;
    }

    // 3. Zeilen je Person bündeln – eine Person kann mehrere Funktionen ausfüllen
    const gruppen = new Map<string, { person: Person; anschriftVoll: boolean; zuordnungen: Zuordnung[] }>();
    for (const z of vorschau) {
      // Die Kennung stammt aus der Vorschau: die der vorhandenen Person bzw. der ersten Zeile dieser Person
      const schluessel = z.personKennung;
      const eintrag = gruppen.get(schluessel) ?? { person: z.person, anschriftVoll: z.anschriftVoll, zuordnungen: [] };
      // Mehrere Zeilen einer Person: Jede ergänzt, was sie ausfüllt – spätere Angaben gelten.
      // Nur die Anschrift nicht Zelle für Zelle: Eine Teilangabe ersetzt keine vollständige.
      const { anschrift, ...angaben } = ausgefuellt(z.person);
      eintrag.person = { ...eintrag.person, ...angaben };
      if (anschrift !== undefined && (z.anschriftVoll || !eintrag.anschriftVoll)) {
        eintrag.person.anschrift = anschrift;
        eintrag.anschriftVoll = z.anschriftVoll;
      }
      // Eine Funktion, die in der Datei eine andere Person hat, vergibt diese Zeile nicht (siehe Zeile.ueberholt)
      if (z.funktion && !z.ueberholt) {
        const roleId = rolleIds.get(`${z.funktion.toLowerCase()}|${z.gewerk ?? ''}`);
        if (roleId && !eintrag.zuordnungen.some((x) => x.roleId === roleId)) {
          eintrag.zuordnungen.push({ roleId, gewerk: z.gewerk });
        }
      }
      gruppen.set(schluessel, eintrag);
    }

    // 4. Personen anlegen oder ergänzen. Eine Funktion, die die Datei vergibt,
    // verliert ihre bisherige Besetzung – auch wenn die bisherige Person selbst
    // in der Datei steht (Tausch zweier Funktionen, Komplettliste nach einem
    // Wechsel): Sonst hielten danach zwei Personen dieselbe Funktion, und
    // Anzeige wie Zuständigkeit blieben bei der bisherigen.
    const vergeben = new Set<ID>([...gruppen.values()].flatMap((e) => e.zuordnungen.map((z) => z.roleId)));
    let angelegt = 0;
    let ergaenzt = 0;
    for (const [schluessel, eintrag] of gruppen) {
      const vorhanden = findeKontakt(schluessel);
      if (vorhanden) {
        const bleibende = vorhanden.zuordnungen.filter((z) => !vergeben.has(z.roleId));
        // Nur ausgefüllte Angaben überschreiben die vorhandenen (siehe ausgefuellt) – die Anschrift
        // nur, wenn die Datei sie vollständig nennt oder die Person noch keine hat
        const { anschrift, ...angaben } = ausgefuellt(eintrag.person);
        // Nennt die Datei den vollen Namen nur in „Name“ (ohne Vornamen), ist die Person über ihn erkannt –
        // sie behält ihre Aufteilung in Vor- und Nachname. Sonst hieße „Sabine | Ortmann“ danach „Sabine |
        // Sabine Ortmann“ (der Vorname bliebe als leere Zelle stehen), und der nächste Import derselben
        // Datei fände sie unter diesem Namen nicht mehr.
        if (!eintrag.person.vorname && nameVon(eintrag.person) === nameVon(vorhanden)) delete angaben.nachname;
        const anschriftUebernehmen = anschrift !== undefined && (eintrag.anschriftVoll || !vorhanden.anschrift.trim());
        updateContact(vorhanden.id, {
          ...angaben,
          ...(anschriftUebernehmen ? { anschrift } : {}),
          zuordnungen: [...bleibende, ...eintrag.zuordnungen],
        });
        ergaenzt += 1;
      } else {
        addContact({
          sharepointEingang: '',
          sharepointAusgang: '',
          ...eintrag.person,
          projectId: project.id,
          zuordnungen: eintrag.zuordnungen,
          eigen: false,
        });
        angelegt += 1;
      }
    }

    // 5. Bisherige Besetzungen der vergebenen Funktionen aufheben – bei Personen, die nicht in der Datei stehen
    for (const c of kontakte) {
      if (gruppen.has(kennungen.get(c.id) ?? '')) continue;
      const bleibt = c.zuordnungen.filter((z) => !vergeben.has(z.roleId));
      if (bleibt.length !== c.zuordnungen.length) updateContact(c.id, { zuordnungen: bleibt });
    }

    const teile = [`${vorschau.length} ${vorschau.length === 1 ? 'Zeile' : 'Zeilen'} übernommen`];
    if (gewerkeNeu.length > 0) teile.push(`${gewerkeNeu.length === 1 ? '1 Gewerk' : `${gewerkeNeu.length} Gewerke`} angelegt`);
    // Eine neue Funktion, die kein Workflow nennt, besetzt keinen Schritt – das sagt die Meldung, statt das Projekt besetzt erscheinen zu lassen
    if (neueRollen > 0) {
      teile.push(`${neueRollen === 1 ? '1 Funktion' : `${neueRollen} Funktionen`} angelegt${ohneWorkflow > 0 ? ` – ${ohneWorkflow} davon nennt kein Workflow` : ''}`);
    }
    if (seitenGeaendert > 0) teile.push(`Seite bei ${seitenGeaendert === 1 ? '1 Funktion' : `${seitenGeaendert} Funktionen`} geändert`);
    if (angelegt > 0) teile.push(`${angelegt === 1 ? '1 Person' : `${angelegt} Personen`} neu`);
    if (ergaenzt > 0) teile.push(`${ergaenzt} aktualisiert`);
    return teile;
  };

  // Spalten der gelesenen Kopfzeile, die kein Feld treffen – die Vorschau nennt sie
  const kopfDerTabelle = tabelle ? (tabelle.zeilen[tabelle.kopfIndex] ?? []) : [];
  const nichtErkannt = tabelle ? nichtZugeordnet(kopfDerTabelle, funktionsSpalten(kopfDerTabelle, SPALTEN, gemerkt)) : [];

  /**
   * Die offenen Schritte laufender Planläufe, die mit dem Import an eine andere Person gehen – gerechnet wie im
   * Besetzungsdialog (`besetzungsWechsel`), auf einer Probe mit genau dem, was `uebernehmen` einträgt. Scheitert
   * sie, sagt die Vorschau nichts: Derselbe Fehler meldet sich beim Übernehmen.
   */
  const wechsel = useMemo<Wechsel[]>(() => {
    if (vorschau.length === 0) return [];
    const vorgang = { zeitpunkt: '', heute: today(), bearbeiter: '' };
    let probe = data;
    try {
      gesammeltAusfuehren(data, (fn) => (probe = fn(probe, vorgang)), eintragen);
    } catch {
      return [];
    }
    return besetzungsWechsel(data, zustaendigkeitenNachziehen(probe), project.id);
    // Die Vorschau hängt allein an diesen dreien – sie entsteht bei jedem Zeichnen neu, die Probe nur mit ihnen
  }, [data, roh, wahl]);
  const zahlen = wechselZahlen(wechsel);
  // Wen die Datei in einer Funktion ersetzt, sonst aber nicht nennt (auch nicht als neue Person gleichen Namens),
  // obwohl ihm Funktionen bleiben – meist ist er ausgeschieden, und die Liste hat eine davon vergessen
  const vergeben = new Set(vorschau.filter((z) => z.funktion && !z.ueberholt).map((z) => findeRolle(z.funktion, z.gewerk)?.id));
  const name = (p: Pick<Person, 'vorname' | 'nachname'>) => namenSchluessel(p.vorname, p.nachname);
  const inDerDatei = new Set(vorschau.flatMap((z) => [z.personKennung, name(z.person)]));
  const nichtInDerDatei = kontakte.flatMap((c) => {
    const seine = rollen.filter((r) => c.zuordnungen.some((x) => x.roleId === r.id));
    const uebrig = seine.filter((r) => !vergeben.has(r.id));
    if (c.eigen || inDerDatei.has(kennungen.get(c.id) ?? '') || inDerDatei.has(name(c))) return [];
    if (uebrig.length === 0 || uebrig.length === seine.length) return [];
    return [`${`${c.vorname} ${c.nachname}`.trim()} (bleibt ${uebrig.map(funktionsName).join(', ')})`];
  });
  /** So viele anstehende Schritte bleiben mit dem Haken bei der bisherigen Person. */
  const bleiben = behalten ? zahlen.anstehend : 0;

  /**
   * „Spalten zuordnen“ übernommen: Die Zuordnung gilt in diesem Dialog sofort, die Vorschau entsteht neu.
   * Das Projekt merkt sie sich erst, wenn der Import übernommen wird (siehe `uebernehmen`).
   */
  const zuordnungUebernehmen = (ergebnis: { kopfIndex: number; gemerkt: GemerkteSpalten }) => {
    setZuordnen(false);
    setGemerkt(ergebnis.gemerkt);
    if (tabelle) {
      // „Zuordnung übernehmen“ bestätigt die gewählte Zeile – auch eine, die der Import nur vermutet hat
      const t = { ...tabelle, kopfIndex: ergebnis.kopfIndex, vermutet: false };
      // Die Zuordnung gehört zu dieser Kopfzeile – für andere Überschriften gilt sie nicht weiter
      setZugeordnetFuer(kopfSignatur(t.zeilen[t.kopfIndex] ?? []));
      setTabelle(t);
      auswerten(t, ergebnis.gemerkt);
    }
  };

  // Nennt der Kasten zur Zuständigkeit den Wechsel, zählen Zeilen, die nur jemanden ersetzen, hier nicht noch einmal
  const mitHinweis = vorschau.filter((v) => v.hinweis && !(v.nurErsetzt && zahlen.offen > 0)).length;
  // Beispiel für die Trennung der Namen: eine Zeile, deren Person danach so heißt – sonst keines
  const getrennteNamen = vorschau.filter((v) => v.getrennt?.teile.vorname);
  const beispielName = getrennteNamen.find(
    ({ getrennt, person }) =>
      getrennt && gleich(getrennt.teile.vorname, person.vorname) && gleich(getrennt.teile.nachname, person.nachname),
  )?.getrennt;
  const ohneWorkflowZeilen = vorschau.filter((v) => v.ohneWorkflow).length;
  const neuesGewerkZeilen = vorschau.filter((v) => v.neuesGewerk).length;
  // Wahl je Zeile (FunktionsAuswahl, mit Suche): alle Funktionen des Projekts nach Art, mit Gewerk
  const auswahl: FunktionsWahl[] = waehlbar.map((r) => ({
    wert: r.id,
    name: r.name,
    anzeige: funktionsName(r),
    art: r.art,
    gewerke: [r.gewerk],
    genannt: genannt.has(r.name.trim().toLowerCase()),
    suche: r.kuerzel,
  }));
  const ohneFunktion = [{ wert: OHNE_FUNKTION, text: 'Ohne Funktion – nur die Person hinterlegen' }];
  // Art, unter der die Funktion einer Zeile nach dem Import steht – wie `uebernehmen` sie vergibt:
  // die der vorhandenen Funktion, sonst die erste Angabe der Datei, sonst die des Funktionskatalogs
  const artGenannt = genannteArten(vorschau);
  const artDerZeile = (z: Zeile) =>
    artInfo(findeRolle(z.funktion, z.gewerk)?.art ?? artGenannt.get(funktionSchluessel(z)) ?? artVon(z.funktion, z.gewerk));

  return (
    <Modal
      titel="Funktionen aus Excel einlesen"
      sub="Je Zeile eine Funktion mit ihrer Besetzung; .xlsx oder .csv"
      wide
      onClose={verwerfen.schliessen}
      klickDanebenSchliesst={false}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={rollenVorlageLaden}>
            <Icon name="export" size={14} /> Vorlage
          </button>
          <span className="spacer" />
          <button type="button" className="btn" onClick={verwerfen.schliessen}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={uebernehmen} disabled={vorschau.length === 0}>
            {vorschau.length > 1 ? `${vorschau.length} Zeilen übernehmen` : vorschau.length === 1 ? '1 Zeile übernehmen' : 'Übernehmen'}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <div
          className={`drop-zone ${over ? 'over' : ''}`}
          {...alsKnopf(() => inputRef.current?.click())}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const f = e.dataTransfer.files[0];
            if (f) void lies(f);
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
            <Icon name="importieren" size={26} strokeWidth={1.4} />
          </div>
          {datei ? (
            <>
              <strong>{datei}</strong>
              <div className="small">Andere Datei wählen</div>
            </>
          ) : (
            <>
              <strong>Excel- oder CSV-Datei hierher ziehen</strong>
              <div className="small">oder klicken, um eine Datei auszuwählen</div>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.csv,.txt"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              // Feld leeren: Sonst meldet der Browser keine Änderung, wenn dieselbe –
              // inzwischen berichtigte – Datei noch einmal gewählt wird
              e.target.value = '';
              if (f) void lies(f);
            }}
          />
        </div>

        <BlattAuswahl blaetter={blaetter} index={blattIndex} onWahl={(index) => blattLesen(blaetter, index)} />

        {fehler ? (
          <div ref={fehlerRef}>
            <Callout ton="error" icon="!" role="alert">
              {fehler}
            </Callout>
          </div>
        ) : null}

        {tabelle ? (
          <div className="row-between wrap" style={{ gap: 10 }}>
            <span className="small muted min-w-0">
              Überschriften aus Zeile {zeilenNummer(tabelle, tabelle.kopfIndex)}
              {desBlatts(tabelle)}
              {nichtErkannt.length > 0 ? (
                <>
                  {' '}
                  · Nicht erkannte Spalten (nicht übernommen): <strong>{nichtErkannt.join(', ')}</strong>
                </>
              ) : (
                ' · alle Spalten erkannt'
              )}
              {roh?.beispiele ? (
                <span className="block">
                  {roh.beispiele === 1
                    ? 'Eine Beispielzeile der Vorlage wird nicht übernommen.'
                    : `${roh.beispiele} Beispielzeilen der Vorlage werden nicht übernommen.`}
                </span>
              ) : null}
            </span>
            <button type="button" className="btn btn-sm" onClick={() => setZuordnen(true)}>
              Spalten zuordnen …
            </button>
          </div>
        ) : null}
        {zuordnen && tabelle ? (
          <SpaltenZuordnen
            zeilen={tabelle.zeilen}
            zeilenNummern={tabelle.nummern}
            kopfIndex={tabelle.kopfIndex}
            vermutet={tabelle.vermutet}
            blatt={tabelle.blatt}
            felder={SPALTEN}
            feldNamen={FELD_NAMEN}
            gemerkt={gemerkt}
            zuordnen={funktionsSpalten}
            pflicht={{ felder: PFLICHT, text: 'Ordnen Sie „Name (Nachname)“ einer Spalte zu.' }}
            onUebernehmen={zuordnungUebernehmen}
            onClose={() => setZuordnen(false)}
          />
        ) : null}

        {vorschau.length === 0 && !fehler ? (
          <Callout icon="i">
            Erwartete Spalten: <strong>{KOPFZEILE.join(' · ')}</strong>. Zwingend ist nur <strong>Name</strong> – ohne
            Spalte <strong>Vorname</strong> trennt KaPlan volle Namen wie „Berger, Thomas“ oder „Dr. Sabine Klein“.{' '}
            <strong>Art</strong> ist die Art der Funktion (Kurzzeichen oder Name, etwa „PSV“ oder „Prüfer“); ohne
            Angabe bekommt eine neue Funktion die Art des Funktionskatalogs.
            Optional ist <strong>Seite</strong> – die Seite der Funktion für den Verzug (Planer, Prüfer, Auftraggeber,
            PLM oder „nicht festgelegt“); ohne Angabe wird sie bei neuen Funktionen aus Art und Bezeichnung vorbelegt.
            Eine Funktion wird auch über die volle Bezeichnung mit Gewerk („Planprüfer TK“), ein eindeutiges Kürzel
            („PSV KIB“) und gleichbedeutende Bezeichnungen („Prüfsachverständiger“, „BVB“) erkannt.
            Gewerke und Funktionen, die es noch nicht gibt, werden beim Import angelegt; „Übergreifend“ steht für
            Funktionen ohne Gewerkbezug. Personen, die es im Projekt schon gibt, werden aktualisiert; leere Zellen
            lassen ihre vorhandenen Angaben stehen, und eine vorhandene Anschrift wird nur ersetzt, wenn die Zeile
            Straße und Ort nennt (oder die ganze Anschrift in einer Spalte <strong>Anschrift</strong>). Die
            Liste darf auf einem späteren Blatt der Mappe stehen (etwa hinter einem Deckblatt), die Überschriften
            unter Titelzeilen. Übliche andere Überschriften wie „Ansprechpartner“ oder „Telefon-Nr.“ erkennt KaPlan
            auch; Spalten mit weiteren Überschriften ordnen Sie nach dem Lesen über{' '}
            <em>Spalten zuordnen …</em> zu – KaPlan merkt sich das für dieses Projekt, sobald Sie übernehmen. Über{' '}
            <em>Vorlage</em> erhalten Sie eine Datei mit genau diesen Spalten.
          </Callout>
        ) : null}

        {vorschau.length > 0 ? (
          <>
            {zahlen.offen > 0 ? (
              <Callout icon="i">
                Mit diesem Import {zahlen.offen === 1 ? 'geht' : 'gehen'} <strong>{offeneSchritte(zahlen.offen)}</strong> in{' '}
                {zahlen.laeufe === 1 ? '1 laufenden Planlauf' : `${zahlen.laeufe} laufenden Planläufen`} an eine andere Person
                {zahlen.anstehend > 0
                  ? ` – ${zahlen.anstehend === 1 ? '1 davon steht' : `${zahlen.anstehend} davon stehen`} gerade an`
                  : ''}
                .{nichtInDerDatei.length > 0 ? ` Ersetzt, aber nicht in der Liste: ${nichtInDerDatei.join('; ')}.` : ''}
                {zahlen.anstehend > 0 ? (
                  <div style={{ marginTop: 8 }}>
                    <label className="checkbox">
                      <input type="checkbox" checked={behalten} onChange={(e) => setBehalten(e.target.checked)} />
                      {zahlen.anstehend === 1 ? 'Anstehenden Schritt' : 'Anstehende Schritte'} bei der bisherigen Person lassen
                    </label>
                  </div>
                ) : null}
              </Callout>
            ) : null}
            {mitHinweis > 0 ? (
              <Callout ton="warn" icon="!">
                {mitHinweis === 1 ? 'Eine Zeile mit Hinweis – sie wird' : `${mitHinweis} Zeilen mit Hinweisen – sie werden`} trotzdem übernommen.
                {ohneWorkflowZeilen > 0
                  ? ` ${ohneWorkflowZeilen === 1 ? 'Eine Zeile legt' : `${ohneWorkflowZeilen} Zeilen legen`} eine Funktion an, die kein Workflow nennt – Schritte fänden diese Personen nicht. Ist eine vorhandene Funktion gemeint, wählen Sie sie in der Spalte „Funktion“.`
                  : ''}
                {neuesGewerkZeilen > 0
                  ? ` ${neuesGewerkZeilen === 1 ? 'Eine Zeile nennt' : `${neuesGewerkZeilen} Zeilen nennen`} ein Gewerk, das es noch nicht gibt – es entstünde für alle Projekte. Ist ein vorhandenes gemeint, wählen Sie die Funktion dieses Gewerks in der Spalte „Funktion“.`
                  : ''}
              </Callout>
            ) : null}
            {getrennteNamen.length > 0 ? (
              <Callout icon="i">
                Die Spalte „{roh?.namen}“ enthält Vor- und Nachnamen – KaPlan trennt sie
                {beispielName ? (
                  <>
                    , zum Beispiel „{beispielName.text}“ in{' '}
                    {[beispielName.teile.anrede, beispielName.teile.vorname, beispielName.teile.nachname].filter(Boolean).join(' | ')}
                  </>
                ) : null}
                . In der Vorschau steht der Nachname fett; was sich nicht sicher trennen lässt, bleibt ganz im Nachnamen.
              </Callout>
            ) : null}
            {/* overflow in beide Richtungen: Nur „overflowY“ machte aus dem „clip“ der Karte quer ein „hidden“ –
                bei 400 px Breite wäre die Spalte „Hinweis“ abgeschnitten und nicht erreichbar. */}
            <div className="card" style={{ maxHeight: 320, overflow: 'auto' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Art</th>
                    <th>Funktion</th>
                    <th>Person</th>
                    <th>Kontakt</th>
                    <th>Hinweis</th>
                  </tr>
                </thead>
                <tbody>
                  {vorschau.map((z, i) => (
                    <tr key={i}>
                      {/* Kurzzeichen der Art, der Name im Tooltip – wie auf den Reitern der Liste */}
                      <td className="small muted" title={z.funktion ? artDerZeile(z).name : undefined}>
                        {z.funktion ? artDerZeile(z).kuerzel : '–'}
                      </td>
                      <td>
                        {z.funktion ? (
                          <span className="pl-funktion-text">
                            <strong>{z.funktion}</strong>
                            <GewerkAbzeichen gewerk={z.gewerk} />
                          </span>
                        ) : (
                          <strong>–</strong>
                        )}
                        {z.funktion && z.seite !== undefined ? (
                          <div className="tertiary small">Seite: {seiteText(z.seite)}</div>
                        ) : null}
                        {/* Legte die Zeile eine Funktion an, die kein Workflow nennt, oder ein unbekanntes Gewerk:
                            Wahl einer vorhandenen – die Vorschläge zuerst, dann alle Funktionen des Projekts nach
                            Art, mit Suche – oder ohne Funktion */}
                        {z.vorschlaege ? (
                          <div className="pl-import-auswahl">
                            <FunktionsAuswahl
                              aria-label={`Funktion für ${`${z.person.vorname} ${z.person.nachname}`.trim()}`}
                              eintraege={auswahl}
                              wert={wahl[i] ?? z.vorwahl}
                              onWahl={(wert) =>
                                setWahl((w) => {
                                  const neu = { ...w, [i]: wert };
                                  if (wert === z.vorwahl) delete neu[i];
                                  return neu;
                                })
                              }
                              ohne="Neue Funktion anlegen"
                              feste={ohneFunktion}
                              vorschlaege={z.vorschlaege.map((r) => r.id)}
                            />
                          </div>
                        ) : null}
                      </td>
                      <td>
                        {roh?.namen ? (
                          <>
                            {[z.person.anrede, z.person.vorname].filter(Boolean).join(' ')} <strong>{z.person.nachname}</strong>
                          </>
                        ) : (
                          `${z.person.vorname} ${z.person.nachname}`
                        )}
                        {z.person.firma ? <div className="tertiary small">{z.person.firma}</div> : null}
                      </td>
                      <td className="small muted">
                        {z.person.email || '–'}
                        {z.person.anschrift ? (
                          <div className="tertiary small">{z.person.anschrift.replace(/\n/g, ', ')}</div>
                        ) : null}
                      </td>
                      <td
                        className="small"
                        style={{
                          color: z.ohneWorkflow || z.neuesGewerk ? 'var(--orange-text)' : z.hinweis ? 'var(--blau-text)' : undefined,
                        }}
                      >
                        {z.hinweis || '–'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </div>
      {verwerfen.frage}
    </Modal>
  );
}
