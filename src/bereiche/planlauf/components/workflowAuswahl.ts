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
 */
import type { AppData, ID, ProcessTemplate } from '../domain/types';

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
