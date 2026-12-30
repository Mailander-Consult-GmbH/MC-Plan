/**
 * Planlauf abbrechen – ersatzlos oder wegen eines neuen Index bzw. einer neuen
 * Ausgabe (dann beginnt mit `neuerIndexStarten` ein neuer Lauf – Vorgabe sind
 * dieselben Schritte, wählbar ist ein anderer Workflow).
 *
 * Beim neuen Index fragt der Dialog wie „Neuer Index …“ (NeuerIndexDialog.tsx,
 * dieselben Felder aus `useNeuerIndexFormular`) das Eingang Soll des neuen
 * Index ab: Es gilt fortan für den Eintrag und bestimmt den Termin des ersten
 * Schritts und den Basisplan des neuen Laufs. Aus dem Eintragsdialog geöffnet,
 * gilt mit ihm auch, was dort geändert ist (`vorschlag`, `eintrag`); ein
 * ersatzloser Abbruch ändert am Eintrag nichts.
 *
 * Steht im Kopf des Planlaufs („Planlauf abbrechen“), im Eintragsdialog
 * („Planlauf abbrechen …“) und hinter „Stattdessen ersatzlos abbrechen …“ in
 * den Rückfragen zum Löschen (PlanlisteAktionen.tsx). Mehrere Läufe zugleich
 * bricht „Planläufe abbrechen …“ in der Planliste ersatzlos ab
 * (`LaeufeAbbrechenDialog`).
 */
import { useState } from 'react';
import { type AbbruchArt, type ID, type PlanDocument, type PlanRun } from '../domain/types';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { Callout, Field, Modal, TextArea } from '../../../shared/ui';
import { indexWorte, useNeuerIndexFormular } from './NeuerIndexDialog';

export function AbbruchDialog({
  run,
  doc,
  vorschlag,
  eintrag,
  onClose,
  onNeuerLauf,
}: {
  run: PlanRun;
  doc: PlanDocument | undefined;
  /** Vorbelegung des neuen Index aus dem Eintragsdialog (geänderter Index, Eingang Soll). */
  vorschlag?: { index?: string; eingangSoll?: string };
  /** Weitere geänderte Stammdaten aus dem Eintragsdialog – gelten mit dem neuen Index. */
  eintrag?: Partial<PlanDocument>;
  onClose: () => void;
  /** Öffnet den neuen Planlauf nach einem neuen Index bzw. einer neuen Ausgabe. */
  onNeuerLauf?: (runId: ID) => void;
}) {
  const { abbrechenRun } = useStore();
  const toast = useToast();
  const [grund, setGrund] = useState('');
  const [art, setArt] = useState<AbbruchArt>('ersatzlos');
  const formular = useNeuerIndexFormular(run, doc, vorschlag);
  const worte = indexWorte(doc);

  const bestaetigen = () => {
    if (!grund.trim()) {
      toast('Bitte einen Grund angeben.');
      return;
    }
    if (art === 'neuer_index') {
      const fehler = eintrag?.titel === '' ? 'Bitte einen Titel angeben.' : formular.pruefen();
      if (fehler) {
        toast(fehler);
        return;
      }
    }
    if (art === 'neuer_index' && doc) {
      // Abbrechen, Eintrag auf den neuen Index heben und neu beginnen – ein Schritt im Store
      const id = formular.starten(grund, eintrag);
      onClose();
      if (id) {
        toast(formular.meldung());
        onNeuerLauf?.(id);
      }
      return;
    }
    abbrechenRun(run.id, grund.trim(), art, null);
    toast('Planlauf abgebrochen – er bleibt in der Projektansicht sichtbar.');
    onClose();
  };

  return (
    <Modal
      titel="Planlauf abbrechen"
      sub={run.name}
      onClose={onClose}
      // Ein Klick daneben verwirft den Grund und die Angaben zum neuen Index nicht
      klickDanebenSchliesst={false}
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
              {worte.neu} – der Planlauf beginnt damit von vorn
            </label>
          </div>
        </Field>

        {art === 'neuer_index' ? (
          formular.felder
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
