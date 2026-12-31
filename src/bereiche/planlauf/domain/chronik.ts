/**
 * Chronik der Planläufe eines Projekts – der Umfang „Chronik“ im Dialog
 * „Planläufe exportieren“ (pages/projekt/ExportDialog.tsx), etwa für den
 * Wochen- oder Monatsbericht: alles, was in einem Zeitraum in den Planläufen
 * des Projekts geschah, als Excel und PDF. Ohne Stand und Verzug, kein
 * Statusbericht.
 *
 * Quellen – nur vorhandene Einträge, keine eigenen Regeln:
 * * Erledigungen und Nacharbeit: jede Ausführung eines Schritts, der laufende
 *   Durchlauf wie frühere (`RunStep.historie`), die erledigt oder übersprungen
 *   wurde – am Tag ihres Ist. Mit einer Antwort, die in Nacharbeit führt
 *   (`Antwort.nacharbeit`, etwa „Nein“ oder „Nachreichung“), zählt sie als
 *   „Nachreichungen und Rücksprünge“, sonst als Erledigung. Person ist die
 *   beim Abschluss zuständige (Momentaufnahme).
 * * E-Mails und Mahnungen: die vorbereiteten E-Mails am Schritt
 *   (`RunStep.erinnerungen`) am Tag der Erfassung; eine Mahnung ist eine
 *   E-Mail mit dem Anlass „überfällig“. Person ist der Empfänger.
 * * Terminänderungen und Start/Ende von Planläufen: das Änderungsprotokoll
 *   (`run.protokoll`, Feld `art`; Einträge früherer Fassungen ohne `art` am
 *   Anfang ihres Textes erkannt, `TERMIN_TEXTE`/`PLANLAUF_TEXTE`) am Tag der
 *   Erfassung; Person ist, wer die Änderung vorgenommen hat.
 *
 * Alle Planläufe des Projekts zählen, auch abgeschlossene, abgebrochene und
 * ersetzte. Was ein neu gestarteter Lauf von seinem Vorgänger übernahm (gleicher
 * Eintrag, gleiche Art, gleicher Tag, gleicher Text, aus einem anderen Lauf),
 * steht nur einmal da; im selben Lauf zählt jedes Ereignis. Ebenso, was ein
 * Lauf mit dem Stand eines anderen Eintrags übernahm (`laufUebernehmen` – ein
 * herausgelöster bzw. einzeln weitergeführter Plan, wieder gebündelte Pläne):
 * Ereignisse vor der Übernahme stehen nur bei der Quelle, etwa beim
 * Verzeichnis – ein späteres Herauslösen ändert die Chronik eines vergangenen
 * Zeitraums nicht. Gibt es die Quelle nicht mehr (Verzeichnis gelöscht), steht
 * das Übernommene einmal beim ersten Plan.
 * Filter: Zeitraum (von–bis, einschließlich), Planpaket, Gewerk und Art.
 */
import { formatDate, parseISO, toISO, today, wochentag, type ISODate } from '../../../shared/dates';
import { html } from '../../../shared/print';
import { spalte, type Blatt, type Stil, type Zelle } from '../../../shared/xlsx';
import { istErledigt, massgeblicheAntwort } from './ablauf';
import { kontaktName, UEBERNAHME_VERMERK } from './engine';
import { blattMitFilter } from './export';
import {
  INDEX_LABEL,
  nachweisText,
  type AppData,
  type Antwort,
  type EmailAnlass,
  type ID,
  type PlanDocument,
  type PlanRun,
  type Project,
  type RunStep,
} from './types';

export type ChronikArt = 'erledigung' | 'nacharbeit' | 'email' | 'termin' | 'planlauf';

/** Die Arten in der Reihenfolge des Filters, mit Namen in der Mehrzahl. */
export const CHRONIK_ARTEN: { id: ChronikArt; label: string }[] = [
  { id: 'erledigung', label: 'Erledigungen' },
  { id: 'nacharbeit', label: 'Nachreichungen und Rücksprünge' },
  { id: 'email', label: 'E-Mails und Mahnungen' },
  { id: 'termin', label: 'Terminänderungen' },
  { id: 'planlauf', label: 'Start und Ende von Planläufen' },
];

/** Art in der Spalte „Art“ – kurz. */
const ART_KURZ: Record<ChronikArt, string> = {
  erledigung: 'Erledigt',
  nacharbeit: 'Nacharbeit',
  email: 'E-Mail',
  termin: 'Termin',
  planlauf: 'Planlauf',
};

/** Zeitraum der Chronik, beide Tage eingeschlossen. */
export interface ChronikZeitraum {
  von: ISODate;
  bis: ISODate;
}

/** Schnellwahl des Zeitraums. */
export type ChronikSchnellwahl = 'woche' | 'monat';

/**
 * Kalenderzeiträume für Wochen- und Monatsbericht: „Letzte Woche“ ist Montag bis
 * Sonntag der Vorwoche, „Letzter Monat“ der Vormonat vom 1. bis zum Letzten.
 */
export function chronikZeitraum(wahl: ChronikSchnellwahl, heute: ISODate = today()): ChronikZeitraum {
  const d = parseISO(heute);
  if (!d) return { von: heute, bis: heute };
  if (wahl === 'woche') {
    // Montag dieser Woche (getDay: 0 = Sonntag), davon eine Woche zurück
    const montag = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
    const von = new Date(montag.getFullYear(), montag.getMonth(), montag.getDate() - 7);
    const bis = new Date(montag.getFullYear(), montag.getMonth(), montag.getDate() - 1);
    return { von: toISO(von), bis: toISO(bis) };
  }
  const von = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const bis = new Date(d.getFullYear(), d.getMonth(), 0);
  return { von: toISO(von), bis: toISO(bis) };
}

/** Filter der Chronik; leere Werte filtern nicht. */
export interface ChronikFilter {
  /** Kennung eines Planpakets, `OHNE_PAKET` für Einträge ohne Planpaket, leer = alle. */
  paketId: string;
  gewerk: string;
  /** Gewählte Arten; leer = keine. */
  arten: ChronikArt[];
}

export const OHNE_PAKET = 'ohne';

export interface ChronikEreignis {
  /** Tag des Geschehens. */
  datum: ISODate;
  /** Reihenfolge am selben Tag (ISO-Zeitstempel, soweit bekannt). */
  zeitpunkt: string;
  art: ChronikArt;
  /** Nur E-Mails: eine Mahnung (Anlass „überfällig“). */
  mahnung: boolean;
  run: PlanRun;
  doc: PlanDocument | undefined;
  paket: PlanDocument | undefined;
  /** Index bzw. Ausgabe des Laufs. */
  index: string;
  schritt: string;
  text: string;
  person: string;
}

export interface Chronik {
  zeitraum: ChronikZeitraum;
  ereignisse: ChronikEreignis[];
  anzahl: Record<ChronikArt, number>;
  mahnungen: number;
}

/** Anfänge der Protokolltexte früherer Fassungen, die Termine verschieben (siehe domain/protokoll.ts). */
const TERMIN_TEXTE = [
  'Projekt: ',
  'Eingang Soll des Eintrags geändert',
  'Eingang von „',
  'Soll von „',
  'Angaben zum Soll von „',
  'Frist von „',
  'Basis neu festgelegt',
  'Start des Planlaufs geändert',
];
/** Anfänge der Protokolltexte früherer Fassungen zu Start und Ende eines Laufs. */
const PLANLAUF_TEXTE = [
  'Planlauf gestartet',
  'Planlauf abgeschlossen',
  'Planlauf läuft wieder',
  'Planlauf abgebrochen',
  'Planlauf beendet',
  'Planlauf ersetzt durch',
];

/** E-Mail in der Chronik nach ihrem Anlass. */
const EMAIL_ART: Record<EmailAnlass, string> = {
  erinnerung: 'Erinnerung',
  ueberfaellig: 'Mahnung',
  freigabe: 'E-Mail „Freigabe erteilt“',
  uebergabe: 'E-Mail zur Übergabe',
  allgemein: 'E-Mail',
};

/** Tag eines ISO-Zeitstempels in der Ortszeit (wie ihn die Oberfläche zeigt). */
function tagVon(zeitpunkt: string): ISODate {
  const d = new Date(zeitpunkt);
  return Number.isNaN(d.getTime()) ? zeitpunkt.slice(0, 10) : toISO(d);
}

/** Planpaket eines Eintrags – bei Plänen eines Verzeichnisses das Paket des Verzeichnisses. */
function paketVon(data: AppData, doc: PlanDocument | undefined): PlanDocument | undefined {
  if (!doc) return undefined;
  const eltern = doc.kind === 'plan' && doc.parentId ? data.documents.find((d) => d.id === doc.parentId) : undefined;
  const paketId = eltern ? eltern.paketId : doc.paketId;
  return paketId ? data.documents.find((d) => d.id === paketId && d.kind === 'paket') : undefined;
}

/** Ziel einer Antwort als Schrittname – „weiter mit …“ bei Nacharbeit. */
function zielName(run: PlanRun, antwort: Pick<Antwort, 'ziel'> | undefined): string {
  const ziel = antwort?.ziel;
  return ziel && ziel !== 'ende' ? (run.steps.find((s) => s.id === ziel)?.name ?? '') : '';
}

/** Text einer Ausführung: „„X“ erledigt, 2. Durchlauf – Antwort „Ja“, Freigabe-Nr. 4711 vom 20.11.2026“. */
function ausfuehrungText(
  s: RunStep,
  a: {
    name: string;
    status: string;
    durchlauf: number;
    antwort: string | null;
    nachweisNummer: string | null;
    freigabeDatum?: ISODate;
  },
  nacharbeit: boolean,
  weiter: string,
): string {
  const kopf = `„${a.name}“ ${a.status === 'uebersprungen' ? 'übersprungen' : 'erledigt'}${a.durchlauf > 1 ? `, ${a.durchlauf}. Durchlauf` : ''}`;
  const teile = [
    a.antwort ? `Antwort „${a.antwort}“${nacharbeit ? ' führt zu Nacharbeit' : ''}` : '',
    nacharbeit && weiter ? `weiter mit „${weiter}“` : '',
    nachweisText(s.nachweis, a.nachweisNummer, a.freigabeDatum),
  ].filter(Boolean);
  return teile.length > 0 ? `${kopf} – ${teile.join(', ')}` : kopf;
}

/**
 * Ein Ereignis eines Laufs; `erfasst`: wann es vermerkt wurde (ISO-Zeitstempel,
 * soweit bekannt). Frühere Durchläufe führen keinen Zeitpunkt des Abschlusses –
 * dort gilt der Tag des Ist (der Zeitpunkt ihres Endes kann nach einer Übernahme
 * liegen, wenn der übernommene Schritt erst danach zurückgesprungen ist).
 */
type LaufEreignis = Omit<ChronikEreignis, 'run' | 'doc' | 'paket' | 'index'> & { erfasst: string };

/** Ereignisse eines Laufs (ohne Zeitraum und Filter). */
function ereignisseDesLaufs(data: AppData, run: PlanRun): LaufEreignis[] {
  const liste: LaufEreignis[] = [];
  for (const s of run.steps) {
    // Frühere Durchläufe
    for (const h of s.historie ?? []) {
      if ((h.status !== 'erledigt' && h.status !== 'uebersprungen') || !h.ist) continue;
      const nacharbeit = h.status === 'erledigt' && h.antwortNacharbeit;
      const antwort = s.antworten.find((x) => x.text === h.antwort);
      liste.push({
        datum: h.ist,
        zeitpunkt: h.ist,
        erfasst: h.ist,
        art: nacharbeit ? 'nacharbeit' : 'erledigung',
        mahnung: false,
        schritt: h.name,
        text: ausfuehrungText(s, h, nacharbeit, zielName(run, antwort)),
        person: h.kontaktName,
      });
    }
    // Der laufende Durchlauf
    if (istErledigt(s) && s.istDatum) {
      const antwort = s.typ === 'entscheidung' ? massgeblicheAntwort(s) : undefined;
      const nacharbeit = s.status === 'erledigt' && Boolean(antwort?.nacharbeit);
      liste.push({
        datum: s.istDatum,
        zeitpunkt: s.abschlussInfo?.zeitpunkt ?? s.istDatum,
        erfasst: s.abschlussInfo?.zeitpunkt ?? s.istDatum,
        art: nacharbeit ? 'nacharbeit' : 'erledigung',
        mahnung: false,
        schritt: s.name,
        text: ausfuehrungText(
          s,
          {
            name: s.name,
            status: s.status,
            durchlauf: s.durchlauf ?? 1,
            antwort: antwort?.text ?? null,
            nachweisNummer: s.nachweisNummer,
            freigabeDatum: s.freigabeDatum,
          },
          nacharbeit,
          zielName(run, antwort),
        ),
        person: s.abschlussInfo?.kontaktName ?? kontaktName(data.contacts.find((c) => c.id === s.contactId)),
      });
    }
    // Vorbereitete E-Mails
    for (const e of s.erinnerungen ?? []) {
      const art = EMAIL_ART[e.anlass ?? 'allgemein'];
      liste.push({
        datum: tagVon(e.zeitpunkt),
        zeitpunkt: e.zeitpunkt,
        erfasst: e.zeitpunkt,
        art: 'email',
        mahnung: e.anlass === 'ueberfaellig',
        schritt: s.name,
        text: `${art} zu „${s.name}“${e.betreff.trim() ? ` – Betreff „${e.betreff.trim()}“` : ''}`,
        person: e.kontaktName || e.an,
      });
    }
  }
  // Terminänderungen und Start/Ende aus dem Änderungsprotokoll
  for (const p of run.protokoll ?? []) {
    const art =
      p.art ??
      (TERMIN_TEXTE.some((t) => p.text.startsWith(t))
        ? 'termin'
        : PLANLAUF_TEXTE.some((t) => p.text.startsWith(t))
          ? 'planlauf'
          : null);
    if (!art) continue;
    liste.push({
      datum: tagVon(p.zeitpunkt),
      zeitpunkt: p.zeitpunkt,
      erfasst: p.zeitpunkt,
      art,
      mahnung: false,
      schritt: p.stepId ? (run.steps.find((s) => s.id === p.stepId)?.name ?? '') : '',
      text: p.text,
      person: p.bearbeiter,
    });
  }
  return liste;
}

/**
 * Zeitpunkt, zu dem ein Lauf den Stand eines anderen Eintrags übernahm (der
 * letzte Vermerk von `laufUebernehmen`) – Ereignisse bis dahin sind übernommen.
 */
function uebernommenAm(run: PlanRun): string | null {
  let am: string | null = null;
  for (const p of run.protokoll ?? []) if (!p.art && p.text.startsWith(UEBERNAHME_VERMERK) && (!am || p.zeitpunkt > am)) am = p.zeitpunkt;
  return am;
}

/** Die Chronik eines Projekts im Zeitraum, gefiltert; älteste Ereignisse zuerst. */
export function chronikBilden(data: AppData, project: Project, zeitraum: ChronikZeitraum, filter: ChronikFilter): Chronik {
  const anzahl: Record<ChronikArt, number> = { erledigung: 0, nacharbeit: 0, email: 0, termin: 0, planlauf: 0 };
  const ereignisse: ChronikEreignis[] = [];
  const gesehen = new Map<string, ID>();
  const gewerk = filter.gewerk.trim().toLowerCase();
  // Ereignisse aller Läufe des Projekts; übernommen ist, was bis zur Übernahme des Laufs vermerkt wurde
  const laeufe = data.runs
    .filter((run) => run.projectId === project.id)
    .map((run) => {
      const am = uebernommenAm(run);
      return { run, liste: ereignisseDesLaufs(data, run).map((e) => ({ e, uebernommen: am !== null && e.erfasst <= am })) };
    });
  // Dasselbe Ereignis unabhängig vom Eintrag: Übernommenes steht bei seiner Quelle (ohne Filter gesucht), sonst einmal
  const ohneEintrag = (e: LaufEreignis) => [e.art, e.datum, e.schritt, e.text, e.person].join('\u0000');
  const quellen = new Set(laeufe.flatMap(({ liste }) => liste.filter((x) => !x.uebernommen).map((x) => ohneEintrag(x.e))));
  const gezeigt = new Map<string, ID>();
  for (const { run, liste } of laeufe) {
    const doc = data.documents.find((d) => d.id === run.documentId);
    const paket = paketVon(data, doc);
    if (filter.paketId === OHNE_PAKET ? paket : filter.paketId && paket?.id !== filter.paketId) continue;
    if (gewerk && (doc?.gewerk ?? '').trim().toLowerCase() !== gewerk) continue;
    for (const { e: ereignis, uebernommen } of liste) {
      const { erfasst: _erfasst, ...e } = ereignis;
      if (e.datum < zeitraum.von || e.datum > zeitraum.bis || !filter.arten.includes(e.art)) continue;
      if (uebernommen) {
        const k = ohneEintrag(ereignis);
        const zuerst = gezeigt.get(k);
        if (quellen.has(k) || (zuerst !== undefined && zuerst !== run.id)) continue;
        gezeigt.set(k, run.id);
      }
      // Gleiches aus einem anderen Lauf desselben Eintrags (vom Vorgänger übernommen) nur einmal – im selben Lauf zählt jedes Ereignis
      const schluessel = [run.documentId, e.art, e.datum, e.schritt, e.text, e.person].join('\u0000');
      const erster = gesehen.get(schluessel);
      if (erster !== undefined && erster !== run.id) continue;
      if (erster === undefined) gesehen.set(schluessel, run.id);
      ereignisse.push({ ...e, run, doc, paket, index: run.index || doc?.index || '' });
      anzahl[e.art]++;
    }
  }
  ereignisse.sort(
    (a, b) =>
      a.datum.localeCompare(b.datum) ||
      a.zeitpunkt.localeCompare(b.zeitpunkt) ||
      (a.doc?.nummer ?? '').localeCompare(b.doc?.nummer ?? '', 'de', { numeric: true }),
  );
  return { zeitraum, ereignisse, anzahl, mahnungen: ereignisse.filter((e) => e.mahnung).length };
}

/** „12 Erledigungen, 2 Nachreichungen/Rücksprünge, 6 E-Mails (davon 3 Mahnungen), 4 Terminänderungen“. */
export function chronikSumme(c: Chronik): string {
  const n = (zahl: number, eins: string, mehr: string) => `${zahl} ${zahl === 1 ? eins : mehr}`;
  const teile = [
    c.anzahl.erledigung ? n(c.anzahl.erledigung, 'Erledigung', 'Erledigungen') : '',
    c.anzahl.nacharbeit ? n(c.anzahl.nacharbeit, 'Nachreichung/Rücksprung', 'Nachreichungen/Rücksprünge') : '',
    c.anzahl.email
      ? `${n(c.anzahl.email, 'E-Mail', 'E-Mails')}${c.mahnungen ? ` (davon ${n(c.mahnungen, 'Mahnung', 'Mahnungen')})` : ''}`
      : '',
    c.anzahl.termin ? n(c.anzahl.termin, 'Terminänderung', 'Terminänderungen') : '',
    c.anzahl.planlauf ? `${c.anzahl.planlauf}× Start bzw. Ende eines Planlaufs` : '',
  ].filter(Boolean);
  return teile.length > 0 ? teile.join(', ') : 'Nichts geschehen';
}

/** Zeitraum in Worten: „02.12.2026 bis 08.12.2026“. */
export function zeitraumText(z: ChronikZeitraum): string {
  return `${formatDate(z.von)} bis ${formatDate(z.bis)}`;
}

/** Die gesetzten Filter in Worten – leer ohne Filter. */
function filterText(data: AppData, filter: ChronikFilter): string {
  const paket =
    filter.paketId === OHNE_PAKET
      ? 'ohne Planpaket'
      : filter.paketId
        ? `Planpaket ${data.documents.find((d) => d.id === filter.paketId)?.titel ?? ''}`
        : '';
  const arten =
    filter.arten.length === CHRONIK_ARTEN.length
      ? ''
      : CHRONIK_ARTEN.filter((a) => filter.arten.includes(a.id))
          .map((a) => a.label)
          .join(', ');
  return [paket, filter.gewerk ? `Gewerk ${filter.gewerk}` : '', arten].filter(Boolean).join(' · ');
}

/** Bezeichnung des Eintrags: Nummer, Index bzw. Ausgabe und Titel. */
function eintragText(e: ChronikEreignis): string {
  const nr = [e.doc?.nummer, e.index ? `${INDEX_LABEL[e.doc?.kind ?? 'plan']} ${e.index}` : ''].filter(Boolean).join(' · ');
  return [nr, e.doc?.titel ?? e.run.name].filter(Boolean).join(' – ');
}

/* ------------------------------ Excel ----------------------------- */

const EXCEL = {
  titel: { fett: true, groesse: 14, farbe: '24456E' },
  stand: { kursiv: true, groesse: 10 },
  kopf: { fett: true, farbe: 'FFFFFF', fuellung: '24456E', rahmen: true, zentriert: true },
  zeile: { rahmen: true },
  text: { rahmen: true, umbruch: true },
} satisfies Record<string, Stil>;

const KOPF = ['Datum', 'Art', 'Planpaket', 'Plancode', 'Index/Ausgabe', 'Titel', 'Gewerk', 'Schritt', 'Was geschah', 'Person'];

/**
 * Chronik als Excel-Blatt: in A1 das Projekt, in A2 Zeitraum und Stand, in A3
 * die Summen (und gesetzte Filter), darunter je Ereignis eine Zeile – das
 * Datum als echtes Excel-Datum.
 */
export function chronikBlatt(data: AppData, project: Project, chronik: Chronik, filter: ChronikFilter): Blatt {
  const letzte = spalte(KOPF.length - 1);
  const filterAngabe = filterText(data, filter);
  const zelle = (wert: string | null | undefined, stil: Stil = EXCEL.zeile, datum = false): Zelle => ({ wert, stil, datum });
  return {
    name: 'Chronik',
    zeilen: [
      [{ wert: `Projekt: ${[project.nummer.trim(), project.name.trim()].filter(Boolean).join(' · ')}`, stil: EXCEL.titel }],
      [{ wert: `Chronik vom ${zeitraumText(chronik.zeitraum)} · Stand: ${formatDate(today())}`, stil: EXCEL.stand }],
      [{ wert: `${chronikSumme(chronik)}${filterAngabe ? ` · ${filterAngabe}` : ''}`, stil: EXCEL.stand }],
      [],
      KOPF.map((titel) => ({ wert: titel, stil: EXCEL.kopf })),
      ...chronik.ereignisse.map((e) => [
        zelle(e.datum, EXCEL.zeile, true),
        zelle(e.mahnung ? 'Mahnung' : ART_KURZ[e.art]),
        zelle(e.paket?.titel ?? 'ohne Planpaket'),
        zelle(e.doc?.nummer),
        zelle(e.index),
        zelle(e.doc?.titel ?? e.run.name),
        zelle(e.doc?.gewerk),
        zelle(e.schritt),
        zelle(e.text, EXCEL.text),
        zelle(e.person),
      ]),
    ],
    kopfzeileFett: false,
    spaltenbreiten: [12, 12, 26, 26, 17, 40, 11, 32, 70, 26],
    zusammenfassen: [`A1:${letzte}1`, `A2:${letzte}2`, `A3:${letzte}3`],
    ...blattMitFilter(5, KOPF.length, 5 + chronik.ereignisse.length),
  };
}

/* ------------------------------- PDF ------------------------------ */

/** Zusätzliche Gestaltung der Chronik im Druck – zu EXPORT_STIL (domain/export.ts). */
export const CHRONIK_STIL = `
  tr.tag td { background: #f2f2f7; font-weight: 600; border-top: 1px solid rgba(0,0,0,.08); }
  td.was { min-width: 70mm; }
`;

const BADGE_TON: Record<ChronikArt, string> = {
  erledigung: 'green',
  nacharbeit: 'orange',
  email: 'blue',
  termin: 'gelb',
  planlauf: '',
};

/**
 * Chronik als HTML für den Druckdialog (hell, wie Kurz- und Langfassung): je
 * Tag eine Zeile, darunter die Ereignisse mit Art, Eintrag, Schritt, was
 * geschah, und Person.
 */
export function chronikHtml(data: AppData, project: Project, chronik: Chronik, filter: ChronikFilter): string {
  const filterAngabe = filterText(data, filter);
  const kopf = `<div class="kopf">
    <h1>${html(project.nummer)} · ${html(project.name)}</h1>
    <div class="meta">Planläufe – Chronik vom ${html(zeitraumText(chronik.zeitraum))} · Stand: ${formatDate(today())}</div>
    <div class="meta">${html(chronikSumme(chronik))}${filterAngabe ? ` · ${html(filterAngabe)}` : ''}</div>
  </div>`;
  let tag = '';
  const zeilen = chronik.ereignisse
    .map((e) => {
      const tagZeile =
        e.datum !== tag ? `<tr class="tag"><td colspan="5">${html(wochentag(e.datum))}, ${formatDate(e.datum)}</td></tr>` : '';
      tag = e.datum;
      const ton = e.mahnung ? 'red' : BADGE_TON[e.art];
      return `${tagZeile}<tr>
        <td><span class="badge ${ton}">${html(e.mahnung ? 'Mahnung' : ART_KURZ[e.art])}</span></td>
        <td>${html(eintragText(e))}${e.paket ? `<div class="klein grau">${html(e.paket.titel)}</div>` : ''}</td>
        <td>${html(e.schritt || '–')}</td>
        <td class="was">${html(e.text)}</td>
        <td>${html(e.person || '–')}</td>
      </tr>`;
    })
    .join('');
  const tabelle = chronik.ereignisse.length
    ? `<table class="liste"><thead><tr><th>Art</th><th>Eintrag</th><th>Schritt</th><th>Was geschah</th><th>Person</th></tr></thead><tbody>${zeilen}</tbody></table>`
    : '<p class="grau">Im Zeitraum ist in den Planläufen nichts geschehen.</p>';
  const fuss = `<p class="fuss">Erzeugt mit KaPlan am ${formatDate(today())}. Erledigungen und Nacharbeit stehen am Tag ihres Ist, E-Mails, Terminänderungen sowie Start und Ende von Planläufen am Tag der Erfassung. Person: bei Erledigungen die beim Abschluss zuständige, bei E-Mails der Empfänger, sonst wer die Änderung vorgenommen hat.</p>`;
  return `${kopf}${tabelle}${fuss}`;
}

/** Dateiname ohne Erweiterung. */
export function chronikDateiname(project: Project, zeitraum: ChronikZeitraum): string {
  const sauber = `${project.nummer}-${project.name}`.replace(/[^\wäöüÄÖÜß -]/g, '').trim().replace(/\s+/g, '-');
  return `Planlauf-Chronik-${sauber}-${zeitraum.von}-bis-${zeitraum.bis}`;
}

/** Alle Planpakete und Gewerke der Planläufe eines Projekts – für die Filter. */
export function chronikAuswahl(data: AppData, project: Project): { pakete: PlanDocument[]; gewerke: string[]; ohnePaket: boolean } {
  const pakete = new Map<ID, PlanDocument>();
  const gewerke = new Set<string>();
  let ohnePaket = false;
  for (const run of data.runs) {
    if (run.projectId !== project.id) continue;
    const doc = data.documents.find((d) => d.id === run.documentId);
    const paket = paketVon(data, doc);
    if (paket) pakete.set(paket.id, paket);
    else ohnePaket = true;
    if (doc?.gewerk?.trim()) gewerke.add(doc.gewerk.trim());
  }
  return {
    pakete: [...pakete.values()].sort((a, b) => a.titel.localeCompare(b.titel, 'de', { numeric: true })),
    gewerke: [...gewerke].sort((a, b) => a.localeCompare(b, 'de')),
    ohnePaket,
  };
}
