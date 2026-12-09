/**
 * Karte „Plancodierung“ im Reiter „Pflichtenheft“: das Schema der
 * Plancodierung (Anlage „Plancodierung“, domain/plancodierung.ts). Die
 * Planliste prüft die Plancodierungen nicht dagegen; sein Beispiel ist dort
 * nur der Platzhalter.
 */
import type { Pflichtenheft, Project } from '../../../domain/types';
import { Card, CardHeader } from '../../../../../shared/ui';
import { PlancodierungEditor } from './PlancodierungEditor';

export function PlancodierungKarte({
  ph,
  aendern,
}: {
  project: Project;
  ph: Pflichtenheft;
  aendern: (fn: (p: Pflichtenheft) => Pflichtenheft) => void;
}) {
  return (
    <Card>
      <CardHeader titel="Plancodierung" sub="Schema der Plancodierung – Anlage des Pflichtenhefts" />
      <div className="card-pad">
        <PlancodierungEditor wert={ph.plancodierung} onChange={(pc) => aendern((p) => ({ ...p, plancodierung: pc }))} />
      </div>
    </Card>
  );
}
