/**
 * Planlauf abbrechen – ersatzlos oder wegen eines neuen Index bzw. einer neuen
 * Ausgabe (dann beginnt mit `neuerIndexStarten` ein neuer Lauf mit denselben
 * Schritten).
 *
 * Beim neuen Index fragt der Dialog das Eingang Soll des neuen Index ab: Es
 * gilt fortan für den Eintrag und bestimmt den Termin des ersten Schritts und
 * den Basisplan des neuen Laufs. Das bisherige Eingang Soll gehörte zum alten
 * Index – liegt es schon zurück, bleibt das Feld leer, sonst wäre der neue
 * Lauf vom ersten Tag an überfällig und sein Basisplan falsch.
 *
 * Steht im Kopf des Planlaufs („Planlauf abbrechen“) und hinter „Stattdessen
 * ersatzlos abbrechen …“ in den Rückfragen zum Löschen (PlanlisteAktionen.tsx).
 */
import { useState } from 'react';
import { INDEX_LABEL, type AbbruchArt, type ID, type PlanDocument, type PlanRun } from '../domain/types';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { formatDate, today } from '../../../shared/dates';
import { Callout, Field, Modal, TextArea, TextInput } from '../../../shared/ui';

export function AbbruchDialog({
  run,
  doc,
  onClose,
  onNeuerLauf,
}: {
  run: PlanRun;
  doc: PlanDocument | undefined;
  onClose: () => void;
  /** Öffnet den neuen Planlauf nach einem neuen Index bzw. einer neuen Ausgabe. */
  onNeuerLauf?: (runId: ID) => void;
}) {
  const { abbrechenRun, neuerIndexStarten } = useStore();
  const toast = useToast();
  const [grund, setGrund] = useState('');
  const [art, setArt] = useState<AbbruchArt>('ersatzlos');
  const [neuerIndex, setNeuerIndex] = useState('');
  // Ein vergangenes Eingang Soll machte den neuen Lauf sofort überfällig – dann leer lassen
  const [eingangSoll, setEingangSoll] = useState(
    doc?.eingangSoll && doc.eingangSoll >= today() ? doc.eingangSoll : '',
  );

  const indexBezeichnung = doc ? INDEX_LABEL[doc.kind] : 'Index';
  const verzeichnis = doc?.kind === 'verzeichnis';

  const bestaetigen = () => {
    if (!grund.trim()) {
      toast('Bitte einen Grund angeben.');
      return;
    }
    if (art === 'neuer_index' && !neuerIndex.trim()) {
      toast(`Bitte ${indexBezeichnung} angeben.`);
      return;
    }
    if (art === 'neuer_index' && doc) {
      // Abbrechen, Eintrag auf den neuen Index heben und neu beginnen – ein Schritt im Store
      const id = neuerIndexStarten(run.id, grund.trim(), neuerIndex.trim(), eingangSoll || null);
      onClose();
      if (id) {
        toast(`Neuer Planlauf mit ${indexBezeichnung} ${neuerIndex.trim()} gestartet.`);
        onNeuerLauf?.(id);
      }
      return;
    }
    abbrechenRun(run.id, grund.trim(), art, null);
    toast('Planlauf abgebrochen – er bleibt in der Projektansicht sichtbar.');
    onClose();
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

  return (
    <Modal
      titel="Planlauf abbrechen"
      sub={run.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Zurück
          </button>
          <button type="button" className="btn btn-primary btn-rot" onClick={bestaetigen}>
            {art === 'neuer_index' ? 'Abbrechen und neu starten' : 'Planlauf abbrechen'}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <Field label="Art des Abbruchs">
          <div className="stack" style={{ gap: 8 }}>
            <label className="checkbox">
              <input
                type="radio"
                name="abbruchart"
                checked={art === 'ersatzlos'}
                onChange={() => setArt('ersatzlos')}
              />
              Ersatzlos – der Eintrag wird nicht weiterverfolgt
            </label>
            <label className="checkbox">
              <input
                type="radio"
                name="abbruchart"
                checked={art === 'neuer_index'}
                onChange={() => setArt('neuer_index')}
              />
              {verzeichnis ? 'Neue Ausgabe' : 'Neuer Index'} – der Planlauf beginnt damit von vorn
            </label>
          </div>
        </Field>

        {art === 'neuer_index' ? (
          <>
            <Field
              label={`${indexBezeichnung} des neuen Planlaufs`}
              hint={`Der Eintrag erhält ${indexBezeichnung} „${neuerIndex || '…'}“; der Planlauf wird mit denselben Schritten neu begonnen.`}
            >
              <TextInput
                value={neuerIndex}
                onChange={setNeuerIndex}
                autoFocus
                placeholder={verzeichnis ? 'z.B. 03' : 'z.B. D'}
              />
            </Field>
            {doc ? (
              <Field
                label={verzeichnis ? 'Eingang Soll der neuen Ausgabe' : 'Eingang Soll des neuen Index'}
                hint={eingangHinweis}
              >
                <TextInput value={eingangSoll} onChange={setEingangSoll} type="date" />
              </Field>
            ) : null}
          </>
        ) : (
          <Callout icon="i">
            Der Lauf bleibt im Reiter „Planläufe“ ausgegraut sichtbar, sein Grund steht hier am Planlauf. In den
            übergeordneten Ansichten (Übersicht, Fristen) erscheint er nicht mehr.
          </Callout>
        )}

        <Field label="Grund des Abbruchs" hint="steht am Planlauf und in der Langfassung des Exports">
          <TextArea
            value={grund}
            onChange={setGrund}
            rows={3}
            placeholder={
              art === 'neuer_index'
                ? 'z.B. Planinhalt geändert, Neuvorlage erforderlich'
                : 'z.B. Planinhalt entfällt, Leistung neu beauftragt'
            }
          />
        </Field>
      </div>
    </Modal>
  );
}
