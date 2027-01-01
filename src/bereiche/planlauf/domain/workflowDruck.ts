/**
 * Druckfassung eines Workflows („Drucken / PDF …“ an der Workflow-Karte und im
 * Workflow-Editor): Kopf mit Name, Art des Workflows, Zählweise der Fristen
 * und Stand, darunter die Beschreibung und das Ablaufdiagramm
 * (`ablaufDiagrammSvg`, eingepasst in das gewählte Papierformat im
 * Querformat), auf Wunsch auf einer eigenen Seite die Tabelle der Schritte in
 * der Reihenfolge des Ablaufbilds (`bildFolge`) – Nr., Bezeichnung, Funktion,
 * Frist, Nachweis, E-Mail-Regeln und „Hinweis zum Schritt“, ohne Termine.
 *
 * Die Fristen stehen in Arbeitstagen (domain/zaehlweise.ts).
 *
 * Reine Funktion ohne Oberfläche; gedruckt wird über `druckeHtml`
 * (shared/print.ts). Eigene, helle Gestaltung eines Druckdokuments. Die Anlage
 * „Planläufe und Ablaufdiagramme“ des Pflichtenhefts (domain/pflichtenheft.ts)
 * übernimmt die Tabelle der Schritte (`schrittTabelle`, Gestaltung
 * `SCHRITT_TABELLE_STIL`) und das Seitenmaß A3 quer (`SEITE`) für ihre
 * Ablaufdiagramme; ihr Format wählt kein Dialog, es ist immer A3 quer.
 */
import { formatDate, type ISODate } from '../../../shared/dates';
import { html } from '../../../shared/print';
import { zweigTitel } from './ablauf';
import { MASSSTAB_MAX, ablaufDiagrammSvg } from './ablaufDiagramm';
import { regelnVon, vorlageFehlt, type RegelOrt } from './mailRegeln';
import { NACHWEIS_LABEL, type EmailTemplate, type ID, type ProcessTemplateStep } from './types';
import { anzahlBloecke, bildFolge, dauerImStandardverlauf, gliedern } from './workflowGraph';
import { tageText } from './zaehlweise';

export type Papierformat = 'A4' | 'A3' | 'A2';

/** Die Papierformate der Auswahl – alle im Querformat. */
export const PAPIERFORMATE: { value: Papierformat; label: string }[] = [
  { value: 'A4', label: 'A4 quer' },
  { value: 'A3', label: 'A3 quer' },
  { value: 'A2', label: 'A2 quer' },
];

/**
 * Seite im Querformat in mm – in `@page` als Maße, nicht als Name: „A2“
 * kennen die Browser dort nicht und drucken dann A4.
 */
export const SEITE: Record<Papierformat, { breite: number; hoehe: number }> = {
  A4: { breite: 297, hoehe: 210 },
  A3: { breite: 420, hoehe: 297 },
  A2: { breite: 594, hoehe: 420 },
};
/** Rand der Seite in mm (wie die Grundgestaltung von `htmlDokument`). */
const RAND = { oben: 14, seite: 12 };
/** Größte Breite der Beschreibung in mm – lange Zeilen bleiben lesbar; danach bricht sie um. */
const BESCHREIBUNG_BREITE = 240;

/** Was gedruckt wird: der Workflow, wie ihn Karte oder Editor gerade zeigen. */
export interface WorkflowDruck {
  name: string;
  beschreibung: string;
  steps: ProcessTemplateStep[];
  /** Art des Workflows für den Kopf („Projektübergreifender Workflow“, „Projektvariante · …“). */
  art: string;
  /** Letzte gespeicherte Änderung (ISO-Zeitstempel). */
  geaendertAm?: string;
  /** Mitgelieferter Standard-Workflow (ohne eigene Änderung: „mitgelieferte Fassung“). */
  mitgeliefert?: boolean;
  /** Im Editor geändert, aber noch nicht gespeichert. */
  ungespeichert?: boolean;
}

export interface WorkflowDruckOptionen {
  papier: Papierformat;
  mitTabelle: boolean;
  heute: ISODate;
  /** E-Mail-Vorlagen – für die Namen in der Spalte „E-Mail-Regeln“. */
  vorlagen: Pick<EmailTemplate, 'id' | 'name'>[];
}

/** Nummer eines Schritts wie im Editor: seine Stelle in der Liste, zweistellig. */
const nr = (i: number) => String(i + 1).padStart(2, '0');

/** Frist mit ausgeschriebener Einheit: „5 Arbeitstage“. */
export function fristMitEinheit(tage: number): string {
  return tageText(tage);
}

/** Die Zählweise der Fristen für den Kopf. */
export const ZAEHLWEISE_TEXT = 'Fristen in Arbeitstagen (AT)';

/** Der Stand für den Kopf; `null`, wenn nur das Druckdatum ihn nennen kann. */
export function standText(w: Pick<WorkflowDruck, 'geaendertAm' | 'mitgeliefert' | 'ungespeichert'>): string | null {
  if (w.ungespeichert) return 'Stand: im Editor geändert, noch nicht gespeichert';
  if (w.geaendertAm) return `Stand ${formatDate(w.geaendertAm)}`;
  if (w.mitgeliefert) return 'Stand: mitgelieferte Fassung';
  return null;
}

/**
 * Eine E-Mail-Regel kurz: „Anstehen: „Vorlage“ an Prüfer“, „Bei „Nein“: E-Mail
 * an die Zuständigen“; nennt sie eine gelöschte Vorlage, „E-Mail (Vorlage
 * fehlt)“ wie im Editor (`vorlageFehlt`).
 */
function regelKurz(ort: RegelOrt, step: ProcessTemplateStep, vorlagen: Pick<EmailTemplate, 'id' | 'name'>[]): string {
  const wann = ort.antwortId
    ? `Bei „${step.antworten.find((a) => a.id === ort.antwortId)?.text || 'Antwort'}“`
    : ort.regel.wann === 'anstehen'
      ? 'Anstehen'
      : 'Erledigt';
  const vorlage = vorlagen.find((v) => v.id === ort.regel.vorlageId);
  const an =
    ort.regel.an === 'funktion'
      ? ort.regel.roleName || 'eine Funktion'
      : ort.regel.an === 'zustaendig'
        ? 'die Zuständigen des Schritts'
        : 'die Zuständigen danach';
  const ohne = vorlageFehlt(ort.regel, vorlagen) ? 'E-Mail (Vorlage fehlt)' : 'E-Mail';
  return `${wann}: ${vorlage ? `„${vorlage.name}“` : ohne} an ${an}`;
}

const mehrzeilig = (text: string) => html(text.trim()).replace(/\n/g, '<br>');

/** Titel des Drucks – zugleich der vorgeschlagene Dateiname. */
export function workflowDruckTitel(name: string): string {
  return `Workflow ${name.trim() || 'ohne Namen'}`;
}

/** Das Ablaufbild für ein Papierformat, eingepasst wie in der Druckfassung. */
function diagrammFuer(w: Pick<WorkflowDruck, 'beschreibung' | 'steps'>, papier: Papierformat): string {
  const seite = SEITE[papier];
  // Bedruckbare Fläche: Seite abzüglich des Rands
  const flaeche = { breite: seite.breite - 2 * RAND.seite, hoehe: seite.hoehe - 2 * RAND.oben };
  const beschreibung = w.beschreibung.trim();
  // Kopf ≈ 24 mm, je Zeile der Beschreibung 4,5 mm (9,5 pt, gut 1,8 mm je Zeichen), dazu Luft:
  // Ein zu hohes Bild rückte Chrome als Ganzes auf die nächste Seite. Die Beschreibung bricht
  // bei BESCHREIBUNG_BREITE um, nicht am Rand der Seite – auf A3 und A2 hat sie also mehr Zeilen,
  // als die Breite der Seite vermuten ließe
  const zeichenJeZeile = Math.floor(Math.min(flaeche.breite, BESCHREIBUNG_BREITE) / 1.85);
  const zeilen = beschreibung
    ? beschreibung.split('\n').reduce((n, absatz) => n + Math.max(1, Math.ceil(absatz.length / zeichenJeZeile)), 0)
    : 0;
  const hoeheMm = Math.max(60, flaeche.hoehe - 30 - zeilen * 4.5);
  return ablaufDiagrammSvg(w.steps, {
    breiteMm: flaeche.breite,
    hoeheMm,
    // Größeres Papier, größere Schrift: Der größte Maßstab wächst mit der Seite (A4 wie im Pflichtenheft)
    massstabMax: MASSSTAB_MAX * (seite.breite / SEITE.A4.breite),
  }).svg;
}

/** Ab dieser Größe (pt) bleibt die Schrift der Schritte im Ablaufbild gut lesbar. */
export const SCHRIFT_LESBAR_PT = 6;

/**
 * Schriftgröße der Schritte im Ablaufbild in pt für ein Papierformat: die
 * Grundschrift des Diagramms (10 Einheiten) mal seinem Maßstab (Breite in mm
 * je Einheit der viewBox). Der Dialog warnt damit, wenn ein großer Workflow
 * auf einem kleinen Format kaum lesbar wird. null ohne Schritte.
 */
export function diagrammSchriftPt(
  w: Pick<WorkflowDruck, 'beschreibung' | 'steps'>,
  papier: Papierformat,
): number | null {
  if (w.steps.length === 0) return null;
  const m = /viewBox="0 0 ([\d.]+) [\d.]+" width="([\d.]+)mm"/.exec(diagrammFuer(w, papier));
  if (!m) return null;
  const mmJeEinheit = Number(m[2]) / Number(m[1]);
  return (10 * mmJeEinheit * 72) / 25.4;
}

/**
 * Vorwahl des Dialogs „Workflow drucken“: das kleinste gut lesbare Format aus
 * A3 und A2 – A3, wenn die Schrift im Ablaufbild dort mindestens
 * `SCHRIFT_LESBAR_PT` erreicht (auch ohne Schritte), sonst A2 (bleibt sie auch
 * dort darunter, warnt der Dialog). „A4 quer“ wird nie vorgewählt, bleibt aber
 * wählbar; auf mehrere Seiten verteilt wird das Bild nicht. `schrift`: je
 * Format `diagrammSchriftPt`.
 */
export function papierVorwahl(schrift: Record<Papierformat, number | null>): Papierformat {
  const a3 = schrift.A3;
  return a3 === null || a3 >= SCHRIFT_LESBAR_PT ? 'A3' : 'A2';
}

/**
 * Das HTML der Druckfassung für `druckeHtml`: Inhalt und eigene Stilangaben
 * (Papierformat in `@page`, Tabelle).
 */
export function workflowDruckHtml(w: WorkflowDruck, o: WorkflowDruckOptionen): { titel: string; inhalt: string; stil: string } {
  const seite = SEITE[o.papier];
  const beschreibung = w.beschreibung.trim();
  const svg = diagrammFuer(w, o.papier);

  const name = w.name.trim() || 'Workflow ohne Namen';
  const stand = standText(w);
  const meta = [w.art, ZAEHLWEISE_TEXT, ...(stand ? [stand] : []), `gedruckt am ${formatDate(o.heute)}`];
  const kopf = `<div class="kopf">
  <h1>${html(name)}</h1>
  <div class="meta">${meta.map(html).join(' · ')}</div>
  ${beschreibung ? `<p class="wf-beschreibung">${mehrzeilig(beschreibung)}</p>` : ''}
</div>`;

  let inhalt = `${kopf}\n<div class="wf-diagramm">${svg}</div>`;
  if (o.mitTabelle) inhalt += `\n<section class="wf-tabellenseite">${schrittTabelle(w, o)}</section>`;
  const stil = `
  @page { size: ${seite.breite}mm ${seite.hoehe}mm; margin: ${RAND.oben}mm ${RAND.seite}mm; }
  .wf-beschreibung { margin: 2mm 0 0; max-width: ${BESCHREIBUNG_BREITE}mm; }
  .wf-diagramm svg { display: block; }
  .wf-tabellenseite { break-before: page; }
  .wf-tabellenseite h2 { margin-top: 0; }
${SCHRITT_TABELLE_STIL}`;
  return { titel: workflowDruckTitel(w.name), inhalt, stil };
}

/** Gestaltung der Tabelle der Schritte – auch in der Anlage des Pflichtenhefts. */
export const SCHRITT_TABELLE_STIL = `
  .wf-tab td.nr { white-space: nowrap; color: #6e6e73; }
  .wf-tab .klein { color: #6e6e73; font-size: 8pt; margin-top: 0.6mm; }
  .wf-tab .regel + .regel { margin-top: 0.8mm; }
  .wf-tab tr.gruppe { break-after: avoid; break-inside: avoid; }
  .wf-tab tr.gruppe td { background: #f2f2f4; font-weight: 600; }
  .wf-tab tr.summe td { font-weight: 600; border-top: 1px solid #c7c7cc; }
  .wf-tab .hinweis { max-width: 90mm; }
`;

/**
 * Die Tabelle der Schritte: Standardverlauf mit Summe, Abweichungen, nicht
 * erreichbare Schritte – hier und in der Anlage „Planläufe“ des
 * Pflichtenhefts (dort ohne eigene Überschrift, `ueberschrift` null).
 */
export function schrittTabelle(
  w: Pick<WorkflowDruck, 'steps'>,
  o: Pick<WorkflowDruckOptionen, 'vorlagen'>,
  ueberschrift: string | null = 'Schritte und Fristen',
): string {
  const steps = w.steps;
  if (steps.length === 0) return `${ueberschrift === null ? '' : '<h2>Schritte</h2>'}<p class="grau">Der Workflow hat keine Schritte.</p>`;
  const g = gliedern(steps);
  const folge = bildFolge(g, steps);
  const index = new Map<ID, number>(steps.map((s, i) => [s.id, i]));
  const imStandard = new Set(g.haupt);
  const unerreichbar = new Set(g.unerreichbar);
  const gruppen = [
    { titel: 'Standardverlauf', ids: folge.filter((id) => imStandard.has(id)), summe: true },
    { titel: 'Abweichungen', ids: folge.filter((id) => !imStandard.has(id) && !unerreichbar.has(id)), summe: false },
    { titel: 'Nicht erreichbar', ids: folge.filter((id) => unerreichbar.has(id)), summe: false },
  ].filter((x) => x.ids.length > 0);
  const bloecke = anzahlBloecke(steps);

  const zeile = (id: ID) => {
    const i = index.get(id);
    if (i === undefined) return '';
    const s = steps[i];
    const zusatz: string[] = [];
    if (s.parallel) {
      const b = g.bloecke[s.parallel.block];
      // Wie in der Tabelle des Editors: „Prüfung · Fachprüfung“ bzw. „Parallel · Zweig 2“
      zusatz.push(`${b?.name || 'Parallel'} · ${zweigTitel(b?.zweige[s.parallel.zweig]?.name ?? '', s.parallel.zweig)}`);
    }
    if (s.typ === 'entscheidung') {
      const antworten = s.antworten.map((a) => a.text.trim()).filter(Boolean);
      zusatz.push(antworten.length > 0 ? `Entscheidung: ${antworten.join(' / ')}` : 'Entscheidung');
    }
    const regeln = regelnVon(s).map((ort) => `<div class="regel">${html(regelKurz(ort, s, o.vorlagen))}</div>`);
    return `<tr>
  <td class="nr num">${nr(i)}</td>
  <td><strong>${html(s.name.trim() || 'ohne Bezeichnung')}</strong>${zusatz.map((z) => `<div class="klein">${html(z)}</div>`).join('')}</td>
  <td>${html(s.roleName.trim() || '–')}</td>
  <td class="num">${html(fristMitEinheit(s.fristTage))}</td>
  <td>${s.nachweis === 'keine' ? '–' : html(NACHWEIS_LABEL[s.nachweis])}</td>
  <td>${regeln.length > 0 ? regeln.join('') : '–'}</td>
  <td class="hinweis">${s.beschreibung.trim() ? mehrzeilig(s.beschreibung) : '–'}</td>
</tr>`;
  };

  const dauer = dauerImStandardverlauf(steps);
  const koerper = gruppen
    .map(
      (x) =>
        `<tr class="gruppe"><td colspan="7">${html(x.titel)}</td></tr>${x.ids.map(zeile).join('')}${
          x.summe
            ? `<tr class="summe"><td colspan="3">Summe im Standardverlauf${bloecke > 0 ? ' – je Block der längste Zweig' : ''}</td><td class="num" colspan="4">${html(
                fristMitEinheit(dauer),
              )}</td></tr>`
            : ''
        }`,
    )
    .join('');
  return `${ueberschrift === null ? '' : `<h2>${html(ueberschrift)}</h2>`}
<table class="wf-tab">
<thead><tr><th>Nr.</th><th>Bezeichnung</th><th>Funktion</th><th>Frist</th><th>Nachweis</th><th>E-Mail-Regeln</th><th>Hinweis zum Schritt</th></tr></thead>
<tbody>${koerper}</tbody>
</table>`;
}
