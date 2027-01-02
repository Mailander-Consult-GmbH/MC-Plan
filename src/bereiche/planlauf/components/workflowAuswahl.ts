/**
 * Auswahl des Workflows für neue Planläufe – im Eintragsdialog der Planliste,
 * in den Dialogen „Workflow ändern …“ und „Neuer Index“ (nach „wie bisher“) und
 * im Excel-Import (Workflow für Einträge ohne Angabe). Dazu die freien Namen für
 * Kopien (`nameDerKopie`, `nameDerVariante`), damit dort nicht zwei gleich heißen.
 *
 * Projektvarianten stehen zuerst und sind gekennzeichnet („Projektvariante“,
 * eigene Gruppe in der Auswahl), danach die übergreifenden Workflows.
 * Vorgewählt ist der zuletzt im Projekt verwendete Workflow – der des
 * jüngsten Planlaufs (neue Läufe werden stets angehängt) –, ohne Planlauf die
 * erste Projektvariante, sonst der erste Workflow.
 *
 * Nennt eine Liste einen Workflow beim Namen (Spalte „Workflow“ im Excel-Import),
 * findet ihn `workflowNachName` – Projektvarianten ebenso zuerst; wie er in einer
 * Zeile heißt, sagt `workflowAnzeige`.
 *
 * Den gewählten Workflow mit seinen Schritten hält `useWorkflowWahl` – im
 * Eintragsdialog und in „Workflow ändern …“ des Planlaufs.
 */
import { useState } from 'react';
import type { AppData, ID, ProcessTemplate, ProcessTemplateStep } from '../domain/types';
import { vorlagenSchritte } from '../domain/engine';
import { dauerImStandardverlauf } from '../domain/workflowGraph';
import { tageText } from '../domain/zaehlweise';
import { newId } from '../store/store';
import { formatDate } from '../../../shared/dates';

/** Namen vergleichen: ohne Groß-/Kleinschreibung und Leerzeichen am Rand. */
const schluessel = (name: string) => name.trim().toLowerCase();

/**
 * Optionen der Auswahl: Projektvarianten zuerst und gekennzeichnet. Lauten zwei
 * gleich, stehen daran auch die Arbeitstage im Standardverlauf (wie auf der
 * Karte des Workflows), sind auch sie gleich, der Tag der letzten Änderung.
 */
export function workflowOptionen(vorlagen: readonly ProcessTemplate[]): { value: string; label: string; gruppe?: string }[] {
  const eintraege = vorlagen.map((t) => ({
    t,
    angaben: [...(t.projectId ? ['Projektvariante'] : []), `${t.steps.length} Schritte`],
  }));
  const text = ({ t, angaben }: (typeof eintraege)[number]) => `${t.name.trim()} (${angaben.join(', ')})`;
  for (const angabe of [
    (t: ProcessTemplate) => tageText(dauerImStandardverlauf(t.steps)),
    (t: ProcessTemplate) => (t.geaendertAm ? `geändert am ${formatDate(t.geaendertAm)}` : null),
  ]) {
    const texte = eintraege.map((e) => schluessel(text(e)));
    eintraege.forEach((e, i) => {
      const zusatz = texte.indexOf(texte[i]) !== texte.lastIndexOf(texte[i]) ? angabe(e.t) : null;
      if (zusatz) e.angaben.push(zusatz);
    });
  }
  const varianten = eintraege.filter((e) => e.t.projectId !== null);
  const uebergreifend = eintraege.filter((e) => e.t.projectId === null);
  const option = (gruppe?: string) => (e: (typeof eintraege)[number]) => ({ value: e.t.id, label: text(e), gruppe });
  if (varianten.length === 0) return uebergreifend.map(option());
  return [...varianten.map(option('Projektvarianten')), ...uebergreifend.map(option('Übergreifende Workflows'))];
}

/**
 * Sucht den Workflow, den eine Liste nennt: an der vollen Beschriftung der Auswahl („… (Projektvariante, 21 Schritte)“),
 * sonst am Namen, erst unter den Projektvarianten, dann unter den übergreifenden. Tragen ihn mehrere derselben Gruppe,
 * ist er `mehrdeutig` – geraten wird nicht.
 */
export function workflowNachName(
  vorlagen: readonly ProcessTemplate[],
): (name: string) => { vorlage?: ProcessTemplate; mehrdeutig: boolean } {
  const beschriftet = new Map(workflowOptionen(vorlagen).map((o) => [o.value, schluessel(o.label)]));
  return (name) => {
    const gesucht = schluessel(name);
    const mitNamen = vorlagen.filter((t) => schluessel(t.name) === gesucht);
    const treffer = [
      vorlagen.filter((t) => beschriftet.get(t.id) === gesucht),
      mitNamen.filter((t) => t.projectId !== null),
      mitNamen.filter((t) => t.projectId === null),
    ].find((gruppe) => gruppe.length > 0);
    return { vorlage: treffer?.length === 1 ? treffer[0] : undefined, mehrdeutig: (treffer?.length ?? 0) > 1 };
  };
}

/** Wie ein Workflow in einer Zeile heißt: sein Name – führen ihn mehrere, die Beschriftung der Auswahl. */
export function workflowAnzeige(vorlagen: readonly ProcessTemplate[]): (vorlage: ProcessTemplate) => string {
  const beschriftung = new Map(workflowOptionen(vorlagen).map((o) => [o.value, o.label]));
  return (vorlage) =>
    vorlagen.some((t) => t.id !== vorlage.id && schluessel(t.name) === schluessel(vorlage.name))
      ? (beschriftung.get(vorlage.id) ?? vorlage.name)
      : vorlage.name;
}

/**
 * Der erste Name der Folge `nameNr(1)`, `nameNr(2)` …, den noch kein Workflow
 * desselben Projekts führt (`projectId` null: kein übergreifender). Eine
 * Projektvariante darf heißen wie ein übergreifender – sie ist gekennzeichnet.
 */
function freierName(alle: readonly ProcessTemplate[], projectId: ID | null, nameNr: (n: number) => string): string {
  const vergeben = new Set(alle.filter((t) => t.projectId === projectId).map((t) => schluessel(t.name)));
  let n = 1;
  while (vergeben.has(schluessel(nameNr(n)))) n++;
  return nameNr(n);
}

/** Name für „Duplizieren“: „… (Kopie)“, „… (Kopie 2)“ – die Kopie einer Kopie zählt weiter. */
export function nameDerKopie(alle: readonly ProcessTemplate[], projectId: ID | null, name: string): string {
  const stamm = name.trim().replace(/ \(Kopie(?: \d{1,2})?\)$/i, '');
  return freierName(alle, projectId, (n) => `${stamm} (${n > 1 ? `Kopie ${n}` : 'Kopie'})`);
}

/** Name für „Für dieses Projekt anpassen …“: der des Workflows, für jede weitere Variante „… (2)“. */
export function nameDerVariante(alle: readonly ProcessTemplate[], projectId: ID, name: string): string {
  return freierName(alle, projectId, (n) => (n > 1 ? `${name.trim()} (${n})` : name.trim()));
}

/**
 * Der zuletzt im Projekt verwendete Workflow (siehe Kopf der Datei) – nur
 * einer, der noch zur Wahl steht.
 */
export function zuletztVerwendeterWorkflow(
  data: Pick<AppData, 'runs'>,
  projectId: ID,
  vorlagen: readonly ProcessTemplate[],
): ProcessTemplate | undefined {
  for (let i = data.runs.length - 1; i >= 0; i--) {
    const run = data.runs[i];
    if (run.projectId !== projectId || !run.templateId) continue;
    const vorlage = vorlagen.find((t) => t.id === run.templateId);
    if (vorlage) return vorlage;
  }
  return vorlagen.find((t) => t.projectId !== null) ?? vorlagen[0];
}

/**
 * Der gewählte Workflow eines neuen Planlaufs und seine Schritte, die sich über
 * „Individueller Workflow“ nur für diesen Lauf anpassen lassen (`LaufSchritte`).
 *
 * Eine Anpassung gehört zu ihrem Workflow und bleibt im Dialog gemerkt: Wer die
 * Auswahl nur einmal umstellt und zurückwechselt, findet sie wieder vor – der
 * Wechsel verwirft nichts und braucht deshalb keine Rückfrage. Verworfen wird
 * sie allein mit „Auf Workflow zurücksetzen“ (`zuruecksetzen`).
 */
export function useWorkflowWahl(vorlagen: readonly ProcessTemplate[], anfang: ID) {
  /** Bearbeitbare Kopie der Vorlagenschritte. */
  const kopie = (id: ID): ProcessTemplateStep[] => vorlagenSchritte(vorlagen.find((t) => t.id === id), newId);
  const [templateId, setTemplateId] = useState(anfang);
  const [steps, setSteps] = useState<ProcessTemplateStep[]>(() => kopie(anfang));
  /** Die angepassten Schritte je Workflow. */
  const [angepasste, setAngepasste] = useState<Record<ID, ProcessTemplateStep[]>>({});
  /** Der Stand, mit dem zuletzt ein Planlauf gestartet wurde („Weiteren Eintrag anlegen“). */
  const [verwendet, setVerwendet] = useState<Record<ID, ProcessTemplateStep[]>>({});

  return {
    templateId,
    steps,
    /** Weichen die Schritte vom gewählten Workflow ab? */
    angepasst: templateId in angepasste,
    /** Hält der Dialog eine Anpassung, mit der noch kein Planlauf gestartet ist – auch zu einem gerade nicht gewählten Workflow? */
    ungenutzteAnpassung: Object.keys(angepasste).some((id) => angepasste[id] !== verwendet[id]),
    /** Anderer Workflow – mit seiner Anpassung aus diesem Dialog, sonst wie hinterlegt. */
    wechseln: (id: ID) => {
      setTemplateId(id);
      setSteps(angepasste[id] ?? kopie(id));
    },
    /** Die Schritte aus „Individueller Workflow“. */
    anpassen: (neu: ProcessTemplateStep[]) => {
      setSteps(neu);
      setAngepasste((alt) => ({ ...alt, [templateId]: neu }));
    },
    /** „Auf Workflow zurücksetzen“ – die Anpassung an diesem Workflow entfällt. */
    zuruecksetzen: () => {
      setSteps(kopie(templateId));
      setAngepasste(({ [templateId]: _entfaellt, ...rest }) => rest);
    },
    /** Ein Planlauf ist gestartet, der Dialog bleibt offen: Was angepasst ist, geht nicht mehr verloren. */
    festhalten: () => setVerwendet(angepasste),
  };
}
