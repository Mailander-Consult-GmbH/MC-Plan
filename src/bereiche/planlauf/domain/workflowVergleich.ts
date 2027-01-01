/**
 * Ein Planlauf gegen seinen Workflow: welche Schritte abweichen
 * (`abweichendeSchritte`, `ohneGegenstueck`) und ob der Workflow seit dem Start
 * geändert wurde (`folgtFruehererFassung`). Gespeichert wird dafür nichts.
 *
 * Zugeordnet wird über die Merkmale eines Schritts, nicht über seine Stelle –
 * ein eingefügter oder entfernter Schritt macht die übrigen nicht zu
 * Abweichungen. Jeder Schritt des Workflows zählt dabei einmal, auch wo mehrere
 * gleich heißen.
 */
import { nachfolger, strukturVon } from './ablauf';
import type { ID, PlanRun, ProcessTemplate, ProcessTemplateStep, RunStep } from './types';

type Schritte = { steps: (ProcessTemplateStep | RunStep)[] };

const norm = (text: string) => text.trim().toLowerCase();

/** Bezeichnung, Art, Frist, ob im parallelen Block – und die Funktion, außer wo sie nicht zählt (`mitFunktion`). */
const merkmal = (s: ProcessTemplateStep | RunStep, mitFunktion = true) =>
  [norm(s.name), s.typ, s.fristTage, s.parallel ? 'parallel' : '', mitFunktion ? norm(s.roleName) : ''].join('|');

/**
 * Die Schritte eines Laufs, die es im Workflow so nicht gibt. Als Abweichung
 * gekennzeichnete kommen zuletzt an die Reihe: Heißt ein eingefügter Schritt wie
 * einer des Workflows, bleibt er derjenige ohne Gegenstück.
 */
export function ohneGegenstueck(steps: RunStep[], vorlage: Schritte, mitFunktion = true): Set<ID> {
  const frei = new Map<string, number>();
  for (const s of vorlage.steps) {
    const m = merkmal(s, mitFunktion);
    frei.set(m, (frei.get(m) ?? 0) + 1);
  }
  const ohne = new Set<ID>();
  for (const s of [...steps.filter((x) => !x.abweichung), ...steps.filter((x) => x.abweichung)]) {
    const m = merkmal(s, mitFunktion);
    const n = frei.get(m) ?? 0;
    if (n > 0) frei.set(m, n - 1);
    else ohne.add(s.id);
  }
  return ohne;
}

/**
 * Was die Oberfläche „Abweichung“ nennt: als Abweichung gekennzeichnet
 * (`RunStep.abweichung` – für diesen Lauf geändert oder eingefügt) und ohne
 * Gegenstück im Workflow, wie er heute ist. So stimmt die Anzeige auch an Läufen,
 * in denen frühere Fassungen alle Schritte kennzeichneten. Ist der Workflow
 * gelöscht, gilt die Kennzeichnung.
 */
export function abweichendeSchritte(run: Pick<PlanRun, 'steps'>, vorlage: Schritte | undefined): Set<ID> {
  const ohne = vorlage ? ohneGegenstueck(run.steps, vorlage) : null;
  return new Set(run.steps.filter((s) => s.abweichung && (!ohne || ohne.has(s.id))).map((s) => s.id));
}

/**
 * Der Ablauf als Text, zum Vergleichen: je Schritt Merkmale, Zweig, Nachweis und
 * wohin jede Antwort bzw. „weiter mit“ führt – über die Stelle in der Liste, ohne
 * Kennungen. Hinweise und E-Mail-Regeln gehören nicht dazu.
 */
function ablaufForm(steps: (ProcessTemplateStep | RunStep)[]): string {
  const struktur = strukturVon(steps);
  return JSON.stringify(
    steps.map((s, i) => {
      const fuehrtZu = (ziel: ID | 'ende' | null) => {
        const f = nachfolger(steps, i, ziel, struktur);
        return 'index' in f ? [f.art, f.index] : [f.art];
      };
      const wege =
        s.typ === 'entscheidung' && s.antworten.length > 0
          ? s.antworten.map((a, k) => [norm(a.text), a.nacharbeit ?? k > 0, fuehrtZu(a.ziel)])
          : fuehrtZu(s.naechster);
      return [merkmal(s), s.parallel?.zweig, s.nachweis, wege];
    }),
  );
}

/**
 * Zeitpunkt, von dem die Schritte eines Laufs stammen: sein Start laut
 * Änderungsprotokoll (ohne Eintrag dort das Startdatum). Ein neuer Index „Wie
 * bisher“ führt die Schritte seines Vorgängers weiter – dann gilt dessen Stand.
 */
function standDerSchritte(run: PlanRun, laeufe: PlanRun[]): string {
  const bisher = laeufe.slice(0, Math.max(0, laeufe.findIndex((r) => r.id === run.id)));
  const vor = bisher.reverse().find((r) => r.documentId === run.documentId);
  if (vor && vor.templateId === run.templateId && vor.abbruchArt !== 'neu_gestartet' && run.steps.length >= vor.steps.length) {
    const neu = ohneGegenstueck(run.steps, vor);
    if (run.steps.every((s) => s.abweichung || !neu.has(s.id))) return standDerSchritte(vor, laeufe);
  }
  return (run.protokoll ?? []).find((p) => p.text.startsWith('Planlauf gestartet'))?.zeitpunkt ?? run.start;
}

/**
 * Folgt ein laufender Lauf noch einer früheren Fassung seines Workflows?
 *
 * * Ein nicht gekennzeichneter Schritt war beim Start wie im Workflow. Gibt es
 *   ihn dort nicht mehr so, wurde der Workflow geändert. Die Funktion zählt hier
 *   nicht: Wird sie im Projekt umbenannt, geht der Lauf mit, ein übergreifender
 *   Workflow nicht.
 * * Jeder andere Unterschied – dem Lauf fehlt ein Schritt, der Ablauf führt
 *   anders weiter – kann auch am Lauf liegen. Er zählt nur, wenn der Workflow
 *   nach dem Stand des Laufs geändert wurde.
 *
 * Ohne Vergleichsstand lässt sich an einem angepassten Lauf nicht sagen, was am
 * Workflow geändert wurde: Er meldet jede Änderung, auch eine nur an Hinweisen
 * oder E-Mail-Regeln.
 */
export function folgtFruehererFassung(run: PlanRun, vorlage: ProcessTemplate | undefined, laeufe: PlanRun[]): boolean {
  if (!vorlage || run.status !== 'laufend' || vorlage.steps.length === 0) return false;
  const ohne = ohneGegenstueck(run.steps, vorlage, false);
  if (run.steps.some((s) => !s.abweichung && ohne.has(s.id))) return true;
  if (!vorlage.geaendertAm || vorlage.geaendertAm <= standDerSchritte(run, laeufe)) return false;
  return ablaufForm(run.steps) !== ablaufForm(vorlage.steps);
}
