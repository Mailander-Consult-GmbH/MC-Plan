/**
 * Terminmatrix – ein Excel-Blatt im Export eines Projekts (Dialog „Planläufe
 * exportieren“, Umfang „Terminmatrix“; nur Excel, kein PDF): je Plan bzw.
 * Eintrag mit aktuellem Planlauf eine Zeile, je Schritt eine Spalte.
 *
 * Zeilen: gegliedert und gefiltert wie die Kurzfassung (`berichtBilden`,
 * domain/export.ts) mit denselben Kennspalten – Planpaket, Plancode,
 * Index/Ausgabe, Titel, Gewerk –, laufende Planläufe zuerst, abgeschlossene
 * gesondert (grün). Abgebrochene Läufe fehlen (`istAktuellerLauf`), ebenso
 * Verzeichnisklammern – ihre Pläne stehen mit eigenem Lauf darunter. Ein
 * mitlaufender Plan zeigt die Termine des Planlaufs seines Verzeichnisses.
 *
 * Spalten: die Schritte aller Läufe in der Reihenfolge ihres ersten Auftretens
 * im Verlauf (`pfad`); gleichnamige Schritte teilen eine Spalte (ohne
 * Groß-/Kleinschreibung, Titel in der Schreibweise des ersten Auftretens). Ein
 * Schritt, den die Läufe davor nicht kennen, steht hinter dem Schritt, der im
 * Verlauf vor ihm kommt.
 *
 * Zelle: erledigter Schritt = Ist-Datum (Excel-Datum), offener = Soll-Datum mit
 * dem Zusatz „(Soll)“, übersprungen bzw. nicht im Verlauf = leer. Kommt ein
 * Name in einem Verlauf mehrfach vor, gilt der letzte Schritt mit einem Datum.
 * Endet der Verlauf eines laufenden Laufs in einem Rücksprung (etwa „Nein“ bei
 * der formalen Prüfung), zählt der weitere Weg laut Prognose mit – der nächste
 * Durchlauf und der Standardprozess danach (`prognoseNachVerlauf`), je mit dem
 * voraussichtlichen Soll „(Soll)“.
 */
import { formatDate, today } from '../../../shared/dates';
import { spalte, type Blatt, type Stil, type Zelle } from '../../../shared/xlsx';
import { pfad } from './engine';
import { prognoseNachVerlauf, type Ausfuehrung } from './simulation';
import { EXCEL, berichtBilden, paketDerZeile, projektKopf, type BerichtZeile } from './export';
import { RUN_STATUS_LABEL, istAktuellerLauf, type AppData, type ID, type PlanRun, type Project, type RunStep } from './types';

/** Kennspalten wie in der Excel-Kurzfassung. */
const KENN_KOPF = ['Planpaket', 'Plancode', 'Index/Ausgabe', 'Titel', 'Gewerk'];

/** Eine Schrittspalte: erkannt am Namen ohne Groß-/Kleinschreibung. */
interface SchrittSpalte {
  schluessel: string;
  titel: string;
}

/** Eine Zeile der Matrix: ein Plan bzw. Eintrag mit dem Planlauf, dessen Termine er zeigt. */
export interface MatrixZeile {
  zeile: Exclude<BerichtZeile, { art: 'klammer' }>;
  run: PlanRun;
}

export interface Terminmatrix {
  spalten: SchrittSpalte[];
  zeilen: MatrixZeile[];
  /** Je Planlauf, was nach dem Verlauf noch kommt (nach einem Rücksprung), siehe `prognoseNachVerlauf`. */
  weiter: Map<ID, Ausfuehrung[]>;
}

const schrittSchluessel = (name: string) => name.trim().toLocaleLowerCase('de');

/**
 * Reiht die Schritte eines Verlaufs in die Spalten ein: Ein bekannter Name
 * behält seine Spalte, ein neuer kommt hinter die Spalte des Schritts davor.
 */
function einreihen(spalten: SchrittSpalte[], verlauf: RunStep[]): void {
  let davor = -1;
  for (const s of verlauf) {
    const schluessel = schrittSchluessel(s.name);
    const i = spalten.findIndex((sp) => sp.schluessel === schluessel);
    if (i >= 0) {
      davor = Math.max(davor, i);
    } else {
      davor += 1;
      spalten.splice(davor, 0, { schluessel, titel: s.name.trim() });
    }
  }
}

/**
 * Die Zeilen der Terminmatrix für die gewählten Einträge (Auswahl wie bei der
 * Kurzfassung, Schlüssel nach `zeilenSchluessel`) – ohne Termine und Spalten,
 * also ohne Prognose; genug für die Frage, ob es etwas zu exportieren gibt.
 */
export function terminmatrixZeilen(data: AppData, project: Project, auswahl?: Set<ID>): MatrixZeile[] {
  const zeilen: MatrixZeile[] = [];
  for (const gruppe of berichtBilden(data, project, auswahl).gruppen) {
    if (gruppe.art === 'abgebrochen') continue;
    for (const zeile of gruppe.zeilen) {
      if (zeile.art === 'klammer') continue;
      const run = zeile.art === 'lauf' ? zeile.eintrag.run : zeile.verzeichnisLauf;
      if (istAktuellerLauf(run)) zeilen.push({ zeile, run });
    }
  }
  // Laufende zuerst, danach die abgeschlossenen – je in der Reihenfolge der Übersicht
  zeilen.sort((a, b) => Number(a.run.status !== 'laufend') - Number(b.run.status !== 'laufend'));
  return zeilen;
}

/** Zeilen, Spalten und der weitere Weg nach einem Rücksprung (`prognoseNachVerlauf`) der Terminmatrix. */
export function terminmatrixBilden(data: AppData, project: Project, auswahl?: Set<ID>): Terminmatrix {
  const zeilen = terminmatrixZeilen(data, project, auswahl);
  const weiter = new Map<ID, Ausfuehrung[]>();
  for (const { run } of zeilen) {
    if (weiter.has(run.id)) continue;
    const doc = data.documents.find((d) => d.id === run.documentId);
    weiter.set(run.id, prognoseNachVerlauf(run, project, doc));
  }
  const spalten: SchrittSpalte[] = [];
  for (const { run } of zeilen) {
    const schrittVon = new Map(run.steps.map((s) => [s.id, s]));
    const danach = (weiter.get(run.id) ?? [])
      .map((a) => schrittVon.get(a.stepId))
      .filter((s): s is RunStep => s !== undefined);
    einreihen(spalten, [...pfad(run.steps), ...danach]);
  }
  return { spalten, zeilen, weiter };
}

/** Wert eines Schritts: Ist-Datum, sonst „TT.MM.JJJJ (Soll)“; übersprungen bzw. ohne Datum null. */
function schrittZelle(s: RunStep, stil: Stil): Zelle | null {
  if (s.status === 'uebersprungen') return null;
  if (s.status === 'erledigt') return s.istDatum ? { wert: s.istDatum, datum: true, stil } : null;
  return s.sollDatum ? { wert: `${formatDate(s.sollDatum)} (Soll)`, stil } : null;
}

/**
 * Terminmatrix als Excel-Blatt: in A1 das Projekt mit Nummer, in A2 Stand und
 * Lesart, darunter die Kopfzeile und je Plan bzw. Eintrag eine Zeile;
 * abgeschlossene Planläufe gesondert am Ende (grün, wie in der Kurzfassung).
 */
export function terminmatrixBlatt(data: AppData, project: Project, auswahl?: Set<ID>): Blatt {
  const { spalten, zeilen: inhalt, weiter: weiterVon } = terminmatrixBilden(data, project, auswahl);
  const kopf = [...KENN_KOPF, ...spalten.map((s) => s.titel)];
  const letzte = spalte(kopf.length - 1);

  const zeileVon = ({ zeile, run }: MatrixZeile): Zelle[] => {
    const grund: Stil = run.status === 'abgeschlossen' ? EXCEL.abgeschlossen : EXCEL.laufend;
    const doc = zeile.art === 'lauf' ? zeile.eintrag.doc : zeile.plan;
    const werte = new Map<string, Zelle>();
    for (const s of pfad(run.steps)) {
      const wert = schrittZelle(s, grund);
      if (wert) werte.set(schrittSchluessel(s.name), wert);
    }
    // Nach einem Rücksprung: der weitere Weg mit dem voraussichtlichen Soll
    for (const a of weiterVon.get(run.id) ?? []) werte.set(schrittSchluessel(a.name), { wert: `${formatDate(a.soll)} (Soll)`, stil: grund });
    const zelle = (wert: string | null | undefined): Zelle => ({ wert, stil: grund });
    return [
      zelle(paketDerZeile(data, zeile)?.titel ?? 'ohne Planpaket'),
      zelle(doc?.nummer),
      zelle(doc?.index),
      zelle(doc?.titel ?? run.name),
      zelle(doc?.gewerk),
      ...spalten.map((s) => werte.get(s.schluessel) ?? zelle('')),
    ];
  };

  const laufende = inhalt.filter((z) => z.run.status === 'laufend');
  const abgeschlossene = inhalt.filter((z) => z.run.status !== 'laufend');
  const zeilen: Zelle[][] = [
    [{ wert: projektKopf(project), stil: EXCEL.titel }],
    [
      {
        wert: `Stand: ${formatDate(today())} · erledigte Schritte mit Ist-Datum, offene mit Soll-Datum „(Soll)“, übersprungene leer`,
        stil: EXCEL.stand,
      },
    ],
    [],
    kopf.map((titel, i) => ({ wert: titel, stil: i < KENN_KOPF.length ? EXCEL.kopf : { ...EXCEL.kopf, umbruch: true } })),
    ...laufende.map(zeileVon),
  ];
  const zusammenfassen = [`A1:${letzte}1`, `A2:${letzte}2`];
  if (abgeschlossene.length > 0) {
    zeilen.push(kopf.map((_, i) => ({ wert: i === 0 ? `${RUN_STATUS_LABEL.abgeschlossen} (${abgeschlossene.length})` : '', stil: EXCEL.gruppeAbgeschlossen })));
    zusammenfassen.push(`A${zeilen.length}:${letzte}${zeilen.length}`);
    zeilen.push(...abgeschlossene.map(zeileVon));
  }

  return {
    name: 'Terminmatrix',
    zeilen,
    kopfzeileFett: false,
    spaltenbreiten: [28, 28, 14, 44, 10, ...spalten.map(() => 18)],
    zusammenfassen,
    fixierteZeilen: 4,
    querformat: true,
  };
}

/** Dateiname ohne Erweiterung. */
export function terminmatrixDateiname(project: Project): string {
  const sauber = `${project.nummer}-${project.name}`.replace(/[^\wäöüÄÖÜß -]/g, '').trim().replace(/\s+/g, '-');
  return `Planlauf-Terminmatrix-${sauber}-${today()}`;
}
