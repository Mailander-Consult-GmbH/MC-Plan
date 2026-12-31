/**
 * Voller Name in einer Zelle – für den Excel-Import der Funktionen
 * (`pages/projekt/RollenImport.tsx`), wenn die Liste keine Spalte „Vorname“ hat:
 * „Berger, Thomas“, „Dr. Sabine Klein“, „Frau Petra Lang“.
 *
 * Getrennt wird nur, was sicher ein Name ist: Eine Firma, eine Stelle, zwei
 * Personen in einer Zelle oder ein Zusatz („Katrin Berger (Vertretung)“) bleiben
 * ganz im Nachnamen. Titel gehören zum Vornamen – ein eigenes Feld gibt es
 * nicht, und die Anrede der E-Mails nennt nur den Nachnamen („Sehr geehrte Frau
 * Klein,“). Beim Wiedererkennen zählen Anrede und Titel nicht
 * (`namenSchluessel`).
 *
 * Grenzen: Steht der Nachname ohne Komma vorn („Klein Sabine“), ist er nicht zu
 * erkennen – nur in Großbuchstaben („KLEIN Sabine“). Zwei bloße Nachnamen am
 * Komma („Kern, Lenz“) sehen aus wie „Nachname, Vorname“.
 */

export interface PersonenName {
  /** „Herr“, „Frau“ oder leer. */
  anrede: string;
  vorname: string;
  nachname: string;
}

const ANREDE = /^(?:(herrn?|hr|frau|fr)\s+|(hr|fr)\.\s*)(?=\S)/i;
/** Ein ganzes Wort, das eine Anrede ist. */
const NUR_ANREDE = /^(?:herrn?|frau|[hf]r\.?)$/i;

/** Klein geschriebene Zusätze, die den Nachnamen beginnen („von der Heide“). */
const ZUSAETZE = new Set(
  'von vom van de del della di da dos du la le der den dem ter ten zu zum zur af el al bin ben y'.split(' '),
);
/** Zusätze, die auch groß geschrieben den Nachnamen beginnen („Paolo De Luca“) – „Ben“ oder „Al“ sind auch Vornamen. */
const ZUSAETZE_GROSS = new Set('von van de del della di du dos la le el'.split(' '));

const TITEL = new Set('dr drs prof dipl ing mag priv doz habil univ'.split(' '));
/** Teile eines Titels, die nur neben einem der `TITEL` stehen („Dr. rer. nat.“, „Dipl.-Wirt.-Ing.“). */
const TITEL_TEILE = new Set(
  'rer nat phil oec pol jur iur med vet wirt wi arch kfm kffr geol geogr inf inform math phys chem volksw betriebsw verw techn mont agr fh tu th mult'.split(
    ' ',
  ),
);
const ABSCHLUESSE = new Set('msc bsc meng beng mba phd llm'.split(' '));

/** Rechtsformen und Kürzel – nur in dieser Schreibweise, sonst träfen sie Namen. */
const FIRMA_KURZ = new Set('AG KG UG SE EG eG DB IB PB CO Co'.split(' '));
/** Wörter, die keine Person nennen. */
const KEINE_PERSON = new Set(
  (
    'gmbh mbh kgaa ohg gbr inc ltd llc arge büro buero amt team gruppe firma familie abteilung referat bereich region ' +
    'ingenieure architekten partner consult consulting engineering planung prüfung statik vermessung vertretung sekretariat ' +
    'projekt zentrale service bahn netz infrago bau bauherr auftraggeber auftragnehmer planer prüfer leiter leitung ' +
    'architekt architektin ingenieur ingenieurin statiker gutachter vermesser unbekannt unbesetzt vakant offen noch extern intern diverse verschiedene alle siehe'
  ).split(' '),
);
/** Endungen von Firmen, Stellen und Aufgaben („Planungsgemeinschaft“, „Prüfamt“, „Bauüberwachung“). */
const KEINE_PERSON_ENDUNG =
  /(?:.{2}(?:büro|buero|gesellschaft|gemeinschaft|genossenschaft|abteilung|gruppe|team|leitung|leiter|leiterin|amt|stelle|behörde|ministerium|verwaltung|verband|institut|zentrum|betrieb|betriebe|werke|dienste|überwachung|überwacher|steuerung|steuerer|koordination|koordinator|koordinatorin|management|manager|managerin|planung|planer|planerin|prüfung|prüfer|prüferin|statik|statiker|statikerin|technik|ingenieure|ingenieur|ingenieurin|architekten|architekt|architektin|berechtigte|berechtigter|beauftragte|beauftragter|verständige|verständiger|gutachter|gutachterin|vertretung|vertreter|vertreterin)|(?:hoch|tief|gleis|brücken|ingenieur|straßen|stahl|beton|tunnel|anlagen)bau)$/;

/** Ein Wort eines Namens: Buchstaben, dazu Punkt, Apostroph und Bindestrich – keine Ziffern, kein „&“, „/“ oder „(“. */
const NAMENSWORT = /^\p{L}[\p{L}\p{M}.'’-]*$/u;
const BEGINNT_KLEIN = /^\p{Ll}/u;
/** „d’Angelo“, „al-Sayed“ – der Nachname beginnt klein geschrieben. */
const KLEINER_VORSATZ = /^(?:d|l|al|el)['’-]\p{Lu}/u;
const NUR_GROSS = /^\p{Lu}[\p{Lu}'’-]*\p{Lu}$/u;

const inWorte = (text: string) => text.split(/\s+/).filter(Boolean);

/** Titel oder akademischer Grad; `nachTitel`: davor steht schon einer – „nat.“ allein ist keiner. */
function istTitel(wort: string, nachTitel = false): boolean {
  if (/^\((?:fh|tu|th|ba|univ)\.?\)$/i.test(wort)) return true;
  const teile = wort.toLowerCase().split(/[.\-()]+/).filter(Boolean);
  const kurz = teile.join('');
  if (ABSCHLUESSE.has(kurz) || /^[mb]\.a\.$/i.test(wort)) return true;
  if (nachTitel && /^[he]\.h?c?\.?$/i.test(wort) && kurz.length === 2) return true; // „h.c.“, „E.h.“
  if (teile.length === 0 || !teile.every((t) => TITEL.has(t) || TITEL_TEILE.has(t))) return false;
  if (!teile.some((t) => TITEL.has(t))) return nachTitel && wort.includes('.');
  return /[.-]/.test(wort) || teile[0] === 'dr' || teile[0] === 'prof';
}

/** Nimmt die Titel am Anfang der Wortliste heraus. */
function titelVorn(worte: string[]): string[] {
  const titel: string[] = [];
  while (worte.length > 0 && istTitel(worte[0], titel.length > 0)) titel.push(worte.shift()!);
  return titel;
}

/** Nimmt die Titel am Ende der Wortliste heraus („Lea Roth M.Sc.“). */
function titelHinten(worte: string[]): string[] {
  const titel: string[] = [];
  while (worte.length > 0 && istTitel(worte[worte.length - 1])) titel.unshift(worte.pop()!);
  return titel;
}

/** Schreibweisen mit Leerzeichen im Titel: „M. Sc.“, „h. c.“, „Dr.Sabine“. */
const titelOrdnen = (text: string) =>
  text
    .replace(/(^|[\s,])([mb])\.?\s(sc|eng)\b/gi, '$1$2.$3')
    .replace(/(^|[\s.])h\.\s?c\./gi, '$1 h.c.')
    .replace(/(^|[\s,])((?:dr|prof)\.)(?=(\p{L}+)(?:\s|$))/giu, (ganz: string, davor: string, titel: string, wort: string) =>
      TITEL.has(wort.toLowerCase()) || TITEL_TEILE.has(wort.toLowerCase()) ? ganz : `${davor}${titel} `,
    )
    .replace(/\s+/g, ' ')
    .trim();

const istZusatz = (wort: string) => ZUSAETZE.has(wort) || ZUSAETZE_GROSS.has(wort.toLowerCase());

/** Kein Name: eine Firma oder Stelle, ein Satz, ein Kürzel hinter dem Namen („Sabine Klein KIB“) oder ein Zeichen, das kein Name führt. */
function keinName(worte: string[]): boolean {
  const gemischt = worte.some((w) => /\p{Ll}/u.test(w) && !ZUSAETZE.has(w));
  return worte.some((w) => {
    const klein = w.toLowerCase();
    if (!NAMENSWORT.test(w) || klein === 'n.n.') return true;
    if (FIRMA_KURZ.has(w) || klein.split('-').some((t) => KEINE_PERSON.has(t)) || KEINE_PERSON_ENDUNG.test(klein)) return true;
    if (BEGINNT_KLEIN.test(w) && !ZUSAETZE.has(w) && !KLEINER_VORSATZ.test(w)) return true;
    return gemischt && w.length <= 3 && NUR_GROSS.test(w) && !istZusatz(w);
  });
}

/**
 * Trennt einen vollen Namen in Anrede, Vor- und Nachname – oder lässt ihn ganz
 * im Nachnamen (`getrennt: false`), wenn er nicht sicher zu trennen ist.
 * `nurKomma`: nur „Nachname, Vorname“ trennen – die Spalte heißt ausdrücklich
 * „Nachname“, zwei Wörter sind dort womöglich ein Doppelname.
 */
export function nameTrennen(text: string, nurKomma = false): PersonenName & { getrennt: boolean } {
  const ganz: PersonenName & { getrennt: boolean } = { anrede: '', vorname: '', nachname: text.trim(), getrennt: false };
  // Mehrere Zeilen in einer Zelle sind meist mehrere Personen
  if (/[\r\n]/.test(text.trim()) || (nurKomma && !text.includes(','))) return ganz;

  const anreden: string[] = [];
  const ohneAnrede = (t: string) => {
    const treffer = ANREDE.exec(`${t} `);
    if (!treffer || !t.slice(treffer[0].length)) return t;
    anreden.push(/^f/i.test(t) ? 'Frau' : 'Herr');
    return t.slice(treffer[0].length);
  };
  const teile = titelOrdnen(text)
    .split(',')
    .map((t) => ohneAnrede(t.trim()))
    .filter(Boolean);
  // „Klein, Frau“ – hinter dem Komma nur die Anrede
  const nurAnrede = teile.slice(1).findIndex((t) => NUR_ANREDE.test(t)) + 1;
  if (nurAnrede > 0) anreden.push(/^f/i.test(teile.splice(nurAnrede, 1)[0]) ? 'Frau' : 'Herr');

  const vorn = inWorte(teile[0] ?? '');
  const titel = titelVorn(vorn);
  // „Dr. Kern, Dr. Lenz“ – ein Titel vor jedem Namen: zwei Personen
  let jeTitel = titel.length > 0;
  titel.push(...titelHinten(vorn));
  const hinterKomma: string[][] = [];
  for (const teil of teile.slice(1)) {
    const worte = inWorte(teil);
    const davor = titelVorn(worte);
    titel.push(...davor);
    titel.push(...titelHinten(worte));
    if (worte.length === 0) continue;
    hinterKomma.push(worte);
    jeTitel &&= davor.length > 0;
  }
  if (vorn.length === 0 || vorn.length > 5 || hinterKomma.length > 1) return ganz;
  const alle = [...vorn, ...hinterKomma.flat()];
  if (keinName(alle)) return ganz;
  // Zwei Personen in einer Zelle: „Herr Kern, Frau Lenz“, „Herr Kern Frau Lenz“
  if (anreden.length > 1 || alle.some((w) => NUR_ANREDE.test(w)) || (jeTitel && hinterKomma.length > 0)) return ganz;
  const anrede = anreden[0] ?? '';
  const fertig = (vorname: string[], nachname: string[]) => ({
    anrede,
    vorname: [...titel, ...vorname].join(' '),
    nachname: nachname.join(' '),
    getrennt: true,
  });

  if (hinterKomma.length === 1) {
    // „Nachname, Vorname“ – vor dem Komma genau ein Name mit seinen Zusätzen, sonst ist es etwas anderes
    const [vorname] = hinterKomma;
    const nachname = [...vorn];
    if (!vorn.slice(0, -1).every((w) => ZUSAETZE.has(w.toLowerCase()))) return ganz;
    // „Heide, Anna von der“ – der Zusatz gehört zum Nachnamen
    while (vorname.length > 1 && ZUSAETZE.has(vorname[vorname.length - 1])) nachname.unshift(vorname.pop()!);
    if (vorname.length > 3 || vorname.some((w) => ZUSAETZE.has(w))) return ganz;
    return fertig(vorname, nachname);
  }
  // Endet der Name auf einen Zusatz, fehlt etwas
  if (ZUSAETZE.has(vorn[vorn.length - 1])) return ganz;
  // Ein Wort oder „von der Heide“: nur Anrede und Titel gehören nicht zum Nachnamen
  if (vorn.length === 1 || ZUSAETZE.has(vorn[0])) return anrede || titel.length > 0 ? fertig([], vorn) : ganz;
  if (NUR_GROSS.test(vorn[0]) && !vorn.slice(1).some((w) => NUR_GROSS.test(w))) return fertig(vorn.slice(1), [vorn[0]]);
  const zusatz = vorn.findIndex((w, i) => i > 0 && i < vorn.length - 1 && istZusatz(w));
  const ab = zusatz > 0 ? zusatz : vorn.length - 1;
  return fertig(vorn.slice(0, ab), vorn.slice(ab));
}

const knapp = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

/** Ohne Anrede und Titel – nur, was die Person benennt. */
function ohneTitel(text: string): string {
  let titel = false;
  return inWorte(titelOrdnen(text).replace(ANREDE, ''))
    .filter((wort) => !(titel = istTitel(wort, titel)))
    .join(' ');
}

/**
 * Steht der volle Name im Nachnamen, seine Teile – sonst `null`: „– | Berger,
 * Thomas“ oder „Sabine | Dr. Sabine Klein“, wie es frühere Importe hinterließen.
 */
function ganzImNachnamen(vorname: string, nachname: string): PersonenName | null {
  const { getrennt, ...teile } = nameTrennen(nachname);
  if (!getrennt) return null;
  return !vorname.trim() || knapp(ohneTitel(vorname)) === knapp(ohneTitel(teile.vorname)) ? teile : null;
}

/**
 * Schlüssel zum Vergleich zweier Namen: ohne Groß-/Kleinschreibung, Anrede und
 * Titel; ein Name, der ganz im Nachnamen steht, zählt wie getrennt. „Dr. Sabine |
 * Klein“, „Sabine | Klein“ und „– | Klein, Sabine“ sind dieselbe Person.
 */
export function namenSchluessel(vorname: string, nachname: string): string {
  const p = ganzImNachnamen(vorname, nachname) ?? { vorname, nachname };
  return knapp(ohneTitel(`${p.vorname} ${p.nachname}`)) || knapp(`${vorname} ${nachname}`);
}

/** Nennt der Name keinen Vornamen („Klein“, „Dr. | Klein“)? „– | Klein, Sabine“ nennt einen. */
export function ohneVorname(vorname: string, nachname: string): boolean {
  return !ohneTitel((ganzImNachnamen(vorname, nachname) ?? { vorname }).vorname);
}

/** „herr“ bzw. „frau“, auch aus „Hr.“ oder „Frau Dr.“; ohne Anrede oder anders gefasst leer. */
export function anredeArt(anrede: string): '' | 'herr' | 'frau' {
  const treffer = /^\s*(?:(herr|hr)|(frau|fr))/i.exec(anrede);
  return treffer ? (treffer[1] ? 'herr' : 'frau') : '';
}

/** „Herr Klein“ und „Frau Klein“ sind zwei Personen. Fehlt eine Anrede oder ist sie anders gefasst, widerspricht nichts. */
export function anredeWiderspricht(a: string, b: string): boolean {
  return anredeArt(a) !== '' && anredeArt(b) !== '' && anredeArt(a) !== anredeArt(b);
}

/** „S.“, „Hans P.“ und „Hans“ kürzen „Sabine“ bzw. „Hans Peter“ ab. */
function kuerztAb(kurz: string, lang: string): boolean {
  const worte = (text: string) => knapp(text).split(/[\s.-]+/).filter(Boolean);
  const voll = worte(lang);
  const teile = worte(kurz);
  return teile.length <= voll.length && teile.every((t, i) => t === voll[i] || (t.length === 1 && voll[i].startsWith(t)));
}

/**
 * Nennt die Liste eine Person nur mit ihrem Nachnamen – auch mit Titel oder
 * abgekürztem Vornamen? Verglichen wird der ganze Name der Zeile vom Ende her:
 * „Müller Lüdenscheidt“ ist für sich nicht als Doppelname zu erkennen und kommt
 * getrennt an, bei der bekannten Eva Müller Lüdenscheidt ist es klar.
 */
function nurNachname(bisher: PersonenName, zeile: PersonenName): boolean {
  const worte = (text: string) => inWorte(knapp(ohneTitel(text)));
  const name = worte(`${zeile.vorname} ${zeile.nachname}`);
  const nachname = worte(bisher.nachname);
  const davor = name.length - nachname.length;
  if (davor < 0 || nachname.some((w, i) => w !== name[davor + i])) return false;
  return kuerztAb(name.slice(0, davor).join(' '), ohneTitel(bisher.vorname));
}

/** Hinweis der Vorschau, wenn eine vorhandene Person danach anders heißt – sonst leer. */
export function nameAendertSich(
  bisher: Pick<PersonenName, 'vorname' | 'nachname'>,
  neu: Pick<PersonenName, 'vorname' | 'nachname'>,
): string {
  const voll = (p: Pick<PersonenName, 'vorname' | 'nachname'>) => `${p.vorname} ${p.nachname}`.replace(/\s+/g, ' ').trim();
  return knapp(voll(bisher)) === knapp(voll(neu)) ? '' : `Name ändert sich: ${voll(bisher)} → ${voll(neu)}`;
}

/**
 * Wie eine bekannte Person heißt, wenn die Liste sie mit dem getrennten Namen
 * `zeile` nennt. Sie behält Anrede, Vor- und Nachnamen, solange es derselbe Name
 * ist – auch wenn die Liste ihn mit Titel, abgekürzt oder nur mit dem Nachnamen
 * nennt oder dort etwas steht, das sich nicht trennen lässt. Heißt sie wirklich
 * anders, gilt der Name der Liste, und `hinweis` sagt es; ebenso, wenn ihr voller
 * Name bisher ganz im Nachnamen stand und jetzt getrennt wird.
 */
export function nameAbgleichen(
  bisher: PersonenName,
  zeile: PersonenName & { getrennt: boolean },
): PersonenName & { hinweis: string } {
  const bleibt = {
    anrede: bisher.anrede || zeile.anrede,
    vorname: bisher.vorname,
    nachname: bisher.nachname,
    hinweis: '',
  };
  const rufname = ohneTitel(zeile.vorname);
  const schluessel = namenSchluessel(bisher.vorname, bisher.nachname);
  if (namenSchluessel(zeile.vorname, zeile.nachname) === schluessel) {
    const ganz = zeile.getrennt ? ganzImNachnamen(bisher.vorname, bisher.nachname) : null;
    if (!ganz) return bleibt;
    return {
      ...ganz,
      anrede: bleibt.anrede || ganz.anrede,
      hinweis: 'Name stand bisher ganz im Feld „Nachname“ – er wird jetzt getrennt',
    };
  }
  // „Klein Sabine“ ohne Komma: Bei der bekannten Sabine Klein ist klar, was der Nachname ist
  if (zeile.vorname && namenSchluessel(zeile.nachname, zeile.vorname) === schluessel) return bleibt;
  if (nurNachname(bisher, zeile)) return bleibt;
  const worte = inWorte(zeile.nachname);
  if (!zeile.getrennt && bisher.vorname.trim() && (worte.length > 1 || keinName(worte))) {
    return {
      ...bleibt,
      hinweis: `Name bleibt „${bisher.vorname} ${bisher.nachname}“ – „${worte.join(' ')}“ lässt sich nicht sicher trennen`,
    };
  }
  const neu = {
    anrede: zeile.anrede || bisher.anrede,
    vorname: rufname ? zeile.vorname : bisher.vorname || zeile.vorname,
    nachname: zeile.nachname,
  };
  return { ...neu, hinweis: nameAendertSich(bisher, neu) };
}
