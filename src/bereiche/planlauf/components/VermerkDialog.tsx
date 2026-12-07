/**
 * Dialog „Vermerk“ an einem offenen Schritt (Planlaufseite, Fristenliste):
 * Art (Telefonat, Besprechung, Notiz), Text, Tag (Vorgabe heute, höchstens
 * heute) und – freiwillig – eine Wiedervorlage (frühestens heute). Gespeichert
 * wird mit einem `mutate` über `vermerkHinzufuegen`; der Vermerk steht danach
 * unter den Erinnerungen des Schritts, setzt aber die letzte Erinnerung nicht.
 * Ob die Wiedervorlage offen und fällig ist, sagt allein domain/vermerke.ts.
 */
import { useState } from 'react';
import { today } from '../../../shared/dates';
import { kontaktName } from '../domain/engine';
import { VERMERK_ARTEN, VERMERK_LABEL, wiedervorlageText, offeneWiedervorlage } from '../domain/vermerke';
import type { PlanRun, RunStep, VermerkArt } from '../domain/types';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { Field, Modal, Segmented, TextArea, TextInput, beiEnter } from '../../../shared/ui';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function VermerkDialog({ run, step, onClose }: { run: PlanRun; step: RunStep; onClose: () => void }) {
  const { data, vermerkHinzufuegen } = useStore();
  const toast = useToast();
  const heute = today();
  const [art, setArt] = useState<VermerkArt>('telefon');
  const [text, setText] = useState('');
  const [datum, setDatum] = useState(heute);
  const [wiedervorlage, setWiedervorlage] = useState('');
  const kontakt = data.contacts.find((c) => c.id === step.contactId);
  const person = kontakt ? [kontaktName(kontakt), kontakt.firma].filter(Boolean).join(', ') : '';
  const bisher = offeneWiedervorlage(run, step);

  const speichern = () => {
    if (art === 'notiz' && !text.trim()) {
      toast('Bitte den Text der Notiz angeben.');
      return;
    }
    if (!ISO.test(datum)) {
      toast('Bitte den Tag angeben.');
      return;
    }
    if (datum > heute) {
      toast('Der Tag darf nicht in der Zukunft liegen.');
      return;
    }
    if (wiedervorlage && !ISO.test(wiedervorlage)) {
      toast('Bitte die Wiedervorlage als Datum angeben oder das Feld leeren.');
      return;
    }
    if (wiedervorlage && wiedervorlage < heute) {
      toast('Die Wiedervorlage darf nicht in der Vergangenheit liegen.');
      return;
    }
    onClose();
    vermerkHinzufuegen(run.id, step.id, { art, text, datum, wiedervorlage: wiedervorlage || null });
    toast(
      // Die Wiedervorlage wie im Kennzeichen am Schritt („Wiedervorlage heute“ bzw. „… am …“)
      `${VERMERK_LABEL[art]} zu „${step.name}“ vermerkt${wiedervorlage ? ` – ${wiedervorlageText(wiedervorlage, heute)}` : ''}.`,
    );
  };

  return (
    <Modal
      titel="Vermerk"
      sub={`${step.name} · ${run.name}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={speichern}>
            Vermerken
          </button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Art" full>
          <Segmented<VermerkArt>
            value={art}
            onChange={setArt}
            options={VERMERK_ARTEN.map((a) => ({ value: a, label: VERMERK_LABEL[a] }))}
          />
        </Field>
        <Field
          label="Text"
          full
          hint={
            art === 'notiz'
              ? undefined
              : person
                ? `Vermerkt mit der zuständigen Person: ${person}`
                : 'Dem Schritt ist keine Person zugeordnet.'
          }
        >
          <TextArea
            value={text}
            onChange={setText}
            rows={4}
            autoFocus
            aria-label="Text"
            placeholder={
              art === 'telefon'
                ? 'z.B. Planer sagt Abgabe bis Freitag zu'
                : art === 'besprechung'
                  ? 'z.B. Prüfvermerke in der Baubesprechung abgestimmt'
                  : 'z.B. Unterlagen unvollständig, Rückfrage läuft'
            }
          />
        </Field>
        <Field label="Tag" hint="höchstens heute">
          <TextInput type="date" value={datum} onChange={setDatum} max={heute} aria-label="Tag" onKeyDown={beiEnter(speichern)} />
        </Field>
        <Field
          label="Wiedervorlage"
          hint={
            bisher
              ? `Freiwillig. Bisher: ${wiedervorlageText(bisher, heute)} – ein neuer Vermerk ersetzt sie.`
              : 'Freiwillig – erscheint ab diesem Tag unter „Heute wiedervorlegen“.'
          }
        >
          <TextInput
            type="date"
            value={wiedervorlage}
            onChange={setWiedervorlage}
            min={heute}
            aria-label="Wiedervorlage"
            onKeyDown={beiEnter(speichern)}
          />
        </Field>
      </div>
    </Modal>
  );
}
