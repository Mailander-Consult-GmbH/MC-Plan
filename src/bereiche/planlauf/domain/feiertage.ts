/**
 * Freie Tage eines Projekts (`ProjectSettings.feiertage`): gesetzliche
 * Feiertage – immer die Baden-Württembergs (`feiertageBadenWuerttemberg` in
 * src/shared/dates.ts) – und von Hand eingetragene freie Zeiträume, etwa eine
 * Sperrpause. Gespeichert wird beides als Liste einzelner Tage im
 * vorhandenen Feld, und nur Tage von Montag bis Freitag – nur sie ändern die
 * Zählung in Arbeitstagen. Einen Zeitraum als Datensatz gibt es nicht: Tage,
 * zwischen denen allein Wochenenden und eingetragene Feiertage liegen, stehen
 * in der Anzeige zusammengefasst (`freieTageGliedern`). Seine freiwillige
 * Bezeichnung steht am ersten Tag (`ProjectSettings.freieTageNamen`,
 * `namenBereinigen`).
 *
 * Neue Projekte beginnen mit den Feiertagen des laufenden und der zwei
 * folgenden Jahre (`vorgabeFeiertage` – Anlegen, „Übernehmen in …“,
 * Demodaten); vorhandene Projekte werden nie still ergänzt, das verschöbe
 * laufende Planläufe. Für sie gibt es den Hinweis `fehlendeFeiertagsjahre`
 * und den Dialog „Feiertage übernehmen …“, der vorher zeigt, welche offenen
 * Schritte sich verschieben (`verschiebungenDurchFreieTage`).
 */
import { addDays, feiertageBadenWuerttemberg, formatDate, istWochenende, parseISO, type Feiertag } from '../../../shared/dates';
import { aktuelleSchritte, istErledigt } from './ablauf';
import { recalcRun } from './engine';
import { istAktuellerLauf, type AppData, type ID, type ISODate, type Project } from './types';

/** Jahr eines ISO-Datums. */
export function jahrVon(iso: ISODate): number {
  return Number(iso.slice(0, 4));
}

/**
 * Die gesetzlichen Feiertage Baden-Württembergs der Jahre `von` bis `bis`
 * (einschließlich), nach Datum – auch die am Wochenende. Fallen zwei auf
 * denselben Tag, steht er einmal mit beiden Namen.
 */
export function feiertageDerJahre(von: number, bis: number): Feiertag[] {
  const nachTag = new Map<ISODate, string[]>();
  for (let jahr = von; jahr <= bis; jahr++) {
    for (const f of feiertageBadenWuerttemberg(jahr)) nachTag.set(f.datum, [...(nachTag.get(f.datum) ?? []), f.name]);
  }
  return [...nachTag.entries()].map(([datum, namen]) => ({ datum, name: namen.join(' und ') }));
}

/** Die Feiertage der Jahre, die die Zählung ändern: nur die von Montag bis Freitag. */
export function feiertageMoBisFr(von: number, bis: number): ISODate[] {
  return feiertageDerJahre(von, bis)
    .map((f) => f.datum)
    .filter((d) => !istWochenende(d));
}

/** Feiertage am Jahreswechsel (Monat-Tag) – eine Pause über Weihnachten und Neujahr enthält sie. */
const AM_JAHRESWECHSEL = ['01-01', '01-06', '12-25', '12-26'];

/**
 * Hat ein Projekt die Feiertage eines Jahres eingetragen? Maßgeblich ist, ob
 * einer der Feiertage Baden-Württembergs von Montag bis Freitag außerhalb des
 * Jahreswechsels unter seinen freien Tagen steht: Eine Pause über den
 * Jahreswechsel (etwa 21.12.–05.01.) enthält Neujahr, ohne dass die übrigen
 * Feiertage des Jahres eingetragen wären. Für den Hinweis
 * `fehlendeFeiertagsjahre` und den Terminrechner (`terminrechnerFeiertage`).
 */
export function feiertageEingetragen(eingetragen: ReadonlySet<ISODate>, jahr: number): boolean {
  return feiertageMoBisFr(jahr, jahr).some((d) => !AM_JAHRESWECHSEL.includes(d.slice(5)) && eingetragen.has(d));
}

/**
 * Freie Tage eines neuen Projekts: die Feiertage Baden-Württembergs von
 * Montag bis Freitag im laufenden und in den zwei folgenden Jahren.
 */
export function vorgabeFeiertage(heute: ISODate): ISODate[] {
  const jahr = jahrVon(heute);
  return feiertageMoBisFr(jahr, jahr + 2);
}

/** Die Tage von Montag bis Freitag im Zeitraum `von`–`bis` (einschließlich); leer, wenn `bis` vor `von` liegt. */
export function zeitraumTage(von: ISODate, bis: ISODate): ISODate[] {
  if (!parseISO(von) || !parseISO(bis) || bis < von) return [];
  const tage: ISODate[] = [];
  // Höchstens gut drei Jahre – ein Tippfehler im Jahr soll keine Tausende Tage eintragen
  for (let d = von, i = 0; d <= bis && i < 1200; d = addDays(d, 1), i++) if (!istWochenende(d)) tage.push(d);
  return tage;
}

/**
 * Ein Eintrag der Anzeige: ein Feiertag mit Namen, ein einzelner freier Tag
 * oder ein Zeitraum – diese beiden mit ihrer freiwilligen Bezeichnung (mehrere
 * zusammengefasste mit „ · “ verbunden).
 */
export type FreierEintrag =
  | { art: 'feiertag'; datum: ISODate; name: string; tage: ISODate[] }
  | { art: 'tag'; datum: ISODate; tage: ISODate[]; bezeichnung?: string }
  | { art: 'zeitraum'; von: ISODate; bis: ISODate; tage: ISODate[]; bezeichnung?: string };

/**
 * Die Bezeichnungen, die zu den freien Tagen `feiertage` gehören – ohne leere
 * und ohne die zu Tagen, die nicht mehr eingetragen sind; `undefined`, wenn
 * keine bleibt (dann fehlt das Feld in den Einstellungen).
 */
export function namenBereinigen(
  namen: Record<ISODate, string> | undefined,
  feiertage: ISODate[],
): Record<ISODate, string> | undefined {
  if (!namen) return undefined;
  const eingetragen = new Set(feiertage);
  const bleibt = Object.entries(namen).filter(([d, n]) => eingetragen.has(d) && n.trim());
  return bleibt.length > 0 ? Object.fromEntries(bleibt.map(([d, n]) => [d, n.trim()])) : undefined;
}

/** Erstes Datum eines Eintrags (zum Ordnen und für das Jahr). */
export function eintragBeginn(e: FreierEintrag): ISODate {
  return e.art === 'zeitraum' ? e.von : e.datum;
}

/**
 * Gliedert die freien Tage eines Projekts für die Anzeige: Feiertage
 * Baden-Württembergs stehen einzeln mit Namen; die übrigen Tage sind zu
 * Zeiträumen zusammengefasst, wenn zwischen ihnen nur Wochenenden und
 * eingetragene Feiertage liegen. `tage` nennt je Eintrag, was „Entfernen“
 * aus der Liste nimmt – bei einem Zeitraum nicht die Feiertage darin.
 * `bezeichnungVon` sind die Bezeichnungen der Zeiträume (`ProjectSettings.freieTageNamen`).
 */
export function freieTageGliedern(feiertage: ISODate[], bezeichnungVon?: Record<ISODate, string>): FreierEintrag[] {
  const alle = [...new Set(feiertage)].filter((d) => parseISO(d)).sort();
  if (alle.length === 0) return [];
  const eingetragen = new Set(alle);
  const namen = new Map(feiertageDerJahre(jahrVon(alle[0]), jahrVon(alle[alle.length - 1])).map((f) => [f.datum, f.name]));
  const eintraege: FreierEintrag[] = [];
  let gruppe: ISODate[] = [];
  const abschliessen = () => {
    const bezeichnungen = [...new Set(gruppe.map((d) => bezeichnungVon?.[d]?.trim()).filter((n): n is string => Boolean(n)))];
    const bezeichnung = bezeichnungen.length > 0 ? { bezeichnung: bezeichnungen.join(' · ') } : {};
    if (gruppe.length === 1) eintraege.push({ art: 'tag', datum: gruppe[0], tage: gruppe, ...bezeichnung });
    else if (gruppe.length > 1) {
      eintraege.push({ art: 'zeitraum', von: gruppe[0], bis: gruppe[gruppe.length - 1], tage: gruppe, ...bezeichnung });
    }
    gruppe = [];
  };
  /** Liegen zwischen zwei Tagen nur Wochenenden und eingetragene Feiertage? */
  const luecklos = (a: ISODate, b: ISODate) => {
    // Endet spätestens am ersten Arbeitstag – bei einer großen Lücke also nach wenigen Tagen
    for (let d = addDays(a, 1); d < b; d = addDays(d, 1)) {
      if (!istWochenende(d) && !(eingetragen.has(d) && namen.has(d))) return false;
    }
    return true;
  };
  for (const d of alle) {
    const name = namen.get(d);
    if (name) {
      eintraege.push({ art: 'feiertag', datum: d, name, tage: [d] });
      continue;
    }
    if (gruppe.length > 0 && !luecklos(gruppe[gruppe.length - 1], d)) abschliessen();
    gruppe.push(d);
  }
  abschliessen();
  return eintraege.sort((x, y) => (eintragBeginn(x) < eintragBeginn(y) ? -1 : eintragBeginn(x) > eintragBeginn(y) ? 1 : 0));
}

/**
 * Die freien Tage zwischen zwei Daten (einschließlich) als Text, zum Nachzählen
 * am Kalender (Terminnachweis, Druck des Terminrechners): „24.12.2026 bis
 * 05.01.2027 (Betriebsruhe), 06.01.2027 (Heilige Drei Könige)“ – gegliedert wie
 * in den Einstellungen (`freieTageGliedern`), ein Feiertag innerhalb eines
 * Zeitraums nicht noch einmal. Leer, wenn keiner dazwischen liegt.
 */
export function freieTageZwischen(
  feiertage: ISODate[],
  bezeichnungVon: Record<ISODate, string> | undefined,
  von: ISODate,
  bis: ISODate,
): string {
  // Erst gliedern, dann beschneiden – die Bezeichnung eines Zeitraums steht an seinem ersten Tag
  const eintraege = freieTageGliedern(feiertage, bezeichnungVon).flatMap((x) => {
    const tage = x.tage.filter((d) => d >= von && d <= bis && !istWochenende(d));
    return tage.length > 0 ? [{ von: tage[0], bis: tage[tage.length - 1], name: x.art === 'feiertag' ? x.name : x.bezeichnung }] : [];
  });
  return eintraege
    .filter((x) => !eintraege.some((z) => z.von < x.von && x.bis < z.bis))
    .map((x) => `${formatDate(x.von)}${x.bis > x.von ? ` bis ${formatDate(x.bis)}` : ''}${x.name ? ` (${x.name})` : ''}`)
    .join(', ');
}

/**
 * Jahre (laufendes und nächstes), für die ein Projekt die Feiertage
 * Baden-Württembergs nicht eingetragen hat (`feiertageEingetragen` – eine
 * Pause über den Jahreswechsel zählt nicht) – Grundlage des Hinweises in den
 * Projekteinstellungen und in der Übersicht.
 */
export function fehlendeFeiertagsjahre(project: Pick<Project, 'settings'>, heute: ISODate): number[] {
  const eingetragen = new Set(project.settings.feiertage);
  const jahr = jahrVon(heute);
  return [jahr, jahr + 1].filter((j) => !feiertageEingetragen(eingetragen, j));
}

/** Ein offener Schritt, dessen Soll sich mit geänderten freien Tagen verschiebt. */
export interface Verschiebung {
  runId: ID;
  /** Name des Planlaufs („Planlauf NK-KIB-PLV-001 Index C“). */
  lauf: string;
  stepId: ID;
  schritt: string;
  /** Steht der Schritt derzeit an (sonst: künftiger Schritt mit voraussichtlichem Soll). */
  anstehend: boolean;
  sollAlt: ISODate;
  sollNeu: ISODate;
}

/**
 * Was neue freie Tage (`feiertage`, die ganze neue Liste) im Projekt
 * verschieben: die offenen Schritte laufender, aktueller Planläufe, deren
 * Soll sich ändert (je Lauf nach dem bisherigen Soll). Erledigte Schritte
 * behalten ihr Soll (`RunStep.sollFest`). Gerechnet wird mit `recalcRun`,
 * also genau so, wie der Store nach dem Speichern rechnet.
 */
export function verschiebungenDurchFreieTage(
  data: Pick<AppData, 'projects' | 'runs' | 'documents'>,
  projectId: ID,
  feiertage: ISODate[],
  heute: ISODate,
): { offen: Verschiebung[]; laeufe: number } {
  const project = data.projects.find((p) => p.id === projectId);
  if (!project) return { offen: [], laeufe: 0 };
  const neu: Project = { ...project, settings: { ...project.settings, feiertage } };
  const offen: Verschiebung[] = [];
  const laeufe = new Set<ID>();
  for (const run of data.runs) {
    if (run.projectId !== projectId || !istAktuellerLauf(run)) continue;
    const doc = data.documents.find((d) => d.id === run.documentId);
    const vorher = recalcRun(run, project, doc, heute);
    const nachher = recalcRun(run, neu, doc, heute);
    if (vorher.steps === nachher.steps) continue;
    const anstehend = new Set(aktuelleSchritte(vorher).map((s) => s.id));
    const neuNachId = new Map(nachher.steps.map((s) => [s.id, s]));
    for (const s of vorher.steps) {
      const n = neuNachId.get(s.id);
      if (!n || !s.sollDatum || !n.sollDatum || s.sollDatum === n.sollDatum) continue;
      if (istErledigt(s) || run.status !== 'laufend') continue;
      laeufe.add(run.id);
      offen.push({
        runId: run.id,
        lauf: run.name,
        stepId: s.id,
        schritt: s.name,
        anstehend: anstehend.has(s.id),
        sollAlt: s.sollDatum,
        sollNeu: n.sollDatum,
      });
    }
  }
  // Je Lauf nach dem bisherigen Soll – so steht der nächste Termin oben
  const reihe = new Map(data.runs.map((r, i) => [r.id, i]));
  offen.sort((a, b) => reihe.get(a.runId)! - reihe.get(b.runId)! || (a.sollAlt < b.sollAlt ? -1 : a.sollAlt > b.sollAlt ? 1 : 0));
  return { offen, laeufe: laeufe.size };
}
