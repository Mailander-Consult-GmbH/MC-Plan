/**
 * Führt Pläne mit eigenem Lauf wieder im gebündelten Lauf ihres Verzeichnisses
 * zusammen – die Umkehrung von „Herauslösen“ bzw. „Alle Pläne einzeln
 * weiterführen“. Welche Pläne zurückkehren, wird je Plan angekreuzt; aus dem
 * Dialog eines Plans geöffnet („Im Verzeichnis bündeln …“), ist dieser schon
 * angekreuzt.
 *
 * Ist der Planlauf des Verzeichnisses abgeschlossen
 * (`abgeschlossenerVerzeichnislauf`), geht es nicht: Die Ansichten zeigen statt
 * „Pläne wieder bündeln …“ den Satz `BUENDELN_ABGESCHLOSSEN` mit dem Weg über
 * eine neue Ausgabe. Ohne laufenden Verzeichnislauf entsteht ein neuer mit dem
 * Stand eines angekreuzten Plans – abgeschlossen nur, wenn alle angekreuzten es
 * sind; läuft einer noch, stehen nur laufende zur Wahl.
 */
import { useState } from 'react';
import { abgeschlossenerVerzeichnislauf, aktuelleSchritte, aktuellerSchritt } from '../domain/engine';
import { laufFortschritt } from '../domain/uebersicht';
import { INDEX_LABEL, istAktuellerLauf, type ID, type PlanDocument, type PlanRun } from '../domain/types';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { Callout, Field, Modal, Select } from '../../../shared/ui';
import { eintragName } from './common';

/** Statt „Pläne wieder bündeln …“, wenn der Planlauf des Verzeichnisses abgeschlossen ist. */
export const BUENDELN_ABGESCHLOSSEN =
  'Der Planlauf des Verzeichnisses ist abgeschlossen – Pläne mit eigenem Planlauf behalten ihn. Soll das Verzeichnis noch einmal durchlaufen, starten Sie „Neue Ausgabe …“; danach lassen sich diese Pläne wieder bündeln.';

/** Pläne eines Verzeichnisses, die derzeit einen eigenen Lauf haben. */
export function planeMitEigenemLauf(
  documents: PlanDocument[],
  runs: PlanRun[],
  verzeichnisId: string,
): { plan: PlanDocument; lauf: PlanRun }[] {
  return documents
    .filter((d) => d.kind === 'plan' && d.parentId === verzeichnisId)
    .map((plan) => ({ plan, lauf: runs.find((r) => r.documentId === plan.id && istAktuellerLauf(r)) }))
    .filter((x): x is { plan: PlanDocument; lauf: PlanRun } => Boolean(x.lauf));
}

export function BuendelnDialog({
  verzeichnis,
  vorgewaehlt,
  onClose,
  onGebuendelt,
}: {
  verzeichnis: PlanDocument;
  /** Plan, aus dessen Dialog das Bündeln geöffnet wurde – er ist schon angekreuzt. */
  vorgewaehlt?: ID;
  onClose: () => void;
  /** Nach dem Bündeln – etwa um den Verzeichnislauf zu öffnen. */
  onGebuendelt?: (runId: string) => void;
}) {
  const { data, planeBuendeln } = useStore();
  const toast = useToast();
  const kandidaten = planeMitEigenemLauf(data.documents, data.runs, verzeichnis.id);
  const verzeichnisLauf = data.runs.find((r) => r.documentId === verzeichnis.id && r.status === 'laufend');
  // Am Verzeichnis steht dann kein Knopf – der Lauf kann aber in einem anderen Fenster abgeschlossen worden sein
  const abgeschlossen = abgeschlossenerVerzeichnislauf(verzeichnis.id, data.runs) !== undefined;
  const [gewaehlt, setGewaehlt] = useState<string[]>(vorgewaehlt ? [vorgewaehlt] : []);
  const [quelle, setQuelle] = useState<string>('');

  const auswahl = kandidaten.filter((k) => gewaehlt.includes(k.plan.id));
  /** Fortschritt nach Fristen gewichtet – mit Arbeitstagen und Feiertagen des Projekts. */
  const fortschritt = (lauf: PlanRun) => laufFortschritt(data, lauf);
  // Ohne laufenden Verzeichnislauf entsteht ein neuer; vorgeschlagen wird der
  // Stand des am wenigsten weit gediehenen Plans, damit für keinen Plan ein
  // Schritt als erledigt gilt, der es nicht ist. Der neue Lauf hat auch den Status
  // der Quelle – läuft ein angekreuzter Plan noch, kommen deshalb nur laufende infrage.
  const laufende = auswahl.filter((k) => k.lauf.status === 'laufend');
  const quellen = laufende.length > 0 ? laufende : auswahl;
  const vorschlag = [...quellen].sort((a, b) => fortschritt(a.lauf) - fortschritt(b.lauf))[0];
  const quelleWirksam = quellen.some((k) => k.lauf.id === quelle) ? quelle : (vorschlag?.lauf.id ?? '');
  const schrittVon = (lauf: PlanRun) => {
    const fuehrend = aktuellerSchritt(lauf);
    const weitere = aktuelleSchritte(lauf).length - 1;
    return fuehrend ? `${fuehrend.name}${weitere > 0 ? ` (+${weitere} parallel)` : ''}` : 'ohne offenen Schritt';
  };

  const umschalten = (id: string) =>
    setGewaehlt((g) => (g.includes(id) ? g.filter((x) => x !== id) : [...g, id]));
  const alle = gewaehlt.length === kandidaten.length && kandidaten.length > 0;

  const buendeln = () => {
    const runId = planeBuendeln(verzeichnis.id, gewaehlt, verzeichnisLauf ? null : quelleWirksam);
    if (!runId) return;
    toast(
      gewaehlt.length === 1
        ? 'Plan wieder im Verzeichnis gebündelt.'
        : `${gewaehlt.length} Pläne wieder im Verzeichnis gebündelt.`,
    );
    onClose();
    onGebuendelt?.(runId);
  };

  return (
    <Modal
      titel="Pläne wieder bündeln"
      sub={eintragName(verzeichnis)}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={gewaehlt.length === 0 || abgeschlossen}
            onClick={buendeln}
          >
            {gewaehlt.length === 0
              ? 'Pläne bündeln'
              : gewaehlt.length === 1
                ? '1 Plan bündeln'
                : `${gewaehlt.length} Pläne bündeln`}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <Callout>
          {abgeschlossen
            ? BUENDELN_ABGESCHLOSSEN
            : `${
                verzeichnisLauf
                  ? `Die angekreuzten Pläne laufen danach wieder im Planlauf des Verzeichnisses mit – mit dessen Stand (derzeit „${schrittVon(verzeichnisLauf)}“). Ihr eigener Lauf endet.`
                  : 'Das Verzeichnis läuft derzeit nicht gebündelt. Für die angekreuzten Pläne entsteht wieder ein gemeinsamer Verzeichnislauf; ihr eigener Lauf endet.'
              } Nicht angekreuzte Pläne behalten ihren eigenen Lauf.`}
        </Callout>

        {kandidaten.length === 0 ? (
          <p className="muted small">Kein Plan dieses Verzeichnisses hat derzeit einen eigenen Lauf.</p>
        ) : (
          <div className="stack" style={{ gap: 6 }}>
            <label className="checkbox small muted">
              <input
                type="checkbox"
                checked={alle}
                onChange={() => setGewaehlt(alle ? [] : kandidaten.map((k) => k.plan.id))}
              />
              Alle auswählen
            </label>
            {kandidaten.map(({ plan, lauf }) => (
              <label key={plan.id} className="checkbox buendeln-plan">
                <input type="checkbox" checked={gewaehlt.includes(plan.id)} onChange={() => umschalten(plan.id)} />
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span className="num">
                    {plan.nummer}
                    {plan.index ? ` · ${INDEX_LABEL.plan} ${plan.index}` : ''}
                  </span>
                  <strong style={{ display: 'block' }}>{plan.titel}</strong>
                </span>
                <span className="small tertiary" style={{ textAlign: 'right' }}>
                  {schrittVon(lauf)} · {fortschritt(lauf)}%
                  {/* Weiter als der Verzeichnislauf: beim Bündeln fällt der Plan zurück */}
                  {verzeichnisLauf && fortschritt(lauf) > fortschritt(verzeichnisLauf) ? (
                    <span style={{ display: 'block', color: 'var(--gelb-text)' }}>
                      weiter als das Verzeichnis – fällt zurück
                    </span>
                  ) : null}
                </span>
              </label>
            ))}
          </div>
        )}

        {!verzeichnisLauf && !abgeschlossen && auswahl.length > 0 ? (
          <Field
            label="Stand des Verzeichnislaufs übernehmen von"
            full
            hint={
              laufende.length === 0
                ? 'Alle angekreuzten Pläne sind abgeschlossen – der Verzeichnislauf ist es damit auch.'
                : `Vorgeschlagen ist der am wenigsten weit gediehene Plan – so gilt für keinen Plan ein Schritt als erledigt, der es nicht ist.${
                    laufende.length < auswahl.length
                      ? ' Ein abgeschlossener Plan steht nicht zur Wahl, solange ein angekreuzter noch läuft – er fällt auf diesen Stand zurück.'
                      : ''
                  }`
            }
          >
            <Select
              value={quelleWirksam}
              onChange={setQuelle}
              options={quellen.map((k) => ({
                value: k.lauf.id,
                label: `${k.plan.titel} – ${schrittVon(k.lauf)} (${fortschritt(k.lauf)}%)`,
              }))}
            />
          </Field>
        ) : null}
      </div>
    </Modal>
  );
}
