/**
 * Projektbezogene Auswertungen für den Export als Excel-Arbeitsmappe oder PDF
 * (über den Druckdialog).
 *
 * Grundlage ist dieselbe Gliederung wie im Reiter „Planläufe“
 * (domain/uebersicht.ts): Planpakete sind Überschriften, ein gebündelt
 * laufendes Planverzeichnis ist ein Planlauf mit mitlaufenden Plänen, ein
 * Verzeichnis mit einzeln laufenden Plänen fasst diese zusammen; abgebrochene
 * Läufe stehen am Ende.
 *
 * Kurzfassung: Die PDF-Fassung gibt die Tabelle der Übersicht so wieder, wie
 * sie im Programm erscheint (ohne Schaltflächen) – Aktueller Stand, Nächster
 * Schritt, Zuständig, Fortschritt und Status –, unter dem nächsten Schritt
 * zusätzlich mit dem Soll-Datum („Soll 14.01.2027 · in 8 Arbeitstagen“). Beide Fassungen nennen im Kopf
 * Projektnummer und Namen. In Excel ist sie ein formatiertes Blatt mit
 * Planpaket, Plancode, Index/Ausgabe, Titel, Gewerk, Aktuellem Stand, Datum,
 * Nächstem Schritt, Frist, Zuständig, Fortschritt und Status (kurzBlatt) –
 * Zuständig, Fortschritt und Status aus denselben Zeilenwerten wie im PDF
 * (`zeilenWerte`). Die Bemerkung eines Eintrags führt die Kurzfassung auf
 * Wunsch nicht. Stehen in parallelen Zweigen
 * mehrere Schritte an, nennt „Nächster Schritt“ alle – im PDF jeden auf gleicher
 * Höhe mit seinen Zuständigen (`kurzHtml`). Fehlt durch die Auswahl ein Eintrag,
 * sagt es der Kopf („Auswahl: 2 von 27 Einträgen“, `auswahlText`). Langfassung: je Planlauf
 * alle durchlaufenen und ausstehenden Schritte mit Durchlauf, Eingang, Soll,
 * Ist, Verzug, Seite und Nachweis; frühere Durchläufe (vor einem Rücksprung
 * bzw. vor dem Wieder öffnen) stehen als eigene Zeilen vor dem laufenden, solche
 * abseits des heutigen Verlaufs hinter der Ausführung, auf die sie folgten. Der
 * erste Schritt mit Eingang Soll zeigt „laut Eintrag“ statt der Frist. Eine
 * Spalte „Bemerkung“ führt sie auf Wunsch nicht – ihren Platz hat „Nachweis“
 * (Freigabe-Nr. mit Datum), die Antwort einer Entscheidung steht im Status
 * („Erledigt mit „Nein““), der Abbruchgrund hinter „Planlauf abgebrochen“. Die offenen
 * Schritte eines abgebrochenen Laufs entfallen (`ENTFAELLT_ABGEBROCHEN`, ohne
 * Ampel); nie erreichte Schritte – außerhalb des Verlaufs – erscheinen bei
 * keinem Lauf. Im PDF der Langfassung beginnt jeder Plan bzw. jedes
 * Planverzeichnis mit eigenem Planlauf auf einer neuen Seite (`langHtml`).
 *
 * Auf Wunsch (`KURZ_TERMINE`, Kästchen im Dialog) führt die Kurzfassung in
 * beiden Fassungen vor „Status“ die Termine des Planlaufs – „Freigabe
 * voraussichtlich“ und „Verzug ggü. Basis“ aus seinem
 * Terminnachweis (`laufTermineImProjekt`), ebenfalls allein über `zeilenWerte`;
 * ebenso auf Wunsch die Freigabe-Nr. des Planlaufs (`freigabeNummer`). Mit dem
 * Verzug heißt „Status“ dort „Status nächster Schritt“ (`statusTitel`).
 *
 * Alle Excel-Blätter des Exports lassen sich über Filterpfeile sortieren und
 * filtern und wiederholen im Druck ihre Kopfzeile (`blattMitFilter`).
 */
import { formatDate, today, type ISODate } from '../../../shared/dates';
import { iconSvg } from '../../../shared/icons';
import { html } from '../../../shared/print';
import { spalte, type Blatt, type Stil, type Zelle } from '../../../shared/xlsx';
import { istErledigt, verfolgen, type Verlauf } from './ablauf';
import {
  AMPEL_LABEL,
  abbruchHinweis,
  aktuelleSchritte,
  ampelFuerSchritt,
  istErsterSchritt,
  seiteFuerSchritt,
  type Ampel,
} from './engine';
import { freigabeNummer } from './email';
import { laufTermineImProjekt, type LaufTermine } from './nachweis';
import { prognoseNachVerlauf } from './simulation';
import { basisVerzugText, relativText, tage, tageEinheit, verzugBisHeute, vorlaufVon, zeitrahmen, type Vorlauf } from './zaehlweise';
import {
  DOCUMENT_KIND_LABEL,
  INDEX_LABEL,
  nachweisText,
  RUN_STATUS_LABEL,
  SEITE_LABEL,
  STEP_STATUS_LABEL,
  STEP_TYPE_LABEL,
  eingangSollDesLaufs,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  type AppData,
  type DocumentKind,
  type ID,
  type PlanDocument,
  type PlanRun,
  type Project,
  type RunStatus,
  type RunStep,
  type SchrittDurchlauf,
  type Seite,
} from './types';
import {
  eintraegeVon,
  gliederungBilden,
  knotenBilden,
  laufAmpel,
  laufFortschritt,
  laufZahlenText,
  letzterAbgeschlossenerSchritt,
  massgeblicheLaeufe,
  mitlaufendePlaene,
  standAnzeige,
  standVon,
  statusAnzeige,
  wartetAufEingang,
  type Stand,
  type StatusTon,
  type UebersichtEintrag,
} from './uebersicht';

export type ExportUmfang = 'kurz' | 'lang';

export const UMFANG_LABEL: Record<ExportUmfang, string> = {
  kurz: 'Kurzfassung',
  lang: 'Langfassung',
};

/**
 * Termine, die die Kurzfassung auf Wunsch führt (Kästchen im Dialog
 * „Planläufe exportieren“) – in dieser Reihenfolge vor „Status“; dazu die
 * Freigabe-Nr. des Planlaufs (`freigabeNummer`, domain/email.ts).
 */
export type KurzTermin = 'freigabe' | 'verzug' | 'freigabeNr';

export const KURZ_TERMINE: { id: KurzTermin; label: string }[] = [
  { id: 'freigabe', label: 'Freigabe voraussichtlich' },
  { id: 'verzug', label: 'Verzug ggü. Basis' },
  { id: 'freigabeNr', label: 'Freigabe-Nr.' },
];

/** Ob unter den gewählten Spalten ein Termin aus dem Terminnachweis ist (nicht nur die Freigabe-Nr.). */
const mitTerminnachweis = (spalten: readonly { id: KurzTermin }[]) => spalten.some((t) => t.id !== 'freigabeNr');

/** Die gewählten Termine in der festen Reihenfolge von `KURZ_TERMINE`. */
const termineGeordnet = (termine: readonly KurzTermin[]) => KURZ_TERMINE.filter((t) => termine.includes(t.id));

/**
 * Status und Verzug meinen Verschiedenes: Ein Lauf kann weit hinter dem
 * Basisplan liegen und sein nächster Schritt trotzdem „Im Plan“ sein. Steht
 * „Verzug ggü. Basis“ in der Kurzfassung, heißt die Spalte „Status“ deshalb
 * „Status nächster Schritt“, und `VERZUG_LESART` oben erklärt beide Angaben.
 */
const statusTitel = (termine: readonly KurzTermin[]) => (termine.includes('verzug') ? 'Status nächster Schritt' : 'Status');

const VERZUG_LESART =
  'Status: Frist des nächsten Schritts · Verzug ggü. Basis: Ende des Planlaufs – bei laufenden voraussichtlich – gegenüber dem Basisplan';

/* ------------------------------------------------------------------ */
/* Bericht: die Gliederung der Übersicht für die gewählten Einträge     */
/* ------------------------------------------------------------------ */

/** Eine Zeile des Berichts. */
export type BerichtZeile =
  /** Ein Planlauf – Plan oder gebündelt laufendes Planverzeichnis. */
  | { art: 'lauf'; eintrag: UebersichtEintrag; ebene: 0 | 1 }
  /** Ein Plan, der im Planlauf seines Verzeichnisses mitläuft. */
  | { art: 'mitlaufend'; plan: PlanDocument; verzeichnisLauf: PlanRun; ebene: 1 }
  /** Ein Planverzeichnis, dessen Pläne einzeln laufen – es fasst sie zusammen. */
  | { art: 'klammer'; verzeichnis: PlanDocument; plaene: UebersichtEintrag[]; stand: Stand; ebene: 0 };

/** Eine Gruppe des Berichts: ein Planpaket, die Einträge ohne Paket oder die abgebrochenen Läufe. */
export interface BerichtGruppe {
  art: 'paket' | 'ohne-paket' | 'abgebrochen';
  paket: PlanDocument | null;
  /** Stand des Planpakets aus den gezeigten Einträgen – nur bei Paketen. */
  stand: Stand | null;
  /** Anzahl der Planläufe der Gruppe (wie in der Kopfzeile der Übersicht). */
  laeufe: number;
  zeilen: BerichtZeile[];
}

export interface Bericht {
  gruppen: BerichtGruppe[];
  /** Kopfzeilen für Gruppen werden gezeigt, sobald es Planpakete gibt – wie in der Übersicht. */
  mitPaketen: boolean;
}

/** Die Planläufe unter den Zeilen – ohne mitlaufende Pläne und Verzeichnisklammern, die selbst nicht laufen. */
const laeufeDer = (zeilen: BerichtZeile[]): UebersichtEintrag[] =>
  zeilen.flatMap((z) => (z.art === 'lauf' ? [z.eintrag] : []));

/**
 * Schlüssel, über den eine Zeile ausgewählt wird: bei Planläufen der Lauf –
 * ein Eintrag kann neben seinem laufenden auch einen abgebrochenen Lauf haben –,
 * bei mitlaufenden Plänen der Plan. Verzeichnisklammern sind nicht auswählbar.
 */
export function zeilenSchluessel(zeile: BerichtZeile): ID | undefined {
  if (zeile.art === 'lauf') return zeile.eintrag.run.id;
  if (zeile.art === 'mitlaufend') return zeile.plan.id;
  return undefined;
}

/**
 * Schlüssel der Einträge einer Zeilenfolge, jeder einmal – so zählen Exportdialog
 * („Einträge (2 von 27)“) und Kopf des Exports (`auswahlText`): Planläufe und
 * mitlaufende Pläne, nicht die Verzeichnisklammern.
 */
export const schluesselVon = (zeilen: BerichtZeile[]): ID[] =>
  [...new Set(zeilen.map(zeilenSchluessel).filter((id): id is ID => Boolean(id)))];

/**
 * „Auswahl: 2 von 27 Einträgen“ für den Kopf des Exports – leer, wenn gegenüber
 * allen Zeilen (`alle`: dieselbe Fassung ohne Auswahl) kein Eintrag fehlt.
 */
export function auswahlText(gezeigt: BerichtZeile[], alle: BerichtZeile[]): string {
  const anzahl = schluesselVon(gezeigt).length;
  const gesamt = schluesselVon(alle).length;
  return anzahl < gesamt ? `Auswahl: ${anzahl} von ${gesamt} Einträgen` : '';
}

/** Alle Zeilen eines Berichts – über seine Gruppen hinweg. */
export const zeilenDes = (bericht: Bericht): BerichtZeile[] => bericht.gruppen.flatMap((g) => g.zeilen);

/**
 * Baut den Bericht eines Projekts. Ohne Auswahl enthält er alles, was die
 * Übersicht zeigt; mit Auswahl (Schlüssel nach zeilenSchluessel) nur die
 * gewählten Planläufe und mitlaufenden Pläne. Ein gewählter mitlaufender Plan
 * bringt den Lauf seines Verzeichnisses mit – ohne ihn stünde er nirgends.
 * Zahl, Fortschritt und Status eines Planpakets bzw. einer Verzeichnisklammer
 * ergeben sich aus den Einträgen, die darunter stehen – ohne Auswahl also wie
 * in der Übersicht.
 */
export function berichtBilden(data: AppData, project: Project, auswahl?: Set<ID>): Bericht {
  const documents = data.documents;
  const alleLaeufe = massgeblicheLaeufe(data, project.id);
  const gewaehlt = (id: ID) => !auswahl || auswahl.has(id);
  const eintraege = eintraegeVon(documents, alleLaeufe).filter(
    (e) =>
      gewaehlt(e.run.id) ||
      (istAktuellerLauf(e.run) &&
        e.doc?.kind === 'verzeichnis' &&
        mitlaufendePlaene(documents, e.doc.id).some((p) => gewaehlt(p.id))),
  );
  const gliederung = gliederungBilden(documents, eintraege);
  const laufende = eintraege.filter((e) => istAktuellerLauf(e.run));
  /** Stand der gezeigten Einträge – für ihr Planpaket bzw. die Klammer ihres Verzeichnisses. */
  const standDer = (liste: UebersichtEintrag[]): Stand =>
    standVon(
      liste.flatMap((e) => (e.doc ? [e.doc] : [])),
      liste.map((e) => e.run),
      project,
    );

  /** Zeilen einer Gruppe: Planläufe, darunter die Pläne ihrer Verzeichnisse. */
  const zeilenVon = (liste: UebersichtEintrag[]): BerichtZeile[] =>
    knotenBilden(documents, liste).flatMap((k): BerichtZeile[] => {
      if (k.art === 'klammer') {
        return [
          {
            art: 'klammer',
            verzeichnis: k.verzeichnis,
            plaene: k.kinder,
            stand: standDer(k.kinder),
            ebene: 0,
          },
          ...k.kinder.map((eintrag): BerichtZeile => ({ art: 'lauf', eintrag, ebene: 1 })),
        ];
      }
      const zeilen: BerichtZeile[] = [{ art: 'lauf', eintrag: k.eintrag, ebene: 0 }];
      const doc = k.eintrag.doc;
      if (doc?.kind === 'verzeichnis') {
        // Pläne des Verzeichnisses: mitlaufend oder – herausgelöst – mit eigenem Lauf
        for (const plan of documents.filter((d) => d.parentId === doc.id)) {
          if (hatEigenenPlanlauf(plan, documents)) {
            const eigener = laufende.find((e) => e.doc?.id === plan.id);
            if (eigener) zeilen.push({ art: 'lauf', eintrag: eigener, ebene: 1 });
          } else if (gewaehlt(plan.id)) {
            zeilen.push({ art: 'mitlaufend', plan, verzeichnisLauf: k.eintrag.run, ebene: 1 });
          }
        }
      }
      return zeilen;
    });

  const gruppen: BerichtGruppe[] = [
    ...gliederung.pakete.map(
      ({ paket, eintraege: inhalt }): BerichtGruppe => ({
        art: 'paket',
        paket,
        stand: standDer(inhalt),
        laeufe: inhalt.length,
        zeilen: zeilenVon(inhalt),
      }),
    ),
  ];
  if (gliederung.ohnePaket.length > 0) {
    gruppen.push({
      art: 'ohne-paket',
      paket: null,
      stand: null,
      laeufe: gliederung.ohnePaket.length,
      zeilen: zeilenVon(gliederung.ohnePaket),
    });
  }
  if (gliederung.verworfene.length > 0) {
    gruppen.push({
      art: 'abgebrochen',
      paket: null,
      stand: null,
      laeufe: gliederung.verworfene.length,
      zeilen: gliederung.verworfene.map((eintrag): BerichtZeile => ({ art: 'lauf', eintrag, ebene: 0 })),
    });
  }
  return { gruppen, mitPaketen: gliederung.pakete.length > 0 };
}

/* ------------------------------------------------------------------ */
/* Werte einer Zeile – wie in der Übersicht                             */
/* ------------------------------------------------------------------ */

interface ZeilenWerte {
  art: DocumentKind;
  nummer: string;
  /** Index bzw. Ausgabe ohne Bezeichnung … */
  index: string;
  /** … und mit Bezeichnung („Index C“, „Ausgabe 02“). */
  indexText: string;
  titel: string;
  zusatz: string;
  gewerk: string;
  stand: { name: string; datum: string } | null;
  /** Anstehende Schritte – der führende (frühestes Soll) zuerst, in parallelen Zweigen mehrere. */
  schritte: { name: string; soll: string; frist: string; funktion: string; person: string }[];
  pct: number | null;
  status: { text: string; ton: StatusTon } | null;
  /** Hinweis anstelle der Schrittangaben – abgebrochen, mitlaufend, Klammer. */
  hinweis: string;
  /** Bei abgebrochenen Läufen: wann und wie (ersatzlos bzw. ersetzt). */
  abbruch: { wann: string; wie: string } | null;
  /** Farbe der Bezeichnung wie in der Übersicht. */
  farbe: '' | 'eingang' | 'fertig' | 'verworfen';
  /**
   * Termine des Planlaufs (`KURZ_TERMINE`) – nur, wenn die Kurzfassung sie
   * führt, und nur an Planläufen, die nicht abgebrochen sind; sonst null.
   */
  termine: TerminWerte | null;
  /**
   * Freigabe-Nr. des Planlaufs (`freigabeNummer`) – auch an einem abgebrochenen
   * Lauf, wenn sie erteilt war; leer ohne Nummer und an Zeilen ohne eigenen Lauf.
   */
  freigabeNr: string;
}

/** Freigabe: Datum (null ohne) und „erteilt“ – leer, solange sie voraussichtlich ist. */
interface TerminDatum {
  datum: ISODate | null;
  zusatz: string;
}

/** Werte der Terminspalten einer Zeile – aus dem Terminnachweis des Laufs (LaufTermine). */
interface TerminWerte {
  freigabe: TerminDatum;
  /** Verzug gegenüber dem Basisplan; null ohne Basisplan bzw. Ende. */
  verzug: number | null;
  /** „5 Arbeitstage“, „3 Arbeitstage früher“, „im Plan“ bzw. „–“ (basisVerzugText). */
  verzugText: string;
}

/** Terminwerte aus den Terminen eines Laufs (domain/nachweis.ts). */
function terminWerte(t: LaufTermine): TerminWerte {
  return {
    freigabe: { datum: t.freigabe?.datum ?? null, zusatz: t.freigabe?.erteilt ? 'erteilt' : '' },
    verzug: t.verzug,
    verzugText: basisVerzugText(t.verzug),
  };
}

function personText(data: AppData, step: RunStep | undefined): string {
  const kontakt = data.contacts.find((c) => c.id === step?.contactId);
  return kontakt ? `${kontakt.vorname} ${kontakt.nachname}` : '';
}

function indexText(kind: DocumentKind, index: string): string {
  return index ? `${INDEX_LABEL[kind]} ${index}` : '';
}

/**
 * Werte einer Zeile – Grundlage von Excel und PDF. Mit `termineVon`
 * (laufTermineImProjekt) auch die Termine des Planlaufs.
 */
function zeilenWerte(
  data: AppData,
  project: Project,
  zeile: BerichtZeile,
  termineVon?: (run: PlanRun) => LaufTermine,
): ZeilenWerte {
  const vorlauf = vorlaufVon(project);
  if (zeile.art === 'klammer') {
    const v = zeile.verzeichnis;
    return {
      art: 'verzeichnis',
      nummer: v.nummer,
      index: v.index,
      indexText: indexText('verzeichnis', v.index),
      titel: v.titel,
      zusatz: 'Pläne einzeln',
      gewerk: v.gewerk,
      stand: null,
      schritte: [],
      pct: zeile.stand.status ? zeile.stand.pct : null,
      status: standAnzeige(zeile.stand),
      hinweis: laufZahlenText(zeile.plaene),
      abbruch: null,
      farbe: '',
      termine: null,
      freigabeNr: '',
    };
  }
  if (zeile.art === 'mitlaufend') {
    const p = zeile.plan;
    return {
      art: 'plan',
      nummer: p.nummer,
      index: p.index,
      indexText: indexText('plan', p.index),
      titel: p.titel,
      zusatz: '',
      gewerk: p.gewerk,
      stand: null,
      schritte: [],
      pct: null,
      status: null,
      hinweis: 'läuft im Planlauf des Verzeichnisses mit',
      abbruch: null,
      farbe: '',
      termine: null,
      freigabeNr: '',
    };
  }
  const { run, doc } = zeile.eintrag;
  const abgebrochen = run.status === 'abgebrochen';
  const schritte = abgebrochen ? [] : zeile.eintrag.schritte;
  const plaene = doc?.kind === 'verzeichnis' ? data.documents.filter((d) => d.parentId === doc.id).length : 0;
  const stand = letzterAbgeschlossenerSchritt(run);
  const kind = doc?.kind ?? 'plan';
  // Ein abgebrochener Lauf trägt seinen eigenen Index – der Eintrag steht längst auf dem Nachfolger
  const index = (abgebrochen ? run.index : doc?.index) ?? '';
  const abbruch = abgebrochen
    ? {
        wann: `Abgebrochen${run.abbruchDatum ? ` am ${formatDate(run.abbruchDatum)}` : ''}`,
        wie: abbruchHinweis(run, kind),
      }
    : null;
  return {
    art: kind,
    nummer: doc?.nummer ?? '',
    index,
    indexText: indexText(kind, index),
    titel: doc?.titel ?? run.name,
    zusatz: plaene > 0 ? `${plaene} ${plaene === 1 ? 'Plan' : 'Pläne'}` : '',
    gewerk: doc?.gewerk ?? '',
    stand: abgebrochen || !stand ? null : { name: stand.name, datum: stand.istDatum ? formatDate(stand.istDatum) : '' },
    schritte: schritte.map((step) => ({
      name: step.name,
      soll: step.sollDatum ? formatDate(step.sollDatum) : '',
      // Abstand zum Soll in der Zählweise des Projekts, mit Einheit
      frist: relativText(step.sollDatum, vorlauf),
      funktion: step.roleName,
      person: personText(data, step),
    })),
    pct: abgebrochen ? null : laufFortschritt(data, run),
    status: statusAnzeige(run, schritte, vorlauf),
    hinweis: abbruch ? `${abbruch.wann} · ${abbruch.wie}` : '',
    abbruch,
    farbe: abgebrochen ? 'verworfen' : run.status === 'abgeschlossen' ? 'fertig' : wartetAufEingang(run, schritte) ? 'eingang' : '',
    // Ein abgebrochener Lauf hat kein Ende und keinen Verzug mehr
    termine: termineVon && !abgebrochen ? terminWerte(termineVon(run)) : null,
    freigabeNr: freigabeNummer(run) ?? '',
  };
}

/** Zuständig für einen anstehenden Schritt: „Person (Funktion)“, ohne Person „keine Person (Funktion)“. */
function zustaendigText(s: ZeilenWerte['schritte'][number]): string {
  return `${s.person || 'keine Person'} (${s.funktion || 'ohne Funktion'})`;
}

/** Planverzeichnis einer Zeile (bei Plänen ihr Verzeichnis, bei Verzeichnissen sie selbst). */
function verzeichnisVon(data: AppData, zeile: BerichtZeile): PlanDocument | undefined {
  if (zeile.art === 'klammer') return zeile.verzeichnis;
  const doc = zeile.art === 'mitlaufend' ? zeile.plan : zeile.eintrag.doc;
  if (!doc) return undefined;
  if (doc.kind === 'verzeichnis') return doc;
  return doc.parentId ? data.documents.find((d) => d.id === doc.parentId) : undefined;
}

const gruppenTitel = (g: BerichtGruppe) =>
  g.art === 'paket' ? (g.paket?.titel ?? '') : g.art === 'ohne-paket' ? 'Ohne Planpaket' : 'Abgebrochen';

/* ------------------------------ Excel ----------------------------- */

/**
 * Gestaltung der Excel-Kurzfassung – Hausfarbe, Grün für Abgeschlossenes, Grau
 * für Abgebrochenes; Verzug ggü. Basis rot, ein Vorsprung grün. Die Terminmatrix
 * (domain/terminmatrix.ts) nimmt dieselbe.
 */
export const EXCEL = {
  titel: { fett: true, groesse: 14, farbe: '24456E' },
  stand: { kursiv: true, groesse: 10 },
  kopf: { fett: true, farbe: 'FFFFFF', fuellung: '24456E', rahmen: true, zentriert: true, umbruch: true },
  laufend: { rahmen: true },
  abgeschlossen: { rahmen: true, fuellung: 'E8F5E9' },
  abgebrochen: { rahmen: true, fuellung: 'EDEDED', farbe: '595959' },
  faellig: { rahmen: true, fuellung: 'F28C28' },
  ueberfaellig: { rahmen: true, fuellung: 'D93025', farbe: 'FFFFFF', fett: true },
  verzug: { farbe: 'C4211A', fett: true },
  vorsprung: { farbe: '2E7D32' },
} satisfies Record<string, Stil>;

/** Gestaltung eines anstehenden Soll-Termins: demnächst fällig orange, überfällig rot, sonst wie die Zeile. */
export const fristStil = (ampel: Ampel, grund: Stil): Stil =>
  ampel === 'ueberfaellig' ? EXCEL.ueberfaellig : ampel === 'faellig' ? EXCEL.faellig : grund;

/** Projekt im Kopf (A1) – mit Projektnummer, wie der Kopf der PDF-Fassung. */
export function projektKopf(project: Project): string {
  return `Projekt: ${[project.nummer.trim(), project.name.trim()].filter(Boolean).join(' · ')}`;
}

/**
 * Zahlen im Kopf der Kurzfassung und der Terminmatrix – „49 laufend · 47
 * abgeschlossen (grün) · 2 abgebrochen (grau) · 20 mitlaufende Pläne“: Die
 * Zeilen selbst trennt nur die Farbe, damit sich die Tabelle als Ganzes
 * sortieren und filtern lässt.
 */
export function blattZahlen(zeilen: BerichtZeile[]): string {
  const mitlaufend = zeilen.filter((z) => z.art === 'mitlaufend').length;
  return [
    laufZahlenText(laeufeDer(zeilen), { abgeschlossen: ' (grün)', abgebrochen: ' (grau)' }),
    mitlaufend ? `${mitlaufend} ${mitlaufend === 1 ? 'mitlaufender Plan' : 'mitlaufende Pläne'}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Gemeinsames aller Excel-Blätter des Exports (Kurz-, Langfassung, Terminmatrix,
 * Chronik): Filterpfeile in der Kopfzeile, die Zeilen bis zu ihr bleiben beim
 * Scrollen stehen und wiederholen sich auf jeder Druckseite, gedruckt wird quer
 * auf Seitenbreite mit „Seite 2 von 5“ in der Fußzeile. Die Spalten sind so
 * breit, dass der Pfeil keinen Spaltenkopf verdeckt.
 */
export function blattMitFilter(
  kopfzeile: number,
  spalten: number,
  zeilen: number,
): Pick<Blatt, 'autofilter' | 'fixierteZeilen' | 'wiederholteZeilen' | 'fusszeile' | 'querformat'> {
  return {
    // Ohne Zeile unter dem Kopf gibt es nichts zu filtern
    autofilter: zeilen > kopfzeile ? `A${kopfzeile}:${spalte(spalten - 1)}${zeilen}` : undefined,
    fixierteZeilen: kopfzeile,
    wiederholteZeilen: kopfzeile,
    fusszeile: { rechts: 'Seite &P von &N' },
    querformat: true,
  };
}

/** Spaltenköpfe der Kurzfassung bis zu den Terminen – dahinter stehen diese und „Status“ (`statusTitel`). */
const KURZ_KOPF = [
  'Planpaket',
  'Plancode',
  'Index/Ausgabe',
  'Titel',
  'Gewerk',
  'Aktueller Stand',
  'Datum',
  'Nächster Schritt',
  'Frist',
  'Zuständig',
  'Fortschritt',
];

/**
 * Kurzfassung als Excel-Blatt: in A1 das Projekt mit Nummer, in A2 der Stand mit
 * den Zahlen der Planläufe (`blattZahlen`), darunter je Zeile der Übersicht eine
 * Zeile. Laufende Planläufe stehen zuerst, danach die abgeschlossenen (grün) und
 * die abgebrochenen (grau) – jeweils in der Reihenfolge der Übersicht und ohne
 * Zwischenzeilen, die Sortieren und Filtern stören. Datum und Frist sind echte
 * Excel-Daten; die Frist ist bei fälligen Schritten orange, bei überfälligen rot
 * hinterlegt. Planpaket und Titel brechen um.
 * Zuständig nennt je anstehendem Schritt Person und Funktion, Fortschritt ist
 * eine Prozentzahl, Status der Text der Übersicht – wie im PDF.
 * Verzeichnisklammern laufen selbst nicht und fehlen – ihre Pläne stehen mit
 * eigenem Lauf in der Liste. Die gewählten `termine` stehen vor „Status“:
 * die Freigabe als Excel-Datum (eine voraussichtliche kursiv, das sagt A2),
 * der Verzug als Zahl in Arbeitstagen (0 im Plan, negativ früher; dazu in A2
 * `VERZUG_LESART`), die Freigabe-Nr. als Text.
 */
export function kurzBlatt(data: AppData, project: Project, auswahl?: Set<ID>, termine: readonly KurzTermin[] = []): Blatt {
  const vorlauf = vorlaufVon(project);
  const bericht = berichtBilden(data, project, auswahl);
  const terminSpalten = termineGeordnet(termine);
  const termineVon = mitTerminnachweis(terminSpalten) ? laufTermineImProjekt(data, project.id) : undefined;
  const mitVerzug = termine.includes('verzug');
  // Die Terminspalten stehen vor „Status“, der letzten Spalte – wie im PDF
  const kopf = [
    ...KURZ_KOPF,
    ...terminSpalten.map((t) => (t.id === 'verzug' ? `${t.label} (${tageEinheit()})` : t.label)),
    statusTitel(termine),
  ];
  const bloecke: Record<RunStatus, Zelle[][]> = { laufend: [], abgeschlossen: [], abgebrochen: [] };

  for (const gruppe of bericht.gruppen) {
    for (const zeile of gruppe.zeilen) {
      if (zeile.art === 'klammer') continue;
      const run = zeile.art === 'lauf' ? zeile.eintrag.run : zeile.verzeichnisLauf;
      const doc = zeile.art === 'lauf' ? zeile.eintrag.doc : zeile.plan;
      const grund: Stil = EXCEL[run.status];
      const zelle = (wert: string | number | null | undefined, stil: Stil = grund, datum = false): Zelle => ({ wert, stil, datum });
      const umbruch: Stil = { ...grund, umbruch: true };

      let stand = '';
      let datum: string | null = null;
      let naechster = '';
      let frist = zelle('');
      if (zeile.art === 'mitlaufend') {
        const verzeichnis = verzeichnisVon(data, zeile);
        stand = `läuft im Planlauf von ${verzeichnis?.nummer || verzeichnis?.titel || 'Planverzeichnis'} mit`;
      } else if (run.status === 'abgebrochen') {
        stand = RUN_STATUS_LABEL.abgebrochen;
        datum = run.abbruchDatum;
        naechster = abbruchHinweis(run, doc?.kind ?? 'plan');
      } else {
        const fertig = letzterAbgeschlossenerSchritt(run);
        stand = fertig?.name ?? '';
        datum = fertig?.istDatum ?? null;
        // Alle anstehenden Schritte; die Frist ist die früheste, gefärbt nach dem dringlichsten
        const schritte = zeile.eintrag.schritte;
        if (run.status === 'laufend' && schritte.length > 0) {
          naechster = schritte.map((s) => s.name).join('; ');
          frist = zelle(schritte[0].sollDatum, fristStil(laufAmpel(schritte, vorlauf), grund), true);
        }
      }
      // Ein abgebrochener Lauf trägt seinen eigenen Index
      const index = zeile.art === 'lauf' && run.status === 'abgebrochen' ? run.index : (doc?.index ?? '');
      // Zuständig, Fortschritt, Termine und Status wie in der PDF-Fassung
      const w = zeilenWerte(data, project, zeile, termineVon);
      /** Freigabe als Excel-Datum – voraussichtlich kursiv. */
      const terminDatum = (d: TerminDatum | undefined) => zelle(d?.datum, d?.datum && !d.zusatz ? { ...grund, kursiv: true } : grund, true);
      const terminZellen = terminSpalten.map(({ id }): Zelle => {
        if (id === 'freigabeNr') return zelle(w.freigabeNr);
        const t = w.termine;
        if (id !== 'verzug') return terminDatum(t?.[id]);
        if (!t || t.verzug === null) return zelle('');
        // Verzug rot, ein Vorsprung grün – wie im Kopf des Planlaufs
        const farbe = t.verzug > 0 ? EXCEL.verzug : t.verzug < 0 ? EXCEL.vorsprung : {};
        return zelle(t.verzug, { ...grund, ...farbe });
      });

      bloecke[run.status].push([
        zelle(paketDerZeile(data, zeile)?.titel ?? 'ohne Planpaket', umbruch),
        zelle(doc?.nummer),
        zelle(index),
        zelle(doc?.titel ?? run.name, umbruch),
        zelle(doc?.gewerk),
        zelle(stand),
        zelle(datum, grund, true),
        zelle(naechster),
        frist,
        zelle(w.schritte.map(zustaendigText).join('; ')),
        w.pct === null ? zelle('') : { wert: w.pct / 100, stil: { ...grund, zahlenformat: '0%', rechts: true } },
        ...terminZellen,
        zelle(w.status?.text ?? ''),
      ]);
    }
  }

  const letzte = spalte(kopf.length - 1);
  const standZeile = [
    `Stand: ${formatDate(today())}`,
    auswahlText(zeilenDes(bericht), zeilenDes(berichtBilden(data, project))),
    blattZahlen(zeilenDes(bericht)),
    termine.includes('freigabe') ? 'Freigabe kursiv: voraussichtlich' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const zeilen: Zelle[][] = [
    [{ wert: projektKopf(project), stil: EXCEL.titel }],
    [
      mitVerzug
        ? { wert: `${standZeile}\n${VERZUG_LESART} (0 = im Plan, negativ = früher)`, stil: { ...EXCEL.stand, umbruch: true } }
        : { wert: standZeile, stil: EXCEL.stand },
    ],
    [],
    kopf.map((titel) => ({ wert: titel, stil: EXCEL.kopf })),
    ...bloecke.laufend,
    ...bloecke.abgeschlossen,
    ...bloecke.abgebrochen,
  ];

  return {
    name: UMFANG_LABEL.kurz,
    zeilen,
    kopfzeileFett: false,
    spaltenbreiten: [
      28, 28, 17, 44, 11, 36, 12, 36, 12, 34, 14,
      ...terminSpalten.map((t) => (t.id === 'verzug' ? 22 : 18)),
      24,
    ],
    // Zusammengefasste Zellen wachsen nicht von selbst mit – zwei Zeilen in A2 brauchen ihre Höhe
    zeilenhoehen: mitVerzug ? [null, 28] : undefined,
    zusammenfassen: [`A1:${letzte}1`, `A2:${letzte}2`],
    ...blattMitFilter(4, kopf.length, zeilen.length),
  };
}

/** Planpaket einer Zeile – bei Plänen eines Verzeichnisses das Paket des Verzeichnisses. */
export function paketDerZeile(data: AppData, zeile: BerichtZeile): PlanDocument | undefined {
  const doc = zeile.art === 'lauf' ? zeile.eintrag.doc : zeile.art === 'mitlaufend' ? zeile.plan : zeile.verzeichnis;
  if (!doc) return undefined;
  const eltern = doc.kind === 'plan' && doc.parentId ? data.documents.find((d) => d.id === doc.parentId) : undefined;
  const paketId = eltern ? eltern.paketId : doc.paketId;
  return data.documents.find((d) => d.id === paketId && d.kind === 'paket');
}

/* --------------------------- Langfassung -------------------------- */

/**
 * Eine Zeile der Langfassung: eine Ausführung eines Schritts – der laufende
 * Durchlauf oder ein früherer (vor einem Rücksprung bzw. vor dem Wieder öffnen).
 */
interface LangSchritt {
  /** Position im aktuellen Verlauf; null bei Schritten außerhalb des Verlaufs. */
  nr: number | null;
  name: string;
  typ: string;
  durchlauf: number;
  /** Früherer, abgeschlossener Durchlauf (aus der Historie des Schritts). */
  frueher: boolean;
  /**
   * Offener Schritt eines abgebrochenen Laufs: entfällt – Status
   * `ENTFAELLT_ABGEBROCHEN` statt einer Ampel, ohne voraussichtliche Termine.
   */
  entfaellt: boolean;
  status: string;
  erledigt: boolean;
  ueberfaellig: boolean;
  funktion: string;
  seite: string;
  person: string;
  /** Arbeitstage; der erste Schritt mit Eingang Soll hat keine Frist („laut Eintrag“) und keinen Eingang. */
  frist: number | string;
  eingang: ISODate | null;
  /** Eingang bzw. Soll sind noch nicht fest, sondern voraussichtlich. */
  eingangPrognose: boolean;
  soll: ISODate | null;
  sollPrognose: boolean;
  ist: ISODate | null;
  /**
   * Abweichung vom Soll in Arbeitstagen: bei abgeschlossenen
   * Ausführungen tage(Soll, Ist) – negativ, wenn früher erledigt –, bei
   * anstehenden die Überschreitung bis heute, bei künftigen keine.
   */
  verzug: number | null;
  nachweis: string;
}

const seiteText = (seite: Seite | null | undefined) => (seite ? SEITE_LABEL[seite] : '');

const nachDurchlauf = (historie: SchrittDurchlauf[]) => [...historie].sort((a, b) => a.durchlauf - b.durchlauf);

/** Kennung einer Ausführung: Schritt und Durchlauf. */
const ausfuehrungsKennung = (id: ID, durchlauf: number) => `${id}#${durchlauf}`;

/**
 * Frühere Durchläufe der Schritte außerhalb des heutigen Verlaufs, je Kennung der
 * Ausführung im Verlauf, hinter der sie stehen ('' = keine gefunden).
 *
 * Jede Runde – Durchläufe mit demselben `beendetAm` – wird dafür noch einmal
 * verfolgt, wie der Lauf kurz vor ihrem Ende stand: Auf dem damaligen Weg folgt
 * die Ausführung ihrem letzten Vorgänger, der noch im Verlauf ist. Lag sie auch
 * damals nicht auf dem Weg (etwa nach einer geänderten Antwort), steht sie hinter
 * der letzten Ausführung derselben Runde.
 */
function abseitsDesVerlaufs(steps: RunStep[], verlauf: Verlauf<RunStep>): Map<string, { step: RunStep; h: SchrittDurchlauf }[]> {
  const imVerlauf = new Set(verlauf.schritte.map((s) => s.id));
  const nach = new Map<string, { step: RunStep; h: SchrittDurchlauf }[]>();
  const abseits = steps.filter((s) => !imVerlauf.has(s.id) && s.historie.length > 0);
  for (const am of [...new Set(abseits.flatMap((s) => s.historie.map((h) => h.beendetAm)))].sort()) {
    const offen = new Map(abseits.map((step) => [step.id, nachDurchlauf(step.historie).filter((h) => h.beendetAm === am)]));
    const einreihen = (step: RunStep, hinter: string) => {
      const neu = (offen.get(step.id) ?? []).map((h) => ({ step, h }));
      nach.set(hinter, [...(nach.get(hinter) ?? []), ...neu]);
      offen.delete(step.id);
    };
    const damals = verfolgen(
      steps.map((s): RunStep => {
        const h = nachDurchlauf(s.historie).find((x) => x.beendetAm >= am);
        if (!h) return s;
        const antwort = s.antworten.find((a) => a.text === h.antwort);
        return { ...s, status: h.status, istDatum: h.ist, durchlauf: h.durchlauf, gewaehlteAntwortId: antwort?.id ?? null };
      }),
    );
    const anker = new Map<ID, string>();
    for (const s of damals.schritte) {
      const a = imVerlauf.has(s.id)
        ? ausfuehrungsKennung(s.id, s.durchlauf ?? 1)
        : (damals.vorgaenger.get(s.id) ?? []).map((id) => anker.get(id)).filter(Boolean).pop();
      if (!a) continue;
      anker.set(s.id, a);
      einreihen(s, a);
    }
    const letzte = verlauf.schritte
      .flatMap((s) => nachDurchlauf(s.historie).map((h) => (h.beendetAm === am ? ausfuehrungsKennung(s.id, h.durchlauf) : '')))
      .filter(Boolean)
      .pop();
    for (const s of abseits) einreihen(s, letzte ?? '');
  }
  return nach;
}

/**
 * Alle Ausführungen eines Laufs für die Langfassung – in der Reihenfolge des
 * Verlaufs, je Schritt zuerst die früheren Durchläufe, dann der laufende.
 * Endet der Verlauf eines laufenden Laufs in einem Rücksprung (etwa „Nein“ bei
 * der formalen Prüfung), folgt der weitere Weg laut Prognose – der nächste
 * Durchlauf und der Standardprozess danach (`prognoseNachVerlauf`), „Im Plan“
 * mit voraussichtlichen Terminen und weiterlaufender Nr.; im Planlauf selbst
 * stehen diese Schritte unter „Nicht im aktuellen Verlauf“. Frühere Durchläufe
 * von Schritten, die der aktuelle Verlauf nicht mehr berührt (etwa die
 * Rückmeldung an den Planer nach „Nein“), stehen ohne Nr. hinter der Ausführung,
 * auf die sie folgten (`abseitsDesVerlaufs`).
 *
 * Der erste Schritt mit Eingang Soll hat wie im Terminnachweis keine Frist
 * („laut Eintrag“) und keinen Eingang: Sein Termin ist das Eingang Soll.
 */
function langSchritte(data: AppData, project: Project, run: PlanRun, doc: PlanDocument | undefined): LangSchritt[] {
  const vorlauf = vorlaufVon(project);
  const rahmen = zeitrahmen(project);
  const heute = today();
  const rollen = data.roles.filter((r) => r.projectId === run.projectId);
  const gewerk = doc?.gewerk ?? '';
  const anstehend = new Set(run.status === 'laufend' ? aktuelleSchritte(run).map((s) => s.id) : []);
  const verlauf = verfolgen(run.steps);
  const mitEingangSoll = eingangSollDesLaufs(run, doc) !== null;
  /** Eingang und Frist einer Ausführung – dieselbe Regel wie im Terminnachweis (`mitEingangSoll` in domain/nachweis.ts). */
  const termin = (step: RunStep, a: Pick<RunStep, 'durchlauf' | 'blockDurchgang'>, eingang: ISODate | null, frist: number) =>
    mitEingangSoll && verlauf.vorgaenger.has(step.id) && istErsterSchritt({ id: step.id, ...a }, verlauf)
      ? { eingang: null, frist: 'laut Eintrag' }
      : { eingang, frist };

  const frueher = (step: RunStep, h: SchrittDurchlauf, nr: number | null): LangSchritt => ({
    nr,
    name: h.name,
    typ: STEP_TYPE_LABEL[step.typ],
    durchlauf: h.durchlauf,
    frueher: true,
    entfaellt: false,
    status: `${mitAntwort(STEP_STATUS_LABEL[h.status], h.status === 'erledigt' ? h.antwort : null)} · ${
      h.grund === 'ruecksprung' ? 'Rücksprung' : 'wieder geöffnet'
    }`,
    erledigt: h.status === 'erledigt' || h.status === 'uebersprungen',
    ueberfaellig: false,
    funktion: h.roleName,
    seite: seiteText(h.seite),
    person: h.kontaktName,
    ...termin(step, { durchlauf: h.durchlauf, blockDurchgang: h.blockDurchgang }, h.eingang, h.fristTage),
    eingangPrognose: false,
    soll: h.soll,
    sollPrognose: false,
    ist: h.ist,
    verzug: h.soll && h.ist ? tage(h.soll, h.ist, rahmen) : null,
    nachweis: h.nachweisNummer ? nachweisText(step.nachweis, h.nachweisNummer, h.freigabeDatum) || h.nachweisNummer : '',
  });

  const aktuell = (step: RunStep, nr: number): LangSchritt => {
    const erledigt = istErledigt(step);
    const steht = anstehend.has(step.id);
    const ampel = ampelFuerSchritt(step, vorlauf, steht);
    // Ein abgebrochener Lauf führt seine offenen Schritte nicht mehr aus: Sie entfallen –
    // ohne Ampel und ohne voraussichtliche Termine; fest bleiben ein Eingang, der schon
    // feststand, und ein Soll dazu bzw. eines von Hand. (Ein abgeschlossener Lauf hat im
    // Verlauf nur erledigte Schritte; nie erreichte stehen wie bei jedem Lauf nicht im Verlauf.)
    const entfaellt = !erledigt && run.status === 'abgebrochen';
    const sollFest = Boolean(step.eingangIst) || step.sollManuell;
    const info = erledigt ? step.abschlussInfo : null;
    const antwort = step.antworten.find((a) => a.id === step.gewaehlteAntwortId);
    const status = schrittStatus(step, vorlauf, steht);
    return {
      nr,
      name: step.name,
      typ: STEP_TYPE_LABEL[step.typ],
      durchlauf: step.durchlauf,
      frueher: false,
      entfaellt,
      status: entfaellt ? ENTFAELLT_ABGEBROCHEN : step.status === 'erledigt' ? mitAntwort(status, antwort?.text) : status,
      erledigt,
      ueberfaellig: !erledigt && !entfaellt && ampel === 'ueberfaellig',
      // Abgeschlossene Schritte mit der Momentaufnahme beim Abschluss
      funktion: info?.roleName || step.roleName,
      seite: seiteText(info ? info.seite : seiteFuerSchritt(step.roleName, rollen, gewerk)),
      person: info?.kontaktName || personText(data, step),
      ...termin(
        step,
        { durchlauf: step.durchlauf, blockDurchgang: step.blockDurchgang },
        entfaellt && !step.eingangIst ? null : step.eingangDatum,
        step.fristTage,
      ),
      eingangPrognose: !entfaellt && !step.eingangIst && step.eingangDatum !== null,
      soll: entfaellt && !sollFest ? null : step.sollDatum,
      sollPrognose: !entfaellt && !erledigt && !steht && !step.sollManuell && step.sollDatum !== null,
      ist: step.istDatum,
      verzug: erledigt
        ? step.sollDatum && step.istDatum
          ? tage(step.sollDatum, step.istDatum, rahmen)
          : null
        : steht
          ? verzugBisHeute(step, rahmen, heute)
          : null,
      // An einem wieder geöffneten Schritt ist die Nummer nur Vorbelegung (RunStep.nachweisNummer)
      nachweis: erledigt && step.nachweisNummer ? nachweisText(step.nachweis, step.nachweisNummer, step.freigabeDatum) || step.nachweisNummer : '',
    };
  };

  const schrittVon = new Map(run.steps.map((s) => [s.id, s]));
  const weiter = prognoseNachVerlauf(run, project, doc, heute).map((a, k): LangSchritt => {
    const step = schrittVon.get(a.stepId);
    return {
      nr: verlauf.schritte.length + k + 1,
      name: a.name,
      typ: step ? STEP_TYPE_LABEL[step.typ] : '',
      durchlauf: a.durchlauf,
      frueher: false,
      entfaellt: false,
      status: AMPEL_LABEL.geplant,
      erledigt: false,
      ueberfaellig: false,
      funktion: a.roleName,
      seite: seiteText(seiteFuerSchritt(a.roleName, rollen, gewerk)),
      person: personText(data, step),
      frist: a.frist,
      eingang: a.eingang,
      eingangPrognose: true,
      soll: a.soll,
      sollPrognose: true,
      ist: null,
      verzug: null,
      nachweis: '',
    };
  });

  const abseits = abseitsDesVerlaufs(run.steps, verlauf);
  const dahinter = (kennung: string) => (abseits.get(kennung) ?? []).map(({ step, h }) => frueher(step, h, null));
  const zeilen: LangSchritt[] = [];
  verlauf.schritte.forEach((step, i) => {
    for (const h of nachDurchlauf(step.historie)) {
      zeilen.push(frueher(step, h, i + 1), ...dahinter(ausfuehrungsKennung(step.id, h.durchlauf)));
    }
    zeilen.push(aktuell(step, i + 1), ...dahinter(ausfuehrungsKennung(step.id, step.durchlauf ?? 1)));
  });
  return [...zeilen, ...dahinter(''), ...weiter];
}

/** Spaltenköpfe der Langfassung – Fristen und Abweichungen in Arbeitstagen. */
const LANG_KOPF = [
  'Planpaket',
  'Planverzeichnis',
  'Art',
  'Plancodierung / Codierung',
  'Index / Ausgabe',
  'Titel',
  'Gewerk',
  'Planlauf',
  'Nr.',
  'Prozessschritt',
  'Schrittart',
  'Durchlauf',
  'Status',
  'Verantwortlich',
  'Seite',
  'Person',
  `Frist (${tageEinheit()})`,
  'Eingang',
  'Soll',
  'Ist',
  `Verzug (${tageEinheit()})`,
  'Nachweis',
];

/** Gestaltung der Excel-Langfassung. */
const LANG_EXCEL = {
  frueher: { farbe: '6E6E73' },
  prognose: { kursiv: true, farbe: '6E6E73' },
  verzug: { farbe: 'C4211A', fett: true },
} satisfies Record<string, Stil>;

/**
 * Langfassung als Excel-Blatt: in A1 das Projekt, in A2 der Stand, darunter je
 * Ausführung eines Schritts eine Zeile – gegliedert wie die Übersicht. Eingang,
 * Soll und Ist sind echte Excel-Daten; voraussichtliche Termine stehen kursiv,
 * frühere Durchläufe grau – ebenso die offenen Schritte eines abgebrochenen
 * Laufs („Entfällt (Planlauf abgebrochen)“, ohne Ampel) vor der Zeile
 * „Planlauf abgebrochen“.
 */
export function langBlatt(data: AppData, project: Project, auswahl?: Set<ID>): Blatt {
  const kopf = LANG_KOPF;
  const letzte = spalte(kopf.length - 1);
  const bericht = berichtBilden(data, project, auswahl);
  const standZeile = [
    `Stand: ${formatDate(today())}`,
    auswahlText(zeilenDes(bericht), zeilenDes(berichtBilden(data, project))),
    UMFANG_LABEL.lang,
  ];
  const zeilen: Zelle[][] = [
    [{ wert: projektKopf(project), stil: EXCEL.titel }],
    [{ wert: standZeile.filter(Boolean).join(' · '), stil: EXCEL.stand }],
    [],
    kopf.map((titel) => ({ wert: titel, stil: EXCEL.kopf })),
  ];
  const datum = (wert: ISODate | null, prognose = false, grund?: Stil): Zelle => ({
    wert,
    datum: true,
    stil: prognose ? LANG_EXCEL.prognose : grund,
  });

  for (const gruppe of bericht.gruppen) {
    for (const zeile of gruppe.zeilen) {
      if (zeile.art === 'klammer') continue;
      const w = zeilenWerte(data, project, zeile);
      const verzeichnis = verzeichnisVon(data, zeile);
      const paket = gruppe.art === 'paket' ? gruppe.paket : paketDerZeile(data, zeile);
      const vorne: Zelle[] = [
        paket ? paket.titel : '',
        verzeichnis ? verzeichnis.nummer || verzeichnis.titel : '',
        DOCUMENT_KIND_LABEL[w.art],
        w.nummer,
        w.index,
        w.titel,
        w.gewerk,
      ];
      if (zeile.art === 'mitlaufend') {
        const leer = Array<Zelle>(kopf.length - vorne.length - 6).fill('');
        zeilen.push([...vorne, zeile.verzeichnisLauf.name, '', 'läuft im Planlauf des Verzeichnisses mit', '', '', 'läuft mit', ...leer]);
        continue;
      }
      const run = zeile.eintrag.run;
      for (const s of langSchritte(data, project, run, zeile.eintrag.doc)) {
        // Frühere Durchläufe und entfallene Schritte grau
        const grund: Stil | undefined = s.frueher || s.entfaellt ? LANG_EXCEL.frueher : undefined;
        const text = (wert: string | number | null): Zelle => (grund ? { wert, stil: grund } : wert);
        zeilen.push([
          ...vorne.map((z) => (grund ? { wert: z as string, stil: grund } : z)),
          text(run.name),
          text(s.nr),
          text(s.name),
          text(s.typ),
          text(s.durchlauf),
          text(s.status),
          text(s.funktion),
          text(s.seite),
          text(s.person),
          text(s.frist),
          datum(s.eingang, s.eingangPrognose, grund),
          datum(s.soll, s.sollPrognose, grund),
          datum(s.ist, false, grund),
          s.verzug !== null && s.verzug > 0 && !s.frueher ? { wert: s.verzug, stil: LANG_EXCEL.verzug } : text(s.verzug),
          text(s.nachweis),
        ]);
      }
      if (run.status === 'abgebrochen') {
        // Das Abbruchdatum steht in der Spalte „Ist“, der Grund hinter „Planlauf abgebrochen“
        zeilen.push([
          ...vorne,
          run.name,
          '',
          run.abbruchGrund ? `Planlauf abgebrochen: ${run.abbruchGrund}` : 'Planlauf abgebrochen',
          '',
          '',
          RUN_STATUS_LABEL.abgebrochen,
          '',
          '',
          '',
          '',
          null,
          null,
          datum(run.abbruchDatum),
          '',
          '',
        ]);
      }
    }
  }
  return {
    name: UMFANG_LABEL.lang,
    zeilen,
    kopfzeileFett: false,
    // „Nachweis“ (Freigabe-Nr. mit Datum) hat die Breite der früheren Spalte „Bemerkung“ dazubekommen
    spaltenbreiten: [22, 18, 12, 24, 11, 36, 11, 30, 7, 34, 14, 12, 22, 24, 13, 22, 14, 11, 11, 11, 14, 58],
    zusammenfassen: [`A1:${letzte}1`, `A2:${letzte}2`],
    ...blattMitFilter(4, kopf.length, zeilen.length),
  };
}

/**
 * Status einer erledigten Entscheidung mit ihrer Antwort – „Erledigt mit „Nein““ wie
 * im Planlauf (Langfassung; eine eigene Spalte „Bemerkung“ gibt es auf Wunsch nicht).
 */
function mitAntwort(status: string, antwort: string | null | undefined): string {
  return antwort ? `${status} mit „${antwort}“` : status;
}

/** Status eines offenen Schritts in einem abgebrochenen Lauf (Langfassung) – statt einer Ampel. */
export const ENTFAELLT_ABGEBROCHEN = 'Entfällt (Planlauf abgebrochen)';

/**
 * Status eines Schritts im Export: erledigt bzw. übersprungen, sonst die Ampel
 * (künftige höchstens „Im Plan“) – nur für laufende Läufe; offene Schritte eines
 * abgebrochenen tragen `ENTFAELLT_ABGEBROCHEN`.
 */
function schrittStatus(step: RunStep, vorlauf: Vorlauf, anstehend: boolean): string {
  return step.status === 'erledigt' || step.status === 'uebersprungen'
    ? STEP_STATUS_LABEL[step.status]
    : AMPEL_LABEL[ampelFuerSchritt(step, vorlauf, anstehend)];
}

/* ------------------------------- PDF ------------------------------ */

/**
 * Gestaltung der PDF-Fassung. Die Kurzfassung gibt die Tabelle der Übersicht
 * wieder – gleiche Spalten, Gruppenzeilen, Farben, Badges und Fortschrittsbalken.
 */
export const EXPORT_STIL = `
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-size: 9pt; letter-spacing: -0.01em; }
  table.liste { font-size: 9pt; }
  table.liste th { font-size: 7.5pt; font-weight: 600; color: #8e8e93; letter-spacing: .03em;
    border-bottom: 1px solid rgba(0,0,0,.12); padding: 2mm 2.5mm; white-space: nowrap; }
  table.liste td { padding: 2mm 2.5mm; border-bottom: 1px solid rgba(0,0,0,.08); vertical-align: middle; }
  .zelle { display: flex; align-items: center; gap: 2.2mm; }
  .symbol { color: #8e8e93; display: flex; flex: none; }
  .nr { font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: 8pt; color: #6e6e73; white-space: nowrap; }
  .titel { font-weight: 600; }
  .klein { font-size: 8.5pt; }
  .grau { color: #8e8e93; }
  .mittel { color: #6e6e73; }
  tr.paket td { background: #f2f2f7; border-top: 1px solid rgba(0,0,0,.08); }
  tr.unter td { background: rgba(0,0,0,.015); }
  tr.eingang .titel { color: #8a6100; }
  tr.fertig .titel { color: #1f7a37; }
  tr.verworfen td { color: #8e8e93; }
  tr.verworfen .titel { font-weight: 500; color: #8e8e93; }
  .badge { display: inline-block; padding: .4mm 2.4mm; border-radius: 99px; font-size: 8pt; font-weight: 500;
    white-space: nowrap; background: rgba(120,120,128,.12); color: #6e6e73; }
  .badge.green { background: rgba(52,199,89,.14); color: #248a3d; }
  .badge.orange { background: rgba(255,149,0,.16); color: #b26a00; }
  .badge.red { background: rgba(255,59,48,.12); color: #c9261c; }
  .badge.blue { background: rgba(36,69,110,.12); color: #24456e; }
  .badge.gelb { background: rgba(255,204,0,.3); color: #8a6100; }
  .fortschritt { display: flex; align-items: center; gap: 2mm; }
  .balken { width: 16mm; height: 1.3mm; border-radius: 1mm; background: rgba(120,120,128,.16); overflow: hidden; }
  .balken > div { height: 100%; background: #24456e; }
  h2.gruppe { display: flex; align-items: center; gap: 2mm; font-size: 11pt; margin: 6mm 0 2mm; }
  h3 { font-size: 10pt; margin: 4mm 0 1.5mm; page-break-after: avoid; }
  /* Langfassung: jeder Plan bzw. jedes Planverzeichnis mit eigenem Planlauf auf einer neuen Seite */
  section.lang-seite + section.lang-seite { break-before: page; page-break-before: always; }
  h3.unter { margin-left: 6mm; font-size: 9.5pt; }
  .block-unter { margin-left: 6mm; }
  /* Kurzfassung, parallele Zweige: je anstehendem Schritt eine Tabellenzeile, damit seine Zuständigen neben ihm
     stehen – ohne Linie zwischen den Zeilen eines Eintrags, und am Seitenende bleiben sie beisammen */
  table.liste tr.geht-weiter td.schritt { vertical-align: top; border-bottom: 0; padding-bottom: 0; }
  table.liste tr.fortsetzung td.schritt { vertical-align: top; padding-top: 1.2mm; }
  tr.geht-weiter { break-after: avoid; page-break-after: avoid; }
  .kursiv { font-style: italic; }
  tr.frueher td, tr.entfaellt td { color: #8e8e93; }
  /* Langfassung: „Nachweis“ (Freigabe-Nr. mit Datum) bekommt den Platz der früheren Spalte „Bemerkung“ –
     und mit dem schmaleren Zellrand, was die übrigen Spalten nicht brauchen */
  table.lang th, table.lang td { padding-left: 1.4mm; padding-right: 1.4mm; }
  table.lang th.nachweis { width: 22%; }
  .ganz { white-space: nowrap; }
`;

/**
 * Text, der nur an Leerzeichen umbricht – eine Freigabe-Nr. wie „FG-2026-0815“
 * bleibt beisammen, ebenso „vom“ mit dem Freigabedatum.
 */
function nurAnLeerzeichen(text: string): string {
  return text
    .replace(/ vom /g, ' vom\u00a0')
    .split(' ')
    .map((wort) => `<span class="ganz">${html(wort)}</span>`)
    .join(' ');
}

/** Einzug der ersten Spalte – wie in der Übersicht rücken Einträge unter Gruppenzeilen ein. */
const AUSRICHTUNG = (ebene: number, eingerueckt: boolean) => `padding-left:${(eingerueckt ? 6 : 2.5) + ebene * 6}mm`;

function badge(status: { text: string; ton: StatusTon } | null): string {
  return status ? `<span class="badge ${status.ton}">${html(status.text)}</span>` : '';
}

function balken(pct: number | null): string {
  if (pct === null) return '';
  return `<span class="fortschritt"><span class="balken"><div style="width:${pct}%"></div></span><span class="klein grau">${pct}%</span></span>`;
}

/**
 * Soll eines anstehenden Schritts im PDF: „Soll 14.01.2027 · in 8 Arbeitstagen“ –
 * der Abstand allein gilt nur am Tag des Exports, der Empfänger liest das Blatt
 * später. Die Angabe bleibt in einer Zeile; neben Terminspalten (`schmal`) darf
 * sie hinter dem „·“ umbrechen, sonst verkleinerte der Druck das ganze Blatt.
 * Nennt der Abstand den Tag schon („fällig am 02.01.2027“) oder gibt es kein
 * Soll, steht er allein.
 */
function sollText(s: ZeilenWerte['schritte'][number], schmal: boolean): string {
  const teile = s.soll && !s.frist.includes(s.soll) ? [`Soll ${s.soll} ·`, s.frist] : [s.frist];
  return (schmal ? teile : [teile.join(' ')]).map((t) => `<span class="ganz">${html(t)}</span>`).join(' ');
}

/** Erste Spalte: Symbol, Nummer und Titel – mitlaufende Pläne wie in der Liste nicht fett. */
function bezeichnung(w: ZeilenWerte, fett = true): string {
  const nr = [w.nummer, w.indexText].filter(Boolean).join(' · ');
  return `<span class="zelle"><span class="symbol">${iconSvg(w.art, 13)}</span><span>${
    nr ? `<span class="nr">${html(nr)}</span>` : ''
  }<div><span class="${fett ? 'titel' : 'klein'}">${html(w.titel)}</span>${w.zusatz ? `<span class="klein grau"> · ${html(w.zusatz)}</span>` : ''}</div></span></span>`;
}

/**
 * Kurzfassung als HTML-Tabelle – wie die Tabelle im Reiter „Planläufe“, unter
 * dem nächsten Schritt zusätzlich mit dem Soll-Datum (`sollText`); die
 * gewählten `termine` vor „Status“ (an Paket-, Klammer- und mitlaufenden
 * Zeilen leer, an abgebrochenen Läufen „–“ – außer einer erteilten Freigabe-Nr.).
 * Stehen mehrere Schritte an, bekommt jeder seine eigene Tabellenzeile mit
 * seinen Zuständigen; die übrigen Zellen des Eintrags reichen über alle.
 */
function kurzHtml(data: AppData, project: Project, bericht: Bericht, termine: readonly KurzTermin[]): string {
  const terminSpalten = termineGeordnet(termine);
  const termineVon = mitTerminnachweis(terminSpalten) ? laufTermineImProjekt(data, project.id) : undefined;
  const werte = new Map(
    bericht.gruppen.flatMap((g) => g.zeilen.map((z) => [z, zeilenWerte(data, project, z, termineVon)] as const)),
  );
  const spalten = 7 + terminSpalten.length;
  /** Leere Terminzellen (Paket-, Klammer- und mitlaufende Zeilen). */
  const ohneTermine = terminSpalten.map(() => '<td></td>').join('');
  /**
   * Terminzellen eines Planlaufs – die Freigabe mit „erteilt“, der Verzug rot bzw. grün,
   * die Freigabe-Nr. als Text (auch an einem abgebrochenen Lauf).
   */
  const terminZellen = (w: ZeilenWerte) =>
    terminSpalten
      .map(({ id }) => {
        if (id === 'freigabeNr') return w.freigabeNr ? `<td class="klein">${html(w.freigabeNr)}</td>` : '<td class="klein grau">–</td>';
        const t = w.termine;
        if (!t) return '<td class="klein grau">–</td>';
        if (id === 'verzug') {
          const klasse = t.verzug === null ? 'grau' : t.verzug > 0 ? 'ueberfaellig' : t.verzug < 0 ? 'erledigt' : '';
          return `<td class="klein ${klasse}">${html(t.verzugText)}</td>`;
        }
        const d = t[id];
        return d.datum
          ? `<td class="klein"><div>${formatDate(d.datum)}</div>${d.zusatz ? `<span class="klein grau">${html(d.zusatz)}</span>` : ''}</td>`
          : '<td class="klein grau">–</td>';
      })
      .join('');
  const kopf = `<thead><tr><th>Plan / Planverzeichnis</th><th>Gewerk</th><th>Aktueller Stand</th>
    <th>Nächster Schritt</th><th>Zuständig</th><th>Fortschritt</th>${terminSpalten
      .map((t) => `<th>${html(t.label)}</th>`)
      .join('')}<th>${statusTitel(termine).replace(' ', '<br>')}</th></tr></thead>`;
  const zeilen = bericht.gruppen
    .map((gruppe) => {
      const imPaket = bericht.mitPaketen;
      let kopfzeile = '';
      if (gruppe.art === 'paket' && gruppe.paket) {
        const p = gruppe.paket;
        kopfzeile = `<tr class="paket"><td><span class="zelle"><span class="symbol">${iconSvg('paket', 13)}</span><span>${
          p.nummer ? `<span class="nr">${html(p.nummer)}</span>` : ''
        }<div><span class="titel">${html(p.titel)}</span></div></span></span></td>
          <td class="klein mittel">${html(p.gewerk || '–')}</td>
          <td class="klein grau" colspan="3">Planpaket · ${laufZahlenText(laeufeDer(gruppe.zeilen))}</td>
          <td>${balken(gruppe.stand?.pct ?? 0)}</td>${ohneTermine}
          <td>${gruppe.stand ? badge(standAnzeige(gruppe.stand)) : ''}</td></tr>`;
      } else if (gruppe.art === 'ohne-paket' && bericht.mitPaketen) {
        kopfzeile = `<tr class="paket"><td colspan="${spalten}" class="klein mittel">Ohne Planpaket · ${gruppe.laeufe} ${gruppe.laeufe === 1 ? 'Eintrag' : 'Einträge'}</td></tr>`;
      } else if (gruppe.art === 'abgebrochen') {
        kopfzeile = `<tr class="paket"><td colspan="${spalten}" class="klein mittel">Abgebrochen · ${gruppe.laeufe} ${gruppe.laeufe === 1 ? 'Planlauf' : 'Planläufe'}</td></tr>`;
      }
      const inhalt = gruppe.zeilen
        .map((zeile) => {
          const w = werte.get(zeile)!;
          const klassen = [zeile.ebene > 0 && zeile.art === 'mitlaufend' ? 'unter' : '', w.farbe].filter(Boolean).join(' ');
          const erste = `<td style="${AUSRICHTUNG(zeile.ebene, imPaket)}">${bezeichnung(w, zeile.art !== 'mitlaufend')}</td>`;
          const gewerk = `<td class="klein mittel">${html(w.gewerk || '–')}</td>`;
          if (zeile.art === 'mitlaufend') {
            return `<tr class="${klassen}">${erste}${gewerk}<td class="klein grau" colspan="3">${html(w.hinweis)}</td><td></td>${ohneTermine}<td></td></tr>`;
          }
          if (zeile.art === 'klammer') {
            return `<tr class="${klassen}">${erste}${gewerk}<td class="klein grau" colspan="3">${html(w.hinweis)}</td><td>${balken(w.pct ?? 0)}</td>${ohneTermine}<td>${badge(w.status)}</td></tr>`;
          }
          if (w.abbruch) {
            return `<tr class="${klassen}">${erste}${gewerk}<td class="klein grau" colspan="4"><div>${html(w.abbruch.wann)}</div><span class="klein">${html(w.abbruch.wie)}</span></td>${terminZellen(w)}<td>${badge(w.status)}</td></tr>`;
          }
          const keine = '<td class="klein grau">–</td>';
          /** Zelle mit zwei Zeilen, die untere als HTML. */
          const zweizeilig = (oben: string, unten: string, klasse = 'klein') =>
            `<td class="${klasse}"><div>${html(oben)}</div><span class="klein grau">${unten}</span></td>`;
          const vorne = `${erste}${gewerk}${w.stand ? zweizeilig(w.stand.name, html(w.stand.datum || 'ohne Datum')) : keine}`;
          const hinten = `<td>${balken(w.pct)}</td>${terminZellen(w)}<td>${badge(w.status)}</td>`;
          // „Nächster Schritt“ und „Zuständig“ – in parallelen Zweigen je Schritt eine Tabellenzeile
          const teile = w.schritte.map(
            (s) =>
              zweizeilig(s.name, sollText(s, terminSpalten.length > 0), 'klein schritt') +
              zweizeilig(s.funktion || '–', html(s.person || 'keine Person'), 'klein schritt'),
          );
          if (teile.length < 2) return `<tr class="${klassen}">${vorne}${teile[0] ?? keine + keine}${hinten}</tr>`;
          /** Die übrigen Zellen des Eintrags reichen über alle seine Zeilen. */
          const ueberAlle = (zellen: string) => zellen.replaceAll('<td', `<td rowspan="${teile.length}"`);
          return teile
            .map((teil, i) => {
              const lage = [klassen, i > 0 ? 'fortsetzung' : '', i < teile.length - 1 ? 'geht-weiter' : ''];
              return `<tr class="${lage.filter(Boolean).join(' ')}">${i === 0 ? ueberAlle(vorne) + teil + ueberAlle(hinten) : teil}</tr>`;
            })
            .join('');
        })
        .join('');
      return kopfzeile + inhalt;
    })
    .join('');
  return `<table class="liste">${kopf}<tbody>${zeilen}</tbody></table>`;
}

/**
 * Langfassung als HTML: je Planlauf ein Abschnitt mit allen Schritten, gegliedert wie die Übersicht.
 * Jeder Plan bzw. jedes Planverzeichnis mit eigenem Planlauf beginnt auf einer neuen Seite
 * (`section.lang-seite` in `EXPORT_STIL`) – der erste gleich unter dem Kopf. Überschriften ohne
 * eigene Schritte (Planpaket, „Ohne Planpaket“, „Abgebrochen“ und ein Verzeichnis mit Plänen
 * einzeln) stehen auf der Seite des ersten Planlaufs darunter, nie allein am Fuß der vorigen.
 */
function langHtml(data: AppData, project: Project, bericht: Bericht): string {
  const seiten: string[] = [];
  /** Überschriften, die mit dem nächsten Planlauf auf dessen Seite gehen. */
  let davor = '';
  for (const gruppe of bericht.gruppen) {
    // Eine Gruppe ohne eigenen Planlauf bekäme sonst die Seite der nächsten
    if (davor) {
      seiten.push(davor);
      davor = '';
    }
    if (!(gruppe.art === 'ohne-paket' && !bericht.mitPaketen)) {
      davor = `<h2 class="gruppe">${gruppe.art === 'paket' ? `<span class="symbol">${iconSvg('paket', 14)}</span>` : ''}${html(
        gruppenTitel(gruppe),
      )}${gruppe.art === 'paket' && gruppe.paket?.nummer ? ` <span class="nr">${html(gruppe.paket.nummer)}</span>` : ''}</h2>`;
    }
    for (const zeile of gruppe.zeilen) {
      if (zeile.art === 'mitlaufend') continue;
      const w = zeilenWerte(data, project, zeile);
      const titel = `${html(DOCUMENT_KIND_LABEL[w.art])} ${html(w.nummer)} – ${html(w.titel)}${
        w.indexText ? ` (${html(w.indexText)})` : ''
      }`;
      const unter = zeile.ebene > 0 ? ' class="unter"' : '';
      if (zeile.art === 'klammer') {
        davor += `<h3>${titel} · Pläne einzeln</h3><div class="meta grau">${html(w.hinweis)} · Fortschritt ${w.pct ?? 0} %${
          w.status ? ` · ${html(w.status.text)}` : ''
        }</div>`;
        continue;
      }
      const { run } = zeile.eintrag;
      const mitlaufend = gruppe.zeilen.filter(
        (z): z is Extract<BerichtZeile, { art: 'mitlaufend' }> =>
          z.art === 'mitlaufend' && z.verzeichnisLauf.id === run.id,
      );
      const meta = `<div class="meta grau${zeile.ebene > 0 ? ' block-unter' : ''}">Gewerk: ${html(w.gewerk || '–')} ·
        Planlauf „${html(run.name)}“ (${html(RUN_STATUS_LABEL[run.status])}${w.pct !== null ? `, ${w.pct} %` : ''}) ·
        Aktueller Stand: ${w.stand ? `${html(w.stand.name)}${w.stand.datum ? ` (${w.stand.datum})` : ''}` : '–'} ·
        ${w.schritte.length > 1 ? 'Anstehende Schritte' : 'Nächster Schritt'}: ${
          w.schritte.length > 0
            ? w.schritte.map((s) => `${html(s.name)}${s.soll ? ` (Soll ${s.soll})` : ''}`).join('; ')
            : '–'
        }${
          mitlaufend.length > 0
            ? `<br>Pläne in diesem Planlauf: ${mitlaufend.map((m) => html(`${m.plan.nummer} ${m.plan.titel}`.trim())).join(', ')}`
            : ''
        }</div>`;
      const datum = (iso: ISODate | null, prognose: boolean) =>
        iso ? `<td class="num${prognose ? ' kursiv' : ''}"${prognose ? ' title="voraussichtlich"' : ''}>${formatDate(iso)}</td>` : '<td class="num">–</td>';
      const schritte = langSchritte(data, project, run, zeile.eintrag.doc)
        .map(
          (s) => `<tr${s.frueher ? ' class="frueher"' : s.entfaellt ? ' class="entfaellt"' : ''}>
            <td class="num">${s.nr ?? ''}</td>
            <td>${html(s.name)}</td>
            <td class="num">${s.durchlauf}</td>
            <td class="${s.frueher ? '' : s.erledigt ? 'erledigt' : s.ueberfaellig ? 'ueberfaellig' : ''}">${html(s.status)}</td>
            <td>${html(s.funktion || '–')}</td>
            <td>${html(s.seite || '–')}</td>
            <td>${html(s.person || '–')}</td>
            <td class="num">${html(String(s.frist))}</td>
            ${datum(s.eingang, s.eingangPrognose)}
            ${datum(s.soll, s.sollPrognose)}
            ${datum(s.ist, false)}
            <td class="num${s.verzug !== null && s.verzug > 0 && !s.frueher ? ' ueberfaellig' : ''}">${s.verzug ?? '–'}</td>
            <td class="nachweis">${s.nachweis ? nurAnLeerzeichen(s.nachweis) : '–'}</td>
          </tr>`,
        )
        .join('');
      const abbruch =
        run.status === 'abgebrochen'
          ? `<p class="meta ueberfaellig">Planlauf abgebrochen am ${run.abbruchDatum ? formatDate(run.abbruchDatum) : '–'}: ${html(run.abbruchGrund ?? '')}</p>`
          : '';
      seiten.push(`${davor}<h3${unter}>${titel}</h3>${meta}<table class="lang${zeile.ebene > 0 ? ' block-unter' : ''}"><thead><tr>
        <th>Nr.</th><th>Prozessschritt</th><th title="Durchlauf">Dl.</th><th>Status</th><th>Verantwortlich</th><th>Seite</th><th>Person</th>
        <th>Frist</th><th>Eingang</th><th>Soll</th><th>Ist</th><th>Verzug</th><th class="nachweis">Nachweis</th>
      </tr></thead><tbody>${schritte}</tbody></table>${abbruch}`);
      davor = '';
    }
  }
  if (davor) seiten.push(davor);
  return seiten.map((seite) => `<section class="lang-seite">${seite}</section>`).join('');
}

/** PDF-Fassung (HTML für den Druckdialog); `termine` nur in der Kurzfassung. */
export function exportHtml(
  data: AppData,
  project: Project,
  auswahl: Set<ID> | undefined,
  umfang: ExportUmfang,
  termine: readonly KurzTermin[] = [],
): string {
  const bericht = berichtBilden(data, project, auswahl);
  const anzahl = bericht.gruppen.reduce((summe, g) => summe + g.laeufe, 0);
  const teilauswahl = auswahlText(zeilenDes(bericht), zeilenDes(berichtBilden(data, project)));
  const kopf = `<div class="kopf">
    <h1>${html(project.nummer)} · ${html(project.name)}</h1>
    <div class="meta">Planläufe – ${UMFANG_LABEL[umfang]} · Stand: ${formatDate(today())} · ${anzahl} ${
      anzahl === 1 ? 'Planlauf' : 'Planläufe'
    }${teilauswahl ? ` · ${teilauswahl}` : ''}</div>${umfang === 'kurz' && termine.includes('verzug') ? `<div class="meta">${html(VERZUG_LESART)}</div>` : ''}
  </div>`;
  // Fristregel: die Frist zählt ab dem tatsächlichen Eingang – dem Abschluss des vorherigen Schritts
  // „in Arbeitstagen“ (Dativ; die Spaltenköpfe nennen die Einheit im Nominativ)
  const inEinheit = 'in Arbeitstagen';
  const fuss = `<p class="fuss">Erzeugt mit KaPlan am ${formatDate(today())}. Soll = Eingang + Frist ${inEinheit}; die Frist zählt ab dem tatsächlichen Eingang – dem Abschluss des vorherigen Schritts. Termine künftiger Schritte sind voraussichtlich${
    umfang === 'lang' ? ` (kursiv); Verzug ${inEinheit}, frühere Durchläufe und entfallene Schritte grau` : ''
  }.</p>`;
  return `${kopf}${umfang === 'kurz' ? kurzHtml(data, project, bericht, termine) : langHtml(data, project, bericht)}${fuss}`;
}

/** Dateiname ohne Erweiterung. */
export function exportDateiname(project: Project, umfang: ExportUmfang): string {
  const sauber = `${project.nummer}-${project.name}`.replace(/[^\wäöüÄÖÜß -]/g, '').trim().replace(/\s+/g, '-');
  return `Planlauf-${UMFANG_LABEL[umfang]}-${sauber}-${today()}`;
}

