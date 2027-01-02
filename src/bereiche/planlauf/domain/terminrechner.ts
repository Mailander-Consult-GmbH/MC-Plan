/**
 * Terminrechner – späteste Übergabe des Planers (rückwärts) bzw. Ende des
 * Planlaufs (vorwärts) aus den Fristen eines Workflows.
 *
 * Es gibt keine eigene Regelwelt: Gerechnet wird ausschließlich über die
 * Simulation (`simulieren`, `rueckwaerts` in domain/simulation.ts), also mit
 * denselben Regeln wie im Planlauf – parallele Zweige, Rücksprünge,
 * Nachreichungen und die Fristregel „ab dem tatsächlichen Eingang“.
 *
 * Anker: Beginnt der Workflow mit „Eingang PLM“, ist der Anker dessen
 * Abschluss – die Übergabe durch den Planer (wie das Eingang Soll eines
 * Eintrags). Sonst ist der Anker der Start des Planlaufs; das Soll des ersten
 * Schritts ist dann Anker + Frist.
 *
 * Fristen zählen in Arbeitstagen (domain/zaehlweise.ts): ohne Projekt Mo–Fr
 * ohne die Feiertage Baden-Württembergs, mit Projekt ohne dessen freie Tage –
 * in Jahren, für die das Projekt keine Feiertage eingetragen hat, ohne die
 * Baden-Württembergs (`terminrechnerFeiertage`).
 *
 * Szenario: je Entscheidung die Antwort im ersten Durchlauf (Index der
 * Antwort, Vorgabe die erste = Standardverlauf). Ab dem zweiten Durchlauf
 * gelten die Regeln der Simulation (erste Antwort ohne Nacharbeit).
 *
 * Geänderte Fristen gelten nur für die Rechnung: `mitFristen` setzt sie vor ihr
 * in die Schritte ein – je Schritt, also für alle seine Durchläufe –, der
 * Workflow bleibt. Eingerechnet wird nur, was zu sehen ist: Welche der
 * gemerkten Fristen zählen, sagt allein `terminMitFristen`. Das Datum im
 * Standardverlauf daneben liefert `imStandardverlauf`.
 */
import { addDays, diffArbeitstage, diffDays, formatDate, naechsterArbeitstag, parseISO, today, wochentag } from '../../../shared/dates';
import { html } from '../../../shared/print';
import {
  laufSchritteFuerSimulation,
  rueckwaerts,
  simulieren,
  type AntwortFuer,
  type Ausfuehrung,
  type Simulation,
} from './simulation';
import { feiertageEingetragen, feiertageMoBisFr, freieTageZwischen } from './feiertage';
import { istEingangPLM, type ID, type ISODate, type ProcessTemplateStep } from './types';
import { tageText, tageTextDativ } from './zaehlweise';

export type Richtung = 'rueckwaerts' | 'vorwaerts';

/** Bedeutung des Ankers: Übergabe durch den Planer oder Start des Planlaufs. */
export type AnkerArt = 'uebergabe' | 'start';

export const ANKER_LABEL: Record<AnkerArt, string> = {
  uebergabe: 'Übergabe durch den Planer',
  start: 'Start des Planlaufs',
};

/** Der Anker mit Artikel am Satzanfang: „Die Übergabe …“ bzw. „Der Start …“. */
export const ANKER_MIT_ARTIKEL: Record<AnkerArt, string> = {
  uebergabe: `Die ${ANKER_LABEL.uebergabe}`,
  start: `Der ${ANKER_LABEL.start}`,
};

/** Beginnt der Workflow mit „Eingang PLM“, ist der Anker die Übergabe, sonst der Start. */
export function ankerArtVon(steps: ProcessTemplateStep[]): AnkerArt {
  const erster = steps[0];
  return erster && !erster.parallel && istEingangPLM(erster.name) ? 'uebergabe' : 'start';
}

/**
 * Die freien Tage, mit denen der Terminrechner in den Jahren `vonJahr` bis
 * `bisJahr` rechnet: ohne Projekt (`projektTage` null) die Feiertage
 * Baden-Württembergs von Montag bis Freitag; mit Projekt dessen freie Tage und
 * dazu für jedes Jahr, in dem das Projekt diese Feiertage nicht eingetragen
 * hat (`feiertageEingetragen` – eine Pause über den Jahreswechsel zählt
 * nicht), die Baden-Württembergs – ein neues Projekt bekommt sie nur für das
 * laufende und die zwei folgenden Jahre (`vorgabeFeiertage`), ein späterer
 * Termin läge sonst zu früh bzw. zu spät. Am Projekt ändert sich nichts.
 */
export function terminrechnerFeiertage(projektTage: ISODate[] | null, vonJahr: number, bisJahr: number): ISODate[] {
  if (!projektTage) return feiertageMoBisFr(vonJahr, bisJahr);
  const eingetragen = new Set(projektTage);
  const ergaenzt: ISODate[] = [];
  for (let jahr = vonJahr; jahr <= bisJahr; jahr++) {
    if (!feiertageEingetragen(eingetragen, jahr)) ergaenzt.push(...feiertageMoBisFr(jahr, jahr).filter((d) => !eingetragen.has(d)));
  }
  return ergaenzt.length > 0 ? [...projektTage, ...ergaenzt] : projektTage;
}

export interface TerminrechnerEingabe {
  steps: ProcessTemplateStep[];
  richtung: Richtung;
  /** Rückwärts: Termin am Ziel; vorwärts: Anker. Leer = kein Datum. */
  datum: ISODate;
  /** Freie Tage aus `terminrechnerFeiertage`: ohne Projekt die Feiertage Baden-Württembergs, mit Projekt dessen. */
  feiertage: ISODate[];
  /** Vorlagen-Schritt-ID einer Entscheidung → Index der Antwort im ersten Durchlauf. */
  szenario: Record<ID, number>;
  /** Zielschritt (maßgeblich ist sein letzter Abschluss); null = Ende des Planlaufs. */
  zielStepId: ID | null;
  /** Schritte, deren Zeile auch steht, wenn sie nicht zum Ziel führen (`terminMitFristen`). */
  mitZeile?: ReadonlySet<ID>;
  heute?: ISODate;
}

/** Zweigkennung einer Zeile: „Prüfstatik · Zweig 2 von 2“ bzw. „Zweig 2 von 2“ (ohne Escaping). */
export function zweigKennung(z: Pick<TerminZeile, 'zweig' | 'zweige' | 'zweigName'>): string {
  if (!z.zweig) return '';
  return `${z.zweigName ? `${z.zweigName} · ` : ''}Zweig ${z.zweig}${z.zweige ? ` von ${z.zweige}` : ''}`;
}

/** Name eines Schritts; bei gleichnamigen Schritten mit der Funktion ergänzt. */
export function schrittBezeichnung(s: ProcessTemplateStep, steps: ProcessTemplateStep[]): string {
  const doppelt = steps.some((x) => x.id !== s.id && x.name === s.name);
  return doppelt ? `${s.name} – ${s.roleName}` : s.name;
}

/**
 * Derselbe Schritt in einem anderen Workflow: der gleichen Namens; führt ihn
 * einer der beiden mehrfach, zählt wie in `schrittBezeichnung` auch die
 * Funktion. Nur ein eindeutiger Treffer, sonst undefined.
 */
function gleicherSchritt(
  s: ProcessTemplateStep,
  von: ProcessTemplateStep[],
  nach: ProcessTemplateStep[],
): ProcessTemplateStep | undefined {
  const namen = (steps: ProcessTemplateStep[]) => steps.filter((x) => x.name === s.name);
  const mehrfach = namen(von).length > 1 || namen(nach).length > 1;
  const passend = (steps: ProcessTemplateStep[]) => namen(steps).filter((x) => !mehrfach || x.roleName === s.roleName);
  const treffer = passend(nach);
  return passend(von).length === 1 && treffer.length === 1 ? treffer[0] : undefined;
}

/**
 * Zielschritt, vom Standardverlauf abweichende Antworten und geänderte Fristen
 * beim Wechsel des Workflows (`von` → `nach`): Was es im neuen eindeutig gibt
 * (`gleicherSchritt`, die Antwort gleichen Textes), bleibt gewählt – sonst
 * vergliche man zwei verschiedene Termine. Alles andere fällt auf „Ende des
 * Planlaufs“ (''), den Standardverlauf bzw. die Frist des Workflows zurück.
 */
export function wahlUebertragen(
  von: ProcessTemplateStep[],
  nach: ProcessTemplateStep[],
  zielStepId: ID | null,
  szenario: Record<ID, number>,
  fristen: Record<ID, number>,
): { zielStepId: ID; antworten: Record<ID, ID>; fristen: Record<ID, number> } {
  const ziel = von.find((s) => s.id === zielStepId);
  const antworten: Record<ID, ID> = {};
  for (const s of entscheidungenVon(von)) {
    const gewaehlt = szenario[s.id] ? s.antworten[szenario[s.id]] : undefined;
    const neu = gewaehlt && gleicherSchritt(s, von, nach);
    const gleiche = neu ? neu.antworten.filter((a) => a.text === gewaehlt.text) : [];
    if (neu && gleiche.length === 1) antworten[neu.id] = gleiche[0].id;
  }
  const neueFristen: Record<ID, number> = {};
  for (const s of geaenderteFristen(von, fristen)) {
    const neu = gleicherSchritt(s, von, nach);
    if (neu) neueFristen[neu.id] = fristen[s.id];
  }
  return { zielStepId: (ziel && gleicherSchritt(ziel, von, nach)?.id) ?? '', antworten, fristen: neueFristen };
}

/** Schritte, deren Frist für die Rechnung geändert ist (`fristen`: Schritt → Arbeitstage) und von der des Workflows abweicht. */
export function geaenderteFristen(steps: ProcessTemplateStep[], fristen: Record<ID, number>): ProcessTemplateStep[] {
  return steps.filter((s) => (fristen[s.id] ?? s.fristTage) !== s.fristTage);
}

/** Die Schritte des Workflows mit den geänderten Fristen – nur für die Rechnung. */
export function mitFristen(steps: ProcessTemplateStep[], fristen: Record<ID, number>): ProcessTemplateStep[] {
  return steps.map((s) => ({ ...s, fristTage: fristen[s.id] ?? s.fristTage }));
}

/** Eine Zeile der Zwischenergebnisse – eine Ausführung der Simulation. */
export interface TerminZeile {
  stepId: ID;
  name: string;
  roleName: string;
  /** Zweig (ab 1) und Zahl der Zweige eines parallelen Blocks; null außerhalb. */
  zweig: number | null;
  zweige: number | null;
  /** Name des Zweigs; null = ohne Namen bzw. außerhalb. */
  zweigName: string | null;
  durchlauf: number;
  /** Antwort der Entscheidung in dieser Ausführung. */
  antwort: string | null;
  frist: number;
  eingang: ISODate;
  /** Der Eingang ist der Beginn der Planerstellung (erster Schritt bei Übergabe als Anker). */
  eingangPlanerstellung: boolean;
  fristende: ISODate;
  /** Spätester Abschluss, der das Ziel noch hält, und der Puffer bis dahin; null = hält das Ziel nicht auf (`mitZeile`). */
  spaetestens: ISODate | null;
  puffer: number | null;
  /** Auf dem kritischen Weg (kleinster Puffer). */
  kritisch: boolean;
}

export type TerminZustand = 'ok' | 'kein_datum' | 'ungueltig' | 'leer' | 'schleife' | 'grenze' | 'ziel';

export interface TerminrechnerErgebnis {
  zustand: TerminZustand;
  richtung: Richtung;
  ankerArt: AnkerArt;
  /** Übergabe bzw. Start: rückwärts der späteste, vorwärts der eingegebene. */
  anker: ISODate | null;
  /** Abschluss am Ziel (Zielschritt bzw. Ende des Planlaufs). */
  ende: ISODate | null;
  /** Beginn der Planerstellung (nur bei Übergabe als Anker): Anker − Frist des Eingangs. */
  planerstellung: { beginn: ISODate; frist: number } | null;
  dauer: { arbeitstage: number; kalendertage: number } | null;
  zeilen: TerminZeile[];
  /** Rückwärts: der Anker läge vor heute – frühestes Ende bei Übergabe (bzw. Start) heute. */
  vergangenheit: { anker: ISODate; fruehestesEnde: ISODate | null } | null;
  /**
   * Der Beginn der Planerstellung läge vor heute (nur bei Übergabe als Anker):
   * Dem Planer bleiben bis zur Übergabe nur `verbleibend` der `frist`
   * Arbeitstage. Dazu die Übergabe bei voller Frist ab heute und
   * das früheste Ende am Ziel von dort aus. Vorwärts nur, wenn die Übergabe
   * nicht vor heute liegt; rückwärts auch dann (`vergangenheit`, ergänzt um
   * das Ende bei voller Frist). `uebergabeHeute`: Die Übergabe (der Anker)
   * wäre heute – bei 0 verbleibenden Tagen sonst ein Tag ohne Arbeitstag
   * dazwischen (Wochenende, Feiertag).
   */
  planerstellungKnapp: {
    verbleibend: number;
    frist: number;
    uebergabe: ISODate;
    fruehestesEnde: ISODate | null;
    uebergabeHeute: boolean;
  } | null;
  /** Vorwärts: das eingegebene Datum liegt vor heute. */
  datumVorHeute: boolean;
  /**
   * Der letzte Abschluss des Zielschritts endet im gewählten Szenario mit einer
   * Antwort, die Nacharbeit bedeutet (`Antwort.nacharbeit`, etwa
   * „Nachreichung“) – der Termin am Ziel ist dann noch keine Freigabe bzw. kein
   * Abschluss der Prüfung. Reine Auskunft, die Rechnung bleibt beim gewählten
   * Zielschritt. null ohne Zielschritt oder wenn er ohne Nacharbeit endet – nach
   * einem Rücksprung auch, weil er dann noch einmal durchläuft.
   */
  nacharbeitAmZiel: {
    /** Text der Antwort. */
    antwort: string;
    /** Der Zielschritt trägt den Nachweis „Freigabe-Nr.“ – nur dann ist von einer Freigabe die Rede. */
    freigabe: boolean;
    /**
     * Der Schritt, mit dem die Nacharbeit abgeschlossen ist
     * (`abschlussDerNacharbeit`), und sein letzter Abschluss – läge der Anker vor
     * heute (`vergangenheit`), der bei Übergabe bzw. Start heute.
     */
    folge: { stepId: ID; name: string; am: ISODate | null } | null;
  } | null;
}

/** Einheit der Fristen in Tabellen: Arbeitstage. */
export const EINHEIT = 'AT';

/** „Mo 18.01.2027“ – Datum mit Wochentag; „–“ ohne Datum. */
export function mitWochentag(iso: ISODate | null | undefined): string {
  if (!iso) return '–';
  const tag = wochentag(iso);
  return tag ? `${tag} ${formatDate(iso)}` : formatDate(iso);
}

/** Dauer als Spanne im Kalender: „1 Kalendertag“, „35 Kalendertage“ – nur zur Auskunft neben den Arbeitstagen. */
export function kalenderSpanne(anzahl: number): string {
  return `${anzahl} ${Math.abs(anzahl) === 1 ? 'Kalendertag' : 'Kalendertage'}`;
}

/** Entscheidungen des Workflows (in Listenreihenfolge) – Grundlage der Szenario-Auswahl. */
export function entscheidungenVon(steps: ProcessTemplateStep[]): ProcessTemplateStep[] {
  return steps.filter((s) => s.typ === 'entscheidung' && s.antworten.length > 0);
}

/** Szenario als Antwortwahl der Simulation: nur im ersten Durchlauf. */
function antwortFuerSzenario(szenario: Record<ID, number>): AntwortFuer {
  return (stepId, durchlauf) => (durchlauf <= 1 ? (szenario[stepId] ?? null) : null);
}

/**
 * Schritte, die im gewählten Szenario ausgeführt werden (unabhängig vom
 * Datum) – nur nach ihren Entscheidungen fragt die Szenario-Auswahl.
 */
export function erreichteSchritte(
  steps: ProcessTemplateStep[],
  szenario: Record<ID, number>,
  feiertage: ISODate[],
): Set<ID> {
  if (steps.length === 0) return new Set();
  const sim = simulieren(
    laufSchritteFuerSimulation(steps),
    { start: today(), eingangSoll: null, feiertage, heute: null },
    antwortFuerSzenario(szenario),
  );
  return new Set(sim.ausfuehrungen.map((a) => a.stepId));
}

/** Letzter Abschluss des Zielschritts bzw. Ende der Simulation. */
function endeAmZiel(sim: Simulation, zielStepId: ID | null): ISODate | null {
  if (!zielStepId) return sim.ende;
  const treffer = sim.ausfuehrungen.filter((a) => a.stepId === zielStepId);
  return treffer.length > 0 ? treffer[treffer.length - 1].ist : null;
}

/**
 * Späteste Abschlüsse je Ausführung bei gegebenem Ende (Rückwärtslauf über
 * die Abhängigkeiten der Ausführungen, wie in `rueckwaerts`) – für die
 * Vorwärtsrechnung, deren Ende aus der Simulation folgt.
 */
function spaetesteAbschluesse(
  ausf: Ausfuehrung[],
  ende: ISODate,
  zielStepId: ID | null,
  feiertage: ISODate[],
): { spaetestens: (ISODate | null)[]; puffer: (number | null)[]; kritisch: boolean[] } {
  const tage = (a: ISODate, b: ISODate) => diffArbeitstage(a, b, feiertage);
  const nachfolgende: number[][] = ausf.map(() => []);
  ausf.forEach((a, i) => a.vorgaengerAusfuehrungen.forEach((v) => nachfolgende[v].push(i)));
  let zielIndex = -1;
  let relevant = ausf.map(() => true);
  if (zielStepId) {
    ausf.forEach((a, i) => {
      if (a.stepId === zielStepId) zielIndex = i;
    });
    relevant = ausf.map(() => false);
    const stapel = zielIndex >= 0 ? [zielIndex] : [];
    while (stapel.length > 0) {
      const i = stapel.pop()!;
      if (relevant[i]) continue;
      relevant[i] = true;
      stapel.push(...ausf[i].vorgaengerAusfuehrungen);
    }
  }
  const spaetestens: (ISODate | null)[] = ausf.map(() => null);
  for (let i = ausf.length - 1; i >= 0; i--) {
    if (!relevant[i]) continue;
    const folgende = i === zielIndex ? [] : nachfolgende[i].filter((j) => relevant[j] && spaetestens[j]);
    if (folgende.length === 0) {
      spaetestens[i] = ende;
      continue;
    }
    let frueheste: ISODate | null = null;
    for (const j of folgende) {
      const eingang = addDays(spaetestens[j]!, -ausf[j].frist, true, feiertage);
      if (!frueheste || eingang < frueheste) frueheste = eingang;
    }
    spaetestens[i] = frueheste;
  }
  const puffer = ausf.map((a, i) => (spaetestens[i] ? tage(a.ist, spaetestens[i]!) : null));
  const werte = puffer.filter((p): p is number => p !== null);
  const kleinster = werte.length > 0 ? Math.min(...werte) : 0;
  return { spaetestens, puffer, kritisch: puffer.map((p) => p !== null && p === kleinster) };
}

/**
 * Mit welcher Ausführung die Nacharbeit nach dem Zielschritt abgeschlossen ist:
 * die nächste, die von ihm aus erreichbar ist (`nachZiel`), ohne Nacharbeit
 * endet und dasselbe prüft bzw. freigibt – gleicher Nachweis und gleiche
 * Funktion wie der Zielschritt (die Freigabe der Nachreichung, nach „Nein“ dort
 * die nächste BVB-Freigabe; nicht die formale Prüfung dazwischen). Ein Schritt
 * mit Nachweis „Freigabe-Nr.“ gilt ersatzweise auch bei einer anderen Funktion –
 * wie im Terminnachweis (`freigabeVon`). undefined, wenn es keine gibt.
 */
function abschlussDerNacharbeit(
  ausf: Ausfuehrung[],
  nachZiel: Set<number>,
  ziel: ProcessTemplateStep,
  steps: ProcessTemplateStep[],
): Ausfuehrung | undefined {
  const schrittVon = new Map(steps.map((s) => [s.id, s]));
  const suche = (mitFunktion: boolean) =>
    ausf.find((a, i) => {
      const s = schrittVon.get(a.stepId);
      return (
        s !== undefined &&
        nachZiel.has(i) &&
        !a.antwortNacharbeit &&
        s.nachweis === ziel.nachweis &&
        // Ohne Nachweis prüft nur eine Entscheidung – jede Aufgabe der Funktion zählte sonst mit
        (s.nachweis !== 'keine' || s.typ === 'entscheidung') &&
        (!mitFunktion || s.roleName === ziel.roleName)
      );
    });
  return suche(true) ?? (ziel.nachweis === 'freigabe' ? suche(false) : undefined);
}

/** Rechnet den Terminrechner für die Eingaben. */
export function terminBerechnen(e: TerminrechnerEingabe): TerminrechnerErgebnis {
  const ankerArt = ankerArtVon(e.steps);
  const heute = e.heute ?? today();
  const basis: TerminrechnerErgebnis = {
    zustand: 'ok',
    richtung: e.richtung,
    ankerArt,
    anker: null,
    ende: null,
    planerstellung: null,
    dauer: null,
    zeilen: [],
    vergangenheit: null,
    planerstellungKnapp: null,
    datumVorHeute: false,
    nacharbeitAmZiel: null,
  };
  if (e.steps.length === 0) return { ...basis, zustand: 'leer' };
  if (!e.datum) return { ...basis, zustand: 'kein_datum' };
  if (!parseISO(e.datum)) return { ...basis, zustand: 'ungueltig' };

  const { feiertage } = e;
  const laufSteps = laufSchritteFuerSimulation(e.steps);
  const antwortFuer = antwortFuerSzenario(e.szenario);
  const ziel = e.zielStepId && e.steps.some((s) => s.id === e.zielStepId) ? e.zielStepId : null;
  const vorwaertsRechnen = (anker: ISODate) =>
    simulieren(
      laufSteps,
      { start: anker, eingangSoll: ankerArt === 'uebergabe' ? anker : null, feiertage, heute: null },
      antwortFuer,
    );

  let anker: ISODate;
  let sim: Simulation;
  let ende: ISODate;
  let cpm: ReturnType<typeof spaetesteAbschluesse>;
  let vergangenheit: TerminrechnerErgebnis['vergangenheit'] = null;
  /** Lauf bei Übergabe bzw. Start heute – nur, wenn der Anker davor läge. */
  let abHeute: Simulation | null = null;

  if (e.richtung === 'rueckwaerts') {
    const r = rueckwaerts(laufSteps, e.datum, {
      feiertage,
      ankerArt: ankerArt === 'uebergabe' ? 'eingangSoll' : 'start',
      antwortFuer,
      zielStepId: ziel,
    });
    if (r.fehler || !r.anker || !r.simulation || !r.ende) return { ...basis, zustand: r.fehler ?? 'ziel' };
    anker = r.anker;
    sim = r.simulation;
    ende = r.ende;
    cpm = { spaetestens: r.spaetestens, puffer: r.puffer, kritisch: r.kritisch };
    if (anker < heute) {
      const ankerHeute = naechsterArbeitstag(heute, feiertage);
      abHeute = vorwaertsRechnen(ankerHeute);
      vergangenheit = { anker: ankerHeute, fruehestesEnde: abHeute.fehler ? null : endeAmZiel(abHeute, ziel) };
    }
  } else {
    anker = e.datum;
    sim = vorwaertsRechnen(anker);
    if (sim.fehler) return { ...basis, zustand: sim.fehler };
    const amZiel = endeAmZiel(sim, ziel);
    if (!amZiel) return { ...basis, zustand: 'ziel' };
    ende = amZiel;
    cpm = spaetesteAbschluesse(sim.ausfuehrungen, ende, ziel, feiertage);
  }

  // Zahl der Zweige je Block
  const zweigeJeBlock = new Map<ID, Set<number>>();
  for (const s of e.steps) {
    if (!s.parallel) continue;
    const menge = zweigeJeBlock.get(s.parallel.block) ?? new Set<number>();
    menge.add(s.parallel.zweig);
    zweigeJeBlock.set(s.parallel.block, menge);
  }
  const zielIndex = ziel ? sim.ausfuehrungen.map((a) => a.stepId).lastIndexOf(ziel) : -1;
  // „Nach dem Zielschritt“ liegt nur, was vom Zielschritt aus erreichbar ist –
  // ein paralleler Nachbarzweig nicht, auch wenn er später gelistet ist.
  const nachZiel = new Set<number>();
  if (zielIndex >= 0) {
    const nachfolger: number[][] = sim.ausfuehrungen.map(() => []);
    sim.ausfuehrungen.forEach((a, i) => a.vorgaengerAusfuehrungen.forEach((v) => nachfolger[v]?.push(i)));
    const stapel = [...nachfolger[zielIndex]];
    while (stapel.length > 0) {
      const i = stapel.pop() as number;
      if (nachZiel.has(i)) continue;
      nachZiel.add(i);
      stapel.push(...nachfolger[i]);
    }
  }
  // Endet der Zielschritt in Nacharbeit, liegt am Ziel noch nichts vor – womit und wann es so weit ist, sagt der Hinweis
  let nacharbeitAmZiel: TerminrechnerErgebnis['nacharbeitAmZiel'] = null;
  const zielSchritt = e.steps.find((s) => s.id === ziel);
  const letzter = sim.ausfuehrungen[zielIndex];
  if (zielSchritt && letzter?.antwortNacharbeit) {
    const folge = abschlussDerNacharbeit(sim.ausfuehrungen, nachZiel, zielSchritt, e.steps);
    const folgeSchritt = folge && e.steps.find((s) => s.id === folge.stepId);
    nacharbeitAmZiel = {
      antwort: letzter.antwort ?? '',
      freigabe: zielSchritt.nachweis === 'freigabe',
      folge: folgeSchritt
        ? {
            stepId: folgeSchritt.id,
            name: schrittBezeichnung(folgeSchritt, e.steps),
            // Wie am Zielschritt gilt der letzte Abschluss – so rechnet auch, wer auf ihn umstellt
            am: endeAmZiel(abHeute ?? sim, folgeSchritt.id),
          }
        : null,
    };
  }
  const erster = e.steps[0];
  const planerstellung =
    ankerArt === 'uebergabe' ? { beginn: addDays(anker, -erster.fristTage, true, feiertage), frist: erster.fristTage } : null;
  // Beginn der Planerstellung vor heute: verglichen wird die Zeit, die dem Planer ab heute bleibt –
  // ein Wochenende zählt nicht als verlorene Zeit (Arbeitstage wie `addDays`)
  let planerstellungKnapp: TerminrechnerErgebnis['planerstellungKnapp'] = null;
  if (planerstellung && (anker >= heute || e.richtung === 'rueckwaerts')) {
    const verbleibend = Math.max(0, diffArbeitstage(heute, anker, feiertage));
    if (verbleibend < planerstellung.frist) {
      const uebergabe = addDays(heute, planerstellung.frist, true, feiertage);
      const voll = vorwaertsRechnen(uebergabe);
      planerstellungKnapp = {
        verbleibend,
        frist: planerstellung.frist,
        uebergabe,
        fruehestesEnde: voll.fehler ? null : endeAmZiel(voll, ziel),
        uebergabeHeute: anker === heute,
      };
    }
  }

  // Nur, was zum Ziel führt – was danach kommt oder in einem Nachbarzweig läuft, gehört nicht zur Frage
  const zeilen = sim.ausfuehrungen.flatMap((a, i): TerminZeile[] => {
    const spaetestens = cpm.spaetestens[i];
    const puffer = cpm.puffer[i];
    if (spaetestens === null && !e.mitZeile?.has(a.stepId)) return [];
    const planung = planerstellung !== null && i === 0 && a.stepId === erster.id && a.durchlauf <= 1;
    return [
      {
        stepId: a.stepId,
        name: a.name,
        roleName: a.roleName,
        zweig: a.parallel ? a.parallel.zweig + 1 : null,
        zweige: a.parallel ? (zweigeJeBlock.get(a.parallel.block)?.size ?? null) : null,
        zweigName: a.parallel?.zweigName?.trim() || null,
        durchlauf: a.durchlauf,
        antwort: a.antwort,
        frist: a.frist,
        eingang: planung ? planerstellung.beginn : a.eingang,
        eingangPlanerstellung: planung,
        fristende: a.ist,
        spaetestens,
        puffer,
        kritisch: cpm.kritisch[i],
      },
    ];
  });

  return {
    ...basis,
    anker,
    ende,
    planerstellung,
    dauer: { arbeitstage: diffArbeitstage(anker, ende, feiertage), kalendertage: diffDays(anker, ende) },
    zeilen,
    vergangenheit,
    planerstellungKnapp,
    datumVorHeute: e.richtung === 'vorwaerts' && anker < heute,
    nacharbeitAmZiel,
  };
}

/**
 * Hinweis zum Ergebnis, wenn der Zielschritt mit einer Nacharbeit-Antwort endet
 * (`nacharbeitAmZiel`), als Text – für Seite und Druck. Von einer Freigabe
 * spricht er nur bei einem Schritt mit Freigabe-Nr.; ohne Folgeschritt bleibt es
 * beim ersten Halbsatz. Läge die Übergabe bzw. der Start vor heute, heißt das
 * Datum „frühestens“ – wie das früheste Ende im Hinweis dazu.
 */
export function nacharbeitAmZielText(
  erg: Pick<TerminrechnerErgebnis, 'ende' | 'vergangenheit' | 'nacharbeitAmZiel'>,
  zielName: string | null,
): { satz: string; datum: string | null } | null {
  const n = erg.nacharbeitAmZiel;
  if (!n) return null;
  const am = mitWochentag(erg.ende);
  const satz = n.freigabe
    ? `Mit „${n.antwort}“ ist „${zielName}“ am ${am} noch keine Freigabe`
    : `Mit „${n.antwort}“ führt „${zielName}“ am ${am} in die Nacharbeit`;
  if (!n.folge) return { satz: `${satz}.`, datum: null };
  const weiter = `${satz} – ${n.freigabe ? 'sie folgt' : 'abgeschlossen ist sie erst'} mit „${n.folge.name}“`;
  if (!n.folge.am) return { satz: `${weiter}.`, datum: null };
  return { satz: `${weiter} ${erg.vergangenheit ? 'frühestens am' : 'am'}`, datum: mitWochentag(n.folge.am) };
}

/**
 * Hinweis „Beginn der Planerstellung läge vor heute“ als Text – für Seite und
 * Druck: was dem Planer bleibt und das früheste Ende bei voller Frist ab heute.
 * Bleibt kein Tag, sagt der Satz, dass die Übergabe schon heute wäre (bzw. kein
 * Arbeitstag mehr davor liegt) und für die Planerstellung keiner der Tage bleibt.
 */
export function planerstellungKnappText(
  erg: Pick<TerminrechnerErgebnis, 'richtung' | 'planerstellungKnapp'>,
  zielName: string | null,
): { satz: string; voll: string; ende: string } | null {
  const k = erg.planerstellungKnapp;
  if (!k) return null;
  const spaeteste = erg.richtung === 'rueckwaerts';
  let satz: string;
  if (k.verbleibend > 0) {
    satz = `Der Beginn der Planerstellung läge vor heute – dem Planer ${k.verbleibend === 1 ? 'bleibt' : 'bleiben'} bis zur ${
      spaeteste ? 'spätesten ' : ''
    }Übergabe nur ${k.verbleibend} von ${tageTextDativ(k.frist)}.`;
  } else {
    const wann = k.uebergabeHeute
      ? `Die ${spaeteste ? 'späteste ' : ''}Übergabe wäre schon heute`
      : `Bis zur ${spaeteste ? 'spätesten ' : ''}Übergabe liegt kein Arbeitstag mehr`;
    const keiner = k.frist === 1 ? `nicht einmal ${tageText(1)}` : `keiner der ${tageText(k.frist)}`;
    satz = `${wann} – für die Planerstellung bleibt ${keiner}.`;
  }
  return {
    satz,
    voll: `Bei voller Frist ab heute: Übergabe am ${mitWochentag(k.uebergabe)}, ${endeLabel(zielName)} frühestens am`,
    ende: mitWochentag(k.fruehestesEnde),
  };
}

/**
 * Rechnet mit den für die Rechnung geänderten Fristen (`fristen`: Schritt →
 * Arbeitstage) – aber nur mit denen, deren Zeile zu sehen ist: Ein Datum, dessen
 * geänderte Frist nirgends steht, könnte niemand nachvollziehen. Die übrigen
 * bleiben gemerkt und zählen wieder, sobald ihre Zeile wieder da ist.
 * `eingabe` und `fristen` des Ergebnisses sind die, mit denen gerechnet ist.
 *
 * Welche Zeilen zu sehen sind, hängt selbst von den Fristen ab (Ausstieg aus
 * einem parallelen Zweig). Gesucht wird deshalb von allen gemerkten Fristen aus:
 * Was keine Zeile hat, entfällt, bis alle übrigen eine haben. Käme danach die
 * Zeile einer entfallenen wieder zum Vorschein, nähme eine Frist sich die eigene
 * Zeile (ihr Zweig ist so lang, dass ihn der Ausstieg des anderen beendet) –
 * dann zählt sie, und die Zeile bleibt stehen (`mitZeile`). So hängt das
 * Ergebnis nur von den Eingaben ab, und ein Feld behält, was man hineintippt.
 */
export function terminMitFristen(
  e: TerminrechnerEingabe,
  fristen: Record<ID, number>,
): { eingabe: TerminrechnerEingabe; ergebnis: TerminrechnerErgebnis; fristen: Record<ID, number> } {
  const geaendert = geaenderteFristen(e.steps, fristen).map((s) => s.id);
  const mitZeile = new Set<ID>();
  for (;;) {
    let zaehlen = geaendert;
    for (;;) {
      const gezaehlt = Object.fromEntries(zaehlen.map((id) => [id, fristen[id]]));
      const eingabe = { ...e, steps: mitFristen(e.steps, gezaehlt), mitZeile };
      const ergebnis = terminBerechnen(eingabe);
      const zeilen = new Set(ergebnis.zeilen.map((z) => z.stepId));
      // Ohne Ergebnis gibt es keine Zeilen – dann zählt nur, was festgehalten ist
      const sichtbar = zaehlen.filter((id) => (ergebnis.zustand === 'ok' ? zeilen : mitZeile).has(id));
      if (sichtbar.length < zaehlen.length) {
        zaehlen = sichtbar;
        continue;
      }
      const wieder = geaendert.filter((id) => zeilen.has(id) && !zaehlen.includes(id) && !mitZeile.has(id));
      if (wieder.length === 0) return { eingabe, ergebnis, fristen: gezaehlt };
      for (const id of wieder) mitZeile.add(id);
      break;
    }
  }
}

/** Das gefragte Datum: rückwärts die Übergabe bzw. der Start, vorwärts der Abschluss am Ziel. */
export function hauptDatum(erg: Pick<TerminrechnerErgebnis, 'richtung' | 'anker' | 'ende'>): ISODate | null {
  return erg.richtung === 'rueckwaerts' ? erg.anker : erg.ende;
}

/**
 * Das gefragte Datum im Standardverlauf – mit den Antworten und Fristen des
 * Workflows `steps` – neben dem Ergebnis `erg` der Eingabe `e`, für Seite und
 * Druck: „Do 24.06.2027 · 41 Arbeitstage später“. null ohne Ergebnis und wenn
 * der Standardverlauf den Zielschritt nicht erreicht.
 */
export function imStandardverlauf(
  e: TerminrechnerEingabe,
  erg: TerminrechnerErgebnis,
  steps: ProcessTemplateStep[],
): { datum: ISODate; text: string } | null {
  const hier = hauptDatum(erg);
  const datum = hauptDatum(terminBerechnen({ ...e, steps, szenario: {} }));
  if (!hier || !datum) return null;
  const abstand =
    hier === datum
      ? 'derselbe Tag'
      : `${tageText(Math.abs(diffArbeitstage(hier, datum, e.feiertage)))} ${hier < datum ? 'später' : 'früher'}`;
  return { datum, text: `${mitWochentag(datum)} · ${abstand}` };
}

/* ------------------------------------------------------------------ */
/* Druck                                                               */
/* ------------------------------------------------------------------ */

export interface TerminDruckKopf {
  workflowName: string;
  projektName: string | null;
  zielName: string | null;
  /** Abweichende Antworten und Fristen: „Formale Prüfung: Nein“, „Fachprüfung: 3 statt 15 Arbeitstage“. */
  szenario: string[];
  /** Das Datum im Standardverlauf (`imStandardverlauf`), wenn Antworten oder Fristen abweichen. */
  standardverlauf: { datum: ISODate; text: string } | null;
  /** Bezeichnungen der freien Zeiträume des Projekts (`ProjectSettings.freieTageNamen`). */
  freieTageNamen: Record<ISODate, string> | undefined;
}

/** Bezeichnung des Hauptergebnisses (Rückwärts: Anker, vorwärts: Ende). */
export function hauptLabel(erg: Pick<TerminrechnerErgebnis, 'richtung' | 'ankerArt'>, zielName: string | null): string {
  if (erg.richtung === 'rueckwaerts') {
    return erg.ankerArt === 'uebergabe' ? 'Späteste Übergabe durch den Planer' : 'Spätester Start des Planlaufs';
  }
  return zielName ? `Abschluss von „${zielName}“` : 'Ende des Planlaufs';
}

/** Bezeichnung des Endes am Ziel. */
export function endeLabel(zielName: string | null): string {
  return zielName ? `Abschluss von „${zielName}“` : 'Ende des Planlaufs';
}

export const DRUCK_STIL = `
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  table.kennzahlen { width: auto; margin-bottom: 4mm; }
  table.kennzahlen td { border: none; padding: 0.8mm 6mm 0.8mm 0; }
  table.kennzahlen td:first-child { color: #6e6e73; }
  .haupt { font-size: 13pt; font-weight: 700; }
  td.zweig { padding-left: 7mm; }
  .klein { font-size: 8pt; color: #6e6e73; }
  .kritisch { font-weight: 600; }
  .hinweis { border: 1px solid #c7c7cc; border-radius: 2mm; padding: 2mm 3mm; margin-bottom: 4mm; }
`;

/** HTML der Druckfassung (für `druckeHtml`). */
export function terminDruckHtml(e: TerminrechnerEingabe, erg: TerminrechnerErgebnis, kopf: TerminDruckKopf): string {
  const ein = EINHEIT;
  const meta = [
    kopf.projektName ? `Projekt ${kopf.projektName}` : 'Ohne Projekt (Mo–Fr, Feiertage Baden-Württemberg arbeitsfrei)',
    e.richtung === 'rueckwaerts' ? 'Rückwärts gerechnet' : 'Vorwärts gerechnet',
    'Fristen in Arbeitstagen',
    `Stand ${formatDate(e.heute ?? today())}`,
  ].join(' · ');
  const kennzahl = (label: string, wert: string, haupt = false) =>
    `<tr><td>${html(label)}</td><td${haupt ? ' class="haupt"' : ''}>${html(wert)}</td></tr>`;

  const kennzahlen: string[] = [];
  if (e.richtung === 'rueckwaerts') {
    kennzahlen.push(kennzahl(kopf.zielName ? `Termin für „${kopf.zielName}“` : 'Termin auf der Baustelle', mitWochentag(e.datum)));
    kennzahlen.push(kennzahl(hauptLabel(erg, kopf.zielName), mitWochentag(erg.anker), true));
  } else {
    kennzahlen.push(kennzahl(ANKER_LABEL[erg.ankerArt], mitWochentag(erg.anker)));
    kennzahlen.push(kennzahl(hauptLabel(erg, kopf.zielName), mitWochentag(erg.ende), true));
  }
  if (erg.planerstellung) {
    kennzahlen.push(
      kennzahl(
        `Beginn der Planerstellung bei ${tageTextDativ(erg.planerstellung.frist)} Frist`,
        mitWochentag(erg.planerstellung.beginn),
      ),
    );
  }
  if (e.richtung === 'rueckwaerts' && erg.ende !== e.datum) {
    kennzahlen.push(kennzahl(endeLabel(kopf.zielName), mitWochentag(erg.ende)));
  }
  if (erg.dauer) {
    kennzahlen.push(
      kennzahl(
        'Dauer',
        `${tageText(erg.dauer.arbeitstage)} · ${kalenderSpanne(erg.dauer.kalendertage)}`,
      ),
    );
  }
  if (kopf.szenario.length > 0) kennzahlen.push(kennzahl('Szenario', kopf.szenario.join('; ')));
  else kennzahlen.push(kennzahl('Szenario', 'Standardverlauf'));
  if (kopf.standardverlauf) kennzahlen.push(kennzahl('Im Standardverlauf', kopf.standardverlauf.text));
  // Zum Nachzählen: die freien Tage zwischen dem ersten und dem letzten Datum auf dem Blatt (ohne Projekt nennt der Kopf sie)
  const daten = [
    e.datum,
    kopf.standardverlauf?.datum,
    erg.nacharbeitAmZiel?.folge?.am,
    erg.vergangenheit?.fruehestesEnde,
    erg.planerstellungKnapp?.fruehestesEnde,
    ...erg.zeilen.flatMap((z) => [z.eingang, z.fristende, z.spaetestens]),
  ]
    .filter((d): d is ISODate => Boolean(d))
    .sort();
  const freieTage = kopf.projektName ? freieTageZwischen(e.feiertage, kopf.freieTageNamen, daten[0], daten[daten.length - 1]) : '';
  if (freieTage) kennzahlen.push(kennzahl('Freie Tage', freieTage));

  const nacharbeit = nacharbeitAmZielText(erg, kopf.zielName);
  const nacharbeitHinweis = nacharbeit
    ? `<div class="hinweis">${html(nacharbeit.satz)}${nacharbeit.datum ? ` <strong>${html(nacharbeit.datum)}</strong>.` : ''}</div>`
    : '';
  const knapp = planerstellungKnappText(erg, kopf.zielName);
  const voll = knapp ? `${html(knapp.voll)} <strong>${html(knapp.ende)}</strong>.` : '';
  const hinweis = erg.vergangenheit
    ? `<div class="hinweis">${html(ANKER_MIT_ARTIKEL[erg.ankerArt])} läge vor heute. Frühestes Ende bei ${
        erg.ankerArt === 'uebergabe' ? 'Übergabe' : 'Start'
      } am ${html(mitWochentag(erg.vergangenheit.anker))}: <strong>${html(mitWochentag(erg.vergangenheit.fruehestesEnde))}</strong>${
        voll ? `. ${voll}` : ''
      }</div>`
    : knapp
      ? `<div class="hinweis">${html(knapp.satz)} ${voll}</div>`
      : '';

  const zeilen = erg.zeilen
    .map((z, i) => {
      const schritt = [
        `<strong>${html(z.name)}</strong>`,
        z.zweig ? `<div class="klein">${html(zweigKennung(z))}</div>` : '',
        z.durchlauf > 1 ? `<div class="klein">${z.durchlauf}. Durchlauf</div>` : '',
        z.antwort ? `<div class="klein">Antwort: ${html(z.antwort)}</div>` : '',
      ].join('');
      const fristende =
        e.richtung === 'rueckwaerts' && z.kritisch ? `spätestens ${mitWochentag(z.fristende)}` : mitWochentag(z.fristende);
      const puffer = z.kritisch ? 'kritischer Weg' : z.puffer === null ? '–' : `${z.puffer} ${ein} (bis ${mitWochentag(z.spaetestens)})`;
      return `<tr><td class="num">${i + 1}</td><td class="${z.zweig ? 'zweig' : ''}">${schritt}</td><td>${html(
        z.roleName,
      )}</td><td class="num">${z.frist} ${ein}</td><td class="num">${html(mitWochentag(z.eingang))}${
        z.eingangPlanerstellung ? '<div class="klein">Beginn der Planerstellung</div>' : ''
      }</td><td class="num${z.kritisch ? ' kritisch' : ''}">${html(fristende)}</td><td class="num">${html(puffer)}</td></tr>`;
    })
    .join('');

  return `<div class="kopf"><h1>Terminrechner – ${html(kopf.workflowName)}</h1><div class="meta">${html(meta)}</div></div>
${nacharbeitHinweis}${hinweis}
<table class="kennzahlen"><tbody>${kennzahlen.join('')}</tbody></table>
<h2>Zwischenergebnisse</h2>
<table><thead><tr><th>Nr.</th><th>Schritt</th><th>Funktion</th><th>Frist</th><th>Eingang</th><th>Fristende</th><th>Puffer</th></tr></thead>
<tbody>${zeilen}</tbody></table>
<div class="fuss">Jede Frist zählt ab dem tatsächlichen Eingang – dem Abschluss des vorherigen Schritts (bei parallelen Zweigen: aller Zweige).</div>`;
}
