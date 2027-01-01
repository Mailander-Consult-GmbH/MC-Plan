/**
 * Ein Planlauf gegen seinen Workflow: welche Schritte abweichen
 * (`abweichendeSchritte`, `ohneGegenstueck`), welche ihm fehlen (`fehlendeSchritte`)
 * und ob der Workflow seit dem Start geändert wurde (`folgtFruehererFassung`).
 * Gespeichert wird dafür nur, wann sich der Ablauf eines Workflows zuletzt
 * geändert hat (`ProcessTemplate.ablaufGeaendertAm`, `ablaufStandNachziehen`).
 *
 * Zugeordnet wird über die Merkmale eines Schritts, nicht über seine Stelle –
 * ein eingefügter oder entfernter Schritt macht die übrigen nicht zu
 * Abweichungen. Jeder Schritt des Workflows zählt dabei einmal, auch wo mehrere
 * gleich heißen.
 */
import { nachfolger, strukturVon } from './ablauf';
import type { AppData, ID, PlanRun, ProcessTemplate, ProcessTemplateStep, RunStep } from './types';

type Schritt = ProcessTemplateStep | RunStep;
type Schritte = { steps: Schritt[] };

const norm = (text: string) => text.trim().toLowerCase();

/** Bezeichnung, Art, Frist, ob im parallelen Block – und die Funktion, außer wo sie nicht zählt (`mitFunktion`). */
const merkmal = (s: Schritt, mitFunktion = true) =>
  [norm(s.name), s.typ, s.fristTage, s.parallel ? 'parallel' : '', mitFunktion ? norm(s.roleName) : ''].join('|');

/** Was von `liste` in `andere` kein Gegenstück nach `schluessel` hat – der Reihe nach, jedes Gegenstück zählt einmal. */
function uebrig<S extends Schritt>(liste: S[], andere: Schritt[], schluessel: (s: Schritt) => string): S[] {
  const frei = new Map<string, number>();
  for (const s of andere) frei.set(schluessel(s), (frei.get(schluessel(s)) ?? 0) + 1);
  return liste.filter((s) => {
    const n = frei.get(schluessel(s)) ?? 0;
    if (n > 0) frei.set(schluessel(s), n - 1);
    return n === 0;
  });
}

/**
 * Die Schritte eines Laufs, die es im Workflow so nicht gibt. Als Abweichung
 * gekennzeichnete kommen zuletzt an die Reihe: Heißt ein eingefügter Schritt wie
 * einer des Workflows, bleibt er derjenige ohne Gegenstück.
 */
export function ohneGegenstueck(steps: RunStep[], vorlage: Schritte, mitFunktion = true): Set<ID> {
  const reihe = [...steps.filter((s) => !s.abweichung), ...steps.filter((s) => s.abweichung)];
  return new Set(uebrig(reihe, vorlage.steps, (s) => merkmal(s, mitFunktion)).map((s) => s.id));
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
 * Die Schritte des Workflows, die dem Lauf fehlen – am Lauf entfernt oder im
 * Workflow erst hinzugekommen, das lässt sich nicht unterscheiden. Ein nur
 * umbenannter (sonst gleicher) Schritt fehlt nicht.
 */
export function fehlendeSchritte(run: Pick<PlanRun, 'steps'>, vorlage: Schritte): Schritt[] {
  const name = (s: Schritt) => norm(s.name);
  const fehlend = uebrig(vorlage.steps, run.steps, name);
  return uebrig(fehlend, uebrig(run.steps, vorlage.steps, name), (s) => merkmal({ ...s, name: '' }));
}

/**
 * Der Ablauf als Text, zum Vergleichen: je Schritt Merkmale, Zweig, Nachweis und
 * wohin jede Antwort bzw. „weiter mit“ führt – über die Stelle in der Liste, ohne
 * Kennungen. Hinweise und E-Mail-Regeln gehören nicht dazu.
 */
function ablaufForm(steps: Schritt[]): string {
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

/** Wann sich der Ablauf eines Workflows zuletzt geändert hat; `null`: nicht, seit es ihn gibt. */
const ablaufStand = (t: ProcessTemplate) => (t.ablaufGeaendertAm === undefined ? (t.geaendertAm ?? null) : t.ablaufGeaendertAm);

/** `neu` mit dem Stand des Ablaufs: Ist er wie in `alt`, gilt dessen Stand weiter, sonst `sonst`. */
export function mitAblaufStand(alt: ProcessTemplate, neu: ProcessTemplate, sonst: string | null | undefined): ProcessTemplate {
  const stand = ablaufForm(alt.steps) === ablaufForm(neu.steps) ? ablaufStand(alt) : sonst;
  return stand === neu.ablaufGeaendertAm ? neu : { ...neu, ablaufGeaendertAm: stand };
}

/**
 * Hält an den geänderten Workflows fest, wann sich ihr Ablauf zuletzt geändert
 * hat – Name, Beschreibung, Hinweise und E-Mail-Regeln zählen nicht
 * (`ablaufForm`). Ebenso wenig eine umbenannte Funktion: Workflow und laufende
 * Planläufe ziehen gemeinsam mit.
 */
export function ablaufStandNachziehen(alt: AppData, neu: AppData, zeitpunkt: string): ProcessTemplate[] {
  if (alt.templates === neu.templates) return neu.templates;
  const umbenannt = new Map<string, string>();
  for (const [vorher, nachher] of [
    [alt.standardRollen, neu.standardRollen],
    [alt.roles, neu.roles],
  ]) {
    if (vorher === nachher) continue;
    const namen = new Map(vorher.map((r) => [r.id, r.name]));
    for (const r of nachher) {
      const bisher = namen.get(r.id);
      if (bisher !== undefined && bisher !== r.name) umbenannt.set(norm(bisher), r.name);
    }
  }
  const vorher = new Map(alt.templates.map((t) => [t.id, t]));
  return neu.templates.map((t) => {
    const v = vorher.get(t.id);
    if (!v || v === t) return t;
    const steps = v.steps.map((s) => ({ ...s, roleName: umbenannt.get(norm(s.roleName)) ?? s.roleName }));
    return mitAblaufStand({ ...v, steps }, t, zeitpunkt);
  });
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
 *   anders weiter – kann auch am Lauf liegen. Er zählt nur, wenn sich der Ablauf
 *   des Workflows nach dem Stand des Laufs geändert hat (`ablaufStand`).
 */
export function folgtFruehererFassung(run: PlanRun, vorlage: ProcessTemplate | undefined, laeufe: PlanRun[]): boolean {
  if (!vorlage || run.status !== 'laufend' || vorlage.steps.length === 0) return false;
  const ohne = ohneGegenstueck(run.steps, vorlage, false);
  if (run.steps.some((s) => !s.abweichung && ohne.has(s.id))) return true;
  const geaendert = ablaufStand(vorlage);
  if (!geaendert || geaendert <= standDerSchritte(run, laeufe)) return false;
  return ablaufForm(run.steps) !== ablaufForm(vorlage.steps);
}
