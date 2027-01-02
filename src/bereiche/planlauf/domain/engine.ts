/**
 * Planlauf-Logik: Weg durch die Workflow bestimmen, Eingänge und Soll-Termine
 * aus den tatsächlichen Abschlüssen und Fristen rechnen, Ampelstatus vergeben,
 * Rücksprünge ausführen und offene Aufgaben einsammeln. Die Ablaufregeln selbst
 * (Blöcke, Nachfolger, anstehende Schritte) stehen in ablauf.ts.
 */
import { addDays, diffDays, formatDate, naechsterArbeitstag, today } from '../../../shared/dates';
import {
  aktuelleSchritte,
  anstehendeSchritte,
  istBegonnen,
  istErledigt,
  massgeblicheAntwort,
  nachfolger,
  ortImVerlauf,
  statusAbgleichen,
  strukturVon,
  verfolgen,
  zielVon,
  type Verlauf,
  type Zweigverlauf,
} from './ablauf';
import { anEigenePerson } from './mailRegeln';
import { prognose } from './simulation';
import { ohneGegenstueck } from './workflowVergleich';
import { tage, vorlaufVon, type Vorlauf } from './zaehlweise';
import {
  EIGENE_ROLLE,
  INDEX_LABEL,
  STANDARD_BEARBEITER,
  eingangSollDesLaufs,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  laufAbgeloest,
  seiteAusFunktion,
  type DocumentKind,
  type AppData,
  type Contact,
  type Role,
  type ID,
  type ISODate,
  type PlanDocument,
  type PlanRun,
  type ProcessTemplate,
  type ProcessTemplateStep,
  type Project,
  type ProtokollEintrag,
  type RunStep,
  type SchrittDurchlauf,
  type Seite,
} from './types';

export { aktuelleSchritte, massgeblicheAntwort } from './ablauf';
export type { Verlauf } from './ablauf';

export type Ampel = 'erledigt' | 'ueberfaellig' | 'faellig' | 'geplant' | 'neutral';

export const AMPEL_LABEL: Record<Ampel, string> = {
  erledigt: 'Erledigt',
  ueberfaellig: 'Überfällig',
  faellig: 'Demnächst fällig',
  geplant: 'Im Plan',
  neutral: 'Ohne Termin',
};

/* ------------------------------------------------------------------ */
/* Weg durch die Kette                                                 */
/* ------------------------------------------------------------------ */

/**
 * Der Nachfolger eines Schritts: bei Entscheidungen das Ziel der maßgeblichen
 * Antwort, sonst der hinterlegte Nachfolger. `null` heißt „nächster Schritt“
 * (im Zweig eines Blocks: des Zweigs) – aufgelöst wird es in `nachfolger`.
 */
export function zielVonSchritt(step: ProcessTemplateStep | RunStep): ID | 'ende' | null {
  return zielVon(step);
}

/**
 * Verfolgt den Ablauf durch die Kette nach den maßgeblichen Antworten
 * (gewählt, sonst die erste) – siehe `verfolgen` in ablauf.ts.
 */
export function verlaufDerKette<T extends ProcessTemplateStep | RunStep>(steps: T[]): Verlauf<T> {
  return verfolgen(steps, massgeblicheAntwort);
}

/** Reihenfolge der tatsächlich durchlaufenen Schritte (Blöcke flach, Zweig für Zweig). */
export function pfad<T extends ProcessTemplateStep | RunStep>(steps: T[]): T[] {
  return verlaufDerKette(steps).schritte;
}

/** Schritte, die im aktuellen Verlauf nicht durchlaufen werden. */
export function nichtImPfad<T extends ProcessTemplateStep | RunStep>(steps: T[]): T[] {
  const drin = new Set(pfad(steps).map((s) => s.id));
  return steps.filter((s) => !drin.has(s.id));
}

/* ------------------------------------------------------------------ */
/* Termine                                                             */
/* ------------------------------------------------------------------ */

/** Das späteste von mehreren Daten (leere Angaben zählen nicht). */
function spaetestes(daten: (ISODate | null | undefined)[]): ISODate | null {
  let ergebnis: ISODate | null = null;
  for (const d of daten) if (d && (ergebnis === null || d > ergebnis)) ergebnis = d;
  return ergebnis;
}

/**
 * Erster Schritt im ersten Durchlauf: am Anfang des Verlaufs (ohne Vorgänger –
 * auch jeder Zweiganfang eines Blocks am Anfang), weder durch einen Rücksprung
 * noch durch ein erneutes Betreten seines Blocks erreicht. Für ihn gilt das
 * Eingang Soll des Eintrags (siehe recalcSollDaten).
 */
export function istErsterSchritt(
  step: Pick<RunStep, 'id' | 'durchlauf' | 'blockDurchgang'>,
  verlauf: Pick<Verlauf<unknown>, 'vorgaenger'>,
): boolean {
  return (
    (verlauf.vorgaenger.get(step.id) ?? []).length === 0 &&
    (step.durchlauf ?? 1) <= 1 &&
    (step.blockDurchgang ?? 1) <= 1
  );
}

/**
 * Der Abschluss eines Schritts für seine Nachfolger – der Tag, ab dem ihre
 * Frist zählt: sein Ist, mindestens sein Eingang. Der erste Schritt im ersten
 * Durchlauf (`erster`, siehe `istErsterSchritt`) hat keinen tatsächlichen
 * Eingang, nur einen geplanten Beginn (das frühere Datum aus Start und Eingang
 * Soll): Für seine Nachfolger zählt das Ist, auch wenn die Unterlage vor diesem
 * Beginn kam. Ohne Ist gilt der Eingang, null ohne beides.
 *
 * Die einzige Stelle dieser Regel – Fristenrechnung und mit ihr Prognose und
 * Simulation, Terminnachweis und „Schritt anpassen“ (Eingang der Nachfolger)
 * fragen sie.
 */
export function abschlussFuerNachfolger(step: Pick<RunStep, 'istDatum' | 'eingangIst'>, erster: boolean): ISODate | null {
  return erster && step.istDatum ? step.istDatum : spaetestes([step.istDatum, step.eingangIst]);
}

/**
 * Der erste Schritt des Laufs ist noch offen: Ein erster Schritt im ersten
 * Durchlauf (`istErsterSchritt`) ist weder erledigt noch übersprungen – nur dann
 * bestimmt das Eingang Soll seinen Termin (siehe `recalcSollDaten`).
 */
export function ersterSchrittOffen(run: Pick<PlanRun, 'steps'>): boolean {
  const verlauf = verfolgen(run.steps);
  return verlauf.schritte.some((s) => istErsterSchritt(s, verlauf) && !istErledigt(s));
}

/**
 * Rechnet Eingänge und Soll-Termine der Schrittkette neu durch.
 *
 * Regeln (in Verlaufsreihenfolge, Vorgänger stehen immer davor):
 * 1. Ein Schritt, der ansteht oder erledigt ist, erhält – falls noch nicht
 *    vorhanden – einen festen Eingang (`eingangIst`): den spätesten Abschluss
 *    seiner Vorgänger (`abschlussFuerNachfolger`: Ist, mindestens deren
 *    Eingang – beim ersten Schritt im ersten Durchlauf allein das Ist), ohne
 *    Vorgänger den Start. Danach ändert er sich nicht mehr von selbst – auch
 *    nicht, wenn er nach einer früheren Regel entstand. Ausnahme ist der
 *    erste Schritt im ersten Durchlauf (`istErsterSchritt`): Solange er offen
 *    ist, beginnt er bei jedem Nachrechnen am früheren Datum aus Start und
 *    Eingang Soll – so rechnet auch der Basisplan, und das Ergebnis hängt
 *    nicht davon ab, ob das Eingang Soll vor oder nach dem Anlegen des Laufs
 *    eingetragen wurde. Festgehalten wird sein Eingang erst beim Erledigen –
 *    als geplanter Beginn: Er bestimmt sein eigenes Soll, nicht die Nachfolger.
 *    Offene, nicht anstehende Schritte haben keinen festen Eingang.
 * 2. Soll = Eingang + Frist in Arbeitstagen (mindestens der nächste
 *    Arbeitstag). Ein von Hand gesetztes Soll bleibt; der erste Schritt im
 *    ersten Durchlauf erhält das Eingang Soll des Eintrags, falls hinterlegt –
 *    nicht aber ein Zweiganfang, dessen Eingang aus einem Rücksprung stammt.
 *    Ein erledigter bzw. übersprungener Schritt hält sein Soll aus Eingang +
 *    Frist fest (`sollFest`, gesetzt in der ersten Rechnung nach dem
 *    Erledigen): Später geänderte freie Tage verschieben nur offene Schritte.
 *    Ist der Schritt nicht mehr erledigt (Wieder öffnen, Rücksprung), entfällt
 *    das festgehaltene Soll.
 * 3. Künftige Schritte rechnen mit dem voraussichtlichen Eingang: erledigte
 *    Vorgänger mit ihrem Abschluss, offene mit ihrem Soll, frühestens heute.
 *    Diese Prognose liegt nie in der Vergangenheit.
 * Schritte außerhalb des Verlaufs erhalten weder Eingang noch Soll – außer
 * einem von Hand gesetzten Soll: Es bleibt stehen und gilt, sobald der Schritt
 * (wieder) erreicht wird. „Von Hand“ ohne Datum gibt es nicht; das Kennzeichen
 * wird dann zurückgenommen, sonst stünde das nächste berechnete Soll als von
 * Hand gesetzt fest.
 */
export function recalcSollDaten(
  steps: RunStep[],
  start: ISODate,
  feiertage: ISODate[],
  /**
   * Soll-Termin für den Eingang der Unterlage. Ist er hinterlegt, hat der
   * erste Schritt im ersten Durchlauf keine Frist, sondern genau dieses Datum.
   */
  eingangSoll: ISODate | null = null,
  /** Stichtag der Prognose; null = ohne Stichtag (reine Planung, z. B. Simulation). */
  heute: ISODate | null = today(),
): RunStep[] {
  const verlauf = verfolgen(steps);
  const anstehend = new Set(anstehendeSchritte(verlauf).map((s) => s.id));
  const berechnet = new Map<ID, RunStep>();

  const fertig = (s: RunStep): ISODate | null => abschlussFuerNachfolger(s, istErsterSchritt(s, verlauf)) ?? s.sollDatum;
  const prognoseFertig = (s: RunStep): ISODate | null =>
    istErledigt(s) ? fertig(s) : spaetestes([s.sollDatum, heute]);

  // Beginn des ersten Schritts im ersten Durchlauf: das frühere Datum aus Start und Eingang Soll
  const beginn = eingangSoll && eingangSoll < start ? eingangSoll : start;

  for (const step of verlauf.schritte) {
    const vorIds = verlauf.vorgaenger.get(step.id) ?? [];
    const ohneVorgaenger = vorIds.length === 0;
    const vorgaenger = vorIds.map((id) => berechnet.get(id)).filter((s): s is RunStep => Boolean(s));
    const steht = anstehend.has(step.id);
    const erledigt = istErledigt(step);
    const erster = istErsterSchritt(step, verlauf);

    // 1. Fester Eingang – der des ersten Schritts gilt erst mit dem Erledigen als fest
    let eingangIst = step.eingangIst ?? null;
    if (erster && steht && !erledigt) eingangIst = beginn;
    else if (steht || erledigt) {
      if (!eingangIst) {
        eingangIst = erster ? beginn : ohneVorgaenger ? start : spaetestes(vorgaenger.filter((v) => istErledigt(v)).map(fertig));
      }
    } else {
      eingangIst = null;
    }

    // 2. Eingang für die Rechnung: fest bzw. voraussichtlich
    let eingang: ISODate;
    if (eingangIst) eingang = eingangIst;
    else if (ohneVorgaenger) eingang = erster ? beginn : start;
    else {
      eingang = spaetestes(vorgaenger.map(prognoseFertig)) ?? start;
      if (heute && !steht && !erledigt && eingang < heute) eingang = heute;
    }

    // 3. Soll
    let soll: ISODate;
    let sollFest: ISODate | undefined;
    // Von Hand gilt nur mit Datum (ältere Stände führen das Kennzeichen auch ohne)
    const vonHand = step.sollManuell && Boolean(step.sollDatum);
    if (vonHand && step.sollDatum) soll = step.sollDatum;
    // Eingang Soll gilt nur im ersten Durchlauf und nicht für einen Zweiganfang,
    // der erst beim erneuten Betreten seines Blocks beginnt (Eingang aus dem Rücksprung)
    else if (erster && eingangSoll) soll = eingangSoll;
    else {
      // Erledigt: das beim Erledigen festgehaltene Soll – neue freie Tage verschieben es nicht mehr
      soll =
        erledigt && step.sollFest
          ? step.sollFest
          : naechsterArbeitstag(addDays(eingang, step.fristTage, true, feiertage), feiertage);
      if (erledigt) sollFest = soll;
    }

    const gleich =
      step.eingangIst === eingangIst &&
      step.eingangDatum === eingang &&
      step.sollDatum === soll &&
      step.sollManuell === vonHand &&
      step.sollFest === sollFest;
    berechnet.set(
      step.id,
      gleich ? step : { ...step, eingangIst, eingangDatum: eingang, sollDatum: soll, sollManuell: vonHand, sollFest },
    );
  }

  let geaendert = false;
  const ergebnis = steps.map((step) => {
    const imVerlauf = berechnet.get(step.id);
    if (imVerlauf) {
      if (imVerlauf !== step) geaendert = true;
      return imVerlauf;
    }
    // Außerhalb des Verlaufs: kein Eingang, kein berechnetes Soll – ein von Hand
    // gesetztes Soll bleibt (vereinbarter Termin, falls der Schritt doch noch drankommt)
    const vonHand = step.sollManuell && Boolean(step.sollDatum);
    const soll = vonHand ? step.sollDatum : null;
    const eingangIst = istErledigt(step) ? step.eingangIst : null;
    // Ein festgehaltenes Soll bleibt, solange der Schritt erledigt ist
    const sollFest = istErledigt(step) ? step.sollFest : undefined;
    if (
      step.sollDatum === soll &&
      step.sollManuell === vonHand &&
      step.eingangDatum === null &&
      step.eingangIst === eingangIst &&
      step.sollFest === sollFest
    ) {
      return step;
    }
    geaendert = true;
    return { ...step, sollDatum: soll, sollManuell: vonHand, eingangDatum: null, eingangIst, sollFest };
  });
  return geaendert ? ergebnis : steps;
}

/**
 * Rechnet einen kompletten Lauf mit den Projekteinstellungen durch. Liefert
 * den Lauf selbst, wenn sich nichts ändert.
 */
export function recalcRun(
  run: PlanRun,
  project: Project | undefined,
  doc?: { eingangSoll: ISODate | null },
  heute: ISODate | null = today(),
): PlanRun {
  // Ein neu gestarteter, durch einen neuen Index bzw. eine neue Ausgabe oder
  // durch eine Sicherung ersetzter Lauf bleibt zum Nachschlagen so stehen, wie
  // er endete – ein neues Eingang Soll des Eintrags gilt nur noch für den neuen
  // Lauf (sonst bekäme der erste Schritt des alten Index nachträglich dessen Soll).
  // Ebenso ein abgeschlossener Lauf, an dessen Stelle ein neuer Index trat.
  if (
    run.ersetztDurch ||
    (run.status === 'abgebrochen' &&
      (run.abbruchArt === 'neu_gestartet' || run.abbruchArt === 'neuer_index' || run.abbruchArt === 'aus_sicherung'))
  ) {
    return run;
  }
  const feiertage = project?.settings.feiertage ?? [];
  // Hält der Lauf das Eingang Soll seines Index fest (ersatzlos abgebrochen, danach ein neuer Index),
  // gilt dieses – nicht das des Eintrags (eingangSollDesLaufs)
  const steps = recalcSollDaten(run.steps, run.start, feiertage, eingangSollDesLaufs(run, doc), heute);
  return steps === run.steps ? run : { ...run, steps };
}

/* ------------------------------------------------------------------ */
/* Status                                                              */
/* ------------------------------------------------------------------ */

/**
 * Ampel eines Schritts. Nur anstehende Schritte können fällig oder überfällig
 * sein; künftige Schritte (`anstehend = false`) stehen höchstens „Im Plan“ –
 * ihr Soll ist eine Prognose. Ob ein Schritt ansteht, weiß nur der Aufrufer
 * (siehe aktuelleSchritte); deshalb gibt es dafür keine Vorgabe. Überfällig
 * ist ein Schritt ab dem Tag nach dem Soll; fällig, sobald bis zum Soll
 * höchstens die Vorlaufzeit bleibt – gezählt in Arbeitstagen des Projekts
 * (`vorlaufVon`).
 */
export function ampelFuerSchritt(step: RunStep, vorlauf: Vorlauf, anstehend: boolean, heute: ISODate = today()): Ampel {
  if (step.status === 'erledigt' || step.status === 'uebersprungen') return 'erledigt';
  if (!step.sollDatum) return 'neutral';
  if (!anstehend) return 'geplant';
  if (diffDays(heute, step.sollDatum) < 0) return 'ueberfaellig';
  if (tage(heute, step.sollDatum, vorlauf) <= vorlauf.tage) return 'faellig';
  return 'geplant';
}

/**
 * Der führende anstehende Schritt: von den anstehenden der mit dem frühesten
 * Soll (bei parallelen Zweigen können mehrere Schritte zugleich anstehen –
 * siehe aktuelleSchritte).
 */
export function aktuellerSchritt(run: Pick<PlanRun, 'steps'>): RunStep | undefined {
  let fuehrend: RunStep | undefined;
  for (const s of aktuelleSchritte(run)) {
    if (!fuehrend) fuehrend = s;
    else if (s.sollDatum && (!fuehrend.sollDatum || s.sollDatum < fuehrend.sollDatum)) fuehrend = s;
  }
  return fuehrend;
}

const fortschrittSpeicher = new WeakMap<PlanRun, number>();

/**
 * Fortschritt eines Laufs in Prozent, gewichtet nach Fristen: Fristen der im
 * laufenden Durchlauf erledigten Verlaufsschritte ÷ (diese + Fristen aller
 * laut Prognose noch ausstehenden Ausführungen, Rücksprünge und Wiederholungen
 * eingeschlossen). Ohne Fristen zählen die Schritte. Ein Rücksprung senkt den
 * Fortschritt also, weil die Wiederholung aussteht. 100 % hat nur ein
 * abgeschlossener Lauf; ein laufender bleibt höchstens bei 99 % – auch wenn nur
 * noch Schritte ohne Frist ausstehen. Das Ergebnis wird je Lauf-Objekt
 * zwischengespeichert – jede Änderung erzeugt ein neues Objekt. Pakete und
 * Projekte bilden das Mittel der Lauf-Werte.
 */
export function fortschritt(
  run: PlanRun,
  project?: Pick<Project, 'settings'>,
  doc?: { eingangSoll: ISODate | null },
): number {
  const gespeichert = fortschrittSpeicher.get(run);
  if (gespeichert !== undefined) return gespeichert;
  let wert: number;
  if (run.steps.length === 0) wert = 0;
  else if (run.status === 'abgeschlossen') wert = 100;
  else {
    const erledigt = verfolgen(run.steps).schritte.filter(istErledigt);
    const rest = prognose(run, project, doc).ausfuehrungen;
    const fertig = erledigt.reduce((summe, s) => summe + s.fristTage, 0);
    const offen = rest.reduce((summe, a) => summe + a.frist, 0);
    if (fertig + offen > 0) wert = Math.round((fertig / (fertig + offen)) * 100);
    else if (erledigt.length + rest.length > 0) wert = Math.round((erledigt.length / (erledigt.length + rest.length)) * 100);
    else wert = 0;
    wert = Math.min(99, wert);
  }
  fortschrittSpeicher.set(run, wert);
  return wert;
}

/**
 * Hinweis zu einem abgebrochenen Lauf: ersatzlos beendet oder durch einen
 * neuen Index bzw. eine neue Ausgabe ersetzt.
 */
export function abbruchHinweis(run: PlanRun, kind: DocumentKind = 'plan'): string {
  if (run.status !== 'abgebrochen') return '';
  if (run.abbruchArt === 'aufgeteilt') return 'in Einzelläufe der Pläne aufgeteilt';
  if (run.abbruchArt === 'gebuendelt') return 'wieder im Planlauf des Verzeichnisses gebündelt';
  if (run.abbruchArt === 'neu_gestartet') return 'mit geändertem Workflow neu gestartet';
  if (run.abbruchArt === 'aus_sicherung') return 'durch den Stand einer Sicherung ersetzt';
  if (run.abbruchArt !== 'neuer_index') return 'ersatzlos abgebrochen';
  if (run.abbruchNeuerIndex) return `ersetzt durch ${INDEX_LABEL[kind]} ${run.abbruchNeuerIndex}`;
  return kind === 'verzeichnis' ? 'ersetzt durch neue Ausgabe' : 'ersetzt durch neuen Index';
}

/**
 * Hinweis zu einem abgeschlossenen Lauf, an dessen Stelle ein neuer Index bzw.
 * eine neue Ausgabe trat (Planänderung) – sonst leer.
 */
export function ersetztHinweis(run: PlanRun, kind: DocumentKind = 'plan'): string {
  if (!run.ersetztDurch) return '';
  return `ersetzt durch ${INDEX_LABEL[kind]} ${run.ersetztDurch.index || '–'} am ${formatDate(run.ersetztDurch.datum)}`;
}

/** Läuft noch und ist nicht abgebrochen. */
export function istAktiv(run: PlanRun): boolean {
  return run.status === 'laufend';
}

/* ------------------------------------------------------------------ */
/* Auswertungen                                                        */
/* ------------------------------------------------------------------ */

export interface FristEintrag {
  run: PlanRun;
  step: RunStep;
  project: Project;
  ampel: Ampel;
  /**
   * Kalendertage bis zum Soll (9999 ohne Soll) – nur zum Sortieren, auch über
   * Projekte verschiedener Zählweise; angezeigt wird zaehlweise.relativText.
   */
  tageBisSoll: number;
}

/**
 * Die anstehenden Schritte aller laufenden Planläufe, sortiert nach
 * Dringlichkeit – ein Eintrag je anstehendem Schritt (in parallelen Zweigen
 * stehen mehrere Schritte eines Laufs zugleich an). Kommende Schritte
 * erscheinen erst, wenn sie an der Reihe sind; abgebrochene und
 * abgeschlossene Läufe bleiben außen vor.
 */
export function offeneFristen(data: AppData, projectIds?: ID[]): FristEintrag[] {
  const eintraege: FristEintrag[] = [];
  for (const run of eigenstaendigeLaeufe(data.documents, data.runs)) {
    if (projectIds && !projectIds.includes(run.projectId)) continue;
    if (!istAktiv(run)) continue;
    const project = data.projects.find((p) => p.id === run.projectId);
    if (!project) continue;
    for (const step of aktuelleSchritte(run)) {
      const ampel = ampelFuerSchritt(step, vorlaufVon(project), true);
      if (ampel === 'erledigt') continue;
      eintraege.push({
        run,
        step,
        project,
        ampel,
        tageBisSoll: step.sollDatum ? diffDays(today(), step.sollDatum) : 9999,
      });
    }
  }
  return eintraege.sort((a, b) => a.tageBisSoll - b.tageBisSoll);
}

/**
 * Anstehende Schritte, die bei der eigenen Person liegen – nach derselben Regel
 * wie das Erinnern (`anEigenePerson`, domain/mailRegeln.ts): der eigene Kontakt,
 * ohne Person die Funktion Planlaufmanagement. Ein selbst übernommener Schritt
 * steht also dabei, ein an jemand anderen abgegebener nicht. Alle, die gerade
 * an der Reihe sind, nicht dagegen Schritte, die erst später an die Reihe kommen.
 */
export function eigeneTodos(data: AppData, projectIds?: ID[]): FristEintrag[] {
  return offeneFristen(data, projectIds).filter((f) => anEigenePerson(data.contacts, f.step.contactId, f.step.roleName));
}

/**
 * Ist die Funktion eine des Gewerks? Gewerke gelten ohne Groß-/Kleinschreibung
 * und Leerzeichen am Rand als dieselben – ein Eintrag mit „lst“ findet die
 * Funktionen „LST“. Übergreifende Funktionen (`gewerk: null`) gehören zu keinem.
 */
export function rolleDesGewerks(rolle: Pick<Role, 'gewerk'>, gewerk: string): boolean {
  return rolle.gewerk !== null && gleichesGewerk(rolle.gewerk, gewerk);
}

/** Zwei Angaben eines Gewerks – ohne Groß-/Kleinschreibung und Leerzeichen am Rand. */
export function gleichesGewerk(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Funktionen, die für einen Eintrag eines Gewerks in Frage kommen: die des
 * Gewerks und die übergreifenden – je Bezeichnung einmal. Ein Schritt merkt sich
 * nur die Bezeichnung; welche Funktion und damit welche Person gemeint ist,
 * ergibt sich aus dem Gewerk des Eintrags (siehe kontaktFuerRolleUndGewerk).
 * Ohne Gewerk kommen alle Funktionen in Frage.
 */
export function funktionenFuerGewerk(rollen: Role[], gewerk: string): string[] {
  const passend = rollen.filter((r) => !gewerk.trim() || r.gewerk === null || rolleDesGewerks(r, gewerk));
  return [...new Set(passend.map((r) => r.name))];
}

/**
 * Die Funktion, die ein Schritt mit dieser Bezeichnung bei einem Eintrag des
 * Gewerks meint: die Funktion des Gewerks, ersatzweise die übergreifende
 * gleichen Namens – ohne Blick auf die Besetzung. Danach richtet sich die
 * Seite im Terminnachweis. Wessen Besetzung für den Schritt gilt, sagt
 * `zustaendigeRolle`: Dort springt die besetzte übergreifende Funktion ein,
 * wenn die des Gewerks niemand ausfüllt.
 */
export function rolleFuerSchritt<T extends Pick<Role, 'name' | 'gewerk'>>(rollen: T[], roleName: string, gewerk: string): T | undefined {
  const gleich = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const passende = rollen.filter((r) => gleich(r.name, roleName));
  return passende.find((r) => rolleDesGewerks(r, gewerk)) ?? passende.find((r) => r.gewerk === null);
}

/**
 * Die Funktion, deren Besetzung für einen Schritt mit dieser Bezeichnung bei
 * einem Eintrag des Gewerks gilt: die Funktion des Gewerks, wenn jemand sie
 * ausfüllt – sonst die besetzte übergreifende gleichen Namens. Eine unbesetzte
 * Funktion des Gewerks verdrängt die besetzte übergreifende also nicht: Der
 * Katalog liefert viele Bezeichnungen je Gewerk mit, besetzt ist oft nur die
 * übergreifende. Füllt keine von beiden jemand aus, ist es die Funktion, die
 * der Schritt meint (`rolleFuerSchritt`).
 *
 * Das Gewerk zählt ohne Groß-/Kleinschreibung (`rolleDesGewerks`) – ebenso in
 * `rolleFuerSchritt`, `seiteFuerSchritt` und `funktionenFuerGewerk`.
 *
 * Die einzige Stelle, die diese Regel kennt: Zuständigkeit, neue Planläufe,
 * E-Mail-Regeln „an Funktion“ und die Vorbelegung im Schrittdialog fragen
 * `kontaktFuerRolleUndGewerk`; beim Umbenennen einer Funktion (und bei der
 * Umstellung auf den Funktionskatalog) ziehen die Schritte mit, für die sie
 * hiernach galt.
 */
export function zustaendigeRolle(kontakte: Contact[], rollen: Role[], roleName: string, gewerk: string): Role | undefined {
  const gleich = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const passende = rollen.filter((r) => gleich(r.name, roleName));
  const besetzt = (rolle: Role | undefined): rolle is Role =>
    !!rolle && kontakte.some((c) => c.zuordnungen.some((z) => z.roleId === rolle.id));
  const desGewerks = passende.find((r) => rolleDesGewerks(r, gewerk));
  const uebergreifend = passende.find((r) => r.gewerk === null);
  if (besetzt(desGewerks)) return desGewerks;
  if (besetzt(uebergreifend)) return uebergreifend;
  return desGewerks ?? uebergreifend;
}


/** Die Person, die einen Schritt mit dieser Funktion bei einem Eintrag des Gewerks bearbeitet (siehe `zustaendigeRolle`). */
export function kontaktFuerRolleUndGewerk(
  kontakte: Contact[],
  rollen: Role[],
  roleName: string,
  gewerk: string,
): ID | null {
  const rolle = zustaendigeRolle(kontakte, rollen, roleName, gewerk);
  if (!rolle) return null;
  return kontakte.find((c) => c.zuordnungen.some((z) => z.roleId === rolle.id))?.id ?? null;
}

/** Angezeigter Name einer Person: Vor- und Nachname, ersatzweise die Firma. */
export function kontaktName(kontakt: Pick<Contact, 'vorname' | 'nachname' | 'firma'> | undefined): string {
  if (!kontakt) return '';
  return `${kontakt.vorname} ${kontakt.nachname}`.trim() || kontakt.firma.trim();
}

/**
 * Seite, der ein Schritt im Terminnachweis zugerechnet wird: die Seite der
 * Projektfunktion (Funktion des Gewerks, ersatzweise die übergreifende gleichen
 * Namens – wie bei der Zuständigkeit), ohne passende Funktion die Vorbelegung
 * aus der Bezeichnung.
 */
export function seiteFuerSchritt(roleName: string, rollen: Role[], gewerk: string): Seite | null {
  const gleich = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const passende = rollen.filter((r) => gleich(r.name, roleName));
  const rolle = passende.find((r) => rolleDesGewerks(r, gewerk)) ?? passende.find((r) => r.gewerk === null);
  if (!rolle) return seiteAusFunktion(roleName);
  return rolle.seite !== undefined ? rolle.seite : seiteAusFunktion(rolle.name);
}

/** Was beim Abschluss eines Schritts als Momentaufnahme festgehalten wird. */
export interface AbschlussKontext {
  /** Funktionen des Projekts. */
  rollen: Role[];
  /** Kontakte des Projekts. */
  kontakte: Contact[];
  /** Gewerk des Eintrags. */
  gewerk: string;
  /** Angemeldete Person. */
  bearbeiter: string;
}

/** Name eines Planlaufs: Codierung bzw. Titel des Eintrags, dazu Index bzw. Ausgabe. */
export function planlaufName(eintrag: { kind: DocumentKind; nummer: string; titel: string; index: string }): string {
  return `Planlauf ${eintrag.nummer || eintrag.titel}${
    eintrag.index ? ` ${INDEX_LABEL[eintrag.kind]} ${eintrag.index}` : ''
  }`;
}

/**
 * Neuer Planlauf eines Eintrags nach einem Workflow: die Schritte der Vorlage,
 * die Zuständigen nach der Besetzung der Funktionen für das Gewerk des Eintrags.
 * Planläufe starten immer mit dem Eintrag – beim Anlegen wie beim Import.
 */
export function planlaufAusWorkflow(
  vorlage: ProcessTemplate,
  eintrag: {
    projectId: ID;
    documentId: ID;
    kind: DocumentKind;
    nummer: string;
    titel: string;
    index: string;
    gewerk: string;
  },
  kontakte: Contact[],
  rollen: Role[],
  start: ISODate,
  newId: () => string,
): Omit<PlanRun, 'id'> {
  return {
    projectId: eintrag.projectId,
    documentId: eintrag.documentId,
    templateId: vorlage.id,
    templateName: vorlage.name,
    name: planlaufName(eintrag),
    index: eintrag.index,
    start,
    status: 'laufend',
    abbruchGrund: null,
    abbruchDatum: null,
    abbruchArt: null,
    abbruchNeuerIndex: null,
    steps: stepsAusTemplate(
      vorlage,
      (roleName) => kontaktFuerRolleUndGewerk(kontakte, rollen, roleName, eintrag.gewerk),
      newId,
    ),
    bemerkung: '',
    protokoll: [],
    basis: null,
  };
}

/**
 * Lauf, der nicht abgebrochen, sondern in eine andere Form überführt wurde:
 * aufgeteilt in Einzelläufe, wieder im Verzeichnis gebündelt, mit geändertem
 * Workflow neu gestartet oder durch den Stand einer Sicherung ersetzt. Solche
 * Läufe zählen nicht als Abbruch des Eintrags.
 */
export function laufUeberfuehrt(run: Pick<PlanRun, 'status' | 'abbruchArt'>): boolean {
  return (
    run.status === 'abgebrochen' &&
    (run.abbruchArt === 'aufgeteilt' ||
      run.abbruchArt === 'gebuendelt' ||
      run.abbruchArt === 'neu_gestartet' ||
      run.abbruchArt === 'aus_sicherung')
  );
}

/**
 * Der direkte Vorgänger eines Laufs: der Lauf desselben Eintrags davor, an
 * dessen Stelle dieser mit seinem Index bzw. seiner Ausgabe trat. Überführte
 * Läufe zählen nicht – nach „Workflow ändern …“ ist es der Vorgänger des
 * bisherigen Laufs. Neue Läufe werden stets angehängt, die Reihenfolge im
 * Bestand ist also die zeitliche.
 */
export function vorgaengerLauf(run: Pick<PlanRun, 'id' | 'documentId'>, runs: readonly PlanRun[]): PlanRun | undefined {
  const position = runs.findIndex((r) => r.id === run.id);
  return runs
    .slice(0, Math.max(position, 0))
    .filter((r) => r.documentId === run.documentId && !laufUeberfuehrt(r))
    .at(-1);
}

/**
 * Der Lauf belegt seinen Eintrag – solange es ihn gibt, startet der
 * Eintragsdialog keinen neuen: der aktuelle Lauf (istAktuellerLauf) und ein
 * ersatzlos abgebrochener (der Eintrag wird nicht weiterverfolgt). Überführte
 * und durch einen neuen Index abgelöste Läufe belegen ihn nicht – an ihre
 * Stelle trat ein anderer; wurde der gelöscht, lässt sich neu starten.
 */
export function belegtEintrag(run: Pick<PlanRun, 'status' | 'abbruchArt' | 'ersetztDurch'>): boolean {
  return !laufUeberfuehrt(run) && !laufAbgeloest(run);
}

/**
 * Der ersatzlos abgebrochene Lauf eines Eintrags, der keinen aktuellen Lauf
 * (istAktuellerLauf) hat – er belegt den Eintrag, ist aber nicht aktuell. Ein
 * neuer Index startet dann einen neuen Planlauf, im Planlisten-Import wie im
 * Eintragsdialog (`neuerIndexStarten`); der abgebrochene bleibt, wie er ist.
 */
export function ersatzlosAbgebrochenerLauf(documentId: ID, runs: readonly PlanRun[]): PlanRun | undefined {
  const eigene = runs.filter((r) => r.documentId === documentId);
  return eigene.some(istAktuellerLauf) ? undefined : eigene.filter(belegtEintrag).at(-1);
}

/**
 * Der abgeschlossene aktuelle Lauf (istAktuellerLauf) eines Planverzeichnisses,
 * neben dem keiner läuft – die einzige Stelle für die Frage, ob sich Pläne mit
 * eigenem Lauf noch in das Verzeichnis bündeln lassen. Gibt es ihn, nicht: Ein
 * zweiter Lauf stünde als aktueller neben ihm. Den Weg zu einem neuen
 * gemeinsamen Lauf macht dann eine neue Ausgabe frei (`neuerIndexStarten`).
 * Ein ersatzlos abgebrochener oder abgelöster Lauf zählt nicht.
 */
export function abgeschlossenerVerzeichnislauf(verzeichnisId: ID, runs: readonly PlanRun[]): PlanRun | undefined {
  const aktuelle = runs.filter((r) => r.documentId === verzeichnisId && istAktuellerLauf(r));
  return aktuelle.some((r) => r.status === 'laufend') ? undefined : aktuelle.at(-1);
}

/**
 * Wie es um den gemeinsamen Planlauf eines Planverzeichnisses steht – danach richtet sich, ob ein Plan, der neu
 * hineinkommt, in ihm mitläuft: Er läuft, ist abgeschlossen oder ersatzlos abgebrochen; `null`, wenn es (noch)
 * keinen gibt, der es belegt (`belegtEintrag`).
 */
export function verzeichnislaufStand(verzeichnisId: ID, runs: readonly PlanRun[]): PlanRun['status'] | null {
  if (abgeschlossenerVerzeichnislauf(verzeichnisId, runs)) return 'abgeschlossen';
  if (ersatzlosAbgebrochenerLauf(verzeichnisId, runs)) return 'abgebrochen';
  return runs.some((r) => r.documentId === verzeichnisId && istAktuellerLauf(r)) ? 'laufend' : null;
}

/**
 * Eigenständig geführte Planläufe.
 *
 * Maßgeblich ist hatEigenenPlanlauf: Pläne eines gebündelten Verzeichnisses
 * laufen im Lauf des Verzeichnisses mit, ein Verzeichnis mit Plänen einzeln
 * hat selbst keinen Lauf. Ein laufender Planlauf eines Plans zählt immer –
 * dafür sorgt `eigeneLaeufeNachziehen` (domain/bestand.ts) nach jeder Änderung
 * und beim Laden. Nicht dazu gehören nur beendete Läufe mitlaufender Pläne;
 * sie bleiben erhalten (`IndexStaende`).
 */
export function eigenstaendigeLaeufe(documents: PlanDocument[], runs: PlanRun[]): PlanRun[] {
  return runs.filter((r) => {
    const doc = documents.find((d) => d.id === r.documentId);
    return !doc || hatEigenenPlanlauf(doc, documents);
  });
}

/**
 * Anfang des Protokolleintrags, mit dem `laufUebernehmen` einen übernommenen
 * Lauf kennzeichnet – `uebernahmeVermerk` erkennt ihn daran.
 */
export const UEBERNAHME_VERMERK = 'Stand übernommen aus';

/**
 * Der letzte Übernahmevermerk im Protokoll eines Laufs – null, wenn er nicht
 * den Stand eines anderen Eintrags übernahm. Danach richten sich die Chronik
 * und der Hinweis im Terminnachweis (`uebernahmeHinweis` in nachweis.ts).
 */
export function uebernahmeVermerk(run: Pick<PlanRun, 'protokoll'>): ProtokollEintrag | null {
  let letzter: ProtokollEintrag | null = null;
  for (const p of run.protokoll ?? []) {
    if (!p.art && p.text.startsWith(UEBERNAHME_VERMERK) && (!letzter || p.zeitpunkt > letzter.zeitpunkt)) letzter = p;
  }
  return letzter;
}

/**
 * Übernimmt einen Planlauf samt Stand für einen anderen Eintrag – etwa wenn
 * ein Plan aus dem gebündelten Lauf seines Verzeichnisses herausgelöst wird.
 * Erledigte Schritte bleiben erledigt, der offene Schritt bleibt offen, Start
 * und Termine laufen weiter; frühere Durchläufe, Erinnerungen, Basisplan und
 * Protokoll gehen mit. Schritte und Antworten erhalten neue Kennungen;
 * Verweise (Nachfolger, Antwortziele, gewählte Antwort, Protokoll, Basis-
 * Fristen) werden umgebogen. Das Protokoll erhält den Eintrag „Stand
 * übernommen aus …“.
 */
export function laufUebernehmen(
  quelle: PlanRun,
  ziel: { documentId: ID; name: string; index: string; bemerkung: string },
  neueId: (prefix: string) => ID,
  vermerk: { zeitpunkt?: string; bearbeiter?: string } = {},
): Omit<PlanRun, 'id'> {
  const schrittIds = new Map(quelle.steps.map((s) => [s.id, neueId('rs')]));
  const umbiegen = (z: ID | 'ende' | null) => (z === 'ende' || z === null ? z : (schrittIds.get(z) ?? null));
  const protokoll: ProtokollEintrag[] = [
    ...(quelle.protokoll ?? []).map((e) => ({
      ...e,
      stepId: e.stepId === null ? null : (schrittIds.get(e.stepId) ?? null),
    })),
    {
      zeitpunkt: vermerk.zeitpunkt ?? new Date().toISOString(),
      bearbeiter: vermerk.bearbeiter ?? '',
      stepId: null,
      text: `${UEBERNAHME_VERMERK} „${quelle.name}“`,
    },
  ];
  const basis = quelle.basis
    ? {
        ...quelle.basis,
        fristen: Object.fromEntries(
          Object.entries(quelle.basis.fristen).map(([id, frist]) => [schrittIds.get(id) ?? id, frist]),
        ),
      }
    : null;
  return {
    projectId: quelle.projectId,
    documentId: ziel.documentId,
    templateId: quelle.templateId,
    templateName: quelle.templateName,
    name: ziel.name,
    index: ziel.index,
    start: quelle.start,
    status: 'laufend',
    abbruchGrund: null,
    abbruchDatum: null,
    abbruchArt: null,
    abbruchNeuerIndex: null,
    bemerkung: ziel.bemerkung,
    protokoll,
    basis,
    // Das übernommene Soll erledigter Schritte kann noch in Kalendertagen stehen (Terminnachweis)
    ...(quelle.kalendertageVorFassung20 ? { kalendertageVorFassung20: true } : {}),
    steps: quelle.steps.map((s) => {
      const antwortIds = new Map(s.antworten.map((a) => [a.id, neueId('ant')]));
      return {
        ...s,
        id: schrittIds.get(s.id)!,
        naechster: umbiegen(s.naechster),
        antworten: s.antworten.map((a) => ({ ...a, id: antwortIds.get(a.id)!, ziel: umbiegen(a.ziel) })),
        gewaehlteAntwortId: s.gewaehlteAntwortId ? (antwortIds.get(s.gewaehlteAntwortId) ?? null) : null,
      };
    }),
  };
}

/**
 * Laufende Nummerierung der Pläne und Planverzeichnisse eines Projekts.
 *
 * Planverzeichnisse und Einzelpläne werden in der Reihenfolge ihrer Anlage
 * fortlaufend nummeriert; die Pläne eines Verzeichnisses erhalten dessen
 * Nummer mit angehängtem Zähler (3.1, 3.2 …). Planpakete bleiben ohne Nummer.
 * Gelöschte Einträge geben ihre Nummer wieder frei, da stets neu durchgezählt
 * wird; abgebrochene Einträge behalten sie, weil der Eintrag bestehen bleibt.
 */
export function lfdNummern(documents: PlanDocument[]): Map<ID, string> {
  const nummern = new Map<ID, string>();
  const eintraege = documents.filter((d) => d.kind !== 'paket');
  const istKind = (d: PlanDocument) =>
    d.kind === 'plan' && d.parentId !== null && eintraege.some((x) => x.id === d.parentId);

  let zaehler = 0;
  for (const d of eintraege) {
    if (!istKind(d)) nummern.set(d.id, String(++zaehler));
  }

  const unterZaehler = new Map<ID, number>();
  for (const d of eintraege) {
    if (!istKind(d)) continue;
    const eltern = nummern.get(d.parentId!);
    if (!eltern) continue;
    const n = (unterZaehler.get(d.parentId!) ?? 0) + 1;
    unterZaehler.set(d.parentId!, n);
    nummern.set(d.id, `${eltern}.${n}`);
  }
  return nummern;
}

/**
 * Erzeugt aus einer Vorlage die Schritte eines neuen Laufs: neue Kennungen
 * (Ziele werden mitgezogen), alle Lauffelder leer, die ersten anstehenden
 * Schritte „laufend“.
 */
export function stepsAusTemplate(
  template: ProcessTemplate,
  contactFuerRolle: (roleName: string) => ID | null,
  newId: () => string,
): RunStep[] {
  // Schritt-IDs werden neu vergeben; Antwortziele müssen mitgezogen werden.
  const idMap = new Map<ID, ID>();
  template.steps.forEach((s) => idMap.set(s.id, newId()));

  // Die ersten anstehenden Schritte (bei einem Block am Anfang: alle Zweiganfänge) laufen
  return statusAbgleichen(template.steps.map((s): RunStep => ({
    ...neueLaufFelder(),
    id: idMap.get(s.id)!,
    name: s.name,
    typ: s.typ,
    roleName: s.roleName,
    contactId: contactFuerRolle(s.roleName),
    contactManuell: false,
    fristTage: s.fristTage,
    abweichung: false,
    bemerkung: s.beschreibung,
    antworten: s.antworten.map((a, i) => ({
      id: newId(),
      text: a.text,
      ziel: a.ziel === 'ende' || a.ziel === null ? a.ziel : (idMap.get(a.ziel) ?? null),
      nacharbeit: a.nacharbeit ?? i > 0,
      mails: a.mails ?? [],
    })),
    naechster: s.naechster === 'ende' || s.naechster === null ? s.naechster : (idMap.get(s.naechster) ?? null),
    nachweis: s.nachweis,
    // E-Mail-Regeln des Workflows gelten im Lauf weiter (siehe domain/mailRegeln.ts)
    mails: s.mails ?? [],
    versandAnliegen: s.versandAnliegen ?? null,
    parallel: s.parallel ?? null,
  })));
}

/**
 * Die Felder eines Laufschritts, die zu Beginn eines Laufs leer sind –
 * Termine (samt Grund und Seite eines Solls von Hand), Ist, Antwort,
 * Durchlauf, Historie, Erinnerungen, Nachweis-Nr. mit Freigabedatum, der Tag
 * des Prüfberichts, unterbrochene Schritte.
 */
export function neueLaufFelder(): Pick<
  RunStep,
  | 'sollDatum'
  | 'sollManuell'
  | 'sollGrund'
  | 'sollSeite'
  | 'sollFest'
  | 'istDatum'
  | 'status'
  | 'letzteErinnerung'
  | 'gewaehlteAntwortId'
  | 'durchlauf'
  | 'nachweisNummer'
  | 'freigabeDatum'
  | 'pruefberichtErstellt'
  | 'eingangIst'
  | 'eingangGeschaetzt'
  | 'eingangDatum'
  | 'abschlussInfo'
  | 'historie'
  | 'erinnerungen'
  | 'verzugZuordnung'
  | 'nacharbeitSeite'
  | 'blockDurchgang'
  | 'unterbrochen'
> {
  return {
    sollDatum: null,
    sollManuell: false,
    sollGrund: undefined,
    sollSeite: undefined,
    sollFest: undefined,
    istDatum: null,
    status: 'offen',
    letzteErinnerung: null,
    gewaehlteAntwortId: null,
    durchlauf: 1,
    nachweisNummer: null,
    freigabeDatum: undefined,
    pruefberichtErstellt: undefined,
    eingangIst: null,
    eingangGeschaetzt: false,
    eingangDatum: null,
    abschlussInfo: null,
    historie: [],
    erinnerungen: [],
    verzugZuordnung: [],
    nacharbeitSeite: null,
    blockDurchgang: 1,
    unterbrochen: undefined,
  };
}

/**
 * Schritte für einen neuen Lauf aus den Schritten eines bisherigen (neuer
 * Index bzw. neue Ausgabe): gleiche Kette mit neuen Kennungen, alle Termine,
 * Ergebnisse, Historie und Erinnerungen zurückgesetzt. Die ersten
 * anstehenden Schritte sind „laufend“. Abweichungen bleiben gekennzeichnet.
 * Von Hand gesetzte Personen gehen nicht mit – auch nicht die aus
 * „Anstehenden Schritt … bei … lassen“: Jeder Schritt des neuen Laufs folgt
 * der aktuellen Besetzung (`zustaendigkeitenNachziehen` nach dem `mutate`).
 */
export function schritteFuerNeuenLauf(steps: RunStep[], neueId: (prefix: string) => ID): RunStep[] {
  const idMap = new Map(steps.map((s) => [s.id, neueId('rs')]));
  const umbiegen = (z: ID | 'ende' | null) => (z === 'ende' || z === null ? z : (idMap.get(z) ?? null));
  return statusAbgleichen(
    steps.map((s) => ({
      ...s,
      ...neueLaufFelder(),
      contactId: null,
      contactManuell: false,
      id: idMap.get(s.id)!,
      naechster: umbiegen(s.naechster),
      antworten: s.antworten.map((a) => ({ ...a, id: neueId('ant'), ziel: umbiegen(a.ziel) })),
    })),
  );
}

/**
 * Bearbeitbare Kopie der Schritte eines Workflows für einen neuen Planlauf –
 * mit neuen IDs und umgebogenen Antwortzielen. Die Vorlage selbst bleibt
 * unberührt.
 */
export function vorlagenSchritte(
  vorlage: ProcessTemplate | undefined,
  neueId: (prefix: string) => string,
): ProcessTemplateStep[] {
  if (!vorlage) return [];
  const idMap = new Map(vorlage.steps.map((s) => [s.id, neueId('ts')]));
  const umbiegen = (ziel: ID | 'ende' | null) => (ziel === 'ende' || ziel === null ? ziel : (idMap.get(ziel) ?? null));
  return vorlage.steps.map((s) => ({
    ...s,
    id: idMap.get(s.id)!,
    // „Weiter mit“ und Antwortziele zeigen auf die neuen IDs – sonst gingen Sprünge verloren
    naechster: umbiegen(s.naechster),
    antworten: s.antworten.map((a, i) => ({
      ...a,
      id: neueId('ant'),
      ziel: umbiegen(a.ziel),
      nacharbeit: a.nacharbeit ?? i > 0,
    })),
    parallel: s.parallel ?? null,
  }));
}

/**
 * Schritte eines neuen Planlaufs aus den für ihn bearbeiteten Workflow-
 * Schritten. Was es im Workflow so nicht gibt – eingefügt oder mit anderer
 * Bezeichnung, Frist, Funktion oder Art –, wird als Abweichung gekennzeichnet
 * (`ohneGegenstueck` in workflowVergleich.ts).
 */
export function laufSchritteAusVorlage(
  vorlage: ProcessTemplate | undefined,
  bearbeitet: ProcessTemplateStep[],
  kontaktFuerRolle: (roleName: string) => ID | null,
  neueId: () => string,
): RunStep[] {
  const schritte = stepsAusTemplate(
    { id: vorlage?.id ?? '', projectId: null, name: '', beschreibung: '', herkunft: 'manuell', steps: bearbeitet },
    kontaktFuerRolle,
    neueId,
  );
  const ohne = ohneGegenstueck(schritte, { steps: vorlage?.steps ?? [] });
  return schritte.map((s) => (ohne.has(s.id) ? { ...s, abweichung: true } : s));
}

/**
 * „Erledigte Schritte übernehmen“ beim Neustart mit geändertem Workflow:
 * Entlang des neuen Verlaufs ab Beginn erhält jeder anstehende Schritt den
 * Stand des erledigten (bzw. übersprungenen) Schritts gleicher Bezeichnung und
 * Funktion aus dem laufenden Durchlauf des alten Laufs – Status, Ist, Eingang,
 * Antwort (über ihren Text), Nachweis-Nr. mit Freigabedatum, Tag des
 * Prüfberichts, Momentaufnahme, Nacharbeit-Ursache und was er unterbrach
 * (`unterbrochen`). Beim ersten anstehenden Schritt ohne Gegenstück (in einem Block:
 * sobald kein anstehender mehr eines hat) endet die Übernahme; ebenso, bevor
 * eine übernommene Antwort einen Rücksprung auslösen würde. Jeder alte
 * Schritt wird höchstens einmal verwendet. Danach behält jeder anstehende
 * Schritt, der schon im alten Lauf anstand (gleiche Bezeichnung und Funktion),
 * dessen festen Eingang (`eingangAnstehenderUebernehmen`) – sonst wäre er zu
 * Unrecht überfällig.
 */
export function erledigteUebernehmen(alt: RunStep[], neu: RunStep[]): RunStep[] {
  const gleich = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const verwendet = new Set<ID>();
  let steps = neu;
  for (let runde = 0; runde < neu.length; runde++) {
    let uebernommen = false;
    for (const s of aktuelleSchritte({ steps })) {
      const vorlage = alt.find(
        (a) => !verwendet.has(a.id) && istErledigt(a) && gleich(a.name, s.name) && gleich(a.roleName, s.roleName),
      );
      if (!vorlage) continue;
      let gewaehlteAntwortId: ID | null = null;
      if (s.typ === 'entscheidung' && s.antworten.length > 0) {
        const text = massgeblicheAntwort(vorlage)?.text ?? '';
        const antwort = s.antworten.find((a) => gleich(a.text, text));
        if (!antwort) continue;
        gewaehlteAntwortId = antwort.id;
      }
      const kandidat = steps.map((x) =>
        x.id === s.id
          ? {
              ...x,
              status: vorlage.status,
              istDatum: vorlage.istDatum,
              eingangIst: vorlage.eingangIst,
              eingangGeschaetzt: vorlage.eingangGeschaetzt,
              gewaehlteAntwortId: gewaehlteAntwortId ?? x.gewaehlteAntwortId,
              nachweisNummer: vorlage.nachweisNummer,
              freigabeDatum: vorlage.freigabeDatum,
              pruefberichtErstellt: vorlage.pruefberichtErstellt,
              unterbrochen: vorlage.unterbrochen,
              abschlussInfo: vorlage.abschlussInfo,
              nacharbeitSeite: vorlage.nacharbeitSeite,
            }
          : x,
      );
      // Würde die übernommene Antwort zurückführen, endet die Übernahme davor
      const verlauf = verfolgen(kandidat);
      const ort = ortImVerlauf(verlauf, s.id);
      const zweigZurueck = ort?.art === 'zweig' && ort.zweig.rueckSprungZu && ort.zweig.schritte.every(istErledigt);
      const obenZurueck = verlauf.rueckSprungZu && verlauf.schritte.every(istErledigt);
      if (!ort || zweigZurueck || obenZurueck) continue;
      verwendet.add(vorlage.id);
      steps = statusAbgleichen(kandidat);
      uebernommen = true;
    }
    if (!uebernommen) break;
  }
  return eingangAnstehenderUebernehmen(alt, steps);
}

/**
 * Ein Schritt, der im alten Lauf ansteht und im neuen Lauf wieder ansteht
 * (gleiche Bezeichnung und Funktion, jeder alte höchstens einmal), behält
 * seinen festen Eingang – die Fristenrechnung (`recalcSollDaten`) setzt einen
 * vorhandenen Eingang nicht neu – und was er beim Einfügen unterbrach.
 */
function eingangAnstehenderUebernehmen(alt: RunStep[], neu: RunStep[]): RunStep[] {
  const gleich = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const bisher = aktuelleSchritte({ steps: alt }).filter((a) => a.eingangIst);
  if (bisher.length === 0) return neu;
  const verwendet = new Set<ID>();
  const eingang = new Map<ID, RunStep>();
  for (const s of aktuelleSchritte({ steps: neu })) {
    const a = bisher.find((x) => !verwendet.has(x.id) && gleich(x.name, s.name) && gleich(x.roleName, s.roleName));
    if (!a) continue;
    verwendet.add(a.id);
    eingang.set(s.id, a);
  }
  if (eingang.size === 0) return neu;
  return neu.map((s) => {
    const a = eingang.get(s.id);
    return a ? { ...s, eingangIst: a.eingangIst, eingangGeschaetzt: a.eingangGeschaetzt, unterbrochen: a.unterbrochen } : s;
  });
}

/** Text und Art der maßgeblichen Antwort eines Schritts (nur Entscheidungen). */
function antwortVon(s: RunStep): { text: string | null; nacharbeit: boolean } {
  if (s.typ !== 'entscheidung' || s.antworten.length === 0) return { text: null, nacharbeit: false };
  const a = istErledigt(s) ? massgeblicheAntwort(s) : s.antworten.find((x) => x.id === s.gewaehlteAntwortId);
  return { text: a?.text ?? null, nacharbeit: a?.nacharbeit ?? false };
}

/**
 * Hält den laufenden Durchlauf eines Schritts als Historieneintrag fest –
 * Nachweis-Nr. und Freigabedatum nur, wenn er abgeschlossen war: An einem
 * offenen Schritt sind sie nur die Vorbelegung (RunStep.nachweisNummer).
 */
export function durchlaufFesthalten(
  s: RunStep,
  grund: SchrittDurchlauf['grund'],
  zeitpunkt: string,
  kontext?: AbschlussKontext,
): SchrittDurchlauf {
  const antwort = antwortVon(s);
  const seite = s.abschlussInfo
    ? s.abschlussInfo.seite
    : kontext
      ? seiteFuerSchritt(s.roleName, kontext.rollen, kontext.gewerk)
      : seiteAusFunktion(s.roleName);
  return {
    durchlauf: s.durchlauf ?? 1,
    blockDurchgang: s.blockDurchgang ?? 1,
    name: s.name,
    roleName: s.roleName,
    seite,
    contactId: s.contactId,
    kontaktName:
      s.abschlussInfo?.kontaktName ?? (kontext ? kontaktName(kontext.kontakte.find((c) => c.id === s.contactId)) : ''),
    eingang: s.eingangIst ?? null,
    eingangGeschaetzt: s.eingangGeschaetzt ?? false,
    soll: s.sollDatum,
    sollManuell: s.sollManuell,
    ...(s.sollManuell && s.sollGrund ? { sollGrund: s.sollGrund } : {}),
    ...(s.sollManuell && s.sollSeite ? { sollSeite: s.sollSeite } : {}),
    ist: s.istDatum,
    status: s.status,
    fristTage: s.fristTage,
    antwort: antwort.text,
    antwortNacharbeit: antwort.nacharbeit,
    nacharbeitSeite: s.nacharbeitSeite ?? null,
    nachweisNummer: istErledigt(s) ? s.nachweisNummer : null,
    ...(istErledigt(s) && s.freigabeDatum ? { freigabeDatum: s.freigabeDatum } : {}),
    ...(s.pruefberichtErstellt ? { pruefberichtErstellt: s.pruefberichtErstellt } : {}),
    ...(s.unterbrochen ? { unterbrochen: s.unterbrochen } : {}),
    bemerkung: s.bemerkung,
    verzugZuordnung: s.verzugZuordnung ?? [],
    grund,
    beendetAm: zeitpunkt,
  };
}

/** Alle Schritte, die von Index `i` über irgendeinen Übergang erreichbar sind (Blöcke als Ganzes). */
function erreichbarVon(steps: RunStep[], i: number): Set<number> {
  const st = strukturVon(steps);
  const erreicht = new Set<number>();
  const warteschlange = [i];
  const hinzu = (j: number) => {
    const lage = st.lage[j];
    const ziele = lage ? lage.block.zweige.flat() : [j];
    for (const k of ziele) {
      if (erreicht.has(k)) continue;
      erreicht.add(k);
      warteschlange.push(k);
    }
  };
  erreicht.add(i);
  while (warteschlange.length > 0) {
    const j = warteschlange.shift()!;
    const s = steps[j];
    const ziele = s.typ === 'entscheidung' && s.antworten.length > 0 ? s.antworten.map((a) => a.ziel) : [s.naechster];
    for (const z of ziele) {
      const f = nachfolger(steps, j, z, st);
      if (f.art === 'schritt' || f.art === 'ausstieg') hinzu(f.index);
      else if (f.art === 'zweigende') {
        const ende = st.lage[j]!.block.ende;
        if (ende < steps.length) hinzu(ende);
      }
    }
  }
  return erreicht;
}

/**
 * Beginnt ab `zielId` einen weiteren Durchlauf – nach einem Rücksprung
 * (Auslöser: der Schritt, der zurückführt) oder bei erneuter Bearbeitung
 * eines wieder geöffneten Schritts.
 *
 * Bereich: das Ziel und alles, was im laufenden Durchlauf ab ihm begonnen
 * war – bei einem Zweig-Rücksprung nur der Rest des Zweigs, beim Wiedereintritt
 * in einen Block der ganze Block, bei einem wieder geöffneten Zweigschritt der
 * Rest seines Zweigs und alles nach dem Block. Dazu begonnene Schritte
 * außerhalb des Verlaufs, die vom Ziel aus erreichbar sind. Jeder dieser
 * Schritte erhält einen Historieneintrag und wird zurückgesetzt (offen, ohne
 * Ist, Antwort, Nachweis, festes Soll, Zuordnung, `unterbrochen`; Durchlauf + 1). Die Schritte,
 * mit denen es weitergeht (das Ziel bzw. bei einem Block alle Zweiganfänge),
 * werden „laufend“ mit Eingang = Ist des Auslösers (bzw. `optionen.eingang`).
 * Wird ein Block erneut ganz betreten, zählt sein Blockdurchgang hoch.
 * Bei einem wieder geöffneten Schritt hält sein Historieneintrag fest, wer die
 * erneute Bearbeitung verursacht hat (ohne Angabe der Planer).
 */
export function rueckSprungAnwenden(
  steps: RunStep[],
  zielId: ID,
  ausloeser: Pick<RunStep, 'id' | 'istDatum'> | null,
  grund: SchrittDurchlauf['grund'],
  zeitpunkt: string,
  optionen: { eingang?: ISODate; heute?: ISODate; kontext?: AbschlussKontext; oeffnungSeite?: Seite } = {},
): RunStep[] {
  const zielIndex = steps.findIndex((s) => s.id === zielId);
  if (zielIndex < 0) return steps;
  const verlauf = verfolgen(steps);
  const datum = optionen.eingang ?? ausloeser?.istDatum ?? optionen.heute ?? today();

  // Zweig-Rücksprung: ein Zweig, der zum Ziel zurückführt und den Auslöser enthält
  let zweigRueck: { schritte: RunStep[] } | null = null;
  if (grund === 'ruecksprung' && ausloeser) {
    for (const a of verlauf.abschnitte) {
      if (a.art !== 'parallel') continue;
      const z = a.zweige.find((x) => x.rueckSprungZu?.id === zielId && x.schritte.some((s) => s.id === ausloeser.id));
      if (z) zweigRueck = { schritte: z.schritte.slice(Math.max(0, z.schritte.findIndex((s) => s.id === zielId))) };
    }
  }

  const basis: RunStep[] = [];
  /** Blöcke, die nicht als Ganzes erneut betreten werden (Zweig-Rücksprung, erneute Bearbeitung im Zweig). */
  const nurZweig = new Set<ID>();
  if (zweigRueck) {
    basis.push(...zweigRueck.schritte);
    for (const s of zweigRueck.schritte) if (s.parallel) nurZweig.add(s.parallel.block);
  } else {
    // Ein Ziel in einem Block, dessen Zweig im Verlauf abgeschnitten ist, liegt über seinen Block im Verlauf
    const zielBlockId = steps[zielIndex].parallel?.block;
    const blockAbschnitt = verlauf.abschnitte.findIndex((a) => a.art === 'parallel' && a.block === zielBlockId);
    const ort: { art: 'oben' | 'zweig'; abschnitt: number; zweig?: Zweigverlauf<RunStep>; pos?: number } | null =
      ortImVerlauf(verlauf, zielId) ?? (blockAbschnitt >= 0 ? { art: 'zweig', abschnitt: blockAbschnitt } : null);
    if (ort) {
      let k = ort.abschnitt;
      if (ort.art === 'zweig' && ort.zweig && grund === 'wieder_geoeffnet') {
        basis.push(...ort.zweig.schritte.slice(ort.pos));
        const block = verlauf.abschnitte[k];
        if (block.art === 'parallel') nurZweig.add(block.block);
        k += 1;
      }
      for (const a of verlauf.abschnitte.slice(k)) {
        if (a.art === 'schritt') basis.push(a.step);
        else basis.push(...a.zweige.flatMap((z) => z.schritte));
      }
    } else {
      basis.push(steps[zielIndex]);
    }
    // Begonnene Schritte außerhalb des Verlaufs, die vom Ziel aus erreichbar sind
    const imVerlauf = new Set(verlauf.schritte.map((s) => s.id));
    for (const j of erreichbarVon(steps, zielIndex)) {
      if (!imVerlauf.has(steps[j].id)) basis.push(steps[j]);
    }
  }

  const bereich = new Set(basis.filter((s) => s.id === zielId || istBegonnen(s)).map((s) => s.id));
  // Erneut ganz betreten wird jeder Block, in dem etwas zurückgesetzt wird – außer
  // beim Rücksprung bzw. bei der erneuten Bearbeitung innerhalb eines Zweigs
  const bloeckeWieder = new Set<ID>();
  for (const s of steps) {
    if (s.parallel && bereich.has(s.id) && !nurZweig.has(s.parallel.block)) bloeckeWieder.add(s.parallel.block);
  }

  const oeffnung = grund === 'wieder_geoeffnet' ? { oeffnungSeite: optionen.oeffnungSeite ?? 'planer' } : {};
  const zurueckgesetzt = steps.map((s): RunStep => {
    const imBlock = s.parallel ? bloeckeWieder.has(s.parallel.block) : false;
    const blockDurchgang = (s.blockDurchgang ?? 1) + (imBlock ? 1 : 0);
    if (!bereich.has(s.id)) return imBlock ? { ...s, blockDurchgang } : s;
    return {
      ...s,
      historie: [
        ...(s.historie ?? []),
        { ...durchlaufFesthalten(s, grund, zeitpunkt, optionen.kontext), ...(s.id === zielId ? oeffnung : {}) },
      ],
      status: 'offen',
      istDatum: null,
      // Die Entscheidung wird im neuen Durchlauf erneut beantwortet.
      gewaehlteAntwortId: s.typ === 'entscheidung' ? null : s.gewaehlteAntwortId,
      nachweisNummer: null,
      freigabeDatum: undefined,
      pruefberichtErstellt: undefined,
      unterbrochen: undefined,
      sollManuell: false,
      sollGrund: undefined,
      sollSeite: undefined,
      sollFest: undefined,
      verzugZuordnung: [],
      abschlussInfo: null,
      nacharbeitSeite: null,
      letzteErinnerung: null,
      durchlauf: (s.durchlauf ?? 1) + 1,
      eingangIst: null,
      eingangGeschaetzt: false,
      blockDurchgang,
    };
  });

  // Weiter geht es mit dem Ziel und jedem Schritt des Bereichs, dessen Vorgänger
  // im bisherigen Verlauf außerhalb des Bereichs liegen; wird ein Block als Ganzes
  // erneut betreten, mit den Anfängen aller seiner Zweige
  const eintritte = new Set<ID>([zielId]);
  for (const s of verlauf.schritte) {
    if (!bereich.has(s.id)) continue;
    const vor = verlauf.vorgaenger.get(s.id) ?? [];
    if (vor.every((v) => !bereich.has(v))) eintritte.add(s.id);
  }
  const zielBlock = steps[zielIndex].parallel?.block;
  if (zielBlock && bloeckeWieder.has(zielBlock)) {
    const block = strukturVon(steps).bloecke.get(zielBlock);
    for (const zweig of block?.zweige ?? []) {
      // Zurückgesetzte bzw. noch nicht begonnene Zweiganfänge – Erledigtes bleibt unberührt
      const anfang = steps[zweig[0]];
      if (bereich.has(anfang.id) || !istBegonnen(anfang)) eintritte.add(anfang.id);
    }
  }
  return statusAbgleichen(
    zurueckgesetzt.map((s) => (eintritte.has(s.id) ? { ...s, status: 'laufend' as const, eingangIst: datum } : s)),
  );
}

/**
 * Gewerke, die in einem Projekt zur Auswahl stehen: die gepflegten Stammdaten
 * und zusätzlich jedes Gewerk, für das das Projekt eine Funktion führt. So
 * passen Planliste, Planläufe und der Reiter „Funktion“ immer zusammen.
 */
export function gewerkeFuerProjekt(
  data: Pick<AppData, 'gewerke' | 'roles'>,
  projectId: ID,
): string[] {
  const ausRollen = data.roles
    .filter((r) => r.projectId === projectId)
    .map((r) => r.gewerk)
    .filter((g): g is string => Boolean(g));
  return [...new Set([...data.gewerke, ...ausRollen])].sort((a, b) => a.localeCompare(b, 'de'));
}

/**
 * Ein eingegebenes oder eingelesenes Gewerk in der Schreibweise der
 * Gewerkeliste des Projekts (`gewerkeFuerProjekt`): „lst“ wird „LST“. Ein
 * Gewerk, das die Liste nicht kennt, bleibt, wie es ist (ohne Leerzeichen am
 * Rand). Beim Speichern im Eintragsdialog, in den Sammelaktionen und beim
 * Import der Planliste.
 */
export function gewerkWieInListe(gewerke: readonly string[], gewerk: string): string {
  const text = gewerk.trim();
  return (text && gewerke.find((g) => gleichesGewerk(g, text))) || text;
}

/**
 * Nennt die Eingabe ein Gewerk, das die Gewerkeliste des Projekts
 * (`gewerkeFuerProjekt`) nicht führt? Verglichen wird wie überall ohne
 * Groß-/Kleinschreibung (`gleichesGewerk`); eine leere Eingabe ist kein Gewerk.
 * Ein solches Gewerk ist zulässig – die Eingabe ist frei –, nur führt das
 * Projekt keine Funktion dafür: Das Feld „Gewerk“ weist darauf hin
 * (components/GewerkFeld.tsx).
 */
export function gewerkNichtInListe(gewerke: readonly string[], gewerk: string): boolean {
  return Boolean(gewerk.trim()) && !gewerke.some((g) => gleichesGewerk(g, gewerk));
}

/* ------------------------------------------------------------------ */
/* Eigener Kontakt in den markierten Projekten                         */
/* ------------------------------------------------------------------ */

/** Zerlegt den angezeigten Namen in Vor- und Nachname. */
function namensTeile(name: string): { vorname: string; nachname: string } {
  const teile = name.trim().split(/\s+/);
  if (teile.length < 2) return { vorname: teile[0] ?? '', nachname: '' };
  return { vorname: teile.slice(0, -1).join(' '), nachname: teile[teile.length - 1] };
}

/**
 * Führt die angemeldete Person in jedem markierten Projekt und
 * besetzt dort das Planlaufmanagement.
 *
 * Markiert jemand ein Projekt („meine Projekte“), ist er dort immer der
 * Zuständige des Planlaufmanagements – auch wenn er dort noch nicht
 * geführt wurde. Der Eintrag wird deshalb bei jeder Änderung angelegt bzw.
 * nachgezogen – Name und Kontaktdaten (E-Mail, Telefon, Anschrift) aus
 * „Angemeldet als“ –, die Funktion bei anderen Kontakten desselben Projekts
 * entfernt und die zugehörigen Schritte laufender Planläufe umgehängt.
 */
export function eigeneKontakteSichern(daten: AppData, neueId: (prefix: string) => string): AppData {
  const { vorname, nachname } = namensTeile(daten.bearbeiter?.name || STANDARD_BEARBEITER);
  const email = daten.bearbeiter?.email ?? '';
  const telefon = daten.bearbeiter?.telefon ?? '';
  const anschrift = daten.bearbeiter?.anschrift ?? '';
  let contacts = daten.contacts;
  let geaendert = false;

  for (const projekt of daten.projects.filter((p) => p.markiert)) {
    const rolle = daten.roles.find(
      (r) => r.projectId === projekt.id && r.name === EIGENE_ROLLE && r.gewerk === null,
    );
    const vorhanden = contacts.find((c) => c.projectId === projekt.id && c.eigen);

    // Eintrag anlegen oder Namen und Funktion nachziehen
    let eigenerId: ID;
    if (!vorhanden) {
      eigenerId = neueId('con');
      contacts = [
        {
          id: eigenerId,
          projectId: projekt.id,
          anrede: '',
          vorname,
          nachname,
          firma: EIGENE_ROLLE,
          email,
          telefon,
          mobil: '',
          oe: '',
          anschrift,
          sharepointEingang: '',
          sharepointAusgang: '',
          zuordnungen: rolle ? [{ roleId: rolle.id, gewerk: null }] : [],
          notiz: '',
          eigen: true,
        },
        ...contacts,
      ];
      geaendert = true;
    } else {
      eigenerId = vorhanden.id;
      const fehlt = rolle ? !vorhanden.zuordnungen.some((z) => z.roleId === rolle.id) : false;
      const angabenAlt =
        vorhanden.vorname !== vorname ||
        vorhanden.nachname !== nachname ||
        vorhanden.email !== email ||
        vorhanden.telefon !== telefon ||
        vorhanden.anschrift !== anschrift;
      if (angabenAlt || fehlt) {
        contacts = contacts.map((c) =>
          c.id === eigenerId
            ? {
                ...c,
                vorname,
                nachname,
                email,
                telefon,
                anschrift,
                zuordnungen: fehlt ? [...c.zuordnungen, { roleId: rolle!.id, gewerk: null }] : c.zuordnungen,
              }
            : c,
        );
        geaendert = true;
      }
    }

    // Das Planlaufmanagement ist in diesem Projekt allein Sache der eigenen Person
    if (rolle) {
      const doppelt = contacts.some(
        (c) => c.projectId === projekt.id && c.id !== eigenerId && c.zuordnungen.some((z) => z.roleId === rolle.id),
      );
      if (doppelt) {
        contacts = contacts.map((c) =>
          c.projectId === projekt.id && c.id !== eigenerId
            ? { ...c, zuordnungen: c.zuordnungen.filter((z) => z.roleId !== rolle.id) }
            : c,
        );
        geaendert = true;
      }
    }

  }

  return geaendert ? { ...daten, contacts } : daten;
}

/**
 * Zieht die Zuständigkeiten laufender Planläufe aus der Besetzung nach.
 *
 * Ein Schritt nennt eine Funktion; wer sie ausfüllt, steht unter Rollen &
 * Funktionen des Projekts. Wird eine Person erst später eingetragen oder wechselt sie
 * während des Projekts, gilt die neue Besetzung sofort – auch für bereits
 * gestartete Planläufe. Von Hand gesetzte Personen (`contactManuell`) und
 * abgeschlossene Schritte bleiben unangetastet: sie halten fest, wer den
 * Schritt tatsächlich bearbeitet hat. „Von Hand“ ohne Person gibt es nicht –
 * die Oberfläche setzt es nie; Stände, in denen ein von Hand eingetragener
 * Kontakt gelöscht wurde, führen es noch und folgen hier wieder der Besetzung.
 */
export function zustaendigkeitenNachziehen(daten: AppData): AppData {
  let geaendert = false;

  // Hunderte Schritte fragen dieselben Funktionen: je Projekt, Funktion und Gewerk einmal suchen
  const besetzungen = new Map<ID, (roleName: string, gewerk: string) => ID | null>();
  const besetzungVon = (projectId: ID) => {
    const kontakte = daten.contacts.filter((c) => c.projectId === projectId);
    const rollen = daten.roles.filter((r) => r.projectId === projectId);
    const gefunden = new Map<string, ID | null>();
    return (roleName: string, gewerk: string) => {
      const schluessel = JSON.stringify([roleName, gewerk]);
      const bekannt = gefunden.get(schluessel);
      if (bekannt !== undefined) return bekannt;
      const contactId = kontaktFuerRolleUndGewerk(kontakte, rollen, roleName, gewerk);
      gefunden.set(schluessel, contactId);
      return contactId;
    };
  };

  const runs = daten.runs.map((run) => {
    if (run.status !== 'laufend') return run;
    const besetzung = besetzungen.get(run.projectId) ?? besetzungVon(run.projectId);
    besetzungen.set(run.projectId, besetzung);
    const gewerk = daten.documents.find((d) => d.id === run.documentId)?.gewerk ?? '';

    let laufGeaendert = false;
    const steps = run.steps.map((step) => {
      const vonHand = step.contactManuell && step.contactId !== null;
      if (vonHand || step.status === 'erledigt') return step;
      const contactId = besetzung(step.roleName, gewerk);
      if (contactId === step.contactId && !step.contactManuell) return step;
      laufGeaendert = true;
      return { ...step, contactId, contactManuell: false };
    });
    if (!laufGeaendert) return run;
    geaendert = true;
    return { ...run, steps };
  });

  return geaendert ? { ...daten, runs } : daten;
}
