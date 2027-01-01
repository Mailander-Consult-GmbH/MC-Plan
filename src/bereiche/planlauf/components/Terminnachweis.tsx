/**
 * Karte „Terminnachweis“ eines Planlaufs (domain/nachweis.ts): Verzug gegenüber
 * dem Basisplan, je Ausführung aufgeschlüsselt und den Seiten zugerechnet.
 * Dazu die Zuordnung von Hand (Tage je Seite mit Grund), die Ursache der
 * Nacharbeit je Entscheidung und je „Wieder öffnen“ als erneute Bearbeitung
 * (`Terminnachweis.oeffnungen`), „Basis neu festlegen …“ und der Nachweis als
 * Excel-Datei (Blätter Ausführungen, Verzug je Seite, Erinnerungen, Protokoll)
 * oder als PDF über den Druckdialog (`nachweisHtml`:
 * Kennzahlen, Verzug je Ausführung und Ursache der Nacharbeit wie in der
 * Karte, dazu die Tabellen der Ausführungen, Erinnerungen und des Protokolls –
 * Gestaltung wie der Export der Planläufe, `EXPORT_STIL`, mit dem Logo von
 * Mailänder Consult oben rechts und der Seitenzahl unten rechts). Welche Kapitel
 * die PDF enthält, kreuzt man vorher im Dialog an (`NachweisPdfDialog`). PDF und
 * Excel nennen im Kopf den Lauf davor (`vorgaengerText`). „Kalender geändert“ (geänderte
 * freie Tage) zählt zum Auftraggeber und steht in Karte, Excel und PDF als
 * Erklärung: als eigene Zeile über den Ausführungen mit der Seite
 * Auftraggeber (`kalenderLauf`, ein negativer Wert als Zeitgewinn) und
 * gegebenenfalls als Posten einer Ausführung im Block, darunter die Zeilen des
 * Änderungsprotokolls dazu (`freieTageSeitBasis`). Was davon von vor der
 * Festlegung des Basisplans stammt (nach „Basis neu festlegen …“), hat eine
 * eigene Zeile – Karte, Excel und PDF nehmen beide aus `kalenderAngaben`. Ein
 * Lauf, der den Stand eines anderen übernahm, sagt es darüber
 * (`uebernahmeHinweis`). Hinter dem Namen einer Person steht die Firma in
 * Klammern (`personMitFirma`).
 *
 * Der Nachweis soll sich nachrechnen lassen: Welche Ausführungen Karte und PDF
 * in der Vorgabe zeigen, sagt allein `postenGruppen`, wie eine gezählte und
 * eine nicht gezählte Zeile aussieht, `postenTage`, was in der Tabelle der
 * Ausführungen als Frist steht, `tabellenFrist`; welche freien Tage beim Zählen
 * ausfallen, steht im Kapitel „Basisplan“ und in Excel (`freieTageText`); der
 * Grund einer Zuordnung von Hand steht unter den Posten (`zuordnungsText`). Was „Verzug zuordnen“ speichert,
 * sagt `zuordnungAus`.
 *
 * Dialoge merken sich nur Schlüssel bzw. IDs und lesen nach jedem Store-Update
 * frisch aus dem übergebenen Nachweis bzw. Lauf.
 */
import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  AUSFUEHRUNGS_ART_LABEL,
  KALENDER_LAUF_TEXT,
  KALENDER_ZAEHLUNG_TEXT,
  kalenderVorBasisAbzug,
  kalenderVorBasisText,
  laufEnde,
  personMitFirma,
  POSTEN_ART_LABEL,
  terminnachweis,
  uebernahmeHinweis,
  type AusfuehrungsZustand,
  type NachweisAusfuehrung,
  type NachweisOeffnung,
  type NachweisPosten,
  type Terminnachweis,
  type Verteilung,
} from '../domain/nachweis';
import { freieTageSeitBasis, protokollText } from '../domain/protokoll';
import { freieTageGliedern } from '../domain/feiertage';
import { vorgaengerLauf } from '../domain/engine';
import { ganzeTage } from './FristEingabe';
import { basisVerzugText, tageText } from '../domain/zaehlweise';
import { basisplanFestlegen, eingangSollDesBasisplans } from '../domain/simulation';
import {
  EMAIL_ANLASS_LABEL,
  INDEX_LABEL,
  SEITE_LABEL,
  istAktuellerLauf,
  laufAbgeloest,
  neuerIndexVon,
  type AppData,
  type Basisplan,
  type Contact,
  type Erinnerung,
  type PlanDocument,
  type PlanRun,
  type Project,
  type Seite,
} from '../domain/types';
import { EXPORT_STIL } from '../domain/export';
import { useStore } from '../store/store';
import { useAusgangsstand, useVerwerfenFrage } from './Verwerfen';
import { useToast } from '../../../shared/toast';
import { DRUCK_LOGO, SEITENZAHL_IM_RAND, bildAlsDatenUrl, druckeHtml, html, logoImSeitenrand } from '../../../shared/print';
import { formatDate, istWochenende, toISO, today, type ISODate } from '../../../shared/dates';
import { dateiLaden, xlsxErzeugen, type Blatt, type Zelle } from '../../../shared/xlsx';
import { Badge, Callout, Card, CardHeader, Field, Modal, Select, TextArea, TextInput } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import { Kennzahl, SeiteBadge, WEG_LABEL, zeitpunktText } from './common';
import './planlauf.css';
import './auswahl.css';

const SEITEN = Object.keys(SEITE_LABEL) as Seite[];

/** Ein Wert je Seite. */
const jeSeite = <T,>(wert: (s: Seite) => T) => Object.fromEntries(SEITEN.map((s) => [s, wert(s)])) as Record<Seite, T>;

/** Satz in „Verzug zuordnen“ und „Basis neu festlegen“: Wer einen Grund einträgt, weiß, dass er verschickt wird. */
const GRUND_TEXT = 'Der Grund steht im Terminnachweis – auch in PDF und Excel.';

const ZUSTAND_LABEL: Record<AusfuehrungsZustand, string> = {
  erledigt: 'erledigt',
  uebersprungen: 'übersprungen',
  laufend: 'läuft – Ende voraussichtlich',
  prognose: 'Prognose',
  abbruch: 'beim Abbruch offen',
};

/** Abzeichen einer nicht abgeschlossenen Ausführung in Karte und PDF; '' bei erledigten und übersprungenen. */
function offenAbzeichen(a: Pick<NachweisAusfuehrung, 'zustand'>): string {
  if (a.zustand === 'abbruch') return ZUSTAND_LABEL.abbruch;
  return a.zustand === 'prognose' || a.zustand === 'laufend' ? 'voraussichtlich' : '';
}

/** Kurzform der Einheit: Arbeitstage. */
const AT = 'AT';

/** Eine Zahl in Karte und PDF, negativ mit Minuszeichen statt Bindestrich – in Excel bleibt sie eine Zahl. */
const zahlText = (n: number): string => (n < 0 ? `−${-n}` : String(n));

/** Zusatz einer Posten-Zeile: Vorgabe der Seite. */
function seitenZusatz(p: NachweisPosten): string {
  return p.seite && p.art !== 'zeitgewinn' ? ` · Vorgabe ${SEITE_LABEL[p.seite]}` : '';
}

/**
 * Welche freien Tage sich seit dem Basisplan geändert haben – eine Zeile je
 * Änderung, wie das Änderungsprotokoll des Laufs sie festhielt, zuletzt der
 * Satz, warum nicht jeder davon zählt. Steht in Karte, PDF und Excel unter
 * „Kalender geändert“; ohne Protokollzeile leer.
 */
const kalenderZeilen = (run: PlanRun): string[] => {
  const zeilen = freieTageSeitBasis(run).map((z) => `Geändert am ${formatDate(toISO(new Date(z.zeitpunkt)))} – ${z.text}`);
  return zeilen.length > 0 ? [...zeilen, KALENDER_ZAEHLUNG_TEXT] : [];
};

/** Eine Zeile zu `kalenderLauf`, über den Ausführungen – keiner zugeordnet. */
interface KalenderAngabe {
  label: string;
  text: string;
  /** Mehr Tage zählen zum Auftraggeber, weniger (negativ) sind gewonnen. */
  tage: number;
  /** Die Tage in Worten. */
  wert: string;
  /** Mehr Tage eines abgebrochenen Laufs sind eine Höchstzahl – welche freien Tage neu sind, ist nicht gespeichert (siehe terminnachweis). */
  hoechstens: boolean;
  /** Weitere Zeilen darunter. */
  zeilen: string[];
}

/**
 * Die Zeilen zu `kalenderLauf` – die eine Stelle für Karte, PDF und Excel:
 * * „Kalender geändert“: freie Tage, die sich seit dem Basisplan geändert
 *   haben, mit den Zeilen des Änderungsprotokolls;
 * * der Teil von vor seiner Festlegung (`kalenderVorBasis`, nach „Basis neu
 *   festlegen …“): Das Soll damals abgeschlossener Schritte kennt nur die
 *   freien Tage von damals – läge es mit den heutigen später, heißt die Zeile
 *   „Zeitgewinn“.
 * Zusammen ergeben sie `kalenderLauf`. Gehen die beiden Teile auseinander,
 * steht nur der größere da, abzüglich des anderen (`kalenderVerrechnet`) – die
 * Rechnung ist dann die erste Zeile darunter, vor denen des Protokolls.
 */
function kalenderAngaben(
  nw: Pick<Terminnachweis, 'kalenderLauf' | 'kalenderVorBasis' | 'kalenderVerrechnet'>,
  run: PlanRun,
): KalenderAngabe[] {
  const angabe = (label: string, text: string, tage: number, hoechstens: boolean, zeilen: string[]): KalenderAngabe[] => {
    const wert = tage < 0 ? `${tageText(-tage)} gewonnen` : hoechstens ? `höchstens ${tageText(tage)} bis zum Abbruch` : tageText(tage);
    return tage ? [{ label, text, tage, wert, hoechstens, zeilen }] : [];
  };
  const vor = nw.kalenderVorBasis;
  const seit = nw.kalenderLauf - vor;
  const ab = nw.kalenderVerrechnet;
  const geaendert = kalenderZeilen(run);
  const abgebrochen = run.status === 'abgebrochen';
  // Mehr Tage seit dem Basisplan bleiben im abgebrochenen Lauf auch in der Rechnung eine Höchstzahl
  const zahl = (tage: number, hoechstens: boolean) => `${abgebrochen && hoechstens ? 'höchstens ' : ''}${tage} ${AT}`;
  return [
    ...angabe(POSTEN_ART_LABEL.kalender, KALENDER_LAUF_TEXT, seit, abgebrochen && seit > 0, [
      ...(ab ? [`${zahl(Math.abs(seit) + ab, seit > 0)} abzüglich ${ab} ${AT}, ${kalenderVorBasisAbzug(seit < 0 ? ab : -ab)}`] : []),
      ...geaendert,
    ]),
    ...angabe(
      vor < 0 ? POSTEN_ART_LABEL.zeitgewinn : POSTEN_ART_LABEL.kalender,
      kalenderVorBasisText(vor),
      vor,
      false,
      ab
        ? [`${Math.abs(vor) + ab} ${AT} abzüglich ${zahl(ab, vor < 0)} aus freien Tagen, die sich seit dem Basisplan geändert haben`, ...geaendert]
        : [],
    ),
  ];
}

/**
 * Die Zeilen zu einem Posten „Kalender geändert“ im parallelen Block: nur, wenn
 * sie nicht schon über den Ausführungen stehen.
 */
const kalenderZeilenAmPosten = (p: Pick<NachweisPosten, 'art'>, nw: Terminnachweis, run: PlanRun): string[] =>
  p.art === 'kalender' && !kalenderAngaben(nw, run).some((k) => k.zeilen.length > 0) ? kalenderZeilen(run) : [];

/** Zuordnung von Hand mit ihrem Grund, in Karte und PDF: „Von Hand zugeordnet: Planer 2 AT – …“ (ältere ohne Grund). */
const zuordnungsText = (v: Pick<Verteilung, 'seite' | 'tage' | 'grund'>): string =>
  `Von Hand zugeordnet: ${v.seite ? SEITE_LABEL[v.seite] : 'Seite fehlt'} ${v.tage} ${AT}${v.grund?.trim() ? ` – ${v.grund.trim()}` : ''}`;

/** Person einer Erinnerung mit Firma (siehe personMitFirma). */
const erinnerungPerson = (er: Pick<Erinnerung, 'contactId' | 'kontaktName'>, kontakte: Contact[]) =>
  personMitFirma(er.kontaktName, er.contactId ? kontakte.find((c) => c.id === er.contactId) : undefined);

/** Eine Ausführung mit ihren Posten. */
interface PostenGruppe {
  a: NachweisAusfuehrung;
  posten: NachweisPosten[];
}

/**
 * Posten je Ausführung, in der Reihenfolge der Ausführungen – für Karte, PDF
 * und den Dialog davor. `gezaehlt`: die Ausführungen mit mindestens einem
 * gezählten Posten, auch einem Zeitgewinn. Nur sie stehen in der Vorgabe; ihre
 * gezählten Zeilen ergeben zusammen mit „Kalender geändert“ des Laufs genau
 * Seiten + Seite fehlt − Zeitgewinn.
 */
function postenGruppen(nw: Terminnachweis): { gruppen: PostenGruppe[]; gezaehlt: PostenGruppe[] } {
  const gruppen = nw.ausfuehrungen
    .map((a) => ({ a, posten: nw.posten.filter((p) => p.schluessel === a.schluessel) }))
    .filter((g) => g.posten.length > 0);
  return { gruppen, gezaehlt: gruppen.filter((g) => g.posten.some((p) => p.gezaehlt > 0)) };
}

/** Kästchen im PDF-Dialog und Umschalter der Karte: was die Vorgabe weglässt (`postenGruppen`). */
const OHNE_GEZAEHLTE_TEXT = 'Auch Ausführungen ohne gezählte Posten';

/**
 * Tage eines Postens in Karte und PDF: gezählte fett bzw. als Zeitgewinn grün,
 * nicht gezählte durchgestrichen und mit dem Grund – Verzug hat der Puffer
 * aufgefangen; ein Zeitgewinn im parallelen Block zählt nicht für sich, weil
 * dort nur der Block als Ganzes früher oder später fertig wird.
 */
function postenTage(
  p: NachweisPosten,
  a: Pick<NachweisAusfuehrung, 'parallel'>,
): { ton: 'gezaehlt' | 'frueher' | 'aufgefangen'; tage: string; zusatz: string } {
  const gewinn = p.art === 'zeitgewinn' ? ' gewonnen' : '';
  if (p.gezaehlt === 0) {
    const zusatz = !gewinn ? ' (durch Puffer aufgefangen)' : a.parallel ? ' (im parallelen Block – nicht gezählt)' : ' (nicht gezählt)';
    return { ton: 'aufgefangen', tage: tageText(p.tage) + gewinn, zusatz };
  }
  return {
    ton: gewinn ? 'frueher' : 'gezaehlt',
    tage: tageText(p.gezaehlt) + gewinn,
    zusatz: p.gezaehlt === p.tage ? '' : gewinn ? ` (von ${p.tage})` : ` (von ${p.tage}, Rest durch Puffer aufgefangen)`,
  };
}

/**
 * Satz an der Stelle der Posten, wenn keiner gezählt ist. „Im Basisplan“ liegt
 * der Lauf nur bei Gesamtverzug 0; ein abgebrochener hat keinen, und ohne
 * Posten bleibt ein Verzug „Nicht erklärt“.
 */
function ohnePostenText(run: Pick<PlanRun, 'status'>, nw: Pick<Terminnachweis, 'gesamtverzug'>): string {
  if (run.status === 'abgebrochen') return 'Kein Verzug bis zum Abbruch.';
  if (nw.gesamtverzug === 0) return 'Kein Verzug – der Planlauf liegt im Basisplan.';
  if (nw.gesamtverzug === null) return 'Kein gezählter Posten.';
  return `Kein gezählter Posten – Verzug gegenüber Basis: ${basisVerzugText(nw.gesamtverzug)}.`;
}

/** Tage mit ihrer Seite; `null` = Seite fehlt. */
type SeitenTage = Pick<Verteilung, 'seite' | 'tage'>;

/** Gezählte Tage einer Ausführung, die sich von Hand Seiten zuordnen lassen, nach der Vorgabe – je Posten, in der Reihenfolge der Rechnung. */
const zuordenbareTage = (nw: Terminnachweis, schluessel: string): SeitenTage[] =>
  nw.posten
    .filter((p) => p.schluessel === schluessel && p.art !== 'zeitgewinn' && p.gezaehlt > 0)
    .map((p) => ({ seite: p.seite, tage: p.gezaehlt }));

const tageDerSeite = (liste: SeitenTage[], seite: Seite | null): number =>
  liste.reduce((n, x) => n + (x.seite === seite ? x.tage : 0), 0);

/**
 * Was „Verzug zuordnen“ von einer Verteilung als Zuordnung von Hand speichert –
 * die eine Stelle dafür. Danach gilt genau diese Verteilung, gleich in welcher
 * Reihenfolge die Posten stehen: Die Rechnung (terminnachweis) zählt zuerst die
 * Zuordnung von Hand und zieht sie vom letzten Posten her ab; was sie nicht nennt,
 * bleibt den vordersten Posten.
 * * Gespeichert wird, was von der Vorgabe abweicht: jede Seite, die mehr trägt als
 *   nach der Vorgabe oder einen Grund hat, mit allen ihren Tagen.
 * * Die übrigen Seiten bleiben bei der Vorgabe. Nur wo sonst etwas anderes
 *   herauskäme als gezeigt, kommen auch ihre Tage hinein.
 * Alle Tage zu speichern, ergäbe zunächst dasselbe – wird der Verzug aber später
 * kleiner, überstiege die Zuordnung ihn jedes Mal (Warnung im Nachweis), und ein
 * Zuwachs träfe öfter die falsche Seite.
 *
 * `ohneSeite`: Tage, die ohne Seite bleiben sollen („Seite fehlt“); `offen`: wie
 * viele davon die Rechnung nicht stehen lassen kann – erst bei 0 gilt die
 * Verteilung.
 */
export function zuordnungAus(
  vorgabe: SeitenTage[],
  verteilung: Record<Seite, { tage: number; grund: string }>,
  ohneSeite: number,
): { anteile: { seite: Seite; tage: number; grund: string }[]; offen: number } {
  const rest = jeSeite((s) => verteilung[s].tage);
  const ganz = SEITEN.filter((s) => verteilung[s].tage > tageDerSeite(vorgabe, s) || verteilung[s].grund !== '');
  let offen = ohneSeite;
  for (const { seite, tage } of vorgabe) {
    const bleibt = Math.min(tage, seite === null ? offen : ganz.includes(seite) ? 0 : rest[seite]);
    if (seite === null) offen -= bleibt;
    else rest[seite] -= bleibt;
    if (bleibt < tage) break;
  }
  return { anteile: SEITEN.filter((s) => rest[s] > 0).map((s) => ({ seite: s, tage: rest[s], grund: verteilung[s].grund })), offen };
}

/** Zeile unter „Ursache der Nacharbeit“ für eine erneute Bearbeitung – in Karte, PDF und Excel dieselbe. */
const oeffnungText = (o: Pick<NachweisOeffnung, 'am'>): string => `Wieder geöffnet am ${zeitpunktText(o.am)}`;

/**
 * Zeile unter „Ursache der Nacharbeit“ für eine Entscheidung – in Karte und PDF dieselbe: „Antwort „Nein“ am
 * 12.03.2027“; übersprungen hat niemand geantwortet: „Übersprungen am 12.03.2027, weiter wie bei „Nein““.
 */
function ursacheText(a: NachweisAusfuehrung): string {
  const am = a.ist ? ` am ${formatDate(a.ist)}` : '';
  return a.zustand === 'uebersprungen'
    ? [`Übersprungen${am}`, a.antwortAngabe].filter(Boolean).join(', ')
    : `Antwort „${a.antwort ?? '–'}“${am}`;
}

/**
 * Spalte „Antwort“ der Ausführungen in Excel und PDF – nur, was jemand geantwortet hat: übersprungen leer bzw. „weiter
 * wie bei „Nein““, offen leer (`antwort` ist dort der Weg, den die Prognose annimmt).
 */
function antwortSpalte(a: NachweisAusfuehrung): string {
  if (a.zustand === 'uebersprungen') return a.antwortAngabe;
  return a.zustand === 'erledigt' ? (a.antwort ?? '') : '';
}

function ausfuehrungsName(a: Pick<NachweisAusfuehrung, 'name' | 'durchlauf'>): string {
  return a.durchlauf > 1 ? `${a.name} (${a.durchlauf}. Durchlauf)` : a.name;
}

/**
 * Der Lauf vor diesem (`vorgaengerLauf`) in einem Satz für den Kopf von PDF und Excel, hinter „Vorgänger“: „Index A:
 * geplantes Ende 22.12.2026, abgelöst am 09.12.2026“, ein abgeschlossener davor mit „abgeschlossen am …“, ein ersatzlos
 * abgebrochener nur mit „abgebrochen am …“. Reine Auskunft: Gerechnet wird ab dem eigenen Basisplan. Leer ohne
 * Vorgänger und wenn ihn ein anderer Index ablöste (dessen Lauf gebündelt oder gelöscht ist).
 */
function vorgaengerText(run: PlanRun, doc: PlanDocument | undefined, data: AppData): string {
  const vor = vorgaengerLauf(run, data.runs);
  if (!vor || istAktuellerLauf(vor) || (neuerIndexVon(vor) || run.index) !== run.index) return '';
  const label = INDEX_LABEL[doc?.kind ?? 'plan'];
  const am = (wort: string, tag: ISODate | null) => `${wort}${tag ? ` am ${formatDate(tag)}` : ''}`;
  const angaben = [
    vor.basis?.planEnde ? `geplantes Ende ${formatDate(vor.basis.planEnde)}` : '',
    vor.status === 'abgeschlossen' ? am('abgeschlossen', laufEnde(data, vor)) : '',
    am(laufAbgeloest(vor) ? 'abgelöst' : 'abgebrochen', vor.ersetztDurch?.datum ?? vor.abbruchDatum),
  ];
  return `${vor.index ? `${label} ${vor.index}` : `ohne ${label}`}: ${angaben.filter(Boolean).join(', ')}`;
}

/**
 * Die freien Tage des Projekts, ohne die sich der Nachweis nicht am Kalender nachzählen lässt: die zwischen dem ersten
 * und dem letzten Datum, das er nennt (Basisplan, Ende und Tabelle „Ausführungen“). Gegliedert wie in den Einstellungen,
 * ein Feiertag innerhalb eines Zeitraums nicht noch einmal. Leer, wenn keiner dazwischen liegt.
 */
function freieTageText({ settings }: Pick<Project, 'settings'>, run: PlanRun, nw: Terminnachweis): string {
  const daten = [run.basis?.anker, nw.basisEnde, nw.ende, ...nw.ausfuehrungen.flatMap((a) => [tabellenFrist(a, run).eingang, a.soll, a.ist])]
    .filter((d): d is ISODate => Boolean(d))
    .sort();
  // Erst gliedern, dann beschneiden – die Bezeichnung eines Zeitraums steht an seinem ersten Tag
  const eintraege = freieTageGliedern(settings.feiertage, settings.freieTageNamen).flatMap((x) => {
    const tage = x.tage.filter((d) => d >= daten[0] && d <= daten[daten.length - 1] && !istWochenende(d));
    return tage.length > 0 ? [{ von: tage[0], bis: tage[tage.length - 1], name: x.art === 'feiertag' ? x.name : x.bezeichnung }] : [];
  });
  return eintraege
    .filter((x) => !eintraege.some((z) => z.von < x.von && x.bis < z.bis))
    .map((x) => `${formatDate(x.von)}${x.bis > x.von ? ` bis ${formatDate(x.bis)}` : ''}${x.name ? ` (${x.name})` : ''}`)
    .join(', ');
}

/** Das Kapitel „Basisplan“ in Karte und PDF: wann festgelegt, Beginn und geplantes Ende, darunter die freien Tage. */
function basisplanZeilen(project: Project, run: PlanRun, nw: Terminnachweis): string[] {
  const { basis } = run;
  const freieTage = freieTageText(project, run, nw);
  return [
    basis
      ? `Festgelegt am ${zeitpunktText(basis.festgelegtAm)} (${basis.grund || 'ohne Grund'}) · Beginn ${formatDate(
          basis.anker,
        )} · geplantes Ende ${formatDate(basis.planEnde)} · Fristen in ${basis.arbeitstage ? 'Arbeitstagen' : 'Kalendertagen'}`
      : 'Für diesen Planlauf ist noch kein Basisplan festgelegt.',
    ...(freieTage ? [`Freie Tage: ${freieTage}`] : []),
  ];
}

export function TerminnachweisKarte({
  project,
  run,
  doc,
  nw,
  kontakte,
}: {
  project: Project;
  run: PlanRun;
  doc: PlanDocument | undefined;
  nw: Terminnachweis;
  /** Kontakte des Projekts – für die Firma hinter dem Namen in den Erinnerungen. */
  kontakte: Contact[];
}) {
  const { data, nacharbeitSeiteSetzen, oeffnungSeiteSetzen } = useStore();
  const toast = useToast();
  const [zuordnen, setZuordnen] = useState<string | null>(null);
  const [basis, setBasis] = useState(false);
  const [alle, setAlle] = useState(false);
  const [pdfDialog, setPdfDialog] = useState(false);
  const e = AT;

  const { gruppen, gezaehlt } = postenGruppen(nw);
  const sichtbar = alle ? gruppen : gezaehlt;
  const uebernommen = uebernahmeHinweis(run, nw);
  const nacharbeit = nacharbeitVon(nw);
  const offenZuordnen = zuordnen ? nw.ausfuehrungen.find((a) => a.schluessel === zuordnen) : undefined;

  const vorgaenger = vorgaengerText(run, doc, data);
  // Mit Index bzw. Ausgabe, damit die Nachweise zweier Stände nebeneinander liegen können – der Name des Laufs nennt ihn schon
  const eintrag = doc?.nummer ? `${doc.nummer}${run.index ? ` ${INDEX_LABEL[doc.kind]} ${run.index}` : ''}` : run.name;
  const dateiname = `Terminnachweis ${eintrag} ${today()}`.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ');
  const excel = () => {
    const blob = xlsxErzeugen(nachweisBlaetter(project, run, doc, nw, kontakte, vorgaenger));
    dateiLaden(blob, `${dateiname}.xlsx`);
    toast('Terminnachweis als Excel-Datei erstellt.');
  };


  return (
    <Card>
      <CardHeader
        titel="Terminnachweis"
        sub="Verzug gegenüber dem Basisplan – und welcher Seite er zuzurechnen ist"
        actions={
          <span className="row wrap" style={{ gap: 6 }}>
            {istAktuellerLauf(run) ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={() => setBasis(true)}>
                Basis neu festlegen …
              </button>
            ) : null}
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setPdfDialog(true)}>
              <Icon name="export" size={13} /> Nachweis als PDF
            </button>
            <button type="button" className="btn btn-sm btn-outline" onClick={excel}>
              <Icon name="export" size={13} /> Nachweis als Excel
            </button>
          </span>
        }
      />

      <div className="pl-nachweis-abschnitt">
        <div className="pl-summen">
          <Kennzahl label="Geplantes Ende (Basis)" wert={formatDate(nw.basisEnde)} />
          <Kennzahl
            label={nw.endeIstPrognose ? 'Ende voraussichtlich' : 'Ende'}
            wert={nw.ende ? formatDate(nw.ende) : '–'}
          />
          <Kennzahl
            label="Gesamtverzug"
            wert={nw.gesamtverzug === null ? '–' : `${zahlText(nw.gesamtverzug)} ${e}`}
            ton={nw.gesamtverzug !== null && nw.gesamtverzug > 0 ? 'rot' : nw.gesamtverzug !== null && nw.gesamtverzug < 0 ? 'gruen' : ''}
          />
          {SEITEN.map((s) => (
            <Kennzahl key={s} label={SEITE_LABEL[s]} wert={`${nw.summen[s]} ${e}`} />
          ))}
          {nw.seiteFehlt > 0 ? <Kennzahl label="Seite fehlt" wert={`${nw.seiteFehlt} ${e}`} ton="orange" /> : null}
          {nw.zeitgewinn > 0 ? <Kennzahl label="Zeitgewinn" wert={`−${nw.zeitgewinn} ${e}`} ton="gruen" /> : null}
          {nw.nichtErklaert ? <Kennzahl label="Nicht erklärt" wert={`${zahlText(nw.nichtErklaert)} ${e}`} ton="orange" /> : null}
        </div>
        {nw.warnungen.length > 0 ? (
          <Callout ton="warn" icon="!">
            {nw.warnungen.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </Callout>
        ) : null}
      </div>

      <div className="pl-nachweis-abschnitt">
        <div className="row-between wrap" style={{ gap: 8 }}>
          <h4>Verzug je Ausführung</h4>
          {gruppen.length > gezaehlt.length ? (
            <button type="button" className="pl-link" onClick={() => setAlle((a) => !a)}>
              {alle ? 'Nur Ausführungen mit gezählten Posten' : `${OHNE_GEZAEHLTE_TEXT} (${gruppen.length - gezaehlt.length})`}
            </button>
          ) : null}
        </div>
        {uebernommen ? (
          <p className="small muted" style={{ margin: 0 }}>
            {uebernommen}
          </p>
        ) : null}
        {sichtbar.length === 0 && !nw.kalenderLauf ? (
          <p className="small muted">{ohnePostenText(run, nw)}</p>
        ) : (
          <div>
            {kalenderAngaben(nw, run).map((k) => (
              <div className="pl-posten-zeile" key={k.text}>
                <div className="pl-posten-text">
                  <strong>{k.label}</strong>
                  <span>
                    {k.text} – {k.tage < 0 ? <span className="pl-frueher">{k.wert}</span> : <b>{k.wert}</b>}
                  </span>
                  {k.zeilen.map((z, i) => (
                    <span key={i}>{z}</span>
                  ))}
                </div>
                <span className="pl-seiten">
                  {k.tage > 0 ? (
                    <Badge>
                      {SEITE_LABEL.auftraggeber} {k.tage} {e}
                    </Badge>
                  ) : null}
                </span>
              </div>
            ))}
            {sichtbar.map(({ a, posten }) => {
              const verteilt = nw.verteilung.filter((v) => v.schluessel === a.schluessel);
              // An einer künftigen Ausführung gilt keine Zuordnung – erst, wenn der Schritt ansteht
              const mitKnopf = a.zustand !== 'prognose' && zuordenbareTage(nw, a.schluessel).length > 0;
              return (
                <div className="pl-posten-zeile" key={a.schluessel}>
                  <div className="pl-posten-text">
                    <span className="row wrap" style={{ gap: 6 }}>
                      <strong>{ausfuehrungsName(a)}</strong>
                      {a.art !== 'regel' ? <Badge ton={a.art === 'nacharbeit' ? 'purple' : 'orange'}>{AUSFUEHRUNGS_ART_LABEL[a.art]}</Badge> : null}
                      {offenAbzeichen(a) ? <Badge>{offenAbzeichen(a)}</Badge> : null}
                    </span>
                    {posten.map((p, i) => (
                      <Fragment key={i}>
                        <PostenZeile p={p} a={a} />
                        {kalenderZeilenAmPosten(p, nw, run).map((z, k) => (
                          <span key={k}>{z}</span>
                        ))}
                      </Fragment>
                    ))}
                    {a.ausloeser ? (
                      <span>
                        ausgelöst durch „{a.ausloeser.name}“{a.ausloeser.ausgang ? ` (${a.ausloeser.ausgang})` : ''}
                      </span>
                    ) : null}
                    {verteilt
                      .filter((v) => v.hand)
                      .map((v, i) => (
                        <span key={i}>{zuordnungsText(v)}</span>
                      ))}
                  </div>
                  <div className="stack" style={{ gap: 6, alignItems: 'flex-end' }}>
                    <span className="pl-seiten">
                      {verteilt.map((v, i) =>
                        v.seite ? (
                          <Badge key={i} ton={v.hand ? 'blue' : ''}>
                            {SEITE_LABEL[v.seite]} {v.tage} {e}
                            {v.hand ? ' · von Hand' : ''}
                          </Badge>
                        ) : (
                          <Badge key={i} ton="gelb">
                            Seite fehlt {v.tage} {e}
                          </Badge>
                        ),
                      )}
                    </span>
                    {mitKnopf ? (
                      <button type="button" className="btn btn-sm" onClick={() => setZuordnen(a.schluessel)}>
                        Zuordnen …
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {nacharbeit.length + nw.oeffnungen.length > 0 ? (
        <div className="pl-nachweis-abschnitt">
          <h4>Ursache der Nacharbeit</h4>
          <p className="small muted" style={{ margin: 0 }}>
            {nw.oeffnungen.length > 0
              ? 'Wer die Nacharbeit nach einer Entscheidung bzw. nach „Wieder öffnen“ verursacht hat – ihr Verzug wird dieser Seite zugerechnet.'
              : 'Wer die Nacharbeit nach einer Entscheidung verursacht hat – ihr Verzug wird dieser Seite zugerechnet.'}
          </p>
          {nacharbeit.map((a) => (
            <div className="pl-posten-zeile" key={a.schluessel}>
              <div className="pl-posten-text">
                <strong>{ausfuehrungsName(a)}</strong>
                <span>{ursacheText(a)}</span>
              </div>
              {/* Nicht festgelegt zählt als Planer und heißt so (siehe domain/nachweis.ts) */}
              <Select
                value={a.nacharbeitSeite ?? 'planer'}
                onChange={(v) => nacharbeitSeiteSetzen(run.id, a.stepId, a.durchlauf, v as Seite)}
                options={SEITEN.map((s) => ({ value: s, label: SEITE_LABEL[s] }))}
              />
            </div>
          ))}
          {nw.oeffnungen.map((o) => (
            <div className="pl-posten-zeile" key={`${o.schluessel}-geoeffnet`}>
              <div className="pl-posten-text">
                <strong>{ausfuehrungsName(o)}</strong>
                <span>{oeffnungText(o)}</span>
              </div>
              <Select
                value={o.seite}
                onChange={(v) => oeffnungSeiteSetzen(run.id, o.stepId, o.durchlauf, v as Seite)}
                aria-label={`Ursache der erneuten Bearbeitung ab „${o.name}“`}
                options={SEITEN.map((s) => ({ value: s, label: SEITE_LABEL[s] }))}
              />
            </div>
          ))}
        </div>
      ) : null}

      <div className="pl-nachweis-abschnitt">
        <h4>Basisplan</h4>
        {basisplanZeilen(project, run, nw).map((z) => (
          <p key={z} className="small muted wrap-anywhere" style={{ margin: 0 }}>
            {z}
          </p>
        ))}
      </div>

      {offenZuordnen ? (
        <ZuordnenDialog
          run={run}
          a={offenZuordnen}
          vorgabe={zuordenbareTage(nw, offenZuordnen.schluessel)}
          verteilung={nw.verteilung.filter((v) => v.schluessel === offenZuordnen.schluessel)}
          onClose={() => setZuordnen(null)}
        />
      ) : null}
      {basis ? <BasisDialog run={run} nw={nw} onClose={() => setBasis(false)} /> : null}
      {pdfDialog ? (
        <NachweisPdfDialog
          project={project}
          run={run}
          doc={doc}
          nw={nw}
          kontakte={kontakte}
          vorgaenger={vorgaenger}
          dateiname={dateiname}
          alleVorgabe={alle}
          onClose={() => setPdfDialog(false)}
        />
      ) : null}
    </Card>
  );
}

function PostenZeile({ p, a }: { p: NachweisPosten; a: NachweisAusfuehrung }) {
  const { ton, tage, zusatz } = postenTage(p, a);
  // Nennt der Text die Art schon („Nacharbeit nach …“), entfällt die Vorsilbe
  const label = POSTEN_ART_LABEL[p.art];
  return (
    <span>
      {p.text.startsWith(label) ? p.text : `${label}: ${p.text}`} –{' '}
      {ton === 'gezaehlt' ? (
        <b>{tage}</b>
      ) : ton === 'frueher' ? (
        <span className="pl-frueher">{tage}</span>
      ) : (
        <span className="pl-aufgefangen" title={p.art === 'zeitgewinn' ? undefined : 'durch Puffer aufgefangen bzw. nicht terminwirksam'}>
          {tage}
        </span>
      )}
      {zusatz}
      {seitenZusatz(p)}
    </span>
  );
}

/* ------------------------------------------------------------------ */

/**
 * Verzug einer Ausführung von Hand Seiten zuordnen. Die Felder zeigen, was jede
 * Seite derzeit trägt; eine Zahl heißt immer „insgesamt“, und alle zusammen
 * ergeben den gezählten Verzug – sonst ist „Speichern“ gesperrt. Tage ohne Seite
 * („Seite fehlt“) dürfen stehen bleiben, soweit die Rechnung es zulässt
 * (`zuordnungAus`). Einen Grund braucht jede Seite, die mehr trägt als nach der
 * Vorgabe. Wer die Tage auf die Vorgabe zurückstellt, hebt die Zuordnung auf.
 * Unverändert speichert der Dialog nichts – außer die Zuordnung übersteigt den
 * Verzug, weil er seither kleiner wurde: Dann hält „Speichern“ die Tage fest, die
 * gelten, und die Warnung im Nachweis entfällt.
 */
function ZuordnenDialog({
  run,
  a,
  vorgabe,
  verteilung,
  onClose,
}: {
  run: PlanRun;
  a: NachweisAusfuehrung;
  vorgabe: SeitenTage[];
  /** Was derzeit gilt: Vorgabe und Zuordnung von Hand zusammen. */
  verteilung: SeitenTage[];
  onClose: () => void;
}) {
  const { verzugZuordnen } = useStore();
  const toast = useToast();
  const [start] = useState(() => {
    // Ohne Zuordnung von Hand schlägt der Grund eines Solls von Hand den Grund seiner Seite vor
    const sollGrund = a.verzugZuordnung.length === 0 && a.sollManuell ? a.sollGrund : '';
    return jeSeite((s) => ({
      tage: String(tageDerSeite(verteilung, s) || ''),
      grund: a.verzugZuordnung.find((z) => z.seite === s)?.grund ?? (s === (a.sollSeite ?? a.seite) ? sollGrund : ''),
    }));
  });
  const [werte, setWerte] = useState(start);
  const e = AT;
  const max = vorgabe.reduce((n, x) => n + x.tage, 0);
  const tage = jeSeite((s) => Number(ganzeTage(werte[s].tage)));
  const mehr = jeSeite((s) => tage[s] > tageDerSeite(vorgabe, s));
  /** Noch ohne Seite; unter 0 ist zu viel verteilt. */
  const ohneSeite = SEITEN.reduce((n, s) => n - tage[s], max);

  const { geaendert } = useAusgangsstand(SEITEN.map((s) => [tage[s], werte[s].grund.trim()]));
  const verwerfen = useVerwerfenFrage({ geaendert, text: 'Die Angaben zur Zuordnung gehen verloren.', onClose });
  const zuSpeichern = geaendert || a.verzugZuordnung.reduce((n, z) => n + z.tage, 0) > max;

  // Ein unberührter Grund gilt nicht für sich allein: weder der vorgeschlagene noch der einer Zuordnung, deren Tage
  // jemand auf die Vorgabe zurückgestellt hat
  const zurueckgestellt =
    SEITEN.every((s) => tage[s] === tageDerSeite(vorgabe, s)) && SEITEN.some((s) => tage[s] !== Number(start[s].tage));
  const nurDa = (s: Seite) =>
    !mehr[s] && werte[s].grund === start[s].grund && (zurueckgestellt || a.verzugZuordnung.length === 0);
  const { anteile, offen } = zuordnungAus(
    vorgabe,
    jeSeite((s) => ({ tage: tage[s], grund: nurDa(s) ? '' : werte[s].grund.trim() })),
    ohneSeite,
  );
  const ohneGrund = SEITEN.find((s) => mehr[s] && !werte[s].grund.trim());
  /** Was „Speichern“ sperrt – neben ihm im Fuß. */
  const sperrText = !zuSpeichern
    ? ''
    : ohneSeite < 0
      ? `${-ohneSeite} ${e} zu viel verteilt.`
      : offen > 0
        ? `Noch ${offen} ${e} zu verteilen.`
        : ohneGrund
          ? `Bitte einen Grund für ${SEITE_LABEL[ohneGrund]} angeben.`
          : '';
  const fussText = sperrText || (ohneSeite > 0 ? `Seite fehlt: ${ohneSeite} ${e}` : '');

  const setze = (s: Seite, feld: 'tage' | 'grund', v: string) =>
    setWerte((alt) => ({ ...alt, [s]: { ...alt[s], [feld]: feld === 'tage' ? v.replace(/[^\d.,]/g, '') : v } }));

  const aufheben = () => {
    verzugZuordnen(run.id, a.stepId, a.durchlauf, []);
    toast('Zuordnung von Hand aufgehoben – es gilt wieder die Vorgabe.');
    onClose();
  };

  const speichern = () => {
    if (!zuSpeichern || (anteile.length === 0 && a.verzugZuordnung.length === 0)) {
      onClose();
    } else if (anteile.length === 0) {
      aufheben();
    } else {
      verzugZuordnen(run.id, a.stepId, a.durchlauf, anteile);
      toast('Zuordnung gespeichert.');
      onClose();
    }
  };

  return (
    <Modal
      titel="Verzug zuordnen"
      sub={`${ausfuehrungsName(a)} · ${max} ${e} gezählter Verzug`}
      onClose={verwerfen.schliessen}
      // Ein Klick daneben verwirft Tage und Gründe nicht
      klickDanebenSchliesst={false}
      footer={
        <>
          {a.verzugZuordnung.length > 0 ? (
            <button type="button" className={`btn ${fussText ? 'max-sm:mr-auto' : 'mr-auto'}`} onClick={aufheben}>
              Zuordnung aufheben
            </button>
          ) : null}
          {fussText ? <span className={`${sperrText ? 'pll-fehlt' : 'small muted'} pll-sperrgrund`}>{fussText}</span> : null}
          <button type="button" className="btn" onClick={verwerfen.schliessen}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={speichern} disabled={sperrText !== ''}>
            Speichern
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        {a.verzugZuordnung.length > 0 ? (
          <p className="small muted" style={{ margin: 0 }}>
            Vorgabe:{' '}
            {[...SEITEN, null]
              .filter((s) => tageDerSeite(vorgabe, s) > 0)
              .map((s) => `${s ? SEITE_LABEL[s] : 'Seite fehlt'} ${tageDerSeite(vorgabe, s)} ${e}`)
              .join(', ')}
          </p>
        ) : null}
        <div className="pl-zuordnen">
          <span className="pl-zuordnen-kopf">Seite</span>
          <span className="pl-zuordnen-kopf">Tage ({e})</span>
          <span className="pl-zuordnen-kopf pl-zuordnen-grund">Grund</span>
          {SEITEN.map((s) => (
            <ZuordnenZeile
              key={s}
              seite={s}
              tage={werte[s].tage}
              grund={werte[s].grund}
              pflicht={mehr[s]}
              onTage={(v) => setze(s, 'tage', v)}
              onGrund={(v) => setze(s, 'grund', v)}
            />
          ))}
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          {GRUND_TEXT}
        </p>
      </div>
      {verwerfen.frage}
    </Modal>
  );
}

function ZuordnenZeile({
  seite,
  tage,
  grund,
  pflicht,
  onTage,
  onGrund,
}: {
  seite: Seite;
  tage: string;
  grund: string;
  /** Die Seite trägt mehr als nach der Vorgabe. */
  pflicht: boolean;
  onTage: (v: string) => void;
  onGrund: (v: string) => void;
}) {
  return (
    <>
      <span>
        <SeiteBadge seite={seite} />
      </span>
      <TextInput
        value={tage}
        onChange={onTage}
        // Markiert, auch beim erneuten Klick – lostippen ersetzt die Zahl. Der Browser hebt eine Markierung erst nach
        // dem Klick auf; weggenommen wird sie deshalb schon beim Drücken. Was man durch Ziehen markiert, bleibt.
        onFocus={(e) => e.currentTarget.select()}
        onMouseDown={(e) => {
          if (e.button === 0) e.currentTarget.setSelectionRange(0, 0);
        }}
        onClick={(e) => {
          if (e.currentTarget.selectionStart === e.currentTarget.selectionEnd) e.currentTarget.select();
        }}
        // „2,5“ zählt als 2 – so steht es danach auch da
        onBlur={() => onTage(ganzeTage(tage))}
        inputMode="numeric"
        vorschlag="0"
        aria-label={`Tage ${SEITE_LABEL[seite]}`}
      />
      <span className="pl-zuordnen-grund">
        <TextInput
          value={grund}
          onChange={onGrund}
          placeholder={pflicht ? 'Grund (Pflicht)' : 'Grund'}
          aria-label={`Grund ${SEITE_LABEL[seite]}`}
        />
      </span>
    </>
  );
}

/**
 * Gleicher Basisplan: Beginn, Eingang Soll, geplantes Ende und Fristen stimmen
 * überein (ein Basisplan in Kalendertagen gilt als verschieden).
 */
function gleicherBasisplan(alt: Basisplan, neu: Basisplan, run: Pick<PlanRun, 'start'>): boolean {
  const fristenAlt = Object.entries(alt.fristen);
  return (
    alt.anker === neu.anker &&
    eingangSollDesBasisplans(alt, run) === neu.eingangSoll &&
    alt.planEnde === neu.planEnde &&
    alt.arbeitstage !== false &&
    fristenAlt.length === Object.keys(neu.fristen).length &&
    fristenAlt.every(([id, frist]) => neu.fristen[id] === frist)
  );
}

/**
 * Legt den Basisplan neu fest – nur mit Grund, protokolliert. Gerechnet wird
 * wie beim Speichern (`basisplanFestlegen` mit dem heutigen Stand); vorher
 * zeigt der Dialog, wie sich geplantes Ende und Verzug gegenüber der Basis
 * ändern (`terminnachweis` mit dem neuen Basisplan). Bliebe der Basisplan
 * gleich, gibt es nichts zu speichern.
 */
function BasisDialog({ run, nw, onClose }: { run: PlanRun; nw: Terminnachweis; onClose: () => void }) {
  const { data, basisNeuFestlegen } = useStore();
  const toast = useToast();
  const [grund, setGrund] = useState('');
  // Einmal je Stand gerechnet, nicht bei jedem Tastendruck im Feld „Grund“
  const { unveraendert, nachher } = useMemo(() => {
    const project = data.projects.find((p) => p.id === run.projectId);
    const doc = data.documents.find((d) => d.id === run.documentId);
    const neu = basisplanFestlegen(run, project, doc, '');
    if (run.basis && gleicherBasisplan(run.basis, neu, run)) return { unveraendert: true, nachher: nw };
    const rollen = data.roles.filter((r) => r.projectId === run.projectId);
    const kontakte = data.contacts.filter((c) => c.projectId === run.projectId);
    return { unveraendert: false, nachher: terminnachweis({ ...run, basis: neu }, project, rollen, kontakte, doc) };
  }, [run, nw, data.projects, data.documents, data.roles, data.contacts]);
  return (
    <Modal
      titel="Basis neu festlegen"
      sub={run.name}
      onClose={onClose}
      // Ein Klick daneben verwirft den getippten Grund nicht
      klickDanebenSchliesst={false}
      footer={
        unveraendert ? (
          <button type="button" className="btn" onClick={onClose}>
            Schließen
          </button>
        ) : (
          <>
            <button type="button" className="btn" onClick={onClose}>
              Abbrechen
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                if (!grund.trim()) {
                  toast('Bitte einen Grund angeben.');
                  return;
                }
                basisNeuFestlegen(run.id, grund);
                toast('Basisplan neu festgelegt.');
                onClose();
              }}
            >
              Neu festlegen
            </button>
          </>
        )
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <Callout ton="warn" icon="!">
          <p>
            Der Basisplan ist der Maßstab des Terminnachweises. Neu festgelegt, wird er mit dem heutigen Stand berechnet:
            Beginn am Eingang Soll des Eintrags (ohne Eingang Soll am Start des Planlaufs), mit den heutigen Schritten,
            Fristen und freien Tagen. Geänderte Fristen, zusätzliche Schritte, ein verschobenes Eingang Soll und geänderte
            freie Tage zählen danach nicht mehr als Verzug. Überschrittene Fristen, Nacharbeit und Soll von Hand bleiben
            im Terminnachweis.
          </p>
          <p className="mt-2">
            Erledigte Schritte behalten ihr Soll: Läge es mit den heutigen freien Tagen insgesamt später, steht der
            Unterschied als Zeitgewinn im Nachweis; läge es früher, zählt er zum Auftraggeber – in parallelen Blöcken
            steckt er im Verzug des Blocks.
          </p>
          <p className="mt-2">Der Vorgang wird mit Grund protokolliert.</p>
        </Callout>
        {unveraendert ? (
          <p className="small" style={{ margin: 0 }}>
            Der Basisplan bliebe unverändert – es wird nichts gespeichert.
          </p>
        ) : (
          <>
            <div className="stack small" style={{ gap: 4 }}>
              <span>
                Geplantes Ende: {formatDate(nw.basisEnde)} → <strong>{formatDate(nachher.basisEnde)}</strong>
              </span>
              <span>
                Verzug gegenüber Basis: {basisVerzugText(nw.gesamtverzug)} →{' '}
                <strong>{basisVerzugText(nachher.gesamtverzug)}</strong>
              </span>
            </div>
            {run.basis ? (
              <p className="small muted" style={{ margin: 0 }}>
                Bisher festgelegt am {zeitpunktText(run.basis.festgelegtAm)} ({run.basis.grund || 'ohne Grund'}).
              </p>
            ) : null}
            <Field label="Grund" full>
              <TextArea value={grund} onChange={setGrund} rows={3} placeholder="z.B. Frist im Lauf berichtigt" />
            </Field>
            <p className="small muted" style={{ margin: 0 }}>
              {GRUND_TEXT}
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Excel                                                               */
/* ------------------------------------------------------------------ */

const fett = (wert: string): Zelle => ({ wert, stil: { fett: true } });
const datum = (iso: string | null | undefined): Zelle => (iso ? { wert: iso, datum: true } : '');
/** Text mit weiteren Zeilen darunter in derselben Zelle – ohne sie der schlichte Text. */
const mitZeilen = (text: string, zeilen: string[]): Zelle =>
  zeilen.length > 0 ? { wert: [text, ...zeilen].join('\n'), stil: { umbruch: true } } : text;

/**
 * Eingang, Frist und Frist laut Basisplan in der Tabelle „Ausführungen“ – für
 * Excel und PDF gleich:
 * * Der erste Schritt mit Eingang Soll hat keine Frist; sein Termin ist das
 *   Eingang Soll („laut Eintrag“, wie im Planlauf „Eingang laut Eintrag“). Sein
 *   Eingang ist nur der Beginn des Laufs, daran wird nichts gemessen – er
 *   bleibt leer. Für die Basis gilt das, wenn auch der Basisplan mit einem
 *   Eingang Soll festgelegt ist.
 * * Nacharbeit und eingefügte Schritte stecken nicht im geplanten Ende: Die
 *   Basis ist dort „–“ (ebenso ohne Basisplan).
 */
function tabellenFrist(
  a: NachweisAusfuehrung,
  run: Pick<PlanRun, 'basis' | 'start'>,
): { eingang: ISODate | null; frist: number | string; basis: number | string } {
  const basisplan = a.art === 'regel' ? run.basis : null;
  const basisFrist = basisplan ? (a.basisFrist ?? '–') : '–';
  if (!a.mitEingangSoll) return { eingang: a.eingang, frist: a.frist, basis: basisFrist };
  const basisLautEintrag = basisplan !== null && eingangSollDesBasisplans(basisplan, run) !== null;
  return { eingang: null, frist: 'laut Eintrag', basis: basisLautEintrag ? 'laut Eintrag' : basisFrist };
}

/** Die Blätter des Terminnachweises: Ausführungen, Verzug je Seite, Erinnerungen, Protokoll. `vorgaenger`: `vorgaengerText`. */
export function nachweisBlaetter(
  project: Project,
  run: PlanRun,
  doc: PlanDocument | undefined,
  nw: Terminnachweis,
  kontakte: Contact[],
  vorgaenger = '',
): Blatt[] {
  const e = AT;
  const nameVon = (schluessel: string) => {
    const a = nw.ausfuehrungen.find((x) => x.schluessel === schluessel);
    return a ? [a.name, a.durchlauf] : ['', ''];
  };

  const ausfuehrungen: Blatt = {
    name: 'Ausführungen',
    fixierteZeilen: 1,
    querformat: true,
    zeilen: [
      [
        'Schritt',
        'Funktion',
        'Person',
        'Seite',
        'Durchlauf',
        'Art',
        'Zustand',
        'Eingang',
        'Eingang geschätzt',
        `Frist (${e})`,
        `Frist Basis (${e})`,
        'Soll',
        'Soll von Hand',
        'Ist bzw. voraussichtlich',
        `Dauer (${e})`,
        `Abweichung (${e})`,
        'Antwort',
        'Ursache der Nacharbeit',
        'Terminwirksam',
      ],
      ...nw.ausfuehrungen.map((a): Zelle[] => {
        const { eingang, frist, basis } = tabellenFrist(a, run);
        return [
          a.name,
          a.roleName,
          a.kontaktName,
          a.seite ? SEITE_LABEL[a.seite] : 'Seite fehlt',
          a.durchlauf,
          AUSFUEHRUNGS_ART_LABEL[a.art],
          ZUSTAND_LABEL[a.zustand],
          datum(eingang),
          eingang && a.eingangGeschaetzt ? 'ja' : '',
          frist,
          basis,
          datum(a.soll),
          a.sollManuell ? (a.sollGrund ? `ja – ${a.sollGrund}` : 'ja') : '',
          datum(a.ist),
          a.dauer ?? '',
          a.abweichung,
          antwortSpalte(a),
          mitUrsache(a) ? SEITE_LABEL[a.nacharbeitSeite ?? 'planer'] : '',
          a.terminwirksam ? 'ja' : 'nein',
        ];
      }),
    ],
  };

  const uebernommen = uebernahmeHinweis(run, nw);
  const freieTage = freieTageText(project, run, nw);
  const verzug: Blatt = {
    name: 'Verzug je Seite',
    kopfzeileFett: false,
    zeilen: [
      [fett('Terminnachweis'), run.name],
      ['Projekt', [project.nummer, project.name].filter(Boolean).join(' · ')],
      ['Eintrag', doc ? [doc.nummer, doc.titel].filter(Boolean).join(' · ') : ''],
      ...(vorgaenger ? [['Vorgänger', vorgaenger]] : []),
      ['Stand', datum(today())],
      ['Geplantes Ende (Basis)', datum(nw.basisEnde)],
      [nw.endeIstPrognose ? 'Ende voraussichtlich' : 'Ende', datum(nw.ende)],
      [`Gesamtverzug (${e})`, nw.gesamtverzug ?? ''],
      ...(freieTage ? [['Freie Tage', { wert: freieTage, stil: { umbruch: true } }] as Zelle[]] : []),
      [],
      [fett('Seite'), fett(`Tage (${e})`)],
      ...SEITEN.map((s): Zelle[] => [SEITE_LABEL[s], nw.summen[s]]),
      ['Seite fehlt', nw.seiteFehlt],
      ['Zeitgewinn', nw.zeitgewinn ? -nw.zeitgewinn : 0],
      ['Nicht erklärt', nw.nichtErklaert ?? ''],
      [],
      [fett('Posten')],
      [fett('Schritt'), fett('Durchlauf'), fett('Art'), fett('Beschreibung'), fett(`Tage (${e})`), fett('davon gezählt'), fett('Seite (Vorgabe)'), fett('voraussichtlich')],
      ...(uebernommen ? [['', '', '', { wert: uebernommen, stil: { umbruch: true } }] as Zelle[]] : []),
      // „Kalender geändert“ des Laufs: mehr Tage beim Auftraggeber, weniger als Zeitgewinn (negativ, ohne Seite)
      ...kalenderAngaben(nw, run).map((k): Zelle[] => [
        '',
        '',
        k.label,
        mitZeilen(k.hoechstens ? `${k.text} – ${k.wert}` : k.text, k.zeilen),
        k.tage,
        k.tage,
        k.tage > 0 ? SEITE_LABEL.auftraggeber : '',
        '',
      ]),
      ...nw.posten.map((p): Zelle[] => [
        ...nameVon(p.schluessel),
        POSTEN_ART_LABEL[p.art],
        mitZeilen(p.text, kalenderZeilenAmPosten(p, nw, run)),
        p.art === 'zeitgewinn' ? -p.tage : p.tage,
        p.art === 'zeitgewinn' ? -p.gezaehlt : p.gezaehlt,
        p.seite ? SEITE_LABEL[p.seite] : p.art === 'zeitgewinn' ? '' : 'Seite fehlt',
        p.prognose ? 'ja' : '',
      ]),
      [],
      [fett('Zurechnung')],
      [fett('Schritt'), fett('Durchlauf'), fett('Seite'), fett(`Tage (${e})`), fett('von Hand'), fett('Grund')],
      // „Kalender geändert“ des Laufs gehört keiner Ausführung, zählt aber zum Auftraggeber
      ...(nw.kalenderLauf > 0
        ? [[POSTEN_ART_LABEL.kalender, '', SEITE_LABEL.auftraggeber, nw.kalenderLauf, '', ''] as Zelle[]]
        : []),
      ...nw.verteilung.map((v): Zelle[] => [
        ...nameVon(v.schluessel),
        v.seite ? SEITE_LABEL[v.seite] : 'Seite fehlt',
        v.tage,
        v.hand ? 'ja' : '',
        v.grund ?? '',
      ]),
      // Die Ursache nach einer Antwort steht im Blatt „Ausführungen“, die nach „Wieder öffnen“ gehört zu keiner
      ...(nw.oeffnungen.length > 0
        ? [
            [],
            [fett('Ursache der erneuten Bearbeitung')],
            [fett('Schritt'), fett('Durchlauf'), fett('Seite'), fett('Anlass')],
            ...nw.oeffnungen.map((o): Zelle[] => [o.name, o.durchlauf, SEITE_LABEL[o.seite], oeffnungText(o)]),
          ]
        : []),
      ...(nw.warnungen.length > 0 ? [[], [fett('Hinweise')], ...nw.warnungen.map((w): Zelle[] => [w])] : []),
    ],
  };

  const erinnerungen: Blatt = {
    name: 'Erinnerungen',
    fixierteZeilen: 1,
    zeilen: [
      ['Schritt', 'Durchlauf', 'Zeitpunkt', 'Person', 'An', 'Betreff', 'Anlass', 'Weg'],
      ...run.steps
        .flatMap((s) => (s.erinnerungen ?? []).map((er) => ({ s, er })))
        .sort((x, y) => x.er.zeitpunkt.localeCompare(y.er.zeitpunkt))
        .map(({ s, er }): Zelle[] => [
          s.name,
          er.durchlauf ?? '',
          zeitpunktText(er.zeitpunkt),
          erinnerungPerson(er, kontakte),
          er.an,
          er.betreff,
          er.anlass ? EMAIL_ANLASS_LABEL[er.anlass] : '',
          WEG_LABEL[er.weg] ?? er.weg,
        ]),
    ],
  };

  const protokoll: Blatt = {
    name: 'Protokoll',
    fixierteZeilen: 1,
    zeilen: [
      ['Zeitpunkt', 'Bearbeiter', 'Schritt', 'Eintrag'],
      ...(run.protokoll ?? []).map((p): Zelle[] => [
        zeitpunktText(p.zeitpunkt),
        p.bearbeiter,
        p.stepId ? (run.steps.find((s) => s.id === p.stepId)?.name ?? '') : '',
        protokollText(p),
      ]),
    ],
  };

  return [ausfuehrungen, verzug, erinnerungen, protokoll];
}

/* ------------------------------------------------------------------ */
/* PDF                                                                 */
/* ------------------------------------------------------------------ */

/** Kapitel der PDF-Fassung, im Dialog vor der Ausgabe einzeln wählbar. Kopf und Fuß stehen immer darin. */
export type NachweisKapitel = 'uebersicht' | 'verzug' | 'nacharbeit' | 'basis' | 'ausfuehrungen' | 'erinnerungen' | 'protokoll';

const ALLE_KAPITEL: NachweisKapitel[] = ['uebersicht', 'verzug', 'nacharbeit', 'basis', 'ausfuehrungen', 'erinnerungen', 'protokoll'];

/** Zuletzt abgewählte Kapitel – gelten für die nächste Ausgabe, solange die Seite offen ist. */
let abgewaehlt = new Set<NachweisKapitel>();

/** Entscheidungen, die Nacharbeit auslösten – eine offene hat noch keine Ursache, ihre Antwort nimmt nur die Prognose an. */
const mitUrsache = (a: NachweisAusfuehrung) => a.antwortNacharbeit && (a.zustand === 'erledigt' || a.zustand === 'uebersprungen');
const nacharbeitVon = (nw: Terminnachweis) => nw.ausfuehrungen.filter(mitUrsache);
const erinnerungenVon = (run: PlanRun) =>
  run.steps
    .flatMap((s) => (s.erinnerungen ?? []).map((er) => ({ s, er })))
    .sort((x, y) => x.er.zeitpunkt.localeCompare(y.er.zeitpunkt));

/** „Nachweis als PDF“: Kapitel ankreuzen, dann den Druckdialog öffnen. */
function NachweisPdfDialog({
  project,
  run,
  doc,
  nw,
  kontakte,
  vorgaenger,
  dateiname,
  alleVorgabe,
  onClose,
}: {
  project: Project;
  run: PlanRun;
  doc: PlanDocument | undefined;
  nw: Terminnachweis;
  kontakte: Contact[];
  vorgaenger: string;
  dateiname: string;
  /** Ausführungen ohne gezählte Posten – vorgewählt, wenn sie in der Karte aufgeklappt sind. */
  alleVorgabe: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const { gruppen, gezaehlt } = postenGruppen(nw);
  const anzahl: Partial<Record<NachweisKapitel, number>> = {
    nacharbeit: nacharbeitVon(nw).length + nw.oeffnungen.length,
    ausfuehrungen: nw.ausfuehrungen.length,
    erinnerungen: erinnerungenVon(run).length,
    protokoll: (run.protokoll ?? []).length,
  };
  // Leere Kapitel sind nicht wählbar
  const verfuegbar = ALLE_KAPITEL.filter((k) => anzahl[k] === undefined || anzahl[k]! > 0);
  const [wahl, setWahl] = useState<Set<NachweisKapitel>>(() => new Set(verfuegbar.filter((k) => !abgewaehlt.has(k))));
  const [alle, setAlle] = useState(alleVorgabe);
  const [logo, setLogo] = useState('');
  useEffect(() => {
    let aktiv = true;
    void bildAlsDatenUrl(DRUCK_LOGO).then((url) => aktiv && setLogo(url));
    return () => {
      aktiv = false;
    };
  }, []);

  const KAPITEL: { id: NachweisKapitel; label: string; hinweis: string }[] = [
    { id: 'uebersicht', label: 'Übersicht', hinweis: 'Geplantes Ende, Ende, Gesamtverzug, Verzug je Seite und Hinweise' },
    { id: 'verzug', label: 'Verzug je Ausführung', hinweis: 'Posten mit Seiten und Tagen' },
    { id: 'nacharbeit', label: 'Ursache der Nacharbeit', hinweis: nw.oeffnungen.length > 0 ? 'Seite je Entscheidung und je „Wieder öffnen“' : 'Seite je Entscheidung' },
    { id: 'basis', label: 'Basisplan', hinweis: 'Festgelegt am, Beginn, geplantes Ende' },
    { id: 'ausfuehrungen', label: 'Ausführungen', hinweis: 'Tabelle aller Schritte und Durchläufe' },
    { id: 'erinnerungen', label: 'Erinnerungen', hinweis: 'Vorbereitete E-Mails' },
    { id: 'protokoll', label: 'Protokoll', hinweis: 'Änderungsprotokoll des Planlaufs' },
  ];

  const umschalten = (k: NachweisKapitel) =>
    setWahl((alt) => {
      const neu = new Set(alt);
      if (neu.has(k)) neu.delete(k);
      else neu.add(k);
      return neu;
    });

  const drucken = () => {
    abgewaehlt = new Set(verfuegbar.filter((k) => !wahl.has(k)));
    const inhalt = nachweisHtml(project, run, doc, nw, { kapitel: wahl, alle, logo, kontakte, vorgaenger });
    druckeHtml(dateiname, inhalt, NACHWEIS_STIL + SEITENZAHL_IM_RAND, { titelAlsDateiname: true });
    toast('Druckdialog geöffnet – dort „Als PDF sichern“ wählen.');
    onClose();
  };

  const haken = { width: 15, height: 15, accentColor: 'var(--accent)', flex: 'none' } as const;

  return (
    <Modal
      titel="Terminnachweis als PDF"
      sub={run.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={drucken} disabled={wahl.size === 0}>
            <Icon name="export" size={14} /> PDF erstellen
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <p className="small muted" style={{ margin: 0 }}>
          Welche Kapitel soll die PDF enthalten? Der Kopf mit Projekt, Stand, Basisplan, Ende und Gesamtverzug steht immer darin.
        </p>
        <div className="card">
          {KAPITEL.filter((k) => verfuegbar.includes(k.id)).map((k) => (
            <div key={k.id}>
              <label className="list-row clickable" style={{ cursor: 'pointer' }}>
                <input type="checkbox" checked={wahl.has(k.id)} onChange={() => umschalten(k.id)} style={haken} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong>{k.label}</strong>
                  {anzahl[k.id] !== undefined ? <span className="small tertiary"> · {anzahl[k.id]}</span> : null}
                  <span className="small tertiary" style={{ display: 'block' }}>
                    {k.hinweis}
                  </span>
                </span>
              </label>
              {k.id === 'verzug' && wahl.has('verzug') && gruppen.length > gezaehlt.length ? (
                <label className="list-row clickable" style={{ cursor: 'pointer', paddingLeft: 46 }}>
                  <input type="checkbox" checked={alle} onChange={() => setAlle((a) => !a)} style={haken} />
                  <span className="small" style={{ flex: 1, minWidth: 0 }}>
                    {OHNE_GEZAEHLTE_TEXT} ({gruppen.length - gezaehlt.length})
                  </span>
                </label>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

/**
 * Gestaltung der PDF-Fassung: die des Exports der Planläufe (`EXPORT_STIL`,
 * Badges in den Farben der Oberfläche) und dazu Kennzahlen und Zeilen wie in
 * der Karte „Terminnachweis“. Ein Dokument mit fester, heller Gestaltung.
 */
export const NACHWEIS_STIL = `${EXPORT_STIL}
  @page { margin-top: 18mm; }
  .badge.purple { background: rgba(155,81,224,.14); color: #7b3fb8; }
  h2.abschnitt { font-size: 11pt; margin: 6mm 0 2mm; page-break-after: avoid; break-after: avoid; }
  .kennzahlen { display: grid; grid-template-columns: repeat(auto-fit, minmax(32mm, 1fr)); gap: 3mm 5mm;
    padding: 3mm 0 1mm; }
  .kennzahl { display: flex; flex-direction: column; gap: .6mm; }
  .kennzahl-label { font-size: 8pt; color: #8e8e93; }
  .kennzahl-wert { font-size: 14pt; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .kennzahl.rot .kennzahl-wert { color: #c9261c; }
  .kennzahl.orange .kennzahl-wert { color: #b26a00; }
  .kennzahl.gruen .kennzahl-wert { color: #1f7a37; }
  .hinweise { margin: 3mm 0 0; padding: 2.5mm 3.5mm; border-radius: 3mm; background: rgba(255,149,0,.1); color: #8a5300; }
  .posten { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1.5mm 5mm; padding: 2.5mm 0;
    border-bottom: 1px solid rgba(0,0,0,.08); break-inside: avoid; page-break-inside: avoid; }
  .posten:last-child { border-bottom: none; }
  .posten-text { display: flex; flex-direction: column; gap: .8mm; min-width: 0; overflow-wrap: anywhere; color: #3a3a3c; }
  .posten-text .name { display: flex; flex-wrap: wrap; align-items: center; gap: 1.5mm; color: #1d1d1f; }
  .seiten { display: flex; flex-wrap: wrap; gap: 1.2mm; justify-content: flex-end; align-items: flex-start; }
  .aufgefangen { color: #8e8e93; text-decoration: line-through; }
  .frueher { color: #1f7a37; }
  table.tabelle { font-size: 8pt; }
  table.tabelle th { font-size: 7.5pt; font-weight: 600; color: #8e8e93; text-transform: none; letter-spacing: 0;
    border-bottom: 1px solid rgba(0,0,0,.12); padding: 1.5mm 2mm; white-space: nowrap; }
  table.tabelle td { padding: 1.5mm 2mm; border-bottom: 1px solid rgba(0,0,0,.08); vertical-align: top; }
  table.tabelle td.zahl { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  table.tabelle td.schritt { min-width: 34mm; }
  table.tabelle td.person { min-width: 24mm; }
  tr.prognose td { color: #8e8e93; }
  /* Die Schlusszeile steht nicht allein auf einer Seite */
  .fuss { break-before: avoid; page-break-before: avoid; }
`;

const badgeHtml = (text: string, ton = '') => `<span class="badge ${ton}">${html(text)}</span>`;
const datumHtml = (iso: string | null | undefined) => (iso ? formatDate(iso) : '–');
/** Weitere Textzeilen unter einem Posten, maskiert. */
const zeilenHtml = (zeilen: string[]) => zeilen.map((z) => `<span>${html(z)}</span>`).join('');

/** Eine Posten-Zeile wie `PostenZeile` in der Karte. */
function postenHtml(p: NachweisPosten, a: NachweisAusfuehrung): string {
  const { ton, tage, zusatz } = postenTage(p, a);
  const label = POSTEN_ART_LABEL[p.art];
  return `<span>${html(p.text.startsWith(label) ? p.text : `${label}: ${p.text}`)} – ${
    ton === 'gezaehlt' ? `<b>${html(tage)}</b>` : `<span class="${ton}">${html(tage)}</span>`
  }${html(zusatz + seitenZusatz(p))}</span>`;
}

/**
 * Der Terminnachweis als HTML für den Druckdialog – oben wie die Karte
 * (Kennzahlen, Verzug je Ausführung, Ursache der Nacharbeit, Basisplan),
 * darunter die Tabellen der Excel-Fassung (Ausführungen, Erinnerungen,
 * Protokoll). `kapitel`: die gewählten (ohne Angabe alle); `alle`: auch
 * Ausführungen ohne gezählte Posten; `logo`: Logo oben rechts auf jeder
 * Seite als `data:`-Adresse (`bildAlsDatenUrl(DRUCK_LOGO)`); `kontakte`: die
 * des Projekts, für die Firma hinter dem Namen in den Erinnerungen;
 * `vorgaenger`: der Lauf davor für den Kopf (`vorgaengerText`).
 */
export function nachweisHtml(
  project: Project,
  run: PlanRun,
  doc: PlanDocument | undefined,
  nw: Terminnachweis,
  {
    kapitel,
    alle = false,
    logo = '',
    kontakte = [],
    vorgaenger = '',
  }: { kapitel?: Set<NachweisKapitel>; alle?: boolean; logo?: string; kontakte?: Contact[]; vorgaenger?: string } = {},
): string {
  const mit = (k: NachweisKapitel) => !kapitel || kapitel.has(k);
  const e = AT;
  const kennzahl = (label: string, wert: string, ton = '') =>
    `<div class="kennzahl ${ton}"><span class="kennzahl-label">${html(label)}</span><span class="kennzahl-wert">${html(wert)}</span></div>`;

  // Der Kopf steht immer darin: Plan, Basis und Ende – auch ohne das Kapitel „Übersicht“.
  // Der Tag der Festlegung in Ortszeit wie in Karte und Excel (der Zeitstempel ist UTC)
  const basisZeile = run.basis
    ? `Basisplan vom ${formatDate(toISO(new Date(run.basis.festgelegtAm)))} · geplantes Ende ${datumHtml(nw.basisEnde)}`
    : 'Ohne Basisplan';
  const kopf = `<div class="kopf">
    <h1>Terminnachweis · ${html(run.name)}</h1>
    <div class="meta">${html([project.nummer, project.name].filter(Boolean).join(' · '))}${
      doc ? ` · ${html([doc.nummer, doc.titel].filter(Boolean).join(' · '))}` : ''
    } · Stand: ${formatDate(today())}</div>
    <div class="meta">${html(
      `${basisZeile} · ${nw.endeIstPrognose ? 'Ende voraussichtlich' : 'Ende'} ${datumHtml(nw.ende)}${
        nw.gesamtverzug === null ? '' : ` · Gesamtverzug ${zahlText(nw.gesamtverzug)} ${e}`
      }`,
    )}</div>${vorgaenger ? `<div class="meta">Vorgänger ${html(vorgaenger)}</div>` : ''}
  </div>`;

  const summen = `<div class="kennzahlen">${[
    kennzahl('Geplantes Ende (Basis)', datumHtml(nw.basisEnde)),
    kennzahl(nw.endeIstPrognose ? 'Ende voraussichtlich' : 'Ende', datumHtml(nw.ende)),
    kennzahl(
      'Gesamtverzug',
      nw.gesamtverzug === null ? '–' : `${zahlText(nw.gesamtverzug)} ${e}`,
      nw.gesamtverzug !== null && nw.gesamtverzug > 0 ? 'rot' : nw.gesamtverzug !== null && nw.gesamtverzug < 0 ? 'gruen' : '',
    ),
    ...SEITEN.map((s) => kennzahl(SEITE_LABEL[s], `${nw.summen[s]} ${e}`)),
    nw.seiteFehlt > 0 ? kennzahl('Seite fehlt', `${nw.seiteFehlt} ${e}`, 'orange') : '',
    nw.zeitgewinn > 0 ? kennzahl('Zeitgewinn', `−${nw.zeitgewinn} ${e}`, 'gruen') : '',
    nw.nichtErklaert ? kennzahl('Nicht erklärt', `${zahlText(nw.nichtErklaert)} ${e}`, 'orange') : '',
  ].join('')}</div>${
    nw.warnungen.length > 0 ? `<div class="hinweise">${nw.warnungen.map((w) => `<div>${html(w)}</div>`).join('')}</div>` : ''
  }`;

  // Verzug je Ausführung – dieselbe Auswahl wie in der Karte
  const { gruppen, gezaehlt } = postenGruppen(nw);
  const sichtbar = alle ? gruppen : gezaehlt;
  // „Kalender geändert“ für den Lauf als Ganzes – keiner Ausführung zugeordnet, beim Auftraggeber (weniger Tage: gewonnen)
  const kalender = kalenderAngaben(nw, run)
    .map(
      (k) => `<div class="posten"><div class="posten-text"><strong>${html(k.label)}</strong><span>${html(k.text)} – ${
        k.tage < 0 ? `<span class="frueher">${html(k.wert)}</span>` : `<b>${html(k.wert)}</b>`
      }</span>${zeilenHtml(k.zeilen)}</div><div class="seiten">${
        k.tage > 0 ? badgeHtml(`${SEITE_LABEL.auftraggeber} ${k.tage} ${e}`) : ''
      }</div></div>`,
    )
    .join('');
  const uebernommen = uebernahmeHinweis(run, nw);
  const verzug =
    sichtbar.length === 0 && !kalender
      ? `<p class="grau">${html(ohnePostenText(run, nw))}</p>`
      : kalender +
        sichtbar
          .map(({ a, posten }) => {
            const verteilt = nw.verteilung.filter((v) => v.schluessel === a.schluessel);
            const seiten = verteilt
              .map((v) =>
                v.seite
                  ? badgeHtml(`${SEITE_LABEL[v.seite]} ${v.tage} ${e}${v.hand ? ' · von Hand' : ''}`, v.hand ? 'blue' : '')
                  : badgeHtml(`Seite fehlt ${v.tage} ${e}`, 'gelb'),
              )
              .join('');
            return `<div class="posten"><div class="posten-text">
              <span class="name"><strong>${html(ausfuehrungsName(a))}</strong>${
                a.art !== 'regel' ? badgeHtml(AUSFUEHRUNGS_ART_LABEL[a.art], a.art === 'nacharbeit' ? 'purple' : 'orange') : ''
              }${offenAbzeichen(a) ? badgeHtml(offenAbzeichen(a)) : ''}</span>
              ${posten.map((p) => postenHtml(p, a) + zeilenHtml(kalenderZeilenAmPosten(p, nw, run))).join('')}
              ${
                a.ausloeser
                  ? `<span>ausgelöst durch „${html(a.ausloeser.name)}“${a.ausloeser.ausgang ? ` (${html(a.ausloeser.ausgang)})` : ''}</span>`
                  : ''
              }
              ${zeilenHtml(verteilt.filter((v) => v.hand).map(zuordnungsText))}
            </div><div class="seiten">${seiten}</div></div>`;
          })
          .join('');

  const nacharbeit = nacharbeitVon(nw);
  const ursacheZeile = (a: Pick<NachweisAusfuehrung, 'name' | 'durchlauf'>, text: string, seite: Seite) =>
    `<div class="posten"><div class="posten-text"><strong>${html(ausfuehrungsName(a))}</strong><span>${html(text)}</span></div><div class="seiten">${badgeHtml(SEITE_LABEL[seite])}</div></div>`;
  const ursache =
    nacharbeit.length + nw.oeffnungen.length === 0
      ? ''
      : `<h2 class="abschnitt">Ursache der Nacharbeit</h2>${nacharbeit
          .map((a) => ursacheZeile(a, ursacheText(a), a.nacharbeitSeite ?? 'planer'))
          .join('')}${nw.oeffnungen.map((o) => ursacheZeile(o, oeffnungText(o), o.seite)).join('')}`;

  const basis = `<h2 class="abschnitt">Basisplan</h2><p class="mittel">${basisplanZeilen(project, run, nw).map(html).join('<br>')}</p>`;

  const ausfuehrungen = `<h2 class="abschnitt">Ausführungen</h2><table class="tabelle"><thead><tr>
    <th>Schritt</th><th title="Durchlauf">Dl.</th><th>Art</th><th>Zustand</th><th>Funktion</th><th>Person</th><th>Seite</th>
    <th>Eingang</th><th>Frist (${e})</th><th>Basis (${e})</th><th>Soll</th><th>Ist bzw. voraussichtlich</th>
    <th>Dauer (${e})</th><th>Abweichung (${e})</th><th>Antwort</th></tr></thead><tbody>${nw.ausfuehrungen
    .map((a) => {
      const { eingang, frist, basis: basisFrist } = tabellenFrist(a, run);
      return `<tr${a.zustand === 'prognose' ? ' class="prognose"' : ''}>
        <td class="schritt">${html(a.name)}</td><td class="zahl">${a.durchlauf}</td><td>${html(AUSFUEHRUNGS_ART_LABEL[a.art])}</td>
        <td>${html(ZUSTAND_LABEL[a.zustand])}</td><td>${html(a.roleName || '–')}</td><td class="person">${html(a.kontaktName || '–')}</td>
        <td>${a.seite ? html(SEITE_LABEL[a.seite]) : badgeHtml('Seite fehlt', 'gelb')}</td>
        <td class="zahl">${datumHtml(eingang)}${eingang && a.eingangGeschaetzt ? ' <span class="grau">(geschätzt)</span>' : ''}</td>
        <td class="zahl">${html(frist)}</td><td class="zahl">${html(basisFrist)}</td>
        <td class="zahl">${datumHtml(a.soll)}${a.sollManuell ? ' <span class="grau">(von Hand)</span>' : ''}</td>
        <td class="zahl">${datumHtml(a.ist)}</td><td class="zahl">${a.dauer === null ? '–' : zahlText(a.dauer)}</td>
        <td class="zahl${a.abweichung > 0 ? ' ueberfaellig' : a.abweichung < 0 ? ' erledigt' : ''}">${zahlText(a.abweichung)}</td>
        <td>${html(antwortSpalte(a))}</td></tr>`;
    })
    .join('')}</tbody></table>`;

  const erinnerungenListe = erinnerungenVon(run);
  const erinnerungen =
    erinnerungenListe.length === 0
      ? ''
      : `<h2 class="abschnitt">Erinnerungen</h2><table class="tabelle"><thead><tr><th>Schritt</th><th title="Durchlauf">Dl.</th>
        <th>Zeitpunkt</th><th>Person</th><th>An</th><th>Betreff</th><th>Anlass</th><th>Weg</th></tr></thead><tbody>${erinnerungenListe
          .map(
            ({ s, er }) => `<tr><td>${html(s.name)}</td><td class="zahl">${er.durchlauf ?? ''}</td><td>${html(
              zeitpunktText(er.zeitpunkt),
            )}</td><td>${html(erinnerungPerson(er, kontakte))}</td><td>${html(er.an)}</td><td>${html(er.betreff)}</td><td>${html(
              er.anlass ? EMAIL_ANLASS_LABEL[er.anlass] : '',
            )}</td><td>${html(WEG_LABEL[er.weg] ?? er.weg)}</td></tr>`,
          )
          .join('')}</tbody></table>`;

  const protokollListe = run.protokoll ?? [];
  const protokoll =
    protokollListe.length === 0
      ? ''
      : `<h2 class="abschnitt">Protokoll</h2><table class="tabelle"><thead><tr><th>Zeitpunkt</th><th>Bearbeiter</th>
        <th>Schritt</th><th>Eintrag</th></tr></thead><tbody>${protokollListe
          .map(
            (p) => `<tr><td style="white-space:nowrap">${html(zeitpunktText(p.zeitpunkt))}</td><td>${html(p.bearbeiter)}</td><td>${html(
              p.stepId ? (run.steps.find((s) => s.id === p.stepId)?.name ?? '') : '',
            )}</td><td>${html(protokollText(p))}</td></tr>`,
          )
          .join('')}</tbody></table>`;

  const fuss = `<p class="fuss">Erzeugt mit KaPlan am ${formatDate(today())}. Verzug gegenüber dem Basisplan in Arbeitstagen; ${
    run.status === 'abgebrochen'
      ? 'beim Abbruch offene Schritte stehen mit dem Abbruchtag'
      : 'Termine künftiger Schritte sind voraussichtlich (grau)'
  }.${
    sichtbar.length === gruppen.length || !mit('verzug') ? '' : ' Unter „Verzug je Ausführung“ stehen nur Ausführungen mit gezählten Posten.'
  }</p>`;

  return [
    logo ? `<style>${logoImSeitenrand(logo)}</style>` : '',
    kopf,
    mit('uebersicht') ? summen : '',
    mit('verzug')
      ? `<h2 class="abschnitt">Verzug je Ausführung</h2>${uebernommen ? `<p class="mittel">${html(uebernommen)}</p>` : ''}${verzug}`
      : '',
    mit('nacharbeit') ? ursache : '',
    mit('basis') ? basis : '',
    mit('ausfuehrungen') ? ausfuehrungen : '',
    mit('erinnerungen') ? erinnerungen : '',
    mit('protokoll') ? protokoll : '',
    fuss,
  ].join('');
}
