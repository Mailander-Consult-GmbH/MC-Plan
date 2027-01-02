/**
 * Gliederung und Zeilenwerte der Planlaufübersicht eines Projekts.
 *
 * Dieselben Regeln gelten für die Liste im Reiter „Planläufe“ und für den
 * Export (Kurz- und Langfassung): Planpakete sind reine Überschriften, ein
 * gebündelt laufendes Planverzeichnis ist ein Planlauf, dessen Pläne mitlaufen,
 * und ein Verzeichnis mit einzeln laufenden Plänen fasst diese nur zusammen.
 * Abgebrochene Läufe stehen gesammelt am Ende. Je Eintrag zählt allein sein
 * aktueller Lauf (istAktuellerLauf); ein abgeschlossener Lauf, an dessen
 * Stelle ein neuer Index trat, steht nur noch unter „Indexstände“ am Eintrag.
 *
 * Dazu Planlauf und Stand je Eintrag der Planliste (planlaufZeilen).
 */
import {
  AMPEL_LABEL,
  aktuelleSchritte,
  aktuellerSchritt,
  ampelFuerSchritt,
  eigenstaendigeLaeufe,
  fortschritt,
  laufUeberfuehrt,
  verlaufDerKette,
  type Ampel,
} from './engine';
import { istErledigt, type Verlauf } from './ablauf';
import { vorlaufVon, type Vorlauf } from './zaehlweise';
import {
  RUN_STATUS_LABEL,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  istEingangPLM,
  verzeichnisGebuendelt,
  type AppData,
  type ID,
  type PlanDocument,
  type PlanRun,
  type Project,
  type RunStatus,
  type RunStep,
} from './types';

/** Farbton einer Statusangabe – entspricht den Badges der Oberfläche. */
export type StatusTon = '' | 'green' | 'orange' | 'red' | 'blue' | 'gelb';

/** Eine Zeile der Übersicht: ein Planlauf mit seinem Eintrag. */
export interface UebersichtEintrag {
  run: PlanRun;
  doc: PlanDocument | undefined;
  /** Der führende anstehende Schritt – von mehreren der mit dem frühesten Soll. */
  step: RunStep | undefined;
  /**
   * Alle anstehenden Schritte, der führende zuerst, die übrigen nach Soll. In
   * parallelen Zweigen stehen mehrere Schritte eines Laufs zugleich an.
   */
  schritte: RunStep[];
}

/**
 * Ein Eintrag der obersten Ebene einer Gruppe: ein Planlauf – oder ein
 * Planverzeichnis, dessen Pläne einzeln laufen und das sie nur zusammenfasst.
 */
export type Knoten =
  | { art: 'lauf'; eintrag: UebersichtEintrag }
  | { art: 'klammer'; verzeichnis: PlanDocument; kinder: UebersichtEintrag[] };

/** Zusammengefasster Stand eines Planpakets bzw. einer Verzeichnisklammer. */
export interface Stand {
  pct: number;
  status: RunStatus | null;
  ampel: Ampel | null;
}

/**
 * Die Planläufe, die die Übersicht eines Projekts zeigt: je Eintrag der
 * aktuelle Lauf (laufend, sonst abgeschlossen – istAktuellerLauf). Abgebrochene
 * Läufe kommen vollständig dazu – auch der abgebrochene Vorgänger eines neuen
 * Index bleibt so sichtbar. Aufgeteilte bzw. wieder gebündelte Läufe sind kein
 * Abbruch und entfallen, ebenso abgeschlossene, an deren Stelle ein neuer Index
 * trat (sie stehen unter „Indexstände“ am Eintrag). Läufe von Plänen, die in
 * einem Planverzeichnis mitlaufen, zählen nicht.
 */
export function massgeblicheLaeufe(data: Pick<AppData, 'documents' | 'runs'>, projectId: ID): PlanRun[] {
  const laeufe = eigenstaendigeLaeufe(data.documents, data.runs).filter((r) => r.projectId === projectId);
  const rang = (r: PlanRun) => (r.status === 'laufend' ? 0 : 1);
  const verworfen = laeufe.filter((r) => r.status === 'abgebrochen' && !laufUeberfuehrt(r));
  const aktuell = laeufe
    .filter(istAktuellerLauf)
    .sort((a, b) => rang(a) - rang(b))
    .filter((r, i, alle) => alle.findIndex((x) => x.documentId === r.documentId) === i);
  return [...aktuell, ...verworfen];
}

/** Maßgebliches Planpaket – bei Plänen eines Verzeichnisses dessen Paket. */
export function paketVon(documents: PlanDocument[], doc: PlanDocument | undefined): ID | null {
  if (!doc) return null;
  if (doc.kind === 'plan' && doc.parentId) {
    const eltern = documents.find((d) => d.id === doc.parentId);
    if (eltern) return eltern.paketId;
  }
  return doc.paketId;
}

/**
 * Der „aktuelle Stand“ eines Laufs: der zuletzt erledigte Schritt vor dem
 * offenen. Übersprungene Schritte zählen nicht – es gilt der erledigte davor.
 * Ist ein früherer Schritt wieder geöffnet, zählen die erledigten Schritte
 * dahinter nicht – der Stand liegt nie hinter dem nächsten Schritt. In einem
 * parallelen Block zählt je Zweig, was vor seinem offenen Schritt erledigt ist;
 * von diesen Schritten aller Zweige gilt der mit dem spätesten Ist.
 * Nach einem Rücksprung setzt der Lauf die Schleife zurück; der auslösende
 * Schritt (etwa „Erneute Vorlage von Planer“) steht dann nur noch in der
 * Historie. Er zählt trotzdem, wenn er bis zum Wiedereingang eines anstehenden
 * Schritts erledigt wurde (siehe wiedereingangsStand).
 */
export function letzterAbgeschlossenerSchritt(run: PlanRun | undefined): LaufStand | undefined {
  if (!run) return undefined;
  const verlauf = verlaufDerKette(run.steps);
  return wiedereingangsStand(run, verlauf.schritte, standAufDemWeg(verlauf.abschnitte));
}

/** Aktueller Stand eines Laufs: Bezeichnung und Ist des zuletzt erledigten Schritts. */
export interface LaufStand {
  name: string;
  istDatum: string | null;
}

/** Später erledigter von zwei Schritten (nach Ist). */
const spaeter = <T extends LaufStand>(a: T | undefined, b: T) => (!a || (b.istDatum ?? '') >= (a.istDatum ?? '') ? b : a);

/**
 * Stand nach einem Wiedereingang: Ging ein anstehender Schritt im weiteren
 * Durchlauf nach dem bisherigen Stand wieder ein, gilt der zuletzt erledigte
 * Schritt bis zu diesem Wiedereingang – abseits des Wegs oder in der Historie
 * eines zurückgesetzten Schritts.
 */
function wiedereingangsStand(run: PlanRun, aufDemWeg: RunStep[], stand: LaufStand | undefined): LaufStand | undefined {
  if (run.status !== 'laufend') return stand;
  const eingang = aktuelleSchritte(run)
    .filter((s) => (s.durchlauf ?? 1) > 1 && s.eingangIst)
    .map((s) => s.eingangIst as string)
    .sort()
    .pop();
  if (!eingang || (stand?.istDatum && stand.istDatum >= eingang)) return stand;
  const weg = new Set(aufDemWeg.map((s) => s.id));
  const passt = (ist: string | null): ist is string =>
    Boolean(ist) && (ist as string) <= eingang && (!stand?.istDatum || (ist as string) >= stand.istDatum);
  let ausloeser: LaufStand | undefined;
  for (const s of run.steps) {
    for (const h of s.historie ?? []) {
      if (h.status === 'erledigt' && passt(h.ist)) ausloeser = spaeter(ausloeser, { name: h.name, istDatum: h.ist });
    }
    if (!weg.has(s.id) && s.status === 'erledigt' && passt(s.istDatum)) ausloeser = spaeter(ausloeser, s);
  }
  return ausloeser ?? stand;
}

/** Der zuletzt erledigte Schritt auf dem Weg vor dem ersten offenen. */
function standAufDemWeg(abschnitte: Verlauf<RunStep>['abschnitte']): RunStep | undefined {
  let stand: RunStep | undefined;
  for (const a of abschnitte) {
    if (a.art === 'schritt') {
      if (!istErledigt(a.step)) return stand;
      if (a.step.status === 'erledigt') stand = a.step;
      continue;
    }
    let imBlock: RunStep | undefined;
    let offen = false;
    for (const z of a.zweige) {
      for (const s of z.schritte) {
        if (!istErledigt(s)) {
          offen = true;
          break;
        }
        if (s.status === 'erledigt') imBlock = spaeter(imBlock, s);
      }
      if (z.rueckSprungZu) offen = true;
    }
    if (imBlock) stand = imBlock;
    if (offen) return stand;
  }
  return stand;
}

/** Anstehende Schritte eines Laufs: der führende zuerst, die übrigen nach Soll. */
export function anstehendeSchritte(run: PlanRun): RunStep[] {
  if (run.status !== 'laufend') return [];
  const fuehrend = aktuellerSchritt(run);
  const uebrige = aktuelleSchritte(run)
    .filter((s) => s !== fuehrend)
    .sort((a, b) => (a.sollDatum ?? '9999').localeCompare(b.sollDatum ?? '9999'));
  return fuehrend ? [fuehrend, ...uebrige] : uebrige;
}

/** Zeilen der Übersicht zu den gegebenen Läufen. */
export function eintraegeVon(documents: PlanDocument[], runs: PlanRun[]): UebersichtEintrag[] {
  return runs.map((run) => {
    const schritte = anstehendeSchritte(run);
    return {
      run,
      doc: documents.find((d) => d.id === run.documentId),
      step: schritte[0],
      schritte,
    };
  });
}

/**
 * Fortschritt eines Laufs, gewichtet nach Fristen (engine.fortschritt) – mit
 * Arbeitstagen, Feiertagen und Eingang Soll seines Projekts bzw. Eintrags.
 */
export function laufFortschritt(data: Pick<AppData, 'projects' | 'documents'>, run: PlanRun): number {
  return fortschritt(
    run,
    data.projects.find((p) => p.id === run.projectId),
    data.documents.find((d) => d.id === run.documentId),
  );
}

/** Mittel der Lauf-Werte (Pakete, Projekte); nur aktuelle Läufe zählen – keine abgebrochenen oder ersetzten. */
export function mittlererFortschritt(data: Pick<AppData, 'projects' | 'documents'>, runs: PlanRun[]): number {
  const gezaehlt = runs.filter(istAktuellerLauf);
  if (gezaehlt.length === 0) return 0;
  return Math.round(gezaehlt.reduce((summe, r) => summe + laufFortschritt(data, r), 0) / gezaehlt.length);
}

/**
 * Zahl der Planläufe je Status – „9 laufend · 13 abgeschlossen“, dieselben
 * Wörter wie im Kopf der Karte „Planläufe“; was es nicht gibt, entfällt. Für
 * die Zeile eines Planpakets bzw. eines Verzeichnisses mit Plänen einzeln (in
 * der Liste und im Export) und den Kopf der Excel-Blätter; `zusatz` hängt dort
 * die Farbe der Zeilen an („13 abgeschlossen (grün)“).
 */
export function laufZahlenText(
  eintraege: Pick<UebersichtEintrag, 'run'>[],
  zusatz: Partial<Record<RunStatus, string>> = {},
): string {
  return (['laufend', 'abgeschlossen', 'abgebrochen'] satisfies RunStatus[])
    .map((status) => ({ status, anzahl: eintraege.filter((e) => e.run.status === status).length }))
    .filter(({ anzahl }) => anzahl > 0)
    .map(({ status, anzahl }) => `${anzahl} ${status}${zusatz[status] ?? ''}`)
    .join(' · ');
}

/** Gliederung der Übersicht: Planpakete als Überschriften, abgebrochene Läufe am Ende. */
export interface Gliederung {
  /** Planpakete mit mindestens einem Eintrag – in der Reihenfolge des Bestands. */
  pakete: { paket: PlanDocument; eintraege: UebersichtEintrag[] }[];
  /** Einträge ohne Planpaket. */
  ohnePaket: UebersichtEintrag[];
  /** Abgebrochene Läufe. */
  verworfene: UebersichtEintrag[];
}

export function gliederungBilden(documents: PlanDocument[], eintraege: UebersichtEintrag[]): Gliederung {
  const verworfene = eintraege.filter((e) => e.run.status === 'abgebrochen');
  const laufende = eintraege.filter((e) => istAktuellerLauf(e.run));
  const pakete = documents
    .filter((d) => d.kind === 'paket' && laufende.some((e) => paketVon(documents, e.doc) === d.id))
    .map((paket) => ({ paket, eintraege: laufende.filter((e) => paketVon(documents, e.doc) === paket.id) }));
  const ohnePaket = laufende.filter((e) => !pakete.some((p) => p.paket.id === paketVon(documents, e.doc)));
  return { pakete, ohnePaket, verworfene };
}

/**
 * Oberste Ebene einer Gruppe – unsortiert. Pläne mit eigenem Lauf stehen unter
 * ihrem Verzeichnis: unter dessen Zeile, wenn es gebündelt läuft, sonst unter
 * einer Klammer. Ist das Verzeichnis nicht in der Liste, steht der Plan für sich.
 */
export function knotenBilden(documents: PlanDocument[], liste: UebersichtEintrag[]): Knoten[] {
  const mitLauf = new Set(liste.filter((e) => e.doc?.kind === 'verzeichnis').map((e) => e.doc!.id));
  const klammern = new Map<string, UebersichtEintrag[]>();
  const knoten: Knoten[] = [];
  for (const e of liste) {
    const elternId = e.doc?.kind === 'plan' ? e.doc.parentId : null;
    if (elternId && mitLauf.has(elternId)) continue;
    const eltern = elternId ? documents.find((d) => d.id === elternId) : undefined;
    if (eltern && !verzeichnisGebuendelt(eltern)) {
      // Klammer an der Stelle ihres ersten Plans einreihen
      if (!klammern.has(eltern.id)) {
        klammern.set(eltern.id, []);
        knoten.push({ art: 'klammer', verzeichnis: eltern, kinder: klammern.get(eltern.id)! });
      }
      klammern.get(eltern.id)!.push(e);
      continue;
    }
    knoten.push({ art: 'lauf', eintrag: e });
  }
  return knoten;
}

/**
 * Pläne eines gebündelt laufenden Verzeichnisses, die in dessen Lauf
 * mitlaufen (also keinen eigenen Lauf haben).
 */
export function mitlaufendePlaene(documents: PlanDocument[], verzeichnisId: ID): PlanDocument[] {
  return documents.filter(
    (d) => d.kind === 'plan' && d.parentId === verzeichnisId && !hatEigenenPlanlauf(d, documents),
  );
}

/**
 * Stand einer Klammer – eines Planpakets oder eines Verzeichnisses mit einzeln
 * laufenden Plänen: Sie laufen selbst nicht; Fortschritt und Status ergeben
 * sich aus den enthaltenen Einträgen mit eigenem Lauf. Je Eintrag zählt der
 * aktuelle Lauf (istAktuellerLauf); abgebrochene und ersetzte bleiben außen vor.
 */
export function standVon(zugehoerig: PlanDocument[], basis: PlanRun[], project: Project): Stand {
  const vorlauf = vorlaufVon(project);
  const laufendZuerst = (r: PlanRun) => (r.status === 'laufend' ? 0 : 1);
  const laeufe = zugehoerig
    .map(
      (d) =>
        basis
          .filter((r) => r.documentId === d.id && istAktuellerLauf(r))
          .sort((a, b) => laufendZuerst(a) - laufendZuerst(b))[0],
    )
    .filter((r): r is PlanRun => Boolean(r));
  if (laeufe.length === 0) return { pct: 0, status: null, ampel: null };
  const pct = Math.round(
    laeufe.reduce((sum, r) => sum + fortschritt(r, project, zugehoerig.find((d) => d.id === r.documentId)), 0) /
      laeufe.length,
  );
  const status: RunStatus = laeufe.some((r) => r.status === 'laufend') ? 'laufend' : 'abgeschlossen';
  // Dringlichkeit: der kritischste anstehende Schritt der laufenden Einträge
  const ampeln = laeufe
    .filter((r) => r.status === 'laufend')
    .map((r) => laufAmpel(aktuelleSchritte(r), vorlauf));
  const ampel = AMPEL_RANG.find((a) => a !== 'erledigt' && ampeln.includes(a)) ?? (ampeln.length ? 'neutral' : null);
  return { pct, status, ampel };
}

/** Ampeln nach Dringlichkeit – die erste vorkommende gilt. */
const AMPEL_RANG: Ampel[] = ['ueberfaellig', 'faellig', 'geplant', 'neutral', 'erledigt'];

/**
 * Dringlichste Ampel über alle anstehenden Schritte eines Laufs; ohne
 * anstehenden Schritt „erledigt“.
 */
export function laufAmpel(schritte: RunStep[], vorlauf: Vorlauf): Ampel {
  const ampeln = schritte.map((s) => ampelFuerSchritt(s, vorlauf, true));
  return AMPEL_RANG.find((a) => ampeln.includes(a)) ?? 'erledigt';
}

/**
 * Status einer Zeile als Wert für Filter und Sortierung: abgeschlossen bzw.
 * abgebrochen, sonst die Ampel eines anstehenden Schritts – solange der
 * Eingang beim Planlaufmanagement aussteht „angekündigt“; ist er demnächst
 * fällig oder überfällig, zählt aber die Frist, wie in Übersicht und
 * Fristenliste.
 */
export type StatusWert = Ampel | 'angekuendigt' | 'abgeschlossen' | 'abgebrochen';

/**
 * Maßgeblicher Status einer Zeile – der dringlichste ihrer anstehenden
 * Schritte. Die einzige Stelle, die „angekündigt“ gegen die Frist abwägt:
 * Kacheln, Filter, Sortierung und Kennzeichen der Planlaufliste wie der Status
 * der Kurzfassung (`statusAnzeige`) fragen sie.
 */
export function statusWert(run: PlanRun, schritte: RunStep[], vorlauf: Vorlauf): StatusWert {
  if (run.status !== 'laufend') return run.status;
  const ampel = laufAmpel(schritte, vorlauf);
  if (ampel === 'ueberfaellig' || ampel === 'faellig') return ampel;
  if (schritte.some((s) => istEingangPLM(s.name))) return 'angekuendigt';
  return schritte.length ? ampel : 'neutral';
}

/**
 * Alle Statuswerte einer Zeile – je anstehendem Schritt einer. Der
 * Statusfilter trifft eine Zeile, sobald einer ihrer Schritte passt.
 */
export function statusWerte(run: PlanRun, schritte: RunStep[], vorlauf: Vorlauf): StatusWert[] {
  if (run.status !== 'laufend') return [run.status];
  if (schritte.length === 0) return ['neutral'];
  return [...new Set(schritte.map((s) => statusWert(run, [s], vorlauf)))];
}

/** Stand eines Planpakets aus seinen Einträgen mit eigenem Lauf. */
export function paketStand(documents: PlanDocument[], paketId: ID, basis: PlanRun[], project: Project): Stand {
  return standVon(
    documents.filter(
      (d) => d.kind !== 'paket' && paketVon(documents, d) === paketId && hatEigenenPlanlauf(d, documents),
    ),
    basis,
    project,
  );
}

/** Stand eines Verzeichnisses mit einzeln laufenden Plänen. */
export function verzeichnisStand(
  documents: PlanDocument[],
  verzeichnisId: ID,
  basis: PlanRun[],
  project: Project,
): Stand {
  return standVon(
    documents.filter(
      (d) => d.kind === 'plan' && d.parentId === verzeichnisId && hatEigenenPlanlauf(d, documents),
    ),
    basis,
    project,
  );
}

const AMPEL_TON: Record<Ampel, StatusTon> = {
  erledigt: 'green',
  ueberfaellig: 'red',
  faellig: 'orange',
  geplant: 'blue',
  neutral: '',
};

const RUN_STATUS_TON: Record<RunStatus, StatusTon> = {
  laufend: 'blue',
  abgeschlossen: 'green',
  abgebrochen: '',
};

/** Der Lauf wartet auf den Eingang beim Planlaufmanagement – er ist angekündigt. */
export function wartetAufEingang(run: PlanRun, schritte: RunStep[]): boolean {
  return run.status === 'laufend' && schritte.some((s) => istEingangPLM(s.name));
}

/**
 * Statusangabe einer Zeile, wie sie die Übersicht zeigt: abgeschlossen bzw.
 * abgebrochen, sonst „Angekündigt“ oder die dringlichste Ampel der anstehenden
 * Schritte (`statusWert`).
 */
export function statusAnzeige(
  run: PlanRun,
  schritte: RunStep[],
  vorlauf: Vorlauf,
): { text: string; ton: StatusTon } {
  if (run.status !== 'laufend') return { text: RUN_STATUS_LABEL[run.status], ton: RUN_STATUS_TON[run.status] };
  if (statusWert(run, schritte, vorlauf) === 'angekuendigt') return { text: 'Angekündigt', ton: 'gelb' };
  const ampel = laufAmpel(schritte, vorlauf);
  return { text: AMPEL_LABEL[ampel], ton: AMPEL_TON[ampel] };
}

/** Statusangabe eines Planpakets bzw. einer Verzeichnisklammer. */
export function standAnzeige(stand: Stand): { text: string; ton: StatusTon } | null {
  if (stand.status === 'laufend' && stand.ampel) return { text: AMPEL_LABEL[stand.ampel], ton: AMPEL_TON[stand.ampel] };
  if (stand.status) return { text: RUN_STATUS_LABEL[stand.status], ton: RUN_STATUS_TON[stand.status] };
  return null;
}

/* ------------------------------------------------------------------ */
/* Spalte „Planlauf“ und Filter der Planliste                          */
/* ------------------------------------------------------------------ */

/**
 * Maßgeblicher Planlauf eines Eintrags: der aktuelle (istAktuellerLauf –
 * laufend, sonst abgeschlossen), sonst der zuletzt abgebrochene, sonst der
 * zuletzt durch einen neuen Index ersetzte (dessen Nachfolger gelöscht wurde).
 * Überführte Läufe (aufgeteilt, gebündelt, neu gestartet, aus einer Sicherung)
 * zählen nicht – an ihre Stelle ist ein anderer Lauf getreten. Neue Läufe
 * werden stets angehängt; die Reihenfolge im Bestand ist die zeitliche.
 */
export function massgeblicherLauf(runs: PlanRun[], documentId: ID): PlanRun | undefined {
  const laeufe = runs.filter((r) => r.documentId === documentId && !laufUeberfuehrt(r)).reverse();
  return (
    laeufe.find((r) => istAktuellerLauf(r) && r.status === 'laufend') ??
    laeufe.find(istAktuellerLauf) ??
    laeufe.find((r) => r.status === 'abgebrochen') ??
    laeufe[0]
  );
}

/** Stand des Planlaufs in der Planliste – „angekündigt“ ist ein laufender Lauf vor dem Eingang beim Planlaufmanagement. */
export type PlanlaufStand = 'angekuendigt' | RunStatus | 'ohne';

/** Die Stände in den Wörtern der Zeile – Auswahl des Filters „Planlauf: alle“. */
export const PLANLAUF_STAENDE: { value: PlanlaufStand; label: string }[] = [
  { value: 'angekuendigt', label: 'Angekündigt' },
  { value: 'laufend', label: RUN_STATUS_LABEL.laufend },
  { value: 'abgeschlossen', label: RUN_STATUS_LABEL.abgeschlossen },
  { value: 'abgebrochen', label: RUN_STATUS_LABEL.abgebrochen },
  { value: 'ohne', label: 'Nicht gestartet' },
];

/** Was die Planliste zum Planlauf eines Eintrags zeigt. */
export interface PlanlaufZeile {
  /** Der Lauf, auf den die Spalte „Planlauf“ verweist. */
  run: PlanRun | undefined;
  /** Es ist der Lauf des Verzeichnisses, in dem der Plan mitläuft. */
  mitlaufend: boolean;
  /**
   * Der Stand, nach dem gefiltert wird. `null`, wo die Spalte „–“ zeigt: ein
   * Verzeichnis mit Plänen einzeln und ein Plan, dessen gebündeltes Verzeichnis
   * keinen Lauf hat – sie haben selbst keinen Planlauf, der starten könnte.
   */
  stand: PlanlaufStand | null;
}

/**
 * Planlauf und Stand je Eintrag der Planliste (Pläne und Planverzeichnisse) –
 * die einzige Stelle dafür: Spalte „Planlauf“, Kennzeichen „Angekündigt“, Farbe
 * der Zeile und der Filter „Planlauf: alle“ lesen denselben Wert und können
 * sich nicht widersprechen. Ein Plan, der im Verzeichnis mitläuft, zählt mit
 * dessen Lauf – auch wenn er früher einen eigenen hatte; nur wenn das
 * Verzeichnis keinen hat, steht jener weiter da.
 */
export function planlaufZeilen(documents: PlanDocument[], runs: PlanRun[], projectId: ID): Map<ID, PlanlaufZeile> {
  const jeEintrag = new Map<ID, PlanRun[]>();
  for (const r of runs) {
    const laeufe = jeEintrag.get(r.documentId);
    if (laeufe) laeufe.push(r);
    else jeEintrag.set(r.documentId, [r]);
  }
  const laufVon = (id: ID) => massgeblicherLauf(jeEintrag.get(id) ?? [], id);
  const standVonLauf = (run: PlanRun): PlanlaufStand =>
    wartetAufEingang(run, aktuelleSchritte(run)) ? 'angekuendigt' : run.status;
  return new Map(
    documents
      .filter((d) => d.projectId === projectId && d.kind !== 'paket')
      .map((d) => {
        const eigenstaendig = hatEigenenPlanlauf(d, documents);
        const verzeichnisLauf = !eigenstaendig && d.kind === 'plan' && d.parentId ? laufVon(d.parentId) : undefined;
        const run = verzeichnisLauf ?? laufVon(d.id);
        return [
          d.id,
          {
            run,
            mitlaufend: verzeichnisLauf !== undefined,
            stand: run ? standVonLauf(run) : eigenstaendig ? 'ohne' : null,
          },
        ];
      }),
  );
}

/* ------------------------------------------------------------------ */
/* Mehrfachauswahl im Reiter „Planläufe“                               */
/* ------------------------------------------------------------------ */

/**
 * Auswahlschlüssel einer Lauf-Zeile – dieselben wie `zeilenSchluessel` im
 * Export: der Lauf selbst und bei einem gebündelt laufenden Verzeichnis die
 * Pläne, die darin mitlaufen. Abgebrochene Läufe sind nicht wählbar.
 */
export function auswahlSchluessel(documents: PlanDocument[], eintrag: Pick<UebersichtEintrag, 'run' | 'doc'>): ID[] {
  if (!istAktuellerLauf(eintrag.run)) return [];
  const doc = eintrag.doc;
  const plaene = doc?.kind === 'verzeichnis' ? mitlaufendePlaene(documents, doc.id).map((p) => p.id) : [];
  return [eintrag.run.id, ...plaene];
}

/** Alle wählbaren Schlüssel der angezeigten Läufe (ohne abgebrochene). */
export function waehlbareSchluessel(documents: PlanDocument[], runs: PlanRun[]): Set<ID> {
  return new Set(
    runs.flatMap((run) => auswahlSchluessel(documents, { run, doc: documents.find((d) => d.id === run.documentId) })),
  );
}

/** Ein mitlaufender Plan wurde gewählt, ohne sein Verzeichnis – die Aktion wirkt auf dessen Lauf. */
export interface MitlaufendeWahl {
  verzeichnis: PlanDocument;
  lauf: PlanRun;
  /** Die gewählten Pläne … */
  gewaehlt: PlanDocument[];
  /** … von so vielen, die im Lauf mitlaufen. */
  plaene: number;
}

/**
 * Löst eine Auswahl in Planläufe auf (ohne Dubletten, in der Reihenfolge der
 * Läufe): gewählte Lauf-Zeilen und – für gewählte mitlaufende Pläne – der Lauf
 * ihres Verzeichnisses. Ist das Verzeichnis selbst nicht gewählt, nennt
 * `mitlaufend` den Lauf, damit die Oberfläche darauf hinweisen kann.
 * Abgebrochene Läufe bleiben außen vor.
 */
export function auswahlAufloesen(
  documents: PlanDocument[],
  runs: PlanRun[],
  auswahl: Set<ID>,
): { laeufe: PlanRun[]; mitlaufend: MitlaufendeWahl[] } {
  const laeufe: PlanRun[] = [];
  const mitlaufend: MitlaufendeWahl[] = [];
  for (const run of runs) {
    if (!istAktuellerLauf(run)) continue;
    const doc = documents.find((d) => d.id === run.documentId);
    const plaene = doc?.kind === 'verzeichnis' ? mitlaufendePlaene(documents, doc.id) : [];
    const gewaehlt = plaene.filter((p) => auswahl.has(p.id));
    if (auswahl.has(run.id)) laeufe.push(run);
    else if (doc && gewaehlt.length > 0) {
      laeufe.push(run);
      mitlaufend.push({ verzeichnis: doc, lauf: run, gewaehlt, plaene: plaene.length });
    }
  }
  return { laeufe, mitlaufend };
}

/** Hinweis zu einer mitlaufenden Wahl: „wirkt auf den Planlauf von <Verzeichnis> (n Pläne)“. */
export function mitlaufendHinweis(m: MitlaufendeWahl): string {
  const plan = m.gewaehlt.length === 1 ? `„${m.gewaehlt[0].titel}“` : `${m.gewaehlt.length} gewählte Pläne`;
  const name = [m.verzeichnis.nummer, m.verzeichnis.titel].filter(Boolean).join(' ');
  return `${plan} wirkt auf den Planlauf von ${name} (${m.plaene} ${m.plaene === 1 ? 'Plan' : 'Pläne'}).`;
}
