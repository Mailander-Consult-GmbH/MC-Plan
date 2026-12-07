/**
 * „Drucken / PDF …“ eines Workflows – an der Workflow-Karte (projektübergreifende
 * Workflows und Projektvarianten) und im Workflow-Editor: Dialog mit
 * Papierformat (A4, A3 oder A2 quer, Vorgabe A3) und der Wahl, ob die Tabelle
 * der Schritte mitgedruckt wird. Die Druckfassung baut allein
 * `workflowDruckHtml` (domain/workflowDruck.ts); gedruckt wird über
 * `druckeHtml` mit dem Titel als Dateinamen.
 */
import { useMemo, useState } from 'react';
import { druckeHtml } from '../../../shared/print';
import { today } from '../../../shared/dates';
import { Callout, Field, Modal, Segmented } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import { useStore } from '../store/store';
import {
  PAPIERFORMATE,
  SCHRIFT_LESBAR_PT,
  diagrammSchriftPt,
  workflowDruckHtml,
  zaehlweiseText,
  type Papierformat,
  type WorkflowDruck,
} from '../domain/workflowDruck';

export function WorkflowDruckDialog({
  workflow,
  arbeitstage,
  onClose,
}: {
  workflow: WorkflowDruck;
  /** Zählweise der Fristen, wie die Ansicht sie zeigt: Arbeitstage, Kalendertage oder (`null`) nach Projekt. */
  arbeitstage: boolean | null;
  onClose: () => void;
}) {
  const { data } = useStore();
  const [papier, setPapier] = useState<Papierformat>('A3');
  const [mitTabelle, setMitTabelle] = useState(false);
  // Schriftgröße der Schritte im Ablaufbild je Format – zu klein, warnt der Dialog und nennt ein lesbares Format
  const schrift = useMemo(
    () => Object.fromEntries(PAPIERFORMATE.map((f) => [f.value, diagrammSchriftPt(workflow, f.value, arbeitstage)])) as Record<Papierformat, number | null>,
    [workflow, arbeitstage],
  );
  const pt = schrift[papier];
  const zuKlein = pt !== null && pt < SCHRIFT_LESBAR_PT;
  const lesbar = PAPIERFORMATE.find((f) => (schrift[f.value] ?? 0) >= SCHRIFT_LESBAR_PT);

  const drucken = () => {
    const { titel, inhalt, stil } = workflowDruckHtml(workflow, {
      papier,
      mitTabelle,
      arbeitstage,
      heute: today(),
      vorlagen: data.emailVorlagen,
    });
    druckeHtml(titel, inhalt, stil, { titelAlsDateiname: true });
    onClose();
  };

  return (
    <Modal
      titel="Workflow drucken"
      sub={workflow.name.trim() || 'Workflow ohne Namen'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={drucken}>
            <Icon name="drucken" size={14} /> Drucken / PDF
          </button>
        </>
      }
    >
      <div className="stack">
        <Field label="Papierformat" hint="Das Ablaufbild wird auf die Seite eingepasst – große Workflows bleiben auf A3 oder A2 besser lesbar.">
          <div>
            <Segmented value={papier} onChange={setPapier} options={PAPIERFORMATE} />
          </div>
        </Field>
        <div>
          <label className="checkbox">
            <input type="checkbox" checked={mitTabelle} onChange={(e) => setMitTabelle(e.target.checked)} />
            Tabelle der Schritte anfügen
          </label>
          <p className="small muted mt-1">
            Auf einer eigenen Seite: Nr., Bezeichnung, Funktion, Frist, Nachweis, E-Mail-Regeln und Hinweis zum Schritt – ohne Termine.
          </p>
        </div>
        {zuKlein ? (
          <Callout icon="!" ton="warn">
            {`Auf ${PAPIERFORMATE.find((f) => f.value === papier)?.label} wird die Schrift im Ablaufbild dieses Workflows nur etwa ${pt
              .toFixed(1)
              .replace('.', ',')} pt groß – kaum lesbar.${lesbar && lesbar.value !== papier ? ` Gut lesbar ist sie ab ${lesbar.label}.` : ''}`}
          </Callout>
        ) : null}
        <p className="small muted">{`${zaehlweiseText(arbeitstage)}.`}</p>
        {workflow.ungespeichert ? (
          <Callout icon="!" ton="warn">
            Gedruckt wird der Stand im Editor – mit den noch nicht gespeicherten Änderungen.
          </Callout>
        ) : null}
        <Callout icon="i">Im Druckdialog des Browsers lässt sich „Als PDF sichern“ wählen; das Papierformat ist dort schon eingestellt.</Callout>
      </div>
    </Modal>
  );
}
