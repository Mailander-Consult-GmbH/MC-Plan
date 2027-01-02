/**
 * „Angemeldet als“ – unten in der Seitenleiste jedes Bereichs: Name und
 * Kürzel der angemeldeten Person, ein Klick öffnet den Dialog mit Name und
 * Farbschema (automatisch, hell, dunkel). Was hier eingetragen wird, gilt in
 * allen Bereichen (benutzer.ts). Solange niemand einen Namen eingetragen hat
 * (`STANDARD_NAME`), steht dort „Namen eintragen“, und das Feld „Name“ ist leer.
 *
 * Ein Bereich kann einen Hinweis zum Namen mitgeben (was er damit tut) und
 * eine eigene Einstellung als Haken (`zusatz`, etwa die E-Mail-Nachfrage des
 * Planlaufmanagements); die speichert er selbst. Die Kontaktdaten (E-Mail,
 * Telefon, Anschrift – freiwillig) zeigt der Dialog nur einem Bereich, der
 * sie nutzt und mit `kontaktHinweis` sagt, wofür – allein dem
 * Planlaufmanagement; in den anderen fehlen die Felder, gespeicherte Werte
 * bleiben unberührt (ein anderer Name leert sie, siehe `benutzerAendern`).
 * Von anderer Stelle öffnet den Dialog `angemeldetAlsOeffnen` – etwa ein
 * Punkt der Prüfliste des Pflichtenhefts, dem die Kontaktdaten fehlen.
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../shared/icons';
import { Field, Modal, Segmented, TextArea, TextInput, beiEnter } from '../shared/ui';
import { STANDARD_NAME, benutzerAendern, initialen, useBenutzer, type Farbschema } from './benutzer';
import './gemeinsam.css';

/** Eigene Einstellung eines Bereichs im Dialog – ein Haken. */
export interface AnmeldungZusatz {
  label: string;
  text: string;
  wert: boolean;
  uebernehmen: (wert: boolean) => void;
}

/** Wahl des Farbschemas im Dialog. */
const FARBSCHEMATA: { value: Farbschema; label: string }[] = [
  { value: 'geraet', label: 'Automatisch' },
  { value: 'hell', label: 'Hell' },
  { value: 'dunkel', label: 'Dunkel' },
];

/** Hinweis am Fuß des Dialogs (wörtlich). */
export const ANMELDUNG_HINWEIS =
  'Gilt in allen Bereichen von KaPlan. Bis zur Anmeldung über SSO ist dies eine Angabe ohne Kennwort; die Daten liegen lokal in diesem Browser.';

/** Öffner der Dialoge „Angemeldet als“, die gerade zu sehen sind (je Seitenleiste einer). */
const oeffner = new Set<() => void>();

/** Öffnet den Dialog „Angemeldet als“ der Seitenleiste – etwa aus einer Prüfliste heraus. */
export function angemeldetAlsOeffnen(): void {
  oeffner.forEach((oeffnen) => oeffnen());
}

export function AngemeldetAls({
  hinweis,
  kontaktHinweis,
  zusatz,
}: {
  hinweis?: string;
  kontaktHinweis?: string;
  zusatz?: AnmeldungZusatz;
}) {
  const benutzer = useBenutzer();
  const ohneName = benutzer.name === STANDARD_NAME;
  const [offen, setOffen] = useState(false);
  useEffect(() => {
    const oeffnen = () => setOffen(true);
    oeffner.add(oeffnen);
    return () => {
      oeffner.delete(oeffnen);
    };
  }, []);
  return (
    <>
      <button
        type="button"
        className="bearbeiter gem-angemeldet"
        onClick={() => setOffen(true)}
        // Auch in der eingeklappten Leiste, die nur das Symbol zeigt
        aria-label={ohneName ? 'Angemeldet als: Namen eintragen' : undefined}
        title={
          kontaktHinweis !== undefined
            ? 'Name, Kontaktdaten und Farbschema – gelten in allen Bereichen'
            : 'Name und Farbschema – gelten in allen Bereichen'
        }
      >
        <span className="avatar">
          {ohneName ? <Icon name="person" size={15} /> : initialen(benutzer.name)}
        </span>
        <span className="gem-angemeldet-text">
          <span className="gem-angemeldet-label">Angemeldet als</span>
          <strong className="truncate">{ohneName ? 'Namen eintragen' : benutzer.name}</strong>
        </span>
      </button>
      {/* Über ein Portal auf Seitenebene – in der Seitenleiste bliebe der Dialog in deren Rahmen gefangen */}
      {offen
        ? createPortal(
            <BenutzerDialog hinweis={hinweis} kontaktHinweis={kontaktHinweis} zusatz={zusatz} onClose={() => setOffen(false)} />,
            document.body,
          )
        : null}
    </>
  );
}

/** Dialog „Angemeldet als“: Name, Farbschema und – mit `kontaktHinweis` – Kontaktdaten, dazu die Einstellung des Bereichs. */
export function BenutzerDialog({
  hinweis,
  kontaktHinweis,
  zusatz,
  onClose,
}: {
  hinweis?: string;
  kontaktHinweis?: string;
  zusatz?: AnmeldungZusatz;
  onClose: () => void;
}) {
  const benutzer = useBenutzer();
  // Der Vorgabename steht nicht im Feld – wer es leer lässt, behält ihn (benutzerAendern)
  const [name, setName] = useState(benutzer.name === STANDARD_NAME ? '' : benutzer.name);
  const [email, setEmail] = useState(benutzer.email);
  const [telefon, setTelefon] = useState(benutzer.telefon);
  const [anschrift, setAnschrift] = useState(benutzer.anschrift);
  const [farbschema, setFarbschema] = useState<Farbschema>(benutzer.farbschema);
  const [zusatzWert, setZusatzWert] = useState(zusatz?.wert ?? false);

  const mitKontakt = kontaktHinweis !== undefined;

  const uebernehmen = () => {
    benutzerAendern(mitKontakt ? { name, email, telefon, anschrift, farbschema } : { name, farbschema });
    if (zusatz && zusatzWert !== zusatz.wert) zusatz.uebernehmen(zusatzWert);
    onClose();
  };

  return (
    <Modal
      titel="Angemeldet als"
      sub={
        mitKontakt
          ? 'Name, Kontaktdaten und persönliche Einstellungen – für alle Bereiche'
          : 'Name und persönliche Einstellungen – für alle Bereiche'
      }
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={uebernehmen}>
            Übernehmen
          </button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Name" full hint={hinweis}>
          <TextInput
            value={name}
            onChange={setName}
            placeholder="Vor- und Nachname"
            autoFocus
            // beiEnter: sonst löste dieselbe Taste den Knopf „Angemeldet als“ gleich wieder aus
            onKeyDown={beiEnter(uebernehmen)}
          />
        </Field>
        {mitKontakt ? (
          <>
            {/* E-Mail und Telefon je zur Hälfte – schmal wie das Raster untereinander */}
            <div className="full grid grid-cols-2 gap-3.5 max-sm:grid-cols-1">
              <Field label="E-Mail">
                <TextInput type="email" value={email} onChange={setEmail} autoComplete="email" onKeyDown={beiEnter(uebernehmen)} />
              </Field>
              <Field label="Telefon">
                <TextInput type="tel" value={telefon} onChange={setTelefon} autoComplete="tel" onKeyDown={beiEnter(uebernehmen)} />
              </Field>
            </div>
            <Field label="Anschrift" full hint={kontaktHinweis}>
              <TextArea value={anschrift} onChange={setAnschrift} rows={3} placeholder={'Straße und Hausnummer\nPLZ Ort'} />
            </Field>
          </>
        ) : null}
        {zusatz ? (
          <Field label={zusatz.label} full>
            <label className="checkbox">
              <input type="checkbox" checked={zusatzWert} onChange={(e) => setZusatzWert(e.target.checked)} />
              {zusatz.text}
            </label>
          </Field>
        ) : null}
        <Field
          label="Farbschema"
          full
          hint="Helle oder dunkle Oberfläche. „Automatisch“ folgt der Einstellung des Betriebssystems."
        >
          <Segmented value={farbschema} onChange={setFarbschema} options={FARBSCHEMATA} />
        </Field>
      </div>
      <p className="small tertiary" style={{ marginTop: 12 }}>
        {ANMELDUNG_HINWEIS}
      </p>
    </Modal>
  );
}
