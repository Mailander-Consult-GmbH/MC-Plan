/**
 * Hinweise zu einem Soll von Hand, bevor es gespeichert wird – in „Soll
 * vorgeben“ der Fristenliste (pages/Fristen.tsx) und bei „Soll-Termin manuell
 * vorgeben“ in „Schritt anpassen“ (pages/projekt/PlanlaufDetail.tsx): der
 * ausgeschriebene Wochentag neben dem Datumsfeld (`SollWochentag`) und, wo der
 * Termin auffällt, ein Hinweis (`SollHinweise`) – er liegt vor heute, mehr als
 * ein Jahr in der Zukunft, vor dem Eingang des Schritts oder auf keinem
 * Arbeitstag des Projekts.
 *
 * Nur Auskunft: Was auffällt, sagt `sollAuffaelligkeit` (domain/zaehlweise.ts);
 * die Fristenrechnung bleibt, und gespeichert wird wie bisher. Solange der
 * Browser beim Tippen ein Jahr mit führenden Nullen meldet („0202“), gilt der
 * Termin als noch nicht fertig eingegeben (`jahrPlausibel`) – dann steht nichts
 * da, und die Dialoge speichern ihn nicht.
 */
import { formatDate, istWochenende, parseISO, today } from '../../../shared/dates';
import { Callout } from '../../../shared/ui';
import { sollAuffaelligkeit, tageText, type SollAuffaelligkeit, type Zeitrahmen } from '../domain/zaehlweise';
import type { ISODate } from '../domain/types';

/** Ein Schritt, für den ein Soll von Hand geprüft wird. */
export interface SollSchritt {
  /** Fester Eingang des Schritts (`eingangIst`) – leer, solange er nicht ansteht. */
  eingang: ISODate | null;
  /** Zählweise seines Projekts (`zeitrahmen`); Schritte eines Projekts teilen sich dasselbe Objekt. */
  rahmen: Zeitrahmen;
  /** Steht der Schritt an, kommt er erst noch, oder ist er erledigt bzw. übersprungen? */
  stand: 'anstehend' | 'kuenftig' | 'erledigt';
}

/** Was die Dialoge aus den Hinweisen brauchen. */
export interface SollHinweisTexte {
  /** Der Termin liegt vor heute und trifft offene Schritte – „Soll vorgeben“ lässt das bestätigen. */
  vorHeute: boolean;
  /** Die Hinweise, je einer ein Satz; leer, wenn nichts auffällt. */
  texte: string[];
}

/**
 * Ein vollständiges Datum mit glaubhaftem Jahr? Gefragt für ein Soll von Hand und
 * für Ist und Freigabedatum – beim Erledigen (ErledigenDialog, SammelErledigen, Feld
 * „Ist“ am Schritt) und in „Schritt anpassen“ (PlanlaufDetail). Ein
 * Jahr vor 1900 ist kein Termin: Der Browser meldet es, während das
 * Jahr eines Datumsfelds getippt wird („0002“, „0020“, „0202“ auf dem Weg zu
 * „2027“) oder wenn eine Ziffer fehlt – ebenso wenig eines mit mehr als vier
 * Stellen. Bis dahin zeigen die Dialoge weder Wochentag noch Hinweis – sie
 * sprängen sonst bei jeder Ziffer.
 */
export function jahrPlausibel(datum: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(datum) && datum >= '1900-01-01';
}

const WOCHENTAG_FORMAT = new Intl.DateTimeFormat('de-DE', { weekday: 'long' });

/** Ausgeschriebener Wochentag eines Datums: „Freitag“ (leer bei ungültigem Datum). */
function wochentagLang(datum: ISODate): string {
  const d = parseISO(datum);
  return d ? WOCHENTAG_FORMAT.format(d) : '';
}

/** „der Schritt ist“, „beide Schritte sind“, „alle 5 Schritte sind“, „2 von 5 Schritten sind“. */
function schritteSind(k: number, n: number): string {
  if (n === 1) return 'der Schritt ist';
  if (k < n) return `${k} von ${n} Schritten ${k === 1 ? 'ist' : 'sind'}`;
  return n === 2 ? 'beide Schritte sind' : `alle ${n} Schritte sind`;
}

/** „Bei 2 von 5 Schritten“, „Bei beiden Schritten“, „Bei allen 5 Schritten“ (für mehr als einen Schritt). */
function beiSchritten(k: number, n: number): string {
  if (k < n) return `Bei ${k} von ${n} Schritten`;
  return n === 2 ? 'Bei beiden Schritten' : `Bei allen ${n} Schritten`;
}

/**
 * Die Hinweise zum Termin `datum` als Soll von Hand der Schritte `schritte` –
 * ohne Termin, mit unfertigem Jahr oder ohne Auffälligkeit keine.
 */
export function sollHinweise(datum: string, schritte: SollSchritt[], heute: ISODate = today()): SollHinweisTexte {
  const n = schritte.length;
  if (!datum || !jahrPlausibel(datum) || n === 0) return { vorHeute: false, texte: [] };

  // Je Projekt und Eingang einmal fragen – in einer großen Auswahl teilen sich viele Schritte beides
  const gemerkt = new Map<Zeitrahmen, Map<string, SollAuffaelligkeit>>();
  const auffaellig = (s: SollSchritt): SollAuffaelligkeit => {
    const jeEingang = gemerkt.get(s.rahmen) ?? new Map<string, SollAuffaelligkeit>();
    gemerkt.set(s.rahmen, jeEingang);
    const schluessel = s.eingang ?? '';
    const a = jeEingang.get(schluessel) ?? sollAuffaelligkeit(datum, s.eingang, s.rahmen, heute);
    jeEingang.set(schluessel, a);
    return a;
  };
  const alle = schritte.map((s) => ({ s, a: auffaellig(s) }));
  const texte: string[] = [];

  // 1. Vor heute – an einem erledigten Schritt ist das der Normalfall (Nachtragen), dort kein Hinweis
  const anstehend = alle.filter((x) => x.s.stand === 'anstehend' && x.a.vorHeute);
  const kuenftig = alle.filter((x) => x.s.stand === 'kuenftig' && x.a.vorHeute);
  if (anstehend.length > 0) {
    const verzug = anstehend.map((x) => x.a.verzug);
    const hoechster = Math.max(...verzug);
    // Liegt zwischen Termin und heute kein Arbeitstag, nennt auch die Liste keine Zahl („überfällig seit …“)
    const wieLange = hoechster === 0 ? '' : `${Math.min(...verzug) === hoechster ? '' : 'bis zu '}${tageText(hoechster)} `;
    texte.push(
      `Der Termin liegt in der Vergangenheit – ${schritteSind(anstehend.length, n)} damit sofort ${wieLange}überfällig.`,
    );
  } else if (kuenftig.length > 0) {
    texte.push(
      n === 1
        ? 'Der Termin liegt in der Vergangenheit – der Schritt ist damit überfällig, sobald er ansteht.'
        : `Der Termin liegt in der Vergangenheit – ${schritteSind(kuenftig.length, n)} damit überfällig, sobald sie anstehen.`,
    );
  }

  // 2. Weit in der Zukunft – für jeden Schritt gleich, auch für einen erledigten: Dort ist es ebenso ein Tippfehler
  if (alle[0].a.weitVoraus) {
    texte.push('Der Termin liegt mehr als ein Jahr in der Zukunft – bitte das Jahr prüfen.');
  }

  // 3. Vor dem Eingang
  const vorEingang = alle.filter((x) => x.a.vorEingang);
  if (vorEingang.length > 0) {
    texte.push(
      n === 1
        ? `Der Termin liegt vor dem Eingang des Schritts (${formatDate(vorEingang[0].s.eingang)}).`
        : `${beiSchritten(vorEingang.length, n)} liegt der Termin vor dem Eingang.`,
    );
  }

  // 4. Kein Arbeitstag: Wochenende (für alle) oder freier Tag des Projekts (je Projekt verschieden)
  const frei = alle.filter((x) => x.a.keinArbeitstag);
  if (istWochenende(datum)) {
    texte.push(`Der Termin fällt auf einen ${wochentagLang(datum)} – kein Arbeitstag.`);
  } else if (frei.length > 0) {
    texte.push(
      frei.length === n
        ? 'Der Termin fällt auf einen freien Tag des Projekts – kein Arbeitstag.'
        : `${beiSchritten(frei.length, n)} fällt der Termin auf einen freien Tag des Projekts – kein Arbeitstag.`,
    );
  }

  return { vorHeute: anstehend.length + kuenftig.length > 0, texte };
}

/**
 * Dieselben Hinweise beim Verschieben um Arbeitstage („Soll vorgeben“), wo jeder
 * Schritt seinen eigenen neuen Termin `neu` hat – gefragt je Schritt, gesagt für
 * alle zusammen. Kein Arbeitstag kann hier nicht vorkommen: Gezählt wird bis zu
 * einem Arbeitstag des Projekts.
 */
export function verschiebeHinweise(schritte: (SollSchritt & { neu: ISODate })[], heute: ISODate = today()): SollHinweisTexte {
  const n = schritte.length;
  const alle = schritte.map((s) => ({ s, a: sollAuffaelligkeit(s.neu, s.eingang, s.rahmen, heute) }));
  const texte: string[] = [];

  const vorHeute = alle.filter((x) => x.a.vorHeute);
  if (vorHeute.length > 0) {
    const verzug = vorHeute.map((x) => x.a.verzug);
    const hoechster = Math.max(...verzug);
    // Liegt zwischen Termin und heute kein Arbeitstag, nennt auch die Liste keine Zahl („überfällig seit …“)
    const wieLange = hoechster === 0 ? '' : `${Math.min(...verzug) === hoechster ? '' : 'bis zu '}${tageText(hoechster)} `;
    texte.push(
      n === 1
        ? `Der neue Termin liegt in der Vergangenheit – der Schritt ist damit ${wieLange}überfällig.`
        : `${beiSchritten(vorHeute.length, n)} liegt der neue Termin in der Vergangenheit – ${
            vorHeute.length === 1 ? 'er ist' : 'sie sind'
          } damit ${wieLange}überfällig.`,
    );
  }

  const weitVoraus = alle.filter((x) => x.a.weitVoraus);
  if (weitVoraus.length > 0) {
    texte.push(
      `${n === 1 ? 'Der neue Termin liegt' : `${beiSchritten(weitVoraus.length, n)} liegt der neue Termin`} mehr als ein Jahr in der Zukunft – bitte die Zahl der Arbeitstage prüfen.`,
    );
  }

  const vorEingang = alle.filter((x) => x.a.vorEingang);
  if (vorEingang.length > 0) {
    texte.push(
      n === 1
        ? `Der neue Termin liegt vor dem Eingang des Schritts (${formatDate(vorEingang[0].s.eingang)}).`
        : `${beiSchritten(vorEingang.length, n)} liegt der neue Termin vor dem Eingang.`,
    );
  }

  return { vorHeute: vorHeute.length > 0, texte };
}

/** Neben dem Datumsfeld: der Termin mit ausgeschriebenem Wochentag, „Freitag, 15.01.2027“ – leer ohne fertigen Termin. */
export function SollWochentag({ datum }: { datum: string }) {
  const tag = datum && jahrPlausibel(datum) ? wochentagLang(datum) : '';
  return tag ? (
    <span className="small muted">
      {tag}, {formatDate(datum)}
    </span>
  ) : null;
}

/** Die Hinweise zum Termin als ein Kasten – nichts, wenn nichts auffällt. */
export function SollHinweise({ texte }: { texte: string[] }) {
  if (texte.length === 0) return null;
  return (
    <Callout ton="warn" icon="!" role="status">
      {texte.map((t) => (
        <div key={t}>{t}</div>
      ))}
    </Callout>
  );
}
