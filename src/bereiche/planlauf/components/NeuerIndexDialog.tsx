/**
 * Neuer Index bzw. neue Ausgabe eines Eintrags – für den laufenden und, als
 * Planänderung, für den abgeschlossenen Lauf (`neuerIndexStarten`).
 *
 * Ein laufender Lauf endet dabei als „abgebrochen“ (neuer Index), ein
 * abgeschlossener bleibt abgeschlossen mit seinem Ist und erhält den Vermerk
 * „ersetzt durch …“. Der neue Index durchläuft in der Regel den ganzen
 * Workflow: Vorgabe sind dieselben Schritte wie im bisherigen Lauf, wählbar ist
 * jeder Workflow des Projekts. Das Eingang Soll des neuen Index wird abgefragt
 * – liegt das bisherige schon zurück, bleibt das Feld leer, sonst wäre der neue
 * Lauf vom ersten Tag an überfällig und sein Basisplan falsch.
 *
 * `useNeuerIndexFormular` hält die Felder (Index, Eingang Soll, Workflow) – auch
 * für „Neuer Index“ im Dialog „Planlauf abbrechen“ (AbbruchDialog.tsx).
 * `NeuerIndexDialog` steht im Kopf des Planlaufs („Neuer Index …“) und im
 * Eintragsdialog der Planliste (Knopf und Rückfrage zum geänderten Index).
 */
import { useState, type ReactNode } from 'react';
import {
  INDEX_LABEL,
  type ID,
  type PlanDocument,
  type PlanRun,
} from '../domain/types';
import { kontaktFuerRolleUndGewerk, laufSchritteAusVorlage, vorlagenSchritte } from '../domain/engine';
import { newId, useStore, type NeuerIndex } from '../store/store';
import { useToast } from '../../../shared/toast';
import { formatDate, today } from '../../../shared/dates';
import { Callout, Field, Modal, Select, TextArea, TextInput } from '../../../shared/ui';

/** Sonderwert der Workflow-Auswahl: dieselben Schritte wie im bisherigen Lauf. */
const WIE_BISHER = '';

/** „Index“ bzw. „Ausgabe“ – mit „neuer Index“ / „neue Ausgabe“. */
export function indexWorte(doc: Pick<PlanDocument, 'kind'> | undefined) {
  const verzeichnis = doc?.kind === 'verzeichnis';
  return {
    label: doc ? INDEX_LABEL[doc.kind] : 'Index',
    neu: verzeichnis ? 'Neue Ausgabe' : 'Neuer Index',
    neuKlein: verzeichnis ? 'neue Ausgabe' : 'neuer Index',
  };
}

/**
 * Felder und Start eines neuen Index. `vorschlag` füllt Index und Eingang Soll
 * vor (etwa aus dem Eintragsdialog); ohne Eingang Soll gilt das bisherige,
 * solange es nicht zurückliegt.
 */
export function useNeuerIndexFormular(
  run: PlanRun,
  doc: PlanDocument | undefined,
  vorschlag: { index?: string; eingangSoll?: string } = {},
): {
  felder: ReactNode;
  /** Meldung, wenn eine Angabe fehlt; sonst null. */
  pruefen: () => string | null;
  /** Beginnt den neuen Lauf; liefert seine Kennung (null, wenn der Store ablehnt). */
  starten: (grund: string, eintrag?: Partial<PlanDocument>) => ID | null;
  index: string;
} {
  const { data, neuerIndexStarten } = useStore();
  const worte = indexWorte(doc);
  const [index, setIndex] = useState(vorschlag.index ?? '');
  // Ein vergangenes Eingang Soll machte den neuen Lauf sofort überfällig – dann leer lassen
  const [eingangSoll, setEingangSoll] = useState(
    vorschlag.eingangSoll ?? (doc?.eingangSoll && doc.eingangSoll >= today() ? doc.eingangSoll : ''),
  );
  const [workflow, setWorkflow] = useState(WIE_BISHER);

  const vorlagen = data.templates.filter((t) => t.projectId === null || t.projectId === run.projectId);
  const vorlage = vorlagen.find((t) => t.id === workflow);
  const kontakte = data.contacts.filter((c) => c.projectId === run.projectId);
  const rollen = data.roles.filter((r) => r.projectId === run.projectId);
  const bisherIndex = (doc?.index ?? run.index).trim();

  const pruefen = () => {
    const neu = index.trim();
    if (!neu) return `Bitte ${worte.label} angeben.`;
    if (neu === bisherIndex) return `${worte.label} „${neu}“ gilt schon – bitte den neuen angeben.`;
    return null;
  };

  const starten = (grund: string, eintrag?: Partial<PlanDocument>) => {
    // Gewählter Workflow: Schritte mit den Zuständigen nach der Besetzung für das Gewerk des Eintrags
    const ablauf: NeuerIndex['ablauf'] = vorlage
      ? {
          templateId: vorlage.id,
          templateName: vorlage.name,
          steps: laufSchritteAusVorlage(
            vorlage,
            vorlagenSchritte(vorlage, newId),
            (rolle) => kontaktFuerRolleUndGewerk(kontakte, rollen, rolle, eintrag?.gewerk ?? doc?.gewerk ?? ''),
            () => newId('rs'),
          ),
        }
      : undefined;
    return neuerIndexStarten(run.id, { index, grund, eingangSoll: eingangSoll || null, ablauf, eintrag });
  };

  const eingangHinweis = [
    doc?.eingangSoll ? `Bisher ${formatDate(doc.eingangSoll)}.` : '',
    'Soll-Termin des ersten Schritts im neuen Planlauf; gilt fortan für den Eintrag – leer: Termine ab heute.',
    eingangSoll && eingangSoll < today()
      ? 'Das Datum liegt in der Vergangenheit – der erste Schritt wäre sofort überfällig.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const felder = (
    <>
      <Field
        label={`${worte.label} des neuen Planlaufs`}
        hint={`Der Eintrag erhält ${worte.label} „${index.trim() || '…'}“; der neue Planlauf beginnt von vorn.${
          bisherIndex ? ` Bisher ${bisherIndex}.` : ''
        }`}
      >
        <TextInput
          value={index}
          onChange={setIndex}
          autoFocus
          placeholder={doc?.kind === 'verzeichnis' ? 'z.B. 03' : 'z.B. D'}
        />
      </Field>
      {doc ? (
        <Field
          label={doc.kind === 'verzeichnis' ? 'Eingang Soll der neuen Ausgabe' : 'Eingang Soll des neuen Index'}
          hint={eingangHinweis}
        >
          <TextInput value={eingangSoll} onChange={setEingangSoll} type="date" />
        </Field>
      ) : null}
      <Field
        label="Workflow des neuen Planlaufs"
        hint={
          vorlage
            ? vorlage.beschreibung || `Alle ${vorlage.steps.length} Schritte von vorn.`
            : 'In der Regel durchläuft der neue Index den ganzen Workflow – dieselben Schritte wie bisher, samt den Anpassungen dieses Planlaufs.'
        }
      >
        <Select
          value={workflow}
          onChange={setWorkflow}
          options={[
            { value: WIE_BISHER, label: `Wie bisher: „${run.templateName}“ (${run.steps.length} Schritte)` },
            ...vorlagen.map((t) => ({ value: t.id, label: `${t.name} (${t.steps.length} Schritte)` })),
          ]}
        />
      </Field>
    </>
  );

  return { felder, pruefen, starten, index: index.trim() };
}

export function NeuerIndexDialog({
  run,
  doc,
  vorschlag,
  eintrag,
  onClose,
  onNeuerLauf,
}: {
  /** Der aktuelle Lauf des Eintrags – laufend oder abgeschlossen. */
  run: PlanRun;
  doc: PlanDocument;
  /** Vorbelegung aus dem Eintragsdialog (geänderter Index, Eingang Soll). */
  vorschlag?: { index?: string; eingangSoll?: string };
  /** Weitere geänderte Stammdaten aus dem Eintragsdialog – gelten mit dem neuen Index. */
  eintrag?: Partial<PlanDocument>;
  onClose: () => void;
  /** Nach dem Start: öffnet den neuen Planlauf. */
  onNeuerLauf: (runId: ID) => void;
}) {
  const toast = useToast();
  const formular = useNeuerIndexFormular(run, doc, vorschlag);
  const worte = indexWorte(doc);
  const laufend = run.status === 'laufend';
  const [grund, setGrund] = useState('');

  const starten = () => {
    const fehler = formular.pruefen();
    if (fehler) {
      toast(fehler);
      return;
    }
    if (laufend && !grund.trim()) {
      toast('Bitte einen Grund angeben – der laufende Planlauf wird abgebrochen.');
      return;
    }
    const id = formular.starten(grund, eintrag);
    if (!id) return;
    toast(`Neuer Planlauf mit ${worte.label} ${formular.index} gestartet.`);
    onClose();
    onNeuerLauf(id);
  };

  return (
    <Modal
      titel={worte.neu}
      sub={run.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={starten}>
            Neuen Planlauf starten
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <Callout icon="i">
          {laufend
            ? `Der laufende Planlauf „${run.name}“ wird abgebrochen (${worte.neuKlein}) und bleibt zum Nachschlagen erhalten.`
            : `Der Planlauf „${run.name}“ bleibt abgeschlossen – mit seinem Ist und Terminnachweis – und erhält den Vermerk „ersetzt durch ${worte.label} ${formular.index || '…'}“.`}{' '}
          Für {worte.label} {formular.index || '…'} beginnt ein neuer Planlauf; beide stehen unter „Indexstände“ am
          Eintrag.
        </Callout>
        {formular.felder}
        <Field
          label={laufend ? 'Grund des Abbruchs' : 'Anlass der Änderung'}
          hint={
            laufend
              ? 'Pflicht – steht am bisherigen und am neuen Planlauf'
              : 'optional – steht am bisherigen und am neuen Planlauf'
          }
        >
          <TextArea
            value={grund}
            onChange={setGrund}
            rows={2}
            placeholder={laufend ? 'z.B. Planinhalt geändert, Neuvorlage erforderlich' : 'z.B. Planänderung nach Genehmigung'}
          />
        </Field>
      </div>
    </Modal>
  );
}
