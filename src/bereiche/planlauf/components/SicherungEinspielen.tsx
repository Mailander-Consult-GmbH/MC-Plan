/**
 * Einspielen einer Sicherung – das Gegenstück zur Schaltfläche „Sicherung“.
 *
 * Die gewählte JSON-Datei wird gelesen und wie beim Laden auf die aktuelle
 * Fassung gehoben (sicherungLesen in store/storage.ts). Danach wählt man:
 * „Alles ersetzen“ ersetzt den gesamten Bestand in diesem Browser („Angemeldet
 * als“ bleibt erhalten, sofern nicht ausdrücklich der Name aus der Sicherung
 * gewählt wird) und stellt den Archivstand der Projekte her. Für Projekte, die
 * auch ein anderer Bereich führt, gilt dabei weiter das Projektregister – das
 * sagt der Dialog vorher (useGeteiltHinweis); „Abgleichen und auswählen“ zeigt die Unterschiede und
 * übernimmt nur das Gewählte (components/Abgleich.tsx). Passt der neue Stand
 * voraussichtlich nicht in den Speicher des Browsers, sagt der Dialog das
 * vorher – gesperrt wird nichts –, und die Kurzmeldung nennt erst nach dem
 * Speichern einen Erfolg (useErfolgsmeldung.ts).
 */
import { benutzerAendern } from '../../../gemeinsam/benutzer';
import { useGeteiltHinweis } from '../../../gemeinsam/ProjektBereiche';
import { useEffect, useMemo, useRef, useState } from 'react';
import { sichtFuerRegister } from '../domain/register';
import { STANDARD_BEARBEITER, type AppData, type ID, type ISODate } from '../domain/types';
import { exportiereDaten, rohdatenHerunterladen, rohkopieVorEinspielen, sicherungLesen } from '../store/storage';
import { passtInDenSpeicher } from '../store/speicherplatz';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { Callout, Modal } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import { toISO } from '../../../shared/dates';
import { AbgleichDialog } from './Abgleich';
import { useErfolgsmeldung } from './useErfolgsmeldung';

/** Gelesene Sicherung samt Dateiname und Stand (Änderungsdatum der Datei). */
export interface Sicherung {
  datei: string;
  daten: AppData;
  /** Laut Sicherung archivierte Projekte – fehlt bei älteren Sicherungen. */
  archiviert?: ID[];
  stand: ISODate | null;
}

/**
 * Schaltfläche „Einspielen“ in der Seitenleiste: wählt die Datei und liest sie.
 * Die Rückfrage steht außerhalb der Seitenleiste (SicherungEinspielenDialog),
 * weil deren Hintergrundfilter fest positionierte Dialoge sonst einschließt.
 */
export function SicherungWaehlen({ onGelesen }: { onGelesen: (sicherung: Sicherung) => void }) {
  const toast = useToast();
  const eingabe = useRef<HTMLInputElement>(null);

  const lesen = async (datei: File) => {
    try {
      onGelesen({
        datei: datei.name,
        ...sicherungLesen(await datei.text()),
        stand: datei.lastModified ? toISO(new Date(datei.lastModified)) : null,
      });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Die Sicherung konnte nicht gelesen werden.');
    }
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-sm btn-outline"
        onClick={() => eingabe.current?.click()}
        title="Sicherung (JSON) einspielen – ganz ersetzen oder abgleichen"
      >
        <Icon name="importieren" size={12} /> Einspielen
      </button>
      <input
        ref={eingabe}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={(e) => {
          const datei = e.target.files?.[0];
          // Dieselbe Datei soll sich erneut wählen lassen
          e.target.value = '';
          if (datei) void lesen(datei);
        }}
      />
    </>
  );
}

/**
 * Nach dem Lesen: nennt den Inhalt der Sicherung und bietet „Alles ersetzen“
 * (mit Rückfrage und dem Angebot, vorher zu sichern) oder „Abgleichen und
 * auswählen“ an. Nach einem Lade- oder Fassungsfehler sichert „Gespeicherten
 * Stand herunterladen“ den gespeicherten Text unverändert
 * (`rohdatenHerunterladen`); vor dem Ersetzen eines unlesbaren Stands bleibt
 * eine Rohkopie im Browser (`rohkopieVorEinspielen`). Passt sie nicht in den
 * Speicher, sagt der Dialog das und ersetzt erst auf „Ohne Kopie ersetzen“.
 */
export function SicherungEinspielenDialog({
  sicherung,
  onClose,
  onEingespielt,
}: {
  sicherung: Sicherung;
  onClose: () => void;
  onEingespielt: () => void;
}) {
  const { data, ersetzeDaten, ladeZustand, speicherZustand } = useStore();
  const toast = useToast();
  const melden = useErfolgsmeldung();
  // Ohne eingerichteten Namen liegt es nahe, den aus der Sicherung zu nehmen
  const [nameUebernehmen, setNameUebernehmen] = useState(data.bearbeiter.name === STANDARD_BEARBEITER);
  const [abgleichen, setAbgleichen] = useState(false);
  // Die Rohkopie passte nicht in den Speicher – ersetzt wird erst auf ausdrücklichen Wunsch
  const [ohneKopie, setOhneKopie] = useState(false);
  const herunterladenKnopf = useRef<HTMLButtonElement>(null);

  const anzahl = (n: number, eins: string, mehr: string) => `${n} ${n === 1 ? eins : mehr}`;
  const fremderName = sicherung.daten.bearbeiter.name !== data.bearbeiter.name;
  // Ein gespeicherter Stand aus einer neueren Fassung darf nicht überschrieben werden;
  // nach einem Ladefehler gibt es keinen Bestand, mit dem sich abgleichen ließe.
  const neuereFassung = ladeZustand === 'neuere_fassung';
  const ohneBestand = ladeZustand !== 'ok';
  // Hier steht etwas Ungespeichertes, und ein anderes Fenster hat gespeichert – sein Stand würde überschrieben
  const ueberholt = speicherZustand === 'ueberholt';
  const sicht = useMemo(() => sichtFuerRegister(sicherung.daten), [sicherung.daten]);
  const geteilt = useGeteiltHinweis('planlauf', sicht, 'Projektname, Beschreibung und vorhandene Personen');
  const archiviert = sicherung.daten.projects.filter((p) => sicherung.archiviert?.includes(p.id)).length;
  const zuGross = useMemo(() => !passtInDenSpeicher(sicherung.daten), [sicherung.daten]);
  // Gilt nur, solange der gespeicherte Stand unlesbar bleibt (ein anderes Fenster kann ihn ersetzen)
  const kopieFehlt = ohneKopie && ohneBestand;

  // Nach dem Hinweis steht der Fokus auf dem Herunterladen, nicht mehr auf dem Ersetzen
  useEffect(() => {
    if (kopieFehlt) herunterladenKnopf.current?.focus();
  }, [kopieFehlt]);

  const einspielen = () => {
    const { daten } = sicherung;
    if (neuereFassung || ueberholt) return;
    // Den unlesbaren Stand nicht ohne Kopie überschreiben – er ließe sich vielleicht noch retten.
    // Passt die Kopie nicht in den Speicher, erst darauf hinweisen
    if (ohneBestand && rohkopieVorEinspielen() === 'gescheitert' && !kopieFehlt) {
      setOhneKopie(true);
      return;
    }
    // „Angemeldet als“ kommt nur auf ausdrücklichen Wunsch aus der Sicherung –
    // dann für alle Bereiche (gemeinsame Anmeldung), samt den Kontaktdaten der
    // Person aus der Sicherung (ohne welche leer)
    const mitName = fremderName && nameUebernehmen;
    if (mitName) {
      benutzerAendern({
        name: daten.bearbeiter.name,
        email: daten.bearbeiter.email ?? '',
        telefon: daten.bearbeiter.telefon ?? '',
        anschrift: daten.bearbeiter.anschrift ?? '',
      });
    }
    ersetzeDaten(mitName ? daten : { ...daten, bearbeiter: data.bearbeiter }, sicherung.archiviert);
    const inhalt = `${anzahl(daten.projects.length, 'Projekt', 'Projekte')}, ${anzahl(daten.runs.length, 'Planlauf', 'Planläufe')}`;
    melden(
      `Sicherung eingespielt – ${inhalt}.`,
      `Nicht gespeichert: Die Sicherung (${inhalt}) steht nur in diesem Fenster. Löschen Sie, was Sie davon nicht brauchen – oder laden Sie die Seite neu, dann gilt wieder der zuletzt gespeicherte Stand.`,
    );
    onClose();
    onEingespielt();
  };

  if (abgleichen) return <AbgleichDialog sicherung={sicherung} onClose={onClose} />;

  return (
    <Modal
      titel="Sicherung einspielen"
      sub={sicherung.datei}
      onClose={onClose}
      footer={
        <>
          <button
            ref={herunterladenKnopf}
            type="button"
            className="btn btn-outline"
            onClick={() => {
              // Nach einem Lade- oder Fassungsfehler zeigt die Seite nur Demodaten –
              // gesichert wird dann der gespeicherte Stand, unverändert
              if (!ohneBestand) exportiereDaten(data);
              else if (!rohdatenHerunterladen()) toast('Es ist kein gespeicherter Stand vorhanden, der sich herunterladen ließe.');
            }}
            title={ohneBestand ? 'Gespeicherten Stand unverändert herunterladen' : 'Den jetzigen Bestand vorher als JSON sichern'}
          >
            <Icon name="export" size={14} /> {ohneBestand ? 'Gespeicherten Stand herunterladen' : 'Aktuellen Stand sichern'}
          </button>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary btn-rot"
            disabled={neuereFassung || ueberholt}
            onClick={einspielen}
          >
            {kopieFehlt ? 'Ohne Kopie ersetzen' : 'Alles ersetzen'}
          </button>
          <button type="button" className="btn btn-primary" disabled={ohneBestand || ueberholt} onClick={() => setAbgleichen(true)}>
            Abgleichen und auswählen …
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <p>
          Die Sicherung enthält {anzahl(sicherung.daten.projects.length, 'Projekt', 'Projekte')}
          {archiviert > 0 ? ` (davon ${archiviert} archiviert)` : ''},{' '}
          {anzahl(
            sicherung.daten.documents.filter((d) => d.kind !== 'paket').length,
            'Plan bzw. Planverzeichnis',
            'Pläne und Planverzeichnisse',
          )}{' '}
          und {anzahl(sicherung.daten.runs.length, 'Planlauf', 'Planläufe')}.
        </p>
        <div className="ab-wahl-liste">
          <div className="ab-wahl-option">
            <strong>Abgleichen und auswählen</strong>
            Zeigt, was in der Sicherung neu, geändert oder im Bestand gelöscht ist, und übernimmt nur das Gewählte. Alles
            andere im Bestand bleibt erhalten.
          </div>
          <div className="ab-wahl-option">
            <strong>Alles ersetzen</strong>
            {geteilt
              ? `Der jetzige Bestand in diesem Browser wird durch die Sicherung ersetzt. ${geteilt}`
              : 'Der gesamte jetzige Bestand in diesem Browser wird durch die Sicherung ersetzt.'}
          </div>
        </div>
        {neuereFassung ? (
          <Callout ton="error" icon="!">
            Gespeichert ist ein Stand aus einer neueren Fassung von KaPlan. Damit er nicht überschrieben wird, lässt sich
            hier nichts einspielen – bitte zuerst die Seite neu laden.
          </Callout>
        ) : ueberholt ? (
          <Callout ton="error" icon="!">
            Ein anderes Fenster hat inzwischen gespeichert, und der Stand hier ist nicht gespeichert. Damit keiner von
            beiden überschrieben wird, lässt sich hier nichts einspielen – bitte zuerst in der Leiste oben die Sicherung
            herunterladen und „Gespeicherten Stand übernehmen …“ wählen.
          </Callout>
        ) : kopieFehlt ? (
          <Callout key="ohne-kopie" ton="error" icon="!" role="alert">
            Für eine Kopie des gespeicherten Stands reicht der Speicher des Browsers nicht. Wer ihn noch braucht, lädt ihn
            jetzt mit „Gespeicherten Stand herunterladen“ herunter; „Ohne Kopie ersetzen“ überschreibt ihn endgültig.
          </Callout>
        ) : ladeZustand === 'ladefehler' ? (
          <Callout ton="error" icon="!">
            Der gespeicherte Stand ließ sich nicht laden; abgleichen ist deshalb nicht möglich. „Alles ersetzen“
            überschreibt ihn; eine unveränderte Kopie bleibt im Browser, solange der Speicher reicht. Wer ihn noch
            braucht, lädt ihn vorher mit „Gespeicherten Stand herunterladen“ herunter.
          </Callout>
        ) : (
          <Callout ton="warn" icon="!">
            „Alles ersetzen“ lässt sich nicht rückgängig machen – wer den jetzigen Bestand noch braucht, sichert ihn vorher.
          </Callout>
        )}
        {zuGross && !neuereFassung && !ueberholt ? (
          <Callout ton="warn" icon="!">
            Die Sicherung passt voraussichtlich nicht in den Speicher des Browsers. Nach „Alles ersetzen“ stünde sie dann
            nur in diesem Fenster und wäre nach dem Schließen oder Neuladen wieder weg.
            {ohneBestand ? null : ' Mit „Abgleichen und auswählen“ übernehmen Sie nur die Projekte, die Sie brauchen.'}
          </Callout>
        ) : null}
        {fremderName ? (
          <label className="checkbox">
            <input
              type="checkbox"
              checked={nameUebernehmen}
              onChange={(e) => setNameUebernehmen(e.target.checked)}
            />
            Beim Ersetzen „Angemeldet als“ aus der Sicherung übernehmen ({sicherung.daten.bearbeiter.name}, gilt dann in allen
            Bereichen) – sonst bleibt es bei {data.bearbeiter.name}
          </label>
        ) : null}
      </div>
    </Modal>
  );
}
