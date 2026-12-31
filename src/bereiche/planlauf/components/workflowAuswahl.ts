/**
 * Auswahl des Workflows für neue Planläufe – im Eintragsdialog der Planliste,
 * im Dialog „Neuer Index“ (nach „wie bisher“) und im Excel-Import (Workflow
 * für Einträge ohne Angabe).
 *
 * Projektvarianten stehen zuerst und sind gekennzeichnet („Projektvariante“,
 * eigene Gruppe in der Auswahl), danach die übergreifenden Workflows.
 * Vorgewählt ist der zuletzt im Projekt verwendete Workflow – der des
 * jüngsten Planlaufs (neue Läufe werden stets angehängt) –, ohne Planlauf die
 * erste Projektvariante, sonst der erste Workflow.
 *
 * Den gewählten Workflow mit seinen Schritten hält `useWorkflowWahl` – im
 * Eintragsdialog und in „Workflow ändern …“ des Planlaufs.
 */
import { useState } from 'react';
import type { AppData, ID, ProcessTemplate, ProcessTemplateStep } from '../domain/types';
import { vorlagenSchritte } from '../domain/engine';
import { newId } from '../store/store';

/** Optionen der Auswahl: Projektvarianten zuerst und gekennzeichnet. */
export function workflowOptionen(vorlagen: readonly ProcessTemplate[]): { value: string; label: string; gruppe?: string }[] {
  const varianten = vorlagen.filter((t) => t.projectId !== null);
  const uebergreifend = vorlagen.filter((t) => t.projectId === null);
  const option = (t: ProcessTemplate, gruppe?: string) => ({
    value: t.id,
    label: t.projectId ? `${t.name} (Projektvariante, ${t.steps.length} Schritte)` : `${t.name} (${t.steps.length} Schritte)`,
    gruppe,
  });
  if (varianten.length === 0) return uebergreifend.map((t) => option(t));
  return [
    ...varianten.map((t) => option(t, 'Projektvarianten')),
    ...uebergreifend.map((t) => option(t, 'Übergreifende Workflows')),
  ];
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
